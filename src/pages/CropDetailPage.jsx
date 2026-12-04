import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { obtenerDetalleCultivo } from '../api/cultivos'
import { programarEliminacionCultivo } from '../components/cultivos/gestorEliminacion'
import AlertMessage from '../components/ui/AlertMessage'
import BaseButton from '../components/ui/BaseButton'
import BaseCard from '../components/ui/BaseCard'
import StatusTag from '../components/ui/StatusTag'
import CultivoPortada from '../components/cultivos/CultivoPortada'
import { diasDesdeSiembra } from '../components/cultivos/reglasCultivo'
import useOnlineStatus from '../hooks/useOnlineStatus'
import { obtenerSesion } from '../auth/sesion'
import { cachearDetalleCultivo, obtenerDetalleCultivoOffline, combinarPendientes } from '../storage/offlineData'
import { guardarCambioOffline } from '../storage/offlineData'
import { STORE_NAMES } from '../storage/agroDb'
import { esIdServidor, usarGuardadoLocal } from '../api/conectividad'
import { leerConCopia } from '../storage/lecturaLocal'
import useSyncRefresh from '../hooks/useSyncRefresh'
import { coincideIdentidad } from '../validation/contexto.js'

function fechaCorta(value) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(new Date(`${value.slice(0, 10)}T12:00:00`))
}

function DialogoEliminar({ cultivo, totales, online, onCancelar, onConfirmar, error, ocupado }) {
  const dialogo = useRef(null)
  useEffect(() => {
    dialogo.current?.showModal()
    return () => { if (dialogo.current?.open) dialogo.current.close() }
  }, [])

  return <dialog ref={dialogo} className="crop-confirm-dialog" aria-labelledby="titulo-confirmar-eliminacion" onCancel={(event) => { event.preventDefault(); onCancelar() }}>
    <span className="eyebrow">P08-B · Confirmar eliminación</span>
    <h2 id="titulo-confirmar-eliminacion">¿Eliminar este cultivo?</h2>
    <p>Vas a eliminar <strong>{cultivo.nombre}</strong> y su historial. Esta acción no se puede deshacer después de confirmar.</p>
    <ul><li>{totales.avances} {totales.avances === 1 ? 'avance' : 'avances'}</li><li>{totales.fotografias} {totales.fotografias === 1 ? 'fotografía' : 'fotografías'}</li></ul>
    <p className="muted">Al confirmar, tendrás 5 segundos para deshacer antes de enviar la eliminación al servidor.</p>
    {!online && <AlertMessage title="Sin conexión" tone="warning">La eliminación se guardará en la cola y se aplicará cuando vuelva la conexión.</AlertMessage>}
    {error && <AlertMessage title="No se pudo preparar la eliminación" tone="danger">{error}</AlertMessage>}
    <div className="crop-confirm-dialog__actions"><BaseButton variant="secondary" disabled={ocupado} onClick={onCancelar}>Cancelar</BaseButton><BaseButton variant="danger" disabled={ocupado} onClick={onConfirmar}>{ocupado ? 'Guardando…' : 'Sí, eliminar'}</BaseButton></div>
  </dialog>
}

export default function CropDetailPage() {
  const { cropId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const online = useOnlineStatus()
  const [detalle, setDetalle] = useState(null)
  const [pestana, setPestana] = useState('avances')
  const [estado, setEstado] = useState('cargando')
  const [intento, setIntento] = useState(0)
  const [confirmarEliminacion, setConfirmarEliminacion] = useState(false)
  const [errorEliminar, setErrorEliminar] = useState('')
  const [eliminando, setEliminando] = useState(false)
  const [errorLectura, setErrorLectura] = useState('')
  const revision = useSyncRefresh()

  useEffect(() => {
    const controller = new AbortController()
    setEstado('cargando')
    const userId = obtenerSesion()?.usuario?.id
    leerConCopia({
      solicitar: () => obtenerDetalleCultivo(cropId, { signal: controller.signal }),
      leerLocal: () => obtenerDetalleCultivoOffline(userId, cropId),
      soloLocal: !esIdServidor(cropId),
      signal: controller.signal,
      cachear: async (data) => {
        await cachearDetalleCultivo(userId, data).catch(() => {})
        const local = await obtenerDetalleCultivoOffline(userId, cropId).catch(() => null)
        if (!local) return data
        const avances = combinarPendientes(data.avances || [], local.avances)
        return { ...data, cultivo: local.cultivo.syncStatus !== 'sincronizado' ? local.cultivo : data.cultivo, avances, totales: { ...data.totales, avances: avances.length } }
      },
    }).then((data) => {
      if (controller.signal.aborted) return
      if (!esIdServidor(cropId) && esIdServidor(data.cultivo.id)) { void navigate(`/app/cultivos/${data.cultivo.id}`, { replace: true }); return }
      setDetalle(data)
      setEstado('listo')
    }).catch((error) => {
      if (controller.signal.aborted) return
      setErrorLectura(error.message)
      setEstado(error.status === 404 ? 'no-encontrado' : 'error')
    })
    return () => controller.abort()
  }, [cropId, intento, revision, navigate])

  if (estado === 'cargando') return <div className="page-shell"><p role="status">Cargando cultivo…</p></div>
  if (estado === 'no-encontrado') return <div className="page-shell stack"><AlertMessage title="Cultivo no encontrado" tone="warning">El cultivo no existe o no tienes acceso a él.</AlertMessage><BaseButton variant="secondary" onClick={() => navigate('/app/cultivos', { replace: true })}>Volver a Mis cultivos</BaseButton></div>
  if (estado === 'error') return <div className="page-shell stack"><AlertMessage title="No se pudo cargar el cultivo" tone="danger">{errorLectura || 'No hay una copia local disponible de este cultivo.'}</AlertMessage><div className="row"><BaseButton variant="secondary" onClick={() => navigate('/app/cultivos')}>Mis cultivos</BaseButton><BaseButton onClick={() => { setEstado('cargando'); setIntento((valor) => valor + 1) }}>Reintentar</BaseButton></div></div>

  const { cultivo, avances, fotografias, totales } = detalle
  const dias = cultivo.diasCultivo ?? diasDesdeSiembra(cultivo.fechaSiembra)
  const cultivoActivo = String(cultivo.estado || '').toLowerCase() === 'activo'
  const estadoVisual = cultivoActivo ? 'success' : 'neutral'

  return <div className="page-shell stack crop-detail">
    {location.state?.mensajeActividad && <AlertMessage title="Avance guardado" tone="info">{location.state.mensajeActividad}</AlertMessage>}
    {location.state?.mensajeFotos && <AlertMessage title="Fotografías guardadas" tone="info">{location.state.mensajeFotos}</AlertMessage>}
    <div className="crop-form-heading"><Link to="/app/cultivos" aria-label="Volver a mis cultivos">←</Link><div><span className="eyebrow">P07 · Detalle del cultivo</span><h1>Detalle del cultivo</h1></div></div>
    <BaseCard className="crop-detail__main">
      <CultivoPortada src={cultivo.portadaUrl} tipo={cultivo.tipo} detail />
      <div className="row row--between"><h2>{cultivo.nombre}</h2><StatusTag tone={estadoVisual}>{cultivo.estado}</StatusTag></div>
      <p className="crop-sync-label">{cultivo.estadoSincronizacion || 'Sincronizado'}{cultivo.actualizadoUtc ? ` · ${fechaCorta(cultivo.actualizadoUtc)}` : ''}</p>
      <dl className="crop-detail__facts">
        {[['Tipo', cultivo.tipo], ['Variedad', cultivo.variedad || '—'], ['Parcela', cultivo.parcela], ['Superficie', `${cultivo.superficieHa} ha`], ['Siembra', fechaCorta(cultivo.fechaSiembra)], ['Días de cultivo', `${dias} días`]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      {cultivo.observaciones && <div className="crop-observations"><strong>Observaciones</strong><p>{cultivo.observaciones}</p></div>}
      <div className="crop-detail__actions"><BaseButton to={`/app/cultivos/${cropId}/editar`} variant="secondary">✎ Editar</BaseButton><BaseButton variant="secondary" className="base-button--danger-outline" onClick={() => setConfirmarEliminacion(true)}>Eliminar</BaseButton>{cultivoActivo && <BaseButton to={`/app/cultivos/${cropId}/actividad`}>+ Registrar avance</BaseButton>}</div>
    </BaseCard>
    <div className="crop-tabs" role="tablist" aria-label="Información del cultivo">
      <button type="button" role="tab" aria-selected={pestana === 'avances'} onClick={() => setPestana('avances')}>Avances ({totales.avances})</button>
      <button type="button" role="tab" aria-selected={pestana === 'fotografias'} onClick={() => setPestana('fotografias')}>Fotografías ({totales.fotografias})</button>
    </div>
    {pestana === 'avances' && <section className="crop-timeline" aria-label="Historial de avances">
      {avances.length ? avances.map((avance) => {
        const fotos = Array.isArray(avance.fotos) ? avance.fotos.length : Number(avance.fotos) || 0
        return <BaseCard className="crop-timeline__item" key={avance.id}>
          <div className="row row--between"><StatusTag>{avance.tipo}</StatusTag><time dateTime={avance.fechaActividad}>{fechaCorta(avance.fechaActividad)}</time></div>
          <p>{avance.descripcion}</p>
          <div className="row row--between"><span className="muted">{fotos} {fotos === 1 ? 'foto' : 'fotos'}</span><BaseButton to={`/app/actividades/${avance.id}/fotos?cultivo=${encodeURIComponent(cropId)}`} variant="secondary" disabled={!esIdServidor(avance.id)}>{esIdServidor(avance.id) ? fotos ? 'Agregar más fotos' : 'Agregar fotos' : 'Sincroniza el avance para añadir fotos'}</BaseButton></div>
        </BaseCard>
      }) : <BaseCard className="crop-empty"><h2>Aún no hay avances</h2><p className="muted">Registra el primer avance para este cultivo.</p>{cultivoActivo && <BaseButton to={`/app/cultivos/${cropId}/actividad`}>+ Registrar avance</BaseButton>}</BaseCard>}
    </section>}
    {pestana === 'fotografias' && (fotografias.length ? <div className="crop-photo-grid">{fotografias.map((foto) => <figure key={foto.id}><img src={foto.url} alt={`Fotografía del cultivo ${cultivo.nombre}`} loading="lazy" /><figcaption>{fechaCorta(foto.fechaCaptura)}{foto.esPortada ? ' · Portada' : ''}</figcaption></figure>)}</div> : <BaseCard className="crop-empty"><h2>No hay fotografías disponibles</h2><p className="muted">Las fotografías requieren conexión. Abre un avance sincronizado para añadirlas.</p></BaseCard>)}
    {confirmarEliminacion && <DialogoEliminar cultivo={cultivo} totales={totales} online={online} error={errorEliminar} ocupado={eliminando} onCancelar={() => { if (!eliminando) setConfirmarEliminacion(false) }} onConfirmar={async () => {
      if (eliminando) return
      setEliminando(true)
      setErrorEliminar('')
      try {
      if (estado !== 'listo' || !coincideIdentidad(cultivo, cropId)) throw new Error('No se confirmó el cultivo de esta cuenta. Vuelve a cargar el detalle antes de eliminar.')
      if (!usarGuardadoLocal() && esIdServidor(cultivo.id) && (!cultivo.syncStatus || cultivo.syncStatus === 'sincronizado')) programarEliminacionCultivo(cultivo)
      else {
        const userId = obtenerSesion()?.usuario?.id
        const idLocal = cultivo.localId || cultivo.idLocal || crypto.randomUUID()
        await guardarCambioOffline(userId, STORE_NAMES.userCrops, {
          ...cultivo,
          id: String(cultivo.id),
          localId: idLocal,
          syncStatus: 'pendiente_eliminacion',
        }, { entityType: 'cultivo', operation: 'eliminar', idLocal, data: { id: esIdServidor(cultivo.id) ? Number(cultivo.id) : null } })
      }
      setConfirmarEliminacion(false)
      void navigate('/app/cultivos')
      } catch (error) { setErrorEliminar(error.message || 'No se pudo guardar la eliminación en el dispositivo.') }
      finally { setEliminando(false) }
    }} />}
  </div>
}
