import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { listarCultivos, listarTiposCultivo } from '../api/cultivos'
import AlertMessage from '../components/ui/AlertMessage'
import BaseButton from '../components/ui/BaseButton'
import BaseCard from '../components/ui/BaseCard'
import BaseField from '../components/ui/BaseField'
import StatusTag from '../components/ui/StatusTag'
import CultivoPortada from '../components/cultivos/CultivoPortada'
import { deshacerEliminacionCultivo, observarEliminaciones, observarResultadoEliminacion } from '../components/cultivos/gestorEliminacion'
import { diasDesdeSiembra } from '../components/cultivos/reglasCultivo'
import { obtenerSesion } from '../auth/sesion'
import { cachearCultivos, guardarCatalogoOffline, obtenerCatalogoOffline, combinarPendientes, tieneCambiosLocales } from '../storage/offlineData'
import { permiteLecturaLocal } from '../api/conectividad'
import useSyncRefresh from '../hooks/useSyncRefresh'
import { obtenerRegistrosUsuario, STORE_NAMES } from '../storage/agroDb'
import { validarFiltros } from '../validation/filtros.js'
import { errorTexto } from '../validation/reglas.js'

const pageSize = 20

export default function CropsPage() {
  const [buscar, setBuscar] = useState('')
  const [consulta, setConsulta] = useState('')
  const [estadoFiltro, setEstadoFiltro] = useState('')
  const [soloPendientes, setSoloPendientes] = useState(false)
  const [tipoFiltro, setTipoFiltro] = useState('')
  const [pagina, setPagina] = useState(1)
  const [tipos, setTipos] = useState([])
  const [resultado, setResultado] = useState({ elementos: [], total: 0 })
  const [estado, setEstado] = useState('cargando')
  const [eliminaciones, setEliminaciones] = useState([])
  const [mensajeAccion, setMensajeAccion] = useState(null)
  const [ahora, setAhora] = useState(Date.now())
  const [pendientesLocales, setPendientesLocales] = useState([])
  const [lecturaLocal, setLecturaLocal] = useState(false)
  const [errorLectura, setErrorLectura] = useState('')
  const revision = useSyncRefresh()
  const errorBusqueda = errorTexto(buscar, { maximo: 80 })

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (errorTexto(buscar, { maximo: 80 })) return
      setPagina(1)
      setConsulta(buscar.trim())
    }, 250)
    return () => window.clearTimeout(timer)
  }, [buscar])

  useEffect(() => {
    const controller = new AbortController()
    listarTiposCultivo({ signal: controller.signal }).then((catalog) => {
      setTipos(catalog)
      void guardarCatalogoOffline(obtenerSesion()?.usuario?.id, 'tipos-cultivo', catalog).catch(() => {})
    }).catch(async (error) => {
      if (!controller.signal.aborted && permiteLecturaLocal(error)) setTipos(await obtenerCatalogoOffline(obtenerSesion()?.usuario?.id, 'tipos-cultivo').catch(() => []) || [])
    })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!eliminaciones.length) return undefined
    const timer = window.setInterval(() => setAhora(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [eliminaciones.length])

  const cargar = useCallback(async (signal) => {
    const errores = validarFiltros({ buscar: consulta, estado: estadoFiltro, idTipoCultivo: tipoFiltro, pagina, soloPendientes }, tipos)
    if (Object.keys(errores).length) {
      setErrorLectura(Object.values(errores).join(' '))
      setEstado('error')
      return
    }
    setEstado('cargando')
    setErrorLectura('')
    try {
      const data = await listarCultivos({
        buscar: consulta,
        estado: estadoFiltro,
        idTipoCultivo: tipoFiltro,
        pagina,
        tamano: pageSize,
        signal,
      })
      if (signal?.aborted) return
      await cachearCultivos(obtenerSesion()?.usuario?.id, data.elementos || []).catch(() => {})
      const total = data.total || 0
      const ultimaPagina = Math.max(1, Math.ceil(total / pageSize))
      if (pagina > ultimaPagina) { setPagina(ultimaPagina); return }
      const localRecords = await obtenerRegistrosUsuario(STORE_NAMES.userCrops, obtenerSesion()?.usuario?.id).catch(() => [])
      if (signal?.aborted) return
      const elementos = combinarPendientes(data.elementos || [], localRecords).filter((crop) => {
        const match = !consulta || `${crop.nombre} ${crop.parcela}`.toLowerCase().includes(consulta.toLowerCase())
        return match && (!estadoFiltro || String(crop.estado).toLowerCase() === estadoFiltro) && (!tipoFiltro || String(crop.idTipoCultivo) === tipoFiltro)
      })
      setResultado({ elementos, total: Math.max(total, elementos.length) })
      setPendientesLocales(localRecords.filter(tieneCambiosLocales))
      setLecturaLocal(false)
      setEstado('listo')
    } catch (error) {
      if (!signal?.aborted) {
        if (!permiteLecturaLocal(error)) { setErrorLectura(error.message); setEstado('error'); return }
        const userId = obtenerSesion()?.usuario?.id
        let localCrops
        try { localCrops = await obtenerRegistrosUsuario(STORE_NAMES.userCrops, userId) } catch {
          setErrorLectura('No se pudo leer el almacenamiento local. No se borraron tus cambios.')
          setEstado('error')
          return
        }
        if (signal?.aborted) return
        if (localCrops.length) {
          const pending = localCrops.filter(tieneCambiosLocales)
          setPendientesLocales(pending)
          const elementos = localCrops.filter((crop) => {
            if (crop.syncStatus === 'pendiente_eliminacion') return false
            const match = !consulta || `${crop.nombre} ${crop.parcela}`.toLowerCase().includes(consulta.toLowerCase())
            const statusMatch = !estadoFiltro || String(crop.estado).toLowerCase() === estadoFiltro.toLowerCase()
            const typeMatch = !tipoFiltro || String(crop.idTipoCultivo) === String(tipoFiltro)
            return match && statusMatch && typeMatch
          })
          setResultado({ elementos: elementos.slice((pagina - 1) * pageSize, pagina * pageSize), total: elementos.length })
          setLecturaLocal(true)
          setEstado('listo')
        } else { setErrorLectura('No hay copia de cultivos en este dispositivo. Conecta con Agro para cargarla.'); setEstado('error') }
      }
    }
  }, [consulta, estadoFiltro, tipoFiltro, pagina, soloPendientes, tipos])

  useEffect(() => observarEliminaciones(setEliminaciones), [])

  useEffect(() => observarResultadoEliminacion((resultadoEliminacion) => {
    if (resultadoEliminacion.ok) {
      setMensajeAccion(resultadoEliminacion.mensaje || null)
      cargar()
    } else {
      setMensajeAccion(resultadoEliminacion.error?.status === 0 || resultadoEliminacion.error?.status >= 500 ? 'No pudimos confirmar la eliminación. Consulta el cultivo antes de repetirla.' : resultadoEliminacion.error?.message || 'No se completó la eliminación.')
      cargar()
    }
  }), [cargar])

  useEffect(() => {
    const controller = new AbortController()
    cargar(controller.signal)
    return () => controller.abort()
  }, [cargar, revision])

  function cambiarFiltro(callback, valor) {
    setPagina(1)
    callback(valor)
  }

  const idsPendientes = new Set(eliminaciones.map((item) => item.id))
  const eliminacionesEnPagina = eliminaciones.filter((item) => resultado.elementos.some((crop) => String(crop.id) === item.id)).length
  const sourceElements = soloPendientes
    ? pendientesLocales.filter((crop) => crop.syncStatus !== 'pendiente_eliminacion')
    : resultado.elementos
  const totalVisible = soloPendientes ? sourceElements.length : Math.max(0, resultado.total - eliminacionesEnPagina)
  const paginaElements = soloPendientes ? sourceElements.slice((pagina - 1) * pageSize, pagina * pageSize) : sourceElements
  const elementosVisibles = paginaElements.filter((crop) => !idsPendientes.has(String(crop.id)))
  const inicio = totalVisible ? (pagina - 1) * pageSize + 1 : 0
  const fin = Math.min(pagina * pageSize, totalVisible)

  return <div className="page-shell stack">
    <div className="page-heading"><span className="eyebrow">P05 · Mis cultivos</span><h1>Mis cultivos</h1><p>{estado === 'listo' ? `${totalVisible} ${totalVisible === 1 ? 'cultivo registrado' : 'cultivos registrados'}` : 'Consulta y busca tus registros.'}</p></div>
    <div className="crop-toolbar">
      <BaseField id="buscar-cultivo" label="Buscar por cultivo o parcela" placeholder="Ej. Maíz o Parcela Norte" value={buscar} error={errorBusqueda} maxLength={80} onChange={(event) => setBuscar(event.target.value)} />
      <BaseField id="filtrar-tipo" label="Tipo de cultivo" as="select" value={tipoFiltro} onChange={(event) => cambiarFiltro(setTipoFiltro, event.target.value)}>
        <option value="">Todos los tipos</option>{tipos.map((tipo) => <option value={tipo.id} key={tipo.id}>{tipo.nombre}</option>)}
      </BaseField>
      <BaseButton variant="secondary" onClick={() => { cambiarFiltro(setEstadoFiltro, ''); setSoloPendientes(false) }}>Quitar filtros</BaseButton>
    </div>
    <div className="crop-filter-row" aria-label="Filtrar por estado">
      {[[ '', 'Todos' ], ['activo', 'Activos'], ['finalizado', 'Finalizados'], ['perdido', 'Perdidos']].map(([value, label]) => <button className={`crop-filter${estadoFiltro === value ? ' is-selected' : ''}`} type="button" key={value || 'todos'} aria-pressed={estadoFiltro === value} onClick={() => cambiarFiltro(setEstadoFiltro, value)}>{label}</button>)}
      <button className={`crop-filter${soloPendientes ? ' is-selected' : ''}`} type="button" aria-pressed={soloPendientes} onClick={() => { setSoloPendientes((current) => !current); setPagina(1) }}>Pendientes ({pendientesLocales.filter((crop) => crop.syncStatus !== 'pendiente_eliminacion').length})</button>
    </div>
    {eliminaciones.map((item) => <AlertMessage key={item.id} title={item.estado === 'eliminando' ? 'Eliminando cultivo…' : 'Cultivo eliminado'} tone="warning">
      <span>{item.estado === 'eliminando' ? `${item.nombre}: enviando la eliminación al servidor.` : `${item.nombre}: puedes deshacer durante ${Math.max(1, Math.ceil((item.venceEn - ahora) / 1000))} segundos.`}</span>
      {item.estado === 'deshacible' && <BaseButton variant="secondary" onClick={() => deshacerEliminacionCultivo(item.id)}>Deshacer</BaseButton>}
    </AlertMessage>)}
    {mensajeAccion && <AlertMessage title="Resultado de la eliminación" tone="warning">{mensajeAccion}</AlertMessage>}
    {estado === 'cargando' && <p role="status">Cargando cultivos…</p>}
    {estado === 'error' && <AlertMessage title="No se pudieron cargar tus cultivos" tone="danger">{errorLectura} <BaseButton variant="secondary" onClick={() => cargar()}>Reintentar</BaseButton></AlertMessage>}
    {lecturaLocal && <p className="muted">Mostrando las copias disponibles en este dispositivo; la lista puede ser parcial.</p>}
     {estado === 'listo' && totalVisible === 0 && <BaseCard className="crop-empty"><h2>{soloPendientes ? 'No hay cambios pendientes' : eliminaciones.length ? 'Cultivo eliminado' : consulta || estadoFiltro || tipoFiltro ? 'No encontramos resultados' : 'Aún no tienes cultivos'}</h2><p className="muted">{soloPendientes ? 'Los cultivos que guardes sin conexión aparecerán aquí.' : eliminaciones.length ? 'La lista se actualizará al terminar la operación.' : consulta || estadoFiltro || tipoFiltro ? 'Prueba con otra búsqueda o quita los filtros.' : 'Registra tu primer cultivo para comenzar a llevar el seguimiento.'}</p>{!soloPendientes && !eliminaciones.length && !consulta && !estadoFiltro && !tipoFiltro && <BaseButton to="/app/cultivos/nuevo">Registrar mi primer cultivo</BaseButton>}</BaseCard>}
    {estado === 'listo' && elementosVisibles.length > 0 && <>
      <div className="crop-grid">{elementosVisibles.map((crop) => <Link className="crop-link" to={`/app/cultivos/${crop.id}`} key={crop.id}>
        <BaseCard className="crop-card">
          <CultivoPortada src={crop.portadaUrl} tipo={crop.tipo} compact />
          <div className="crop-card__body">
            <div className="row row--between"><h2>{crop.nombre}</h2><StatusTag tone={crop.estado === 'Activo' ? 'success' : 'neutral'}>{crop.estado}</StatusTag></div>
            <p className="muted">{crop.tipo} · {crop.parcela}</p>
            <div className="row row--between crop-card__meta"><span>{crop.estado === 'Finalizado' ? `Cosechado ${crop.fechaCosecha || '—'}` : `Siembra: ${crop.fechaSiembra}`}</span><strong>{crop.estado === 'Finalizado' ? '' : `${crop.diasCultivo ?? diasDesdeSiembra(crop.fechaSiembra)} días`}</strong></div>
            <div className="crop-card__footer"><span>{crop.estadoSincronizacion || 'Sincronizado'}</span><span>Ver detalle →</span></div>
          </div>
        </BaseCard>
      </Link>)}</div>
      <div className="crop-pagination"><span>Mostrando {inicio}–{fin} de {totalVisible} cultivos</span><div className="row"><BaseButton variant="secondary" aria-label="Página anterior" disabled={pagina === 1} onClick={() => setPagina((p) => p - 1)}>‹</BaseButton><span aria-current="page">{pagina}</span><BaseButton variant="secondary" aria-label="Página siguiente" disabled={fin >= totalVisible} onClick={() => setPagina((p) => p + 1)}>›</BaseButton></div></div>
    </>}
    {estado === 'listo' && <Link className="crop-add" to="/app/cultivos/nuevo" aria-label="Registrar cultivo">+</Link>}
  </div>
}
