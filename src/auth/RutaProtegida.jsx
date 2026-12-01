import { Navigate, Outlet } from 'react-router-dom'
import { useSessionAccess } from './SessionAccess'
import SessionScreen from './SessionScreen'

export default function RutaProtegida() {
  const { estado, reintentar } = useSessionAccess()
  if (estado === 'sin-sesion') return <Navigate to="/login" replace state={{ mensaje: 'Inicia sesión para acceder a tu cuenta.' }} />
  if (estado === 'valida' || estado === 'offline') return <Outlet />
  return <SessionScreen estado={estado} reintentar={reintentar} />
}
