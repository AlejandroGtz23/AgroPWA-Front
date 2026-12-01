// Isolated browser checks, invoked by verificar-correcciones-ux.mjs.
// Only synthetic fixtures and in-page API doubles; no real account/API writes.
import assert from 'node:assert/strict'

function acciones({ evaluar, esperar }) {
  return {
    async escribir(selector, value) {
      await evaluar(`(() => {
        const element = document.querySelector(${JSON.stringify(selector)});
        if (!element) throw new Error('No se encontró el campo de prueba');
        const proto = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(element, ${JSON.stringify(value)});
        element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
      })()`)
    },
    escrituras: () => evaluar("window.__apiCalls.filter(c => c.method !== 'GET').length"),
    async enviar(selector = 'form') {
      await evaluar(`document.querySelector(${JSON.stringify(selector)}).requestSubmit()`)
      await esperar("Boolean(document.querySelector('[data-validation-summary]'))")
      assert.equal(await evaluar('document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1'), true, 'Errores sin desbordamiento horizontal')
    },
  }
}

export async function verificarValidacionesPublicas(api) {
  const { evaluar, esperar, ir } = api
  const { escribir, escrituras, enviar } = acciones(api)
  await ir('/registro')
  await esperar("Boolean(document.querySelector('#registro-nombre'))")
  const antes = await escrituras()
  await escribir('#registro-nombre', 'Ana2')
  assert.equal(await evaluar("document.querySelector('#registro-nombre').getAttribute('aria-invalid')"), null, 'No adelantar errores antes de blur')
  await evaluar("document.querySelector('#registro-nombre').focus(); document.querySelector('#registro-nombre').blur()")
  await esperar("document.querySelector('#registro-nombre').getAttribute('aria-invalid') === 'true'")
  for (const [campo, valor] of Object.entries({ apellidoPaterno: 'López', correo: 'cuenta+prueba@example.invalid', fechaNacimiento: '1990-01-01', contrasena: 'Prueba123', confirmacion: 'Prueba123' })) await escribir(`#registro-${campo}`, valor)
  await evaluar("document.querySelector('[name=aceptaTerminos]').click()")
  await enviar()
  await esperar("document.activeElement.id === 'registro-nombre'")
  assert.equal(await escrituras(), antes)
  await escribir('#registro-nombre', 'Ana María')
  await esperar("!document.querySelector('#registro-nombre').hasAttribute('aria-invalid')")
  await escribir('#registro-contrasena', '        ')
  await escribir('#registro-confirmacion', '        ')
  await enviar()
  await esperar("document.activeElement.id === 'registro-contrasena'")
  assert.equal(await escrituras(), antes)
  const described = await evaluar("document.querySelector('#registro-contrasena').getAttribute('aria-describedby')")
  assert.ok(described.includes('registro-contrasena-ayuda') && described.includes('registro-contrasena-error'))
  await escribir('#registro-contrasena', 'Prueba123')
  await escribir('#registro-confirmacion', 'Prueba123')
  await escribir('#registro-correo', `${'a'.repeat(151)}@example.invalid`)
  await enviar()
  assert.equal(await escrituras(), antes, 'Máximo JS no depende de maxLength')

  await ir('/login?acceso=1')
  await esperar("Boolean(document.querySelector('#email'))")
  await escribir('#email', 'a..b@example.invalid')
  await escribir('#password', 'Clave antigua con espacios')
  await enviar()
  assert.equal(await escrituras(), antes)
  await ir('/recuperar')
  await escribir('#recovery-email', 'a@-example.invalid')
  await enviar()
  assert.equal(await escrituras(), antes)
  await ir('/restablecer?token=token-opaco-sintetico')
  await escribir('#new-password', 'Prueba\u00a0123')
  await escribir('#confirm-password', 'Prueba\u00a0123')
  await enviar()
  assert.equal(await escrituras(), antes)

  await ir('/')
  await evaluar("document.querySelector('#contacto').open = true")
  await escribir('#contacto-nombre', 'Nombre123')
  await escribir('#contacto-correo', 'prueba@example.invalid')
  await escribir('#contacto-mensaje', 'Mensaje con\nsaltos y números 123.')
  await enviar('.contact-form')
  assert.equal(await escrituras(), antes)
}

export async function verificarValidacionesAutenticadas(api) {
  const { evaluar, esperar, ir } = api
  const { escribir, escrituras, enviar } = acciones(api)
  const antes = await escrituras()
  await ir('/app/perfil')
  await esperar("Boolean(document.querySelector('#perfil-nombre'))")
  await escribir('#perfil-nombre', 'Ana2')
  await enviar()
  await esperar("document.activeElement.id === 'perfil-nombre'")
  assert.equal(await escrituras(), antes)
  await escribir('#perfil-nombre', 'Cuenta de prueba') // Preserve the existing profile regression.
  await ir('/app/perfil?seccion=seguridad')
  await escribir('#contrasena-actual', 'Anterior con espacios')
  await escribir('#contrasena-nueva', 'Nueva 123')
  await escribir('#contrasena-confirmar', 'Nueva 123')
  await enviar()
  assert.equal(await escrituras(), antes)
  // The navigation warning is intentional. Clear ephemeral synthetic secrets.
  for (const campo of ['actual', 'nueva', 'confirmar']) await escribir(`#contrasena-${campo}`, '')
  await ir('/app/perfil?seccion=parcelas')
  await evaluar("[...document.querySelectorAll('button')].find(b => b.textContent.includes('Agregar parcela')).click()")
  await escribir('#parcela-nombre', 'Parcela 2')
  await escribir('#parcela-superficieHa', '1e2')
  await enviar()
  assert.equal(await escrituras(), antes)
  await evaluar("[...document.querySelectorAll('button')].find(b => b.textContent.includes('Cancelar y consultar')).click()")

  await ir('/app/cultivos/nuevo')
  await esperar("Boolean(document.querySelector('#cultivo-tipo option[value=\"1\"]'))")
  await escribir('#cultivo-nombre', 'Maíz lote 3')
  await escribir('#cultivo-siembra', '2026-10-01')
  await escribir('#cultivo-parcela', '1')
  await evaluar("document.querySelector('#cultivo-tipo').add(new Option('No autorizado', '999'))")
  await escribir('#cultivo-tipo', '999')
  await enviar()
  assert.equal(await escrituras(), antes)
  // Real browser decoding (not a Node bitmap double), including corrupt <1 MiB.
  assert.equal(await evaluar(`(async () => {
    const { validarFotografia } = await import('/src/components/cultivos/validarFotografia.js');
    const { comprimirFotografia } = await import('/src/components/cultivos/comprimirFotografia.js');
    const canvas = document.createElement('canvas'); canvas.width = 2; canvas.height = 2;
    for (const type of ['image/png', 'image/jpeg']) {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, type));
      const archivo = new File([blob], 'foto de prueba.' + (type === 'image/png' ? 'png' : 'jpg'), { type });
      await validarFotografia(archivo);
      const resultado = await comprimirFotografia(archivo);
      if (!resultado.size || resultado.size > 1024 * 1024) return false;
      if (type === 'image/png') window.__fotoReal = archivo;
    }
    window.__fotoCorrupta = new File([new Uint8Array([137,80,78,71,13,10,26,10])], 'corrupta.png', { type: 'image/png' });
    try { await comprimirFotografia(window.__fotoCorrupta); return false } catch {}
    const input = document.querySelector('.selector-foto__button input');
    const lista = new DataTransfer(); lista.items.add(window.__fotoReal); input.files = lista.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`), true)
  await esperar("document.querySelector('.crop-photo-note strong')?.textContent.includes('Nueva foto')")
  await esperar("Boolean(document.querySelector('.crop-photo-note__preview'))")
  const portada = await evaluar("document.querySelector('.crop-photo-note__preview').src")
  await evaluar(`(() => {
    const input = document.querySelector('.selector-foto__button input'), lista = new DataTransfer();
    lista.items.add(window.__fotoCorrupta); input.files = lista.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`)
  await esperar("Boolean(document.querySelector('#portada-error'))")
  assert.equal(await evaluar("document.querySelector('.crop-photo-note__preview').src"), portada, 'Conservar portada válida')

  await ir('/app/cultivos/1/editar')
  await esperar("Boolean(document.querySelector('#editar-nombre'))")
  await escribir('#editar-nombre', 'x'.repeat(81))
  await enviar()
  assert.equal(await escrituras(), antes)
  // Avoid discarding actual user work: these are only the isolated synthetic values.
  await escribir('#editar-nombre', 'Cultivo de prueba con nombre largo para comprobar adaptación de la tarjeta')
  await ir('/app/cultivos/1/actividad')
  await esperar("Boolean(document.querySelector('#actividad-tipo'))")
  await escribir('#actividad-descripcion', 'x'.repeat(1001))
  await escribir('#actividad-tipo', '1')
  await enviar()
  assert.equal(await escrituras(), antes)
  await evaluar("window.__cultivo.estado = 'Finalizado'")
  await ir('/app')
  await ir('/app/cultivos/1/actividad')
  await esperar("document.body.textContent.includes('Cultivo no activo')")
  await enviar()
  await esperar("document.activeElement.hasAttribute('data-validation-summary')")
  assert.equal(await escrituras(), antes, 'Handler rechaza cultivo inactivo aunque se invoque directamente')
  await evaluar("window.__cultivo.estado = 'Activo'")

  await ir('/app/actividades/1/fotos?cultivo=1')
  await esperar("Boolean(document.querySelector('.activity-photo__pickers'))")
  await evaluar(`(() => {
    const input = document.querySelector('.activity-photo__pickers input[multiple]'), lista = new DataTransfer();
    for (let i = 0; i < 6; i++) lista.items.add(new File([window.__fotoReal], 'foto ' + i + '.png', { type: 'image/png' }));
    input.files = lista.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`)
  await esperar("document.querySelectorAll('.activity-photo').length === 5")
  assert.equal(await escrituras(), antes, 'Seleccionar archivos no los sube')
  await evaluar("window.__detalle.avances[0].fotos = 4")
  await ir('/app')
  await ir('/app/actividades/1/fotos?cultivo=1')
  await esperar("Boolean(document.querySelector('.activity-photo__pickers'))")
  await evaluar(`(() => {
    const input = document.querySelector('.activity-photo__pickers input[multiple]'), lista = new DataTransfer();
    for (let i = 0; i < 2; i++) lista.items.add(new File([window.__fotoReal], 'quinta ' + i + '.png', { type: 'image/png' }));
    input.files = lista.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`)
  await esperar("document.querySelectorAll('.activity-photo').length === 1")
  assert.equal(await escrituras(), antes, 'Cuatro existentes solo permiten seleccionar una más')
  await evaluar("window.__detalle.avances[0].fotos = 0")

  const resultado = await evaluar(`(async () => {
    const { guardarCambioOffline, listarColaOffline } = await import('/src/storage/offlineData.js');
    const { STORE_NAMES, obtenerRegistrosUsuario } = await import('/src/storage/agroDb.js');
    const user = 'cuenta-prueba', id = crypto.randomUUID();
    const antes = await Promise.all([listarColaOffline(user), obtenerRegistrosUsuario(STORE_NAMES.userParcels, user)]);
    try {
      await guardarCambioOffline(user, STORE_NAMES.userParcels, { id, nombre: 'Parcela inválida', superficieHa: 0 }, { entityType: 'parcela', operation: 'crear', idLocal: id, data: { nombre: 'Parcela inválida', superficieHa: 0 } });
      return false;
    } catch (error) { if (!error.validacionLocal) throw error }
    // Valid payload must not smuggle an invalid domain record into the transaction.
    try {
      await guardarCambioOffline(user, STORE_NAMES.userParcels, { id, nombre: 'Parcela inválida', superficieHa: 0 }, { entityType: 'parcela', operation: 'crear', idLocal: id, data: { nombre: 'Parcela válida', superficieHa: 1 } });
      return false;
    } catch (error) { if (!error.validacionLocal) throw error }
    const despues = await Promise.all([listarColaOffline(user), obtenerRegistrosUsuario(STORE_NAMES.userParcels, user)]);
    if (JSON.stringify(antes) !== JSON.stringify(despues)) return false;
    const { guardarRegistroUsuario, modificarDatosUsuario } = await import('/src/storage/agroDb.js');
    const { sincronizarCola } = await import('/src/storage/syncService.js');
    const registro = { ...window.__cultivo, id, localId: id, syncStatus: 'pendiente' };
    const operacion = { id, idLocal: id, entityType: 'cultivo', operation: 'crear', status: 'pendiente', attempts: 0, createdAt: new Date().toISOString(), data: { nombre: 'Cultivo antiguo', idTipoCultivo: 1, idParcela: 1, fechaSiembra: '2026-02-31' } };
    await guardarRegistroUsuario(STORE_NAMES.userCrops, user, registro);
    await guardarRegistroUsuario(STORE_NAMES.userSyncQueue, user, operacion);
    const llamadas = window.__apiCalls.filter(c => c.method !== 'GET').length;
    await sincronizarCola(user);
    await sincronizarCola(user); // Cero intentos no permite reenvío manual ciego.
    const retenida = (await listarColaOffline(user)).find(o => o.id === id);
    if (window.__apiCalls.filter(c => c.method !== 'GET').length !== llamadas || retenida.validacionLocal !== 'invalida' || retenida.attempts !== 0 || JSON.stringify(retenida.data) !== JSON.stringify(operacion.data)) return false;
    // Remove only these fixtures from this fresh, isolated test browser.
    await modificarDatosUsuario(user, [STORE_NAMES.userCrops, STORE_NAMES.userSyncQueue], (_datos, tx) => { tx.delete(STORE_NAMES.userCrops, id); tx.delete(STORE_NAMES.userSyncQueue, id); });
    return true;
  })()`)
  assert.equal(resultado, true, 'Validación precede a todos los puts: registro y cola intactos')
  await ir('/app')
}
