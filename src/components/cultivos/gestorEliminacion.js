import { eliminarCultivo } from '../../api/cultivos.js'
import { obtenerSesion } from '../../auth/sesion.js'
import { borrarCultivoOffline, guardarCambioOffline } from '../../storage/offlineData.js'
import { STORE_NAMES } from '../../storage/agroDb.js'
import { permiteLecturaLocal } from '../../api/conectividad.js'
import { idServidorValido } from '../../validation/contexto.js'

const esperaMs = 5000
const eliminacionesPendientes = new Map()
const suscriptores = new Set()
const suscriptoresResultado = new Set()

function publicar() {
  const pendientes = [...eliminacionesPendientes.values()].map(({ timer, ...item }) => item)
  suscriptores.forEach((suscriptor) => suscriptor(pendientes))
}

export function observarEliminaciones(suscriptor) {
  suscriptores.add(suscriptor)
  suscriptor([...eliminacionesPendientes.values()].map(({ timer, ...item }) => item))
  return () => suscriptores.delete(suscriptor)
}

export function observarResultadoEliminacion(suscriptor) {
  suscriptoresResultado.add(suscriptor)
  return () => suscriptoresResultado.delete(suscriptor)
}

export function programarEliminacionCultivo(cultivo) {
  if (!idServidorValido(cultivo?.id)) throw new Error('La eliminación en línea requiere un cultivo con ID de servidor válido.')
  const id = String(cultivo.id)
  const userId = obtenerSesion()?.usuario?.id
  if (eliminacionesPendientes.has(id)) return

  const pendiente = { id, nombre: cultivo.nombre, estado: 'deshacible', venceEn: Date.now() + esperaMs }
  pendiente.timer = window.setTimeout(async () => {
    pendiente.estado = 'eliminando'
    publicar()
    try {
      if (String(obtenerSesion()?.usuario?.id) !== String(userId)) throw new Error('La cuenta cambió. No se envió la eliminación.')
      await eliminarCultivo(id)
      let mensaje = null
      try { await borrarCultivoOffline(userId, id) } catch { mensaje = 'Eliminación confirmada en Agro; no pudimos actualizar la copia local. No repitas la eliminación y vuelve a cargar la lista.' }
      suscriptoresResultado.forEach((suscriptor) => suscriptor({ id, ok: true, mensaje }))
    } catch (error) {
      if (permiteLecturaLocal(error) && String(obtenerSesion()?.usuario?.id) === String(userId)) {
        try {
          const idLocal = cultivo.localId || cultivo.idLocal || crypto.randomUUID()
          await guardarCambioOffline(userId, STORE_NAMES.userCrops, { ...cultivo, localId: idLocal, syncStatus: 'pendiente_eliminacion' }, {
            entityType: 'cultivo', operation: 'eliminar', idLocal,
            status: error.noEnviada ? 'pendiente' : 'incierto',
            data: { id: Number(id) },
          })
          suscriptoresResultado.forEach((suscriptor) => suscriptor({ id, ok: true, mensaje: error.noEnviada ? 'Eliminación guardada en el dispositivo; pendiente de sincronización.' : 'Eliminación con resultado incierto conservada en el dispositivo. Consulta Sincronización antes de repetirla.' }))
          return
        } catch (localError) { error = localError }
      }
      suscriptoresResultado.forEach((suscriptor) => suscriptor({ id, ok: false, error }))
    } finally {
      eliminacionesPendientes.delete(id)
      publicar()
    }
  }, esperaMs)

  eliminacionesPendientes.set(id, pendiente)
  publicar()
}

export function deshacerEliminacionCultivo(id) {
  const pendiente = eliminacionesPendientes.get(String(id))
  if (!pendiente || pendiente.estado !== 'deshacible') return false
  window.clearTimeout(pendiente.timer)
  eliminacionesPendientes.delete(String(id))
  publicar()
  return true
}

export const TIEMPO_DESHACER_ELIMINACION_MS = esperaMs
