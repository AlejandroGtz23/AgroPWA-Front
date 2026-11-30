import { Outlet } from 'react-router-dom'
import Sidebar from '../components/navigation/Sidebar'
import BottomNav from '../components/navigation/BottomNav'
import ConnectionStatus from '../components/ui/ConnectionStatus'
import { useEffect } from 'react'
import { obtenerSesion } from '../auth/sesion'
import { sincronizarCola } from '../storage/syncService'

export default function AppLayout() {
  useEffect(() => {
    const sync = () => {
      const userId = obtenerSesion()?.usuario?.id
      if (navigator.onLine && userId) sincronizarCola(userId, { automatico: true }).catch(() => {})
    }
    sync()
    window.addEventListener('online', sync)
    return () => window.removeEventListener('online', sync)
  }, [])
  return (
    <>
      <Sidebar />
      <main className="app-content">
        <ConnectionStatus />
        <Outlet />
      </main>
      <BottomNav />
    </>
  )
}
