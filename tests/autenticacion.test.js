import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

class Storage {
  values = new Map()
  getItem(key) { return this.values.get(key) ?? null }
  setItem(key, value) { this.values.set(key, String(value)) }
  removeItem(key) { this.values.delete(key) }
  clear() { this.values.clear() }
}

globalThis.window = new EventTarget()
globalThis.sessionStorage = new Storage()
globalThis.localStorage = new Storage()
Object.defineProperty(globalThis, 'navigator', { value: { locks: { request: async (_name, fn) => fn() } }, configurable: true })

const { guardarSesion, obtenerSesion, limpiarSesion, esRecordada, tieneAccesoOffline } = await import('../src/auth/sesion.js')
const { solicitarAutenticada, renovar, verificarSesionGuardada } = await import('../src/auth/autenticacion.js')
const { cerrarSesion } = await import('../src/auth/cerrarSesion.js')
const { contarRegistrosEnCola } = await import('../src/storage/agroDb.js')
const { validarParcela } = await import('../src/components/parcelas/reglasParcela.js')
const { listarParcelas, registrarParcela, editarParcela } = await import('../src/api/parcelas.js')
const { obtenerResumenDashboard } = await import('../src/api/dashboard.js')
const { listarTiposCultivo, listarCultivos, registrarCultivo, obtenerDetalleCultivo, editarCultivo, eliminarCultivo } = await import('../src/api/cultivos.js')
const { enviarContacto } = await import('../src/api/contacto.js')
const { validarCultivo, diasDesdeSiembra } = await import('../src/components/cultivos/reglasCultivo.js')
const { validarEdicionCultivo } = await import('../src/components/cultivos/reglasEdicionCultivo.js')
const { obtenerEstadoEsperaLogin } = await import('../src/auth/estadoEsperaLogin.js')
const { comprobarSalud, solicitarApi, solicitarRecuperacionContrasena, restablecerContrasena } = await import('../src/api/cliente.js')
const { obtenerPerfil, actualizarPerfil, actualizarContrasena } = await import('../src/api/perfil.js')
const sesion = (suffix, expired = false) => ({ accessToken: `access-${suffix}`, refreshToken: `refresh-${suffix}`, expiraUtc: new Date(Date.now() + (expired ? -60000 : 600000)).toISOString(), usuario: { id: 1 } })
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

beforeEach(() => { sessionStorage.clear(); localStorage.clear() })

test('persistencia distingue sesión temporal y recordada', () => {
  guardarSesion(sesion('a'))
  assert.equal(esRecordada(), false)
  guardarSesion(sesion('b'), true)
  assert.equal(esRecordada(), true)
  assert.equal(obtenerSesion().accessToken, 'access-b')
  limpiarSesion()
  assert.equal(obtenerSesion(), null)
})

test('la sesión offline queda limitada por la duración elegida y se invalida al cerrar sesión', () => {
  guardarSesion(sesion('offline'))
  assert.equal(tieneAccesoOffline(), true)
  const temporal = obtenerSesion()
  temporal.accesoOfflineHasta = new Date(Date.now() - 1000).toISOString()
  sessionStorage.setItem('agro.sesion', JSON.stringify(temporal))
  assert.equal(tieneAccesoOffline(), false)
  limpiarSesion()
  assert.equal(tieneAccesoOffline(), false)
})

test('sin sesión guardada permite acceso público sin llamar a la API', async () => {
  globalThis.fetch = async () => { throw new Error('No debe llamar a la API') }
  assert.equal(await verificarSesionGuardada(), 'sin-sesion')
})

test('restaura la sesión recordada si la API valida el token', async () => {
  guardarSesion(sesion('recordada'), true)
  globalThis.fetch = async (url, options) => {
    assert.ok(url.endsWith('/api/auth/yo'))
    assert.equal(options.headers.Authorization, 'Bearer access-recordada')
    return json({ id: 1 })
  }
  assert.equal(await verificarSesionGuardada(), 'valida')
})

test('restaurar renueva el token vencido antes de validar la sesión', async () => {
  guardarSesion(sesion('old', true), true)
  globalThis.fetch = async (url) => url.endsWith('/api/auth/renovar') ? json(sesion('new')) : json({ id: 1 })
  assert.equal(await verificarSesionGuardada(), 'valida')
  assert.equal(obtenerSesion().refreshToken, 'refresh-new')
})

test('restaurar conserva la sesión ante un error de red', async () => {
  guardarSesion(sesion('offline'), true)
  globalThis.fetch = async () => { throw new Error('sin red') }
  assert.equal(await verificarSesionGuardada(), 'offline')
  assert.ok(obtenerSesion())
})

test('restaurar no redirige si la renovación fue rechazada', async () => {
  guardarSesion(sesion('vencida', true), true)
  globalThis.fetch = async () => json({ title: 'Sesión vencida' }, 401)
  assert.equal(await verificarSesionGuardada(), 'sin-sesion')
  assert.equal(obtenerSesion(), null)
})

test('envía Bearer, renueva y reutiliza la renovación para peticiones simultáneas', async () => {
  guardarSesion(sesion('old', true), true)
  let renewals = 0
  globalThis.fetch = async (url, options) => {
    if (url.endsWith('/api/auth/renovar')) {
      renewals++
      assert.deepEqual(JSON.parse(options.body), { refreshToken: 'refresh-old' })
      return json(sesion('new'))
    }
    assert.equal(options.headers.Authorization, 'Bearer access-new')
    return json({ id: 1 })
  }
  const result = await Promise.all([solicitarAutenticada('/api/auth/yo'), solicitarAutenticada('/api/auth/yo')])
  assert.equal(renewals, 1)
  assert.deepEqual(result, [{ id: 1 }, { id: 1 }])
  assert.equal(obtenerSesion().refreshToken, 'refresh-new')
})

test('401 al renovar elimina la sesión; un fallo de red la conserva', async () => {
  guardarSesion(sesion('a', true))
  globalThis.fetch = async () => { throw new Error('sin red') }
  await assert.rejects(renovar(), (error) => error.status === 0)
  assert.ok(obtenerSesion())
  globalThis.fetch = async () => json({ title: 'Sesión vencida' }, 401)
  await assert.rejects(renovar(), (error) => error.status === 401)
  assert.equal(obtenerSesion(), null)
})

test('un 401 protegido renueva una vez y reintenta con el token nuevo', async () => {
  guardarSesion(sesion('old'))
  let protectedCalls = 0
  let renewals = 0
  globalThis.fetch = async (url, options) => {
    if (url.endsWith('/api/auth/renovar')) { renewals++; return json(sesion('new')) }
    protectedCalls++
    if (protectedCalls === 1) return json({ title: 'No autorizado' }, 401)
    assert.equal(options.headers.Authorization, 'Bearer access-new')
    return json({ id: 1 })
  }
  assert.deepEqual(await solicitarAutenticada('/api/auth/yo'), { id: 1 })
  assert.equal(renewals, 1)
  assert.equal(protectedCalls, 2)
})

test('no renueva una sesión recordada sin bloqueo entre pestañas', async () => {
  guardarSesion(sesion('a', true), true)
  const locks = navigator.locks
  navigator.locks = undefined
  try {
    await assert.rejects(renovar(), (error) => error.status === 0)
    assert.ok(obtenerSesion())
  } finally { navigator.locks = locks }
})

test('logout envía Bearer y elimina la sesión local tras respuesta 204', async () => {
  guardarSesion(sesion('logout'), true)
  globalThis.fetch = async (url, options) => {
    assert.ok(url.endsWith('/api/auth/logout'))
    assert.equal(options.method, 'POST')
    assert.equal(options.headers.Authorization, 'Bearer access-logout')
    return new Response(null, { status: 204 })
  }
  assert.deepEqual(await cerrarSesion(), { confirmado: true })
  assert.equal(obtenerSesion(), null)
})

test('logout conserva la advertencia de fallo remoto y elimina la sesión local', async () => {
  guardarSesion(sesion('logout'))
  globalThis.fetch = async () => { throw new Error('sin red') }
  assert.deepEqual(await cerrarSesion(), { confirmado: false })
  assert.equal(obtenerSesion(), null)
})

test('un logout en curso no cierra una cuenta distinta iniciada mientras esperaba', async () => {
  guardarSesion(sesion('anterior'))
  let responder
  globalThis.fetch = async () => new Promise((resolve) => { responder = resolve })
  const salida = cerrarSesion()
  await new Promise(setImmediate)
  guardarSesion({ ...sesion('otra'), usuario: { id: 2 } })
  responder(new Response(null, { status: 204 }))
  await salida
  assert.equal(obtenerSesion().usuario.id, 2)
  assert.equal(obtenerSesion().refreshToken, 'refresh-otra')
})

test('logout también elimina el acceso local si tuvo que renovar su propio token', async () => {
  guardarSesion(sesion('vencida', true))
  globalThis.fetch = async (url) => url.endsWith('/api/auth/renovar') ? json(sesion('renovada')) : new Response(null, { status: 204 })
  assert.deepEqual(await cerrarSesion(), { confirmado: true })
  assert.equal(obtenerSesion(), null)
})

test('la comprobación de cola cuenta solo los registros del usuario sin borrarlos', async () => {
  let closed = false
  globalThis.indexedDB = { open: () => {
    const open = {}
    const db = { close: () => { closed = true }, transaction: (name, mode) => {
      assert.equal(name, 'colaSincronizacionUsuario')
      assert.equal(mode, 'readonly')
      const transaction = {
        objectStore: () => ({
          index: (indexName) => {
            assert.equal(indexName, 'userId')
            return {
              getAll: (userId) => {
                assert.equal(userId, 'usuario-1')
                const request = { result: [{ status: 'pendiente' }, { status: 'sincronizado' }, { status: 'error' }] }
                queueMicrotask(() => { request.onsuccess(); transaction.oncomplete() })
                return request
              },
            }
          },
        }),
      }
      return transaction
    } }
    queueMicrotask(() => { open.result = db; open.onsuccess() })
    return open
  } }
  assert.equal(await contarRegistrosEnCola('usuario-1'), 2)
  assert.equal(closed, true)
})

test('validaciones de parcela coinciden con las reglas de superficie y nombre', () => {
  const valid = { nombre: 'Parcela Norte', superficieHa: '1.25', ubicacionReferencia: '' }
  assert.deepEqual(validarParcela(valid), {})
  for (const valor of ['', '0', '-1', 'abc', '1.234', '1000000']) assert.ok(validarParcela({ ...valid, superficieHa: valor }).superficieHa)
  assert.ok(validarParcela({ ...valid, nombre: '   ' }).nombre)
  assert.ok(validarParcela({ ...valid, ubicacionReferencia: 'x'.repeat(151) }).ubicacionReferencia)
})

test('clientes de parcelas y dashboard usan rutas y autorización correctas', async () => {
  guardarSesion(sesion('api'))
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options })
    return json(url.endsWith('/api/parcelas') && !options.method ? [] : { id: 4 })
  }
  const datos = { nombre: 'Parcela', superficieHa: 1.5, ubicacionReferencia: null }
  await listarParcelas()
  await registrarParcela({ ...datos, idLocal: '3fa85f64-5717-4562-b3fc-2c963f66afa6' })
  await editarParcela(4, datos)
  await obtenerResumenDashboard()
  assert.equal(calls.length, 4)
  assert.ok(calls.every((call) => call.options.headers.Authorization === 'Bearer access-api'))
  assert.ok(calls[0].url.endsWith('/api/parcelas'))
  assert.equal(calls[1].options.method, 'POST')
  assert.equal(JSON.parse(calls[1].options.body).idLocal, '3fa85f64-5717-4562-b3fc-2c963f66afa6')
  assert.ok(calls[2].url.endsWith('/api/parcelas/4'))
  assert.equal(calls[2].options.method, 'PUT')
  assert.ok(calls[3].url.endsWith('/api/dashboard/resumen'))
})

test('validaciones de cultivo aplican campos requeridos, fechas y límites del contrato', () => {
  const valid = { nombre: 'Maíz criollo', idTipoCultivo: '2', fechaSiembra: '2026-06-12', idParcela: '4', variedad: 'Criollo', observaciones: 'Semilla propia' }
  assert.deepEqual(validarCultivo(valid, '2026-11-05'), {})
  assert.equal(validarCultivo({ ...valid, fechaSiembra: '2026-11-06' }, '2026-11-05').fechaSiembra, 'La fecha de siembra no puede ser posterior a hoy.')
  assert.ok(validarCultivo({ ...valid, nombre: ' ' }).nombre)
  assert.ok(validarCultivo({ ...valid, idTipoCultivo: '' }).idTipoCultivo)
  assert.ok(validarCultivo({ ...valid, idParcela: '' }).idParcela)
  assert.ok(validarCultivo({ ...valid, variedad: 'v'.repeat(81) }).variedad)
  assert.ok(validarCultivo({ ...valid, observaciones: 'x'.repeat(301) }).observaciones)
  assert.equal(diasDesdeSiembra('2026-11-01', new Date('2026-11-05T12:00:00')), 4)
})

test('clientes de cultivos usan catálogo, filtros paginados, autorización y payload acordado', async () => {
  guardarSesion(sesion('cultivos'))
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url: new URL(url), options })
    if (url.includes('/api/catalogos/tipos-cultivo')) return json([{ id: 2, nombre: 'Maíz' }])
    if (url.includes('/api/cultivos?')) return json({ elementos: [{ id: 8, nombre: 'Maíz' }], total: 1 })
    if (options.method === 'POST') return json({ id: 8, nombre: 'Maíz', tipo: 'Maíz', parcela: 'Norte' }, 201)
    return json({ cultivo: { id: 8 }, avances: [], fotografias: [], totales: { avances: 0, fotografias: 0 } })
  }
  await listarTiposCultivo()
  await listarCultivos({ buscar: ' Maíz ', estado: 'activo', idTipoCultivo: '2', pagina: 2, tamano: 20 })
  const payload = { idLocal: '3fa85f64-5717-4562-b3fc-2c963f66afa6', nombre: 'Maíz', idTipoCultivo: 2, fechaSiembra: '2026-06-12', idParcela: 4 }
  await registrarCultivo(payload)
  await obtenerDetalleCultivo(8)
  assert.equal(calls.length, 4)
  assert.ok(calls.every(({ options }) => options.headers.Authorization === 'Bearer access-cultivos'))
  assert.equal(calls[0].url.pathname, '/api/catalogos/tipos-cultivo')
  assert.equal(calls[1].url.searchParams.get('buscar'), 'Maíz')
  assert.equal(calls[1].url.searchParams.get('estado'), 'activo')
  assert.equal(calls[1].url.searchParams.get('idTipoCultivo'), '2')
  assert.equal(calls[1].url.searchParams.get('pagina'), '2')
  assert.equal(calls[2].url.pathname, '/api/cultivos')
  assert.deepEqual(JSON.parse(calls[2].options.body), payload)
  assert.equal(calls[3].url.pathname, '/api/cultivos/8')
})

test('edición valida estado y fecha de cosecha según contrato', () => {
  const values = { nombre: 'Maíz', idTipoCultivo: '2', fechaSiembra: '2026-06-12', idParcela: '4', estado: 'activo', fechaCosecha: '', variedad: '', observaciones: '' }
  assert.deepEqual(validarEdicionCultivo(values, '2026-11-12'), {})
  assert.equal(validarEdicionCultivo({ ...values, estado: 'finalizado' }, '2026-11-12').fechaCosecha, 'Captura la fecha de cosecha.')
  assert.equal(validarEdicionCultivo({ ...values, estado: 'finalizado', fechaCosecha: '2026-06-11' }, '2026-11-12').fechaCosecha, 'La fecha de cosecha no puede ser anterior a la siembra.')
  assert.equal(validarEdicionCultivo({ ...values, estado: 'finalizado', fechaCosecha: '2026-06-13' }, '2026-11-12').fechaCosecha, undefined)
})

test('clientes de edición/eliminación de cultivos y formulario público usan contratos definidos', async () => {
  guardarSesion(sesion('sprint7'))
  const calls = []
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url: new URL(url), options })
    if (url.endsWith('/api/contacto')) return json({ id: 1 }, 201)
    if (options.method === 'DELETE') return new Response(null, { status: 204 })
    return json({ id: 8, estado: 'finalizado' })
  }
  const payload = { nombre: 'Maíz', idTipoCultivo: 2, variedad: null, fechaSiembra: '2026-06-12', idParcela: 4, estado: 'finalizado', fechaCosecha: '2026-11-01', observaciones: null }
  await editarCultivo(8, payload)
  await eliminarCultivo(8)
  const contacto = { nombre: 'Ana', correo: 'ana@example.com', asunto: 'Consulta', mensaje: 'Hola' }
  await enviarContacto(contacto)
  assert.equal(calls.length, 3)
  assert.equal(calls[0].url.pathname, '/api/cultivos/8')
  assert.equal(calls[0].options.method, 'PUT')
  assert.deepEqual(JSON.parse(calls[0].options.body), payload)
  assert.equal(calls[0].options.headers.Authorization, 'Bearer access-sprint7')
  assert.equal(calls[1].options.method, 'DELETE')
  assert.equal(calls[1].options.headers.Authorization, 'Bearer access-sprint7')
  assert.equal(calls[2].url.pathname, '/api/contacto')
  assert.equal(calls[2].options.method, 'POST')
  assert.deepEqual(JSON.parse(calls[2].options.body), contacto)
  assert.equal(calls[2].options.headers.Authorization, undefined)
})

test('el login explica la espera inicial y ofrece orientación cuando tarda más de cinco segundos', () => {
  assert.match(obtenerEstadoEsperaLogin(0).descripcion, /espera una respuesta segura/i)
  assert.match(obtenerEstadoEsperaLogin(5000).descripcion, /conexión o el tiempo de respuesta del servidor/i)
  assert.match(obtenerEstadoEsperaLogin(5000).descripcion, /no vuelvas a enviar/i)
})

test('la comprobación de salud comparte llamadas iniciales y permite refrescar al reconectar', async () => {
  let llamadas = 0
  globalThis.fetch = async (url, options) => {
    llamadas++
    assert.ok(url.endsWith('/api/salud'))
    assert.equal(options.cache, 'no-store')
    return json({ estado: 'OK' })
  }

  const primera = comprobarSalud()
  const concurrente = comprobarSalud()
  assert.equal(primera, concurrente)
  assert.deepEqual(await Promise.all([primera, concurrente]), [{ estado: 'OK' }, { estado: 'OK' }])
  assert.equal(llamadas, 1)

  assert.deepEqual(await comprobarSalud(), { estado: 'OK' })
  assert.equal(llamadas, 1)

  await comprobarSalud({ renovar: true })
  assert.equal(llamadas, 2)
})

test('una comprobación fallida no bloquea y una llamada posterior puede recuperarse', async () => {
  let llamadas = 0
  globalThis.fetch = async () => {
    llamadas++
    if (llamadas === 1) throw new Error('sin conexión')
    return json({ estado: 'OK' })
  }

  await assert.rejects(comprobarSalud({ renovar: true }), (error) => error.status === 0)
  assert.deepEqual(await comprobarSalud(), { estado: 'OK' })
  assert.equal(llamadas, 2)
})

test('perfil y cambio de contraseña usan rutas autenticadas y payloads acordados', async () => {
  guardarSesion(sesion('perfil'))
  const llamadas = []
  globalThis.fetch = async (url, options) => {
    llamadas.push({ url: new URL(url), options })
    if (options.method === 'PUT' && url.endsWith('/api/perfil/contrasena')) return new Response(null, { status: 204 })
    return json({ nombre: 'Ana', correo: 'ana@example.com' })
  }
  const datosPerfil = {
    nombre: 'Ana',
    apellidoPaterno: 'López',
    apellidoMaterno: '',
    telefono: '1234567890',
    comunidadMunicipio: 'San Miguel',
  }
  await obtenerPerfil()
  await actualizarPerfil(datosPerfil)
  await actualizarContrasena({ contrasenaActual: 'anterior', contrasenaNueva: 'nueva123' })

  assert.equal(llamadas.length, 3)
  assert.equal(llamadas[0].url.pathname, '/api/perfil')
  assert.equal(llamadas[0].options.headers.Authorization, 'Bearer access-perfil')
  assert.equal(llamadas[1].options.method, 'PUT')
  assert.deepEqual(JSON.parse(llamadas[1].options.body), datosPerfil)
  assert.equal(llamadas[2].url.pathname, '/api/perfil/contrasena')
  assert.equal(llamadas[2].options.method, 'PUT')
  assert.deepEqual(JSON.parse(llamadas[2].options.body), { contrasenaActual: 'anterior', contrasenaNueva: 'nueva123' })
})

test('recuperación de contraseña envía solo los datos de los contratos públicos', async () => {
  const llamadas = []
  globalThis.fetch = async (url, options) => {
    llamadas.push({ url, options })
    return url.endsWith('/api/auth/restablecer') ? new Response(null, { status: 204 }) : json({ mensaje: 'ok' })
  }
  await solicitarRecuperacionContrasena('ana@example.com')
  await restablecerContrasena('token-de-prueba', 'nueva1234')

  assert.equal(llamadas[0].url.endsWith('/api/auth/recuperar'), true)
  assert.deepEqual(JSON.parse(llamadas[0].options.body), { correo: 'ana@example.com' })
  assert.equal(llamadas[1].url.endsWith('/api/auth/restablecer'), true)
  assert.deepEqual(JSON.parse(llamadas[1].options.body), { token: 'token-de-prueba', contrasenaNueva: 'nueva1234' })
})

test('los errores HTTP sin detalle del servidor ofrecen instrucciones según el estado', async () => {
  globalThis.fetch = async () => json({}, 413)
  await assert.rejects(solicitarApi('/api/prueba'), (error) => error.message.includes('archivo supera el tamaño permitido'))

  globalThis.fetch = async () => json({}, 500)
  await assert.rejects(solicitarApi('/api/prueba'), (error) => error.message.includes('revisa el resultado antes de volver a enviarla'))
})
