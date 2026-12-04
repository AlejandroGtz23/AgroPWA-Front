import { ApiError, renovarSesion, solicitarApi } from '../api/cliente.js'
import { esRecordada, guardarSesion, limpiarSesion, obtenerSesion } from './sesion.js'
import { bloquearAccesoOffline, registrarValidacionOffline, tieneAccesoOffline } from './sesion.js'
import { esFalloDisponibilidad, registrarEstadoApi } from '../api/conectividad.js'

let renovacionPendiente

async function renovarConToken(tokenAnterior) {
  const actual = obtenerSesion()
  if (!actual) throw new ApiError('Tu sesión terminó. Inicia sesión de nuevo.', 401)
  if (actual.refreshToken !== tokenAnterior) return actual
  try {
    const nueva = await renovarSesion(tokenAnterior)
    // Una sesión sustituida durante la petición nunca debe ser restaurada.
    if (obtenerSesion()?.refreshToken !== tokenAnterior) throw new ApiError('La sesión cambió. Intenta de nuevo.', 0)
    guardarSesion(nueva, esRecordada())
    return nueva
  } catch (error) {
    if (error.status === 401 && obtenerSesion()?.refreshToken === tokenAnterior) limpiarSesion()
    throw error
  }
}

export function renovar() {
  if (renovacionPendiente) return renovacionPendiente
  const sesion = obtenerSesion()
  if (!sesion) return Promise.reject(new ApiError('Tu sesión terminó. Inicia sesión de nuevo.', 401))
  const recordada = esRecordada()
  if (recordada && !navigator.locks?.request) {
    return Promise.reject(new ApiError('No se pudo renovar la sesión de forma segura en este navegador. Inicia sesión de nuevo.', 0))
  }
  renovacionPendiente = (recordada
    ? navigator.locks.request('agro-renovar-sesion', () => renovarConToken(sesion.refreshToken))
    : renovarConToken(sesion.refreshToken)
  ).finally(() => { renovacionPendiente = undefined })
  return renovacionPendiente
}

export async function solicitarAutenticada(path, options = {}) {
  let sesion = obtenerSesion()
  if (!sesion) throw new ApiError('Tu sesión terminó. Inicia sesión de nuevo.', 401)
  if (navigator.onLine === false) {
    const error = new ApiError('El dispositivo no tiene conexión.', 0)
    error.noEnviada = true
    throw error
  }
  const expiracion = Date.parse(sesion.expiraUtc)
  if (!Number.isFinite(expiracion) || expiracion <= Date.now() + 30000) {
    try { sesion = await renovar() } catch (error) { error.noEnviada = true; throw error }
  }
  if (options.signal?.aborted) throw Object.assign(new ApiError('Solicitud cancelada.', 0), { cancelada: true, noEnviada: true })
  const solicitar = (token) => solicitarApi(path, { ...options, headers: { ...options.headers, Authorization: `Bearer ${token}` } })
  try {
    const resultado = await solicitar(sesion.accessToken)
    if (String(obtenerSesion()?.usuario?.id) !== String(sesion.usuario.id)) throw new ApiError('La cuenta cambió. No se mostraron datos de la sesión anterior.', 409)
    return resultado
  } catch (error) {
    if (error.status !== 401) throw error
    const actual = obtenerSesion()
    if (!actual) throw error
    // Si otra petición ya renovó, usar primero el token nuevo.
    const nueva = actual.refreshToken !== sesion.refreshToken ? actual : await renovar()
    try {
      if (String(nueva.usuario.id) !== String(sesion.usuario.id)) throw new ApiError('La cuenta cambió.', 409)
      const resultado = await solicitar(nueva.accessToken)
      if (String(obtenerSesion()?.usuario?.id) !== String(sesion.usuario.id)) throw new ApiError('La cuenta cambió.', 409)
      return resultado
    } catch (retryError) {
      if (retryError.status === 401 && obtenerSesion()?.refreshToken === nueva.refreshToken) limpiarSesion()
      throw retryError
    }
  }
}

// Distingue una sesión rechazada de un fallo temporal sin exponer tokens a la UI.
export async function verificarSesionGuardada(options = {}) {
  if (!obtenerSesion()) return 'sin-sesion'
  if (navigator.onLine === false) return tieneAccesoOffline() ? 'offline' : 'no-disponible'
  let estado = 'valida'
  try {
    await solicitarAutenticada('/api/auth/yo', options)
    // solicitarAutenticada ya comprobó que la sesión sigue siendo la misma cuenta
    if (options.signal && options.signal.aborted) estado = 'no-disponible'
    else registrarValidacionOffline()
  } catch (error) {
    estado = estadoTrasError(error)
  }
  return estado
}

function estadoTrasError(error) {
  if (error.status === 401 || !obtenerSesion()) return 'sin-sesion'
  if (error.status === 403) { bloquearAccesoOffline(); return 'prohibida' }
  if (esFalloDisponibilidad(error)) {
    registrarEstadoApi('no-disponible')
    if (tieneAccesoOffline()) return 'offline'
  }
  return 'no-disponible'
}
