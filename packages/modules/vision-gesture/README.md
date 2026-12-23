# vision-gesture — JANUS LEGO

## Alcance del 13-12-2026
Pieza reutilizable, sin dependencias propias ni acceso a cámara, red, sistema operativo o identidad. Recibe observaciones normalizadas; produce intenciones no autorizantes. El controlador no almacena imágenes ni plantillas.

- `src/index.js`: `handObservation`, `createVisionController`; tiempo monotónico, palma mantenida 450 ms, índice, pinza sostenida con histéresis y desplazamiento vertical; puño, pérdida de seguimiento y ausencia detienen el control y liberan el arrastre.
- Adaptador JANUS: `packages/adapters/src/vision-desktop-adapter.js`, lista cerrada de acciones y comprobación de destino local para la identidad.
- Host de prueba: `scripts/janus-vision.mjs`, `sidecars/janus_vision_camera.py`; comunica por stdin/stdout privados, sin servicio expuesto. El motor facial `face-id` existente se reutiliza por la ruta autenticada de Core, nunca se crea otra bóveda.

## Preparación privada del equipo (no ejecutada por este cambio)
1. Revisar versiones, licencias y compatibilidad de MediaPipe, OpenCV y, solo para escritorio, PyAutoGUI. Preparar un entorno Python aislado; aprovisionar localmente el modelo oficial Gesture Recognizer `.task` y verificar su procedencia y SHA-256. No introducir modelos ni fotos privadas en Git. No hay instalación, descarga, contratación ni consumo de API automático. Fuente de API: https://ai.google.dev/edge/mediapipe/solutions/vision/gesture_recognizer/python .
2. Con el monitor de 49 pulgadas como pantalla primaria y cámara accesible, comprobar desde la raíz del producto:
   ```sh
   npm run vision:start -- --help
   npm run vision:start -- --python /ruta/venv/bin/python --model /ruta/gesture_recognizer.task
   ```
   Este modo observa en memoria, no mueve el cursor. Dar permiso de cámara local; Ctrl+C detiene el proceso.
3. Activar el movimiento y scroll solo después de calibrar:
   ```sh
   npm run vision:start -- --python /ruta/venv/bin/python --model /ruta/gesture_recognizer.task --desktop
   ```
   `--click` habilita también la pinza para clic/arrastre; requiere `--desktop`. macOS puede exigir permiso de Accesibilidad. No activar si el equipo está compartido o si hay operaciones sensibles en pantalla. El controlador no identifica al autor de un gesto. Una vez detectada ausencia, el control nativo se inhabilita hasta un reinicio explícito. En caso de error usar Ctrl+C y el mecanismo de emergencia de PyAutoGUI.
4. Opcional: `--zoom` (requiere `--desktop`) habilita zoom de la aplicación activa mediante dos palmas abiertas, tras armar con una palma. Separar/acercar tras mantenerlas 450 ms; el adaptador usa atajos habituales de zoom, que dependen de la aplicación. No equivale a redimensionar ventanas. El puño cancela y el paso a dos manos libera cualquier arrastre.
5. En macOS, añadir `--wake --greet` para solicitar el despertar de pantalla mediante caffeinate y el saludo por voz del sistema. Esto requiere que el host siga ejecutándose: no arranca desde apagado ni garantiza despertar un ordenador suspendido. No desbloquea el sistema.
6. Para saludo personalizado opcional, activar previamente el `face-id` de JANUS, disponer de consentimiento y enrolamiento local vigentes, bóveda existente y sesión Founder válida. Configurar de forma privada `JANUS_VISION_SESSION_TOKEN`, `JANUS_VISION_RUNTIME_ORIGIN` (por defecto http://127.0.0.1:8787, ajustar al Core real) y `JANUS_VISION_GREETING_NAME`. Añadir `--face-id --greet`. El host comprueba primero `/api/auth/session`; solicita una imagen JPEG local por llegada, si solo hay una cara; envía únicamente a `/api/identity/face` en el mismo equipo, sin redirecciones. No registra fotos, credenciales ni datos biométricos. Identidad desconocida, ambigua, sesión caducada o error → saludo genérico. El reconocimiento es de comodidad, nunca de autorización. No usar la identificación en entornos compartidos sin consentimiento.
7. Detener y comprobar que la cámara se libera. Ejecutar `node --test tests/vision-gesture.test.mjs tests/vision-desktop-adapter.test.mjs tests/vision-host-smoke.test.mjs` y las puertas habituales de JANUS. La prueba sintética no prueba el hardware.

## Integración opcional con la voz existente (v0.2.0)
- Activar explícitamente `JANUS_VISION_VOICE_ENABLED=true` en el Core del mismo ordenador. El puente usa la misma autoridad y controlador de voz, no abre otro puerto.
- Iniciar el host con `--desktop --zoom --voice-session ID`. ID es el identificador de la sesión de voz existente del Founder (PWA: clave local `janus.voiceSessionId`); el token privado `JANUS_VISION_SESSION_TOKEN` debe corresponder a esa misma sesión autenticada. Aprovisionamiento manual por ahora; no copiar tokens a Git ni compartirlos. No habilita micrófono por sí solo.
- Con una palma se arma el gesto. Señalar con el índice sin pinza y decir «JANUS, amplía esto» o «JANUS, reduce esto» solicita zoom de la aplicación activa, no de una ventana identificada. «JANUS, detén los gestos» libera el control y bloquea la entrada nativa hasta reinicio manual. El Core comunica «orden en cola», no éxito visual.
- El puente acepta solo conexiones directas loopback, rechaza proxy, requiere Founder, usa huella de sesión/token y TTL. Transmite booleanos, no imágenes ni coordenadas. Las órdenes caducan, se consumen una sola vez y el controlador comprueba nuevamente la señal antes de actuar. No autoriza ninguna operación sensible.
- El adaptador HTTP y PCM comparte el controlador existente. La configuración visual de la sesión y la validación acústica/física están pendientes.

## Host de la tablet (navegador, 14-12-2026)
Segundo host del MISMO motor, sin copiarlo: el Core sirve `src/index.js` en la ruta exacta `/vision-gesture.js` y la PWA (`apps/pwa/vision-tablet.js`) lo importa. Pensado para la Samsung con Termux, donde no aplican el sidecar Python ni macOS.
- Preparación única en la tablet (descarga oficial, sin coste ni claves): automática al tocar el botón con sesión del Founder (`POST /api/vision/prepare`) o manual con `npm run vision:tablet:provision`. Instala `@mediapipe/tasks-vision` 1.4.0 (Apache-2.0, integridad sha512 del registro npm) y el modelo Gesture Recognizer en ruta versionada `float16/1` (SHA-256 fijado) en `~/janus-data/vision-assets`. Rechaza cualquier archivo cuya huella no coincida; `-- --check` verifica sin red. Versiones y huellas: `packages/adapters/src/vision-tablet-assets.ts` (fuente única).
- Uso: dashboard A/B → menú ☰ → «Gestos con la mano». La cámara frontal se abre solo al tocar y se libera al volver a tocar, al ocultar la app, al cerrar la página o ante un error. Palma abierta 450 ms = activar; índice = cursor; pinza sostenida y soltada sobre el mismo control = tocar; palma apartada arriba o abajo = desplazar mientras siga apartada; puño = pausa. Las acciones quedan dentro de la página. Zoom bimanual: no disponible en la tablet (se informa, no se simula). No está en la app de Kendra.
- Privacidad: el reconocedor corre en `apps/pwa/vision-tablet-worker.js`, servido con CSP `connect-src 'self'`. Hecho verificado en Chromium el 14-12-2026: la librería envía métricas a `odml.pa.googleapis.com` y su API no permite desactivarlo; sin la CSP la petición sale, con la CSP no. Ni imágenes ni coordenadas salen del dispositivo ni se guardan. La presencia en la tablet se deduce de una mano visible (sin detector facial ni saludo).
- Pendiente físico: precisión, luz, distancia, batería y temperatura en la Samsung real; rendimiento con `delegate: CPU` (GPU no probada). La prueba de Chromium usó cámara simulada: valida carga, ciclo y liberación, no la detección de una mano real.

- Ajuste con manos reales (23-12-2026): `createHandTracker` (nudillo del índice, zona central de la cámara = toda la pantalla, memoria de 1,5 s) y opciones del motor `pinchHoldMs`, `pinchGraceMs`, `scrollHold`, `scrollZone`. El escritorio conserva sus valores.

## Pendiente antes de aceptar
- Ensayar físicamente precisión, falsos positivos, deriva, latencia, recuperación y permisos. Detector de presencia frontal (Haar de OpenCV): no demuestra ocupación real, identidad o prueba de vida; las distancias son provisionales. El monitor primario es el único objetivo del driver actual; retina/multimonitor no certificados.
- Validación física de zoom bimanual, cambio de espacios y redimensionado de ventanas y ajuste de parámetros desde las dashboards A/B; validación end-to-end del puente voz-gesto y ampliación a otras acciones de Core; autoarranque, reposo y privacidad por ausencia con sensor/criterios fiables; indicador visual del modo en la UI aprobada. No se modifica la UI ni se activa ningún servicio persistente en esta fase.
- Validar el proveedor facial existente con hardware, consentimiento y sesión, y comprobar el saludo acústico. La voz nativa macOS es un fallback, no la voz JANUS certificada.
- No fusionar, instalar ni declarar versión operativa hasta superar CI, filtros y aceptación física. No pagar ni redistribuir pesos sin revisar licencias.

## Reutilización
Importar el controlador como ES module desde `src/index.js`; proporcionar observaciones locales y un adaptador de intenciones con permisos propios. Reutilizable en otras superficies y productos sin duplicar la lógica de gestos. Mantener separación entre comodidad, control y autenticación.
