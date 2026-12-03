# Contexto del proyecto: AgroPWA

## Propósito

AgroPWA es una aplicación web progresiva para productores. Este repositorio alberga exclusivamente el frontend; el backend existe en otro repositorio. El acceso a datos sin conexión aún no está implementado.

La URL pública indicada para el proyecto es [https://gray-plant-0e406c80f.1.azurestaticapps.net](https://gray-plant-0e406c80f.1.azurestaticapps.net).

## Estado técnico actual

| Área | Decisión actual |
| --- | --- |
| Framework | React 19 con Vite 7 |
| Enrutamiento | React Router, configurado en `src/App.jsx` |
| Tipografía | Inter mediante `@fontsource/inter` |
| Estilos | Tokens CSS en `src/styles/tokens.css`, estilos globales en `src/styles/global.css` y estilos de componentes en `src/components/ui/ui.css` |
| Responsive | Diseño dirigido principalmente a 390 px y 1440 px; punto de adaptación principal en 800 px |
| Datos | Registro, autenticación, dashboard y parcelas integrados y confirmados en Azure hasta Sprint 5. Sprint 6 está en `main` sin confirmación de despliegue; Sprint 7 está en trabajo en línea. Offline, cola por usuario y sincronización siguen pendientes |
| Despliegue SPA | `public/staticwebapp.config.json` reescribe rutas de cliente a `index.html` |
| CI/CD | `main` conserva el workflow generado por Azure Static Web Apps. La rama de desarrollo parte de `develop`, que no contiene dicho workflow; preservar la configuración al promover cambios. |

## Mapa funcional de pantallas

| ID | Pantalla | Ruta | Estado actual |
| --- | --- | --- |
| P01 | Landing pública | `/` | Presentación, acerca de y formulario de contacto en línea (HU-28); prueba integral pendiente |
| P02 | Inicio de sesión | `/login` | API en línea; progreso visible y aviso si la respuesta supera 5 s |
| P03 | Registro | `/registro` | Conectado a la API; registro confirmado por el usuario en Azure |
| P04 | Dashboard | `/app` | Resumen autenticado y accesos; funcionamiento offline pendiente |
| P05 | Mis cultivos | `/app/cultivos` | Consulta en línea con búsqueda, filtros disponibles y paginación; sin caché offline |
| P06 | Nuevo cultivo | `/app/cultivos/nuevo` | Catálogo y parcelas del usuario, validaciones y alta en línea; offline/foto pendientes |
| P07 | Detalle de cultivo | `/app/cultivos/:cropId` | Detalle en línea; acciones para editar y borrar con confirmación/deshacer |
| P07-A | Editar cultivo | `/app/cultivos/:cropId/editar` | Formulario de edición online (HU-17); sin guardado offline |
| P08 | Registrar actividad | `/app/cultivos/:cropId/actividad` | Formulario de ejemplo y navegación a fotografías |
| P09 | Fotografías | `/app/actividades/:activityId/fotos` | Marcadores visuales; no usa cámara ni almacenamiento |
| P10 | Sincronización | `/app/sincronizacion` | Indicadores y elementos pendientes estáticos |
| P11 | Perfil | `/app/perfil` | Datos personales y seguridad. Las parcelas en línea con alta y edición viven en `/app/parcelas` |
| P12 | No encontrada | `*` | Redirige al inicio mediante un enlace |

## Estructura relevante

- `src/main.jsx`: arranque de React, `BrowserRouter`, fuentes Inter y estilos compartidos.
- `src/App.jsx`: único mapa de rutas.
- `src/pages/`: pantallas P01 a P12.
- `src/layouts/AppLayout.jsx`: marco de las pantallas autenticadas.
- `src/components/ui/`: componentes base reutilizables.
- `src/components/navigation/`: barra lateral de escritorio y navegación inferior móvil.
- `src/styles/`: tokens y estilos globales.
- `public/staticwebapp.config.json`: fallback de navegación para Azure Static Web Apps.

## Decisiones y límites vigentes

- Mantener los componentes base y los tokens como la fuente de verdad visual. Debe evitarse crear componentes o CSS duplicados.
- Existe una duplicación heredada de reglas de UI entre `src/styles/global.css` y `src/components/ui/ui.css`. No se modifica como parte de esta documentación; debe tratarse en una tarea específica de consolidación para evitar cambios visuales accidentales.
- Las capacidades offline, sincronización y fotografías están representadas por la interfaz, no implementadas de extremo a extremo. Requieren estrategia y contratos acordados.
- `VITE_API_URL` configura la URL pública de la API; `.env.example` la documenta sin secretos.
- No hay script `lint` en `package.json`. La validación disponible es `npm run build`; al agregar lint, deberá ejecutarse antes de entregar cambios.

## Git, ramas y entregas

La rama personal de trabajo actual es `Sprint7_Alejandro`; la rama de integración `Sprint7` parte de `develop`. No se trabaja directamente sobre `main`.

El flujo de ramas real encontrado en el remoto es:

```text
Sprint7_Alejandro → Sprint7 → develop → release → main
```

El contexto de negocio denomina a los dos pasos intermedios `Development` y `Release/Test`, mientras que las ramas existentes son `develop` y `release`. Hasta que el repositorio se renombre formalmente, deben usarse los nombres reales.

No se realizan merges, pushes, pull requests ni despliegues sin autorización explícita. Antes de entregar un cambio se ejecutan las validaciones disponibles, al menos `npm run build`.
