import { errorRecursoLocal, permiteLecturaLocal } from '../api/conectividad.js'

export async function leerConCopia({ solicitar, leerLocal, cachear, soloLocal = false, signal }) {
  try {
    if (soloLocal) throw errorRecursoLocal()
    const datos = await solicitar()
    if (signal?.aborted) return datos
    if (cachear) return await cachear(datos)
    return datos
  } catch (error) {
    if (signal?.aborted || !permiteLecturaLocal(error)) throw error
    const local = await leerLocal()
    if (signal?.aborted) throw error
    if (local == null) throw new Error('No hay copia local disponible en este dispositivo. Conecta con Agro para cargarla.')
    return local
  }
}
