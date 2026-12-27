export function parsePcmMimeType(mimeType) {
  if (typeof mimeType !== 'string') return null;
  const parts = mimeType.split(';').map((part) => part.trim());
  if (parts[0]?.toLowerCase() !== 'audio/pcm') return null;

  const params = new Map();
  for (const part of parts.slice(1)) {
    const separator = part.indexOf('=');
    if (separator <= 0) continue;
    params.set(part.slice(0, separator).trim().toLowerCase(), part.slice(separator + 1).trim().toLowerCase());
  }

  const sampleRate = Number(params.get('rate'));
  const channels = Number(params.get('channels'));
  const format = params.get('format');
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 192000) return null;
  if (!Number.isInteger(channels) || channels < 1 || channels > 2) return null;
  if (format !== 's16le') return null;

  return { sampleRate, channels, format };
}

/** Volumen de la voz de Janus en este aparato, en tanto por ciento. Uno solo para la conversación y para las respuestas leídas. */
const outputs = new Set();
const stored = () => { try { const value = Number(localStorage.getItem('janus-volume')); return value >= 20 && value <= 200 ? value : 100; } catch { return 100; } };
let percent = stored();
export const voiceVolume = {
  get: () => percent,
  set(value) { percent = Math.min(200, Math.max(20, Math.round(value))); try { localStorage.setItem('janus-volume', String(percent)); } catch { /* sin almacenamiento: vale para esta visita */ } for (const gain of outputs) gain.gain.value = percent / 100; },
};
globalThis.JanusVolume = voiceVolume;

/** Cuánto sonido conviene tener antes de empezar para no cortarse a mitad: si el aparato genera más despacio de lo que se oye, espera lo justo. `made` segundos de sonido llegados en `spent` segundos, sin contar el primer trozo. */
export function leadSeconds(made, spent, expected) {
  const rate = spent > 0 ? made / spent : Infinity;
  return rate >= 1.1 ? 0.25 : Math.max(0.25, Math.min(expected, 60) * (1 - rate / 1.1));
}
/**
 * Hace sonar una respuesta PCM según se genera. Con el primer trozo aún no se sabe a qué ritmo llegan: empieza, como pronto, con el segundo. Avisa con `onStart` en cuanto empieza a oírse y termina cuando ha llegado todo.
 * `expected`: segundos que se esperan de sonido (de 12 a 14 caracteres por segundo: mejor de más que de menos). `now` solo cambia en las pruebas.
 */
export async function playPcmStream(player, response, { expected = 0, signal, onStart = () => {}, now = () => performance.now() } = {}) {
  const mime = response.headers.get('content-type'), format = parsePcmMimeType(mime); if (!format) throw new Error('Formato de voz no compatible.');
  const frame = format.channels * 2, second = format.sampleRate * frame, reader = response.body.getReader();
  let parts = [], waiting = 0, total = 0, first = 0, from = 0, playing = false;
  const push = async () => {
    const all = new Uint8Array(waiting); let at = 0; for (const part of parts) { all.set(part, at); at += part.length; }
    const whole = waiting - (waiting % frame); parts = waiting > whole ? [all.slice(whole)] : []; waiting -= whole;
    if (whole) { await player.enqueue(all.slice(0, whole).buffer, mime); if (!playing) { playing = true; onStart(); } }
  };
  for (;;) {
    const { done, value } = await reader.read(); if (signal?.aborted) { void reader.cancel().catch(() => {}); return false; }
    if (value?.length) { if (!first) { first = value.length; from = now(); } parts.push(value); waiting += value.length; total += value.length; }
    if (done) { if (waiting >= frame) await push(); return playing; }
    if (playing ? waiting >= second / 10 : total > first && total / second >= leadSeconds((total - first) / second, (now() - from) / 1000, expected)) await push();
  }
}

export class PcmTtsPlayer {
  constructor(options = {}) {
    this.audioContextFactory = options.audioContextFactory ?? (() => {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) throw new Error('AudioContext no está disponible.');
      return new AudioContextClass({ latencyHint: 'interactive' });
    });
    this.context = null;
    this.nextStartTime = 0;
    this.sources = new Map();
    this.generation = 0;
  }

  async enqueue(arrayBuffer, mimeType) {
    if (!(arrayBuffer instanceof ArrayBuffer)) throw new Error('TTS PCM debe recibirse como ArrayBuffer.');
    const format = parsePcmMimeType(mimeType);
    if (!format) throw new Error(`Formato TTS PCM no compatible: ${mimeType ?? 'desconocido'}`);

    const bytesPerFrame = format.channels * 2;
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength % bytesPerFrame !== 0) {
      throw new Error('Frame TTS PCM inválido.');
    }

    const generation = this.generation;
    const context = await this.ensureContext();
    const view = new DataView(arrayBuffer);
    const frameCount = arrayBuffer.byteLength / bytesPerFrame;
    const buffer = context.createBuffer(format.channels, frameCount, format.sampleRate);

    for (let channel = 0; channel < format.channels; channel += 1) {
      const output = buffer.getChannelData(channel);
      for (let frame = 0; frame < frameCount; frame += 1) {
        const offset = (frame * format.channels + channel) * 2;
        output[frame] = view.getInt16(offset, true) / 32768;
      }
    }

    if (generation !== this.generation) return;

    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.output(context));
    const startAt = Math.max(context.currentTime + 0.015, this.nextStartTime);
    source.start(startAt);
    this.nextStartTime = startAt + buffer.duration;
    // Fuerza del sonido cada 50 ms: con ella la boca de Janus se mueve al compás de lo que suena.
    const samples = buffer.getChannelData(0), step = Math.max(1, Math.round(format.sampleRate / 20)), loud = [];
    for (let from = 0; from < samples.length; from += step) { let sum = 0; const to = Math.min(samples.length, from + step); for (let i = from; i < to; i += 1) sum += samples[i] * samples[i]; loud.push(Math.sqrt(sum / (to - from))); }
    this.sources.set(source, { startAt, endAt: this.nextStartTime, loud });
    source.onended = () => this.sources.delete(source);
  }

  /** Salida común con el volumen elegido. El limitador evita que una voz subida suene rota. */
  output(context) {
    if (this.out?.context === context) return this.out.node;
    if (typeof context.createGain !== 'function' || typeof context.createDynamicsCompressor !== 'function') return context.destination;
    if (this.out) outputs.delete(this.out.node);
    const node = context.createGain(), limit = context.createDynamicsCompressor();
    limit.threshold.value = -3; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.002; limit.release.value = 0.1;
    node.gain.value = percent / 100; node.connect(limit); limit.connect(context.destination); outputs.add(node); this.out = { context, node };
    return node;
  }

  isPlaying() {
    if (this.context?.state !== 'running') return false;
    const time = this.context.currentTime;
    return Array.from(this.sources.values()).some(({ startAt, endAt }) => time >= startAt && time < endAt);
  }

  /** Fuerza (0–1) de lo que suena ahora mismo. */
  level() {
    if (this.context?.state !== 'running') return 0;
    const time = this.context.currentTime;
    for (const { startAt, endAt, loud } of this.sources.values()) if (time >= startAt && time < endAt) return loud?.[Math.floor((time - startAt) * 20)] ?? 0;
    return 0;
  }

  /** Queda sonido por oír, también el que aún no ha empezado. En pausa no suena nada: no hace esperar a nadie. */
  pending() { return this.context?.state === 'running' && this.sources.size > 0; }

  interrupt() {
    this.generation += 1;
    for (const source of this.sources.keys()) {
      try {
        source.stop();
      } catch {
        // Source ya finalizada.
      }
      try {
        source.disconnect();
      } catch {
        // No hay conexión activa.
      }
    }
    this.sources.clear();
    this.nextStartTime = 0;
  }

  async close() {
    this.interrupt();
    const context = this.context;
    this.context = null;
    if (this.out) { outputs.delete(this.out.node); this.out = null; }
    if (context && context.state !== 'closed') await context.close().catch(() => undefined);
  }

  async ensureContext() {
    if (!this.context || this.context.state === 'closed') {
      this.context = this.audioContextFactory();
      this.nextStartTime = 0;
    }
    if (this.context.state === 'suspended') await this.context.resume();
    return this.context;
  }
}
