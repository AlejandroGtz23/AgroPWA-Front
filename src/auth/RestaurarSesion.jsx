import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useSessionAccess } from './SessionAccess'
import SessionScreen from './SessionScreen'

export default function RestaurarSesion() {
  const { estado, reintentar } = useSessionAccess()
  const { search } = useLocation()
  const params = new URLSearchParams(search)
  if (params.has('acceso') || params.has('ayuda')) return <Outlet />
  if (estado === 'valida' || estado === 'offline') return <Navigate to="/app" replace />
  if (estado === 'sin-sesion') return <Outlet />
  return <SessionScreen estado={estado} reintentar={reintentar} />
}
