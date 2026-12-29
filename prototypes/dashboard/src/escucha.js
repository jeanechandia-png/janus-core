'use strict';
/* ===== Escuchar a Jean · dos micrófonos con dos trabajos distintos =====
 *  Dictar            → escribe en la caja lo que dices mientras lo dices. No envía nada: se revisa y se toca Enviar.
 *  Hablar con Janus  → conversación a manos libres: escucha, contesta con su voz y vuelve a escuchar hasta que lo apagas.
 * Un solo reconocimiento abierto a la vez. Chrome en Android corta cada frase, así que se vuelve a abrir solo;
 * «aborted» y «no-speech» son parte de ese ciclo y nunca se enseñan como un fallo.
 */
const ESC = { mode: '', engine: '', state: '', rec: null, done: '', live: '', base: '', started: 0, quick: 0, timer: 0, turn: 0 };
const escNl = () => { try { return localStorage.getItem('janus.language.founder') === 'nl'; } catch (_) { return false; } };
const escT = (es, nl) => (escNl() ? nl : es);
const escOn = (mode) => (mode ? ESC.mode === mode : !!ESC.mode);
const ESC_SILENCE = 1500;
const joinWords = (a, b) => (a && b ? a.trim() + ' ' + b.trim() : (a || b || '').trim());
/** Android repite la frase entera en cada resultado: si uno contiene al anterior lo sustituye, no se suma. */
function heardText(results) {
  let out = '';
  for (let i = 0; i < results.length; i++) {
    const t = String(results[i][0].transcript || '').trim(); if (!t) continue;
    const a = out.toLocaleLowerCase(), b = t.toLocaleLowerCase();
    out = !out || b.startsWith(a) ? t : a.endsWith(b) ? out : joinWords(out, t);
  }
  return out;
}
const escHeard = () => joinWords(ESC.done, ESC.live);
const VOICE_KEY = 'janus.assistant.voice.official';
const voiceId = () => { const V = window.JanusAssistantVoice; if (V?.selected) return V.selected(); try { return localStorage.getItem(VOICE_KEY) === 'janus' ? 'janus' : 'melanie'; } catch (_) { return 'melanie'; } };
const voiceName = () => (voiceId() === 'janus' ? OWNER : 'Melanie');
/** Las dos voces oficiales, siempre a la vista y a un toque: la de Melanie y la de Jean. */
const voiceSeg = () => '<span class="jh-vozs" role="group" aria-label="' + escT('Voz de Janus', 'Stem van Janus') + '"><span><img src="' + iconAsset('🔊') + '" alt="' + escT('Voz', 'Stem') + '"></span>' +
  [['melanie', 'Melanie'], ['janus', OWNER]].map(([id, n]) => '<button type="button" class="jh-voz' + (voiceId() === id ? ' on' : '') + '" data-act="voiceSet" data-arg="' + id + '" aria-pressed="' + (voiceId() === id) + '">' + n + '</button>').join('') + '</span>';
// Si la voz oficial no responde se dice en claro; la respuesta sigue escrita.
document.addEventListener('janus:voice-failed', (ev) => {
  UI.micMsg = escT('La voz de ' + voiceName() + ' no ha respondido. ', 'De stem van ' + voiceName() + ' reageerde niet. ') + (ev.detail?.message || '') + escT(' Te dejo la respuesta escrita.', ' Het antwoord staat hieronder.');
  refreshSala();
});
/** Qué voz está activa, siempre a la vista. Tocarla abre el selector; si a esta tablet le falta la clave, lo dice y la abre. */
const voiceChip = () => {
  const V = window.JanusAssistantVoice || {};
  if (V.ready === false && hasSession()) return '<button type="button" class="jh-voz off" data-janus-ecosystem="voice">' + escT('Activar la voz de ', 'Stem activeren: ') + '<b>' + voiceName() + '</b></button>';
  return PANT.una() ? '' : voiceSeg(); // la voz se elige en ☰; ni el teléfono ni la tablet llevan los botones (Jean, 29-12-2026)
};
window.addEventListener('janus:voice-profile', () => rerender());
function escTitle() {
  if (ESC.state === 'abre') return escT('Un segundo…', 'Een moment…');
  if (ESC.state === 'saluda') return escT('Saludando…', 'Begroet je…');
  if (ESC.state === 'piensa') return escT('Pensando…', 'Denkt na…');
  if (ESC.state === 'habla') return escT('Hablando · ', 'Praat · ') + voiceName();
  return ESC.mode === 'dictar' ? escT('Escribo…', 'Ik schrijf…') : escT('Te escucho', 'Ik luister');
}
const ESC_JS = { abre: 'pensando', escucha: 'escuchando', piensa: 'pensando', habla: 'hablando', saluda: 'saludando' };
/** Janus en pequeño: escucha, piensa, habla y saluda con la cara, junto a lo que va oyendo. */
function escStrip() {
  if (!ESC.mode) return '';
  return '<div class="esc" data-esc="' + (ESC.state || 'escucha') + '" data-js="' + (ESC_JS[ESC.state] || 'escuchando') + '" role="status" aria-live="polite"><div class="mjw go" data-act="despierta" role="button" tabindex="0" aria-label="' + wakeLabel() + '">' + miniJano() + '</div><div class="esc-tx"><b>' + esc(escTitle()) + '</b><p data-esc-live>' + esc(escHeard() || escT('…', '…')) + '</p></div>' +
    '<span class="esc-eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><button type="button" class="b3d jh-cta esc-stop" data-act="escStop">' + escT('Parar', 'Stoppen') + '</button></div>';
}
function escPaint() { // solo el texto: sin redibujar la pantalla en cada palabra
  if (ESC.mode && ESC.state === 'escucha' && escHeard()) chatFull(); // en el teléfono, lo que se transcribe se ve a pantalla completa
  document.querySelectorAll('[data-esc-live]').forEach((p) => { p.textContent = escHeard() || '…'; p.scrollTop = p.scrollHeight; });
  if (ESC.mode === 'dictar') { UI.draft = joinWords(ESC.base, escHeard()); document.querySelectorAll('[data-f="msg"]').forEach((ta) => { ta.value = UI.draft; ta.scrollTop = ta.scrollHeight; }); chatGrow(); }
  if (THREAD_SCROLL.end) pinThread();
}
/** Mientras se escribe no se redibuja la portada: se cambian solo la franja y los mensajes, y el teclado no se cierra. */
const escTyping = () => document.activeElement?.matches?.('[data-f="msg"]') && document.activeElement.isConnected;
function escThread() {
  const thr = document.getElementById('thr'), msgs = chatsOf(UI.pSel); if (!thr) return;
  if (!msgs.length || thr.querySelector('.jh-greeting,.empty')) { thr.innerHTML = msgs.map((m) => (m.who === 'me' ? meMsg(m) : jaMsg(m))).join(''); }
  else msgs.slice(thr.querySelectorAll(':scope>.msg:not(.gen)').length).forEach((m) => thr.insertAdjacentHTML('beforeend', m.who === 'me' ? meMsg(m) : jaMsg(m)));
  chatLiveSync(); openThreadAtEnd();
}
function escSwap() {
  const now = document.querySelector('#app .esc'), box = document.querySelector('.jh-shell .jh-composer,#view .cmp-card,.a2sala textarea[data-f="msg"]');
  if (now) { if (ESC.mode) now.outerHTML = escStrip(); else now.remove(); } else if (ESC.mode && box?.matches('.jh-composer,.cmp-card')) box.insertAdjacentHTML('beforebegin', escStrip());
  const hero = document.querySelector('.jh-hero'); if (hero) hero.dataset.js = ESC.mode && ESC_JS[ESC.state] || UI.js || 'listo';
  chatLiveSync();
}
function escState(state) {
  ESC.state = state; UI.listening = !!ESC.mode && state === 'escucha';
  if (ESC.mode && state === 'escucha') UI.js = 'escuchando'; else if (UI.js === 'escuchando') UI.js = 'listo';
  if (escTyping() && !document.querySelector('#view .chx')) escSwap(); else refreshSala();
  if (typeof vivoFloat === 'function') vivoFloat();
}
const MIC_ERRORS = {
  'not-allowed': ['El micrófono está bloqueado para Janus. Toca el candado junto a la dirección → Permisos → Micrófono → Permitir.', 'De microfoon is geblokkeerd voor Janus. Tik op het slotje naast het adres → Rechten → Microfoon → Toestaan.'],
  'audio-capture': ['No llega sonido del micrófono. Cierra otra app que lo esté usando y vuelve a tocar.', 'Er komt geen geluid van de microfoon. Sluit een andere app die hem gebruikt en tik opnieuw.'],
  network: ['El dictado de Chrome necesita Internet y ahora no responde. Puedes escribirme mientras tanto.', 'Dicteren in Chrome heeft internet nodig en reageert nu niet. Je kunt intussen typen.'],
  none: ['Este navegador no transcribe la voz. Abre Janus con Chrome.', 'Deze browser zet spraak niet om. Open Janus met Chrome.'],
  silent: ['He dejado de escuchar porque no oía nada. Toca de nuevo cuando quieras.', 'Ik luister niet meer omdat ik niets hoorde. Tik opnieuw wanneer je wilt.'],
};
function escStop(why) {
  const rec = ESC.rec; ESC.turn++; ESC.rec = null; clearTimeout(ESC.timer);
  const wasTalking = ESC.state === 'habla' || ESC.state === 'saluda', was = ESC.mode;
  if (ESC.engine === 'vivo') VIVO.it?.stop();
  if (ESC.mode === 'dictar') UI.draft = joinWords(ESC.base, escHeard());
  Object.assign(ESC, { mode: '', engine: '', done: '', live: '', base: '', quick: 0 });
  if (rec) { rec.onend = rec.onresult = rec.onerror = null; try { rec.abort(); } catch (_) { } }
  if (wasTalking) { try { window.JanusAssistantVoice?.stop(); } catch (_) { } }
  const text = why && MIC_ERRORS[why]; UI.micMsg = text ? escT(text[0], text[1]) : '';
  escState('');
  if (was === 'dictar' && VIVO.back) { VIVO.back = false; setTimeout(() => { if (!VIVO.off) void vivoAuto(); }, 400); } // acabado el dictado, vuelve a escuchar
}
function escListen() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { escStop('none'); return; }
  const turn = ESC.turn, rec = new SR(); let heard = false, fatal = '';
  rec.lang = escNl() ? 'nl-NL' : 'es-ES'; rec.interimResults = true; rec.continuous = !(navigator.maxTouchPoints > 0);
  ESC.rec = rec; ESC.started = Date.now();
  const mine = () => ESC.turn === turn && ESC.rec === rec;
  rec.onaudiostart = () => { if (mine() && ESC.state === 'abre') escState('escucha'); }; // hasta aquí Chrome no graba: se avisa para no perder palabras
  rec.onresult = (ev) => {
    if (!mine()) return; if (ESC.state === 'abre') ESC.state = 'escucha';
    ESC.live = heardText(ev.results); heard = heard || !!ESC.live; escPaint();
    if (ESC.mode === 'hablar') { clearTimeout(ESC.timer); if (escHeard()) ESC.timer = setTimeout(escSubmit, ESC_SILENCE); }
  };
  rec.onerror = (ev) => { if (ev.error === 'service-not-allowed') fatal = 'not-allowed'; else if (MIC_ERRORS[ev.error]) fatal = ev.error; };
  rec.onend = () => {
    if (!mine()) return;
    ESC.done = escHeard(); ESC.live = ''; ESC.rec = null;
    if (fatal) { escStop(fatal); return; }
    ESC.quick = heard || Date.now() - ESC.started > 2500 ? 0 : ESC.quick + 1;
    if (ESC.quick > 6) { escStop('silent'); return; }
    setTimeout(() => { if (ESC.turn === turn && ESC.mode && !ESC.rec && (ESC.state === 'escucha' || ESC.state === 'abre')) escListen(); }, 120 + ESC.quick * 150);
  };
  try { rec.start(); } catch (_) { ESC.rec = null; ESC.quick++; if (ESC.quick > 6) escStop('silent'); else setTimeout(() => { if (ESC.turn === turn && ESC.mode && !ESC.rec) escListen(); }, 400); }
}
/** Fin de la frase en «Hablar con Janus»: se envía sola, se espera la respuesta, se oye y se vuelve a escuchar. */
async function escSubmit() {
  const text = escHeard(); if (ESC.mode !== 'hablar' || !text) return;
  const rec = ESC.rec, turn = ++ESC.turn, pid = UI.pSel, seen = chatsOf(pid).length + 1;
  ESC.rec = null; if (rec) { rec.onend = rec.onresult = rec.onerror = null; try { rec.abort(); } catch (_) { } }
  ESC.done = ''; ESC.live = text; escState('piensa'); reply(pid, text, true, true); refreshSala();
  const mine = () => ESC.turn === turn && ESC.mode === 'hablar';
  const answer = await escAnswer(pid, seen, mine); if (!mine()) return;
  if (answer) { ESC.live = answer; escState('habla'); await escSay(answer); if (!mine()) return; }
  ESC.live = '';
  escState('escucha'); escListen();
}
async function escAnswer(pid, seen, mine) {
  for (let i = 0; i < 480 && mine(); i++) {
    const last = chatsOf(pid).at(-1);
    if (UI.js !== 'pensando' && UI.js !== 'ejecutando' && chatsOf(pid).length > seen && last?.who === 'ja') return last.entry ? '' : last.t;
    await new Promise((r) => setTimeout(r, 250));
  }
  return '';
}
/** La voz se paga por letra: se dice lo esencial, hasta el final de una frase; el resto se lee en pantalla. */
function escSpoken(text) {
  const t = String(text).replace(/https?:\/\/\S+/g, '').replace(/[*_#`>|]/g, '').replace(/\s+/g, ' ').trim(); if (t.length <= 600) return t;
  const cut = t.slice(0, 600), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! ')); return end > 200 ? cut.slice(0, end + 1) : cut;
}
/** Termina cuando deja de sonar, no cuando llega el audio: el micrófono no debe oír a Janus. */
async function escSay(text, keep, only) {
  const V = window.JanusAssistantVoice; if (!V || !V.say) return false;
  const how = await V.say(escSpoken(text), { keep, only }), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  if (how === 'official') { await wait(150); while (V.playingCharacter && V.playingCharacter()) { vivoBoca(V.level?.() || 0); await wait(80); } vivoBoca(0); return true; }
  return false;
}
async function escStart(mode) {
  if (mode === 'dictar') chatFull();
  if (ESC.mode === mode) { VIVO.off = mode === 'hablar'; escStop(); return; }
  if (mode === 'dictar') VIVO.back = ESC.mode === 'hablar' && ESC.engine === 'vivo'; else VIVO.off = false;
  if (ESC.mode) escStop();
  if (mode === 'hablar' && !VIVO.sr && vivo()) { try { window.JanusAssistantVoice?.stop(); } catch (_) { } if (await vivoStart(false)) return; }
  if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) { escStop('none'); return; }
  try { window.JanusAssistantVoice?.stop(); } catch (_) { }
  const turn = ++ESC.turn; Object.assign(ESC, { mode, engine: 'sr', done: '', live: '', quick: 0, base: mode === 'dictar' ? (UI.draft || '') : '' }); UI.micMsg = '';
  if (mode === 'hablar' && typeof greetPending === 'function' && greetPending()) {
    escState('saluda'); await greetNow(); if (ESC.turn !== turn || ESC.mode !== mode) return;
  }
  escState('abre'); escListen();
}

/** El botón de conversación: el mismo en la portada, junto al Estado de Janus y en la cabecera de la Sala. */
const talkLabel = () => (escOn('hablar') ? escT('Terminar de hablar', 'Gesprek stoppen') : escT('Hablar con Janus', 'Met Janus spreken'));
const wakeLabel = () => escT('Hablar con Janus', 'Met Janus spreken');
const talkButton = (cls) => '<button type="button" class="b3d jh-cta talk ' + (cls || '') + (escOn('hablar') ? ' on' : '') + '" data-act="hablar" aria-pressed="' + escOn('hablar') + '" aria-label="' + talkLabel() + '"><img src="' + IMG.mic + '" alt="">' + (cls === 'mini' ? '' : '<span>' + (cls === 'corto' ? (escOn('hablar') ? escT('Parar', 'Stop') : escT('Hablar', 'Praten')) : talkLabel()) + '</span>') + '</button>';
const dictateButton = () => '<button type="button" class="jh-mic dict' + (escOn('dictar') ? ' on' : '') + '" data-act="mic" aria-pressed="' + escOn('dictar') + '" aria-label="' + (escOn('dictar') ? escT('Parar el dictado', 'Dicteren stoppen') : escT('Dictar: escribe lo que dices', 'Dicteren: schrijft wat je zegt')) + '"><img src="' + IMG.mic + '" alt=""><span data-otro="' + (escOn('dictar') ? escT('Dictar', 'Dicteren') : escT('Parar', 'Stop')) + '">' + (escOn('dictar') ? escT('Parar', 'Stop') : escT('Dictar', 'Dicteren')) + '</span></button>';
const ESC_ACTS = {
  mic: () => { void escStart('dictar'); }, hablar: () => { if (ESC.mode !== 'hablar') chatFull(); void escStart('hablar'); },
  // Tocar a Janus siempre es para que atienda, nunca lo apaga: para eso están «Terminar» y «Parar».
  despierta: () => { chatFull(); if (ESC.mode !== 'hablar') void escStart('hablar'); else if (ESC.engine === 'vivo' && ESC.state === 'escucha') { VIVO.auto = false; UI.micMsg = ''; VIVO.it?.wake(); refreshSala(); } }, escStop: () => { if (ESC.mode === 'hablar') VIVO.off = true; escStop(); },
  voiceSet: (id) => {
    const V = window.JanusAssistantVoice; if (V?.select) V.select(id); else { try { if (id === 'janus') localStorage.setItem(VOICE_KEY, id); else localStorage.removeItem(VOICE_KEY); } catch (_) { } }
  },
  voicePick: () => setTimeout(() => {
    const menu = document.querySelector('.jh-shell .janus-access-menu'), pick = menu?.querySelector('select[aria-label="Voz de Janus"]'); if (!pick) return;
    menu.open = true; const list = pick.closest('.janus-access-links'); if (list) list.scrollTop = pick.offsetTop; pick.focus({ preventScroll: true });
  }, 60),
  greetMode: () => { ST.settings.greet = ST.settings.greet === 'manual' ? 'auto' : 'manual'; saveState(); },
};
Object.assign(SALA_ACTS, ESC_ACTS);
