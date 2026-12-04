import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { restablecerContrasena } from '../api/cliente'
import { AuthShell } from './LoginPage'
import AlertMessage from '../components/ui/AlertMessage'
import BaseButton from '../components/ui/BaseButton'
import BaseCard from '../components/ui/BaseCard'
import BaseField from '../components/ui/BaseField'
import useOnlineStatus from '../hooks/useOnlineStatus'
import { erroresContrasenas, soloErrores } from '../validation/reglas.js'
import useFormValidation from '../hooks/useFormValidation.js'
import { resumenErroresNoAsignados } from '../validation/erroresApi.js'

const validarRestablecimiento = ({ contrasena, confirmacion }) => soloErrores(erroresContrasenas(contrasena, confirmacion))

export default function PasswordResetPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const navigate = useNavigate()
  const online = useOnlineStatus()
  const [contrasena, setContrasena] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [errores, setErrores] = useState({})
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [enlaceInvalido, setEnlaceInvalido] = useState(!token)

  const feedback = useFormValidation({ contrasena, confirmacion }, validarRestablecimiento, setErrores)

  async function submit(event) {
    event.preventDefault()
    const validacion = validarRestablecimiento({ contrasena, confirmacion })
    setErrores(validacion)
    setError('')
    if (!token || Object.keys(validacion).length || guardando) return
    if (!online) {
      setError('Conéctate a Internet para cambiar tu contraseña. Tus datos siguen en este formulario.')
      return
    }

    setGuardando(true)
    try {
      await restablecerContrasena(token, contrasena)
      setContrasena('')
      setConfirmacion('')
      void navigate('/login', { replace: true, state: { mensaje: 'Tu contraseña se actualizó. Inicia sesión con tu nueva contraseña.' } })
    } catch (requestError) {
      const campos = Object.entries(requestError.errors || {})
      const conocidos = Object.fromEntries(campos.flatMap(([campo, valor]) => /^(contrasenaNueva|contrasena)$/i.test(campo) ? [['contrasena', Array.isArray(valor) ? valor[0] : valor]] : []))
      if (Object.keys(conocidos).length) {
        feedback.mostrarErrores(conocidos)
        setError(resumenErroresNoAsignados(requestError.errors, ['contrasenaNueva', 'contrasena']) || requestError.message || 'Revisa la contraseña indicada.')
      } else if ([400, 404].includes(requestError.status) && !campos.length) {
        setEnlaceInvalido(true)
        setError('Este enlace venció o ya se utilizó. Solicita uno nuevo para crear otra contraseña.')
      } else if (requestError.status === 0) {
        setError('No pudimos confirmar el cambio. El enlace podría haberse utilizado; comprueba el acceso o solicita otro enlace antes de repetirlo.')
      } else if (campos.length) {
        setError(resumenErroresNoAsignados(requestError.errors) || requestError.message || 'No se pudieron validar los datos. Revisa la respuesta antes de solicitar otro enlace.')
      } else {
        setError('No pudimos actualizar la contraseña. Inténtalo de nuevo; si el enlace venció, solicita uno nuevo.')
      }
    } finally {
      setGuardando(false)
    }
  }

  return (
    <AuthShell title="Crea una contraseña nueva y segura.">
      <BaseCard className="auth-card stack">
        <Link className="auth-back" to="/login"><span aria-hidden="true">←</span> Volver a iniciar sesión</Link>
        <span className="eyebrow">Restablecer contraseña</span>
        <h1>Elige una contraseña nueva</h1>
        {!token || enlaceInvalido ? (
          <>
            <AlertMessage title="Este enlace no está disponible" tone="warning">
              {error || 'El enlace no incluye un código válido. Solicita uno nuevo para continuar.'}
            </AlertMessage>
            <div className="form-actions">
              <BaseButton to="/recuperar">Solicitar otro enlace</BaseButton>
            </div>
          </>
        ) : (
          <form className="form-grid" onSubmit={submit} {...feedback.formProps} noValidate>
            <p id="restablecer-ayuda" className="muted">Usa al menos 8 caracteres, sin espacios. Por seguridad, no reutilices una contraseña que compartas con otras personas.</p>
            <BaseField
              id="new-password"
              name="contrasena"
              label="Nueva contraseña"
              type="password"
              autoComplete="new-password"
              value={contrasena}
              onChange={(event) => { setContrasena(event.target.value); setError('') }}
              aria-describedby="restablecer-ayuda"
              error={errores.contrasena}
              required
            />
            <BaseField
              id="confirm-password"
              name="confirmacion"
              label="Confirma la nueva contraseña"
              type="password"
              autoComplete="new-password"
              value={confirmacion}
              onChange={(event) => { setConfirmacion(event.target.value); setError('') }}
              error={errores.confirmacion}
              required
            />
            {!online && <AlertMessage title="Sin conexión" tone="warning">Conéctate a Internet para guardar la nueva contraseña.</AlertMessage>}
            {error && <AlertMessage title={enlaceInvalido ? 'Enlace vencido o utilizado' : 'No se pudo actualizar la contraseña'} tone="danger">{error}</AlertMessage>}
            {feedback.resumen && <AlertMessage title="Revisa los campos" tone="danger" data-validation-summary tabIndex={-1}>{feedback.resumen}</AlertMessage>}
            <BaseButton type="submit" disabled={guardando || !online} aria-busy={guardando}>
              {guardando ? 'Actualizando contraseña…' : 'Guardar contraseña nueva'}
            </BaseButton>
          </form>
        )}
      </BaseCard>
    </AuthShell>
  )
}
