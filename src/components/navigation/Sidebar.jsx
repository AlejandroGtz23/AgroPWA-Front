import { NavLink } from 'react-router-dom'
import CerrarSesion from './CerrarSesion'
import './navigation.css'
import InstallAppButton from '../pwa/InstallAppButton'
import BaseButton from '../ui/BaseButton'

const links = [
  ['Inicio', '/app'],
  ['Mis cultivos', '/app/cultivos'],
  ['Sincronización', '/app/sincronizacion'],
  ['Perfil', '/app/perfil'],
]

export default function Sidebar({ onOcultar, onDestino, drawer = false }) {
  return (
    <aside id="menu-principal" className={`sidebar${drawer ? ' sidebar--drawer' : ''}`}>
      <div className="sidebar__brand"><NavLink to="/app" className="brand" onClick={onDestino}><span className="brand__mark" />AGRO</NavLink><BaseButton variant="ghost" onClick={onOcultar} aria-label={drawer ? 'Cerrar menú' : 'Ocultar menú'} aria-expanded="true" aria-controls="menu-principal">×</BaseButton></div>
      <nav aria-label="Navegación principal">
        {links.map(([label, to]) => <NavLink key={to} to={to} end={to === '/app'} onClick={onDestino}>{label}</NavLink>)}
      </nav>
      <section className="sidebar__help"><h2>Aplicación y ayuda</h2><InstallAppButton /><NavLink to="/?ayuda=1#contacto" onClick={onDestino}>Ayuda y soporte</NavLink></section>
      <div className="sidebar__account"><h2>Cuenta</h2><CerrarSesion onDestino={onDestino} /></div>
      <small>Agro · Gestión de cultivos</small>
    </aside>
  )
}
