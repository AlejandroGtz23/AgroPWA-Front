import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import BaseCard from '../components/ui/BaseCard'
import BaseButton from '../components/ui/BaseButton'
import BaseField from '../components/ui/BaseField'
import MisParcelas from '../components/parcelas/MisParcelas'
import AlertMessage from '../components/ui/AlertMessage'
import { actualizarContrasena, actualizarPerfil, obtenerPerfil } from '../api/perfil'
import { actualizarIdentidadPerfil } from '../auth/sesion'
import { coincidePerfil, datosPerfil, erroresPerfilApi, normalizarPerfil, validarPerfil } from '../components/perfil/reglasPerfil'
import useConnectivity from '../hooks/useConnectivity'
import useUnsavedChanges from '../hooks/useUnsavedChanges'
import useFormValidation from '../hooks/useFormValidation.js'
import { erroresContrasenas, soloErrores } from '../validation/reglas.js'
import { resumenErroresNoAsignados } from '../validation/erroresApi.js'

function validarSeguridad(valores) {
  const claves = erroresContrasenas(valores.nueva, valores.confirmar)
  return soloErrores({ actual: typeof valores.actual !== 'string' || !valores.actual ? 'Escribe tu contraseña actual.' : '', nueva: claves.contrasena, confirmar: claves.confirmacion })
}

function enfocarError(form, errores) {
  const nombre = Object.keys(errores).find((campo) => errores[campo])
  form.elements.namedItem(nombre)?.focus()
}

function DatosPersonales() {
  const { online } = useConnectivity()
  const [perfil, setPerfil] = useState(null)
  const [formulario, setFormulario] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [errorCarga, setErrorCarga] = useState('')
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [errores, setErrores] = useState({})
  const [incierto, setIncierto] = useState(null)
  const [guardadoConfirmado, setGuardadoConfirmado] = useState(false)
  const [recargar, setRecargar] = useState(false)
  const [intento, setIntento] = useState(0)
  const resumen = useRef(null)
  const activo = useRef(true)
  const feedback = useFormValidation(formulario || {}, validarPerfil, setErrores)
  useUnsavedChanges(Boolean(formulario && perfil && JSON.stringify(datosPerfil(formulario)) !== JSON.stringify(datosPerfil(perfil))))

  useEffect(() => {
    activo.current = true
    const controller = new AbortController()
    setCargando(true)
    obtenerPerfil({ signal: controller.signal }).then((datos) => {
      if (controller.signal.aborted) return
      const siguiente = normalizarPerfil(datos)
      setPerfil(siguiente)
      setFormulario(siguiente)
      actualizarIdentidadPerfil(siguiente)
      setErrorCarga('')
    }).catch((fallo) => { if (!controller.signal.aborted) setErrorCarga(fallo.message) })
      .finally(() => { if (!controller.signal.aborted) setCargando(false) })
    return () => { activo.current = false; controller.abort() }
  }, [intento])

  useEffect(() => { if (error && !Object.values(errores).some(Boolean)) resumen.current?.focus() }, [error, errores])

  async function comprobarGuardado(esperado, confirmado) {
    try {
      const actualizado = normalizarPerfil(await obtenerPerfil())
      if (!activo.current) return
      setPerfil(actualizado)
      actualizarIdentidadPerfil(actualizado)
      if (coincidePerfil(actualizado, esperado)) {
        setFormulario(actualizado)
        setIncierto(null)
        setRecargar(false)
        setMensaje('Perfil actualizado y verificado con Agro.')
      } else {
        setError(confirmado ? 'Agro confirmó el guardado, pero la lectura no coincide con los cambios enviados. Conservamos tus entradas; vuelve a consultar antes de guardar otra vez.' : 'La lectura de Agro no confirma los cambios. Conservamos tus entradas; consulta con soporte antes de reenviarlos.')
        setIncierto(esperado)
      }
    } catch {
      if (!activo.current) return
      setMensaje(confirmado ? 'Guardado confirmado; no pudimos actualizar la vista.' : '')
      setError(confirmado ? '' : 'El resultado del guardado sigue sin confirmar. No lo vuelvas a enviar todavía.')
      setRecargar(true)
      setIncierto(esperado)
    }
  }

  async function guardar(event) {
    event.preventDefault()
    if (guardando) return
    const validacion = validarPerfil(formulario)
    setErrores(validacion)
    setError('')
    setMensaje('')
    if (Object.keys(validacion).length) {
      setError('Revisa los campos señalados antes de guardar.')
      enfocarError(event.currentTarget, validacion)
      return
    }
    if (!online) { setError('El perfil requiere conexión con Agro. Tus entradas se conservan en esta pantalla; no se guardarán offline.'); return }
    const datos = datosPerfil(formulario)
    setGuardando(true)
    try {
      if (incierto) { await comprobarGuardado(incierto, guardadoConfirmado); return }
      setGuardadoConfirmado(false)
      await actualizarPerfil(datos)
      setGuardadoConfirmado(true)
      if (activo.current) await comprobarGuardado(datos, true)
    } catch (fallo) {
      if (!activo.current) return
      feedback.mostrarErrores(erroresPerfilApi(fallo.errors))
      if ((fallo.status === 0 || fallo.status >= 500) && !fallo.noEnviada) {
        setIncierto(datos)
        setError('No pudimos confirmar el guardado. Conservamos tus entradas; consulta el perfil antes de repetir la escritura.')
      } else setError(resumenErroresNoAsignados(fallo.errors, ['nombre', 'apellidoPaterno', 'apellidoMaterno', 'telefono', 'comunidadMunicipio']) || fallo.message || 'No se pudo actualizar el perfil. Conservamos tus entradas.')
    } finally { if (activo.current) setGuardando(false) }
  }

  if (cargando) return <BaseCard className="stack" role="status"><span className="brand">AGRO</span>Cargando tu perfil…</BaseCard>
  if (errorCarga || !formulario) return <BaseCard className="stack"><AlertMessage title="No pudimos cargar tu perfil" tone="danger">{errorCarga}</AlertMessage><BaseButton variant="secondary" onClick={() => setIntento((valor) => valor + 1)}>Volver a cargar</BaseButton></BaseCard>
  const nombre = [perfil.nombre, perfil.apellidoPaterno, perfil.apellidoMaterno].filter(Boolean).join(' ')
  const campo = (name, label, props = {}) => <BaseField id={`perfil-${name}`} name={name} label={label} value={formulario[name]} onChange={(event) => { setFormulario((actual) => ({ ...actual, [name]: event.target.value })); setErrores((actual) => ({ ...actual, [name]: '' })); setError(''); setMensaje('') }} error={errores[name]} disabled={guardando || Boolean(incierto)} {...props} />
  return <BaseCard className="profile-card">
    <div className="profile-card__intro"><span className="profile-avatar" aria-hidden="true">{nombre.slice(0, 1).toUpperCase()}</span><div><h2>{nombre}</h2><p className="muted">{perfil.correo}</p></div></div>
    <form className="form-grid" onSubmit={guardar} {...feedback.formProps} noValidate aria-busy={guardando}>
      <p className="muted">Nombre y teléfono son obligatorios (*). Los datos personales se guardan solo en línea.</p>
      <div className="profile-card__fields">
        {campo('nombre', 'Nombre *', { required: true, autoComplete: 'given-name' })}
        {campo('apellidoPaterno', 'Apellido paterno', { autoComplete: 'family-name' })}
        {campo('apellidoMaterno', 'Apellido materno')}
        <BaseField id="perfil-correo" label="Correo electrónico" value={perfil.correo} readOnly />
        {campo('telefono', 'Teléfono (10 dígitos) *', { type: 'tel', inputMode: 'numeric', autoComplete: 'tel', maxLength: 10, required: true })}
        {campo('comunidadMunicipio', 'Comunidad o municipio')}
        <BaseField id="perfil-rol" label="Rol" value={perfil.rol} readOnly />
      </div>
      <div ref={resumen} tabIndex={-1}>{error && <AlertMessage title="Revisa tu perfil" tone="danger">{error}</AlertMessage>}</div>
      {feedback.resumen && <AlertMessage title="Revisa los campos" tone="danger" data-validation-summary tabIndex={-1}>{feedback.resumen}</AlertMessage>}
      {mensaje && <AlertMessage title={recargar ? 'Guardado confirmado' : 'Mi perfil'} tone="info">{mensaje}</AlertMessage>}
      <div className="form-actions"><BaseButton className="profile-save" type="submit" disabled={guardando} aria-busy={guardando}>{guardando ? 'Comprobando…' : incierto ? 'Consultar resultado' : 'Guardar cambios'}</BaseButton></div>
    </form>
  </BaseCard>
}

function Seguridad() {
  const { online } = useConnectivity()
  const [valores, setValores] = useState({ actual: '', nueva: '', confirmar: '' })
  const [errores, setErrores] = useState({})
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [busy, setBusy] = useState(false)
  const [incierto, setIncierto] = useState(false)
  const feedback = useFormValidation(valores, validarSeguridad, setErrores)
  useUnsavedChanges(Object.values(valores).some(Boolean))
  async function guardar(event) {
    event.preventDefault()
    if (busy || incierto) return
    setMensaje('')
    const validacion = validarSeguridad(valores)
    setErrores(validacion)
    if (Object.values(validacion).some(Boolean)) { setError('Revisa los campos señalados.'); enfocarError(event.currentTarget, validacion); return }
    if (!online) { setError('La contraseña requiere conexión con Agro. No se guardará offline.'); return }
    setBusy(true)
    setError('')
    try {
      await actualizarContrasena({ contrasenaActual: valores.actual, contrasenaNueva: valores.nueva })
      feedback.reiniciar()
      setValores({ actual: '', nueva: '', confirmar: '' })
      setMensaje('Contraseña actualizada. Usa la nueva al iniciar sesión.')
    } catch (fallo) {
      setValores({ actual: '', nueva: '', confirmar: '' })
      const sinConfirmar = (fallo.status === 0 || fallo.status >= 500) && !fallo.noEnviada
      setIncierto(sinConfirmar)
      const mapeo = { contrasenaactual: 'actual', contrasenanueva: 'nueva' }
      const campos = Object.fromEntries(Object.entries(fallo.errors || {}).flatMap(([campo, valor]) => mapeo[campo.toLowerCase()] ? [[mapeo[campo.toLowerCase()], Array.isArray(valor) ? valor[0] : valor]] : []))
      feedback.mostrarErrores(campos)
      setError(sinConfirmar ? 'No pudimos confirmar el cambio. No lo repitas: comprueba el acceso con la nueva contraseña o utiliza recuperación.' : resumenErroresNoAsignados(fallo.errors, ['contrasenaActual', 'contrasenaNueva']) || (Object.keys(campos).length ? 'Revisa los campos indicados y vuelve a escribir las contraseñas.' : fallo.status === 400 ? 'La contraseña actual no es correcta. Vuelve a escribir las contraseñas.' : fallo.message))
    } finally { setBusy(false) }
  }
  return <BaseCard className="stack"><h2>Cambiar contraseña</h2><p className="muted">Solo en línea. Las contraseñas no se guardan en el dispositivo y se limpian al salir.</p>
    <form className="form-grid" onSubmit={guardar} {...feedback.formProps} noValidate>
      <small id="seguridad-ayuda" className="muted">Nueva contraseña: al menos 8 caracteres, sin espacios.</small>
      {[['actual', 'Contraseña actual *'], ['nueva', 'Nueva contraseña *'], ['confirmar', 'Confirmar nueva contraseña *']].map(([name, label]) => <BaseField key={name} id={`contrasena-${name}`} name={name} label={label} type="password" autoComplete={name === 'actual' ? 'current-password' : 'new-password'} aria-describedby={name === 'actual' ? undefined : 'seguridad-ayuda'} value={valores[name]} error={errores[name]} required disabled={busy || incierto} onChange={(event) => { setValores((actual) => ({ ...actual, [name]: event.target.value })); setErrores((actual) => ({ ...actual, [name]: '' })); setError('') }} />)}
      {feedback.resumen && <AlertMessage title="Revisa los campos" tone="danger" data-validation-summary tabIndex={-1}>{feedback.resumen}</AlertMessage>}
      {error && <AlertMessage title="Revisa el cambio de contraseña" tone="danger">{error}</AlertMessage>}
      {mensaje && <AlertMessage title="Seguridad" tone="info">{mensaje}</AlertMessage>}
      {incierto && <Link to="/recuperar">Recuperar acceso</Link>}
      <div className="form-actions"><BaseButton className="profile-save" type="submit" disabled={busy || incierto} aria-busy={busy}>{busy ? 'Actualizando…' : 'Cambiar contraseña'}</BaseButton></div>
    </form>
  </BaseCard>
}

export default function ProfilePage() {
  const location = useLocation()
  const navigate = useNavigate()
  const titulo = useRef(null)
  const query = new URLSearchParams(location.search).get('seccion')
  const seccion = location.hash === '#parcelas' ? 'parcelas' : ['seguridad', 'parcelas'].includes(query) ? query : 'perfil'
  useEffect(() => {
    if (location.hash === '#parcelas') navigate('/app/perfil?seccion=parcelas', { replace: true })
  }, [location.hash, navigate])
  useEffect(() => { titulo.current?.focus() }, [seccion])
  const nombre = seccion === 'perfil' ? 'Mi perfil' : seccion === 'seguridad' ? 'Seguridad' : 'Mis parcelas'
  return <div className="page-shell stack">
    <div className="page-heading"><span className="eyebrow">MI CUENTA</span><h1 ref={titulo} tabIndex={-1}>{nombre}</h1><p>Administra tu información, seguridad y parcelas por separado.</p></div>
    <nav className="account-nav" aria-label="Secciones de cuenta">{[['perfil', 'Mi perfil'], ['seguridad', 'Seguridad'], ['parcelas', 'Mis parcelas']].map(([key, label]) => <Link key={key} to={key === 'perfil' ? '/app/perfil' : `/app/perfil?seccion=${key}`} aria-current={seccion === key ? 'page' : undefined}>{label}</Link>)}</nav>
    {seccion === 'perfil' ? <DatosPersonales /> : seccion === 'seguridad' ? <Seguridad /> : <MisParcelas />}
  </div>
}
