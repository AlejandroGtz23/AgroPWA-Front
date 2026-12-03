import { useEffect, useRef, useState } from 'react'
import AlertMessage from '../ui/AlertMessage'
import BaseButton from '../ui/BaseButton'
import Icon from '../ui/Icon'
import Spinner from '../ui/Spinner'

export default function InstallAppModal({
  open,
  onClose,
  installed,
  canInstall,
  feedback,
  install,
}) {
  const dialog = useRef(null)
  const titulo = useRef(null)
  const [instalando, setInstalando] = useState(false)

  useEffect(() => {
    if (!open) return
    const elemento = dialog.current
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    if (elemento && !elemento.open) elemento.showModal()
    titulo.current?.focus()
    return () => {
      if (elemento?.open) elemento.close()
      document.body.style.overflow = overflow
    }
  }, [open])

  async function instalarAhora() {
    if (instalando) return
    setInstalando(true)
    try {
      const resultado = await install()
      if (resultado === 'accepted') onClose()
    } finally {
      setInstalando(false)
    }
  }

  return <dialog
    className="install-modal"
    ref={dialog}
    aria-labelledby="install-app-title"
    aria-describedby="install-app-description"
    aria-modal="true"
    onCancel={(event) => { event.preventDefault(); onClose() }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
  >
    <div className="install-modal__body">
      <header className="install-modal__header">
        <div>
          <span className="eyebrow">APLICACIÓN</span>
          <h2 id="install-app-title" ref={titulo} tabIndex={-1}>Cómo instalar AGRO</h2>
          <p id="install-app-description">Úsala como aplicación directa en tu teléfono o computadora.</p>
        </div>
        <BaseButton className="install-modal__close" variant="ghost" aria-label="Cerrar instrucciones de instalación" onClick={onClose}><Icon name="close" /></BaseButton>
      </header>

      {installed && <AlertMessage title="Agro ya está instalada" tone="info">Puedes abrirla desde el icono de tu dispositivo. Estas instrucciones quedan disponibles por si necesitas instalarla en otro equipo.</AlertMessage>}

      <div className="install-modal__grid">
        <section className="install-modal__platform" aria-labelledby="install-android">
          <h3 id="install-android"><Icon name="smartphone" /><span>Android y escritorio</span></h3>
          <p className="muted">Chrome o Edge</p>
          <ol>
            <li>Abre Agro en Chrome o Edge.</li>
            <li>Abre el menú del navegador.</li>
            <li>Elige «Instalar Agro» o «Agregar a pantalla de inicio».</li>
          </ol>
        </section>
        <section className="install-modal__platform" aria-labelledby="install-ios">
          <h3 id="install-ios"><Icon name="share" /><span>iPhone y iPad</span></h3>
          <p className="muted">Safari</p>
          <ol>
            <li>Abre Agro en Safari.</li>
            <li>Toca el botón Compartir.</li>
            <li>Elige «Agregar a pantalla de inicio» y confirma.</li>
          </ol>
        </section>
      </div>

      <p className="install-modal__note"><strong>Funciona sin conexión:</strong> puedes consultar la copia de tus datos ya abierta en este dispositivo. Las acciones que dependen del servidor, como iniciar sesión o guardar cambios, necesitan conexión.</p>

      {feedback && <AlertMessage title="Instalación no completada" tone="info">{feedback}</AlertMessage>}

      <footer className="install-modal__actions">
        {canInstall && <BaseButton onClick={instalarAhora} disabled={instalando}>{instalando ? <><Spinner size={18} /><span>Abriendo…</span></> : 'Instalar ahora'}</BaseButton>}
        <BaseButton variant={canInstall ? 'secondary' : 'primary'} onClick={onClose}>Entendido</BaseButton>
      </footer>
    </div>
  </dialog>
}
