import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decimalPositivo, errorCorreo, errorPersona, errorTelefono, errorTexto, errorContrasenaNueva, erroresContrasenas, fechaActualMexico, fechaReal, normalizarPersona } from '../src/validation/reglas.js'
import { datosRegistro, validarContacto, validarRegistro } from '../src/validation/formularios.js'
import { datosPerfil, validarPerfil } from '../src/components/perfil/reglasPerfil.js'
import { validarCultivo } from '../src/components/cultivos/reglasCultivo.js'
import { validarEdicionCultivo } from '../src/components/cultivos/reglasEdicionCultivo.js'
import { validarActividad } from '../src/components/cultivos/reglasActividad.js'
import { validarParcela } from '../src/components/parcelas/reglasParcela.js'
import { validarFiltros } from '../src/validation/filtros.js'
import { validarPreferencias } from '../src/validation/preferencias.js'
import { contextoFotosValido, idServidorValido } from '../src/validation/contexto.js'
import { exigirOperacionValida, validarOperacion, ALMACENES_VALIDACION } from '../src/validation/operaciones.js'
import { prepararLoteValidado, seleccionarLote } from '../src/storage/syncService.js'
import { validarFotografia, MAX_ENTRADA_FOTO } from '../src/components/cultivos/validarFotografia.js'
import { comprimirFotografia } from '../src/components/cultivos/comprimirFotografia.js'
import { resumenErroresNoAsignados } from '../src/validation/erroresApi.js'

const hoy = '2026-12-01'
const registro = { nombre: 'Ana', apellidoPaterno: 'López', apellidoMaterno: '', telefono: '', correo: 'Ana+campo@sub.example.com', fechaNacimiento: '1990-01-01', contrasena: 'Prueba123', confirmacion: 'Prueba123', aceptaTerminos: true }
const cultivo = { id: '2', localId: 'cultivo-local', nombre: 'Maíz lote 3', idTipoCultivo: '1', idParcela: '1', variedad: 'H-48', fechaSiembra: '2026-10-01', observaciones: '', estado: 'Activo' }
const contexto = { tipos: [{ id: 1, nombre: 'Maíz' }], parcelas: [{ id: '1', localId: 'parcela-local', nombre: 'Parcela 2' }] }
const actividad = { idTipoActividad: '1', fecha: '2026-11-01', descripcion: 'Riego 2 líneas', duracionMin: '40', metodoRiego: 'Microaspersión 2 líneas', producto: '', cantidad: '', unidad: '' }
const tiposActividad = [{ id: 1, nombre: 'Riego' }, { id: 2, nombre: 'Fertilización' }, { id: 3, nombre: 'Avance' }]

for (const nombre of ['María José', 'Muñoz', 'De la Cruz', 'O’Neill', "O'Neill", 'Ana-María', 'Mari\u0301a']) {
  test(`CA01 persona Unicode: ${nombre}`, () => assert.equal(errorPersona(nombre), ''))
}
test('CA02 personas rechazan dígitos Unicode, separadores sueltos, controles, emojis y tipos incorrectos', () => {
  for (const nombre of ['Ana2', '１２３', 'López9', 'Ana_', '😀', '--', "Ana''María", 'Ana - María', 'Ana\u200b', '\tAna', 'Ana\n', '\u0301Ana', {}, 123]) assert.ok(errorPersona(nombre), String(nombre))
})
test('CA03 normaliza nombres sin borrar caracteres inválidos ni alterar mayúsculas', () => {
  assert.equal(normalizarPersona('  Mari\u0301a   José  '), 'María José')
  assert.equal(normalizarPersona('Ana2'), 'Ana2')
})
test('CA04 mantiene opcionales y obligatoriedad distintos de registro y perfil', () => {
  assert.deepEqual(validarRegistro(registro, hoy), {})
  assert.equal(validarPerfil({ ...registro, telefono: '', apellidoPaterno: '' }).apellidoPaterno, undefined)
  assert.ok(validarPerfil({ ...registro, telefono: '' }).telefono)
  assert.equal(errorPersona('A'), '') // No activar mínimo propuesto de opcionales.
  assert.equal(errorPersona('A', { minimo: 2 }).length > 0, true)
})
test('CA05 teléfono es cadena ASCII con ceros iniciales, no un número', () => {
  assert.equal(errorTelefono(' 0123456789 ', true), '')
  for (const value of ['123', '12345678901', '+521234567890', '123 456789', '123-456789', '１２３４５６７８９０', 1234567890, '0123456789\n']) assert.ok(errorTelefono(value, true))
  assert.equal(datosRegistro({ ...registro, telefono: '0123456789' }).telefono, '0123456789')
})
test('CA06–08 correo compartido, alias/punycode, estructura y límites por contexto', () => {
  for (const correo of [' nombre+campo@sub.dominio.com ', "O'Neill@dominio.technology", 'a@xn--maana-pta.com']) assert.equal(errorCorreo(correo), '')
  for (const correo of ['a', 'a@dominio', 'a@@dominio.com', 'a b@dominio.com', 'a..b@dominio.com', 'a@-dominio.com', 'a@dominio..com', '.a@dominio.com', 'a.@dominio.com', 'a@dominio-.com', 'a\u202e@dominio.com']) assert.ok(errorCorreo(correo), correo)
  const correo = `${'a'.repeat(64)}@${'b'.repeat(63)}.example.com`
  assert.equal(errorCorreo(correo, { maximo: correo.length }), '')
  assert.ok(errorCorreo(correo, { maximo: correo.length - 1 }))
  assert.equal(datosRegistro({ ...registro, correo: ' Ana+Campo@DOMINIO.COM ' }).correo, 'Ana+Campo@DOMINIO.COM')
  assert.equal(errorCorreo('josé@dominio.com'), '') // Compatibility, not proof of SMTPUTF8.
})
test('CA09–12 nuevas claves no se alteran; límites contextuales y credenciales antiguas compatibles', () => {
  for (const size of [8, 72]) assert.equal(errorContrasenaNueva('a'.repeat(size), { maximo: 72 }), '')
  for (const size of [7, 73]) assert.ok(errorContrasenaNueva('a'.repeat(size), { maximo: 72 }))
  assert.equal(errorContrasenaNueva('a'.repeat(73)), '') // Reset/perfil cap pending contract.
  for (const espacio of [' ', '\t', '\n', '\u00a0', '\u200b', '\u202e', '\u034f', '\ufe0f', '\u115f']) {
    for (const valor of [`${espacio}Prueba123`, `Prueba${espacio}123`, `Prueba123${espacio}`]) assert.ok(errorContrasenaNueva(valor))
  }
  assert.ok(errorContrasenaNueva('        '))
  assert.ok(erroresContrasenas('Prueba123', '').confirmacion)
  assert.ok(erroresContrasenas('Prueba123', 'prueba123').confirmacion)
  assert.equal(datosRegistro(registro).contrasena, registro.contrasena)
})
test('CA13 textos agrícolas/geográficos y contratos vacíos se conservan', () => {
  assert.deepEqual(validarCultivo(cultivo, hoy, contexto), {})
  assert.deepEqual(validarParcela({ nombre: 'Parcela 2', superficieHa: '2.5', ubicacionReferencia: '#2 / lote 3' }), {})
  assert.equal(validarPerfil({ ...registro, telefono: '0123456789', comunidadMunicipio: '20 de Noviembre' }).comunidadMunicipio, undefined)
  assert.equal(datosPerfil({ ...registro, apellidoMaterno: null }).apellidoMaterno, '')
  assert.equal(datosRegistro(registro).apellidoMaterno, null)
  assert.equal(Object.hasOwn(datosPerfil(registro), 'correo'), false)
})
test('CA14 conserva superficie y mensajes de rango/precisión', () => {
  for (const value of ['0.01', '999999.99', ' 2.50 ']) assert.equal(decimalPositivo(value, { decimales: 2, maximo: 999999.99 }), true)
  for (const value of ['0', '1000000', '1.234', '1e2', '12abc', '1,5', '-1', '+1', '1 2', '1.']) assert.equal(decimalPositivo(value, { decimales: 2, maximo: 999999.99 }), false, value)
  assert.match(validarParcela({ nombre: 'Parcela', superficieHa: 'abc' }).superficieHa, /999999\.99.*2 decimales/)
})
test('CA15–16 números léxicos, seguros y pequeños positivos sin mínimo inventado', () => {
  for (const value of ['1', '40']) assert.equal(decimalPositivo(value, { entero: true }), true)
  for (const value of ['1.5', '1.0', '1e2', '0x10', '0', '-2', '+2', '9007199254740992']) assert.equal(decimalPositivo(value, { entero: true }), false)
  for (const value of ['2.5', '0.000001', '0002.50', 0.0000001]) assert.equal(decimalPositivo(value), true, String(value))
  for (const value of ['0', '1e2', '0x10', 'abc', 'Infinity', '0.100000000000000000001', '9007199254740990.1', '0.' + '0'.repeat(400) + '1', Infinity, true]) assert.equal(decimalPositivo(value), false, String(value))
})
test('CA17 campos condicionales provienen del tipo del catálogo, no de nombreTipo', () => {
  const contextoActividad = { tipos: tiposActividad, estado: 'listo', cropId: cultivo.id }
  assert.deepEqual(validarActividad(actividad, cultivo, hoy, contextoActividad), {})
  for (const cambio of [{ duracionMin: '1e2' }, { metodoRiego: '123' }, { metodoRiego: '@@' }]) assert.notDeepEqual(validarActividad({ ...actividad, ...cambio }, cultivo, hoy, contextoActividad), {})
  const fertilizacion = { ...actividad, idTipoActividad: '2', nombreTipo: 'Avance', producto: '18-46-00', cantidad: '0.001', unidad: 'kg/ha' }
  assert.deepEqual(validarActividad(fertilizacion, cultivo, hoy, contextoActividad), {})
  assert.ok(validarActividad({ ...fertilizacion, unidad: '123' }, cultivo, hoy, contextoActividad).unidad)
  assert.deepEqual(validarActividad({ ...actividad, idTipoActividad: '3', duracionMin: 'abc' }, cultivo, hoy, contextoActividad), {})
})
test('CA18 texto completo: máximos JS, controles, multilínea y opcionales blancos', () => {
  assert.equal(errorTexto('a'.repeat(1000), { maximo: 1000 }), '')
  assert.ok(errorTexto('a'.repeat(1001), { maximo: 1000 }))
  assert.equal(errorTexto('Observación 2\n\tLote #3', { multilinea: true }), '')
  for (const value of ['a\u0000', 'a\u202e', 'a\u200b']) assert.ok(errorTexto(value, { multilinea: true }))
  assert.equal(errorTexto('   '), '')
  assert.ok(validarActividad({ ...actividad, descripcion: 'x'.repeat(1001) }, cultivo, hoy).descripcion)
  assert.ok(validarCultivo({ ...cultivo, observaciones: 'x'.repeat(301) }, hoy).observaciones)
  assert.ok(validarContacto({ nombre: 'Ana', correo: registro.correo, asunto: '', mensaje: 'x'.repeat(1001) }).mensaje)
})
test('CA19–20 fechas reales, nacimiento, dependencias y cambio de día mexicano', () => {
  for (const fecha of ['2026-02-31', '2026-02-29', '1900-02-29', '2026-1-01', '0000-01-01', '2026-04-31']) assert.equal(fechaReal(fecha), false, fecha)
  for (const fecha of ['2024-02-29', '2000-02-29', '1900-01-01']) assert.equal(fechaReal(fecha), true)
  assert.equal(fechaActualMexico(new Date('2026-12-02T02:00:00Z')), '2026-12-01')
  assert.equal(fechaActualMexico(new Date('2026-12-02T06:00:00Z')), '2026-12-02')
  for (const fecha of ['1899-12-31', hoy, '2026-02-31']) assert.ok(validarRegistro({ ...registro, fechaNacimiento: fecha }, hoy).fechaNacimiento)
  assert.deepEqual(validarRegistro({ ...registro, fechaNacimiento: '1900-01-01' }, hoy), {})
  assert.ok(validarEdicionCultivo({ ...cultivo, estado: 'finalizado', fechaCosecha: '2026-02-31' }, hoy).fechaCosecha)
  assert.ok(validarEdicionCultivo({ ...cultivo, estado: 'finalizado', fechaCosecha: '2026-09-30' }, hoy).fechaCosecha)
  assert.deepEqual(validarEdicionCultivo({ ...cultivo, estado: 'finalizado', fechaCosecha: hoy }, hoy), {})
})
test('CA21–22 selecciones conocidas, contexto y referencias locales, sin coacción de IDs', () => {
  assert.ok(validarCultivo({ ...cultivo, idTipoCultivo: '999' }, hoy, contexto).idTipoCultivo)
  assert.ok(validarCultivo(cultivo, hoy, { tipos: null, parcelas: null }).contexto)
  assert.deepEqual(validarCultivo({ ...cultivo, idParcela: 'parcela-local' }, hoy, { ...contexto, parcelas: [{ id: 'parcela-local' }] }), {})
  assert.ok(validarActividad(actividad, { ...cultivo, estado: 'Finalizado' }, hoy).contexto)
  assert.ok(validarContacto({ nombre: 'Ana', correo: registro.correo, mensaje: 'Hola', asunto: 'Inventado' }).asunto)
  assert.equal(idServidorValido('0x10'), false)
  assert.equal(idServidorValido({ toString: () => '1' }), false)
  assert.deepEqual(validarFiltros({ buscar: 'H-48', pagina: 1 }, []), {})
  assert.ok(validarFiltros({ buscar: 'x'.repeat(81), pagina: 1 }, []).buscar)
  for (const pagina of [0, 1.5, '1', NaN]) assert.ok(validarFiltros({ pagina }, []).pagina)
  const detalle = { cultivo: { id: 1 }, avances: [{ id: 2 }] }
  assert.equal(contextoFotosValido(detalle, { id: 2 }, '1', '2'), true)
  assert.equal(contextoFotosValido(detalle, { id: 2, cultivoId: 9 }, '1', '2'), false)
  assert.equal(contextoFotosValido(detalle, { id: 2 }, 'uuid-local', '2'), false)
})

function snapshot() {
  return {
    parcelasUsuario: [{ ...contexto.parcelas[0], userId: 'cuenta' }],
    cultivosUsuario: [{ ...cultivo, userId: 'cuenta' }],
    avancesUsuario: [],
    catalogosUsuario: [{ id: 'tipos-cultivo', elementos: contexto.tipos }, { id: 'tipos-actividad', elementos: tiposActividad }],
    colaSincronizacionUsuario: [],
  }
}
const operacion = (changes = {}) => ({ id: 'op-cultivo', userId: 'cuenta', idLocal: cultivo.localId, entityType: 'cultivo', operation: 'crear', status: 'pendiente', attempts: 0, data: { nombre: cultivo.nombre, idTipoCultivo: 1, idParcela: 1, fechaSiembra: cultivo.fechaSiembra, variedad: 'H-48', observaciones: null }, ...changes })
test('CA25 validación de payloads no escribe ni transforma datos y reconoce cuentas/locales', () => {
  const datos = snapshot()
  assert.deepEqual(validarOperacion(operacion(), datos, 'cuenta', hoy).errores, {})
  assert.deepEqual(validarOperacion(operacion({ data: { ...operacion().data, idParcela: null, idLocalParcela: 'parcela-local' } }), datos, 'cuenta', hoy).errores, {})
  assert.ok(validarOperacion(operacion({ userId: 'otra' }), datos, 'cuenta', hoy).errores.contexto)
  const invalida = operacion({ data: { ...operacion().data, fechaSiembra: '2026-02-31' } })
  const antes = JSON.stringify([datos, invalida])
  assert.throws(() => exigirOperacionValida(invalida, datos, 'cuenta'), /No se guardaron/)
  assert.equal(JSON.stringify([datos, invalida]), antes)
  assert.deepEqual(validarOperacion(operacion({ operation: 'eliminar', data: { id: 2 } }), datos, 'cuenta', hoy).errores, {})
  assert.ok(validarOperacion(operacion({ operation: 'eliminar', data: { id: 999 } }), datos, 'cuenta', hoy).errores.identidad)
})
test('CA25 cola antigua inválida se conserva y no es elegible ni manualmente con cero intentos', () => {
  const datos = snapshot()
  const invalida = operacion({ data: { ...operacion().data, fechaSiembra: '2026-02-31' } })
  datos.colaSincronizacionUsuario = [invalida]
  const writes = []
  const lote = prepararLoteValidado(datos, { put: (store, value) => { writes.push({ store, value }); return value } }, 'cuenta', false, new Set())
  assert.deepEqual(lote, [])
  assert.equal(writes.length, 1)
  const retenida = writes[0].value
  assert.equal(retenida.status, 'error')
  assert.equal(retenida.attempts, 0)
  assert.equal(retenida.idLocal, invalida.idLocal)
  assert.equal(retenida.data, invalida.data)
  assert.deepEqual(seleccionarLote([retenida]), [])
})
test('CA25 catálogo ausente es recuperable, no dato inválido ni catálogo inventado', () => {
  const datos = snapshot()
  datos.catalogosUsuario = []
  datos.colaSincronizacionUsuario = [operacion()]
  let retenida
  prepararLoteValidado(datos, { put: (_store, value) => { retenida = value; return value } }, 'cuenta', false, new Set())
  assert.equal(retenida.validacionLocal, 'sin-contexto')
  const recuperados = snapshot()
  recuperados.colaSincronizacionUsuario = [retenida]
  const lote = prepararLoteValidado(recuperados, { put: (_store, value) => value }, 'cuenta', false, new Set())
  assert.equal(lote.length, 1)
  assert.equal(lote[0].data, retenida.data)
})
test('CA25 estado desconocido se conserva con explicación, nunca se envía', () => {
  const datos = snapshot()
  const op = operacion({ status: 'estado-inventado' })
  datos.colaSincronizacionUsuario = [op]
  let retenida
  assert.deepEqual(prepararLoteValidado(datos, { put: (_store, value) => { retenida = value; return value } }, 'cuenta', false, new Set()), [])
  assert.equal(retenida.validacionLocal, 'invalida')
  assert.equal(retenida.data, op.data)
  assert.deepEqual(seleccionarLote([op]), [])
})
test('CA25 operaciones inciertas no se reescriben ni regeneran; se conserva la política previa', () => {
  const datos = snapshot()
  const incierta = operacion({ operation: 'editar', status: 'incierto', attempts: 1, data: { id: 2 } })
  datos.colaSincronizacionUsuario = [incierta]
  const writes = []
  assert.deepEqual(prepararLoteValidado(datos, { put: (_store, value) => { writes.push(value); return value } }, 'cuenta', false, new Set()), [])
  assert.equal(writes.length, 0)
  assert.equal(datos.colaSincronizacionUsuario[0], incierta)
  assert.ok(ALMACENES_VALIDACION.includes('catalogosUsuario'))
})
test('CA28 preferencias rechazan strings, claves desconocidas y null, sin Boolean("false")', () => {
  assert.deepEqual(validarPreferencias({ sincronizarAuto: true, soloWifi: false }), { sincronizarAuto: true, soloWifi: false })
  for (const valor of ['false', 'true', 0, 1, null]) assert.throws(() => validarPreferencias({ soloWifi: valor }))
  assert.throws(() => validarPreferencias({ inventada: true }))
  assert.deepEqual(validarPreferencias({ idDispositivo: 1, soloWifi: false }, { respuesta: true }), { soloWifi: false })
})
test('CA27 errores no asignados permanecen visibles junto con errores de campos conocidos', () => {
  assert.equal(resumenErroresNoAsignados({ Nombre: ['Corrige el nombre.'], ReglaNueva: ['Detalle no reconocido.'] }, ['nombre']), 'Detalle no reconocido.')
  assert.equal(resumenErroresNoAsignados({ Nombre: ['Corrige el nombre.'] }, ['Nombre']), '')
})

test('CA23 archivos: tamaño, firma real, decodificación obligatoria incluso pequeños', async () => {
  const original = globalThis.createImageBitmap
  let decodificaciones = 0
  let liberadas = 0
  globalThis.createImageBitmap = async () => { decodificaciones++; return { width: 1, height: 1, close() { liberadas++ } } }
  try {
    const png = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], 'foto con espacios.png', { type: 'image/png' })
    await validarFotografia(png)
    assert.equal(decodificaciones, 1)
    assert.equal(liberadas, 1)
    assert.equal(await comprimirFotografia(png), png)
    assert.equal(decodificaciones, 2)
    assert.equal(liberadas, 2)
    await assert.rejects(validarFotografia(new File([], 'vacia.png', { type: 'image/png' })), /0.*5 MiB/)
    await assert.rejects(validarFotografia(new File(['falso'], 'falso.png', { type: 'image/png' })), /contenido/)
    await assert.rejects(validarFotografia(new File([png], 'mime.jpg', { type: 'image/jpeg' })), /contenido/)
    await assert.rejects(validarFotografia(new File(['x'.repeat(MAX_ENTRADA_FOTO + 1)], 'grande.png', { type: 'image/png' })), /5 MiB/)
    await validarFotografia(new File([png, new Uint8Array(MAX_ENTRADA_FOTO - png.size)], 'maximo.png', { type: 'image/png' }))
    globalThis.createImageBitmap = async () => { throw new Error('Corrupto sintético') }
    await assert.rejects(comprimirFotografia(png), /decodificar/)
  } finally {
    if (original) globalThis.createImageBitmap = original
    else delete globalThis.createImageBitmap
  }
})
