/** Audio WAV sin dependencias: leer, escribir, cambiar de frecuencia y medir si una grabación sirve. */
import { VoiceForgeError } from './types.js';

export interface Sound { samples: Float32Array; rate: number }
/** Se escribe dentro de cada archivo que sale de aquí: dice en claro que la voz es sintética. */
export const AI_NOTICE = 'Voz generada con IA (JANUS, voz propia).';
export const MAX_WAV_BYTES = 40 * 1024 * 1024;
const MAX_REFERENCE_SECONDS = 28;

const tag = (bytes: Uint8Array, at: number): string => String.fromCharCode(...bytes.subarray(at, at + 4));
const bad = (message: string) => new VoiceForgeError('bad_sample', message);

/** Lee PCM de 8, 16, 24 o 32 bits y coma flotante de 32. Mezcla los canales en uno. */
export function readWav(bytes: Uint8Array): Sound {
  if (bytes.length < 44 || bytes.length > MAX_WAV_BYTES || tag(bytes, 0) !== 'RIFF' || tag(bytes, 8) !== 'WAVE') throw bad('Ese archivo no es una grabación WAV válida.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 12, format = 0, channels = 0, rate = 0, bits = 0;
  while (at + 8 <= bytes.length) {
    const id = tag(bytes, at), size = view.getUint32(at + 4, true), body = at + 8;
    if (id === 'fmt ' && body + 16 <= bytes.length) {
      format = view.getUint16(body, true); channels = view.getUint16(body + 2, true); rate = view.getUint32(body + 4, true); bits = view.getUint16(body + 14, true);
      if (format === 0xfffe && body + 26 <= bytes.length) format = view.getUint16(body + 24, true); // WAVE_FORMAT_EXTENSIBLE
    } else if (id === 'data') {
      const width = bits / 8, known = (format === 1 && [8, 16, 24, 32].includes(bits)) || (format === 3 && bits === 32);
      if (!known || channels < 1 || channels > 8 || rate < 8000 || rate > 192000) throw bad('Ese formato de grabación no se puede leer.');
      // Un audio en directo declara un tamaño enorme: vale lo que haya llegado de verdad.
      const frame = width * channels, frames = Math.floor(Math.min(size, bytes.length - body) / frame), samples = new Float32Array(frames);
      const read = format === 3 ? (p: number) => view.getFloat32(p, true) : bits === 16 ? (p: number) => view.getInt16(p, true) / 32768
        : bits === 24 ? (p: number) => ((view.getUint8(p) | (view.getUint8(p + 1) << 8) | (view.getInt8(p + 2) << 16)) / 8388608)
        : bits === 32 ? (p: number) => view.getInt32(p, true) / 2147483648 : (p: number) => (view.getUint8(p) - 128) / 128;
      for (let i = 0; i < frames; i += 1) {
        let sum = 0; for (let c = 0; c < channels; c += 1) sum += read(body + i * frame + c * width);
        const value = sum / channels; samples[i] = Number.isFinite(value) ? value : 0;
      }
      return { samples, rate };
    }
    at = body + size + (size % 2);
  }
  throw bad('La grabación está vacía o incompleta.');
}

export function toPcm16(samples: Float32Array): Uint8Array {
  const out = new Uint8Array(samples.length * 2), view = new DataView(out.buffer);
  for (let i = 0; i < samples.length; i += 1) view.setInt16(i * 2, Math.max(-32768, Math.min(32767, Math.round(samples[i]! * 32768))), true);
  return out;
}
export function fromPcm16(bytes: Uint8Array): Float32Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = new Float32Array(Math.floor(bytes.length / 2));
  for (let i = 0; i < out.length; i += 1) out[i] = view.getInt16(i * 2, true) / 32768;
  return out;
}

/** WAV PCM de 16 bits y un canal. `notice` deja escrito dentro del archivo que la voz es sintética. */
export function writeWav(sound: Sound, notice = ''): Uint8Array {
  const pcm = toPcm16(sound.samples), text = notice ? new TextEncoder().encode(notice + '\0') : new Uint8Array(0);
  const padded = text.length + (text.length % 2), info = text.length ? 8 + 4 + 8 + padded : 0;
  const out = new Uint8Array(44 + pcm.length + info), view = new DataView(out.buffer);
  const put = (at: number, value: string) => { for (let i = 0; i < 4; i += 1) out[at + i] = value.charCodeAt(i); };
  put(0, 'RIFF'); view.setUint32(4, out.length - 8, true); put(8, 'WAVE'); put(12, 'fmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, sound.rate, true); view.setUint32(28, sound.rate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); put(36, 'data'); view.setUint32(40, pcm.length, true); out.set(pcm, 44);
  if (info) { const at = 44 + pcm.length; put(at, 'LIST'); view.setUint32(at + 4, info - 8, true); put(at + 8, 'INFO'); put(at + 12, 'ICMT'); view.setUint32(at + 16, text.length, true); out.set(text, at + 20); }
  return out;
}

/** Cambia la frecuencia de muestreo con un filtro de seno cardinal enventanado: sin silbidos al bajar de 48 a 24 kHz. */
export function resample(sound: Sound, rate: number): Sound {
  if (sound.rate === rate) return sound;
  const step = sound.rate / rate, cut = Math.min(1, rate / sound.rate) * 0.94, zeros = 16, reach = zeros / cut, grid = 256;
  const table = new Float32Array(zeros * grid + 2);
  for (let i = 0; i < table.length; i += 1) { const x = i / grid, w = 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, x / zeros)); table[i] = (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * w * cut; }
  const input = sound.samples, out = new Float32Array(Math.floor(input.length / step));
  for (let i = 0; i < out.length; i += 1) {
    const at = i * step, from = Math.max(0, Math.ceil(at - reach)), to = Math.min(input.length - 1, Math.floor(at + reach)); let sum = 0;
    for (let k = from; k <= to; k += 1) { const x = Math.abs(at - k) * cut * grid, j = x | 0; sum += input[k]! * (table[j]! + (table[j + 1]! - table[j]!) * (x - j)); }
    out[i] = sum;
  }
  return { samples: out, rate };
}

/** Fuerza de cada tramo de 20 ms. */
function loudness(sound: Sound): Float32Array {
  const step = Math.max(1, Math.round(sound.rate / 50)), out = new Float32Array(Math.ceil(sound.samples.length / step));
  for (let i = 0; i < out.length; i += 1) { let sum = 0, n = 0; for (let k = i * step; k < Math.min(sound.samples.length, (i + 1) * step); k += 1) { sum += sound.samples[k]! ** 2; n += 1; } out[i] = Math.sqrt(sum / Math.max(1, n)); }
  return out;
}
const at = (sorted: Float32Array, share: number): number => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0;
const db = (ratio: number): number => 20 * Math.log10(Math.max(1e-9, ratio));

export interface SampleReport { seconds: number; speechSeconds: number; rate: number; noiseDb: number; clipped: number; problems: string[]; advice: string[] }

/** Mide una grabación. `problems` impide usarla; `advice` solo avisa de que saldría mejor repitiéndola. */
export function checkSample(sound: Sound, minSeconds = 8): SampleReport {
  const seconds = sound.samples.length / sound.rate, levels = loudness(sound), sorted = Float32Array.from(levels).sort(), voice = at(sorted, 0.9), floor = at(sorted, 0.08);
  let hits = 0; for (const value of sound.samples) if (Math.abs(value) >= 0.985) hits += 1;
  const speechSeconds = levels.reduce((sum, level) => sum + (level > Math.max(voice * 0.12, 0.002) ? 1 : 0), 0) / 50, clipped = sound.samples.length ? hits / sound.samples.length : 0;
  const noiseDb = db(voice / Math.max(floor, 1e-5)), problems: string[] = [], advice: string[] = [];
  if (sound.rate < 16000) problems.push('La grabación tiene poca calidad (menos de 16 kHz). Grábala con Janus o con la grabadora del teléfono.');
  if (voice < 0.004) problems.push('Casi no se oye nada. Acércate al micrófono y vuelve a grabar.');
  else if (speechSeconds < minSeconds) problems.push(`Hay muy poca voz: ${Math.round(speechSeconds)} segundos. Hacen falta al menos ${minSeconds}.`);
  if (voice >= 0.004 && noiseDb < 9) problems.push('Hay demasiado ruido de fondo. Busca un sitio tranquilo y vuelve a grabar.');
  else if (voice >= 0.004 && noiseDb < 20) advice.push('Se oye algo de ruido de fondo; en un sitio más tranquilo quedará mejor.');
  if (clipped > 0.004) problems.push('El sonido llega roto por estar demasiado alto. Aléjate un poco del micrófono y vuelve a grabar.');
  else if (clipped > 0.0004) advice.push('Algún momento suena demasiado alto; aléjate un poco del micrófono.');
  return { seconds, speechSeconds, rate: sound.rate, noiseDb: Math.round(noiseDb), clipped, problems, advice };
}

/** Deja la grabación lista para el motor: sin silencios en las puntas, de 28 s como mucho cortando en una pausa, y a buen volumen. */
export function tidySample(sound: Sound, rate = 24000): Sound {
  const levels = loudness(sound), step = Math.max(1, Math.round(sound.rate / 50)), sorted = Float32Array.from(levels).sort(), quiet = Math.max(at(sorted, 0.9) * 0.12, 0.002);
  let first = levels.findIndex((level) => level > quiet), last = levels.length - 1; if (first < 0) first = 0; while (last > first && levels[last]! <= quiet) last -= 1;
  first = Math.max(0, first - 8); last = Math.min(levels.length, last + 12);
  const most = MAX_REFERENCE_SECONDS * 50;
  if (last - first > most) { // el corte cae en la pausa más honda de los últimos segundos: una palabra a medias se oiría después en la voz
    let best = first + most, calm = Infinity;
    for (let i = first + most; i > first + most * 0.7; i -= 1) { let around = 0; for (let k = i - 5; k <= i + 5; k += 1) around += levels[k] ?? 0; if (around < calm) { calm = around; best = i; } }
    last = best;
  }
  const cut = { samples: sound.samples.slice(first * step, Math.min(sound.samples.length, last * step)), rate: sound.rate };
  return level(resample(cut, rate));
}

/** Fuerza de la voz, sin contar pausas. */
export const strength = (sound: Sound): number => at(loudness(sound).sort(), 0.85);
/** Cuánto hay que subirla o bajarla para que suene a volumen de voz normal, sin pasar nunca del límite. */
export function gainFor(sound: Sound, target = 0.09): number {
  const voice = strength(sound); let peak = 0; for (const value of sound.samples) peak = Math.max(peak, Math.abs(value));
  return voice < 1e-5 || peak < 1e-5 ? 1 : Math.min(target / voice, 0.94 / peak);
}
export function level(sound: Sound): Sound {
  const gain = gainFor(sound); if (gain === 1) return sound; const samples = new Float32Array(sound.samples.length);
  for (let i = 0; i < samples.length; i += 1) samples[i] = sound.samples[i]! * gain;
  return { samples, rate: sound.rate };
}
