import { Outlet } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import Sidebar from '../components/navigation/Sidebar'
import BottomNav from '../components/navigation/BottomNav'
import ConnectionStatus from '../components/ui/ConnectionStatus'
import BaseButton from '../components/ui/BaseButton'
import { obtenerSesion } from '../auth/sesion'
import { sincronizarCola } from '../storage/syncService'

function MenuMovil({ cerrar }) {
  const dialog = useRef(null)
  function cerrarMenu() {
    dialog.current?.close()
    cerrar()
  }
  useEffect(() => {
    const previo = document.body.style.overflow
    const elemento = dialog.current
    elemento.showModal()
    document.body.style.overflow = 'hidden'
    return () => { elemento.close(); document.body.style.overflow = previo }
  }, [])
  return <dialog className="mobile-menu" ref={dialog} aria-label="Menú de Agro" onCancel={(event) => { event.preventDefault(); cerrarMenu() }} onClick={(event) => { if (event.target === event.currentTarget) cerrarMenu() }}>
    <Sidebar drawer onOcultar={cerrarMenu} onDestino={cerrarMenu} />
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
  function cerrar() { setAbierto(false); disparador.current?.focus() }
  function ocultar() { setOculto(true); requestAnimationFrame(() => disparador.current?.focus()) }
  return <div className={`app-layout${oculto ? ' app-layout--menu-hidden' : ''}`}>
    <a className="skip-link" href="#contenido">Saltar al contenido</a>
    {!mobile && !oculto && <Sidebar onOcultar={ocultar} />}
    <div className="app-content">
      <header className="app-header">
        {(mobile || oculto) && <BaseButton ref={disparador} variant="secondary" aria-expanded={mobile ? abierto : !oculto} aria-controls="menu-principal" onClick={() => mobile ? setAbierto(true) : setOculto(false)}>{mobile ? 'Menú' : 'Mostrar menú'}</BaseButton>}
        <span className="brand">AGRO</span>
      </header>
      <main id="contenido" tabIndex={-1}><ConnectionStatus /><Outlet /></main>
    </div>
    {mobile && abierto && <MenuMovil cerrar={cerrar} />}
    <BottomNav />
  </div>
}
