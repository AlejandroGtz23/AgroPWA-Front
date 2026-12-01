# Spec · Estabilización offline, perfil y experiencia responsive

**Fecha:** 2026-12-01.\
**Estado:** correcciones frontend implementadas localmente; validación integral con API e iPhone pendiente (ver sección 11).\
**Tipo:** correcciones posteriores a los 10 sprints existentes; no crea un Sprint 11.\
**Origen:** reporte del usuario y tres capturas (actividad web, menú lateral web y PWA instalada en iPhone).\
**Objetivo:** recuperar una experiencia funcional, clara y sin desbordamientos antes de continuar con pulido visual.

## 1. Alcance y límites

- Corregir lectura, guardado local y sincronización del MVP existente; distinguir dispositivo sin red de API inaccesible.
- Diagnosticar y corregir el guardado del perfil, incluyendo confirmación persistente, errores y estados de espera.
- Separar datos personales, seguridad y parcelas en secciones independientes, sin apilar todos los formularios.
- Incorporar ocultar/mostrar al menú lateral verde y un acceso equivalente a las opciones de cuenta en móvil.
- Corregir responsive, carrusel, proporciones de botones, carga de sesión y mensajes transversales.
- Mantener Inter, identidad verde, componentes/tokens existentes, rutas P01–P12 y fallback SPA de Azure.
- Este documento amplía el alcance anterior de presentación: la futura corrección offline/perfil sí requiere revisar lógica frontend y pruebas, sin implementar un backend aquí.
- No incluir credenciales ni datos de cuenta reales en documentación, capturas, logs o pruebas.
- No borrar IndexedDB, cachés de usuario o colas como solución de recuperación; no pedir reinstalar la PWA si hay cambios pendientes.
- No modificar backend, CORS, Docker, PostgreSQL, contratos API ni dependencias sin acuerdo específico. Si existe un desajuste de contrato, registrarlo y coordinar su resolución.

### Referencias y precedencia

Complementa `SPEC-OFFLINE-PENDIENTE.md` (especialmente su estado de implementación), `SCRUM-63-HU26.md`, `UX-MENSAJES-TRANSVERSALES.md` y `UX-UI-PULIDO-FINAL.md`.
Para los problemas de este reporte prevalecen los requisitos de esta spec. Las declaraciones históricas de «offline no implementado» no describen por sí solas el estado actual.
Las capacidades existentes no equivalen a integración E2E validada. No se da por corregido un fallo por cambiar su mensaje.

## 2. Evidencia y prioridades

Las líneas siguientes corresponden a la revisión local de esta fecha; pueden variar al implementar.

| ID | Prioridad | Evidencia / hallazgo | Estado |
| --- | --- | --- | --- |
| F01 | P1 | Actividad decide guardar localmente solo con `!online` (`ActivityFormPage.jsx:176–221`); `useOnlineStatus.js:3–4` usa `navigator.onLine`. Una API caída con red activa no entra en esa rama. Patrón equivalente en cultivos y parcelas. | Confirmado en código; reproducción E2E pendiente. |
| F02 | P1 | El usuario reporta que editar perfil no persiste ni informa el resultado. `ProfilePage.jsx:86–114,178–180` ya contiene `PUT`, éxito y error. No hay evidencia suficiente para afirmar si falla validación, petición, renderizado, versión publicada o persistencia API. | Reportado; causa por diagnosticar. |
| F03 | P1 | En iPhone los controles e indicadores del hero se solapan con «Fotografías» y ocupan varias filas. `global.css:370–402,569–602` combina bloque absoluto, indicadores de 44 px y ancho de 11 rem; el ajuste anterior no reservó el espacio necesario. | Visible en captura y consistente con CSS. |
| F04 | P2 | `ConnectionStatus.jsx:28–31` dice que guardar requiere reconexión; `CropsPage.jsx:154` dice que el acceso offline no está habilitado. Ambos contradicen el MVP existente. La captura muestra varias alertas amarillas simultáneas. | Confirmado. |
| F05 | P2 | `RutaProtegida.jsx:36,38` presenta texto suelto al comprobar sesión y otro `main` para el aviso local. `RestaurarSesion.jsx:25–29` usa otra experiencia de restauración. El flujo público no deriva el acceso local limitado del mismo modo que el protegido. | Confirmado; probar apertura en frío de PWA. |
| F06 | P2 | `ProfilePage.jsx:163–205` apila edición, contraseña, accesos, parcelas y logout. `Sidebar.jsx` no dispone de ocultar/mostrar. | Confirmado y reportado. |
| F07 | P2 | Hay filas sin wrapping (`global.css:31`), mínimos rígidos en toolbar (`:108`), acciones anidadas en enlaces y anchos de botones distintos entre enlaces y botones directos. La navegación inferior no reserva safe area de iOS (`navigation.css:24–40`). | Riesgos confirmados en código; localizar cada desbordamiento en render. |
| F08 | P2 | `SyncPage.jsx:15,89` puede mostrar «Todo está al día» antes de leer la cola o tras error de lectura. `syncService.js:228–230` depende de Network Information para Wi-Fi, no disponible en todos los navegadores. | Confirmado; probar Safari/iPhone. |
| F09 | P1 | Riesgos de reconciliación a probar: `syncService.js:101–130` asocia resultados por `idLocal`, y actualiza cola/registro en pasos separados; `offlineData.js:95–102` cachea avances sin la protección de pendientes que aplica a cultivos. | Revisión estática, no pérdida de datos demostrada. |

P1: integridad/persistencia de datos o bloqueo de una tarea principal. P2: usabilidad, accesibilidad y recuperación. P3: ajustes estéticos que no bloquean. El resto del pulido es P3 y no desplaza a F01–F03/F09.

### Lectura de las capturas

- **Actividad:** se ven aviso de acceso local, servidor no disponible, guardado no confirmado y fallo de selector. No permite concluir que no haya Internet: puede existir red con API inaccesible. La interfaz debe explicar el estado una vez y conservar la tarea.
- **Sidebar:** falta un control para liberar espacio; «Cerrar sesión» tiene demasiado peso respecto de la navegación.
- **iPhone instalado:** controles del carrusel y etiquetas compiten por el mismo espacio. Las dimensiones de la captura no sustituyen la medición del viewport CSS, escala de texto, versión de iOS y modo standalone.

## 3. Requisitos funcionales

### RF-01 · Estado de conectividad y acceso

1. Tratar por separado: red del dispositivo, disponibilidad observada de Agro, autorización de la sesión y disponibilidad de datos locales. `navigator.onLine` es una señal, no una prueba de acceso a la API.
2. Usar un estado compartido para no generar diagnósticos contradictorios entre layout y formularios. No crear sondeo continuo ni reintentos de escritura ciegos.
3. Con acceso local vigente y API inaccesible, permitir las operaciones locales admitidas, tanto en modo avión como con Wi-Fi sin acceso a Agro. Reutilizar la partición del usuario actual.
4. Distinguir estados: validando sesión, validada online, acceso local limitado, sin sesión/expirada, API no disponible y datos no disponibles en el dispositivo.
5. Un `401` definitivo exige autenticación. Un `403` no habilita el recurso vía caché. No convertir cualquier error HTTP en permiso para operar offline.
6. Conservar la política vigente de acceso limitado (12 horas sin Recordarme / 7 días con Recordarme, sujeto a disponibilidad del almacenamiento de sesión). Sin conexión no se puede comprobar revocación. No renovar ese plazo a partir de un fallo de red.
7. Apertura de `/` y `/login` con sesión local elegible y shell cacheado debe permitir llegar a `/app`, sin mostrar el login como única salida ni afirmar validación online.

### RF-02 · Persistencia offline y resultados inciertos

| Operación | Alcance que se conserva |
| --- | --- |
| Dashboard, parcelas, cultivos, detalle y catálogos | Lectura de copias obtenidas por esa cuenta; indicar alcance parcial y última actualización cuando se conozca. |
| Parcelas | Alta/edición local y cola conforme al contrato existente. |
| Cultivos | Alta/edición/eliminación local y cola; respetar dependencias y conflictos. |
| Avances | Alta local; sin edición/borrado nuevos. |
| Fotografías | Requieren conexión; no incorporar Blobs offline en esta corrección. |
| Perfil y cambio de contraseña | Online; no introducir una cola nueva de perfil ni almacenar contraseñas. |

- Antes de anunciar «Guardado en este dispositivo», esperar el commit de la transacción conjunta de entidad y operación. Si falla IndexedDB/cuota, conservar el formulario y mostrar error accionable.
- El registro debe aparecer en su lista/detalle local y recuperarse al recargar. Un UUID local no se convierte a `NaN`/`null` como si fuera un ID servidor.
- Si la petición no se envió por desconexión conocida, guardar directamente en local para las operaciones admitidas.
- Si la escritura se envió pero se perdió la respuesta, no afirmar «no se guardó». Conservar el identificador de idempotencia y el resultado incierto; consultar/reconciliar o reenviar con el mismo identificador solo donde el contrato garantice deduplicación.
- No crear otra alta ni otra operación equivalente con un `idLocal` nuevo al pulsar reintentar. Para ediciones/borrados, comprobar las garantías del contrato antes de adoptar un reintento automático.
- No poner en cola como éxito errores de validación, permisos o conflicto; conservar la intención y mostrar la acción necesaria.
- Los formularios deben usar catálogos/datos locales sin exigir éxito del selector online. En actividad, mantener el cultivo actual válido aunque falle la lista adicional.
- Una lectura online no debe sobrescribir cambios locales pendientes ni hacer desaparecer un registro aún no sincronizado.
- Diferenciar «sin registros», «sin copia local» y «no se pudo leer el almacenamiento».

### RF-03 · Sincronización recuperable

- Mantener entidad → cola → petición → resultado → reconciliación por usuario, con estados explícitos pendiente/sincronizando/sincronizado/error/conflicto o sus equivalentes documentados.
- Probar dependencias parcela local → cultivo local → avance y el remapeo de IDs sin perder relaciones.
- Si varias operaciones comparten entidad e `idLocal`, comprobar cómo distinguir sus resultados con el contrato real. No atribuir el primer resultado a todas por defecto; si el contrato no permite correlacionarlas, acordar coalescencia/secuenciación compatible antes de enviar.
- Lotes parciales, falta de resultado y reinicio durante reconciliación no deben borrar ni confirmar operaciones no acreditadas. La recuperación debe ser repetible y no dejar cola «sincronizada» con entidad inaccesible.
- Evitar envíos simultáneos duplicados entre pestañas cuando sea soportado; evaluar y probar el mecanismo actual antes de ampliarlo.
- La UI debe refrescar cola, listas y detalle al recibir resultados, sin obligar a cerrar/reabrir.
- Aplicar preferencias reales. Si Safari no permite determinar Wi-Fi, explicar la limitación y ofrecer sincronización manual; no afirmar detección Wi-Fi ni bloquear silenciosamente para siempre.
- Mostrar carga inicial y fallo de lectura de cola. «Sin cambios pendientes» solo después de lectura exitosa; «Sincronizado» solo tras resultado confirmado. Con cero éxitos y errores, no decir «no hay cambios».
- Logout y cambio de cuenta conservan pendientes de su propietario sin mostrarlos ni enviarlos como otra cuenta. Ofrecer continuar con cierre local consciente de los pendientes, sin obligar a sincronizar con un servidor inaccesible.

### RF-04 · Guardar perfil con feedback verificable

**Diagnóstico previo obligatorio, con cuenta de prueba operada por su titular:**

1. Registrar versión/frontend y entorno API que se está probando; comprobar que la PWA cargó la versión esperada.
2. Verificar si el formulario rechaza antes de la petición (nombre/teléfono), si se envía `PUT /api/perfil`, su estado HTTP y forma de respuesta. No registrar cuerpos con datos personales ni tokens.
3. Contrastar `GET /api/perfil`, `PUT /api/perfil` y `PUT /api/perfil/contrasena` con `src/api/perfil.js` y HU-26. No atribuir al frontend ni al backend una causa sin evidencia.
4. Probar campos opcionales nulos: la implementación actual llama `.trim()` sobre valores del formulario. Normalizar la forma de datos sin inventar valores para encubrir una respuesta inválida.
5. Tras éxito, recargar el perfil con `GET` y volver a abrir la vista. La persistencia se acredita por lectura del servidor, no solo por mezclar el formulario en estado React.

**Comportamiento esperado:**

- Estado de carga con identidad de Agro; formulario utilizable solo con datos coherentes.
- Reutilizar validaciones acordadas. Marcar explícitamente obligatorios; no hacer cambios silenciosos a los requisitos de teléfono/apellidos sin contrastar contrato.
- Mostrar errores por campo y un resumen visible cerca de Guardar; llevar foco al primer campo inválido o al resumen. Ningún submit válido o inválido termina sin feedback.
- Guardando: deshabilitar doble envío, mantener ancho y anunciar progreso. Éxito: mensaje contextual visible y anunciado; error: conservar entradas y permitir corregir/reintentar.
- Si el `PUT` se confirma pero falla el `GET` posterior, decir «Guardado confirmado; no pudimos actualizar la vista» y ofrecer recargar, no afirmar fallo de guardado.
- Si el resultado de escritura es incierto, indicarlo y consultar antes de repetir; no mostrar éxito inventado.
- Actualizar los lugares que muestran datos de cuenta cuando proceda, sin sobrescribir tokens o ampliar acceso offline como efecto secundario de editar el perfil.
- Perfil/contraseña no se guardan offline: explicarlo junto al formulario y conservar solo entradas no sensibles durante el fallo. No persistir secretos; limpiar contraseñas al salir o tras éxito.

## 4. Arquitectura de información propuesta

Tres áreas independientes, no una página con todos los formularios:

| Área | Contenido | Dirección propuesta sin quitar rutas actuales |
| --- | --- | --- |
| Mi perfil | Resumen de identidad y edición de datos personales, un único Guardar. | `/app/perfil` |
| Seguridad | Cambio de contraseña y su feedback, sin formulario de datos personales. | `/app/perfil?seccion=seguridad` |
| Mis parcelas | Listado y alta/edición de parcelas, reutilizando `MisParcelas`. | `/app/perfil?seccion=parcelas` |

- Navegación local de cuenta con enlaces claramente seleccionados, dentro del ancho disponible; solo se monta el formulario del área seleccionada. Atrás/adelante y enlace directo conservan sección.
- Mantener compatibles `/app/perfil#parcelas` y los enlaces existentes: seleccionar el área correspondiente, no dejar un hash sin destino.
- Accesos a instalar la app y ayuda se trasladan a un grupo secundario «Aplicación y ayuda» del menú, no a otro bloque entre formularios.
- Cerrar sesión se ubica en el grupo de cuenta al pie del menú, como acción secundaria, con la advertencia contextual de pendientes al activarlo. No aparece como botón grande al final del perfil.
- En móvil debe existir acceso al mismo grupo de cuenta aunque la sidebar esté oculta. Mantener los cuatro destinos de `BottomNav`; añadir acceso «Menú» en el encabezado autenticado para opciones secundarias.
- Esta organización con query es la propuesta a aprobar. No agregar rutas ni cambiar el mapa P01–P12 sin aprobación. No añadir frameworks de navegación.

## 5. Navegación lateral ocultable

- En escritorio, botón con nombre «Ocultar menú» dentro de la sidebar verde, junto a la marca; se oculta completamente y el contenido recupera ese espacio.
- Con menú oculto permanece un control visible «Mostrar menú» en el encabezado. Ocultar nunca significa perder el control de reapertura. Mantener estado durante navegación; persistir solo preferencia visual si se decide necesario.
- `aria-expanded` y `aria-controls`, foco visible contrastante sobre verde, objetivo mínimo 44 × 44 CSS px. Al ocultar, pasar foco al control de reapertura; no dejar links invisibles en el orden de tabulación.
- En móvil, «Menú» abre drawer modal con fondo, cierre visible, Escape, foco contenido y devolución del foco al disparador. Cerrar al elegir destino; mantener acceso a logout y ayuda. No apilar drawer y otro diálogo.
- Evitar desplazamiento del fondo durante drawer; permitir scroll interior en poca altura. No tapar el contenido ni el teclado con controles fijos.

## 6. Reglas visuales y responsive

### RV-01 · Landing/carrusel

- En móvil, controles en flujo normal en una zona propia después del texto/etiquetas; no anclados absolutamente encima de ellas.
- Anterior, contador y siguiente/pausa se presentan en una fila que quepa. Usar contador en móvil y no montar siete selectores directos redundantes; pausar sigue disponible.
- En escritorio se pueden conservar indicadores directos, con marca visual pequeña centrada dentro de un área táctil de 44 px, sin convertir cada indicador en una barra de ese ancho.
- El hero crece con su contenido; ningún máximo de altura recorta CTA, controles, etiquetas o feedback. Probar texto aumentado y orientación horizontal.
- Mantener imagen y CTA aprobados; respetar movimiento reducido y pausar en interacción. No añadir otra animación para resolver el fallo.

### RV-02 · Layout, formularios y iOS

- Sin scroll horizontal en 320, 360, 375, 390, 414, 768, 800, 801, 1024 y 1440 CSS px. Cubrir especialmente la transición a sidebar (800/801) y tamaños intermedios.
- Adaptar grid/flex a su ancho real después de sidebar y paddings: `min-width: 0`, columnas flexibles y wrapping donde corresponda, sin aplicar `overflow-x: hidden` al body para ocultar el problema.
- Nombres largos, etiquetas, fechas, errores, estados de sincronización y nombres de archivo pueden envolver sin empujar controles.
- En iPhone Safari y standalone: respetar safe areas, altura dinámica y barra de inicio; revisar `viewport-fit=cover` solo con el tratamiento completo de insets.
- Reservar en contenido la altura real de navegación fija más safe area. El botón flotante no se superpone con ella, acciones o campos.
- Inputs con texto legible y tamaño mínimo de 16 px en móvil para evitar zoom de foco de iOS; no bloquear zoom del usuario.
- Un solo `main`, títulos jerárquicos y foco de entrada coherente al cambiar sección. Añadir salto al contenido en la navegación.

### RV-03 · Botones compartidos

- Variantes primaria, secundaria, discreta y destructiva en `BaseButton`/tokens existentes. Altura habitual 44–48 px y texto coherente; botones de icono con área mínima 44 px.
- Escritorio: ancho ajustado al contenido, sin estirar botones secundarios por defecto. Móvil: apilar acciones cuando no quepan; ancho completo solo cuando la composición lo requiera.
- Una acción principal por formulario; Guardar no cambia de ancho al cargar; iconos y texto alineados.
- Una navegación debe ser un enlace con apariencia de botón, no `<a><button>…</button></a>`. Admitir esta composición desde el componente compartido sin duplicar estilos.
- Normalizar enlaces y botones en `form-actions`, avisos, tarjetas y sidebar. Ninguna etiqueta se corta; padding y estados disabled/hover/focus consistentes.
- Contraste AA: 4.5:1 texto normal, 3:1 texto grande y elementos no textuales requeridos. Verificar foco en fondos claros y verdes, no solo cambiar su color.

## 7. Mensajes y arranque de sesión

### RV-04 · Información sin saturación

- Sustituir banners amarillos repetitivos por un indicador global compacto: «Sin conexión · N pendientes» o «Agro no disponible · usando datos del dispositivo», según evidencia.
- Un único resumen de estado por pantalla; detalles de acceso limitado, última validación y pendientes accesibles desde ese indicador y en Sincronización.
- Conservar la advertencia de que el servidor no validó la sesión local; no mostrar «En línea» o «Sincronizado» solo porque hay Wi-Fi.
- Amarillo se reserva para una advertencia que requiere decisión (conflicto, resultado incierto, almacenamiento, salida con pendientes), no para el uso offline normal.
- Fallos de acción permanecen junto a la acción afectada y se anuncian una vez. Evitar repetir lo mismo en layout, tarjeta y campo.
- Retirar «guardar requiere conexión» para operaciones locales admitidas, «offline todavía no habilitado», referencias internas a HU como instrucciones al usuario y «servidor iniciándose» cuando no se ha confirmado esa causa.
- Feedback de éxito discreto, visible y accesible; errores críticos no desaparecen solos. No desactivar todos los mensajes ni esconder errores mediante CSS.

### RV-05 · Comprobación de sesión

- Sustituir la página blanca con texto suelto por una vista compartida de restauración con marca Agro, fondo/superficie del sistema, mensaje breve («Preparando tu espacio…») y estado accesible.
- No mostrar datos privados antes de autorizar la vista; se permite una estructura/skeleton neutra. No afirmar acceso validado mientras se comprueba.
- Si la espera supera 5 segundos, mostrar orientación y opción de recuperación. Definir timeout finito en el cliente; abortar/ignorar respuestas tardías cuando se cancele. Sin demoras artificiales ni login duplicado.
- Una sola transición coherente para restauración pública y ruta protegida; no reintroducir la pantalla en cada navegación interna con sesión ya comprobada sin motivo.
- Ante sesión rechazada, login; ante API inaccesible y acceso local elegible, modo local; sin copia/acceso elegible, explicación y reintento, nunca spinner infinito.
- Respetar movimiento reducido, evitar anuncios repetidos por cada tick y no alterar el plazo de la sesión para embellecer esta pantalla.

## 8. Plan de trabajo original

1. **Reproducir y registrar:** versión publicada/PWA, viewport CSS, estado de red/API, cuenta de prueba sin credenciales en evidencias. Confirmar contrato de perfil y sync; separar fallo del entorno de regresión frontend.
2. **P1 funcional:** pruebas de guardado perfil, política de conectividad, transacciones offline, idempotencia y reconciliación. No resolver primero con copy.
3. **Sistema compartido:** tokens de dimensiones/foco, botones/enlaces, feedback, carga de sesión, indicador de conectividad y layout seguro para texto largo.
4. **Navegación y cuenta:** sidebar ocultable, menú móvil, las tres secciones, compatibilidad de enlaces y protección de formularios con cambios sin guardar.
5. **Responsive por vista:** landing; acceso/registro/recuperación/restablecimiento; dashboard; lista/alta/edición/detalle de cultivos; actividad/fotos; sincronización; cada área de cuenta; 404.
6. **Validación:** capturas antes/después por bloque, dispositivos y pruebas siguientes; entregar pendientes reales. No promover a producción solo por build exitoso.

**Archivos candidatos (no modificados por esta spec):** `src/auth/{RutaProtegida,RestaurarSesion,autenticacion,sesion}`, `src/hooks/useOnlineStatus.js`, `src/api/{cliente,perfil,sincronizacion}`, `src/storage/{agroDb,offlineData,syncService}`, `src/layouts/AppLayout.jsx`, `src/components/{ui,navigation,parcelas}`, páginas afectadas, estilos, pruebas y configuración PWA solo si la reproducción lo exige.

**Git:** rama comprobada al escribir e implementar: `Sprint9_Alejandro_Offline`; el pulido previo llegó a `main` por PR #59–#62. La propuesta original de una rama `fix/ux-offline-perfil-responsive` no se ejecutó: la petición posterior de implementar se trabajó en la rama existente, sin crear sprint, cambiar ramas, commits, merges, pushes ni despliegues durante esa implementación. En la publicación Git posterior, el usuario autorizó commit/push/PR y aclaró el destino: `Sprint9_Alejandro_Offline` → `Sprint10` → `develop` → `release` → `main`. Se conserva el nombre de la rama; no se usa `Sprint9` como integración de esta entrega ni se fusionan PRs sin autorización adicional.

## 9. Pruebas y criterios de aceptación

### Funcionales con cuenta de prueba y API/base disponibles

| Caso | Resultado exigido |
| --- | --- |
| Perfil válido: editar, guardar, recargar y reabrir | Feedback visible; `GET` posterior conserva los cambios. |
| Perfil inválido, opcionales nulos, `400`, `401`, `403`, `500/503`, pérdida de respuesta | Mensaje correcto sin excepción silenciosa, falso éxito o pérdida de entradas no sensibles. |
| Contraseña correcta/incorrecta, validación y salida de Seguridad | Feedback contextual; no se persisten secretos. |
| Modo avión tras login y datos cacheados | Leer y guardar operaciones MVP; reabrir y comprobar entidad + cola del mismo usuario. |
| Wi-Fi activo con API inaccesible, DNS/CORS/fallo de red, timeout o `503` | No confundir autorización ni afirmar éxito; operaciones aptas pueden quedar locales con tratamiento seguro del resultado incierto. |
| Primera apertura sin sesión/caché, o acceso local vencido | No acceso inventado ni datos de otra cuenta; recuperación explícita. |
| Parcela nueva local → cultivo nuevo local → avance; editar antes de sync | IDs/dependencias válidos, sin `NaN`, duplicados ni pérdida al reconectar. |
| Resultado incierto y reintento; lote >100; éxito parcial/conflicto; reinicio a mitad | Reconciliación consistente y estado correcto por operación. |
| Caché online frente a cambios locales, cuota agotada/IndexedDB rechazado | No sobrescritura de pendientes ni confirmación prematura. |
| Dos pestañas, logout con pendientes, cambio de cuenta | Sin doble envío indebido; aislamiento y recuperación de la cola del propietario. |
| Sincronización inicial, error de lectura, Wi-Fi indetectable en Safari | Nunca «todo al día» sin lectura; limitación explícita y alternativa manual. |
| Arranque frío PWA tras cerrar/reabrir, online/offline; actualización SW con pendientes | Shell y sesión coherentes; ninguna limpieza o actualización pierde registros. |

No realizar mutaciones de prueba en datos reales ajenos. Usar entorno y datos de prueba aprobados, anotando registros creados y su limpieza segura.

### Visuales y accesibilidad

- Recorrer todas las rutas actuales y áreas propuestas en móvil/escritorio: carga, listo, vacío, validación, error y offline cuando aplique.
- Capturas a 390 y 1440 px por vista; comprobar límites y tamaños intermedios indicados en RV-02. Medir `scrollWidth` frente a `clientWidth` en cada estado.
- iPhone real Safari y PWA instalada: hero/carrusel, navegación, safe areas, teclado abierto, texto largo, giro y restauración. No usar solo emulación Chromium para dar por validado iOS.
- Abrir/ocultar/reabrir menú con mouse, tacto y teclado; cambiar de sección, Atrás/Adelante, enlace antiguo a parcelas y confirmación de cambios no guardados.
- Zoom 200 %, reflow a 320 CSS px y equivalencia a 400 % desde 1280 px, foco visible, nombres accesibles, movimiento reducido y anuncios sin duplicación.
- Sin solapamiento del carrusel, indicadores en varias filas móviles, scroll horizontal, acciones cortadas o botón cubierto por la barra de inicio.

### Validación técnica y puerta de entrega

- En implementación: `npm run build`, `node --test`, `git diff --check` y lint solo si existe. Las pruebas unitarias no sustituyen IndexedDB real, API ni Safari.
- Añadir pruebas de regresión en la infraestructura existente; nuevas dependencias de navegador/test requieren explicar necesidad y aprobación.
- No usar un backend falso dentro de este frontend. Dobles aislados de pruebas no acreditan la integración real ni se publican como servicio.
- Cada bloque debe registrar: escenario, entorno/versión, evidencia, resultado y pendiente. Fallos no reproducibles quedan abiertos, no «resueltos por inspección».
- No aceptar P1 abiertos, mutaciones sin feedback ni pérdida/duplicación de datos. Si API/base no están disponibles, la validación E2E sigue bloqueada y no se declara lista la corrección completa.

## 10. Pendientes de aprobación / entorno

1. Aprobar secciones de cuenta con query, menú ocultable y drawer móvil; sin un rediseño de identidad.
2. Destino Git resuelto posteriormente por el usuario: conservar `Sprint9_Alejandro_Offline` y abrir el PR hacia `Sprint10`; después, `develop` → `release` → `main` conforme avancen las integraciones. La publicación se autorizó en una tarea posterior, no en la auditoría documental.
3. Confirmar entorno backend y base de prueba operativos. El `503` observado previamente en la API local se diagnosticó como falta de conexión a PostgreSQL; verificar de nuevo al implementar. No extrapolar ese diagnóstico al backend publicado.
4. Confirmar persistencia/perfil e idempotencia/correlación del contrato desplegado; resolver con el equipo backend lo que no garantice.
5. Obtener versión de iOS y viewport/configuración de texto del iPhone para reproducir, sin pedir contraseña ni tokens.

## 11. Implementación y evidencia local · 2026-12-01

### Cambios realizados

- Estado observado de API compartido con formularios y un indicador global desplegable. No hay sondeo continuo. Un fallo de disponibilidad no equivale a autorización; `401/403`, validación, conflicto y errores de almacenamiento no se convierten en permiso para leer caché.
- Restauración compartida entre público/protegido, recuperación a los 5 segundos, timeout HTTP de 20 segundos y límite de comprobación de 25 segundos. Acceso local elegible desde `/` y `/login`; conserva el plazo existente y no renueva ese plazo por editar el perfil. Reconectar no desmonta innecesariamente una tarea ya autorizada.
- Altas con `idLocal` estable y resultado incierto persistido cuando es posible. Las ediciones/eliminaciones enviadas sin resultado confirmado se conservan para revisión y no se reenvían a ciegas. Sin commit de IndexedDB no se anuncia guardado local.
- Caché y pendientes se combinan sin sobrescribir cambios, incluidos avances. Selección/reclamación de cola atómica; un solo resultado por `idLocal` en cada lote, dependencias y máximo 100. Reconciliación de entidad, relaciones e indicador de cola en una transacción por resultado. Resultados ausentes/ambiguos no confirman operaciones.
- Web Locks coordina envíos cuando está disponible. Sin soporte, automático desactivado y advertencia de usar una sola pestaña para el envío manual. Wi-Fi indetectable se explica y admite autorización manual.
- Perfil normaliza opcionales nulos, valida nombre/teléfono conforme a HU-26 y contrasta `PUT` con `GET`, sin mezclar el formulario como prueba de persistencia. Un `PUT` confirmado seguido de lectura fallida conserva explícitamente la confirmación. Contraseñas solo en memoria del formulario.
- Cuenta separada mediante query, compatibilidad con `#parcelas`, aviso de cambios sin guardar, sidebar ocultable y drawer móvil con diálogo nativo, Escape, bloqueo de fondo y devolución de foco. Logout ofrece conservar pendientes y no borra la sesión de una cuenta distinta iniciada durante su espera.
- Carrusel móvil en flujo normal con contador y sin montar selectores directos; reflow de grids/acciones, enlaces sin botones anidados, safe areas, inputs móviles a 16 px y salto al contenido. Sin cambios al mapa de rutas ni al fallback SPA.

### Verificaciones reproducibles

Última ejecución local: Windows, Node `24.16.0`, Vite `7.3.6` y Chrome `158.0.8127.88`. `npm run build` correcto; `node --test` **58/58**; `git diff --check` sin errores. No existe script lint. No se modificó la versión de Node declarada por el proyecto (`20.x`); falta repetir en ese entorno/CI.

La última ejecución de navegador generó `mediciones.json`, `resultados.json` y capturas en la carpeta temporal `opencode/agro-ux-1796149884915`. Incluye recuperar la lectura del perfil sin repetir el `PUT`, redirección pública con acceso local elegible y bloqueo tras vencer el plazo.

| Escenario | Entorno / evidencia | Resultado y límite |
| --- | --- | --- |
| Validaciones, autorizaciones, acceso local, timeout, correlación, dependencias, commit/aborto e identidad | `node --test`; incluye `tests/correccionesOfflinePerfil.test.js` | Pruebas aisladas; no acreditan backend desplegado. |
| Responsive de 17 vistas/áreas | Chrome headless local con Vite; 320, 360, 375, 390, 414, 768, 800, 801, 1024 y 1440 px | 170 mediciones sin scroll horizontal, un `main` por vista y cero botones anidados. Capturas a 390/1440. |
| Perfil: opcionales nulos, `PUT` + `GET`, `PUT` confirmado/lectura fallida | Dobles aislados **en el navegador**, sin servicio backend ni cuenta real | Feedback comprobado. No diagnostica la causa del fallo reportado en producción. |
| Menú: ocultar/reabrir, Escape y foco móvil | Chrome, diálogo nativo | Se detectó y corrigió la devolución prematura del foco mientras el fondo seguía inerte. |
| Parcela local → cultivo local → avance; editar antes del envío | IndexedDB nativo en perfil desechable de Chrome; reconciliación con resultados de prueba | Coalescencia de la creación, remapeo, aislamiento por cuenta y protección de avance pendiente comprobados. No es sincronización contra API. |
| Reapertura y acceso público elegible/vencido | Señal de red controlada en el navegador de prueba; recarga con IndexedDB nativo | Cola recuperable tras recarga; sin acreditar shell/service worker sin red real. |

Ejecutar con Vite ya iniciado:

```sh
node scripts/verificar-correcciones-ux.mjs http://127.0.0.1:5174
```

El script no agrega dependencias: usa Chrome instalado y CDP. Crea un perfil desechable y guarda capturas/JSON fuera del repositorio, bajo el directorio temporal `opencode/agro-ux-*`. No usa credenciales, datos personales reales ni mutaciones contra la API. La salida indica la carpeta exacta.
La herramienta de navegador requiere `WebSocket` global de Node; se ejecutó con Node 24. No forma parte de la compilación ni cambia las dependencias de la aplicación.

### Puerta de entrega todavía abierta

- **RF-04:** faltan versión publicada/PWA y diagnóstico con cuenta de prueba operada por su titular, HTTP real de `GET/PUT` y persistencia al reabrir. Se corrigió la excepción por opcionales nulos; no se atribuye a ella toda la incidencia reportada.
- **RF-02/03:** confirmar en el contrato desplegado deduplicación de altas, correlación, conflictos y consulta de resultados de ediciones/borrados inciertos. Estas operaciones y errores confirmados quedan visibles para atención; no se inventa un reintento seguro ni una resolución automática de conflicto. Probar lotes parciales/>100, interrupción durante commit y varias pestañas contra API de prueba.
- **PWA/iOS:** pendientes Safari/iPhone real, modo standalone, teclado, safe areas físicas, zoom/texto aumentado, actualización SW con pendientes y arranque frío con shell cacheado y red realmente desconectada.
- **Almacenamiento:** las pruebas aisladas cubren rechazo/aborto; falta inducir cuota agotada y recuperación en dispositivos reales.
- No declarar la corrección completa lista para producción mientras estas comprobaciones P1 y de entorno sigan abiertas.
