# Control de la casa en JANUS

## Qué controla
| Equipo | Vía | Qué permite |
|---|---|---|
| Luces, enchufes, ventilador, calefacción de LSC Smart Connect | Nube Tuya (una clave de tuya.ai, o un proyecto con OpenAPI firmada) | Encender, apagar, brillo, temperatura, escenas y estado real |
| Cámaras LSC | Nube Tuya | Vídeo en directo si el proyecto de Tuya tiene ese servicio; el enlace caduca y no se guarda |
| Televisor Samsung (Tizen) | Red de casa, puerto 8002 | Encender, apagar, volumen, silencio, HDMI, YouTube y Netflix |
| Barra de sonido Samsung | A través del televisor (HDMI ARC/eARC) | Volumen y silencio |
| PlayStation 5 | Entrada HDMI del televisor | Cambiar a la consola. Sony no publica un control para otras apps |
| Altavoces Harman Kardon y JBL | Bluetooth | Suenan con lo que reproduzca la tablet si están emparejados. Falta el modelo exacto para saber si admiten algo más |
| Potensic Atom 2 | — | No se encontró un control público para otras apps (consulta del 23-12-2026). JANUS no lo pilota |

## Alta (una sola vez)
1. Tener los aparatos en la app Smart Life o Tuya Smart. En `tuya.ai`: entrar con esa cuenta → «Get started» → «API key management» → crear una clave (empieza por `sk-`). Pasos tomados de documentación de la comunidad; que LSC Smart Connect sirva con la misma cuenta está sin verificar.
2. En JANUS: ☰ → «Conexiones» → «Casa», y pegar esa única clave. JANUS la comprueba, lista los aparatos y se reinicia solo.
3. En la misma ventana, «Tele Samsung» → «Buscar la tele», con ella encendida, y elegir «Permitir» con el mando.

Quien ya tenga un proyecto en `platform.tuya.com` puede usarlo: Access ID en el segundo campo y Access Secret en el primero.

## Cómo se le habla
«Apaga la luz del salón», «pon la calefacción a 21», «¿está encendida la luz de la terraza?», «buenas noches». Si hay varias luces y solo una está encendida, «apaga la luz» es esa; si no, pregunta cuál y vale contestar «la del salón» o «todas». «Vuelve a encenderla» se refiere a lo último, hasta diez minutos después (`packages/modules/home-scenes/src/talk.ts`).

Alternativa sin pantalla, con el mismo código: `node scripts/tablet/connect-home.mjs` en Termux.

Las claves quedan en `janus.env` y el inventario en `home-devices.local.json`, ambos privados del aparato (0600) y fuera de Git. En ese inventario se pueden cambiar nombre, habitación y etiquetas (`ambiente`, `noche`, `despertar`, `navidad`); repetir el alta los conserva.

## Reglas
- Solo la sesión del Founder manda; otra voz reconocida no abre nada.
- «Hecho» solo cuando el aparato confirma su estado; si no, JANUS dice que la orden se envió o que está sin conexión.
- Un enchufe sin etiqueta nunca entra en una escena: puede alimentar una nevera o el módem.
- La temperatura se limita entre 5 y 28 °C.
- La conexión con el televisor solo admite direcciones privadas de la red de casa.

## Fuentes
Firma: conector oficial `@tuya/tuya-connector-nodejs` 2.1.2. Rutas y centros de datos: `jasonacox/tinytuya`. Televisor: `xchwarze/samsung-tv-ws-api`.

## Órdenes con hora

- «Todas las noches a las 11 apaga las luces» · «de lunes a viernes a las 7 enciende la luz de la cocina» · «apaga la tele en 20 minutos» · «todas las mañanas a las 8 dime el tiempo».
- «¿Qué tienes programado?» enseña la lista y cómo quedó la última vez. «Quita la orden programada de la cocina» la quita.
- Janus tiene que estar en marcha a esa hora. Si llega más de 15 minutos tarde, no la cumple y lo dice.
- Piezas: `packages/modules/scheduled-orders` (entiende y decide cuándo) y `apps/runtime/scheduled-orders-runtime.ts` (guarda cifrado, cumple y avisa). Para enseñarle otro asunto se añade una pieza a `scheduledRunners` en `server.ts`; nada que envíe, pague, borre o publique.
