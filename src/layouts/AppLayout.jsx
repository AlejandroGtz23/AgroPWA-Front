import { Outlet } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import Sidebar from '../components/navigation/Sidebar'
import BottomNav from '../components/navigation/BottomNav'
import ConnectionStatus from '../components/ui/ConnectionStatus'
import BaseButton from '../components/ui/BaseButton'
import Icon from '../components/ui/Icon'
import InstallAppButton from '../components/pwa/InstallAppButton'
import { obtenerSesion } from '../auth/sesion'
import { sincronizarCola } from '../storage/syncService'

function MenuMovil({ cerrar }) {
  const dialog = useRef(null)
  function cerrarMenu(devolverFoco = true) {
    dialog.current?.close()
    cerrar(devolverFoco)
  }
  useEffect(() => {
    const previo = document.body.style.overflow
    const elemento = dialog.current
    elemento.showModal()
    document.body.style.overflow = 'hidden'
    return () => { elemento.close(); document.body.style.overflow = previo }
  }, [])
  return <dialog className="mobile-menu" ref={dialog} aria-label="Menú de Agro" onCancel={(event) => { event.preventDefault(); cerrarMenu() }} onClick={(event) => { if (event.target === event.currentTarget) cerrarMenu() }}>
    <Sidebar drawer onOcultar={cerrarMenu} onDestino={cerrarMenu} onAntesInstalar={() => cerrarMenu(false)} />
  </dialog>
}

export default function AppLayout() {
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 800px)').matches)
  const [oculto, setOculto] = useState(false)
  const [abierto, setAbierto] = useState(false)
  const disparador = useRef(null)
  useEffect(() => {
    const media = window.matchMedia('(max-width: 800px)')
    const cambiar = () => { setMobile(media.matches); setAbierto(false) }
    media.addEventListener('change', cambiar)
    return () => media.removeEventListener('change', cambiar)
  }, [])
  useEffect(() => {
    const sync = () => {
      const userId = obtenerSesion()?.usuario?.id
      if (navigator.onLine && userId) sincronizarCola(userId, { automatico: true }).catch(() => {})
    }
    sync()
    window.addEventListener('online', sync)
    return () => window.removeEventListener('online', sync)
  }, [])
  function cerrar(devolverFoco = true) {
    setAbierto(false)
    if (devolverFoco) requestAnimationFrame(() => disparador.current?.focus())
  }
  function alternarNavegacion() {
    if (mobile) setAbierto(true)
    else {
      setOculto((actual) => !actual)
      requestAnimationFrame(() => disparador.current?.focus())
    }
  }
  return <div className={`app-layout${oculto ? ' app-layout--menu-hidden' : ''}`}>
    <a className="skip-link" href="#contenido">Saltar al contenido</a>
    {!mobile && <Sidebar />}
    <div className="app-content">
      <header className="app-header">
        <BaseButton
          ref={disparador}
          className="app-header__menu-button"
          variant="ghost"
          aria-label={mobile ? 'Abrir navegación' : oculto ? 'Mostrar navegación' : 'Contraer navegación'}
          aria-expanded={mobile ? abierto : !oculto}
          aria-controls="menu-principal"
          onClick={alternarNavegacion}
        >
          <Icon name={mobile ? 'menu' : oculto ? 'panelOpen' : 'panelClose'} size={22} />
        </BaseButton>
        <span className="brand">AGRO</span>
        {mobile && <InstallAppButton iconOnly className="app-header__install" />}
      </header>
      <main id="contenido" tabIndex={-1}><ConnectionStatus /><Outlet /></main>
    </div>
    {mobile && abierto && <MenuMovil cerrar={cerrar} />}
    <BottomNav />
  </div>
}
