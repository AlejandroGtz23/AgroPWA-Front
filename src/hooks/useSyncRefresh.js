import { useEffect, useState } from 'react'

export default function useSyncRefresh() {
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const actualizar = () => setRevision((valor) => valor + 1)
    window.addEventListener('agro-sync', actualizar)
    return () => window.removeEventListener('agro-sync', actualizar)
  }, [])
  return revision
}
