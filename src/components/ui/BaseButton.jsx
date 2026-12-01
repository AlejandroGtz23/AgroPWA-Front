import './ui.css'
import { Link } from 'react-router-dom'

export default function BaseButton({ children, variant = 'primary', type = 'button', className = '', to, href, disabled, ...props }) {
  const clases = `base-button base-button--${variant} ${className}`
  if (to != null || href != null) {
    if (disabled) return <span className={clases} aria-disabled="true">{children}</span>
    const Component = to != null ? Link : 'a'
    return <Component className={clases} to={to} href={href} {...props}>{children}</Component>
  }
  return (
    <button type={type} className={clases} disabled={disabled} {...props}>
      {children}
    </button>
  )
}
