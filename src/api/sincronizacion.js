import { solicitarAutenticada } from '../auth/autenticacion.js'

export function registrarDispositivo(datos, options = {}) {
  return solicitarAutenticada('/api/dispositivos', {
    ...options,
    method: 'POST',
    body: JSON.stringify(datos),
  })
}

export function actualizarPreferenciasDispositivo(id, datos, options = {}) {
  return solicitarAutenticada(`/api/dispositivos/${encodeURIComponent(id)}/preferencias`, {
    ...options,
    method: 'PUT',
    body: JSON.stringify(datos),
  })
}

export function obtenerEstadoSincronizacion(id, options = {}) {
  const query = new URLSearchParams({ idDispositivo: String(id) })
  return solicitarAutenticada(`/api/sincronizacion/estado?${query}`, options)
}

export function enviarLoteSincronizacion(datos, options = {}) {
  return solicitarAutenticada('/api/sincronizacion', {
    ...options,
    method: 'POST',
    body: JSON.stringify(datos),
  })
}
