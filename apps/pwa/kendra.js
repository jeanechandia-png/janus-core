/**
 * App de la niña (módulo kid-dashboard). PWA propia: se empareja una vez con un código de papá y habla SOLO con /api/kid/*
 * usando su token propio (kdv_…), nunca con la sesión del Founder.
 *
 * Reglas que cumple esta pantalla (el servidor las impone también; aquí solo se muestran):
 *  · Vídeo: solo los vídeos aprobados por papá, en un iframe youtube-nocookie con sandbox; sin buscador.
 *  · Enlaces: nada de lo que se escanee o se escriba se convierte en enlace pulsable.
 *  · Voz: dictado con el servicio del navegador; lectura en voz alta con la voz LOCAL del aparato (sin nube de pago).
 *  · Todo texto variable entra con textContent (h() de kendra-parent.js), nunca con innerHTML.
 */
import { mountAttachMenu } from './attach.js';
import { h, mountKidParentPanel } from './kendra-parent.js';
import { createApprovedStage, createApprovedAssetControls, initApprovedPresence, setApprovedCharacterSpeaking, runApprovedCharacterGesture } from './approved-presence.js';
import { configureCharacterSync } from './character-sync.js';
import { mountLanguageButtons, uiLabel, currentLanguage, kidText, kidNotice, kidError } from './language-buttons.js';
import { mountGuardianAngel } from './guardian-angel-ui.js';
import { mountIcons3d } from './icons-3d.js';
import { registerWithAutoUpdate } from './pwa-update.js';

const kt=value=>kidText(value);
const kidLocale=()=>currentLanguage('kendra')==='nl'?'nl-NL':'es-NL';
const TOKEN_KEY = 'kendra.device.v1';
const PREF_KEY = 'kendra.prefs.v1';
const ICONS = ['🦄', '🐙', '🦊', '🐱', '🐼', '🐸', '🐰', '🦋', '🌟', '🌈', '🎀', '🚀', '🎵', '🧸', '🍓', '🐬'];
const THEMES = { lila: '#7b5cff', menta: '#1f9d6b', sol: '#e08a00', oceano: '#1c7ed6', rosa: '#d6336c' };
const FEED_LABEL = { oferta: '🏷️ Oferta', evento: '🎪 Evento', peli: '🎬 Peli', producto: '🛍️ Producto', plan: '🗺️ Plan' };
const TABS = [['inicio', '🏠', 'Inicio'], ['chat', '💬', 'Charla'], ['dia', '📒', kt('Mi día')], ['ver', '▶️', kt('Ver')], ['casa', '💡', 'Casa'], ['cosas', '⭐', 'Mis cosas'], ['rezar', '🙏', kt('Oraciones')], ['school', '🎒', 'School'], ['baile', '🎵', kt('Baile')]];

const app = document.querySelector('#app');
// Misma respuesta táctil que las tarjetas JANUS: iluminación local sin enviar datos,
// modificar accesos, construir pantallas nuevas ni interferir con las criaturas aprobadas.
app.addEventListener('pointerdown', (event) => {
  const el = event.target.closest?.('button,.card,nav.tabs button');
  if (!el || !app.contains(el) || el.disabled) return;
  const rect = el.getBoundingClientRect();
  if (rect.width && rect.height) {
    el.style.setProperty('--light-x', ((event.clientX - rect.left) / rect.width * 100).toFixed(1) + '%');
    el.style.setProperty('--light-y', ((event.clientY - rect.top) / rect.height * 100).toFixed(1) + '%');
  }
  el.classList.add('is-lit');
  clearTimeout(el._janusLightTimer);
  el._janusLightTimer = setTimeout(() => el.classList.remove('is-lit'), 680);
}, { passive: true });
const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;

let token = readStorage(TOKEN_KEY);
let prefs = parseJson(readStorage(PREF_KEY)) ?? { speak: true };
const HOME_SCENES = Object.freeze([['a', 'Paseo'], ['b', 'Mi cuarto'], ['c', 'Escenario']]);
const homeScene = () => HOME_SCENES.some(([id]) => id === prefs.scene) ? prefs.scene : 'a';
const activityScene = (section) => prefs.autoScene === true ? ({school:'b', baile:'c', dia:'b', casa:'b'}[section] || homeScene()) : homeScene();
let view = null;
let tab = 'inicio';
let player = null;
let school = null, schoolLesson = null, schoolStep = 0, schoolFocus = false, schoolRequest = 0;
let schoolFeedback = '', schoolAnswerPending = false, schoolCorrect = false;
let chat = null;
let warnText = '';
let toast = '';
const mainEl = h('main');
let topEl = null;
let navEl = null;
let guardian = null;

// ── Utilidades ──────────────────────────────────────────────────────────────────────────────────────────────
function readStorage(key) { try { return localStorage.getItem(key) ?? ''; } catch { return ''; } }
function writeStorage(key, value) { try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch { /* sin almacenamiento: queda en memoria */ } }
function parseJson(text) { try { return text ? JSON.parse(text) : null; } catch { return null; } }
const savePrefs = () => writeStorage(PREF_KEY, JSON.stringify(prefs));

async function api(method, path, body, headers = {}) {
  const requestedToken = token;
  try {
    const response = await fetch(path, {
      method,
      cache: 'no-store',
      headers: { 'x-janus-language':currentLanguage('kendra'), ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    let data = {};
    try { data = await response.json(); } catch { data = {}; }
    if (response.status === 401 && token && token === requestedToken && path.startsWith('/api/kid/') && path !== '/api/kid/redeem') unpair();
    return { status: response.status, body: data };
  } catch {
    return { status: 0, body: { error: kt('Parece que no hay internet. Inténtalo en un ratito.') } };
  }
}

function unpair() {
  token = '';
  writeStorage(TOKEN_KEY, '');
  window.JanusCharacterSync?.clearKidApprovals?.();
  view = null;
  document.title = 'Kendra';
  chat = null;
  stopPlayer();
  tab = 'inicio';
  schoolRequest++; school = null; schoolLesson = null; schoolStep = 0; schoolFocus = false;
  app.classList.remove('kid-school-focus');
  document.querySelector('[data-kid-screen]')?.remove();
  topEl = null;
  navEl = null;
  renderPair('Este dispositivo ya no está emparejado. Pídele a papá un código nuevo.');
}

function creature() { return view?.creatures?.find((item) => item.id === view.profile.companionId); }

function ymdToday() { return view?.today ?? new Date().toISOString().slice(0, 10); }
function dateLabel(ymd) {
  const today = ymdToday();
  const tomorrow = new Date(`${today}T12:00:00`); tomorrow.setDate(tomorrow.getDate() + 1);
  if (ymd === today) return kt('Hoy');
  if (ymd === tomorrow.toLocaleDateString('sv')) return kt('Mañana');
  const date = new Date(`${ymd}T12:00:00`);
  return Number.isNaN(date.getTime()) ? ymd : date.toLocaleDateString(kidLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
}
const euros = (cents) => (cents / 100) .toLocaleString(kidLocale(), { style: 'currency', currency: 'EUR' });

let kidUtteranceGeneration = 0;
let kidSpeakingCharacter = null;
function stopKidSpeech() {
  const generation = ++kidUtteranceGeneration;
  if (kidSpeakingCharacter) setApprovedCharacterSpeaking(kidSpeakingCharacter, false);
  kidSpeakingCharacter = null;
  try { window.speechSynthesis?.cancel(); } catch { /* sin voz local */ }
  return generation;
}
function speak(text, rate = 1, language = kidLocale()) {
  if (!prefs.speak || !('speechSynthesis' in window) || !text) return;
  const generation = stopKidSpeech();
  try {
    const voices = window.speechSynthesis.getVoices();
    const local = voices.find(v => v.localService && v.lang.toLowerCase() === language.toLowerCase()) || voices.find(v => v.localService && v.lang.split('-')[0].toLowerCase() === language.split('-')[0].toLowerCase());
    if (!local) { if (tab === 'school') flash(kt('No hay una voz local instalada para este idioma. Puedes leerlo en pantalla.')); return; }
    const utterance = new SpeechSynthesisUtterance(text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ''));
    utterance.voice = local; utterance.lang = local.lang; utterance.pitch = 1.15; utterance.rate = rate;
    const id = creature()?.id;
    const finish = () => {
      if (generation !== kidUtteranceGeneration || !id) return;
      setApprovedCharacterSpeaking(id, false); kidSpeakingCharacter = null;
    };
    utterance.onstart = () => {
      if (generation !== kidUtteranceGeneration || !id) return;
      kidSpeakingCharacter = id; setApprovedCharacterSpeaking(id, true);
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    window.speechSynthesis.speak(utterance);
  } catch { /* sin voz local */ }
}

function dictate(input, button) {
  if (!SpeechRecognitionCtor) return;
  try {
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = kidLocale(); recognition.interimResults = false; recognition.maxAlternatives = 1;
    button.setAttribute('aria-pressed', 'true');
    recognition.onresult = (event) => { input.value = (input.value ? `${input.value} ` : '') + (event.results[0]?.[0]?.transcript ?? ''); input.focus(); };
    recognition.onend = () => button.setAttribute('aria-pressed', 'false');
    recognition.onerror = () => button.setAttribute('aria-pressed', 'false');
    recognition.start();
  } catch { button.setAttribute('aria-pressed', 'false'); }
}

function micButton(input) {
  if (!SpeechRecognitionCtor) return null;
  const button = h('button', { type: 'button', class: 'iconbtn', 'aria-label': kt('Hablar en vez de escribir'), 'aria-pressed': 'false' }, '🎤');
  button.addEventListener('click', () => dictate(input, button));
  return button;
}

// ── Emparejamiento ──────────────────────────────────────────────────────────────────────────────────────────
function renderPair(message = '') {
  const code = h('input', { type: 'text', class: 'code', placeholder: 'XXXX-XXXX', maxlength: '9', autocomplete: 'off', autocapitalize: 'characters', 'aria-label': kt('Código de papá') });
  const languageHost = h('div', { class: 'janus-language-switch' });
  const heading = h('h1');
  const instruction = h('p', { class: 'muted' });
  const error = h('p', { class: 'err', role: 'alert' });
  const activate = h('button', { type: 'submit', class: 'primary' });
  const form = h('form', { class: 'pair' },
    languageHost,
    h('div', { class: 'avatar', style: 'margin-inline:auto;inline-size:84px;block-size:84px;font-size:48px' }, '🦄'),
    heading, instruction, code, error, activate);
  function localize() {
    heading.textContent = kt('¡Hola! Vamos a conocernos');
    instruction.textContent = kt('Pídele a papá el código para activar Kendra en este aparato.');
    code.setAttribute('aria-label', kt('Código de papá'));
    activate.textContent = kt('Activar');
    error.textContent = kidError(message);
  }
  mountLanguageButtons(languageHost, 'kendra', { onChange: localize });
  localize();
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (activate.disabled) return;
    activate.disabled = true;
    message = '';
    error.textContent = '';
    const result = await api('POST', '/api/kid/redeem', { code: code.value, label: 'Dispositivo de la niña' });
    if (result.status === 201) { token = result.body.token; writeStorage(TOKEN_KEY, token); await start(); }
    else {
      activate.disabled = false;
      message = result.status === 0 ? 'Parece que no hay internet. Inténtalo en un ratito.' : (result.body.error || 'No pude activarlo. Inténtalo otra vez.');
      error.textContent = kidError(message);
      code.focus();
    }
  });
  app.replaceChildren(form);
}

// ── Carga y pintado ─────────────────────────────────────────────────────────────────────────────────────────
async function load() {
  const requestedToken = token;
  const result = await api('GET', '/api/kid/state');
  if (requestedToken !== token) return; // una respuesta de un emparejamiento anterior no puede reabrir la app
  if (result.status !== 200 || !result.body?.profile || !Array.isArray(result.body.videos)) {
    if (result.status !== 401 && view) {
      // Mantener la interfaz existente y el texto local; no reproducir vídeo si no se puede verificar.
      if (player) stopPlayer();
      if (tab !== 'chat') renderMain();
      return;
    }
    if (result.status !== 401) app.replaceChildren(h('section', {class:'loading'}, h('p', {}, result.body?.error || kt('No pude cargar. Inténtalo en un ratito.')), h('button', {type:'button', class:'primary', onClick:() => void load()}, kt('Reintentar'))));
    return;
  }
  view = result.body;
  if (player && (!view.videos.some(video => video.id === player.id) || view.mediaAccess?.allowed === false)) stopPlayer();
  const activeCreature = creature();
  document.title = activeCreature ? `Kendra · ${activeCreature.name}` : 'Kendra';
  applyTheme();
  if (!topEl || !topEl.isConnected) buildShell(); else { rebuildTop(); if (tab !== 'chat' && !(isMediaTab() && player)) renderMain(); else updateUsageDisplay(); }
}

function applyTheme() {
  document.documentElement.dataset.theme = view.profile.theme in THEMES ? view.profile.theme : 'lila';
  const pet = creature();
  if (pet) { document.documentElement.style.setProperty('--primary', pet.primary); document.documentElement.style.setProperty('--glow', pet.glow); }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEMES[view.profile.theme] ?? '#7b5cff');
}

function buildShell() {
  topEl = h('header', { class: 'top' });
  navEl = h('nav', { class: 'tabs', 'aria-label': kt('Secciones') });
  app.replaceChildren(topEl, mainEl, navEl);
  // Ángel Guardián: botón SOS siempre visible, también con el tiempo agotado (está por encima del aviso de bloqueo).
  if (!guardian) guardian = mountGuardianAngel(document.body, { request: api, childName: view.profile.displayName });
  rebuildTop();
  rebuildNav();
  renderMain();
}

function rebuildTop() {
  const pet = creature();
  const access = view.access;
  const minutes = view.usage?.limitedMinutes;
  const pill = Number.isFinite(minutes) ? h('span', {class:'pill', 'data-kid-usage':'true'}, kt('Tiempo de ocio: ')+Math.round(minutes)+' min') : null;
  const languageHost = h('div', { class: 'janus-language-switch' });
  topEl.replaceChildren(...[
    h('button', { type: 'button', class: 'who', onClick: openProfile, 'aria-label': kt('Cambiar mi nombre, mi icono o mi criatura') },
      h('span', { class: 'avatar', 'aria-hidden': 'true' }, view.profile.icon),
      h('span', { style: 'min-inline-size:0' }, h('strong', {}, (currentLanguage('kendra')==='nl'?'Hallo, ':'¡Hola, ') + view.profile.displayName + '!'), h('small', {}, new Date(ymdToday()+'T12:00:00').toLocaleDateString(kidLocale(),{weekday:'long',day:'numeric',month:'long'})))),
    pill,
    languageHost,
    h('button', { type: 'button', class: 'iconbtn', 'aria-pressed': String(prefs.speak), 'aria-label': uiLabel('kendra', 'voice'), onClick: () => { prefs.speak = !prefs.speak; savePrefs(); if (!prefs.speak) stopKidSpeech(); rebuildTop(); } }, prefs.speak ? '🔊' : '🔇'),
    h('button', { type: 'button', class: 'iconbtn', 'aria-label': uiLabel('kendra', 'parent'), onClick: openParent }, '🔒')].filter(Boolean));
  mountLanguageButtons(languageHost, 'kendra', { onChange: () => { rebuildNav(); rebuildTop(); if(tab==='school'){schoolFeedback='';schoolAnswerPending=false;void loadSchool();} else if(tab==='chat'){chat?.localize?.();} else if(!(isMediaTab() && player)) renderMain(); else updateUsageDisplay(); } });
}

function rebuildNav() {
  navEl.setAttribute('aria-label', kt('Secciones'));
  const keys = { inicio: 'home', chat: 'chat', dia: 'day', ver: 'watch', casa: 'house', cosas: 'things', rezar: 'pray', school: 'school', baile: 'dance' };
  navEl.replaceChildren(...TABS.map(([id, icon, label]) => h('button', { type: 'button', 'aria-current': id === tab ? 'page' : null, onClick: () => go(id) }, icon ? h('span', { 'aria-hidden': 'true' }, icon) : null, uiLabel('kendra', keys[id], label))));
}

function go(next) {
  const previous = tab;
  tab = next;
  if (previous !== tab || !isMediaTab()) stopPlayer();
  if (tab !== 'school') { schoolRequest++; schoolFocus = false; }
  if (tab === 'school' && previous !== 'school') { school = null; schoolLesson = null; schoolStep = 0; schoolFeedback = ''; schoolCorrect = false; schoolAnswerPending = false; void loadSchool(); }
  if (tab !== 'rezar') globalThis.JanusOraciones?.stop();
  rebuildNav();
  renderMain();
  window.scrollTo({ top: 0 });
}

function renderMain() {
  const builders = { inicio: tabInicio, chat: tabChat, dia: tabDia, ver: tabVer, casa: tabCasa, cosas: tabCosas, rezar: tabOraciones, school: tabSchool, baile: tabVer };
  const nodes = [];
  if (warnText) nodes.push(h('p', { class: 'banner', role: 'status' }, kidNotice(warnText)));
  if (toast) nodes.push(h('p', { class: 'banner ok', role: 'status' }, toast));
  nodes.push(...[].concat(builders[tab]()));
  mainEl.classList.toggle('kid-home', tab === 'inicio');
  app.classList.toggle('kid-school-focus', tab === 'school' && schoolFocus);
  mainEl.dataset.scene = activityScene(tab);
  mainEl.replaceChildren(...nodes.filter(Boolean));
  updateKidClock();
}

function flash(message) { toast = message; if (tab !== 'chat') renderMain(); setTimeout(() => { if (toast === message) { toast = ''; if (tab !== 'chat') renderMain(); } }, 3500); }

function showLock(message) {
  document.querySelector('[data-kid-lock]')?.remove();
  const overlay = h('div', { class: 'lock', 'data-kid-lock':'true', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': kt('Aviso') },
    h('div', {}, h('div', { class: 'avatar', style: 'margin-inline:auto;inline-size:72px;block-size:72px;font-size:40px' }, view?.profile.icon ?? '🌙'),
      h('p', {}, kidNotice(message)), h('button', { type: 'button', class: 'primary', onClick: () => { overlay.remove(); go('inicio'); } }, kt('Vale'))));
  document.body.append(overlay);
}

// ── Oraciones (orden de papá, 24-nov-2026): oraciones para niños en español; el latín solo si ella quiere aprenderlo ──
let prayId = 'angel-nino';
let prayLang = 'es';
const LATIN_FACTS = [
  'El latín es una lengua muy, muy antigua: tiene más de 2.500 años. Nació en la zona de Roma, en Italia. Era la lengua de los romanos.',
  'El español viene del latín. «Luna» en latín también es luna. «Agua» era aqua. O sea: ¡ya sabes un poquito de latín!',
  'En la cruz de Jesús había un cartel con las letras INRI. Son palabras en latín: «Jesús de Nazaret, Rey de los judíos».',
  'Jesús hablaba arameo. Después la Iglesia rezó en latín durante muchísimos años, y el Papa todavía lo usa.',
];
function tabOraciones() {
  const ora = globalThis.JanusOraciones;
  if (!ora) return h('section', { class: 'card' }, h('p', {}, kt('Las oraciones no se han podido cargar.')));
  const list = ora.forAudience('kendra');
  const p = ora.byId(prayId) ?? list[0];
  const langs = ora.langsFor(p.id, 'kendra', !!prefs.latin);
  if (!langs.includes(prayLang)) prayLang = 'es';
  const text = p.texts[prayLang];
  const L = ora.LANGS[prayLang];
  const picker = h('section', { class: 'card' }, h('h2', {}, kt('Oraciones')),
    h('div', { class: 'chips' }, ...list.map((q) => h('button', { type: 'button', 'aria-pressed': q.id === p.id ? 'true' : 'false', onClick: () => { ora.stop(); prayId = q.id; prayLang = 'es'; renderMain(); } }, q.title))));
  const langRow = langs.length > 1 ? h('div', { class: 'chips' }, ...langs.map((l) => h('button', { type: 'button', 'aria-pressed': l === prayLang ? 'true' : 'false', onClick: () => { ora.stop(); prayLang = l; renderMain(); } }, ora.LANGS[l].name))) : null;
  const lines = h('div', { lang: prayLang, dir: L.dir, style: 'font-size:1.45em;line-height:1.6;font-weight:600' }, ...text.lines.map((x) => h('div', {}, x)));
  const say = text.say ? h('div', { class: 'muted' }, h('b', {}, kt('Cómo se dice')), ...text.say.map((x) => h('div', {}, x))) : null;
  const listen = h('button', { type: 'button', class: 'primary', onClick: () => { if (!ora.speak(p.id, prayLang, { rate: 0.75 })) flash(kt('Esta tablet no puede leerla en voz alta.')); } }, kt('🔊 Escuchar'));
  const card = h('section', { class: 'card' }, h('h2', {}, p.title), langRow, lines, say, listen);
  const offerLatin = !prefs.latin && ora.byId(p.id)?.texts.la
    ? h('section', { class: 'card' }, h('h3', {}, kt('🏛️ ¿Sabías esto del latín?')),
      // Hechos comprobados (Protocolo de la Verdad): latín del Lacio (Roma), más de 2.500 años; el español viene del
      // latín; INRI = Iesus Nazarenus Rex Iudaeorum (Jn 19, 19-20); Jesús hablaba arameo; el Vaticano usa el latín.
      ...LATIN_FACTS.map((x) => h('p', {}, x)),
      h('button', { type: 'button', class: 'primary', onClick: () => { prefs.latin = true; savePrefs(); prayLang = 'la'; renderMain(); } }, `Rezar «${p.title}» como los romanos`))
    : null;
  return [picker, card, offerLatin].filter(Boolean);
}

// ── Pestañas ────────────────────────────────────────────────────────────────────────────────────────────────
function tabInicio() {
  const pet = creature();
  const say = h('p', { class: 'kid-speech' }, pet ? `${pet.name}: «${pet.catchphrase}»` : kt('Tu criatura aún no está disponible.'));
  const walk = h('button', { type: 'button', hidden: true },
    currentLanguage('kendra') === 'nl' ? 'Laat je maatje lopen' : 'Pídele que camine');
  const model = pet ? createApprovedStage(pet.id, { requiredClips: ['idle', 'saluda', 'camina', 'habla'],
    onWalkReady: ready => { walk.hidden = !ready; } }) : null;
  walk.addEventListener('click', () => runApprovedCharacterGesture(model, 'camina'));
  const stage = pet
    ? h('button', { type: 'button', class: 'big creature-btn', 'aria-label': kt('Personalizar a ')+pet.name, onClick: openProfile }, model)
    : h('div', { class: 'big', 'aria-hidden': 'true' }, view.profile.icon);
  const agenda = view.agenda.slice(0, 2);
  const pending = [...view.tasks.overdue, ...view.tasks.soon.filter((task) => !view.tasks.overdue.some((late) => late.id === task.id))];
  const day = h('section', { class: 'card kid-day' }, h('h3', {}, kt('Mi día')), h('time', { class: 'kid-clock', 'data-kid-clock': 'true', 'aria-label': kt('Hora local') }),
    ...[kt('Ahora'), kt('Luego')].map((label, i) => h('div', { class: 'kid-time' }, h('strong', {}, label), h('p', {}, agenda[i] ? `${agenda[i].title} · ${dateLabel(agenda[i].date)}${agenda[i].time ? ' · ' + agenda[i].time : ''}` : kt('Sin actividad apuntada')))),
    h('button', { type: 'button', class: 'primary', onClick: () => go('dia') }, kt('Ver mi día')), h('button', {type:'button', class:'primary', onClick:() => go('school')}, 'Janus School'));
  const weather = outfitCard(); weather.classList.add('kid-weather');
  const media = h('section', { class: 'card kid-media' }, h('h3', {}, kt('Ver')),
    h('p', { class: 'muted' }, kt('Solo vídeos aprobados por papá.')), videoTimeNotice(),
    view.videos.length ? h('div', { class: 'kid-video-grid' }, ...view.videos.slice(0, 4).map(video => h('button', { type: 'button', class: 'primary', onClick: () => { go('ver'); void openApprovedVideo(video.id); } }, video.label))) : h('p', {}, kt('Todavía no hay vídeos aprobados.')),
    h('button', { type: 'button', class: 'primary', onClick: () => go('ver') }, kt('Ver mis vídeos')), h('button', {type:'button', class:'primary', onClick:() => go('baile')}, kt('Baile')));
  const reminder = h('section', { class: 'card kid-reminders' }, h('h3', {}, kt('No olvides')),
    view.reminders.length ? h('ul', { class: 'list' }, ...view.reminders.slice(0, 4).map(item => h('li', {}, item.text))) : h('p', {}, kt('Sin recordatorios pendientes.')),
    view.reminders.length ? h('button', { type: 'button', class: 'primary', onClick: async () => { await api('POST', '/api/kid/reminders/ack', { keys: view.reminders.map(item => item.key) }); await load(); } }, kt('Vale, ya lo sé')) : null,
    pending.length ? h('button', { type: 'button', onClick: () => go('dia') }, kt('Tienes ')+pending.length+kt(' tareas próximas o pendientes')) : null,
    h('div', { class: 'kid-creature hero' }, stage, say),
    pet ? walk : null,
    pet ? h('button', { type: 'button', onClick: () => cheer(stage, pet, say) }, kt('Saludar a ')+pet.name) : null,
    h('button', { type: 'button', class: 'primary', onClick: () => go('chat') }, kt('Hablar conmigo')));
  const access = view.access;
  return [!access.allowed ? h('p', {class:'banner',role:'status'},kidNotice(access.message)) : access.warn ? h('p',{class:'banner',role:'status'},kidNotice(access.warn.message)) : null,
    h('div', {class:'kid-scene-toolbar'}, h('span', {}, kt(HOME_SCENES.find(([id]) => id === homeScene())[1])), h('button', {type:'button', class:'primary', onClick:openScreen}, kt('Mi pantalla'))),
    h('div', {class:'kid-home-grid'}, day, weather, kidDatesCard(), media, reminder)];
}

// Fechas calculadas con el día local que entrega Core; no son citas inventadas.
function kidDatesCard() {
  const now = new Date(String(view.today) + 'T00:00:00Z');
  const count = (month, day) => {
    if (!Number.isFinite(now.getTime())) return null;
    const y = now.getUTCFullYear();
    let date = Date.UTC(y, month - 1, day); if (date < now.getTime()) date = Date.UTC(y + 1, month - 1, day);
    return Math.round((date - now.getTime()) / 86400000);
  };
  const christmas = count(12,25), eve = count(12,24), sinterklaas = count(12,5), yearEnd = count(12,31), halloween = count(10,31);
  return h('section', {class:'card kid-dates'}, h('h3',{},kt('Fechas especiales')), christmas === null ? h('p',{},kt('Fecha pendiente de sincronizar.')) : h('div',{},h('strong',{class:'kid-count'},String(christmas)),h('p',{},kt('días para Navidad')),h('p',{class:'muted'},'Sinterklaas: '+sinterklaas+kt(' días')+' · '+kt('Nochebuena')+': '+eve+kt(' días')+' · '+kt('Fin de año')+': '+yearEnd+kt(' días')+' · Halloween: '+halloween+kt(' días'))));
}

// Al tocar a la criatura: salta, pone cara de fiesta, dice una de sus frases y la lee con la voz LOCAL (si ella lo tiene activado).
function cheer(button, pet, say) {
  const lines = Array.isArray(pet.catchphrases) && pet.catchphrases.length > 0 ? pet.catchphrases : [pet.catchphrase];
  const next = (Number(say.dataset.i ?? 0) + 1) % lines.length; // la portada muestra la frase 0; cada toque pasa a la siguiente
  say.dataset.i = String(next);
  const line = lines[next];
  say.textContent = `${pet.name}: «${line}»`;
  runApprovedCharacterGesture(button.querySelector('.janus-approved-stage'), 'saluda');
  speak(line);
}

function outfitCard() {
  const outfit = view.outfit;
  if (!outfit.configured) return h('section', { class: 'card' }, h('h3', {}, kt('🌤️ El tiempo')), h('p', { class: 'muted' }, kt('Pídele a papá que ponga dónde vives y te digo qué ropa llevar.')));
  if (!outfit.available) return h('section', { class: 'card' }, h('h3', {}, kt('🌤️ El tiempo')), h('p', { class: 'muted' }, outfit.message));
  const today = outfit.today;
  return h('section', { class: 'card' },
    h('h3', {}, kt('🌤️ Hoy en ')+outfit.place),
    today ? h('ul', { class: 'list' }, today.lines.map((line) => h('li', {}, h('span', { class: 'grow' }, line)))) : h('p', { class: 'muted' }, kt('No tengo el tiempo de hoy.')),
    today && today.wear.length > 0 ? h('p', {}, h('strong', {}, kt('Ponte: ')), today.wear.join(', '), today.bring.length > 0 ? kt(' · Lleva: ')+today.bring.join(', ') : '') : null,
    outfit.tomorrow ? h('p', { class: 'muted' }, kt('Mañana: ')+outfit.tomorrow.summary) : null,
    h('small', { class: 'muted' }, outfit.attribution));
}

// Chat (persistente: no se reconstruye al refrescar datos para no perder lo escrito ni los adjuntos)
function tabChat() {
  if (!chat) chat = buildChat();
  setTimeout(() => { chat.msgs.scrollTop = chat.msgs.scrollHeight; }, 0);
  return chat.root;
}

function buildChat() {
  const msgs = h('div', { class: 'msgs', role: 'log', 'aria-live': 'polite' });
  const pet = creature();
  const add = (who, text) => {
    const bubble = h('div', { class: `msg ${who}` }, text);
    msgs.append(who === 'pet' && pet ? h('div', { class: 'petrow' }, h('span', { class: 'mini', 'aria-hidden': 'true' }, createApprovedStage(pet.id, { compact: true })), bubble) : bubble);
    msgs.scrollTop = msgs.scrollHeight;
  };
  add('pet', pet ? kt('¡Hola, ')+view.profile.displayName+kt('! Soy ')+pet.name+kt('. ¿De qué hablamos?') : kt('¡Hola, ')+view.profile.displayName+kt('! Tu criatura aún no está disponible. ¿De qué hablamos?'));
  const attachHost = h('div');
  const input = h('input', { type: 'text', placeholder: kt('Escribe o dicta…'), maxlength: '500', autocomplete: 'off', 'aria-label': kt('Mensaje') });
  const send = h('button', { type: 'submit', class: 'primary' }, kt('Enviar'));
  const mic = micButton(input);
  const form = h('form', { class: 'composer' }, attachHost, h('div', { class: 'row' }, input, mic, send));
  const attach = mountAttachMenu({ host: attachHost, profile: 'kid', uploadUrl: '/api/kid/attachments', headers: () => ({ authorization: `Bearer ${token}` }) });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    const attachments = attach.getAttachments();
    const scans = attach.getScans();
    add('kid', attachments.length + scans.length > 0 ? `${text}  📎${attachments.length + scans.length}` : text);
    input.value = '';
    send.disabled = true;
    const body = { text, ...(attachments.length + scans.length > 0 ? { attachments: attachments.map((item) => item.id), scans: scans.map((item) => ({ raw: item.raw, ...(item.format ? { format: item.format } : {}) })) } : {}) };
    const result = await api('POST', '/api/kid/chat', body);
    attach.clear();
    send.disabled = false;
    if (result.status === 200) {
      add('pet', kidNotice(result.body.reply));
      speak(kidNotice(result.body.reply));
      if (result.body.blocked === 'access') showLock(result.body.reply);
    } else add('pet', kidError(result.body.error) || kt('Uy, no pude responder. ¿Lo intentamos otra vez?'));
  });
  // Un único rostro 3D para toda la conversación; no montar un WebGL por burbuja.
  const face = pet ? h('div', { class: 'kid-chat-character' },
    createApprovedStage(pet.id, { requiredClips: ['idle', 'saluda', 'habla'] })) : null;
  const root = h('div', { class: 'chat' }, face, h('div', { class: 'card' }, msgs), form);
  return { root, msgs, localize:()=>{input.placeholder=kt('Escribe o dicta…');input.setAttribute('aria-label',kt('Mensaje'));send.textContent=kt('Enviar');mic.setAttribute('aria-label',kt('Hablar en vez de escribir'));} };
}

function tabDia() {
  const out = [];
  const agendaInput = h('input', { type: 'text', placeholder: kt('Ej.: el sábado tengo el cumple de mi prima'), maxlength: '120', 'aria-label': kt('Apuntar en mi agenda') });
  const agendaMsg = h('p', { class: 'err', role: 'alert' });
  const agendaForm = h('form', { class: 'row' }, agendaInput, micButton(agendaInput), h('button', { type: 'submit', class: 'primary' }, kt('Apuntar')));
  agendaForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!agendaInput.value.trim()) return;
    const result = await api('POST', '/api/kid/agenda', { text: agendaInput.value });
    if (result.status === 201) { flash(kt('¡Apuntado! Te lo recordaré. ✨')); await load(); } else agendaMsg.textContent = kidError(result.body.error) || kt('No pude apuntarlo.');
  });
  out.push(h('section', { class: 'card' },
    h('h2', {}, kt('📅 Mi agenda')),
    view.agenda.length === 0 ? h('p', { class: 'muted' }, kt('Todavía no hay nada. ¡Apunta algo!')) : h('ul', { class: 'list' }, view.agenda.map((item) => h('li', {},
      h('span', { class: 'grow' }, h('strong', {}, item.title), h('br'), h('small', {}, `${dateLabel(item.date)}${item.time ? ` · ${item.time}` : ''}${item.with ? ` · ${item.with.label} con ${item.with.name}${item.with.organization ? ` (${item.with.organization})` : ''}` : ''}`)),
      h('button', { type: 'button', 'aria-label': `Ya pasó: ${item.title}`, onClick: async () => { await api('POST', `/api/kid/agenda/${item.id}/done`, {}); await load(); } }, '✔')))),
    agendaForm, agendaMsg));

  const lateIds = new Set(view.tasks.overdue.map((task) => task.id));
  const taskInput = h('input', { type: 'text', placeholder: kt('Ej.: terminar el dibujo'), maxlength: '100', 'aria-label': kt('Nueva tarea') });
  const taskDue = h('input', { type: 'date', 'aria-label': 'Para qué día' });
  const taskMsg = h('p', { class: 'err', role: 'alert' });
  const taskForm = h('form', { class: 'row' }, taskInput, taskDue, h('button', { type: 'submit', class: 'primary' }, kt('Añadir')));
  taskForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!taskInput.value.trim()) return;
    const result = await api('POST', '/api/kid/tasks', { title: taskInput.value, ...(taskDue.value ? { due: taskDue.value } : {}) });
    if (result.status === 201) { flash(kt('Tarea añadida.')); await load(); } else taskMsg.textContent = kidError(result.body.error || 'No pude añadirla.');
  });
  out.push(h('section', { class: 'card' },
    h('h2', {}, kt('✏️ Mis tareas')),
    view.tasks.all.length === 0 ? h('p', { class: 'muted' }, kt('¡Nada pendiente! 🎉')) : h('ul', { class: 'list' }, view.tasks.all.map((task) => h('li', { style: 'align-items:flex-start;flex-wrap:wrap' },
      h('label', { class: 'check grow' },
        h('input', { type: 'checkbox', onChange: async (event) => { const result = await api('POST', `/api/kid/tasks/${task.id}/status`, { status: 'hecha' }); if(result.status===200){ flash(kt('¡Bien hecho!')); await load(); } else { event.target.checked=false; flash(kidError(result.body.error) || kt('No pude guardar la tarea.')); } } }),
        h('span', {}, task.title, task.due ? h('small', {}, ' · '+dateLabel(task.due)+(lateIds.has(task.id)?kt(' (¡ya pasó!)'):'')) : null)),
      task.steps && task.steps.length > 0 ? h('ul', { class: 'list', style: 'inline-size:100%' }, task.steps.map((step, index) => h('li', {},
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: step.done, onChange: async () => { await api('POST', `/api/kid/tasks/${task.id}/step`, { index }); await load(); } }), h('span', { class: step.done ? 'done' : '' }, step.text))))) : null))),
    taskForm, taskMsg));

  const projectInput = h('input', { type: 'text', placeholder: kt('Ej.: maqueta del sistema solar'), maxlength: '60', 'aria-label': kt('Nuevo proyecto') });
  const projectForm = h('form', { class: 'row' }, projectInput, h('button', { type: 'submit', class: 'primary' }, kt('Crear')));
  projectForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!projectInput.value.trim()) return;
    const result = await api('POST', '/api/kid/projects', { title: projectInput.value });
    if (result.status === 201) { flash(kt('Proyecto creado.')); await load(); }
  });
  out.push(h('section', { class: 'card' },
    h('h2', {}, kt('🧩 Mis proyectos')),
    view.projects.length === 0 ? h('p', { class: 'muted' }, kt('Aquí van tus proyectos del cole o los tuyos.')) : h('ul', { class: 'list' }, view.projects.map((project) => h('li', { style: 'display:grid' },
      h('strong', {}, `${project.emoji ?? '🧩'} ${project.title}`),
      h('div', { class: 'bar', role: 'progressbar', 'aria-valuenow': String(project.progress.percent), 'aria-valuemin': '0', 'aria-valuemax': '100' }, h('i', { style: `inline-size:${project.progress.percent}%` })),
      h('small', {}, project.progress.done+kt(' de ')+project.progress.total+kt(' tareas'))))),
    projectForm));
  return out;
}

// Solo la lista aprobada por el tutor; volver a comprobar el ID concreto en Core antes de reproducir.
let mediaSelection = 0;
function isMediaTab() { return tab === 'ver' || tab === 'baile'; }
function stopPlayer() { mediaSelection++; player = null; }
async function openApprovedVideo(videoId) {
  const selection = ++mediaSelection;
  try {
    const check = await api('POST', '/api/kid/media', { text: 'ponme youtube' });
    if (!isMediaTab() || selection !== mediaSelection) return;
    const approved = check.status === 200 && check.body.status === 'allow' && Array.isArray(check.body.videos)
      ? check.body.videos.find((video) => video.id === videoId) : null;
    if (approved) { player = approved; renderMain(); return; }
    stopPlayer();
    flash(check.body.status === 'allow' ? kt('Este vídeo ya no está en la lista aprobada.') : check.body.message || kt('Ahora no se puede.'));
    if (check.body.status === 'blocked') showLock(check.body.message);
  } catch {
    if (!isMediaTab() || selection !== mediaSelection) return;
    stopPlayer(); flash(kt('No pude comprobar la lista de papá. Inténtalo de nuevo.'));
  }
}

function videoTimeNotice() {
  const access = view.mediaAccess;
  return h('p',{class:'muted','data-kid-video-time':'true'},access?.allowed === false ? kidNotice(access.message) : Number.isFinite(access?.minutesLeft) ? kt('Tiempo disponible para vídeos: ')+access.minutesLeft+' min' : kt('Tiempo de vídeo pendiente de comprobar.'));
}

function tabVer() {
  const out = [];
  const dance = tab === 'baile';
  // Clasificación únicamente por etiquetas de la lista del tutor, nunca por búsqueda externa.
  const videos = dance ? view.videos.filter(video => /baile|bailar|dance|dans|coreograf|k.pop/i.test(video.label)) : view.videos;
  if (player) {
    out.push(h('section', { class: 'card' },
      h('h2', {}, player.label),
      h('div', { class: 'player' }, h('iframe', { src: player.embedUrl, title: player.label, allow: 'encrypted-media; picture-in-picture', referrerpolicy: 'strict-origin-when-cross-origin', sandbox: 'allow-scripts allow-same-origin allow-presentation', allowfullscreen: true, loading: 'lazy' })),
      h('button', { type: 'button', onClick: () => { stopPlayer(); renderMain(); } }, kt('Cerrar el vídeo'))));
  }
  out.push(h('section', { class: 'card' },
    h('h2', {}, dance ? kt('Baile') : kt('Vídeos para ti')), videoTimeNotice(),
    videos.length === 0
      ? h('p', { class: 'muted' }, dance ? kt('Aún no hay vídeos de baile aprobados.') : kt('Papá todavía no ha elegido vídeos.'))
      : h('ul', { class: 'list' }, videos.map((video) => h('li', {}, h('button', { type: 'button', class: 'vid', onClick: () => { void openApprovedVideo(video.id); } }, h('span', {}, video.label))))),
    h('p', { class: 'muted' }, kt('Solo puedes abrir los vídeos que papá ha aprobado.'))));
  return out;
}

// Escuela: una instrucción visible cada vez, lectura repetible y sin cronómetro.
async function answerSchool(lesson,index) {
  if (schoolAnswerPending || schoolCorrect || !view) return;
  const request = ++schoolRequest; schoolAnswerPending=true; renderMain();
  const result=await api('POST','/api/kid/school/answer',{id:lesson.id,answer:index});
  if(request!==schoolRequest || tab!=='school' || schoolLesson!==lesson.id || !view)return;
  schoolAnswerPending=false;
  if(result.status===200 && result.body.status==='answered') { schoolCorrect=result.body.correct===true;schoolFeedback=result.body.message;lesson.progress=result.body.progress;school.goal=result.body.goal; }
  else { schoolFeedback=result.body.message || result.body.error || kt('No pude comprobar la respuesta. Inténtalo otra vez.'); }
  renderMain();
}
async function loadSchool() {
  const request = ++schoolRequest;
  school = { status: 'loading' };
  const result = await api('GET', '/api/kid/school');
  if (request !== schoolRequest || tab !== 'school' || !view) return;
  school = result.status === 200 ? result.body : { status: 'unavailable', message: kt('No pude cargar los ejercicios. Inténtalo otra vez.') };
  renderMain();
}

function tabSchool() {
  const back = h('button', {type:'button', onClick:() => { schoolRequest++; schoolFocus = false; schoolLesson = null; schoolStep = 0; schoolFeedback = ''; schoolCorrect = false; schoolAnswerPending = false; renderMain(); }}, kt('Elegir otro ejercicio'));
  const header = h('h2', {}, 'Janus School');
  if (!school || school.status === 'loading') return h('section', {class:'card'}, header, h('p', {role:'status'}, kt('Cargando ejercicios…')));
  if (school.status !== 'available') return h('section', {class:'card'}, header, h('p', {role:'status'}, kidNotice(school.message) || kt('Ejercicios no disponibles.')), h('button', {type:'button', onClick:() => { void loadSchool(); renderMain(); }}, kt('Reintentar')));
  if (!Array.isArray(school.techniques) || !school.techniques.length) return h('section', {class:'card'}, header, h('p', {role:'status'}, kt('No hay ejercicios disponibles todavía.')), h('button', {type:'button', onClick:() => { void loadSchool(); renderMain(); }}, kt('Reintentar')));
  const lesson = school.techniques.find(item => item.id === schoolLesson);
  if (!lesson) {
    const subjects = [...new Set(school.techniques.map(item => item.subject || 'Matemáticas'))];
    const openExercise = item => {
      schoolLesson = item.id;
      schoolStep = 0;
      schoolFeedback = '';
      schoolCorrect = false;
      schoolAnswerPending = false;
      renderMain();
    };
    const goalLesson = school.techniques.find(item => item.id === school.goal?.lessonId);
    const review = school.techniques.filter(item => item.progress?.attempts > 0 && item.progress.correct === 0);
    const lessonButton = item => h('button', { type: 'button', class: 'primary', onClick: () => openExercise(item) },
      item.title, item.progress?.correct > 0 ? kt(' · Practicado') : '');
    const assigned = (view.tasks?.all || []).filter(item => item.createdBy === 'parent');
    return h('section',{class:'card'},header,h('p',{},kt('Elige una materia y practica a tu ritmo.')),
      goalLesson ? h('section', {}, h('h3', {}, kt(school.goal.completed ? 'Objetivo completado' : 'Mi objetivo')), lessonButton(goalLesson)) : null,
      review.length ? h('section', {}, h('h3', {}, kt('Para volver a practicar')), ...review.map(lessonButton)) : null,
      assigned.length ? h('div',{},h('h3',{},kt('Mis ejercicios de casa')), ...assigned.map(item=>h('button',{type:'button',onClick:()=>go('dia')},item.title))) : null,
      ...subjects.map(subject => h('section',{class:'kid-school-subject'},h('h3',{},subject),
        ...school.techniques.filter(item => (item.subject || 'Matemáticas') === subject).map(lessonButton))));
  }
  const done = schoolStep >= lesson.steps.length;
  const instruction = done ? (lesson.check ? lesson.check.question : kt('Has llegado al final. Gracias por practicar.')) : lesson.steps[schoolStep];
  return h('section', {class:'card kid-school-card'}, header, h('h3', {}, lesson.title),
    h('button', {type:'button', 'aria-pressed':String(schoolFocus), onClick:() => { schoolFocus = !schoolFocus; renderMain(); }}, schoolFocus ? kt('Salir de concentración') : kt('Concentrarme')),
    h('p', {class:'muted'}, done ? (lesson.check && !schoolCorrect ? kt('Comprueba lo aprendido') : kt('Ejercicio terminado')) : kt('Paso ') + (schoolStep + 1) + kt(' de ') + lesson.steps.length),
    !done && schoolStep === 0 ? h('p', {}, kt('Materiales: ') + lesson.materials.join(', ')) : null,
    h('p', {class:'kid-school-instruction', 'aria-live':'polite'}, instruction),
    lesson.reading && !done ? h('div',{class:'kid-school-reading'},h('strong',{lang:lesson.reading.lang},lesson.reading.text), h('button',{type:'button',disabled:!prefs.speak,onClick:()=>speak(lesson.reading.text,.75,lesson.reading.lang)},kt('Escuchar la palabra'))) : null,
    done && lesson.check ? h('div',{class:'kid-school-options'},...lesson.check.options.map((option,index)=>h('button',{type:'button',class:'primary',disabled:schoolAnswerPending||schoolCorrect,onClick:()=>void answerSchool(lesson,index)},option)),h('p',{role:'status'},schoolFeedback),
      !schoolAnswerPending && !schoolCorrect ? h('button',{type:'button',onClick:()=>{schoolStep=0;schoolFeedback='';renderMain();}},kt('Repasar')) : null) : null,
    lesson.source ? h('small',{class:'muted'},kt('Fuente: ')+lesson.source) : null,
    h('div', {class:'row'},
      h('button', {type:'button', disabled:!prefs.speak, onClick:() => speak(instruction)}, kt('Oír otra vez')),
      h('button', {type:'button', disabled:!prefs.speak, onClick:() => speak(instruction, .75)}, kt('Más despacio')),
      !done ? h('button', {type:'button', disabled:schoolStep === 0, onClick:() => { schoolStep--; renderMain(); }}, kt('Anterior')) : null,
      !done ? h('button', {type:'button', class:'primary', onClick:() => { schoolStep++; renderMain(); }}, schoolStep + 1 === lesson.steps.length ? kt('Terminar') : kt('Siguiente')) : null),
    back);
}

function tabCasa() {
  const status = h('p', { class: 'muted', role: 'status', 'aria-live': 'polite' });
  async function run(text) {
    status.textContent = '…';
    const result = await api('POST', '/api/kid/home', { text });
    status.textContent = result.body.message || result.body.summary || result.body.error || (result.status === 200 && result.body.status === 'done' ? kt('Acción confirmada.') : kt('No pude confirmar la acción.'));
    if (result.body.status === 'blocked') showLock(result.body.message);
  }
  const input = h('input', { type: 'text', placeholder: kt('Ej.: apaga la luz de la cama'), maxlength: '120', 'aria-label': kt('Qué quieres hacer en la casa') });
  const form = h('form', { class: 'row' }, input, micButton(input), h('button', { type: 'submit', class: 'primary' }, kt('Hacer')));
  form.addEventListener('submit', (event) => { event.preventDefault(); if (input.value.trim()) { run(input.value); input.value = ''; } });
  const quick = [[kt('💡 Prende la luz'), 'prende la luz'], [kt('🌙 Apaga la luz'), 'apaga la luz'], [kt('🌀 Enciende el ventilador'), 'enciende el ventilador'], [kt('🥵 Hace calor: apaga la calefacción'), 'apaga la calefacción']];
  return [h('section', { class: 'card' },
    h('h2', {}, kt('🏠 La casa')),
    view.home.enabled ? null : h('p', { class: 'banner' }, kt('Papá todavía no ha activado la casa para ti.')),
    h('div', { class: 'quick' }, quick.map(([label, command]) => h('button', { type: 'button', disabled: !view.home.enabled, onClick: () => run(command) }, kt(label)))),
    form, status,
    view.home.devices.length > 0 ? h('p', { class: 'muted' }, kt('Puedo ayudarte con: ')+view.home.devices.join(', ')+'.') : null,
    h('p', { class: 'muted' }, kt('Las puertas, las alarmas y la cocina nunca las toco: eso es de papá.')))];
}

function tabCosas() {
  const out = [];
  out.push(h('section', { class: 'card' }, h('h2', {}, kt('👼 Ángel Guardián')),
    h('p', { class: 'muted' }, kt('El botón rojo SOS avisa a papá con tu ubicación. Aquí puedes practicar sin avisar a nadie: qué hacer si alguien de casa se desmaya, si te siguen en la calle y cómo defenderte.')),
    h('button', { type: 'button', class: 'primary', onClick: () => guardian?.practice() }, kt('Practicar'))));
  const input = h('input', { type: 'text', placeholder: kt('Ej.: Minecraft'), maxlength: '30', 'aria-label': kt('Nuevo interés') });
  const form = h('form', { class: 'row' }, input, h('button', { type: 'submit', class: 'primary' }, kt('Añadir')));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!input.value.trim()) return;
    const result = await api('POST', '/api/kid/interests', { label: input.value });
    if (result.status === 201) { flash(kt('¡Anotado! ⭐')); await load(); }
  });
  out.push(h('section', { class: 'card' },
    h('h2', {}, kt('⭐ Lo que me gusta')),
    h('div', { class: 'chips' }, view.interests.map((item) => h('span', { class: 'chip' }, item.label))),
    form));
  out.push(h('section', { class: 'card' },
    h('h2', {}, kt('🎈 Planes y ofertas para ti')),
    view.feed.length === 0 ? h('p', { class: 'muted' }, kt('Cuando papá apruebe planes, ofertas o pelis, aparecerán aquí.')) : h('ul', { class: 'list' }, view.feed.map((item) => h('li', { style: 'display:grid' },
      h('strong', {}, kt(FEED_LABEL[item.kind] ?? item.kind)+' · '+item.title),
      h('small', {}, [item.place, item.from ? kt('desde ')+dateLabel(item.from) : null, item.until ? kt('hasta ')+dateLabel(item.until) : null, item.priceCents !== undefined ? euros(item.priceCents) : null].filter(Boolean).join(' · '))))),
    h('p', { class: 'muted' }, kt('Papá mira todo esto antes de que lo veas. 💜'))));
  return out;
}

// ── Personalizar (lo que ELLA puede cambiar) ────────────────────────────────────────────────────────────────
function updateKidClock() {
  const clock = mainEl.querySelector('[data-kid-clock]');
  if (!clock) return;
  const now = new Date();
  clock.dateTime = now.toISOString();
  clock.textContent = new Intl.DateTimeFormat(kidLocale(), { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' }).format(now);
}

// Selección de escena persistente en el dispositivo, sin crear otra PWA ni otro perfil.
// No afirmar que existe un decorado GLB cuando aún no está aprobado/disponible.
function openScreen() {
  if (!view || document.querySelector('[data-kid-screen]')) return;
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': kt('Mi pantalla'), 'data-kid-screen': 'true' });
  let selected = homeScene();
  const auto = h('input', {type:'checkbox'}); auto.checked = prefs.autoScene === true;
  const sceneButtons = h('div', { class: 'chips kid-scene-options' }, ...HOME_SCENES.map(([id, label]) =>
    h('button', { type: 'button', 'aria-pressed': String(id === selected), onClick: (event) => {
      selected = id;
      sceneButtons.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button === event.currentTarget)));
    } }, kt(label))));
  sheet.append(h('div', {}, h('h2', {}, kt('Mi pantalla')), h('p', {}, kt('Elige tu escena.')), sceneButtons,
    h('label',{class:'kid-auto-scene'},auto,kt(' Cambiar de escena según la actividad')),
    h('p', {class:'muted'}, kt('Tu elección se guarda. El decorado 3D definitivo estará disponible cuando se incorpore el modelo aprobado.')),
    h('div', {class:'row'},
      h('button', {type:'button', class:'primary', onClick: () => { prefs.scene = selected; prefs.autoScene = auto.checked; savePrefs(); sheet.remove(); renderMain(); }}, kt('Guardar')),
      h('button', {type:'button', onClick:() => { sheet.remove(); openProfile(); }}, kt('Cambiar color y criatura')),
      h('button', {type:'button', onClick:() => sheet.remove()}, kt('Cancelar')))));
  document.body.append(sheet);
}

function openProfile() {
  const draft = { ...view.profile };
  const name = h('input', { type: 'text', value: draft.displayName, maxlength: '20', 'aria-label': kt('Mi nombre') });
  const error = h('p', { class: 'err', role: 'alert' });
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': kt('Personalizar') });
  const icons = h('div', { class: 'icons' }, ICONS.map((icon) => h('button', { type: 'button', 'aria-pressed': String(icon === draft.icon), 'aria-label': kt('Icono ')+icon, onClick: (event) => { draft.icon = icon; icons.querySelectorAll('button').forEach((button) => button.setAttribute('aria-pressed', String(button === event.currentTarget))); } }, icon)));
  const themes = h('div', { class: 'themes' }, Object.entries(THEMES).map(([id, color]) => h('button', { type: 'button', style: `background:${color}`, 'aria-label': kt('Color ')+id, 'aria-pressed': String(id === draft.theme), onClick: (event) => { draft.theme = id; themes.querySelectorAll('button').forEach((button) => button.setAttribute('aria-pressed', String(button === event.currentTarget))); } })));
  const creatures = h('div', { class: 'creatures' }, (view.creatures ?? []).map((item) => h('button', { type: 'button', 'aria-pressed': String(item.id === draft.companionId), onClick: (event) => { draft.companionId = item.id; creatures.querySelectorAll('button').forEach((button) => button.setAttribute('aria-pressed', String(button === event.currentTarget))); } }, createApprovedStage(item.id, { compact: true }), h('strong', {}, item.name), h('small', {}, item.catchphrase))));
  sheet.append(h('div', {},
    h('h2', {}, kt('Hazlo tuyo')),
    h('label', {}, kt('Mi nombre'), name), h('p', {}, kt('Mi icono')), icons, h('p', {}, kt('Mi color')), themes, h('p', {}, kt('Elige tu criatura')), creatures, error,
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'primary', onClick: async () => {
        const result = await api('PUT', '/api/kid/profile', { displayName: name.value, icon: draft.icon, theme: draft.theme, companionId: draft.companionId });
        if (result.status === 200) { sheet.remove(); chat = null; await load(); flash(kt('¡Listo! Ahora es todo tuyo. 🌈')); } else error.textContent = kidError(result.body.error) || kt('No pude guardarlo.');
      } }, kt('Guardar')),
      h('button', { type: 'button', onClick: () => sheet.remove() }, kt('Cancelar')))));
  document.body.append(sheet);
}

// ── Zona de padres (PIN) ────────────────────────────────────────────────────────────────────────────────────
function openParent() {
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Zona de padres' });
  const body = h('div');
  sheet.append(body);
  let timer = 0;
  const close = () => { clearTimeout(timer); sheet.remove(); };
  const pin = h('input', { type: 'password', class: 'pin', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '8', autocomplete: 'off', 'aria-label': 'PIN de padres' });
  const error = h('p', { class: 'err', role: 'alert' });
  const form = h('form', { class: 'pair', style: 'min-block-size:0;padding:8px' },
    h('h2', {}, kt('🔒 Zona de padres')), h('p', { class: 'muted' }, kt('Escribe el PIN.')), pin, error,
    h('div', { class: 'row' }, h('button', { type: 'submit', class: 'primary' }, kt('Entrar')), h('button', { type: 'button', onClick: close }, kt('Volver'))));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const result = await api('POST', '/api/kid/parent/unlock', { pin: pin.value });
    pin.value = '';
    if (result.status !== 200) { error.textContent = kidError(result.body.error || 'No se pudo abrir.'); return; }
    const unlockToken = result.body.unlockToken;
    timer = setTimeout(close, Math.max(10_000, new Date(result.body.expiresAt).getTime() - Date.now()));
    const host = h('div');
    body.replaceChildren(host);
    mountKidParentPanel(host, { mode: 'pin', onClose: close, request: (method, path, payload) => api(method, path, payload, { 'x-janus-parent-unlock': unlockToken }) });
    // Importación offline de originales verificados, solo después de validar PIN.
    host.append(createApprovedAssetControls({ family: 'kendra' }));
  });
  body.append(form);
  document.body.append(sheet);
  pin.focus();
}

// ── Actividad (tiempo por actividad, avisos antes del corte) ───────────────────────────────────────────────
function currentCategory() {
  if (!view || document.visibilityState !== 'visible') return null;
  if (tab === 'chat') return 'chat';
  if (isMediaTab() && player) return 'youtube';
  if (tab === 'cosas') return 'interests';
  if (tab === 'dia' || tab === 'school') return 'school';
  return null;
}

function updateUsageDisplay() {
  const badge = topEl?.querySelector('[data-kid-usage]');
  if(badge && Number.isFinite(view?.usage?.limitedMinutes)) badge.textContent = kt('Tiempo de ocio: ') + Math.round(view.usage.limitedMinutes) + ' min';
  for(const node of mainEl.querySelectorAll('[data-kid-video-time]')) node.textContent = videoTimeNotice().textContent;
}
async function heartbeat() {
  updateKidClock();
  const category = currentCategory();
  if (!category) return;
  const requestedToken = token;
  const result = await api('POST', '/api/kid/activity', { category, seconds: 30 });
  if (!view || requestedToken !== token || category !== currentCategory()) return;
  if (result.status !== 200 || !result.body.access) {
    if(category==='youtube' && player){ stopPlayer(); renderMain(); flash(kt('No pude comprobar el permiso del vídeo.')); }
    return;
  }
  const access = result.body.access;
  if (result.body.usage) view.usage = result.body.usage;
  if(category==='youtube')view.mediaAccess=access;
  updateUsageDisplay();
  if (!access.allowed) { stopPlayer(); schoolFocus = false; if (tab === 'school') { schoolRequest++; school = { status:'blocked', message:access.message }; schoolLesson = null; } if(tab!=='chat')renderMain(); showLock(access.message); return; }
  const next = access.warn ? access.warn.message : '';
  if (next !== warnText) { warnText = next; if (tab !== 'chat' && !(category==='youtube' && player)) renderMain(); }
}

async function start() {
  if (!token) { renderPair(); return; }
  await load();
  if (token) void window.JanusCharacterSync?.sync?.();
}

registerWithAutoUpdate('/sw.js'); // se actualiza sola en un momento tranquilo (orden del Founder, 24-nov-2026)
setInterval(heartbeat, 30_000);
setInterval(() => { if (document.visibilityState === 'visible' && view && tab !== 'chat') load(); }, 5 * 60_000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && token) load(); });
// Personajes 3D: la tablet recibe solo lo que el Founder aprobó (y retira lo que luego rechace).
configureCharacterSync({ audience: 'kid', headers: () => (token ? { authorization: `Bearer ${token}` } : {}) });
void initApprovedPresence();
void mountIcons3d(document.body); // misma iconografía 3D que la dashboard del Founder
start();
