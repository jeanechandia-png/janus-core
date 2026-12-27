# Instrucciones de Jean → estado

## Repaso del 27-12-2026 (lo vigente; manda sobre las tablas de octubre)

Se leyeron una a una las órdenes del titular desde el 14-12-2026 y se compararon con el programa funcionando.
Leyenda: ✅ hecho y probado en navegador · 📱 hecho, falta comprobarlo en su aparato · 🔑 hecho, falta conectar una cuenta suya.

### Pantalla
| Orden | Estado | Prueba |
|---|---|---|
| Portada del teléfono aprobada, entera en una pantalla | ✅ | `e2e-en-claude` (telefono), `layout` |
| Portada aprobada de tablet y computador, oscura y clara; la misma en el teléfono tumbado | ✅ | `tableta`, `e2e-en-claude` (tablet, computador, telefono-tumbado) |
| Nada se desplaza de lado ni hacia abajo; «Más» abre otra pantalla | ✅ | `una-vista` |
| Cada pestaña, solo su tema y a pantalla completa | ✅ | `una-pestana`, `pantallas` |
| Botones flotantes 3D, separados, sin letra cortada ni encima de otro | ✅ | `letra-grande`, `action-inventory` |
| «Más»: símbolo al lado del texto y aire entre botones | ✅ | `tableta` |
| Todo botón lleva a su sitio | ✅ | `clicks`, `redes-pagos` |
| Opción A oscura; Opción B blanca y azul, sin dorado | ✅ | `skin`, `contraste` |
| «Aprobar», «Parar» sin rojo, sin «rachas» en la portada de tablet, clima en mañana, tarde y noche | ✅ | `tableta`, `portada` |
| Solo la cabeza dorada, con gestos y giro completo; sin criaturas en el panel de Jean | ✅ | `e2e-avatar`, `tests/tablet-browser-smoke.mjs` |
| Chat ancho, en láminas de cristal, abierto en lo último dicho | ✅ | `chat-scroll`, `tableta` |
| App con el logo aprobado | 📱 | `janus-app` |

### Conversación
| Orden | Estado | Prueba |
|---|---|---|
| Saluda y escucha solo; contesta siempre; sin errores técnicos a la vista | 📱 | `tests/janus-vivo-browser.mjs` |
| Dos micrófonos distintos: «Dictar» escribe, «Hablar» conversa; un toque basta | 📱 | `tests/janus-vivo-browser.mjs`, `tableta` |
| Sigue hablando al cambiar de pantalla | 📱 | `tests/janus-vivo-browser.mjs` |
| Voz de Melanie y voz de Jean, a la vista y cambiables hablando | 📱 | `tests/janus-vivo-browser.mjs` |
| Gestos por cámara y reconocimiento de cara | 📱 | `tests/vision-gesture.test.mjs`, `tests/face-tablet.test.ts` |

### Funciones
| Orden | Estado | Prueba |
|---|---|---|
| Avisos un día antes y dos horas antes; también en el calendario del iPhone | 📱 | `tests/reminder-intent.test.ts`, `tests/calendar-hub.test.ts` |
| Clima con ubicación, viento para la carpa desde 35 km/h y dron | ✅ | `tests/drone-weather.test.ts` |
| Correos con «Traducir al español» | 🔑 | `tests/mail.test.ts`, `tests/mail-translate.test.ts` |
| Redes en su propia pantalla | 🔑 | `redes-pagos`, `tests/social-hub.test.ts` |
| Pagos y suscripciones | ✅ | `redes-pagos` |
| Luces, calefacción, cámaras y tele por voz | 🔑 | `tests/home-control.test.ts`, `tests/home-control-runtime.test.ts` |
| Ver el ecosistema, pedir cambios y publicarlos con su visto bueno | 🔑 | `tests/ecosystem-runtime.test.ts`, `tests/delivery-pipeline.test.ts` |
| «Actualízate» y actualización sola desde `main` | 📱 | `apps/runtime/self-update.ts` |
| Funciona sin internet | ✅ | `sin-red` |

### Arquitectura
| Orden | Estado | Prueba |
|---|---|---|
| Modular tipo Lego y guardado en la biblioteca | ✅ | `lego/`, `infinityseed-library` |
| Errores y diseños rechazados, registrados | ✅ | biblioteca, `LEER_ANTES_DE_DISENAR__ERRORES_Y_DISENOS_RECHAZADOS.md` |
| Janus como modelo de asistentes a medida | ✅ | `lego/janus-asistente`, `asistente` |

**Corregido en este repaso:** en el teléfono tumbado la letra de los botones de arriba y de abajo encogía junta hasta 9 px (6,6 px en los más estrechos). Ahora cada fila mide la suya, y el selector de voz tiene más superficie de toque.

---

# Estado anterior (auditoría 22-10-2026, 20:30)

Fuentes revisadas:
- Este chat.
- Chats anteriores «proyecto_janus» (14-10) y «Janus integration with Supabase» (18 al 21-10).
- Memoria del proyecto.
- PRs abiertos #13 y #35 a #45.

Leyenda: ✅ hecho y verificado · 🟡 parcial · ⏳ pendiente · 🔒 bloqueado (motivo).

## Dashboard (tablet/escritorio y teléfono)
| Instrucción | Estado | Dónde / prueba |
|---|---|---|
| Una sola vista con todo el día, personal y empresa separados; Kendra con su bloque | ✅ | `src/dash.js`, `tests/layout.cjs` (7 tamaños) |
| Premium 4K, oro que parezca oro, JANUS en mayúsculas 3D | ✅ | Renders three.js en `lego/janus-gold/assets/pulido` |
| **Iconos de objeto 3D hiperrealista** que se iluminan al tocar y se animan | ✅ | `lego/janus-gold/assets/obj` (24); `iconize` usa la clase `ji3` |
| **Piel B (blanca): los MISMOS iconos que A** (norma operativa: se reutilizan, no se crean otros) | ✅ | mismos archivos de `lego/janus-gold`; `tests/skin.cjs` [5b] compara B con A vista por vista |
| Botones de acción en oro que se iluminan | ✅ | `janus-gold.css` (`jg-cta`) |
| Líneas divisorias marcadas | ✅ | `premium.css` |
| Tablet: una pantalla sin scroll | ✅ | `tests/layout.cjs` |
| Teléfono A2 (cristal + oro pulido); clima de hoy y mañana; 15 días al tocar | ✅ | `src/phonea2.js`, `src/weather.js` |
| Teléfono: lo importante arriba (micrófono + chat, luego Proyectos) | ✅ | `renderPhoneA2` |
| **Micrófono tipo Melanie protagonista con chat en el dashboard** | ✅ | Teléfono: tarjeta Sala; tablet: tarjeta Proyectos |
| **Teléfono: robot 3D hiperrealista (habla, se mueve, manos y pies) en lugar del micrófono grande; saludos variados; tocarlo abre la Sala** | ✅ | `lego/janus-3d`, `src/phonea2.js`, `src/briefing.js`; `tests/e2e-3d.cjs` (rendimiento en iPhone real sin medir) |
| **Micrófono pequeño junto a «Escribe a Janus» + botón enviar hiperrealista animado; dictado con transcripción inmediata** | ✅ | `.a2micb`, `.gsend`, `ACTS.mic` (transcribe en todos los campos); `tests/e2e-3d.cjs` con reconocimiento simulado. Con voz real de iPhone: por probar |
| **Sala: micrófono 3D girable con ondas siempre; robot 3D girable; una sola cara; icono Janus conserva su efecto** | ✅ | `src/sala.js`, `lego/janus-3d` |
| **Clima en el teléfono: hoy y mañana con mañana/tarde/noche; al tocar, detalle (viento, 15 días, lluvia, tormentas) y veredicto de dron** | ✅ | `src/clima2.js`, módulo `drone-weather` (PR #45). Umbrales del dron = RECOMENDACIÓN; datos de ejemplo si no hay red |
| Sala de trabajo: voz, texto, proyectos, medallón y Mini-Jano articulado | ✅ | `src/sala.js`, `lego/janus-activity` |
| Dos dashboards: A Obsidiana **y B Platino** | ⏳ | Solo existe la referencia estática de B |
| Las mejoras LEGO se propagan a landings y web | 🟡 | Las piezas son reutilizables; falta la sincronización con las landings |
| Preview siempre tras cada actividad; opciones antes de construir | ✅ | Norma aplicada en cada entrega |

## Asistente / secretario
| Instrucción | Estado | Dónde / prueba |
|---|---|---|
| Saludar al abrir ("Hola, Jean. ¿Qué tal tu día?" / "Buenos días") y resumir agenda, clima, Kendra, citas y pendientes | ✅ | Voz del navegador por ahora. `src/briefing.js` |
| Saludo al **llegar a casa** y encendido de luces | 🟡 | Lógica en `home-scenes`. Falta el equipo encendido en casa y el Atajo de iOS |
| Luces LSC Smart Connect (Action), Navidad, calefacción | 🟡 | Escenas y órdenes por voz hechas (`home-scenes`, `src/casa.js`). Falta conectar la cuenta Tuya/Smart Life |
| Reconocer voz y rostro (Jean y Kendra) | 🟡 | Módulos `speaker-id` y `face-id` (#38, #40). Faltan las muestras reales |
| Leer el chat anterior automáticamente | ✅ | `core/chat-continuity.ts` (#45). Falta conectarlo al runtime |
| Investigación con subagentes, fuentes prioritarias y auditoría | ✅ | `orchestrator/research-verification.ts` (#45). Falta conectarlo al runtime |
| Vocabulario rico y conversación fluida | 🟡 | Política `language-style` (#40) |

## Kendra
| Instrucción | Estado | Dónde / prueba |
|---|---|---|
| Criaturas originales para elegir y renombrar; graciosas y animadas | ✅ | 4 criaturas 3D dentro de la escena (`lego/janus-creatures-3d`); Kendra les pone nombre |
| La criatura forma parte de la escena y manipula lo que explica; Kendra manipula toda la escena | ✅ | `lego/janus-stage-3d` + módulo `scene-stage` (lecciones con fichas, platos y tartas) |
| Personalizar como en un juego (ropa, accesorios, pelo, ojos) sin cambiar su carácter | ✅ | módulo `avatar-look`; solo estético |
| Entorno donde comprar casa, coche, moto… con estrellas ganadas por esfuerzo | ✅ | módulo `star-shop` (tope diario, sin castigos, sin dinero real) |
| Voz propia de cada criatura | 🔒 | Sin créditos en ElevenLabs. Alternativa: ChatGPT |
| Clip de Nimbo | ➖ | Ya no aplica: la criatura es 3D en la escena (el concepto de clip plano se descartó el 2026-11-02) |
| Ánimo sutil, dulzura, matemáticas, TDAH y amigos, nunca hablar de peso, avisar a papá | ✅ | `companion` (#45) + `janus-school` (#40) |

## Productividad
| Instrucción | Estado | Dónde / prueba |
|---|---|---|
| Radar de ofertas (cesta, marcas, plataformas, vacaciones escolares) | ✅ | #44. Fuentes reales POR CONFIRMAR |
| Correo con varias cuentas por proveedor | ✅ | La interfaz está hecha (#44). Falta la conexión IMAP real con tu contraseña de app |
| iPhone, iCloud y archivos de Apple | ⏳ | Endpoint de Atajos en el core |
| App instalable | 🔒 | La PWA está lista (rama `gh-pages`). Falta activar GitHub Pages; Vercel MCP da 403 |
| Meta: reels con gráficas | 🟡 | PR #36 (otro agente) |
| Control de Hostinger, Supabase, Vercel y n8n | 🟡 | PR #37, pendiente de tu autorización para fusionar |
| Séneca y Marco Aurelio | ✅ | PR #38 |

## Normas
- Normas operativas IS6 → `docs/operating-norms.md` (#45). El orden es filtros, preview, aprobación y ZIP.
- No empezar de cero → corregido hoy: las normas duplicadas quedaron dentro del documento existente y el compañero reutiliza janus-school, speaker-id y face-id.
