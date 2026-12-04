// Casos límite de las reglas puras (validación de formularios y de operaciones offline).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { errorCorreo, errorContrasenaNueva, errorPersona, decimalPositivo, errorSeleccion } from '../src/validation/reglas.js'
import { validarOperacion, datosRegistroDominio, exigirOperacionValida } from '../src/validation/operaciones.js'
import { validarFiltros } from '../src/validation/filtros.js'
import { contextoFotosValido } from '../src/validation/contexto.js'
import { resumenErroresNoAsignados } from '../src/validation/erroresApi.js'
import { validarPreferencias } from '../src/validation/preferencias.js'
import { datosContacto, validarRegistro } from '../src/validation/formularios.js'
import { validarActividad, esTipoActividad } from '../src/components/cultivos/reglasActividad.js'
import { validarCultivo } from '../src/components/cultivos/reglasCultivo.js'
import { validarEdicionCultivo } from '../src/components/cultivos/reglasEdicionCultivo.js'
import { validarParcela } from '../src/components/parcelas/reglasParcela.js'
import { erroresPerfilApi } from '../src/components/perfil/reglasPerfil.js'

const HOY = '2026-12-01'

test('reglas: persona con ignorables, largo máximo, correo con parte local larga y contraseña vacía', () => {
  assert.match(errorPersona('Anaᅟ'), /invisibles/)
  assert.match(errorPersona('Anabel', { maximo: 3 }), /Máximo 3/)
  assert.equal(errorPersona('Ana', { maximo: 3 }), '')
  assert.ok(errorCorreo('nombre@dominio.com', { maximoLocal: 3 }))
  assert.equal(errorCorreo('ana@dominio.com', { maximoLocal: 3 }), '')
  assert.ok(errorCorreo('a"b@dominio.com'))
  assert.equal(errorCorreo('ñandú@dominio.com'), '')
  for (const valor of [undefined, 12, '']) assert.match(errorContrasenaNueva(valor), /obligatoria/)
})

test('reglas: decimales numéricos con y sin restricciones', () => {
  assert.equal(decimalPositivo(1.5), true)
  assert.equal(decimalPositivo(1.5, { entero: true }), false)
  assert.equal(decimalPositivo(3, { entero: true, decimales: 0 }), true)
  assert.equal(decimalPositivo(1.234, { decimales: 2 }), false)
  assert.equal(decimalPositivo(Number.NaN), false)
  assert.equal(decimalPositivo(-1), false)
  assert.equal(decimalPositivo(10, { maximo: 5 }), false)
  assert.equal(decimalPositivo('1.50'), true)
  assert.equal(decimalPositivo('0.000'), false)
  assert.equal(decimalPositivo('100'), true)
  assert.equal(decimalPositivo(true), false)
  assert.equal(errorSeleccion(1, null), 'No está disponible el catálogo de opción. Cárgalo antes de guardar.')
})

test('filtros, contexto de fotos, errores no asignados y preferencias', () => {
  assert.deepEqual(Object.keys(validarFiltros({ estado: 'x', idTipoCultivo: '9', pagina: 0, soloPendientes: 'si' }, [{ id: 1 }])).sort(), ['estado', 'idTipoCultivo', 'pagina', 'soloPendientes'])
  assert.deepEqual(validarFiltros({ idTipoCultivo: '1' }, [{ id: 1 }]), {})
  const detalle = { cultivo: { id: 3 }, avances: [{ id: 4 }] }
  assert.equal(contextoFotosValido(detalle, { id: 4, idCultivo: 3 }, '3', '4'), true)
  assert.equal(contextoFotosValido(detalle, { id: 4, idCultivo: 9 }, '3', '4'), false)
  assert.equal(resumenErroresNoAsignados({ Otro: ['Uno', ' '], nombre: 'x', extra: 'Dos' }, ['Nombre']), 'Uno Dos')
  assert.equal(resumenErroresNoAsignados(), '')
  assert.throws(() => validarPreferencias(null), /formato/)
  assert.throws(() => validarPreferencias([]), /formato/)
  assert.throws(() => validarPreferencias({ otra: true }), /no está admitida/)
  assert.deepEqual(validarPreferencias({ soloWifi: true, otra: 1 }, { respuesta: true }), { soloWifi: true })
})

test('formularios: contacto normalizado y registro sin aceptar términos', () => {
  assert.deepEqual(datosContacto({ nombre: '  Ana  María ', correo: ' a@b.mx ', asunto: '', mensaje: ' Hola ' }), { nombre: 'Ana María', correo: 'a@b.mx', asunto: null, mensaje: 'Hola' })
  assert.equal(datosContacto({ nombre: 'Ana', correo: 'a@b.mx', asunto: 'Otro', mensaje: 'x' }).asunto, 'Otro')
  assert.ok(validarRegistro({ nombre: 'Ana', apellidoPaterno: 'Paz', correo: 'a@b.mx', fechaNacimiento: '1990-01-01', contrasena: 'Prueba123', confirmacion: 'Prueba123' }, HOY).aceptaTerminos)
})

test('reglas de cultivo, edición y parcela con valores de tipo incorrecto', () => {
  const errores = validarCultivo({ nombre: 5, variedad: 7, observaciones: null, idTipoCultivo: '', fechaSiembra: '', idParcela: '' }, HOY)
  assert.deepEqual(Object.keys(errores).sort(), ['fechaSiembra', 'idParcela', 'idTipoCultivo', 'nombre', 'variedad'])
  assert.match(validarCultivo({ nombre: 'x'.repeat(81), idTipoCultivo: 1, fechaSiembra: '2026-02-30', idParcela: 1 }, HOY).nombre, /80/)
  assert.ok(validarCultivo({ nombre: 'Maíz', idTipoCultivo: 1, fechaSiembra: '2026-01-01', idParcela: 1 }, HOY, { tipos: null, parcelas: [] }).contexto)
  assert.ok(validarCultivo({ nombre: 'Maíz', variedad: 'x'.repeat(81), observaciones: 'y'.repeat(301), idTipoCultivo: 1, fechaSiembra: '2026-01-01', idParcela: 1 }, HOY).variedad)

  const base = { nombre: 'Maíz', idTipoCultivo: 1, fechaSiembra: '2026-01-10', idParcela: 1 }
  assert.ok(validarEdicionCultivo({ ...base, estado: 'raro' }, HOY).estado)
  assert.ok(validarEdicionCultivo({ ...base, estado: 'finalizado' }, HOY).fechaCosecha)
  assert.match(validarEdicionCultivo({ ...base, estado: 'finalizado', fechaCosecha: '2026-13-01' }, HOY).fechaCosecha, /real/)
  assert.match(validarEdicionCultivo({ ...base, estado: 'finalizado', fechaCosecha: '2026-01-01' }, HOY).fechaCosecha, /anterior/)
  assert.match(validarEdicionCultivo({ ...base, estado: 'finalizado', fechaCosecha: '2027-01-01' }, HOY).fechaCosecha, /posterior/)
  assert.deepEqual(validarEdicionCultivo({ ...base, estado: 'finalizado', fechaCosecha: '2026-06-01' }, HOY), {})

  assert.ok(validarParcela({ nombre: 12, superficieHa: '1' }).nombre)
  assert.match(validarParcela({ nombre: 'x'.repeat(81), superficieHa: '1' }).nombre, /80/)
  assert.match(validarParcela({ nombre: 'Lote​', superficieHa: '1' }).nombre, /invisibles/)
  assert.ok(validarParcela({ nombre: 'Lote', superficieHa: '1', ubicacionReferencia: 'x'.repeat(151) }).ubicacionReferencia)
  assert.deepEqual(erroresPerfilApi({ nombre: 'Solo texto' }), { nombre: 'Solo texto' })
})

test('reglas de actividad: fechas, contexto y tipos', () => {
  const cultivo = { id: 7, estado: 'activo', fechaSiembra: '2026-03-01' }
  const base = { idTipoActividad: 1, fecha: '2026-04-01', descripcion: 'Riego' }
  assert.match(validarActividad({ ...base, fecha: '' }, cultivo, HOY).fecha, /obligatoria/)
  assert.match(validarActividad({ ...base, fecha: '2026-02-30' }, cultivo, HOY).fecha, /real/)
  assert.match(validarActividad({ ...base, fecha: '2026-01-01' }, cultivo, HOY).fecha, /anterior/)
  assert.match(validarActividad({ ...base, fecha: '2027-01-01' }, cultivo, HOY).fecha, /posterior/)
  assert.ok(validarActividad(base, null, HOY).contexto)
  assert.match(validarActividad(base, cultivo, HOY, { estado: 'cargando', cropId: 7, tipos: [{ id: 1, nombre: 'Riego' }] }).contexto, /No se confirmó/)
  assert.ok(validarActividad({ ...base, idTipoActividad: 9 }, cultivo, HOY, { estado: 'listo', cropId: 7, tipos: [{ id: 1, nombre: 'Riego' }] }).idTipoActividad)
  const fert = validarActividad({ ...base, nombreTipo: 'Fertilización', producto: '##', cantidad: '0', unidad: '12' }, cultivo, HOY)
  assert.deepEqual(Object.keys(fert).sort(), ['cantidad', 'producto', 'unidad'])
  const fertVacia = validarActividad({ ...base, nombreTipo: 'Fertilización', producto: '', cantidad: '1', unidad: '' }, cultivo, HOY)
  assert.deepEqual(Object.keys(fertVacia).sort(), ['producto', 'unidad'])
  assert.equal(esTipoActividad(undefined, ''), true)
  assert.equal(esTipoActividad('Fertilización', 'fertilizacion'), true)
})

// --- validarOperacion: payloads de la cola de sincronización ---
const datos = () => ({
  parcelasUsuario: [{ id: '5', localId: 'p-1', userId: 'u1' }, { id: '6', localId: 'p-2', userId: 'u1' }],
  cultivosUsuario: [
    { id: '7', localId: 'c-1', userId: 'u1', estado: 'activo', fechaSiembra: '2026-01-01' },
    { localId: 'c-2', userId: 'u1', estado: 'activo', fechaSiembra: '2026-01-01' },
  ],
  avancesUsuario: [{ localId: 'a-1', userId: 'u1' }],
  catalogosUsuario: [
    { id: 'tipos-cultivo', elementos: [{ id: 1, nombre: 'Maíz' }] },
    { catalogType: 'tipos-actividad', elementos: [{ id: 1, nombre: 'Riego' }, { id: 2, nombre: 'Fertilización' }, { id: 3, nombre: 'Observación' }] },
  ],
})
const cultivoData = { idLocal: 'c-1', nombre: 'Maíz', idTipoCultivo: 1, fechaSiembra: '2026-01-01', idParcela: 5 }
const op = (extra) => ({ entityType: 'cultivo', operation: 'crear', idLocal: 'c-1', userId: 'u1', data: cultivoData, ...extra })
const errores = (operacion, d = datos()) => validarOperacion(operacion, d, 'u1', HOY).errores

test('operaciones: operación, identidad, cuenta y contenido inválidos', () => {
  assert.ok(errores(null).contexto)
  assert.ok(errores(op({ entityType: 'otro' })).contexto)
  assert.ok(errores(op({ operation: 'mover' })).contexto)
  assert.ok(errores(op({ entityType: 'avance', operation: 'editar', idLocal: 'a-1', data: {} })).contexto)
  assert.ok(errores(op({ idLocal: '  ' })).identidad)
  assert.ok(errores(op({ idLocal: 3 })).identidad)
  assert.match(errores(op({ userId: 'otro' })).contexto, /cuenta actual/)
  for (const data of [null, 'x', []]) assert.match(errores(op({ data })).contexto, /contenido/)
  assert.match(errores(op({ data: { ...cultivoData, idLocal: 'otro' } })).identidad, /payload/)
  assert.match(errores(op({ idLocal: 'nadie', data: { ...cultivoData, idLocal: 'nadie' } })).contexto, /No está disponible el registro/)
  const ajeno = datos()
  ajeno.cultivosUsuario[0].userId = 'u2'
  assert.match(errores(op(), ajeno).contexto, /no pertenece/)
  assert.deepEqual(errores(op({ userId: null })), {})
})

test('operaciones: editar y eliminar exigen IDs coherentes', () => {
  assert.match(errores(op({ operation: 'eliminar', data: { id: 'abc' } })).identidad, /ID no coincide/)
  assert.match(errores(op({ operation: 'eliminar', data: { id: 99 } })).identidad, /ID no coincide/)
  assert.deepEqual(errores(op({ operation: 'eliminar', data: { id: 7 } })), {})
  assert.match(errores(op({ operation: 'eliminar', data: {} })).identidad, /servidor/)
  const sinLocal = datos()
  sinLocal.cultivosUsuario[0] = { id: 'c-1', userId: 'u1' }
  assert.match(errores(op({ operation: 'eliminar', data: {} }), sinLocal).identidad, /referencia local/)
  const conServer = datos()
  conServer.cultivosUsuario[0] = { idLocal: 'c-1', serverId: '7', userId: 'u1' }
  assert.match(errores(op({ operation: 'eliminar', data: {} }), conServer).identidad, /servidor/)
  assert.deepEqual(errores(op({ operation: 'eliminar', idLocal: 'c-2', data: {} })), {})
})

test('operaciones: parcela y cultivo con relaciones y catálogos', () => {
  assert.ok(errores({ entityType: 'parcela', operation: 'crear', idLocal: 'p-1', data: { nombre: '', superficieHa: '0' } }).nombre)
  assert.deepEqual(errores(op()), {})
  assert.deepEqual(errores(op({ data: { ...cultivoData, idParcela: null, idLocalParcela: 'p-1' } })), {})
  assert.match(errores(op({ data: { ...cultivoData, idParcela: 'abc' } })).contexto, /parcela relacionada/)
  assert.match(errores(op({ data: { ...cultivoData, idParcela: 99 } })).contexto, /parcela relacionada/)
  assert.match(errores(op({ data: { ...cultivoData, idParcela: null, idLocalParcela: 4 } })).contexto, /parcela relacionada/)
  assert.match(errores(op({ data: { ...cultivoData, idParcela: 5, idLocalParcela: 'p-2' } })).contexto, /parcela relacionada/)
  assert.deepEqual(errores(op({ data: { ...cultivoData, idParcela: 5, idLocalParcela: 'p-1' } })), {})
  const sinCatalogos = datos()
  delete sinCatalogos.catalogosUsuario
  delete sinCatalogos.parcelasUsuario
  const r = validarOperacion(op(), sinCatalogos, 'u1', HOY)
  assert.equal(r.sinContexto, true)
  assert.ok(r.errores.contexto)
  assert.ok(errores(op({ operation: 'editar', data: { ...cultivoData, id: 7, estado: 'x' } })).estado)
  assert.ok(errores(op({ data: { ...cultivoData, estado: 'finalizado' } })).fechaCosecha)
  assert.ok(errores(op({ data: { ...cultivoData, idParcela: 99, estado: 'activo' } })).contexto)
  const sinDominio = datos()
  delete sinDominio.cultivosUsuario
  assert.ok(errores(op(), sinDominio).contexto)
})

test('operaciones: avances con fechas serializadas y campos por tipo', () => {
  const avance = (data) => ({ entityType: 'avance', operation: 'crear', idLocal: 'a-1', userId: 'u1', data: { idLocal: 'a-1', idCultivo: 7, idTipoActividad: 1, fechaActividad: '2026-04-01T12:00:00Z', descripcion: 'Riego', duracionMin: 30, metodoRiego: 'Goteo', producto: null, cantidad: null, unidad: null, ...data } })
  assert.deepEqual(errores(avance({})), {})
  assert.match(errores(avance({ producto: 'Urea' })).contexto, /deben ser nulos/)
  assert.deepEqual(errores(avance({ idTipoActividad: 2, duracionMin: null, metodoRiego: null, producto: 'Urea', cantidad: 2, unidad: 'kg' })), {})
  assert.deepEqual(errores(avance({ idTipoActividad: 3, duracionMin: null, metodoRiego: null, descripcion: undefined })).descripcion !== undefined, true)
  assert.match(errores(avance({ fechaActividad: '2026-04-01' })).fecha, /serializada/)
  assert.match(errores(avance({ fechaActividad: 12 })).fecha, /obligatoria|serializada/)
  assert.ok(errores(avance({ idCultivo: null, idLocalCultivo: 'c-9' })).contexto)
  assert.deepEqual(errores(avance({ idCultivo: null, idLocalCultivo: 'c-1', descripcion: 'Riego', metodoRiego: undefined, duracionMin: 30 })).metodoRiego !== undefined, true)
  const sinCultivos = datos()
  delete sinCultivos.cultivosUsuario
  assert.ok(errores(avance({}), sinCultivos).contexto)
  const sinActividad = datos()
  sinActividad.catalogosUsuario.pop()
  assert.ok(errores(avance({}), sinActividad).contexto)
})

test('operaciones: excepción con errores y datos de dominio por entidad', () => {
  assert.throws(() => exigirOperacionValida(null, {}, 'u1'), (error) => Boolean(error.noEnviada && error.validacionLocal && error.errors.contexto))
  assert.doesNotThrow(() => exigirOperacionValida(op(), datos(), 'u1'))
  assert.deepEqual(datosRegistroDominio({ nombre: 'P', superficieHa: 1, ubicacionReferencia: 'x', extra: 1 }, 'parcela'), { nombre: 'P', superficieHa: 1, ubicacionReferencia: 'x' })
  const servidor = datosRegistroDominio({ nombre: 'M', idParcela: 5, estado: 'Activo' }, 'cultivo')
  assert.equal(servidor.idParcela, 5)
  assert.equal(servidor.idLocalParcela, null)
  assert.equal(servidor.estado, 'activo')
  const local = datosRegistroDominio({ nombre: 'M', idParcela: 'p-1', estado: null }, 'cultivo')
  assert.equal(local.idParcela, null)
  assert.equal(local.idLocalParcela, 'p-1')
  assert.equal(datosRegistroDominio({ idParcela: 5, idLocalParcela: 'p-1' }, 'cultivo').idLocalParcela, 'p-1')
  assert.equal(datosRegistroDominio({ cultivoId: 7 }, 'avance').idCultivo, 7)
  assert.equal(datosRegistroDominio({ cultivoId: 'c-1' }, 'avance').idLocalCultivo, 'c-1')
  assert.equal(datosRegistroDominio({ cultivoId: 7, idLocalCultivo: 'c-1' }, 'avance').idLocalCultivo, 'c-1')
})
