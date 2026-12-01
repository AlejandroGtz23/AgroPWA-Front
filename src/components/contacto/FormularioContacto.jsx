import { useState } from 'react'
import { enviarContacto } from '../../api/contacto.js'
import AlertMessage from '../ui/AlertMessage'
import BaseButton from '../ui/BaseButton'
import BaseCard from '../ui/BaseCard'
import BaseField from '../ui/BaseField'
import useOnlineStatus from '../../hooks/useOnlineStatus'
import { datosContacto, validarContacto } from '../../validation/formularios.js'
import useFormValidation from '../../hooks/useFormValidation.js'
import { resumenErroresNoAsignados } from '../../validation/erroresApi.js'

const inicial = { nombre: '', correo: '', asunto: '', mensaje: '' }

const camposApi = { Nombre: 'nombre', Correo: 'correo', Asunto: 'asunto', Mensaje: 'mensaje' }

export default function FormularioContacto({
  titulo = '¿Tienes dudas o sugerencias?',
  descripcion = 'Escríbenos y con gusto te ayudamos a empezar.',
}) {
  const online = useOnlineStatus()
  const [form, setForm] = useState(inicial)
  const [errors, setErrors] = useState({})
  const [enviando, setEnviando] = useState(false)
  const [alerta, setAlerta] = useState(null)
  const feedback = useFormValidation(form, validarContacto, setErrors)

  function cambiar(event) {
    const { name, value } = event.target
    setForm((actual) => ({ ...actual, [name]: value }))
    setErrors((actual) => ({ ...actual, [name]: undefined }))
    setAlerta(null)
  }

  async function submit(event) {
    event.preventDefault()
    const validacion = validarContacto(form)
    setErrors(validacion)
    if (Object.keys(validacion).length || enviando) return
    if (!online) {
      setAlerta({ tono: 'warning', titulo: 'Sin conexión', texto: 'No hay conexión, intenta más tarde. Conservamos el texto que escribiste.' })
      return
    }

    setEnviando(true)
    setAlerta(null)
    try {
      await enviarContacto(datosContacto(form))
      feedback.reiniciar()
      setForm(inicial)
      setErrors({})
      setAlerta({ tono: 'info', titulo: 'Mensaje enviado', texto: 'Mensaje enviado. Te responderemos pronto.' })
    } catch (error) {
      if (error.status === 400 && Object.keys(error.errors || {}).length) {
        const nuevos = {}
        Object.entries(error.errors).forEach(([campo, valor]) => {
          const nombre = camposApi[campo] || camposApi[campo.charAt(0).toUpperCase() + campo.slice(1)]
          if (nombre) nuevos[nombre] = Array.isArray(valor) ? valor[0] : valor
        })
        feedback.mostrarErrores(nuevos)
      }
      const texto = error.status === 429
        ? 'Ya enviaste varios mensajes. Intenta más tarde.'
        : error.status === 0
          ? 'No fue posible conectar. Revisa tu conexión e intenta más tarde; conservamos el texto.'
            : resumenErroresNoAsignados(error.errors, Object.keys(camposApi)) || error.message || 'No fue posible enviar tu mensaje. Intenta más tarde.'
      setAlerta({ tono: 'danger', titulo: 'No se pudo enviar el mensaje', texto })
    } finally { setEnviando(false) }
  }

  return <div className="contact-section__grid">
    <div className="contact-section__info">
      <span className="eyebrow">CONTÁCTANOS</span>
      <h2>{titulo}</h2>
      <p>{descripcion}</p>
      <dl className="contact-details">
        <div><dt><span aria-hidden="true">⌖</span> Ubicación</dt><dd>Tula de Allende, Hidalgo, México</dd></div>
        <div><dt><span aria-hidden="true">◷</span> Horario de atención</dt><dd>Lunes a viernes, 9:00 – 17:00</dd></div>
      </dl>
    </div>
    <BaseCard className="contact-form-card">
      <form className="form-grid contact-form" onSubmit={submit} {...feedback.formProps} noValidate>
        <BaseField id="contacto-nombre" name="nombre" label="Nombre completo *" placeholder="Ej. María López" value={form.nombre} onChange={cambiar} error={errors.nombre} maxLength={120} required disabled={enviando} />
        <BaseField id="contacto-correo" name="correo" label="Correo electrónico *" type="email" autoComplete="email" placeholder="nombre@correo.com" value={form.correo} onChange={cambiar} error={errors.correo} maxLength={254} required disabled={enviando} />
        <BaseField id="contacto-asunto" name="asunto" label="Asunto" as="select" value={form.asunto} onChange={cambiar} error={errors.asunto} disabled={enviando}>
          <option value="">Selecciona un asunto (opcional)</option><option value="Consulta">Consulta</option><option value="Sugerencia">Sugerencia</option><option value="Problema técnico">Problema técnico</option><option value="Otro">Otro</option>
        </BaseField>
        <div className="base-field"><label htmlFor="contacto-mensaje">Mensaje *</label><textarea id="contacto-mensaje" name="mensaje" value={form.mensaje} onChange={cambiar} maxLength={1000} disabled={enviando} aria-invalid={errors.mensaje ? true : undefined} aria-describedby={`contacto-mensaje-ayuda${errors.mensaje ? ' contacto-mensaje-error' : ''}`} placeholder="Escribe tu mensaje…" required />{errors.mensaje && <small id="contacto-mensaje-error" role="alert">{errors.mensaje}</small>}<small id="contacto-mensaje-ayuda" className="muted">{form.mensaje.length} / 1000 caracteres</small></div>
        {feedback.resumen && <AlertMessage title="Revisa los campos" tone="danger" data-validation-summary tabIndex={-1}>{feedback.resumen}</AlertMessage>}
        {alerta && <AlertMessage title={alerta.titulo} tone={alerta.tono}>{alerta.texto}</AlertMessage>}
        {!online && <AlertMessage title="Sin conexión" tone="warning">El formulario requiere conexión; lo escrito se conservará.</AlertMessage>}
        <BaseButton type="submit" disabled={enviando || !online}>{enviando ? 'Enviando mensaje…' : 'Enviar mensaje'}</BaseButton>
        <small className="muted">Te responderemos en un máximo de 48 horas.</small>
      </form>
    </BaseCard>
  </div>
}
