import BaseButton from '../ui/BaseButton'
import Icon from '../ui/Icon'
import { useInstallApp } from './InstallAppProvider'

export default function InstallAppButton({ className = '', compact = false, iconOnly = false, onBeforeOpen }) {
  const { installed, abierto, abrir } = useInstallApp()

  if (installed) return null

  function abrirModal(event) {
    onBeforeOpen?.()
    abrir(event.currentTarget)
  }

  const etiqueta = 'Cómo instalar Agro'
  return (
    <div className={`install-app${compact ? ' install-app--compact' : ''}${iconOnly ? ' install-app--icon' : ''}${className ? ` ${className}` : ''}`}>
      <BaseButton variant="secondary" onClick={abrirModal} aria-haspopup="dialog" aria-expanded={abierto} aria-label={iconOnly ? etiqueta : undefined}>
        <Icon name="install" />
        {!iconOnly && <span>{etiqueta}</span>}
      </BaseButton>
    </div>
  )
}
