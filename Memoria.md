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

## Sesiones

- Sin Recordarme se usa sessionStorage; con Recordarme se usa localStorage. Ambos son accesibles a JavaScript y vulnerables a XSS. No guardar contraseñas.
- El estado de sesión solo se considera validado por el servidor tras respuesta online. El MVP offline permite acceso local limitado, sin afirmar validación vigente: 12 horas sin Recordarme o 7 días con Recordarme desde la última autenticación/validación online.
- Inicio y login comprueban la sesión guardada y redirigen a `/app` si la API la valida; un fallo temporal conserva la sesión y permite reintentar. El comportamiento online desplegado fue confirmado por el usuario.
- Con Recordarme, la renovación entre pestañas requiere Web Locks; si no está disponible se informa un error sin invalidar la sesión en silencio.
- El cierre de sesión remoto/local conserva registros pendientes en el dispositivo; el aviso cuenta solo la cola del usuario actual. Primer acceso sin conexión y fotografías offline están fuera del MVP.
- HU-13: el selector de parcela se incorporó al formulario en línea de HU-14. HU-19/20: las fotografías siguen siendo online; el alta de avances se encola offline. Las operaciones nuevas usan `idLocal` para deduplicación/reintento.
- El selector de cultivos del formulario HU-19 usa páginas de 20; la API admite hasta 50 por solicitud. El alta local en cola se probó sin conexión y el registro temporal se retiró; esa prueba no valida la sincronización completa ni implica que los cambios estén desplegados.

## Colaboración

- Fuente de verdad de reglas: `AGENTS.md`. Principios y límites: `Constitution.md`. Seguimiento: `docs/DAILY_SPRINT4.md` a `docs/DAILY_SPRINT7.md`.
- No asumir que cambios locales o historias ya están desplegados; confirmar rama, PR y despliegue. No modificar Jira ni ramas sin autorización.
