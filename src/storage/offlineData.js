import {
  STORE_NAMES,
  guardarRegistroUsuario,
  obtenerRegistroUsuario,
  obtenerRegistrosUsuario,
  borrarRegistroUsuario,
  modificarDatosUsuario,
} from './agroDb.js'
import { obtenerSesion, tieneAccesoOffline } from '../auth/sesion.js'
import { ALMACENES_DOMINIO, ALMACENES_VALIDACION, datosRegistroDominio, exigirOperacionValida } from '../validation/operaciones.js'

const normalizarId = (value) => String(value)
export const tieneCambiosLocales = (record) => record && record.syncStatus && record.syncStatus !== 'sincronizado'

export async function cachearRegistros(userId, store, elementos) {
  return modificarDatosUsuario(userId, [store], (datos, tx) => {
    for (const item of elementos) {
      const existing = datos[store].find((record) => String(record.id) === String(item.id) || (item.idLocal && record.localId === item.idLocal))
      if (tieneCambiosLocales(existing)) continue
      tx.put(store, {
        ...existing, ...item, id: normalizarId(item.id),
        localId: item.idLocal || item.localId || existing?.localId || null,
        serverId: item.serverId || item.id, cachedAt: new Date().toISOString(),
        syncStatus: 'sincronizado',
      })
    }
  })
}

export function combinarPendientes(elementos, locales) {
  const pendientes = locales.filter(tieneCambiosLocales)
  const ids = new Set(pendientes.flatMap((record) => [String(record.id), String(record.serverId)]))
  return [...elementos.filter((item) => !ids.has(String(item.id))), ...pendientes]
    .filter((item) => item.syncStatus !== 'pendiente_eliminacion')
}

export function guardarCatalogoOffline(userId, tipo, elementos) {
  return guardarRegistroUsuario(STORE_NAMES.userCatalogs, userId, {
    id: tipo,
    catalogType: tipo,
    elementos,
    cachedAt: new Date().toISOString(),
  })
}

export async function obtenerCatalogoOffline(userId, tipo) {
  const record = await obtenerRegistroUsuario(STORE_NAMES.userCatalogs, userId, tipo)
  return record?.elementos || null
}

export function guardarResumenOffline(userId, resumen) {
  return guardarRegistroUsuario(STORE_NAMES.userDashboard, userId, {
    id: 'resumen',
    resumen,
    cachedAt: new Date().toISOString(),
  })
}

export async function obtenerResumenOffline(userId) {
  const record = await obtenerRegistroUsuario(STORE_NAMES.userDashboard, userId, 'resumen')
  return record?.resumen || null
}

export async function cachearParcelas(userId, parcelas) {
  await cachearRegistros(userId, STORE_NAMES.userParcels, parcelas)
  return parcelas
}

export async function listarParcelasOffline(userId) {
  return obtenerRegistrosUsuario(STORE_NAMES.userParcels, userId)
}

export function obtenerParcelaOffline(userId, id) {
  return obtenerRegistroUsuario(STORE_NAMES.userParcels, userId, id)
}

export async function cachearCultivos(userId, elementos) {
  await cachearRegistros(userId, STORE_NAMES.userCrops, elementos)
  return elementos
}

export async function cachearDetalleCultivo(userId, detalle) {
  await cachearRegistros(userId, STORE_NAMES.userCrops, [{ ...detalle.cultivo, detalleCacheado: true }])
  await cachearRegistros(userId, STORE_NAMES.userActivities, (detalle.avances || []).map((avance) => ({
    ...avance,
    id: normalizarId(avance.id),
    localId: avance.idLocal || avance.localId || null,
    serverId: avance.serverId || avance.id,
    cultivoId: normalizarId(detalle.cultivo.id),
    syncStatus: avance.syncStatus || 'sincronizado',
  })))
  return detalle
}

export async function obtenerDetalleCultivoOffline(userId, id) {
  const cultivo = await obtenerRegistroUsuario(STORE_NAMES.userCrops, userId, id) || (await obtenerRegistrosUsuario(STORE_NAMES.userCrops, userId)).find((item) => item.localId === String(id))
  if (!cultivo) return null
  const avancesUsuario = await obtenerRegistrosUsuario(STORE_NAMES.userActivities, userId)
  const avances = avancesUsuario
    .filter((avance) => String(avance.cultivoId) === String(cultivo.id))
    .sort((a, b) => String(b.fechaActividad || '').localeCompare(String(a.fechaActividad || '')))
  return {
    cultivo,
    avances,
    fotografias: [],
    totales: { avances: avances.length, fotografias: 0 },
    desdeCache: Boolean(cultivo.detalleCacheado),
  }
}

export function guardarCambioOffline(userId, storeName, record, operation) {
  if (String(userId) !== String(obtenerSesion()?.usuario?.id)) return Promise.reject(new Error('La cuenta cambió. No se guardaron datos de otra cuenta.'))
  if (!tieneAccesoOffline()) return Promise.reject(new Error('El acceso local venció. Conserva tus entradas e inicia sesión con Agro antes de guardar en el dispositivo.'))
  if (ALMACENES_DOMINIO[operation.entityType] !== storeName) return Promise.reject(new Error('La entidad no coincide con su almacén de datos.'))
  const idLocal = operation.idLocal || record.localId || crypto.randomUUID()
  const stores = ALMACENES_VALIDACION
  return modificarDatosUsuario(userId, stores, (datos, tx) => {
    if (String(userId) !== String(obtenerSesion()?.usuario?.id) || !tieneAccesoOffline()) throw new Error('La cuenta o el acceso local cambió. No se guardaron cambios.')
    const existente = datos[storeName].find((item) => String(item.id) === String(record.id) || item.localId === idLocal)
    if (operation.operation !== 'crear' && !existente) throw new Error('El registro no está disponible en esta cuenta. No se guardaron cambios.')
    const contexto = { ...datos, [storeName]: [...datos[storeName].filter((item) => item !== existente), { ...record, localId: idLocal }] }
    exigirOperacionValida({ ...operation, idLocal }, contexto, userId)
    if (operation.operation !== 'eliminar') exigirOperacionValida({ entityType: operation.entityType, operation: 'crear', idLocal, data: datosRegistroDominio(record, operation.entityType) }, contexto, userId)
    const anteriores = datos[STORE_NAMES.userSyncQueue].filter((item) => item.entityType === operation.entityType && item.idLocal === idLocal && item.status !== 'sincronizado')
    if (anteriores.some((item) => item.attempts > 0)) {
      throw new Error('Hay una operación enviada pendiente de confirmar para este registro. Revisa Sincronización antes de modificarlo otra vez.')
    }
    const anterior = anteriores.find((item) => item.operation === 'crear') || anteriores[0]
    if (anterior?.operation === 'crear' && operation.operation === 'eliminar') {
      const avances = (datos[STORE_NAMES.userActivities] || []).filter((item) => String(item.cultivoId) === String(record.id))
      const ids = new Set(avances.map((item) => item.localId))
      datos[STORE_NAMES.userSyncQueue].filter((item) => item.idLocal === idLocal || (item.entityType === 'avance' && ids.has(item.idLocal))).forEach((item) => tx.delete(STORE_NAMES.userSyncQueue, item.id))
      avances.forEach((item) => tx.delete(STORE_NAMES.userActivities, item.id))
      tx.delete(storeName, record.id)
      return { cancelada: true }
    }
    const siguiente = {
      ...anterior, ...operation,
      id: anterior?.id || operation.queueId || crypto.randomUUID(),
      idLocal, status: operation.status || 'pendiente', attempts: operation.status === 'incierto' ? 1 : 0,
      createdAt: anterior?.createdAt || operation.createdAt || new Date().toISOString(),
    }
    // Editing an unsent creation updates that same intent, not a second write.
    if (anterior?.operation === 'crear' && operation.operation === 'editar') {
      siguiente.operation = 'crear'
      siguiente.data = { ...anterior.data, ...operation.data }
      delete siguiente.data.id
    }
    // Validate the effective coalesced intent as well, before any put/delete.
    exigirOperacionValida(siguiente, contexto, userId)
    delete siguiente.validacionLocal
    delete siguiente.mensajeError
    anteriores.filter((item) => item.id !== siguiente.id).forEach((item) => tx.delete(STORE_NAMES.userSyncQueue, item.id))
    const syncStatus = record.syncStatus || 'pendiente'
    const guardado = tx.put(storeName, { ...record, localId: idLocal, syncStatus, estadoSincronizacion: syncStatus === 'incierto' ? 'Resultado incierto' : syncStatus === 'pendiente_eliminacion' ? 'Eliminación pendiente' : 'Pendiente' })
    tx.put(STORE_NAMES.userSyncQueue, siguiente)
    return { record: guardado, operation: siguiente }
  })
}

export function listarColaOffline(userId) {
  return obtenerRegistrosUsuario(STORE_NAMES.userSyncQueue, userId)
}

export async function obtenerColaPendiente(userId) {
  return (await listarColaOffline(userId))
    .filter((operation) => operation.status !== 'sincronizado')
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
}

export async function actualizarAjusteSync(userId, settings) {
  const current = await obtenerRegistroUsuario(STORE_NAMES.userSyncSettings, userId, 'settings')
  return guardarRegistroUsuario(STORE_NAMES.userSyncSettings, userId, {
    ...current,
    ...settings,
    id: 'settings',
  })
}

export function obtenerAjusteSync(userId) {
  return obtenerRegistroUsuario(STORE_NAMES.userSyncSettings, userId, 'settings')
}

export async function borrarCultivoOffline(userId, id) {
  await borrarRegistroUsuario(STORE_NAMES.userCrops, userId, id)
  const actividades = await obtenerRegistrosUsuario(STORE_NAMES.userActivities, userId)
  await Promise.all(actividades
    .filter((avance) => String(avance.cultivoId) === String(id))
    .map((avance) => borrarRegistroUsuario(STORE_NAMES.userActivities, userId, avance.id)))
}
