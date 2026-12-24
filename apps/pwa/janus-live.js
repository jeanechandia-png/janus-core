// JANUS · conversación en directo (pieza reutilizable). Un micrófono que ya está escuchando y una charla que se abre sola.
//
// Cómo funciona:
// - El micrófono se queda abierto en ESTE aparato. Mientras nadie habla no se envía nada fuera ni se gasta nada.
// - Al oír una voz se abre la charla y se manda también el segundo y medio anterior: no se pierde ninguna palabra.
// - Tras un rato de silencio la charla se cierra sola y el micrófono vuelve a esperar.
// - No toca pantallas: avisa con funciones (`on`) y la página decide. Por eso sobrevive a cambiar de pantalla.
import { PcmTtsPlayer } from './pcm-tts-player.js';

export const FRAME_MS = 20, PRE_ROLL = 75, QUIET_MS = 25_000, UNHEARD_MS = 9_000, TICK_S = 15;

/** Distingue una voz cercana del ruido de la casa: el umbral sube con el ruido de fondo. Pura, para poder probarla. */
export function createVoiceGate({ min = 0.018, ratio = 3.2, need = 8, window = 14 } = {}) {
  let floor = 0.004, hard = 1; const recent = [];
  return {
    push(rms) {
      const loud = rms > Math.max(min, floor * ratio) * hard;
      floor += (rms - floor) * (rms > floor ? (loud ? 0.004 : 0.02) : 0.08);
      recent.push(loud); if (recent.length > window) recent.shift();
      return recent.filter(Boolean).length >= need;
    },
    clear() { recent.length = 0; },
    /** Lo oído no era para Janus (tele, ruido): la próxima vez hace falta más voz. */
    harder() { hard = Math.min(3, hard * 1.5); recent.length = 0; },
    easier() { hard = 1; },
  };
}
export function toBase64(buffer) { const bytes = new Uint8Array(buffer); let out = ''; for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(out); }
export function fromBase64(text) { const raw = atob(text), bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i); return bytes.buffer; }
const fault = (code, message) => Object.assign(new Error(message || code), { code });
const later = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Protocolo de la charla: contesta los latidos, ejecuta las herramientas y traduce el resto. */
export function openTalk({ url, init, tools, on, WebSocketImpl = WebSocket }) {
  const socket = new WebSocketImpl(url, 'convai');
  let ready = false, dead = false; const waiting = [], cut = { event: 0 };
  const raw = (message) => { try { socket.send(JSON.stringify(message)); } catch { /* cerrándose */ } };
  const send = (message) => { if (dead) return; if (ready) raw(message); else waiting.push(message); };
  const end = (code, reason) => { if (dead) return; dead = true; on.end?.(code, reason); };
  socket.onopen = () => raw({ type: 'conversation_initiation_client_data', ...init });
  socket.onerror = () => end(0, 'network');
  socket.onclose = (event) => end(event.code, event.reason);
  socket.onmessage = async (event) => {
    let data; try { data = JSON.parse(event.data); } catch { return; }
    if (dead) return;
    switch (data.type) {
      case 'conversation_initiation_metadata': {
        const format = /^pcm_(\d+)$/.exec(data.conversation_initiation_metadata_event?.agent_output_audio_format || '');
        ready = true; on.ready?.(format ? Number(format[1]) : 16000); for (const message of waiting.splice(0)) raw(message); break;
      }
      case 'ping': { const { event_id: id, ping_ms: wait } = data.ping_event || {}; setTimeout(() => { if (!dead) raw({ type: 'pong', event_id: id }); }, wait || 0); break; }
      case 'audio': if ((data.audio_event?.event_id ?? 0) > cut.event || !cut.event) on.audio?.(data.audio_event?.audio_base_64 || ''); break;
      case 'interruption': cut.event = data.interruption_event?.event_id || 0; on.interrupt?.(); break;
      case 'tentative_user_transcript': on.user?.(data.tentative_user_transcription_event?.user_transcript || '', false); break;
      case 'user_transcript': on.user?.(data.user_transcription_event?.user_transcript || '', true); break;
      case 'agent_response': on.agent?.(data.agent_response_event?.agent_response || '', false); break;
      case 'agent_response_correction': on.agent?.(data.agent_response_correction_event?.corrected_agent_response || '', true); break;
      case 'client_tool_call': {
        const { tool_name: name, tool_call_id: id, parameters } = data.client_tool_call || {}; let result = '', failed = false;
        on.tool?.(name, true);
        try { const run = Object.hasOwn(tools || {}, name) ? tools[name] : null; if (!run) throw new Error('No existe esa función.'); result = String(await run(parameters || {}) ?? 'Hecho.').slice(0, 6000); } catch (error) { failed = true; result = String(error?.message || 'No se pudo hacer.').slice(0, 400); }
        on.tool?.(name, false); send({ type: 'client_tool_result', tool_call_id: id, result, is_error: failed }); break;
      }
      default: break;
    }
  };
  return { send, close: () => { dead = true; try { socket.close(1000); } catch { /* ya cerrado */ } }, get ready() { return ready; } };
}

export function createJanusLive({ headers, fetchImpl = (...args) => fetch(...args), WebSocketImpl, win = globalThis, tools = {}, profile = () => 'melanie', language = () => 'es', briefing = () => '', renew = async () => {}, on = {} }) {
  let blockedUntil = 0, blockedCode = '';
  async function api(body) {
    const post = () => fetchImpl('/api/voice/live', { method: 'POST', cache: 'no-store', headers: { ...headers(), 'content-type': 'application/json' }, body: JSON.stringify(body) });
    let response; try { response = await post(); if (response.status === 401) { await renew(); response = await post(); } } catch { throw fault('offline'); }
    const data = await response.json().catch(() => ({}));
    if (response.ok && data.ok) return data;
    if (['no_key', 'no_permission', 'no_agent', 'daily_limit'].includes(data.code)) { blockedCode = data.code; if (!body.text) blockedUntil = Date.now() + 5 * 60_000; }
    throw fault(data.code || 'refused', data.error);
  }

  /** Una pregunta escrita, contestada por escrito. No usa minutos de voz. */
  async function ask(text, { timeoutMs = 25_000, context = briefing() } = {}) {
    if (win.navigator?.onLine === false) throw fault('offline');
    const { url } = await api({ text: true }); let answer = '', settle, working = 0;
    return await new Promise((resolve, reject) => {
      const finish = (error) => { clearTimeout(settle); clearTimeout(limit); talk.close(); if (answer) resolve(answer.trim()); else reject(error || fault('empty')); };
      const limit = setTimeout(() => finish(fault('timeout')), timeoutMs);
      const quiet = () => { clearTimeout(settle); settle = setTimeout(() => { if (!working) finish(); }, 1300); };
      const talk = openTalk({ url, tools, WebSocketImpl, init: { conversation_config_override: { agent: { language: language(), first_message: '' }, conversation: { text_only: true } } }, on: {
        agent(line, corrected) { if (!line.trim()) return; answer = corrected ? line : answer ? answer + '\n' + line : line; quiet(); },
        tool(_name, busy) { working += busy ? 1 : -1; if (busy) { clearTimeout(settle); answer = ''; } else quiet(); if (!answer) clearTimeout(settle); },
        end() { finish(fault('closed')); },
      } });
      if (context) talk.send({ type: 'contextual_update', text: context });
      talk.send({ type: 'user_message', text });
    });
  }

  let mic = null, player = null, context = null, talk = null, opening = 0, frames = [], running = false, deaf = false, rate = 16000;
  let lastVoice = 0, openedAt = 0, heardUser = false, tick = 0, watch = 0, meter = 0, run = 0, tools_ = 0;
  const gate = createVoiceGate();
  const state = (name) => { if (running) on.state?.(name); };
  const speaking = () => Boolean(player?.pending());

  function frame({ pcm, rms }) {
    if (!running || deaf) { frames.length = 0; return; }
    if (speaking()) lastVoice = Date.now();
    on.level?.(rms);
    if (talk) {
      // Mientras Janus suena, lo flojo es su propio eco: solo una voz clara lo interrumpe.
      const quiet = speaking() && rms < 0.03;
      if (rms > 0.02) lastVoice = Date.now();
      talk.send({ user_audio_chunk: toBase64(quiet ? new ArrayBuffer(pcm.byteLength) : pcm) }); return;
    }
    frames.push(pcm);
    if (opening) return; // lo dicho mientras se abre la charla se guarda entero
    if (frames.length > PRE_ROLL) frames.shift();
    if (gate.push(rms) && Date.now() > blockedUntil) void begin();
  }
  /** Junta trozos de 20 ms en envíos de 100 ms. */
  function flush() { const batch = frames; frames = []; for (let i = 0; i < batch.length; i += 5) { const part = batch.slice(i, i + 5), size = part.reduce((n, b) => n + b.byteLength, 0), all = new Uint8Array(size); let at = 0; for (const b of part) { all.set(new Uint8Array(b), at); at += b.byteLength; } talk?.send({ user_audio_chunk: toBase64(all.buffer) }); } }

  async function begin() {
    if (talk || opening || !running) return;
    const mine = opening = ++run; lastVoice = Date.now(); heardUser = false; on.wake?.();
    try {
      if (win.navigator?.onLine === false) throw fault('offline');
      const { url, voiceId } = await api({ profile: profile() }); if (mine !== opening) return;
      const opened = openTalk({ url, tools, WebSocketImpl, init: { conversation_config_override: { agent: { language: language(), first_message: '' }, ...(voiceId ? { tts: { voice_id: voiceId } } : {}) } }, on: {
        ready(hz) { rate = hz; openedAt = Date.now(); clearInterval(tick); tick = setInterval(() => { api({ seconds: TICK_S }).then((r) => { if (r.secondsLeft <= 0) { blockedCode = 'daily_limit'; blockedUntil = Date.now() + 5 * 60_000; rest('daily_limit'); } }, () => {}); }, TICK_S * 1000); },
        audio(base64) { if (!base64) return; lastVoice = Date.now(); state('habla'); void player.enqueue(fromBase64(base64), `audio/pcm;rate=${rate};channels=1;format=s16le`).catch(() => {}); },
        interrupt() { player.interrupt(); state('escucha'); },
        user(text, final) { if (!text.trim()) return; heardUser = true; gate.easier(); lastVoice = Date.now(); on.user?.(text.trim(), final); if (final && !speaking()) state('piensa'); },
        agent(text, corrected) { if (text.trim()) on.agent?.(text.trim(), corrected); },
        tool(name, busy) { tools_ += busy ? 1 : -1; lastVoice = Date.now(); on.tool?.(name, busy); if (busy) state('piensa'); },
        end(code, reason) { if (talk === opened) rest(code === 1000 ? '' : 'cut', reason); },
      } });
      talk = opened; opening = 0;
      const known = briefing(); if (known) talk.send({ type: 'contextual_update', text: known });
      flush();
    } catch (error) { if (mine === opening) opening = 0; frames.length = 0; gate.clear(); if (!blockedUntil || blockedUntil < Date.now()) blockedUntil = Date.now() + 15_000; on.trouble?.(error?.code || 'refused', error?.message); state('escucha'); }
  }
  /** Cierra la charla y vuelve a esperar con el micrófono abierto solo en el aparato. */
  function rest(why) {
    clearInterval(tick); if (openedAt) { const used = Math.round((Date.now() - openedAt) / 1000) % TICK_S; if (used) api({ seconds: used }).catch(() => {}); } openedAt = 0;
    const had = talk; talk = null; opening = 0; tools_ = 0; had?.close(); frames.length = 0; gate.clear(); if (had && !heardUser) gate.harder();
    if (why) on.trouble?.(why); on.rest?.(); state('escucha');
  }

  /** Permisos ya concedidos: puede empezar sin que nadie toque nada. */
  async function mayStart() { try { return (await win.navigator.permissions.query({ name: 'microphone' })).state === 'granted'; } catch { return false; } }

  async function start() {
    if (running) return true;
    if (!win.navigator?.mediaDevices?.getUserMedia || !win.AudioWorkletNode) throw fault('unsupported');
    running = true; const mine = ++run;
    try {
      context = context && context.state !== 'closed' ? context : new win.AudioContext({ latencyHint: 'interactive' });
      const wake = context.resume(); // el navegador solo deja sonar en la app instalada o tras un toque
      const stream = await win.navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      if (!running || mine !== run) { stream.getTracks().forEach((track) => track.stop()); return false; }
      await Promise.race([wake, later(700)]);
      if (context.state !== 'running') { stream.getTracks().forEach((track) => track.stop()); throw fault('needs_touch'); }
      await context.audioWorklet.addModule('/pcm-capture-worklet.js');
      const node = new win.AudioWorkletNode(context, 'janus-pcm-capture', { numberOfOutputs: 1, processorOptions: { targetSampleRate: 16000, frameMs: FRAME_MS } });
      const source = context.createMediaStreamSource(stream); source.connect(node); node.connect(context.destination);
      node.port.onmessage = (event) => { if (event.data?.type === 'pcm') frame(event.data); };
      mic = { stream, node, source }; player = new PcmTtsPlayer({ audioContextFactory: () => context });
      stream.getAudioTracks()[0]?.addEventListener('ended', () => { if (mic?.stream === stream) { stop(); on.trouble?.('mic_lost'); } });
    } catch (error) {
      if (mine === run) { running = false; mic = null; }
      const name = error?.name; throw error?.code ? error : fault(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'mic', error?.message);
    }
    clearInterval(watch); let sounding = false;
    watch = setInterval(() => {
      if (!talk) return; const now = Date.now();
      if (speaking()) { sounding = true; lastVoice = now; } else if (sounding) { sounding = false; state('escucha'); }
      if (!tools_ && now - lastVoice > QUIET_MS) rest(''); else if (!heardUser && openedAt && now - openedAt > UNHEARD_MS && !speaking()) rest('');
    }, 200);
    clearInterval(meter); meter = setInterval(() => { if (speaking()) on.mouth?.(player.level()); }, 80);
    state('escucha'); return true;
  }
  function stop() {
    if (!running) return; if (talk || opening) rest(''); running = false; run += 1; opening = 0; clearInterval(watch); clearInterval(meter); clearInterval(tick); frames.length = 0;
    player?.interrupt(); if (mic) { mic.node.port.onmessage = null; mic.source.disconnect(); mic.node.disconnect(); mic.stream.getTracks().forEach((track) => track.stop()); mic = null; }
  }
  return {
    ask, start, stop, mayStart, wake: () => begin(),
    /** Janus habla por otro altavoz (saludo, lectura): no debe oírse a sí mismo. */
    deaf(value) { deaf = Boolean(value); frames.length = 0; gate.clear(); },
    tell(text) { if (talk && text) talk.send({ type: 'contextual_update', text }); },
    hush() { player?.interrupt(); },
    get running() { return running; }, get talking() { return Boolean(talk || opening); }, get blocked() { return blockedUntil > Date.now() ? blockedCode || 'offline' : ''; },
    get left() { return blockedCode; },
  };
}
