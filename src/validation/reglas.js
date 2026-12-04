// Pure rules: never mutate inputs, perform I/O or include values in errors.
const controles = /[\p{Cc}\p{Cf}\u034f]/u
const controlesMultilinea = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Cf}\u034f]/u
const persona = /^\p{L}\p{M}*(?:\p{L}\p{M}*|[ '\u2019-](?=\p{L}))*$/u
export const normalizarTexto = (value) => typeof value === 'string' ? value.trim() : ''
export const normalizarPersona = (value) => normalizarTexto(typeof value === 'string' ? value.normalize('NFC').replace(/[\p{Zs} ]+/gu, ' ') : value)

export function errorTexto(value, { obligatorio = false, maximo, multilinea = false } = {}) {
  if (value != null && typeof value !== 'string') return 'El formato del campo no es válido.'
  if ((multilinea ? controlesMultilinea : controles).test(value ?? '')) return 'No uses caracteres invisibles ni controles en este campo.'
  const texto = normalizarTexto(value)
  if (obligatorio && !texto) return 'Este campo es obligatorio.'
  if (maximo != null && texto.length > maximo) return `Máximo ${maximo} caracteres.`
  return ''
}

export function errorPersona(value, { obligatorio = false, minimo = 1, maximo } = {}) {
  const error = errorTexto(value, { obligatorio })
  if (error) return error
  if (/\p{Default_Ignorable_Code_Point}/u.test(value ?? '')) return 'No uses caracteres invisibles en el nombre.'
  const texto = normalizarPersona(value)
  if (!texto) return ''
  if (!persona.test(texto)) return 'Usa letras; se permiten acentos, espacios entre palabras, guion y apóstrofo. No uses números.'
  if (texto.length < minimo) return `Usa al menos ${minimo} caracteres.`
  if (maximo != null && texto.length > maximo) return `Máximo ${maximo} caracteres.`
  return ''
}

export function errorTelefono(value, obligatorio = false) {
  const error = errorTexto(value, { obligatorio })
  if (error) return error
  const texto = normalizarTexto(value)
  return texto && !/^[0-9]{10}$/.test(texto) ? 'Ingresa 10 dígitos, sin espacios interiores, letras, prefijo ni guiones.' : ''
}

export function errorCorreo(value, { maximo, maximoLocal } = {}) {
  const mensaje = 'Escribe un correo válido, por ejemplo nombre@dominio.com, sin espacios interiores.'
  if (errorTexto(value, { obligatorio: true, maximo })) return errorTexto(value, { obligatorio: true, maximo })
  const texto = normalizarTexto(value)
  const partes = texto.split('@')
  if (partes.length !== 2 || /\s/u.test(texto)) return mensaje
  const [local, dominio] = partes
  if (!local || !dominio || local.startsWith('.') || local.endsWith('.') || texto.includes('..')) return mensaje
  // Unicode support/SMTPUTF8 and historical account lengths are not confirmed.
  // Preserve the previous Unicode compatibility, without transliteration/IDNA.
  if (/^[\x00-\x7f]+$/.test(local) && !/^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(local)) return mensaje
  // A 64-character local-part cap is configurable, not imposed retroactively
  // until the supported account/SMTPUTF8 contract is confirmed.
  if (maximoLocal != null && local.length > maximoLocal) return mensaje
  const etiquetas = dominio.split('.')
  if (etiquetas.length < 2 || etiquetas.some((etiqueta) => !etiqueta || etiqueta.length > 63 || !/^[\p{L}\p{M}0-9-]+$/u.test(etiqueta) || etiqueta.startsWith('-') || etiqueta.endsWith('-'))) return mensaje
  return ''
}

export function errorContrasenaNueva(value, { maximo } = {}) {
  if (typeof value !== 'string' || !value) return 'La contraseña es obligatoria.'
  if (/[\s\p{Z}\p{Cc}\p{Cf}\p{Default_Ignorable_Code_Point}]/u.test(value)) return 'La contraseña no puede contener espacios ni caracteres invisibles.'
  if (value.length < 8) return 'Usa al menos 8 caracteres, sin espacios.'
  if (maximo != null && value.length > maximo) return `La contraseña admite hasta ${maximo} caracteres.`
  return ''
}

export function erroresContrasenas(nueva, confirmacion, opciones) {
  return {
    contrasena: errorContrasenaNueva(nueva, opciones),
    confirmacion: !confirmacion ? 'Confirma tu contraseña.' : errorContrasenaNueva(confirmacion, opciones) || (confirmacion !== nueva ? 'Las contraseñas no coinciden.' : ''),
  }
}

export function decimalPositivo(value, { decimales, maximo = Number.MAX_SAFE_INTEGER, entero = false } = {}) {
  // Payloads already contain numbers; lexical rules apply to the original form
  // strings, not to JS's exponent notation for a legitimate small number.
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 && value <= maximo && (!entero || Number.isSafeInteger(value)) && (decimales == null || Number(value.toFixed(decimales)) === value)
  if (!['string', 'number'].includes(typeof value) || (typeof value === 'string' && controles.test(value))) return false
  const texto = String(value).trim()
  const patron = entero ? /^[0-9]+$/ : /^[0-9]+(?:\.[0-9]+)?$/
  if (!patron.test(texto) || (decimales != null && (texto.split('.')[1]?.length || 0) > decimales)) return false
  const numero = Number(texto)
  if (!Number.isFinite(numero) || numero <= 0 || numero > maximo || (entero && !Number.isSafeInteger(numero))) return false
  // Compare the decimal digits to the JS roundtrip, without rejecting harmless
  // trailing zeroes. This detects precision loss before payload conversion.
  return canonDecimal(texto) === canonDecimal(String(numero))
}

function canonDecimal(texto) {
  const [mantisa, exponente = '0'] = texto.toLowerCase().split('e')
  const [parte, fraccion = ''] = mantisa.split('.')
  const digitos = `${parte}${fraccion}`.replace(/^0+/, '')
  const ceros = cerosFinales(digitos)
  return `${digitos.slice(0, digitos.length - ceros)}:${Number(exponente) - fraccion.length + ceros}`
}

// Cuenta los ceros al final sin expresión regular (S8786: evita backtracking)
function cerosFinales(texto) {
  let ceros = 0
  while (ceros < texto.length && texto[texto.length - 1 - ceros] === '0') ceros++
  return ceros
}

export function fechaReal(value) {
  if (typeof value !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const bisiesto = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const dias = [31, bisiesto ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return year > 0 && month >= 1 && month <= 12 && day >= 1 && day <= dias[month - 1]
}

export function fechaActualMexico(ahora = new Date()) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(ahora)
  const valor = Object.fromEntries(partes.map(({ type, value }) => [type, value]))
  return `${valor.year}-${valor.month}-${valor.day}`
}

export function errorSeleccion(value, catalogo, etiqueta = 'opción') {
  if (!Array.isArray(catalogo)) return `No está disponible el catálogo de ${etiqueta}. Cárgalo antes de guardar.`
  return ['string', 'number'].includes(typeof value) && String(value) !== '' && catalogo.some((item) => item?.id != null && String(item.id) === String(value)) ? '' : `Selecciona una ${etiqueta} disponible para tu cuenta.`
}

export const soloErrores = (errores) => Object.fromEntries(Object.entries(errores).filter(([, error]) => Boolean(error)))
