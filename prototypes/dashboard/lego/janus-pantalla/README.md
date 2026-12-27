# janus-pantalla · una pestaña, una pantalla

Pieza Lego del dashboard de Jean. Versión 1.0.0 (27-12-2026).

- **Portada de la tablet: APROBADA** por Jean el 27-12-2026, igual en oscuro y en claro. Referencia: `docs/aprobados/tableta-oscuro.webp` y `tableta-claro.webp`. La guarda `tests/tableta.cjs`; no cambiarla sin orden suya.
- **Prohibido en la tablet:** franjas de lado a lado, «Rachas» (solo lluvia), cabeza pequeña, chat angosto, fecha y hora finas, la flecha «↗» y las tarjetas en ventana.
- **Teléfono:** aprobado aparte. Lo de `tableta.css` no le afecta.

## Montarla
1. `janus-pantalla.js` y `toque.js` antes de `src/app.js`.
2. `janus-pantalla.css` y después `tableta.css`, las últimas de la hoja.
3. `build.cjs` decide «teléfono» por el aparato (`aparato()`), no por el alto que deja el teclado.

Sin la pieza, el dashboard funciona como antes: así va la app de Kendra.
