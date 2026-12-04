import BaseButton from "../ui/BaseButton";
import useInstallPrompt from "../../hooks/useInstallPrompt";

export default function InstallAppButton({ className = "", compacto = false }) {
  const {
    installed,
    canInstall,
    iosSafari,
    showInstructions,
    feedback,
    install,
  } = useInstallPrompt();

  if (installed || (!iosSafari && !canInstall && !feedback)) return null;

  return (
    <div className={`install-app${className ? ` ${className}` : ""}`}>
      {(iosSafari || canInstall) && (
        <BaseButton
          variant="secondary"
          onClick={install}
          aria-expanded={iosSafari ? showInstructions : undefined}
        >
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 3v12" />
            <path d="m7 10 5 5 5-5" />
            <path d="M5 21h14" />
          </svg>
          {compacto
            ? "Instalar"
            : iosSafari
              ? "Cómo instalar Agro"
              : "Instalar Agro"}
        </BaseButton>
      )}
      {iosSafari && showInstructions && (
        <div className="install-app__instructions" role="status">
          <strong>Agrega Agro a tu pantalla de inicio</strong>
          <span>
            En Safari, toca Compartir y elige «Agregar a pantalla de inicio».
          </span>
        </div>
      )}
      {feedback && (
        <div className="install-app__feedback" role="status">
          {feedback}
        </div>
      )}
    </div>
  );
}
