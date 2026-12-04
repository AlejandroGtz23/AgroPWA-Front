# Daily · Sprint 4 · Autenticación

## Completado y avance

- HU-09: registro conectado a la API. La persona responsable confirmó en Azure respuesta 201 y presencia del usuario en PostgreSQL. La historia SCRUM-13 figura Finalizado; verificar el estado de sus subtareas.
- HU-10 frontend: login, restauración de sesión, Bearer, renovación y rutas protegidas integrados; el usuario confirmó que la versión publicada funciona en Azure. El acceso offline descrito por la historia no se implementó. El backend no se modificó.
- HU-11: cierre local/remoto con advertencia conservadora; la sincronización real no existe. El usuario confirmó la versión integrada en Azure; siguen pendientes las pruebas completas del flujo offline.

## Decisiones por acordar

1. Confirmar si se acepta temporalmente localStorage para Recordarme, con riesgo XSS, y cuándo evaluar cookies HttpOnly/Secure y CSRF en el backend.
2. Definir qué datos reales se guardan offline, aislamiento por usuario, dispositivos compartidos, acceso tras revocación y límite de tiempo. Sin conexión no se puede confirmar una revocación al servidor.
3. Solicitar al backend, si se acuerda, fecha de expiración de sesión y un motivo de cierre distinguible; `expiraUtc` es del access token, no el vencimiento de los siete días.
4. Validar estrategia de renovación/rotación entre pestañas y comportamiento cuando Web Locks no está disponible. Acordar recuperación cuando la respuesta de renovación se pierde tras la rotación.
5. Coordinar HU-11 y HU-12: cierre de sesión real y dashboard con datos autenticados.
6. Jira conserva HU-10 y su subtarea frontend En curso por el criterio offline pendiente; no se cambió el estado de Jira en esta sesión.

## Verificación conjunta

- En entorno de prueba: login válido/incorrecto, correo inválido, límite y bloqueo, recarga, Recordarme, renovación, vencimiento y rutas privadas.
- Probar pestañas simultáneas y fallos de red sin exponer tokens o contraseñas en evidencias.
- Confirmar que Azure incorpora la versión desplegada y permite el origen frontend por CORS.

## Actualización posterior · 2026-12-01

Las notas de los sprints anteriores son históricas: ya existe MVP offline por usuario y se incorporaron correcciones locales de restauración y persistencia. Inicio/login y rutas protegidas comparten comprobación, acceso local limitado y recuperación con timeout. Un fallo de red no amplía el plazo; `403` no concede caché y `401` definitivo requiere autenticación. El cierre con pendientes puede continuar conservándolos, sin cerrar otra cuenta iniciada durante una petición anterior. No se modificó Jira ni se acreditó despliegue. La validación E2E con API/cuenta de prueba y PWA/iPhone sigue pendiente; ver `docs/specs/CORRECCION-UX-OFFLINE-PERFIL-RESPONSIVE.md`, sección 11.

La implementación posterior de `VALIDACIONES-TRANSVERSALES-FORMULARIOS.md` comparte reglas de identidad/correo/contraseña nueva entre formularios públicos y perfil, sin cambiar credenciales actuales, opcionales ni límites pendientes de contrato. Incluye reglas de dominio antes de persistir/sincronizar, archivos decodificados y errores accesibles. Build, 86/86 pruebas y regresión Chrome (170 mediciones más casos de validación a 390/1440 px e IndexedDB nativo) correctos; API real, decisiones de contrato y dispositivos/CI siguen pendientes. Ver sección 12 de esa spec; no se cambió Jira, rama ni despliegue.
