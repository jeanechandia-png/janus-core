# JANUS Avatar Catalog · criaturas de Kendra

Una sola lista con las cuatro criaturas y su contrato: **Lumi, Bombo, Musgo y Nimbo**. Son de la aplicación de Kendra y no se cargan en la dashboard del Founder.

> **Orden del Founder, 26-12-2026.** La cabeza dorada (`lego/janus-activity`) es la única figura aprobada de Janus. El robot plateado, el robot azul de cuerpo entero, la cabeza azul y sus variantes se eliminaron del código, de la biblioteca y de las pantallas. No se deben volver a crear ni a ofrecer.

- `janus-creatures-3d`: las cuatro criaturas; no se duplica su diseño.
- `janus-creature-slot`: un GLB por criatura, guardado solo en el dispositivo, con informe del contrato.
- `janus-stage-3d`: el escenario del juego (`src/companero.js`). Se ensambla aparte con `node build.cjs --kendra`.

## Contrato

Cada renderer entrega `{ root, update(t, dt, { pose, mood, talk, listening, walk }), setLook(look) }`. Los nombres son **presentación, no autenticación**.
