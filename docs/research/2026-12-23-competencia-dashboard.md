# Estudio de mercado · panel e interacción con Janus (23-dic-2026)

Orden del Founder: no empezar de cero; mirar lo que ya hacen los productos de Europa y Estados Unidos, y adaptar, pulir y mejorar **este** panel.

**Cómo leer este documento.** Los datos de cada producto salen de resúmenes de búsqueda de las páginas enlazadas, no de probar los productos ni de abrir cada página entera: la red de la sesión no lo permitía. Lo marcado «inferencia» es criterio propio. El estudio anterior no se ha encontrado como documento; de él solo queda la referencia en `docs/STATE.md` (24-nov: Google Home, Nest Hub, Echo Show y Home Assistant).

## Qué hacen, qué tenemos y qué se ha hecho

| Patrón del mercado | Quién | Janus antes | Janus ahora |
|---|---|---|---|
| Hablar ocurre dentro del chat, con el texto a la vista | [ChatGPT Voice](https://help.openai.com/en/articles/20001274-chatgpt-voice), [Gemini Live](https://blog.google/innovation-and-ai/products/gemini-app/next-evolution-gemini-app/) | Un micrófono sin explicar | «Hablar con Janus» en portada y Sala: escucha, contesta y vuelve a escuchar |
| Dictar es otro botón; el texto se revisa antes de enviar | [ChatGPT, dictado](https://help.openai.com/en/articles/12168547-voice-dictation-faq) | Mezclado con hablar | «Dictar» separado, con el texto en directo |
| Una figura que muestra si escucha, piensa o habla | [Microsoft Mico](https://windowsforum.com/threads/mico-microsofts-sunny-copilot-avatar-powers-voice-memory-and-collaboration.386240/) (fuente secundaria) | Imagen quieta | Luz que gira y cambia con el estado; robot pequeño mientras escucha |
| Resumen del día al empezar | [ChatGPT Pulse](https://openai.com/index/introducing-chatgpt-pulse/), [Samsung Now Brief](https://www.samsung.com/us/support/answer/ANS10004605/), Gemini Daily Brief | Dato suelto | «Hoy», saludo automático o manual y cuatro preguntas de un toque |
| Lo principal en una pantalla, sin deslizar; pocas tarjetas y botones de 48 px | [Guía de tablet de pared](https://artofstyleframe.com/blog/wall-mounted-tablet-ui-design/), [Material 3](https://m3.material.io/foundations/layout/applying-layout) | Se salía por abajo | La portada se ajusta al alto y ancho reales de la ventana |
| Atajos con estado en la parte de arriba | [Home Assistant](https://www.home-assistant.io/dashboards/views/), [Homey (NL)](https://homey.app/en-us/wiki/build-a-wall-mounted-smart-home-dashboard-from-an-old-tablet/) | Botones anchos | Botones compactos con número de pendientes |
| Prepara y espera el visto bueno antes de actuar | [Mistral Vibe (FR)](https://docs.mistral.ai/vibe), [Alyna (US)](https://tryalyna.com/ai-chief-of-staff) | Ya lo tenía | Se mantiene, a un toque |
| Panel de negocio: ventas, clientes y cobros juntos | [Pipedrive](https://www.hoyvendemas.com/post/domina-los-dashboards-en-pipedrive-guia-completa-para-optimizar-tu-gestion-de-ventas), [Odoo](https://apps.odoo.com/apps/modules/19.0/nf_sale_dashboard) | Repartido | Proyectos, Clientes, Chatbots y Pagos en la barra de abajo |

## Qué nos falta todavía

- Hecho el 24-12: conversación continua, interrumpirle hablando, y abrir pantallas sin cortar la charla. Falta comprobarlo en la tablet real.
- Resumen diario hecho por la IA con correo, agenda y pagos juntos: depende de las conexiones de cada cuenta.
- Uso desde el iPhone fuera de casa: requiere una dirección segura (HTTPS).
- Ingresos reales: no hay ninguna fuente de cobros conectada.

## Dónde Janus ya va por delante (inferencia)

Funciona en la tablet del dueño con su memoria en local, reúne empresa, casa y familia, y usa dos voces propias. No se ha visto esa suma en los productos consultados; no se ha probado cada uno.
