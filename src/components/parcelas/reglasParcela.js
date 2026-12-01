import { decimalPositivo, errorTexto } from '../../validation/reglas.js'

export function validarParcela(values) {
  const errors = {}
  const nombre = typeof values.nombre === 'string' ? values.nombre.trim() : ''
  const superficie = values.superficieHa
  if (!nombre) errors.nombre = 'El nombre de la parcela es obligatorio.'
  else if (nombre.length > 80) errors.nombre = 'El nombre no puede tener más de 80 caracteres.'
  if (errorTexto(values.nombre)) errors.nombre = errorTexto(values.nombre)
  if (!decimalPositivo(superficie, { decimales: 2, maximo: 999999.99 })) errors.superficieHa = 'Ingresa una superficie mayor que 0 y hasta 999999.99 ha, con máximo 2 decimales; usa punto.'
  if (errorTexto(values.ubicacionReferencia, { maximo: 150 })) errors.ubicacionReferencia = errorTexto(values.ubicacionReferencia, { maximo: 150 })
  return errors
}
