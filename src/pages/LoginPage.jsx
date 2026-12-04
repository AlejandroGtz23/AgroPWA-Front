import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { iniciarSesion } from '../api/cliente'
import { guardarSesion } from '../auth/sesion'
import { obtenerEstadoEsperaLogin } from '../auth/estadoEsperaLogin.js'
import AlertMessage from '../components/ui/AlertMessage'
import BaseButton from '../components/ui/BaseButton'
import BaseCard from '../components/ui/BaseCard'
import BaseField from '../components/ui/BaseField'
import useOnlineStatus from '../hooks/useOnlineStatus'
import InstallAppButton from '../components/pwa/InstallAppButton'
import { errorCorreo, soloErrores } from '../validation/reglas.js'
import useFormValidation from '../hooks/useFormValidation.js'

const validarAcceso = ({ correo, contrasena }) => soloErrores({ correo: errorCorreo(correo), contrasena: typeof contrasena !== 'string' || !contrasena ? 'La contraseña es obligatoria.' : '' })

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const online = useOnlineStatus()
  const [correo, setCorreo] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [recordarme, setRecordarme] = useState(false)
  const [mostrar, setMostrar] = useState(false)
  const [correoTocado, setCorreoTocado] = useState(false)
  const [contrasenaTocada, setContrasenaTocada] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [esperaMs, setEsperaMs] = useState(0)
  const [mensaje, setMensaje] = useState('')
  const correoError = errorCorreo(correo)
  const [errores, setErrores] = useState({})
  const feedback = useFormValidation({ correo, contrasena }, validarAcceso, setErrores)
  const estadoEspera = obtenerEstadoEsperaLogin(esperaMs)

  useEffect(() => {
    if (!enviando) { setEsperaMs(0); return undefined }
    const inicio = Date.now()
    const interval = window.setInterval(() => setEsperaMs(Date.now() - inicio), 500)
    return () => window.clearInterval(interval)
  }, [enviando])

  async function submit(event) {
    event.preventDefault()
    setCorreoTocado(true)
    setContrasenaTocada(true)
    if (correoError || !contrasena || enviando) return
    if (!online) { setMensaje('Iniciar sesión requiere conexión a Internet.'); return }
    setEnviando(true)
    setMensaje('')
    try {
      const sesion = await iniciarSesion({ correo: correo.trim(), contrasena, recordarme })
      guardarSesion(sesion, recordarme)
      void navigate('/app', { replace: true })
    } catch (error) {
      setMensaje(error.status === 401 ? 'Correo o contraseña incorrectos.' : error.status === 429 ? (error.message || 'Demasiados intentos. Intenta más tarde.') : (error.message || 'No fue posible iniciar sesión.'))
    } finally { setEnviando(false) }
  }

  return <AuthShell title="Cultiva información, cosecha mejores decisiones.">
    <BaseCard className="auth-card">
      <Link className="auth-back" to="/"><span aria-hidden="true">←</span> Volver al inicio</Link>
      <span className="eyebrow">P02 · Acceso</span><h1>Bienvenido a Agro</h1><p className="muted">Accede a tu espacio de trabajo.</p>
      {location.state?.mensaje && <AlertMessage title="Sesión">{location.state.mensaje}</AlertMessage>}
      <form className="form-grid" onSubmit={submit} {...feedback.formProps} noValidate>
        <BaseField id="email" name="correo" label="Correo" type="email" autoComplete="email" value={correo} onChange={(event) => setCorreo(event.target.value)} onBlur={() => setCorreoTocado(true)} error={errores.correo || (correoTocado ? correoError : undefined)} required />
        <BaseField id="password" name="contrasena" label="Contraseña" type={mostrar ? 'text' : 'password'} autoComplete="current-password" value={contrasena} onChange={(event) => setContrasena(event.target.value)} onBlur={() => setContrasenaTocada(true)} error={errores.contrasena || (contrasenaTocada && !contrasena ? 'La contraseña es obligatoria.' : undefined)} required />
        <label className="auth-option"><input type="checkbox" checked={mostrar} onChange={(event) => setMostrar(event.target.checked)} /> Mostrar contraseña</label>
        <label className="auth-option"><input type="checkbox" checked={recordarme} onChange={(event) => setRecordarme(event.target.checked)} /> Recordarme en este dispositivo</label>
        {!online && <AlertMessage title="Sin conexión" tone="warning">Iniciar sesión requiere conexión a Internet.</AlertMessage>}
        {mensaje && <AlertMessage title="No se pudo iniciar sesión" tone="danger">{mensaje}</AlertMessage>}
        {feedback.resumen && <AlertMessage title="Revisa los campos" tone="danger" data-validation-summary tabIndex={-1}>{feedback.resumen}</AlertMessage>}
        <BaseButton type="submit" disabled={enviando} aria-busy={enviando}>
          {enviando && <span className="login-spinner" aria-hidden="true" />}
          {enviando ? 'Iniciando sesión…' : 'Iniciar sesión'}
        </BaseButton>
        {enviando && <div className="login-wait" role="status" aria-live="polite">
          <strong>{estadoEspera.titulo}</strong>
          <span>{estadoEspera.descripcion}</span>
        </div>}
      </form>
      <p className="muted">¿Olvidaste tu contraseña? <Link to="/recuperar">Recupérala con tu correo</Link></p>
      <p className="muted">¿Aún no tienes cuenta? <Link to="/registro"><strong>Regístrate</strong></Link></p>
      <InstallAppButton />
    </BaseCard>
  </AuthShell>
}

export function AuthShell({ title, children, className = '' }) {
  return <main className={`auth-page ${className}`}><aside className="auth-page__aside"><Link className="brand" to="/"><span className="brand__mark" />AGRO</Link><p className="auth-page__aside-title">{title}</p><p>Organiza y consulta la información de tus cultivos.</p></aside><section className="auth-page__form">{children}</section></main>
}
