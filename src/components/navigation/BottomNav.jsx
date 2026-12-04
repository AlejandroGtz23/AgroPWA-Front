import { NavLink } from 'react-router-dom'
import Icon from '../ui/Icon'
import './navigation.css'

export default function BottomNav() {
  return (
    <nav className="bottom-nav" aria-label="Navegación móvil">
      <NavLink to="/app" end><Icon name="home" /><span>Inicio</span></NavLink>
      <NavLink to="/app/cultivos"><Icon name="crops" /><span>Cultivos</span></NavLink>
      <NavLink to="/app/parcelas"><Icon name="parcels" /><span>Parcelas</span></NavLink>
      <NavLink to="/app/sincronizacion"><Icon name="sync" /><span>Sincronía</span></NavLink>
      <NavLink to="/app/perfil"><Icon name="profile" /><span>Perfil</span></NavLink>
    </nav>
  )
}
