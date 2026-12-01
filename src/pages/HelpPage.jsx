import { Link } from 'react-router-dom'
import BaseButton from '../components/ui/BaseButton'
import BaseCard from '../components/ui/BaseCard'
import FormularioContacto from '../components/contacto/FormularioContacto'
import InstallAppButton from '../components/pwa/InstallAppButton'

const accesos = [
  {
    to: '/app/cultivos/nuevo',
    icono: '+',
    titulo: 'Registrar un cultivo',
    texto: 'Crea un cultivo nuevo y lleva su seguimiento desde el primer registro.',
  },
  {
    to: '/app/sincronizacion',
    icono: '↻',
    titulo: 'Revisar la sincronización',
    texto: 'Consulta si tus cambios están al día o si queda algo pendiente por enviar.',
  },
  {
    to: '/app/perfil?seccion=parcelas',
    icono: '⌖',
    titulo: 'Administrar mis parcelas',
    texto: 'Revisa la información de tus parcelas y mantén tus datos al corriente.',
  },
]

const preguntas = [
  {
    id: 'sin-conexion',
    pregunta: '¿Puedo consultar Agro sin conexión?',
    respuesta: (
      <p>
        Sí. Si ya abriste tus datos con conexión, Agro conserva una copia en este dispositivo para que puedas consultarla
        en el campo. Las acciones que dependen del servidor, como iniciar sesión o recuperar tu contraseña, necesitan conexión.
      </p>
    ),
  },
  {
    id: 'cambios-pendientes',
    pregunta: '¿Cuándo se envían mis cambios?',
    respuesta: (
      <p>
        Cuando vuelve la conexión o cuando usas <Link to="/app/sincronizacion">Sincronización</Link>. Antes de cerrar sesión,
        revisa que no queden cambios pendientes en este dispositivo.
      </p>
    ),
  },
  {
    id: 'resultado-incierto',
    pregunta: '¿Qué significa que un cambio esté pendiente o incierto?',
    respuesta: (
      <>
        <p>Un cambio pendiente espera su envío. Si el resultado es incierto, Agro no lo reenvía a ciegas.</p>
        <p>Revisa la cola de sincronización y confirma el estado antes de repetir la acción para no duplicar información.</p>
      </>
    ),
  },
  {
    id: 'fotografias',
    pregunta: '¿Qué fotografías puedo subir?',
    respuesta: (
      <p>
        Formatos JPG o PNG, hasta 5 MiB por archivo y un máximo de 5 fotografías por avance. Las imágenes se comprimen antes
        de subirlas y la carga requiere conexión.
      </p>
    ),
  },
  {
    id: 'contrasena',
    pregunta: '¿Cómo cambio o recupero mi contraseña?',
    respuesta: (
      <p>
        Si recuerdas tu contraseña actual, cámbiala desde <Link to="/app/perfil?seccion=seguridad">Perfil → Seguridad</Link>.
        Si la olvidaste, usa <Link to="/recuperar">Recuperar contraseña</Link> desde el acceso y revisa el correo de tu cuenta.
      </p>
    ),
  },
  {
    id: 'instalar',
    pregunta: '¿Cómo instalo Agro en mi teléfono?',
    respuesta: (
      <p>
        Usa la opción «Cómo instalar Agro» que aparece en este menú. En iPhone, abre Agro en Safari, toca Compartir y elige
        «Agregar a pantalla de inicio».
      </p>
    ),
  },
]

export default function HelpPage() {
  return (
    <div className="page-shell help-page stack">
      <header className="help-hero">
        <div className="help-hero__copy">
          <span className="eyebrow">AYUDA Y SOPORTE</span>
          <h1>¿En qué podemos ayudarte?</h1>
          <p>Encuentra respuestas rápidas o escríbenos. Queremos que tu trabajo en el campo no se detenga.</p>
          <div className="help-hero__meta">
            <span className="status-tag status-tag--success">Respuesta en hasta 48 horas</span>
            <span>Lunes a viernes · 9:00–17:00</span>
          </div>
        </div>
        <div className="help-hero__actions">
          <BaseButton href="#soporte">Escribir al equipo</BaseButton>
          <BaseButton variant="secondary" href="#preguntas">Ver preguntas frecuentes</BaseButton>
        </div>
      </header>

      <section aria-labelledby="ayuda-accesos">
        <div className="help-section-heading">
          <h2 id="ayuda-accesos">Accesos rápidos</h2>
          <p>Las tareas más comunes, a un toque de distancia.</p>
        </div>
        <div className="help-shortcuts">
          {accesos.map((acceso) => (
            <Link className="help-shortcut" key={acceso.to} to={acceso.to}>
              <span className="help-shortcut__icon" aria-hidden="true">{acceso.icono}</span>
              <span className="help-shortcut__body">
                <strong>{acceso.titulo}</strong>
                <small>{acceso.texto}</small>
              </span>
              <span className="help-shortcut__arrow" aria-hidden="true">→</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="help-columns">
        <section className="help-faq" id="preguntas" aria-labelledby="ayuda-preguntas">
          <div className="help-section-heading">
            <h2 id="ayuda-preguntas">Preguntas frecuentes</h2>
            <p>Abre una pregunta para consultar la respuesta.</p>
          </div>
          <div className="help-faq__list">
            {preguntas.map((item) => (
              <details key={item.id}>
                <summary>{item.pregunta}</summary>
                <div className="help-faq__answer">{item.respuesta}</div>
              </details>
            ))}
          </div>
        </section>

        <aside className="help-aside" aria-label="Consejos y aplicación">
          <BaseCard className="help-tip">
            <span className="eyebrow">ANTES DE ESCRIBIR</span>
            <h2>Ayúdanos a responderte mejor</h2>
            <ul>
              <li>El correo con el que entras a Agro.</li>
              <li>El dispositivo y navegador que usas.</li>
              <li>Los pasos que seguiste y el mensaje que apareció.</li>
            </ul>
            <p className="muted">Por tu seguridad, no compartas contraseñas ni códigos de acceso.</p>
          </BaseCard>
          <BaseCard className="help-install">
            <h2>Lleva Agro contigo</h2>
            <p className="muted">Instálala para abrirla como una aplicación y tenerla más a la mano en el campo.</p>
            <InstallAppButton />
          </BaseCard>
        </aside>
      </div>

      <section className="help-support" id="soporte" aria-label="Contacto y soporte">
        <FormularioContacto
          titulo="¿No encontraste lo que buscabas?"
          descripcion="Cuéntanos qué necesitas y el equipo de Agro te responderá en un máximo de 48 horas."
        />
      </section>
    </div>
  )
}
