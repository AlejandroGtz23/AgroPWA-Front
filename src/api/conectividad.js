import { tieneAccesoOffline } from '../auth/sesion.js'
import { idServidorValido } from '../validation/contexto.js'

let estadoApi = 'desconocida'
const listeners = new Set()

export const observarApi = (listener) => { listeners.add(listener); return () => listeners.delete(listener) }
export const obtenerEstadoApi = () => estadoApi

export function registrarEstadoApi(estado) {
  if (estadoApi === estado) return
  estadoApi = estado
  listeners.forEach((listener) => listener())
}

export function esFalloDisponibilidad(error) {
  return !error?.cancelada && [0, 502, 503, 504].includes(error?.status)
}

export function permiteLecturaLocal(error) {
  return tieneAccesoOffline() && esFalloDisponibilidad(error)
}

export function usarGuardadoLocal() {
  return tieneAccesoOffline() && (navigator.onLine === false || estadoApi === 'no-disponible')
}

export function esIdServidor(id) {
  return idServidorValido(id)
}

export function errorRecursoLocal() {
  return { status: 0, noEnviada: true, message: 'Este registro está guardado en el dispositivo.' }
}
