# Auditoría del panel de JANUS (24-dic-2026)

Orden del Founder: qué es un panel, cómo debe ser uno de empresa y vida personal, qué es el nuestro, y si cada botón cumple lo que promete. Continúa el [estudio de mercado del 23-dic](2026-12-23-competencia-dashboard.md); no lo repite.

**Cómo leerlo.** «Medido» = comprobado en Chromium con el núcleo real y una sesión real, a 1280×740. «Inferencia» = criterio propio. Las fuentes externas se han leído en resúmenes de búsqueda, no página a página. Nada de esto se ha medido en la Samsung real.

## 1. Qué es un panel y para qué sirve

- Muestra lo más importante para lograr un objetivo, en una sola pantalla y de un vistazo (Stephen Few, citado en [UXmatters](https://www.uxmatters.com/mt/archives/2007/04/book-review-information-dashboard-design.php)).
- Hay dos tipos: el operativo, para actuar a tiempo con datos que cambian, y el analítico, para decidir sin prisa ([Nielsen Norman Group](https://www.nngroup.com/articles/dashboards-preattentive/)). El de JANUS es operativo en la portada y analítico dentro de cada pestaña (inferencia).
- Tiene que decir siempre en qué estado está el sistema y responder a cada toque ([NN/g](https://www.nngroup.com/articles/visibility-system-status/)). Si no, la persona repite el toque.
- La pantalla no debe moverse sola: Google considera bueno un desplazamiento de 0,1 o menos y una respuesta al toque de 200 ms o menos ([web.dev](https://web.dev/articles/defining-core-web-vitals-thresholds)).

## 2. Qué debe cumplir uno de empresa y vida personal, y cómo está el nuestro

| Debe (inferencia a partir de lo anterior) | Antes | Ahora |
|---|---|---|
| Datos reales, o decir qué falta | Nueve pestañas con cifras, clientes o citas de ejemplo | Ninguna con JANUS encendido |
| Quedarse quieto | Toda la pantalla se rehacía en cada cambio | 0 elementos movidos o perdidos en seis situaciones |
| Decir su estado | «Failed to fetch», «acceso pendiente» | «JANUS está apagado en esta tablet. Abre la app Termux» |
| Hablar da voz; dictar y escribir dan texto | «Hablar» acababa en texto si fallaba la voz | Conversación en directo con voz (rama de voz, unida aquí) |
| Pedir permiso antes de actuar | El botón «Tu visto bueno» no funcionaba | Consulta la cola real |
| Empresa y familia separadas | Sí | Sí |

## 3. Fallos encontrados

| # | Fallo | Causa | Estado |
|---|---|---|---|
| 1 | La pantalla brinca y se pierden toques | `render()` reconstruía todo el HTML | Corregido (`src/pintar.js`) |
| 2 | «Tu visto bueno» nunca mostraba nada | `approval-chip.js` usaba una función sin importarla y ocultaba el error | Corregido y vigilado |
| 3 | Tras reiniciarse JANUS, no contesta | La sesión anterior dejaba de valer y nadie la renovaba | Corregido: entra solo y reenvía sin duplicar la orden |
| 4 | «Failed to fetch» | Error interno del navegador mostrado tal cual | Corregido |
| 5 | Cifras inventadas junto a datos reales | Los ejemplos de diseño seguían activos | Corregido (`src/verdad.js`) |
| 6 | Tarjetas mal repartidas al entrar | Se medían durante la animación, más pequeñas de lo que son | Corregido |
| 7 | Enlaces tapados en la Sala | Lista fija de octubre en un hueco pequeño | Retirada con JANUS encendido |

**Por qué no se vio antes.** La revisión existente (6618 controles, 0 fallos) comprobaba que cada botón estuviera registrado, no que hiciera algo. La prueba nueva `prototypes/dashboard/tests/efecto.mjs` pulsa cada control y exige un cambio visible.

## 4. ¿Cada botón hace lo que promete?

Medido en Platino, 26 pantallas: 262 controles distintos; 251 con efecto visible. Los otros 11: «Parar» en diez pantallas (solo existe mientras Janus habla; lo cubre `tests/janus-vivo-browser.mjs`) y «Abrir la Sala» (agotó el tiempo con el equipo saturado; repetido aparte, abre 6 de 6 en 0,4–0,6 s). «Efecto visible» no demuestra que un servicio externo funcione.

| Zona | Funciona por sí solo | Necesita que el Founder conecte algo |
|---|---|---|
| Portada | Abrir la Sala, Dictar, Enviar, Adjuntar, Tu visto bueno, idioma, navegación | Voz de Melanie (ElevenLabs), Clima (ubicación) |
| Sala | Proyectos, conversación nueva, saludo | Respuestas abiertas: «Conversación libre» |
| Mi día | Recordatorios | Citas de Google y iPhone |
| Correo y Prioridades | — | Contraseña de app de cada buzón |
| Pagos, Ingresos, Cuentas | Apuntar pagos y asientos, descargar el diario | No hay servicio de cobros conectado |
| Redes | Lista de cuentas, abrir, confirmar | Publicar: conexión con Meta |
| Clientes y Solicitudes | Abrir y navegar | Clave de cada producto |
| Chatbots, Alcance, Contenido | Solo explican qué falta y llevan a la pantalla útil | **No existe todavía la lectura de estos datos** |
| Casa | — | Conectar los aparatos |
| Archivos, Planes, Oraciones, Ofertas (lista), Offline | Sí | Buscar ofertas y planes nuevos: «Conversación libre» |

## 5. Filtros

- **Estructural:** todos los controles medidos llevan a una pantalla que existe. Tres pestañas sin fuente de datos (Chatbots, Alcance, Contenido).
- **Arquitectónico:** el corte 1 y el 2 eran de base, no de apariencia. Una sola versión: esta rama incluye la de voz.
- **Visual:** 22 pestañas, 7 tamaños y 2 apariencias sin huecos ni cortes.
- **Ortográfico:** textos nuevos en español y neerlandés revisados al escribirlos. No se ha hecho una revisión de todos los textos del panel.
- **Coherencia:** hablar, dictar y escribir son tres cosas distintas y así responden.

## 6. Qué falta

1. Probar en la Samsung real: micrófono, eco, voz y velocidad.
2. Saber por qué se paró JANUS a las 13:18 del 24-dic. Inferencia: Android cerró Termux. Medida: batería de Termux «Sin restricciones».
3. Fuente de cobros, y lectura de Chatbots y de Meta.
4. Revisión ortográfica completa ES/NL.
