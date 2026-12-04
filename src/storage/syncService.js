import { STORE_NAMES, actualizarOperacionUsuario, contarRegistrosEnCola, modificarDatosUsuario } from './agroDb.js'
import { obtenerAjusteSync, obtenerColaPendiente, actualizarAjusteSync } from './offlineData.js'
import { actualizarPreferenciasDispositivo, enviarLoteSincronizacion, registrarDispositivo } from '../api/sincronizacion.js'
import { obtenerSesion } from '../auth/sesion.js'
import { esIdServidor } from '../api/conectividad.js'
import { ALMACENES_VALIDACION, validarOperacion } from '../validation/operaciones.js'
import { validarPreferencias } from '../validation/preferencias.js'

const MAX_REINTENTOS_AUTOMATICOS = 3
const orden = ['parcela', 'cultivo', 'avance']
const stores = { parcela: STORE_NAMES.userParcels, cultivo: STORE_NAMES.userCrops, avance: STORE_NAMES.userActivities }
const sincronizacionesActivas = new Map()

function comprobarPropietario(userId) {
  if (String(obtenerSesion()?.usuario?.id) !== String(userId)) throw Object.assign(new Error('La cuenta cambió. No se enviaron cambios de otra cuenta.'), { noEnviada: true })
}

async function asegurarDispositivo(userId) {
  comprobarPropietario(userId)
  const saved = await obtenerAjusteSync(userId)
  if (saved?.idDispositivo) { validarPreferencias(saved, { respuesta: true }); return saved }
  const key = `agro.device.${userId}`
  let identificador = localStorage.getItem(key)
  if (!identificador) { identificador = crypto.randomUUID(); localStorage.setItem(key, identificador) }
  const response = await registrarDispositivo({
    identificador,
    nombre: `AgroPWA · ${navigator.userAgentData?.platform || navigator.platform || 'dispositivo'}`.slice(0, 100),
  })
  validarPreferencias(response, { respuesta: true })
  const settings = { ...response, id: 'settings', sincronizarAuto: response.sincronizarAuto ?? true, soloWifi: response.soloWifi ?? false }
  await actualizarAjusteSync(userId, settings)
  return settings
}

export function seleccionarLote(queue, automatico = false, procesados = new Set()) {
  const usados = new Set()
  return [...queue].sort((a, b) => orden.indexOf(a.entityType) - orden.indexOf(b.entityType) || String(a.createdAt).localeCompare(String(b.createdAt)))
    .filter((operation) => {
      if (procesados.has(operation.id)) return false
      if (!['pendiente', 'error', 'incierto', 'sincronizando', 'sincronizado', 'conflicto'].includes(operation.status)) return false
      if (operation.validacionLocal === 'invalida') return false
      if (operation.status === 'sincronizado' || operation.status === 'conflicto') return false
      if (operation.status === 'error' && operation.attempts > 0) return false
      if (['incierto', 'sincronizando'].includes(operation.status) && operation.operation !== 'crear') return false
      // Only documented creation deduplication permits replay after lost responses.
      if (operation.attempts > 0 && operation.operation !== 'crear') return false
      if (automatico && (operation.status !== 'pendiente' || Number(operation.autoAttempts || 0) >= MAX_REINTENTOS_AUTOMATICOS)) return false
      // The deployed response identifies idLocal, not a queue operation.
      if (usados.has(operation.idLocal)) return false
      const referencias = [operation.data?.idLocalParcela, operation.data?.idLocalCultivo].filter(Boolean)
      if (referencias.some((id) => queue.some((parent) => parent.idLocal === id && parent.status !== 'sincronizado' && !usados.has(parent.idLocal)))) return false
      usados.add(operation.idLocal)
      return true
    }).slice(0, 100)
}

export function prepararLoteValidado(datos, tx, userId, automatico, procesados) {
  const queue = [...datos[STORE_NAMES.userSyncQueue]]
  for (let index = 0; index < queue.length; index += 1) {
    const item = queue[index]
    // Previously sent intents keep their exact payload and uncertainty/replay
    // policy. Only unsent operations can be quarantined under new local rules.
    if (procesados.has(item.id) || ['sincronizado', 'conflicto', 'incierto', 'sincronizando'].includes(item.status) || Number(item.attempts || 0) > 0 || item.validacionLocal === 'invalida') continue
    const resultado = validarOperacion(item, datos, userId)
    if (!['pendiente', 'error'].includes(item.status)) {
      resultado.errores.contexto = 'El estado de la operación no está admitido.'
      resultado.sinContexto = false
    }
    if (Object.keys(resultado.errores).length) {
      queue[index] = tx.put(STORE_NAMES.userSyncQueue, { ...item, status: 'error', validacionLocal: resultado.sinContexto ? 'sin-contexto' : 'invalida', mensajeError: `Requiere atención: ${Object.values(resultado.errores).join(' ')} No se enviaron ni eliminaron los datos.` })
      procesados.add(item.id)
    } else if (item.validacionLocal === 'sin-contexto') {
      queue[index] = tx.put(STORE_NAMES.userSyncQueue, { ...item, status: 'pendiente', validacionLocal: null, mensajeError: null })
    }
  }
  return seleccionarLote(queue, automatico, procesados).map((item) => tx.put(STORE_NAMES.userSyncQueue, {
    ...item, attempts: Number(item.attempts || 0) + 1,
    autoAttempts: Number(item.autoAttempts || 0) + (automatico ? 1 : 0), status: 'sincronizando',
  }))
}

export function resultadoParaOperacion(operation, results) {
  const encontrados = results.filter((item) => String(item.idLocal) === String(operation.idLocal))
  return encontrados.length === 1 ? encontrados[0] : null
}

export function reconciliarResultado(datos, tx, operation, result) {
  const queueStore = STORE_NAMES.userSyncQueue
  const actual = datos[queueStore].find((item) => item.id === operation.id)
  if (!actual || actual.status === 'sincronizado') return false
  const store = stores[operation.entityType]
  const record = datos[store]?.find((item) => String(item.localId || item.id) === String(operation.idLocal))
  const confirmado = result?.estado === 'sincronizado' && (operation.operation === 'eliminar' || esIdServidor(result.id)) && Boolean(record)
  const status = confirmado ? 'sincronizado' : result?.estado === 'conflicto' ? 'conflicto' : result ? 'error' : 'incierto'
  const mensajeError = confirmado ? null : result?.mensajeError || 'No hay un resultado inequívoco con entidad e ID válidos. Conservamos el cambio; consulta su estado antes de repetirlo.'
  if (confirmado && operation.operation === 'eliminar') {
    tx.delete(store, record.id)
    if (operation.entityType === 'cultivo') {
      datos[STORE_NAMES.userActivities].filter((item) => String(item.cultivoId) === String(record.id)).forEach((item) => tx.delete(STORE_NAMES.userActivities, item.id))
    }
  } else if (record) {
    const serverId = confirmado ? String(result.id) : record.serverId
    const pendientes = datos[queueStore].some((item) => item.id !== actual.id && item.idLocal === actual.idLocal && item.status !== 'sincronizado')
    tx.put(store, { ...record, id: serverId || record.id, serverId, syncStatus: confirmado ? (pendientes ? 'pendiente' : 'sincronizado') : status, estadoSincronizacion: confirmado ? (pendientes ? 'Pendiente' : 'Sincronizado') : 'Requiere atención', mensajeError })
    if (confirmado && String(record.id) !== serverId) {
      tx.delete(store, record.id)
      const remapear = (data) => {
        const cambio = { ...data }
        if (operation.entityType === 'parcela' && (String(data.idParcela) === String(record.id) || data.idLocalParcela === operation.idLocal)) cambio.idParcela = Number(serverId)
        if (operation.entityType === 'cultivo' && (String(data.idCultivo) === String(record.id) || data.idLocalCultivo === operation.idLocal)) cambio.idCultivo = Number(serverId)
        return cambio
      }
      if (operation.entityType === 'parcela') {
        datos[STORE_NAMES.userCrops].filter((item) => String(item.idParcela) === String(record.id)).forEach((item) => tx.put(STORE_NAMES.userCrops, { ...item, idParcela: serverId }))
      }
      if (operation.entityType === 'cultivo') {
        datos[STORE_NAMES.userActivities].filter((item) => String(item.cultivoId) === String(record.id)).forEach((item) => tx.put(STORE_NAMES.userActivities, { ...item, cultivoId: serverId }))
      }
      datos[queueStore].filter((item) => item.id !== actual.id && item.status !== 'sincronizado').forEach((item) => {
        const data = remapear(item.data || {})
        if (item.entityType === operation.entityType && item.idLocal === operation.idLocal) data.id = Number(serverId)
        tx.put(queueStore, { ...item, data })
      })
    }
  }
  tx.put(queueStore, { ...actual, status, serverId: confirmado ? String(result.id || record.serverId || '') : actual.serverId, mensajeError, lastAttemptAt: new Date().toISOString() })
  return confirmado
}

async function procesarResultados(userId, operations, response) {
  let sincronizados = 0
  // One entity + queue + relationship remapping commit per confirmed result.
  for (const operation of operations) {
    const result = resultadoParaOperacion(operation, response?.resultados || [])
    const confirmado = await modificarDatosUsuario(userId, [...Object.values(stores), STORE_NAMES.userSyncQueue], (datos, tx) => reconciliarResultado(datos, tx, operation, result))
    if (confirmado) sincronizados += 1
  }
  return { sincronizados, errores: operations.length - sincronizados }
}

async function enviarLotes(userId, settings, automatico) {
  const procesados = new Set()
  let sincronizados = 0
  let errores = 0
  while (true) {
    comprobarPropietario(userId)
    // Select and claim from a fresh snapshot under the same write lock used by
    // local edits. Never overwrite an intent coalesced after a separate read.
    const sending = await modificarDatosUsuario(userId, ALMACENES_VALIDACION, (datos, tx) => {
      comprobarPropietario(userId)
      return prepararLoteValidado(datos, tx, userId, automatico, procesados)
    })
    if (!sending.length) break
    sending.forEach((item) => procesados.add(item.id))
    let response
    try {
      comprobarPropietario(userId)
      response = await enviarLoteSincronizacion({
        idDispositivo: settings.idDispositivo,
        operaciones: sending.map((item) => ({ entidad: item.entityType, idLocal: item.idLocal, operacion: item.operation, fechaCreacion: item.createdAt, datos: item.data || {} })),
      })
    } catch (error) {
      await Promise.all(sending.map((item) => actualizarOperacionUsuario(userId, item.id, {
        status: error.noEnviada ? 'pendiente' : [400, 401, 403, 409].includes(error.status) ? 'error' : 'incierto',
        attempts: error.noEnviada ? item.attempts - 1 : item.attempts,
        // Los errores de envío (ApiError o de cuenta) siempre traen mensaje
        mensajeError: error.message,
      })))
      throw error
    }
    // A storage failure must not replace a server-confirmed result with "pending".
    const result = await procesarResultados(userId, sending, response)
    sincronizados += result.sincronizados
    errores += result.errores
  }
  const pendientes = (await obtenerColaPendiente(userId)).length
  return { sincronizados, errores, pendientes }
}

export async function sincronizarCola(userId, { automatico = false } = {}) {
  const ownerId = String(userId || '')
  comprobarPropietario(ownerId)
  if (!navigator.onLine) throw new Error('Conéctate a Internet para sincronizar tus cambios.')
  if (sincronizacionesActivas.has(ownerId)) return sincronizacionesActivas.get(ownerId)
  const ejecutar = async () => {
    if (!(await obtenerColaPendiente(ownerId)).length) return { sincronizados: 0, errores: 0, pendientes: 0 }
    const settings = await asegurarDispositivo(ownerId)
    if (automatico && (!settings.sincronizarAuto || (settings.soloWifi && esConexionWifi() !== true))) return { omitida: true }
    return enviarLotes(ownerId, settings, automatico)
  }
  const task = (navigator.locks?.request
    ? navigator.locks.request(`agro-sync-${ownerId}`, ejecutar)
    : automatico ? Promise.resolve({ omitida: true }) : ejecutar()
  ).finally(() => {
    sincronizacionesActivas.delete(ownerId)
    window.dispatchEvent(new Event('agro-sync'))
  })
  sincronizacionesActivas.set(ownerId, task)
  return task
}

export async function actualizarPreferenciasSync(userId, preferences) {
  const cambios = validarPreferencias(preferences)
  const settings = await asegurarDispositivo(String(userId))
  comprobarPropietario(userId)
  const updated = await actualizarPreferenciasDispositivo(settings.idDispositivo, {
    sincronizarAuto: cambios.sincronizarAuto ?? settings.sincronizarAuto,
    soloWifi: cambios.soloWifi ?? settings.soloWifi,
    espacioUsadoMb: settings.espacioUsadoMb ?? 0,
  })
  if (updated != null) validarPreferencias(updated, { respuesta: true })
  const saved = { ...settings, ...updated, ...cambios }
  await actualizarAjusteSync(String(userId), saved)
  return saved
}

export const obtenerConteoCola = (userId) => contarRegistrosEnCola(userId)
export function esConexionWifi() {
  const tipo = navigator.connection?.type
  return !tipo || tipo === 'unknown' ? null : tipo === 'wifi' || tipo === 'ethernet'
}
