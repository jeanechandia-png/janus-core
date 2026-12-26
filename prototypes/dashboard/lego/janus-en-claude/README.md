# janus-en-claude · datos reales dentro de claude.ai (LEGO 1.0.0)

El mismo dashboard, conectado al Gmail, al Google Calendar y al Claude de quien abre la página. Sin claves y sin datos de ejemplo.

| Pieza | Qué hace |
| --- | --- |
| `nucleo.js` | Conexiones, última lectura buena de cada fuente y su hora |
| `correo.js` | Bandeja, prioridades y movimiento de los proyectos |
| `agenda.js` | Todos los calendarios, 35 días |
| `internet.js` | Clima con viento y búsquedas, con la fuente a la vista |
| `ofertas.js` | Lista de deseos buscada en Internet |
| `rutas.js` | Responde a `/api/…` igual que JANUS Core |
| `resumen.js`, `portada.js`, `pestanas.js` | Lo que se ve |
| `sala.js` | La conversación, con herramientas y aprobación |

Se monta con `node build.cjs --claude`; el orden sale de `manifest.json`. Prueba: `node tests/e2e-en-claude.cjs`.
