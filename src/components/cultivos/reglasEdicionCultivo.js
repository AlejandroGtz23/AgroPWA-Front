import { fechaActualMexico, validarCultivo } from './reglasCultivo.js'
import { fechaReal } from '../../validation/reglas.js'

export function validarEdicionCultivo(values, hoy = fechaActualMexico(), contexto) {
  const errores = validarCultivo(values, hoy, contexto)
  if (!['activo', 'finalizado', 'perdido'].includes(values.estado)) errores.estado = 'Selecciona un estado válido.'

  if (values.estado === 'finalizado') {
    if (!values.fechaCosecha) errores.fechaCosecha = 'Captura la fecha de cosecha.'
    else if (!fechaReal(values.fechaCosecha)) errores.fechaCosecha = 'Ingresa una fecha de cosecha real (año, mes y día).'
    else if (values.fechaCosecha < values.fechaSiembra) errores.fechaCosecha = 'La fecha de cosecha no puede ser anterior a la siembra.'
    else if (values.fechaCosecha > hoy) errores.fechaCosecha = 'La fecha de cosecha no puede ser posterior a hoy.'
  }

  return errores
}
