'use strict';
/* ===== Chat a pantalla completa en el teléfono (Jean, 27-12-2026) =====
 * Como WhatsApp, ChatGPT o Claude: arriba quién habla, en medio toda la conversación y abajo una sola barra para escribir.
 * Es la misma Sala, el mismo hilo y las mismas acciones: solo cambia la medida. Lo demás (proyectos, voz, estado) está en «⋯». */
const chatHome = () => isPhone() && (!ROUTE.v || ROUTE.v === 'inicio');
/** Desde la portada, conversar abre el chat entero. Se pinta en el mismo toque: así el iPhone deja abrir el teclado. */
function chatFull(focus) {
  if (!chatHome()) return false;
  UI.chatMenu = false; location.hash = '#trabajo/' + UI.pSel; onRoute(); openThreadAtEnd();
  if (focus) document.querySelector('#view .chx [data-f="msg"]')?.focus({ preventScroll: true });
  return true;
}
/** Lo que Jean va diciendo, escrito en grande dentro de la conversación mientras lo dice. */
const chatLive = () => (ESC.mode === 'hablar' && ESC.state === 'escucha' ? '<div class="msg me gen live"><div class="bub"><p data-esc-live>' + esc(escHeard() || '…') + '</p></div></div>' : '');
/** Mientras hay teclado no se redibuja la pantalla: solo se pone, se mueve al final o se quita ese globo. */
function chatLiveSync() {
  const thr = document.querySelector('#view .chx #thr,.jh-shell #thr'); if (!thr) return;
  thr.querySelector(':scope>.live')?.remove(); const html = chatLive(); if (html) { thr.querySelector(':scope>.empty')?.remove(); thr.insertAdjacentHTML('beforeend', html); }
}
/** La caja crece con el texto, hasta casi media pantalla; después se desplaza por dentro. */
function chatGrow() {
  const box = document.querySelector('#view .chx [data-f="msg"]'); if (!box) return;
  box.style.height = 'auto'; box.style.height = Math.min(box.scrollHeight, Math.round((window.visualViewport?.height || innerHeight) * .4)) + 'px';
}
/** Con el teclado abierto, la pantalla es lo que queda visible: la barra de escribir nunca se esconde detrás. */
function chatFit() {
  const V = window.visualViewport, root = document.documentElement.style; if (!V || V.scale > 1.01) return;
  root.setProperty('--vvh', Math.round(V.height) + 'px'); root.setProperty('--vvt', Math.round(V.offsetTop) + 'px');
  if (document.querySelector('#view .chx')) pinThread();
}
window.visualViewport?.addEventListener('resize', chatFit); window.visualViewport?.addEventListener('scroll', chatFit); chatFit();
document.addEventListener('input', (ev) => { if (ev.target.matches?.('#view .chx [data-f="msg"]')) chatGrow(); });

/** Abajo, una sola cosa a la vez: hablando, la barra de voz con su único «Parar»; si no, la caja de escribir. */
const chatVoice = () => escOn('hablar') && !(UI.draft || '').trim() && !(typeof JanusAttach !== 'undefined' && JanusAttach.items().length);
const chatVoiceBar = () => '<div class="chx-v">' + escStrip() + '<button type="button" class="chx-k" data-act="chatType" aria-label="' + escT('Escribir', 'Typen') + '"><img src="' + iconAsset('✍') + '" alt=""></button></div>';
function chatScreen(P, left, right, thread) {
  const pj = typeof PROY !== 'undefined' ? PROY : null; // columna de proyectos (pieza janus-proyectos); la app de Kendra no la lleva
  const T = escT, voice = chatVoice() && !UI.chatMenu, busy = UI.js !== 'listo', last = chatsOf(P.id).at(-1), state = busy && !voice ? ft(JSTATE[UI.js][0]) : P.id === 'janus' ? '' : P.n;
  const read = hasSession() && last?.who === 'ja' && last.fromCore ? '<button type="button" class="btn" data-act="readLastResponse"' + (UI.readingResponse ? ' disabled' : '') + '>🔊 ' + T('Escuchar', 'Luisteren') + '</button>' : '';
  return '<div class="vb vb-trabajo"><div class="chx' + (pj ? pj.clase() : '') + '" data-js="' + UI.js + '">' + (pj ? pj.html(P, PROJECTS.filter((p) => UI.pFilter === 'todos' || p.grp === UI.pFilter)) : '') + '<header class="chx-h"><button type="button" class="chx-b" data-go="" aria-label="' + T('Volver a la portada', 'Terug naar start') + '">‹</button>' +
    '<button type="button" class="chx-id" data-act="chatMenu" aria-expanded="' + !!UI.chatMenu + '"><img src="' + IMG.medal + '" alt=""><span><b>Janus</b>' + (state ? '<small role="status">' + esc(state) + '</small>' : '') + '</span></button>' +
    (voice ? '' : talkButton('corto')) + '<button type="button" class="chx-b chx-m" data-act="chatMenu" aria-label="' + (pj ? T('Estado y ajustes', 'Status en instellingen') : T('Proyectos y ajustes', 'Projecten en instellingen')) + '" aria-expanded="' + !!UI.chatMenu + '">' + (UI.chatMenu ? '✕' : '⋯') + '</button></header>' +
    (UI.chatMenu ? '<div class="chx-menu">' + (pj ? pj.nueva(P) : left) + right + '</div>'
      : thread.replace(/<\/div>$/, () => chatLive() + '</div>') + (UI.micMsg ? '<p class="mmsg" role="status">' + esc(UI.micMsg) + '</p>' : '') + (read ? '<div class="chx-r">' + read + '</div>' : '') +
      (voice ? chatVoiceBar() : '<section class="chx-c" aria-label="' + T('Tu mensaje', 'Jouw bericht') + '">' + attBtn('s') + '<div class="inp">' + attChips() + '<textarea data-f="msg" rows="1" maxlength="2000" enterkeyhint="send" placeholder="' + T('Escribe…', 'Typ…') + '" aria-label="' + T('Mensaje para Janus', 'Bericht voor Janus') + '">' + esc(UI.draft || '') + '</textarea></div>' + dictateButton() +
      '<button type="button" class="chx-s" data-act="send" aria-label="' + T('Enviar', 'Versturen') + '">➤</button></section>')) + '</div></div>' + avatarPanel();
}
const CHAT_ACTS = {
  chatOpen: () => { chatFull(true); },
  chatType: () => { VIVO.off = true; escStop(); render(); document.querySelector('#view [data-f="msg"]')?.focus({ preventScroll: true }); },
  chatMenu: () => { UI.chatMenu = !UI.chatMenu; },
  pSel: ((base) => (a) => { UI.chatMenu = false; base(a); })(SALA_ACTS.pSel),
  newChat: ((base) => (a) => { UI.chatMenu = false; base(a); })(SALA_ACTS.newChat),
};
Object.assign(SALA_ACTS, CHAT_ACTS);
