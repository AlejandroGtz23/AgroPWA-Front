import { useCallback, useEffect, useState } from 'react'
import AlertMessage from '../components/ui/AlertMessage'
import BaseButton from '../components/ui/BaseButton'
import BaseCard from '../components/ui/BaseCard'
import Spinner from '../components/ui/Spinner'
import StatusTag from '../components/ui/StatusTag'
import { obtenerSesion } from '../auth/sesion'
import { listarColaOffline, obtenerAjusteSync } from '../storage/offlineData'
import { actualizarPreferenciasSync, sincronizarCola, esConexionWifi } from '../storage/syncService'
import useOnlineStatus from '../hooks/useOnlineStatus'
import { validarPreferencias } from '../validation/preferencias.js'

export default function SyncPage() {
  const userId = obtenerSesion()?.usuario?.id
  const online = useOnlineStatus()
  const [cola, setCola] = useState([])
  const [settings, setSettings] = useState({ sincronizarAuto: true, soloWifi: false })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [estadoLectura, setEstadoLectura] = useState('cargando')
  const [guardandoPreferencias, setGuardandoPreferencias] = useState(false)
  const [tono, setTono] = useState('info')

  const cargar = useCallback(async () => {
    if (!userId) return
    setEstadoLectura('cargando')
    try {
      const [operations, preferences] = await Promise.all([
        listarColaOffline(userId),
        obtenerAjusteSync(userId),
      ])
      setCola(operations.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))))
      if (preferences) { validarPreferencias(preferences, { respuesta: true }); setSettings((actual) => ({ ...actual, ...preferences })) }
      setEstadoLectura('listo')
    } catch {
      setEstadoLectura('error')
    }
  }, [userId])

  useEffect(() => { cargar() }, [cargar])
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
      setTono(result.errores || result.pendientes ? 'warning' : 'info')
      setMessage(result.sincronizados
        ? `Se sincronizaron ${result.sincronizados} cambios${result.errores ? `; ${result.errores} requieren atención` : ''}.`
        : result.errores || result.pendientes ? 'No se confirmó ningún cambio. Revisa los resultados inciertos, errores y conflictos de la cola; no se reenviarán ediciones inciertas automáticamente.' : 'No hay cambios pendientes para sincronizar.')
    } catch (error) {
      setTono('warning')
      setMessage(error.message || 'No fue posible sincronizar.')
    } finally {
      setBusy(false)
      await cargar().catch(() => {})
    }
  }

  async function cambiarPreferencia(event) {
    const { name, checked } = event.target
    const next = { sincronizarAuto: settings.sincronizarAuto, soloWifi: settings.soloWifi, [name]: checked }
    if (!online) {
      setTono('warning')
      setMessage('La preferencia solo se puede actualizar en línea.')
      return
    }
    setGuardandoPreferencias(true)
    try {
      const saved = await actualizarPreferenciasSync(userId, next)
      setSettings(saved)
      setTono('info')
      setMessage('Preferencias guardadas en Agro.')
    } catch (error) {
      setSettings(settings)
      setTono('warning')
      setMessage(error.message || 'No se pudo guardar la preferencia.')
    } finally { setGuardandoPreferencias(false) }
  }

  const pendientes = cola.filter((item) => item.status !== 'sincronizado')
  const sincronizados = cola.length - pendientes.length
  return <div className="page-shell stack">
    <div className="page-heading"><span className="eyebrow">ESTADO DE TUS DATOS</span><h1>Sincronización</h1><p>Administra los cambios guardados en este dispositivo.</p></div>
    <BaseCard className="sync-status-card">
      <div><h2>Cambios locales</h2>{estadoLectura === 'listo' && <p className="muted">{pendientes.length} pendientes · {sincronizados} sincronizados</p>}</div>
      {estadoLectura === 'cargando' && <p className="sync-reading" role="status"><Spinner size={16} /><span>Leyendo la cola del dispositivo…</span></p>}
      {estadoLectura === 'error' && <AlertMessage title="No se pudo leer la cola" tone="danger">No podemos confirmar cuántos cambios quedan. No se borraron tus registros. <BaseButton variant="secondary" onClick={cargar}>Reintentar lectura</BaseButton></AlertMessage>}
      <BaseButton onClick={sincronizar} disabled={!online || busy || estadoLectura !== 'listo' || !pendientes.length} aria-busy={busy ? 'true' : undefined}>{busy ? <><Spinner size={18} /><span>Sincronizando…</span></> : 'Sincronizar ahora'}</BaseButton>
      {busy && <div className="sync-progress" role="status" aria-live="polite"><Spinner size={24} /><div><strong>Sincronizando cambios con Agro…</strong><span>Verificando cultivos, parcelas y avances guardados en este dispositivo.</span></div></div>}
    </BaseCard>
    <BaseCard className="sync-preferences">
      <h2>Preferencias</h2>
      <label><input type="checkbox" name="sincronizarAuto" checked={settings.sincronizarAuto === true} disabled={guardandoPreferencias || !online || estadoLectura !== 'listo'} onChange={cambiarPreferencia} /> Sincronizar automáticamente al recuperar conexión</label>
      <label><input type="checkbox" name="soloWifi" checked={settings.soloWifi === true} disabled={guardandoPreferencias || !online || estadoLectura !== 'listo'} onChange={cambiarPreferencia} /> Sincronizar automáticamente solo por Wi-Fi</label>
      {settings.soloWifi && esConexionWifi() === null && <p className="muted">Este navegador no permite identificar Wi-Fi. La sincronización automática esperará; puedes autorizar el envío con «Sincronizar ahora» usando la conexión actual.</p>}
      {!navigator.locks?.request && <p className="muted">Este navegador no permite coordinar envíos entre pestañas. Usa solo una pestaña y sincroniza manualmente; el envío automático está desactivado aquí.</p>}
    </BaseCard>
    {message && <AlertMessage title="Sincronización" tone={tono}>{message}</AlertMessage>}
    {estadoLectura === 'listo' && pendientes.length > 0 && <BaseCard><h2>Cola de cambios</h2><ul className="sync-queue">{pendientes.map((item) => <li key={item.id}><strong>{item.entityType}</strong> · {item.operation}<StatusTag tone={['error', 'conflicto', 'incierto', 'sincronizando'].includes(item.status) ? 'warning' : 'neutral'}>{{ error: 'Requiere atención', conflicto: 'Conflicto', incierto: 'Resultado incierto', sincronizando: 'Envío por confirmar', pendiente: 'Pendiente' }[item.status] || item.status}</StatusTag>{item.mensajeError && <p>{item.mensajeError}</p>}{!item.validacionLocal && ['incierto', 'sincronizando', 'error'].includes(item.status) && item.operation !== 'crear' && <p>Consulta el resultado en Agro antes de repetir esta edición o eliminación. No se reenvía automáticamente.</p>}</li>)}</ul></BaseCard>}
    {estadoLectura === 'listo' && pendientes.length === 0 && <BaseCard className="crop-empty"><h2>Sin cambios pendientes</h2><p className="muted">{sincronizados ? 'Los cambios de esta cola tienen resultado confirmado.' : 'Los cambios que guardes en este dispositivo aparecerán aquí.'}</p></BaseCard>}
    <div><BaseButton to="/app/cultivos" variant="secondary">Volver a mis cultivos</BaseButton></div>
  </div>
}
