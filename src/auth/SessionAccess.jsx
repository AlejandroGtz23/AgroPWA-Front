import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { verificarSesionGuardada } from './autenticacion'
import { esCambioSesion, obtenerSesion, tieneAccesoOffline } from './sesion'

const Contexto = createContext(null)
export const useSessionAccess = () => useContext(Contexto)

export default function SessionAccess({ children }) {
  const [estado, setEstado] = useState(() => obtenerSesion() ? 'comprobando' : 'sin-sesion')
  const [intento, setIntento] = useState(0)
  const propietario = useRef(obtenerSesion()?.usuario?.id)
  const reintentar = () => setIntento((valor) => valor + 1)

  useEffect(() => {
    const controller = new AbortController()
    setEstado((actual) => !obtenerSesion() ? 'sin-sesion' : ['valida', 'offline'].includes(actual) ? actual : 'comprobando')
    const timer = setTimeout(() => { controller.abort(); setEstado(tieneAccesoOffline() ? 'offline' : 'no-disponible') }, 25000)
    verificarSesionGuardada({ signal: controller.signal }).then((resultado) => {
      clearTimeout(timer)
      if (!controller.signal.aborted) setEstado(resultado)
    }).catch(() => {
      clearTimeout(timer)
      if (!controller.signal.aborted) setEstado(tieneAccesoOffline() ? 'offline' : 'no-disponible')
    })
    return () => { clearTimeout(timer); controller.abort() }
  }, [intento])

  useEffect(() => {
    const actualizar = (event) => {
      if (event.type === 'storage' && !esCambioSesion(event)) return
      const siguiente = obtenerSesion()?.usuario?.id
      if (!siguiente) setEstado('sin-sesion')
      else if (siguiente !== propietario.current) setEstado('comprobando')
      propietario.current = siguiente
      reintentar()
    }
    const desconectar = () => setEstado(tieneAccesoOffline() ? 'offline' : 'no-disponible')
    window.addEventListener('storage', actualizar)
    window.addEventListener('agro-sesion', actualizar)
    window.addEventListener('online', actualizar)
    window.addEventListener('offline', desconectar)
    return () => {
      window.removeEventListener('storage', actualizar)
      window.removeEventListener('agro-sesion', actualizar)
      window.removeEventListener('online', actualizar)
      window.removeEventListener('offline', desconectar)
    }
  }, [])

  useEffect(() => {
    if (estado !== 'offline') return undefined
    const restante = Date.parse(obtenerSesion()?.accesoOfflineHasta) - Date.now()
    const timer = setTimeout(() => setEstado('no-disponible'), Math.max(0, restante))
    return () => clearTimeout(timer)
  }, [estado])

  return <Contexto.Provider value={{ estado, reintentar }}>{children}</Contexto.Provider>
}
