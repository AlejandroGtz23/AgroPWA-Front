import { errorSeleccion, errorTexto, fechaActualMexico, fechaReal } from '../../validation/reglas.js'
export { fechaActualMexico } from '../../validation/reglas.js'

export function validarCultivo(values, hoy = fechaActualMexico(), contexto) {
  const errors = {}
  const nombre = typeof values.nombre === 'string' ? values.nombre.trim() : ''
  const variedad = typeof values.variedad === 'string' ? values.variedad.trim() : ''
  const observaciones = typeof values.observaciones === 'string' ? values.observaciones.trim() : ''

  if (!nombre) errors.nombre = 'El nombre del cultivo es obligatorio.'
  else if (nombre.length > 80) errors.nombre = 'El nombre no puede tener más de 80 caracteres.'
  if (!values.idTipoCultivo) errors.idTipoCultivo = 'El tipo de cultivo es obligatorio.'
  if (!values.fechaSiembra) errors.fechaSiembra = 'La fecha de siembra es obligatoria.'
  else if (!fechaReal(values.fechaSiembra)) errors.fechaSiembra = 'Ingresa una fecha de siembra real (año, mes y día).'
  else if (values.fechaSiembra > hoy) errors.fechaSiembra = 'La fecha de siembra no puede ser posterior a hoy.'
  if (!values.idParcela) errors.idParcela = 'La parcela es obligatoria.'
  if (variedad.length > 80) errors.variedad = 'La variedad no puede tener más de 80 caracteres.'
  if (observaciones.length > 300) errors.observaciones = 'Las observaciones admiten hasta 300 caracteres.'
  for (const [campo, multilinea] of [['nombre', false], ['variedad', false], ['observaciones', true]]) {
    const error = errorTexto(values[campo], { multilinea })
    if (error) errors[campo] = error
  }
  if (contexto) {
    if (!Array.isArray(contexto.tipos) || !Array.isArray(contexto.parcelas)) errors.contexto = 'Carga los tipos de cultivo y parcelas de tu cuenta antes de guardar.'
    const tipo = errorSeleccion(values.idTipoCultivo, contexto.tipos, 'tipo de cultivo')
    const parcela = errorSeleccion(values.idParcela, contexto.parcelas, 'parcela')
    if (tipo) errors.idTipoCultivo = tipo
    if (parcela) errors.idParcela = parcela
  }
  return errors
}

export function diasDesdeSiembra(fechaSiembra, ahora = new Date()) {
  const [year, month, day] = fechaSiembra.split('-').map(Number)
  const inicio = Date.UTC(year, month - 1, day)
  const hoy = Date.UTC(ahora.getFullYear(), ahora.getMonth(), ahora.getDate())
  return Math.max(0, Math.floor((hoy - inicio) / 86_400_000))
}
