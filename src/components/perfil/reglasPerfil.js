import { errorPersona, errorTelefono, errorTexto, normalizarPersona, normalizarTexto, soloErrores } from '../../validation/reglas.js'

const editables = ['nombre', 'apellidoPaterno', 'apellidoMaterno', 'telefono', 'comunidadMunicipio']

export function normalizarPerfil(datos) {
  if (!datos || typeof datos.nombre !== 'string' || !datos.nombre.trim() || typeof datos.correo !== 'string' || !datos.correo.trim()) {
    throw new Error('Agro devolvió un perfil incompleto. No se habilitó la edición; vuelve a cargar o contacta con soporte.')
  }
  const perfil = {}
  for (const campo of [...editables, 'correo', 'rol']) {
    if (datos[campo] != null && typeof datos[campo] !== 'string') throw new Error('El formato del perfil no coincide con el contrato. Vuelve a cargar o contacta con soporte.')
    perfil[campo] = datos[campo] ?? ''
  }
  return perfil
}

export function datosPerfil(formulario) {
  return Object.fromEntries(editables.map((campo) => [campo, ['nombre', 'apellidoPaterno', 'apellidoMaterno'].includes(campo) ? normalizarPersona(formulario[campo]) : normalizarTexto(formulario[campo])]))
}

export function validarPerfil(formulario) {
  return soloErrores({
    nombre: errorPersona(formulario.nombre, { obligatorio: true }),
    apellidoPaterno: errorPersona(formulario.apellidoPaterno),
    apellidoMaterno: errorPersona(formulario.apellidoMaterno),
    telefono: errorTelefono(formulario.telefono, true),
    comunidadMunicipio: errorTexto(formulario.comunidadMunicipio),
  })
}

export function coincidePerfil(perfil, esperado) {
  const datos = datosPerfil(perfil)
  return editables.every((campo) => datos[campo] === esperado[campo])
}

export function erroresPerfilApi(errors = {}) {
  return Object.fromEntries(Object.entries(errors).flatMap(([campo, valor]) => {
    const nombre = editables.find((item) => item.toLowerCase() === campo.toLowerCase())
    return nombre ? [[nombre, Array.isArray(valor) ? valor[0] : valor]] : []
  }))
}
