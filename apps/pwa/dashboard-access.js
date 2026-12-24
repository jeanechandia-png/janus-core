import { mountAppInstall } from './app-install.js';
import { mountAssistantVoiceControls, selectFounderFigure, selectedFounderFigure } from './assistant-voice.js';
import './knowledge-review.js';
import { currentLanguage, mountLanguageButtons, uiLabel } from './language-buttons.js';
import { authFailure, authHeaders, autoEntryAllowed, coreAnswers, forgetSession, loadDeviceKey, sessionToken, signIn } from './founder-session.js';
import { mountTeamPanel } from './team-panel.js';
import { mountApprovalChip } from './approval-chip.js';
import { createApprovedStage, createApprovedAssetControls, hasApprovedCharacterMotion, initApprovedPresence, openApprovedStageDialog } from './approved-presence.js';
import { configureCharacterSync, createCharacterLibraryPanel, syncCharacters } from './character-sync.js';
import { registerWithAutoUpdate } from './pwa-update.js';
import { mountFounderHomeData } from './founder-home-data.js';
import { mountFounderAgenda } from './founder-agenda.js';
import { mountFounderCasa } from './founder-casa.js';
import { mountFounderEcosystem } from './founder-ecosystem.js';
import { selectedAssistantVoice } from './assistant-voice.js';
import { createJanusLive } from './janus-live.js';

// Core owns the session. This adds approved medallions to the ACTUAL A/B header,
// not a second navigation bar floating over Janus or Kendra's 3D scene.
const back = encodeURIComponent(location.pathname === '/dashboard/b' ? '/dashboard/b' : '/dashboard/a');
const controls = document.createElement('div');
controls.className = 'janus-header-tools';
controls.setAttribute('aria-label', uiLabel('founder', 'headerTools'));
const languageControl = document.createElement('div');
languageControl.className = 'janus-language-switch';
controls.append(languageControl);
// «Mi equipo»: tarjeta con una lucecita por colaborador; al tocarla se abre «¿Cómo va el equipo?» (/work/team).
// Tablet/escritorio: en la cabecera (la rejilla aprobada no se toca). Teléfono: tarjeta en la columna.
const teamText = {
  es: { close: 'Cerrar', full: 'Ver el detalle del equipo', signin: 'Toca «Identificarme» para ver a tu equipo.', unavailable: 'Ahora no se puede leer el estado del equipo. Se reintenta solo.', states: { working: 'Trabajando', unconfirmed: 'Sesión abierta, sin señal', paused: 'En pausa', online: 'Conectado', offline: 'Desconectado' },
    since: (t) => `desde las ${t}`, seen: (m) => `visto hace ${m} min`, attention: (n) => (n === 1 ? '1 asunto requiere atención' : `${n} asuntos requieren atención`) },
  nl: { close: 'Sluiten', full: 'Teamdetails bekijken', signin: 'Log in om je team te zien.', unavailable: 'De teamstatus is nu niet beschikbaar. We proberen het vanzelf opnieuw.', states: { working: 'Aan het werk', unconfirmed: 'Sessie open, geen signaal', paused: 'Gepauzeerd', online: 'Online', offline: 'Offline' },
    since: (t) => `sinds ${t}`, seen: (m) => `${m} min geleden gezien`, attention: (n) => (n === 1 ? '1 punt vraagt aandacht' : `${n} punten vragen aandacht`) },
};
const team = mountTeamPanel({
  back: location.pathname === '/dashboard/b' ? '/dashboard/b' : '/dashboard/a',
  labels: () => ({
    title: uiLabel('founder', 'team'),
    open: uiLabel('founder', 'teamOpen'),
    empty: uiLabel('founder', 'teamEmpty'),
    ...teamText[currentLanguage('founder')],
  }),
});
controls.prepend(team.compact);
// «Aprobar»: visible solo si hay acciones en pausa esperando la decisión del CEO (cola de aprobaciones existente).
const approvals = mountApprovalChip();
// Janus acaba de pedir algo en el chat: «Aprobar» aparece enseguida, sin esperar al siguiente repaso.
window.addEventListener('janus:core-answer', () => setTimeout(() => void approvals.refresh(), 900));
controls.prepend(approvals.element);
// El CTA de la portada real abre esta misma cola, nunca las decisiones ficticias del preview.
document.addEventListener('click', event => {
  if(!event.target.closest?.('[data-live-approvals], .jh-shell [data-go="janus/aprob"]'))return;
  event.preventDefault(); event.stopPropagation(); approvals.open();
},true);
const menu = document.createElement('details');
menu.className = 'janus-access-menu';
const summary = document.createElement('summary');
summary.textContent = '☰';
summary.setAttribute('aria-label', uiLabel('founder', 'accessMenu'));
summary.title = uiLabel('founder', 'accessTitle');
menu.append(summary);
const accessList = document.createElement('nav');
accessList.className = 'janus-access-links';
accessList.setAttribute('aria-label', uiLabel('founder', 'accessTitle'));
const links = [
  ['signIn', `/?returnTo=${back}#approvals`],
  ['controls', '/'],
  ['kidApp', '/kendra'],
  ['prayers', '#oraciones'],
];
const linkNodes = new Map();
for (const [key, href] of links) {
  const a = document.createElement('a');
  a.textContent = uiLabel('founder', key);
  a.href = href;
  if (key === 'signIn') a.setAttribute('data-founder-inline', '');
  accessList.append(a);
  linkNodes.set(key, a);
}
const install = document.createElement('button');
install.type = 'button';
install.textContent = uiLabel('founder', 'install');
install.setAttribute('data-app-install', '');
accessList.append(install);
// La figura es solo el aspecto. La voz se elige aparte, en «Voz de Janus»: cambiar de robot nunca cambia quién habla.
const nexoChoice = selectedFounderFigure;
const robot = document.createElement('button');
robot.type = 'button'; robot.textContent = 'JANUS 02 NEXO · 3D';
robot.addEventListener('click', () => {
  menu.open = false;
  const dialog = document.createElement('dialog'); dialog.className = 'janus-3d-dialog';
  const title = document.createElement('h2'); title.textContent = 'JANUS · 02 NEXO';
  const close = document.createElement('button'); close.type = 'button'; close.textContent = uiLabel('founder', 'closeRobot');
  close.addEventListener('click', () => dialog.close());
  const choices = document.createElement('div'); choices.className = 'janus-nexo-choice';
  const stage = document.createElement('div');
  let selected = nexoChoice();
  const paint = () => {
    title.textContent = selected === 'nexo-femenino' ? 'MELANIE · NEXO' : 'JANUS · 02 NEXO';
    choices.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.nexo === selected)));
    stage.replaceChildren(createApprovedStage(selected));
  };
  for (const [id,label] of [['nexo-masculino','Janus NEXO'],['nexo-femenino','Melanie NEXO']]) {
    const button = document.createElement('button'); button.type = 'button'; button.dataset.nexo = id; button.textContent = label;
    button.addEventListener('click', () => { selectFounderFigure(id); selected = nexoChoice(); paint(); });
    choices.append(button);
  }
  dialog.append(title, choices, stage); paint();
  if (sessionToken()) dialog.append(createApprovedAssetControls({ family: 'janus' }), createCharacterLibraryPanel({ openStage: openApprovedStageDialog }));
  dialog.append(close);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog); dialog.showModal();
  void initApprovedPresence();
});
accessList.append(robot);
// Recordatorios: la agenda propia del Core; los mismos que se crean hablando con Janus.
const agenda = mountFounderAgenda();
const reminders = document.createElement('button');
reminders.type = 'button';
reminders.textContent = uiLabel('founder', 'reminders', 'Recordatorios');
reminders.addEventListener('click', () => { menu.open = false; void agenda.open(); });
accessList.prepend(reminders);
// Los productos reales y las claves que los abren: todo desde aquí, sin salir de la dashboard.
const ecosystem = mountFounderEcosystem();
for (const [id, key, label] of [['links', 'connections', 'Conexiones'], ['products', 'ecosystem', 'Mi ecosistema']]) {
  const entry = document.createElement('button'); entry.type = 'button'; entry.textContent = uiLabel('founder', key, label);
  entry.addEventListener('click', () => { menu.open = false; ecosystem.open(id); });
  accessList.prepend(entry);
}
// Gestos con la mano (tablet): se encienden solos al entrar (orden del Founder, 24-12-2026). El botón los apaga y se recuerda.
// Mismo motor LEGO vision-gesture que el escritorio; las acciones quedan dentro de esta página.
const gestures = document.createElement('button');
gestures.type = 'button';
gestures.textContent = uiLabel('founder', 'gestures', 'Gestos con la mano');
gestures.setAttribute('aria-pressed', 'false');
gestures.setAttribute('data-vision-toggle', '');
let gestureSession = null;
let gestureCursor = null;
let gestureStatus = null;
let gestureHide = 0;
let gestureQuiet = 0;
const GESTURES_OFF = 'janus.gestures.off', GESTURES_ASKED = 'janus.gestures.asked';
const kept = (key, value) => { try { if (value === undefined) return localStorage.getItem(key) === '1'; if (value) localStorage.setItem(key, '1'); else localStorage.removeItem(key); } catch { /* sin persistencia */ } return false; };
gestures.addEventListener('click', () => {
  if (gestureSession) { kept(GESTURES_OFF, true); gestureSession.stop(); return; }
  kept(GESTURES_OFF, false); void startGestures();
});
/** Al entrar y al volver: sin tocar nada. El permiso de la cámara se pide una sola vez. */
async function autoGestures() {
  if (gestureSession || gestures.disabled || document.hidden || !sessionToken() || kept(GESTURES_OFF) || !navigator.mediaDevices?.getUserMedia) return;
  let state = 'prompt'; try { state = (await navigator.permissions.query({ name: 'camera' })).state; } catch { /* se pregunta al abrir */ }
  if (state === 'denied' || (state === 'prompt' && kept(GESTURES_ASKED))) return;
  kept(GESTURES_ASKED, true);
  await lookForFounder(); // la misma cámara: primero la cara, después las manos
  if (!gestureSession && !gestures.disabled && !document.hidden && !document.querySelector('.janus-face-dialog')) await startGestures(true);
}
async function startGestures(auto = false) {
  gestures.disabled = true;
  try {
    const { startTabletVision } = await import('./vision-tablet.js');
    if (!gestureCursor) {
      gestureCursor = document.createElement('div');
      gestureCursor.className = 'janus-vision-cursor';
      gestureCursor.hidden = true;
      gestureCursor.setAttribute('aria-hidden', 'true');
      document.body.append(gestureCursor);
      gestureStatus = document.createElement('div');
      gestureStatus.className = 'janus-vision-status';
      gestureStatus.setAttribute('role', 'status');
      gestureStatus.hidden = true;
      document.body.append(gestureStatus);
    }
    clearTimeout(gestureHide);
    gestureStatus.hidden = auto; // si nadie lo ha pedido, no interrumpe: el estado queda en el menú
    // El indicador flotante y el estado del menú dicen lo mismo; el flotante se oculta poco después de apagar.
    // Pasados unos segundos desaparece: no debe tapar ningún dato. El estado sigue en el menú.
    const mirror = {
      element: gestureStatus,
      set textContent(text) {
        gestureStatus.textContent = text; status.textContent = text;
        gestureStatus.classList.remove('is-quiet'); clearTimeout(gestureQuiet);
        gestureQuiet = setTimeout(() => gestureStatus.classList.add('is-quiet'), 6000);
      },
    };
    gestureSession = await startTabletVision({
      status: mirror, cursor: gestureCursor, headers: authHeaders(), authHeaders, lang: () => currentLanguage('founder'),
      onStop: () => {
        gestureSession = null; gestures.setAttribute('aria-pressed', 'false');
        gestureHide = setTimeout(() => { gestureStatus.hidden = true; }, 4000);
      },
    });
    if (!gestureSession) gestureHide = setTimeout(() => { gestureStatus.hidden = true; }, 6000);
    gestures.setAttribute('aria-pressed', String(Boolean(gestureSession)));
    if (gestureSession) { gestureStatus.hidden = false; if (!auto) menu.open = false; }
  } catch {
    status.textContent = uiLabel('founder', 'gesturesFailed', 'No se pudieron cargar los gestos');
  } finally {
    gestures.disabled = false;
  }
}
accessList.append(gestures);
// «Mírame la cara» (orden del Founder, 23-12-2026): el alta se hace una vez aquí; después, una mirada breve al abrir la app.
const faceEntry = document.createElement('button');
faceEntry.type = 'button';
faceEntry.textContent = uiLabel('founder', 'face', 'Reconocer mi cara');
faceEntry.setAttribute('data-face-entry', '');
faceEntry.addEventListener('click', async () => {
  menu.open = false; gestureSession?.stop();
  const { openFaceDialog } = await import('./face-tablet.js');
  openFaceDialog({ headers: authHeaders, lang: () => currentLanguage('founder'), onKnown: seeFounder });
});
accessList.append(faceEntry);
let founderSeen = false, faceLookedAt = 0, faceLooking = null;
function seeFounder() { founderSeen = true; faceLookedAt = Date.now(); paintFounderEntry(); }
function lookForFounder() {
  if (faceLooking) return faceLooking;
  if (document.hidden || gestureSession || !sessionToken() || Date.now() - faceLookedAt < 10 * 60_000 || document.querySelector('.janus-face-dialog')) return Promise.resolve(founderSeen);
  faceLookedAt = Date.now();
  faceLooking = (async () => {
    try { const { lookAtOwner } = await import('./face-tablet.js'); if (await lookAtOwner({ headers: authHeaders })) seeFounder(); } catch { /* sin cámara o sin conexión: la entrada normal no cambia */ } finally { faceLooking = null; }
    return founderSeen;
  })();
  return faceLooking;
}
// Tocar a Janus en la portada empieza a hablar con él (data-act="hablar"); su aspecto 3D se abre desde ☰.
configureCharacterSync({ audience: 'founder', headers: authHeaders });
const FOUNDER_NEXO_MOTION = ['idle', 'saluda', 'habla'];
function mountFounderNexo() {
  const button = document.querySelector('[data-founder-robot]');
  if (!button) return;
  const id = nexoChoice();
  const current = button.querySelector('.janus-founder-nexo-stage');
  if (!hasApprovedCharacterMotion(id, FOUNDER_NEXO_MOTION)) { current?.remove(); return; }
  if (current?.dataset.character === id) return;
  current?.remove();
  const stage = createApprovedStage(id, { requiredClips: FOUNDER_NEXO_MOTION, embed: true });
  stage.classList.add('janus-founder-nexo-stage');
  stage.setAttribute('aria-hidden', 'true');
  button.append(stage);
}
window.addEventListener('janus:characters-changed', mountFounderNexo);
window.addEventListener('janus:voice-profile', mountFounderNexo);
window.addEventListener('janus:founder-figure', mountFounderNexo);
document.addEventListener('janus:founder-session-changed', () => { mountFounderNexo(); void initApprovedPresence().then(() => syncCharacters()); });
if (sessionToken()) void initApprovedPresence();
const status = document.createElement('span');
status.setAttribute('role', 'status');
status.className = 'janus-access-status';
accessList.append(status);
mountAssistantVoiceControls(accessList);
menu.append(accessList);
controls.append(menu);

function refreshLabels() {
  team.repaint();
  controls.setAttribute('aria-label', uiLabel('founder', 'headerTools'));
  summary.setAttribute('aria-label', uiLabel('founder', 'accessMenu'));
  summary.title = uiLabel('founder', 'accessTitle');
  accessList.setAttribute('aria-label', uiLabel('founder', 'accessTitle'));
  for (const [key, element] of linkNodes) element.textContent = uiLabel('founder', key);
  install.textContent = uiLabel('founder', 'install');
  gestures.textContent = uiLabel('founder', 'gestures', 'Gestos con la mano');
  faceEntry.textContent = uiLabel('founder', 'face', 'Reconocer mi cara');
}
mountLanguageButtons(languageControl, 'founder', { onChange: refreshLabels });
refreshLabels();

// El acceso habitual conserva el A/B y su URL. Solo el alta inicial usa Controles.
let founderVerifiedToken = null, founderAuthBusy = false, founderCheckedToken = null;
let founderNotice = '', showFounderSetup = false;
const founderCopy = (es, nl) => currentLanguage('founder') === 'nl' ? nl : es;
function paintFounderEntry() {
  const valid = founderVerifiedToken && founderVerifiedToken === sessionToken();
  const greeting = document.querySelector('[data-founder-welcome]');
  if (greeting) {
    greeting.hidden = !valid;
    const line = !valid ? '' : founderSeen ? window.JanusGreeting?.() + founderCopy(' Te he reconocido.', ' Ik herkende je.') : window.JanusGreeting?.() ?? '';
    if (greeting.textContent !== line) greeting.textContent = line;
  }
  const link = linkNodes.get('signIn');
  if (link) link.hidden = Boolean(valid);
  document.querySelectorAll('button[data-founder-inline]').forEach(button => { button.disabled = founderAuthBusy; });
  const result = document.querySelector('[data-founder-entry-status]');
  if (result && result.textContent !== founderNotice) result.textContent = founderNotice;
  const setup = document.querySelector('[data-founder-setup]');
  if (setup) setup.hidden = !showFounderSetup;
}
function founderSessionChanged() {
  document.dispatchEvent(new CustomEvent('janus:founder-session-changed'));
  paintFounderEntry();
}
async function checkFounderEntry() {
  const token = sessionToken();
  if (!token || token === founderCheckedToken) { paintFounderEntry(); return; }
  founderCheckedToken = token;
  try {
    const response = await fetch('/api/auth/session', { headers: authHeaders(), cache: 'no-store' });
    const data = await response.json().catch(() => null);
    if (sessionToken() !== token) return;
    if (response.ok && data?.ok === true && data.principal?.id === 'founder' && data.principal.role === 'founder_director') {
      founderVerifiedToken = token; paintFounderEntry(); void lookForFounder().then(() => setTimeout(autoGestures, 1500));
    } else if (response.status === 401 || response.status === 403 || response.ok) {
      forgetSession(token); founderVerifiedToken = null; founderSessionChanged(); void autoEnterFounder();
    } else { founderCheckedToken = null; paintFounderEntry(); }
  } catch { if (sessionToken() === token) founderCheckedToken = null; paintFounderEntry(); }
}
document.addEventListener('click', event => {
  const trigger = event.target.closest?.('[data-founder-inline]');
  if (!trigger) return;
  event.preventDefault();
  autoEntryBlocked = false;
  void enterFounder(false);
});
// Entrada automática (orden del Founder, 23-12-2026): «Es mi dashboard, es mi asistente». Si este aparato
// ya tiene su llave registrada, JANUS entra solo al abrir, al volver a la app y cuando la sesión caduca.
// La llave privada no sale del navegador; si falta o no coincide, se avisa y no se reintenta en bucle.
let autoEntryBlocked = false;
async function autoEnterFounder() {
  if (founderAuthBusy || autoEntryBlocked || document.hidden || coreWait || !autoEntryAllowed()) return;
  if (founderVerifiedToken && founderVerifiedToken === sessionToken()) return;
  if (sessionToken()) return;
  if (!await loadDeviceKey()) return;
  await enterFounder(true);
}
// El chat y la voz piden la sesión en vez de mandar a Jean a buscar un botón: true cuando ya se puede contestar.
async function founderReady(limitMs = 12_000) {
  const until = Date.now() + limitMs;
  while (Date.now() < until) {
    if (sessionToken() && founderVerifiedToken === sessionToken()) return true;
    if (showFounderSetup || (autoEntryBlocked && !founderAuthBusy)) return false;
    if (!sessionToken() && !await loadDeviceKey()) return false;
    if (sessionToken()) await checkFounderEntry(); else await autoEnterFounder();
    if (sessionToken() && founderVerifiedToken === sessionToken()) return true;
    await new Promise(resolve => setTimeout(resolve, 400));
  }
  return Boolean(sessionToken());
}
window.JanusEntry = {
  ready: founderReady, look: lookForFounder,
  open: (id) => { menu.open = false; if (id === 'approvals') approvals.open(); else ecosystem.open(id); },
};
// La conversación en directo: el motor vive aquí, con la sesión; las pantallas lo usan sin conocer ninguna clave.
window.JanusLive = { create: (options) => createJanusLive({
  headers: authHeaders, profile: selectedAssistantVoice, language: () => currentLanguage('founder'),
  renew: async () => { document.dispatchEvent(new CustomEvent('janus:core-restarted')); await founderReady(); }, ...options,
}) };
document.dispatchEvent(new CustomEvent('janus:live-ready'));
async function enterFounder(silent) {
  if (founderAuthBusy) return;
  founderAuthBusy = true; showFounderSetup = false;
  if (!silent) founderNotice = founderCopy('Verificando este dispositivo…', 'Dit apparaat verifiëren…');
  paintFounderEntry();
  try {
    const key = await loadDeviceKey();
    if (!key) {
      showFounderSetup = true;
      founderNotice = founderCopy('Vincula este dispositivo una sola vez.', 'Koppel dit apparaat eenmalig.');
      return;
    }
    const session = await signIn(key);
    founderVerifiedToken = session.token;
    founderCheckedToken = session.token;
    founderNotice = ''; if (!silent) menu.open = false;
    founderSessionChanged(); void lookForFounder().then(() => setTimeout(autoGestures, 1500));
  } catch (error) {
    const cause = authFailure(error);
    if (cause !== 'off') autoEntryBlocked = true;
    showFounderSetup = cause === 'unregistered';
    if (cause === 'off') waitForCore(true);
    else founderNotice = cause === 'unregistered'
      ? founderCopy('Esta llave aún no está registrada en JANUS.', 'Deze sleutel is nog niet geregistreerd in JANUS.')
      : cause === 'mismatch'
        ? founderCopy('La llave de este navegador no es la registrada en JANUS.', 'De sleutel van deze browser is niet de sleutel die in JANUS staat.')
        : founderCopy('No se pudo entrar. Vuelve a tocar «Identificarme».', 'Inloggen mislukt. Tik opnieuw op “Inloggen”.');
  } finally {
    founderAuthBusy = false;
    if (!document.querySelector('[data-founder-entry-status]')) status.textContent = founderNotice;
    paintFounderEntry();
  }
}
// Janus apagado no es un problema de la llave: se dice tal cual y, al volver, se termina la entrada que se pidió.
let coreWait = 0, enterWhenBack = false;
function waitForCore(enter = false) {
  enterWhenBack ||= enter;
  founderNotice = ['localhost', '127.0.0.1'].includes(location.hostname)
    ? founderCopy('JANUS está apagado. Abre la app Termux un momento y vuelve aquí.', 'JANUS staat uit. Open even de app Termux en kom hier terug.')
    : founderCopy('JANUS no responde. Comprueba que la tablet esté encendida.', 'JANUS antwoordt niet. Controleer of de tablet aanstaat.');
  if (!document.querySelector('[data-founder-entry-status]')) status.textContent = founderNotice;
  paintFounderEntry();
  if (coreWait) return;
  coreWait = setInterval(async () => {
    if (document.hidden || !await coreAnswers() || !coreWait) return;
    clearInterval(coreWait); coreWait = 0;
    founderNotice = ''; status.textContent = '';
    const resume = enterWhenBack; enterWhenBack = false;
    paintFounderEntry();
    if (resume) void enterFounder(true);
    else { founderSessionChanged(); void autoEnterFounder(); }
  }, 3000);
}
async function noticeIfCoreIsOff() { if (!document.hidden && !coreWait && !await coreAnswers()) waitForCore(); }
document.addEventListener('janus:language-changed', paintFounderEntry);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  founderCheckedToken = null; void checkFounderEntry().then(autoEnterFounder); void noticeIfCoreIsOff();
});
// Janus se reinició (por ejemplo, al conectar las voces): la sesión anterior ya no vale y se vuelve a entrar sola.
document.addEventListener('janus:core-restarted', () => { founderCheckedToken = null; founderVerifiedToken = null; void checkFounderEntry().then(autoEnterFounder); });
// Mientras la app está a la vista, una comprobación cada 5 minutos mantiene viva la sesión deslizante.
setInterval(() => { if (!document.hidden && sessionToken()) { founderCheckedToken = null; void checkFounderEntry(); } }, 5 * 60_000);

let menuRoute = location.hash;
function mountInExistingHeader() {
  const header = document.querySelector('#view:not([hidden]) .vh')
    || document.querySelector('#dash .a2h, #dash .pvh, #dash .hd, #dash .pl-hd');
  if (!header || controls.parentElement === header) return;
  // Dashboard pages regenerate the header on navigation; reattach instead of
  // injecting another header or replacing any real dashboard DOM.
  // Un redibujado de la misma pantalla (Janus empieza a escuchar, llega un dato) no cierra el menú que se está usando.
  const scroll = accessList.scrollTop;
  header.append(controls);
  if (menuRoute !== location.hash) menu.open = false; else accessList.scrollTop = scroll;
  menuRoute = location.hash;
}
function mountTeamCard() {
  // Solo en la columna del teléfono: justo después de los accesos rápidos. Fuera de ella la tarjeta no existe.
  const quick = document.querySelector('#dash .a2hs, .pa2 > .a2hs');
  document.documentElement.classList.toggle('janus-team-in-column', Boolean(quick));
  if (!quick) { team.card.remove(); return; }
  if (quick.nextElementSibling !== team.card) quick.after(team.card);
}
const app = document.getElementById('app');
if (app) {
  new MutationObserver(() => { mountInExistingHeader(); mountTeamCard(); paintFounderEntry(); mountFounderNexo(); }).observe(app, { childList: true, subtree: true });
  mountInExistingHeader();
  mountTeamCard();
  void checkFounderEntry().then(autoEnterFounder);
  void noticeIfCoreIsOff();
}

addEventListener('janus:knowledge-applied', (event) => {
  status.textContent = `${uiLabel('founder', 'changeSaved')} ${event.detail.revision}`;
});
addEventListener('janus:review-error', (event) => { status.textContent = event.detail.message; });
mountAppInstall({ appName: 'JANUS', iconSrc: '/icons/janus-icon-180.png' });
mountFounderHomeData();
mountFounderCasa();
registerWithAutoUpdate('/sw.js');
