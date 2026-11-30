# Spec de análisis — Funcionalidades offline pendientes

**Propósito:** material de discusión para la daily y para acordar el alcance con el partner.
**Estado:** análisis previo a la implementación; ver «Estado de implementación» al final.
**Conclusión del análisis:** el backend implementa un contrato de sincronización por lotes para un subconjunto de operaciones. La integración del frontend se está implementando en `Sprint9_Alejandro_Offline`; falta validación integral navegador–API y confirmar despliegue del backend.

## Alcance que se entiende por «offline»

Conviene separar estas capacidades, porque no tienen los mismos riesgos ni dependencias:

1. **Shell PWA:** abrir la aplicación y mostrar su estructura sin conexión.
2. **Lectura offline:** consultar una copia local de datos previamente obtenidos.
3. **Escritura offline:** crear o editar cultivos, avances y fotografías sin conexión.
4. **Sincronización:** enviar los cambios al recuperar conexión y resolver errores o conflictos.
5. **Autenticación offline:** permitir acceso local sin poder validar la sesión con el servidor.

Tener service worker o IndexedDB no significa que las capacidades 2–5 estén implementadas.

## Hallazgos verificados en el frontend

- `src/storage/agroDb.js` define almacenes IndexedDB para cultivos, avances, fotografías y cola. Los registros usan `id` como clave; no hay un índice o partición por usuario, ni funciones de negocio para encolar, reclamar, reintentar o sincronizar operaciones. La función de cola disponible solo cuenta registros.
- El conteo de cola es deliberadamente conservador y global: `contarRegistrosEnCola()` no puede atribuir los registros a una cuenta.
- `src/pages/SyncPage.jsx` aclara que la pantalla no muestra una cola real. El filtro «Pendientes» en `src/pages/CropsPage.jsx` no está disponible porque la cola aún no está aislada por usuario.
- Los formularios y flujos de cultivos, avances, fotografías y edición informan que no guardan cambios sin conexión (`CropFormPage.jsx`, `ActivityFormPage.jsx`, `PhotosPage.jsx`, `CropEditPage.jsx` y `CropDetailPage.jsx`).
- `src/auth/sesion.js` usa `sessionStorage` o `localStorage`; ambos son accesibles desde JavaScript. La memoria del proyecto indica que la sesión se valida en línea. No hay una política acordada para acceso offline, expiración local o revocación mientras el dispositivo está desconectado.
- La spec `docs/specs/SCRUM-55-HU19.md` requiere resolver aislamiento, ciclo de vida e integración con HU-22 antes del guardado offline. `docs/specs/SCRUM-57-HU20.md` añade la propiedad y ciclo de vida de fotos/Blob y su relación con `idLocal`.
- La PWA/service worker puede servir la aplicación, pero eso por sí solo no proporciona persistencia de registros de negocio ni sincronización. La infraestructura PWA existente no debe presentarse como una solución offline completa.

## Hallazgos verificados en el backend

Revisión del repositorio `AgroPWA-Back-Git/AgroPWA-Back`, rama local `develop`:

- Existe `POST /api/sincronizacion`, protegido con `[Authorize]`, junto con registro de dispositivo (`POST /api/dispositivos`), preferencias y consulta de estado. El usuario se obtiene del claim `sub`, y las operaciones de sincronización validan que el dispositivo pertenezca a ese usuario.
- `POST /api/sincronizacion` acepta lotes de hasta 100 operaciones. El servidor las ordena por `fechaCreacion` y dependencias parcela → cultivo → avance → fotografía; procesa cada operación con los handlers y validaciones online, devuelve resultados por operación y persiste su estado/errores.
- Operaciones admitidas: crear/editar parcela; crear/editar/eliminar cultivo; crear avance; eliminar fotografía. Crear fotografías no va dentro del lote: se usa el endpoint de subida de foto, que acepta `idLocal`. El backend admite `idLocal` para deduplicar reintentos en las creaciones documentadas.
- El ejecutor resuelve referencias `idLocalParcela` y `idLocalCultivo`, incluso entre operaciones del lote. Las pruebas backend cubren orden, traducción de IDs locales, reenvío sin duplicar, errores individuales, dispositivo ajeno y referencias no sincronizadas.
- El README describe un conflicto concreto para editar cultivos: con `fechaModificacion` de la versión descargada se conserva el cambio del servidor si ya es más reciente. No se debe asumir que existe una política general de resolución de conflictos para todas las entidades/operaciones.
- Auth no equivale a login offline: las rutas protegidas exigen JWT. El backend documenta access token de 20 minutos, refresh rotatorio y rechazo de sesiones cerradas/vencidas. Tras reconectar, el cliente debe poder renovar/autenticar; no puede renovar mientras siga desconectado ni saber en tiempo real si la sesión fue revocada.
- El backend está en rama `develop`; esta inspección acredita código local, no que este contrato esté desplegado en el entorno que consume el frontend.

## Qué impide habilitarlo ya de extremo a extremo

### 1. Aislamiento y privacidad en el cliente

IndexedDB pertenece al origen/navegador, no a una cuenta de AgroPWA. En un dispositivo compartido, una sesión distinta podría encontrar datos locales de la cuenta anterior si la aplicación no los particiona y controla explícitamente. No está acordado:

- qué identificador estable de usuario/tenant se usa para particionar datos;
- qué hacer al cerrar sesión, cambiar de cuenta o revocar acceso;
- si se borran, conservan o exportan cambios pendientes al cerrar sesión;
- cómo proteger datos locales en dispositivos compartidos o perdidos.

El backend aplica aislamiento del lado servidor mediante usuario del token y propiedad del dispositivo. Eso **no aísla por sí solo IndexedDB**: los registros locales siguen en el mismo origen/navegador y el frontend no los particiona por usuario ni tiene política de cambio de cuenta/logout.

### 2. Política de sesión y autorización offline

Sin conexión no se puede consultar al servidor si el token/sesión expiró o fue revocado. Hace falta decidir si habrá acceso offline, por cuánto tiempo, con qué datos y qué ocurre al reconectar. No se debe mostrar una sesión offline como validada por el servidor.

### 3. Contrato de la cola y reintentos

Aunque el backend ya devuelve `sincronizado`/`error` y persiste resultados, falta acordar cómo el cliente representa esos resultados, reintenta errores recuperables, gestiona errores permanentes, cancelaciones y borrados, y comunica el estado. Backoff y política de reintento cliente no quedan especificados por el endpoint.

El contrato de lote y los reintentos idempotentes ya existen en backend para las operaciones permitidas. Falta implementar y probar en frontend la persistencia durable, estados, mapeo al DTO, reenvío selectivo de errores, borrado/retención y protección de duplicados tras respuestas inciertas. El resultado por operación requiere actualizar correctamente el registro local; no basta con vaciar toda la cola al recibir HTTP 200.

### 4. Alcance de operaciones, conflictos y dependencias

El backend ya ofrece `idLocal` e idempotencia en endpoints de creación, resuelve dependencias para las operaciones permitidas y aplica una regla documentada para edición de cultivos. Aun así, hay que acordar el alcance de MVP y cómo representar conflictos/resultados en el cliente. Fotografías nuevas son una subida aparte; definir cómo se reintenta el Blob y se asocia al avance/cultivo sincronizado.

### 5. Catálogos y reglas autoritativas

Los formularios dependen de catálogos y reglas que hoy se obtienen o validan en línea. Debe definirse cómo se versionan y caducan las copias locales, qué validaciones se repiten en el servidor y qué ocurre si los datos dejaron de ser válidos antes de sincronizar.

### 6. Fotografías y almacenamiento local

Guardar Blobs introduce límites de cuota, fallos de almacenamiento, privacidad y ciclo de vida adicional. Deben acordarse límites, compresión, borrado/cancelación, relación con el registro padre, reintentos y qué feedback se da si el navegador elimina datos.

### 7. Entorno y pruebas integrales

Se revisó el código backend local en `develop`, pero no se confirmó que esté desplegado junto con la rama/versión frontend objetivo. Hay pruebas unitarias del backend para los casos centrales de lote; falta comprobar la integración real navegador–API y el despliegue. No se debe confundir soporte de endpoint con una experiencia offline completa.

## Decisiones para la daily / conversación con el partner

1. ¿Qué se incluye primero: lectura offline, o escrituras de parcelas/cultivos/avances? Backend ya contempla varias escrituras, pero no es necesario activar todo junto.
2. ¿Se permitirá uso en dispositivos compartidos? ¿Cómo particionar y limpiar IndexedDB por `idUsuario`/cuenta?
3. ¿Qué política de acceso offline se acepta cuando el JWT expira o el usuario es revocado? ¿La app solo conserva borradores y exige login online para sincronizar?
4. Al cerrar sesión/cambiar de cuenta, ¿se bloquean, conservan o eliminan pendientes? ¿Qué confirmación se requiere?
5. ¿Cómo se mapean los resultados del endpoint (`sincronizado`/`error`) a estados locales y reintentos? ¿Qué errores son automáticos y cuáles requieren acción?
6. ¿Qué operaciones entran al MVP según el allowlist backend? ¿Se excluyen explícitamente actividades de edición/borrado y subida offline de fotos?
7. ¿Cómo se aplican y muestran conflictos de edición, en especial el contrato `fechaModificacion` para cultivos?
8. ¿Qué estrategia se usará para catálogos obsoletos y validaciones que cambian mientras el dispositivo está offline?
9. ¿Qué límites, retención y limpieza aplican a fotos/Blobs y a la cuota del navegador?
10. ¿Qué rama/versión backend está desplegada y qué pruebas E2E cubrirán reconexión, lote parcial, duplicados, conflicto, cambio de cuenta y JWT expirado?

## Siguiente paso sugerido

El backend ya tiene una base para sincronización por lotes. Siguiente paso recomendado: confirmar con backend/producto la versión desplegada, alcance de entidades y reglas de cuenta/sesión; después implementar en frontend cola aislada por usuario y sincronización por operación conforme al contrato existente, con pruebas end-to-end. Se puede empezar por una entidad y ampliar incrementalmente. No habilitar mensajes de «guardado en el dispositivo» hasta que la transacción IndexedDB haya concluido y el registro pueda recuperarse después de cerrar/reabrir la app.

## Referencias revisadas

- `src/storage/agroDb.js`
- `src/auth/sesion.js`
- `src/pages/SyncPage.jsx`
- `src/pages/CropsPage.jsx`
- `src/pages/CropFormPage.jsx`
- `src/pages/ActivityFormPage.jsx`
- `src/pages/PhotosPage.jsx`
- `src/pages/CropEditPage.jsx`
- `docs/specs/SCRUM-55-HU19.md`
- `docs/specs/SCRUM-57-HU20.md`
- Backend: `Agro/src/Agro.Api/Controllers/SincronizacionController.cs`
- Backend: `Agro/src/Agro.Application/Sincronizacion/Commands/ProcesarSincronizacion/ProcesarSincronizacionHandler.cs`
- Backend: `Agro/src/Agro.Application/Sincronizacion/Commands/ProcesarSincronizacion/ProcesarSincronizacionValidator.cs`
- Backend: `Agro/src/Agro.Application/Sincronizacion/Common/EjecutorOperaciones.cs`
- Backend: `Agro/tests/Agro.Tests/Application/Sincronizacion/SincronizacionTests.cs`
- Backend: `README.md`, sección «Sincronización (HU-21, HU-22)»
- `Memoria.md`
- `docs/DAILY_SPRINT4.md`, `docs/DAILY_SPRINT6.md`, `docs/DAILY_SPRINT7.md` y `docs/DAILY_SPRINT8.md`

## Estado de implementación (2026-11-30)

- Se trabajó en `Sprint9_Alejandro_Offline`, creada desde `Sprint10_Alejandro`, sin modificar la rama `Sprint9_Alejandro` existente. La implementación se envió a revisión mediante PR #55 hacia `Sprint10`.
- El alcance aprobado es MVP sin fotografías offline ni primer inicio de sesión offline. IndexedDB usa almacenes nuevos particionados por ID de usuario; los almacenes antiguos sin ámbito se conservan pero no se consultan.
- La sesión local limitada se habilita solo después de una autenticación/validación online, por 12 horas sin «Recordarme» o 7 días con «Recordarme». Se informa que el servidor no la validó durante la desconexión. Cerrar sesión quita el acceso, pero conserva la cola local y advierte solo los pendientes de esa cuenta.
- Se integraron lectura local de dashboard, parcelas, cultivos/detalle y altas/ediciones/borrados de parcelas y cultivos, además de altas de avances. Sync usa lotes de máximo 100, presenta resultados y respeta las preferencias/limitación de reintentos automáticos.
- No se guardan fotografías offline. Actividades solo admiten alta; la API no contempla edición/eliminación de avances en el lote.
- Validación realizada: `npm run build`, `node --test` (35/35), revisión de landing/login/registro a 390 px y landing a 1440 px; las lecturas offline del dashboard, lista/detalle de cultivos, aviso de sesión y alta local/cola se comprobaron en navegador. El registro temporal fue eliminado de producción.
- Validación pendiente: probar la sincronización integral de lotes con la API desplegada, escenarios de conflicto/resultado incierto y confirmar el contrato desplegado. La vista local de desarrollo no activa el service worker; el prompt de instalación nativo depende del navegador y solo se verificó el fallback informativo.
