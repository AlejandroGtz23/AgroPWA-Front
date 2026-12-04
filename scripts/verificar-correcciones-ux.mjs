// Opt-in browser regression, no dependencies. Uses a fresh Chrome profile and
// isolated in-page API doubles; never contacts an authenticated real API.
// Run with Vite already running:
// node scripts/verificar-correcciones-ux.mjs http://127.0.0.1:5174
import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { verificarValidacionesPublicas, verificarValidacionesAutenticadas } from './verificar-validaciones.mjs'

const base = process.argv[2] || 'http://127.0.0.1:5174'
const output = join(process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Temp', 'opencode') : tmpdir(), `agro-ux-${Date.now()}`)
await mkdir(output, { recursive: true })
const chrome = process.env.CHROME_PATH || join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe')
const port = 9322
const child = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${join(output, 'browser')}`, '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' })
const pausa = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let socket
const pendientes = new Map()
let numero = 0
const errores = []
const reporte = []
try {
  let targets
  for (let i = 0; i < 40; i += 1) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); break } catch { await pausa(100) }
  }
  assert.ok(targets, 'Chrome no inició')
  socket = new WebSocket(targets.find((item) => item.type === 'page').webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  socket.onmessage = (event) => {
    const data = JSON.parse(event.data)
    if (data.method === 'Runtime.exceptionThrown') errores.push(data.params.exceptionDetails.exception?.description || data.params.exceptionDetails.text)
    const tarea = pendientes.get(data.id)
    if (!tarea) return
    pendientes.delete(data.id)
    clearTimeout(tarea.timer)
    if (data.error) tarea.reject(new Error(data.error.message))
    else tarea.resolve(data.result)
  }
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++numero
    const timer = setTimeout(() => { pendientes.delete(id); reject(new Error(`Timeout: ${method}`)) }, 15000)
    pendientes.set(id, { resolve, reject, timer })
    socket.send(JSON.stringify({ id, method, params }))
  })
  const evaluar = async (expression) => {
    const result = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text)
    return result.result.value
  }
  const esperar = async (expression) => {
    for (let i = 0; i < 60; i += 1) { if (await evaluar(expression)) return; await pausa(50) }
    console.error(await evaluar("({ ruta: location.pathname, texto: document.body.innerText.slice(0, 1600) })"))
    console.error(errores)
    throw new Error(`No se cumplió: ${expression}`)
  }
  const ir = async (ruta) => {
    await evaluar(`history.pushState({}, '', ${JSON.stringify(ruta)}); dispatchEvent(new PopStateEvent('popstate'))`)
    await pausa(150)
    await evaluar('document.fonts.ready')
  }
  await cdp('Page.enable')
  await cdp('Runtime.enable')
  await cdp('Emulation.setFocusEmulationEnabled', { enabled: true })
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.__apiCalls = [];
    if (sessionStorage.getItem('agro.prueba.offline')) Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    window.__perfil = { nombre: 'Cuenta de prueba', correo: 'prueba@example.invalid', apellidoPaterno: null, apellidoMaterno: null, telefono: '1234567890', comunidadMunicipio: null, rol: 'Productor' };
    window.__cultivo = { id: 1, nombre: 'Cultivo de prueba con nombre largo para comprobar adaptación de la tarjeta', idTipoCultivo: 1, tipo: 'Maíz', idParcela: 1, parcela: 'Parcela de prueba', superficieHa: 2, fechaSiembra: '2026-10-01', estado: 'Activo', observaciones: 'Prueba aislada de interfaz', estadoSincronizacion: 'Sincronizado' };
    window.__detalle = { cultivo: window.__cultivo, avances: [{ id: 1, cultivoId: 1, tipo: 'Observación', fechaActividad: '2026-11-01', descripcion: 'Seguimiento de prueba', fotos: 0 }], fotografias: [], totales: { avances: 1, fotografias: 0 } };
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (url, options = {}) => {
      const path = new URL(typeof url === 'string' ? url : url.url, location.origin).pathname;
      if (!path.startsWith('/api/')) return originalFetch(url, options);
      window.__apiCalls.push({ path, method: options.method || 'GET' });
      if (window.__apiCaida) throw new TypeError('Fallo de red de prueba');
      if (path === '/api/perfil') {
        if (options.method === 'PUT') { Object.assign(window.__perfil, JSON.parse(options.body)); if (window.__fallarLectura) window.__getPerfilError = true; return new Response(null, { status: 200 }); }
        if (window.__getPerfilError) return new Response('{}', { status: 503 });
        return Response.json(window.__perfil);
      }
      if (path === '/api/auth/yo') return Response.json({ id: 'cuenta-prueba' });
      if (path === '/api/dashboard/resumen') return Response.json({ nombre: 'Cuenta de prueba', cultivosActivos: 1, avancesDelMes: 1, actividadReciente: [{ fecha: '2026-11-01', cultivo: 'Cultivo de prueba', tipo: 'Observación' }] });
      if (path === '/api/catalogos/tipos-cultivo') return Response.json([{ id: 1, nombre: 'Maíz' }]);
      if (path === '/api/catalogos/tipos-actividad') return Response.json([{ id: 1, nombre: 'Observación' }]);
      if (path === '/api/parcelas') return Response.json([{ id: 1, nombre: 'Parcela de prueba', superficieHa: 2, numeroCultivos: 1 }]);
      if (path === '/api/cultivos') return Response.json({ elementos: [window.__cultivo], total: 1 });
      if (path === '/api/cultivos/1') return Response.json(window.__detalle);
      if (path === '/api/dispositivos') return Response.json({ idDispositivo: 1, sincronizarAuto: false, soloWifi: false });
      return Response.json({});
    };
  ` })
  await cdp('Page.navigate', { url: base })
  await esperar("Boolean(document.querySelector('.hero'))")
  const widths = [320, 360, 375, 390, 414, 768, 800, 801, 1024, 1440]
  async function medir(rutas) {
    for (const width of widths) {
      await cdp('Emulation.setDeviceMetricsOverride', { width, height: 950, deviceScaleFactor: 1, mobile: false })
      for (const ruta of rutas) {
        await ir(ruta)
        const medidas = await evaluar(`({
          ancho: document.documentElement.clientWidth,
          contenido: document.documentElement.scrollWidth,
          main: document.querySelectorAll('main').length,
          anidados: document.querySelectorAll('a button').length,
          ruta: location.pathname + location.search,
          desbordados: [...document.querySelectorAll('body *')].filter(e => {
            const r = e.getBoundingClientRect();
            return r.width > 0 && getComputedStyle(e).position !== 'fixed' && (r.right > innerWidth + 1 || r.left < -1);
          }).slice(0, 6).map(e => e.className)
        })`)
        assert.equal(medidas.main, 1, `main: ${ruta} @${width}`)
        assert.equal(medidas.anidados, 0, `botones anidados: ${ruta}`)
        reporte.push({ ruta, width, ...medidas })
        if ([390, 1440].includes(width)) {
          const screenshot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })
          await writeFile(join(output, `${width}-${ruta.replace(/[^a-z0-9]+/gi, '-') || 'landing'}.png`), Buffer.from(screenshot.data, 'base64'))
        }
      }
    }
  }
  await medir(['/', '/login?acceso=1', '/registro', '/recuperar', '/restablecer', '/no-existe'])
  for (const width of [320, 360, 390]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: false })
    await ir('/')
    const accesos = await evaluar(`(() => {
      const marca = document.querySelector('.public-nav > .brand').getBoundingClientRect();
      const login = document.querySelector('.public-nav__action--login').getBoundingClientRect();
      const registro = document.querySelector('.public-nav__action--register').getBoundingClientRect();
      return {
        marcaTop: marca.top, loginTop: login.top, registroTop: registro.top,
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        overflowItems: [...document.querySelectorAll('.public-nav, .public-nav *')].filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1);
        }).map((e) => ({ tag: e.tagName, className: e.className?.baseVal || e.className, left: e.getBoundingClientRect().left, right: e.getBoundingClientRect().right, width: e.getBoundingClientRect().width })),
        loginLabel: document.querySelector('.public-nav__action--login').innerText.trim(),
        registerLabel: document.querySelector('.public-nav__action--register').innerText.trim(),
        loginAccessibleName: document.querySelector('.public-nav__action--login').getAttribute('aria-label'),
        registerAccessibleName: document.querySelector('.public-nav__action--register').getAttribute('aria-label'),
      };
    })()`)
    assert.equal(accesos.overflow, false, `landing con desbordamiento @${width}: ${JSON.stringify(accesos.overflowItems)}`)
    assert.ok(Math.abs(accesos.marcaTop - accesos.loginTop) < 12, `login no está en la fila superior @${width}`)
    assert.ok(Math.abs(accesos.loginTop - accesos.registroTop) < 4, `accesos desalineados @${width}`)
    assert.ok(['Iniciar sesión', 'Entrar'].includes(accesos.loginLabel))
    assert.ok(['Crear cuenta', 'Registro'].includes(accesos.registerLabel))
    assert.equal(accesos.loginAccessibleName, 'Iniciar sesión')
    assert.equal(accesos.registerAccessibleName, 'Crear cuenta')
  }
  for (const width of [390, 1440]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height: 950, deviceScaleFactor: 1, mobile: false })
    await verificarValidacionesPublicas({ evaluar, esperar, ir, cdp })
  }
  await evaluar(`(async () => {
    const { guardarSesion } = await import('/src/auth/sesion.js');
    const { guardarRegistroUsuario, STORE_NAMES } = await import('/src/storage/agroDb.js');
    await guardarRegistroUsuario(STORE_NAMES.userSyncSettings, 'cuenta-prueba', { id: 'settings', idDispositivo: 1, sincronizarAuto: false, soloWifi: false });
    guardarSesion({ accessToken: 'token-aislado-prueba', refreshToken: 'renovacion-aislada-prueba', expiraUtc: new Date(Date.now() + 3600000).toISOString(), usuario: { id: 'cuenta-prueba' } });
  })()`)
  await ir('/app')
  await esperar("Boolean(document.querySelector('.dashboard-welcome'))")
  await medir(['/app', '/app/cultivos', '/app/cultivos/nuevo', '/app/cultivos/1', '/app/cultivos/1/editar', '/app/cultivos/1/actividad', '/app/actividades/1/fotos?cultivo=1', '/app/parcelas', '/app/sincronizacion', '/app/perfil', '/app/perfil?seccion=seguridad', '/app/ayuda'])
  const desbordamientos = reporte.filter((item) => item.contenido > item.ancho + 1)
  await writeFile(join(output, 'mediciones.json'), JSON.stringify(reporte, null, 2))
  console.log(`Capturas y mediciones: ${output}`)
  assert.deepEqual(desbordamientos, [], `Desbordamiento: ${JSON.stringify(desbordamientos)}`)
  for (const width of [390, 1440]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height: 950, deviceScaleFactor: 1, mobile: false })
    await verificarValidacionesAutenticadas({ evaluar, esperar, ir, cdp })
  }
  await ir('/app/perfil')
  await esperar("Boolean(document.querySelector('#perfil-nombre'))")
  await evaluar(`(() => { const input = document.querySelector('#perfil-nombre'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Nombre actualizado de prueba'); input.dispatchEvent(new Event('input', { bubbles: true })); })()`)
  await evaluar("document.querySelector('form').requestSubmit()")
  await esperar("document.body.textContent.includes('Perfil actualizado y verificado')")
  assert.equal(await evaluar("window.__apiCalls.filter(c => c.path === '/api/perfil').slice(-1)[0].method"), 'GET')
  await evaluar("window.__fallarLectura = true")
  await evaluar("document.querySelector('form').requestSubmit()")
  await esperar("document.body.textContent.includes('Guardado confirmado; no pudimos actualizar la vista')")
  await evaluar("window.__getPerfilError = false; window.__fallarLectura = false")
  const puts = await evaluar("window.__apiCalls.filter(c => c.path === '/api/perfil' && c.method === 'PUT').length")
  await evaluar("document.querySelector('form').requestSubmit()")
  await esperar("document.body.textContent.includes('Perfil actualizado y verificado')")
  assert.equal(await evaluar("window.__apiCalls.filter(c => c.path === '/api/perfil' && c.method === 'PUT').length"), puts, 'Recuperar lectura no repite PUT')
  await ir('/app')
  await evaluar("[...document.querySelectorAll('button')].find(e => e.getAttribute('aria-label') === 'Contraer navegación').click()")
  await esperar("getComputedStyle(document.querySelector('aside.sidebar')).display === 'none'")
  assert.equal(await evaluar("document.activeElement.getAttribute('aria-label')"), 'Mostrar navegación')
  assert.equal(await evaluar("[...document.querySelectorAll('button')].some(e => e.textContent.trim() === '×')"), false)
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false })
  await pausa(100)
  await evaluar("[...document.querySelectorAll('button')].find(e => e.getAttribute('aria-label') === 'Abrir navegación').click()")
  await esperar("Boolean(document.querySelector('dialog[open]'))")
  assert.equal(await evaluar("[...document.querySelectorAll('button')].find(e => e.getAttribute('aria-label') === 'Abrir navegación').getAttribute('aria-expanded')"), 'true')
  await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await esperar("!document.querySelector('dialog[open]')")
  assert.equal(await evaluar("document.activeElement.getAttribute('aria-label')"), 'Abrir navegación')
  await evaluar("[...document.querySelectorAll('button')].find(e => e.getAttribute('aria-label') === 'Abrir navegación').click()")
  await esperar("Boolean(document.querySelector('dialog[open]'))")
  await evaluar("document.querySelector('dialog .sidebar nav a[href=\"/app/cultivos\"]').click()")
  await esperar("!document.querySelector('dialog[open]') && location.pathname === '/app/cultivos'")
  await ir('/app')
  await esperar("Boolean(document.querySelector('[aria-label=\"Cómo instalar Agro\"]'))")
  await evaluar("document.querySelector('[aria-label=\"Cómo instalar Agro\"]').click()")
  await esperar("Boolean(document.querySelector('.install-modal[open]'))")
  assert.equal(await evaluar("document.querySelector('.install-modal').textContent.includes('Android y escritorio') && document.querySelector('.install-modal').textContent.includes('iPhone y iPad')"), true)
  assert.equal(await evaluar("document.body.style.overflow"), 'hidden')
  await evaluar("[...document.querySelectorAll('.install-modal button')].find(b => b.textContent === 'Entendido').click()")
  await esperar("!document.querySelector('.install-modal[open]')")
  await ir('/app/parcelas')
  await esperar("document.querySelector('h1')?.textContent === 'Mis parcelas'")
  await ir('/app/perfil?seccion=parcelas')
  await esperar("location.pathname === '/app/parcelas'")
  await ir('/app')
  const offline = await evaluar(`(async () => {
    const { guardarCambioOffline, listarColaOffline, obtenerDetalleCultivoOffline, cachearDetalleCultivo, guardarCatalogoOffline } = await import('/src/storage/offlineData.js');
    const { STORE_NAMES, obtenerRegistrosUsuario, modificarDatosUsuario } = await import('/src/storage/agroDb.js');
    const { reconciliarResultado } = await import('/src/storage/syncService.js');
    const user = 'cuenta-prueba';
    const parcela = crypto.randomUUID(), cultivo = crypto.randomUUID(), avance = crypto.randomUUID();
    await guardarCatalogoOffline(user, 'tipos-cultivo', [{ id: 1, nombre: 'Maíz' }]);
    await guardarCatalogoOffline(user, 'tipos-actividad', [{ id: 1, nombre: 'Avance' }]);
    const datosCultivo = { nombre: 'Cultivo local', idTipoCultivo: 1, fechaSiembra: '2026-10-01', variedad: null, observaciones: null, idLocalParcela: parcela, idParcela: null };
    const datosAvance = { idTipoActividad: 1, fechaActividad: '2026-11-01T18:00:00.000Z', descripcion: 'Avance local', duracionMin: null, metodoRiego: null, producto: null, cantidad: null, unidad: null };
    await guardarCambioOffline(user, STORE_NAMES.userParcels, { id: parcela, nombre: 'Parcela local', superficieHa: 1 }, { entityType: 'parcela', operation: 'crear', idLocal: parcela, data: { nombre: 'Parcela local', superficieHa: 1 } });
    await guardarCambioOffline(user, STORE_NAMES.userCrops, { ...window.__cultivo, id: cultivo, nombre: 'Cultivo local', estado: 'Activo', idParcela: parcela }, { entityType: 'cultivo', operation: 'crear', idLocal: cultivo, data: datosCultivo });
    await guardarCambioOffline(user, STORE_NAMES.userCrops, { ...window.__cultivo, id: cultivo, localId: cultivo, nombre: 'Editado antes de sync', estado: 'Activo', idParcela: parcela }, { entityType: 'cultivo', operation: 'editar', idLocal: cultivo, data: { ...datosCultivo, nombre: 'Editado antes de sync', estado: 'activo', fechaCosecha: null } });
    await guardarCambioOffline(user, STORE_NAMES.userActivities, { ...datosAvance, id: avance, cultivoId: cultivo }, { entityType: 'avance', operation: 'crear', idLocal: avance, data: { ...datosAvance, idLocalCultivo: cultivo, idCultivo: null } });
    const cola = await listarColaOffline(user);
    if (cola.length !== 3 || cola.find(o => o.idLocal === cultivo).operation !== 'crear') throw new Error('Coalescencia inválida');
    const stores = [STORE_NAMES.userParcels, STORE_NAMES.userCrops, STORE_NAMES.userActivities, STORE_NAMES.userSyncQueue];
    for (const [local, id] of [[parcela, 51], [cultivo, 52], [avance, 53]]) {
      const op = (await listarColaOffline(user)).find(o => o.idLocal === local);
      await modificarDatosUsuario(user, stores, (datos, tx) => reconciliarResultado(datos, tx, op, { idLocal: local, id, estado: 'sincronizado' }));
    }
    const detalle = await obtenerDetalleCultivoOffline(user, '52');
    if (detalle.cultivo.nombre !== 'Editado antes de sync' || detalle.avances.length !== 1 || detalle.avances[0].cultivoId !== '52') throw new Error('Remapeo inválido');
    if ((await obtenerRegistrosUsuario(STORE_NAMES.userCrops, 'otra-cuenta')).length) throw new Error('Aislamiento inválido');
    const nuevo = crypto.randomUUID();
    await guardarCambioOffline(user, STORE_NAMES.userActivities, { ...datosAvance, id: nuevo, cultivoId: '52', descripcion: 'Pendiente protegido' }, { entityType: 'avance', operation: 'crear', idLocal: nuevo, data: { ...datosAvance, descripcion: 'Pendiente protegido', idCultivo: 52 } });
    await cachearDetalleCultivo(user, { cultivo: { ...detalle.cultivo, nombre: 'Servidor' }, avances: [{ id: nuevo, descripcion: 'No debe sobrescribir' }] });
    if (!(await obtenerDetalleCultivoOffline(user, '52')).avances.some(a => a.descripcion === 'Pendiente protegido')) throw new Error('Caché sobrescribió pendiente');
    window.__apiCaida = true;
    sessionStorage.setItem('agro.prueba.offline', '1');
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    dispatchEvent(new Event('offline'));
    return { cola: (await listarColaOffline(user)).length, avancePendiente: nuevo };
  })()`)
  await ir('/app/cultivos')
  await esperar("document.body.textContent.includes('Mostrando las copias disponibles')")
  await cdp('Page.reload')
  await esperar("document.querySelector('h1')?.textContent === 'Mis cultivos'")
  const persistencia = await evaluar(`(async () => { const { listarColaOffline } = await import('/src/storage/offlineData.js'); return (await listarColaOffline('cuenta-prueba')).some(o => o.idLocal === ${JSON.stringify(offline.avancePendiente)} && o.status === 'pendiente'); })()`)
  assert.equal(persistencia, true, 'Persistencia tras recarga')
  await ir('/')
  await esperar("location.pathname === '/app'")
  await ir('/login')
  await esperar("location.pathname === '/app'")
  await evaluar(`sessionStorage.setItem('agro.sesion', JSON.stringify({ ...JSON.parse(sessionStorage.getItem('agro.sesion')), accesoOfflineHasta: new Date(0).toISOString() })); dispatchEvent(new Event('agro-sesion'))`)
  await esperar("document.body.textContent.includes('no hay acceso local vigente')")
  assert.deepEqual(errores, [], 'Excepciones de navegador')
  await writeFile(join(output, 'resultados.json'), JSON.stringify({ browser: await cdp('Browser.getVersion'), mediciones: reporte, pruebas: ['Validaciones públicas y privadas: blur, foco y cero escrituras', 'Fotos reales/corruptas y portada conservada', 'Máximo cinco fotos sin subida automática', 'Validación atómica previa a registro/cola', 'Perfil PUT + GET', 'PUT confirmado / GET fallido', 'Sidebar y foco', 'Drawer Escape y devolución de foco', 'Modal de instalación y ruta de parcelas', 'IndexedDB nativo: creación, coalescencia, remapeo y aislamiento', 'Caché frente a avance pendiente', 'Persistencia tras recarga'], errores }, null, 2))
  console.log(JSON.stringify({ resultado: 'OK', mediciones: reporte.length, desbordamientos: 0, errores: errores.length, evidencias: output }))
} finally {
  socket?.close()
  child.kill()
}
