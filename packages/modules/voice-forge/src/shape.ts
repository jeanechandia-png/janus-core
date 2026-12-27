/**
 * Diseño de voces: parte de una voz con licencia libre y cambia por separado el tono, el tamaño de la garganta, el ritmo,
 * la melodía y el color. Método de solapamiento por periodos (TD-PSOLA), en puro TypeScript: sin red, sin GPU y sin modelo.
 */
import type { VoiceShape } from './types.js';
import { gainFor, level, strength, type Sound } from './wav.js';

export const NEUTRAL_SHAPE: Readonly<VoiceShape> = Object.freeze({ pitch: 0, timbre: 1, pace: 1, melody: 1, brightness: 0, warmth: 0 });
/** Fuera de estos márgenes deja de sonar a persona. */
export const SHAPE_LIMITS: Readonly<Record<keyof VoiceShape, readonly [number, number]>> = Object.freeze({
  pitch: [-6, 7], timbre: [0.84, 1.2], pace: [0.78, 1.25], melody: [0.6, 1.5], brightness: [-8, 8], warmth: [-6, 6],
});
const round = (value: number) => Math.round(value * 1000) / 1000;

/** Completa lo que falte y lo mete en los márgenes. Lo que no sea un número vuelve a su valor neutro. */
export function cleanShape(input: unknown): VoiceShape {
  const given = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>, out = { ...NEUTRAL_SHAPE };
  for (const key of Object.keys(SHAPE_LIMITS) as Array<keyof VoiceShape>) {
    const value = given[key], [low, high] = SHAPE_LIMITS[key];
    if (typeof value === 'number' && Number.isFinite(value)) out[key] = round(Math.min(high, Math.max(low, value)));
  }
  return out;
}
export const isNeutral = (shape: VoiceShape): boolean => (Object.keys(NEUTRAL_SHAPE) as Array<keyof VoiceShape>).every((key) => Math.abs(shape[key] - NEUTRAL_SHAPE[key]) < 1e-3);

const HOP = 0.01;
/** Tono de la voz cada 10 ms; 0 donde no hay cuerda vocal (eses, efes, silencios). Con una voz ya medida se busca directamente en su zona. */
export function trackPitch(sound: Sound, known?: { middle: number; loud: number }): Float32Array {
  const by = Math.max(1, Math.floor(sound.rate / 8000)), rate = sound.rate / by, low = new Float32Array(Math.floor(sound.samples.length / by));
  for (let i = 0; i < low.length; i += 1) { let sum = 0; for (let k = 0; k < by; k += 1) sum += sound.samples[i * by + k]!; low[i] = sum / by; }
  const frames = Math.floor(low.length / (rate * HOP)), size = Math.round(rate * 0.028), energy = new Float32Array(frames); let top = 0;
  for (let f = 0; f < frames; f += 1) { const at = Math.round(f * rate * HOP); let sum = 0; for (let k = 0; k < size && at + k < low.length; k += 1) sum += low[at + k]! ** 2; energy[f] = sum; top = Math.max(top, sum); }
  const least = Math.max(top * 1e-4, known ? (known.loud * 0.02) ** 2 * size : 0);
  const pass = (from: number, to: number): Float32Array => {
    const out = new Float32Array(frames), shortest = Math.max(2, Math.floor(rate / to)), longest = Math.ceil(rate / from), score = new Float32Array(longest + 2);
    for (let f = 0; f < frames; f += 1) {
      const at = Math.round(f * rate * HOP); if (energy[f]! < least || at + size + longest + 1 >= low.length) continue;
      let best = 0; score.fill(0);
      let tail = 0; for (let k = 0; k < size; k += 1) tail += low[at + shortest - 1 + k]! ** 2;
      for (let lag = shortest - 1; lag <= longest + 1; lag += 1) {
        let cross = 0; for (let k = 0; k < size; k += 1) cross += low[at + k]! * low[at + lag + k]!;
        score[lag] = cross / Math.sqrt(energy[f]! * tail + 1e-12); if (lag >= shortest && lag <= longest) best = Math.max(best, score[lag]!);
        tail += low[at + lag + size]! ** 2 - low[at + lag]! ** 2;
      }
      if (best < 0.55) continue;
      for (let lag = shortest; lag <= longest; lag += 1) { // el primer máximo casi igual de bueno: evita leer una octava por debajo
        const here = score[lag]!, before = score[lag - 1]!, after = score[lag + 1]!; if (here < best * 0.88 || here < before || here < after) continue;
        const bend = before - 2 * here + after; out[f] = rate / (lag + (bend < 0 ? (0.5 * (before - after)) / bend : 0)); break;
      }
    }
    return out;
  };
  let middle = known?.middle ?? 0;
  if (!middle) { const wide = pass(60, 420), voiced = wide.filter((value) => value > 0).sort(); if (voiced.length < 5) return wide; middle = voiced[voiced.length >> 1]!; }
  const f0 = pass(Math.max(55, middle * 0.55), Math.min(480, middle * 1.9)), smooth = new Float32Array(frames);
  for (let f = 0; f < frames; f += 1) { // mediana de cinco: quita lecturas sueltas
    if (!f0[f]) { if (f0[f - 1] && f0[f + 1]) smooth[f] = (f0[f - 1]! + f0[f + 1]!) / 2; continue; }
    const near = [-2, -1, 0, 1, 2].map((d) => f0[f + d] ?? 0).filter((value) => value > 0).sort((a, b) => a - b); smooth[f] = near.length < 2 ? 0 : near[near.length >> 1]!;
  }
  return smooth;
}

interface Mark { at: number; period: number; voiced: boolean }
/** Una marca por golpe de voz, siempre en el mismo punto de la onda; en lo que no tiene tono, una cada 5 ms. */
function marks(sound: Sound, f0: Float32Array, known?: { sign: number }): Mark[] {
  const x = sound.samples, rate = sound.rate, plain = Math.round(rate * 0.005), out: Mark[] = [];
  const pitchAt = (i: number) => f0[Math.min(f0.length - 1, Math.max(0, Math.round(i / rate / HOP)))] ?? 0;
  let up = 0, down = 0; for (const value of x) { if (value > up) up = value; if (-value > down) down = -value; }
  const sign = known?.sign ?? (down > up ? -1 : 1); let at = 0, inside = false;
  while (at < x.length) {
    const f = pitchAt(at);
    if (!f) { inside = false; out.push({ at, period: plain, voiced: false }); at += plain; continue; }
    const period = rate / f; let next = at;
    if (!inside) { let peak = -Infinity; for (let i = at; i < Math.min(x.length, at + period); i += 1) if (x[i]! * sign > peak) { peak = x[i]! * sign; next = i; } }
    else {
      const last = out.at(-1)!.at, half = Math.round(period / 2), from = Math.round(last + period * 0.8), to = Math.round(last + period * 1.2); let top = -Infinity, power = 1e-9;
      for (let k = -half; k <= half; k += 1) power += (x[last + k] ?? 0) ** 2;
      for (let c = from; c <= to; c += 1) {
        let cross = 0, own = 1e-9; for (let k = -half; k <= half; k += 2) { const a = x[last + k] ?? 0, b = x[c + k] ?? 0; cross += a * b; own += b * b; }
        const value = (2 * cross) / Math.sqrt(power * 2 * own) + 0.15 * Math.max(0, (x[c] ?? 0) * sign) / Math.max(up, down, 1e-6); if (value > top) { top = value; next = c; }
      }
    }
    if (next >= x.length) break;
    out.push({ at: next, period, voiced: true }); inside = true; at = next + Math.max(1, Math.round(period * 0.8));
    if (!pitchAt(at)) at = next + Math.round(period);
  }
  return out;
}

/** Filtro de estante: sube o baja los agudos o los graves. Recuerda por dónde iba: sirve igual para una frase entera que a trozos. */
function shelf(rate: number, hertz: number, gain: number, high: boolean): (samples: Float32Array) => Float32Array {
  if (Math.abs(gain) < 0.05) return (samples) => samples;
  const a = 10 ** (gain / 40), w = (2 * Math.PI * hertz) / rate, cos = Math.cos(w), root = 2 * Math.sqrt(a) * (Math.sin(w) / 2) * Math.SQRT2, s = high ? 1 : -1;
  const b0 = a * (a + 1 + s * (a - 1) * cos + root), b1 = -s * 2 * a * (a - 1 + s * (a + 1) * cos), b2 = a * (a + 1 + s * (a - 1) * cos - root);
  const a0 = a + 1 - s * (a - 1) * cos + root, a1 = s * 2 * (a - 1 - s * (a + 1) * cos), a2 = a + 1 - s * (a - 1) * cos - root;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (samples) => { const out = new Float32Array(samples.length); for (let i = 0; i < samples.length; i += 1) { const x = samples[i]!, y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] = y; } return out; };
}
const moves = (shape: VoiceShape): boolean => (['pitch', 'timbre', 'pace', 'melody'] as const).some((key) => Math.abs(shape[key] - NEUTRAL_SHAPE[key]) > 1e-3);
function color(rate: number, shape: VoiceShape): (samples: Float32Array) => Float32Array { const bright = shelf(rate, 3200, shape.brightness, true), warm = shelf(rate, 260, shape.warmth, false); return (samples) => warm(bright(samples)); }

/** Aplica la forma a una frase o a una muestra entera. */
export function shapeSound(sound: Sound, wanted: VoiceShape): Sound {
  const shape = cleanShape(wanted); if (isNeutral(shape) || sound.samples.length < sound.rate / 20) return sound;
  return level({ samples: color(sound.rate, shape)(moves(shape) ? overlap(sound, shape) : sound.samples), rate: sound.rate });
}

/** Lo que no cambia de una voz: su zona de tono, su media, hacia dónde va la onda, su fuerza y el volumen que le toca ya transformada. */
export interface VoiceReading { middle: number; mean: number; sign: number; loud: number; gain: number }
const average = (f0: Float32Array): number => { let logs = 0, count = 0; for (const value of f0) if (value > 0) { logs += Math.log(value); count += 1; } return count ? Math.exp(logs / count) : 150; };
export function readVoice(sample: Sound, wanted: VoiceShape): VoiceReading {
  const shape = cleanShape(wanted), f0 = trackPitch(sample), voiced = f0.filter((value) => value > 0).sort(); let up = 0, down = 0; for (const value of sample.samples) { if (value > up) up = value; if (-value > down) down = -value; }
  const reading = { middle: voiced[voiced.length >> 1] ?? 150, mean: average(f0), sign: down > up ? -1 : 1, loud: strength(sample), gain: 1 };
  return { ...reading, gain: gainFor({ samples: color(sample.rate, shape)(moves(shape) ? overlap(sample, shape, reading) : sample.samples), rate: sample.rate }) };
}
/** La misma forma, según va llegando el sonido: corta en los huecos entre palabras, sin esperar a que termine la frase. */
export class LiveShaper {
  private readonly shape: VoiceShape; private readonly color: (samples: Float32Array) => Float32Array;
  private wait: Float32Array = new Float32Array(0); private from = 0; private tail: Float32Array = new Float32Array(0);
  constructor(wanted: VoiceShape, private readonly voice: VoiceReading, private readonly rate: number) { this.shape = cleanShape(wanted); this.color = color(rate, this.shape); }
  push(samples: Float32Array): Float32Array {
    if (!moves(this.shape)) return this.finish(samples);
    this.wait = join([this.wait, samples]); const ready: Float32Array[] = []; for (let cut = this.gap(); cut; cut = this.gap()) ready.push(this.piece(cut, false)); return join(ready);
  }
  end(): Float32Array { return this.wait.length > this.from ? this.piece(this.wait.length, true) : new Float32Array(0); }
  /** El punto más callado de lo que ha llegado, dejando algo de margen detrás para medir bien el tono; 0 si aún no conviene cortar. */
  private gap(): number {
    const step = Math.round(this.rate / 50), first = this.from + Math.round(this.rate * 0.3), last = this.wait.length - Math.round(this.rate * 0.09); let cut = 0, calm = Infinity;
    for (let i = first; i + step <= last; i += step >> 1) { let sum = 0; for (let k = i; k < i + step; k += 1) sum += this.wait[k]! ** 2; if (sum < calm) { calm = sum; cut = i + (step >> 1); } }
    return Math.sqrt(calm / step) < this.voice.loud * 0.12 || last - this.from > this.rate * 1.5 ? cut : 0;
  }
  private piece(cut: number, over: boolean): Float32Array {
    const made = overlap({ samples: this.wait, rate: this.rate }, this.shape, this.voice, this.from, cut), size = Math.round((cut - this.from) / this.shape.pace), blend = Math.min(this.tail.length, size);
    for (let i = 0; i < blend; i += 1) { const share = (i + 1) / (blend + 1); made[i] = made[i]! * share + this.tail[i]! * (1 - share); }
    this.tail = over ? new Float32Array(0) : made.slice(size, size + Math.round(this.rate * 0.005)); const keep = Math.max(0, cut - Math.round(this.rate * 0.06)); this.wait = this.wait.slice(keep); this.from = cut - keep;
    return this.finish(made.subarray(0, size));
  }
  /** Color, volumen fijo de esa voz y un tope suave: nada sale roto. */
  private finish(samples: Float32Array): Float32Array {
    const out = this.color(samples).slice(); for (let i = 0; i < out.length; i += 1) { const value = out[i]! * this.voice.gain, over = Math.abs(value) - 0.8; out[i] = over > 0 ? Math.sign(value) * (0.8 + 0.16 * Math.tanh(over / 0.16)) : value; } return out;
  }
}
const join = (list: Float32Array[]): Float32Array => { const all = new Float32Array(list.reduce((sum, item) => sum + item.length, 0)); let at = 0; for (const item of list) { all.set(item, at); at += item.length; } return all; };

/** Sin `from` y `to`, el sonido entero. Con ellos, solo ese tramo y 5 ms más para fundirlo con el siguiente; lo de alrededor ayuda a medir. */
function overlap(sound: Sound, shape: VoiceShape, known?: Omit<VoiceReading, 'gain'>, from = 0, to = sound.samples.length): Float32Array {
  const x = sound.samples, f0 = trackPitch(sound, known), list = marks(sound, f0, known); if (!list.length) return x.slice(from, to);
  const mean = known?.mean ?? average(f0), lift = 2 ** (shape.pitch / 12), total = Math.ceil((to - from) / shape.pace) + 1 + (to < x.length ? Math.round(sound.rate * 0.005) : 0), lead = from ? Math.round(sound.rate * 0.02) : 0;
  const out = new Float32Array(total), weight = new Float32Array(total); let at = -lead, index = 0, before = -1, flip = false;
  while (at < total + lead) {
    const source = from + at * shape.pace;
    while (index + 1 < list.length && Math.abs(list[index + 1]!.at - source) <= Math.abs(list[index]!.at - source)) index += 1;
    const mark = list[index]!, reach = Math.max(2, Math.round((mark.voiced ? mark.period : mark.period * 2) / shape.timbre));
    // Al alargar una ese se repite el mismo trozo: del revés una vez sí y otra no, para que no zumbe.
    flip = !mark.voiced && before === index ? !flip : false; const way = flip ? -shape.timbre : shape.timbre, center = Math.round(at);
    for (let k = -reach; k <= reach; k += 1) {
      const to = center + k; if (to < 0 || to >= total) continue;
      const from = mark.at + k * way, i = Math.floor(from); if (i < 0 || i + 1 >= x.length) continue;
      const w = 0.5 + 0.5 * Math.cos((Math.PI * k) / reach); out[to] = out[to]! + w * (x[i]! + (x[i + 1]! - x[i]!) * (from - i)); weight[to] = weight[to]! + w;
    }
    before = index;
    at += mark.voiced ? sound.rate / (mean * lift * (sound.rate / mark.period / mean) ** shape.melody) : mark.period;
  }
  for (let i = 0; i < total; i += 1) if (weight[i]! > 1) out[i] = out[i]! / weight[i]!;
  return out.subarray(0, total - 1);
}

/* ---- De palabras a voz ---- */
type Nudge = Partial<Record<keyof VoiceShape, number>>;
/** Cada palabra empuja un poco; `timbre`, `pace` y `melody` suman sobre 1. */
const WORDS: ReadonlyArray<readonly [RegExp, Nudge]> = [
  [/\b(grave|profund[ao]|gruesa|ronca|diep|laag|lage)\b/, { pitch: -2.6, timbre: -0.05, warmth: 1.5 }],
  [/\b(agud[ao]|fina|finita|hoog|hoge)\b/, { pitch: 2.6, timbre: 0.04 }],
  [/\b(joven|juvenil|jong|jonge)\b/, { pitch: 1, timbre: 0.035, brightness: 1 }],
  [/\b(infantil|de nin[ao]|dibujos animados|kinderlijk)\b/, { pitch: 4, timbre: 0.13, melody: 0.1 }],
  [/\b(madur[ao]|adult[ao]|volwassen)\b/, { pitch: -1, timbre: -0.03, warmth: 1 }],
  [/\b(mayor|ancian[ao]|abuel[ao]|viej[ao]|oud|oude)\b/, { pitch: -1.6, timbre: -0.03, pace: -0.1, brightness: -2 }],
  [/\b(calid[ao]|acogedor|acogedora|cercan[ao]|aterciopelad[ao]|warm|warme)\b/, { warmth: 2.6, brightness: -2, pace: -0.03 }],
  [/\b(suave|dulce|tiern[ao]|delicad[ao]|zacht|zachte|lief|lieve)\b/, { brightness: -2, melody: -0.05, pace: -0.04, warmth: 1 }],
  [/\b(brillante|clar[ao]|nitid[ao]|cristalin[ao]|luminos[ao]|helder|heldere)\b/, { brightness: 3, warmth: -1 }],
  [/\b(energic[ao]|alegre|animad[ao]|viv[ao]|divertid[ao]|vrolijk|vrolijke|energiek)\b/, { pitch: 0.8, melody: 0.22, pace: 0.07, brightness: 1 }],
  [/\b(expresiv[ao]|teatral|expressief)\b/, { melody: 0.28 }],
  [/\b(seri[ao]|formal|elegante|sobri[ao]|profesional|serieus|serieuze|zakelijk)\b/, { pitch: -0.6, melody: -0.14, pace: -0.04 }],
  [/\b(firme|segur[ao]|decidid[ao]|poderos[ao]|potente|stevig|stevige)\b/, { pitch: -1, melody: -0.06, brightness: 1, warmth: 1 }],
  [/\b(pausad[ao]|tranquil[ao]|seren[ao]|calmad[ao]|lent[ao]|relajad[ao]|rustig|rustige|langzaam)\b/, { pace: -0.1, melody: -0.08 }],
  [/\b(rapid[ao]|agil|dinamic[ao]|snel|snelle)\b/, { pace: 0.1 }],
];
export type VoiceGender = 'female' | 'male';
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** «De mujer joven, muy cálida y un poco pausada» → género y forma. `understood`: palabras reconocidas. */
export function describeVoice(description: string): { gender: VoiceGender | null; shape: VoiceShape; understood: number } {
  const text = plain(description), sum: Record<keyof VoiceShape, number> = { ...NEUTRAL_SHAPE }; let understood = 0;
  const female = text.search(/\b(mujer|femenin[ao]|chica|senora|senorita|nina|vrouw\w*|meisje)\b/), male = text.search(/\b(hombre|masculin[ao]|chico|senor|varon|caballero|nino|man|mannelijke?|jongen)\b/);
  for (const [word, nudge] of WORDS) {
    const found = word.exec(text); if (!found) continue; understood += 1;
    const lead = text.slice(Math.max(0, found.index - 16), found.index), strength = /\b(muy|super|bien|bastante|heel|erg)\s+$/.test(lead) ? 1.5 : /\b(un poco|algo|ligeramente|poco|een beetje|iets)\s+$/.test(lead) ? 0.5 : 1;
    if (/\b(no|nada|sin ser|niet)\s+(muy\s+|tan\s+)?$/.test(lead)) { for (const [key, value] of Object.entries(nudge)) sum[key as keyof VoiceShape] -= value * 0.5; continue; }
    for (const [key, value] of Object.entries(nudge)) sum[key as keyof VoiceShape] += value * strength;
  }
  const gender = female < 0 && male < 0 ? null : male < 0 || (female >= 0 && female < male) ? 'female' : 'male';
  return { gender, shape: cleanShape(sum), understood: understood + (gender ? 1 : 0) };
}

/** Otra voz parecida: misma idea, matices distintos. La misma semilla da siempre la misma voz. */
export function variant(shape: VoiceShape, seed: number): VoiceShape {
  let state = (Math.imul(seed + 1, 0x9e3779b1) ^ 0x5bd1e995) >>> 0;
  const next = () => { state = (Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0; return ((state ^ (state >>> 13)) >>> 0) / 4294967296 - 0.5; };
  return cleanShape({ pitch: shape.pitch + next() * 3, timbre: shape.timbre + next() * 0.09, pace: shape.pace + next() * 0.08, melody: shape.melody + next() * 0.24, brightness: shape.brightness + next() * 3, warmth: shape.warmth + next() * 2.4 });
}
