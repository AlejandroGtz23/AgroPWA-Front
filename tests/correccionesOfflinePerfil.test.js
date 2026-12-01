import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizarPerfil, validarPerfil, datosPerfil, coincidePerfil, erroresPerfilApi } from '../src/components/perfil/reglasPerfil.js'
import { seleccionarLote, resultadoParaOperacion, reconciliarResultado, esConexionWifi } from '../src/storage/syncService.js'
import { STORE_NAMES, guardarOperacionUsuario, modificarDatosUsuario } from '../src/storage/agroDb.js'
import { guardarSesion, obtenerSesion, actualizarIdentidadPerfil } from '../src/auth/sesion.js'
import { verificarSesionGuardada } from '../src/auth/autenticacion.js'
import { esFalloDisponibilidad, esIdServidor, permiteLecturaLocal, registrarEstadoApi, usarGuardadoLocal } from '../src/api/conectividad.js'
import { solicitarApi } from '../src/api/cliente.js'
import { leerConCopia } from '../src/storage/lecturaLocal.js'
import { combinarPendientes } from '../src/storage/offlineData.js'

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
const sesion = () => ({ accessToken: 'access-prueba', refreshToken: 'refresh-prueba', expiraUtc: new Date(Date.now() + 600000).toISOString(), usuario: { id: 'prueba' } })
const perfil = () => ({ nombre: 'Cuenta de prueba', correo: 'prueba@example.invalid', telefono: '1234567890', apellidoPaterno: null, apellidoMaterno: null, comunidadMunicipio: null, rol: 'Productor' })
const json = (body, status = 200) => new Response(JSON.stringify(body), { status })

beforeEach(() => {
  sessionStorage.values.clear()
  localStorage.values.clear()
  navigator.onLine = true
  registrarEstadoApi('desconocida')
  guardarSesion(sesion())
})

test('perfil normaliza opcionales nulos sin inventar identidad ni aceptar tipos inválidos', () => {
  const normalizado = normalizarPerfil(perfil())
  assert.equal(normalizado.apellidoPaterno, '')
  assert.equal(normalizado.comunidadMunicipio, '')
  for (const datos of [null, {}, { ...perfil(), nombre: null }, { ...perfil(), correo: null }, { ...perfil(), telefono: 123 }]) assert.throws(() => normalizarPerfil(datos))
  assert.deepEqual(validarPerfil(normalizado), {})
})

test('perfil conserva validación obligatoria y payload sin correo ni tokens', () => {
  assert.ok(validarPerfil({ ...perfil(), nombre: ' ', telefono: null }).nombre)
  assert.ok(validarPerfil({ ...perfil(), telefono: null }).telefono)
  assert.ok(validarPerfil({ ...perfil(), telefono: '123' }).telefono)
  assert.equal(Object.hasOwn(datosPerfil(perfil()), 'correo'), false)
  assert.equal(Object.hasOwn(datosPerfil(perfil()), 'accessToken'), false)
  assert.deepEqual(erroresPerfilApi({ Telefono: ['Error de teléfono'], desconocido: 'No' }), { telefono: 'Error de teléfono' })
})

test('la verificación compara la lectura, no una mezcla optimista del formulario', () => {
  const esperado = datosPerfil(perfil())
  assert.equal(coincidePerfil(normalizarPerfil(perfil()), esperado), true)
  assert.equal(coincidePerfil({ ...perfil(), nombre: 'Anterior' }, esperado), false)
})

test('editar identidad no renueva tokens, plazo ni validación local', () => {
  const anterior = obtenerSesion()
  actualizarIdentidadPerfil({ nombre: 'Otro nombre' })
  const nueva = obtenerSesion()
  assert.equal(nueva.usuario.nombre, 'Otro nombre')
  assert.equal(nueva.accessToken, anterior.accessToken)
  assert.equal(nueva.refreshToken, anterior.refreshToken)
  assert.equal(nueva.accesoOfflineHasta, anterior.accesoOfflineHasta)
})

test('API inaccesible con Wi-Fi permite operación local; errores de autorización no habilitan caché', () => {
  registrarEstadoApi('no-disponible')
  assert.equal(usarGuardadoLocal(), true)
  for (const status of [0, 502, 503, 504]) assert.equal(permiteLecturaLocal({ status }), true)
  for (const status of [400, 401, 403, 404, 409, 500]) assert.equal(permiteLecturaLocal({ status }), false)
  assert.equal(esFalloDisponibilidad({ status: 0, cancelada: true }), false)
})

test('un fallo de red no amplía el plazo de acceso local y un plazo vencido bloquea la copia', async () => {
  const anterior = obtenerSesion().accesoOfflineHasta
  globalThis.fetch = async () => { throw new Error('red') }
  assert.equal(await verificarSesionGuardada(), 'offline')
  assert.equal(obtenerSesion().accesoOfflineHasta, anterior)
  sessionStorage.setItem('agro.sesion', JSON.stringify({ ...obtenerSesion(), accesoOfflineHasta: new Date(0).toISOString() }))
  assert.equal(await verificarSesionGuardada(), 'no-disponible')
  assert.equal(permiteLecturaLocal({ status: 0 }), false)
})

test('403 en restauración no concede acceso offline; modo avión elegible no llama a la API', async () => {
  globalThis.fetch = async () => json({}, 403)
  assert.equal(await verificarSesionGuardada(), 'prohibida')
  navigator.onLine = false
  globalThis.fetch = async () => { assert.fail('No debe llamar sin red') }
  assert.equal(await verificarSesionGuardada(), 'no-disponible')
  guardarSesion(sesion())
  assert.equal(await verificarSesionGuardada(), 'offline')
})

test('lectura local no encubre un 403 ni un fallo de IndexedDB como lista vacía', async () => {
  let lecturas = 0
  await assert.rejects(leerConCopia({
    solicitar: async () => { throw { status: 403 } },
    leerLocal: async () => { lecturas += 1; return [] },
  }), (error) => error.status === 403)
  assert.equal(lecturas, 0)
  await assert.rejects(leerConCopia({
    solicitar: async () => { throw { status: 0 } },
    leerLocal: async () => { throw new Error('Almacenamiento rechazado') },
  }), /Almacenamiento rechazado/)
})

test('UUID local no se trata como ID servidor; solo se aceptan enteros positivos seguros', () => {
  for (const id of ['e0107390-ae57-49cc-b321-fa72208741ff', null, '', 'NaN', '0', '-1', '1.5', Infinity]) assert.equal(esIdServidor(id), false)
  assert.equal(esIdServidor('12'), true)
})

test('una respuesta online no hace desaparecer pendientes ni revive eliminaciones locales', () => {
  const lista = combinarPendientes([{ id: 1, nombre: 'Anterior' }, { id: 2 }], [
    { id: '1', nombre: 'Nuevo', syncStatus: 'incierto' },
    { id: 'uuid', syncStatus: 'pendiente' },
    { id: '2', syncStatus: 'pendiente_eliminacion' },
  ])
  assert.deepEqual(lista.map((item) => item.id), ['1', 'uuid'])
  assert.equal(lista[0].nombre, 'Nuevo')
})

const operacion = (id, changes = {}) => ({ id: `cola-${id}`, entityType: 'cultivo', idLocal: `local-${id}`, operation: 'crear', status: 'pendiente', attempts: 0, createdAt: '2026-12-01T12:00:00Z', data: {}, ...changes })

test('lotes limitados a 100, dependencias primero y sin correlación ambigua de idLocal', () => {
  const cola = Array.from({ length: 150 }, (_, index) => operacion(index))
  cola.push(operacion('parcela', { entityType: 'parcela' }))
  cola.push(operacion('duplicada', { idLocal: 'local-1', operation: 'editar' }))
  const lote = seleccionarLote(cola)
  assert.equal(lote.length, 100)
  assert.equal(lote[0].entityType, 'parcela')
  assert.equal(new Set(lote.map((item) => item.idLocal)).size, 100)
})

test('ediciones/borrados inciertos no se repiten y errores confirmados requieren atención', () => {
  const cola = [
    operacion('1', { operation: 'editar', status: 'incierto', attempts: 1 }),
    operacion('2', { operation: 'eliminar', status: 'sincronizando', attempts: 1 }),
    operacion('3', { status: 'error', attempts: 1 }),
    operacion('4', { status: 'incierto', attempts: 1 }),
    operacion('5', { autoAttempts: 3 }),
  ]
  assert.deepEqual(seleccionarLote(cola).map((item) => item.idLocal), ['local-4', 'local-5'])
  assert.deepEqual(seleccionarLote(cola, true), [])
})

test('resultados ausentes o repetidos no se atribuyen al primer resultado', () => {
  const op = operacion('1')
  assert.equal(resultadoParaOperacion(op, []), null)
  assert.equal(resultadoParaOperacion(op, [{ idLocal: op.idLocal }, { idLocal: op.idLocal }]), null)
})

test('dependencias con error no arrastran al hijo; se permite dependencia incluida en el lote', () => {
  const padre = operacion('parcela', { entityType: 'parcela', status: 'error', attempts: 1 })
  const hijo = operacion('cultivo', { data: { idLocalParcela: padre.idLocal } })
  assert.deepEqual(seleccionarLote([padre, hijo]), [])
  assert.deepEqual(seleccionarLote([{ ...padre, status: 'pendiente', attempts: 0 }, hijo]).map((item) => item.entityType), ['parcela', 'cultivo'])
  assert.deepEqual(seleccionarLote([padre, hijo], false, new Set([padre.id])), [])
  assert.equal(seleccionarLote([{ ...padre, status: 'sincronizado' }, hijo]).length, 1)
})

function contextoResultado(op, record = { id: 'local-1', localId: 'local-1' }) {
  const datos = {
    [STORE_NAMES.userSyncQueue]: [op],
    [STORE_NAMES.userCrops]: record ? [record] : [],
    [STORE_NAMES.userParcels]: [],
    [STORE_NAMES.userActivities]: [{ id: 'avance-local', cultivoId: 'local-1' }],
  }
  const writes = []
  return { datos, writes, tx: { put: (store, value) => writes.push({ store, value }), delete: (store, id) => writes.push({ store, delete: id }) } }
}

test('reconciliación remapea entidad, relaciones y cola en el mismo callback transaccional', () => {
  const op = operacion('1')
  const ctx = contextoResultado(op)
  ctx.datos[STORE_NAMES.userSyncQueue].push(operacion('avance', { entityType: 'avance', data: { idCultivo: null, idLocalCultivo: op.idLocal } }))
  assert.equal(reconciliarResultado(ctx.datos, ctx.tx, op, { idLocal: op.idLocal, id: 9, estado: 'sincronizado' }), true)
  assert.ok(ctx.writes.some((item) => item.store === STORE_NAMES.userCrops && item.value?.id === '9'))
  assert.ok(ctx.writes.some((item) => item.store === STORE_NAMES.userActivities && item.value?.cultivoId === '9'))
  assert.ok(ctx.writes.some((item) => item.store === STORE_NAMES.userSyncQueue && item.value?.data?.idCultivo === 9))
  assert.equal(ctx.writes.at(-1).value.status, 'sincronizado')
})

test('sin resultado, sin ID servidor o sin entidad no se confirma la cola', () => {
  for (const [record, result] of [
    [{ id: 'local-1', localId: 'local-1' }, null],
    [{ id: 'local-1', localId: 'local-1' }, { estado: 'sincronizado' }],
    [null, { estado: 'sincronizado', id: 9 }],
  ]) {
    const op = operacion('1')
    const ctx = contextoResultado(op, record)
    assert.equal(reconciliarResultado(ctx.datos, ctx.tx, op, result), false)
    assert.notEqual(ctx.writes.at(-1).value.status, 'sincronizado')
  }
})

test('reconciliación repetida es idempotente y conserva otras operaciones de la entidad pendientes', () => {
  const op = operacion('1')
  const ctx = contextoResultado(op)
  ctx.datos[STORE_NAMES.userSyncQueue].push({ ...op, id: 'edicion-posterior', operation: 'editar' })
  reconciliarResultado(ctx.datos, ctx.tx, op, { estado: 'sincronizado', id: 9 })
  assert.equal(ctx.writes.find((item) => item.store === STORE_NAMES.userCrops && item.value).value.syncStatus, 'pendiente')
  ctx.datos[STORE_NAMES.userSyncQueue][0].status = 'sincronizado'
  const cantidad = ctx.writes.length
  assert.equal(reconciliarResultado(ctx.datos, ctx.tx, op, { estado: 'sincronizado', id: 9 }), false)
  assert.equal(ctx.writes.length, cantidad)
})

test('Safari sin Network Information devuelve Wi-Fi desconocido, no un diagnóstico falso', () => {
  assert.equal(esConexionWifi(), null)
  navigator.connection = { type: 'wifi' }
  assert.equal(esConexionWifi(), true)
  navigator.connection = { type: 'cellular' }
  assert.equal(esConexionWifi(), false)
  delete navigator.connection
})

test('cliente tiene timeout finito y distingue cancelación del usuario de indisponibilidad', async () => {
  globalThis.fetch = (_url, options) => new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(new Error('Abortada')), { once: true }))
  await assert.rejects(solicitarApi('/api/prueba', { timeoutMs: 5 }), (error) => error.status === 0 && !error.cancelada)
  const controller = new AbortController()
  const peticion = solicitarApi('/api/prueba', { signal: controller.signal })
  controller.abort()
  await assert.rejects(peticion, (error) => error.cancelada)
})

function instalarTransaccion() {
  let transaction
  const writes = []
  globalThis.indexedDB = { open: () => {
    const request = {}
    queueMicrotask(() => {
      request.result = {
        close() {},
        transaction(stores) {
          transaction = {
            stores,
            objectStore: (store) => ({
              put: (value) => writes.push({ store, value }),
              index: () => ({ getAll: () => {
                const lectura = { result: [] }
                queueMicrotask(() => lectura.onsuccess())
                return lectura
              } }),
            }),
          }
          return transaction
        },
      }
      request.onsuccess()
    })
    return request
  } }
  return { get transaction() { return transaction }, writes }
}

test('entidad y operación solo anuncian guardado tras el commit conjunto, no tras put', async () => {
  const db = instalarTransaccion()
  let resuelta = false
  const promesa = guardarOperacionUsuario('prueba', STORE_NAMES.userCrops, { id: 'local-1' }, operacion('1')).then(() => { resuelta = true })
  await new Promise(setImmediate)
  assert.equal(resuelta, false)
  assert.deepEqual(db.transaction.stores, [STORE_NAMES.userCrops, STORE_NAMES.userSyncQueue])
  assert.equal(db.writes.length, 2)
  assert.ok(db.writes.every((item) => item.value.userId === 'prueba'))
  db.transaction.oncomplete()
  await promesa
  assert.equal(resuelta, true)
})

test('aborto o cuota rechazan la transacción; reconciliación tampoco se anuncia antes del commit', async () => {
  const db = instalarTransaccion()
  const promesa = modificarDatosUsuario('prueba', [STORE_NAMES.userCrops, STORE_NAMES.userSyncQueue], (_datos, tx) => tx.put(STORE_NAMES.userCrops, { id: 'local-1' }))
  await new Promise(setImmediate)
  db.transaction.error = new Error('Cuota agotada')
  db.transaction.onabort()
  await assert.rejects(promesa, /Cuota agotada/)
})
