export function resumenErroresNoAsignados(errores = {}, campos = []) {
  const conocidos = new Set(campos.map((campo) => campo.toLowerCase()))
  return Object.entries(errores).filter(([campo]) => !conocidos.has(campo.toLowerCase()))
    .flatMap(([, valor]) => Array.isArray(valor) ? valor : [valor])
    .filter((valor) => typeof valor === 'string' && valor.trim()).join(' ')
}
