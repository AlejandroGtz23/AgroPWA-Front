import { decimalPositivo, errorSeleccion, errorTexto, fechaActualMexico, fechaReal } from '../../validation/reglas.js'
import { coincideIdentidad } from '../../validation/contexto.js'

export function validarActividad(form, cultivo, hoy = fechaActualMexico(), contexto) {
  const errores = {}
  const fechaSiembra = String(cultivo?.fechaSiembra || '').slice(0, 10)

  if (!form.idTipoActividad) errores.idTipoActividad = 'Selecciona el tipo de actividad.'
  if (!form.fecha) errores.fecha = 'La fecha de la actividad es obligatoria.'
  else if (!fechaReal(form.fecha)) errores.fecha = 'Ingresa una fecha de actividad real (año, mes y día).'
  else if (fechaSiembra && form.fecha < fechaSiembra) errores.fecha = 'La fecha no puede ser anterior a la siembra.'
  else if (form.fecha > hoy) errores.fecha = 'La fecha no puede ser posterior a hoy.'
  if (errorTexto(form.descripcion, { obligatorio: true, maximo: 1000, multilinea: true })) errores.descripcion = errorTexto(form.descripcion, { obligatorio: true, maximo: 1000, multilinea: true })
  if (!cultivo || String(cultivo.estado).toLowerCase() !== 'activo' || !fechaReal(fechaSiembra)) errores.contexto = 'Carga un cultivo activo con fecha de siembra válida antes de guardar.'
  if (contexto && (contexto.estado !== 'listo' || !coincideIdentidad(cultivo, contexto.cropId))) errores.contexto = 'No se confirmó el contexto del cultivo activo. Vuelve a cargarlo antes de guardar.'
  const errorTipo = contexto ? errorSeleccion(form.idTipoActividad, contexto.tipos, 'tipo de actividad') : ''
  if (errorTipo) errores.idTipoActividad = errorTipo

  const nombreTipo = contexto ? contexto.tipos?.find((item) => String(item.id) === String(form.idTipoActividad))?.nombre : form.nombreTipo
  const tipo = String(nombreTipo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  if (tipo === 'riego') {
    if (!decimalPositivo(form.duracionMin, { entero: true })) errores.duracionMin = 'Ingresa minutos enteros mayores que 0, sin letras ni decimales.'
    if (errorTexto(form.metodoRiego, { obligatorio: true })) errores.metodoRiego = errorTexto(form.metodoRiego, { obligatorio: true })
    else if (!/\p{L}/u.test(form.metodoRiego)) errores.metodoRiego = 'Describe el método de riego; no uses solo números o símbolos.'
  }
  if (tipo === 'fertilizacion') {
    if (errorTexto(form.producto, { obligatorio: true })) errores.producto = errorTexto(form.producto, { obligatorio: true })
    else if (!/[\p{L}\p{N}]/u.test(form.producto)) errores.producto = 'Describe el producto con letras o números; no uses solo símbolos.'
    if (!decimalPositivo(form.cantidad)) errores.cantidad = 'Ingresa una cantidad mayor que 0, sin letras; usa punto para decimales.'
    if (errorTexto(form.unidad, { obligatorio: true })) errores.unidad = errorTexto(form.unidad, { obligatorio: true })
    else if (!/\p{L}/u.test(form.unidad)) errores.unidad = 'Escribe una unidad textual, por ejemplo kg o L; no uses solo números o símbolos.'
  }
  return errores
}

export function esTipoActividad(nombre, esperado) {
  return String(nombre || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() === esperado
}
