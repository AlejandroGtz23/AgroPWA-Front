# Spec · Sidebar, sincronización, instalación PWA y calidad con SonarCloud

**Estado:** implementado localmente el 2026-12-03; pendiente validación visual/E2E con API y publicación autorizada.
**Decisión vigente posterior:** se conserva **Sonar way**, asignada al proyecto, porque el plan no permite asociar la gate personalizada. Su cobertura mínima en código nuevo es 80 %, no 100 %. Las referencias al objetivo y la gate de 100 % en esta spec describen el acuerdo original y quedan sustituidas por esta decisión.
**Rama verificada al generar la spec:** `Sprint9_Alejandro_Offline`.
**Objetivo:** reorganizar la navegación autenticada, hacer visible el estado de sincronización, sustituir las instrucciones de instalación por un modal accesible y establecer una puerta de calidad automatizada con SonarCloud, sin alterar contratos de API ni la lógica offline existente.
**Referencias visuales:** `stitch_redise_o_pwa_ui_ux_responsivo/sincronizaci_n_escritorio/code.html`, `sincronizaci_n_m_vil/code.html` y `c_mo_instalar_agro_modal/code.html`.
**Fuente de verdad:** `AGENTS.md`, `Constitution.md` y el estado confirmado en `Memoria.md`.

---

## 1. Resumen ejecutivo

La entrega se divide en cuatro bloques independientes pero relacionadas por la experiencia autenticada:

1. **Navegación:** sacar «Mis parcelas» de la cuenta y llevarla al sidebar y a la barra inferior, dejando «Perfil» centrado en datos personales y seguridad.
2. **Sincronización:** mostrar un indicador de carga inmediato, accesible y honesto mientras se envían cambios, tanto en el botón como en el panel de estado.
3. **Instalación PWA:** reemplazar el aviso emergente actual por un modal interactivo con instrucciones para Android/escritorio e iPhone/iPad, disparable desde sidebar, cabecera móvil y ayuda.
4. **Calidad:** integrar SonarCloud en GitHub Actions, publicar cobertura y bloquear la integración cuando la quality gate no esté en verde. «100 % de calidad» se interpretará como **quality gate verde con ratings A, cero bugs/vulnerabilidades nuevos y 100 % de cobertura en código nuevo**, no como una promesa literal de ausencia total de defectos en el código heredado.

No se implementará backend, no se simularán servicios y no se modificarán autenticación, cola offline ni contratos HTTP.

---

## 2. Estado actual comprobado

### 2.1 Navegación

- `src/components/navigation/Sidebar.jsx` muestra: **Inicio**, **Mis cultivos**, **Sincronización** y **Perfil**.
- `src/components/navigation/BottomNav.jsx` muestra: **Inicio**, **Cultivos**, **Sincronizar** y **Perfil**.
- `src/pages/ProfilePage.jsx` contiene tres secciones de cuenta: **Mi perfil**, **Seguridad** y **Mis parcelas** (`/app/perfil?seccion=parcelas`).
- **No existe una sección «Cultivos» dentro de Perfil.** «Mis cultivos» ya está en el sidebar. Lo que permanece dentro de Perfil es **Mis parcelas**.
- Varias vistas enlazan todavía a `/app/perfil#parcelas` o `/app/perfil?seccion=parcelas`: `DashboardPage`, `HelpPage` y `CropFormPage`.
- El diseño de referencia añade **Mis parcelas** como destino principal y una barra inferior de cinco elementos.

### 2.2 Sincronización

- `src/pages/SyncPage.jsx` ya muestra el estado de la cola, preferencias y el botón «Sincronizar ahora».
- Cuando sincroniza, el botón cambia a «Sincronizando…», pero no hay spinner ni panel de progreso.
- `src/storage/syncService.js` resuelve o rechaza la promesa al terminar; no ofrece porcentaje de avance. Cualquier indicador debe ser indeterminado, no una barra falsa.
- Ya existe el patrón visual de spinner en `.login-spinner` (`src/styles/global.css`), reutilizable como base.

### 2.3 Instalación

- `src/hooks/useInstallPrompt.js` gestiona `beforeinstallprompt`, instalación aceptada, Safari/iOS y feedback.
- `src/components/pwa/InstallAppButton.jsx` abre un **popover de instrucciones** dentro del sidebar o de la tarjeta de ayuda; no es un modal.
- El sidebar ya incluye «Cómo instalar Agro» dentro de «Aplicación y ayuda».
- El diseño de referencia pide un **modal** con dos bloques de pasos (Android/escritorio y iPhone/iPad), cierre explícito y nota de uso sin conexión.
- La cabecera móvil actual solo tiene el disparador del menú y la marca; el diseño añade un acceso compacto de instalación.

### 2.4 Calidad y automatización

- El repositorio no tiene `.github/workflows/` en esta rama.
- `package.json` solo define `dev`, `build` y `preview`; no hay scripts `test`, `lint` ni `coverage`.
- Las pruebas existentes usan `node:test` y se ejecutan con `node --test`; no generan LCOV.
- No existe `sonar-project.properties` ni integración con SonarCloud.
- El remoto es `https://github.com/AlejandroGtz23/AgroPWA-Front.git`.
- `README.md` advierte que `main` conserva el workflow de Azure Static Web Apps y que no debe duplicarse ni alterarse sin revisar las ramas de despliegue.

---

## 3. Decisiones de alcance

### 3.0 Decisiones confirmadas el 2026-12-03

1. El apartado que se mueve desde Perfil es **«Mis parcelas»**, no «Mis cultivos».
2. La organización de SonarCloud es la cuenta **`AlejandroGtz23`**; se usará la organización `alejandrogtz23` y el proyecto `AlejandroGtz23_AgroPWA-Front` (confirmar el `projectKey` exacto al crear el proyecto).
3. Se aprueba añadir **`c8`** como dependencia de desarrollo para generar `coverage/lcov.info`.
4. La quality gate exigirá **100 % de cobertura en código nuevo**, además de los ratings A y cero bugs/vulnerabilidades nuevos.

> Consecuencia del punto 4: para cubrir los componentes React nuevos no basta `node --test`; hará falta un runner que transforme JSX y un DOM de pruebas. Esa dependencia adicional se detalla en 3.6 y requiere aprobación antes de implementar.

### 3.1 «Cultivos» que está en Perfil

Confirmado: la petición se refiere a **Mis parcelas**. En el código actual no hay un apartado de cultivos dentro de Perfil; el único apartado de datos agrícolas allí es **Mis parcelas**.

> Se mueve **Mis parcelas** desde las secciones de cuenta al sidebar y a la barra inferior. «Mis cultivos» permanece en su ubicación actual.

### 3.2 Ruta de parcelas

Para que «Mis parcelas» deje de depender visualmente de Perfil se propone una ruta propia:

- Nueva ruta autenticada: `/app/parcelas`.
- Las URLs antiguas `/app/perfil?seccion=parcelas` y `/app/perfil#parcelas` redirigen a `/app/parcelas` para no romper enlaces guardados.
- No se eliminan rutas existentes; se añade una ruta y se conserva compatibilidad.

### 3.3 Barra inferior de cinco elementos

El diseño de referencia usa cinco destinos. Se adopta, con etiquetas cortas y objetivos táctiles de al menos 44 × 44 CSS px. Si a 320 px no cabe con legibilidad, se mantiene el texto y se reduce la escala tipográfica antes de ocultar destinos.

### 3.4 Contadores del sidebar

El diseño muestra contadores junto a «Mis cultivos» y «Mis parcelas». No se incluyen en esta iteración porque obligarían a consultar datos adicionales desde la navegación y podrían producir estados de carga o errores en un componente global. Quedan como mejora posterior, con fuente de datos y contrato acordados.

### 3.5 Significado de «100 %» en SonarCloud

SonarCloud no muestra un porcentaje único de calidad. Se acordará una quality gate personalizada llamada **AgroPWA 100**:

- 0 bugs nuevos.
- 0 vulnerabilidades nuevas.
- 0 security hotspots nuevos sin revisar.
- Maintainability rating A en código nuevo.
- Reliability rating A en código nuevo.
- Security rating A en código nuevo.
- Cobertura de código nuevo: **100 %** obligatorio. No se excluirán componentes nuevos solo para inflar la métrica; cualquier exclusión deberá ser de arranque/side effects y estar justificada.
- Duplicación de líneas nuevas: ≤ 3 %.
- `sonar.qualitygate.wait=true` para que el job falle si la gate no pasa.

La calidad global del repositorio se mejorará de forma incremental; no se promete que todo el código heredado tenga cobertura del 100 % en la primera integración. La gate estricta se aplica a **código nuevo**.

### 3.6 Dependencias de cobertura

Para que SonarCloud reciba cobertura hace falta generar `coverage/lcov.info`.

- **`c8`** está aprobado para instrumentar las pruebas de lógica con `node:test`.
- Para cubrir los componentes React/JSX nuevos al 100 % hace falta un runner que transforme JSX y un DOM de pruebas. Se aprobó **`vitest` + `jsdom` + `@vitest/coverage-v8`** y se implementó con las versiones compatibles con Node 20 (`.nvmrc`/CI): `vitest` 4.1.12, `jsdom` 26.1.0 y `@vitest/coverage-v8` 4.1.12. Las versiones 5.x de Vitest y 31.x de jsdom se descartaron porque exigen Node 22.12 o superior.
- Si no se aprueba el stack de componentes, no será posible cumplir literalmente el 100 % de cobertura del código nuevo; en ese caso habría que renegociar la gate, no excluir archivos sin justificación.

---

## 4. Alcance funcional

### 4.1 Navegación autenticada

#### Sidebar de escritorio

- Destinos principales, en este orden:
  1. Inicio → `/app`
  2. Mis cultivos → `/app/cultivos`
  3. Mis parcelas → `/app/parcelas`
  4. Sincronización → `/app/sincronizacion`
  5. Perfil → `/app/perfil`
- Mantener el bloque «Aplicación y ayuda» con:
  - «Cómo instalar Agro» (abre el modal, con etiqueta compacta `PWA`).
  - «Ayuda y soporte» → `/app/ayuda`.
- Mantener «Cuenta» con el cierre de sesión existente.
- Estado activo visible mediante `NavLink` y `aria-current="page"`.
- No duplicar destinos: «Mis parcelas» deja de aparecer en la navegación de cuenta.
- Conservar el comportamiento de contraer/restaurar el sidebar y el drawer móvil.
- Opcional posterior: mostrar nombre/rol del usuario en el pie del sidebar, como en la referencia. No es requisito de esta entrega.

#### Barra inferior móvil

- Cinco destinos: Inicio, Cultivos, Parcelas, Sincronía, Perfil.
- Cada uno con icono y texto visible; no usar solo color para indicar el estado activo.
- Mantener el área segura inferior y el tamaño táctil.
- Ajustar `navigation.css` de `grid-template-columns: repeat(4, 1fr)` a `repeat(5, 1fr)` y revisar 320, 360 y 390 px.

#### Perfil

- Eliminar «Mis parcelas» del `account-nav`.
- La página de perfil queda con «Mi perfil» y «Seguridad».
- Redirigir las URLs antiguas de parcelas a `/app/parcelas`.
- Actualizar el texto de apoyo de la cabecera para no prometer que las parcelas se administran allí.

#### Enlaces internos que deben actualizarse

- `DashboardPage`: acceso rápido «Mis parcelas» → `/app/parcelas`.
- `HelpPage`: acceso rápido «Administrar mis parcelas» → `/app/parcelas`.
- `CropFormPage`: aviso «Necesitas una parcela» → `/app/parcelas`.
- Cualquier otra referencia a `/app/perfil#parcelas` o `?seccion=parcelas`.

#### Iconografía

- Añadir al menos un icono lineal `parcels` en `src/components/ui/Icon.jsx` (por ejemplo, terreno/mapa), coherente con el trazo actual.
- Reutilizar `Icon` para el resto de destinos; no añadir fuentes de iconos ni emojis.
- Los iconos decorativos llevan `aria-hidden="true"`; los controles solo con icono requieren nombre accesible.

### 4.2 Indicador de sincronización

- Crear un componente reutilizable `Spinner` en `src/components/ui/` basado en SVG y CSS, con:
  - Animación de rotación.
  - `prefers-reduced-motion`: sin animación, manteniendo el indicador visible.
  - Tamaño configurable.
  - `aria-hidden="true"` cuando el texto adyacente ya anuncia el estado; el contenedor será quien tenga `role="status"` y `aria-live="polite"`.
- En `SyncPage`:
  - Al pulsar «Sincronizar ahora», mostrar el spinner inmediatamente y cambiar el texto a «Sincronizando…».
  - Deshabilitar el botón mientras `busy` y exponer `aria-busy="true"`.
  - Mostrar un panel de progreso dentro de la tarjeta «Cambios locales» con:
    - Título: «Sincronizando cambios con Agro…».
    - Detalle: «Verificando cultivos, parcelas y avances guardados en este dispositivo.».
  - No usar porcentajes, barras de progreso ni tiempos estimados: la operación no los expone.
  - Al terminar, retirar el panel y anunciar el resultado existente; en error, volver al estado recuperable sin dejar el spinner indefinidamente.
  - El spinner de lectura inicial de la cola puede reutilizar el mismo componente, con su texto actual «Leyendo la cola del dispositivo…».
- No bloquear la navegación ni el resto de la vista durante la sincronización más allá de lo que ya hace el botón.
- Mantener los textos y la lógica de resultados inciertos, errores y conflictos sin cambios.

### 4.3 Modal de instalación

- Crear `InstallAppModal` como un diálogo nativo `<dialog>` o un diálogo controlado con `role="dialog"`, `aria-modal="true"` y `aria-labelledby`.
- Preservar `useInstallPrompt` como fuente de verdad; no duplicar la lógica de `beforeinstallprompt`.
- El modal debe incluir:
  - Título «Cómo instalar AGRO».
  - Subtítulo «Úsala como aplicación directa en tu teléfono o computadora».
  - Tarjeta **Android y escritorio** (Chrome/Edge) con tres pasos.
  - Tarjeta **iPhone y iPad** (Safari) con tres pasos.
  - Nota «Funciona sin conexión», redactada de forma honesta según las capacidades reales ya documentadas.
  - Botón «Entendido» y botón de cierre con nombre accesible.
- Si el navegador ofrece instalación (`canInstall`):
  - Mostrar una acción principal «Instalar ahora» que invoque `prompt()`.
  - Si se acepta, cerrar el modal y reflejar el estado instalado.
  - Si se rechaza o falla, conservar el modal y mostrar el feedback existente.
- Si no hay prompt (Safari/iOS o navegador sin soporte), mostrar directamente las instrucciones.
- Si la aplicación ya está instalada, no mostrar disparadores redundantes; o mostrar un estado informativo si el modal se abre desde un enlace externo.
- Puntos de apertura:
  - Sidebar: «Cómo instalar Agro».
  - Cabecera móvil: botón compacto con icono y nombre accesible.
  - Página de ayuda: botón de instalación existente.
- Una sola instancia del modal, preferentemente en `AppLayout`, compartida mediante contexto o un mecanismo equivalente. Evitar varios `<dialog>` con el mismo `id`.
- Si el drawer móvil está abierto, cerrarlo antes de abrir el modal para no apilar diálogos.
- Comportamiento de teclado y foco:
  - Abrir con foco en el título o en el botón de cierre.
  - Cerrar con Escape, con el botón de cierre, con «Entendido» y con clic en el backdrop.
  - Devolver el foco al disparador.
  - Bloquear el scroll del documento mientras está abierto.
- Responsive: ancho máximo de lectura, `max-height: 90dvh`, scroll interno, sin desbordamiento horizontal a 320/390 px.
- Eliminar el popover inline `install-app__instructions` y su CSS una vez migrado el comportamiento, salvo que se reutilice para un caso secundario justificado.

### 4.4 SonarCloud

#### Configuración del proyecto

- Crear o vincular el proyecto en SonarCloud para `AlejandroGtz23/AgroPWA-Front`.
- Usar la organización `alejandrogtz23` y el `projectKey` `AlejandroGtz23_AgroPWA-Front`; confirmar el valor exacto al crear el proyecto en SonarCloud.
- Añadir `SONAR_TOKEN` como secreto del repositorio de GitHub. Nunca versionarlo ni incluirlo en `.env.example`.
- Desactivar el análisis automático de SonarCloud si se usará el análisis por CI, para evitar ejecuciones duplicadas.
- Configurar `sonar-project.properties` con:
  - `sonar.projectKey=AlejandroGtz23_AgroPWA-Front`.
  - `sonar.organization=alejandrogtz23`.
  - `sonar.sources=src`.
  - `sonar.tests=tests`.
  - `sonar.test.inclusions=tests/**/*.test.js`.
  - `sonar.javascript.lcov.reportPaths=coverage/lcov.info,coverage-ui/lcov.info`.
  - Exclusiones de `dist`, `coverage`, `coverage-ui`, `node_modules`, `dev-dist` y artefactos generados.
  - `sonar.qualitygate.wait=true`.
- Las exclusiones de cobertura deben ser mínimas y justificadas. Como máximo se excluirán arranque/side effects (`src/main.jsx`, `src/pwa/registerPwa.js`) si no son testeables de forma razonable.

#### Cobertura y scripts

`c8` y el stack de componentes (`vitest`, `jsdom`, `@vitest/coverage-v8`) están aprobados e implementados.

```json
{
  "scripts": {
    "test": "node --test",
    "test:components": "vitest run --coverage --coverage.reporter=lcov --coverage.reportsDirectory=coverage-ui",
    "test:coverage": "npm run test:coverage:unit && npm run test:components",
    "test:coverage:unit": "c8 --reporter=lcov --reporter=text npm test"
  },
  "devDependencies": {
    "c8": "^10.1.3",
    "vitest": "^4.1.12",
    "jsdom": "^26.1.0",
    "@vitest/coverage-v8": "^4.1.12"
  }
}
```

- `c8` genera `coverage/lcov.info` para las pruebas de lógica.
- Vitest genera `coverage-ui/lcov.info` para componentes React/JSX.
- El reporte LCOV de V8 agrupa parte del JSX en la línea raíz del componente. Si SonarCloud exige granularidad por cada línea JSX para la gate, será necesario evaluar y aprobar `@vitest/coverage-istanbul`; no se añadió por no estar en el stack autorizado.
- SonarCloud lee ambos reportes mediante `sonar.javascript.lcov.reportPaths`.
- Si no se aprueba el stack de componentes, no se podrá cumplir el 100 % de cobertura del código nuevo; no se excluirán archivos para simular la métrica.
- No se añadirá ESLint como requisito de SonarCloud. Si se desea feedback local adicional, se evaluará por separado.

#### GitHub Actions

- Añadir `.github/workflows/sonarcloud.yml`, sin modificar ni duplicar el workflow de Azure Static Web Apps.
- Disparadores: `push` a `main`, `develop`, `release` y ramas `Sprint*`; `pull_request` para PRs.
- Por las restricciones del plan Free, build y pruebas se ejecutan en todos esos eventos, pero el escaneo solo en pushes a `develop` y PR cuyo destino sea `develop`, la rama principal configurada en SonarCloud. En los demás eventos se omite y un job exitoso no implica una gate SonarCloud aprobada. Los PR de forks no reciben normalmente `SONAR_TOKEN`; requieren una solución segura específica.
- Pasos:
  1. `actions/checkout` con `fetch-depth: 0`.
  2. `actions/setup-node` con Node 20.x y caché de npm.
  3. `npm ci`.
  4. `npm run build`.
  5. `npm run test:coverage` (pruebas de lógica con `c8` y componentes con Vitest).
  6. `SonarSource/sonarqube-scan-action@v7` con `SONAR_TOKEN`.
- Cuando se ejecuta el escaneo, el job debe fallar si la quality gate no pasa.
- Permisos mínimos: lectura de contenidos y de pull requests; el token de GitHub se usa para la decoración del PR.
- Añadir el badge de SonarCloud al `README.md` una vez exista el proyecto.
- Proteger la rama de integración para requerir el check de SonarCloud cuando el equipo lo autorice.

#### Plan de remediación

- Ejecutar un primer análisis sin bloquear para obtener la línea base.
- Corregir primero bugs, vulnerabilidades y hotspots; después deuda de mantenibilidad y duplicación.
- No marcar hotspots como revisados sin evidencia.
- No usar `// NOSONAR` de forma masiva; cada supresión debe tener justificación.
- Medir la cobertura de los módulos nuevos (navegación, spinner, modal, helpers) y añadir pruebas unitarias o de comportamiento según corresponda.
- La validación visual/E2E existente (`scripts/verificar-correcciones-ux.mjs`) complementa, pero no sustituye, la cobertura de SonarCloud.

---

## 5. Diseño técnico propuesto

### 5.1 Archivos previstos

| Archivo | Cambio |
|---|---|
| `src/App.jsx` | Ruta `/app/parcelas`; conservar rutas existentes. |
| `src/pages/ParcelsPage.jsx` | Nueva vista que reutiliza `MisParcelas`. |
| `src/pages/ProfilePage.jsx` | Quitar «Mis parcelas»; redirigir URLs antiguas. |
| `src/components/navigation/Sidebar.jsx` | Añadir «Mis parcelas»; integrar disparador del modal. |
| `src/components/navigation/BottomNav.jsx` | Cinco destinos. |
| `src/components/navigation/navigation.css` | Rejilla de 5 columnas, estados y ajustes responsive. |
| `src/components/ui/Icon.jsx` | Iconos `parcels`, `smartphone`, `share`, `close` si faltan. |
| `src/components/ui/Spinner.jsx` | Nuevo indicador reutilizable. |
| `src/components/ui/ui.css` | Animación y variantes del spinner. |
| `src/pages/SyncPage.jsx` | Panel y botón con spinner. |
| `src/components/pwa/InstallAppModal.jsx` | Nuevo modal. |
| `src/components/pwa/InstallAppButton.jsx` | Convertir en disparador del modal. |
| `src/hooks/useInstallPrompt.js` | Exponer cierre/limpieza de feedback si hace falta. |
| `src/layouts/AppLayout.jsx` | Anfitrión del modal y acceso compacto en cabecera móvil. |
| `src/pages/HelpPage.jsx` | Reutilizar el disparador del modal. |
| `src/pages/DashboardPage.jsx` | Enlace a `/app/parcelas`. |
| `src/pages/CropFormPage.jsx` | Enlace a `/app/parcelas`. |
| `src/styles/global.css` | Ajustes visuales y eliminación del popover obsoleto. |
| `package.json` | Scripts de test/cobertura con `c8`, `vitest`, `jsdom` y `@vitest/coverage-v8` aprobados. |
| `sonar-project.properties` | Configuración de SonarCloud con organización y proyecto confirmados. |
| `.github/workflows/sonarcloud.yml` | CI de análisis. |
| `README.md` | Badge y documentación de calidad. |
| `tests/` | Pruebas de lógica y regresión con `node:test` + `c8`. |
| `tests/ui/` | 14 pruebas de componentes con Vitest + jsdom y arnés compartido. |
| `vitest.config.js` | Configuración de entorno jsdom y cobertura, si se aprueba. |
| `scripts/verificar-correcciones-ux.mjs` | Nuevas comprobaciones de navegación, spinner y modal. |

### 5.2 Compatibilidad de rutas

- No cambiar las rutas P01–P12 existentes.
- Añadir `/app/parcelas` como ruta nueva.
- Mantener `/app/perfil?seccion=parcelas` y `#parcelas` como redirecciones, no como vistas duplicadas.
- Actualizar enlaces internos para que el usuario no vuelva a entrar por la URL antigua.

### 5.3 Accesibilidad

- Controles táctiles ≥ 44 × 44 CSS px.
- Foco visible en sidebar, barra inferior, botón de sincronización y modal.
- Estados anunciados con `role="status"`/`aria-live="polite"` sin duplicar mensajes.
- `aria-current="page"` en navegación activa.
- Modal con foco contenido, cierre por Escape y retorno de foco.
- Respetar `prefers-reduced-motion` para el spinner y las transiciones.
- No depender solo del color para estado activo, error o progreso.

### 5.4 Honestidad de estados

- El spinner no debe prometer progreso medible ni éxito.
- La nota de instalación «Funciona sin conexión» solo puede afirmarse en los términos ya documentados; no debe ampliar las capacidades offline.
- Los conflictos, errores e incertidumbres de sincronización conservan su tratamiento actual.

---

## 6. Criterios de aceptación

### Navegación

1. El sidebar muestra Inicio, Mis cultivos, Mis parcelas, Sincronización y Perfil, con iconos y estado activo correcto.
2. «Mis parcelas» ya no aparece en las secciones de Perfil.
3. `/app/parcelas` funciona y las URLs antiguas redirigen sin error.
4. La barra inferior muestra cinco destinos y no desborda a 320, 360 ni 390 px.
5. Los enlaces de Dashboard, Ayuda y formulario de cultivo apuntan a la nueva ubicación.
6. El drawer móvil, el sidebar contraído y el cierre de sesión conservan su comportamiento.
7. Teclado y lector de pantalla: foco lógico, nombres accesibles y estado expandido del menú.

### Sincronización

8. Al iniciar una sincronización aparece un spinner de inmediato en el botón y en el panel de estado.
9. El botón queda deshabilitado y `aria-busy="true"` mientras dura la operación.
10. El estado se anuncia una sola vez y no se usan porcentajes ni barras falsas.
11. Al terminar con éxito, error o resultado incierto, el spinner desaparece y se muestra el mensaje existente.
12. Con movimiento reducido, el spinner sigue siendo visible sin animación.

### Instalación

13. El modal se abre desde el sidebar, la cabecera móvil y la página de ayuda.
14. Contiene instrucciones separadas para Android/escritorio y iPhone/iPad.
15. Se cierra con Escape, backdrop, botón de cierre y «Entendido», devolviendo el foco al disparador.
16. Si el navegador permite instalar, la acción principal ejecuta el prompt y maneja aceptación, rechazo y error.
17. Si no hay prompt, se muestran las instrucciones sin errores.
18. No hay scroll de fondo, desbordamiento horizontal ni diálogos apilados.
19. No se duplican IDs ni hay varias instancias del modal.

### Calidad y CI

20. `sonar-project.properties` y el workflow existen y no contienen secretos.
21. El workflow ejecuta instalación, build, pruebas y análisis; falla si la quality gate no pasa.
22. La cobertura LCOV se publica en SonarCloud y cumple las condiciones aplicables de Sonar way.
23. La quality gate «Sonar way» está asignada y documentada.
24. El badge de SonarCloud está en el README.
25. El workflow de Azure no se modifica ni se duplica.

### Validación general

26. `npm run build` finaliza correctamente.
27. `npm test` (o `node --test`) finaliza correctamente.
28. `npm run test:coverage` genera `coverage/lcov.info` y `coverage-ui/lcov.info`; la cobertura de código nuevo se verifica en SonarCloud.
29. `git diff --check` no reporta errores.
30. La regresión de Chrome se amplía para cubrir navegación, spinner y modal, sin desbordamientos ni excepciones.

---

## 7. Plan de implementación

| Fase | Trabajo | Resultado |
|---|---|---|
| 0. Preparación | Decisiones confirmadas; implementación y stack de componentes (`vitest`, `jsdom`, `@vitest/coverage-v8`) aprobados. | Alcance y dependencias cerrados antes de tocar código. |
| 1. Navegación | Ruta `/app/parcelas`, sidebar, bottom nav, perfil y enlaces internos. | Información agrícola fuera de Perfil y navegación coherente. |
| 2. Sincronización | `Spinner`, panel y botón de `SyncPage`. | Estado de envío visible y accesible. |
| 3. Instalación | Modal, contexto/disparadores y limpieza del popover. | Instrucciones interactivas en todos los puntos de entrada. |
| 4. Pruebas | Unitarias de lógica nueva con `c8` y componentes con Vitest; regresión visual. | Cobertura del 100 % del código nuevo y evidencia de comportamiento. |
| 5. SonarCloud | Configuración, workflow, quality gate y badge. | Análisis continuo y puerta de calidad. |
| 6. Cierre | Build, tests, cobertura, `git diff --check`, documentación. | Entrega verificable y sin secretos. |

Cada fase debe cerrarse con build y pruebas antes de pasar a la siguiente. La fase 5 no debe mezclarse con cambios de Azure ni con la lógica de negocio.

---

## 8. Validación y matriz de pruebas

### Matriz mínima

| Entorno | Anchos / estado | Qué revisar |
|---|---|---|
| Móvil | 320, 360, 390 px; portrait y landscape | Sidebar/drawer, barra de 5, modal, spinner, safe areas. |
| Escritorio | 1024, 1280, 1440 px | Sidebar expandido/contraído, estado activo, modal y jerarquía. |
| PWA instalada | standalone, con y sin safe-area | Cabecera, modal, acceso a instalación y offline. |
| Accesibilidad | teclado, zoom 200 %, lector de pantalla | Foco, nombres, anuncios, cierre del modal y contraste. |
| Sincronización | sin conexión, cola vacía, cola con pendientes, error de API | Spinner, mensajes, botón deshabilitado y recuperación. |
| Calidad | PR a rama de integración | SonarCloud verde, cobertura y gate. |

### Resultados locales (2026-12-03)

- `npm run build`: correcto, 133 módulos transformados.
- `npm test`: 86/86 pruebas de lógica correctas.
- `npm run test:coverage`: `coverage/lcov.info` generado con `c8`; Vitest ejecutó 14/14 pruebas de componentes y generó `coverage-ui/lcov.info`.
- `git diff --check`: sin errores; solo avisos de normalización LF/CRLF de Git.
- Chrome con dobles de API: 180 mediciones, sin desbordamientos ni errores. Pendientes Safari/iPhone, instalación PWA, API/E2E y la quality gate de SonarCloud. El entorno local usado fue Node 24.16.0; CI completó instalación, build y cobertura en Node 20.x.

### Comprobaciones específicas

- Abrir y cerrar el modal con ratón, teclado y lector de pantalla.
- Verificar que el modal no se abre dos veces ni deja el drawer abierto debajo.
- Verificar que el spinner no produce saltos de layout.
- Verificar que un error de sincronización no deja el spinner activo.
- Comprobar que las URLs antiguas de parcelas redirigen correctamente.
- Revisar que el enlace de instalación sigue funcionando en Safari/iOS simulado y en Chrome/Edge.
- Revisar que no se añadieron secretos, tokens ni URLs privadas.
- Revisar que el workflow de Azure no cambió.

---

## 9. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Confundir «cultivos» con «parcelas». | Confirmado: se mueve «Mis parcelas». |
| Duplicar rutas o romper enlaces guardados. | Añadir `/app/parcelas` y redirigir las URLs antiguas. |
| Barra inferior de cinco elementos demasiado estrecha a 320 px. | Probar 320/360/390; ajustar tipografía y espaciado antes de ocultar texto. |
| El sidebar necesita datos para contadores. | No incluir contadores en esta iteración. |
| El modal se abre sobre el drawer móvil. | Cerrar el drawer antes de abrir el modal y usar una sola instancia en `AppLayout`. |
| Se promete offline sin respaldo. | Mantener el texto limitado a las capacidades ya documentadas. |
| SonarCloud no mide cobertura sin LCOV. | `c8` aprobado; falta aprobar el stack de componentes para el 100 % de JSX. |
| La gate «100 %» es demasiado estricta para el código heredado. | Aplicarla a código nuevo y mejorar el global por fases. |
| El 100 % de cobertura de componentes exige más dependencias. | Aprobar `vitest` + `jsdom` + `@vitest/coverage-v8` o renegociar la gate; no falsear exclusiones. |
| V8 agrupa líneas JSX en la raíz del componente y la gate podría no ver el detalle. | Validar el primer análisis en SonarCloud; si la gate falla por granularidad, solicitar aprobación para `@vitest/coverage-istanbul`. |
| El workflow de Sonar entra en conflicto con Azure. | Añadir solo el workflow de Sonar; no tocar el de Azure. |
| `main` y esta rama tienen historiales de workflows distintos. | Revisar la cadena de ramas antes de publicar; no duplicar despliegues. |

---

## 10. Fuera de alcance

- Backend, API, base de datos, autenticación, tokens o contratos HTTP.
- Cambios a la lógica de cola, reconciliación, IndexedDB o guardado offline.
- Reemplazo del sistema visual, fuentes o tokens de Agro.
- Contadores dinámicos en el sidebar.
- Rediseño completo del dashboard, landing o páginas de cultivos.
- Nuevas dependencias no aprobadas (`c8`, `vitest`, `jsdom` y `@vitest/coverage-v8` aprobadas; cualquier otra requiere autorización).
- Cambios al workflow de Azure Static Web Apps.
- Publicación, merge, push o PR sin autorización explícita.

---

## 11. Anexo A · Configuración propuesta de SonarCloud

```properties
sonar.projectKey=AlejandroGtz23_AgroPWA-Front
sonar.organization=alejandrogtz23
sonar.projectName=AgroPWA Frontend

sonar.sources=src
sonar.tests=tests
sonar.test.inclusions=tests/**/*.test.js
sonar.javascript.lcov.reportPaths=coverage/lcov.info,coverage-ui/lcov.info

sonar.exclusions=dist/**,coverage/**,coverage-ui/**,node_modules/**,dev-dist/**,public/**
sonar.coverage.exclusions=src/main.jsx,src/pwa/registerPwa.js

sonar.qualitygate.wait=true
```

```yaml
name: SonarCloud

on:
  push:
    branches:
      - main
      - develop
      - release
      - 'Sprint*'
  pull_request:
    types: [opened, synchronize, reopened]

permissions:
  contents: read
  pull-requests: read

jobs:
  quality:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 20.x
          cache: npm
      - run: npm ci
      - run: npm run build
      - run: npm run test:coverage
      - name: SonarCloud scan
        if: (github.event_name == 'push' && github.ref == 'refs/heads/develop') || (github.event_name == 'pull_request' && github.base_ref == 'develop')
        uses: SonarSource/sonarqube-scan-action@v7
        env:
          SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }}
```

### Pasos manuales en SonarCloud

1. Organización `alejandrogtz23` y proyecto `AlejandroGtz23_AgroPWA-Front`: existentes.
2. Gate asignada: **Sonar way**; el plan actual no permite asociar la gate personalizada.
3. Comprobar que «Automatic Analysis» esté desactivado si se usa CI.
4. `SONAR_TOKEN` está configurado en GitHub → Settings → Secrets and variables → Actions.
5. Ejecutar el workflow en un evento compatible y revisar el análisis, la cobertura y la gate.
6. El badge está en README; exigir el check en la rama de integración solo con autorización.

---

## 12. Definición de terminado

- [x] Interpretación de «parcelas» confirmada.
- [x] Organización/proyecto de SonarCloud confirmados.
- [x] `c8` aprobado para cobertura de lógica.
- [x] Stack de componentes (`vitest`, `jsdom`, `@vitest/coverage-v8`) aprobado.
- [x] Navegación actualizada en sidebar, barra inferior, perfil y enlaces internos.
- [x] Spinner de sincronización implementado y anunciado correctamente.
- [x] Modal de instalación implementado y accesible desde sus tres puntos de entrada.
- [x] Pruebas unitarias/regresión actualizadas.
- [x] `npm run build` correcto.
- [x] `npm test` correcto.
- [x] Cobertura generada en `coverage/lcov.info` y `coverage-ui/lcov.info`; falta publicar y confirmar la gate en SonarCloud.
- [ ] SonarCloud con quality gate verde y badge visible (el proyecto y `SONAR_TOKEN` existen; falta verificar el análisis en un evento compatible).
- [x] `git diff --check` correcto.
- [x] Sin secretos ni cambios al workflow de Azure.
- [x] `Memoria.md` actualizado con el estado real de la entrega.
