import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

export default function useUnsavedChanges(dirty) {
  const location = useLocation()
  useEffect(() => {
    if (!dirty) return undefined
    const actual = { url: window.location.href, state: window.history.state }
    const confirmar = () => window.confirm('Tienes cambios sin guardar. ¿Quieres salir y descartarlos?')
    const descargar = (event) => { event.preventDefault(); event.returnValue = '' }
    const enlace = (event) => {
      const link = event.target.closest('a[href]')
      if (!link || link.target === '_blank' || link.hasAttribute('download')) return
      if (link.href !== window.location.href && !confirmar()) { event.preventDefault(); event.stopPropagation() }
    }
    const volver = (event) => {
      if (confirmar()) return
      window.history.pushState(actual.state, '', actual.url)
      event.stopImmediatePropagation()
    }
    const salir = (event) => { if (!confirmar()) event.preventDefault() }
    window.addEventListener('beforeunload', descargar)
    document.addEventListener('click', enlace, true)
    window.addEventListener('popstate', volver, true)
    window.addEventListener('agro-confirmar-salida', salir)
    return () => {
      window.removeEventListener('beforeunload', descargar)
      document.removeEventListener('click', enlace, true)
      window.removeEventListener('popstate', volver, true)
      window.removeEventListener('agro-confirmar-salida', salir)
    }
  }, [dirty, location.key])
}
