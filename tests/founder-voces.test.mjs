// JANUS · piezas puras de la pantalla «Voces propias»: el audio que se envía y los mandos.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

globalThis.window ??= globalThis; globalThis.document ??= { addEventListener() {}, documentElement: { lang: 'es' }, querySelectorAll: () => [] }; globalThis.localStorage ??= { getItem: () => null, setItem() {} }; globalThis.sessionStorage ??= { getItem: () => null };
const { readAxis, wavOf, withAxis } = await import('../apps/pwa/founder-voces.js');

test('la grabación sale como WAV corriente de 16 bits, sin tocar una sola muestra', () => {
  const samples = Int16Array.from([0, 32767, -32768, 1234, -1]), wav = Buffer.from(wavOf(samples, 44100));
  assert.equal(wav.toString('latin1', 0, 4) + wav.toString('latin1', 8, 16) + wav.toString('latin1', 36, 40), 'RIFFWAVEfmt data'); assert.deepEqual([wav.readUInt32LE(4), wav.readUInt16LE(22), wav.readUInt32LE(24), wav.readUInt32LE(28), wav.readUInt16LE(34), wav.readUInt32LE(40)], [wav.length - 8, 1, 44100, 88200, 16, 10]);
  assert.deepEqual(Array.from(samples, (_, i) => wav.readInt16LE(44 + i * 2)), [...samples]);
});
test('un solo mando mueve graves y agudos a la vez, y los demás van directos', () => {
  const limits = { pitch: [-6, 7], brightness: [-8, 8], warmth: [-6, 6] }, shape = { pitch: 1, timbre: 1, brightness: 0, warmth: 0 };
  assert.deepEqual(withAxis(shape, 'tone', 0.5, limits), { ...shape, brightness: 4, warmth: -3 }); assert.equal(readAxis(withAxis(shape, 'tone', 0.5, limits), 'tone', limits), 0.5); assert.equal(readAxis(withAxis(shape, 'pitch', -2, limits), 'pitch', limits), -2); assert.equal(shape.pitch, 1, 'no cambia la original');
});
test('la pantalla no habla con ningún proveedor ni guarda la llave de descarga', () => {
  const source = readFileSync(new URL('../apps/pwa/founder-voces.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /localStorage|sessionStorage\.setItem|speechSynthesis|https?:\/\//); assert.match(source, /echoCancellation: false, noiseSuppression: false, autoGainControl: false/); assert.match(source, /field\.value = ''/);
});
