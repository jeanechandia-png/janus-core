# Control de la casa en JANUS

## Qué controla
| Equipo | Vía | Qué permite |
|---|---|---|
| Luces, enchufes, ventilador, calefacción de LSC Smart Connect | Nube Tuya (OpenAPI firmada) | Encender, apagar, brillo, temperatura, escenas y estado real |
| Cámaras LSC | Nube Tuya | Vídeo en directo si el proyecto de Tuya tiene ese servicio; el enlace caduca y no se guarda |
| Televisor Samsung (Tizen) | Red de casa, puerto 8002 | Encender, apagar, volumen, silencio, HDMI, YouTube y Netflix |
| Barra de sonido Samsung | A través del televisor (HDMI ARC/eARC) | Volumen y silencio |
| PlayStation 5 | Entrada HDMI del televisor | Cambiar a la consola. Sony no publica un control para otras apps |
| Altavoces Harman Kardon y JBL | Bluetooth | Suenan con lo que reproduzca la tablet si están emparejados. Falta el modelo exacto para saber si admiten algo más |
| Potensic Atom 2 | — | No se encontró un control público para otras apps (consulta del 23-12-2026). JANUS no lo pilota |

## Alta (una sola vez)
1. En `platform.tuya.com`: crear un proyecto en la nube con centro de datos **Central Europe** y vincular la cuenta de la app con el código QR (Devices → Link App Account). Los aparatos deben estar en la app Smart Life o Tuya Smart; si solo están en LSC Smart Connect y Tuya no la acepta, hay que añadirlos a Smart Life.
2. En JANUS: ☰ → «Conexiones» → «Casa», y pegar el Access ID y el Access Secret. JANUS los comprueba, lista los aparatos y se reinicia solo.
3. En la misma ventana, «Tele Samsung» → «Buscar la tele», con ella encendida, y elegir «Permitir» con el mando.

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
