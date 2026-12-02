import BaseButton from '../ui/BaseButton'
import AlertMessage from '../ui/AlertMessage'
import Icon from '../ui/Icon'
import useInstallPrompt from '../../hooks/useInstallPrompt'

export default function InstallAppButton({ className = '', compact = false }) {
  const { installed, canInstall, iosSafari, showInstructions, feedback, install } = useInstallPrompt()

  if (installed) return null

  return (
    <div className={`install-app${compact ? ' install-app--compact' : ''}${className ? ` ${className}` : ''}`}>
      <BaseButton variant="secondary" onClick={install} aria-expanded={showInstructions} aria-label={canInstall ? 'Instalar Agro' : 'Cómo instalar Agro'}>
        <Icon name="install" />
        <span> {canInstall ? 'Instalar Agro' : 'Cómo instalar Agro'}</span>
      </BaseButton>
      {showInstructions && (
        <div className="install-app__instructions" role="status">
          <strong>{iosSafari ? 'Agrega Agro a tu pantalla de inicio' : 'Instala Agro en tu dispositivo'}</strong>
          <span>{iosSafari
            ? 'En Safari, toca Compartir y elige «Agregar a pantalla de inicio».'
            : 'Abre el menú de Chrome o Edge y elige «Instalar Agro» o «Agregar a pantalla de inicio». Si esa opción no aparece, el navegador aún no habilita la instalación para este sitio.'}</span>
        </div>
      )}
      {feedback && <div className="install-app__feedback"><AlertMessage title="Instalación no completada" tone="info">{feedback}</AlertMessage></div>}
    </div>
  )
}
