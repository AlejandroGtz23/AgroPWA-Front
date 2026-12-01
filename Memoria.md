# Memoria del proyecto

## Contexto vigente

- AgroPWA es una PWA para productores; este repositorio contiene solo el frontend. El backend ASP.NET y la base PostgreSQL están en repositorios separados.
- Sprint 4 de autenticación: HU-09 se probó en Azure con respuesta 201 y el usuario confirmó el registro en la base. El usuario también confirmó que la versión integrada, incluido login online, funciona correctamente en Azure; el acceso offline de HU-10 sigue pendiente.
- La API configurada tiene entornos local y Azure; `VITE_API_URL` es pública y se define en compilación.
- Sprint 5: dashboard y parcelas en línea integrados por el flujo de PR y confirmados por el usuario como correctos en Azure.
- Sprint 6: HU-14/15/16 se integraron hasta `main`. El usuario confirmó producción de Sprint 5, pero aún no confirmó el despliegue de Sprint 6.
- Sprint 7 está integrado en `develop`. Sprint 8 (HU-19/20) se integró por PR #39 a `Sprint8`, PR #40 a `develop`, PR #41 a `release` y PR #42 a `main`; las referencias remotas se actualizaron el 19 de noviembre de 2026. La validación integral online contra la API desplegada continúa pendiente.
- Login: el frontend realiza una sola petición `POST /api/auth/login`, sin demora artificial ni reintento. Se añadió progreso y orientación después de 5 s; la causa real debe medirse en navegador/API/Azure.
- El MVP offline por usuario incluye partición IndexedDB, caché, cola y sincronización de parcelas/cultivos/altas de avances. `npm run build`, `node --test` (35/35) y las pruebas manuales de lecturas offline/caché pasaron; la sincronización integral de lotes contra la API y el despliegue siguen pendientes.
- Corrección local del 2026-12-01: conectividad observada compartida, restauración pública/protegida, guardado incierto sin reintentos ciegos de edición/borrado, caché protegida y reclamación/reconciliación transaccionales. Perfil con opcionales nulos normalizados y verificación `PUT` → `GET`; cuenta separada por query, sidebar ocultable, drawer móvil y carrusel/responsive corregidos. El diagnóstico del perfil publicado y la sincronización E2E/iPhone real siguen pendientes; no se declara lista para producción.

## Sesiones

- Sin Recordarme se usa sessionStorage; con Recordarme se usa localStorage. Ambos son accesibles a JavaScript y vulnerables a XSS. No guardar contraseñas.
- El estado de sesión solo se considera validado por el servidor tras respuesta online. El MVP offline permite acceso local limitado, sin afirmar validación vigente: 12 horas sin Recordarme o 7 días con Recordarme desde la última autenticación/validación online.
- Inicio y login comprueban la sesión guardada y redirigen a `/app` si la API la valida; un fallo temporal conserva la sesión y permite reintentar. El comportamiento online desplegado fue confirmado por el usuario.
- Con Recordarme, la renovación entre pestañas requiere Web Locks; si no está disponible se informa un error sin invalidar la sesión en silencio.
- El cierre de sesión remoto/local conserva registros pendientes en el dispositivo; el aviso cuenta solo la cola del usuario actual. Primer acceso sin conexión y fotografías offline están fuera del MVP.
- HU-13: el selector de parcela se incorporó al formulario en línea de HU-14. HU-19/20: las fotografías siguen siendo online; el alta de avances se encola offline. Las operaciones nuevas usan `idLocal` para deduplicación/reintento.
- El selector de cultivos del formulario HU-19 usa páginas de 20; la API admite hasta 50 por solicitud. El alta local en cola se probó sin conexión y el registro temporal se retiró; esa prueba no valida la sincronización completa ni implica que los cambios estén desplegados.

## Colaboración

- 2026-12-01: el pulido de interfaz se integró hasta `main` por PR #59–#62 (commit funcional `f5201e7`); la integración no acredita validación visual completa ni E2E. El usuario reportó fallos offline, guardado de perfil sin feedback y solapamientos en iPhone, y pidió separar áreas de cuenta y ocultar el menú lateral. `docs/specs/CORRECCION-UX-OFFLINE-PERFIL-RESPONSIVE.md` documenta evidencia, requisitos y pruebas; su implementación sigue pendiente. No se creó un sprint nuevo.
- En la petición posterior de implementar esa spec se trabajó localmente en `Sprint9_Alejandro_Offline`, sin cambiar ramas ni ejecutar integración/despliegue y conservando el trabajo local previo. Chrome comprobó 170 mediciones de 17 vistas/áreas, feedback de perfil con dobles aislados, foco del menú e IndexedDB nativo (coalescencia, relaciones, aislamiento y persistencia). `scripts/verificar-correcciones-ux.mjs` permite repetir esas verificaciones sin dependencias nuevas ni usar la API real. Ver sección 11 de la spec para límites y pendientes.
- Validación final local de esa corrección: `npm run build`, `node --test` (58/58) y `git diff --check` correctos; navegador Chrome sin excepciones ni desbordamientos en las 170 mediciones. Entorno usado: Node 24.16.0/Chrome 158; falta repetir en Node 20.x/CI y validar API/PWA/Safari reales.
- Auditoría documental de validaciones del 2026-12-01: `docs/specs/VALIDACIONES-TRANSVERSALES-FORMULARIOS.md` inventaría todas las vistas, vacíos comprobados y reglas propuestas de persona, correo, contraseñas, números, fechas, archivos y guardado offline. No se implementaron reglas; límites de API, compatibilidad de credenciales existentes y otras decisiones señaladas siguen pendientes de acuerdo.
- Implementación posterior autorizada de validaciones en la misma rama: utilidades puras compartidas, reglas de formulario/contexto y validación transaccional antes de guardar dominio/cola; pendientes antiguos inválidos se conservan sin envío manual/automático, sin modificar operaciones inciertas. Firma/decodificación real de imágenes y errores accesibles con foco, manteniendo rutas/diseño/contratos y credenciales actuales. No se activaron límites propuestos sin contrato; ver sección 12 de la spec.
- Validación local de esta entrega: build correcto, `node --test` 86/86, `git diff --check` correcto; Chrome mantiene 170 mediciones sin desbordamientos/excepciones y comprueba formularios inválidos sin escrituras a 390/1440 px, archivos reales/corruptos y guardado/cola con IndexedDB nativo. Sin API real ni despliegue; siguen pendientes decisiones backend, Node 20.x/CI y Safari/iPhone/PWA reales.
- Publicación Git autorizada posteriormente por el usuario: `Sprint9_Alejandro_Offline` depende de `Sprint10`, por lo que el flujo de esta entrega es `Sprint9_Alejandro_Offline` → `Sprint10` → `develop` → `release` → `main`, no mediante `Sprint9`. Se conserva la rama actual y se publica el bloque acumulado de correcciones y validaciones relacionadas. Los PRs posteriores dependen de integrar el anterior; crear commit/push/PR no autoriza por sí solo su fusión ni acredita despliegue.

- Fuente de verdad de reglas: `AGENTS.md`. Principios y límites: `Constitution.md`. Seguimiento: `docs/DAILY_SPRINT4.md` a `docs/DAILY_SPRINT7.md`.
- No asumir que cambios locales o historias ya están desplegados; confirmar rama, PR y despliegue. No modificar Jira ni ramas sin autorización.
