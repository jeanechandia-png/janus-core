/** Piezas de prueba compartidas de las voces propias: una voz sintética y un motor instalado con el programa de mentira dentro. */
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_VOICES, baseFile, engineConfig, type Sound, type VoiceLanguage } from '../../packages/modules/voice-forge/src/index.js';

/** Voz de laboratorio: golpes de cuerda vocal que pasan por dos resonancias, con melodía y pausas. */
export function labVoice(seconds: number, f0 = 120, rate = 24000, gain = 1): Sound {
  const samples = new Float32Array(Math.round(seconds * rate)), state = [[0, 0], [0, 0]]; let phase = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const t = i / rate, on = t % 2 < 1.7 ? 1 : 0; phase += (f0 * (1 + 0.08 * Math.sin(2 * Math.PI * 0.9 * t))) / rate; let x = 0; if (phase >= 1) { phase -= 1; x = on; }
    let y = 0; [650, 1300].forEach((hz, k) => { const r = Math.exp((-Math.PI * 80) / rate), s = state[k]!, v = x + 2 * r * Math.cos((2 * Math.PI * hz) / rate) * s[0]! - r * r * s[1]!; s[1] = s[0]!; s[0] = v; y += v; });
    samples[i] = y * 0.08 * gain;
  }
  return { samples, rate };
}
/** Un motor instalado de verdad, con el programa de mentira dentro. */
export function installFakeEngine(dir: string, cloning: boolean, languages: readonly VoiceLanguage[] = ['es']): void {
  mkdirSync(dir, { recursive: true }); copyFileSync(fileURLToPath(new URL('./fake-pocket-tts.mjs', import.meta.url)), join(dir, 'pocket-tts'));
  const list = Object.fromEntries(languages.map((language) => {
    const files: Record<string, number> = {}, put = (file: string, text: string) => { writeFileSync(join(dir, file), text); files[file] = Buffer.byteLength(text); }, weights = cloning ? `${language}-clonar.safetensors` : `${language}.safetensors`, words = `${language}-palabras.json`;
    put(weights, 'pesos'); put(words, '{}'); BASE_VOICES.filter((base) => base.language === language).forEach((base, i) => put(baseFile(base.id, language), `STATE:${140 - i * 30}`));
    writeFileSync(join(dir, `${language}.yaml`), engineConfig(language, { weights: join(dir, weights), tokenizer: join(dir, words) })); return [language, { cloning, files }];
  }));
  writeFileSync(join(dir, 'installed.json'), JSON.stringify({ v: 1, version: '3.3.0', preparedAt: '2026-12-27', languages: list }));
}
