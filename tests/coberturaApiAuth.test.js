// Cliente HTTP, endpoints, sesión y autenticación: casos de error y de carrera.
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { ApiError, comprobarSalud, iniciarSesion, registrarUsuario, resolverApiUrl, restablecerContrasena, sinBarrasFinales, solicitarApi, solicitarRecuperacionContrasena } from '../src/api/cliente.js'
import { errorRecursoLocal, esIdServidor, observarApi, obtenerEstadoApi, registrarEstadoApi, usarGuardadoLocal } from '../src/api/conectividad.js'
import { actualizarPreferenciasDispositivo, enviarLoteSincronizacion, obtenerEstadoSincronizacion, registrarDispositivo } from '../src/api/sincronizacion.js'
import { listarTiposActividad, registrarAvance } from '../src/api/actividades.js'
import { enviarContacto } from '../src/api/contacto.js'
import { editarCultivo, eliminarCultivo, listarCultivos, listarTiposCultivo, obtenerDetalleCultivo, registrarCultivo } from '../src/api/cultivos.js'
import { obtenerResumenDashboard } from '../src/api/dashboard.js'
import { eliminarFotografia, subirFotografia } from '../src/api/fotografias.js'
import { editarParcela, listarParcelas, registrarParcela } from '../src/api/parcelas.js'
import { actualizarContrasena, actualizarPerfil, obtenerPerfil } from '../src/api/perfil.js'
import { renovar, solicitarAutenticada, verificarSesionGuardada } from '../src/auth/autenticacion.js'
import { actualizarIdentidadPerfil, bloquearAccesoOffline, esCambioSesion, guardarSesion, limpiarSesion, obtenerSesion, registrarValidacionOffline, tieneAccesoOffline } from '../src/auth/sesion.js'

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

const json = (body, status = 200) => new Response(JSON.stringify(body), { status })
const sesion = (sufijo = '1', usuario = 'u1', minutos = 10) => ({
  accessToken: `access-${sufijo}`, refreshToken: `refresh-${sufijo}`,
  expiraUtc: new Date(Date.now() + minutos * 60000).toISOString(), usuario: { id: usuario },
})
let llamadas = []
const responder = (fn) => { llamadas = []; globalThis.fetch = async (url, options = {}) => { llamadas.push({ url, options }); return fn(url, options) } }

beforeEach(() => {
  sessionStorage.values.clear()
  localStorage.values.clear()
  navigator.onLine = true
  delete navigator.locks
  registrarEstadoApi('desconocida')
})

test('cliente: URL de la API según el entorno y sin barras finales', () => {
  assert.equal(resolverApiUrl({ VITE_API_URL: 'https://api.test//' }), 'https://api.test')
  assert.match(resolverApiUrl({ PROD: true }), /azurewebsites\.net$/)
  assert.equal(resolverApiUrl({}), 'https://localhost:7095')
  assert.equal(sinBarrasFinales('///'), '')
})

test('cliente: mensajes por estado HTTP y título del servidor', async () => {
  const casos = { 400: /validar los datos/, 401: /validar tu acceso/, 403: /permiso/, 404: /No encontramos/, 409: /cambió/, 413: /tamaño/, 429: /varias solicitudes/, 500: /no pudo confirmar/, 418: /No se completó/ }
  for (const [status, mensaje] of Object.entries(casos)) {
    responder(() => new Response('no-json', { status: Number(status) }))
    await assert.rejects(solicitarApi('/x'), (error) => error instanceof ApiError && mensaje.test(error.message) && error.status === Number(status))
  }
  responder(() => json({ title: 'Del servidor', errores: { nombre: ['x'] } }, 400))
  await assert.rejects(solicitarApi('/x'), (error) => error.message === 'Del servidor' && error.errors.nombre[0] === 'x')
  for (const status of [502, 503, 504]) {
    responder(() => json({}, status))
    await assert.rejects(solicitarApi('/x'))
    assert.equal(obtenerEstadoApi(), 'no-disponible')
  }
})

test('cliente: cabeceras, FormData, 204 y cancelaciones', async () => {
  responder(() => new Response(null, { status: 204 }))
  assert.equal(await solicitarApi('/x', { body: '{}', headers: { 'content-type': 'text/plain' } }), null)
  assert.equal(llamadas[0].options.headers['content-type'], 'text/plain')
  const form = new FormData()
  await solicitarApi('/x', { body: form, headers: { 'Content-Type': 'multipart/form-data' } })
  assert.equal(llamadas.at(-1).options.headers['Content-Type'], undefined)
  await solicitarApi('/x', { body: '{}' })
  assert.equal(llamadas.at(-1).options.headers['Content-Type'], 'application/json')

  const cancelado = new AbortController()
  cancelado.abort()
  await assert.rejects(solicitarApi('/x', { signal: cancelado.signal }), (error) => error.cancelada === true)
  const externo = new AbortController()
  responder(() => { externo.abort(); return json({}) })
  await assert.rejects(solicitarApi('/x', { signal: externo.signal }), (error) => error.cancelada === true)
  responder(() => new Promise((resolve) => setTimeout(() => resolve(json({})), 30)))
  await assert.rejects(solicitarApi('/x', { timeoutMs: 1 }), (error) => error.status === 0 && error.cancelada === false)
})

test('cliente: salud con caché, en curso, inválida y con error', async () => {
  responder(() => json({ estado: 'Degradado' }))
  assert.deepEqual(await comprobarSalud({ renovar: true }), { estado: 'Degradado' })
  responder(() => json({ estado: 'OK' }))
  const [a, b] = await Promise.all([comprobarSalud({ renovar: true }), comprobarSalud({ renovar: true })])
  assert.equal(a, b)
  assert.equal(llamadas.length, 1)
  assert.deepEqual(await comprobarSalud(), { estado: 'OK' })
  assert.equal(llamadas.length, 1)
  responder(() => { throw new Error('sin red') })
  await assert.rejects(comprobarSalud({ renovar: true }))
  responder(() => json({ estado: 'OK' }))
  await comprobarSalud()
  assert.equal(llamadas.length, 1)
})

test('endpoints públicos y autenticados arman la URL, método y cuerpo correctos', async () => {
  guardarSesion(sesion())
  responder(() => json({ ok: true }))
  await registrarUsuario({ a: 1 })
  await iniciarSesion({ a: 1 })
  await solicitarRecuperacionContrasena('a@b.mx')
  await restablecerContrasena('t', 'n')
  await enviarContacto({ a: 1 })
  await enviarContacto({ a: 1 }, { cache: 'no-store' })
  const sinOpciones = [
    () => registrarDispositivo({}), () => actualizarPreferenciasDispositivo(1, {}), () => obtenerEstadoSincronizacion(1), () => enviarLoteSincronizacion({}),
    () => listarTiposActividad(), () => registrarAvance(1, {}), () => listarTiposCultivo(), () => listarCultivos(), () => registrarCultivo({}),
    () => editarCultivo(1, {}), () => eliminarCultivo(1), () => obtenerDetalleCultivo(1), () => obtenerResumenDashboard(), () => subirFotografia(1, new Blob(['x'])),
    () => eliminarFotografia(1), () => listarParcelas(), () => registrarParcela({}), () => editarParcela(1, {}), () => obtenerPerfil(), () => actualizarPerfil({}), () => actualizarContrasena({}),
  ]
  for (const llamar of sinOpciones) await llamar()
  const conOpciones = { cache: 'no-store' }
  await Promise.all([
    registrarDispositivo({}, conOpciones), actualizarPreferenciasDispositivo(1, {}, conOpciones), obtenerEstadoSincronizacion(1, conOpciones), enviarLoteSincronizacion({}, conOpciones),
    listarTiposActividad(conOpciones), registrarAvance(1, {}, conOpciones), listarTiposCultivo(conOpciones), registrarCultivo({}, conOpciones),
    editarCultivo(1, {}, conOpciones), eliminarCultivo(1, conOpciones), obtenerDetalleCultivo(1, conOpciones), obtenerResumenDashboard(conOpciones),
    eliminarFotografia(1, conOpciones), listarParcelas(conOpciones), registrarParcela({}, conOpciones), editarParcela(1, {}, conOpciones),
    obtenerPerfil(conOpciones), actualizarPerfil({}, conOpciones), actualizarContrasena({}, conOpciones),
  ])
  await listarCultivos({ buscar: ' maíz ', estado: 'activo', idTipoCultivo: 2, pagina: 3, tamano: 5 })
  assert.match(llamadas.at(-1).url, /pagina=3&tamano=5&buscar=ma%C3%ADz&estado=activo&idTipoCultivo=2$/)
  await listarCultivos({ buscar: '  ' })
  assert.doesNotMatch(llamadas.at(-1).url, /buscar/)
  await subirFotografia(1, new Blob(['x']), { idAvance: 4, esPortada: true, idLocal: 'f-1' })
  const cuerpo = llamadas.at(-1).options.body
  assert.equal(cuerpo.get('idAvance'), '4')
  assert.equal(cuerpo.get('idLocal'), 'f-1')
  await subirFotografia(1, new Blob(['x']), { idAvance: null })
  assert.equal(llamadas.at(-1).options.body.get('idAvance'), null)
})

test('conectividad: observadores, guardado local y recurso local', () => {
  let avisos = 0
  const dejar = observarApi(() => { avisos += 1 })
  registrarEstadoApi('disponible')
  registrarEstadoApi('disponible')
  assert.equal(avisos, 1)
  dejar()
  guardarSesion(sesion())
  navigator.onLine = false
  assert.equal(usarGuardadoLocal(), true)
  navigator.onLine = true
  registrarEstadoApi('no-disponible')
  assert.equal(usarGuardadoLocal(), true)
  assert.equal(esIdServidor('12'), true)
  assert.equal(errorRecursoLocal().noEnviada, true)
})

test('sesión: datos dañados, validación offline, bloqueo, identidad y eventos de storage', () => {
  sessionStorage.setItem('agro.sesion', '{dañado')
  assert.equal(obtenerSesion(), null)
  assert.throws(() => guardarSesion({ accessToken: 'x' }), /no es válida/)
  registrarValidacionOffline()
  bloquearAccesoOffline()
  actualizarIdentidadPerfil({ nombre: 'Nadie' })
  assert.equal(obtenerSesion(), null)

  guardarSesion(sesion(), true)
  bloquearAccesoOffline()
  assert.equal(tieneAccesoOffline(), false)
  registrarValidacionOffline()
  assert.equal(tieneAccesoOffline(), true)
  actualizarIdentidadPerfil({ nombre: 'Ana' })
  assert.equal(obtenerSesion().usuario.nombre, 'Ana')
  assert.ok(localStorage.getItem('agro.sesion'))

  guardarSesion(sesion())
  bloquearAccesoOffline()
  registrarValidacionOffline()
  actualizarIdentidadPerfil({ nombre: 'Bea' })
  assert.equal(JSON.parse(sessionStorage.getItem('agro.sesion')).usuario.nombre, 'Bea')
  assert.equal(esCambioSesion({ key: 'agro.sesion' }), true)
  assert.equal(esCambioSesion({ key: null }), true)
  assert.equal(esCambioSesion({ key: 'otra' }), false)
  limpiarSesion()
})

test('renovar: sin sesión, navegador sin locks, con locks y token ya sustituido', async () => {
  await assert.rejects(renovar(), (error) => error.status === 401)
  guardarSesion(sesion('a'), true)
  await assert.rejects(renovar(), /de forma segura/)
  navigator.locks = { request: (_nombre, fn) => fn() }
  responder(() => json(sesion('b')))
  assert.equal((await renovar()).refreshToken, 'refresh-b')
  // Otra pestaña ya renovó mientras esperábamos el lock: se usa la sesión actual
  navigator.locks = { request: (_nombre, fn) => { guardarSesion(sesion('c'), true); return fn() } }
  assert.equal((await renovar()).refreshToken, 'refresh-c')
  // La sesión desaparece antes de renovar
  navigator.locks = { request: (_nombre, fn) => { limpiarSesion(); return fn() } }
  guardarSesion(sesion('d'), true)
  await assert.rejects(renovar(), (error) => error.status === 401)
  // La sesión cambia mientras la petición de renovación está en vuelo
  delete navigator.locks
  guardarSesion(sesion('e'))
  responder(() => { guardarSesion(sesion('f')); return json(sesion('g')) })
  await assert.rejects(renovar(), /La sesión cambió/)
  assert.equal(obtenerSesion().refreshToken, 'refresh-f')
})

test('solicitarAutenticada: sin sesión, sin conexión, expirada, cancelada y cuenta cambiada', async () => {
  await assert.rejects(solicitarAutenticada('/x'), (error) => error.status === 401)
  guardarSesion(sesion())
  navigator.onLine = false
  await assert.rejects(solicitarAutenticada('/x'), (error) => error.noEnviada === true && error.status === 0)
  navigator.onLine = true
  guardarSesion(sesion('vieja', 'u1', 0))
  responder(() => { throw new Error('sin red') })
  await assert.rejects(solicitarAutenticada('/x'), (error) => error.noEnviada === true)
  guardarSesion(sesion())
  const cancelado = new AbortController()
  cancelado.abort()
  await assert.rejects(solicitarAutenticada('/x', { signal: cancelado.signal }), (error) => error.cancelada && error.noEnviada)
  responder(() => { guardarSesion(sesion('2', 'u2')); return json({}) })
  await assert.rejects(solicitarAutenticada('/x'), (error) => error.status === 409)
})

test('solicitarAutenticada: reintento tras 401 con token renovado, cambiado o rechazado', async () => {
  guardarSesion(sesion('1'))
  // 401 y la sesión desaparece: se propaga el 401
  responder(() => { limpiarSesion(); return json({}, 401) })
  await assert.rejects(solicitarAutenticada('/x'), (error) => error.status === 401)

  // 401 y otra petición ya renovó: reintenta con el token actual
  guardarSesion(sesion('1'))
  responder((url, options) => {
    if (options.headers.Authorization === 'Bearer access-1') { guardarSesion(sesion('2')); return json({}, 401) }
    return json({ ok: 2 })
  })
  assert.deepEqual(await solicitarAutenticada('/x'), { ok: 2 })

  // 401, renovación con otra cuenta: 409
  guardarSesion(sesion('1'))
  responder((url) => url.endsWith('/api/auth/renovar') ? json(sesion('3', 'u9')) : json({}, 401))
  await assert.rejects(solicitarAutenticada('/x'), (error) => error.status === 409)

  // 401 en el reintento: se cierra la sesión
  guardarSesion(sesion('1'))
  responder((url) => url.endsWith('/api/auth/renovar') ? json(sesion('4')) : json({}, 401))
  await assert.rejects(solicitarAutenticada('/x'), (error) => error.status === 401)
  assert.equal(obtenerSesion(), null)

  // 401 en el reintento, pero la sesión ya cambió: se conserva
  guardarSesion(sesion('1'))
  responder((url, options) => {
    if (url.endsWith('/api/auth/renovar')) return json(sesion('5'))
    if (options.headers.Authorization === 'Bearer access-5') { guardarSesion(sesion('6')); return json({}, 401) }
    return json({}, 401)
  })
  await assert.rejects(solicitarAutenticada('/x'), (error) => error.status === 401)
  assert.equal(obtenerSesion().refreshToken, 'refresh-6')

  // Reintento correcto pero la cuenta cambia durante la respuesta
  guardarSesion(sesion('1'))
  responder((url, options) => {
    if (url.endsWith('/api/auth/renovar')) return json(sesion('7'))
    if (options.headers.Authorization === 'Bearer access-7') { guardarSesion(sesion('8', 'u3')); return json({}) }
    return json({}, 401)
  })
  await assert.rejects(solicitarAutenticada('/x'), (error) => error.status === 409)
})

test('verificarSesionGuardada: cancelada, sesión cerrada durante la consulta y errores', async () => {
  assert.equal(await verificarSesionGuardada(), 'sin-sesion')
  guardarSesion(sesion())
  responder(() => json({ id: 'u1' }))
  assert.equal(await verificarSesionGuardada(), 'valida')
  assert.equal(await verificarSesionGuardada({ signal: new AbortController().signal }), 'valida')
  const controller = new AbortController()
  responder(() => { controller.abort(); return json({}) })
  assert.equal(await verificarSesionGuardada({ signal: controller.signal }), 'no-disponible')
  // Cancelada justo después de recibir la respuesta (al releer la sesión)
  const tarde = new AbortController()
  let respondio = false
  responder(() => { respondio = true; return json({}) })
  sessionStorage.getItem = (clave) => { if (respondio) tarde.abort(); return Storage.prototype.getItem.call(sessionStorage, clave) }
  assert.equal(await verificarSesionGuardada({ signal: tarde.signal }), 'no-disponible')
  delete sessionStorage.getItem
  responder(() => { limpiarSesion(); return json({}) })
  assert.equal(await verificarSesionGuardada(), 'sin-sesion')
  guardarSesion(sesion())
  responder(() => json({}, 403))
  assert.equal(await verificarSesionGuardada(), 'prohibida')
  guardarSesion(sesion())
  responder(() => json({}, 418))
  assert.equal(await verificarSesionGuardada(), 'no-disponible')
  guardarSesion(sesion())
  bloquearAccesoOffline()
  responder(() => json({}, 503))
  assert.equal(await verificarSesionGuardada(), 'no-disponible')
  navigator.onLine = false
  assert.equal(await verificarSesionGuardada(), 'no-disponible')
})
