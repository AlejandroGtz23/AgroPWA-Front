# Spec · Accesos públicos y navegación con iconos

**Estado:** implementación local aplicada y regresión Chrome aprobada; falta validar en dispositivos/PWA reales.
**Objetivo:** hacer más profesional y consistente la navegación pública y autenticada, especialmente en teléfonos, sin alterar rutas ni comportamiento de negocio.
**Referencia visual:** `stitch_redise_o_pwa_ui_ux_responsivo/landing_m_vil/code.html` y `landing_escritorio/code.html`; adaptar al sistema existente de Agro (Inter, verdes, tokens y componentes), sin copiar literalmente estilos ajenos.

## Problema observado

- En viewports móviles, «Iniciar sesión» y «Crear cuenta» se reacomodan debajo de la marca Agro. Deben permanecer en la fila superior, alineados a la derecha.
- En navegación autenticada se muestra una «X» dentro de la barra lateral para ocultarla/cerrarla.
- El disparador del drawer móvil es un botón textual «Menú»; en escritorio, la reapertura dice «Mostrar menú».
- Los enlaces de navegación carecen de iconografía consistente.

## Alcance

### 1. Barra pública: landing, navegador móvil y PWA instalada/anclada

- Mantener la marca Agro alineada a la izquierda y los accesos a la derecha, en una sola fila en móvil, escritorio y modo standalone.
- «Iniciar sesión» y «Crear cuenta» conservan sus rutas (`/login`, `/registro`) e incorporan iconos reconocibles; hasta 400 px se permiten las etiquetas visuales compactas «Entrar» y «Registro», conservando el nombre accesible completo.
- En pantallas estrechas, usar controles compactos (icono más etiqueta si cabe; icono con nombre accesible cuando no) sin mandar acciones a una segunda fila ni ocultarlas.
- La acción opcional de instalación aparece como icono compacto en móvil y no desplaza los accesos. Conserva el comportamiento existente cuando el navegador ofrece instalación y en iOS con instrucciones.
- Respetar safe areas, orientación y tamaños compactos, incluyendo 320 px y modo standalone. La cabecera no debe cubrir el hero ni el contenido al usar scroll.

### 2. Navegación autenticada en escritorio

- Retirar el botón «×» de la cabecera del sidebar.
- Proveer el control de contraer/mostrar el sidebar en una posición de cabecera consistente (fuera del sidebar), con icono de panel lateral, nombre accesible y estado `aria-expanded`.
- Conservar las rutas y etiquetas actuales, el estado activo, el contenido de ayuda/instalación y la opción de cerrar sesión.
- Incorporar iconos lineales coherentes a enlaces principales (inicio, cultivos, sincronización, perfil, ayuda e instalación); no usar emoji ni depender del color como único indicador.
- El control debe funcionar con teclado, exponer estado y mantener foco visible. Si se oculta el sidebar, el control queda disponible para restaurarlo.

### 3. Navegación autenticada en móvil

- Reemplazar el botón textual «Menú» por un botón iconográfico de navegación (hamburguesa/panel), en la cabecera autenticada, con nombre accesible «Abrir navegación» y `aria-expanded`.
- El drawer no tendrá una «X» visible. Se cierra al seleccionar un destino, pulsar Escape o activar el backdrop. El foco vuelve al botón disparador al cerrar; al abrir, queda contenido dentro del diálogo nativo.
- Mantener la barra de navegación inferior y añadir iconos reconocibles a sus cuatro destinos, siempre acompañados de texto visible.
- Si el drawer ofrece destinos redundantes con la barra inferior, no eliminar destinos en esta iteración: conservar las rutas y documentar visualmente la jerarquía.

## Dirección visual y técnica

- Usar iconos SVG inline, propios y decorativos (`aria-hidden="true"`), con trazo consistente; evitar caracteres «×», glifos, emojis, dependencias nuevas y fuentes de iconos externas.
- Los controles solo con icono requieren nombre accesible por `aria-label` o texto visualmente oculto, además de estado expandido cuando corresponda.
- Reutilizar `BaseButton`, tokens y estilos existentes cuando encajen; crear variantes locales pequeñas si es necesario.
- Mantener Inter, colores de Agro, contraste, foco visible y objetivos táctiles de al menos 44 × 44 CSS px.
- Respetar `env(safe-area-inset-*)`, `prefers-reduced-motion` y las rutas existentes.

## Fuera de alcance

- Cambios de autenticación, rutas, API, validaciones, lógica de sesión o comportamiento de instalación.
- Rediseño de las páginas más allá de las cabeceras y controles de navegación descritos.
- Cambios al backend, dependencias o configuración PWA/Azure.
- Ocultar acciones esenciales en móvil o reemplazar la barra inferior por un patrón nuevo.

## Criterios de aceptación

1. A 320, 360 y 390 px, la marca y los accesos de login/registro están en una sola fila superior; no hay desbordamiento horizontal ni acciones ocultas.
2. La cabecera mantiene el mismo comportamiento en navegador móvil, PWA instalada y acceso anclado a pantalla de inicio, sujeto a las safe areas del dispositivo.
3. La acción de instalación, si aplica, no fuerza login/registro a una segunda fila y sigue dando acceso a las instrucciones actuales.
4. No existe un botón visible con «×» en el sidebar/drawer, ni un disparador rotulado «Menú» o «Mostrar menú».
5. En escritorio se puede contraer y restaurar el sidebar desde la cabecera; en móvil se abre/cierra el drawer mediante el botón iconográfico, backdrop, Escape y selección de destino.
6. Todos los iconos de navegación tienen significado claro, estilo coherente y nombre accesible; la barra inferior conserva texto junto a cada icono.
7. Teclado y lector de pantalla: orden de foco lógico, foco visible, estado expandido correcto y retorno del foco al disparador después de cerrar el drawer.
8. Sin cambios a las rutas, contratos HTTP, autenticación, contenido de navegación o reglas de negocio.
9. `npm run build`, pruebas disponibles y `git diff --check` pasan; la regresión de navegación del script `scripts/verificar-correcciones-ux.mjs` se adapta a nombres accesibles en vez de buscar texto literal.

## Verificación visual y matriz

| Entorno | Anchos / estado | Revisión |
|---|---|---|
| Navegador móvil | 320, 360, 390 px; portrait y landscape | Fila pública, áreas seguras, acceso al drawer y barra inferior |
| PWA / anclada | standalone, con y sin safe-area | Cabecera pública sin salto; controles sin recorte |
| Escritorio | 1024, 1280, 1440 px | Sidebar expandido/contraído, iconos, foco y espacio útil |
| Accesibilidad | teclado, zoom 200 %, lector de pantalla | Nombres, estados, foco, contraste y tamaño táctil |

## Decisiones aplicadas

- La instalación permanece disponible en móvil como botón compacto solo con icono y nombre accesible; instrucciones y feedback existentes se conservan.
- La marca «AGRO» permanece visible; se compacta su escala y espaciado en viewports pequeños.
- El sidebar contraído se conserva solo en memoria, sin persistir preferencias.

## Validación final

- [x] `npm run build` correcto; `node --test`: 86/86; `git diff --check` correcto; no se añadieron dependencias.
- [x] Regresión Chrome en 180 mediciones entre 320 y 1440 px: cero desbordamientos y cero excepciones.
- [x] Capturas revisadas a 390/1440 px; drawer comprobado con foco, Escape, restauración del foco y selección de destino.
- [ ] Falta validar en Safari/iPhone y PWA instalada/anclada reales; la emulación de navegador no equivale a prueba en dispositivo.
