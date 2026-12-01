# Spec — Validaciones transversales de formularios

**Fecha:** 2026-12-01.\
**Estado:** implementación local conservadora de reglas confirmadas y regresión frontend verificada; decisiones de contrato pendientes (sección 12).\
**Base revisada:** árbol de trabajo local de `Sprint9_Alejandro_Offline`, incluidos los cambios locales preexistentes. No representa necesariamente la versión desplegada.\
**Alcance:** todas las rutas de `src/App.jsx`, formularios anidados, filtros, selectores y archivos. No modifica diseño, rutas, API, ramas ni dependencias.

## 1. Objetivo y límites

Evitar que los formularios envíen o guarden localmente datos incompatibles con su significado: números en nombres de personas, letras en cantidades, espacios en contraseñas nuevas, correos con formato inválido, fechas imposibles y selecciones inexistentes.

No aplicar una regla genérica de «solo letras» a todos los campos llamados `nombre`: `Parcela 2`, `Maíz lote 3`, `Híbrido H-48`, `NPK 20-20-20` y `20 de Noviembre` son valores agrícolas o geográficos legítimos.

- La auditoría original fue documental. La implementación posterior autorizada se registra en la sección 12; no convierte propuestas pendientes en contrato de API.
- El servidor sigue siendo la autoridad de validación, permisos, unicidad y existencia. Una validación local no es una barrera de seguridad ni acredita que un correo exista.
- Este repositorio solo contiene frontend: no implementar ni simular un servicio backend.
- Las reglas marcadas **pendiente de contrato** son propuestas, no límites confirmados de la API. Resolverlas antes de activar restricciones que afecten cuentas o datos existentes.
- No crear campos nuevos, como fecha de nacimiento en perfil, ni convertir opcionales en obligatorios por esta tarea.

## 2. Cobertura de vistas

| Ruta / área | Entradas revisadas | Acción |
| --- | --- | --- |
| `/`, contacto desplegable | Nombre completo, correo, asunto, mensaje | Completar validación de persona, límites y catálogo de asuntos. |
| `/registro` | Nombre, ambos apellidos, teléfono, correo, nacimiento, contraseña, confirmación, términos | Reforzar formato y consistencia; conservar opcionales. |
| `/login` | Correo, contraseña, mostrar contraseña, recordarme | Compartir correo; definir compatibilidad de contraseñas existentes. Los dos checkboxes no requieren restricciones de texto. |
| `/recuperar` | Correo | Compartir formato/límite y conservar respuesta que no enumera cuentas. |
| `/restablecer` | Nueva contraseña, confirmación; token en URL | Compartir política de contraseña nueva; tratar token como opaco. |
| `/app` | Sin captura de datos | No agregar validaciones a tarjetas o enlaces del dashboard. |
| `/app/cultivos` | Búsqueda, tipo, botones de estado/pendientes, paginación | Validar consulta y selecciones sin exigir «solo letras». |
| `/app/cultivos/nuevo` | Nombre, tipo, variedad, siembra, parcela, observaciones, portada | Validación compartida de cultivo, fecha real, catálogo/relación y archivo. |
| `/app/cultivos/:cropId/editar` | Los anteriores más estado y cosecha | Mismas reglas de alta y validación cruzada de fechas/estado. |
| `/app/cultivos/:cropId` | Sin campos editables; confirmación de borrado por botones | Validar contexto/ID. No inventar una entrada de texto para confirmar. |
| `/app/cultivos/:cropId/actividad` | Cultivo, tipo, fecha, descripción; duración/método o producto/cantidad/unidad | Reforzar número léxico, campos condicionales, fecha y catálogo. |
| `/app/actividades/:activityId/fotos?cultivo=…` | Cámara y galería | Validar archivo real y relación cultivo–avance, además de límites actuales. |
| `/app/sincronizacion` | `sincronizarAuto`, `soloWifi` | Booleanos reales y claves conocidas; no requieren reglas alfabéticas/numéricas. Validar operaciones de cola, no solo preferencias. |
| `/app/perfil` | Nombre, apellidos, teléfono, comunidad/municipio; correo y rol de solo lectura | Compartir reglas de persona/teléfono; no enviar correo ni rol como editables. |
| `/app/perfil?seccion=seguridad` | Contraseña actual, nueva, confirmación | Unificar contraseña nueva; conservar compatibilidad de la actual. |
| `/app/perfil?seccion=parcelas` | Alta/edición: nombre, superficie, ubicación/referencia | Conservar la buena regla numérica existente y mejorar normalización/mensajes. |
| `/inicio`, `*` y pantallas de sesión | Redirección, 404 y acciones de sesión; sin captura | Sin validaciones nuevas de formulario. Las secciones desconocidas de perfil conservan el fallback actual. |

`#parcelas` es un acceso heredado que redirige al área de parcelas. Los componentes de navegación, instalación PWA y layout no incorporan otros campos de datos en el código revisado.

## 3. Hallazgos verificables

Referencias de línea correspondientes al árbol local en la fecha de revisión.

| ID | Evidencia | Validación actual / vacío |
| --- | --- | --- |
| V01 | `src/pages/RegisterPage.jsx:14–32` | Nombre y apellido paterno: obligatorio, mínimo 2 caracteres, máximo 60; **no verifica letras**. Apellido materno: solo máximo 60. Números y símbolos pueden superar la validación JS. |
| V02 | `src/components/perfil/reglasPerfil.js:19–24`; `src/pages/ProfilePage.jsx:119–125` | Solo exige nombre no vacío y teléfono de 10 dígitos. No valida formato de nombres/apellidos ni límites de texto; salvo teléfono, la UI tampoco fija máximos. |
| V03 | `src/components/contacto/FormularioContacto.jsx:11–18,89–94` | Nombre solo obligatorio; máximos de nombre 120 y correo 254 solo en HTML. Asunto no se contrasta con las opciones. Mensaje sí tiene máximo JS de 1000. |
| V04 | `src/pages/RegisterPage.jsx:28–31`; `src/pages/LoginPage.jsx:26,40`; `src/pages/PasswordResetPage.jsx:23–26`; `src/pages/ProfilePage.jsx:147–150` | Registro exige 8–72, restablecer/seguridad solo mínimo 8 y login solo presencia. **Ninguno rechaza espacios**. Ocho espacios superan la regla actual de contraseña nueva si la confirmación coincide. |
| V05 | Registro, login, contacto y recuperación, en sus funciones de validación | Repiten `^[^\s@]+@[^\s@]+\.[^\s@]+$`: detecta errores básicos, pero permite, por ejemplo, `a..b@dominio.com` o `a@-dominio.com`. Máximos dispares: 150 en registro, 254 HTML en contacto y ninguno explícito en login/recuperación. |
| V06 | `src/components/cultivos/reglasActividad.js:13–20` | `Number()` acepta notación científica y hexadecimal; el entero resultante puede pasar como duración. Método, producto y unidad solo se comprueban como no vacíos. Descripción no tiene máximo JS. |
| V07 | `src/components/cultivos/reglasCultivo.js:9–12`; `reglasEdicionCultivo.js:11–22`; `reglasActividad.js:5–8`; `src/pages/RegisterPage.jsx:25–27` | Se comprueba presencia y orden de cadenas de fecha, no fecha calendario real. Tipos y parcelas se comprueban como no vacíos, no como miembros del catálogo. Edición sí restringe los tres estados. |
| V08 | `src/components/parcelas/reglasParcela.js:1–9` | Superficie **ya rechaza letras, exponentes, negativos, cero y más de 2 decimales**, con máximo 999999.99. No necesita sustituirse por una prohibición general de teclado. El mensaje no explica rango/precisión. |
| V09 | `src/pages/PhotosPage.jsx:75–93`; `SelectorFotoPortada.jsx:20–33`; `comprimirFotografia.js:39–42` | Ya hay MIME declarado, tamaño y límite de cinco evidencias. Falta firma/decodificación consistente: archivos de hasta 1 MiB salen de compresión sin intentar decodificarlos. |
| V10 | `src/components/ui/BaseField.jsx:3–9`; textareas de cultivo/contacto | `BaseField` ya asocia errores. Los textareas manuales asocian ayuda/contador, pero no el mensaje de error mediante su ID. Validación y foco tienen comportamientos diferentes entre formularios. |
| V11 | `src/storage/syncService.js:111–134` | El envío de lotes toma `item.data` sin ejecutar reglas de dominio compartidas. Necesita una estrategia para datos antiguos/inválidos sin perder cola ni alterar reintentos inciertos. |

### Comprobación local sin API

Se ejecutaron las funciones puras existentes con datos sintéticos, sin escribir en almacenamiento:

| Caso | Resultado actual |
| --- | --- |
| Perfil: nombre `123`, paterno `456`, materno `@@@`, teléfono de 10 dígitos | `{}`: no detecta errores. |
| Riego: duración `1e2`, método `123` | `{}`. |
| Fertilización: cantidad `0x10`, unidad `123` | `{}`. |
| Actividad: descripción de 1001 caracteres | `{}`. |
| Alta y edición de cultivo: siembra `2026-02-31`, IDs no existentes en catálogo | `{}` con hoy fijado en `2026-12-01`. |
| Parcela: superficie `abc` | Error de superficie, como corresponde. |

Estos resultados prueban vacíos de los validadores JS, no que el navegador permita todos esos valores por teclado ni que la API los acepte. Registro, login, contacto y recuperación se revisaron estáticamente; no se enviaron formularios a la API.

## 4. Reglas comunes

### R01 — Separar entrada, normalización y validación

1. Validar el valor completo también al enviar, antes de `Number()`, crear fechas, llamar a API o escribir en IndexedDB. `required`, `maxLength`, `min`, `step`, `type` e `inputMode` complementan, no reemplazan, las reglas JS; varios formularios usan `noValidate`.
2. Texto de una línea: recortar espacios exteriores; en nombres de personas, normalizar a NFC y colapsar espacios horizontales repetidos a un espacio común. No convertir tabulaciones/saltos de línea o controles invisibles en datos válidos.
3. Espacios interiores se permiten cuando tienen significado: nombres compuestos, ubicaciones y texto libre. Rechazar controles no imprimibles; en textos multilínea admitir saltos de línea y tabulaciones, pero rechazar NUL y controles de dirección/invisibles que oculten el contenido.
4. No recortar, normalizar Unicode, cambiar mayúsculas, truncar ni quitar caracteres de contraseñas o tokens.
5. No filtrar silenciosamente: `Ana2` no se transforma en `Ana` y `12abc` no se transforma en `12`. Mostrar error y permitir corregir. No impedir pegar, autocompletar, usar gestores de contraseñas o composición IME.
6. Validar opcionales solo si conservan contenido tras normalización. Mantener `null`/cadena vacía según el payload actual de cada endpoint, especialmente perfil; no cambiar el contrato por homogeneizarlo.
7. Revalidar máximos en JS, además de HTML, con la misma métrica. Actualmente el proyecto usa `String.length` (unidades UTF-16); confirmar equivalencia con backend antes de cambiarla. No truncar para hacer pasar un máximo.
8. Validación no sustituye el escape al renderizar: seguir mostrando texto como texto con React, sin introducir `dangerouslySetInnerHTML`.

### R02 — Nombres de personas

Aplicación: registro, perfil y nombre completo de contacto; **no** nombres de cultivos/parcelas/productos.

- Admitir letras Unicode y marcas combinantes vinculadas a letras, incluidas `ñ` y vocales acentuadas.
- Admitir espacios simples entre palabras, guion y apóstrofos recto/curvo dentro de nombres compuestos: `María José`, `Muñoz`, `De la Cruz`, `Ana-María`, `O’Neill`.
- Rechazar dígitos ASCII o Unicode, emojis, `@`, `_`, símbolos sueltos y cadenas compuestas solo por separadores. Guion/apóstrofo deben estar entre grupos de letras.
- Conservar mayúsculas y acentos. No usar `[A-Za-z]` como única definición de letra.
- Registro: mantener mínimo 2 y máximo 60 para nombre y paterno; proponer mínimo 2 para materno si se completa. Perfil: proponer los mismos límites por campo, sin cambiar su obligatoriedad actual. Contacto: proponer mínimo 2 y mantener máximo 120.
- El mínimo de 2 para opcionales/perfil/contacto es una **propuesta de producto**: confirmar el tratamiento de nombres legales de una letra e iniciales con punto antes de activarlo. No exigir dos palabras ni dos apellidos.
- Mensaje de formato: «Usa letras; se permiten acentos, espacios entre palabras, guion y apóstrofo. No uses números».

### R03 — Teléfono

- Cadena de exactamente 10 dígitos ASCII `[0-9]`; no convertir a número ni perder ceros iniciales.
- Se permite recorte exterior, como ocurre hoy; no se aceptan espacios interiores, letras, guiones, signos, decimales ni notación científica. No eliminar un prefijo `+52` automáticamente.
- Registro: opcional. Perfil: obligatorio según HU-26 y código actual. No cambiar esta diferencia sin acuerdo.
- Conservar `type="tel"`, `inputMode="numeric"` y `autoComplete="tel"`. El teclado numérico no valida el contenido.
- Mensaje: «Ingresa 10 dígitos, sin espacios interiores, letras, prefijo ni guiones».

### R04 — Correo electrónico

- Compartir un único validador de formato entre registro, login, recuperar y contacto; permitir límites configurados por contexto.
- Recortar espacios exteriores. Rechazar espacios interiores, controles, múltiples `@`, parte local/dominio vacíos y puntos consecutivos.
- Política de formato propuesta: dirección habitual sin comillas ni comentarios; parte local tipo dot-atom, máximo 64 caracteres, sin punto inicial/final; aceptar alias `+`, guion, apóstrofo y demás caracteres ASCII válidos de dot-atom, no solo letras y números.
- Dominio con al menos un punto, etiquetas no vacías de hasta 63 caracteres, letras ASCII/dígitos/guiones, sin guion al inicio/final. Admitir dominios largos y subdominios, no imponer «TLD de 2–4 letras» ni lista de proveedores.
- Conservar la parte local y no convertir toda la dirección a minúsculas. El dominio puede normalizarse a minúsculas. Unicode en parte local/dominio requiere acordar SMTPUTF8/IDNA con backend; no prometer soporte no verificado. Punycode ASCII que cumpla las reglas es admisible.
- Máximos base: **150** para registro; **254** para contacto. Para login/recuperación, adoptar el máximo de las cuentas realmente soportadas por backend; **150 es objetivo propuesto**, no restricción retroactiva confirmada.
- No consultar DNS ni enviar correos desde el frontend para decidir validez. Existencia, entrega y propiedad solo pueden comprobarse mediante servicios del backend.
- Mensaje: «Escribe un correo válido, por ejemplo nombre@dominio.com, sin espacios interiores».

### R05 — Contraseñas y confirmación

**Contraseña nueva** en registro, restablecer y seguridad:

- Política objetivo compartida: **8–72 caracteres y ningún carácter de espacio en blanco**. Rechazar espacio normal, tabulación, salto de línea, NBSP y espacios Unicode; rechazar también controles/caracteres invisibles de formato.
- Letras, números y símbolos visibles son admisibles. No añadir exigencias de mayúscula, número o símbolo no acordadas; prohibir espacios es una decisión solicitada para Agro, no una regla universal de seguridad.
- Nunca usar `.trim()` ni borrar espacios para que la contraseña pase. Mostrar «La contraseña no puede contener espacios ni caracteres invisibles».
- Confirmación obligatoria, misma política de longitud/espacios y coincidencia exacta; no enviarla al endpoint si no forma parte del contrato.
- Compartir ayuda visible «Entre 8 y 72 caracteres, sin espacios»; agregar máximo JS en restablecer/seguridad. No truncar silenciosamente entradas demasiado largas; informar el error.
- **Pendiente de contrato:** confirmar 72 y su métrica (caracteres o bytes) en todos los endpoints. Registro ya usa 72 en frontend, lo que no prueba el límite del algoritmo del servidor.

**Contraseña actual / login:**

- Conservar el valor exactamente y comprobar presencia. La política solicitada sin espacios debe ser consistente con las cuentas existentes antes de bloquear el envío.
- Si backend confirma que ninguna credencial vigente admite espacios, aplicar también el rechazo local en login y contraseña actual.
- Si hay cuentas anteriores con espacios o política distinta, permitir autenticarlas con su valor exacto y aplicar la regla nueva al cambiar/restablecer. No bloquearlas ni introducir un mínimo/máximo retroactivo sin plan de migración.
- No almacenar secretos en localStorage, sessionStorage, IndexedDB, cola, logs ni evidencias; solo estado efímero del formulario. Conservar la limpieza de contraseña al salir/éxito y los controles actuales de resultado incierto.

### R06 — Números

Validar primero la cadena decimal completa, después convertir y comprobar finitud/rango. No usar `parseInt`/`parseFloat` para aceptar prefijos ni `Number()` como única validación.

| Campo | Regla requerida | Mensaje |
| --- | --- | --- |
| `superficieHa` | Conservar decimal positivo, punto decimal, 1–2 decimales si hay fracción, `0 < valor <= 999999.99`; sin letras, espacios interiores, signos, exponentes, hexadecimal ni separadores de miles. | «Ingresa una superficie mayor que 0 y hasta 999999.99 ha, con máximo 2 decimales; usa punto». |
| `duracionMin` | Solo dígitos, entero positivo y seguro para JavaScript (`Number.isSafeInteger`). Rechazar `1.5`, `1.0`, `1e2`, `0x10`, `+2` y `-2` aunque su conversión produzca un entero positivo. Máximo de negocio/tipo API pendiente. | «Ingresa minutos enteros mayores que 0, sin letras ni decimales». |
| `cantidad` | Decimal positivo finito con dígitos a ambos lados del punto si existe; sin letras, exponentes, hexadecimal, signos ni espacios interiores. Precisión y máximo de negocio pendientes; rechazar pérdida de representación fuera del rango numérico seguro. | «Ingresa una cantidad mayor que 0, sin letras; usa punto para decimales». |

Se permite recortar espacios exteriores, no interiores. `0`, vacío, `NaN` e infinito no son cantidades positivas. La coma decimal se rechaza con orientación para usar punto: no transformarla automáticamente, pues `1,000` sería ambiguo. Si se decide admitir coma, debe especificarse y probarse la normalización antes.

La UI de cantidad actualmente usa `min="0.01"` pero el validador/HU-19 aceptan cualquier valor `> 0`. Base propuesta: conservar `> 0` y alinear la ayuda/control; **no inventar mínimo 0.01 ni dos decimales** sin confirmar unidad y contrato.

### R07 — Fechas reales y dependencias

- Verificar formato completo `YYYY-MM-DD` y que año, mes y día existan (incluidos bisiestos), sin permitir que `Date` normalice `2026-02-31` a marzo.
- Registro/nacimiento: mantener desde `1900-01-01` hasta antes de hoy. No agregar mayoría de edad sin requisito.
- Siembra: fecha real no posterior a hoy. No imponer un mínimo de año agrícola no acordado.
- Actividad: `fechaSiembra <= fecha <= hoy`.
- Cosecha: obligatoria solo si estado `finalizado`; `fechaSiembra <= fechaCosecha <= hoy`. En otros estados, enviar `null`, como actualmente.
- Usar una sola noción de «hoy», consistente con `fechaActualMexico()` (`America/Mexico_City`), y confirmarla con backend. No mezclar UTC en nacimiento con día mexicano en cultivos.
- No convertir una actividad a ISO hasta validar fecha y contexto. Mantener el formato acordado del payload.
- Al editar siembra, confirmar con backend restricciones por avances ya existentes. No inferir que el cliente puede verificar todo el historial con una copia parcial offline.
- Tokens de recuperación: comprobar presencia no vacía, sin recortar/reescribir; no inventar regex de JWT/UUID. Vigencia, firma y uso único corresponden al backend.

### R08 — Selectores, IDs y relaciones

- Un `select` requerido no se valida solo con `Boolean(valor)`: debe pertenecer al catálogo disponible para ese contexto.
- Tipos de cultivo y actividad: ID existente del catálogo cargado/copia autorizada; obtener los campos condicionales del tipo real, no de una cadena arbitraria.
- Parcela/cultivo: debe existir en la lista/detalle de la cuenta. Permitir IDs de servidor positivos seguros y referencias locales conocidas del usuario; **no convertir todos los IDs a «solo números»**, porque offline usa identificadores locales.
- Cultivo de actividad: detalle cargado y estado activo; impedir guardar con contexto fallido/inactivo incluso si se invoca el handler sin usar el botón.
- Un catálogo no disponible no equivale a selección inválida: explicar que debe cargarse o usarse la copia local elegible, sin inventar opciones ni otorgar acceso offline.
- Estado de cultivo: mantener lista cerrada `activo`, `finalizado`, `perdido`.
- Asunto de contacto: vacío o exactamente `Consulta`, `Sugerencia`, `Problema técnico`, `Otro`.
- IDs de URL/query: validar forma/contexto antes de mutar; rechazar IDs desconocidos sin solicitudes de escritura. Para fotos exigir IDs de servidor y relación avance–cultivo confirmada; las fotografías no se encolan offline.
- Autorización, pertenencia vigente, duplicados y catálogos obsoletos se vuelven a comprobar en servidor. No afirmar unicidad solo porque la caché no contiene el nombre.

## 5. Matriz específica por campo no cubierto por persona/correo/contraseña

| Vista / campo | Regla de contenido y longitud | Situación / acción |
| --- | --- | --- |
| Registro / `aceptaTerminos` | Debe ser booleano `true`. | Mantener regla actual, validar el tipo además del valor. |
| Perfil / `comunidadMunicipio` | Opcional; texto geográfico con letras, números, espacios y puntuación legítima (`20 de Noviembre`). Una línea, sin controles. | No restringir a solo letras. Máximo propuesto 150, pendiente de contrato. |
| Perfil / `correo`, `rol` | Solo lectura; fuera del payload de edición. | Conservar. Datos de respuesta anómalos no se corrigen enviándolos como edición. |
| Parcela alta/edición / `nombre` | Obligatorio, máximo 80; letras, números, espacios y puntuación visible legítima. | Mantener límites JS, normalizar extremos y rechazar valor solo blanco/control. No exigir dos letras. |
| Parcela / `ubicacionReferencia` | Opcional, máximo 150; permitir direcciones, números, `#`, `/`, guion, coma, punto. | Mantener máximo JS. No aplicar regex de nombre de persona. |
| Cultivo alta/edición / `nombre` | Obligatorio, máximo 80; admitir letras/números/espacios y puntuación visible legítima. | Compartir alta/edición; no excluir lotes numerados. |
| Cultivo / `variedad` | Opcional, máximo 80; alfanumérico y puntuación de variedades (`H-48`). | Ya hay máximo JS; no prohibir números ni guion. |
| Cultivo / `observaciones` | Opcional, máximo 300; texto libre multilínea, números y puntuación. | Ya hay máximo JS; no colapsar saltos de línea. Asociar error/ayuda accesibles. |
| Cultivos / `buscar` | Opcional, máximo 80, trim de extremos, letras/números/puntuación; vacío equivale a sin búsqueda. | Mantener debounce. Máximo también en lógica; no exigir mínimo de caracteres. No consultar por controles invisibles. |
| Cultivos / filtros y página | Tipo conocido o todos; estados conocidos o todos; pendientes booleano; página entera `>= 1`, tamaño actual 20. | Conservar controles/paginación. No son campos de entrada numérica manual. |
| Actividad / `descripcion` | Obligatoria tras trim, máximo 1000; texto libre multilínea, permite cifras y signos. | Agregar máximo JS, no solo `maxLength`. |
| Riego / `metodoRiego` | Obligatorio solo para riego; texto con letras y espacios, admite puntuación/términos técnicos como `Microaspersión 2 líneas`; rechazar valor puramente numérico o solo símbolos. | No convertirlo en catálogo ni exigir solo letras. Máximo propuesto 60, pendiente de contrato. |
| Fertilización / `producto` | Obligatorio solo para fertilización; texto alfanumérico con puntuación técnica (`NPK 20-20-20`, `18-46-00`). | No aplicar regla de nombre de persona ni exigir que contenga letras. Máximo propuesto 120, pendiente de contrato. |
| Fertilización / `unidad` | Obligatoria solo para fertilización; unidad textual, no cantidad (`kg`, `g`, `L`, `mL`). Rechazar solo dígitos o solo símbolos. | Acordar gramática/catálogo para unidades compuestas (`m²`, `kg/ha`) y máximo propuesto 20. No crear selector nuevo sin acuerdo. |
| Actividad / campos ocultos | No exigir campos de otro tipo; enviar `null` para los no aplicables. | Conservar comportamiento actual. Cambiar tipo debe recalcular errores y payload. |
| Contacto / `mensaje` | Obligatorio tras trim, máximo 1000; texto libre con números, signos y saltos de línea. | Mantener máximo y contador, sin aplicar «solo letras». |
| Sincronización / preferencias | Booleanos `true`/`false`; solo claves `sincronizarAuto` y `soloWifi`. | No usar `Boolean("false")` como validación de una respuesta; validar tipos en frontera de datos. No alterar alcance online actual. |

Los máximos propuestos de perfil/actividad se deben contrastar con DTO/contrato del backend externo. La ausencia de esos máximos en el repositorio **no autoriza a asumirlos** como reglas del servidor.

## 6. Fotografías y portadas

Reutilizar una validación de archivos para `PhotosPage` y `SelectorFotoPortada`, sin nuevas dependencias:

1. Conservar entrada de tipo declarado JPG/PNG y tamaño `0 < bytes <= 5 * 1024 * 1024` (5 MiB). El texto actual «5 MB» debe aclarar la unidad si se exige exactitud.
2. Comprobar firma JPEG/PNG y decodificación real antes de dar por válida la selección, **también si pesa hasta 1 MiB**. MIME/extensión o `accept` solos no bastan; el servidor vuelve a validar.
3. Rechazar archivo vacío, corrupto, contenido distinto al declarado o que no pueda procesarse. No exigir nombres de archivo «solo letras» ni prohibir espacios en su nombre.
4. Máximo cinco fotos por avance, sumando existentes y seleccionadas; no aplicar ese contador a portada. Mantener validación del límite en servidor para concurrencia.
5. Conservar objetivo de salida hasta 1 MiB y comprobar el resultado real antes de subir; si falla, mensaje por archivo y no afirmar éxito.
6. Validar el contexto de cultivo/avance y disponibilidad online antes de enviar. No introducir persistencia de fotografías offline.
7. Conservar una portada/selección válida anterior si una selección sustituta falla; no descartarla silenciosamente.

La discrepancia histórica 10 MB vs. 5 MB sigue documentada en `SCRUM-57-HU20.md`. Esta spec toma el límite actual de 5 MiB como base de implementación local, sin dar por resuelta aquella decisión de producto/backend.

## 7. Comportamiento de errores y accesibilidad

- Validar al perder foco después de interacción; volver a validar al corregir un campo ya marcado y siempre al enviar. No mostrar todos los errores al abrir un formulario vacío.
- En envío inválido, mostrar errores por campo, resumen útil y mover foco al primer campo inválido; para errores de contexto/catálogo, enfocar el resumen. No enviar API ni crear registro/operación offline.
- Conservar las entradas no sensibles válidas y el foco de escritura durante correcciones. Respetar la limpieza ya definida para secretos.
- Reutilizar `BaseField` y `AlertMessage`; conservar etiquetas visibles, obligatorios y tokens. No rediseñar pantallas ni añadir librerías de formularios.
- Cada error tiene ID y se referencia en `aria-describedby` junto con ayuda/contador; `aria-invalid` solo cuando corresponda. Corregir también los textareas manuales.
- `BaseField` debe combinar IDs de ayuda y error, no hacer que uno sobrescriba al otro. No depender solo de color o de un botón deshabilitado sin explicación.
- Distinguir formato local, error de API, conflicto, falta de conexión y resultado incierto. El error de red no significa «dato inválido».
- Errores conocidos de API se asignan al campo; errores no reconocidos siguen visibles en resumen. No atribuir todo `400` de restablecimiento a token vencido si el contrato distingue fallo de contraseña/token.
- Recuperar conserva respuesta neutra exista o no la cuenta. Login mantiene error genérico de credenciales, sin revelar qué dato coincide.

## 8. Implementación propuesta y guardado offline

1. Crear utilidades puras compartidas, por ejemplo `src/validation/`, para persona, teléfono, correo, contraseña nueva, decimal y fecha real; nombres/ruta definitivos a decidir al implementar.
2. Reutilizar y ampliar `reglasPerfil.js`, `reglasParcela.js`, `reglasCultivo.js`, `reglasEdicionCultivo.js` y `reglasActividad.js`, sin duplicar expresiones en cada página.
3. Pasar a validadores el contexto necesario (catálogos, usuario/copia autorizada, cultivo y hoy); no hacer peticiones de red dentro de utilidades puras.
4. Usar el mismo valor normalizado para validar y construir payload. Convertir números/fechas solo tras éxito.
5. Revalidar antes de guardar registros de dominio en IndexedDB y antes de despachar nuevas operaciones de cola. No escribir un registro y después descubrir que su payload era inválido.
6. Para cola antigua: detectar campos inválidos y conservar datos/`idLocal`; marcar «requiere atención» con explicación y no enviarlos automáticamente. No borrar, truncar o «arreglar» el contenido silenciosamente.
7. La validación previa de cola debe adaptarse a crear/editar/eliminar: borrados validan identidad/contexto, no exigen todos los campos de un alta. No validar un payload como si fuera el estado completo cuando el contrato admite parcialidad.
8. No regenerar claves de deduplicación ni modificar payloads de operaciones inciertas/en curso al aplicar reglas nuevas. Conservar conciliación, partición por cuenta y política de reintentos.
9. No añadir en esta tarea un editor de cola, migración destructiva, autenticación offline nueva o almacenamiento de perfil/contraseñas offline. Un flujo nuevo de corrección de pendientes necesitaría especificación aparte.
10. Antes de implementar, verificar rama e historia autorizadas. La rama observada es de trabajo personal con sufijo offline; esta auditoría no autoriza cambiar de rama ni asignar un sprint nuevo.

## 9. Casos de aceptación y pruebas

Todos los datos son sintéticos. En casos inválidos de guardado, verificar error en el campo/contexto y **cero peticiones de escritura, registros de dominio o altas de cola**.

| ID | Caso | Resultado esperado |
| --- | --- | --- |
| CA01 | Registro/perfil/contacto: `María José`, `Muñoz`, `De la Cruz`, `O’Neill`, `Ana-María`; forma Unicode descompuesta | Aceptar y normalizar nombres según R02. |
| CA02 | Persona: `Ana2`, `123`, `López9`, `Ana_`, emoji, solo guiones, espacio invisible | Rechazar, incluido pegado/autocompletado. |
| CA03 | Nombre `  María   José  ` | Normalizar a `María José` sin alterar acentos ni mayúsculas. |
| CA04 | Materno/teléfono opcionales vacíos en registro; teléfono vacío en perfil | Primeros válidos; perfil inválido. No cambiar obligatoriedad de paterno en perfil. |
| CA05 | Teléfono sintético de 10 dígitos iniciando en 0; 9/11 dígitos, letras, `+52`, espacio interior, guion | Conservar el primero como cadena; rechazar el resto. |
| CA06 | Correo `nombre+campo@sub.dominio.com` y con espacios exteriores | Aceptar tras trim; conservar parte local. |
| CA07 | Correo sin `@`, sin dominio con punto, dos `@`, espacio interior, `a..b@dominio.com`, `a@-dominio.com`, `a@dominio..com` | Rechazar antes de solicitar API. |
| CA08 | Correo en máximo y máximo + 1 por contexto | Respetar límite confirmado; probar JS sin depender de `maxLength`. |
| CA09 | Contraseña nueva de 7/8/72/73 caracteres | Límites objetivo: rechazar/aceptar/aceptar/rechazar tras confirmar contrato. Misma regla en las tres vistas. |
| CA10 | Ocho espacios; contraseña con espacio al inicio/medio/final, tab, salto, NBSP o invisible | Rechazar sin transformar ni truncar el secreto. |
| CA11 | Nueva válida con confirmación vacía, distinta o diferente en mayúsculas | Rechazar; comparación exacta. |
| CA12 | Credencial anterior con espacios en login/contraseña actual | Resultado según decisión de compatibilidad; nunca recortar ni bloquear retroactivamente sin acuerdo. |
| CA13 | `Parcela 2`, `Maíz lote 3`, variedad `H-48`, producto `18-46-00`, comunidad `20 de Noviembre` | Aceptar; no aplicar regla de persona. |
| CA14 | Superficie `0.01`, `999999.99`, `0`, `1000000`, `1.234`, `1e2`, `12abc`, `1,5` | Aceptar las dos primeras; rechazar las demás con orientación. |
| CA15 | Duración `1`, `40`, `1.5`, `1.0`, `1e2`, `0x10`, cero, negativo, entero inseguro | Solo las dos primeras son válidas; añadir máximo de API al confirmarlo. |
| CA16 | Cantidad `2.5`, positiva menor a `0.01`, `0`, `1e2`, `0x10`, `abc`, infinito | Primeras válidas según base `> 0` y precisión acordada; restantes inválidas. |
| CA17 | Riego con método vacío/solo números; fertilización con unidad vacía/`123` | Rechazar campos correspondientes; no exigirlos en actividad general. |
| CA18 | Descripción de 1000/1001; observaciones de 300/301; textos opcionales solo blancos | Respetar máximos JS; opcionales vacíos conservan contrato. Probar también límites de nombres y mensaje. |
| CA19 | `2026-02-31`, `2026-02-29`, `2024-02-29`, fecha incompleta, día futuro | Rechazar imposibles/incompletas; aceptar bisiesto solo si cumple rango del campo; rechazar futuro. |
| CA20 | Nacimiento `1900-01-01`, anterior, hoy; actividad antes de siembra; cosecha antes de siembra | Solo primer nacimiento válido; validar cada relación. Probar hoy igual a siembra/actividad/cosecha y cambio de día México/UTC. |
| CA21 | ID no vacío pero fuera del catálogo; estado/asunto inventados; cultivo inactivo; contexto sin cargar | Rechazar sin mutar. No confundir catálogo ausente con «selección inválida». |
| CA22 | Parcela/cultivo local conocido de cuenta actual; ID de otra cuenta o UUID desconocido | Permitir el primero en flujos offline elegibles; rechazar restantes. |
| CA23 | JPEG/PNG reales, tamaño 0, máximo exacto, máximo + 1, MIME falso y corrupto menor a 1 MiB | Solo archivos reales/en rango pasan; corrupto pequeño no evade decodificación. |
| CA24 | Avance con 4 fotos + 1/2 seleccionadas; portada opcional ausente | Quinta permitida, sexta rechazada; ausencia de portada no bloquea cultivo. |
| CA25 | Error local en alta/edición offline; cola antigua inválida; operación incierta | No crear datos nuevos inválidos; conservar pendientes e identidad sin reenvío ciego ni borrado. |
| CA26 | Navegación por teclado/lector, texto de error, contador y foco en móvil 390 px/escritorio 1440 px | Error anunciado/asociado, valores conservados, sin desbordar ni alterar diseño. |
| CA27 | API devuelve error conocido/desconocido, conflicto o fallo de red | Campo/resumen apropiado y ningún falso éxito; conservar semántica de resultado incierto. |
| CA28 | Checkboxes con booleanos y respuesta sintética `"false"` | Booleanos válidos; cadena detectada como contrato incorrecto, no interpretada como `true`. |

### Capas de prueba

- Unitarias con `node:test`, siguiendo el proyecto: utilidades puras y reglas de dominio, límites, Unicode, controles, tipos incorrectos y tablas de casos. Añadir cobertura de registro/contacto/correo/contraseña, hoy dispersa o embebida en componentes.
- Integración de formulario: blur, envío, pegado, autofill y cambio de tipo; comprobar payload normalizado y ausencia de efectos en errores.
- Persistencia/sincronización: partición por cuenta, referencias locales, cola heredada, deduplicación e incertidumbre; sin API real para unitarias.
- Navegador: HTML por sí solo no es evidencia; verificar lógica de envío con valores manipulados y entradas de móvil/gestor de contraseñas. Probar fotos reales/corruptas.
- API de prueba externa, cuando esté autorizada/disponible: contrastar límites, errores y política de cuentas anteriores. No usar datos o secretos de producción.
- Validaciones de entrega: `npm run build`, `node --test`, `git diff --check`. No existe script `lint` en `package.json`; no añadir herramientas sin acuerdo.

## 10. Prioridad y decisiones pendientes

### Orden sugerido de implementación

1. **P1:** persona en registro/perfil/contacto; contraseña nueva compartida y compatibilidad; correo común.
2. **P1:** sintaxis numérica, fechas reales, contexto/catálogos y validación antes de persistencia offline.
3. **P2:** máximos faltantes, campos condicionales, archivos reales y accesibilidad uniforme.
4. **P2:** tratamiento conservador de cola heredada y pruebas de regresión de todas las vistas.

### Confirmar antes de activar restricciones

| Decisión | Propuesta / base | Quién debe confirmar |
| --- | --- | --- |
| Contraseñas | Nuevas 8–72 sin espacios; métrica/límite real y compatibilidad de actuales por confirmar. | Producto + backend. |
| Nombres | Unicode y separadores legítimos; 2–60 por dato personal, 2–120 en contacto; iniciales/nombres de una letra requieren decisión. | Producto; backend para longitudes. |
| Perfil/registro | Mantener apellidos opcionales en perfil y teléfono obligatorio allí; no hacer paterno obligatorio por analogía con registro. | Producto + backend si se desea cambiar. |
| Correo | Formato habitual ASCII, IDNA/SMTPUTF8 y máximos de cuentas existentes por confirmar; no unificar contacto a 150 por accidente. | Backend + producto. |
| Textos sin máximo | Comunidad 150, método 60, producto 120 y unidad 20 son candidatos, no contrato. | Backend. |
| Unidades/cantidades | Gramática o catálogo de unidades, precisión, máximo y mínimo por unidad; duración máxima/tipo entero de API. | Producto + backend. |
| Fechas | Día de México, límites del backend y restricciones al cambiar siembra con historial existente. | Producto + backend. |
| Archivos | Mantener 5 MiB actual; resolver discrepancia histórica con 10 MB. | Producto + backend. |
| Datos antiguos | Sin migración destructiva; estrategia de corrección de cola/nombres previamente admitidos, evitando bloquear acceso o perder datos. | Producto + frontend + backend. |

## 11. Definición de terminado y alcance de esta auditoría

La futura implementación estará terminada cuando:

- Se hayan resuelto las decisiones que condicionan las restricciones activadas y todas las filas de la matriz tengan cobertura.
- Ninguna entrada inválida llegue a escrituras API o persistencia de dominio/cola; las reglas no rechacen datos agrícolas legítimos.
- Existan pruebas de las reglas compartidas y de los flujos online/offline, sin secretos en almacenamiento o evidencias.
- Se mantengan rutas, componentes, diseño aprobado, accesibilidad y manejo de respuesta incierta.
- Build/pruebas/diff pasen y se documenten límites de validación con API/dispositivos reales.

**Lo acreditado en la auditoría original:** revisión estática de todas las vistas y componentes de entrada, más ejecución local de los siete casos de diagnóstico de la sección 3. En esa entrega no se implementaron reglas nuevas ni se validó backend/despliegue. Ver la implementación posterior en la sección 12.

**Verificación de entrega documental:** `npm run build` correcto; `node --test` correcto (58/58 pruebas existentes); `git diff --check` sin errores de whitespace en cambios rastreados, con avisos de conversión LF/CRLF de Git. Que estas pruebas pasen no acredita las reglas propuestas: su cobertura nueva sigue pendiente de implementación.

**Referencias:** `AGENTS.md`, `Memoria.md`, `Constitution.md`, `SCRUM-55-HU19.md`, `SCRUM-57-HU20.md`, `SCRUM-63-HU26.md`, `SCRUM-65-HU27.md`, `SPEC-OFFLINE-PENDIENTE.md` y `UX-MENSAJES-TRANSVERSALES.md`.

## 12. Implementación local autorizada · 2026-12-01

Se trabajó sobre `Sprint9_Alejandro_Offline`, conservando los cambios locales anteriores. No se cambiaron ramas, rutas, dependencias, tokens visuales ni contratos HTTP; no se implementó un backend ni se publicó/desplegó esta entrega.

### Reglas integradas

- `src/validation/reglas.js` y `formularios.js`: reglas puras de persona Unicode/NFC, teléfono ASCII conservado como cadena, correo común con límites por contexto, contraseña nueva sin espacios/invisibles y confirmación exacta, números decimales completos/seguros y fechas reales con «hoy» mexicano.
- Registro/contacto/perfil comparten persona y teléfono, conservando sus diferencias de obligatoriedad y el contrato de opcionales `null`/cadena vacía. Correo/rol de perfil permanecen fuera de la edición. Se siguen admitiendo nombres de una letra donde antes no había mínimo.
- Las reglas existentes de parcelas, cultivos y actividades se ampliaron, sin aplicar «solo letras» a textos agrícolas/geográficos. Alta/edición de cultivo comparten reglas. Catálogos, relaciones y cultivo activo se comprueban también en handlers; los campos condicionales no aplicables siguen enviándose nulos. La cantidad conserva `> 0`, sin mínimo nuevo de 0.01.
- Búsqueda/filtros/página tienen validación JS sin sustituir debounce/paginación. Preferencias de sincronización validan claves editables conocidas y booleanos reales en entrada/respuesta.
- `useFormValidation` añade blur, corrección de errores ya señalados, resumen y foco al primer campo inválido o al resumen contextual. `BaseField` combina IDs de ayuda/error; los textareas manuales asocian ambos. Errores API desconocidos permanecen en el resumen junto con los errores reconocidos por campo.
- Portada/evidencias comparten firma JPEG/PNG, tamaño `0 < bytes <= 5 MiB` y decodificación real, incluso por debajo de 1 MiB. Se comprueba el resultado de compresión y se conserva una portada anterior si falla su reemplazo. Fotos requieren IDs de servidor, relación cultivo–avance y conexión; no se incorporó almacenamiento de fotos offline.

### Persistencia y cola

- `guardarCambioOffline` comprueba payload y registro de dominio antes de escribir, con contexto de la misma cuenta obtenido dentro de la transacción. Valida también el intento efectivo al fusionar una edición con un alta no enviada.
- Antes de reclamar nuevas operaciones, `prepararLoteValidado` valida dominio, identidad y contexto. Un borrado no exige campos de alta. El `PUT` actual de parcela/cultivo es completo; no se añadió un contrato de edición parcial.
- Pendientes nunca enviados con datos inválidos conservan identidad, contenido e intentos, con `status: error`, explicación y `validacionLocal: invalida`. Quedan excluidos tanto del envío automático como del manual, incluso con cero intentos.
- La ausencia de catálogo/relación local se distingue mediante `validacionLocal: sin-contexto`: conserva los datos y permite revalidación en una sincronización posterior cuando se haya cargado el contexto de la cuenta. No se inventa un catálogo ni se considera desconocido sinónimo de ajeno.
- Operaciones ya enviadas/inciertas conservan su payload y política anterior de conciliación/reintento con deduplicación. No se añadió editor de cola, migración destructiva ni ampliación del acceso offline. La caché de lectura de datos anteriores no se transforma mediante estas reglas de captura.

### Restricciones que siguen pendientes

Estas decisiones **no se activaron por analogía**:

- Registro conserva su máximo previo de contraseña 72; restablecimiento/seguridad comparten mínimo 8 y rechazo de espacios/invisibles, pero no reciben un máximo 72 nuevo sin confirmar endpoint/métrica. Login y contraseña actual conservan el valor exacto y validación de presencia, sin política retroactiva.
- No se impuso mínimo 2 nuevo ni máximo 60 a perfil; tampoco mínimo 2 nuevo a materno/contacto. Siguen pendientes los casos de iniciales y otros nombres legales excepcionales antes de ampliar la gramática.
- Registro conserva correo máximo 150 y contacto 254; login/recuperación no reciben un máximo retroactivo. El límite local-part 64 queda configurable, no activado. Se conserva compatibilidad de entradas Unicode previas sin afirmar soporte SMTPUTF8/IDNA del backend; no se transliteran ni se cambia la parte local.
- No se activaron máximos propuestos de comunidad/método/producto/unidad, precisión/máximos de negocio no confirmados ni restricciones por historial al editar siembra. Se mantienen los límites ya existentes y se comprueba seguridad/representación numérica del cliente.
- Permanece pendiente resolver 5 MiB frente a 10 MB con producto/backend; el frontend mantiene su base actual de 5 MiB.

### Evidencia y límites de validación

- `node --test`: **86/86** pruebas correctas (58 previas + 28 nuevas), incluidas reglas compartidas, Unicode/invisibles, límites, fecha México/UTC, catálogos/relaciones, preferencias tipadas, errores API y conservación de cola.
- `npm run build`: correcto. No existe script `lint`; no se añadieron herramientas.
- `git diff --check`: sin errores de whitespace; Git avisa conversión LF/CRLF en archivos del árbol local.
- `node scripts/verificar-correcciones-ux.mjs http://127.0.0.1:5175`, con Vite previamente iniciado: correcto. Se conservaron las **170 mediciones** de regresión existentes, sin desbordamientos ni excepciones. `scripts/verificar-validaciones.mjs` añade casos públicos/autenticados a **390 y 1440 px**, blur/foco/ARIA, máximos manipulados, cero escrituras HTTP ante errores, JPEG/PNG realmente decodificados, corruptos pequeños, portada conservada y límite combinado de fotos.
- IndexedDB nativo en un perfil Chrome aislado: un guardado inválido no modifica dominio/cola; también se rechaza registro inválido con payload válido. Un pendiente antiguo inválido no produce escrituras HTTP en dos sincronizaciones manuales y conserva su payload/identidad/intentos. Continúan pasando coalescencia, remapeo, aislamiento, caché protegida y persistencia tras recarga.
- Las fixtures incompletas de la prueba anterior se actualizaron al payload completo vigente sin retirar sus aserciones de regresión. Los dobles de API existen únicamente dentro del navegador de prueba; no se incorporó un servicio simulado a la aplicación.
- Entorno comprobado: Node 24.16.0 / Chrome 158. Faltan Node 20.x/CI, Safari/iPhone/PWA reales, gestores de contraseñas/autofill nativos y prueba integral contra API de prueba autorizada. Los dobles y pruebas locales no acreditan límites, permisos ni resultados del backend/despliegue.

La definición de terminado integral de la sección 11 sigue condicionada a las decisiones de contrato y pruebas externas pendientes; no se declara compatibilidad backend ni producción lista.

### Publicación Git posterior

El usuario autorizó commit/push/PR y confirmó que esta rama depende de `Sprint10`. El flujo de la entrega acumulada es `Sprint9_Alejandro_Offline` → `Sprint10` → `develop` → `release` → `main`, conservando la rama actual y sin usar `Sprint9` como integración. Los PRs siguientes requieren integrar el anterior; no se ejecutan fusiones ni se acredita despliegue solo por publicar el PR.
