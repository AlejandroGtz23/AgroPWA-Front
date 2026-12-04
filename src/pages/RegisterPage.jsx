import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { registrarUsuario } from '../api/cliente'
import { guardarSesion } from '../auth/sesion'
import AlertMessage from '../components/ui/AlertMessage'
import BaseButton from '../components/ui/BaseButton'
import BaseCard from '../components/ui/BaseCard'
import BaseField from '../components/ui/BaseField'
import useOnlineStatus from '../hooks/useOnlineStatus'
import { AuthShell } from './LoginPage'
import { datosRegistro, validarRegistro } from '../validation/formularios.js'
import useFormValidation from '../hooks/useFormValidation.js'
import { resumenErroresNoAsignados } from '../validation/erroresApi.js'

const initialValues = { nombre: '', apellidoPaterno: '', apellidoMaterno: '', correo: '', telefono: '', fechaNacimiento: '', contrasena: '', confirmacion: '', aceptaTerminos: false }

export default function RegisterPage() {
  const navigate = useNavigate()
  const online = useOnlineStatus()
  const [values, setValues] = useState(initialValues)
  const [touched, setTouched] = useState({})
  const [serverErrors, setServerErrors] = useState({})
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [accountCreated, setAccountCreated] = useState(false)
  const errors = validarRegistro(values)
  const feedback = useFormValidation(values, validarRegistro, setServerErrors)

  function update(event) {
    const { name, value, type, checked } = event.target
    setValues((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
    setServerErrors((current) => ({ ...current, [name]: undefined }))
    setMessage('')
  }

  function fieldError(name) {
    return serverErrors[name] || (touched[name] && errors[name]) || undefined
  }

  async function submit(event) {
    event.preventDefault()
    setTouched(Object.fromEntries(Object.keys(initialValues).map((key) => [key, true])))
    const validacion = validarRegistro(values)
    setServerErrors(validacion)
    if (Object.keys(validacion).length || submitting) return
    if (!online) { setMessage('El registro requiere conexión a Internet.'); return }
    setSubmitting(true)
    setMessage('')
    try {
      const sesion = await registrarUsuario(datosRegistro(values))
      try {
        guardarSesion(sesion)
      } catch {
        setAccountCreated(true)
        setMessage('La cuenta se creó, pero no fue posible guardar la sesión. Inicia sesión para continuar.')
        return
      }
      void navigate('/app', { replace: true })
    } catch (error) {
      if (error.status === 409) feedback.mostrarErrores({ correo: 'Este correo ya está registrado.' })
      else if (error.status === 400 && Object.keys(error.errors || {}).length) {
        const mapped = {}
        for (const [key, messages] of Object.entries(error.errors)) {
          const field = key.charAt(0).toLowerCase() + key.slice(1)
          if (field in initialValues) mapped[field] = Array.isArray(messages) ? messages[0] : messages
        }
        feedback.mostrarErrores(mapped)
        const noAsignados = resumenErroresNoAsignados(error.errors, Object.keys(initialValues))
        if (noAsignados || !Object.keys(mapped).length) setMessage(noAsignados || error.message)
      } else setMessage(error.message || 'No fue posible completar el registro.')
    } finally {
      setSubmitting(false)
    }
  }

  const field = (name, label, props = {}) => <BaseField id={`registro-${name}`} name={name} label={label} value={values[name]} onChange={update} onBlur={() => setTouched((current) => ({ ...current, [name]: true }))} error={fieldError(name)} {...props} />

  return <AuthShell className="auth-page--register" title="Comienza a organizar tus cultivos.">
    <BaseCard className="auth-card auth-card--register">
      <Link className="auth-back" to="/"><span aria-hidden="true">←</span> Volver al inicio</Link>
      <span className="eyebrow">CREA TU ESPACIO</span><h1>Crear cuenta</h1><p className="muted">Completa tus datos para comenzar.</p>
      <form className="form-grid register-form" onSubmit={submit} {...feedback.formProps} noValidate>
        <div className="register-fields">
          {field('nombre', 'Nombre *', { className: 'register-field', autoComplete: 'given-name', maxLength: 60, required: true })}
          {field('apellidoPaterno', 'Apellido paterno *', { className: 'register-field', autoComplete: 'family-name', maxLength: 60, required: true })}
          {field('apellidoMaterno', 'Apellido materno (opcional)', { className: 'register-field', maxLength: 60 })}
          {field('telefono', 'Teléfono (opcional)', { className: 'register-field', type: 'tel', inputMode: 'numeric', autoComplete: 'tel', maxLength: 10 })}
          {field('correo', 'Correo electrónico *', { className: 'register-field register-field--wide', type: 'email', autoComplete: 'email', maxLength: 150, required: true })}
          {field('fechaNacimiento', 'Fecha de nacimiento *', { className: 'register-field', type: 'date', autoComplete: 'bday', required: true })}
          {field('contrasena', 'Contraseña *', { className: 'register-field', type: 'password', autoComplete: 'new-password', 'aria-describedby': 'registro-contrasena-ayuda', required: true })}
          {field('confirmacion', 'Confirmar contraseña *', { className: 'register-field', type: 'password', autoComplete: 'new-password', required: true })}
          <small id="registro-contrasena-ayuda" className="muted">Entre 8 y 72 caracteres, sin espacios.</small>
          <div className="terms-field register-terms"><label><input type="checkbox" name="aceptaTerminos" checked={values.aceptaTerminos} onChange={update} aria-invalid={fieldError('aceptaTerminos') ? true : undefined} aria-describedby={fieldError('aceptaTerminos') ? 'terminos-error' : undefined} /> Acepto los términos de uso y el aviso de privacidad *</label>{fieldError('aceptaTerminos') && <small id="terminos-error" role="alert">{fieldError('aceptaTerminos')}</small>}</div>
        </div>
        {!online && <AlertMessage title="Sin conexión" tone="warning">El registro requiere conexión a Internet.</AlertMessage>}
        {feedback.resumen && <AlertMessage title="Revisa los campos" tone="danger" data-validation-summary tabIndex={-1}>{feedback.resumen}</AlertMessage>}
        {message && <AlertMessage title="No se pudo completar el registro" tone="danger">{message}</AlertMessage>}
        <BaseButton type="submit" disabled={accountCreated || submitting}>{submitting ? 'Creando cuenta…' : 'Crear cuenta'}</BaseButton>
      </form>
      <p className="muted register-foot">¿Ya tienes cuenta? <Link to="/login"><strong>Inicia sesión</strong></Link></p>
    </BaseCard>
  </AuthShell>
}
