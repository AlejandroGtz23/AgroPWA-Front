import { useCallback, useEffect, useRef, useState } from 'react'
import { editarParcela, listarParcelas, registrarParcela } from '../../api/parcelas'
import { validarParcela } from './reglasParcela'
import { obtenerSesion } from '../../auth/sesion'
import { STORE_NAMES } from '../../storage/agroDb'
import { guardarCambioOffline, listarParcelasOffline, cachearParcelas, combinarPendientes } from '../../storage/offlineData'
import { esIdServidor, permiteLecturaLocal, usarGuardadoLocal } from '../../api/conectividad'
import useSyncRefresh from '../../hooks/useSyncRefresh'
import useUnsavedChanges from '../../hooks/useUnsavedChanges'
import AlertMessage from '../ui/AlertMessage'
import BaseButton from '../ui/BaseButton'
import BaseCard from '../ui/BaseCard'
import BaseField from '../ui/BaseField'
import useFormValidation from '../../hooks/useFormValidation.js'
import { resumenErroresNoAsignados } from '../../validation/erroresApi.js'

const vacia = { nombre: '', superficieHa: '', ubicacionReferencia: '' }

export default function MisParcelas() {
  const [parcelas, setParcelas] = useState([])
  const [estado, setEstado] = useState('cargando')
  const [form, setForm] = useState(null)
  const [errors, setErrors] = useState({})
  const [mensaje, setMensaje] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [resultadoIncierto, setResultadoIncierto] = useState(false)
  const intentoId = useRef(null)
  const revision = useSyncRefresh()
  const validar = (valores) => {
    const errores = validarParcela(valores)
    if (valores.id && !parcelas.some((item) => String(item.id) === String(valores.id))) errores.contexto = 'La parcela no está disponible en esta cuenta. Vuelve a cargar la lista.'
    return errores
  }
  const feedback = useFormValidation(form || vacia, validar, setErrors)
  useUnsavedChanges(Boolean(form))

  const cargar = useCallback(async (signal) => {
    setEstado('cargando')
    try {
      const datos = await listarParcelas({ signal })
      if (signal?.aborted) return
      const userId = obtenerSesion()?.usuario?.id
      await cachearParcelas(userId, datos).catch(() => {})
      const locales = await listarParcelasOffline(userId).catch(() => [])
      if (signal?.aborted) return
      setParcelas(combinarPendientes(datos, locales))
      setEstado('listo')
    } catch (error) {
      if (!signal?.aborted) {
        if (!permiteLecturaLocal(error)) { setEstado('error'); setMensaje(error.message); return }
        try {
          const cached = await listarParcelasOffline(obtenerSesion()?.usuario?.id)
          if (signal?.aborted) return
          setParcelas(cached)
          setEstado(cached.length ? 'listo' : 'sin-copia')
        } catch { setEstado('error'); setMensaje('No se pudo leer el almacenamiento local. No se borraron tus registros.') }
      }
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    cargar(controller.signal)
    return () => controller.abort()
  }, [cargar, revision])

  function abrir(parcela) {
    feedback.reiniciar()
    intentoId.current = null
    setErrors({})
    setMensaje('')
    setResultadoIncierto(false)
    setForm(parcela ? { id: parcela.id, localId: parcela.localId, nombre: parcela.nombre, superficieHa: String(parcela.superficieHa), ubicacionReferencia: parcela.ubicacionReferencia || '' } : { ...vacia })
  }

  function cambiar(event) {
    const { name, value } = event.target
    setForm((actual) => ({ ...actual, [name]: value }))
    setErrors((actual) => ({ ...actual, [name]: undefined }))
    setMensaje('')
  }

  async function guardar(event) {
    event.preventDefault()
    if (!form) return
    const validacion = validar(form)
    setErrors(validacion)
    if (Object.keys(validacion).length || guardando || (resultadoIncierto && form.id)) return
    setGuardando(true)
    setMensaje('')
    const datos = { nombre: form.nombre.trim(), superficieHa: Number(form.superficieHa), ubicacionReferencia: form.ubicacionReferencia.trim() || null }
    async function guardarLocal(incierto = false) {
        const userId = obtenerSesion()?.usuario?.id
        const idLocal = form.localId || intentoId.current || crypto.randomUUID()
        intentoId.current = idLocal
        const record = {
          ...(parcelas.find((parcel) => String(parcel.id) === String(form.id)) || {}),
          ...datos,
          id: form.id ? String(form.id) : idLocal,
          localId: idLocal,
          idLocal,
           serverId: esIdServidor(form.id) ? form.id : null,
           numeroCultivos: parcelas.find((parcel) => String(parcel.id) === String(form.id))?.numeroCultivos || 0,
           syncStatus: incierto ? 'incierto' : 'pendiente',
        }
        await guardarCambioOffline(userId, STORE_NAMES.userParcels, record, {
          entityType: 'parcela',
          operation: form.id ? 'editar' : 'crear',
           idLocal,
           status: incierto ? 'incierto' : 'pendiente',
           data: form.id ? { ...datos, id: esIdServidor(form.id) ? Number(form.id) : null } : datos,
        })
        intentoId.current = null
        setForm(null)
        setMensaje(incierto ? 'Parcela conservada en el dispositivo con resultado en Agro incierto. Revisa Sincronización antes de crear otra.' : 'Parcela guardada en este dispositivo; pendiente de sincronización.')
        await cargar()
    }
    try {
      if (usarGuardadoLocal() || (form.id && !esIdServidor(form.id))) { await guardarLocal(resultadoIncierto); return }
      if (form.id) await editarParcela(form.id, datos)
      else {
        intentoId.current ||= crypto.randomUUID()
        await registrarParcela({ ...datos, idLocal: intentoId.current })
      }
      intentoId.current = null
      setForm(null)
      setMensaje('Parcela guardada correctamente.')
      await cargar()
    } catch (error) {
      if (permiteLecturaLocal(error) && (!form.id || error.noEnviada)) {
        try { await guardarLocal(!error.noEnviada) } catch (localError) { setMensaje(localError.message); setResultadoIncierto(!error.noEnviada) }
      } else if (error.status === 409) feedback.mostrarErrores({ nombre: 'Ya tienes una parcela con ese nombre.' })
      else if (error.status === 400 && Object.keys(error.errors || {}).length) {
        const mapped = {}
        for (const [key, value] of Object.entries(error.errors)) {
          const field = key.charAt(0).toLowerCase() + key.slice(1)
          if (field in vacia) mapped[field] = Array.isArray(value) ? value[0] : value
        }
        feedback.mostrarErrores(mapped)
        const noAsignados = resumenErroresNoAsignados(error.errors, Object.keys(vacia))
        if (noAsignados || !Object.keys(mapped).length) setMensaje(noAsignados || error.message)
      } else if (!form.id && (error.status === 0 || error.status >= 500)) {
        setResultadoIncierto(true)
        setMensaje('No se pudo confirmar si la parcela se guardó. Reintenta sin cambiar los datos o cancela y revisa la lista.')
      } else {
        if (form.id && (error.status === 0 || error.status >= 500) && !error.noEnviada) setResultadoIncierto(true)
        setMensaje(error.message || 'No fue posible guardar la parcela. Consulta la lista antes de repetir una edición no confirmada.')
      }
    } finally { setGuardando(false) }
  }

  const campo = (name, label, props = {}) => <BaseField id={`parcela-${name}`} name={name} label={label} value={form[name]} onChange={cambiar} error={errors[name]} disabled={resultadoIncierto || guardando} {...props} />

  return <BaseCard className="stack">
    <div className="row row--between"><h2>Mis parcelas</h2>{!form && <BaseButton onClick={() => abrir(null)}>+ Agregar parcela</BaseButton>}</div>
    {mensaje && <AlertMessage title={form ? 'Información' : 'Parcelas'} tone={form ? 'warning' : 'info'}>{mensaje}</AlertMessage>}
    {form && <form className="form-grid" onSubmit={guardar} {...feedback.formProps} noValidate>
      <h3>{form.id ? 'Editar parcela' : 'Nueva parcela'}</h3>
      {campo('nombre', 'Nombre *', { maxLength: 80, required: true })}
      {campo('superficieHa', 'Superficie en hectáreas *', { type: 'text', inputMode: 'decimal', required: true, placeholder: 'Ej. 1.5' })}
      {campo('ubicacionReferencia', 'Ubicación o referencia (opcional)', { maxLength: 150 })}
      {feedback.resumen && <AlertMessage title="Revisa los campos" tone="danger" data-validation-summary tabIndex={-1}>{feedback.resumen}</AlertMessage>}
      <div className="form-actions"><BaseButton variant="secondary" disabled={guardando} onClick={() => { setForm(null); setMensaje(''); setResultadoIncierto(false); cargar() }}>Cancelar y consultar lista</BaseButton><BaseButton type="submit" disabled={guardando || (resultadoIncierto && Boolean(form.id))}>{guardando ? 'Guardando…' : resultadoIncierto ? 'Reintentar con el mismo identificador' : 'Guardar parcela'}</BaseButton></div>
    </form>}
    {estado === 'cargando' && <p role="status">Cargando parcelas…</p>}
    {estado === 'error' && <BaseButton variant="secondary" onClick={() => cargar()}>Reintentar lectura de parcelas</BaseButton>}
    {estado === 'sin-copia' && <p className="muted">No hay copia de parcelas en este dispositivo. Conecta con Agro para cargarla.</p>}
    {estado === 'listo' && (parcelas.length ? <div className="stack">{parcelas.map((parcela) => <div className="row row--between" key={parcela.id}><div><strong>{parcela.nombre}</strong><p className="muted">{parcela.superficieHa} ha · {parcela.numeroCultivos} {parcela.numeroCultivos === 1 ? 'cultivo' : 'cultivos'}{parcela.ubicacionReferencia ? ` · ${parcela.ubicacionReferencia}` : ''}</p></div><BaseButton variant="secondary" onClick={() => abrir(parcela)}>Editar</BaseButton></div>)}</div> : <p className="muted">Aún no tienes parcelas registradas.</p>)}
  </BaseCard>
}
