import { authHeaders, sessionToken } from './founder-session.js';
import { PcmTtsPlayer, playPcmStream } from './pcm-tts-player.js';

// Melanie es la voz oficial del ecosistema y la predeterminada; la de Jean, la alternativa masculina.
const STORAGE = 'janus.assistant.voice.official', REPAIRED = 'janus.assistant.voice.repaired';
// Hasta el 24-12-2026, oír la muestra de Jean cambiaba también la voz sin decirlo. Se devuelve Melanie una sola vez;
// desde ahora la voz solo cambia en «Voz de Janus».
try {
  if (!localStorage.getItem(REPAIRED)) {
    if (localStorage.getItem(STORAGE) === 'janus') localStorage.removeItem(STORAGE);
    localStorage.setItem(REPAIRED, '1');
  }
} catch { /* sin persistencia: Melanie es la predeterminada */ }
const player = new PcmTtsPlayer();
let pending;
let playbackProfile = null;
let arriving = false; // aún llega sonido de una voz propia: aunque haya un hueco, Janus sigue hablando
let own = {}; // puesto → nombre de la voz propia que suena en él
/** Nombre de la voz propia del dueño en ese puesto, o '' si suena la de siempre. */
export function ownAssistantVoice(profile = selectedAssistantVoice()) { return own[profile] || ''; }
export function selectedAssistantVoice() {
  try { return localStorage.getItem(STORAGE) === 'janus' ? 'janus' : 'melanie'; } catch { return 'melanie'; }
}
export function selectAssistantVoice(profile) {
  if (profile !== 'janus' && profile !== 'melanie') throw new Error('Perfil de voz no válido.');
  stopAssistantVoice();
  try { localStorage.setItem(STORAGE, profile); } catch { /* sin persistencia */ }
  dispatchEvent(new CustomEvent('janus:voice-profile', { detail: { profile } }));
}
export function stopAssistantVoice() { pending?.abort(); pending = null; playbackProfile = null; arriving = false; player.interrupt(); }
export function playingAssistantCharacter() {
  if (!sessionToken() || !playbackProfile || !(arriving || player.pending())) return null; // también lo que ya llegó y aún no ha empezado a sonar
  return 'janus'; // solo hay una figura: la cabeza dorada, suene la voz que suene
}
/** Idioma de la pantalla: con «Prima.» o «Listo.» no basta la frase para saber cómo se lee. */
const screenLanguage = () => /^(?:es|nl)$/.exec(globalThis.document?.documentElement?.lang ?? '')?.[0];
export async function speakAssistant(text, only, keep) {
  if (!sessionToken()) throw new Error('Entre como Founder antes de usar su voz.');
  stopAssistantVoice();
  const controller = new AbortController(); pending = controller;
  const profile = only === 'janus' || only === 'melanie' ? only : selectedAssistantVoice(); // «only»: oír una muestra sin cambiar la elegida
  try {
    await player.ensureContext();
    if (controller.signal.aborted) return false;
    const response = await fetch('/api/voice/speak', { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ text: String(text).slice(0, 2000), profile, ...(screenLanguage() ? { language: screenLanguage() } : {}), ...(keep ? { keep: true } : {}) }), signal: controller.signal, cache: 'no-store' });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || 'La voz está pendiente de configuración.');
    }
    if (response.headers.get('x-janus-voice') === 'own' && response.body) return await speakOwn(response, controller, profile, text);
    const audio = await response.arrayBuffer();
    if (controller.signal.aborted) return false;
    playbackProfile = profile;
    await player.enqueue(audio, response.headers.get('content-type'));
    return !controller.signal.aborted;
  } finally { if (pending === controller && !arriving) pending = null; }
}
/** La voz propia se genera en el aparato: se oye desde la primera palabra y el resto sigue llegando mientras habla. */
function speakOwn(response, controller, profile, text) {
  return new Promise((resolve, reject) => {
    playPcmStream(player, response, { expected: String(text).length / 12, signal: controller.signal, onStart: () => { if (controller.signal.aborted) return; playbackProfile = profile; arriving = true; resolve(true); } })
      .then((played) => { if (!played && !controller.signal.aborted) throw new Error('El motor de voz no devolvió sonido.'); resolve(played); })
      .catch(reject) // si se corta a mitad ya está resuelto: lo dicho queda escrito en pantalla
      .finally(() => { if (pending === controller) { pending = null; arriving = false; } });
  });
}

// Janus solo habla con sus voces oficiales. Si fallan, reintenta una vez y, si no, calla y dice por qué en pantalla:
// nunca con la voz genérica del aparato, que parecía otro asistente.
// keep: frase fija (el saludo); se guarda en el dispositivo y no vuelve a gastar letras.
export async function speakOfficial(text, { keep = false, only } = {}) {
  if (!sessionToken()) return 'none';
  for (let turn = 0; turn < 2; turn += 1) {
    try { return await speakAssistant(text, only, keep) ? 'official' : 'stopped'; }
    catch (error) {
      if (error?.name === 'AbortError') return 'stopped';
      if (turn === 0) { await new Promise(resolve => setTimeout(resolve, 900)); continue; }
      document.dispatchEvent(new CustomEvent('janus:voice-failed', { detail: { profile: only || selectedAssistantVoice(), message: error?.message || '' } }));
    }
  }
  return 'none';
}

/** Abre «Voces propias». Se carga solo cuando se pide. */
export async function openOwnVoices() { const { openFounderVoices } = await import('./founder-voces.js'); return openFounderVoices(); }

// Mismo control en Controles y en el menú del dashboard. Ninguna generación al montar/cambiar perfil.
export function mountAssistantVoiceControls(host, { ownVoices = null } = {}) {
  const box = document.createElement('div'); box.className = 'approvals-actions janus-voice-pick';
  const title = document.createElement('span'); title.className = 'janus-voice-title'; title.textContent = 'Voz de Janus';
  const select = document.createElement('select'); select.setAttribute('aria-label', 'Voz de Janus');
  for (const [id, label] of [['melanie', 'Melanie · voz oficial'], ['janus', 'Jean · voz masculina']]) {
    const option = document.createElement('option'); option.value = id; option.textContent = option.dataset.usual = label; select.append(option);
  }
  // Oír una muestra no cambia la voz elegida: solo la cambia el selector.
  const samples = [['melanie', 'Oír a Melanie', 'Hola, soy Melanie, la voz oficial de Janus. ¿En qué puedo ayudarle?'], ['janus', 'Oír a Jean', 'Hola, soy Janus, con la voz de Jean. ¿En qué puedo ayudarle?']].map(([id, label, phrase]) => {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'secondary'; button.textContent = label; button.dataset.voiceSample = id;
    button.addEventListener('click', async () => {
      samples.forEach(item => { item.disabled = true; }); status.textContent = 'Preparando voz…';
      try { await speakAssistant(phrase, id); status.textContent = 'Muestra recibida. Janus sigue hablando con la voz de ' + (selectedAssistantVoice() === 'janus' ? 'Jean' : 'Melanie') + '.'; }
      catch (error) { status.textContent = error.name === 'AbortError' ? 'Voz detenida.' : error.message; }
      finally { samples.forEach(item => { item.disabled = false; }); }
    });
    return button;
  });
  const stop = document.createElement('button'); stop.type = 'button'; stop.className = 'secondary'; stop.textContent = 'Detener voz';
  const forge = document.createElement('button'); forge.type = 'button'; forge.className = 'secondary janus-voice-own'; forge.textContent = 'Voces propias'; forge.setAttribute('aria-haspopup', 'dialog');
  if (ownVoices) forge.addEventListener('click', ownVoices);
  const status = document.createElement('span'); status.setAttribute('role', 'status');
  const refresh = () => { select.value = selectedAssistantVoice(); box.hidden = !sessionToken(); };
  select.addEventListener('change', () => selectAssistantVoice(select.value));
  stop.addEventListener('click', () => { stopAssistantVoice(); status.textContent = 'Voz detenida.'; });
  box.append(title, select, ...samples, stop, ...(ownVoices ? [forge] : []), status); host.append(box);
  addEventListener('janus:voice-profile', refresh);
  addEventListener('pagehide', stopAssistantVoice);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopAssistantVoice(); });
  window.JanusAssistantVoice = { speak: speakAssistant, say: speakOfficial, stop: stopAssistantVoice, selected: selectedAssistantVoice, select: selectAssistantVoice, playingCharacter: playingAssistantCharacter, level: () => player.level() };
  // Sin la clave de voz Janus hablaría con la voz del aparato: la portada lo dice y ofrece conectarla.
  const check = async () => {
    if (!sessionToken()) return;
    try {
      const response = await fetch('/api/voice/profiles', { headers: authHeaders(), cache: 'no-store' }); if (!response.ok) return;
      const state = await response.json(), before = JSON.stringify(own); own = Object.fromEntries((state.profiles ?? []).filter(item => item.own).map(item => [item.id, item.own]));
      for (const option of select.options) option.textContent = own[option.value] ? `${option.value === 'janus' ? 'Jean' : 'Melanie'} · ${own[option.value]} (voz propia)` : option.dataset.usual;
      if (JSON.stringify(own) !== before) dispatchEvent(new CustomEvent('janus:voice-profile', { detail: { profile: selectedAssistantVoice() } }));
      const ready = Boolean(state.ttsConfigured && (ownAssistantVoice() || state.profiles?.every(item => item.configured)));
      if (window.JanusAssistantVoice.ready === ready) return;
      window.JanusAssistantVoice.ready = ready; document.dispatchEvent(new CustomEvent('janus:voice-ready'));
    } catch { /* sin red: se comprueba en la próxima entrada */ }
  };
  document.addEventListener('janus:founder-session-changed', () => { refresh(); void check(); }); void check(); // la sesión llega después de pintar el menú: la voz aparece en cuanto entra
  // Una voz propia puede ponerse o quitarse hablando con Janus o en su pantalla.
  document.addEventListener('janus:own-voices-changed', check); addEventListener('janus:core-answer', () => setTimeout(check, 400)); addEventListener('janus:voice-profile', () => { if (Object.keys(own).length) void check(); });
  refresh();
  return { refresh };
}
