import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { LIVE_AGENT_NAME, LiveVoiceRuntime, liveVoiceNote } from '../apps/runtime/live-voice.js';
import { isUpdateOrder, selfUpdate } from '../apps/runtime/self-update.js';

const live = await import(pathToFileURL(resolve('apps/pwa/janus-live.js')).href);
const text = (path: string) => readFileSync(resolve(path), 'utf8');

test('la puerta de voz ignora el ruido de casa y abre con una voz', () => {
  const gate = live.createVoiceGate(); let opened = false;
  for (let i = 0; i < 400; i++) opened ||= gate.push(0.008 + (i % 5) * 0.0005);
  assert.equal(opened, false); for (let i = 0; i < 3; i++) opened ||= gate.push(0.3); assert.equal(opened, false, 'un golpe suelto no es una voz');
  for (let i = 0; i < 10; i++) opened ||= gate.push(0.12); assert.equal(opened, true);
});
test('una voz baja o lejana también abre la charla, y Janus no se vuelve sordo por no entender', () => {
  const speech = (level: number, i: number) => (i % 12 < 8 ? level * (0.7 + 0.6 * ((i * 7) % 5) / 4) : level * 0.15); // sílabas con sus huecos
  const hears = (gate: { push: (rms: number) => boolean }, level: number, noise = 0.002) => { for (let i = 0; i < 200; i++) if (gate.push(noise)) return -1; for (let i = 0; i < 150; i++) if (gate.push(Math.hypot(noise, speech(level, i)))) return i * 20; return Infinity; };
  for (const level of [0.2, 0.05, 0.02, 0.012]) { const ms = hears(live.createVoiceGate(), level); assert.ok(ms > 0 && ms < 700, level + ': ' + ms + ' ms'); }
  const tired = live.createVoiceGate(); for (let i = 0; i < 20; i++) tired.harder(); assert.ok(hears(tired, 0.03) < 900, 'veinte ruidos seguidos no lo dejan sordo');
  for (let i = 0; i < 6000; i++) tired.push(0.002); assert.ok(hears(tired, 0.012) < 700, 'al rato vuelve a oír como al principio');
});
test('a una voz floja se le sube el volumen; a una normal no se la toca y nunca se satura', () => {
  const pcm = (value: number) => new Int16Array(320).fill(value).buffer, peak = (buffer: ArrayBuffer) => Math.max(...new Int16Array(buffer).map(Math.abs));
  const low = live.createBooster(); for (let i = 0; i < 300; i++) low.hear(0.012, 0.006); assert.ok(peak(low.apply(pcm(400))) > 2000); assert.ok(peak(low.apply(pcm(30000))) <= 32768);
  const normal = live.createBooster(); for (let i = 0; i < 300; i++) normal.hear(0.1, 0.006); assert.equal(peak(normal.apply(pcm(3000))), 3000);
  const noise = live.createBooster(); for (let i = 0; i < 300; i++) noise.hear(0.003, 0.006); assert.equal(peak(noise.apply(pcm(100))), 100);
});
test('si no se puede conversar, la tablet deja escrito el motivo y nada más', () => {
  assert.match(liveVoiceNote('mic_silent'), /no llega sonido/); assert.match(text('apps/runtime/server.ts'), /\/\^\[a-z_\]\{2,20\}\$\/\.test\(why\)/);
});
test('el audio va y vuelve sin cambiar', () => {
  const bytes = Uint8Array.from({ length: 20000 }, (_, i) => i % 256); assert.deepEqual(new Uint8Array(live.fromBase64(live.toBase64(bytes.buffer))), bytes);
});
test('la charla contesta latidos y herramientas, y tras una interrupción no suena lo viejo', async () => {
  const sent: Array<Record<string, unknown>> = [], heard: string[] = [], said: string[] = [];
  let socket: { onopen: () => void; onmessage: (event: { data: string }) => Promise<void> } | undefined;
  class Fake { onopen = () => {}; onmessage = async () => {}; constructor() { socket = this as never; } send(data: string) { sent.push(JSON.parse(data)); } close() {} }
  const talk = live.openTalk({ url: 'wss://prueba', init: {}, WebSocketImpl: Fake, tools: { janus: async ({ orden }: { orden: string }) => 'hecho: ' + orden }, on: { audio: (a: string) => heard.push(a), agent: (line: string) => said.push(line) } });
  const push = (data: unknown) => socket!.onmessage({ data: JSON.stringify(data) });
  socket!.onopen(); talk.send({ user_audio_chunk: 'x' }); assert.equal(sent.length, 1, 'nada sale antes de estar listo');
  await push({ type: 'conversation_initiation_metadata', conversation_initiation_metadata_event: { agent_output_audio_format: 'pcm_16000' } }); assert.equal(sent.length, 2);
  await push({ type: 'ping', ping_event: { event_id: 7 } }); await new Promise((ok) => setTimeout(ok, 10)); assert.ok(sent.some((m) => m.type === 'pong' && m.event_id === 7));
  await push({ type: 'client_tool_call', client_tool_call: { tool_name: 'janus', tool_call_id: 'a', parameters: { orden: 'luces' } } }); assert.ok(sent.some((m) => m.tool_call_id === 'a' && m.result === 'hecho: luces' && m.is_error === false));
  await push({ type: 'client_tool_call', client_tool_call: { tool_name: 'constructor', tool_call_id: 'b' } }); assert.ok(sent.some((m) => m.tool_call_id === 'b' && m.is_error === true));
  await push({ type: 'audio', audio_event: { event_id: 3, audio_base_64: 'uno' } }); await push({ type: 'interruption', interruption_event: { event_id: 4 } });
  await push({ type: 'audio', audio_event: { event_id: 4, audio_base_64: 'viejo' } }); await push({ type: 'audio', audio_event: { event_id: 5, audio_base_64: 'dos' } }); assert.deepEqual(heard, ['uno', 'dos']);
});
test('la conversación usa el agente propio, con tope diario, y explica qué falta', async () => {
  let key = '', spent = 0, status = 200; const asked: string[] = [];
  const voice = new LiveVoiceRuntime({ key: async () => key, voice: (p) => (p === 'jean' ? 'voz-jean' : undefined), today: () => '2026-12-24', used: () => spent, spend: (_d, s, limit) => { if (spent + s > limit) return false; spent += s; return true; }, dailySeconds: 40,
    request: (async (url: string) => { asked.push(url); return new Response(JSON.stringify({ agents: [{ name: 'Otro cliente', agent_id: 'agente_ajeno_1' }, { name: LIVE_AGENT_NAME, agent_id: 'agente_propio_1' }] }), { status }); }) as unknown as typeof fetch });
  await assert.rejects(voice.open('melanie', false), { code: 'no_key' }); key = 'k'; status = 403; await assert.rejects(voice.open('melanie', false), { code: 'no_permission' }); status = 200;
  const opened = await voice.open('jean', false); assert.match(opened.url, /agent_id=agente_propio_1$/); assert.equal(opened.voiceId, 'voz-jean'); await voice.open('jean', false); assert.equal(asked.length, 2);
  assert.equal(voice.tick(15).secondsLeft, 25); voice.tick(15); voice.tick(15); assert.equal(voice.left(), 0); await assert.rejects(voice.open('jean', false), { code: 'daily_limit' }); assert.ok((await voice.open('jean', true)).url, 'por escrito sigue contestando'); assert.throws(() => voice.tick(-5));
});
test('«actualízate» se entiende y solo reinicia el Janus de la tablet', async () => {
  for (const yes of ['Actualízate', 'oye Janus, actualízate ya', 'actualiza la tablet', 'ponte al día', '¿Puedes actualizarte?', 'busca la última versión']) assert.ok(isUpdateOrder(yes), yes);
  for (const no of ['actualiza la web de APG', 'actualiza el precio de Clientes', 'hola', 'no te actualices']) assert.ok(!isUpdateOrder(no), no);
  const appDir = mkdtempSync(join(tmpdir(), 'janus-up-')), lockDir = join(appDir, 'lock'); mkdirSync(join(appDir, 'scripts/tablet'), { recursive: true }); mkdirSync(lockDir); writeFileSync(join(appDir, 'scripts/tablet/update-janus.sh'), '');
  let code = 0, last = ''; const killed: number[] = [], go = (supervised = 4321) => selfUpdate({ appDir, lockDir, supervised, run: async () => ({ code, last }), restart: (pid) => killed.push(pid) });
  assert.match((await go()).message, /En este equipo no/); writeFileSync(join(lockDir, 'child'), '4321\n'); assert.match((await go(99)).message, /En este equipo no/);
  const done = await go(); assert.match(done.message, /versión nueva/); done.after!(); assert.deepEqual(killed, [4321]);
  code = 10; assert.match((await go()).message, /Ya tengo la última/); last = 'sin conexión con GitHub'; assert.match((await go()).message, /No me he podido actualizar: sin conexión/); code = 30; assert.equal((await go()).after, undefined);
});
test('«abre…» y «conecta…» llevan a su pantalla; las demás frases son para Janus', () => {
  const js = text('prototypes/dashboard/src/vivo.js'), part = js.slice(js.indexOf('const PANTALLAS'), js.indexOf('function abrirPantalla'));
  const { orden, all } = runInNewContext(part + '\n({ orden: ordenPantalla, all: Object.keys(PANTALLAS) })') as { orden: (t: string) => string; all: string[] };
  const cases: Record<string, string> = { 'Ábreme mis voces': 'voces', 'enséñame las voces propias': 'voces', 'clona mi voz': 'voces', 'quiero clonar la voz de Ana': 'voces', 'conecta las voces': 'conectar_voces', 'Ábreme los correos': 'correo', 'enséñame el tiempo': 'clima', 'muéstrame mis correos': 'correo', 'quiero ver las ofertas': 'ofertas', 'enséñame a programar': '', 'muéstrame el correo de Juan': '', 'conecta mi correo': 'conectar_correo', 'abre la sala, por favor': 'conversacion', 'Janus, ve a clientes': 'clientes', 'conéctame la casa': 'conectar_casa', 'abre el clima': 'clima', 'configura las voces': 'conectar_voces', 'conecta con google calendar': 'conectar_calendario', 'abre una cuenta en el banco': '', 'abre la persiana': '', 'conecta con el cliente nuevo': '', 'abre los correos de APG y bórralos': '' };
  for (const [said, id] of Object.entries(cases)) { assert.equal(orden(said), id, said); if (id) assert.ok(all.includes(id)); }
});
test('la voz se cambia hablando, sin confundir otros trabajos sobre voces', () => {
  const js = text('prototypes/dashboard/src/vivo.js'), part = js.slice(js.indexOf('function ordenVoz'), js.indexOf('const vozDe'));
  const orden = runInNewContext(part + "\n(text) => { const v = ordenVoz(text); return v ? v.type + ':' + (v.id || '') : ''; }", { voiceId: () => 'melanie' }) as (t: string) => string;
  const cases: Record<string, string> = { 'pon mi voz': 'set:janus', 'Janus, habla con mi voz, por favor': 'set:janus', 'Cambia la voz de Melanie por la mía': 'set:janus', 'ponme la voz de Melanie': 'set:melanie', 'quiero que hables con la voz de Melanie': 'set:melanie', 'háblame como Melanie': 'set:melanie', 'cambia de voz': 'set:janus', 'pon la otra voz': 'set:janus', 'usa la voz de hombre': 'set:janus',
    'Quiero escuchar mi voz': 'sample:janus', 'déjame oír la voz de Melanie': 'sample:melanie', '¿Cómo cambio de voz?': 'info:', '¿qué voz tienes puesta?': 'info:',
    'Desarrolla el tema de la clonación de voz': '', 'clona mi voz': '', 'pon mi voz en la web de APG': '', 'baja la voz': '', 'habla más alto': '', 'cambia la voz del chatbox por la mía': '', 'qué tiempo hace': '', 'pon la luz del salón': '', 'habla con el cliente de la voz': '' };
  for (const [said, want] of Object.entries(cases)) assert.equal(orden(said), want, said);
});
test('una orden reenviada tras un corte lleva la misma marca y no se repite', () => {
  assert.match(text('prototypes/dashboard/lego/janus-model-gateway/janus-model-gateway.js'), /requestId: asked\.requestId \|\|/); assert.match(text('apps/runtime/server.ts'), /commandRequests\.get\(requestKey\)/);
});
test('ningún identificador ni clave del servicio de voz está en el código público', () => {
  for (const file of ['apps/runtime/live-voice.ts', 'apps/pwa/janus-live.js', 'prototypes/dashboard/src/vivo.js', 'tests/janus-vivo-browser.mjs', 'apps/runtime/server.ts']) assert.doesNotMatch(text(file), /agent_[0-9a-z]{20,}|agtbrch_|sk_[0-9a-f]{20,}/, file);
});
test('la cabeza abre la boca con la voz, enseña lo que siente y parpadea', () => {
  const context: Record<string, any> = {}; runInNewContext(text('prototypes/dashboard/lego/janus-activity/janus-activity.js'), { window: context }); const { gesto } = context.JanusActivity.head;
  const h = (extra = {}) => ({ mood: '', until: 0, mouth: 0, heard: 1000, blink: 0, ...extra });
  assert.equal(gesto('hablando', 1000, h({ mouth: .8 })), 'abierta'); assert.equal(gesto('hablando', 1000, h({ mouth: .3 })), 'media'); assert.equal(gesto('hablando', 1000, h({ mood: 'triste', until: 2000 })), 'triste');
  assert.equal(gesto('escuchando', 1000, h({ mouth: .8 })), 'atento'); assert.equal(gesto('escuchando', 1000, h({ blink: 1100 })), 'parpado'); assert.equal(gesto('pensando', 1000, h()), 'pensativo'); assert.equal(gesto('saludando', 1000, h()), 'contento');
});
