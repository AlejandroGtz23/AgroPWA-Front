import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import useInstallPrompt from '../../hooks/useInstallPrompt'
import InstallAppModal from './InstallAppModal'

const InstallAppContext = createContext(null)

export function useInstallApp() {
  const contexto = useContext(InstallAppContext)
  if (!contexto) throw new Error('useInstallApp debe usarse dentro de InstallAppProvider.')
  return contexto
}

export default function InstallAppProvider({ children }) {
  const instalacion = useInstallPrompt()
  const [abierto, setAbierto] = useState(false)
  const disparador = useRef(null)
  const devolverFoco = useRef(false)

  const abrir = useCallback((elemento) => {
    disparador.current = elemento || document.activeElement
    devolverFoco.current = true
    instalacion.clearFeedback()
    setAbierto(true)
  }, [instalacion.clearFeedback])

  const cerrar = useCallback(() => {
    setAbierto(false)
    devolverFoco.current = true
  }, [])

  useEffect(() => {
    if (abierto || !devolverFoco.current) return
    devolverFoco.current = false
    const enfocable = disparador.current?.isConnected ? disparador.current : document.querySelector('.app-header__install button, [aria-label="Cómo instalar Agro"]')
    if (enfocable) enfocable.focus()
    else document.getElementById('contenido')?.focus()
  }, [abierto])

  return <InstallAppContext.Provider value={{ installed: instalacion.installed, abierto, abrir }}>
    {children}
    <InstallAppModal
      open={abierto}
      onClose={cerrar}
      installed={instalacion.installed}
      canInstall={instalacion.canInstall}
      feedback={instalacion.feedback}
      install={instalacion.install}
    />
  </InstallAppContext.Provider>
}
