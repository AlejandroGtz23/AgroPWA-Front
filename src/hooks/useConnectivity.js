import { useSyncExternalStore } from 'react'
import useOnlineStatus from './useOnlineStatus'
import { obtenerEstadoApi, observarApi } from '../api/conectividad'

export default function useConnectivity() {
  const online = useOnlineStatus()
  const api = useSyncExternalStore(observarApi, obtenerEstadoApi)
  return { online, api, disponible: online && api !== 'no-disponible' }
}
