import BaseButton from '../ui/BaseButton'
import AlertMessage from '../ui/AlertMessage'
import useInstallPrompt from '../../hooks/useInstallPrompt'

export default function InstallAppButton({ className = '' }) {
  const { installed, canInstall, iosSafari, showInstructions, feedback, install } = useInstallPrompt()

  if (installed) return null

  return (
    <div className={`install-app${className ? ` ${className}` : ''}`}>
      <BaseButton variant="secondary" onClick={install} aria-expanded={showInstructions}>
        {canInstall ? 'Instalar Agro' : 'Cómo instalar Agro'}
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
