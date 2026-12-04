import { errorCorreo, errorPersona, errorTelefono, errorTexto, erroresContrasenas, fechaActualMexico, fechaReal, normalizarPersona, normalizarTexto, soloErrores } from './reglas.js'

export function datosRegistro(values) {
  const { confirmacion, ...datos } = values
  return { ...datos, nombre: normalizarPersona(values.nombre), apellidoPaterno: normalizarPersona(values.apellidoPaterno), apellidoMaterno: normalizarPersona(values.apellidoMaterno) || null, telefono: normalizarTexto(values.telefono) || null, correo: normalizarTexto(values.correo) }
}

export function validarRegistro(values, hoy = fechaActualMexico()) {
  return soloErrores({
    nombre: errorPersona(values.nombre, { obligatorio: true, minimo: 2, maximo: 60 }),
    apellidoPaterno: errorPersona(values.apellidoPaterno, { obligatorio: true, minimo: 2, maximo: 60 }),
    apellidoMaterno: errorPersona(values.apellidoMaterno, { maximo: 60 }),
    telefono: errorTelefono(values.telefono),
    correo: errorCorreo(values.correo, { maximo: 150 }),
    fechaNacimiento: !fechaReal(values.fechaNacimiento) || values.fechaNacimiento < '1900-01-01' || values.fechaNacimiento >= hoy ? 'Ingresa una fecha real desde 1900-01-01 y anterior a hoy.' : '',
    ...erroresContrasenas(values.contrasena, values.confirmacion, { maximo: 72 }),
    aceptaTerminos: values.aceptaTerminos !== true ? 'Debes aceptar los términos y el aviso de privacidad.' : '',
  })
}

export const ASUNTOS_CONTACTO = ['Consulta', 'Sugerencia', 'Problema técnico', 'Otro']
export function datosContacto(values) {
  return { nombre: normalizarPersona(values.nombre), correo: normalizarTexto(values.correo), asunto: values.asunto || null, mensaje: normalizarTexto(values.mensaje) }
}
export function validarContacto(values) {
  return soloErrores({
    nombre: errorPersona(values.nombre, { obligatorio: true, maximo: 120 }),
    correo: errorCorreo(values.correo, { maximo: 254 }),
    asunto: values.asunto !== '' && !ASUNTOS_CONTACTO.includes(values.asunto) ? 'Selecciona un asunto de la lista o déjalo vacío.' : '',
    mensaje: errorTexto(values.mensaje, { obligatorio: true, maximo: 1000, multilinea: true }),
  })
}
