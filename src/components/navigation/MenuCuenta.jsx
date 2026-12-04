import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

export default function MenuCuenta() {
  const [abierto, setAbierto] = useState(false)
  const contenedor = useRef(null)

  useEffect(() => {
    if (!abierto) return undefined
    function alTocarFuera(evento) {
      if (!contenedor.current?.contains(evento.target)) setAbierto(false)
    }
    function alPresionarTecla(evento) {
      if (evento.key === 'Escape') setAbierto(false)
    }
    document.addEventListener('pointerdown', alTocarFuera)
    document.addEventListener('keydown', alPresionarTecla)
    return () => {
      document.removeEventListener('pointerdown', alTocarFuera)
      document.removeEventListener('keydown', alPresionarTecla)
    }
  }, [abierto])

  const cerrar = () => setAbierto(false)

  return (
    <div className="menu-cuenta" ref={contenedor}>
      <button
        type="button"
        className="menu-cuenta__boton"
        aria-label="Opciones de cuenta"
        aria-expanded={abierto}
        aria-controls="menu-cuenta-opciones"
        onClick={() => setAbierto((actual) => !actual)}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
      </button>
      {abierto && (
        <div className="menu-cuenta__panel" id="menu-cuenta-opciones">
          <Link to="/login" onClick={cerrar}>Iniciar sesión</Link>
          <Link to="/registro" className="menu-cuenta__principal" onClick={cerrar}>Crear cuenta</Link>
        </div>
      )}
    </div>
  )
}