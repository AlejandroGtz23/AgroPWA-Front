import { NavLink } from 'react-router-dom'
import CerrarSesion from './CerrarSesion'
import './navigation.css'
import InstallAppButton from '../pwa/InstallAppButton'
import Icon from '../ui/Icon'

const links = [
  ['Inicio', '/app', 'home'],
  ['Mis cultivos', '/app/cultivos', 'crops'],
  ['Mis parcelas', '/app/parcelas', 'parcels'],
  ['Sincronización', '/app/sincronizacion', 'sync'],
  ['Perfil', '/app/perfil', 'profile'],
]

export default function Sidebar({ onDestino, onAntesInstalar, drawer = false }) {
  return (
    <aside id="menu-principal" className={`sidebar${drawer ? ' sidebar--drawer' : ''}`}>
      <div className="sidebar__brand"><NavLink to="/app" className="brand" onClick={onDestino}><span className="brand__mark" />AGRO</NavLink></div>
      <nav aria-label="Navegación principal">
        {links.map(([label, to, icon]) => <NavLink key={to} to={to} end={to === '/app'} onClick={onDestino}><Icon name={icon} /><span>{label}</span></NavLink>)}
      </nav>
      <section className="sidebar__help"><h2>Aplicación y ayuda</h2><InstallAppButton onBeforeOpen={onAntesInstalar} /><NavLink to="/app/ayuda" onClick={onDestino}><Icon name="help" /><span>Ayuda y soporte</span></NavLink></section>
      <div className="sidebar__account"><h2>Cuenta</h2><CerrarSesion onDestino={onDestino} /></div>
      <small>Agro · Gestión de cultivos</small>
    </aside>
  )
}
