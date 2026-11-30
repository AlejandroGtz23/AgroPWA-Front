import {
  STORE_NAMES,
  guardarRegistroUsuario,
  guardarOperacionUsuario,
  obtenerRegistroUsuario,
  obtenerRegistrosUsuario,
  borrarRegistroUsuario,
} from './agroDb.js'

const normalizarId = (value) => String(value)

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
  await Promise.all(parcelas.map(async (parcela) => {
    const id = normalizarId(parcela.id)
    const existing = await obtenerRegistroUsuario(STORE_NAMES.userParcels, userId, id)
    if (existing && ['pendiente', 'error', 'pendiente_eliminacion'].includes(existing.syncStatus)) return
    return guardarRegistroUsuario(STORE_NAMES.userParcels, userId, {
      ...parcela,
      id,
      localId: parcela.idLocal || parcela.localId || existing?.localId || null,
      serverId: parcela.serverId || parcela.id,
      syncStatus: parcela.syncStatus || 'sincronizado',
    })
  }))
  return parcelas
}

export async function listarParcelasOffline(userId) {
  return obtenerRegistrosUsuario(STORE_NAMES.userParcels, userId)
}

export function obtenerParcelaOffline(userId, id) {
  return obtenerRegistroUsuario(STORE_NAMES.userParcels, userId, id)
}

export async function cachearCultivos(userId, elementos) {
  await Promise.all(elementos.map(async (cultivo) => {
    const id = normalizarId(cultivo.id)
    const existing = await obtenerRegistroUsuario(STORE_NAMES.userCrops, userId, id)
    if (existing && ['pendiente', 'error', 'pendiente_eliminacion'].includes(existing.syncStatus)) return
    return guardarRegistroUsuario(STORE_NAMES.userCrops, userId, {
      ...cultivo,
      id,
      localId: cultivo.idLocal || cultivo.localId || existing?.localId || null,
      serverId: cultivo.serverId || cultivo.id,
      syncStatus: cultivo.syncStatus || cultivo.estadoSincronizacion || 'sincronizado',
    })
  }))
  return elementos
}

export async function cachearDetalleCultivo(userId, detalle) {
  const existing = await obtenerRegistroUsuario(STORE_NAMES.userCrops, userId, normalizarId(detalle.cultivo.id))
  const cultivo = {
    ...detalle.cultivo,
    id: normalizarId(detalle.cultivo.id),
    localId: detalle.cultivo.idLocal || detalle.cultivo.localId || null,
    serverId: detalle.cultivo.serverId || detalle.cultivo.id,
    syncStatus: detalle.cultivo.syncStatus || detalle.cultivo.estadoSincronizacion || 'sincronizado',
    detalleCacheado: true,
  }
  if (!existing || !['pendiente', 'error', 'pendiente_eliminacion'].includes(existing.syncStatus)) {
    await guardarRegistroUsuario(STORE_NAMES.userCrops, userId, {
      ...cultivo,
      localId: cultivo.localId || existing?.localId || null,
    })
  }
  await Promise.all((detalle.avances || []).map((avance) => guardarRegistroUsuario(STORE_NAMES.userActivities, userId, {
    ...avance,
    id: normalizarId(avance.id),
    localId: avance.idLocal || avance.localId || null,
    serverId: avance.serverId || avance.id,
    cultivoId: normalizarId(cultivo.id),
    syncStatus: avance.syncStatus || 'sincronizado',
  })))
  return detalle
}

export async function obtenerDetalleCultivoOffline(userId, id) {
  const cultivo = await obtenerRegistroUsuario(STORE_NAMES.userCrops, userId, id)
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
  const idLocal = operation.idLocal || record.localId || crypto.randomUUID()
  return guardarOperacionUsuario(userId, storeName, {
    ...record,
    localId: idLocal,
    syncStatus: record.syncStatus || 'pendiente',
  }, {
    ...operation,
    id: operation.queueId || crypto.randomUUID(),
    idLocal,
    createdAt: operation.createdAt || new Date().toISOString(),
  })
}

export function listarColaOffline(userId) {
  return obtenerRegistrosUsuario(STORE_NAMES.userSyncQueue, userId)
}

export async function obtenerColaPendiente(userId) {
  return (await listarColaOffline(userId))
    .filter((operation) => ['pendiente', 'error', 'sincronizando'].includes(operation.status))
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
