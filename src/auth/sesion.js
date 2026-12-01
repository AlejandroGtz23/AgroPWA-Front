const SESSION_KEY = 'agro.sesion'

function leer(storage) {
  try {
    const data = JSON.parse(storage.getItem(SESSION_KEY))
    return data?.accessToken && data?.refreshToken && data?.usuario?.id && data?.expiraUtc ? data : null
  } catch { return null }
}

export function obtenerSesion() {
  return leer(sessionStorage) || leer(localStorage)
}

export function esRecordada() {
  return !leer(sessionStorage) && Boolean(leer(localStorage))
}

export function guardarSesion(sesion, recordarme = false) {
  if (!sesion?.accessToken || !sesion?.refreshToken || !sesion?.usuario?.id || !sesion?.expiraUtc) throw new Error('La respuesta de sesión no es válida.')
  const accesoOfflineHasta = new Date(Date.now() + (recordarme ? 7 : 0.5) * 24 * 60 * 60 * 1000).toISOString()
  const sesionConAccesoOffline = { ...sesion, accesoOfflineHasta }
  const destino = recordarme ? localStorage : sessionStorage
  const anterior = recordarme ? sessionStorage : localStorage
  destino.setItem(SESSION_KEY, JSON.stringify(sesionConAccesoOffline))
  anterior.removeItem(SESSION_KEY)
  window.dispatchEvent(new Event('agro-sesion'))
}

export function tieneAccesoOffline(sesion = obtenerSesion()) {
  const vence = Date.parse(sesion?.accesoOfflineHasta || '')
  return Boolean(sesion?.usuario?.id && !sesion.accesoOfflineBloqueado && Number.isFinite(vence) && vence > Date.now())
}

export function registrarValidacionOffline() {
  const sesion = obtenerSesion()
  if (!sesion) return
  const recordarme = esRecordada()
  const renovada = {
    ...sesion,
    accesoOfflineBloqueado: false,
    accesoOfflineHasta: new Date(Date.now() + (recordarme ? 7 : 0.5) * 24 * 60 * 60 * 1000).toISOString(),
  }
  const storage = recordarme ? localStorage : sessionStorage
  storage.setItem(SESSION_KEY, JSON.stringify(renovada))
}

export function bloquearAccesoOffline() {
  const sesion = obtenerSesion()
  if (!sesion) return
  const storage = esRecordada() ? localStorage : sessionStorage
  storage.setItem(SESSION_KEY, JSON.stringify({ ...sesion, accesoOfflineBloqueado: true }))
}

export function limpiarSesion() {
  sessionStorage.removeItem(SESSION_KEY)
  localStorage.removeItem(SESSION_KEY)
  window.dispatchEvent(new Event('agro-sesion'))
}

export function esCambioSesion(event) {
  return event.key === SESSION_KEY || event.key === null
}

export function actualizarIdentidadPerfil(perfil) {
  const sesion = obtenerSesion()
  if (!sesion) return
  const storage = esRecordada() ? localStorage : sessionStorage
  storage.setItem(SESSION_KEY, JSON.stringify({ ...sesion, usuario: { ...sesion.usuario, nombre: perfil.nombre } }))
  // Identity only: do not renew tokens, validation or the local access deadline.
  window.dispatchEvent(new Event('agro-identidad'))
}
