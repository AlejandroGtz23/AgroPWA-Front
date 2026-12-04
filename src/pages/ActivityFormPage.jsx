import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { listarTiposActividad, registrarAvance } from '../api/actividades'
import { listarCultivos, obtenerDetalleCultivo } from '../api/cultivos'
import AlertMessage from '../components/ui/AlertMessage'
import BaseButton from '../components/ui/BaseButton'
import BaseCard from '../components/ui/BaseCard'
import BaseField from '../components/ui/BaseField'
import { esTipoActividad, validarActividad } from '../components/cultivos/reglasActividad'
import { calcularTotalPaginas, TAMANO_PAGINA_CULTIVOS } from '../components/cultivos/paginacion'
import { fechaActualMexico } from '../components/cultivos/reglasCultivo'
import { obtenerSesion } from '../auth/sesion'
import { STORE_NAMES } from '../storage/agroDb'
import { cachearDetalleCultivo, guardarCambioOffline, obtenerCatalogoOffline, obtenerDetalleCultivoOffline, guardarCatalogoOffline } from '../storage/offlineData'
import { esIdServidor, permiteLecturaLocal, usarGuardadoLocal } from '../api/conectividad'
import { leerConCopia } from '../storage/lecturaLocal'
import { obtenerRegistrosUsuario } from '../storage/agroDb'
import useFormValidation from '../hooks/useFormValidation.js'
import { resumenErroresNoAsignados } from '../validation/erroresApi.js'

const formularioInicial = (fecha) => ({
  idTipoActividad: '',
  fecha,
  descripcion: '',
  duracionMin: '',
  metodoRiego: '',
  producto: '',
  cantidad: '',
  unidad: '',
})

const estaActivo = (item) => String(item?.estado || '').toLowerCase() === 'activo'

function normalizarErroresApi(errores) {
  const campos = {
    idtipoactividad: 'idTipoActividad',
    fechaactividad: 'fecha',
    fecha: 'fecha',
    descripcion: 'descripcion',
    duracionmin: 'duracionMin',
    metodoriego: 'metodoRiego',
    producto: 'producto',
    cantidad: 'cantidad',
    unidad: 'unidad',
  }
  return Object.fromEntries(Object.entries(errores || {}).flatMap(([nombre, valor]) => {
    const campo = campos[nombre.toLowerCase()]
    return campo ? [[campo, Array.isArray(valor) ? valor[0] : valor]] : []
  }))
}

export default function ActivityFormPage() {
  const { cropId } = useParams()
  const navigate = useNavigate()
  const hoy = fechaActualMexico()
  const [form, setForm] = useState(() => formularioInicial(hoy))
  const [tipos, setTipos] = useState([])
  const [cultivos, setCultivos] = useState([])
  const [totalCultivos, setTotalCultivos] = useState(0)
  const [paginaCultivos, setPaginaCultivos] = useState(1)
  const [estadoListaCultivos, setEstadoListaCultivos] = useState('cargando')
  const [reintentoListaCultivos, setReintentoListaCultivos] = useState(0)
  const [cultivo, setCultivo] = useState(null)
  const [estado, setEstado] = useState('cargando')
  const [errores, setErrores] = useState({})
  const [mensaje, setMensaje] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [idLocal, setIdLocal] = useState(null)
  const [resultadoIncierto, setResultadoIncierto] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    setEstado('cargando')
    Promise.all([
      leerConCopia({
        solicitar: () => listarTiposActividad({ signal: controller.signal }),
        leerLocal: () => obtenerCatalogoOffline(obtenerSesion()?.usuario?.id, 'tipos-actividad'),
        cachear: async (lista) => { await guardarCatalogoOffline(obtenerSesion()?.usuario?.id, 'tipos-actividad', lista).catch(() => {}); return lista },
        signal: controller.signal,
      }),
      leerConCopia({
        solicitar: () => obtenerDetalleCultivo(cropId, { signal: controller.signal }),
        leerLocal: () => obtenerDetalleCultivoOffline(obtenerSesion()?.usuario?.id, cropId),
        soloLocal: !esIdServidor(cropId),
        cachear: async (detalle) => {
          await cachearDetalleCultivo(obtenerSesion()?.usuario?.id, detalle).catch(() => {})
          const local = await obtenerDetalleCultivoOffline(obtenerSesion()?.usuario?.id, cropId).catch(() => null)
          return local?.cultivo.syncStatus !== 'sincronizado' && local ? local : detalle
        },
        signal: controller.signal,
      }),
    ]).then(([listaTipos, detalle]) => {
      if (controller.signal.aborted) return
      const cultivoActual = detalle.cultivo
      setTipos(Array.isArray(listaTipos) ? listaTipos : [])
      setCultivo(cultivoActual)
      setEstado(estaActivo(cultivoActual) ? 'listo' : 'inactivo')
    }).catch((error) => {
      if (!controller.signal.aborted) {
        setMensaje(error.message || 'No se pudo leer el cultivo y sus tipos de actividad.')
        setEstado('error')
      }
    })
    return () => controller.abort()
  }, [cropId])

  useEffect(() => {
    const controller = new AbortController()
    setEstadoListaCultivos('cargando')
    setCultivos([])
    listarCultivos({
      estado: 'activo',
      pagina: paginaCultivos,
      tamano: TAMANO_PAGINA_CULTIVOS,
      signal: controller.signal,
    }).then((respuesta) => {
      if (controller.signal.aborted) return
      const elementos = Array.isArray(respuesta.elementos) ? respuesta.elementos : []
      const totalInformado = respuesta.total
      const total = totalInformado !== undefined && totalInformado !== null && Number.isFinite(Number(totalInformado))
        ? Number(totalInformado)
        : elementos.length
      const ultimaPagina = calcularTotalPaginas(total, TAMANO_PAGINA_CULTIVOS)
      if (paginaCultivos > ultimaPagina) {
        setPaginaCultivos(ultimaPagina)
        return
      }
      setCultivos(elementos)
      setTotalCultivos(total)
      setEstadoListaCultivos('listo')
    }).catch(async (error) => {
      if (controller.signal.aborted) return
      if (permiteLecturaLocal(error)) {
        try {
          const locales = (await obtenerRegistrosUsuario(STORE_NAMES.userCrops, obtenerSesion()?.usuario?.id)).filter(estaActivo)
          if (controller.signal.aborted) return
          setCultivos(locales)
          setTotalCultivos(locales.length)
          setEstadoListaCultivos('local')
          return
        } catch { /* The current crop remains available independently. */ }
      }
      if (!controller.signal.aborted) setEstadoListaCultivos('error')
    })
    return () => controller.abort()
  }, [paginaCultivos, reintentoListaCultivos])

  const tipoSeleccionado = useMemo(
    () => tipos.find((tipo) => String(tipo.id) === form.idTipoActividad),
    [tipos, form.idTipoActividad],
  )
  const esRiego = esTipoActividad(tipoSeleccionado?.nombre, 'riego')
  const esFertilizacion = esTipoActividad(tipoSeleccionado?.nombre, 'fertilizacion')
  const totalPaginasCultivos = calcularTotalPaginas(totalCultivos, TAMANO_PAGINA_CULTIVOS)
  const cultivosVisibles = cultivo && !cultivos.some((item) => String(item.id) === String(cultivo.id))
    ? [cultivo, ...cultivos]
    : cultivos
  const validar = (valores) => validarActividad(valores, cultivo, fechaActualMexico(), { tipos: estado === 'listo' ? tipos : null, estado, cropId })
  const feedback = useFormValidation(form, validar, setErrores)

  function cambiar(event) {
    const { name, value } = event.target
    setForm((actual) => ({ ...actual, [name]: value }))
    setErrores((actual) => {
      const siguientes = { ...actual, [name]: undefined }
      if (name === 'idTipoActividad') {
        for (const campo of ['duracionMin', 'metodoRiego', 'producto', 'cantidad', 'unidad']) delete siguientes[campo]
      }
      return siguientes
    })
    setMensaje('')
  }

  async function guardar(event) {
    event.preventDefault()
    const validacion = validar(form)
    setErrores(validacion)
    setMensaje('')
    if (Object.keys(validacion).length || guardando) return

    setGuardando(true)
    const identificadorLocal = idLocal || crypto.randomUUID()
    setIdLocal(identificadorLocal)
    const fechaActividad = new Date(`${form.fecha}T12:00:00`).toISOString()
    const payload = {
      idLocal: identificadorLocal,
      idTipoActividad: Number(form.idTipoActividad),
      fechaActividad,
      descripcion: form.descripcion.trim(),
      duracionMin: esRiego ? Number(form.duracionMin) : null,
      metodoRiego: esRiego ? form.metodoRiego.trim() : null,
      producto: esFertilizacion ? form.producto.trim() : null,
      cantidad: esFertilizacion ? Number(form.cantidad) : null,
      unidad: esFertilizacion ? form.unidad.trim() : null,
    }

    async function guardarLocal(incierto = false) {
        const userId = obtenerSesion()?.usuario?.id
        const record = {
          id: identificadorLocal,
          idLocal: identificadorLocal,
          localId: identificadorLocal,
          cultivoId: String(cultivo.id),
          idLocalCultivo: cultivo.localId || cultivo.idLocal || null,
          idTipoActividad: payload.idTipoActividad,
          tipo: tipoSeleccionado?.nombre || '',
          fechaActividad,
          descripcion: payload.descripcion,
          duracionMin: payload.duracionMin,
          metodoRiego: payload.metodoRiego,
          producto: payload.producto,
          cantidad: payload.cantidad,
          unidad: payload.unidad,
          fotos: 0,
           syncStatus: incierto ? 'incierto' : 'pendiente',
        }
        await guardarCambioOffline(userId, STORE_NAMES.userActivities, record, {
           entityType: 'avance',
           operation: 'crear',
           idLocal: identificadorLocal,
           status: incierto ? 'incierto' : 'pendiente',
          data: {
            ...payload,
            idCultivo: esIdServidor(cultivo.id) ? Number(cultivo.id) : null,
            idLocalCultivo: record.idLocalCultivo,
          },
        })
        void navigate(`/app/cultivos/${cropId}`, { replace: true, state: { mensajeActividad: incierto ? 'Avance conservado en el dispositivo con resultado en Agro incierto. Revísalo en Sincronización; no crees otro registro.' : 'Avance guardado en este dispositivo; pendiente de sincronización.' } })
    }
    try {
      if (usarGuardadoLocal() || !esIdServidor(cropId)) { await guardarLocal(resultadoIncierto); return }
      await registrarAvance(cropId, payload)
      void cachearDetalleCultivo(obtenerSesion()?.usuario?.id, { cultivo, avances: [] }).catch(() => {})
      void navigate(`/app/cultivos/${cropId}`, { replace: true, state: { mensajeActividad: 'Avance guardado correctamente.' } })
    } catch (error) {
      if (permiteLecturaLocal(error)) {
        try { await guardarLocal(!error.noEnviada); return } catch (localError) {
          setResultadoIncierto(!error.noEnviada)
          setMensaje(`${localError.message || 'No se pudo guardar en el dispositivo.'} Conserva esta pantalla. ${error.noEnviada ? 'Libera espacio y reintenta.' : 'El resultado en Agro es incierto; un reintento conservará el mismo identificador y los mismos datos.'}`)
          return
        }
      }
      const erroresApi = normalizarErroresApi(error.errors)
      if ((error.status === 0 || error.status >= 500) && !error.noEnviada) setResultadoIncierto(true)
      feedback.mostrarErrores(erroresApi)
      setMensaje(error.status === 409
        ? 'Solo se pueden registrar avances en cultivos activos.'
         : Object.keys(erroresApi).length
           ? resumenErroresNoAsignados(error.errors, ['idTipoActividad', 'fechaActividad', 'fecha', 'descripcion', 'duracionMin', 'metodoRiego', 'producto', 'cantidad', 'unidad'])
          : error.status === 0
            ? 'No se pudo confirmar el guardado. Se conservaron los datos; verifica tu conexión antes de reintentar.'
            : error.message || 'No fue posible guardar el avance.')
    } finally {
      setGuardando(false)
    }
  }

  if (estado === 'cargando') return <div className="page-shell"><p role="status">Cargando cultivo y tipos de actividad…</p></div>

  return <div className="page-shell stack">
    <div className="crop-form-heading"><Link to={`/app/cultivos/${cropId}`} aria-label="Volver al detalle del cultivo">←</Link><div><span className="eyebrow">P09 · Registrar avance</span><h1>Registrar actividad</h1></div></div>
    {mensaje && <AlertMessage title={estado === 'error' ? 'No se pudo preparar el formulario' : 'Revisa el guardado del avance'} tone="warning">{mensaje}</AlertMessage>}
    {estado === 'inactivo' && <AlertMessage title="Cultivo no activo" tone="warning">Solo se pueden registrar avances en cultivos activos.</AlertMessage>}
    <BaseCard>
      <form className="form-grid activity-form" onSubmit={guardar} {...feedback.formProps} noValidate>
        <fieldset className="form-grid form-fields" disabled={guardando || resultadoIncierto}>
        <p className="muted">Los campos con * son obligatorios.</p>
        <div className="activity-crop-picker">
          <BaseField
            id="actividad-cultivo"
            label="Cultivo *"
            as="select"
            value={cropId}
            onChange={(event) => navigate(`/app/cultivos/${event.target.value}/actividad`)}
            disabled={estado !== 'listo' || guardando}
            required
          >
            <option value="">Seleccionar cultivo</option>
            {cultivosVisibles.filter(estaActivo).map((item) => (
              <option value={item.id} key={item.id}>{item.nombre} · {item.parcela}</option>
            ))}
          </BaseField>
          {estadoListaCultivos === 'cargando' && <p className="activity-crop-picker__status" role="status">Cargando cultivos activos…</p>}
          {estadoListaCultivos === 'error' && (
            <div className="activity-crop-picker__status">
              <span>Puedes continuar con el cultivo actual. La lista adicional no está disponible.</span>
              <BaseButton variant="secondary" type="button" onClick={() => setReintentoListaCultivos((valor) => valor + 1)}>Reintentar</BaseButton>
            </div>
          )}
          {estadoListaCultivos === 'listo' && totalCultivos > TAMANO_PAGINA_CULTIVOS && (
            <div className="activity-crop-picker__pagination" aria-label="Paginación de cultivos activos">
              <span aria-live="polite">Página {paginaCultivos} de {totalPaginasCultivos} · {totalCultivos} cultivos activos</span>
              <div className="row">
                <BaseButton variant="secondary" type="button" aria-label="Cultivos anteriores" disabled={paginaCultivos <= 1 || guardando} onClick={() => setPaginaCultivos((pagina) => Math.max(1, pagina - 1))}>Anterior</BaseButton>
                <BaseButton variant="secondary" type="button" aria-label="Más cultivos" disabled={paginaCultivos >= totalPaginasCultivos || guardando} onClick={() => setPaginaCultivos((pagina) => Math.min(totalPaginasCultivos, pagina + 1))}>Siguiente</BaseButton>
              </div>
            </div>
          )}
          {estadoListaCultivos === 'listo' && totalCultivos <= TAMANO_PAGINA_CULTIVOS && (
            <p className="activity-crop-picker__status">{totalCultivos} {totalCultivos === 1 ? 'cultivo activo' : 'cultivos activos'}</p>
          )}
        </div>
        <BaseField id="actividad-tipo" name="idTipoActividad" label="Tipo de actividad *" as="select" value={form.idTipoActividad} onChange={cambiar} error={errores.idTipoActividad} required disabled={estado !== 'listo' || guardando}>
          <option value="">Seleccionar tipo</option>
          {tipos.map((tipo) => <option value={tipo.id} key={tipo.id}>{tipo.nombre}</option>)}
        </BaseField>
        <BaseField id="actividad-fecha" name="fecha" label="Fecha *" type="date" value={form.fecha} onChange={cambiar} error={errores.fecha} min={cultivo?.fechaSiembra?.slice(0, 10)} max={hoy} required disabled={estado !== 'listo' || guardando} />
        <BaseField id="actividad-descripcion" name="descripcion" label="Descripción *" as="textarea" placeholder="Describe la actividad" value={form.descripcion} onChange={cambiar} error={errores.descripcion} maxLength={1000} required disabled={estado !== 'listo' || guardando} />
        {esRiego && <>
          <BaseField id="actividad-duracion" name="duracionMin" label="Duración del riego (minutos) *" type="number" min="1" step="1" value={form.duracionMin} onChange={cambiar} error={errores.duracionMin} required disabled={guardando} />
          <BaseField id="actividad-metodo" name="metodoRiego" label="Método de riego *" placeholder="Ej. Goteo" value={form.metodoRiego} onChange={cambiar} error={errores.metodoRiego} required disabled={guardando} />
        </>}
        {esFertilizacion && <>
          <BaseField id="actividad-producto" name="producto" label="Producto *" value={form.producto} onChange={cambiar} error={errores.producto} required disabled={guardando} />
          <div className="activity-form__columns">
            <BaseField id="actividad-cantidad" name="cantidad" label="Cantidad *" type="number" min="0" step="any" value={form.cantidad} onChange={cambiar} error={errores.cantidad} required disabled={guardando} />
            <BaseField id="actividad-unidad" name="unidad" label="Unidad *" placeholder="Ej. kg" value={form.unidad} onChange={cambiar} error={errores.unidad} required disabled={guardando} />
          </div>
        </>}
         </fieldset>
         {feedback.resumen && <AlertMessage title="Revisa los campos" tone="danger" data-validation-summary tabIndex={-1}>{feedback.resumen}</AlertMessage>}
        {estado === 'error' && <BaseButton variant="secondary" type="button" onClick={() => window.location.reload()}>Volver a intentar</BaseButton>}
        <div className="form-actions">
          <BaseButton variant="secondary" type="button" disabled={guardando} onClick={() => navigate(`/app/cultivos/${cropId}`)}>Cancelar</BaseButton>
          <BaseButton type="submit" disabled={estado !== 'listo' || guardando}>{guardando ? 'Guardando…' : resultadoIncierto ? 'Reintentar el mismo avance' : 'Guardar avance'}</BaseButton>
        </div>
      </form>
    </BaseCard>
  </div>
}
