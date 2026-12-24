import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

// Orden del Founder: Melanie es la voz oficial. Ninguna otra acción puede cambiarla en silencio.
const store = new Map(), session = new Map(), sent = [], events = [];
const storage = (map) => ({ getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) });
globalThis.localStorage = storage(store); globalThis.sessionStorage = storage(session);
globalThis.dispatchEvent = () => true; globalThis.addEventListener = () => {};
globalThis.document = { dispatchEvent: (e) => { events.push(e.type); return true; }, addEventListener: () => {}, querySelector: () => null };
let spokeWithDevice = 0; globalThis.speechSynthesis = { cancel() {}, speak() { spokeWithDevice += 1; } }; globalThis.SpeechSynthesisUtterance = class {};
let status = 503;
globalThis.fetch = async (_url, init) => { sent.push(JSON.parse(init.body)); return new Response(JSON.stringify({ error: 'prueba' }), { status }); };
class Audio { state = 'running'; currentTime = 0; destination = {}; resume() { return Promise.resolve(); } close() { return Promise.resolve(); } decodeAudioData() { throw new Error('sin audio'); } }
globalThis.window = globalThis; globalThis.AudioContext = Audio;

store.set('janus.assistant.voice.official', 'janus'); // la tablet que se quedó con la voz cambiada
const voice = await import('../apps/pwa/assistant-voice.js');

test('la tablet que perdió a Melanie la recupera sola y conserva su robot', () => {
  assert.equal(voice.selectedAssistantVoice(), 'melanie');
  assert.equal(voice.selectedFounderFigure(), 'nexo-masculino');
});
test('cambiar de robot no cambia la voz; el selector de voz sí, y se conserva', () => {
  voice.selectFounderFigure('nexo-masculino'); assert.equal(voice.selectedAssistantVoice(), 'melanie');
  voice.selectAssistantVoice('janus'); assert.equal(voice.selectedAssistantVoice(), 'janus');
  voice.selectFounderFigure('nexo-femenino'); assert.equal(voice.selectedAssistantVoice(), 'janus');
  voice.selectAssistantVoice('melanie');
});
test('si la voz oficial falla se reintenta con Melanie y se avisa; nunca habla la del aparato', async () => {
  assert.equal(await voice.speakOfficial('hola'), 'none', 'sin sesión calla'); assert.equal(sent.length, 0);
  session.set('janus.founder.session', 'janus_auth_prueba');
  assert.equal(await voice.speakOfficial('hola'), 'none');
  assert.deepEqual(sent.map((item) => item.profile), ['melanie', 'melanie']);
  await assert.rejects(voice.speakAssistant('muestra', 'janus')); assert.equal(sent.at(-1).profile, 'janus');
  assert.equal(voice.selectedAssistantVoice(), 'melanie', 'oír la muestra de Jean no quita a Melanie');
  assert.deepEqual(events, ['janus:voice-failed']); assert.equal(spokeWithDevice, 0);
});
test('ningún archivo del asistente del Founder usa la voz genérica ni ata la voz al robot', () => {
  const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  assert.doesNotMatch(read('apps/pwa/assistant-voice.js'), /speechSynthesis|avatar-form/);
  assert.doesNotMatch(read('apps/pwa/dashboard-access.js'), /selectAssistantVoice|speechSynthesis/);
  assert.doesNotMatch(read('prototypes/dashboard/src/escucha.js'), /speechSynthesis/);
});
