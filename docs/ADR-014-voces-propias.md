# ADR-014 — Voces propias en el aparato, sin proveedor

**Estado:** implementado y probado con el motor real en un ordenador de desarrollo. Pendiente: la aceptación del Founder en su tablet.
**Fecha:** 2026-12-27 (Europe/Amsterdam).
**Orden Founder (27-dic):** «poder generar nuestras propias voces, poder clonar voces y eliminar totalmente o casi totalmente nuestra dependencia a 11 Labs»; módulo tipo Lego, dentro de JANUS.

## Decisión

1. Módulo LEGO `packages/modules/voice-forge`: crea, ajusta, clona, escucha, pone en uso y borra voces. No depende de JANUS ni de ningún proveedor.
2. Motor: **Pocket TTS** (Kyutai), en su versión oficial ya compilada. Corre en el propio aparato, sin tarjeta gráfica y sin Internet.
3. Una voz propia ocupa uno de los dos puestos que ya existen («Jean» o «Melanie»). Es reversible con «vuelve a la voz de siempre». **La voz de Melanie no cambia sola.**
4. Si la voz propia falla, JANUS lo dice. Nunca pasa a ElevenLabs a escondidas.

## Dos maneras de tener una voz

| | Crear | Clonar |
|---|---|---|
| De dónde nace | De una voz base con licencia libre, transformada | De una grabación original de la persona |
| A quién imita | A nadie | A una persona adulta que lo autoriza |
| Qué hace falta | Preparar el motor (237 MB, una vez) | Además, aceptar las condiciones del autor con una cuenta gratuita de Hugging Face |
| Estado | Comprobado con el motor real | Comprobado con un motor simulado; con el real falta esa llave |

## Por qué este motor

| Motor | Licencia | Idiomas | Necesita | Decisión |
|---|---|---|---|---|
| **Pocket TTS 3.3.0** | Programa MIT; modelo CC BY 4.0 | Español, neerlandés y cinco más | Procesador corriente | **Elegido** |
| VoxCPM2 | Apache-2.0 | 30, con español y neerlandés | Tarjeta gráfica, unos 8 GB | Reserva para un ordenador propio |
| Qwen3-TTS (adaptador ya existente) | Apache-2.0 | Español; sin neerlandés | Tarjeta gráfica en la práctica | Se conserva |

Datos de las fichas oficiales, consultadas el 27-12-2026. Cambiar de motor es escribir otro `VoiceEngine`: las voces guardadas siguen sirviendo, porque se conserva la grabación y no el formato del motor.

**Licencias de las voces de partida.** `vera`: VCTK, CC BY 4.0. `daan`: CML-TTS, CC BY 4.0 (ambas según la [ficha de voces de Kyutai](https://huggingface.co/kyutai/tts-voices)). `lola` y `giovanni`: grabaciones de Common Voice, que Mozilla presenta como de [dominio público](https://blog.mozilla.org/en/mozilla/news/sharing-our-common-voices-mozilla-releases-the-largest-to-date-public-domain-transcribed-voice-dataset/); su texto legal no se pudo leer desde el entorno de trabajo. Descartadas por ser de uso no comercial: `jean` y `cosette`.

## Medidas

Ordenador de desarrollo: 4 núcleos x86, sin tarjeta gráfica. **La tablet no se ha medido**: lo hace ella al preparar el motor y lo enseña en «Voces propias».

| Medida | Resultado |
|---|---|
| Crear una voz | 2,4–2,9 s |
| Primer sonido, motor en marcha | 0,12–0,33 s |
| Primer sonido tras reiniciar JANUS | 0,47 s |
| Velocidad | 4,2–5 s de voz por cada segundo de trabajo |
| Memoria por idioma | 299 MB con dos hilos, 369 MB con cuatro |
| Palabras entendidas por un transcriptor independiente (Whisper small) | 160 de 168; las otras 8 eran formato («84,50») o el nombre «Jean», corregido después |
| Cifras, fechas y códigos dichos por el motor y transcritos | 18 frases difíciles, español y neerlandés: todas las cifras bien |
| Sin Internet | JANUS completo creó, usó y recuperó tras reiniciar una voz propia, sin más red que la del propio aparato |

## Seguridad y privacidad

- Las grabaciones y lo que el motor aprende de ellas se guardan con AES-256-GCM. Sin clave de cifrado no se guarda la voz de nadie.
- El motor escucha solo en `127.0.0.1`, en un puerto que elige y anuncia él mismo, y con una voz neutra. La voz de una persona la recoge en una dirección secreta que contesta únicamente mientras hay una frase en marcha; la copia que deja se borra al momento.
- El motor no recibe ninguna llave de JANUS. En Android corre encerrado en un Debian mínimo que solo ve su carpeta.
- Todos los archivos van fijados por huella. Nada se da por instalado hasta que habla.
- Clonar exige mayoría de edad, permiso y grabación original. La voz de una menor de la casa se rechaza siempre, también si su nombre se pone en la ficha: la de Kendra sigue en espera.
- El audio de ElevenLabs nunca sirve de muestra: su [política de uso](https://elevenlabs.io/use-policy) no permite desarrollar ni entrenar modelos con él, y la dependencia seguiría.
- Una voz no se pone en uso sin haberla escuchado: cuenta cuando su frase de muestra ha terminado de generarse, y vuelve a pedirse si se retoca. Borrarla borra también su grabación, su permiso y lo aprendido de ella, aunque se esté aprendiendo en ese momento.
- De una voz propia no se guarda en disco ninguna frase dicha. Si JANUS se cierra de golpe mientras aprende una voz, la grabación que quedara en claro se borra al arrancar.
- Si cambia la clave de cifrado del aparato, las voces guardadas ya no se abren. JANUS lo dice y no habla con otra en su lugar; se sigue con «vuelve a la voz de siempre», y en la pantalla se puede empezar de nuevo. Para saberlo guarda en claro qué puestos tienen voz propia, sin ningún nombre (`own-voices/en-uso.json`).
- Una voz sintética no identifica ni autoriza a nadie.

## Cómo habla

- Lo escrito se dice con palabras: horas, fechas, importes, tramos, códigos y siglas, en español y neerlandés. En neerlandés el 1 se escribe «één»: con «een» el motor dice el artículo.
- El idioma sale de la frase. Si es tan corta que no se sabe («Prima.»), manda el de la pantalla.
- «Usa la voz Aurora» es una orden de este módulo solo si existe una voz Aurora: la voz de la tele, de un anuncio o de un agente no son cosa suya.
- Un aparato más lento que la voz espera lo justo antes de empezar, para no cortarse a media frase.

## Qué falta para retirar ElevenLabs

Puertas de `evaluateProviderRetirement` (`packages/voice/src/voice-independence.ts`):

| Puerta | Estado |
|---|---|
| Voz local comprobada sin Internet | Hecha en el ordenador de desarrollo; falta en la tablet |
| Conversación esencial sin la clave del proveedor | **Parcial**: con voz propia, el navegador escucha y JANUS contesta frase a frase. Las respuestas de charla libre siguen usando el modelo del agente de ElevenLabs, por escrito |
| Permiso, revocación y aislamiento | Hecha |
| Comparativa registrada | Hecha: este documento |
| Aceptación del Founder | Pendiente |

## Límites conocidos

- Una voz creada sin la parte que clona transforma el sonido: cambia tono, garganta, ritmo, melodía y color, pero conserva el acento de su base.
- La norma europea de IA pide a quien ofrece un sistema que genera audio marcarlo de forma legible por máquina ([art. 50.2, guía de la Comisión](https://digital-strategy.ec.europa.eu/en/faqs/transparency-obligations-under-article-50-ai-act)). Hoy hay aviso en pantalla y en los archivos de las voces creadas; **el sonido en directo no lleva marca**. Antes de usar el módulo en productos para clientes hay que añadirla y confirmarlo con un asesor.
- El motor no se compiló desde su código: se usa el programa oficial, comprobado por huella.
