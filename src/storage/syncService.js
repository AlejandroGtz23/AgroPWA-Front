import {
  STORE_NAMES,
  actualizarOperacionUsuario,
  borrarRegistroUsuario,
  contarRegistrosEnCola,
  guardarRegistroUsuario,
  obtenerRegistrosUsuario,
} from './agroDb.js'
import { obtenerAjusteSync, obtenerColaPendiente, actualizarAjusteSync } from './offlineData.js'
import {
  actualizarPreferenciasDispositivo,
  enviarLoteSincronizacion,
  registrarDispositivo,
} from '../api/sincronizacion.js'

const MAX_LOTE = 100
const MAX_REINTENTOS_AUTOMATICOS = 3
const ordenEntidades = ['parcela', 'cultivo', 'avance', 'fotografia']
const storePorEntidad = {
  parcela: STORE_NAMES.userParcels,
  cultivo: STORE_NAMES.userCrops,
  avance: STORE_NAMES.userActivities,
}
const sincronizacionesActivas = new Map()

function uuidDispositivo(userId) {
  const key = `agro.device.${String(userId)}`
  let id = localStorage.getItem(key)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(key, id)
  }
  return id
}

function nombreDispositivo() {
  const plataforma = navigator.userAgentData?.platform || navigator.platform || 'dispositivo'
  return `AgroPWA · ${plataforma}`.slice(0, 100)
}

async function asegurarDispositivo(userId) {
  const saved = await obtenerAjusteSync(userId)
  if (saved?.idDispositivo) return saved

  const response = await registrarDispositivo({
    identificador: uuidDispositivo(userId),
    nombre: nombreDispositivo(),
  })
  const settings = {
    ...response,
    id: 'settings',
    sincronizarAuto: response.sincronizarAuto ?? true,
    soloWifi: response.soloWifi ?? false,
  }
  await actualizarAjusteSync(userId, settings)
  return settings
}

function compareOperations(a, b) {
  const date = String(a.createdAt || a.fechaCreacion).localeCompare(String(b.createdAt || b.fechaCreacion))
  if (date !== 0) return date
  return ordenEntidades.indexOf(a.entityType) - ordenEntidades.indexOf(b.entityType)
}

async function actualizarRegistroTrasSync(userId, operation, result) {
  const storeName = storePorEntidad[operation.entityType]
  if (!storeName || !result.id) return
  const records = await obtenerRegistrosUsuario(storeName, userId)
  const record = records.find((item) => String(item.localId || item.id) === String(operation.idLocal))
  if (!record) return

  const serverId = String(result.id)
  if (String(record.id) !== serverId) {
    await guardarRegistroUsuario(storeName, userId, {
      ...record,
      id: serverId,
      localId: result.idLocal,
      serverId,
      syncStatus: 'sincronizado',
      estadoSincronizacion: 'Sincronizado',
    })
    await borrarRegistroUsuario(storeName, userId, record.id)
  } else {
    await guardarRegistroUsuario(storeName, userId, {
      ...record,
      localId: result.idLocal,
      serverId,
      syncStatus: 'sincronizado',
      estadoSincronizacion: 'Sincronizado',
    })
  }

  if (operation.entityType === 'cultivo') {
    const activities = await obtenerRegistrosUsuario(STORE_NAMES.userActivities, userId)
    await Promise.all(activities
      .filter((activity) => String(activity.cultivoId) === String(record.id))
      .map((activity) => guardarRegistroUsuario(STORE_NAMES.userActivities, userId, { ...activity, cultivoId: serverId })))
  }
}

async function procesarResultados(userId, operations, response) {
  const results = response?.resultados || []
  for (let index = 0; index < operations.length; index += 1) {
    const operation = operations[index]
    const result = results.find((item) => String(item.idLocal) === String(operation.idLocal))
    if (!result) {
      await actualizarOperacionUsuario(userId, operation.id, {
        status: 'error',
        mensajeError: 'El servidor no devolvió el resultado de esta operación.',
      })
      continue
    }

    const success = result.estado === 'sincronizado'
    await actualizarOperacionUsuario(userId, operation.id, {
      status: success ? 'sincronizado' : 'error',
      serverId: result.id ? String(result.id) : null,
      mensajeError: result.mensajeError || null,
      lastAttemptAt: new Date().toISOString(),
    })
    if (success && operation.operation === 'eliminar' && operation.entityType === 'cultivo') {
      const records = await obtenerRegistrosUsuario(STORE_NAMES.userCrops, userId)
      const crop = records.find((item) => String(item.localId || item.id) === String(operation.idLocal))
      if (crop) {
        const activities = await obtenerRegistrosUsuario(STORE_NAMES.userActivities, userId)
        await Promise.all(activities.filter((activity) => String(activity.cultivoId) === String(crop.id))
          .map((activity) => borrarRegistroUsuario(STORE_NAMES.userActivities, userId, activity.id)))
        await borrarRegistroUsuario(STORE_NAMES.userCrops, userId, crop.id)
      }
    } else if (success) await actualizarRegistroTrasSync(userId, operation, result)
    if (!success && storePorEntidad[operation.entityType]) {
      const record = (await obtenerRegistrosUsuario(storePorEntidad[operation.entityType], userId))
        .find((item) => String(item.localId || item.id) === String(operation.idLocal))
      if (record) {
        await guardarRegistroUsuario(storePorEntidad[operation.entityType], userId, {
          ...record,
          syncStatus: 'error',
          estadoSincronizacion: 'Error',
          mensajeError: result.mensajeError || 'No se pudo sincronizar este registro.',
        })
      }
    }
  }
}

async function enviarLotes(userId, idDispositivo, queue, automatico) {
  const candidatos = queue
    .filter((operation) => operation.status !== 'sincronizado')
    .filter((operation) => !automatico || Number(operation.autoAttempts || 0) < MAX_REINTENTOS_AUTOMATICOS)
    .sort(compareOperations)
  let sincronizados = 0
  let errores = 0

  for (let index = 0; index < candidatos.length; index += MAX_LOTE) {
    const chunk = candidatos.slice(index, index + MAX_LOTE)
    const sending = chunk.map((operation) => ({
      ...operation,
      attempts: Number(operation.attempts || 0) + 1,
      autoAttempts: Number(operation.autoAttempts || 0) + (automatico ? 1 : 0),
      status: 'sincronizando',
      lastAttemptAt: new Date().toISOString(),
    }))
    await Promise.all(sending.map((operation) => guardarRegistroUsuario(STORE_NAMES.userSyncQueue, userId, operation)))

    try {
      const response = await enviarLoteSincronizacion({
        idDispositivo,
        operaciones: sending.map((operation) => ({
          entidad: operation.entityType,
          idLocal: operation.idLocal,
          operacion: operation.operation,
          fechaCreacion: operation.createdAt,
          datos: operation.data || {},
        })),
      })
      await procesarResultados(userId, sending, response)
      sincronizados += Number(response?.sincronizados || 0)
      errores += Number(response?.errores || 0)
    } catch (error) {
      await Promise.all(sending.map((operation) => actualizarOperacionUsuario(userId, operation.id, {
        status: error.status === 401 ? 'error' : 'pendiente',
        mensajeError: error.message || 'No se pudo conectar para sincronizar. Se puede reintentar sin duplicar.',
        lastAttemptAt: new Date().toISOString(),
      })))
      throw error
    }
  }
  return { sincronizados, errores }
}

export async function sincronizarCola(userId, { automatico = false } = {}) {
  const ownerId = String(userId || '')
  if (!ownerId) throw new Error('No se pudo identificar la cuenta para sincronizar.')
  if (!navigator.onLine) throw new Error('Conéctate a Internet para sincronizar tus cambios.')
  if (sincronizacionesActivas.has(ownerId)) return sincronizacionesActivas.get(ownerId)

  const task = (async () => {
    const settings = await asegurarDispositivo(ownerId)
    if (automatico && !settings.sincronizarAuto) return { sincronizados: 0, errores: 0, omitida: true }
    if (automatico && settings.soloWifi && !esConexionWifi()) return { sincronizados: 0, errores: 0, omitida: true }
    const queue = await obtenerColaPendiente(ownerId)
    if (!queue.length) return { sincronizados: 0, errores: 0 }
    return enviarLotes(ownerId, settings.idDispositivo, queue, automatico)
  })().finally(() => {
    sincronizacionesActivas.delete(ownerId)
    window.dispatchEvent(new CustomEvent('agro-sync'))
  })

  sincronizacionesActivas.set(ownerId, task)
  return task
}

export async function actualizarPreferenciasSync(userId, preferences) {
  const settings = await asegurarDispositivo(String(userId))
  const updated = await actualizarPreferenciasDispositivo(settings.idDispositivo, {
    sincronizarAuto: preferences.sincronizarAuto ?? settings.sincronizarAuto,
    soloWifi: preferences.soloWifi ?? settings.soloWifi,
    espacioUsadoMb: preferences.espacioUsadoMb ?? settings.espacioUsadoMb ?? 0,
  })
  await actualizarAjusteSync(String(userId), { ...settings, ...updated, ...preferences, id: 'settings' })
  return { ...settings, ...updated, ...preferences }
}

export async function obtenerConteoCola(userId) {
  return contarRegistrosEnCola(userId)
}

export function esConexionWifi() {
  const tipo = navigator.connection?.type
  return tipo === 'wifi' || tipo === 'ethernet'
}
