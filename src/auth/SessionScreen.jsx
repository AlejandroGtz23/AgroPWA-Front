import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import BaseCard from '../components/ui/BaseCard'
import BaseButton from '../components/ui/BaseButton'

export default function SessionScreen({ estado, reintentar }) {
  const [lenta, setLenta] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLenta(true), 5000)
    return () => clearTimeout(timer)
  }, [])
  const cargando = estado === 'comprobando'
  return <main className="session-screen">
    <BaseCard className="stack">
      <span className="brand"><span className="brand__mark" />AGRO</span>
      <h1>{cargando ? 'Preparando tu espacio…' : 'No pudimos abrir tu espacio'}</h1>
      <p role="status">{cargando ? 'Estamos comprobando tu acceso.' : estado === 'prohibida' ? 'Tu cuenta no tiene permiso de acceso. No se mostraron datos locales.' : 'No pudimos validar la sesión y no hay acceso local vigente. Tu información pendiente se conserva.'}</p>
      {(lenta || !cargando) && <div className="stack">
        <p className="muted">La conexión o Agro pueden no estar disponibles. Puedes volver a comprobar el acceso.</p>
        <div className="row"><BaseButton onClick={reintentar}>{cargando ? 'Reiniciar comprobación' : 'Reintentar'}</BaseButton><Link to="/login?acceso=1">Ir a iniciar sesión</Link></div>
      </div>}
    </BaseCard>
  </main>
}
