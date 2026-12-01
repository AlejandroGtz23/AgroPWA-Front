import './ui.css'

export default function BaseField({ label, as = 'input', error, id, className = '', 'aria-describedby': describedBy, ...props }) {
  const Control = as
  const descripcion = [describedBy, error && id ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined
  return (
    <label className={`base-field ${className}`} htmlFor={id}>
      <span>{label}</span>
      <Control {...props} id={id} className={error ? 'is-invalid' : ''} aria-required={props.required ? true : undefined} aria-invalid={error ? true : undefined} aria-describedby={descripcion} />
      {error && <small id={id ? `${id}-error` : undefined} role="alert">{error}</small>}
    </label>
  )
}
