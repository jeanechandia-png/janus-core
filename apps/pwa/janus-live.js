// JANUS · conversación en directo (pieza reutilizable). Un micrófono que ya está escuchando y una charla que se abre sola.
//
// Cómo funciona:
// - El micrófono se queda abierto en ESTE aparato. Mientras nadie habla no se envía nada fuera ni se gasta nada.
// - Al oír una voz se abre la charla y se manda también el segundo y medio anterior: no se pierde ninguna palabra.
// - Tras un rato de silencio la charla se cierra sola y el micrófono vuelve a esperar.
// - No toca pantallas: avisa con funciones (`on`) y la página decide. Por eso sobrevive a cambiar de pantalla.
import { PcmTtsPlayer } from './pcm-tts-player.js';

export const FRAME_MS = 20, PRE_ROLL = 75, QUIET_MS = 25_000, UNHEARD_MS = 9_000, CALLED_MS = 15_000, DEAD_MS = 6_000, TICK_S = 15;
const ANSWER_MS = 10_000, OPEN_MS = 9_000; // sin respuesta o sin abrirse en este tiempo, se cambia de camino

/** Distingue una voz del ruido de la casa: el umbral sigue al ruido de fondo, así vale también hablar bajo o lejos. Pura, para poder probarla. */
export function createVoiceGate({ min = 0.0055, ratio = 2.6, need = 7, window = 16 } = {}) {
  let floor = 0.004, hard = 1; const recent = [];
  const bar = () => Math.max(min, floor * ratio);
  return {
    push(rms) {
      const loud = rms > bar() * hard;
      floor += (rms - floor) * (rms > floor ? (loud ? 0.004 : 0.02) : 0.08);
      hard = Math.max(1, hard - 0.0002); // en un minuto y medio vuelve a oír como al principio
      recent.push(loud); if (recent.length > window) recent.shift();
      return recent.filter(Boolean).length >= need;
    },
    clear() { recent.length = 0; },
    /** Lo oído no era para Janus (tele, ruido): durante un rato hace falta algo más de voz. Nunca se queda sordo. */
    harder() { hard = Math.min(1.8, hard * 1.3); recent.length = 0; },
    easier() { hard = 1; },
    get bar() { return bar(); },
  };
}
/** Sube una voz floja hasta un volumen que el servicio entiende bien. No toca una voz normal ni sube el puro ruido. */
export function createBooster({ target = 0.09, most = 8 } = {}) {
  let level = target;
  return {
    hear(rms, bar) { if (rms > bar) level += (rms - level) * (rms > level ? 0.3 : 0.03); },
    get gain() { return Math.min(most, Math.max(1, target / Math.max(level, 0.001))); },
    apply(buffer) {
      const gain = this.gain; if (gain < 1.15) return buffer;
      const pcm = new Int16Array(buffer.slice(0)); for (let i = 0; i < pcm.length; i += 1) pcm[i] = Math.max(-32768, Math.min(32767, Math.round(pcm[i] * gain)));
      return pcm.buffer;
    },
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

export function createJanusLive({ headers, fetchImpl = (...args) => fetch(...args), WebSocketImpl, win = globalThis, tools = {}, profile = () => 'melanie', own = () => false, language = () => 'es', briefing = () => '', renew = async () => {}, on = {} }) {
  let blockedUntil = 0, blockedCode = '';
  async function api(body) {
    const post = () => fetchImpl('/api/voice/live', { method: 'POST', cache: 'no-store', headers: { ...headers(), 'content-type': 'application/json' }, body: JSON.stringify(body) });
    let response; try { response = await post(); if (response.status === 401) { await renew(); response = await post(); } } catch { throw fault('offline'); }
    const data = await response.json().catch(() => ({}));
    if (response.ok && data.ok) return data;
    if (['no_key', 'no_permission', 'no_agent', 'daily_limit'].includes(data.code)) { blockedCode = data.code; if (!body.text) blockedUntil = Date.now() + 5 * 60_000; }
    throw fault(data.code || 'refused', data.error);
  }

  /** Con una voz propia no hay charla del proveedor: se avisa ya, antes de que hable, para no perder su primera frase. */
  function ownTurn() { if (running && !talk && !opening && own()) void begin(true); }
  win.addEventListener?.('janus:voice-profile', () => { if (blockedCode === 'no_agent') { blockedUntil = 0; blockedCode = ''; } if (!deaf) ownTurn(); });

  let noted = '';
  /** Deja en el registro de ESTE aparato por qué no se pudo conversar. Solo el motivo, nunca lo que se dice. */
  function note(why) { if (!why || noted === why) return; noted = why; api({ note: why }).catch(() => {}); }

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
  let owed = 0, said = '', begun = 0; // lo que Jean acaba de decir y aún no tiene respuesta
  let called = false, alive = 0, plain = false; const gate = createVoiceGate(), boost = createBooster();
  const state = (name) => { if (running) on.state?.(name); };
  const speaking = () => Boolean(player?.pending());

  function frame({ pcm, rms }) {
    if (!running || deaf) { frames.length = 0; return; }
    if (speaking()) lastVoice = Date.now();
    on.level?.(rms); if (rms > 0.00002) alive = Date.now(); if (!speaking()) boost.hear(rms, gate.bar);
    if (talk) {
      // Mientras Janus suena, lo flojo es su propio eco: solo una voz clara lo interrumpe.
      const quiet = speaking() && rms < 0.03;
      if (rms > Math.max(0.01, gate.bar)) lastVoice = Date.now();
      talk.send({ user_audio_chunk: toBase64(quiet ? new ArrayBuffer(pcm.byteLength) : boost.apply(pcm)) }); return;
    }
    frames.push(pcm);
    if (opening) return; // lo dicho mientras se abre la charla se guarda entero
    if (frames.length > PRE_ROLL) frames.shift();
    if (gate.push(rms) && Date.now() > blockedUntil) void begin();
  }
  /** Junta trozos de 20 ms en envíos de 100 ms. */
  function flush() { const batch = frames; frames = []; for (let i = 0; i < batch.length; i += 5) { const part = batch.slice(i, i + 5), size = part.reduce((n, b) => n + b.byteLength, 0), all = new Uint8Array(size); let at = 0; for (const b of part) { all.set(new Uint8Array(b), at); at += b.byteLength; } talk?.send({ user_audio_chunk: toBase64(boost.apply(all.buffer)) }); } }

  /** `asked`: Jean ha tocado o acaba de ser saludado. Se abre ya, sin esperar a medir su voz. */
  async function begin(asked = false) {
    if (asked) called = true; if (talk || opening || !running) return;
    const mine = opening = ++run; lastVoice = begun = Date.now(); heardUser = false; owed = 0; if (!asked) on.wake?.();
    try {
      if (win.navigator?.onLine === false) throw fault('offline');
      const { url, voiceId } = await api({ profile: profile() }); if (mine !== opening) return;
      const opened = openTalk({ url, tools, WebSocketImpl, init: { conversation_config_override: { agent: { language: language(), first_message: '' }, ...(voiceId ? { tts: { voice_id: voiceId } } : {}) } }, on: {
        ready(hz) { rate = hz; openedAt = Date.now(); clearInterval(tick); tick = setInterval(() => { api({ seconds: TICK_S }).then((r) => { if (r.secondsLeft <= 0) { blockedCode = 'daily_limit'; blockedUntil = Date.now() + 5 * 60_000; rest('daily_limit'); } }, () => {}); }, TICK_S * 1000); },
        audio(base64) { if (!base64) return; owed = 0; lastVoice = Date.now(); state('habla'); void player.enqueue(fromBase64(base64), `audio/pcm;rate=${rate};channels=1;format=s16le`).catch(() => {}); },
        interrupt() { player.interrupt(); state('escucha'); },
        user(text, final) { if (!text.trim()) return; heardUser = true; gate.easier(); lastVoice = Date.now(); if (final) { said = text.trim(); owed = lastVoice; } else owed = 0; on.user?.(text.trim(), final); if (final && !speaking()) state('piensa'); },
        agent(text, corrected) { if (text.trim()) owed = 0; if (text.trim()) on.agent?.(text.trim(), corrected); },
        tool(name, busy) { tools_ += busy ? 1 : -1; lastVoice = Date.now(); owed = busy ? 0 : lastVoice; on.tool?.(name, busy); if (busy) state('piensa'); },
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
    const had = talk, missed = had && !heardUser && !why, wasCalled = called; talk = null; opening = 0; tools_ = 0; owed = 0; called = false; had?.close(); frames.length = 0; gate.clear(); if (missed && !wasCalled) gate.harder();
    if (missed && wasCalled) on.trouble?.('unheard');
    if (why) on.trouble?.(why); on.rest?.(); state('escucha');
  }

  /** Permisos ya concedidos: puede empezar sin que nadie toque nada. */
  async function mayStart() { try { return (await win.navigator.permissions.query({ name: 'microphone' })).state === 'granted'; } catch { return false; } }

  const listen = () => win.navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: !plain, autoGainControl: true, channelCount: 1 } });
  function plug(stream) {
    const node = new win.AudioWorkletNode(context, 'janus-pcm-capture', { numberOfOutputs: 1, processorOptions: { targetSampleRate: 16000, frameMs: FRAME_MS } });
    const source = context.createMediaStreamSource(stream); source.connect(node); node.connect(context.destination);
    node.port.onmessage = (event) => { if (event.data?.type === 'pcm') frame(event.data); };
    mic = { stream, node, source }; alive = Date.now();
    stream.getAudioTracks()[0]?.addEventListener('ended', () => { if (mic?.stream === stream) { stop(); on.trouble?.('mic_lost'); } });
  }
  function unplug() { if (!mic) return; const old = mic; mic = null; old.node.port.onmessage = null; old.source.disconnect(); old.node.disconnect(); old.stream.getTracks().forEach((track) => track.stop()); }
  /** El micrófono está abierto pero no entrega nada (otra app lo tiene, o el aparato lo dio mudo): se vuelve a pedir una vez y, si sigue igual, se dice. */
  async function revive() {
    alive = Date.now(); if (plain) { on.trouble?.('mic_silent'); alive += 60_000; return; }
    plain = true; const mine = run; unplug();
    try { const stream = await listen(); if (!running || mine !== run) { stream.getTracks().forEach((track) => track.stop()); return; } plug(stream); } catch { stop(); on.trouble?.('mic_lost'); }
  }

  async function start() {
    if (running) return true;
    if (!win.navigator?.mediaDevices?.getUserMedia || !win.AudioWorkletNode) throw fault('unsupported');
    running = true; const mine = ++run;
    try {
      context = context && context.state !== 'closed' ? context : new win.AudioContext({ latencyHint: 'interactive' });
      const wake = context.resume(); // el navegador solo deja sonar en la app instalada o tras un toque
      const stream = await listen();
      if (!running || mine !== run) { stream.getTracks().forEach((track) => track.stop()); return false; }
      await Promise.race([wake, later(700)]);
      if (context.state !== 'running') { stream.getTracks().forEach((track) => track.stop()); throw fault('needs_touch'); }
      await context.audioWorklet.addModule('/pcm-capture-worklet.js');
      plug(stream); player = new PcmTtsPlayer({ audioContextFactory: () => context });
    } catch (error) {
      if (mine === run) { running = false; mic = null; }
      const name = error?.name; throw error?.code ? error : fault(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'mic', error?.message);
    }
    clearInterval(watch); let sounding = false;
    watch = setInterval(() => {
      const now = Date.now(); if (context?.state === 'suspended') void context.resume().catch(() => {}); if (deaf || speaking()) alive = Math.max(alive, now); else if (mic && now - alive > DEAD_MS) void revive();
      if (!talk) return;
      if (!openedAt && now - begun > OPEN_MS) { rest('cut'); return; } // la charla no llegó a abrirse
      if (owed && !tools_ && !speaking() && now - owed > ANSWER_MS) { if (on.pending?.() === false) { owed = 0; return; } rest(''); on.trouble?.('silent', said); return; } // nunca se queda callado: contesta por otro camino
      if (speaking()) { sounding = true; lastVoice = now; } else if (sounding) { sounding = false; state('escucha'); }
      if (!tools_ && now - lastVoice > QUIET_MS) rest(''); else if (!heardUser && openedAt && now - openedAt > (called ? CALLED_MS : UNHEARD_MS) && !speaking()) rest('');
    }, 200);
    clearInterval(meter); meter = setInterval(() => { if (speaking()) on.mouth?.(player.level()); }, 80);
    state('escucha'); return true;
  }
  function stop() {
    if (!running) return; if (talk || opening) rest(''); running = false; run += 1; opening = 0; clearInterval(watch); clearInterval(meter); clearInterval(tick); frames.length = 0;
    called = false; plain = false; player?.interrupt(); unplug();
  }
  return {
    ask, start, stop, mayStart, wake: () => begin(true),
    /** Suelta la charla abierta sin apagar el micrófono: la voz se decide al abrirla, así que cambiarla exige abrir otra. */
    leave() { if (!talk && !opening) return false; heardUser = true; player?.interrupt(); rest(''); return true; },
    /** Janus habla por otro altavoz (saludo, lectura): no debe oírse a sí mismo. */
    deaf(value) { deaf = Boolean(value); frames.length = 0; gate.clear(); if (!deaf) ownTurn(); },
    tell(text) { if (talk && text) talk.send({ type: 'contextual_update', text }); },
    note,
    hush() { player?.interrupt(); },
    get running() { return running; }, get talking() { return Boolean(talk || opening); }, get blocked() { return blockedUntil > Date.now() ? blockedCode || 'offline' : ''; },
    get left() { return blockedCode; },
  };
}
