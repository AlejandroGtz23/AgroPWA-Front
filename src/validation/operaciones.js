import { validarParcela } from '../components/parcelas/reglasParcela.js'
import { validarCultivo } from '../components/cultivos/reglasCultivo.js'
import { validarEdicionCultivo } from '../components/cultivos/reglasEdicionCultivo.js'
import { validarActividad } from '../components/cultivos/reglasActividad.js'
import { coincideIdentidad, idServidorValido } from './contexto.js'
import { fechaActualMexico, fechaReal } from './reglas.js'

export const ALMACENES_DOMINIO = { parcela: 'parcelasUsuario', cultivo: 'cultivosUsuario', avance: 'avancesUsuario' }
export const ALMACENES_VALIDACION = [...Object.values(ALMACENES_DOMINIO), 'catalogosUsuario', 'colaSincronizacionUsuario']

function buscarRelacion(lista, id, localId) {
  if (id != null && !idServidorValido(id)) return undefined
  const servidor = id != null ? lista.find((item) => [item.id, item.serverId].some((valor) => valor != null && String(valor) === String(id))) : null
  const local = localId != null ? lista.find((item) => typeof localId === 'string' && localId && [item.id, item.localId, item.idLocal].some((valor) => valor != null && String(valor) === localId)) : null
  if ((id != null && !servidor) || (localId != null && !local)) return undefined
  if (servidor && local && servidor !== local) return undefined
  return servidor || local
}

// Adapts payloads, not forms: dates/quantities have already been serialized.
// Never rewrites data, including the payload/idLocal of uncertain operations.
export function validarOperacion(operation, datos, userId, hoy = fechaActualMexico()) {
  const errores = {}
  let sinContexto = false
  const fallo = (campo, texto) => { errores[campo] = texto }
  if (!operation || !Object.hasOwn(ALMACENES_DOMINIO, operation.entityType) || !['crear', 'editar', 'eliminar'].includes(operation.operation)) return { errores: { contexto: 'La operación o entidad no está admitida.' }, sinContexto }
  if (operation.entityType === 'avance' && operation.operation !== 'crear') fallo('contexto', 'Solo está admitida el alta de avances.')
  if (typeof operation.idLocal !== 'string' || !operation.idLocal.trim()) fallo('identidad', 'La operación no tiene identidad local válida.')
  if (operation.userId != null && String(operation.userId) !== String(userId)) fallo('contexto', 'La operación no pertenece a la cuenta actual.')
  const data = operation.data
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { errores: { ...errores, contexto: 'El contenido de la operación no es válido.' }, sinContexto }
  if (data.idLocal != null && data.idLocal !== operation.idLocal) fallo('identidad', 'La identidad del payload no coincide con la operación.')
  const registros = datos[ALMACENES_DOMINIO[operation.entityType]] || []
  const existente = registros.find((item) => coincideIdentidad(item, operation.idLocal))
  if (!existente) { fallo('contexto', 'No está disponible el registro de esta operación en la cuenta.'); sinContexto = true }
  if (existente?.userId != null && String(existente.userId) !== String(userId)) fallo('contexto', 'El registro no pertenece a la cuenta actual.')
  if (operation.operation !== 'crear' && data.id != null && (!idServidorValido(data.id) || ![existente?.id, existente?.serverId].some((id) => id != null && String(id) === String(data.id)))) fallo('identidad', 'El ID no coincide con el registro de la cuenta.')
  if (operation.operation !== 'crear' && data.id == null && !existente?.localId && !existente?.idLocal) fallo('identidad', 'Falta una referencia local conocida.')
  if (operation.operation !== 'crear' && data.id == null && idServidorValido(existente?.serverId || existente?.id)) fallo('identidad', 'Falta el ID de servidor para modificar este registro sincronizado.')
  if (operation.operation === 'eliminar') return { errores, sinContexto }
  const catalogos = datos.catalogosUsuario || []
  const catalogo = (tipo) => {
    const lista = catalogos.find((item) => item.id === tipo || item.catalogType === tipo)?.elementos
    if (!Array.isArray(lista)) { sinContexto = true; fallo('contexto', 'Carga el catálogo de la cuenta antes de sincronizar esta operación.'); return null }
    return lista
  }
  if (operation.entityType === 'parcela') {
    Object.assign(errores, validarParcela(data))
  }
  if (operation.entityType === 'cultivo') {
    const parcela = buscarRelacion(datos.parcelasUsuario || [], data.idParcela, data.idLocalParcela)
    if (!parcela) { sinContexto = true; fallo('contexto', 'No está disponible la parcela relacionada en esta cuenta.') }
    const tipos = catalogo('tipos-cultivo')
    // Current PUT is full. Do not accidentally validate DELETE as a full form.
    const valores = { ...data, idParcela: parcela?.id, variedad: data.variedad ?? '', observaciones: data.observaciones ?? '' }
    const validar = operation.operation === 'editar' ? validarEdicionCultivo : validarCultivo
    Object.assign(errores, validar(valores, hoy, { tipos, parcelas: parcela ? [parcela] : [] }))
    // An edit coalesced into an unsent creation may carry state/harvest fields.
    if (operation.operation === 'crear' && Object.hasOwn(data, 'estado')) Object.assign(errores, validarEdicionCultivo(valores, hoy, { tipos, parcelas: parcela ? [parcela] : [] }))
  }
  if (operation.entityType === 'avance') {
    const cultivo = buscarRelacion(datos.cultivosUsuario || [], data.idCultivo, data.idLocalCultivo)
    if (!cultivo) { sinContexto = true; fallo('contexto', 'No está disponible el cultivo relacionado en esta cuenta.') }
    const tipos = catalogo('tipos-actividad')
    const fecha = typeof data.fechaActividad === 'string' ? data.fechaActividad.slice(0, 10) : ''
    const tipo = tipos?.find((item) => String(item.id) === String(data.idTipoActividad))
    const valores = { ...data, fecha, descripcion: data.descripcion ?? '', metodoRiego: data.metodoRiego ?? '', producto: data.producto ?? '', unidad: data.unidad ?? '' }
    Object.assign(errores, validarActividad(valores, cultivo, hoy, { tipos, estado: cultivo ? 'listo' : 'error', cropId: cultivo?.id }))
    if (!fechaReal(fecha) || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?Z$/.test(data.fechaActividad) || !Number.isFinite(Date.parse(data.fechaActividad))) fallo('fecha', 'La fecha de actividad serializada no es válida.')
    const nombreTipo = String(tipo?.nombre || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const noAplicables = nombreTipo === 'riego' ? ['producto', 'cantidad', 'unidad'] : nombreTipo === 'fertilizacion' ? ['duracionMin', 'metodoRiego'] : ['producto', 'cantidad', 'unidad', 'duracionMin', 'metodoRiego']
    if (tipo && noAplicables.some((campo) => data[campo] != null)) fallo('contexto', 'Los campos que no corresponden al tipo de actividad deben ser nulos.')
  }
  return { errores, sinContexto }
}

export function exigirOperacionValida(operation, datos, userId) {
  const resultado = validarOperacion(operation, datos, userId)
  if (Object.keys(resultado.errores).length) {
    const error = new Error(`No se guardaron cambios: ${Object.values(resultado.errores).join(' ')}`)
    error.errors = resultado.errores
    error.validacionLocal = true
    error.noEnviada = true
    throw error
  }
}

export function datosRegistroDominio(record, entityType) {
  if (entityType === 'parcela') return { nombre: record.nombre, superficieHa: record.superficieHa, ubicacionReferencia: record.ubicacionReferencia }
  if (entityType === 'cultivo') return {
    nombre: record.nombre, variedad: record.variedad, observaciones: record.observaciones,
    idTipoCultivo: record.idTipoCultivo, fechaSiembra: record.fechaSiembra,
    idParcela: idServidorValido(record.idParcela) ? record.idParcela : null,
    idLocalParcela: record.idLocalParcela || (!idServidorValido(record.idParcela) ? record.idParcela : null),
    estado: typeof record.estado === 'string' ? record.estado.toLowerCase() : record.estado,
    fechaCosecha: record.fechaCosecha,
  }
  return {
    idCultivo: idServidorValido(record.cultivoId) ? record.cultivoId : null,
    idLocalCultivo: record.idLocalCultivo || (!idServidorValido(record.cultivoId) ? record.cultivoId : null),
    idTipoActividad: record.idTipoActividad, fechaActividad: record.fechaActividad,
    descripcion: record.descripcion, duracionMin: record.duracionMin,
    metodoRiego: record.metodoRiego, producto: record.producto, cantidad: record.cantidad, unidad: record.unidad,
  }
}
