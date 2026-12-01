const claves = ['sincronizarAuto', 'soloWifi']

export function validarPreferencias(preferencias, { respuesta = false } = {}) {
  if (!preferencias || typeof preferencias !== 'object' || Array.isArray(preferencias)) throw new Error('El formato de preferencias no es válido.')
  if (!respuesta && Object.keys(preferencias).some((clave) => !claves.includes(clave))) throw new Error('La preferencia no está admitida.')
  for (const clave of claves) {
    if (Object.hasOwn(preferencias, clave) && typeof preferencias[clave] !== 'boolean') throw new Error('Las preferencias deben ser booleanos reales; vuelve a cargar los datos.')
  }
  return Object.fromEntries(claves.filter((clave) => Object.hasOwn(preferencias, clave)).map((clave) => [clave, preferencias[clave]]))
}
