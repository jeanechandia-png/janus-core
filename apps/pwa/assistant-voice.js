import { authHeaders, sessionToken } from './founder-session.js';
import { PcmTtsPlayer } from './pcm-tts-player.js';

// Melanie es la voz oficial del ecosistema y la predeterminada; la de Jean, la alternativa masculina.
const STORAGE = 'janus.assistant.voice.official';
const player = new PcmTtsPlayer();
let pending;
let playbackProfile = null;
export function selectedAssistantVoice() {
  try { return localStorage.getItem(STORAGE) === 'janus' ? 'janus' : 'melanie'; } catch { return 'melanie'; }
}
export function selectAssistantVoice(profile) {
  if (profile !== 'janus' && profile !== 'melanie') throw new Error('Perfil de voz no válido.');
  stopAssistantVoice();
  try { localStorage.setItem(STORAGE, profile); } catch { /* sin persistencia */ }
  dispatchEvent(new CustomEvent('janus:voice-profile', { detail: { profile } }));
}
export function stopAssistantVoice() { pending?.abort(); pending = null; playbackProfile = null; player.interrupt(); }
export function playingAssistantCharacter() {
  if (!sessionToken() || !playbackProfile || !player.isPlaying()) return null;
  return playbackProfile === 'melanie' ? 'nexo-femenino' : 'nexo-masculino';
}
export async function speakAssistant(text) {
  if (!sessionToken()) throw new Error('Entre como Founder antes de usar su voz.');
  stopAssistantVoice();
  const controller = new AbortController(); pending = controller;
  const profile = selectedAssistantVoice();
  try {
    await player.ensureContext();
    if (controller.signal.aborted) return false;
    const response = await fetch('/api/voice/speak', { method: 'POST', headers: { 'content-type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ text: String(text).slice(0, 2000), profile }), signal: controller.signal, cache: 'no-store' });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || 'La voz está pendiente de configuración.');
    }
    const audio = await response.arrayBuffer();
    if (controller.signal.aborted) return false;
    playbackProfile = profile;
    await player.enqueue(audio, response.headers.get('content-type'));
    return !controller.signal.aborted;
  } finally { if (pending === controller) pending = null; }
}

// Aviso o saludo: siempre la voz elegida; la del aparato solo si esa no está disponible (sin red o sin configurar).
export async function speakOfficial(text, onState = () => {}) {
  try {
    const ok = await speakAssistant(text);
    return ok ? 'official' : 'stopped';
  } catch (error) {
    if (error?.name === 'AbortError') return 'stopped';
    if (!('speechSynthesis' in globalThis)) return 'none';
    const speech = new SpeechSynthesisUtterance(text); speech.lang = 'es-ES';
    speech.onstart = () => onState(true); speech.onend = speech.onerror = () => onState(false);
    speechSynthesis.cancel(); speechSynthesis.speak(speech);
    return 'device';
  }
}

// Mismo control en Controles y en el menú del dashboard. Ninguna generación al montar/cambiar perfil.
export function mountAssistantVoiceControls(host) {
  const box = document.createElement('div'); box.className = 'approvals-actions janus-voice-pick';
  const title = document.createElement('span'); title.className = 'janus-voice-title'; title.textContent = 'Voz de Janus';
  const select = document.createElement('select'); select.setAttribute('aria-label', 'Voz de Janus');
  for (const [id, label] of [['melanie', 'Melanie · voz oficial'], ['janus', 'Jean · voz masculina']]) {
    const option = document.createElement('option'); option.value = id; option.textContent = label; select.append(option);
  }
  const test = document.createElement('button'); test.type = 'button'; test.className = 'secondary'; test.textContent = 'Probar voz';
  const stop = document.createElement('button'); stop.type = 'button'; stop.className = 'secondary'; stop.textContent = 'Detener voz';
  const status = document.createElement('span'); status.setAttribute('role', 'status');
  const refresh = () => { select.value = selectedAssistantVoice(); box.hidden = !sessionToken(); };
  select.addEventListener('change', () => selectAssistantVoice(select.value));
  test.addEventListener('click', async () => {
    test.disabled = true; status.textContent = 'Preparando voz…';
    try {
      await speakAssistant(selectedAssistantVoice() === 'janus' ? 'Hola, soy Janus, con la voz de Jean. ¿En qué puedo ayudarle?' : 'Hola, soy Melanie, la voz oficial de Janus. ¿En qué puedo ayudarle?');
      status.textContent = 'Audio recibido de la voz configurada.';
    } catch (error) { status.textContent = error.name === 'AbortError' ? 'Voz detenida.' : error.message; }
    finally { test.disabled = false; }
  });
  stop.addEventListener('click', () => { stopAssistantVoice(); status.textContent = 'Voz detenida.'; });
  box.append(title, select, test, stop, status); host.append(box);
  addEventListener('janus:voice-profile', refresh);
  addEventListener('janus:avatar-form', event => {
    if (event.detail?.form === 'nexo-masculino') selectAssistantVoice('janus');
    if (event.detail?.form === 'nexo-femenino') selectAssistantVoice('melanie');
  });
  addEventListener('pagehide', stopAssistantVoice);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopAssistantVoice(); });
  window.JanusAssistantVoice = { speak: speakAssistant, say: speakOfficial, stop: stopAssistantVoice, selected: selectedAssistantVoice, playingCharacter: playingAssistantCharacter };
  // Sin la clave de voz Janus hablaría con la voz del aparato: la portada lo dice y ofrece conectarla.
  const check = async () => {
    if (!sessionToken()) return;
    try {
      const response = await fetch('/api/voice/profiles', { headers: authHeaders(), cache: 'no-store' }); if (!response.ok) return;
      const state = await response.json(), ready = Boolean(state.ttsConfigured && state.profiles?.every(item => item.configured));
      if (window.JanusAssistantVoice.ready === ready) return;
      window.JanusAssistantVoice.ready = ready; document.dispatchEvent(new CustomEvent('janus:voice-ready'));
    } catch { /* sin red: se comprueba en la próxima entrada */ }
  };
  document.addEventListener('janus:founder-session-changed', check); void check();
  refresh();
  return { refresh };
}
