import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { obtenerResumenDashboard } from '../api/dashboard'
import { obtenerSesion } from '../auth/sesion'
import AlertMessage from '../components/ui/AlertMessage'
import BaseButton from '../components/ui/BaseButton'
import BaseCard from '../components/ui/BaseCard'
import StatusTag from '../components/ui/StatusTag'
import { obtenerResumenOffline, guardarResumenOffline } from '../storage/offlineData'
import { permiteLecturaLocal } from '../api/conectividad'
import useSyncRefresh from '../hooks/useSyncRefresh'

export default function DashboardPage() {
  const nombreSesion = obtenerSesion()?.usuario?.nombre
  const [resumen, setResumen] = useState(null)
  const [estado, setEstado] = useState('cargando')
  const [errorLectura, setErrorLectura] = useState('')
  const [local, setLocal] = useState(false)
  const revision = useSyncRefresh()
  const cargar = useCallback(async (signal) => {
    setEstado('cargando')
    try {
      const datos = await obtenerResumenDashboard({ signal })
      if (signal?.aborted) return
      void guardarResumenOffline(obtenerSesion()?.usuario?.id, datos).catch(() => {})
      setResumen(datos)
      setLocal(false)
      setEstado('listo')
    } catch (error) {
      if (!signal?.aborted) {
        if (!permiteLecturaLocal(error)) { setErrorLectura(error.message); setEstado('error'); return }
        try {
          const cache = await obtenerResumenOffline(obtenerSesion()?.usuario?.id)
          if (signal?.aborted) return
          if (cache) { setResumen(cache); setLocal(true); setEstado('listo') }
          else { setErrorLectura('No hay copia del resumen en este dispositivo. Conecta con Agro para cargarla.'); setEstado('error') }
        } catch { setErrorLectura('No se pudo leer el almacenamiento local.'); setEstado('error') }
      }
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    cargar(controller.signal)
    return () => controller.abort()
  }, [cargar, revision])

  const hoy = new Intl.DateTimeFormat('es-MX', { dateStyle: 'long' }).format(new Date())
  const actividadReciente = resumen?.actividadReciente?.slice(0, 3) || []

  return <div className="page-shell stack">
    <div className="dashboard-welcome">
      <div className="page-heading"><span className="eyebrow">{hoy}</span><h1>Hola{resumen?.nombre || nombreSesion ? `, ${resumen?.nombre || nombreSesion}` : ''}</h1></div>
      <BaseButton to="/app/cultivos/nuevo">+ Registrar cultivo</BaseButton>
    </div>
    {estado === 'cargando' && <p role="status">Cargando resumen…</p>}
    {estado === 'error' && <AlertMessage title="No se pudo cargar tu resumen" tone="danger">{errorLectura} <BaseButton variant="secondary" onClick={() => cargar()}>Reintentar</BaseButton></AlertMessage>}
    {local && <p className="muted">Copia del último resumen disponible; no incluye necesariamente tus cambios pendientes.</p>}
    {estado === 'listo' && <>
      <section className="stats-grid" aria-label="Resumen">
        <BaseCard className="stat"><span>Cultivos activos</span><strong>{resumen.cultivosActivos}</strong></BaseCard>
        <BaseCard className="stat"><span>Avances este mes</span><strong>{resumen.avancesDelMes}</strong></BaseCard>
      </section>
      <BaseCard className="dashboard-recent">
        <div className="dashboard-section-heading"><h2>Actividad reciente</h2><Link to="/app/cultivos">Ver cultivos <span aria-hidden="true">→</span></Link></div>
        {actividadReciente.length ? <div className="dashboard-recent__list">{actividadReciente.map((actividad, index) => <div className="dashboard-recent__item" key={`${actividad.fecha}-${index}`}><div><strong>{actividad.cultivo}</strong><time>{new Date(actividad.fecha).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}</time></div><StatusTag>{actividad.tipo}</StatusTag></div>)}</div> : <p className="muted dashboard-empty">Aún no hay avances registrados.</p>}
      </BaseCard>
    </>}
    <nav className="dashboard-shortcuts" aria-label="Accesos rápidos">
      <Link to="/app/cultivos"><span aria-hidden="true">▦</span>Mis cultivos</Link>
      <Link to="/app/perfil#parcelas"><span aria-hidden="true">⌖</span>Mis parcelas</Link>
    </nav>
  </div>
}
