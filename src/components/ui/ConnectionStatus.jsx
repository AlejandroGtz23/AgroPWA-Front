import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import useConnectivity from '../../hooks/useConnectivity'
import { useSessionAccess } from '../../auth/SessionAccess'
import { obtenerSesion } from '../../auth/sesion'
import { contarRegistrosEnCola } from '../../storage/agroDb'

export default function ConnectionStatus() {
  const { online, api } = useConnectivity()
  const { estado } = useSessionAccess()
  const [pendientes, setPendientes] = useState(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let activo = true
    const cargar = () => {
      const id = obtenerSesion()?.usuario?.id
      if (!id) return
      contarRegistrosEnCola(id).then((total) => { if (activo) { setPendientes(total); setError(false) } }).catch(() => { if (activo) setError(true) })
    }
    cargar()
    window.addEventListener('agro-datos', cargar)
    window.addEventListener('agro-sync', cargar)
    return () => { activo = false; window.removeEventListener('agro-datos', cargar); window.removeEventListener('agro-sync', cargar) }
  }, [])
  const local = estado === 'offline' || !online || api === 'no-disponible'
  const titulo = !online ? 'Sin conexión' : api === 'no-disponible' ? 'Agro no disponible · usando datos del dispositivo' : estado === 'offline' ? 'Acceso local limitado' : 'Conexión con Agro verificada'
  return <details className="connection-status">
    <summary>{titulo}{pendientes !== null ? ` · ${pendientes} pendientes` : ''}{error ? ' · No se pudo leer la cola' : ''}</summary>
    <p>{local ? 'El servidor no ha validado esta sesión local durante la desconexión. Solo se muestran las copias disponibles de esta cuenta; pueden ser parciales.' : 'La conexión y la cola son estados distintos: solo un resultado confirmado sincroniza un cambio.'}</p>
    <p>Acceso local hasta: {new Date(obtenerSesion()?.accesoOfflineHasta).toLocaleString('es-MX')}.</p>
    <Link to="/app/sincronizacion">Ver pendientes y detalles</Link>
  </details>
}
