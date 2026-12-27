# Asistente personalizado · Janus como modelo base

Un cliente nuevo es un archivo de configuración. No se copia el proyecto ni se empieza de cero.

## Montarlo
1. Leer en la biblioteca `LEER_ANTES_DE_DISENAR__ERRORES_Y_DISENOS_RECHAZADOS.md`.
2. Copiar `ejemplo.json` fuera del repositorio y rellenarlo.
3. En `prototypes/dashboard`: `node build.cjs --asistente cliente.json`. Sale `dist/Asistente-<id>.html`.
4. Pasar `node tests/asistente.cjs` y abrir el resultado en teléfono, tablet y computador.
5. Instalar el Core del cliente y poner sus claves en ☰ → Conexiones.
6. Enseñar la imagen al titular antes de entregar nada.

## Configuración
| Campo | Qué es |
|---|---|
| `id` | Nombre corto en minúsculas; da nombre al archivo |
| `asistente` | Cómo se llama el asistente; cambia el rótulo, los textos y las órdenes de voz |
| `titular` | Cómo llama a su dueño |
| `empresa` | Nombre comercial |
| `piel` | `a` oscura (negro y oro) · `b` clara (blanco y azul, sin dorado) |
| `logo` | Imagen de la medalla. Sin ella sale la de Janus: ponerla antes de entregar |
| `pestanas` | Pestañas contratadas; las demás no aparecen |
| `proyectos` | Proyectos del cliente: `id`, `n` nombre, `s` tipo, `e` símbolo, `next` siguiente paso |

Claves, agentes de voz y correos no van aquí: la compilación se detiene si los encuentra.

## Piezas que lleva
| Pieza | Para qué |
|---|---|
| `janus-pantalla` | Portada de teléfono, tablet y computador; una sola vista con «Más»; toques y teclado |
| `janus-activity` | Cabeza dorada que siente, habla y gira; medalla giratoria |
| `janus-gold` | Botones 3D de esmalte, iconos en alta definición y rótulos |
| `janus-offline` | Seguir sin internet y enviar al volver |
| `janus-attach` | Fotos, archivos y códigos QR |
| `janus-interpreter` | Intérprete de dos botones |
| `janus-model-gateway` | Cambiar de modelo de IA sin tocar el producto |
| `janus-tareas` | Tareas y recordatorios |

La voz clonada se anexa por `docs/voice-elevenlabs-provider.md`. Esta pieza no crea ni clona voces.

## Qué no viaja al cliente
Nombre, proyectos, enlaces y apuntes internos del titular de Janus, ni la app infantil de Kendra. `tests/asistente.cjs` lo comprueba.
