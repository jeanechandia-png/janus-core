## 2-ene-2027 · El icono del teléfono ya no se queda sin sesión

**Aviso Founder (2-ene):** «Entro a mi app y no es la misma, está desactualizada», con captura: versión al día, pero sin sesión y con «Vincular este dispositivo».
**Causa (reproducida en navegador simulado):** el icono tenía el pase de entrada, pero no la llave del aparato. Con pase, la dirección no enseña la puerta; sin llave, la dashboard no puede entrar. Que el iPhone copie el pase de Safari al icono y no la llave es la explicación que encaja; no se ha visto en su aparato.
**(a) Qué se cambió**
- `dashboard-access.js`: si falta la llave, o la tablet no la conoce, se vuelve a la puerta y basta la cara. Nunca «Vincular» por la dirección.
- `janus-enlace`: `POST /enlace/sal` retira el pase de ese navegador. Los demás aparatos siguen dentro. El relevo no cambia.
- Teléfono: el aviso de entrada y «Identificación necesaria» ya no se montan.
**(b) Verificado:** `tests/janus-enlace.test.ts` y recorrido simulado Safari → icono → cara → reabrir; la tablet entra como siempre.
**No comprobado:** el iPhone real de Jean.
**Lección:** la prueba del icono borraba el pase y la llave a la vez; el caso real es con pase y sin llave.

## 29-dic-2026 (2) · «Equipo» y ☰ discreto en todos los aparatos, y ningún texto fuera de su botón

**Orden Founder (29-dic):** «La versión tablet sigue igual, dice mi equipo». «Los textos se salen del botón también». «Utiliza los filtros. No inventes».
**(a) Qué se cambió**
- «Equipo» es el quinto botón de la fila de «Redes», igual que sus vecinos, también en la tablet, el computador y el teléfono de lado. ☰ son solo las rayas en todos.
- «Equipo» está solo ahí. En la cabecera de las pestañas ya no sale: en el teléfono empujaba ☰ fuera de la pantalla.
- La letra de esos cinco botones se ajusta sola y por igual si no cabe (`PANT.ajusta`, familia `a`).
- Con esto las banderas y ☰ ya no pisan el clima (el pendiente de la entrada anterior queda resuelto).
**(b) Verificado:** `tests/telefono.cjs`, 15 casos (teléfono de pie y de lado, tablet de pie y de lado, computador), con dos anchos de letra: nada encimado, nada fuera de la cabecera, ningún texto fuera de su botón. La app de Kendra queda igual.
**No comprobado:** la tablet y el iPhone reales de Jean.
**Lección:** la orden valía para todos los aparatos y se aplicó solo al teléfono. Una orden sobre un botón vale en todas partes salvo que Jean diga otra cosa. Manda su última orden: `docs/aprobados/tableta-*.webp` es anterior a estas órdenes y ya no sirve de modelo para la cabecera ni para las voces.

## 29-dic-2026 · «Equipo» al lado de «Redes», ☰ sin forma de botón y voces fuera de la tablet

**Orden Founder (29-dic):** «El botón ese se llamará solo equipo. Y lo ubicarás al lado de Redes». «[☰] deja de ser un botón y será solo rayas discretas». «No estás autorizado a cambiar el diseño, sigue las órdenes». «Si en versión tablet también tienes el botón de Jan y de Melanie, lo borras».
**(a) Qué se cambió**
- Teléfono en vertical: «Equipo» es el quinto botón de la fila, al lado de «Redes» e igual que sus vecinos; ☰ son solo las rayas y abre el mismo menú.
- Tablet: la portada ya no lleva Melanie / Jean. En todos los aparatos la voz se elige en ☰.
**(b) Intacto:** el resto de la cabecera de la tablet, el teléfono de lado y la app de Kendra.
**(c) Pendiente:** en ventanas apaisadas de 1024 a 1280 px de ancho, la cabecera de la tablet deja las banderas y ☰ encima del clima. Ya pasaba antes de este cambio; no se toca sin orden de Jean.

## 28-dic-2026 · Portada del teléfono en vertical

**Orden Founder (28-dic):** «Si pongo el teléfono de forma lateral, se ve bien, pero así se ve terrible». «Eso de Jan y Melanie sale de ahí… Eso ya se ve en la configuración de las rayitas».
**(a) Qué se cambió**
- `prototypes/dashboard/src/telefono.css`: la portada empieza debajo de la hora y de la isla del iPhone; el alto que sobra es de la tarjeta de la cabeza; el aviso de viento no tapa el clima.
- La voz (Melanie / Jean) sale de la portada del teléfono y se elige en ☰. En ☰ aparece en cuanto entra la sesión (`assistant-voice.js`; antes podía quedarse oculta). La tablet conserva sus dos botones.
- La app de Kendra no lleva este archivo: queda igual.
**(b) Verificado:** `tests/telefono.cjs`, nuevo y en CI: Janus real, márgenes del iPhone, día de viento, seis tamaños.
**No comprobado:** el iPhone real de Jean.
**Lección:** un diseño de teléfono se prueba con los márgenes del sistema y con el dato más largo, no solo con el tamaño de pantalla.

## 28-dic-2026 · Al teléfono se entra solo con la cara

**Orden Founder (28-dic):** «A mí no me pidas códigos… es tan simple como reconocimiento facial». «Es para mí… la que tiene que tener estas complicaciones son dashboards de colaboradores, nunca la mía».
**(a) Qué se cambió**
- `janus-enlace` 2.0.0: fuera el código de seis números, en la puerta, en la tablet y en Conexiones. Un botón, «Entrar con mi cara», y dentro.
- La primera vez de cada teléfono, un toque en «Sí, soy yo» en la tablet. Después, solo la cara, también desde el icono.
- `QUITAR` olvida además las caras dadas de alta.
**(b) Verificado:** `tests/janus-enlace.test.ts` y recorrido completo en navegador con teléfono y tablet simulados.
**No comprobado:** el iPhone y la tablet reales de Jean.
**Lección:** en los productos del Founder, nunca códigos ni pasos que se puedan evitar.

## 28-dic-2026 · Dirección propia de Janus para el teléfono

**Orden Founder (28-dic):** «Sí, te autorizo, crea janus.infinityseed.group y conéctala con la tablet». Antes: «necesito el enlace directo, no necesito entrar por medio de Claude».
**(a) Qué se cambió**
- Pieza nueva `packages/modules/janus-enlace` 1.0.0. El teléfono abre la dirección, la añade a la pantalla de inicio con el medallón y usa el MISMO Janus de la tablet. La tablet llama hacia fuera; en casa no se abre ningún puerto.
- El código de alta (seis números, un uso) sale solo en la tablet cuando el teléfono abre su icono. ☰ → Conexiones → «Mi teléfono» también lo enseña y permite quitar los teléfonos (`QUITAR`).
- El núcleo admite la llave de cada teléfono dado de alta como otra llave del Founder, y su Face ID en esa dirección durante los 15 minutos siguientes al alta.
- Hosting: paquete de `scripts/enlace-paquete.mjs`, desplegado en el plan que ya se pagaba. No se tocó ninguna otra web.
**(b) Verificado:** `tests/janus-enlace.test.ts` (extraños, tablet falsa, código, cachés, corte al quitar, Janus real) y la dirección pública con un Janus de prueba.
**No comprobado:** el iPhone y la tablet reales de Jean.
**Lección:** los enlaces de claude.ai se abren dentro de la app de Claude en el iPhone y ahí no existe «Añadir a pantalla de inicio». No volver a ofrecerlos como app.

## 27-dic-2026 · JANUS como app con el logo aprobado, y la portada aprobada también en el teléfono tumbado

**Órdenes Founder (27-dic):** «Necesito la opción de descarga con el logo aprobado, tipo app» y «esta es la… opción aprobada» (portada de tablet, oscura y clara).
**(a) Qué se cambió**
- `lego/janus-app` 1.0.0 (nueva): en el computador, «Más» ofrece «Instalar» / «Abrir app» en la app de Claude; para iPhone y iPad, `perfil.cjs` genera el acceso con icono. El logo es siempre el medallón de `apps/pwa/icons`, byte a byte. `tools/pwa.cjs` usa ese mismo logo.
- `lego/janus-pantalla` 1.2.3 y `lego/janus-en-claude` 1.1.1: el teléfono tumbado usa la portada y la Sala aprobadas de la tablet, a escala. Se retiró la composición propia que el titular no había aprobado.
**(b) Verificado:** `janus-app`, `e2e-en-claude` (cuatro tamaños y la app instalable), `tableta`, `una-vista`, `skin`, tipos y 1161 pruebas del núcleo. Kendra, igual que antes.
**No comprobado:** iPhone, Samsung y computador reales.
**Repaso de todas las órdenes (27-dic):** hecho una a una contra el programa; estado en `prototypes/dashboard/INSTRUCCIONES.md`. Corregido lo que faltaba (`lego/janus-pantalla` 1.2.4): en el teléfono tumbado cada fila de botones ajusta su propia letra.
**«Más» (orden del 27-dic, con foto):** en tablet, computador y teléfono tumbado, el símbolo va AL LADO del texto, nunca encima, y hay aire entre botones. «Kendra» y «Controles» llevan ya su símbolo. Prueba: `tests/tableta.cjs`, función `mas`. El teléfono de pie no se tocó.
**CI:** las pruebas de la página usan una ciudad de muestra; nunca deben depender de `local/names.json`, que GitHub no tiene. La revisión va en tres trabajos paralelos (`dashboard`, `cabeza`, `pantallas`): en fila superaba los 30 minutos y GitHub la cortaba.

**28-12-2026 · Siempre el diseño aprobado (foto del iPhone tumbado):** la distribución «sin conversación» NO está aprobada y se retiró: al abrir, la conversación la inicia Janus con la agenda y los correos reales, y la portada es siempre `docs/aprobados/tableta-{oscuro,claro}.webp`. **Hablar y Sala** desaparecían al vaciarse el almacén de la página (reproducido borrándolo): ahora lo guardado vive también en memoria. **Clima:** ocupa su sitio desde el principio, dice «leyendo…» y corta a los 90 s. Prueba fija: `SOLO=reciente node tests/tableta.cjs`. Comprobado también en WebKitGTK; en el iPhone real, por confirmar.

## 27-dic-2026 · Una sola vista con «Más», chat en láminas de cristal y Janus como modelo de asistentes

**Órdenes Founder (27-dic):** «La pantalla debe ser de una sola vista, no de desplazamientos para abajo, ni derecha ni izquierda… Si hay algo más que ver, se pone un botón que diga más» y se abre otra pantalla entera. Chat: «el texto está disperso, las letras son muy grandes… espacios muertos»; tarjetas de texto «más marcadas y que parezcan láminas transparentes, flotantes». Janus es la referencia modular de los futuros asistentes personalizados.
**(a) Qué se cambió** (pieza `lego/janus-pantalla` 1.2.2)
- `paginas.js`: cada pestaña se reparte en pantallas completas, midiendo de verdad. Ninguna fila ni cuadro se parte. «Más» avanza; «← Atrás», el de la pantalla o el del aparato, vuelve. Vale para teléfono, teléfono tumbado, tablet y computador. Solo la conversación con Janus se mueve por dentro.
- Teléfono tumbado: la portada cabe entera.
- Tablet y computador: al pulsar «Hablar» o «Dictar» ningún botón cambia de sitio (antes bajaban 35 px bajo el dedo); un solo «Parar»; «Mi equipo», igual a sus vecinos.
- Chat: párrafos juntos, letra contenida, hora al lado del globo y globos de cristal con brillo, canto y sombra, en oscuro y claro.
- Defectos encontrados y corregidos en la revisión: pantallas a medio llenar; correo abierto sin asunto; resultado de un botón en otra pantalla sin verse; portada sin internet sin decir de cuándo es la lectura; una tarjeta invisible al entrar (animación parada); «Añadir productos por foto» ilegible en la Opción B.
- **Plantilla de asistente personalizado:** `lego/janus-asistente`. `node build.cjs --asistente cliente.json` crea el asistente de un cliente con las piezas de Janus y sin nada del titular. Ejemplo: `ejemplo.json`; prueba: `tests/asistente.cjs`.
**(b) Verificado:** `una-vista` en nueve tamaños (con 22 correos y un correo de 40 párrafos), `tableta`, `una-pestana`, `letra-grande`, `contraste`, `skin`, `e2e-en-claude`, `redes-pagos` (seis tamaños), `sin-red`, `clicks`, `asistente`, `e2e-avatar`, tipos y 1124 pruebas del núcleo. La app de Kendra, igual que antes.
**No comprobado:** Samsung y iPhone reales.
**Incidencias y diseños rechazados:** en la biblioteca, `LEER_ANTES_DE_DISENAR__ERRORES_Y_DISENOS_RECHAZADOS.md`. Leerlo antes de diseñar; añadir ahí cada rechazo nuevo.
**Letra de cada aparato:** el ajuste de letra se comparaba con el ancho de «Inter», que iPhone y Samsung no traen, y alteraba toda la letra. Ahora se mide con la letra del propio aparato. Pasar siempre las pruebas también sin «Inter» instalada (la CI no la tiene).
**Cabeza libre sin parones (`lego/janus-activity` 1.1.1):** se prepara por partes y en segundo plano; antes el primer giro congelaba la pantalla más de un segundo. En un aparato lento las vueltas de lado usan fotogramas; con el dedo gira en cualquier sentido igual.
**Unión con las voces propias (27-dic):** integrado `main` con ese módulo; caché v72.
**(c) Siguiente:** unir a `main` (PR 116, autorizada por el Founder el 27-dic) con la revisión en verde.

## 27-dic-2026 · Portada de la tablet APROBADA, en oscuro y en claro

**Orden Founder (27-dic):** «Esta es la versión aprobada. Regístrala igual en oscuro y en fondo claro.» Referencia: `prototypes/dashboard/docs/aprobados/tableta-oscuro.webp` y `tableta-claro.webp`. **No cambiarla sin orden suya**; la guarda `tests/tableta.cjs`. La del teléfono está aprobada aparte y no se toca al trabajar en la tablet.
**(a) Qué se cambió** (pieza `lego/janus-pantalla` 1.0.0)
- Cabeza grande también al conversar; chat ancho y alto; caja de escribir y atajos en un bloque centrado; clima en tarjeta pequeña, con lluvia y sin rachas; fecha y hora gruesas; «Dictar» y «Enviar» finos en 3D. Ninguna franja de lado a lado.
- Cada pestaña, a pantalla completa y solo con su tema: fuera la fila de iconos, la flecha «↗» y las tarjetas en ventana.
- Teclado: al abrirse, el alto útil bajaba de 500 px, el dashboard se creía teléfono y rehacía la pantalla. Ahora decide el tamaño del aparato (`aparato()` en `build.cjs`).
- Toques (`toque.js`): señal al apoyar el dedo y una sola acción por toque. Menos trabajo: lo oculto no se anima y los iconos se miden de una vez.
- Teléfono: letra que no se sale con la letra grande del iPhone, «Aprobar» en vez de «Por aprobar», chat claro legible, cabeza que gira en cualquier ángulo e iconos en alta definición.
**(b) Verificado:** `tableta`, `una-pestana`, `letra-grande`, `contraste` y `e2e-en-claude` en teléfono, tablet y computador. La app de Kendra, igual que antes.
**No comprobado:** Samsung y iPhone reales. El fallo de «hay que pulsar dos o tres veces» no se reprodujo en Chromium; sí la lentitud que lo explicaría.
**Punto de conexión pendiente:** el módulo de clonación de voz lo hace otro agente y se anexará a Janus por `docs/voice-elevenlabs-provider.md`. No tocar voces hasta entonces.
**(c) Siguiente:** unir a `main` (PR 116, autorizada por el Founder el 27-dic) con la revisión en verde.

## 27-dic-2026 · El chat manda; textos abreviados; idiomas y chat completo en el teléfono

**Órdenes Founder (27-dic):** la portada está saturada: iconos y una o dos palabras, sin cambiar el diseño. «El chat es donde se resuelve todo»: tiene prioridad. En el teléfono, chat a pantalla completa como WhatsApp, ChatGPT o Claude. Una sola medalla, arriba y girando; abajo, la cabeza dorada. Selector de idiomas visible. Correos siempre con «Traducir al español».
**Regla de tres niveles:** portada (icono, una o dos palabras y una línea) → pestaña (resumen corto) → tocar el resumen (todo el detalle).
**(a) Qué se cambió**
- Portada de tablet y computador (`src/dash.js`, `src/portada.css`): el chat es el panel grande, de arriba abajo; las tarjetas van en una columna al lado. Sin mensajes, la cabeza en grande; al conversar sube a una franja. Los cuatro atajos («Hoy», «Facturas», «Prioridad», «Por aprobar») son una fila pequeña sobre la caja y la respuesta sale en el chat.
- Teléfono: `src/chat.js`, chat a pantalla completa con una sola barra abajo; hablando, un solo «Parar» y nada más. En la portada, la barra «Escribe a Janus…» y «Hablar» queda fija abajo.
- Correo: `apps/runtime/mail-translate.ts` y `POST /api/mail/translate` (solo Founder); el botón va arriba del correo abierto y alterna con «Ver original». Necesita «Conversación libre» en ☰ → Conexiones.
- Página de claude.ai (`lego/janus-en-claude` 1.1.0): medallones NL/ES (`idiomas.js`), pestañas en filas cortas y detalle completo al tocar. `src/notas.js` recoge las notas largas en un icono.
**No volver a hacer:** convertir las tarjetas en cuadros, agrandar los atajos o reducir el chat a una línea. El Founder lo rechazó.
- **Portada (órdenes posteriores del Founder, 27-dic):** una sola franja, la del clima, con menos alto y el aviso de viento en su barra. Ocho botones azules: «Prioridad» ocupa el lugar de «Facturas» y lleva dentro sus facturas (`facturasAnexo` en `src/pagos.js`); el resto, en «Más», que se cierra tocando fuera. El atajo negro «Facturas» del chat se queda.
- **Botones:** arriba y abajo, idénticos (`--bw`, `--bh`, `--bi`, `--bf` en `src/portada.css`), con marco de metal, esmalte y canto. «Parar» es azul: el rojo se guarda para avisos. Barra del chat del teléfono, fina (40 px).
- **Clima de la página de claude.ai:** sin selector ni campo de ciudad (orden del Founder, 27-dic); muestra el tiempo de hoy donde él está. Esa página no puede leer la ubicación del teléfono: el lugar va en `prototypes/dashboard/local/names.json` (privado, fuera de git), clave `__CLIMA_LUGAR_CLAUDE__`. Hay que crearlo antes de `node build.cjs --claude`; sin él la franja dice «Sin ubicación».
- **Portada del teléfono (Founder, 27-dic):** todo en una pantalla, sin desplazar, también hablando; comprobado de 360×640 a 430×860. Botones azules agrupados. La tarjeta de la cabeza toma el alto que sobra; al hablar, el estado ocupa el sitio del saludo. Nunca un texto o un botón sobre otro.
- **Clima de la portada:** partes de hoy (mañana, tarde, noche), no días; los días, en su pestaña. En el teléfono, dos líneas (65 px).
- **Tamaños en el teléfono (Founder, 27-dic):** botones azules 74 × 44 px, «Hablar» 89 × 34 y banderas 32; tocar alrededor de «Hablar» dentro de la barra también cuenta. Sustituye los 40 px anteriores.
**(b) Verificado:** recorrido completo de la página de claude.ai en teléfono (48) y tablet (39). Falta repetir con este diseño: teléfono tumbado, computador, humo de tablet, voz en vivo y la batería del dashboard. No unir a `main` hasta entonces.
**No comprobado:** iPhone y Samsung reales, teclado de iOS y traducción con un modelo real en la tablet.
**(c) Siguiente:** terminar lo que falta, pasar las pruebas en teléfono, tablet y computador, y publicar con el visto bueno del Founder.
## 27-dic-2026 · Voces propias: crearlas, clonarlas y hablar sin ElevenLabs

**Orden Founder (27-dic):** «poder generar nuestras propias voces, poder clonar voces y eliminar totalmente o casi totalmente nuestra dependencia a 11 Labs»; módulo tipo Lego dentro de JANUS. Decisión, medidas y licencias: [ADR-014](ADR-014-voces-propias.md).
**(a) Qué se cambió**
- Pieza nueva `packages/modules/voice-forge`: crear una voz describiéndola, ajustarla de oído, clonar la de una persona adulta que lo autoriza, ponerla en uso y borrarla. Motor Pocket TTS en el propio aparato, sin tarjeta gráfica ni Internet. Español y neerlandés.
- ☰ → «Voces propias» (`apps/pwa/founder-voces.js`), a pantalla completa: cada tema una sola vista, sin desplazamiento, en oscuro y claro; «Más» y «← Atrás» para moverse. Y hablando: «crea una voz de mujer cálida que se llame Aurora», «usa la voz Aurora», «vuelve a la voz de siempre», «borra la voz Aurora» (pide visto bueno).
- Una voz propia ocupa el puesto de Jean o el de Melanie. Nada cambia hasta que el Founder elige. Si falla, se dice; nunca se pasa a ElevenLabs a escondidas.
- Con una voz propia en uso se conversa frase a frase: escucha el navegador y contesta esa voz.
- Revisión de seguridad independiente antes de integrar: una voz borrada mientras se aprende no vuelve; ninguna grabación queda en claro tras un cierre de golpe; de una voz propia no se guardan frases; el nombre de una menor tampoco vale en la ficha; el puerto lo elige el motor.
- Revisión de exactitud independiente, también corregida: cifras difíciles, idioma de las frases cortas, órdenes que eran de otros aparatos, cortes en aparatos lentos, micrófono abierto al salir de la pantalla, borrar una voz mientras habla otra y voces que ya no se abren al cambiar la clave.
- `npm run voice:own:provision` (`scripts/tablet/own-voice-provision.ts`): descarga comprobada por huella; no dice «listo» hasta que habla y mide el aparato. `JANUS_OWN_VOICE_ENGINE_DIR` cambia la carpeta.
- Ideas aprovechadas de ramas no fusionadas: permiso y espera de menores (PR #50) y puertas de independencia (PR #64).
**(b) Verificado:** 1.159 pruebas unitarias; servidor; sin voz propia, JANUS contesta igual que antes en 34 de 34 comprobaciones; todas las pantallas A/B; `voces-propias-browser.mjs` en teléfono, tablet y ordenador. Con el motor real y sin Internet, JANUS creó una voz en 2,9 s, empezó a hablar en 0,12–0,23 s y siguió con ella tras reiniciar. Intactos: voces de Melanie y Jean, dashboard de Kendra, WhatsApp.
**No comprobado:** la tablet real (velocidad y Linux mínimo), y clonar con el motor real, que necesita la llave gratuita del Founder. `work-runtime-smoke.mjs` ya fallaba en `main` antes de este cambio (línea 158) y no se ha tocado.
**(c) Siguiente:** en la tablet, preparar el motor, escuchar y elegir una voz. Para retirar ElevenLabs del todo faltan oído y modelo propios en la charla libre. La rama de rediseño `claude/telefono-menos-es-mas-20261227` se integra aparte: al hacerlo, subir la caché a v72 y conservar las dos entradas de este archivo.

## 26-dic-2026 · Órdenes con hora y cambio de voz hablando

**Orden Founder (26-dic):** «necesito poder delegar instrucciones a Janus, necesito que Janus controle la domótica de mi casa»; y, hablándole a Janus, «quiero escuchar mi voz», «¿cómo cambio de voz?».
**(a) Qué se cambió**
- Pieza nueva `packages/modules/scheduled-orders` con `apps/runtime/scheduled-orders-runtime.ts`: «todas las noches a las 11 apaga las luces», «apaga la tele en 20 minutos», «todas las mañanas a las 8 dime el tiempo». Se ven y se quitan hablando. Cada orden avanza a su próxima fecha antes de cumplirse; con más de 15 minutos de retraso no se cumple y se avisa. Casa, tiempo y correo (solo lectura). Guardado cifrado.
- «Pon mi voz», «habla con la voz de Melanie», «quiero escuchar mi voz» y «¿cómo cambio de voz?», por voz o texto. En plena charla la voz cambia al momento, también al tocar el botón: antes seguía la anterior hasta cerrar la charla.
- «A la una de la noche» son las 01:00, no las 13:00.
- Tareas hablando o escribiendo, pieza `lego/janus-tareas`: «apunta como tarea…», «¿qué tareas tengo?», «tarea hecha…». Con hora se vuelve un aviso. La lista vive en cada aparato.
- Janus nunca se queda callado: si el servicio de voz no contesta en 10 s, responde por otro camino, sin repetir una orden ya hecha. Una orden larga avisa a los 15 s y dice el resultado al terminar. Con dos ventanas abiertas escucha solo la última. Si el navegador exige un toque, lo pide.
- Encargos a Claude Code, pieza `packages/modules/claude-delegation`: «dile a Claude que…», «desarrolla…», «¿qué le he encargado a Claude?». Se conecta una vez en ☰ → Conexiones → Claude Code (dirección y clave de una rutina suya). Siempre pide el visto bueno en pantalla, sale una sola vez y deja el enlace. Función experimental de Anthropic; probada con un servicio simulado, no con la rutina real.
- La mesa del dueño, pieza `packages/modules/personal-desk` + `apps/runtime/desk-runtime.ts`: «resumen del día», «¿en qué estamos?», «¿qué está pendiente?», cuentas, «apunta un gasto de…», «¿cuánto he gastado este mes?», «anula el último apunte». Lo que aún no puede (llamar, WhatsApp, música) lo dice y ofrece lo más cercano. El resumen también se puede programar.
- «Recuérdame el día 1 de cada mes…» se repite de verdad, también en el iPhone. Antes se apuntaba una sola vez y no lo decía. El 31 usa el último día de los meses cortos.
- Recordatorios: «…, un día antes y 2 horas antes» crea esos avisos (cuelgan del recordatorio: `ag_….m120`), y «cambia el recordatorio de… para…» los mueve con él. «¿Cuánto falta para las 6?», «¿cuánto pago en suscripciones?» y «correos sin responder» se contestan sin modelo.
- Informaciones con fuente, pieza `packages/modules/certified-info`: «¿cuánto vale el dólar?» (Banco Central Europeo) y «noticias de hoy» (BBC Mundo, DW, NOS). Sin clave. Las descargas reales están **sin comprobar**: la red de desarrollo las bloquea.
- Volumen de su voz, pieza `lego/janus-volumen`: «habla más alto», «volumen al 50». Con tele conectada, «sube el volumen» es de la tele.
- Matriz completa de lo que debe hacer, hace y le falta: [2026-12-26-que-hace-janus.md](research/2026-12-26-que-hace-janus.md).
- «Enséñame el tiempo» abre el clima; antes devolvía una lección del curso.
- La cabeza, en un equipo lento, llega al gesto a tiempo, no congela un parpadeo y no pierde la cara mientras gira.
**(b) Verificado:** `scheduled-orders.test.ts`, `ecosystem-runtime.test.ts`, `janus-live.test.ts` y `janus-vivo-browser.mjs`. Además, una orden real por el Core con casa simulada se cumplió a su minuto.
**No comprobado:** aparatos y voces reales en la tablet.
**(c) Siguiente:** la matriz completa de instrucciones.

## 26-dic-2026 · Dashboard de Jean con datos reales, una sola cabeza y el mismo producto en teléfono, tablet y computador

**Órdenes Founder (26-dic):** «No quiero datos de prueba, quiero datos reales… que sea funcional… arquitectura modular tipo Lego»; primero su dashboard, la de Kendra después. Fuera los tres robots de «Estado de Janus»: la cabeza dorada es la única aprobada. Ninguna criatura en su dashboard: son de la app de Kendra. La cabeza gira 360°, con ojos y boca expresivos; ojos en luz dorada, salvo la «explosión» (llamas en movimiento y ojos naranja rojizo).
**(a) Qué se cambió**
- `prototypes/dashboard/lego/janus-en-claude` (nuevo, `node build.cjs --claude`): la página de claude.ai con su Gmail, su Google Calendar y Claude. Resumen, prioridades, agenda, clima con viento para la carpa, ofertas, proyectos y conversación con herramientas. Crear una cita o un borrador espera su toque.
- `build.cjs`: esa página y la que sirve JANUS Core ya no llevan los datos de ejemplo ni escondidos; solo la vista previa de desarrollo los conserva. Pruebas: `public-safe.test.cjs`, `e2e-en-claude.cjs`.
- Teléfono: la misma portada que la tablet, con las dos voces a la vista.
- `lego/janus-activity` 1.0.0 (`tools/cabeza3d`): 81 fotogramas del giro y fuego en vivo. Retirados `janus-nexo-3d`, `janus-3d` y la vista previa del PR #81. `build.cjs --kendra` monta las criaturas en archivo aparte; hoy ninguna pantalla enlaza ese juego.
- Casa: una sola clave de tuya.ai; conversación seguida (`home-scenes/src/talk.ts`). Recordatorios: temporizadores, alarmas y quitar. Clima: preguntas por día y lugar. Portada quieta: 2 % del procesador; con la CPU frenada seis veces, 8 % y 14 % con cámara y gestos (medido el 26-12-2026 en Chromium; en la tablet real, sin medir).
**(b) Intacto y verificado:** núcleo, tipos, maquetación, desplazamiento, sin red, redes y pagos, piel A/B y cabeza en cinco tamaños. Las pantallas servidas por el Core dicen lo mismo con y sin los ejemplos.
**No comprobado:** iPhone y Samsung reales; clave de tuya.ai con aparatos de verdad; Open-Meteo (bloqueado en el entorno de trabajo).
**(c) Siguiente:** encargos y órdenes programadas por voz, herramientas propias para el agente en directo, y la matriz completa de instrucciones.

## 24-dic-2026 · Auditoría del panel: sin saltos, sin datos inventados, botones que cumplen

**Orden Founder (24-dic):** auditar qué hace cada botón y corregirlo. Informe: `docs/research/2026-12-24-auditoria-dashboard.md`. Incluye la rama `claude/janus-vivo-20261224` (voz en directo): se publican juntas.
**Pintado** (`src/pintar.js`): portada y Sala cambian solo lo que cambió; las demás pestañas se rehacen si su contenido cambia.
**Verdad** (`src/verdad.js`): con el Core encendido ninguna pestaña enseña ejemplos; los ejemplos quedan en la vista previa sin Core.
**«Tu visto bueno»** no funcionaba: `approval-chip.js` no importaba `authHeaders` y el `catch` lo ocultaba.
**Reparto** (`src/distribucion.js`): mide el tamaño real y no el de la animación de entrada.
**Filtro nuevo, obligatorio:** `prototypes/dashboard/tests/efecto.mjs` (`PARTE=1/3`, `SOLO_PORTADA=1`, `SOLO_BOTONES=1`). El inventario anterior solo comprobaba registro, no efecto.
**No comprobado:** Samsung real, micrófono, voz con su cuenta. **Siguiente:** unir a `main` con permiso del Founder.

## 24-dic-2026 (noche) · La cabeza es la del robot, y Janus oye también una voz baja

**Orden Founder:** «Dije la cabeza del robot, expresiva. No una cara»; «aún no responde». Prohibido poner imágenes que no se han pedido: se usa lo que el producto ya tiene.
**Cabeza** (`lego/janus-activity` 0.3.1): fuera el rostro de bronce. Es la cabeza dorada de «Estado de Janus» (`janus-gold/assets/obj/bot.webp`) con nueve gestos en el visor: atento, parpadeo, boca a media y abierta, alegre, pensativo, triste, sorprendido y concentrado. Se generan con `tools/cabeza-robot.cjs`; el orden es el de `GESTO`.
**Por qué no contestaba:** en la cuenta de voz no consta ninguna conversación abierta desde la tablet. HECHO: la puerta de voz exigía un volumen fijo que una voz a cierta distancia no alcanza, y cada intento fallido la subía. INFERENCIA, sin comprobar en la Samsung: esa era la causa.
**Cambios** (`apps/pwa/janus-live.js`, `src/vivo.js`): umbral según el ruido de la casa; una voz floja se sube antes de enviarla; tras el saludo o al tocar a Janus la charla se abre al momento (15 s de espera); tocar a Janus ya nunca lo apaga (para eso están «Terminar» y «Parar»); un micrófono mudo se vuelve a pedir y, si sigue mudo, se dice. Lo que impida conversar queda en el registro de la tablet como «Conversación en directo: …»; `sh status.sh` enseña las últimas líneas.
**QA:** voz a menos de una décima parte del volumen normal, con el servicio real en Chromium: entendida y contestada. `tests/janus-live.test.ts` y `tests/janus-vivo-browser.mjs` cubren voz floja, toque y micrófono mudo.
**No comprobado:** la Samsung real.

## 24-dic-2026 · Janus en directo: saluda, escucha y conversa solo

**Orden Founder (24-dic):** que al abrir reconozca, salude y escuche sin tocar botones; que la charla no se corte al abrir pantallas; Sala a la vista; clima útil con su ubicación; «actualízate» sin Termux; nunca más «Failed to fetch»; fuera el robot de la franja, solo una cabeza que exprese lo que siente.
**Conversación** (`apps/pwa/janus-live.js`, `src/vivo.js`, `apps/runtime/live-voice.ts`, `POST /api/voice/live`): el micrófono espera en el aparato sin enviar nada; al oír una voz abre la charla con el agente propio de ElevenLabs y manda también el segundo y medio anterior. Se cierra tras 25 s de silencio. El agente se busca por nombre con la clave de la tablet: ningún identificador en Git. Órdenes a Janus con la herramienta `janus`; pantallas con `abrir_pantalla`. Tope: `JANUS_LIVE_DAILY_MINUTES`, 15 al día. Sin ese servicio se sigue como antes, frase a frase.
**Saludo:** una vez por sesión, o tras 30 min fuera. El navegador no deja sonar sin un toque salvo en la app instalada: fuera de ella vale tocar en cualquier sitio. Si se para a mano, se queda parado.
**Cabeza** (`lego/janus-activity`, `assets/cabeza.webp`): corregida, ver la entrada siguiente en el tiempo («La cabeza es la del robot»).
**Escribir:** «abre…» y «conecta…» llevan a la pantalla; lo que no es una función lo contesta conversando. Si Janus se reinicia, la página espera, entra otra vez y reenvía con la misma marca (`requestId`): una orden no se ejecuta dos veces.
**«Actualízate»** (`self-update.ts`): el mismo actualizador de la tablet; solo reinicia el proceso que lanzó su supervisor.
**Gestos con la mano:** se encienden al entrar; el botón los apaga y se recuerda.
**Portada:** Sala junto a Janus, hablar pasa a botón pequeño, abajo lo más usado primero. Clima: ahora, sensación, viento, rachas, lluvia, próximas horas y mañana; ubicación automática; sin el medidor redondo.
**QA:** `tests/janus-live.test.ts`, `tests/janus-vivo-browser.mjs`. Además, conversación real en Chromium con voz sintetizada: frase completa entendida y respuesta hablada.
**Límites:** el servicio de voz entrega la frase al terminarla, no palabra a palabra; las barras muestran que se oye. «Dictar» sí escribe palabra a palabra.
**No comprobado:** micrófono, eco, cámara y velocidad en la Samsung real; iPhone.
**Siguiente:** el Founder conecta casa, correo y calendario una vez por cuenta.

## 24-dic-2026 · Portada rehecha con estudio de mercado, conversación clara y Melanie protegida

**Orden Founder (23/24-dic):** estudio de la competencia y aplicarlo aquí; nada de desplazamientos; botones a la vista; que la voz de Melanie no se pierda. Estudio: `docs/research/2026-12-23-competencia-dashboard.md`.
**Portada** (`src/portada.css`, `src/dash.js`): todo se mide desde el alto y ancho de la ventana (`--u`), así cabe sin deslizar. Antes las filas tenían mínimos fijos y no se había probado en el tamaño real de la tablet.
**Hablar y dictar** (`src/escucha.js`): «Hablar con Janus» conversa; «Dictar» escribe en directo y no envía. Saludo automático o manual. Sin sesión, Janus entra solo o enseña el botón allí mismo, y contesta después a lo que se le escribió.
**La voz de Melanie** (`apps/pwa/assistant-voice.js`). Tres caminos la quitaban en silencio: (1) el saludo salía sin sesión y hablaba la voz genérica del aparato; (2) elegir el robot masculino cambiaba la voz; (3) para oír la muestra de Jean había que dejarla elegida. **Regla nueva: la voz solo cambia en «Voz de Janus»; la voz genérica ya no habla por Janus; si la oficial falla se dice el motivo.** La tablet recupera Melanie una vez. La portada enseña «Voz: Melanie». Lo protege `tests/assistant-voice-official.test.mjs`.
**Tope de voz:** `JANUS_ELEVENLABS_DAILY_CHARS`, 3000 letras al día por defecto, sin cambiar. El saludo se guarda y no gasta dos veces.
**Velocidad:** los brillos decorativos repintaban la pantalla sin parar; en táctil pasan una vez. El robot 3D reduce su ritmo si el aparato va justo.
**Pagos:** Hostinger se lee con la clave que ya usa Conexiones.
**Día a día sin internet** (`weather-runtime.ts`, `offers-runtime.ts`, `mail-runtime.ts`, `ofertas-vivo.js`): el tiempo, el correo, el calendario y las ofertas se quedan con lo último leído y su hora, y se ponen al día solos al volver la red. Con JANUS encendido ya no hay ofertas ni datos de muestra en la portada, tampoco en el teléfono.
**Correos prioritarios:** un aviso no entregado se repite hasta que llega; sin responder, recuerda cada dos días; los dos más urgentes salen los primeros en la portada.
**Viento y carpa:** aviso desde 35 km/h y peligro desde 40 (se cambian en Clima). Mira rachas; avisa hasta 48 h antes y otra vez 3 h antes. Franja en la portada y tarjeta arriba en Clima.
**Ofertas:** lista propia, tallas por marca (solo en la bóveda, nunca aquí) y tiendas con la búsqueda hecha. Buscar solo necesita «Conversación libre» y gasta por uso.
**Planes con la niña** (`plans-runtime.ts`, `plans-seed.ts`, `plan-search-adapter.ts`, `src/planes.js`, `/api/plans`): opción A y B con día, clima, distancia, transporte, alojamiento y coste; «A mi agenda» deja dos recordatorios. Trae siete planes leídos en resultados de búsqueda el 24-12-2026, sin abrir sus páginas: fechas y precios por confirmar; caducan solos. Con «Conversación libre» busca cada semana y avisa de lo nuevo; salen la edad y la zona aproximada, nunca el nombre.
**Intacto y comprobado:** voz de Melanie, Sala, Redes, Pagos, Archivos, reparto de tarjetas y los otros productos (no se han tocado).
**Siguiente:** unir a `main` con permiso del Founder; él conecta Gmail e iCloud con contraseña de app, toca «Usar mi ubicación» en Clima y activa los avisos.
**No comprobado:** micrófono, voz y velocidad en la Samsung real; iPhone; tiempo real, buzones y búsquedas con sus cuentas.

## 23-dic-2026 · Voces funcionando en la tablet; selector visible y reconexión sola

**Confirmado por el Founder en su Samsung:** la voz oficial de Melanie y la suya clonada están conectadas y se oyen bien.
**Corregido** (fallos vistos en sus fotos): el selector «Voz de Janus» del menú ☰ salía con letra oscura sobre fondo oscuro; ahora tiene título y contraste propio en A y B. Al conectar una clave con Janus reiniciándose salía «Failed to fetch»; ahora espera hasta 90 s, entra solo y repite. Solo se repite la conexión de claves, nunca una orden o publicación. Caché PWA v59 (la v58 es de la rama `claude/janus-ojos-20261223`).
También se cortaban los botones de la cabecera cuando aparecía «Aprobar»: ahora bajan a su propia fila.
**QA:** `npm test` 1049 correctas; `tablet:browser` 21/21, con contraste y recorte medidos y un corte real de sesión durante la conexión.

## 23-dic-2026 · Janus lee fotos, PDF y documentos, y reconoce la cara de su dueño

Orden Founder (23-12): nada de «guardado pero no leído» ni «reconocimiento pendiente»; terminarlo.
**Leer** (`packages/modules/file-reader`, `packages/adapters/src/pdf-text.ts`, `apps/runtime/file-reader-runtime.ts`, `POST /api/attachments/:id/read`): lo que se envía con «+» se lee al enviarlo; en Archivos hay «Leer» y se puede preguntar. Por voz o texto: «lee la última foto», «¿qué dice el PDF …?», y durante diez minutos «¿y cuándo vence?». Word, Excel, PowerPoint, texto y PDF con texto se abren en la tablet; fotos y PDF escaneados los mira la IA conectada. Sin IA enseña el texto y dice qué falta conectar.
**Seguro:** el contenido viaja cercado como datos; nada escrito dentro de un archivo crea una orden. El PDF se abre en un hilo aparte con límite de tiempo, páginas y memoria. Un proyecto «solo modelo propio» y el modo sin conexión se respetan. Foto grande o de iPhone: el navegador hace una copia JPEG de 2000 px (`PUT …/view`); el original no cambia.
**Cara** (`packages/modules/face-id` 1.1.0, `apps/pwa/face-tablet.js`, `face-tablet-worker.js`, `/api/identity/face/me`): ☰ → «Reconocer mi cara», una vez y con permiso expreso. Después, al abrir la app, una mirada breve y «Hola, Jean. Te he reconocido». Se calcula en el propio navegador con la misma CSP que los gestos; al Core llegan 128 números, nunca una foto, y solo queda una plantilla cifrada. «Olvidar mi cara» la borra. La llave de la bóveda se crea sola.
**Qué no hace:** no abre sesión ni autoriza (una foto podría engañar a la cámara); pagar, dar acceso, borrar o abrir la puerta siguen con el Face ID del aparato. A otra persona no se la nombra ni se la guarda. Sin permiso de cámara previo, al abrir no se pide.
**Umbral medido:** 20 caras, 190 parejas; personas distintas de una misma foto llegan a 0,924 de coseno, así que el límite habitual de la librería las confundiría. Se exige 0,945 con tres tomas promediadas. No está calibrado con la cara del Founder: si no le reconoce, «Volver a aprender mi cara».
**QA:** `tests/file-reader.test.ts`, `tests/face-tablet.test.ts`, `redes-pagos.cjs`. Chromium con cámara simulada y los modelos reales (fuera del repo): alta, otra luz, otra persona, dos personas y cámara soltada. Caché PWA v58.
**Dependencias:** `unpdf` 3.1.0 (MIT). `@vladmandic/face-api` 1.7.15 (MIT, archivado en 2025) se descarga verificado a la tablet, unos 13 MB, no entra en Git; la licencia de los pesos aparte de la del paquete está por confirmar.
**No comprobado:** lectura con la cuenta de IA real, cámara y velocidad en la Samsung, y fotos HEIC de verdad.
**Límites:** sin borrado de archivos (tope 500 MB). Office antiguo (.doc, .xls, .ppt) no se lee. HEIC solo se prepara en un navegador que sepa abrirlo (Safari sí).

## 23-dic-2026 · Correo real con lista prioritaria, y Archivos para subir y bajar

Orden Founder (23-12): ver sus cuatro buzones, el seguimiento de los correos prioritarios y poder subir y descargar archivos.
**Causa:** la pestaña «Correo» era una maqueta (apuntaba direcciones en el navegador y nunca leía nada) y el «+» del chat no entregaba los archivos al Core: solo el nombre, o el texto mezclado con la orden.
**Correo** (`packages/modules/mail-hub`, `packages/adapters/src/imap-reader.ts`, `apps/runtime/mail-runtime.ts`, `prototypes/dashboard/src/correo.js`, rutas `/api/mail*` solo Founder): una bandeja para todos los buzones, lista prioritaria (correo, dominio o palabras) y seguimiento: nuevo, sin responder con sus días, o atendido. Responder desde cualquier aparato lo cierra solo. Aviso al teléfono sin remitente ni asunto. Se abre como texto, sin imágenes remotas; los adjuntos se bajan o se guardan en Archivos. Por voz: «¿tengo correos nuevos?», «avísame de los correos de …».
**Solo lectura de verdad:** el lector solo conoce LOGIN, EXAMINE, SEARCH y FETCH con PEEK. No puede enviar, borrar ni marcar. Las claves van a la bóveda; los mensajes, solo en memoria; lista y seguimiento, cifrados.
**Conectar:** ☰ → Conexiones → «Correo», un buzón tras otro, con contraseña de app. Un dominio propio se reconoce por sus MX. Los casos prioritarios usan ese mismo buzón sin otra autorización.
**Archivos** (`src/archivos.js`, `GET /api/attachments`): el mismo almacén del «+»; lista, subida y descarga. El «+» sube ahora el original y lo manda aparte de la orden.
**Coherencia:** «Prioridades» enseña los correos reales en cuanto hay un buzón (la muestra desaparece); se retira `vendor/mail-hub.js`. Esta rama contiene el PR #107 (Redes, Pagos, voces). Caché PWA v57. Dependencia nueva: `postal-mime` (MIT-0, sin dependencias).
**No comprobado:** buzones reales de Google y iCloud, y la descarga en la Samsung.
**Límites:** No hay borrado de archivos. Microsoft/Outlook no está cubierto.
**Solo el Founder:** crear una contraseña de app en cada cuenta y pegarla en Conexiones.

## 23-dic-2026 · Redes, Pagos, reparto sin huecos y voces a la vista

Orden Founder (23-12): «Hola, Jean»; sin espacios muertos en tablet, ordenador y teléfono; una sección propia para redes al lado de Correo, en orden cronológico; control de pagos y consumos con aviso dos días antes y uno antes; las voces de Melanie y Jean funcionando.

**Redes** (`packages/modules/social-hub`, `apps/runtime/social-runtime.ts`, `prototypes/dashboard/src/redes.js`): cuentas abiertas y cerradas aparte, de más nueva a más antigua. Una cuenta sin confirmar lo dice; marcarla cerrada no la borra. Facebook, Instagram y Threads se conectan en ☰ → Conexiones. Publicar son dos pasos: revisar y «Publicar ahora»; por voz solo se prepara. Enlace a Meta Business Suite.
**Pagos** (`packages/modules/payments-watch`, `apps/runtime/payments-runtime.ts`, `prototypes/dashboard/src/pagos.js`): fecha, importe, consumo y avisos a las 9:00. Sin fecha no se inventa ninguna. Los totales no suman monedas distintas. El consumo de ElevenLabs se lee solo; las suscripciones de Claude, ChatGPT y Gemini se apuntan a mano o se abren en su página.
**Reparto** (`prototypes/dashboard/src/distribucion.js`): mide las tarjetas y cuadra las columnas en cada pestaña. `tests/redes-pagos.cjs` lo vigila en CI: 21 pestañas, siete tamaños, A y B.
**Voces:** sin la clave de ElevenLabs JANUS habla con la voz del aparato. La portada muestra ahora «Conectar voces», que abre ese formulario; desaparece al conectarla.
**Reglas:** importes, fechas y enlaces personales del Founder nunca van al repositorio (es público): viven en los libros sellados del dispositivo. Caché PWA v57.
**No comprobado:** claves reales de Meta y Threads, y el sonido de las voces en la Samsung.
**Solo el Founder:** pegar las claves; poner fecha a los pagos que falten; marcar qué cuentas se cerraron.

## 23-dic-2026 · JANUS reconoce al Founder sin pedirle nada; Face ID solo para lo delicado; gestos multimedia

Orden Founder (23-12): «Es mi dashboard, es mi asistente, es mi casa»; que no le pida identificarse, Face ID del aparato solo para acciones delicadas, y gestos para reproducir, parar, pasar y subir volumen.
**Causa del «Identificarme» constante:** la sesión caducaba a los 15 min fijos y vivía solo en memoria (cada cierre de Termux la borraba); la PWA esperaba un toque.
**Hecho:**
- Entrada automática: con la llave del aparato registrada, la PWA entra sola al abrir, al volver y cuando la sesión caduca (`apps/pwa/dashboard-access.js`, `apps/pwa/app.js`). Si la llave falta o no coincide, lo dice y no reintenta en bucle. Si el Founder cierra la sesión a propósito, no vuelve a entrar sola en esa pestaña hasta que toque «Identificarme».
- Sesión deslizante: se renueva con cada uso; solo 15 min sin uso la cierran (`packages/security/src/authority-auth.ts`). La app la mantiene viva cada 5 min mientras está a la vista.
- Face ID del aparato (llave de acceso WebAuthn con verificación) al APROBAR lo delicado: dinero/créditos, accesos, escrituras de base de datos, borrados, puerta (`DEVICE_FACE_OPERATIONS` en `packages/core/src/authority.ts`, `/api/approvals/:id/decision`, `apps/pwa/founder-face.js`). Rechazar no lo pide. Las tres raíces (rotar llaves, desactivar auditoría, transferir autoridad) siguen exigiendo el puente nativo. La primera llave de acceso se puede crear desde el propio aparato de JANUS (loopback); `JANUS_ALLOW_PASSKEY_BOOTSTRAP=false` lo cierra.
- Gestos multimedia opcionales en el MISMO motor (`media:true`): ✌ reproducir/pausa, puño stop (y pausa del control), palma rápida de lado siguiente/anterior, 👍/👎 volumen. Tablet: lo que suena dentro de Janus o, si nada, la tele Samsung (teclas nuevas stop/next/previous). Escritorio: `--media` con teclas multimedia del sistema.
**QA:** tipos; `npm test` 1021/1021 (1 omitida, tras fusionar main con calendarios); `dashboard:test` 39/39; `tablet:browser` 20/20 en Chromium; pruebas nuevas de sesión deslizante, política de Face ID y gestos multimedia.
- Saludo corregido: «Hola, Jean» (nunca «Jan»). Caché de la PWA v56.
**No comprobado:** Samsung real, Face ID real en Chrome Android, tele real, escritorio con cámara.
**Pendiente (orden del Founder, mismo día):** correo de las 4 cuentas con lista prioritaria en A/B; subir y descargar archivos en A/B; reconocimiento facial por cámara (necesita un modelo que hoy no corre en la tablet).

## 23-dic-2026 · Google Calendar y el calendario del iPhone

Orden Founder (23-12): JANUS debe ver su Google Calendar y ser compatible con el iPhone.

**Hecho:** ☰ → «Conexiones» incluye «Google Calendar» (dirección secreta iCal, solo lectura) y «Calendario del iPhone» (iCloud por CalDAV, con contraseña de app). Las citas salen en «Mi día», en «Recordatorios» (7 días) y por voz o texto: «¿qué tengo mañana?», «¿qué tengo el jueves?», «¿cuándo es mi próxima cita?». Los recordatorios del Founder se copian a un calendario propio de iCloud, «JANUS», con alarma: el iPhone avisa aunque la tablet esté apagada.
**Reglas:** `packages/adapters/src/calendar-hub.ts` escribe solo en «JANUS» y nunca cambia los demás calendarios. Las citas viven en memoria; en disco solo quedan identificadores y huellas (`iphone-reminders.json`). Las claves van a la bóveda y no salen de los servidores de Google o Apple. Dependencia nueva: `ical.js` (MPL-2.0, sin dependencias propias).
**QA:** Core real con iCloud y Google simulados (claves malas y buenas, zonas horarias, repeticiones, sin conexión, alta y baja de avisos) y pantallas medidas en cinco tamaños, A y B. El arranque con candado antiguo se reprodujo con una instalación anterior: la versión de `main` lo resuelve.
**No comprobado:** las cuentas reales de Apple y Google, y la alarma en el iPhone del Founder.
**Pendiente:** abrir JANUS en el propio iPhone (necesita HTTPS, ver `docs/tablet-node.md`). Google tarda en refrescar su dirección iCal: una cita nueva puede no verse al momento.

## 23-dic-2026 · Entrar en la tablet cuando JANUS está apagado

**Caso real (fotos del Founder, 20:15):** «Identificarme» decía «No he podido verificar este dispositivo» y «Vincular este dispositivo» estaba siempre a la vista. Causa probable, por el icono de Termux ausente: Android había cerrado Termux y Chrome mostraba la copia guardada. Reproducido con el Core apagado; falta el registro de la tablet para confirmarlo.
**Corregido:** la dashboard dice que JANUS está apagado, espera y termina sola la entrada pedida. Cada fallo tiene su texto (apagado, llave sin registrar, llave distinta). «Vincular» solo aparece si falta la llave. Abrir Termux arranca JANUS sin escribir nada (`scripts/tablet/autostart.mjs`, un bloque en `~/.bashrc`; `JANUS_AUTOSTART=off` lo desactiva). Un candado antiguo ya no impide arrancar. Caché PWA v54.
**No comprobado:** la Samsung y por qué Android cerró Termux.

## 23-dic-2026 · 3 Kings en Hostinger

`https://3kings.infinityseed.group` publicado con OK del Founder. En `config/ecosystem.json`, 3 Kings pasa de publicación manual a Hostinger: JANUS puede cambiar sus textos y publicarlos con aprobación, igual que en JP. Detalle en el HANDOFF de `infinity-chatbox-platform`.

## 23-dic-2026 · La casa y la tele se conectan desde la pantalla, sin Termux

Orden Founder (23-12): adelantar todo lo posible y dejar su intervención para el final.

**Hecho:** ☰ → «Conexiones» incluye «Casa» (Access ID y Access Secret de Tuya) y «Tele Samsung» (botón «Buscar la tele»; IP y HDMI de la PlayStation, opcionales). La pestaña «Casa» lleva a esa ventana si no hay nada conectado. Un solo código de alta: `connectTuya` y `connectTv` en `scripts/tablet/connect-home.mjs`, usado por la pantalla y por Termux. Cada dato se comprueba antes de guardarse; la clave no vuelve al navegador ni entra en el inventario. Caché PWA v53.
**QA:** Core real con Tuya simulado (clave mala, clave buena, sin sesión), emparejado de la tele con doble de prueba y ventana medida en seis tamaños, A y B.
**No comprobado:** aparatos y televisor reales del Founder.
**Queda solo para el Founder:** pegar las claves en «Conexiones», aceptar el permiso en la tele, probar gestos, voz y avisos en la Samsung, emparejar `/kendra`.

## 23-dic-2026 · Gestos con la mano, ajustados con manos reales

Orden Founder (23-12): confirmar que los gestos para controlar la pantalla están implementados y, si no, completarlos.

**Estado previo:** integrados en `main` desde la PR #98, probados solo con puntos sintéticos. Con fotos reales y el reconocedor oficial: activar, mover, desplazar y pausar funcionaban; el toque con pinza no.
**Corregido en el mismo motor** (`packages/modules/vision-gesture/src/index.js`, opciones nuevas sin cambiar los valores del escritorio) **y en su host** (`apps/pwa/vision-tablet.js`):
- La pinza se cierra poco a poco y el motor la olvidaba a mitad de camino: ahora la conserva 0,9 s.
- El cursor sale del nudillo del índice, no de la punta: no se mueve al pinzar y llega a las cuatro esquinas.
- Control con margen de 34 px; las tarjetas se amplían igual que con el dedo; el cursor se ilumina sobre un control.
- Palma apartada = desplazamiento seguido; volver al centro lo detiene. Con una ventana abierta se mueve su contenido.
- Cursor y aviso quedan por encima de las ventanas (capa superior del navegador); el aviso se atenúa a los 6 s.
- Perder la mano un instante, una segunda mano o una página ocupada ya no apagan el control. La pantalla no se apaga sola mientras está activo.
**QA:** `tests/vision-tablet.test.ts` + `tests/fixtures/vision-real-hands.json` (falla con el motor anterior). Chromium con cámara simulada hecha con fotos reales: ☰, una pestaña de «Mi ecosistema» y una tarjeta, en tablet vertical y horizontal y teléfono; error máximo 4 px. Caché PWA v52.
**No comprobado:** cámara, luz y velocidad de la Samsung. **Límites:** solo dentro de Janus, no en otras aplicaciones de Android; zoom con dos manos no disponible en la tablet; no está en `/kendra`.

## 23-dic-2026 · JANUS y el ecosistema: ver, cambiar, publicar y deshacer

Orden Founder (23-12): terminar JANUS y dejarlo operativo; que reconozca todo el ecosistema, interactúe, modifique y hable con la voz oficial de Melanie y la suya clonada.

**Productos (8):** `config/ecosystem.json` es la única lista (web, ChatBox, IBA, RutaGo, APG, 3 Kings, JP CLIPRZ, RA Legal): dirección, repositorio, rama EN PRODUCCIÓN y vía de publicación. Si cambia la rama de producción de un producto, se actualiza aquí.
**Órdenes (voz, texto o pantalla, mismo circuito):** «¿cómo está mi ecosistema?», «abre RutaGo», «en APG cambia “X” por “Y”», «deshaz el último cambio de APG», «limpia la caché de RutaGo», «publica IBA». Intérprete puro en `packages/core/src/ecosystem.ts`; precios, horarios y servicios de los asistentes siguen en su circuito de conocimiento validado.
**Cambio de texto:** `packages/adapters/src/ecosystem-tool-adapter.ts` busca el texto en el código y en la web, muestra antes → después, espera «Aprobar», publica, vuelve a leer la web y guarda el commit en la misma rama sin forzar. Si algo no cuadra, repone la página. Hostinger: InfinitySeed Group, RutaGo, APG y JP. Vercel: IBA. ChatBox y 3 Kings: se guarda en el código y se dice que falta publicar en Netlify. RA Legal: solo estado y abrir.
**Conexiones:** ☰ → «Conexiones» (`apps/pwa/founder-ecosystem.js`, `apps/runtime/ecosystem-runtime.ts`). El Founder pega cada clave una vez; se comprueba contra el servicio y no se devuelve. GitHub, Hostinger y Vercel van a la bóveda cifrada; voces y conversación libre, al archivo privado del dispositivo, con reinicio automático en la tablet. Las dos voces se encuentran solas en la cuenta de ElevenLabs (`findVoices`), sin identificadores en el repositorio.
**Corregido:** el conector de Claude enviaba `temperature`, que los modelos actuales rechazan; el menú ☰ quedaba detrás de las tarjetas en el teléfono y se salía con el teléfono tumbado. Caché PWA v51.
**QA:** `tests/ecosystem.test.ts` y `tests/ecosystem-runtime.test.ts` (Core real con Internet simulado: conectar, aprobar, rechazar, publicar, reponer y deshacer). Lectura probada contra las webs y repositorios reales sin escribir. Ventanas medidas en seis tamaños, A y B.
**No comprobado:** una publicación real desde la tablet (necesita las claves del Founder) y las voces sonando en ella.
**Siguiente:** claves en ☰ → Conexiones; alta de la casa (`connect-home.mjs`).

## 23-dic-2026 · JANUS activo en la Samsung del Founder y primeras correcciones de uso real

**Comprobado en la tablet (fotos del Founder):** actualización automática `7db06ac` → `25b94e1`, copia verificada de la base, llave del propietario registrada por primera vez, sesión «Núcleo conectado» en `/dashboard/b`, acceso directo añadido a la pantalla de inicio y recordatorio por chat guardado con la hora correcta. Termux se cerró una vez sin error de JANUS en el registro; causa no determinada (la batería ya estaba en «No optimizado»). `termux-setup-storage` no obtuvo permiso: la llave se registró pegándola en `~/llave.pem`.

**Corregido:** el chat de A/B volvía solo al primer mensaje en cada redibujado; la portada se desplazaba hacia un lateral vacío (brillo decorativo del fondo); el panel «Recordatorios» entiende la frase completa («recuérdame en tres minutos…») y esa frase manda sobre las casillas; «Hola» recibe un saludo en vez del aviso de herramienta inexistente. Regresión en `prototypes/dashboard/tests/chat-scroll.cjs` (CI, A y B). Caché PWA v48.

**Estado: integración en `main` ordenada por el Founder el 23-12** (la tablet se actualiza sola desde `main`).

**Ampliación del mismo día (A, B y `/kendra`):**
- Chat: abre siempre en el último mensaje; solo el dedo del usuario mueve la lectura (`tests/chat-scroll.cjs`).
- Tarjetas: al tocarlas se abren en una ventana grande con el detalle; Atrás y «Cerrar» vuelven a la pestaña. Sin desplazamiento lateral ni cajas con desplazamiento propio (`src/ampliar.js`, `src/ampliar.css`).
- «Estado de Janus» muestra solo el robot y su estado; las formas, ánimos, ojos y modelos GLB están en la ventana «Cambiar aspecto» (`src/avatar.js`). No se eliminó ninguna opción.
- «Mi equipo» abre una ventana con cada persona y su estado (`apps/pwa/team-panel.js`); el enlace a `/work/team` aparece solo si la plantilla laboral está instalada.
- Iconos 3D del mismo material en A, B y Kendra (`lego/janus-gold`), botones 3D y contraste revisado. SOS de Kendra pasa a la cabecera en tablet.
- Voz: Melanie es la predeterminada y la voz del Founder la alternativa masculina, también en recordatorios; sin clave configurada se usa la del dispositivo. Alta en la tablet: `scripts/tablet/connect-voice.mjs` (la clave la escribe el Founder en Termux; los identificadores de voz no se publican).
- Prueba nueva de medidas: `prototypes/dashboard/tests/pantallas.cjs` recorre todas las pestañas en seis tamaños (teléfono, tablet y computadora, vertical y horizontal), incluida en CI.

**Pendiente en la Samsung:** aviso de prueba con la app cerrada, emparejar `/kendra`, gestos y voz. La conversación libre necesita un modelo configurado; en esa tablet no hay ninguno.
**Control del hogar (Core 23-12):** órdenes por voz o texto del Founder y pestaña «Casa» con aparatos reales, estado confirmado por lectura, escenas, televisor Samsung y cámaras. Piezas: `packages/modules/home-scenes/src/command.ts` (entiende la orden), `packages/adapters/src/{tuya-client,samsung-tv,home-hub}.ts`, `/api/home`, `apps/pwa/founder-casa.js`. Alta única en Termux: `node scripts/tablet/connect-home.mjs` (guía en `docs/home-control.md`). Kendra solo luz, ventilador y calefacción que su tutor permita. Probado con nube y televisor simulados; **sin probar con los aparatos reales del Founder**.

**Corregido por la revisión automática:** A y B muestran las mismas pestañas en cada vista, nombre del compañero legible en B y pestañas en fila propia en tablet vertical. Para medir el contraste en local hace falta `SHARP_MODULE`; sin ella esa parte de `skin.cjs` se omite.

**Siguiente (órdenes del 23-12):** 1) alta de la casa con el Founder y ajuste a sus aparatos. 2) sincronizar JANUS con el ecosistema (chatboxes, landings) y publicar por voz o texto. 3) llevar la isla de chat a mitad de tamaño y lectura completa en tablet al resto de productos.

## 22-dic-2026 · Recordatorios del Founder, gestos sin Termux y respuesta visible en A/B · PR #98

Orden Founder (22-12): terminar los gestos, actualizar JANUS en la Samsung, dejar funcionales su dashboard y la de Kendra, que JANUS le recuerde lo suyo y las actividades conjuntas, y ejecutar sin detenerse. Se interpreta como autorización para integrar la PR #98 en `main`, única vía por la que la tablet se actualiza.

**Recordatorios:** antes de este cambio el Core no permitía al Founder crear ni recibir recordatorios (solo a colaboradores). Ahora «recuérdame mañana a las 9 llamar al gestor», «recuérdanos a Kendra y a mí el sábado a las 11 ir a la piscina», «recuérdale a Kendra…», «¿qué recordatorios tengo?» y «marca como hecho el recordatorio de…» funcionan por voz y texto, sin modelo ni coste. Intérprete puro en `packages/core/src/reminder-intent.ts`; ejecución en `reminderSteps`/`applyReminderIntent` (`apps/runtime/server.ts`) sobre la MISMA agenda `/api/work/agenda` (cifrada en reposo) y sobre la agenda de Kendra ya existente (`addTutorAgendaItem`). No es una herramienta del Blueprint: es la agenda propia de quien habla, exige sesión y no se abre a una voz reconocida como de otra persona. Repetición diaria/semanal (`repeat`). `GET /api/work/agenda?scope=own` da la agenda propia; sin `scope`, el Founder sigue viendo solo lo laboral del equipo.
**Panel:** `apps/pwa/founder-agenda.js`, en ☰ → «Recordatorios» (A y B), sin tocar la rejilla aprobada. Aviso en pantalla con la voz del dispositivo si la app está abierta; Web Push si está cerrada (`sw.js`, `POST /api/work/push/test` envía un aviso de prueba).
**Gestos:** ya no hace falta Termux. La primera vez que el Founder identificado toca «Gestos con la mano», el Core descarga y verifica los activos (`POST /api/vision/prepare`, mismo aprovisionador). El comando sigue disponible como alternativa.
**Corregido:** la dashboard sustituía la respuesta de JANUS por «JANUS CORE terminó el proceso…»; ahora muestra la respuesta (`janus-model-gateway.js`, con prueba).

**QA:** 990 pruebas, 989 PASS, 1 SKIP, 0 FAIL; typecheck, dashboard:test (39), tablet:test e instructions:audit OK. Chromium con Core real y cámara simulada: A y B crean/listan recordatorios, salta el aviso, los gestos se descargan desde la app y el reconocedor queda listo; `/kendra` emparejada muestra la actividad conjunta; sin errores de página. Caché PWA v47.
**No comprobado (requiere la Samsung):** entrega real de Web Push con la app cerrada, detección de una mano real, micrófono y voz.
**Límite conocido:** el texto de una orden queda en claro en el historial de conversación y eventos locales, como cualquier otra orden; el cifrado cubre la agenda.
**Siguiente:** publicación del ecosistema desde JANUS (landings APG y RA Legal, web principal) por voz o texto, aún sin empezar en este ciclo.

## 14-dic-2026 · Gestos con la mano en la tablet (host de navegador) · PR #98

Orden Founder: continuar donde quedó la fase gestual, verificar que se trabaja sobre la última versión y dejar JANUS listo para usarlo en la Samsung (Termux). Agente: Claude Code.

**Verificación de continuidad (ejecutada, no supuesta):** 108 ramas remotas ordenadas por fecha de commit; la más reciente es `chatgpt/approved-tablet-layout-20261124` (PR #98, borrador) con HEAD `176c595` del 13-12, descendiente directa de main `480a0b9` (cero por detrás). Core CI 49046015596 y Dashboard A/B CI 49046015626 del HEAD `176c595`: SUCCESS (cierra el pendiente «confirmar CI del HEAD final»). Primera ejecución LOCAL de `npm run continuity` y `continuity:guard -- --base=main` (READY), que los relevos del 1 al 13-12 no pudieron ejecutar por DNS. Línea base local en `176c595`: typecheck OK; 974 pruebas, 973 PASS, 1 SKIP (requiere `npm run dashboard:build` antes de `npm test`, igual que CI).

**Implementado:** host de navegador del MISMO motor `packages/modules/vision-gesture` (servido en la ruta exacta `/vision-gesture.js`, sin copia): `apps/pwa/vision-tablet.js` (cámara frontal solo por toque explícito, ~12 fps, cursor/toque por pinza/desplazamiento/pausa dentro de la página, apagado al ocultar/cerrar/error) y `apps/pwa/vision-tablet-worker.js` (MediaPipe Gesture Recognizer en un worker con CSP propia). Botón «Gestos con la mano»/«Handgebaren» en el menú ☰ existente de A/B; cursor e indicador transitorios en `dashboard-access.css`; sin rediseño, sin cambios en Kendra. Core: `/vision-tablet-worker.js` con `content-security-policy` propia y `/vision-assets/*` solo desde lista cerrada (`packages/adapters/src/vision-tablet-assets.ts`, fuente única de versiones y huellas). `npm run vision:tablet:provision` (`scripts/tablet/provision-vision.ts`): descarga única desde registry.npmjs.org y storage.googleapis.com, integridad sha512/SHA-256 fijadas, instalación atómica, `--check` sin red, modo sin conexión con archivos aportados. Caché PWA v46 (tres expectativas actualizadas a v46, sin desactivar pruebas).

**Hallazgo de privacidad (hecho verificado):** `@mediapipe/tasks-vision` envía métricas de uso a `odml.pa.googleapis.com/v1/log` y su API no permite desactivarlo (lo indica su NOTICE). Contraprueba en Chromium: sin la CSP del worker la petición sale; con ella, ninguna petición externa en más de 60 s. Por eso el reconocedor solo se ejecuta dentro de ese worker.

**QA:** `tests/vision-tablet.test.ts` (7 pruebas: fotogramas, aplicador, motor real de extremo a extremo con fotogramas sintéticos, lista cerrada y anti-recorrido, aprovisionador que rechaza paquetes alterados, Core real con cabeceras/404/405, capa de acceso y ausencia en Kendra). Suite completa: 981 pruebas, 980 PASS, 1 SKIP, 0 FAIL; typecheck, dashboard:test (38), tablet:test (9), instructions:audit y continuity:guard OK. Aprovisionamiento real ejecutado en el contenedor con descargas oficiales: verificado e idempotente. Chromium con Core real, dashboard A y cámara simulada: reconocedor cargado, cámara abierta y liberada, sin errores de página. La única petición externa fue el widget meteorológico preexistente (open-meteo), ajeno a este cambio. Core CI 49404544297 y Dashboard A/B CI 49404544381 del HEAD `a0b5707`: SUCCESS.

**Límites honestos:** la cámara simulada no prueba la detección de una mano real; precisión, luz, distancia, batería y temperatura se validan en la Samsung. Zoom bimanual no disponible en la tablet. `delegate: CPU` (GPU no probada).

**Para que llegue a la tablet:** la tablet se actualiza sola desde `main`; PR #98 sigue en borrador. Hace falta la aprobación del Founder para integrarla en `main`. Después, en Termux, una sola vez: `npm run vision:tablet:provision`. Sin merge, despliegue, gasto ni rama nueva en este ciclo.

## 13-dic-2026 · Segunda fase Vision 0.2.0 y Protocolo de la Verdad LEGO 1.0.0 · PR #98

Orden Founder: ejecutar código, respetar normas superlativas y convertir el Protocolo de la Verdad en módulo LEGO reutilizable. Se continúa la misma PR desde `2955dd3`, cuyos Core CI 49042988568 y Dashboard A/B CI 49042988553 finalizaron SUCCESS; main `480a0b9`, rama entrante 110 commits por delante y cero por detrás. Sin nueva rama, producto, gasto o despliegue. El preflight local permanece bloqueado por DNS de GitHub (git ls-remote reproduce el fallo); no se anuncia como ejecutado.

**Verdad:** se extrae el código original de clasificación de fuentes, auditoría de citas, respuestas numeradas y renderizado de `packages/orchestrator/src/{research-verification,cited-answer}.ts` a `packages/modules/truth-protocol`. Las entradas históricas conservan sus contratos mediante `packages/adapters/src/truth-protocol-adapter.ts`. El ledger genérico de Core permanece independiente; se inyecta por adaptador sin copiar su implementación. Se agrega rechazo de numeración/URLs inválidas, y contrato puro `auditActionEvidence` de recibo + readback concordantes y temporales; este último todavía no cubre automáticamente todos los proveedores. No confundir literalidad/estructura de citas con implicación semántica. Falta cobertura transversal de salidas, navegador histórico y readback externo.

**Visión:** se añade zoom bimanual deliberado (opt-in `--zoom`), liberación de arrastre y cancelación, y puente de voz/gesto en el Core y controlador de voz existentes. `JANUS_VISION_VOICE_ENABLED=true`, `--voice-session ID` y la sesión Founder autenticada correspondiente habilitan el puente en el mismo ordenador. Poll directo loopback, huella de sesión/token, TTL y señales booleanas sin coordenadas/imágenes. «JANUS, amplía/reduce esto» requiere señalar de forma vigente y solicita zoom de la aplicación activa, no redimensionar ventana; «JANUS, detén los gestos» desarma y deshabilita control nativo hasta reinicio. La PWA usa su campo de presencia existente para mostrar orden en cola, no ejecución confirmada. Caché v45; no se rediseñan las dashboards ni se modifica Kendra. README de cada módulo contiene integración y límites.

**QA:** se añadieron pruebas de verificación, límites de módulo, zoom, vínculo voz/token, vencimiento, pérdida de señal y preservación de tareas. CI intermedia 49045245610 detectó importación directa prohibida; corregida vía adaptador y ledger genérico. CI 49045818718 (HEAD `6dd9bb6`) confirmó que el fallo arquitectónico desapareció; 974 pruebas, 969 PASS, 3 FAIL por expectativas v44, 2 SKIP. Se actualizaron exclusivamente las tres expectativas a v45, sin desactivar pruebas de privacidad ni arquitectura. Confirmar CI del HEAD final; no presentar resultados intermedios como aceptación final.

**Pendiente:** validación en Mac/monitor/cámara, calibración e identidad consentida, integración de configuración y estado en A/B aprobadas (sin rediseño), aprovisionamiento seguro sin copiar credenciales manualmente, redimensionado real de ventanas, cambio de espacios, arranque/reposo/privacidad automática, readback visual y prueba voz/gestos real. Conservar sesión y permisos separados; no activar servicios o compras. No fusionar o desplegar hasta CI y aprobación física.

## 13-dic-2026 · JANUS Vision & Gesture — primer módulo LEGO nativo · PR #98

Orden Founder: reconocer llegada, despertar monitor de 49 pulgadas, saludar con identificación voluntaria y controlar el escritorio por gestos. Arquitectura LEGO reutilizable, local y sin gasto; conservar las dashboards y continuar el mismo producto.

Continuidad remota comprobada antes de escribir: main `480a0b9`, HEAD entrante de PR #98 `b8dbc633` (93 commits por delante, cero por detrás), cuenta del propietario con permiso admin. Reutilizada rama `chatgpt/approved-tablet-layout-20261124`; no se abre otra rama ni repositorio. Preflight local `npm run continuity`/`continuity:guard` NO EJECUTADO: el contenedor no resuelve github.com y no dispone del checkout. No falsear este gate.

Implementado en código: `packages/modules/vision-gesture` (manifest, motor sin IO ni dependencias propias, README); `packages/adapters/src/vision-desktop-adapter.js` (lista de acciones, identidad loopback, saludo); `scripts/janus-vision.mjs` y `sidecars/janus_vision_camera.py` (MediaPipe local con modelo aportado, detección frontal, cursor/scroll y clic/arrastre por opt-in, watchdogs, solicitud macOS caffeinate/say); `npm run vision:start`. Reutiliza `face-id`, su adaptador, bóveda y ruta existente; comprueba sesión Founder antes de solicitar imagen local. No autentica por cara/gesto ni cambia las autorizaciones. No se han instalado dependencias, descargado modelos, gastado créditos, almacenado imágenes ni modificado UI, tablet o producción.

Pruebas: `tests/vision-gesture.test.mjs`, `tests/vision-desktop-adapter.test.mjs`, `tests/vision-host-smoke.test.mjs`. Evaluación aislada de las funciones recuperadas del repositorio: 13/14 comprobaciones completadas y correctas; una no ejecutable por falta de la API URL en el aislado (requiere Node real). Pruebas CLI/Python y CI completo PENDIENTES de resultado del HEAD exacto. No equivale a validación física.

Siguiente: revisar CI, ejecutar puertas de continuidad y piloto privado según `packages/modules/vision-gesture/README.md`, con cámara, Mac y monitor primario. Pendientes: integración visible A/B sin rediseño, gesto bimanual/cambio de espacios, fusión voz-gesto, reposo y privacidad automática, arranque persistente, calibración e identidad con consentimiento. No desbloquea equipo suspendido/apagado ni usa reconocimiento como autorización. Mantener PR #98 en borrador hasta aprobación y pruebas físicas. Se preserva todo el historial anterior.

## 05-dic-2026 · Cuatro personajes reales probados en las dashboards · PR #98

Sobre `159db182`, los cambios mantienen la misma PR y los perfiles. Kendra y Controles cargan el único motor GLB que ya usa Founder A/B, con verificación de huella; se retira la copia estática obsoleta. La CSP infantil permite decodificar únicamente los blobs locales de texturas, sin agregar destinos externos. El chat infantil monta una sola criatura y solo enseña un visor activo cuando el original aprobado está disponible. La boca sigue el comienzo/fin de la síntesis, sin impedir el saludo. La variante NEXO y la voz seleccionada tienen una única preferencia; «Aprobar» ya muestra el destino real de cada personaje. Caché v44.

Prueba privada en Chromium con Core efímero y los GLB reales: textura, saludo y boca en ambos NEXO con audio PCM de prueba; textura, saludo, desplazamiento y gesto de boca para Nimbo y Musgo, con respuesta real del Core local y síntesis infantil simulada en el límite del navegador. Se recuperó el mapeado de texturas original de Melanie antes de simplificar y articular; la versión anterior sin UV no debe instalarse. Binarios y revisión visual se mantienen privados. Las mallas de Lumi y Bombo siguen en pausa por decisión del Founder.

### Orden reversible para el piloto Samsung (no ejecutado)

1. Verificar el SHA y el origen existentes, árbol limpio, ascendencia, pruebas del candidato exacto y aprobación del preview. No abrir otra instalación ni activar actualización periódica.
2. Guardar revisión de partida y respaldo consistente de SQLite; conservar claves, adjuntos y catálogo privado. Verificar la integridad del respaldo y disponibilidad de la versión anterior antes de avanzar. Avanzar al candidato fijado en el único repositorio, comprobar salud y abrir los dos accesos. Incorporar las cuatro mallas por la biblioteca privada y mantener las aprobaciones visuales explícitas.
3. Probar pantalla, tacto, estabilidad, micrófono y altavoz de cada perfil en la Samsung. Si falla salud, acceso o estabilidad, detener el candidato y volver al SHA guardado sin tocar datos activos ni claves; restaurar SQLite solo si se verifica daño o incompatibilidad y se autoriza recuperar el respaldo. No equivalen Chromium ni el audio de prueba a la conversación real.

## 04-dic-2026 · Cuatro mallas disponibles y separación Founder/Kendra · PR #98

Continuidad sobre `09962ffe`; misma PR y mismos diseños. La biblioteca ahora limita la lista infantil y la entrega por huella a las cuatro criaturas autorizables: los NEXO quedan en el perfil Founder incluso después de una aprobación visual. No se modifica la posibilidad del Founder de subir, inspeccionar y aprobar los seis personajes. El test de la ruta real permite pasar mallas privadas por variables de QA; no sube archivos a Git ni concede aprobación en el equipo de uso.

Prueba local con Nimbo, Musgo y los NEXO masculino/femenino: el Core aceptó los cuatro GLB, devolvió los bytes exactos y verificó sus huellas; la sesión infantil no obtuvo las mallas pendientes ni los NEXO aprobados en el servidor efímero. Kendra recibió Nimbo y Musgo después de una aprobación simulada exclusivamente en ese entorno. Se pospone la exportación de Lumi y Bombo; no se sustituyen. No equivale a aprobación visual del Founder, conversación audible, ni instalación en Samsung. La recepción por voz con archivos debe validarse de extremo a extremo al retomar las mallas pendientes.

## 04-dic-2026 · Primeras animaciones sobre las mallas originales · PR #98

Después de f8cdcf91, GitHub completó todas las comprobaciones del dashboard. El núcleo se detuvo solo en la declaración TypeScript de una prueba que importa JavaScript; se usa el mismo patrón de importación por URL de las pruebas PCM. No se desactiva ningún filtro.

Nimbo conserva textura, geometría base y sus dos clips de reposo/saludo. Se preparó un derivado privado con forma de boca, flotación y reacciones. La malla recuperada de Musgo conserva la base reducida previamente documentada; se añadieron forma de boca y pasos alternos. Una prueba local cargó esas mallas en el visor real: un modelo pendiente no activa el control; en un entorno aislado que simula la aprobación se observaron saludo, desplazamiento y transición a habla. El ajolote sin color se preparó solo como referencia técnica y no reemplaza al Bombo rosado. Forge mantiene los candidatos en revisión privada; esto no acredita aprobación, voz audible real, rig de esqueleto completo ni instalación. No se publican GLB ni se modifican los perfiles de la Samsung.

## 04-dic-2026 · Respuesta hablada a petición, marcha aprobada y menú Más · PR #98

La portada Founder A/B permite escuchar la última respuesta real de Core solo al tocar «Escuchar respuesta»; no reproduce automáticamente ni envía una respuesta simulada a TTS. El NEXO aprobado mueve la boca solo durante la reproducción PCM de su perfil, no durante la espera de la API. Kendra mantiene voz local: el saludo activa el clip auténtico cuando está disponible y el control para caminar solo aparece con un modelo autorizado que tiene el clip real y movimiento permitido por el dispositivo. La marcha desplaza el modelo, pausa con el habla y termina dentro de su escena. No se animaron ni publicaron los archivos privados recuperados ni se acredita que los originales estén instalados. El menú Más conserva los nombres completos debajo de los iconos para evitar recortes. Pruebas iniciales: 35 unitarias, navegador Chromium con respuestas y audio aislados, y maquetación habitual sin recorte. Pendientes: CI del SHA y verificación real de ambos perfiles y personajes en Samsung. No consumo de voz real en estas pruebas.

## 04-dic-2026 · Nombre accesible de tarjetas Founder · PR #98

GitHub confirmó Contenido sin recortes en ambos temas en 4739056f. La prueba general se detuvo porque midió como recorte el texto de un elemento oculto destinado a accesibilidad. La flecha conserva ahora el mismo nombre directamente en el botón (aria-label), sin nodo oculto ni excepciones en el comprobador de recortes. Se mantiene la misma presentación visual. Verificar de nuevo CI; no se instaló en Samsung.

## 04-dic-2026 · Ajuste de filtros de Reels · PR #98

La prueba remota de 0f9a33bc aprobó los iconos y el reflejo, pero detectó un ancho de 338 px dentro de una tarjeta de 334 px. En Contenido, los filtros se generan como .cd > .pb > .seg y no dentro de .lb; se corrige el selector y se deja que esos filtros pasen a una segunda fila. La prueba Chromium exige ese ajuste en ambas apariencias aun con tipografía ampliada. Verificar de nuevo CI en GitHub. Samsung sin cambios.

Continuidad 3D: el visor aprobado de Kendra todavía no pasa un valor de marcha al motor, aunque exige el clip camina. Antes de declarar funcional el personaje, conectar un control de marcha en el visor existente y verificarlo con el archivo aprobado; ningún modelo real que ya se revisó permite certificar el ciclo completo. No confundir la prueba del motor o las animaciones de demostración con la instalación.

## 04-dic-2026 · Tarjetas táctiles con iconos protagonistas · PR #98

Sobre las tarjetas existentes de Founder A/B se reutilizan los objetos dorados del catálogo: 54–76 px en las tarjetas y 42 px en navegación. Se acortan dos mensajes redundantes y la flecha de cada tarjeta conserva su nombre accesible. Portada y tarjetas interiores muestran un breve reflejo descendente al tacto, sin inclinar la tarjeta ni interceptar el toque; se cancela al desplazar y se reduce a un borde fijo cuando el sistema pide menos movimiento. El selector de Contenido ahora puede envolver sus controles sin achicar la letra. Validar CI y la Samsung; no se modificaron Kendra, los personajes originales ni la instalación.

## 04-dic-2026 · Pestañas legibles sin recorte · PR #98

Continuidad sobre 0a81e74e, sin retocar la portada ni duplicar el producto. La prueba de tipografía de Founder A/B pasó en Chromium; la regresión general detectó recortes en Casa, Ingresos y Alcance. Se ampliaron las filas y el cuerpo de sus tarjetas, se dio altura real a las gráficas y se ajustó el ancho de indicadores de Ingresos/Alcance/Contenido sin reducir la letra. La cabecera permanece fuera del área desplazable. La regresión del Core comprueba recortes en esas cuatro rutas para ambos temas y protege las gráficas contra colapso. Sin cambio en los personajes, voz ni instalación de Samsung. Verificar los checks de esta revisión y la pantalla física antes de marcar la entrega.

## 03-dic-2026 · Corrección localizada «Mi equipo» · PR #98

## Tipografía interior aprobada de la tablet (3-dic)

Se corrigen directamente las vistas interiores existentes de Founder A/B: lectura de 18 px, encabezados de 22 px con peso 700, secundarios de 15 px, filas con altura real y texto que vuelve a línea. El verificador Chromium mide estilos calculados de Chatbots, Prioridades, Familia y JANUS en ambos temas, no solo el menú. Pendiente aceptación física; el cambio no actualiza la Samsung.

## Presentadores interactivos y originales privados, 3-dic

La portada A/B monta el NEXO elegido usando la biblioteca existente, solo con bytes aprobados y clips reales de reposo/saludo/habla. Kendra exige también caminar en su escenario; los modelos parciales siguen disponibles para revisión privada. La animación de habla infantil sigue el inicio/fin de la síntesis local real sin enviar su texto al visor ni a terceros. Esto NO fabrica huesos, clips, desplazamiento por toda la escena ni configura voz de Founder. La reducción privada reproducida desde los originales de Musgo y Melanie con el procedimiento del traspaso coincide byte por byte con los dos GLB de 70.000 triángulos ya entregados. Son bases estáticas, no se instalaron como final. Los originales/derivados se conservan fuera de Git; falta recuperar/retargetear los originales finales y validar en Samsung con sesión real.

## Acceso Founder directo, 3-dic

El acceso A/B permanece en su propia ventana. Con sesión confirmada por Core se muestra el saludo de Jean; cuando falta sesión, el CTA de la misma pantalla reutiliza la firma de la llave registrada. No se firma automáticamente en una tablet compartida. Alta o recuperación extraordinaria en Controles, no en la entrada normal. Kendra mantiene ruta y emparejamiento separados. Cambio sin cámara, sin captura biométrica y sin relajar sesión/permisos. Passkey con verificación del sistema y su disponibilidad en Samsung quedan sin validar.

## Continuidad cruzada del encargo de tablet (3-dic)

- 17–18 nov: la auditoría histórica y la PR #83 ya documentan voz, transcripción y adaptadores; comparar y reutilizar el flujo existente antes de cambiar Sala, no crear un segundo motor.
- 24 nov: encargo de rediseño de tablet y diseños de Kendra recuperados del chat «Recuperación de instrucciones», donde se conservaron los adjuntos procedentes de ChatBox/Claude. Founder opción 2 clara/oscura, texto general 18 px, títulos destacados, botones .b3d y activos de oro ya existentes; detalles completos y navegación estable; evidencia real en Samsung. El estudio anterior ya citaba Google Home, Nest Hub, Echo Show y Home Assistant.
- 24 nov: PR #95 integra la biblioteca 3D y #96 conserva el traspaso de Claude. Vistas de referencia, GLB localizados o selector no significan personajes activos. Conservar originales y circuito existente: identidad visual, reducción, hash, aprobación, carga en su perfil; no usar fixtures ni publicar archivos privados.
- 24 nov–3 dic: continuar exclusivamente en PR #98, heredera de #97. Kendra: acceso separado, Paseo / Mi cuarto / Escenario y protagonistas en la escena. El código de paletas y las superficies provisionales no acreditan escenarios 3D finales. No cambiar ChatBox, IBA ni la web por estas instrucciones.
- 3 dic: «Mi equipo» permanece como CTA azul; mantener separado el botón de hablar de los ajustes del robot y no mostrar controles de demostración como funciones reales. Cuatro criterios de entrega pendientes de validar en conjunto: cabecera y scroll de pestañas; tipografía/controles/contraste en Samsung; acceso independiente y figuras; Sala con un control de voz y transcripción real. El historial privado completo de Claude no se ha verificado.

## Tablet: encabezado e indicador de núcleo, 3-dic

La prueba Chromium del cambio anterior falló en Prioridades: encabezado fuera del viewport. Esta revisión fija el marco de detalle al área visible y deja la cabecera fuera del contenido desplazable. La portada recupera medallón giratorio y aro visible solo con respuesta de salud de JANUS CORE, respetando movimiento reducido; no demuestra voz/IA ni disponibilidad de figuras. Contraste de referencias: Linear, Todoist y Fluent 2 (priorizar lista y detalle, navegación predecible y legibilidad); no sustituir identidad visual, no instalar antes de verificar.

## Tablet: corrección interior tras prueba física del 3-dic

La tablet mostró Chatbots y Prioridades con cabecera fuera de vista y texto pequeño, y detalle de JANUS con tarjeta recortada. El estado físico previo no pasa aceptación. Este cambio conserva portada, rutas y activos, amplía etiquetas interiores, habilita desplazamiento en tarjetas afectadas, conserva la posición al repintar la misma vista y quita inclinación decorativa en gestos táctiles. Prueba Chromium añadida a la ruta real; falta ejecutar y comprobar en Samsung. No confundir relieve de iconos con carga de criaturas/robots. No se conectaron datos ni se publicó ni actualizó la tablet.

Continuación exacta desde `7db06ac`, mismo repositorio y rama de la PR #98. La Samsung respondió con ese candidato, pero Jean señaló en una foto el acceso dorado de la cabecera. La cápsula antigua provenía de la capa de acceso y no usaba la familia azul `.b3d` de la portada nueva. El acceso compacto reutiliza ahora la misma clase y conserva «Mi equipo» / «Mijn team», estado, contador, etiqueta accesible y destino `/work/team`. La tarjeta del teléfono, accesos, datos y criaturas quedan intactos.

Diez comprobaciones aisladas (DOM simulado, clases, rótulos, destino y reglas CSS) superadas. Se añadió una comprobación de estilo computado para las portadas A/B a la prueba real de Chromium. CI de este cambio y aplicación en Samsung pendientes. No se fusionó, desplegó, creó otra rama o reinstaló nada.

## 02-dic-2026 · Continuidad PR #98 — respuestas de Casa y Vídeo ES/NL

Desde `1ea966f`, base main `480a0b9`, PR #98 en borrador, 78 commits por delante y cero por detrás antes de este cambio. Core CI y Dashboard CI del HEAD entrante completadas con éxito. Preflight remoto: identidad del producto, usuario autorizado, permiso admin, rama, HEAD, ascendencia y documentos esenciales comprobados. AGENTS.md devuelve 404. Git local no resuelve github.com y no hay Desktop Commander conectado: no se ejecutaron los comandos locales de continuidad ni las pruebas locales completas.

Se amplía el localizador existente con 20 mensajes propios de Casa y Vídeo, aplicado en las rutas autenticadas /api/kid/home y /api/kid/media. No modifica resolución de comandos, permisos, listas aprobadas, datos privados, IDs, estados, registros ni la interfaz. Resúmenes dinámicos y mensajes desconocidos conservados; no se afirma traducción integral ni que el reconocimiento de órdenes neerlandesas esté completo. Se protege la consulta del diccionario contra claves heredadas. Se añaden regresiones de apagado, modo latente, orden desconocida, solicitud no aprobada y vídeo autorizado, preservando los datos y la lista de vídeos. CI de este cambio pendiente al registrar.

No se confirma ejecución física, integración externa, activos 3D ni entrega final. No se crean ramas/copias, no hay gastos contratados, merge, despliegue o reinstalación. Siguiente: verificar CI exacta de este commit, continuar mensajes dinámicos propios y validar acceso al runtime y preview antes de aceptación visual.

## 01-dic-2026 · Continuidad PR #98 — mensajes de error ES/NL

Desde `343e918`: Core CI 46649234794 completada con éxito; Dashboard CI 46649234815 todavía en ejecución al inicio. Misma PR, base main 480a0b9. Se añade al diccionario de idioma existente un catálogo cerrado de 42 errores propios del runtime y dos mensajes parametrizados de PIN. Se aplica a accesos, tareas, agenda y personalización de la app infantil, así como al panel parental; se localizan errores HTTP y la confirmación de retirada de especialista sin alterar nombres privados ni permisos. Caché PWA v40 y tres contratos de caché sincronizados. Regresión de traducción exacta, parámetros, texto desconocido y preservación de español añadida. No se afirma cobertura integral de traducción ni de toda la lógica SOS. CI del nuevo HEAD pendiente. Sin cambio de diseño, gastos, nuevas ramas, merge o despliegue. Preflight local y aceptación física todavía bloqueados por falta de equipo conectado. Próximo: validar CI y completar traducción dinámica restante sin modificar los datos ni sustituir originales.

## 01-dic-2026 · Continuidad PR #98 — vigencia de avisos de productos

Base remota main `480a0b9`, HEAD entrante `5363f41`, PR #98 abierta en borrador, 76 commits por delante y cero por detrás; Core CI 45663431794 y Dashboard CI 45663431421 superadas en ese HEAD. Registro canónico, START_HERE, PROJECT_MAP y normas revisados; AGENTS.md devuelve 404. Sin checkout local ni dispositivo conectado: preflight remoto de identidad, permisos, HEAD y ascendencia, no equivale a ejecutar los comandos locales de continuidad.

Cambio no visual en ProductFeedSync: no notifica ni consume IDs a partir de feeds caducados, con fecha inválida o más de un minuto en el futuro; una solicitud con fecha futura incompatible tampoco dispara aviso. Se conserva lectura histórica marcada stale y se comprueba su caducidad también sin nueva consulta. Pruebas de regresión añadidas para recuperación, deduplicación y caducidad. La ventana de cinco minutos y tolerancia de un minuto reproducen la comprobación de integration-readiness existente. No prueba la entrega de push, credenciales reales, integraciones físicas ni traducción integral. CI del nuevo commit pendiente al escribir este registro.

Continuar en la misma PR; no fusionar, publicar ni reinstalar hasta CI, preview real y aceptación visual. No modificar UI, permisos, activos originales ni datos; sin gastos ni ramas/copias nuevas. Próximo: validar CI exacta del cambio, continuar cobertura ES/NL e integraciones de solo lectura y conservar los gates físicos/3D.

## 25-nov-2026 · Continuidad de controles bilingües y escenas · PR #98

Continuación desde `028e997` (Core CI 45658954600 y Dashboard CI 45658954608: success). En la misma rama se localizan las etiquetas accesibles de menú y cabecera Founder, el cierre de NEXO y la confirmación de cambios; se actualiza el nombre accesible de la navegación infantil en cada cambio de idioma y el reloj utiliza el locale seleccionado. PWA v39. Se amplía el smoke Chromium de Core y SQLite con menú bilingüe y selección de escenas: guardar, recarga, cambio automático por actividad, retorno y cancelación. Es una comprobación de navegación y persistencia, no de escenografía 3D final. La ejecución del nuevo HEAD queda pendiente de CI; no hay conexión al equipo personal, ni credenciales propias del runtime, ni aceptación visual. Sin gastos, copias, ramas nuevas, merge o despliegue. AGENTS.md no disponible en main o esta rama; se consultaron START_HERE, PROJECT_MAP, normas y este estado.

## 25-nov-2026 · Objetivo de School, accesos y recuperación de originales · PR #98

Continuación en la rama existente desde `6f1922b`. En School el tutor puede escoger uno de los diez ejercicios con corrección, cambiarlo o retirarlo. El Core conserva el objetivo en el mismo estado SQLite del menor. Una respuesta correcta posterior a la asignación completa el objetivo. El repaso lista ejercicios intentados sin ningún acierto. Se muestran el resultado al tutor y la selección en ES/NL. Se amplían etiquetas parentales de actividad, agenda, especialidades y países. Caché de PWA v38 y verificación de siete archivos de acceso/idioma de la versión servida.

Prueba local con SQLite y sesiones distintas de tutor y menor en Chromium, 13 bloques superados, incluidos error, repaso, acierto, cambio de idioma, verificación por el tutor y apertura offline. Suite de instalación 9/9. Pruebas de panel 38 superadas y 3 omitidas. El nodo personal no figura entre los dispositivos conectados. Falta probar voz, credenciales del nodo personal, diseño y personajes definitivos en Samsung/iPhone. No hay aprobación de entrega física.

Se recuperaron los bytes de los cinco GLB de la carga previa y se comprobó el CRC del USDZ de 237.311.529 bytes. Inspección de las mallas y vistas frontal y posterior: `92383203` criatura de piedra con musgo y textura, `91d8eb77` ajolote con gafas sin textura, `a5516753` nube sin textura, `81d0e21d` robot humanoide con textura. Los cuatro tienen un millón de triángulos, cero skins y cero clips. `042a1bbf` corresponde al modelo ya descartado de 912 triángulos. Esta comprobación corrige la suposición anterior sobre `91d8eb77`. Las identidades definitivas de las ranuras requieren revisión del Founder. Ningún binario privado en Git ni activación de figuras.

## AHORA — 25-nov-2026 · Entrega de accesos, misma PR #98

Continuación desde `adc88e5f`, base `main 480a0b9`. Preflight local con historial suficiente, `continuity:guard` READY. Se mantiene el Core, SQLite y los permisos originales. La vinculación Founder espera a que IndexedDB confirme la transacción y reutiliza la misma llave cuando dos pestañas intentan registrarla. Los controles de acceso y tutor admiten ES/NL. Kendra puede elegir idioma antes de emparejarse y corregir un código rechazado sin perder lo escrito al cambiar el idioma. Caché PWA v37.

Pruebas locales con datos temporales: `typecheck`, ensamblaje A/B, auditoría de instrucciones, runtime smoke, 933 pruebas de Core superadas y una omitida, Dashboard 38 superadas y tres omitidas, tablet 9/9. Chromium a 1280×800 con el Core y SQLite: 12 bloques superados, incluidos dos registros concurrentes con la misma llave, login real tras reinicio, A/B autenticadas, sesión infantil independiente, School, Baile, cierre parental y apertura offline. Capturas A/B tomadas con sesión y Kendra emparejada. El diagnóstico `npm run tablet:check -- --runtime` verifica la identidad de las tres pantallas y compara los bytes servidos de SW, sesión y app infantil con la instalación local. Se probó que rechaza una portada con HTTP 200, la piel cruzada y activos obsoletos.

ZIP de referencia: CRC correcto, GLB idéntico al original registrado con SHA-256 `934de647fbb89624efb484adb2516df8a406e54111fb8c483fed0b87d51d71a1`; sin rig ni clips. Los HTML RC1 y Vercel son portadas comerciales. La CI de partida fue verde; consultar la CI del commit entrante. Siguen pendientes integración con credenciales del nodo físico, otros originales y escenografías, cobertura integral ES/NL y revisión visual final. No fusionar ni reinstalar antes de la aceptación. La comprobación local de rutas no identifica por sí sola la versión en el dispositivo físico.

## Continuidad — comprobación de sesión antes de abrir datos privados

- d6145402: Core 45593485860 verde; Dashboard 45593485851 rojo por 401 tras reinicio (causa exacta no demostrada). Se añade GET /api/auth/session protegido por la misma autoridad, se confirma identidad/rol/token recién emitido antes de almacenarlo y se cancela login concurrente al salir. Sin relajar roles, duración o autenticación. El smoke administra el PID real del Core, comprueba configuración y ausencia de sesiones tras reinicio, y exige sesión válida desde la pantalla real. Caché v36 y contratos sincronizados; CI del nuevo HEAD pendiente de resultado.
- Sin dispositivo conectado ni acceso a credenciales propias del runtime. No certificar conexión de producción, articulación 3D, traducción integral ni aceptación visual sin prueba específica. Misma PR, sin despliegue ni merge.

## Continuidad — verificación de fuentes reales y datos privados

- Vercel: proyecto janus-core tiene despliegue READY de 77759d9, rama histórica, no HEAD de #98. IBA READY de 9fe11dc12c89ad3e8b810a2ff573d6b8f0cf0500, dominio infinitybusinessassistant.nl; la fuente desplegada incluye app/api/v1/janus/feed/route.ts, token mínimo 32 y lectura con consentimiento. ChatBox tiene sitio canónico Netlify infinity-chatbox, dominio infinitychatbox.nl, deploy 6b04bb2407a73a26f2702393 ready. Consulta de observabilidad filtrada no mostró registros del feed en ventanas consultadas: no demuestra que credenciales funcionen ni que no funcionen. No se leyó ningún secreto, no se modificó proveedor.
- Verificador distingue 403, 503, JSON con estructura incorrecta y feed de más de cinco minutos. Portada y solicitudes excluyen recuentos no actuales, no muestran cero falso, descartan datos de sesiones anteriores o fallos de consulta. Textos dinámicos de solicitudes localizados ES/NL. Las credenciales propias del runtime actual siguen inaccesibles sin equipo conectado; no usar credenciales del conector ChatGPT.

## Continuidad — optimización sin pérdida del original recuperado y localización Founder

- d7484f68 incorpora 152 puntos estáticos ES/NL en diez módulos Founder. No certifica traducción completa de todas las cadenas dinámicas o datos externos.
- Optimización privada ejecutada sobre Nimbo.glb con SHA-256 c2662d4b9ca6b1caae481d1a70eedc58deb46791e8e71ec2f47bf0b981dce573: 3.941.684 → 3.542.364 bytes, 68.000 triángulos, dos primitivas de índices uint16. SHA-256 derivado 3abf0245d74b41e6cb031be3c38f46d966cb5d72e71af55cfc417e27a8f228d0; huella flujo geométrico de atributos de todos los índices de41565dc2fa3c28f817ee03d3e6b319a0b7b3c8724296b10e89e19e70e3a041 idéntica; se compararon buffers de textura y clips byte por byte. Original intacto. Se añade forge:compact al mismo repositorio; archivos privados no se publican. No es rig: sin skin, morphs o nuevos clips. Inspección proyectada de la malla no permite certificar correspondencia con la hoja conceptual; no autoasignar pivotes ni aprobar. El segundo GLB excede presupuesto y su identidad no está certificada.
- Core 45590983167 verde para a4eb87cd; dispositivo Desktop Commander sigue sin conexión y git local DNS sigue bloqueado. No equiparar pruebas de conector ChatGPT con credenciales reales de JANUS. Continuar misma PR sin copias ni gastos; gates de CI y preview permanecen.

## Continuidad — controles privados ES/NL

- Traducción de interfaz parental y cola de aprobaciones Founder mediante diccionarios locales; operaciones, nombres, motivos de aprobación, entradas del usuario, roles y permisos permanecen canónicos. La vista parental usa el idioma del perfil que la abre; no se reinicia un formulario abierto por cambio de idioma. Prueba de metadatos de aprobación ES/NL añadida. Mantener pruebas y revisión visual pendientes.

## AHORA — 25-nov-2026 · Comprobación por buzón registrado

- Continuación directa desde 5a40fdbe. Verificador ampliado al registro local de cuentas, usa su servicio de credenciales individual; compara identidad devuelta por Gmail contra la dirección registrada sin devolverla. Calendar comprueba el permiso de lectura de eventos del token asignado; no certifica por sí solo identidad de cuenta. Añadida regresión para identidad errónea y prueba Chromium de ruta protegida con credenciales ausentes. Mismo producto, sin despliegue ni credenciales nuevas. Se conserva caché v35 (todavía no publicada). No declarar verificación de producción.

## AHORA — 25-nov-2026 · Originales recuperados y conexiones, PR #98

- Continuidad desde d59ef9f8, misma rama y base 480a0b9. d010e92b corrige contratos de caché y comprueba texto autenticado en portada/detalle, no atributos privados. aa42d2df añade verificación explícita Founder de Gmail, Calendar y feeds IBA/ChatBox con credenciales del runtime, sólo lectura, validación y estados sin secretos. Core CI 45589310757 verde. Los conectores Calendar/Gmail de ChatGPT permitieron lecturas reales, NO equivalen a los tokens del runtime JANUS. Diagnóstico Google usa la credencial general; consentimientos individuales por buzón y pruebas del equipo real pendientes.
- 11f0a21d amplía localización de contadores, avisos y controles Kendra (63 entradas, 64 cambios); c0868baf incorpora conversación y mensajes de seguridad bilingües, conserva los filtros y el saludo con la identidad original. Traducción integral aún no certificada (interiores Founder, zona parental y otros módulos).
- Nimbo.glb recuperado en biblioteca privada: 3.941.684 bytes, SHA-256 c2662d4b9ca6b1caae481d1a70eedc58deb46791e8e71ec2f47bf0b981dce573, 68.000 triángulos, JPEG embebido 1536×1536, clips idle/saluda, sin skin. Cabecera GLB, buffer embebido y límites de accessors comprobados en contenedor. Nimbo-interactiva.html contiene los mismos bytes por SHA-256. No se pudo certificar render WebGL local ni aprobación visual. Candidato parcial recuperado, no figura final ni instalada. No se publicaron bytes privados.
- ZIP reciente: base.glb 33.562.700 bytes, 1.000.000 triángulos, SHA-256 934de647fbb89624efb484adb2516df8a406e54111fb8c483fed0b87d51d71a1, texturas separadas, sin imágenes embebidas/rig/clips. Supera 15 MiB y 300.000 triángulos; no se asigna ni reduce automáticamente. Los 4 ZIP concept_v1 contienen diseños y contratos, no GLB. Cinco GLB adicionales y base.usdz localizados por metadatos, materialización de bytes denegada por falta de ruta autorizada. No sustituir originales por fixtures. Nueva opción --expected-sha256 en Forge existente impide importar archivo incorrecto; derechos y revisión visual permanecen pendientes.
- Caché v35 y tres contratos de caché conocidos sincronizados. Core de 11f0a21d falló por regex histórico del saludo, corregido en c0868baf. Dashboard de aa42d2df falló intermitentemente al entrar Founder; la ejecución posterior 45589557521 superó accesos Chromium y prueba 3D, layout/interacciones aún no certificados al revisar. Consultar CI exacta del HEAD nuevo. Preflight local git bloqueado por DNS verificado y no hay dispositivo Desktop Commander conectado. Sin gastos, ramas nuevas, copias de producto ni despliegues. No fusionar hasta CI y preview/aceptación.

## AHORA — 25-nov-2026 · Integración y localización sobre PR #98

- Continuidad desde b873c7c5 (Core 45517685768 y Dashboard 45517685667 verdes), misma rama, mismo repositorio, misma base 480a0b9, sin nuevas ramas, sin merge ni despliegue.
- cda18581: /api/founder/home-summary autentica Founder y devuelve agenda propia de JANUS, aprobaciones, solicitudes de feeds comprobados en cinco minutos y ventas EUR registradas con justificantes en los últimos 30 días. No presenta importes sin evidencia, ni solicitudes como clientes. La integración de Calendar/Gmail externos y el acceso real de proveedores requieren verificación con credenciales existentes en el equipo autorizado.
- 8043747a y 6fad1ce2: 117 textos estáticos Kendra, 82 títulos Founder y pestañas/selectores ES/NL. 40afc1af: traducción de las 12 prácticas School, instrucciones, preguntas y correcciones; sin cambiar IDs, respuestas ni progreso. No se declara traducción integral: siguen pendientes textos dinámicos, mensajes externos y controles interiores no cubiertos.
- Portada y paneles de detalle leen la misma proyección autenticada en memoria; diseño anterior conservado y rotulado como local/ejemplo cuando no es real. Caché v34, sin guardar datos privados en atributos ni persistir respuestas API. Al salir se limpia la proyección.
- 3D: revisión del árbol Git completo, fuentes accesibles del proyecto y ambas cuentas Drive: no aparecen los GLB originales de Lumi, Bombo, Musgo, Nimbo, Janus NEXO y Melanie NEXO ni los decorados originales A/B/C. Los dos GLB del repositorio son fixtures de contrato, NO activos finales. No hay dispositivo remoto conectado. La biblioteca, comprobación SHA-256 y aprobación existente se mantienen; no se generaron sustitutos ni se publicaron archivos privados. Se necesitan los binarios originales y sus derechos/rigs comprobables.
- QA: Core 45584968155 y 45585190541 verdes. El primer smoke con el nuevo resumen falló con 401; el ensayo posterior comprobó autenticación y acceso correctamente, y Core 45585760782 verde en 40afc1af. Dashboard 45585760753 superó pasos hasta acceso Chromium/SQLite; revisar CI exacta del nuevo HEAD y preview antes de aprobación. No confundir Chromium con prueba física Samsung/iPhone. Sin gastos ni reinstalación.

## AHORA — 25-nov-2026 · Accesos Founder y Kendra, PR #98

Continuidad local comprobada desde d98c102b y main 480a0b9. Se reprodujo la única regresión de Core CI 45499390617: la prueba de lectura de School comparaba arrays de distintos contextos de JavaScript. Corregida sin relajar las expectativas de palabra, velocidad e idioma. El control de acceso abre Obsidiana al entrar desde la raíz y respeta el retorno a Platino. Administrar como tutor reanuda el panel solicitado tras autenticarse. La app infantil abre por separado con su código. Al cerrar o caducar la sesión se limpia la vista del tutor. Caché v33.

Prueba de navegador ampliada sobre Core, SQLite y perfiles temporales independientes a 1280×800: autenticación, ambas portadas, alta y reentrada infantil, School, Baile y separación de roles. Se ejecuta también en Dashboard CI y adjunta capturas con datos de prueba. Consultar el resultado del commit en la PR. La Samsung personal, sus credenciales y la aceptación visual siguen pendientes. El estado de los activos originales e integraciones se detalla a continuación.

Primera ejecución Chromium 45516484834: alta de llave y entrada a A/B, persistencia cifrada y emparejamiento infantil alcanzados. Durante la madrugada School aplicó el horario parental y el ensayo que esperaba ejercicios falló. El ensayo ahora comprueba descanso y después una franja autorizada por el tutor en la base temporal. Chromium también reveló que la política de la app infantil bloqueaba el decodificador WebAssembly de los modelos 3D locales. Se habilitó únicamente WebAssembly en la directiva de scripts, manteniendo el origen local y sin habilitar evaluación de JavaScript. El retorno al panel del tutor sobrevive a una recarga y se bloquea el doble envío del código de emparejamiento.

Chromium 1280×800 con el Core del commit e40372fa: el paso 13 de Dashboard CI 45516942221 pasó. El ensayo validó el regreso al control del tutor tras recargar, dispositivo infantil separado, School en descanso y en horario permitido, Baile y el decodificador local. En la captura inicial la primera fila ocupaba casi toda la zona de lectura. Se compactaron las tarjetas en horizontal conservando el contenido y botones de 56 px, con una comprobación geométrica para el comienzo de la segunda fila. Las capturas y la vista previa HTML se adjuntan a Dashboard CI de la revisión correspondiente.

## AHORA — 24/25-nov-2026 · Continuidad real, PR #98 (sin intervención del Founder)

- **Identidad:** jeanechandia-png/janus-core, base main 480a0b9, única rama existente chatgpt/approved-tablet-layout-20261124. Continuación del 847a7043. PR sigue en borrador; no merge, despliegue ni reinstalación. Preflight remoto parcial: DNS del entorno local no permite checkout y no hay dispositivo remoto conectado.
- **Evidencia anterior:** Core CI 45478462967 verde para 847a7043; Dashboard CI 45478462948: layout e interacciones (38/38) superadas; inventario 5.052 controles con 4 referencias a Oraciones omitidas. 67ce2d26 corrige el registro de módulos leyendo el ensamblador real y conserva las verificaciones de acciones.
- **Founder:** 026af49f explicita ejemplo/instantánea y fecha, quita afirmaciones no verificadas; b7bc5216 conecta la portada y el interior de aprobaciones a la cola Core existente autenticada, sin falso cero. f69e9560 aplica etiquetas a vistas móviles y selector local de los dos slots NEXO existentes en el mismo diálogo.
- **Kendra:** 4a40ed3e añade 10 prácticas al módulo escolar existente (NL/EN/FR/ZH, ortografía, lectura, matemáticas, historia; fuentes en contenido). 60ee1213 verifica respuestas en Core autenticado y guarda solo contadores mínimos en el estado SQLite existente; 40db3d09 incorpora ejercicios, lectura, concentración, quiz, tiempo de ocio y revocación de vídeo; respuestas de tareas solo confirmadas cuando servidor acepta. 27bca8b6 añade opción de escena por actividad, accesibilidad táctil, lectura con voz local del idioma (aviso si no instalada), protege emparejamiento de respuestas tardías y renueva aprobaciones de personajes periódicamente.
- **3D:** ad23795b comprueba huella SHA-256 de bytes realmente cargados/restaurados, no nombre de slot. Kendra solo acepta los cuatro IDs infantiles y huellas aprobadas por el servidor; revocación o cambio elimina permiso anterior antes de descargar; no mostrar GLB pendiente/importado localmente con aprobación heredada. Sin conexión se conserva exclusivamente una versión previamente comprobada; no es posible conocer revocaciones mientras esté desconectada. No se inventan assets. f69e9560 conserva ambos NEXO.
- **QA:** Core CI 45498777349 verde en b7bc5216, Core CI 45499018415 verde en ad23795b. Dashboard CI intermedias canceladas o aún no terminadas al continuar el trabajo. 9 comprobaciones aisladas ejecutadas sobre funciones JS extraídas del HEAD f69e9560 (materia, selección, lectura NL lenta, concentración, quiz, error, duplicado, progreso, bloqueo tras acierto), todas pasaron; prueba persistente añadida. Sintaxis JS comprobada al escribir cada lote. Caché de shell v32, mismos manifiestos y rutas; tests de contrato actualizados. CI y preview del HEAD final deben comprobarse; no equiparar la prueba aislada a un ensayo físico.
- **Pendiente sin certificar:** integración real de las fuentes empresariales/agenda y traducción integral de interiores, currículo ampliado y repaso, decorados A/B/C, 4 criaturas y 2 robots GLB originales con rigging/gestos definitivos, coreografías, navegador real y tablet/iPhone. La opción de escenas cambia únicamente la superficie provisional hasta incorporar arte autorizado. No existe prueba de aprobación visual de la implementación. No pedir reinstalación, no fusionar ni publicar antes de superar QA y presentar preview navegable de la misma rama. No se ha realizado gasto.

## AHORA — 24-nov-2026 · Continuidad activa Founder/Kendra: misma PR #98

- **Identidad:** repositorio canónico, main 480a0b9, misma rama chatgpt/approved-tablet-layout-20261124, continuación de ea3a4a8. Sin fork, nuevas ramas ni cambios en la instalación. Preflight remoto parcial; DNS local no resuelve GitHub y no hay dispositivo remoto conectado.
- **Founder:** 95467ee8: columnas semanales de 22 px con valor encima, denominadores protegidos y aviso explícito de cifras de ejemplo. b033bb97/60d05bf6: portada tablet ES/NL en ambas pieles y repintado al elegir bandera; Correos dirige a su vista. Las páginas interiores y el contenido de datos no están traducidos íntegramente.
- **Kendra:** da71fcb9: Mi pantalla A/B/C guarda preferencia local, acceso a personalización desde la criatura, reloj y fechas especiales. e35c216c/e1c15c67: School conectado al módulo janus-school por ruta infantil autenticada, dos ejercicios matemáticos, instrucciones de una en una, lectura repetible/lenta y concentración sin temporizador. Baile muestra solo vídeos etiquetados por el tutor y reutiliza la autorización del servidor. ee23c783: navegación ampliada, foco y bordes animados; respeta movimiento reducido. c46a16c8: recuperación ante error de carga, rechazo de respuestas de un token anterior y reintento. No sustituye PIN, token, SOS o SQLite.
- **Pruebas aisladas ejecutadas sobre fuentes recuperadas de GitHub:** 13 comprobaciones (sintaxis JS, render Founder A/B ES/NL, vídeo revocado/red/desplazamiento, preferencias, gráficos) + 9 de School (carga, selección, pasos, lectura lenta, foco y bloqueo): 22/22. Se añadieron regresiones persistentes de ruta escolar, render, escena y recuperación (06fa368b/4801c84c). Core CI 45477553885 pasó en ee23c783; sus sucesoras están por verificar; Dashboard CI 45477553736 fue cancelada al continuar la rama. Caché v31 y tres pruebas de contrato sincronizadas hasta 2ffdcdf4. No equivalen a prueba física ni a CI final verde.
- **Pendiente real:** fondos y escenografía 3D originales de A/B/C (solo selección funcional y color provisional, NO arte aprobado), rigging, accesorios y las seis figuras definitivas, Escuela completa (idiomas, historia, ortografía, repaso y objetivos parentales), coreografías, i18n integral, lectura de cifras reales, fidelidad visual de interiores, pruebas de tablet/iPhone y aprobación del Founder. Los GLB buscados no aparecieron en los archivos accesibles del proyecto: hay imágenes de referencia, no los archivos 3D reducidos. No presentar una representación procedural como hiperrealista final.
- **Puerta de entrega:** revisar CI exacta del nuevo HEAD, recuperar preview navegable construido de la misma rama, ejecutar pruebas de dispositivo y comparar con referencias aprobadas. Mantener PR en borrador hasta completar y aprobar; no fusionar ni solicitar reinstalación. Continuar aquí, no otra rama. Ningún gasto.

## AHORA — 24-nov-2026 · Reparación de regresiones de PR #98, misma rama

- **Base remota comprobada:** main 480a0b9; PR #98, rama chatgpt/approved-tablet-layout-20261124, HEAD inicial 1d8bff1, 23 commits delante y 0 detrás. Repositorio canónico y permiso admin comprobados. No hay dispositivo remoto conectado; DNS local no resuelve GitHub; no se pudieron ejecutar los dos comandos de continuidad sobre un checkout local. Se hizo preflight remoto parcial y no se autoriza merge/despliegue.
- **Fallo real:** Dashboard CI 45475059714, job 138733031183, regresión de layout 1194x834: Inicio y Dashboard fallaron por desbordamiento de los CTA; pruebas de interacciones posteriores omitidas. Core CI 45475059691 pasó en ese SHA anterior.
- **Código:** 7eec0d96 acota el pseudoelemento del reflejo de los CTA y anima background-position, conservando materiales y movimiento. Prueba aislada Chromium local: clientHeight 56, scrollHeight 109 antes y 56 después. No equivale a QA completo A/B.
- **Kendra:** 7ffcc562 elimina campo de búsqueda/petición en Ver (encargo de 24-nov: lista aprobada, sin buscador); botones de Inicio abren el vídeo concreto solo si sigue incluido en la respuesta autorizada de Core. Si falla la verificación, no reproduce; cancela resultados obsoletos al cambiar de pestaña. No se cambian token, permisos, SOS ni almacenamiento.
- **Regresiones añadidas:** 62bc506 comprueba reflejo acotado y ejecuta la función real de selección de vídeo con Core simulado, incluyendo vídeo retirado, desconexión y navegación. CI de estos cambios aún no acreditado.
- **Referencias de diseño recuperadas:** encargo del 24-nov y PDF de las opciones de tablet, en archivos del proyecto; Founder opción 2 clara/oscura y Kendra escenas claras. No se puede certificar identidad visual completa de los artefactos privados de Claude. Mantener la PR en borrador; no cambiar la instalación. Pendientes: CI nueva completa, contraste visual y preview físico, gráficos 22px, escenas A/B/C, Mi pantalla, School/Baile, GLB definitivos, i18n y conectividad real. No declarar finalizado.
- **Próximo agente:** continuar esta misma PR, comprobar nuevo HEAD y los checks antes de editar, ejecutar continuidad en equipo autorizado, conservar la autenticación y las fuentes aprobadas. No abrir otra rama ni presentar el diseño histórico como aprobado. No hubo gasto ni publicación.

## AHORA — 24-nov-2026 · Corrección de portada tablet aprobada, continuidad de #97

- **Evidencia física recibida:** la Samsung instaló main 480a0b9, compiló A/B y el Core responde 8787. El Founder rechazó la interfaz porque conservaba la composición antigua. No era un fallo de instalación. Referencias: encargo del 24-nov, Opción 2 Founder, PDF de Kendra. No incluir datos privados ni capturas personales en este repositorio.
- **Código propuesto:** misma ruta A/B con portada compartida (conversación superior, medallón, micrófono existente, cuatro tarjetas, navegación seis botones y Más; detalle y chat reutilizan módulos canónicos). App infantil original: tres tarjetas superiores (agenda, clima, fechas calculadas), vídeo autorizado a la izquierda y recordatorios/criatura existente a la derecha. Sin sustituir autenticación, biblioteca 3D, SOS, datos o API. Actualización de caché a v30 y adaptación de regresiones a la portada aprobada.
- **Limitaciones:** fase visual parcial; familia CTA .b3d original recuperada de infinityseed-group-website, fix/v9.17-cache-and-text, assets/css/infinityseed-v9.css (blob d13e35eab989f710de97bb1dd9e0231d76600d91); selector y dimensiones adaptados, materiales y animación conservados. Faltan escenas infantiles, navegación completa según PDF, activos 3D articulados, integración real de ingresos/agenda y traducción íntegra; no afirmar coincidencia visual ni producto final. Viewport físico no medido. CI y verificación visual pendientes. Preflight local no ejecutable aquí por DNS; base remota y registro canónico verificados. No fusionar sin pruebas verdes ni hacer nuevas copias.

## AHORA — 24-nov-2026 · Ampliación Ángel Guardián SOS (PR de continuidad sobre main 1c0d4a8)

- **Orden del Founder:** asistencia contextual, calma, ubicación durante el SOS, refugios cercanos, escalada familiar, opciones de transporte y satélite, evidencia solo cuando sea seguro.
- **Código en revisión:** se extiende el módulo existente PR #93 y su PWA, sin nuevas dashboards ni servicios pagados. Apertura inmediata sin esperar red; GPS durante SOS con confirmación de registro separada de entrega al tutor; situación actualizada en el mismo evento; números de emergencia visibles; guía silenciosa ante seguimiento; búsqueda opcional de policía/urgencias/lugares con personal en mapa externo, sin certificar rutas, horarios o cámaras; contactos ordenados; hasta cinco destinos privados configurables por tutor, excluidos de la respuesta infantil; cierre solo confirmado por servidor y estado de fallo explícito; práctica sin GPS ni llamadas.
- **Pruebas:** añadidas pruebas de rutas, privacidad, orden de contactos, URL y estados de entrega. CI y preflight local todavía POR VERIFICAR; no se dispone de terminal del dispositivo y el entorno local no resuelve GitHub. Preflight remoto: HEAD, repositorio, permiso y ramas comprobados. PR en borrador, no fusionar hasta ejecutar `npm run continuity`, `npm run continuity:guard`, typecheck, pruebas y verificar en hardware.
- **Pendiente:** proveedor con información actual de refugios y rutas; confirmación real de apertura y accesibilidad; entrega/acuse y escalada automática por canales contratados; soporte nativo en segundo plano y sin cobertura, Starlink solo mediante dispositivo/operador compatible; grabación de evidencia con consentimiento y almacenamiento local seguro; recogida adulta verificada y transporte compatible con menores, nunca taxi/Uber solo para una niña. Configuración de teléfonos y domicilios reales únicamente en almacenamiento privado. Montaje en Founder como perfil separado y autorizado, no afirmado en este cambio.
- **Seguridad:** riesgo inmediato → 112 sin esperar a familiares ni mapa. No ir al domicilio si se está siendo seguido; no grabar ni confrontar en peligro. No se ha llamado, enviado ni compartido ubicación real ni contratado nada. Fuentes: https://www.government.nl/themes/justice-security-and-defence/emergency-number-112 ; https://www.politie.nl/contact ; https://www.uber.com/us/en/ride/teens/ .

## AHORA — 24-nov-2026 · Traspaso a ChatGPT: cierre de las figuras 3D (rama `claude/traspaso-chatgpt-figuras`, desde `origin/main` 8e9926e)

- **Orden del Founder (24-nov, 18:26):** el uso de Claude está al 98 %; ChatGPT («Word») continúa y termina criaturas y robots, **sin hacer copias** y evolucionando el producto único, y se comprueba que todas las instrucciones están implementadas en ambos chats.
- **Hecho:** documento de traspaso `docs/handoffs/2026-11-24-traspaso-chatgpt-figuras-3d.md` (reglas, estado, matriz de figuras con huellas SHA-256, procedimiento de Rodin verificado, reductor de GLB probado con dos figuras reales, costes, matriz de verificación de instrucciones). Alta del gasto de Rodin anotada en `docs/dormant-capabilities.md` (Norma 7.4). Sin código nuevo.
- **Pendiente:** Jean sube y aprueba Melanie y la criatura de piedra con musgo; identificar cada figura frente a su ranura; generar Lumi, Bombo, Nimbo y Nexo-Janus; comprobar la tablet y el iPhone reales.
- **Bloqueado:** saldo de Claude hasta el reinicio semanal (fecha POR CONFIRMAR); créditos de Rodin casi agotados (gasto de Jean, Norma 7).
- **Decisión de Jean:** permitir tres dependencias de desarrollo (`@gltf-transform/core`, `@gltf-transform/functions`, `meshoptimizer`) para el comando `forge:reduce`; hasta entonces el reductor queda como script externo documentado.

## AHORA — 24-nov-2026 · Biblioteca central de personajes 3D + guía Hyper3D Rodin (rama `claude/biblioteca-3d-hyper3d`, desde `origin/main` 44f1c6c)

- **Orden del Founder (24-nov, 16:10):** instrucciones para generar en Hyper3D las 4 criaturas de Kendra y los 2 robots Nexo, y poder anexarlos a Janus, a la dashboard de Kendra y a la suya; continuar el producto original sin reiniciar.
- **Hecho:**
  - **Módulo `packages/modules/character-library`** (`module.json`, README, sin dependencias; el inspector de GLB —3D Forge— se inyecta desde el servidor). Guarda cada GLB por huella SHA-256 con recibo, en carpeta privada fuera del repositorio; subida idempotente; índice atómico y reconstruible; lectura verificada por huella. Nivel `full` (esqueleto+animaciones) o `partial` (malla válida sin rig, lo normal en Rodin).
  - **Rutas del Founder:** `GET /api/characters`, `PUT /api/characters/:slot`, `GET /api/characters/:slot/:sha.glb`, `POST /api/characters/:slot/review|activate`.
  - **Rutas de la niña (solo lectura, solo aprobados):** `GET /api/kid/characters`, `GET /api/kid/characters/:slot/:sha.glb`.
  - **PWA:** `apps/pwa/character-sync.js` (sincroniza por huella, retira de la tablet lo rechazado, funciona offline) y panel «Biblioteca de personajes 3D» para subir, ver, aprobar y rechazar. `approved-presence.js` quita el aviso «revisión visual pendiente» solo si el Founder aprobó; sigue sin `fetch(`. Caché `janus-shell-v28`.
  - **Guía** `docs/HYPER3D_RODIN_PLAYBOOK.md` (nivel Medium para la primera prueba, orden de trabajo, costes, licencia).
- **Decisiones reversibles para el Founder:** (1) la biblioteca admite figuras fijas («parcial») aprobadas por él; la importación manual antigua conserva la compuerta estricta. (2) Kendra recibe solo modelos aprobados, nunca pendientes.
- **Pruebas:** 908 / 907 PASS / 0 FAIL / 1 SKIP (`npm test` tras `npm run dashboard:build`); `tsc` limpio; `continuity:guard` READY.
- **Pendiente:** generar los 6 GLB en Rodin (lo hace el Founder, créditos suyos); licencia comercial de lo generado (POR CONFIRMAR); rig/expresiones/animaciones (paso aparte, de pago, a decidir); vista previa en iPhone real; auditoría de subidas en el registro del Core (hoy: recibo + índice + línea en el log).

## AHORA — 24-nov-2026 · Ángel Guardián: SOS, primeros auxilios guiados y seguridad en la calle (rama `claude/angel-guardian`, apilada sobre `claude/kendra-equipo-cuidado`)

- **Orden del Founder (24-nov, 12:03–12:17):** módulo reutilizable de seguridad para menores.
  - Plantilla de padre, madre o tutor legal.
  - SOS con ubicación precisa; llamar o escribir al tutor (teléfono, WhatsApp, SMS, dashboard) y llamar a emergencias.
  - Guía de primeros auxilios para una niña de 10 años, con fuentes que se apoyan entre sí.
  - Qué hacer si la siguen en la calle; defensa personal básica; mensajes de la familia.
- **Hecho:**
  - **Módulo `packages/modules/guardian-angel`** (sin dependencias, `module.json` y README). JS puro con `.d.ts`; espejo idéntico en `apps/pwa/guardian-angel.js`, comprobado por prueba.
  - **Rutas de la niña** (funcionan siempre, sin límites de tiempo): `GET /api/kid/guardian-angel`, `POST /api/kid/sos`, `POST /api/kid/sos/:id/location|ok`.
  - **Ruta del tutor:** `PUT /api/parent/kid/guardian-angel`.
  - **Aviso push** al Founder con el enlace al mapa (`notifyGuardians` → `pushToFounders`).
  - **Interfaz:** `apps/pwa/guardian-angel-ui.js`, botón SOS con pulsación de 2 s, por encima del bloqueo. Lleva los botones 112, llamar, WhatsApp y SMS; los pasos guiados con voz y metrónomo de 110/min; y un modo práctica en «Mis cosas».
  - **Panel de padres:** contactos, país y mensajes de la familia, más el historial de SOS con mapa.
- **Primeros auxilios:**
  - ERC 2025 BLS, Resuscitation Council UK 2025, Nederlandse Reanimatie Raad, ILCOR «Kids Save Lives» (2023), Epilepsiefonds y Rode Kruis.
  - Primero se llama al 112 con el altavoz; en la duda, se actúa como si no respirara; nada en la boca durante una convulsión.
- **Calle:** policía de Luxemburgo, nidirect, Halifax/KidsHealth y Kidpower.
- **Privacidad:** los mensajes personales de la familia y los teléfonos van solo en la configuración privada del aparato; el código solo lleva mensajes genéricos. Las pruebas usan únicamente el número de ejemplo permitido.
- **Límites (verdad):**
  - Una web no llama ni envía SMS sola: lo deja listo para pulsar.
  - Nada de conexión directa a Starlink ni a satélites: eso depende del teléfono y de su operador.
  - La ubicación exige https o localhost en el teléfono de la niña, con permiso.
- **Pruebas:** `tests/guardian-angel.test.ts` 5/5; `kid-routes` 13c; `npm test` 889 (888 PASS, 0 FAIL); typecheck OK; `dashboard:test` 35/0; recorrido SOS en Chrome sin cabeza con la API simulada (crea el aviso y envía la ubicación).
- **NO VERIFICADO:**
  - Teléfono real de la niña y acceso https a Janus desde fuera de casa.
  - Push real al iPhone (requiere `JANUS_PUSH_VAPID_PRIVATE_KEY`).
  - Voz del aparato.
- **Siguiente acción:** fusionar la PR #92; después, esta PR. Jean configura los contactos y los mensajes en el panel de padres.

## AHORA — 24-nov-2026 · Equipo que cuida a Kendra y citas de logopedia (rama `claude/kendra-equipo-cuidado`)

- **Orden del Founder (24-nov, 12:02):** la agenda de Kendra incluye logopedia y los especialistas que la tratan (médico de cabecera, Youz, Kentalis/TOS…), con nombre y especialidad.
- **Hecho:**
  - `packages/modules/kid-dashboard/src/care-team.ts`: modelo, validación, etiquetas para el tutor y etiquetas amables y sin diagnósticos para la niña.
  - `KidState.careTeam` (tope de 40; carga defensiva).
  - En la agenda: tipos `logopedia` y `medico`, y `providerId`, que solo asigna el tutor.
  - Rutas de solo tutor: `POST /api/parent/kid/care-team`, `PUT` y `DELETE /api/parent/kid/care-team/:id`. Si se borra un especialista, sus citas se conservan.
  - Panel de padres: sección «Equipo que cuida a…» y especialista en cada cita.
  - App de Kendra: «Logopedia con … (centro)» en su agenda.
- **Privacidad:** los datos viven en el estado del aparato (SQLite); el repositorio no lleva nombres reales. La niña nunca recibe teléfonos, correos, direcciones ni notas (lo comprueba la prueba).
- **Pruebas:** `tests/kid-routes.test.ts` (paso 13b) en verde; `npm test` 884 (883 PASS, 0 FAIL); typecheck OK; `dashboard:test` 35/0; captura del panel con datos simulados.
- **Siguiente acción:** Jean apunta a los especialistas en el panel de padres; CI verde y fusión.

## AHORA — 24-nov-2026 · Oraciones en su lengua original (rama `claude/janus-oraciones`)

- **Orden del Founder (24-nov, 11:11):** Padre Nuestro en latín y en su lengua original, Ángel de la Guarda y San Miguel Arcángel para Jean; oraciones para niños para Kendra, con el latín como opción si ella quiere.
- **Hecho:**
  - pieza LEGO `prototypes/dashboard/lego/janus-oraciones` (fuente única de los textos, con fuentes, pronunciación y traducción);
  - vista «Oraciones» del Founder (`src/oraciones.js`, A y B). Se abre desde el menú ☰ («Oraciones»), no añade pestaña a la barra (sin desplazamiento lateral);
  - pestaña «Oraciones» en la app de Kendra (`apps/pwa/kendra.js`, espejo idéntico `apps/pwa/approved-3d/janus-oraciones.js`, `sw.js` v22).
  - La voz es la del aparato (speechSynthesis), sin nube.
- **Verdad:** el original escrito del Padre Nuestro es el griego (Mt 6, 9-13); el hebreo es la traducción de Delitzsch (1901, dominio público); *Angele Dei* y San Miguel son latín original.
- **Pruebas:**
  - `prototypes/dashboard/tests/oraciones.test.cjs` 6/6, incluida la igualdad del espejo;
  - `dashboard:test` 35 PASS / 0 FAIL;
  - `npm test` 884 (883 PASS, 0 FAIL); typecheck OK; `dashboard:build` OK;
  - capturas en Chrome sin cabeza (vista del Founder en hebreo; Oraciones de Kendra con la API simulada).
- **NO VERIFICADO:** voz real en la tablet Samsung (las voces it-IT, el-GR y he-IL dependen del aparato).
- **Siguiente acción:** CI verde y fusión; después, que la tablet se actualice sola.

## AHORA — 23-nov-2026 · Centralización: solicitudes y clientes de IBA/ChatBox en el dashboard del Founder (rama `claude/janus-product-feeds`)

- **Orden del Founder (23-nov, 20:01):** todo lo de los productos llega a JANUS; nada de un dashboard por producto. Aviso al teléfono para ir a mirar JANUS.
- **Hecho en código (reutiliza el patrón de `product-incidents`, sin inventar):** `config/product-feeds.json` (IBA, ChatBox, web), `packages/core/src/product-feeds.ts` (contrato, validación, aviso una sola vez, sin repetir avisos antiguos al arrancar), `packages/adapters/src/product-feed-reader.ts` (solo https, token desde `JANUS_FEED_TOKEN_IBA` / `JANUS_FEED_TOKEN_CHATBOX`, 10 s, 512 KB, sin redirecciones), `apps/runtime/server.ts` (`GET /api/products/feed` solo Founder, consulta cada 2 min y `pushToFounders` existente al llegar una solicitud), `prototypes/dashboard/src/solicitudes.js` (franja «SOLICITUDES NUEVAS» en Prioridades, tarjeta de teléfono y pestaña «Solicitudes» con clientes por producto; mismo patrón que `casos.js`).
- **Privacidad:** nombres, contactos y mensajes viven solo en memoria del proceso; a SQLite no va nada (START_HERE: JANUS no es almacén de datos de clientes de IBA). El repositorio no contiene tokens.
- **Lado producto:** `infinity-chatbox-platform` `fix/iba-baseline-recovery-20260920`: `GET /api/v1/janus/feed` (token `JANUS_FEED_TOKEN`, solo lectura).
- **Pruebas:** `tests/product-feeds.test.ts` 5/5; `npm test` 884 (883 PASS, 0 FAIL); typecheck OK; `npm run dashboard:build` OK; `dashboard:test` 29 PASS / 0 FAIL; `action-inventory.cjs` en Chrome real 22 vistas, 9108 controles, 0 fallos; `tests/runtime-smoke.mjs` OK.
- **NO VERIFICADO:** lectura real contra producción (falta poner el token en ambos lados y desplegar), aviso push real en iPhone (requiere `JANUS_PUSH_VAPID_PRIVATE_KEY`), ChatBox (su feed aún no está en su rama canónica).
- **Siguiente acción:** Founder pone el mismo token en Vercel (`JANUS_FEED_TOKEN`) y en JANUS (`JANUS_FEED_TOKEN_IBA`), CI verde y fusión.

## AHORA — 20-nov-2026 · JANUS integrado en main tras PR #88 (estado CERTIFICADO en CI)

- **Producto original y único:** `jeanechandia-png/janus-core` `main` @ `1cca7df31333cb2ff10fdf6393c96b54c81e1dcb`, merge de PR #88 tras PR #87/#86/#84/#85/#81/#82. Sin otros productos, repositorios, dashboards, usuarios clonados ni archivos eliminados; las A/B de Claude, Kendra y Work conservan las fuentes aprobadas.
- **Pruebas reales de código:** Core CI de la PR #88 `44691655983` SUCCESS (879 pruebas, 877 PASS, 0 FAIL, 2 SKIP); Dashboard A/B CI `44691655974` SUCCESS (incluye filtros Kendra, GLB/3D en Chromium, maquetación, acciones/rutas); CI **del merge exacto en main** `44693093002` SUCCESS. Commits/salidas enlazados en GitHub Actions.
- **Portado selectivamente de PR #83:** 538 contratos definidos y auditados en `config/historical-contracts.json`; 536 sin certificación individual; radar B26/B27; investigación con citas fail-closed; narración vocal de incertidumbre; voz Janus/Melanie con cupo SQLite duradero y modo local por defecto; herramientas offline Forge GLB; instalador Termux no destructivo; adaptadores readback y scanner de continuidad. PR #83 **sigue abierta y divergente**: NO fusionar sus 84 archivos completos sobre este main ni volver a aplicar sus visuales antiguos.
- **Portado selectivamente de PR #79:** filtro local de seguridad infantil para `cpSend` y notas de solo severidad/tema, sin revelar mensaje bruto, sin conexión externa ni notificación afirmada. Conservadas las escenas y la UI aprobadas.
- **Trazabilidad:** `docs/handoffs/2026-11-20-janus-selective-pr83-reconciliation.md`, `docs/INSTRUCTION_AUDIT.md` y `docs/handoffs/2026-11-20-janus-approved-dashboards-continuity.md`. Contratos inventariados ≠ implementación certificada; **no** se dispone de exportación íntegra de ambos chats.
- **Aún NO aceptado ni desplegado en hardware:** voz STT/TTS acústica y clon propios, tablet/Termux física (no hay dispositivos Remote Desktop Commander conectados), seis GLB/rigs originales aprobados, iconografía 3D completa, CSS privado Work en host, identidad/autorizaciones reales, proveedores y lecturas posteriores de acciones, pruebas infantiles y SF exhaustivas y 536 pruebas contractuales individuales. No comprar/activar proveedores automáticamente.
- **Siguiente agente:** partir de `origin/main` ACTUAL; ejecutar `npm run continuity`, `npm run continuity:guard`, `npm run instructions:audit`, typecheck, test y smoke; inspeccionar PR #83/#79 para lo pendiente **por archivo**, probar las integraciones reales y cerrar cada contrato con evidencia. No construir una nueva UI/otra memoria.

## AHORA — 20-nov-2026 · Reconciliar PR #83 por componentes sin sustituir Janus aprobado

- **Base y única fuente:** `jeanechandia-png/janus-core` `main` @ `d4893e9a1a5c93588f95f4b282d68dadae24ca00`. PR #87 fusionada, acciones A/B y CI de main verde. Las dashboards aprobadas Obsidiana/Platino/Kendra/Work NO se han rediseñado ni reintroducido desde PR #83.
- **Desfase histórico comprobado:** PR #83 antigua contenía 84 archivos, 62 commits por delante y 43 por detrás de main; fusión completa peligrosa. Integración selectiva en rama del mismo repositorio `chatgpt/janus-canonical-reconciliation-20261120`, sin otro proyecto.
- **Código portado desde fuentes originales probadas:** inventario semántico de 538 contratos (454 + N32 + B32 + SF20) con auditoría documental y guard anti-pérdida; B26/B27 sin ahorro ficticio; `ai.research` fail-closed y `run-response` no habla veredictos rechazados; selector Janus/Melanie, presupuestos de voz duraderos en SQLite y transporte privado; adapter GitHub/flow con controles; Forge 3D offline con procedencia/rig/GLB; instalación Android Termux segura en el mismo repositorio y continuidad de handoff actual.
- **Evidencia no sustituible:** el catálogo acredita **2 contratos específicos** según su fuente, no 538. Los **536 restantes** siguen con estado pendiente de prueba individual, NO se afirma que falten 536 funciones. Falta exportación íntegra de ambos historiales, dispositivos físicos, credenciales privadas, audio real, GLB originales y readback end-to-end. No publicar información privada en GitHub público.
- **Protección infantil de PR #79 (nueva conciliación sin importar UI antigua):** módulo local `JanusChildSafety` y puente `JanusChildConversation` conectados al `cpSend` ORIGINAL de la dashboard. Sin consultas de red para el filtro, sin notas literales sobre divulgaciones sensibles, sin inventar avisos al tutor y sin diagnóstico. Pruebas dirigidas en `prototypes/dashboard/tests/child-*.test.cjs` y puerta obligatoria en CI A/B. Este control NO certifica la seguridad infantil global ni el conjunto SF completo.
- **Control de aceptación:** CI de Core con `npm run instructions:audit -- --summary`, TypeScript y `npm test`; CI A/B por cambios de voz/runtime/PWA, más tablet/Forge pruebas offline; hasta pasar, todo es código **en revisión**, NO despliegue.
- **Punto de continuidad:** `docs/handoffs/2026-11-20-janus-selective-pr83-reconciliation.md`. Verificar HEAD de main y PR de esta rama, reparar fallos reales, fusionar sin perder otros agentes, y después revisar remanentes de PR #83 y PR #79 infantil.

## 20-nov-2026 — Continuar desde Janus aprobado: contrato de acciones y rutas (PR #87)

- **Main verificado al comenzar:** `4b9a61ab6611ba3e02136dbfeaf8e73f53a4afdf`, fusión de PR #86, CI Core #44645473175 SUCCESS y CI visual A/B previo a la fusión #44644029025 SUCCESS. PR #86 se cerró por merge; sus iconos, tarjetas, reflejos y correcciones de overflow ya pertenecen al producto original. No reconstruirlos.
- **Producto único:** `jeanechandia-png/janus-core`; pantallas existentes `/dashboard/a`, `/dashboard/b`, `/kendra`, `/work`, `/work/team`. La PR #83 de voz/seguridad continúa abierta y divergente. No mezclarla ni volcar archivos antiguos sobre este main.
- **Problema concreto detectado:** `prototypes/dashboard/src/app.js` aceptaba silenciosamente `data-act` sin controlador, tratándolo como clic resuelto; la navegación a `data-go` desconocida acababa regresando al dashboard. Se implementó rechazo explícito en consola con marcadores `JANUS_UI_ACTION_NOT_REGISTERED` / `JANUS_UI_ROUTE_NOT_REGISTERED` y verificación por propiedad propia, sin modificar layout ni autoridad.
- **Prueba nueva:** `prototypes/dashboard/tests/action-inventory.cjs` audita el registro de acciones y vistas originales y cruza ese inventario con los controles DOM realmente renderizados en A/B, tablet/móvil, dashboard inicial y detalles. Verifica también que se emiten errores explícitos ante acciones/rutas falsas. `.github/workflows/dashboard-ci.yml` hace fallar CI si detecta controles sin controlador o destinos inexistentes.
- **Rama/PR de este ciclo (NO otra aplicación):** `chatgpt/janus-canonical-action-coverage-20261120`, PR #87 contra main. El código se conserva en el mismo árbol de producción y el build original es la única fuente visual.
- **Evidencia aún por comprobar al revisar este registro:** CI exacto del último commit de PR #87, navegabilidad A/B y posterior merge. No declarar todo botón operativo: esta auditoría demuestra registro de handlers y destinos, no la realidad de proveedores, permisos, persistencia en tablet física ni GLB finales.
- **Siguiente agente:** leer `START_HERE.md`, `docs/STATE.md`, comprobar HEAD de origin/main y PR #87, esperar/verificar el CI del HEAD, corregir fallos solo en las fuentes canónicas, cerrar PR con validación. Después conciliar PR #83 por funcionalidad y asegurar las pruebas reales de hardware sin crear copias.

## 20-nov-2026 — Integración visual en las dashboards oficiales (mismo producto Janus)

- **ÚNICO repositorio:** `jeanechandia-png/janus-core`. Fuente de verdad `main` y pantallas `/dashboard/a` (Obsidiana), `/dashboard/b` (Platino), `/kendra`, `/work` y `/work/team`. Ningún HTML alternativo, copia de repositorio ni nuevo producto.
- **Continuidad Claude→ChatGPT:** Claude Work `claude/work-dashboard-template` figura en la ascendencia de `main`, integrado por las PR #81/#82. Se respeta `skin.lock.json`, las criaturas originales y las vistas del CEO. La captura de Claude remitida en este ciclo corresponde a ChatBox, IBA y web; no prueba cambios Janus.
- **Error de continuidad detectado:** PR #83 (`chatgpt/janus-voice-evolution-hardening-20261117`) pasó CI #44640040154 pero está divergida y no fusionable con `main` por conflictos. Su trabajo de voz/seguridad sigue abierto. **No proclamar implementado en main algo que solo exista en PR #83.**
- **Evolución aditiva:** se han trasladado exactamente los diez archivos de mejoras visuales desde PR #83 a una rama de integración basada en `main` `chatgpt/janus-approved-ui-continuity-20261120`, previo contraste de sus diferencias. Objetivo: 3D de objetos originales, material especular coherente en fallback, tarjetas iluminadas al tacto y reflejos animados en CTA de A/B/Kendra/Work sin cambiar diseño, composición, rutas ni autoridades.
- **Pruebas E2E estrictas:** `prototypes/dashboard/tests/clicks.cjs` y `layout.cjs` ahora dan exit no cero cuando reportan incidencias; `.github/workflows/dashboard-ci.yml` ejecuta clics funcionales y reutiliza Chrome del runner. Primer CI estricto #44643299230 detectó cuatro desbordamientos de tarjetas en Trabajo/Ofertas/Clima (1194×834), corregidos con scroll interno sin reemplazar la composición en `src/views.css`. El resultado definitivo debe consultarse en CI del último HEAD antes de merge.
- **Regresión nueva:** `tests/dashboard-brand-continuity.test.ts`; compara contrato de ruta y fuentes del builder y valida mapping de iconos, materiales, touch, efectos y accesibilidad. **Límite honesto:** 121 iconos admitidos, solo una fracción cuenta con imagen de objeto 3D auténtico; los demás pueden utilizar render pulido o SVG en relieve. No confundir relieve visual con GLB hiperrealista.
- **Handoff obligatorio:** `docs/handoffs/2026-11-20-janus-approved-dashboards-continuity.md`. Consultar el CI del commit HEAD antes de merge, comprobar ruta real y ensayos manuales en Safari/tablet; después conciliar PR #83 sin duplicar los cambios visuales. La autoría anterior está preservada.
- **No se han tocado:** repositorios IBA/ChatBox/web, hosting, claves, permisos/rol de Kendra, voces, criaturas ni diseños aprobados.

## 19-nov-2026 — Integración confirmada de la Puerta de la Verdad (PR #84)

- **FUSIONADA EN MAIN:** PR #84, commit `aa65ecf194ed8168f5689e20375fedc6716fb098`. Se conservó la rama histórica de revisión sin alterar dashboards, voces, secretos ni repositorios de otros productos.
- **CI de la PR:** 832 tests, 830 PASS, 0 FAIL, 2 SKIP, más typecheck, sintaxis y runtime smoke. **CI del merge en main:** `44634940208`, SUCCESS (https://github.com/jeanechandia-png/janus-core/actions/runs/44634940208).
- **En código y verificado por CI:** fuente HTTP sin texto, cita vacía, fuente no descargada, cita falsificada y afirmación desalineada no pueden certificar un hecho como VERIFICADO; la salida RECHAZADO no publica la respuesta original. Detectar una fuente inventada sigue sin sustituir la verificación de *significado*.
- **PENDIENTE:** aplicación de la política a todas las respuestas normales y habladas del runtime, autorización de acciones con recibo/readback, verificación semántica y temporal de las citas, validación con proveedores reales, tablet física y archivos históricos íntegros. La Norma 11 sigue vigente y exige completar la integración sin duplicar JANUS.

## 19-nov-2026 — Puerta de la Verdad JANUS (trabajo no fusionado)

- **Repositorio único:** `jeanechandia-png/janus-core`. Base `main` 9112ad54cc623b1f09993d2e0c21228abd42ecea; rama de revisión `chatgpt/janus-truth-gate-20261119` dentro del mismo repositorio, sin nuevas aplicaciones, repositorios o cambios de UI.
- **Nuevo control de código:** los auditores de citas no cuentan fuentes descargadas sin texto verificable, exigen citas literales y enlazan cada afirmación auditada con su frase publicada. Cualquier respuesta `RECHAZADO` queda bloqueada en el renderizador de respuestas citadas.
- **Pruebas añadidas:** en `tests/chat-continuity-research.test.ts` y `tests/cited-answer.test.ts`. Estado exacto de CI y aceptación deben verificarse en GitHub antes de fusionar.
- **ADR:** `docs/ADR-013-janus-truth-gate.md`; alcance, premortem, criterios y pendientes reales. No existe todavía una Puerta de la Verdad aplicada a todas las respuestas del runtime, voz, automatizaciones y redacciones de herramientas.
- **Pendiente histórico preservado:** reconciliación integral de Janus 1/2, 454 contratos declarados vs 494 IDs inventariados; privacidad SF01–SF20; tablet/audio reales y criaturas/robots. No afirmar cierre por esta PR.

## 17-nov-2026 — Fusión de evolución acumulativa JANUS y Claude

- Integración sin nueva aplicación de rama de voz/CORE (#81) y ampliaciones Claude JANUS Work (#82). Ambas historias se conservan como progenitores; interfaz original y módulos no sustituidos.
- Integración de código no implica despliegue; CI, validación móvil, audio local y GLB auténticos aún requieren prueba.

## 11-nov-2026 — Validación de memoria transversal completada en código

- Fuente nueva Janus 0fc4f59f7754c721bb2f7ac6a3dab3f662de8bd7; código final probado 990ce63788e18bb4ac255b43cf6331e4dafe6729 en la misma rama/PR81. CI 43014290142 y 43014713684 SUCCESS; 671 pruebas, 670 PASS, cero FAIL y 1 omitida preexistente; typecheck y runtime smoke PASS.
- Smoke real: seed de tres incidencias de ChatBox en SQLite, endpoint /api/operations/incidents deniega sesión ausente y permite Founder autenticado. Fuente remota sin credencial en smoke aparece needs_auth; seis productos restantes not_connected; ningún estado se inventa como saludable. No equivale a despliegue Janus ni a credencial/configuración del equipo real.
- Persistencia/reinicio, idempotencia, nuevas revisiones sin falsa reincidencia, escalado por nueva ocurrencia, transacción/rollback, protección contra pérdida/reescritura/retroceso/debilitamiento de evidencia y frescura/fallo de fuente verificados. Planificador recibe registro como DATA y resumen acotado; reglas preventivas persisten en ErrorLedger. No autoridad, permisos o promoción inferidos de un informe.
- ChatBox código productor 2a8cf17ef3615e9eee21c0ac66bd8b65234b4de3, CI 43012946783 verde, mismo Netlify READY. Su /api/readiness ahora declara not_ready/incidentAcceptance=false mientras las dos incidencias altas/críticas sigan pendientes; database=true comprobado. Registro canónico config/product-incidents.json; el bootstrap Janus es caché versionada de ese registro, no otra aplicación.
- Cierre de alcance actual: aprendizaje y controles implementados en ambos productos existentes. Operación 24/7 y conexión de las demás fuentes requieren runtime real en ejecución/conectado; no se certifican con CI. WhatsApp sigue abierto y permisos Meta siguen pendientes de autorización; no se eludió la revisión. No se tocaron interfaces aprobadas ni se crearon copias/repos/ramas/PR/hosting.
- Integridad remota 12 archivos, cero eliminaciones. La carpeta local mantiene el avance visual previo y los deltas de prueba sin reset. Próximo agente: recuperar HEAD remoto actual y leer docs/product-incident-memory.md; completar la conexión de fuentes y la validación real del producto sin cerrar por evidencia sintética.

## 11-nov-2026 — Memoria de incidencias de productos y prevención

- Orden nueva del Founder: Janus debe conocer incidencias y aprendizaje de todos los productos, sin copias ni reconstrucción. Fuente remota inicial 72e1776bf9db64727a0ca42cb8db7a0d5e365c43, misma rama chatgpt/janus-approved-characters-integration-20261106 y PR81 existentes. La interfaz Founder/Kendra/laboral no se modifica.
- Se reutilizan ErrorLedger, cronología y SQLite: importación transaccional por producto/ID/revisión; nueva ocurrencia incrementa huella, relectura/actualización no. No se borran problemas conocidos ni se aceptan retrocesos/revisiones reescritas. Una fuente nunca concede autoridad ni verifica por sí sola el runtime.
- ChatBox publica registro sanitizado en commit 2a8cf17ef3615e9eee21c0ac66bd8b65234b4de3; instantánea de arranque en config/product-incident-bootstrap.json. Tres casos: retorno del correo (mitigado), WhatsApp sin entrada al backend (abierto, causa final sin confirmar), sesión Chromium de QA (resuelto con evidencia). Sin mensajes, teléfonos, correos ni claves.
- Runtime carga memoria al inicio, refresca antes de planificar y cada 5 minutos mediante GitHubAdapter/broker existentes, GETs acotados, sin permisos/gastos nuevos. Endpoint Founder /api/operations/incidents y contexto del planificador con máximo 20 incidentes prioritarios. Frescura máxima 15 minutos; conserva caché y declara needs_auth/stale/fallo, nunca inventa conocimiento en tiempo real.
- Catálogo de siete productos; ChatBox tiene fuente configurada. Los otros constan not_connected hasta conectar sus fuentes reales. Norma permanente founder-policy:product-incident-learning y docs/operating-norms.md actualizados. No afirmar que todos están conectados ni que hay un servicio 24/7 desplegado.
- Cuatro pruebas nuevas dirigidas PASS y typecheck local PASS antes del cierre; el smoke añade arranque real, rechazo sin sesión y lectura Founder. CI del commit remoto pendiente hasta ejecución. Detalle en docs/product-incident-memory.md. No merge ni despliegue Janus a producción.
- La carpeta local de Janus contiene un avance visual distinto ya comprometido y ahora los deltas locales de prueba de este módulo; no se restablece ni se empuja su árbol sobre remoto. Los commits remotos usan el árbol completo de la rama autorizada y lease. Continuar desde HEAD remoto y preservar UI aprobada.

## AHORA 10-nov-2026 — JANUS Work implementada en rama de Claude (pendiente de aprobación visual)

- **Rama:** `claude/work-dashboard-template` sobre `chatgpt/janus-approved-characters-integration-20261106` @ `72e1776`. **No fusionada ni desplegada.**
- **Hecho:** plantilla laboral única (`prototypes/dashboard/work/`, ruta `/work`, PWA propia), diseño de la dashboard de IBA referenciado por huella (CSS privado fuera de este repo público), medallones de idioma ES/NL/EN, chat escrito por proyecto, tareas, documentos, instrucciones, sesiones de trabajo, avances y entregas. Solo texto.
- **No tocado:** el código y el diseño de las dashboards personales A/B del CEO, /kendra, robots y criaturas. **Única adición autorizada por el CEO (10-nov, 19:52):** la tarjeta «Mi equipo» con lucecitas en las dashboards A/B (ver séptima y octava entrega), puesta en la capa de acceso de la PWA, no en `prototypes/dashboard/src` ni en `dist`.
- **Pruebas:** typecheck limpio; `npm test` 678/0 fallos; runtime-smoke ok; work-runtime-smoke 10 bloques con navegador; E2E 111/111. Falta dispositivo físico.
- **Segunda entrega (tarde):** archivos para colaboradores activos (subir/descargar solo en proyectos propios), lector QR reutilizado, agente por tarea fijado por el CEO con respaldo, límite diario de consultas por colaborador. PR #82 en borrador. `npm test` 685/0; smoke 11 bloques; E2E 117/117.
- **Tercera entrega (14:15):** colaboradores SIN descarga (solo «Ver» dentro del panel, con marca de agua y registro de aperturas para el CEO); agenda personal con privacidad (lo personal solo su dueño; disponibilidad y empresa también el CEO). `npm test` 690/0; smoke 12 bloques; E2E 132/132.
- **Cuarta entrega (14:45):** mensajes internos (nada sale de la empresa), agenda privada cifrada, «solo modelo propio» por proyecto, proyecto propio del colaborador, «recuérdame…» en el chat, avisos al teléfono (Web Push, apagado hasta poner la clave) y vista de equipo del CEO en `/work/team` (página aparte). `npm test` 700/0; smoke 16 bloques; E2E 144/144 + 16/16. Queda fuera por orden del CEO: clonación de voces y criaturas/robot 3D.
- **Quinta entrega (19:10):** accesos de colaboradores por enlace de un solo uso creado por el CEO con Face ID (`/work/team` → Accesos). `npm test` 705/0 fallos; smoke 18 bloques; E2E 144/144 + 24/24. BLOQUEADO para accesos reales: JANUS no está encendido en ningún equipo; el puente de Face ID necesita un Mac; HTTPS de la tablet POR CONFIRMAR.
- **Sexta entrega (20:20):** Face ID del navegador (passkey) para dar accesos, acotado a esa acción (enmienda ADR-007); lector de códigos de barras clásicos y lector en ES/NL/EN con la piel de IBA (`janus-attach` 1.1.0, opcional).
- **Séptima entrega (20:15):** sello oficial InfinitySeed Group en JANUS Work y en la vista de equipo; la vista de equipo pasa a titularse «¿Cómo va el equipo?», con «← Mi dashboard»; en las dashboards A/B del CEO, pastilla «Equipo» (insignia = tareas bloqueadas + mensajes sin leer) que abre esa vista. `npm test` 713/0 fallos (1 omitida previa); dashboard:test 26/26; smoke 19 bloques; E2E 153/153 + 24/24 + prueba de extremo a extremo del botón (24 comprobaciones, escritorio y móvil).
- **Octava entrega (21:00):** la pastilla pasa a ser la tarjeta «Mi equipo»: una luz por persona (verde trabajando, azul conectado, ámbar en pausa, gris desconectado, verde hueco = sesión abierta sin señal) con presencia real (`work-presence.ts`, `GET /api/work/team/presence`, señal del panel cada 30 s, solo en memoria). Cabecera en tablet/escritorio; tarjeta en la columna del teléfono; se hunde y abre «¿Cómo va el equipo?». También en B (Platino), cuya cabecera no recibía los controles. `npm test` 718/0; smoke 20 bloques; E2E 153/153 + 24/24 + 76/76 de la tarjeta.
- **Novena entrega (21:45), por orden directa del CEO sobre SU dashboard A:** corregidos los textos montados de «Prioridades» (una línea por correo), IBA añadido a «Proyectos», letra pequeña más grande y gruesa con más contraste, medallón de JANUS girando con luz de conexión, botones con relieve 3D y divisores más marcados (`src/legible.css`, `build.cjs`). Piel B sin cambios.
- **Décima entrega (11-nov, 01:10):** comunicación en los dos sentidos: el CEO escribe, responde, da tareas con instrucciones y envía archivos desde «¿Cómo va el equipo?» (`/api/work/team/messages|tasks|attachments`); el colaborador lo recibe en «Mensajes del CEO» de su panel. `npm test` 721/0; smoke 21 bloques.
- **Undécima entrega (11-nov, 02:30): Opportunity Radar** (incidencia `docs/incidents/JANUS-OPPORTUNITY-20261110.md`): registro, prioridad, avisos, cupos y fases; pestaña «Radar»; monitor de fuentes oficiales implementado pero APAGADO (`JANUS_RADAR_INTERVAL_MIN`), sin verificar contra webs reales. `npm test` 735/0; smoke 22 bloques.
- **Duodécima entrega (11-nov, 10:45): arquitectura anti-obsolescencia** (`docs/ADR-012-anti-obsolescence-architecture.md`): servicios por especificación (OpenAPI/GraphQL/MCP), cambios de código en sandbox con commit preparado, memoria persistente consultada antes de planificar y puerta humana por riesgo de la operación. Base probada (`npm test` 757/0; smoke 23 bloques); cambios de código y embeddings APAGADOS por defecto; elección de operación por voz y botones de aprobación en pantalla aún no cableados.
- **Decimotercera entrega (11-nov, 12:00):** botón «Aprobar» con Aprobar/Denegar en la cabecera del CEO; herramienta única `integration` para que el planificador (voz) use cualquier servicio conectado, con escrituras siempre bajo aprobación; redacción de cambios de código por un modelo con límites validados (`change-drafter.ts`). `npm test` 768/0; smoke 23 bloques. Sin verificar con modelo ni servicio reales.
- **Decimocuarta entrega (11-nov, 15:00): casos prioritarios del Founder** (`packages/core/src/priority-case.ts`, `/api/cases*`, `src/casos.js`): franja «CASOS PRIORITARIOS» en la tarjeta Prioridades (A) y en el teléfono, pestaña «Casos» privada, historial auditable, alertas (respuesta, cita, plazo, documentación), próxima acción con aprobación, enlace a Gmail, traducción a petición. Datos cifrados en SQLite, nunca en el repositorio (importación privada desde `JANUS_PRIVATE_IMPORT_DIR`). Sin Gmail conectado: «Conexión pendiente». `npm test` 775/0.
- **Decimoquinta entrega (11-nov, 16:00): pieza LEGO «intérprete contextual»** (base de Infinity Connect): servidor `packages/modules/contextual-interpreter` (reglas de intérprete profesional, glosario policía/justicia/alquiler, verificación de números y fechas en código, sin estado, sin dependencias) + pantalla `prototypes/dashboard/lego/janus-interpreter` (dos botones grandes, voz del navegador, acta descargable, nada guardado). Primer montaje: botón «Modo intérprete» en un caso privado con expediente (`interpreterBrief`, sellado, nunca enviado a la pantalla); rutas `/api/cases/:id/interpret`, `/api/interpreter/turn`, `/api/interpreter/notice` solo Founder. Piloto / pre-lanzamiento. `npm test` 781/0; runtime de casos con modelo simulado; navegador 32/32. NO VERIFICADO con modelo real ni en la tablet.
- **Decimosexta entrega (15-nov, 18:30): cuentas de la empresa y preparación fiscal NL**, como dos piezas LEGO sin dependencias. `packages/modules/company-books`: partida doble, asientos sencillos con IVA incluido, diario de solo añadir (anular = contrasiento), **balance** y **estado de resultados**, CSV para el contable. `packages/modules/nl-tax-prep`: hoja de trabajo de la declaración ante la Belastingdienst (renta de empresario o sociedades), IVA por trimestre, plazos y lista de preparación; todas las cifras fiscales en `packs/nl-2026.json` con fuentes (Belastingdienst, KVK, Ondernemersplein). Runtime: `/api/books*`, `/api/tax/nl`, `/api/tax/packs` (solo Founder; asientos sellados en `books_journal`). Dashboard A/B: pestaña «Cuentas» (sin Núcleo no muestra cifras de ejemplo). `npm test` 797/0; `tests/books-runtime.mjs` 9 bloques. Funciona SIN internet: las dos piezas no hacen ninguna llamada de red (lo vigila `tests/lego-contracts.test.ts`), las reglas fiscales son un archivo local y el diario vive en SQLite; navegador 28/28. **POR CONFIRMAR por el Founder: forma jurídica e inscripción KVK** (sin ella no se calcula impuesto). NO VERIFICADO: datos reales (el diario está vacío), cifra Zvw y límite KOR (una sola fuente). ADR-012 ampliado (quinto pilar). Voz: español prioritario; neerlandés y voces de criaturas, pendientes y aparte.
- **Decimoséptima entrega (15-nov, 23:15): JANUS funciona sin internet, con verdad sobre qué funciona.** Pieza `packages/modules/offline-kit` (conectividad con histéresis, tabla de capacidades, bandeja de salida con idempotencia y revalidación al reconectar, frescura de datos) + pieza de navegador `prototypes/dashboard/lego/janus-offline` (copias locales en IndexedDB y bandeja de salida envolviendo `fetch`). Núcleo: `/api/offline/status|probe|outbox`, tabla `offline_outbox` sellada, sin internet usa solo el modelo propio del aparato (o responde sin IA) sin esperar a proveedores, los avisos push se guardan y salen al volver, `Idempotency-Key` en `/api/books/entries`. Dashboard: pestaña «Sin red»; la página del dashboard pasa a `no-cache` para que el service worker (`janus-shell-v19`) la abra sin red. También: `company-books` 1.1.0 (puente facturas→asientos), `nl-tax-prep` 1.1.0 (códigos de aviso), `scripts/lego-export.mjs` (exportar piezas a IBA/ChatBox con candado). Pruebas: `npm test` 805/0, `tests/offline-runtime.mjs` 7 bloques, navegador con la red cortada 18/18 (pieza) y 13/13 (dashboard). NO VERIFICADO: iPhone/Safari físico; modelo de IA propio real en la tablet (hoy no hay ninguno instalado: sin internet JANUS responde SIN IA).
- **Decimoctava entrega (16-nov, 08:45): IBA sigue trabajando sin internet en el local** (orden del Founder 15-nov; tercera vía «Melanie dentro del local» DESCARTADA; landing y Melanie las actualiza otro agente). Hecho en el repositorio de IBA, rama oficial `fix/iba-baseline-recovery-20260920` @ `a412652`, con las piezas LEGO exportadas selladas desde aquí (`scripts/lego-export.mjs`, `lego.lock.json`). Aquí: `janus-offline` 1.2.0 (`prepare()` conserva las primeras lecturas atadas a su sesión; seguro en servidor), exportador de piezas de navegador (`ui:nombre`). Detalle en IBA: `docs/IBA_OFFLINE_MODE.md`.
- **Handoff:** `docs/handoffs/2026-11-10-claude-work-dashboard-implementation.md`.

## DIRECTIVA OPERATIVA 10-nov-2026 — CLAUDE: solo dashboard LABORAL reutilizable

**Orden del Founder:** El dashboard aprobado del CEO y la experiencia Kendra continúan con Claude y NO se reemplazan. Claude debe localizar SU artefacto aprobado e integrarlo como baseline verificada antes de cualquier cambio. SOLO adaptar una plantilla laboral reutilizable para Julio/Robin/Mariel, inspirada en módulos JANUS o dashboard IBA (fuente: `infinity-chatbox-platform`). Texto únicamente; no voz en personal laboral; aplicaciones PWA con acceso autenticado; proyectos e instrucciones por usuario; permisos de Core y tareas concurrentes; NO crear copias/repos/hosting ni cambiar webs productivas.

**En GitHub existe** el contrato de backend del módulo de trabajo y proyectos del commit `01228836` (CI `42728704831` verde), pero **no el diseño visual final**. Ruta de instrucciones canónica para Claude: `docs/handoffs/2026-11-10-claude-workforce-dashboard-directive.md`. Registrar SHA/CI de cada delta y evitar sobreescribir trabajo concurrente. **Jean/ChatGPT** priorizan por separado el piloto ChatBox para miércoles 11-nov-2026.

## Actualización 10-nov-2026 — plantilla laboral + instrucciones de proyectos

Véase `docs/handoffs/2026-11-10-project-workspace-template.md` para cambios, límites y continuación. Rama `chatgpt/janus-approved-characters-integration-20261106`; conservar la interfaz A/B aprobada y no duplicar el producto.

# JANUS — Estado vigente

Fecha: 2026-11-06

## AHORA — Accesos PWA + medallones ES/NL originales (rama aislada)

- **Rama:** `chatgpt/janus-approved-language-access-20261106`, sobre PR #59 @ `8120c00d`; **NO fusionada ni desplegada**.
- **Implementado en GitHub:** botones compactos originales ES/NL de PR #65 para la navegación A/B de JANUS CORE, panel Founder y app independiente /kendra; icono dorado para ambos accesos con manifest separado, caché offline y pruebas nuevas de regresión. No se han sustituido pantallas ni los componentes 3D.
- **Verificación:** Core CI #42131385129 superada para `a0b685be` (typecheck, pruebas incluido selector, sintaxis PWA y runtime smoke). Las pruebas E2E visuales, rendimiento GPU y móviles físicos **siguen pendientes**, así como la verificación de CI después de cambios documentales. Las etiquetas principales se localizan, **NO** todo el contenido dinámico, STT o TTS.
- **Dependencias:** reconciliar después PR #63 (criaturas/escenas 3D posteriores), #60/#61/#64 (voz y costes) sin destruir la continuidad. PR #65, creada sobre main anterior, se conserva como fuente de arte y decisiones, no debe fusionarse directamente para reemplazar /kendra.
- **Próximo paso:** CI de la nueva PR, revisión visual real de /dashboard/a, /dashboard/b y /kendra, Safari/iPhone, permisos y funcionamiento offline; después decisión de merge/despliegue.
- **Handoff:** `docs/handoffs/2026-11-06-dashboard-language-app-access.md`.


Fecha: 2026-11-04

## Integración en revisión — dashboards A/B + JANUS CORE + evolución (04-11-2026)

**Rama vigente de validación:** `chatgpt/janus-integrated-review-20261104` (PR #59), basada en la rama más reciente de Claude `claude/elevenlabs-voice-provider` y PR #58 de Evolution Guard. El código A/B procede de la rama visual de PR #56. **No fusionada ni publicada en producción.**

**HECHO EN CÓDIGO:** runtime sirve `/dashboard/a` (Obsidiana) y `/dashboard/b` (Platino) en el mismo origen PWA, `npm run start:dashboards` usa `.env.local` del servicio, `JanusGateway` envía `/api/command` y sigue `/api/events` desde Core sin filtrar mensajes privados a proveedores alternativos si Core rechaza sesión. Catálogo LEGO: JANUS masculino (con el rol de voz clonada del Founder, no es Jean), Melanie femenina, Lumi/Bombo/Musgo/Nimbo, slots GLB independientes, expresiones 3D. Premortem/postmortem: 12 checks y memoria SQLite autenticada, sin upgrades silenciosos.

**EVIDENCIA:** CI del Core y módulo de evolución superadas; contrato Core/dashboard/servidor y E2E de robots superados en rama visual. Suite total y E2E de integración PR #59 se validan por GitHub Actions. El arte conceptual **no** constituye GLB hiperrealista ni voz real validada; falta rig facial, prueba GPU iPhone/Samsung, dispositivos y credenciales privadas. No se alteraron landings públicas.

**Reanudar:** `docs/handoffs/2026-11-04-integracion-dashboards-evolution.md`; ejecutar `npm run typecheck && npm test && npm run dashboard:test && npm run dashboard:build && node tests/runtime-smoke.mjs`.

## AHORA

**M1/M2 — Super-Agent Decision Loop + Flow Automation Engine + Continuidad + Ejecución observable**

Integrar la nueva capa de Super-Agent en la ruta productiva completa: continuidad vigente -> Decision Blueprint -> Work Graph -> Agent Swarm -> Model/Tool Gateway -> guardrails/aprobación -> ejecución -> Delivery Gate -> Decision Receipt -> outcome -> calibración/drift -> propuesta de mejora.

La mejora autónoma es controlada: Janus puede detectar, aprender y proponer, pero no modificar silenciosamente producción. La nueva capa de automatización convierte workflows deterministas y agentic workflows en una misma arquitectura Janus.

## HECHO

- **Voz propia, conocimiento por voz, «+» y dashboard de Kendra (2026-11-04, rama `claude/elevenlabs-voice-provider`, 4 commits apilados sobre `main` @ 9b38f41)**:
  - voz de Janus = clon de Jean en ElevenLabs como proveedor **temporal** (respaldo local, solo `voiceId` mapeados, tope de gasto) + evaluación de independencia con grabaciones **originales** (`npm run voice:independence`); `docs/voice-elevenlabs-provider.md`;
  - `business-knowledge`: precios/IVA/productos/equipo/instrucciones por voz con lectura de confirmación, Face ID, revisiones encadenadas y sincronía por consumidor (aplicado ≠ publicado ≠ cargado);
  - `chat-attachments`: botón «+» (archivos, foto, escáner QR/barras/documentos) con perfiles `founder-admin`, `business-dashboard` y `kid`; lo adjunto son datos, no órdenes; PWA de Janus ya lo trae;
  - `kid-dashboard`: app y panel de padres de la hija del Founder, con **criaturas dibujadas (Lumi, Bombo, Musgo, Nimbo; no robot: el robot es del dashboard del Founder)** (PIN, filtro, límites y tiempo por actividad, YouTube solo aprobado, casa por política del tutor, agenda, tareas, intereses y planes aprobados, ropa según el tiempo); `docs/kid-dashboard.md`; casa/tele **en reposo**;
  - **decisión**: Janus vive temporalmente en la **tablet Samsung** hasta tener equipo propio; 642 pruebas OK, humo del runtime, humo de «+» y de Kendra en Chromium; **no probado en iPhone/tablet reales**;
  - pendientes (slots de fotos de la web, modo administrador de Melanie, «+» en IBA, Tuya/tele) y estado: `docs/handoffs/2026-11-04-voz-conocimiento-adjuntos-kendra.md` (rama ya subida; falta decidir el PR).

- **Envío de correo con aprobación exacta (2026-10-23, rama `claude/social-accounts-watch`)**: `gmail.draft.preview` (solo lectura: Para/Cc/Cco, asunto, texto y huella) + plantilla `correo-enviar-aprobado` (inicio manual; `enviar` de riesgo alto, irreversible, con aprobación) + `mail-send-approval.ts` (tarjeta de aprobación con avisos). Si el borrador cambia tras aprobar, **no se envía**. 13 pruebas nuevas y 8 mutaciones detectadas. **Sin enviar nada real** y **sin botón en la PWA** (necesita autorización de Jean para tocar `apps/pwa`; OAuth de Google pendiente). Detalle: `docs/mail-send-approval.md`.
- **Nodo `ai.agent` ↔ Agent Swarm (2026-10-23, rama `claude/social-accounts-watch`)**: `packages/orchestrator/src/flow-agent-adapter.ts` — enrutado por capacidades del swarm, local-first (`requireLocal`/`preferLocal`), verificación independiente que **falla cerrado** con riesgo medio/alto o acción irreversible (veredicto estricto `{ ok: true }`, verificador distinto del productor), traspaso auditable con huellas (nunca contenido), tiempo y tamaño acotados; con riesgo alto, primero aprobación humana. 20 pruebas nuevas y 5 mutaciones detectadas. **Sin agentes reales conectados** (modelo con API = gasto, en reposo, norma 7). Detalle: `docs/flow-agents.md`.
- **Despachador de disparadores de flujos (2026-10-23, rama `claude/social-accounts-watch`)**: `packages/automation/src/trigger-dispatcher.ts` + `cron.ts` — programado (cron con zona horaria y cambios de hora), webhook firmado con HMAC (anti-repetición, 401 uniforme, secreto desde la bóveda), evento y cola sin conexión con revalidación, todo idempotente y con cursor/cola en SQLite; el motor acepta `trigger.nodeId`. 35 pruebas nuevas (suite 540/541) y 6 mutaciones detectadas. **El runtime todavía no lo arranca** (en reposo, norma 7). Contrato y límites: `docs/flow-triggers.md`.
- **Editor visual de flujos «Flujos» (2026-10-23, rama `claude/social-accounts-watch`)**: `apps/flow-editor/` — lienzo táctil de nodos sobre el motor real (catálogo, validación, plantillas), conexión en dos toques con ramas, deshacer/rehacer, problemas en español, orden previsto, importar/exportar borradores sin claves, entorno **simulado** rotulado; lo «en reposo» se cuenta aparte de los errores (norma 7). Un solo HTML sin red (`npm run flow-editor:build`); 64 comprobaciones en navegador (`npm run flow-editor:e2e`). **No publica ni ejecuta; no probado en iPhone/iPad reales.** Detalle: `apps/flow-editor/README.md` y el handoff `2026-10-23-vault-oauth-phone-watch`.

- **Cuentas, buzones y teléfono del Founder — lectura, redacción y envío con confirmación (2026-10-23, rama `claude/social-accounts-watch`, PR #47)**:
  - correo: leer, redactar, corregir y **enviar bajo instrucción del Founder con su confirmación en cada envío** (el envío relee el borrador y se niega si destinatarios/asunto difieren de lo aprobado); nada autónomo (sin respuestas automáticas, borrar, archivar ni reenviar); cuenta de menor solo lectura salvo `guardian-managed`;
  - almacén cifrado de credenciales (AES-256-GCM) + consentimiento de Google por buzón (PKCE, cuenta verificada, lectura y escritura separadas, renovación automática); token de Threads renovable;
  - teléfono/WhatsApp: registro, política, plan por rutas y enlaces de un toque (WhatsApp/SMS/llamada); API oficial, voz y SMS **no existen todavía** (requieren número dedicado y gasto); clientes no oficiales de WhatsApp rechazados;
  - vigilancia periódica de redes opt-in (fotos en SQLite, alertas de caída/subida), agrupación de enlaces por cuenta;
  - datos personales en una capa local ignorada por git; escaneo de privacidad local; **nada probado contra las API reales**; 482/482 pruebas + humo del runtime;
  - **historial de ejecuciones de flujos en SQLite** (`packages/automation/src/flow-run-persistence.ts`): estado, salidas y eventos en orden; desduplicación del disparador que sobrevive a reinicios; reanudación de pausas por aprobación/espera (falla cerrado si la instantánea no es fiable); valores con aspecto de secreto ocultados antes de guardar; **aún sin ruta HTTP ni panel** (PENDIENTE);
  - **norma 7, «el gasto va al final» (Founder, 2026-10-23)**: lo que cuesta dinero se construye y queda **en reposo, pendiente de activación** (`docs/dormant-capabilities.md`); el motor no se despliega ni se contrata servidor por ahora (opción C); precios siempre en euros;
  - detalle, límites, lecciones y bloqueos: `docs/handoffs/2026-10-23-vault-oauth-phone-watch.md` (y el anterior, histórico) y `docs/founder-social-source-readiness.md`.

- **Motor de flujos inspirado en n8n + respuestas con citas (2026-10-23, rama `claude/flow-engine-n8n-parity`)**:
  - ejecución real de flujos (ramas, reintentos, ramas de error, aprobación y esperas reanudables, subflujos, desduplicación, tiempo máximo), código JS aislado, nodo HTTP/REST con endpoints autorizados por nombre, nodos de IA con el texto externo acotado como dato, catálogo de nodos/conectores honesto y 5 plantillas;
  - `cited-answer`: búsqueda → citas numeradas con enlaces → verificación automática;
  - Python y los disparadores programado/webhook/evento **no existen todavía** y están registrados como `unavailable`;
  - detalle, límites y pendientes: `docs/handoffs/2026-10-23-flow-engine-n8n-parity.md` y addendum de `ADR-004`.

- **Coding & Agentic Engineering Expertise (2026-09-23)**:
  - `coding` y `agentic_workflow` son tipos de trabajo nativos del Work Graph;
  - Agent Swarm asigna Builder especializado a coding y Workflow Architect a agentic workflows;
  - capacidades explícitas: arquitectura, debugging, testing, security/performance y, para workflows, multi-agent, tool use, MCP, memory/RAG, HITL, observability, recovery y evaluation;
  - política de actualización continua exige conocimiento vigente y prioriza fuentes primarias antes de decisiones sensibles a cambios tecnológicos;
  - verificación obligatoria por dominio y principios local-first/provider-independent quedan codificados como contrato ejecutable.

- **Capability Modules / IBA integration**:
  - Identity & Presence definido como capacidad nativa de Janus y módulo reutilizable desacoplado;
  - IBA corregido como nombre del producto (con B);
  - casos iniciales: Admin Dashboard, Sensitive Vault, re-autenticación y auditoría;
  - packaging comercial provisional: IBA Core / Secure Access / Secure Vault / Enterprise Security;
  - precio marcado POR CONFIRMAR mediante estudio de mercado + willingness-to-pay;
  - regla general para evaluar futuras capacidades Janus como módulos/SDK reutilizables.

- **Janus Identity & Presence (ADR-008)**:
  - verificación facial como factor biométrico local, no como autoridad por sí sola;
  - liveness/anti-spoof obligatorio para assurance fuerte;
  - dispositivo confiable + face match + liveness = sesión strong;
  - acciones root requieren además PIN/recovery factor independiente;
  - sesiones administrativas cortas y auditables;
  - plantillas biométricas únicamente por referencia a Secure Enclave/Keychain/TPM/secure store;
  - prohibido guardar templates biométricos en SQLite, código, workflows, logs o prompts;
  - arquitectura 1:1 para verificar al administrador enrolado, no identificación masiva de terceros;
  - adapters biométricos reemplazables y ejecución local-first.

- **Administrative Authority Control Plane (ADR-005)**:
  - Founder/Director autenticado como máxima autoridad humana de Janus;
  - identidad mediante principal interno estable, sin usar datos biográficos como secreto;
  - documentos/web/emails/modelos/agentes/herramientas tratados como DATA sin autoridad administrativa;
  - autenticación obligatoria para instrucciones privilegiadas;
  - confirmación explícita para operaciones root destructivas o cambios de autoridad;
  - decisiones de autoridad con hash SHA-256 auditable;
  - secretos reservados a Keychain/secure store.
  - TaskRunner evalúa autoridad antes de toda acción privilegiada;
  - `authority.evaluated` deja decisión, causa y hash en el event/audit stream;
  - Tool Gateway bloquea mutaciones sin idempotency key y permiso de autoridad auditado;
  - planes compilados y Automation Engine heredan la misma frontera de autoridad;
  - runtime expone estado fail-closed: lecturas permitidas, mutaciones no autenticadas bloqueadas;
  - autoridad válida y aprobación humana permanecen como controles separados.
  - **Autenticación local fuerte (ADR-006)**:
    - challenge-response ECDSA P-256 de un solo uso;
    - claves privadas fuera de Janus; SQLite guarda solo claves públicas y metadatos no secretos;
    - sesiones bearer efímeras, almacenadas solo como hash SHA-256 en memoria;
    - bootstrap de Founder con mismatch fail-closed;
    - delegación/revocación de administradores exclusiva del Founder;
    - revocación invalida inmediatamente sesiones del administrador;
    - endpoints de auth restringidos a loopback o proxy HTTPS explícitamente confiado;
    - comandos autenticados inyectan principal verificado al TaskRunner;
    - voz privilegiada permanece bloqueada hasta disponer de transporte de voz autenticado.

- Janus Core independiente de proveedor con Model, Voice y Tool Gateways.
- TaskRunner durable con continuar-por-defecto, pausa, reanudación, cancelación, bloqueo y aprobaciones.
- Eventos observables + PWA mobile-first.
- SQLite para runs/events y recuperación de ejecuciones interrumpidas.
- Voz full-duplex: PCM/WebSocket, STT Whisper adapter, TTS Qwen adapter, barge-in y respuesta hablada segura.
- E2E full-duplex + runtime smoke + CI.
- GitHub y Google Workspace read adapters.
- Model planner validado por Janus Core.
- Intelligence Kernel foundations:
  - Work Graph;
  - Model Router;
  - cobertura documental completa;
  - Citation Ledger;
  - durable-job partitioning;
  - improvement index.
- **Continuity Engine**:
  - replay cronológico;
  - ESTABLE / VIGENTE / TEMPORAL / HISTÓRICO;
  - instrucciones activas;
  - punto de reanudación;
  - historial preservado al sustituir estado.
- **Error Ledger**:
  - ERROR -> CAUSA -> IMPACTO -> LECCIÓN -> REGLA PREVENTIVA -> SOLUCIONES -> CAMBIO -> VERIFICACIÓN;
  - fingerprint por error;
  - reincidencia eleva prioridad normal -> high -> critical;
  - segunda reincidencia obliga a revisar por qué falló la protección previa.
- Cronología y lecciones de error persistidas en SQLite.
- Runtime carga continuidad antes del model planning.
- Cada nueva orden runtime registra el trabajo cronológicamente.
- `GET /api/continuity` devuelve snapshot reconstruido.
- Archivo local de conversaciones Janus en SQLite: sesiones + mensajes + replay cronológico.
- Clasificación automática conservadora de instrucciones explícitas y errores reportados.
- Errores reportados sin diagnóstico reaparecen como `unresolvedErrors` en futuras planificaciones.
- **Delivery Gate** fail-closed conectado al TaskRunner con dimensiones obligatorias:
  - coherencia;
  - estructural;
  - visual;
  - arquitectónica;
  - ortográfica;
  - síntesis.
- ADR-002 documenta continuidad y Quality Gates.
- **Super-Agent foundations (ADR-003)**:
  - Decision Blueprints versionados y diffables;
  - Adaptive Agent Swarm con especialistas dinámicos y concurrencia acotada;
  - Decision Receipt Chain SHA-256 para trazabilidad tamper-evident;
  - Outcome Learning Loop con calibración y Brier score;
  - detección de drift sobre resultados observados;
  - Improvement Proposals que siempre requieren aprobación humana;
  - persistencia SQLite de Blueprints, receipts, outcomes y propuestas;
  - capability map para Vision, Voice, Office, Research, Builder, Learning y cross-device continuity.
- Pruebas unitarias para Blueprints, receipts, learning/drift, swarm y persistencia.
- **Decision Blueprint + Decision Receipt en la ruta productiva**:
  - cada run selecciona un Blueprint activo, versionado e inmutable;
  - el Blueprint productivo declara agentes, herramientas, guardrails y métricas de éxito;
  - cambios de política/capacidades requieren una nueva revisión en lugar de mutar una revisión histórica;
  - cada ejecución genera una cadena SHA-256 de Decision Receipts persistida en SQLite;
  - receipts actuales cubren selección de Blueprint, planner, validación de plan, disponibilidad de capacidades, selección de herramienta, autoridad, aprobación y Delivery Gate;
  - `GET /api/runs/:runId/decisions` expone Blueprint + receipts + verificación criptográfica de la cadena;
  - el model planner recibe el Blueprint vigente como contexto, pero Janus Core conserva la autoridad de validación y ejecución.
- **Outcome Learning productivo sobre ejecuciones verificadas**:
  - planes ejecutables reciben un `execution_prediction` explícito; la versión inicial usa prior neutral 0.5 hasta disponer de historial calibrado;
  - `completed` solo entra como éxito cuando existe predicción previa y evidencia de Delivery Gate aprobado;
  - fallos posteriores a una predicción ejecutable entran como failure; bloqueos por dependencia/autoridad/aprobación, cancelaciones y fallbacks sin adaptador quedan fuera de calibración;
  - Learning Observations se persisten en SQLite y conservan el hash del receipt de predicción como evidencia;
  - calibración/Brier y detección de drift se recalculan sobre outcomes verificables;
  - drift negativo puede generar una Improvement Proposal, pero nunca la aplica: `requiresHumanApproval=true`;
  - propuestas abiertas por la misma revisión evitan duplicados;
  - `GET /api/learning` expone observaciones, calibración, drift y propuestas; `/health` publica el resumen operativo.
- **Gobernanza humana de revisiones del Runtime Blueprint**:
  - runtime resuelve exactamente una revisión `active`; cero o múltiples activas fallan cerrado;
  - cada run queda fijado a la revisión con la que comenzó, incluso si otra revisión se activa mientras sigue ejecutándose;
  - Model Planner y validación usan únicamente herramientas/acciones permitidas por la revisión fijada y disponibles en Capability Registry;
  - calibración, drift y propuestas se separan por revisión para no mezclar políticas distintas;
  - endpoints de approve/reject/apply/rollback exigen sesión autenticada Founder/Director;
  - approve crea una revisión `draft` y ejecuta regression verification antes de persistirla;
  - regression verification impide retirar guardrails obligatorios, desactivar revalidación de external writes, introducir tools/actions no registrados o eliminar roles/métricas runtime obligatorios;
  - apply requiere confirmación explícita, convierte la revisión anterior en `historical` y la draft verificada en `active`;
  - rollback nunca reactiva una revisión antigua en sitio: crea una revisión nueva basada en el histórico elegido, preservando secuencia append-only;
  - proposal aprobado queda ligado a su `proposedRevision` exacta; replay es idempotente y no puede reaplicar una revisión ya superseded;
  - decisiones de gobernanza dejan registro cronológico con principal autenticado y revisiones afectadas.
- **Execution Prediction calibrada por revisión**:
  - el prior 0.5 deja de ser permanente y pasa a ser un fallback temporal mientras no exista evidencia suficiente;
  - Janus exige mínimo 12 Learning Observations verificadas de la misma Blueprint revision antes de usar evidencia histórica;
  - la predicción calibrada usa shrinkage hacia 0.5 para evitar sobreajuste con muestras pequeñas;
  - la probabilidad operativa queda limitada a 0.1–0.9 para evitar falsa certeza;
  - cada `execution_prediction` registra basis, sampleCount, meanOutcome, prior y minimumSamples en su Decision Receipt;
  - `/health` y `GET /api/learning` exponen la predicción que usaría el siguiente run;
  - ninguna calibración modifica el Blueprint ni políticas de producción: solo informa la predicción del resultado.
- **Coordinación multioperador productiva**:
  - operadores humanos autenticados usan rol `operator` de mínimo privilegio y claves públicas P-256; no heredan autoridad administrativa;
  - el Founder define scopes `private/shared/project/system` y grants explícitos `read_context/write_work/coordinate/handoff`;
  - una asignación nunca concede acceso implícito a un scope privado: el grant se valida incluso para el assignee;
  - perfiles, scopes, grants, assignments y handoffs viven en SQLite local; revocar un operador invalida sesiones y revoca sus grants activos;
  - `GET /api/coordination` entrega un brief filtrado por identidad con trabajo visible y último handoff;
  - `POST /api/command` puede enlazar un `assignmentId`; antes de ejecutar se revalida `write_work` para todos los scopes;
  - todo run enlazado que termina, falla, se bloquea o cancela genera un handoff durable con resumen ejecutivo, conclusiones, completado, pendientes, blockers, próximos pasos, decisiones, referencias de evidencia y checksum SHA-256;
  - el handoff automático añade un Decision Receipt `coordination_handoff`, preservando quién operó y desde qué run;
  - Janus Core puede coordinar el estado local global sin convertirse por ello en la identidad del Founder para external writes;
  - prueba de humo E2E cubre Founder -> alta operator -> scope -> grant -> assignment -> login operator -> linked run -> handoff -> receipt.
- **Reusable LEGO Library + Project Context Continuity**:
  - catálogo central versionado para símbolos, fotos, logos, iconos, botones, tipografías, design tokens, themes, componentes, módulos, templates, workflows y prompts;
  - cada pieza conserva id estable, revisión, tags, compatibilidad, dependencias, spec, content/preview refs y checksum SHA-256;
  - nuevas revisiones son append-only: la revisión anterior pasa a histórico sin perder trazabilidad de su contenido;
  - resolución de dependencias fail-closed ante checksum alterado, dependencia faltante o ciclo;
  - proyectos, threads, resource refs y checkpoints se persisten en SQLite;
  - cada proyecto puede enlazarse a un coordination scope; autenticación por sí sola no concede acceso: Founder ve todo, otros principals requieren ser creator o disponer del grant adecuado;
  - la cronología de un proyecto se filtra por `projectId` para evitar mezclar contexto de otros proyectos;
  - abrir un thread nuevo genera automáticamente un bootstrap checkpoint con instrucciones activas, decisiones, errores, resume point, próximos pasos y evidencia;
  - runs ligados a `projectId + threadId` producen checkpoint al terminar y el planner recibe continuidad/recursos/checkpoint del proyecto;
  - cambiar de chat no reinicia el proyecto: el chat es una ventana y el proyecto es la memoria;
  - resource refs ya modelan local / Google Drive / iCloud / upload / import como backends reemplazables; los binarios siguen pendientes de content-addressed local storage productivo.
- **Assistant Control Plane centralizado**:
  - un perfil padre versionado `infinity-landing-assistant` gobierna comportamiento compartido, guardrails, capacidades y módulos reutilizables;
  - superficies seed: `landing.infinity-group`, `landing.infinity-chatbox`, `landing.iba`;
  - las tres usan `tracking=current` por defecto y heredan automáticamente la revisión vigente sin editar cada superficie;
  - una superficie puede quedar `pinned` temporalmente para congelar una revisión compatible sin bifurcar la ingeniería común;
  - las superficies solo pueden quitar capacidades compartidas, no inventar capacidades fuera del perfil padre;
  - perfiles/superficies tienen checksum SHA-256 y persistencia SQLite;
  - nuevas revisiones son append-only: la anterior pasa a `historical`, la nueva a `current`;
  - módulos requeridos se resuelven contra la Reusable LEGO Library antes de promover una revisión;
  - actualización de perfil registra cronología de gobernanza y lista las superficies afectadas;
  - runtime expone `GET /api/assistant-control`, config resuelta por superficie y mutaciones Founder-only;
  - smoke E2E prueba una sola actualización del perfil -> las tres superficies pasan de rev1 a rev2 sin cambiar sus registros propios.
- **Continue-by-Alternatives Policy**:
  - bloqueo operativo exige PROBLEMA -> RIESGO -> CAUSA -> 2-4 OPCIONES REALES -> EVIDENCIA -> RECOMENDACIÓN -> SIGUIENTE ACCIÓN;
  - dependencia no obligatoria puede quedar aparcada mientras avanza trabajo independiente;
  - faltas de aprobación/autoridad, acciones irreversibles de alto riesgo y ausencia de datos materialmente necesarios siguen siendo stops obligatorios;
  - fallos de provider/capability producen `blocker_resolution` Decision Receipt con alternativas estructuradas;
  - los handoffs multioperador incluyen esos blocker resolutions para que Julio o cualquier operador reciba rutas de continuación, no solo el error;
  - Model Planner recibe la política de progreso como contexto;
  - cambio automático real de proveedor queda pendiente del Model Router multi-model; Janus no afirma haber cambiado de modelo si no existe adapter compatible registrado.
- **Release Target Manifest resolver (foundation)**:
  - contrato checksum-protected para `surfaceId + product + repository + releaseRef + releaseHeadSha + evidenceRefs`;
  - el resolver usa el ref dedicado `infinity/assistant-control-metadata`; la rama default del repositorio no participa en la resolución de release;
  - si `targetRef` no se suministra, el publisher resuelve `.infinity/assistant-control/<productKey>.release.json` desde ese ref de control dedicado;
  - el HEAD real de la rama declarada debe coincidir exactamente con `releaseHeadSha` o la publicación falla cerrada;
  - resolución, fuente y checksum del manifiesto quedan trazables en la decisión de gobernanza;
  - Founder approval, idempotencia, expected-HEAD lease y read-back checksum permanecen obligatorios;
  - PR #27 valida esta foundation con TypeScript, tests y runtime smoke en verde (re-verificado 2026-10-13: 182/182 + smoke con entorno sin credenciales).
  - **Custodia del HEAD de release (2026-10-13)**: el commit verificado del propio publisher ya no invalida el manifiesto; se acepta solo una cadena ininterrumpida de entregas Janus `published_verified/applied` desde `releaseHeadSha` en el mismo repo+ref; commits ajenos, bifurcaciones y ciclos fallan cerrado. 188/188 tests.
  - Smoke runtime hermético: fija `GITHUB_TOKEN=''` y ya no depende de las credenciales del shell.
- **Assistant Config Publisher productivo**:
  - genera bundle saneado/determinista por superficie con revisión exacta, checksums, instrucciones, guardrails, capacidades, presentation y módulos reutilizables;
  - serialización idempotente: misma config -> mismo bundle/checksum/contenido;
  - GitHub adapter añade `branch.get` y `file.publish`;
  - `file.publish` exige auth, ref explícita, HEAD esperado, doble revalidación de rama e idempotencia por contenido;
  - publisher runtime exige Founder + `confirmAction=publish_assistant_surface`, capability disponible, idempotency key y authority audit hash;
  - Janus nunca adivina la rama productiva: el targetRef debe resolverse/confirmarse para cada publicación;
  - después del write, Janus lee el archivo por commit y valida el bundle checksum antes de marcar `published_verified`;
  - `applied` es un estado distinto y solo se alcanza con acknowledgement separado del mismo checksum;
  - deliveries se persisten en SQLite con target/ref/path/head/commit/estado/intentos/evidencia;
  - sin GitHub write credentials el publisher falla cerrado y no crea una falsa entrega.
- **Persistencia Intelligence Kernel restante**:
  - Work Graph snapshots con progreso de nodos;
  - durable jobs y particiones/checkpoints;
  - Citation Ledgers por run;
  - historial append-only del Improvement Index por scope;
  - recuperación SQLite validada con prueba de round-trip.
- **Flow Automation Engine foundations (ADR-004)**:
  - workflows versionados como grafos de nodos/conexiones;
  - nodos deterministas y agentic dentro del mismo workflow;
  - triggers manual / schedule / webhook / event / poll;
  - Node Registry extensible y versionado para integraciones;
  - expresiones low-code seguras por rutas de contexto, sin eval arbitrario en Core;
  - políticas por nodo: riesgo, reversibilidad, aprobación, timeout, retry/backoff y error handling;
  - referencias de credenciales sin secretos embebidos;
  - primitives de concurrencia y ejecución reanudable;
  - compilación Workflow -> Work Graph + Tool Plan;
  - diff de revisiones y base para rollback;
  - capability map de automatización con subflows, code isolation, dry-run/replay y visual editor como siguientes fases.
- Pruebas unitarias para schema/validation, expressions, execution/concurrency, compiler y Node Registry.

2s. **Nodo de Janus en la tablet Samsung (2026-10-23, rama `claude/tablet-nodo-janus`)**: piloto temporal y **solo para Janus** (ChatBox e IBA no cambian), 0 €, en reposo hasta que Jean lo ejecute en la tablet. Ver `docs/tablet-node.md` y `docs/handoffs/2026-10-23-tablet-nodo-janus.md`.
   - `scripts/tablet/` (instalador Termux idempotente, supervisor con reinicio y una sola instancia, copia diaria verificada de SQLite con rotación, estado en lenguaje llano); sin secretos; envío a Drive inactivo hasta autorización.
   - HECHO VERIFICADO: núcleo en Node 24.22.1 → 573/574 pruebas (1 omitida), `runtime-smoke` ok, `tests/tablet-kit.test.ts` 5/5; Termux trae Node 24 LTS con `--shared-sqlite`. POR CONFIRMAR: Android real de la tablet, tsx/esbuild allí, autonomía de batería. BLOQUEADO (no urgente): acceso desde el iPhone requiere HTTPS para el inicio de sesión.

## PENDIENTE

### P0
1. Integrar consumidores del Assistant Config Bundle en InfinitySeed Group, Infinity ChatBox e IBA y añadir acknowledgement/health verificable de `bundleChecksum`; solo entonces “actualizado en las tres” equivale a live aplicado.
2. Desplegar y gobernar los Release Target Manifests VIGENTES de InfinitySeed Group, Infinity ChatBox e IBA; el resolver Core ya está implementado y validado en PR #27, pero no se considera cerrado hasta que los tres punteros estén publicados y verificados.
2a. **[HISTÓRICO, resuelto en 2a-ter] Hallazgo 2026-10-13 — manifiesto ChatBox OBSOLETO (verificado)**: `infinity-chatbox-platform@infinity/assistant-control-metadata` (commit `de219f8e`) contiene `infinity-chatbox.release.json` con checksum y binding válidos, pero declara `release/rc25-canonical-landing-20260925@0cb2745a`; el HEAD vivo es `7485f058` (≥7 commits `release(netlify)` posteriores, 2026-10-10..13, ajenos a Janus). Janus falla cerrado correctamente. Refrescar el manifiesto es un external write en un repo privado de producto: requiere confirmación Founder y validación de que ese HEAD es la release vigente.
2a-bis. **Corrección del Founder (2026-10-13 19:23)**: el HEAD más reciente de la rama de release NO es lo publicado; es trabajo en curso. Evidencia: `CURRENT_STATE.md` de ChatBox registra "Production: PUBLISHED 2026-10-13 01:59 CEST (release `f0324f9`, deploy `6acd7435…`). Catalog-status follow-up commit awaits its own authorization"; el commit posterior `7485f058` se desplegó en Netlify como `deploy-preview` (deploy `6acdd408`, título "production candidate"). Publicado según registro: `f0324f96`. NO confirmado independientemente: la página bloquea lectores automáticos (robots) y el ID de deploy está truncado.
   - REGLA: lo publicado se determina por el deploy de producción, nunca por "el commit más nuevo" de una rama. Orden cronológico siempre, pero cronología ≠ publicación.
   - **HECHO (2026-10-13)**: ancla al deploy de producción implementada — adapter Netlify solo lectura (`site.published_deploy`), campo opcional `deployment` en el manifiesto (compatible: el manifiesto ChatBox vigente valida sin cambios), `assessPublishedRelease` y puerta en el publisher. 197/197 tests + smoke hermético. No verificado contra la API real de Netlify (falta `NETLIFY_AUTH_TOKEN` en Janus).
   - **Contradicción abierta**: Netlify marca el deploy `6acdd408` (candidato `7485f058`) con `published_at 2026-10-13T06:49Z`, contexto `deploy-preview`, y el conector lo muestra como deploy actual; `CURRENT_STATE.md` dice que ese commit espera autorización. Debe confirmarse en el panel de Netlify (Deploys → "Published") si el candidato quedó publicado sin autorización registrada.
   - Consecuencia de diseño: la rama de release puede contener candidatos no autorizados por encima de lo publicado. Janus NO debe escribir el bundle encima de ese candidato. La custodia actual ya falla cerrado en este caso (HEAD `7485f058` ≠ manifiesto). Mejora pendiente: anclar el manifiesto al deploy de producción verificado (Netlify published deploy → commit) y no al HEAD de la rama.
2a-ter. **RESUELTO (2026-10-13 19:32)**: el Founder corrige su indicación anterior: `7485f058` SÍ es la versión publicada y ChatBox está terminado. La evidencia de Netlify (deploy `6acdd408`, `published_at 06:49Z`) era correcta; la línea "awaits its own authorization" de `CURRENT_STATE.md` de ChatBox quedó desactualizada (no se modificó ese documento de producto).
   - **HECHO**: manifiesto ChatBox refrescado en `infinity-chatbox-platform@infinity/assistant-control-metadata` → commit `b56e5ade`, `releaseHeadSha 7485f058`, checksum `6ad723d6…43f8`. Releído desde GitHub y validado con el código de Janus: checksum + binding OK, custodia `manifest_head` contra el HEAD vivo. Rama de producto intacta. Manifiesto anterior `de219f8e` conservado en historial.
   - Sin binding `deployment` todavía: los deploys CLI de ChatBox tienen `commit_ref: null` y lo bloquearían como `commit_unverifiable`. Añadirlo cuando los deploys registren su commit.
   - LECCIÓN: ante evidencia contradictoria (proveedor vs documento), reportar la contradicción sin resolverla por suposición; el estado del proveedor de hosting prevalece sobre un documento narrativo.
2b. **Group e IBA — BLOQUEADO por arquitectura (verificado 2026-10-13)**; NO se crearon manifiestos (serían afirmaciones falsas):
   - **InfinitySeed Group**: producción = HTML estático en Hostinger `public_html` (www.infinityseed.group); copia exacta en `recovery/live-production-baseline-20260929@68478544`; V9 en `feature/v8-premium-continuity-20261012` = vista previa NO publicada. Nada en producción lee del repositorio → un bundle publicado ahí nunca llegaría. El chat de la web llama al motor de ChatBox (`POST infinitychatbox.nl/api/v1/infinityseed/advisor`). Opciones: (a) redirigir el target de la superficie `landing.infinity-group` al runtime ChatBox que realmente la sirve (recomendado; requiere decisión del Founder porque cambia dónde escribe Janus); (b) adapter Hostinger con aprobación explícita; (c) dejarla sin entrega automática.
   - **IBA**: `feature/iba-live-ai-landing@06da714f` (2026-09-20) sin consumidor `assistant-control`; Vercel API niega listar deploys (403) → versión publicada NO verificable. Registro previo: producción fallaba cerrada por config. Requiere: consumidor en IBA + acceso de lectura a deploys de Vercel.
   - Observación de marca: la superficie seed `landing.infinity-group` usa `brandName: 'Infinity Group'`; el nombre canónico es "InfinitySeed Group". No se cambió (cambio de marca → autorización del Founder).
2c-bis. **HECHO — acknowledgement observado por Janus**: `POST /api/assistant-control/deliveries/:id/verify-applied` (Founder) consulta el endpoint de estado del consumidor mediante adapter `assistant-consumer.status.read` (solo GET, https, allowlist exacta, sin credenciales, sin redirecciones, 10 s, 64 KB) y marca `applied` solo si el consumidor reporta `loaded` con mismo surface + revisión + checksum. Fuente registrada `janus-probe:<url>@<hora>`. El ack manual se conserva (atestación humana). URL ChatBox por defecto; extensible con `JANUS_ASSISTANT_STATUS_URLS`. No probado contra el endpoint real (la red del sandbox lo bloquea; `robots` impide WebFetch).
2d. ~~Brecha de verificación~~ → resuelta por 2c-bis para ChatBox.
2c. El consumidor ChatBox existe en la rama de release (`app/api/v1/assistant-control/status/route.ts`, `applied = status === "loaded"`), pero el bundle `.infinity/assistant-control/infinity-chatbox.*` aún no está publicado en esa rama (404).
2d-hist. [HISTÓRICO] Brecha detectada: el ack aceptaba un checksum tecleado; resuelta en 2c-bis.
2e. **HECHO (2026-10-13) — Acceso tipo app de Janus (norma de activos reutilizables)**:
   - Pieza reutilizable `apps/pwa/app-install.js`, generalizada desde `infinityseed-group-website@31306eb3`: sin dependencia de producto (`mountAppInstall({ appName, iconSrc, lang })`), 4 idiomas del ecosistema (ES/EN/NL/TR), aviso nativo en Chromium, guía de 2 pasos en iPhone/iPad, oculta si ya está instalada, Escape y foco accesibles.
   - Janus: botón "Instalar app" en la cabecera, metadatos iOS/Android, manifiesto con `id/scope/lang`, caché offline `janus-shell-v5` incluye la pieza, servidor sirve `.png/.webp/.ico`. Nombre visible "JANUS" sin cambios.
   - Verificado en navegador (iPhone 15 Pro Max emulado y escritorio): botón visible, guía correcta, cierra con Escape, la interfaz vuelve a ser utilizable, oculto en modo instalado, sin errores de página.
   - ERROR → LECCIÓN: la primera adaptación dejó una capa invisible bloqueando la pantalla tras cerrar, porque el sitio de origen dependía de una regla global `[hidden]{display:none!important}` que no viajó con la pieza. REGLA: una pieza reutilizable debe llevar consigo todas sus dependencias de estilo/comportamiento. Prueba de regresión añadida.
   - Textos de capacidades GitHub/Netlify traducidos al español (el smoke acepta ambas formas).
   - **BLOQUEADO — icono oficial de Janus**: el manifiesto no declara iconos porque no existe en el repositorio un archivo maestro del logo de Janus. Por la norma de marca no se recorta ni se regenera desde las imágenes de diseño. Necesario: PNG maestro 512×512 (y 180×180 para iPhone), preferiblemente con fondo opaco. Sin él, iPhone usa una captura como icono y Android puede no mostrar el aviso nativo (la guía sigue funcionando).
   - Pendiente de reutilización: registrar la pieza en la Reusable LEGO Library y ofrecerla a ChatBox/IBA cuando corresponda.
2f. **HECHO (2026-10-13) — Interpretación tolerante a errores de transcripción** (regla del Founder: considerar que la transcripción puede estar mal y resolver el significado por contexto):
   - `packages/core/src/transcript-interpretation.ts`: léxico canónico del ecosistema con errores conocidos ("Llanos"→Janus, "Infinity Group"/"Infinity Shift"→InfinitySeed Group, "IVA"→IBA), alias ambiguos que solo se resuelven con contexto del ecosistema ("llanos" = llanuras; "IVA" con vocabulario fiscal conserva su sentido), coincidencias fonéticas solo como sugerencia, nunca toca citas/código/URLs/correos/rutas, y **nunca autocorrige órdenes sensibles** (publicar, borrar, enviar, pagar, desplegar…): pregunta.
   - Texto original siempre preservado; Decision Receipt `transcript_interpretation` en la cadena SHA-256; el planner recibe original + interpretación; la planificación solo usa correcciones aplicadas.
   - Prevención en origen: whisper.cpp recibe `prompt` con el vocabulario canónico (no probado contra un servidor whisper real).
   - PWA: aviso persistente "INTERPRETACIÓN" con botón "Sí, corrígelo" que reenvía la frase corregida como nueva orden gobernada. Verificado en iPhone emulado: aviso visible tras terminar la tarea, confirmación reenvía «…InfinitySeed Group», sin errores.
   - Lección de prueba: un servidor de una prueba anterior seguía ocupando el puerto y respondía con código viejo. El script E2E ahora aborta si el puerto está ocupado o el servidor no arranca.
2g. **HECHO (2026-10-13) — Marca y destino de la web**: "Infinity Group" era un error de transcripción → `InfinitySeed Group` en la superficie seed; migración aditiva e idempotente para instalaciones existentes (solo superficies creadas por `janus-core`). Destino adicional `infinity-chatbox-platform` (targetIndex 1) donde realmente corre el chat de la web; el destino original se conserva (índice 0). Manifiesto `infinity-group.release.json` publicado en `infinity/assistant-control-metadata` (commit `b9ad99a0`, checksum `03d74a8e…4663`, release `7485f058`). Falta: consumidor de esta superficie dentro de ChatBox (cambio de producto → requiere autorización).
2h. **IBA — estado según su propio registro (2026-10-11, `fix/iba-baseline-recovery-20260920@30c09c9b`)**: "listo para publicar en infinitybusinessassistant.nl"; 485/485 tests, build y E2E local 43/44 (único fallo: favicon IBA inexistente). Producción Vercel anterior sin cambios (`dpl_F1Tch…@cfc6d89`). Bloqueo por permisos: el Founder debe (1) promover el deploy `dpl_2FLY3ratQruEkWALyqJuqfAaT1hj` a producción en Vercel, (2) añadir el dominio `infinitybusinessassistant.nl` (+www), (3) configurar el DNS en Hostinger. NO VERIFICADO si esto ocurrió después del 11-oct (Vercel API 403/404; robots bloquea la web). El consumidor Janus de IBA existe en `janus/assistant-control-iba-consumer` (2026-09-30), aún no integrado en la rama canónica de IBA.
2i. **Buzón de estado de la web del Grupo dentro de ChatBox (2026-10-13, autorizado por el Founder por voz)**: PR borrador `jeanechandia-png/infinity-chatbox-platform#80` (rama `feat/assistant-control-infinity-group-status-20261013` @ `710ceafa`, base release `7485f058`) añade `GET /api/v1/assistant-control/infinity-group/status` (solo lectura, solo metadatos; ruta ChatBox existente sin cambios). Verificado local: 382/382 tests, build, runtime 9/9, security 38/38, secret scan, tsc; GET 200 `missing`, POST 405. NO fusionado ni publicado. Cuando el Founder autorice publicar ese SHA exacto y responda en producción, añadir a `DEFAULT_ASSISTANT_CONSUMER_STATUS_URLS`: `'landing.infinity-group': 'https://infinitychatbox.nl/api/v1/assistant-control/infinity-group/status'` (antes no: Janus no registra URLs que aún no existen en vivo).
2j. **Icono oficial de la app Janus (2026-10-13, elegido por el Founder)**: opción «Bloque 3 — Oro 3D cuadrado con halo» (Jano de dos caras, oro/bronce 3D, halo luminoso; generada con ElevenLabs seedream-5-pro, original 2048×2048 en el Drive del Founder, id `1i8mhFFYSqbblV1FwZUN-bjFFpr5dcd1K`). Renditions opacas (sin alfa, fondo negro) 180/192/512 en `apps/pwa/icons/`, conectadas en manifest, `apple-touch-icon`, hoja de instalación y shell offline (caché `janus-shell-v6`). Nombre del manifest sigue «JANUS». PENDIENTE: efecto de halo que se intensifica al tocar/hover (diseñado para ello, no implementado); el Founder debe quitar y volver a añadir el icono en iPhone (iOS cachea el icono al instalar). NO VERIFICADO: aspecto en un iPhone real.
2k. **Emblema vivo de Janus (2026-10-13/14)**: pieza reutilizable `apps/pwa/glow-emblem.js` + CSS `.glow-emblem` (inclinación 3D en perspectiva que sigue el dedo/cursor, reflejo especular que se desplaza por el metal, halo cinematográfico que se enciende al tocar/hover/foco y se apaga ~0,65 s después; respeta `prefers-reduced-motion`; decorativo, sin botón falso). Montado en la cabecera de la PWA (caché `janus-shell-v7`). Verificado con Chromium emulando iPhone 15 Pro Max: reposo → toque (halo/reflejo 1, inclinación ~8–10°) → soltar (vuelve a 0), sin errores de consola; 226/226 tests. NO VERIFICADO: sensación en iPhone físico y rendimiento en dispositivos antiguos. Reutilizable para ChatBox/IBA/web pasando su propia imagen.
2l. **Reconciliación de PR antiguas (2026-10-14)**: #6 (coding+agentic expertise) y #5 (Identity & Presence) estaban `dirty` contra `main` (CI verde). Contenido reaplicado sobre `main` actual en PR borrador **#29** (182→184/184 tests, tsc limpio) y **#30** (182/182, ADR renumerado ADR-006→ADR-008 por colisión con ADR-006/007 de main). #6/#5 NO se cierran; quedan superadas al fusionar. **#13** (confianza calibrada) NO reconciliada: `main` ya trae el prior calibrado de #14 (fusionada 2026-09-30) pero no los modos `drift_adjusted_recent`/`calibrated_history` de #13; choca en 6 archivos (server.ts, runtime-outcome-learning.ts, tests) → requiere port manual cuidadoso, POR CONFIRMAR si aún se desea.
2m. **Esfuerzo adaptativo ECO/NORMAL/PROFUNDO/MÁXIMO/AUTO (2026-10-14, rama `janus/adaptive-effort-20261014`)**: `packages/core/src/effort-policy.ts` (determinista, local, sin modelo): riesgo (bajo/alto/crítico) + complejidad + coste → nivel y presupuesto (llamadas de modelo, pasadas de verificación, agentes en paralelo, revisores, investigación fresca). Reglas: AUTO nunca elige MÁXIMO (gasto solo por decisión explícita); suelo de riesgo NORMAL (ECO del Founder se sube y se informa); riesgo crítico exige confirmación humana; modo ahorro limita a NORMAL solo si el riesgo es bajo; el esfuerzo nunca relaja autoridad/aprobación/auditoría. Runtime: `POST /api/command` acepta `effort` y devuelve la decisión; receipt `effort_selection`; metadata en el mensaje. PWA: selector con AUTO por defecto, recordado por dispositivo, muestra nivel/riesgo. Verificado: 234/234 tests, smoke runtime OK, navegador iPhone 15 Pro Max sin errores ni desbordes. PENDIENTE: que el planner/TaskRunner/Model Router CONSUMAN el presupuesto (hoy queda registrado y visible, aún no limita llamadas); comando de voz usa AUTO.
2n. **El presupuesto de esfuerzo ya se aplica (2026-10-14)**: pieza reutilizable `packages/gateways/src/budgeted-model-gateway.ts` envuelve cualquier adaptador de modelo y corta llamadas por encima del presupuesto ANTES de llegar al proveedor (sin gasto), acumulando tokens para auditoría. El planner usa por ejecución `maxModelCalls` y `maxPlanSteps` del nivel (ECO 1/8, NORMAL 3/20 = antiguo valor fijo, PROFUNDO 8/20, MÁXIMO 20/30) y recibe la guía del nivel en su contexto. Si la tarea no cabe, NO se trunca: bloqueo con 2 alternativas (subir esfuerzo / dividir tarea) y receipt con uso del modelo. Verificado e2e con proveedor simulado (plan de 12 pasos): ECO → bloqueo «subir esfuerzo», 1 llamada, tokens registrados; NORMAL acepta el tamaño (falló solo por el formato del plan de prueba). **Lección**: `apps/**` no estaba en `tsconfig` → `npm run typecheck`/CI no comprobaba `server.ts`; había 1 error de tipo previo (`delivery.error` posiblemente undefined, de ec29c58). Corregido e incluido `apps/**` en el typecheck. 237/237 tests, smoke OK. PENDIENTE: verificación/revisores/agentes paralelos aún no consumen `verificationPasses`/`reviewers`/`parallelAgents`.
2o. **ChatGPT, Claude, Gemini, Asana, Vercel y Runway (2026-10-14, rama `janus/external-integrations-20261014`)**: ver `docs/integrations.md`. Modelos: adaptador nativo de Claude (Messages API), Gemini vía ruta compatible OpenAI (`chatPath`), ChatGPT por Chat Completions; `resolveModelProviders` (solo con llave+modelo, sin ids inventados, local primero, `JANUS_MODEL_ORDER`) y `FallbackModelRouter` (relevo entre proveedores, nunca alrededor del presupuesto). Herramientas: `AsanaAdapter` (lectura + `task.create`), `VercelAdapter` (solo lectura), `RunwayAdapter` (créditos, estado de tarea, `image.create`/`video.create`), helper `http-json` (timeout, tamaño, sin redirecciones). **Política de acciones sensibles**: escrituras externas y generaciones de pago siempre a aprobación explícita, aunque el planificador las marque como bajo riesgo (receipt `sensitive_action_policy`). Verificado: 244/244 tests (7 nuevos con servicios simulados), smoke OK, e2e con planificador simulado: plan Runway aceptado → forzado a aprobación → autoridad lo bloquea → Runway NO se llama. **Lecciones**: (1) la variable de la base de datos es `JANUS_DB`, no `JANUS_DB_PATH`; mis e2e anteriores usaron `data/janus.db` (local, ignorada por git, solo sandbox; limpiada). (2) En instalaciones existentes, las herramientas nuevas requieren una revisión del Blueprint aprobada por el Founder: intencionado. NO VERIFICADO: llamadas reales (sin credenciales). PENDIENTE: aprobación interactiva en la PWA.
2p. **Google Workspace (escritura), Kling AI, Perplexity y n8n (2026-10-14, misma rama/PR #32)**: `PerplexityAdapter` (Agent API `/v1/agent`: respuesta+citas+fuentes+coste; Sonar Chat Completions terminó 2026-09-27 según sus docs) y Perplexity como proveedor de modelo (router compatible OpenAI); `KlingAdapter` (API Key Bearer, `api-singapore.klingai.com`, `/text-to-video/kling-3.0`, `/tasks?task_ids=` POR CONFIRMAR); `N8nAdapter` (`X-N8N-API-KEY`, workflows/ejecuciones con cursor; disparo solo por webhooks autorizados por nombre); `GoogleWorkspaceWriteAdapter` separado con token propio (`gmail.compose`, `calendar.events`): borradores de Gmail (nunca envía, cabeceras anti-inyección) y eventos de Calendar (sin avisar a invitados por defecto). Todas las escrituras/gastos nuevos en la política de acciones sensibles. 250/250 tests, smoke OK. NO VERIFICADO: llamadas reales.
2q. **Netlify y Supabase (2026-10-14, PR #32)**: Netlify lectura ampliada de forma aditiva (`sites.list`, `deploys.list`, `deploy.get`; la comprobación `site.published_deploy` que usa el gestor de releases no cambia) y `NetlifyReleaseAdapter` separado (`deploy.restore`, token propio `NETLIFY_RELEASE_TOKEN`, solo sitios en `JANUS_NETLIFY_RELEASE_SITES`, aprobación obligatoria). `SupabaseManagementAdapter` de solo lectura (proyectos, salud por servicio, asesores de seguridad/rendimiento, historial de migraciones); sin SQL ni datos de tenants. Fuentes: `@netlify/open-api` 2.60.0, Supabase Management API docs + `supabase-management-js` 2.0.2. 253/253 tests, smoke OK. NO VERIFICADO con cuentas reales.
2r. **Aprobaciones del Founder (2026-10-14, rama `janus/founder-approvals-20261014`)**: ver `docs/founder-approvals.md`. Cola de aprobaciones (espera real, una sola decisión, caducidad, cancelación, recibos `founder_approval`), API `GET /api/approvals` y `POST /api/approvals/{id}/decision` (solo Founder), aceptación aditiva de firmas P1363 (WebCrypto) en el login existente, y panel PWA: vincular dispositivo (llave P-256 no exportable en IndexedDB), entrar/salir como Founder, lista con Aprobar/Rechazar; los comandos de la PWA van autenticados cuando hay sesión. Verificado: 258/258 tests, smoke OK; e2e servidor (sin auth → 401; acción Runway en `waiting_approval`; rechazar → bloqueada; aprobar → continúa y llega a llamar a Runway, que falla solo por llave falsa/red del sandbox; segunda decisión → 409); e2e navegador iPhone 15 Pro Max (vincular → llave no exportable → registrar → entrar → acción pendiente con insignia → Rechazar → lista vacía → salir; sin errores ni desbordes). NO VERIFICADO en tu iPhone real (requiere HTTPS de confianza hacia Janus).
2s. **Permitir herramientas nuevas desde la app (2026-10-14, PR #33)**: `packages/core/src/blueprint-tool-sync.ts` (diferencial + nueva revisión vía propuesta→borrador verificado→aplicar; solo añade; si el Blueprint referencia acciones no registradas lo reporta y no reduce en silencio), `GET/POST /api/learning/blueprints/tool-sync` (POST solo Founder, `confirmAction` + `expectedRevision`), recuadro PWA con dos toques. e2e en instalación existente simulada (DB creada con la versión previa `51c10ec`): revisión 1 → 28 acciones nuevas en 10 herramientas → sin login 401 → Founder confirma → revisión 2 activa, 1 histórica, recuadro desaparece, sin errores ni desbordes. 262/262 tests, smoke OK.
2t. **Fusión y puesta en marcha (2026-10-14, autorizado por el Founder)**: `main` avanzó de `8289bd8` a `aaeb6b9` con la pila #27→#28→#31→#32→#33 (fast-forward) y merges explícitos de #29 y #30 (conflictos solo en STATE.md, resueltos conservando ambos lados). Verificado antes de publicar: tsc, 270/270, smoke, sintaxis PWA; 0 archivos borrados; CI de `main` en verde. Copia de seguridad: rama `backup/main-before-20261014-merge` → `8289bd8` (el proxy no permite publicar etiquetas). Las 7 PR figuran como fusionadas; #6 y #5 cerradas como superadas (con nota, ramas intactas). Después: `.env.example` (solo nombres), `npm run integrations:check` (no muestra valores) y `npm run start:local` (carga `.env.local`, ignorado por git); 273/273 tests.
3. Añadir local content-addressed Asset Store para binarios/archivos de la LEGO Library y deduplicación por hash/similitud antes de crear una pieza nueva.
4. Añadir usage graph Producto/Proyecto -> reusable item@revision para impact analysis y upgrades seguros.
5. Integrar Model Router multi-model real para ejecutar provider/capability alternatives automáticamente y registrar routing, calidad/costo/latencia y confianza.
6. Completar coordinación con agenda/availability por operador y selección de siguiente operador sin compartir credenciales privadas.
7. Crear vista PWA mobile-first de coordinación: tarea, scope, handoff, blocker alternatives, próximos pasos y resume point.
8. Crear reviewers productivos de las seis dimensiones vía Model Router cuando convenga.
9. Conectar Flow Automation Engine productivamente a TaskRunner/Tool Gateway/Model Router.
10. Persistir workflow definitions/revisions/node state/execution checkpoints.
11. Implementar error branches, waits y approvals completos sobre runtime durable.
12. Añadir simulation/dry-run/replay antes de external writes.
13. Importadores/adapters para chats históricos externos sin convertirlos en autoridad.
14. Conectar `expertisePolicy` (PR #6, ya integrada) al planner/runtime para insertar investigación fresca cuando el conocimiento técnico esté vencido y bloquear entrega si faltan verificaciones obligatorias.
15. Conectar Presence Session (PR #5, ya integrada) al Authority Control Plane para elevar sesiones autenticadas a strong/root.
16. Implementar Face Adapter local productivo: enrollment, embedding protegido, 1:1 match y liveness.
17. Implementar trusted-device binding y PIN/recovery factor en secure storage.
18. Añadir UI mobile-first de enrollment, unlock, re-auth y recuperación.

### P1
- Vision Adapter multimodal: cámara, imagen, vídeo y documentos.
- Office Agent: DOCX/XLSX/PPTX/PDF con validación.
- Research Agent: investigación actual, evidencia y Citation Ledger.
- Builder Agent: plan -> código -> test -> validación -> deploy con aprobación.
- Learning Agent: tutoría adaptativa y ejercicios.
- Visual Workflow Editor mobile-first/desktop con canvas de nodos, conexiones, inspección y ejecución paso a paso.
- Biblioteca visual/productiva en PWA para buscar, previsualizar, importar y componer reusable items y Skills/Subflows versionados.
- Custom Code nodes en runner aislado/hardened.
- Webhook server + scheduler + event bus + polling adapters productivos.
- Proactive Monitor/Scheduler para drift, costos, deadlines, workflows bloqueados y errores no resueltos.
- Renderizar en PWA: contexto recuperado, Blueprint activo, agentes, receipts, drift, Quality Gates y punto de reanudación.
- Integrar model inventory real con Model Router y métricas observadas de calidad/costo/latencia.
- Ingestión documental completa con coverage checkpoints.
- Scheduler/recovery de jobs LLM largos.

### P2
- Sincronización multidispositivo manteniendo Janus Core como autoridad local.
- Biblioteca de Blueprints por dominio/negocio.
- Ejecución de swarm distribuido en múltiples máquinas cuando sea necesario.
- Apple ecosystem bridge.
- Vercel/Hostinger/browser y demás Tool Adapters.
- Home/device/IoT control donde aporte valor.

## BLOQUEADO

- La ejecución de voz local física 24/7 requiere un host local adecuado con modelos instalados.
- Vision/Office/Builder productivos requieren adapters concretos y validación E2E.
- Recuperar automáticamente chats históricos de proveedores externos requiere sus adapters/exportaciones disponibles; mientras tanto Janus conserva de forma nativa las sesiones de su propio runtime.

## Handoff 2026-10-18 (Claude): Séneca + voz + LEGO

- HECHO VERIFICADO: módulos `seneca-wisdom` y `speaker-id` en `packages/modules/`, adaptadores finos, hook genérico de pista de hablante en `packages/voice`, política de perfil restringido, ruta determinista del planificador, CLI `scripts/voice-enroll.ts`. 307/307 pruebas y typecheck limpios.
- POR CONFIRMAR: calibración del modelo de voz y ejecución real del sidecar; muestras reales de Jean y Kendra; aprobación del Blueprint con la herramienta `seneca`; esquemas de cuerpo de Hostinger.
- 2026-10-18 (tarde): módulo `marcus-aurelius-wisdom` + herramienta `marcus-aurelius` añadidos (313/313 pruebas). Citas contrastadas con Long; locus libro.sección estándar no visible en la fuente (POR CONFIRMAR); griego no consultado.
- Rama `claude/seneca-voice-lego`, apilada sobre `claude/execution-supabase-vercel` (PR #37).

## Handoff 2026-10-21 (Claude): Janus School + reconocimiento del hogar + filtros de entrega + continuidad

- Rama `claude/school-gates-continuity` (PR #40, borrador), apilada sobre `claude/seneca-voice-lego` (#38) → `claude/execution-supabase-vercel` (#37) → `main` (`f713b74`).
- HECHO VERIFICADO (332/332 pruebas y typecheck limpio en esta rama):
  - Módulo LEGO `janus-school` (offline): ruta del Founder, glosario, cuestionarios, repaso espaciado SM-2 y sesiones de matemáticas/atención para un perfil infantil, con nivel de evidencia declarado y sin diagnóstico. Adaptador fino `janus-school-tool-adapter` y ruta determinista del planificador.
  - Módulo LEGO `face-id` (conjunto cerrado, bóveda AES-256-GCM, consentimiento con tutor para menores, sidecar InsightFace local), adaptador `face-recognition-adapter`, fusión de identidad voz+cara (`identity-fusion`), modo estricto y perfil restringido (`HOUSEHOLD_SAFE_TOOLS`), ruta `POST /api/identity/face`, CLI `scripts/face-enroll.ts`. Es comodidad, nunca autorización.
  - Filtros de entrega del Founder (estructural, ortográfico, síntesis, coherencia, i18n, estilo) en `DeliveryGate` con `FOUNDER_REQUIRED_DIMENSIONS`; `DeliveryPipeline` (recheck → vista previa navegable → decisión del Founder → paquete con archivo directo y texto en línea).
  - Continuidad: `npm run continuity`, `docs/PROJECT_MAP.md`, `START_HERE.md`, detección de colisiones de ADR (mi ADR de reconocimiento del hogar pasó a **ADR-011** por choque con #39).
  - Normas operativas del Founder cargadas como políticas en `config/founder-reference-library.json` y documentadas en `docs/operating-norms.md`.
- POR CONFIRMAR / NO HECHO:
  - Ningún modelo de voz ni de cara se ha ejecutado; umbrales sin calibrar; licencia de pesos de InsightFace sin verificar.
  - Faltan muestras reales de Jean y Kendra (inscripción en el equipo anfitrión).
  - Retención por segundo de reels vía API de Meta: no verificado y no implementado (depende de #36).
  - Mecanismo de actualización continua de conocimiento (registro de fuentes + frescura): no implementado.
  - `DeliveryPipeline` sin ruta HTTP ni panel en la PWA; progreso de Janus School en JSON local (migrar a SQLite); sin UI de cámara/inscripción (requiere autorización de Jean para tocar lo visual).
  - Revisores ortográficos heurísticos sin conexión; falta un corrector real como adaptador.
  - Edad de Kendra sin confirmar; aprobación de Blueprint pendiente para las herramientas `seneca`, `marcus-aurelius` y `janus-school` en instalaciones existentes.
- NO DUPLICAR: clonación de voz/cara (#39), panel y reels (#36), confianza de ejecución (#35/#13), verificación de voz 1:1 (`candidate/voice-identity-module`).
- Prompt de relevo para ChatGPT/Codex: `docs/handoffs/2026-10-21-chatgpt-codex-prompt.md`.

## Handoff 2026-10-23 (Claude): decisiones del Founder + edad de la niña en Janus School

- DECISIÓN DEL FOUNDER (2026-10-23, en chat): aprueba las herramientas `seneca`, `marcus-aurelius` y `janus-school`. Pendiente solo el gesto técnico en la app (panel «Aprobaciones» → «Permitir herramientas nuevas» → «Confirmar»), que exige su sesión autenticada y no puede hacerlo un agente.
- DECISIÓN DEL FOUNDER: edad de la niña comunicada; cae en el tramo 8–10. La fecha de nacimiento es dato personal de una menor y el repositorio es público: no se versiona. Se configura solo en local con `JANUS_SCHOOL_KID_BIRTHDATE` (AAAA-MM-DD, en `.env.local`).
- HECHO VERIFICADO: `ageOnDate` en el módulo `janus-school` (la edad se calcula al momento y avanza sola cada cumpleaños; fechas futuras o mal formadas se ignoran); el adaptador la usa para las sesiones de la niña cuando la petición no trae edad; una edad explícita siempre manda; la fecha nunca aparece en las salidas. 581 pruebas (580 ok, 1 omitida por la capa privada), `tsc` limpio, `runtime-smoke` ok. Fixtures con fechas ficticias.
- FUSIÓN (autorizada por el Founder el 2026-10-23: «elige la mejor alternativa»): la pila #37 → #38 → #40 → #45 → #46 → #47 → #48 → #49 entró en `main` con merge commits por PR, en ese orden. `main` = `d3e6bc6`. Tras cada paso: typecheck, suite completa y `runtime-smoke` en verde (282 → 313 → 332 → 351 → 407 → 573 → 578 → 580 pruebas, 0 fallos; 1 omitida: el escaneo de privacidad necesita la capa privada). El árbol final es idéntico al de la punta de la pila. Copia de seguridad previa: rama `backup/main-before-20261023-merge` (`f713b74`). Para volver atrás: restaurar `main` a esa rama.
- Las PR #38–#49 se cerraron con comentario (no se pudieron reasignar a `main` porque ya no quedaban commits nuevos); #37 quedó marcada como fusionada. Las ramas se conservan.
- Quedan abiertas fuera de la pila (sobre `main` antiguo; pueden requerir actualizar contra el nuevo `main` antes de fusionar): #13, #35, #36, #39, #41, #42, #43, #44.
- Historial público: `main` incluye el commit `2881129` (identificador de un enlace de compartir de Facebook, público por diseño; el fixture se sustituyó en `fdd9785`). Reescribir la historia sigue siendo decisión de Jean; recomendación vigente: dejarlo.
- POR CONFIRMAR: que Jean ponga `JANUS_SCHOOL_KID_BIRTHDATE` en el equipo anfitrión y toque «Confirmar» en «Aprobaciones» para las herramientas nuevas.

## PRÓXIMO

Handoff 2026-10-13 (Claude, sesión Cowork): PR #28 apilada sobre #27 (custodia del HEAD + smoke hermético), CI GitHub `success`. Siguiente acción ejecutable: (1) Founder confirma la release ChatBox vigente y se refresca su manifiesto; (2) implementar el probe automático de acknowledgement (2d); (3) verificar/crear manifiestos de Group e IBA.

Cerrar consumidores + punteros de release productivos:

**Janus profile -> resolved surface bundle -> verified release manifest -> verified repository publish -> product loader -> runtime health reports bundleChecksum -> Janus verifies acknowledgement -> applied.**

No considerar una landing actualizada solo porque el bundle llegó al repositorio. El estado live exige evidencia del runtime consumidor. Después de cerrar los tres consumidores, continuar Asset Store + usage graph + Model Router multi-model.

## Regla de continuidad

Este documento representa el VIGENTE de esta rama. Git y la cronología local preservan el HISTÓRICO. Antes de ejecutar trabajo nuevo, Janus sincroniza código/pruebas + cronología + Error Ledger + Blueprints + outcomes + estado vigente. Si existe contradicción, PRESENTE gobierna ejecución y PASADO se conserva para aprendizaje y previsión.


## Handoff 2026-11-04 — Continuidad verificada, apps y cambios por voz

Fecha de comprobación: 4-nov-2026, 20:09 Europe/Amsterdam.
Estado: TRASPASO DOCUMENTAL SOBRE LA LÍNEA INTEGRADA; sin cambio funcional ni despliegue por esta intervención.

### Punto de reanudación y cronología verificados

- Repositorio único: `jeanechandia-png/janus-core`. `main@9b38f41fd284e5923102d0faa783c81c4eac532e` conserva la base del 23-oct; no representa por sí sola los avances posteriores.
- PR #57: `claude/elevenlabs-voice-provider@5e91d376f96da26aa753f1941e4db8f01efe400f`: voz, conocimiento, adjuntos y dashboard infantil.
- PR #58: `chatgpt/janus-evolution-premortem-postmortem-20261104@6ce02736c4a390041b5c4365e37bda35624bae24`, sobre #57: evolución y premortem/postmortem.
- PR #59: `chatgpt/janus-integrated-review-20261104@0c42f1b90612818e45947ec04b4f1b6299b4a2a3`, sobre #58: integración de dashboards A/B y subárbol del trabajo de #56. **Esta es la línea integrada comprobada para este traspaso**, no una promoción a producción ni una orden para sustituir otras ramas sin comparar.
- Leer primero `START_HERE.md`, este último handoff y `docs/handoffs/2026-11-04-integracion-dashboards-evolution.md`; después `docs/handoffs/2026-11-04-voz-conocimiento-adjuntos-kendra.md`, `docs/business-knowledge.md`, `docs/voice-elevenlabs-provider.md` y `docs/ios-founder-faceid-bridge.md`.
- Antes de editar, refrescar HEAD remoto de #57/#58/#59 y comparar cambios concurrentes. Mantener esta secuencia y los cambios posteriores; no restaurar una base antigua ni reemplazar archivos completos desde otra rama.

### Última instrucción del Founder en esta sesión

El producto está en la fase final de dejar funcionales las dashboards con sus características y accesos correspondientes **tipo app**: dashboard del Founder y dashboard de Kendra, con permisos separados. Esto expresa la meta y el estado comunicado por el propietario; no sustituye una prueba de instalación y funcionamiento en sus dispositivos.

El Founder debe poder identificarse y dar instrucciones por voz a JANUS para que ejecute los cambios solicitados desde el producto, **sin que el Founder edite código**. Registrar el alcance concreto de cada tipo de cambio y su herramienta ejecutora; no reducir esta meta a conversación o a texto dictado. Los cambios de voz/configuración solicitados deben evaluarse dentro de este mismo recorrido. Para cambios que exigen aprobación, JANUS presenta qué entendió y obtiene la confirmación correspondiente.

Sobre clonación: el Founder declara que **ya existe una clonación rápida en ElevenLabs**; lo pendiente es perfeccionarla. Mantener separados: calidad del clon, uso E2E desde JANUS y autonomía del motor. Reutilizar el adaptador y `voice-independence` existentes; el clon propio parte de grabaciones originales autorizadas. No reiniciar el desarrollo ni confundir clonación con conexión.

### Evidencia y brechas de cierre

- Código revisado en #59: rutas `/dashboard/a`, `/dashboard/b` y `/kendra`; manifiestos PWA general e infantil presentes. **Instalación y accesos físicos por perfil: NO VERIFICADOS en esta intervención.**
- `business-knowledge` ya ofrece propuesta, lectura de confirmación, aplicación privilegiada, historial y publicación opcional. El destino de publicación, alta de herramientas y disponibilidad del puente de Face ID siguen sujetos a activación/verificación según sus guías. No presentar «aplicado localmente» como «publicado y cargado por los consumidores».
- `apps/runtime/server.ts` declara en `/health`: `voicePrivilegedActions: blocked-until-authenticated-voice-transport`. La creación de runs de `VoiceSessionRegistry` pasa autoridad indefinida a `startRun`. **Brecha específica a revisar y cerrar:** vincular la petición de voz a la sesión autorizada y a la prueba requerida para la acción, o verificar una ruta equivalente ya existente. No desactivar el control de autoridad para que una orden pase.
- `docs/ios-founder-faceid-bridge.md` distingue código implementado de aceptación en dispositivo físico pendiente. Una voz parecida al Founder o la identificación doméstica no equivalen a sesión administrativa.
- La herramienta actual de conocimiento admite tipos concretos de cambio. **No está acreditado que pueda modificar cualquier función, interfaz o voz por una petición genérica.** Inventariar los cambios soportados y ampliar las herramientas existentes cuando falte una capacidad, conservando trazabilidad.
- Consulta de checks del SHA base: `test` completado con `success`; `dashboard` figuraba `in_progress`. Son estados puntuales de esa consulta, no certificación final ni prueba física.
- `npm run continuity` se ejecutó en el árbol local preexistente: confirmó `main@9b38f41`, cambios sin guardar y handoff local del 2-nov; no tenía `gh` disponible para dibujar PR. Se contrastó después con los datos remotos y los handoffs de #59. No se cambió la rama ni se sobrescribió el trabajo local pendiente.
- El control de servicio del 2-nov permanece documentado como delta local no publicado en ese traspaso. **Su integración en #59 no está acreditada aquí**; comparar e incorporar solo lo que falte, sin reponer el servidor/dashboard antiguos.

### Siguiente acción y prueba de aceptación

1. Continuar sobre el HEAD vigente de la línea integrada, después de comprobar cambios concurrentes y el estado de CI.
2. Cerrar el recorrido: acceso tipo app → sesión Founder e identificación requerida → voz → interpretación visible → confirmación cuando corresponda → herramienta autorizada → persistencia → respuesta y efecto observable en el mismo producto.
3. Probar un cambio representativo realmente soportado y otro de configuración/voz solicitado; declarar los tipos todavía no soportados. Verificar persistencia tras reinicio y rechazo sin sesión, con sesión caducada, replay y perfil infantil.
4. Verificar por separado la instalación/acceso de Founder y Kendra en sus dispositivos, las funciones del dashboard y el aislamiento de permisos. Conservar A/B, avatares, criaturas, adjuntos, conocimiento, evolución e historial ya existentes.
5. Registrar archivos y delta exactos, SHA final, pruebas ejecutadas/no ejecutadas, evidencia, bloqueos y siguiente paso **en este mismo `docs/STATE.md`**, enlazando el handoff específico. El siguiente agente repite la lectura cronológica y la comprobación de HEAD.
6. No declarar lista la app, el cambio por voz ni el clon perfeccionado solo por pruebas simuladas, un botón o un commit. Mantener las restricciones vigentes de producción y gasto; esta actualización no publica ni activa servicios.

**Cambio de esta intervención:** solo se añade este handoff al archivo vigente de #59, preservando su contenido previo. No se repitió la suite funcional porque no se modificó código; las pruebas históricas de otros agentes siguen atribuidas a sus respectivos handoffs.

## Handoff 2026-11-04 — Código: voz autenticada, propuestas aprobables y apps

- Continuación de PR #59 desde `2f6ddb4` en `chatgpt/janus-integrated-review-20261104`, mismo repositorio. Este handoff es posterior al traspaso documental anterior: **ahora sí hay cambios de código**.
- Implementado: sesión Founder en dictado/controles, tickets PCM de un uso y revocación, autoridad completa de acciones compiladas, revisión y aplicación de la propuesta exacta con prueba biométrica, persistencia/historial existente, acceso instalable del Founder al dashboard, Kendra en su propia ruta, identificación/retorno A/B y puente Swift web/nativo.
- Verificado: TypeScript; 653 pruebas (652 pasan, 1 omisión privada); 10/10 contratos de dashboards; build A/B y variantes Core; runtime smoke; sintaxis y diff. La prueba nueva recorre HTTP → propuesta → bloqueo sin prueba → firma de fixture → aplicación → SQLite → reinicio, con rechazo de token infantil y replay.
- **Pendiente real:** instalación en tablet/host HTTPS; compilación e instalación del host iOS y Face ID físico; micrófono/voz real; instalación y pruebas en dispositivos. Chromium local no ejecutado por descarga de binario truncada. No confundir estas pruebas con aceptación física ni con producción.
- No hay ejecutor universal de cualquier cambio por voz: se conectaron las acciones de conocimiento soportadas. Voz/configuración arbitrarias y cambios de código siguen requiriendo herramientas concretas. PR #60 sigue como rama hermana no integrada; contrastar su estado de clon con la evidencia privada.
- Relevo y pasos exactos: `docs/handoffs/2026-11-04-authenticated-voice-apps.md`. El siguiente agente refresca HEAD, lee este último handoff y continúa aquí; no restaura `main` ni copia servidores completos desde otra base.

## Handoff 2026-11-07 — JANUS CORE: bloqueo de previews sustitutos y continuidad de una única interfaz

**Repositorio autorizado:** `jeanechandia-png/janus-core`, rama central `main`. No se creó ningún repositorio, rama, sitio, panel, tema o copia. Cambios únicamente en núcleo, pruebas y políticas existentes.

### HECHO EN CÓDIGO
- `packages/core/src/delivery-pipeline.ts`: `checkPreview` rechaza HTML que incluya el fallback `#janus-static-preview` o `.janus-static` como interfaz presentable para aprobación. Previene repetir el HTML engañoso visto en Quick Look del iPhone.
- `tests/delivery-pipeline.test.ts`: regresión contra vista estática que incorpora botones y script; exige error `pipeline.preview-invalid` y comprueba que un preview navegable legítimo sigue pasando.
- `config/founder-reference-library.json`: se actualizaron dos políticas **existentes** sin añadir/eliminar registros (17 totales): continuidad/no duplicación y preview navegable real del producto. No se modificaron secretos.
- `docs/operating-norms.md`: se incorpora la regla expresa de producto único y se separa prueba de CI de aceptación real en Safari.

### APROBADO / NO VERIFICADO / PROHIBIDO
- Aprobado por instrucción del Founder: mantener un único producto, no crear variantes ni añadir componentes sin autorización, conservar Nexo/Kendra, paneles y micrófono.
- **NO VERIFICADO**: commit de UI que representa íntegramente la última interfaz aprobada; no se publican builds, vistas visuales, versiones PWA ni GLB finales. `main` contiene el núcleo real pero los componentes visuales de desarrollo siguen en PR sin fusionar. No concluir que una PR es la pantalla oficial.
- **PROHIBIDO**: reenviar HTML offline con `janus-static-preview` como preview funcional; utilizar demos/landings, temas o prototipos como reemplazos del producto; fusionar ramas divergentes sin autorización y revisión; autoaprobar el arte.

### PRÓXIMO AGENTE — ORDEN OBLIGATORIO
1. Leer este handoff, `START_HERE.md`, `docs/PROJECT_MAP.md` y `docs/operating-norms.md`; recuperar historial de aprobaciones y diferencias entre `main` y PR visuales sin atribuir aprobación por nombre de rama.
2. Comprobar el HEAD exacto y el resultado **actual** de Janus Core CI, con especial atención a la prueba `JANUS file viewer fallback is never a valid approved dashboard preview`. No dar por aprobada la vista a partir de tests del núcleo.
3. Identificar y verificar la versión visual aprobada del Founder antes de tocar `apps/pwa` o integrar GLB. Una vez confirmada, ejecutar QA Safari/iPhone y entregar preview navegable real ANTES de pedir autorización de publicación.

**Seguridad**: GitHub público; no guardar datos personales o de menor, credenciales, biometría o muestras de voz. No se modificó producción.


### Auditoría cronológica de identidad visual — 2026-11-07 (continuación)

**HECHO VERIFICADO:**
1. Fuente única del código: `jeanechandia-png/janus-core` (main observado: `174e5f06b684948f3baae530113a8670ad89398d`; Core CI #42366117458 = success). No inferir que el UI visual está en `main`.
2. Decisiones Founder de 2026-11-05 en PR #65: el icono dorado de acceso tipo app NO es un botón de idioma; los dos medallones ES/NL pequeños pertenecen a ambas cabeceras. No rediseñar ni añadir navegación. Las criaturas aprobadas sustituyen a las de Claude rechazadas; el primer robot permanece como tercera opción histórica.
3. PR #66 (HEAD `8621b3d03bb1e02a8e5809058cd13ef09c4f975d`) integra medallones originales en cabeceras PWA/escenas existentes, sin overlay fijo. CI #42135902904 = success; NO prueba aceptación en iPhone físico.
4. PR #80 declara expresamente «NO ES LA DASHBOARD APROBADA. NO FUSIONAR COMO INTERFAZ». Sus piezas técnicas pueden revisarse, pero su UI/prototipo nunca debe reemplazar la oficial.
5. PR #81 (HEAD `127eabc5782a3a46fff6e2f1d0c3bea7544205f4`) deriva de #66: integra slots PWA originales Nexo 02 y criaturas sobre la app existente con referencias JPEG exactas, importación SHA-256 y escenas WebGL/glTF si se instalan modelos. Core CI #42307795406 = success. PR sigue abierta, NO fusionada, NO desplegada, NO equivalente a aprobación visual.
6. Referencias de autor originales ya inventariadas en `docs/APPROVED_CHARACTERS_PWA_2026-11-06.md` de PR #81; no duplicarlas, redibujarlas ni subirlas a este repositorio público. Estado GLB cinematográfico: no se ha verificado el inventario final.
7. Documento Drive «34_JANUS_AUREUS_DESIGN_SYSTEM» (septiembre de 2026) es una especificación PRE-CONTRACT, no prueba de la última interfaz aprobada en noviembre.
8. El preview HTML entregado en una sesión anterior mostraba en iPhone `#janus-static-preview`; el Founder lo rechazó. NO reutilizar ni ofrecer capturas de ese fallback o screenshots de PR #80 como aprobación. El filtro de `DeliveryPipeline.checkPreview` en main lo rechaza.
9. PR #66 vs main está **divergida** (59 commits delante/8 detrás); PR #81 es hija directa de #66 (4 commits delante/0 detrás). Cualquier reconciliación necesita comparación por archivo, sin sobrescribir revisiones más nuevas de main.

**VERIFICACIÓN / BLOQUEADO:** Existen decisiones explícitas sobre iconos, medallones y personajes, pero **NO** hay evidencia suficiente para designar un commit de dashboard entero como «la última interfaz visual aprobada». No declarar PR #81, A/B ni una PWA no auditada como versión aprobada. Ningún preview navegable real de esa versión se ha validado en Safari físico. Hasta resolver la identidad visual, **prohibidos** merge/despliegue/rediseño y activación de GLB finales por inferencia.

**PRÓXIMO:** contrastar la interfaz existente con la última aceptación visual del Founder (historial + activos originales y sus hashes), en una sola ruta oficial; ejecutar QA de interacción con dispositivo real, y solo entonces presentar el preview del MISMO producto para decisión. No crear otro repositorio, rama, proyecto, mockup o tema.
