import { useCallback, useEffect, useState } from 'react'
import AlertMessage from '../components/ui/AlertMessage'
import BaseButton from '../components/ui/BaseButton'
import BaseCard from '../components/ui/BaseCard'
import StatusTag from '../components/ui/StatusTag'
import { Link } from 'react-router-dom'
import { obtenerSesion } from '../auth/sesion'
import { listarColaOffline, obtenerAjusteSync } from '../storage/offlineData'
import { actualizarPreferenciasSync, sincronizarCola } from '../storage/syncService'
import useOnlineStatus from '../hooks/useOnlineStatus'

export default function SyncPage() {
  const userId = obtenerSesion()?.usuario?.id
  const online = useOnlineStatus()
  const [cola, setCola] = useState([])
  const [settings, setSettings] = useState({ sincronizarAuto: true, soloWifi: false })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const cargar = useCallback(async () => {
    if (!userId) return
    const [operations, preferences] = await Promise.all([
      listarColaOffline(userId),
      obtenerAjusteSync(userId),
    ])
    setCola(operations.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))))
    if (preferences) setSettings(preferences)
  }, [userId])

  useEffect(() => { cargar().catch(() => setMessage('No se pudo leer el almacenamiento local.')) }, [cargar])
  useEffect(() => {
    const refresh = () => cargar().catch(() => {})
    window.addEventListener('agro-sync', refresh)
    window.addEventListener('online', refresh)
    return () => {
      window.removeEventListener('agro-sync', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [cargar])

  async function sincronizar() {
    setBusy(true)
    setMessage('')
    try {
      const result = await sincronizarCola(userId)
      setMessage(result.sincronizados
        ? `Se sincronizaron ${result.sincronizados} cambios${result.errores ? `; ${result.errores} requieren atención` : ''}.`
        : 'No hay cambios pendientes para sincronizar.')
    } catch (error) {
      setMessage(error.message || 'No fue posible sincronizar.')
    } finally {
      setBusy(false)
      await cargar().catch(() => {})
    }
  }

  async function cambiarPreferencia(event) {
    const { name, checked } = event.target
    const next = { ...settings, [name]: checked }
    setSettings(next)
    if (!online) {
      setMessage('La preferencia solo se puede actualizar en línea.')
      return
    }
    try {
      const saved = await actualizarPreferenciasSync(userId, next)
      setSettings(saved)
    } catch (error) {
      setSettings(settings)
      setMessage(error.message || 'No se pudo guardar la preferencia.')
    }
  }

  const pendientes = cola.filter((item) => item.status !== 'sincronizado')
  const sincronizados = cola.length - pendientes.length
  return <div className="page-shell stack">
    <div className="page-heading"><span className="eyebrow">ESTADO DE TUS DATOS</span><h1>Sincronización</h1><p>Administra los cambios guardados en este dispositivo.</p></div>
    <BaseCard className="sync-status-card">
      <div className="row row--between"><div><h2>Cambios locales</h2><p className="muted">{pendientes.length} pendientes · {sincronizados} sincronizados</p></div><StatusTag tone={online ? 'success' : 'warning'}>{online ? 'En línea' : 'Sin conexión'}</StatusTag></div>
      <BaseButton onClick={sincronizar} disabled={!online || busy || !pendientes.length}>{busy ? 'Sincronizando…' : 'Sincronizar ahora'}</BaseButton>
    </BaseCard>
    <BaseCard className="sync-preferences">
      <h2>Preferencias</h2>
      <label><input type="checkbox" name="sincronizarAuto" checked={Boolean(settings.sincronizarAuto)} onChange={cambiarPreferencia} /> Sincronizar automáticamente al recuperar conexión</label>
      <label><input type="checkbox" name="soloWifi" checked={Boolean(settings.soloWifi)} onChange={cambiarPreferencia} /> Sincronizar solo por Wi-Fi</label>
    </BaseCard>
    {message && <AlertMessage title="Sincronización" tone={message.includes('no ') || message.includes('No ') ? 'warning' : 'info'}>{message}</AlertMessage>}
    {pendientes.length > 0 && <BaseCard><h2>Cola de cambios</h2><ul className="sync-queue">{pendientes.map((item) => <li key={item.id}><strong>{item.entityType}</strong> · {item.operation}<StatusTag tone={item.status === 'error' ? 'warning' : 'neutral'}>{item.status === 'error' ? 'Requiere atención' : 'Pendiente'}</StatusTag>{item.mensajeError && <p>{item.mensajeError}</p>}</li>)}</ul></BaseCard>}
    {pendientes.length === 0 && <BaseCard className="crop-empty"><h2>Todo está al día</h2><p className="muted">{sincronizados ? 'Tus cambios locales ya se sincronizaron.' : 'Los cambios que guardes en este dispositivo aparecerán aquí.'}</p></BaseCard>}
    {!online && <AlertMessage title="Modo sin conexión" tone="warning">La información local está aislada por cuenta. No se ha validado la sesión contra el servidor mientras no haya conexión.</AlertMessage>}
    <div><Link to="/app/cultivos"><BaseButton variant="secondary">Volver a mis cultivos</BaseButton></Link></div>
  </div>
}
