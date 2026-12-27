# Qué debe hacer JANUS, qué hace y qué falta (26-dic-2026)

Orden del Founder: revisar todas las instrucciones, decir qué características debe tener, cuáles cumple, cuáles no, por qué, y qué falta.

**Cómo se comprobó.** Se dieron 60 órdenes normales, una a una, al Core real con una sesión real y sin nada conectado, como una tablet recién instalada. «Comprobado» = la respuesta salió del programa. «Simulado» = el servicio externo era de prueba. «Sin comprobar» = no se ha visto en el aparato real.
**Fuentes leídas.** `config/instruction-audit.json` (30 grupos), `INSTRUCCIONES.md`, `docs/`, y en Drive «LEER PRIMERO», «04 Knowledge Transfer», «CFO / Growth Scout» y el plan maestro del 18-dic. «00_JANUS_STATE» solo se consultó en parte. De las 538 definiciones históricas, 536 siguen sin correspondencia individual con el código.

## Lo que falló en la primera pasada

De las primeras 51 órdenes, 26 acababan en «Eso no te lo puedo hacer ahora mismo». Tras el arreglo quedan 4: redactar un correo, crear un documento, traducir y un chiste. Esas las contesta la conversación: con la clave de voces ya puesta también responde por escrito (comprobado con servicio simulado), o con «Conversación libre». Noticias y cambio de moneda tienen ya fuente propia. Las demás no la necesitaban. Corregidas: resumen del día, en qué estamos, proyectos, pendientes, pagos del mes, gastos, resumen de correos, planes del fin de semana, cuentas, «despiértame», volumen y «gracias». Llamadas, WhatsApp, música, persianas y timbre ahora dicen con claridad que no se puede y qué sí.

## Matriz

| Debe | Hoy | Falta | Quién |
|---|---|---|---|
| Contestar siempre, hablando o escribiendo | Comprobado en Chromium: contesta en 10 s como máximo o dice por qué no | Oírlo en la tablet | Founder |
| Voz de Melanie y voz de Jean, y cambiarlas hablando | Comprobado con voz simulada | Oírlo en la tablet | Founder |
| Saludar, escuchar y reconocer al dueño al abrir | Saludo y escucha comprobados. La cara pide aprenderla una vez | ☰ → «Reconocer mi cara» | Founder |
| Resumen del día, proyectos, pendientes | Comprobado | — | — |
| Agenda, recordatorios, temporizador, alarma | Comprobado | Google/iPhone: conectar en ☰ → Conexiones | Founder |
| Correos y seguimiento de prioritarios | Comprobado con buzón simulado | Contraseña de aplicación de cada buzón | Founder |
| Clima, lluvia y aviso de viento | Comprobado con datos de prueba | Abrir Clima una vez y dar la ubicación | Founder |
| Luces, calefacción, ventilador, cámaras | Órdenes, horarios y estado comprobados con aparatos simulados | Clave de Tuya. **No está verificado** que LSC Smart Connect la acepte | Founder |
| Tele, barra y PS5 | Simulado | Encender la tele y aceptar a JANUS; la PS5 no permite apagarse desde fuera | Founder |
| Traducir, redactar, preguntar cualquier cosa | Lo contesta la conversación, hablada o escrita (simulado) | Oírlo en la tablet | Founder |
| Noticias y cambio de moneda, con fuente citada | Probado con respuestas de ejemplo | Verlo con Internet real | Desarrollo |
| Buscar ofertas | En su página del iPhone, con búsqueda real. En la tablet abre las tiendas con la búsqueda hecha y lee los correos de ofertas | En la tablet, precios dentro de JANUS: «Conversación libre» | Founder |
| Pagos, gastos e ingresos | Comprobado: se apuntan, se consultan y se anulan | Fechas de cada suscripción | Founder |
| Delegar órdenes con hora | Comprobado: casa, tiempo, correo y resumen | — | — |
| Delegar trabajo de código a Claude | Simulado; pide visto bueno | Conectar la rutina de Claude Code | Founder |
| Cambiar textos de sus webs | Comprobado con servicios simulados: aprobar, publicar, deshacer | Claves de GitHub y Hostinger | Founder |
| Publicar en redes | Deja el borrador | Permiso de Meta | Founder |
| Trabajar sin Internet | Comprobado: agenda, cuentas, tareas, casa por red local y voz propia | Preparar el motor de voz en la tablet, una vez | Founder |
| Crear voces propias y clonar la suya | Comprobado con el motor real: crear, usar y hablar sin Internet. Clonar, con motor simulado | Elegir una voz; para clonar, llave gratuita y su grabación original | Founder |
| Llamar por teléfono, WhatsApp | No existe | Proveedor y coste | Decisión del Founder |
| Música en la tablet | No existe | Elegir servicio | Decisión del Founder |
| Salud y sensores | No existe | Requisitos y consentimiento | Pendiente |

## Por qué parecía no hacer nada

1. No entendía preguntas normales aunque tuviera la respuesta (corregido).
2. Casi todo lo personal depende de conexiones que solo el dueño puede autorizar, y JANUS no lo decía. Ahora el resumen termina diciendo qué falta conectar.
3. Si el servicio de voz se quedaba mudo, callaba (corregido).

## Coherencia

| Fallo visto en el teléfono | Estado |
|---|---|
| El teléfono era otro producto, no la tablet | Corregido: una sola interfaz en teléfono, tablet y computador |
| Criaturas y robot en la dashboard del Founder | Fuera; las criaturas viven solo en la de Kendra |
| Tres figuras distintas de Janus | Una: la cabeza dorada |
| Dos voces sin elegir a la vista | Melanie y Jean, visibles y conmutables |
| Datos de ejemplo mezclados con reales | Fuera; si falta un dato, se dice |
