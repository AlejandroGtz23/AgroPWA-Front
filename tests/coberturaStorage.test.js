// Almacenamiento local (IndexedDB), datos offline y cola de sincronización.
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { IDBFactory } from 'fake-indexeddb'
import {
  STORE_NAMES, DATABASE_NAME, openAgroDatabase, saveRecord, getRecord, deleteRecord,
  guardarRegistroUsuario, guardarOperacionUsuario, obtenerRegistroUsuario, obtenerRegistrosUsuario,
  borrarRegistroUsuario, actualizarOperacionUsuario, contarRegistrosEnCola, modificarDatosUsuario,
} from '../src/storage/agroDb.js'
import {
  tieneCambiosLocales, cachearRegistros, combinarPendientes, guardarCatalogoOffline, obtenerCatalogoOffline,
  guardarResumenOffline, obtenerResumenOffline, cachearParcelas, listarParcelasOffline, obtenerParcelaOffline,
  cachearCultivos, cachearDetalleCultivo, obtenerDetalleCultivoOffline, guardarCambioOffline, listarColaOffline,
  obtenerColaPendiente, actualizarAjusteSync, obtenerAjusteSync, borrarCultivoOffline,
} from '../src/storage/offlineData.js'
import { actualizarPreferenciasSync, esConexionWifi, obtenerConteoCola, reconciliarResultado, seleccionarLote, sincronizarCola } from '../src/storage/syncService.js'
import { leerConCopia } from '../src/storage/lecturaLocal.js'
import { deshacerEliminacionCultivo, observarEliminaciones, observarResultadoEliminacion, programarEliminacionCultivo, TIEMPO_DESHACER_ELIMINACION_MS } from '../src/components/cultivos/gestorEliminacion.js'
import { guardarSesion, limpiarSesion } from '../src/auth/sesion.js'
import { registrarEstadoApi } from '../src/api/conectividad.js'

class Storage {
  values = new Map()
  getItem(key) { return this.values.get(key) ?? null }
  setItem(key, value) { this.values.set(key, value) }
  removeItem(key) { this.values.delete(key) }
}
globalThis.window = new EventTarget()
globalThis.sessionStorage = new Storage()
globalThis.localStorage = new Storage()
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true })

const U = 'u1'
const iniciar = (usuario = U, minutos = 10) => guardarSesion({
  accessToken: 'a', refreshToken: 'r', expiraUtc: new Date(Date.now() + minutos * 60000).toISOString(), usuario: { id: usuario },
}, true)
const json = (body, status = 200) => new Response(JSON.stringify(body), { status })
let llamadas = []
const responder = (fn) => { llamadas = []; globalThis.fetch = async (url, options = {}) => { llamadas.push({ url, options }); return fn(String(url), options) } }

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  sessionStorage.values.clear()
  localStorage.values.clear()
  navigator.onLine = true
  delete navigator.locks
  delete navigator.connection
  registrarEstadoApi('desconocida')
  iniciar()
})

// IndexedDB simulada donde cada petición y transacción falla.
function bdFallida(errorTx = null) {
  return {
    open() {
      const request = {}
      queueMicrotask(() => {
        request.result = {
          close() {},
          transaction() {
            const tx = { error: errorTx, abort() {} }
            const peticion = () => {
              const r = { error: new Error('peticion') }
              queueMicrotask(() => { r.onerror?.(); tx.onerror?.(); tx.onabort?.() })
              return r
            }
            const store = { put: peticion, get: peticion, delete: peticion, getAll: peticion, index: () => store }
            tx.objectStore = () => store
            return tx
          },
        }
        request.onsuccess()
      })
      return request
    },
  }
}

test('agroDb: almacenes genéricos con y sin id', async () => {
  const guardado = await saveRecord(STORE_NAMES.crops, { nombre: 'x' })
  assert.ok(guardado.id && guardado.createdAt)
  const conId = await saveRecord(STORE_NAMES.crops, { id: 'c1', createdAt: '2026-01-01' })
  assert.equal(conId.createdAt, '2026-01-01')
  assert.equal((await getRecord(STORE_NAMES.crops, 'c1')).id, 'c1')
  await deleteRecord(STORE_NAMES.crops, 'c1')
  assert.equal(await getRecord(STORE_NAMES.crops, 'c1'), undefined)
  await assert.rejects(saveRecord('otro', {}), /no válido/)
})

test('agroDb: registros por usuario, cola y conteo', async () => {
  await assert.rejects(guardarRegistroUsuario('otro', U, { id: 1 }), /usuario no válido/)
  await assert.rejects(guardarRegistroUsuario(STORE_NAMES.userCrops, null, { id: 1 }), /Se requiere una cuenta/)
  await assert.rejects(guardarRegistroUsuario(STORE_NAMES.userCrops, '  ', { id: 1 }), /Se requiere una cuenta/)
  await guardarRegistroUsuario(STORE_NAMES.userCrops, U, { id: 1, nombre: 'A' })
  assert.equal((await obtenerRegistroUsuario(STORE_NAMES.userCrops, U, 1)).nombre, 'A')
  assert.equal((await obtenerRegistrosUsuario(STORE_NAMES.userCrops, U)).length, 1)
  await borrarRegistroUsuario(STORE_NAMES.userCrops, U, 1)
  assert.equal((await obtenerRegistrosUsuario(STORE_NAMES.userCrops, U)).length, 0)

  const sinDatos = await guardarOperacionUsuario(U, STORE_NAMES.userCrops, { id: 2 }, { id: 'op1' })
  assert.equal(sinDatos.operation.status, 'pendiente')
  assert.equal(sinDatos.operation.attempts, 0)
  const conDatos = await guardarOperacionUsuario(U, STORE_NAMES.userCrops, { id: 3 }, { id: 'op2', status: 'sincronizado', createdAt: '2026-01-01', attempts: 2 })
  assert.equal(conDatos.operation.attempts, 2)
  assert.equal(await contarRegistrosEnCola(U), 1)
  assert.equal(await actualizarOperacionUsuario(U, 'nada', {}), undefined)
  assert.equal((await actualizarOperacionUsuario(U, 'op1', { status: 'error' })).status, 'error')
})

test('agroDb: transacción atómica con evento, borrado y error del callback', async () => {
  let eventos = 0
  window.addEventListener('agro-datos', () => { eventos += 1 })
  const resultado = await modificarDatosUsuario(U, [STORE_NAMES.userCrops, STORE_NAMES.userParcels], (datos, tx) => {
    tx.put(STORE_NAMES.userCrops, { id: 1 })
    tx.delete(STORE_NAMES.userParcels, 9)
    return Object.keys(datos).length
  })
  assert.equal(resultado, 2)
  assert.equal(eventos, 1)
  await assert.rejects(modificarDatosUsuario(U, [STORE_NAMES.userCrops], () => { throw new Error('mío') }), /mío/)
  await assert.rejects(modificarDatosUsuario(U, ['otro'], () => {}), /usuario no válido/)
})

test('agroDb: apertura bloqueada, cambio de versión y versión superior', async () => {
  // Una pestaña con la versión 1 abierta bloquea la actualización.
  const vieja = await new Promise((resolve) => { const r = indexedDB.open(DATABASE_NAME, 1); r.onsuccess = () => resolve(r.result) })
  const bloqueada = openAgroDatabase()
  await assert.rejects(bloqueada, /Otra pestaña/)
  vieja.close()
  await new Promise((resolve) => setTimeout(resolve, 20))

  // Otra pestaña con una versión nueva cierra esta conexión.
  const actual = await openAgroDatabase()
  const nueva = await new Promise((resolve) => { const r = indexedDB.open(DATABASE_NAME, 3); r.onsuccess = () => resolve(r.result) })
  nueva.close()
  assert.ok(actual)
  await assert.rejects(openAgroDatabase())
})

test('agroDb: errores de petición y de transacción', async () => {
  for (const errorTx of [null, new Error('tx')]) {
    globalThis.indexedDB = bdFallida(errorTx)
    await assert.rejects(saveRecord(STORE_NAMES.crops, { id: 1 }))
    await assert.rejects(getRecord(STORE_NAMES.crops, 1))
    await assert.rejects(deleteRecord(STORE_NAMES.crops, 1))
    await assert.rejects(guardarRegistroUsuario(STORE_NAMES.userCrops, U, { id: 1 }))
    await assert.rejects(guardarOperacionUsuario(U, STORE_NAMES.userCrops, { id: 1 }, { id: 2 }))
    await assert.rejects(obtenerRegistroUsuario(STORE_NAMES.userCrops, U, 1))
    await assert.rejects(obtenerRegistrosUsuario(STORE_NAMES.userCrops, U))
    await assert.rejects(borrarRegistroUsuario(STORE_NAMES.userCrops, U, 1))
    await assert.rejects(contarRegistrosEnCola(U))
    await assert.rejects(modificarDatosUsuario(U, [STORE_NAMES.userCrops], () => {}))
  }
})

test('lecturaLocal: red, caché y copia local', async () => {
  const local = async () => 'local'
  assert.equal(await leerConCopia({ solicitar: async () => 'red', leerLocal: local }), 'red')
  assert.equal(await leerConCopia({ solicitar: async () => 'red', leerLocal: local, cachear: async (d) => `${d}+` }), 'red+')
  const abortado = new AbortController()
  abortado.abort()
  assert.equal(await leerConCopia({ solicitar: async () => 'red', leerLocal: local, signal: abortado.signal }), 'red')
  assert.equal(await leerConCopia({ solicitar: async () => 'red', leerLocal: local, soloLocal: true }), 'local')
  await assert.rejects(leerConCopia({ solicitar: async () => 'red', leerLocal: async () => null, soloLocal: true }), /No hay copia local/)
  await assert.rejects(leerConCopia({ solicitar: async () => { throw new Error('x') }, leerLocal: local }), /x/)
  await assert.rejects(leerConCopia({ solicitar: async () => { throw new Error('x') }, leerLocal: local, signal: abortado.signal }), /x/)
  const tarde = new AbortController()
  await assert.rejects(leerConCopia({ solicitar: async () => 'red', soloLocal: true, leerLocal: async () => { tarde.abort(); return 'local' }, signal: tarde.signal }))
})

test('offlineData: caché de registros, catálogos y resumen', async () => {
  assert.equal(Boolean(tieneCambiosLocales(null)), false)
  assert.equal(tieneCambiosLocales({ syncStatus: 'pendiente' }), true)
  await cachearRegistros(U, STORE_NAMES.userCrops, [{ id: 1, idLocal: 'l1' }, { id: 2 }])
  await guardarRegistroUsuario(STORE_NAMES.userCrops, U, { id: 3, localId: 'l3', syncStatus: 'pendiente' })
  await cachearRegistros(U, STORE_NAMES.userCrops, [{ id: 10, idLocal: 'l1', serverId: '10' }, { id: 2, localId: 'x' }, { id: 3, nombre: 'ignorado' }])
  await cachearRegistros(U, STORE_NAMES.userCrops, [{ id: 2 }])
  const cultivos = await obtenerRegistrosUsuario(STORE_NAMES.userCrops, U)
  assert.equal(cultivos.find((c) => c.id === '3').nombre, undefined)
  assert.equal(cultivos.find((c) => c.id === '2').localId, 'x')
  assert.deepEqual(combinarPendientes([{ id: 3 }, { id: 4 }], [{ id: 'l3', serverId: 3, syncStatus: 'pendiente' }, { id: 5, syncStatus: 'pendiente_eliminacion' }]).map((i) => String(i.id)), ['4', 'l3'])

  assert.equal(await obtenerCatalogoOffline(U, 'tipos'), null)
  await guardarCatalogoOffline(U, 'tipos', [{ id: 1 }])
  assert.deepEqual(await obtenerCatalogoOffline(U, 'tipos'), [{ id: 1 }])
  assert.equal(await obtenerResumenOffline(U), null)
  await guardarResumenOffline(U, { total: 1 })
  assert.deepEqual(await obtenerResumenOffline(U), { total: 1 })

  assert.deepEqual(await cachearParcelas(U, [{ id: 5 }]), [{ id: 5 }])
  assert.equal((await listarParcelasOffline(U)).length, 1)
  assert.equal((await obtenerParcelaOffline(U, 5)).id, '5')
  assert.equal((await cachearCultivos(U, [{ id: 20 }])).length, 1)
})

test('offlineData: detalle de cultivo y borrado con avances', async () => {
  await cachearDetalleCultivo(U, { cultivo: { id: 30 } })
  await cachearDetalleCultivo(U, { cultivo: { id: 31, idLocal: 'l31' }, avances: [
    { id: 1, idLocal: 'a1', fechaActividad: '2026-01-01' }, { id: 2, localId: 'a2', serverId: 2, syncStatus: 'pendiente' }, { id: 3, fechaActividad: '2026-02-01' },
  ] })
  const detalle = await obtenerDetalleCultivoOffline(U, 31)
  assert.deepEqual(detalle.avances.map((a) => a.id), ['3', '1', '2'])
  assert.equal(detalle.desdeCache, true)
  assert.equal((await obtenerDetalleCultivoOffline(U, 'l31')).cultivo.id, '31')
  assert.equal(await obtenerDetalleCultivoOffline(U, 'nada'), null)
  await guardarRegistroUsuario(STORE_NAMES.userCrops, U, { id: 40 })
  assert.equal((await obtenerDetalleCultivoOffline(U, 40)).desdeCache, false)
  await borrarCultivoOffline(U, 31)
  assert.equal((await obtenerRegistrosUsuario(STORE_NAMES.userActivities, U)).length, 0)
})

const parcela = (extra = {}) => ({ id: 'p-local', nombre: 'Norte', superficieHa: 1.5, ubicacionReferencia: null, ...extra })
const opParcela = (operation, extra = {}) => ({ entityType: 'parcela', operation, data: { nombre: 'Norte', superficieHa: 1.5, ubicacionReferencia: null }, ...extra })

test('offlineData: guardar cambios offline, coalescer y cancelar', async () => {
  await assert.rejects(guardarCambioOffline('otro', STORE_NAMES.userParcels, parcela(), opParcela('crear')), /La cuenta cambió/)
  await assert.rejects(guardarCambioOffline(U, STORE_NAMES.userCrops, parcela(), opParcela('crear')), /no coincide/)
  await assert.rejects(guardarCambioOffline(U, STORE_NAMES.userParcels, parcela(), opParcela('editar', { idLocal: 'p-1' })), /no está disponible/)

  const creada = await guardarCambioOffline(U, STORE_NAMES.userParcels, parcela(), opParcela('crear', { idLocal: 'p-1', queueId: 'cola-1' }))
  assert.equal(creada.operation.id, 'cola-1')
  assert.equal(creada.record.estadoSincronizacion, 'Pendiente')
  const editada = await guardarCambioOffline(U, STORE_NAMES.userParcels, parcela({ nombre: 'Sur', localId: 'p-1' }), opParcela('editar', { data: { nombre: 'Sur', superficieHa: 2, id: undefined } }))
  assert.equal(editada.operation.operation, 'crear')
  assert.equal(editada.operation.data.nombre, 'Sur')

  // Cancelar una creación sin enviar borra también avances y su cola.
  await guardarRegistroUsuario(STORE_NAMES.userActivities, U, { id: 'av', localId: 'av-l', cultivoId: 'p-local' })
  await guardarRegistroUsuario(STORE_NAMES.userSyncQueue, U, { id: 'cola-av', entityType: 'avance', idLocal: 'av-l', status: 'pendiente' })
  const cancelada = await guardarCambioOffline(U, STORE_NAMES.userParcels, parcela({ localId: 'p-1' }), opParcela('eliminar', { idLocal: 'p-1', data: {} }))
  assert.deepEqual(cancelada, { cancelada: true })
  assert.equal((await listarColaOffline(U)).length, 0)
})

test('offlineData: estados incierto, eliminación pendiente, intentos y acceso', async () => {
  await guardarRegistroUsuario(STORE_NAMES.userParcels, U, { id: '5', serverId: '5', localId: 'p-5', nombre: 'Norte', superficieHa: 1.5 })
  const incierta = await guardarCambioOffline(U, STORE_NAMES.userParcels, parcela({ id: '5', serverId: '5', syncStatus: 'incierto' }), opParcela('editar', { idLocal: 'p-5', status: 'incierto', createdAt: '2026-01-01', data: { id: 5, nombre: 'Norte', superficieHa: 1.5 } }))
  assert.equal(incierta.operation.attempts, 1)
  assert.equal(incierta.record.estadoSincronizacion, 'Resultado incierto')
  await assert.rejects(guardarCambioOffline(U, STORE_NAMES.userParcels, parcela({ id: '5' }), opParcela('editar', { idLocal: 'p-5', data: { id: 5, nombre: 'Norte', superficieHa: 1.5 } })), /pendiente de confirmar/)

  await guardarRegistroUsuario(STORE_NAMES.userParcels, U, { id: '6', serverId: '6', localId: 'p-6', nombre: 'Este', superficieHa: 1 })
  const eliminar = await guardarCambioOffline(U, STORE_NAMES.userParcels, { id: '6', localId: 'p-6', syncStatus: 'pendiente_eliminacion' }, opParcela('eliminar', { data: { id: 6 } }))
  assert.equal(eliminar.record.estadoSincronizacion, 'Eliminación pendiente')

  const pendiente = guardarCambioOffline(U, STORE_NAMES.userParcels, parcela(), opParcela('crear'))
  limpiarSesion()
  await assert.rejects(pendiente, /cambió/)
  guardarSesion({ accessToken: 'a', refreshToken: 'r', expiraUtc: new Date(Date.now() + 60000).toISOString(), usuario: { id: U }, }, false)
  sessionStorage.setItem('agro.sesion', JSON.stringify({ ...JSON.parse(sessionStorage.getItem('agro.sesion')), accesoOfflineHasta: '2000-01-01' }))
  await assert.rejects(guardarCambioOffline(U, STORE_NAMES.userParcels, parcela(), opParcela('crear')), /acceso local venció/)
})

test('offlineData: cola pendiente ordenada y ajustes', async () => {
  await guardarRegistroUsuario(STORE_NAMES.userSyncQueue, U, { id: 'b', status: 'pendiente', createdAt: '2026-02-01' })
  await guardarRegistroUsuario(STORE_NAMES.userSyncQueue, U, { id: 'a', status: 'error', createdAt: '2026-01-01' })
  await guardarRegistroUsuario(STORE_NAMES.userSyncQueue, U, { id: 'c', status: 'sincronizado', createdAt: '2025-01-01' })
  assert.deepEqual((await obtenerColaPendiente(U)).map((o) => o.id), ['a', 'b'])
  assert.equal(await obtenerConteoCola(U), 2)
  assert.equal(await obtenerAjusteSync(U), undefined)
  await actualizarAjusteSync(U, { soloWifi: true })
  await actualizarAjusteSync(U, { sincronizarAuto: false })
  assert.equal((await obtenerAjusteSync(U)).soloWifi, true)
})

async function colaParcela() {
  await guardarCambioOffline(U, STORE_NAMES.userParcels, parcela(), opParcela('crear', { idLocal: 'p-1', queueId: 'cola-1' }))
}

test('syncService: propietario, conexión y cola vacía', async () => {
  await assert.rejects(sincronizarCola('otro'), (error) => error.noEnviada === true)
  navigator.onLine = false
  await assert.rejects(sincronizarCola(U), /Conéctate/)
  navigator.onLine = true
  assert.deepEqual(await sincronizarCola(U), { sincronizados: 0, errores: 0, pendientes: 0 })
  assert.deepEqual(await sincronizarCola(U, { automatico: true }), { omitida: true })
})

test('syncService: registra el dispositivo, envía y reconcilia', async () => {
  await colaParcela()
  await guardarRegistroUsuario(STORE_NAMES.userCrops, U, { id: 'c-l', idParcela: 'p-local' })
  navigator.platform = 'Win'
  responder((url) => url.includes('/api/dispositivos')
    ? json({ idDispositivo: 'd1' })
    : json({ resultados: [{ idLocal: 'p-1', estado: 'sincronizado', id: 10 }] }))
  const [primera, segunda] = await Promise.all([sincronizarCola(U), sincronizarCola(U)])
  assert.deepEqual(primera, { sincronizados: 1, errores: 0, pendientes: 0 })
  assert.equal(segunda, primera)
  assert.equal(llamadas.filter((l) => l.url.includes('/api/dispositivos')).length, 1)
  assert.ok(localStorage.getItem(`agro.device.${U}`))
  assert.match(JSON.parse(llamadas[0].options.body).nombre, /Win/)
  assert.equal((await obtenerRegistroUsuario(STORE_NAMES.userCrops, U, 'c-l')).idParcela, '10')
  assert.equal((await obtenerAjusteSync(U)).sincronizarAuto, true)
  delete navigator.platform
})

test('syncService: modo automático según preferencias y red', async () => {
  await colaParcela()
  localStorage.setItem(`agro.device.${U}`, 'fijo')
  navigator.locks = { request: (_nombre, fn) => fn() }
  await actualizarAjusteSync(U, { idDispositivo: 'd1', sincronizarAuto: false, soloWifi: false })
  assert.deepEqual(await sincronizarCola(U, { automatico: true }), { omitida: true })
  await actualizarAjusteSync(U, { sincronizarAuto: true, soloWifi: true })
  navigator.connection = { type: 'cellular' }
  assert.deepEqual(await sincronizarCola(U, { automatico: true }), { omitida: true })
  navigator.connection = { type: 'wifi' }
  responder(() => json({ resultados: [] }))
  assert.deepEqual(await sincronizarCola(U, { automatico: true }), { sincronizados: 0, errores: 1, pendientes: 1 })
})

test('syncService: errores al enviar el lote', async () => {
  for (const [status, esperado] of [[409, 'error'], [500, 'incierto']]) {
    globalThis.indexedDB = new IDBFactory()
    await colaParcela()
    await actualizarAjusteSync(U, { idDispositivo: 'd1' })
    responder(() => json({}, status))
    await assert.rejects(sincronizarCola(U))
    assert.equal((await listarColaOffline(U))[0].status, esperado)
  }
  // Sesión vencida sin renovar: la operación no se envió.
  globalThis.indexedDB = new IDBFactory()
  await colaParcela()
  await actualizarAjusteSync(U, { idDispositivo: 'd1' })
  iniciar(U, -10)
  responder(() => json({}, 500))
  await assert.rejects(sincronizarCola(U), (error) => error.noEnviada === true)
  const [op] = await listarColaOffline(U)
  assert.equal(op.status, 'pendiente')
  assert.equal(op.attempts, 0)
})

test('syncService: preferencias del dispositivo y tipo de red', async () => {
  await actualizarAjusteSync(U, { idDispositivo: 'd1', sincronizarAuto: true, soloWifi: false })
  responder(() => new Response(null, { status: 204 }))
  assert.equal((await actualizarPreferenciasSync(U, { soloWifi: true })).soloWifi, true)
  responder(() => json({ sincronizarAuto: false, soloWifi: true, espacioUsadoMb: 3 }))
  const guardado = await actualizarPreferenciasSync(U, {})
  assert.equal(guardado.sincronizarAuto, false)
  assert.equal(JSON.parse(llamadas[0].options.body).espacioUsadoMb, 0)
  await assert.rejects(actualizarPreferenciasSync(U, { otra: true }), /no está admitida/)

  assert.equal(esConexionWifi(), null)
  navigator.connection = { type: 'unknown' }
  assert.equal(esConexionWifi(), null)
  navigator.connection = { type: 'ethernet' }
  assert.equal(esConexionWifi(), true)
  navigator.connection = { type: 'cellular' }
  assert.equal(esConexionWifi(), false)
})

test('syncService: dispositivo con userAgentData, sin plataforma y lote sin datos', async () => {
  await assert.rejects(sincronizarCola(), (error) => error.noEnviada === true)
  navigator.userAgentData = { platform: 'Android' }
  responder((url) => url.endsWith('/api/dispositivos') ? json({ idDispositivo: 'd2', sincronizarAuto: false, soloWifi: true }) : json(null))
  const guardado = await actualizarPreferenciasSync(U, {})
  assert.equal(guardado.soloWifi, true)
  assert.match(JSON.parse(llamadas[0].options.body).nombre, /Android/)
  delete navigator.userAgentData

  globalThis.indexedDB = new IDBFactory()
  responder((url) => url.endsWith('/api/dispositivos') ? json({ idDispositivo: 'd3' }) : new Response(null, { status: 204 }))
  // Una creación incierta enviada antes, sin payload: se reintenta tal cual.
  await guardarRegistroUsuario(STORE_NAMES.userSyncQueue, U, { id: 'q', entityType: 'parcela', idLocal: 'p-x', operation: 'crear', status: 'incierto', attempts: 1, createdAt: '2026-01-01' })
  assert.deepEqual(await sincronizarCola(U), { sincronizados: 0, errores: 1, pendientes: 1 })
  assert.match(JSON.parse(llamadas[0].options.body).nombre, /dispositivo/)
  assert.deepEqual(JSON.parse(llamadas[1].options.body).operaciones[0].datos, {})
})

test('syncService: selección de lote descarta ediciones ya enviadas', () => {
  assert.deepEqual(seleccionarLote([{ id: 1, idLocal: 'x', entityType: 'cultivo', operation: 'editar', status: 'pendiente', attempts: 1 }]), [])
})

function txFalsa() {
  return { puts: [], deletes: [], put(store, record) { this.puts.push([store, record]); return record }, delete(store, id) { this.deletes.push([store, id]) } }
}
const datosReconciliar = (cola) => ({
  [STORE_NAMES.userParcels]: [{ id: 'p-local', localId: 'p-1' }, { id: 'p-sin', localId: 'p-s' }],
  [STORE_NAMES.userCrops]: [{ id: 'c-l', localId: 'c-1', idParcela: 'p-local' }, { id: '7', serverId: '7' }],
  [STORE_NAMES.userActivities]: [{ id: 'a', cultivoId: '7' }, { id: 'b', cultivoId: 'c-l' }],
  [STORE_NAMES.userSyncQueue]: cola,
})
const opR = (id, entityType, idLocal, operation = 'crear', extra = {}) => ({ id, entityType, idLocal, operation, status: 'sincronizando', ...extra })

test('syncService: reconciliar resultados sin cola, inciertos, conflictos y errores', () => {
  const tx = txFalsa()
  assert.equal(reconciliarResultado(datosReconciliar([]), tx, opR('x', 'parcela', 'p-1'), null), false)
  assert.equal(reconciliarResultado(datosReconciliar([opR('x', 'parcela', 'p-1', 'crear', { status: 'sincronizado' })]), tx, opR('x', 'parcela', 'p-1'), null), false)
  const otra = opR('o', 'otro', 'z')
  assert.equal(reconciliarResultado(datosReconciliar([otra]), tx, otra, null), false)
  assert.equal(tx.puts.at(-1)[1].status, 'incierto')
  const conflicto = opR('c', 'parcela', 'p-1')
  reconciliarResultado(datosReconciliar([conflicto]), tx, conflicto, { estado: 'conflicto', mensajeError: 'm' })
  assert.equal(tx.puts.at(-1)[1].mensajeError, 'm')
  reconciliarResultado(datosReconciliar([conflicto]), tx, conflicto, { estado: 'error' })
  assert.equal(tx.puts.at(-1)[1].status, 'error')
})

test('syncService: reconciliar eliminaciones confirmadas', () => {
  const tx = txFalsa()
  const cultivo = opR('e', 'cultivo', '7', 'eliminar')
  assert.equal(reconciliarResultado(datosReconciliar([cultivo]), tx, cultivo, { estado: 'sincronizado' }), true)
  assert.deepEqual(tx.deletes, [[STORE_NAMES.userCrops, '7'], [STORE_NAMES.userActivities, 'a']])
  assert.equal(tx.puts.at(-1)[1].serverId, '7')
  const parcelaSin = opR('f', 'parcela', 'p-s', 'eliminar')
  reconciliarResultado(datosReconciliar([parcelaSin]), tx, parcelaSin, { estado: 'sincronizado' })
  assert.equal(tx.puts.at(-1)[1].serverId, '')
})

test('syncService: reconciliar creaciones y remapear relaciones', () => {
  const tx = txFalsa()
  const crear = opR('p', 'parcela', 'p-1')
  const cola = [crear,
    opR('h1', 'cultivo', 'c-9', 'crear', { status: 'pendiente', data: { idParcela: 'p-local' } }),
    opR('h2', 'cultivo', 'c-8', 'crear', { status: 'pendiente', data: { idLocalParcela: 'p-1' } }),
    opR('h3', 'cultivo', 'c-7', 'crear', { status: 'pendiente' }),
    opR('h4', 'parcela', 'p-1', 'editar', { status: 'pendiente', data: {} }),
    opR('h5', 'parcela', 'p-2', 'crear', { status: 'sincronizado' }),
  ]
  assert.equal(reconciliarResultado(datosReconciliar(cola), tx, crear, { estado: 'sincronizado', id: 10 }), true)
  const cambios = Object.fromEntries(tx.puts.filter(([store]) => store === STORE_NAMES.userSyncQueue).map(([, r]) => [r.id, r]))
  assert.equal(cambios.h1.data.idParcela, 10)
  assert.equal(cambios.h2.data.idParcela, 10)
  assert.deepEqual(cambios.h3.data, {})
  assert.equal(cambios.h4.data.id, 10)
  assert.equal(cambios.h5, undefined)
  assert.equal(tx.puts.find(([store, r]) => store === STORE_NAMES.userParcels && r.id === '10')[1].syncStatus, 'pendiente')
  assert.equal(tx.puts.find(([store]) => store === STORE_NAMES.userCrops)[1].idParcela, '10')

  const tx2 = txFalsa()
  const cultivo = opR('c', 'cultivo', 'c-1')
  const colaCultivo = [cultivo,
    opR('v1', 'avance', 'a-9', 'crear', { status: 'pendiente', data: { idCultivo: 'c-l' } }),
    opR('v2', 'avance', 'a-8', 'crear', { status: 'pendiente', data: { idLocalCultivo: 'c-1' } }),
  ]
  reconciliarResultado(datosReconciliar(colaCultivo), tx2, cultivo, { estado: 'sincronizado', id: 20 })
  const v = Object.fromEntries(tx2.puts.filter(([store]) => store === STORE_NAMES.userSyncQueue).map(([, r]) => [r.id, r]))
  assert.equal(v.v1.data.idCultivo, 20)
  assert.equal(v.v2.data.idCultivo, 20)
  assert.equal(tx2.puts.find(([store]) => store === STORE_NAMES.userActivities)[1].cultivoId, '20')
})

// Temporizadores manuales para la eliminación diferida.
let temporizadores = new Map()
let siguienteTimer = 0
window.setTimeout = (fn) => { siguienteTimer += 1; temporizadores.set(siguienteTimer, fn); return siguienteTimer }
window.clearTimeout = (id) => temporizadores.delete(id)
async function ejecutarTemporizadores() {
  const pendientes = [...temporizadores.values()]
  temporizadores = new Map()
  for (const fn of pendientes) await fn()
}
function observarResultados() {
  const resultados = []
  const quitar = observarResultadoEliminacion((r) => resultados.push(r))
  return { resultados, quitar }
}

test('gestorEliminacion: validar, programar, duplicar y deshacer', async () => {
  assert.equal(TIEMPO_DESHACER_ELIMINACION_MS, 5000)
  assert.throws(() => programarEliminacionCultivo({ id: 'local' }), /ID de servidor/)
  assert.throws(() => programarEliminacionCultivo(null), /ID de servidor/)
  const vistos = []
  const dejar = observarEliminaciones((lista) => vistos.push(lista))
  programarEliminacionCultivo({ id: 7, nombre: 'Maíz' })
  programarEliminacionCultivo({ id: 7, nombre: 'Maíz' })
  assert.equal(vistos.at(-1).length, 1)
  assert.equal(vistos.at(-1)[0].timer, undefined)
  assert.equal(deshacerEliminacionCultivo(99), false)
  assert.equal(deshacerEliminacionCultivo(7), true)
  assert.equal(vistos.at(-1).length, 0)
  dejar()
  assert.equal(temporizadores.size, 0)
})

test('gestorEliminacion: eliminación confirmada con y sin copia local', async () => {
  const { resultados, quitar } = observarResultados()
  responder(() => new Response(null, { status: 204 }))
  programarEliminacionCultivo({ id: 7 })
  const timer = [...temporizadores.values()][0]
  const ejecucion = ejecutarTemporizadores()
  assert.equal(deshacerEliminacionCultivo(7), false)
  await ejecucion
  assert.deepEqual(resultados.at(-1), { id: '7', ok: true, mensaje: null })
  assert.ok(timer)

  globalThis.indexedDB = bdFallida()
  programarEliminacionCultivo({ id: 8 })
  await ejecutarTemporizadores()
  assert.match(resultados.at(-1).mensaje, /copia local/)
  quitar()
})

test('gestorEliminacion: cuenta cambiada y fallos de red guardados offline', async () => {
  const { resultados, quitar } = observarResultados()
  programarEliminacionCultivo({ id: 7 })
  iniciar('otra')
  await ejecutarTemporizadores()
  assert.match(resultados.at(-1).error.message, /La cuenta cambió/)
  iniciar()

  await guardarRegistroUsuario(STORE_NAMES.userCrops, U, { id: '7', serverId: '7', localId: 'c-7' })
  responder(() => { throw new TypeError('red') })
  programarEliminacionCultivo({ id: 7, localId: 'c-7' })
  await ejecutarTemporizadores()
  assert.match(resultados.at(-1).mensaje, /incierto/)

  await guardarRegistroUsuario(STORE_NAMES.userCrops, U, { id: '9', serverId: '9' })
  navigator.onLine = false
  programarEliminacionCultivo({ id: 9 })
  await ejecutarTemporizadores()
  assert.match(resultados.at(-1).mensaje, /pendiente de sincronización/)

  // Sin el registro local la eliminación no se puede conservar.
  programarEliminacionCultivo({ id: 10, idLocal: 'c-10' })
  await ejecutarTemporizadores()
  assert.equal(resultados.at(-1).ok, false)
  quitar()
})
