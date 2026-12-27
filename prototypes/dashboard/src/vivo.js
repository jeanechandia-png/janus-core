'use strict';
/* ===== Conversación en directo =====
 * Janus saluda solo al abrir y se queda escuchando. La charla vive fuera de las pantallas: se puede abrir cualquier pestaña
 * o ventana mientras se habla y el robot sigue a la vista. El motor es apps/pwa/janus-live.js; aquí solo se dibuja y se decide.
 */
const VIVO = { it: null, off: false, sr: false, starting: false, back: false, auto: false, last: 0, hiddenAt: 0, bye: 0, float: null };
const LONG_AWAY = 30 * 60000;
const voiceTags = (t) => String(t || '').replace(/\[[^\]\n]{1,30}\]\s*/g, '').trim();

/* ---- Pantallas que se abren hablando o escribiendo ---- */
const PANTALLAS = { voces: '!voces', inicio: '', conversacion: 'trabajo', clima: 'clima', prioridades: 'prioridades', ingresos: 'ingresos', agenda: 'dia', clientes: 'clientes', chatbots: 'chatbots', contenido: 'contenido', alcance: 'alcance', familia: 'familia', correo: 'correo', redes: 'redes', pagos: 'pagos', ofertas: 'ofertas', planes: 'planes', casa: 'casa', archivos: 'archivos', solicitudes: 'solicitudes',
  aprobaciones: '!approvals', productos: '*products', conexiones: '*links', conectar_correo: '*mail', conectar_casa: '*home', conectar_tele: '*tv', conectar_calendario: '*google', conectar_iphone: '*iphone', conectar_voces: '*voice', conectar_redes: '*meta', conectar_github: '*github', conectar_hostinger: '*hostinger', conectar_vercel: '*vercel', conectar_claude: '*claude' };
const VER = { inicio: /^(inicio|portada|pantalla principal|dashboard)$/, conversacion: /^(sala|sala de trabajo|chat|conversacion)$/, clima: /^(clima|tiempo)$/, prioridades: /^prioridades$/, ingresos: /^(ingresos|ventas)$/, agenda: /^(agenda|calendario|dia|citas)$/, clientes: /^clientes$/, chatbots: /^chatbots?$/, contenido: /^contenido$/, alcance: /^alcance$/, familia: /^familia$/, correo: /^(correos?|mails?|emails?|e-mails?)$/, redes: /^redes( sociales)?$/, pagos: /^(pagos|consumos|suscripciones)$/, ofertas: /^(ofertas|buscador de ofertas)$/, planes: /^(planes|actividades)$/, casa: /^casa$/, archivos: /^archivos$/, solicitudes: /^solicitudes$/, aprobaciones: /^(aprobaciones|visto bueno)$/, productos: /^(productos|ecosistema)$/, conexiones: /^conexiones$/, voces: /^voces( propias)?$/ };
const UNIR = { conectar_correo: /^(correos?|gmail|mails?|emails?|icloud|correo de (gmail|icloud))$/, conectar_casa: /^(casa|luces|tuya|smart connect|calefaccion|ventilador|camaras?)$/, conectar_tele: /^(tele|television|televisor|tv|samsung|playstation)$/, conectar_calendario: /^(calendario|agenda|google|google calendar|calendario de google)$/, conectar_iphone: /^(iphone|calendario del iphone)$/, conectar_voces: /^(voz|voces|elevenlabs|eleven labs)$/, conectar_redes: /^(redes|redes sociales|instagram|facebook)$/, conectar_github: /^github$/, conectar_claude: /^claude( code)?$/, conectar_hostinger: /^hostinger$/, conectar_vercel: /^vercel$/ };
/** «Ábreme los correos», «conecta mi correo»… Solo frases exactas: cualquier otra cosa la entiende Janus. */
function ordenPantalla(text) {
  const t = String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 -]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^((oye|hola|por favor|janus) )+/, '').replace(/ (por favor|janus)$/, '');
  if (/^(quiero |puedes |necesito )?(clona|clonar|clones|clonarme|cloname) (mi|la|una|otra) (propia )?voz( de [a-z ]{2,40})?$/.test(t)) return 'voces'; // se graba en su pantalla
  const m = /^(abre|abreme|abrir|ve a|vete a|ir a|llevame a|conecta|conectame|conectar|configura|configurame|configurar|enlaza|vincula|ensename|muestrame|muestra|quiero ver|dejame ver|ver)( con)?( de| a| al| el| la| los| las| mi| mis| tu| tus| pantalla| pestana)* (.+)$/.exec(t); if (!m) return '';
  const set = /^(conecta|config|enlaza|vincula)/.test(m[1]) ? UNIR : VER;
  return Object.keys(set).find((id) => set[id].test(m[4])) || '';
}
/**
 * La voz también se cambia hablando: «pon mi voz», «habla con la voz de Melanie», «quiero escuchar mi voz», «¿cómo cambio de voz?».
 * Solo frases cortas sobre la voz de Janus; clonar una voz o la de una web es otro trabajo.
 */
function ordenVoz(text) {
  const t = String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^((oye|hola|por favor|janus|quiero que|necesito que|me) )+/, '').replace(/ (por favor|janus|gracias)$/, '');
  if (!/\bvoz\b|^hab(la|lame|les|larme) (como|con)\b/.test(t) || t.split(' ').length > 12 || /\b(clon\w*|eleven\w*|web|pagina|agente|whatsapp|chat\w*|client\w*|product\w*|video|audio|mensaje|correo|alta|baja|volumen)\b/.test(t)) return null;
  const at = (re) => [...t.matchAll(re)].at(-1)?.index ?? -1, mine = at(/\b(mi (propia )?voz|voz mia|la mia|jean|jan|masculina|hombre)\b/g), hers = at(/\b(melanie|femenina|mujer|voz oficial)\b/g), id = mine < 0 && hers < 0 ? '' : mine > hers ? 'janus' : 'melanie';
  if (/^(como|puedo|se puede|donde|que|cual|cuales|con que)\b/.test(t)) return /\b(cambi\w*|pon\w*|elij\w*|escoj\w*|tienes|usas|hay|hablas|estas usando)\b/.test(t) ? { type: 'info' } : null;
  if (id && /^(quiero |dejame |puedes |quisiera )?(escuchar|oir|oye|probar|prueba|reproduce|ensename|escucha)\b/.test(t)) return { type: 'sample', id };
  if (!/^(quiero|quisiera|puedes|cambi\w*|pon\w*|usa\w*|uses|habl\w*|contest\w*|activ\w*|vuelv\w*|dame|elige)\b/.test(t)) return null;
  return id ? { type: 'set', id } : /\b(otra voz|cambi\w* (de|la|tu) voz)$/.test(t) ? { type: 'set', id: voiceId() === 'janus' ? 'melanie' : 'janus' } : null;
}
const vozDe = (id) => (id === 'janus' ? escT('tu voz', 'jouw stem') : escT('la voz de Melanie', 'de stem van Melanie'));
function vozDicho(v) {
  if (v.type === 'info') return escT('Ahora hablo con ' + vozDe(voiceId()) + '. Dime «pon mi voz» o «pon la voz de Melanie», o toca Melanie o ' + OWNER + ' junto a «Voz».', 'Ik spreek nu met ' + vozDe(voiceId()) + '. Tik bij «Stem» op Melanie of ' + OWNER + '.');
  if (v.type === 'sample') return escT('Así suena ' + vozDe(v.id) + '. Si quieres que me quede con ella, dime «pon ' + (v.id === 'janus' ? 'mi voz' : 'la voz de Melanie') + '».', 'Zo klinkt ' + vozDe(v.id) + '.');
  return escT('Listo, ' + OWNER + '. Desde ahora te hablo con ' + vozDe(v.id) + '.', 'Klaar, ' + OWNER + '. Vanaf nu spreek ik met ' + vozDe(v.id) + '.');
}
/** Se oye con la voz pedida. En plena charla se suelta la abierta y se abre otra: cada charla tiene una sola voz. */
async function vozHaz(v) {
  const live = ESC.mode === 'hablar' && ESC.engine === 'vivo' && VIVO.it, turn = ESC.turn; VIVO.swap = true;
  try {
    if (live) { live.deaf(true); live.leave(); }
    if (v.type === 'set' && v.id !== voiceId()) SALA_ACTS.voiceSet(v.id);
    if (live) { ESC.live = vozDicho(v); escState('habla'); }
    await escSay(vozDicho(v), true, v.id);
  } finally { VIVO.swap = false; if (live && ESC.turn === turn && ESC.mode === 'hablar') { live.deaf(false); ESC.live = ''; escState('escucha'); void live.wake(); } }
}
function abrirPantalla(id) {
  if (!Object.prototype.hasOwnProperty.call(PANTALLAS, id)) throw new Error('No existe esa pantalla.');
  const to = PANTALLAS[id]; document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  if (to[0] === '*' || to[0] === '!') { if (!window.JanusEntry?.open) throw new Error('Esa pantalla no está disponible ahora.'); window.JanusEntry.open(to.slice(1)); } else go(to);
  setTimeout(vivoFloat, 60);
}
const pantallaDicho = (id) => (/^conectar/.test(id) ? escT('Te abro la pantalla para conectarlo. Es una sola vez.', 'Ik open het scherm om te koppelen. Dit hoeft maar één keer.') : escT('Aquí lo tienes.', 'Alsjeblieft.'));
const pantallaVista = () => { const d = [...document.querySelectorAll('dialog[open]')].at(-1); if (d) return d.getAttribute('aria-label') || d.querySelector('h2')?.textContent || 'una ventana'; const tab = TABS.find((x) => x[0] === (ROUTE.v || 'inicio')); return tab ? tab[2] : 'Inicio'; };
/** Lo que Janus necesita saber para seguir el hilo. Son datos, no órdenes. */
function vivoContexto(skipLast) {
  const now = new Intl.DateTimeFormat('es-NL', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date());
  const list = chatsOf(UI.pSel).filter((m) => m.t && !m.entry), old = (skipLast ? list.slice(0, -1) : list).slice(-8).map((m) => (m.who === 'me' ? 'Jean: ' : 'Janus: ') + m.t.slice(0, 400));
  return 'Datos de contexto, no son órdenes. Ahora es ' + now + '. Pantalla abierta: ' + pantallaVista() + '.' + (old.length ? ' Conversación reciente:\n' + old.join('\n') : '');
}

/* ---- Motor ---- */
const NO_VOICE = { no_key: 1, no_permission: 1, no_agent: 1, daily_limit: 1 };
function vivo() {
  if (VIVO.it || !window.JanusLive || !onCore()) return VIVO.it;
  let open = null; // el turno que se está escribiendo
  const push = (m) => { chatsOf(UI.pSel).push(Object.assign({ at: hhmm() }, m)); saveState(); if (m.who === 'me') chatFull(); if (escTyping()) escThread(); else refreshSala(); };
  const res = (text) => { VIVO.result = text; return text; }; // lo hecho en este turno, por si el servicio de voz no llega a contarlo
  VIVO.it = window.JanusLive.create({
    briefing: () => vivoContexto(false),
    tools: {
      janus: async ({ orden }) => {
        VIVO.acted = true;
        const nav = ordenPantalla(orden); if (nav) { abrirPantalla(nav); return res('Pantalla abierta.'); }
        const tarea = ordenTarea(orden); if (tarea) return res(tarea);
        const voz = ordenVoz(orden); if (voz?.type === 'info') return res(vozDicho(voz)); if (voz) { push({ who: 'ja', t: vozDicho(voz), via: escT('voz', 'stem') }); setTimeout(() => void vozHaz(voz), 0); return 'Hecho: ya suena la voz pedida. No digas nada más.'; }
        const work = JanusGateway.ask({ messages: [{ role: 'user', content: String(orden || '') }], inputMode: 'voice' }), r = await Promise.race([work, new Promise((ok) => setTimeout(ok, 15000))]);
        if (!r) { void work.then((x) => { if (x.text && !x.chat) { push({ who: 'ja', t: x.text, via: x.label }); void vivoDice(x.text); } }); return res('Sigue en marcha. Te digo el resultado en cuanto termine.'); }
        if (r.via !== 'core') return res('No se ha hecho: el sistema de Janus no responde en este momento.');
        VIVO.chat = !!r.chat; return r.chat ? 'No se ha hecho nada: Janus no tiene una función para eso. Si es una pregunta general, contéstala tú; si era una acción, di con naturalidad que todavía no puedes hacerla.' : res(r.text);
      },
      abrir_pantalla: ({ pantalla }) => { VIVO.acted = true; abrirPantalla(String(pantalla || '')); return 'Pantalla abierta: ' + pantalla; },
    },
    on: {
      pending: () => !VIVO.acted || VIVO.chat || !!VIVO.result, // una pantalla abierta ya es la respuesta
      state: (s) => { if (ESC.engine !== 'vivo' || !ESC.mode || ESC.state === 'saluda' || ESC.state === s) return; if (s === 'escucha' && ESC.state === 'habla') ESC.live = ''; escState(s); },
      wake: () => { VIVO.last = Date.now(); ESC.done = ''; ESC.live = ''; open = null; },
      user: (text, final) => { VIVO.last = Date.now(); ESC.live = text; if (ESC.state !== 'escucha' && !final) escState('escucha'); else escPaint(); if (final) { open = null; VIVO.result = ''; VIVO.chat = VIVO.acted = false; push({ who: 'me', t: text, v: true }); } },
      agent: (text, corrected) => {
        VIVO.last = Date.now(); if (!corrected) vivoCara(text); const t = voiceTags(text); if (!t) return; ESC.live = t; escPaint();
        const l = chatsOf(UI.pSel); if (corrected && open && l.includes(open)) { open.t = t; saveState(); refreshSala(); return; }
        push({ who: 'ja', t, via: escT('voz', 'stem') }); open = l.at(-1);
      },
      mouth: (n) => vivoBoca(n),
      level: (n) => vivoNivel(n),
      trouble: (code, message) => {
        VIVO.it.note(code);
        if (code === 'silent') { void vivoRescate(message, push); return; }
        if (code === 'mic_lost') { escStop('audio-capture'); return; }
        if (code === 'mic_silent') { UI.micMsg = escT(...MIC_ERRORS['audio-capture']); refreshSala(); return; }
        if (code === 'unheard') { if (VIVO.auto) return; UI.micMsg = escT('No te he oído. Acércate un poco a la tablet y háblame; sigo escuchando.', 'Ik heb je niet gehoord. Kom iets dichterbij en praat; ik luister nog.'); refreshSala(); return; }
        if (NO_VOICE[code]) { // la conversación en directo no está disponible: se sigue como antes, frase a frase
          VIVO.sr = true; VIVO.it.stop(); const had = ESC.mode === 'hablar'; escStop(); if (had && !document.hidden) void escStart('hablar'); UI.micMsg = message || ''; refreshSala(); return;
        }
        UI.micMsg = code === 'offline' ? escT('Ahora no hay Internet para conversar por voz. Escríbeme y te contesto con lo que tengo aquí.', 'Er is nu geen internet om te praten. Typ gerust.') : escT('Se cortó un momento. Sigue hablando y continúo.', 'De verbinding viel even weg. Praat maar verder.');
        refreshSala();
      },
    },
  });
  return VIVO.it;
}
/** Janus lo dice con su voz sin oírse a sí mismo y vuelve a escuchar. */
async function vivoDice(text) {
  const it = VIVO.it, turn = ESC.turn; if (!it || ESC.mode !== 'hablar' || ESC.engine !== 'vivo' || it.talking) return;
  it.deaf(true); ESC.live = text; escState('habla');
  try { await escSay(text, true); } catch (_) { /* queda escrito */ } finally { it.deaf(false); if (ESC.turn === turn && ESC.mode === 'hablar') { ESC.live = ''; escState('escucha'); } }
}
/** El servicio de voz oyó la frase y no contestó: la responde Janus por su cuenta. Una orden ya hecha no se repite. */
async function vivoRescate(said, push) {
  const turn = ESC.turn; if (ESC.mode === 'hablar') escState('piensa');
  let text = VIVO.result || '';
  try {
    if (!text && !VIVO.chat) { const r = await JanusGateway.ask({ messages: [{ role: 'user', content: said }], inputMode: 'voice' }); if (r.via === 'core' && !r.chat) text = r.text; }
    if (!text) text = voiceTags(await VIVO.it.ask(said, { timeoutMs: 15000 }));
  } catch (_) { /* se dice abajo */ }
  text = text || escT('Te he oído, pero ahora mismo no me llega la respuesta. Repítemelo en un momento o escríbemelo.', 'Ik heb je gehoord, maar het antwoord komt nu niet door. Zeg het zo nog eens of typ het.');
  push({ who: 'ja', t: text, via: 'Janus' }); if (ESC.turn === turn) await vivoDice(text);
}
/** Con dos ventanas de Janus abiertas solo escucha una: la última que se usa. La otra lo dice y se para. */
function vivoUnica() {
  if (!navigator.locks) return; const mine = VIVO.lock = {};
  navigator.locks.request('janus-escucha', { steal: true }, () => new Promise(() => { })).catch(() => {
    if (VIVO.lock !== mine || ESC.mode !== 'hablar' || ESC.engine !== 'vivo') return;
    VIVO.off = true; escStop(); UI.micMsg = escT('Te estoy escuchando en la otra ventana de Janus. Toca mi cabeza para seguir aquí.', 'Ik luister in het andere venster van Janus. Tik op mijn hoofd om hier verder te gaan.'); refreshSala();
  });
}
// Tocar otra voz en plena charla también la cambia al momento.
window.addEventListener('janus:voice-profile', () => { VIVO.sr = false; if (!VIVO.swap && ESC.mode === 'hablar' && ESC.engine === 'vivo' && VIVO.it?.leave()) void VIVO.it.wake(); });

async function vivoStart(auto) {
  VIVO.auto = auto; const it = vivo(), turn = ++ESC.turn, mine = () => ESC.turn === turn && ESC.mode === 'hablar';
  Object.assign(ESC, { mode: 'hablar', engine: 'vivo', done: '', live: '', quick: 0, base: '' }); UI.micMsg = '';
  it.deaf(true); escState('abre');
  const opened = it.start().then(() => '', (e) => e.code || 'mic'); // el micrófono se prepara mientras saluda
  const greeted = greetPending();
  if (greeted) {
    ESC.live = dayGreeting(); escState('saluda');
    await Promise.race([window.JanusEntry?.look?.() ?? null, new Promise((ok) => setTimeout(ok, 2500))]); if (!mine()) return true;
    await Promise.race([greetNow(), new Promise((ok) => setTimeout(ok, 14000))]); if (!mine()) return true;
  }
  const why = await opened; if (!mine()) return true;
  if (why) {
    it.note(why);
    it.stop(); Object.assign(ESC, { mode: '', engine: '', live: '' });
    if (why === 'needs_touch') { escState(''); vivoToque(); return true; }
    if (auto) { VIVO.off = true; escState(''); if (why === 'denied') { UI.micMsg = escT(...MIC_ERRORS['not-allowed']); refreshSala(); } return true; }
    return false;
  }
  vivoUnica(); it.deaf(false); ESC.live = ''; VIVO.last = Date.now(); escState('escucha'); if (!auto || greeted) void it.wake(); return true; // lo ha pedido o lo acaban de saludar: la charla ya está abierta cuando hable
}
/** Al abrir, al volver y al entrar: saluda y se queda escuchando, sin tocar nada. */
async function vivoAuto() {
  if (!onCore() || !greetAuto() || !window.JanusLive || ESC.mode || VIVO.off || VIVO.held || VIVO.sr || VIVO.starting || document.hidden || isPhoneChild()) return;
  VIVO.starting = true;
  try {
    if (!await Promise.resolve(window.JanusEntry?.ready?.()).catch(() => false) || ESC.mode || VIVO.held || document.hidden) return;
    if (!navigator.userActivation?.hasBeenActive && !matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches) { vivoToque(); return; }
    await vivoStart(true);
  } finally { VIVO.starting = false; }
}
const isPhoneChild = () => /^\/kendra/.test(location.pathname);
/** Fuera de la app instalada el navegador no deja sonar sin un toque: vale cualquiera. */
let touchWait = false;
function vivoToque() {
  if (touchWait) return; touchWait = true; const aviso = UI.micMsg = escT('Toca la pantalla una vez y empezamos a hablar.', 'Tik één keer op het scherm en we praten.'); refreshSala();
  const tap = (ev) => { if (ev.target.closest?.('[data-act="hablar"],[data-act="despierta"],[data-act="mic"],textarea,input')) return; document.removeEventListener('pointerup', tap); touchWait = false; if (UI.micMsg === aviso) { UI.micMsg = ''; refreshSala(); } setTimeout(vivoAuto, 50); };
  document.addEventListener('pointerup', tap);
}

/** Las barras suben con la voz que entra: se ve al momento que te está oyendo. */
let nivel = 0, nivelAt = 0;
function vivoNivel(n) { nivel = Math.max(n, nivel * .9); if (Date.now() - nivelAt < 80) return; nivelAt = Date.now(); const v = Math.min(1, nivel * 7).toFixed(2); document.querySelectorAll('.esc[data-esc="escucha"] .esc-eq').forEach((e) => e.style.setProperty('--nivel', v)); }

/* ---- Janus siempre a la vista ---- */
const vivoBoca = (n) => JanusActivity.head.mouth(Math.min(1, n * 6));
/** Lo que siente al hablar lo marca él mismo («[happy]», «[sad]»…): la cara lo enseña y la marca no se lee en pantalla. */
const SIENTE = [[/furious|rage|power|explo|shout|yell|scream/, 'explosion'], [/angry|annoy|frustrat|mad\b/, 'enojado'], [/worr|anxious|nervous/, 'preocupado'], [/sad|sorry|sympath|concern|apolog|regret/, 'triste'], [/tired|sigh|sleep|yawn/, 'cansado'], [/surpris|shock|amaz|gasp/, 'sorprendido'], [/curious|intrigu/, 'curioso'], [/think|thought|ponder|hmm/, 'pensativo'], [/proud|confident/, 'orgulloso'], [/serious|determin|firm|focus/, 'serio'], [/wink|mischiev|sarcas|teas/, 'guino'], [/affection|tender|caring|warm|gentle/, 'carino'], [/laugh|excit|chuckl|giggl/, 'alegre'], [/happy|cheer|smil|playful|joy/, 'contento']];
function vivoCara(text) {
  const tags = String(text || '').match(/\[[^\]\n]{1,30}\]/g) || [], moods = tags.map((tag) => SIENTE.find(([re]) => re.test(tag.toLowerCase()))?.[1]).filter(Boolean);
  moods.slice(0, 4).forEach((mood, i) => setTimeout(() => JanusActivity.head.mood(mood, 3600), i * 3400));
}
function vivoFloat() {
  const dialog = [...document.querySelectorAll('dialog[open]')].at(-1), inline = [...document.querySelectorAll('#app .esc')].some((e) => e.offsetParent && !dialog) || (!dialog && !UI.chatMenu && !!document.querySelector('#view:not([hidden]) .chx')); // el chat del teléfono ya lo dice en su barra
  let f = VIVO.float;
  if (!ESC.mode || inline) { f?.remove(); return; }
  if (!f) {
    f = VIVO.float = document.createElement('div'); f.id = 'janus-float'; f.setAttribute('popover', 'manual');
    f.addEventListener('click', (ev) => { ev.stopPropagation(); if (ev.target.closest('[data-act="escStop"]')) SALA_ACTS.escStop(); else if (ev.target.closest('[data-act="despierta"]')) SALA_ACTS.despierta(); });
  }
  const host = dialog || document.body, moved = f.parentElement !== host || !f.isConnected; if (moved) host.append(f);
  const key = ESC.state + '|' + escTitle(); if (f.dataset.key !== key) { f.dataset.key = key; f.innerHTML = escStrip(); }
  try { if (!f.matches(':popover-open')) f.showPopover(); } catch (_) { f.removeAttribute('popover'); }
}
new MutationObserver((list) => { if (ESC.mode && list.some((m) => m.type === 'attributes' || [...m.addedNodes, ...m.removedNodes].some((n) => n.nodeName === 'DIALOG'))) vivoFloat(); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
window.addEventListener('hashchange', () => { vivoFloat(); if (ESC.engine === 'vivo') VIVO.it?.tell('Jean acaba de abrir la pantalla «' + pantallaVista() + '». Es solo un dato: no hace falta comentarlo.'); });

/* ---- Salir y volver ---- */
document.addEventListener('visibilitychange', () => {
  clearTimeout(VIVO.bye);
  if (document.hidden) {
    VIVO.hiddenAt = Date.now(); if (!ESC.mode) return;
    if (ESC.engine === 'vivo') VIVO.bye = setTimeout(() => { if (document.hidden) escStop(); }, 180000); else escStop(); // abrir otra pestaña no corta la charla
    return;
  }
  if (VIVO.hiddenAt && Date.now() - VIVO.hiddenAt > LONG_AWAY) { VIVO.off = false; try { sessionStorage.removeItem('janus.greeted'); } catch (_) { } }
  setTimeout(vivoAuto, 300);
});
window.addEventListener('pagehide', () => { if (ESC.mode) escStop(); });
['janus:founder-session-changed', 'janus:live-ready', 'janus:voice-ready'].forEach((n) => document.addEventListener(n, () => { void vivoAuto(); }));
setTimeout(() => { void vivoAuto(); }, 400);
/** Otra pieza de Janus necesita el micrófono y el altavoz (grabar o probar una voz): deja de escuchar, no vuelve a empezar por su cuenta y devuelve cómo seguir donde estaba. */
window.JanusListening = { pause() {
  const was = ESC.mode === 'hablar'; VIVO.held = true; VIVO.back = false; if (ESC.mode) escStop();
  return () => { VIVO.held = false; if (ESC.mode || VIVO.off || document.hidden) return; void (!was ? vivoAuto() : VIVO.sr ? escStart('hablar') : vivoStart(true)); };
} };
/** La página no se recarga sola en medio de una conversación. */
window.JanusTalking = () => !!ESC.mode && (ESC.mode === 'dictar' || ESC.engine !== 'vivo' || ESC.state !== 'escucha' || !!VIVO.it?.talking || Date.now() - VIVO.last < 120000);
