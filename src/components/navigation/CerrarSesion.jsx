import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { cerrarSesion } from '../../auth/cerrarSesion'
import { contarRegistrosEnCola } from '../../storage/agroDb'
import { obtenerSesion } from '../../auth/sesion'
import AlertMessage from '../ui/AlertMessage'
import BaseButton from '../ui/BaseButton'
import Icon from '../ui/Icon'

export default function CerrarSesion({ className = '', onDestino }) {
  const navigate = useNavigate()
  const [ocupado, setOcupado] = useState(false)
  const [pendientes, setPendientes] = useState(null)
  const [error, setError] = useState('')

  async function salir() {
    setOcupado(true)
    const { confirmado } = await cerrarSesion()
      void navigate('/', { replace: true, state: confirmado ? null : { avisoSesion: 'Se cerró la sesión en este dispositivo, pero no se pudo confirmar el cierre en el servidor.' } })
      onDestino?.()
  }

  async function comprobar() {
    if (ocupado) return
    if (!window.dispatchEvent(new Event('agro-confirmar-salida', { cancelable: true }))) return
    setOcupado(true)
    setError('')
    try {
      const userId = obtenerSesion()?.usuario?.id
      const total = userId ? await contarRegistrosEnCola(userId) : 0
      if (total > 0) { setPendientes(total); setOcupado(false); return }
      await salir()
    } catch {
      setError('No se pudo leer la cola. Puedes cerrar solo el acceso local sin borrar los datos del dispositivo.')
      setOcupado(false)
    }
  }

  return <div className={`cerrar-sesion ${className}`}>
    {pendientes !== null ? <AlertMessage title={`Tienes ${pendientes} registros sin sincronizar`} tone="warning">
      <span>Los registros se conservarán en este dispositivo asociados a esta cuenta. Puedes sincronizarlos antes de volver a iniciar sesión.</span>
      <span className="cerrar-sesion__acciones"><BaseButton variant="secondary" to="/app/sincronizacion" onClick={onDestino}>Ver sincronización</BaseButton><BaseButton variant="secondary" disabled={ocupado} onClick={salir}>Cerrar y conservar pendientes</BaseButton><BaseButton variant="secondary" onClick={() => setPendientes(null)}>Cancelar</BaseButton></span>
    </AlertMessage> : <BaseButton variant="secondary" onClick={comprobar} disabled={ocupado}><Icon name="logout" />{ocupado ? 'Cerrando sesión…' : 'Cerrar sesión'}</BaseButton>}
    {error && <AlertMessage title="No se pudo cerrar sesión" tone="danger">{error}</AlertMessage>}
    {error && <BaseButton variant="secondary" disabled={ocupado} onClick={salir}>Cerrar acceso local y conservar datos</BaseButton>}
  </div>
}
