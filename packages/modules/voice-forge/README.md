# Voces propias

«Crea una voz de mujer cálida que se llame Aurora», «clona mi voz», «usa la voz Aurora», «vuelve a la voz de siempre», «borra la voz Aurora».

| Pieza | Qué hace |
|---|---|
| `forge.ts` | El taller: crear, clonar, ajustar, escuchar, poner en uso y borrar. |
| `shape.ts` | Diseño: cambia tono, tamaño de garganta, ritmo, melodía y color de una voz base libre. Sin modelo y sin red, y según llega el sonido. |
| `consent.ts` | El permiso: solo personas adultas, solo grabaciones originales. |
| `text.ts` | Lo que se lee: abreviaturas, siglas y marcas como suenan, y en qué idioma está la frase. |
| `figures.ts` | Las cifras en palabras: horas, precios, fechas, tramos, códigos y teléfonos, en español y neerlandés. |
| `wav.ts` | Audio: leer, medir la grabación y prepararla. |
| `engine-pocket.ts` | El motor: qué archivos exactos se aceptan (por huella) y cómo se le habla. |
| `intent.ts` | Las órdenes habladas. |

**Dos maneras de tener una voz**

- **Crear.** Nace de una voz base con licencia libre y se transforma. No imita a nadie y no necesita cuentas ni permisos.
- **Clonar.** Imita una grabación original de una persona adulta que lo autoriza. Necesita los pesos del motor que saben imitar: son gratuitos, pero su autor pide aceptar las condiciones con una cuenta.

**Motor.** Pocket TTS, de Kyutai: programa MIT, pesos CC BY 4.0. Habla sin tarjeta gráfica y, una vez instalado, sin Internet. Cambiarlo es escribir otro `VoiceEngine`; las voces guardadas siguen sirviendo porque se conserva la grabación, no el formato del motor.

**Lo que pone el anfitrión.** Cifrado, archivos, proceso del motor, pantallas, visto bueno y cómo suenan sus nombres propios (`names`). En JANUS: `apps/runtime/voice-forge-runtime.ts`, `packages/adapters/src/own-voice-engine.ts` y `scripts/tablet/own-voice-provision.ts`.

**Antes de usarlo en productos para clientes.** La norma europea de IA (art. 50.2) pide marcar el audio sintético de forma legible por máquina. El módulo avisa en pantalla y en los archivos de las voces creadas, pero no marca el sonido en directo: hay que añadirlo. Medidas, licencias y decisiones: `docs/ADR-014-voces-propias.md`.
