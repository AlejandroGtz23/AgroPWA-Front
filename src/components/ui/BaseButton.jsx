import { forwardRef } from 'react'
import './ui.css'
import { Link } from 'react-router-dom'

const BaseButton = forwardRef(function BaseButton({ children, variant = 'primary', type = 'button', className = '', to, href, disabled, ...props }, ref) {
  const clases = `base-button base-button--${variant} ${className}`
  if (to != null || href != null) {
    if (disabled) return <span className={clases} aria-disabled="true">{children}</span>
    const Component = to != null ? Link : 'a'
    return <Component ref={ref} className={clases} to={to} href={href} {...props}>{children}</Component>
  }
  return (
    <button ref={ref} type={type} className={clases} disabled={disabled} {...props}>
      {children}
    </button>
  )
})

export default BaseButton
