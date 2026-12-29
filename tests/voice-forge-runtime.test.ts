// JANUS · voces propias por el Core real, sin ningún proveedor configurado: crear, oír, usar, clonar con permiso, hablar, reiniciar y borrar.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { OwnVoiceEngine } from '../packages/adapters/src/own-voice-engine.js';
import { VoiceForgeRuntime } from '../apps/runtime/voice-forge-runtime.js';
import { VoiceForgeError, fromPcm16, trackPitch, writeWav } from '../packages/modules/voice-forge/src/index.js';
import { installFakeEngine, labVoice } from './fixtures/own-voice-lab.js';

const PCM = 'audio/pcm;rate=24000;channels=1;format=s16le';
const pitch = (pcm: Uint8Array) => { const list = [...trackPitch({ samples: fromPcm16(pcm), rate: 24000 })].filter((x) => x > 0).sort((a, b) => a - b); return list[list.length >> 1] ?? 0; };
const consent = (extra: object = {}) => Buffer.from(JSON.stringify({ subject: 'self', person: 'Ana Prueba', adult: true, agreed: true, original: true, name: 'Mi voz', ...extra })).toString('base64url');

test('de la primera voz a borrarla, con el Core real y sin proveedor', { timeout: 120_000 }, async () => {
  const home = mkdtempSync(join(tmpdir(), 'janus-voces-')), database = join(home, 'janus.db'), engineDir = join(home, 'voice-engine'), log = join(home, 'motor.log'), vault = randomBytes(32).toString('base64'); installFakeEngine(engineDir, true);
  const probe = createServer(); await new Promise<void>((next) => probe.listen(0, '127.0.0.1', next)); const port = (probe.address() as AddressInfo).port; await new Promise((next) => probe.close(next));
  const founder = generateKeyPairSync('ec', { namedCurve: 'prime256v1', publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } }), base = `http://127.0.0.1:${port}`; let child: ChildProcess, token = '';
  const send = (path: string, body?: unknown, headers: Record<string, string> = {}) => fetch(base + path, { method: body === undefined ? 'GET' : 'POST', headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body instanceof Uint8Array ? { 'content-type': 'audio/wav' } : { 'content-type': 'application/json' }), ...headers }, ...(body === undefined ? {} : { body: body instanceof Uint8Array ? new Uint8Array(body) : JSON.stringify(body) }) });
  const call = async (path: string, body?: unknown, headers?: Record<string, string>) => { const response = await send(path, body, headers); return { status: response.status, body: await response.json() as any }; };
  const act = (action: string, rest: object = {}) => call('/api/voice/own', { action, ...rest }), speak = async (profile: string, text: string, keep = false) => { const response = await send('/api/voice/speak', { profile, text, language: 'es', ...(keep ? { keep } : {}) }); return { status: response.status, voice: response.headers.get('x-janus-voice'), type: response.headers.get('content-type'), bytes: new Uint8Array(await response.arrayBuffer()) }; };
  const start = async (key = vault) => {
    child = spawn(process.execPath, ['--import', 'tsx', 'apps/runtime/server.ts'], { stdio: 'ignore', env: { ...process.env, PORT: String(port), JANUS_BIND_HOST: '127.0.0.1', HOME: home, JANUS_DB: database, JANUS_FOUNDER_PUBLIC_KEY_PEM: founder.publicKey, JANUS_CREDENTIAL_VAULT_KEY: key, JANUS_CREDENTIAL_VAULT_PATH: join(home, 'vault'), FAKE_POCKET_LOG: log,
      JANUS_TTS_PROVIDER: '', JANUS_TTS_BASE_URL: '', JANUS_STT_BASE_URL: '', JANUS_MODEL_BASE_URL: '', JANUS_MODEL_NAME: '', ELEVENLABS_API_KEY: '', GITHUB_TOKEN: '', GOOGLE_ACCESS_TOKEN: '', JANUS_KID_CHAT_MODEL: 'off', JANUS_KID_WEATHER: 'off', JANUS_RADAR_INTERVAL_MIN: '0' } });
    for (let i = 0; ; i += 1) { try { if ((await fetch(base + '/health')).ok) break; } catch { /* arrancando */ } if (i > 300) assert.fail('no arrancó'); await new Promise((next) => setTimeout(next, 50)); }
    token = ''; const { challenge } = (await call('/api/auth/challenge', { principalId: 'founder' })).body; token = (await call('/api/auth/verify', { principalId: 'founder', challengeId: challenge.id, signature: sign('sha256', Buffer.from(challenge.signingPayload), founder.privateKey).toString('base64url') })).body.session.token;
  };
  const stop = async () => { if (child.exitCode !== null) return; const gone = new Promise((next) => child.once('exit', next)); child.kill('SIGTERM'); await gone; };
  const order = async (text: string, meanwhile: (runId: string) => Promise<void> = async () => {}) => {
    const { runId } = (await call('/api/command', { text })).body; await meanwhile(runId);
    for (let i = 0; i < 300 && !['completed', 'failed', 'blocked'].includes((await call(`/api/runs/${runId}`)).body.snapshot?.status); i += 1) await new Promise((next) => setTimeout(next, 30));
    const sql = new DatabaseSync(database, { readOnly: true }); try { return (sql.prepare("SELECT payload_json FROM events WHERE run_id = ? AND type = 'artifact.updated'").all(runId) as Array<{ payload_json: string }>).map((row) => (JSON.parse(row.payload_json) as { preview: string }).preview).at(-1) ?? ''; } finally { sql.close(); }
  };
  try {
    await start(); const signed = token; token = '';
    assert.equal((await call('/api/voice/own')).status, 401); assert.equal((await act('design')).status, 401); assert.equal((await call('/api/voice/own/clone', new Uint8Array(50))).status, 401); assert.equal((await call('/api/voice/own/listen', { id: 'x' })).status, 401); assert.match(await order('usa la voz propia Aurora'), /identifiques/); token = signed;
    const empty = (await call('/api/voice/own')).body; assert.equal(empty.engine.ready, true); assert.equal(empty.engine.cloning, true); assert.deepEqual(empty.voices, []); assert.doesNotMatch(JSON.stringify(empty), new RegExp(home), 'sin rutas del aparato');
    assert.equal((await call('/api/voice/profiles')).body.ttsConfigured, false); assert.equal((await speak('janus', 'Hola.')).status, 503);

    // Crear, ajustar, oír y poner en uso.
    const made = await act('design', { description: 'mujer cálida', name: 'Aurora' }); assert.equal(made.status, 200); const id = made.body.id as string, voice = made.body.voices[0]; assert.equal(voice.heard, false); assert.match(voice.credit, /\(CC0\)$/);
    const early = await act('use', { id, slot: 'janus' }); assert.equal(early.status, 422); assert.equal(early.body.code, 'not_approved'); assert.match(early.body.error, /Escucha primero/);
    const low = await send('/api/voice/own/listen', { id, shape: { ...voice.shape, pitch: -5 } }), high = await send('/api/voice/own/listen', { id, shape: { ...voice.shape, pitch: 5 } }); assert.equal(low.headers.get('content-type'), PCM); const depth = pitch(new Uint8Array(await low.arrayBuffer())), height = pitch(new Uint8Array(await high.arrayBuffer())); assert.ok(height / depth > 1.7 && height / depth < 1.9, `${depth} → ${height} Hz`);
    assert.equal((await call('/api/voice/own')).body.voices[0].heard, false, 'probar matices no es escucharla'); await act('adjust', { id, shape: { ...voice.shape, pitch: 3 } });
    const heard = await send('/api/voice/own/listen', { id }); assert.equal(heard.headers.get('x-janus-voice'), 'own'); assert.ok((await heard.arrayBuffer()).byteLength > 48000); assert.equal((await act('use', { id, slot: 'janus' })).status, 200);
    const profiles = (await call('/api/voice/profiles')).body; assert.equal(profiles.ttsConfigured, true); assert.deepEqual(profiles.profiles.map((item: any) => [item.id, item.configured, item.own ?? '']), [['janus', true, 'Aurora'], ['melanie', false, '']]);
    const said = await speak('janus', 'Buenos días.'); assert.equal(said.status, 200); assert.equal(said.voice, 'own'); assert.equal(said.type, PCM); assert.equal((await speak('melanie', 'Buenos días.')).status, 503, 'Melanie nunca suena con la voz de otro');
    const live = await call('/api/voice/live', { profile: 'janus' }); assert.equal(live.status, 503); assert.equal(live.body.code, 'no_agent'); assert.equal((await call('/api/voice/live', { profile: 'melanie' })).body.code, 'no_key'); assert.equal((await call('/api/voice/live', { text: true, profile: 'janus' })).body.code, 'no_key', 'por escrito no cambia nada');
    assert.equal((await speak('janus', 'Hola, saludo fijo.', true)).voice, 'own'); await new Promise((next) => setTimeout(next, 100)); assert.equal((await speak('janus', 'Hola, saludo fijo.', true)).voice, 'own'); assert.equal(existsSync(join(home, 'voice-cache')), false, 'de una voz propia no se guarda ni una frase');
    await act('another', { id }); await (await send('/api/voice/own/listen', { id })).arrayBuffer(); assert.deepEqual(readdirSync(join(home, 'own-voices')).filter((name) => name.startsWith(`${id}@`)), [`${id}@3-es-3.3.0.estado.voz`], 'lo aprendido antes de retocarla no se acumula');

    // Clonar: con permiso, de una persona adulta y sin dejar la grabación a la vista.
    const wav = writeWav(labVoice(14)); assert.equal((await call('/api/voice/own/clone', wav)).status, 400);
    for (const [extra, code] of [[{ agreed: false }, 'consent_required'], [{ person: 'Kendra' }, 'minor_blocked'], [{ name: 'Voz de Kendra' }, 'minor_blocked'], [{ adult: false }, 'minor_blocked'], [{ original: false }, 'provider_output']] as const) { const refused = await call('/api/voice/own/clone', wav, { 'x-janus-voice-consent': consent(extra) }); assert.equal(refused.status, 422); assert.equal(refused.body.code, code); }
    const clone = await call('/api/voice/own/clone', wav, { 'x-janus-voice-consent': consent() }); assert.equal(clone.status, 201); const cloned = clone.body.id as string; assert.equal((await act('rename', { id: cloned, name: 'Kendra' })).body.code, 'minor_blocked'); const files = () => readdirSync(join(home, 'own-voices')).filter((name) => name.startsWith(cloned));
    await (await send('/api/voice/own/listen', { id: cloned })).arrayBuffer(); assert.deepEqual(files().map((name) => name.replace(cloned, '')).sort(), ['.wav.voz', '@1-es-3.3.0.estado.voz']); for (const name of files()) assert.doesNotMatch(readFileSync(join(home, 'own-voices', name)).toString('latin1'), /RIFF|STATE:/, name); assert.ok(!readFileSync(database).includes('Ana Prueba'), 'el permiso también va cifrado');
    assert.match(await order('usa la voz Mi voz'), /suena ahora cuando eliges Jean\. La voz de Melanie no cambia/); assert.equal((await call('/api/voice/profiles')).body.profiles[0].own, 'Mi voz'); assert.match(await order('¿qué voces propias tienes?'), /«Aurora» \(creada\), «Mi voz» \(clonada, suena en Jean\)/);

    // Reiniciar: sigue ahí, y no queda ninguna grabación en claro de un cierre de golpe. Con otra clave de cifrado se dice y no se pisa nada.
    await stop(); mkdirSync(join(engineDir, 'tmp', 'voz-resto'), { recursive: true }); writeFileSync(join(engineDir, 'tmp', 'voz-resto', 'muestra.wav'), wav); await start(); assert.equal(existsSync(join(engineDir, 'tmp', 'voz-resto')), false); assert.equal((await speak('janus', 'Sigo aquí.')).voice, 'own'); const before = files(); assert.equal((await act('reset')).status, 422, 'mientras las voces se abren no hay nada que rehacer'); await stop(); await start(randomBytes(32).toString('base64')); const locked = (await call('/api/voice/own')).body; assert.match(locked.engine.error, /clave de cifrado/); assert.equal(locked.locked, true); assert.deepEqual(locked.voices, []); assert.equal((await act('design', { description: 'hombre' })).status, 422);
    const mute = await call('/api/voice/speak', { profile: 'janus', text: 'Hola.' }); assert.equal(mute.status, 503, 'ni otra voz ni silencio: dice por qué'); assert.match(mute.body.error, /vuelve a la voz de siempre/); assert.deepEqual((await call('/api/voice/profiles')).body.profiles.map((item: any) => item.own ?? ''), ['Voz propia', '']); assert.equal((await call('/api/voice/live', { profile: 'janus' })).body.code, 'no_agent', 'la charla tampoco suena con otra voz');
    await stop(); await start(); assert.deepEqual(files(), before); assert.equal((await call('/api/voice/own')).body.voices.length, 2); assert.equal((await speak('janus', 'Otra vez.')).voice, 'own');

    // Borrar hablando: solo con el visto bueno, y sin dejar rastro.
    const decide = (approved: boolean) => async (runId: string) => { for (let i = 0; i < 200; i += 1) { const item = (await call('/api/approvals')).body.pending.find((one: any) => one.runId === runId); if (item) { assert.match(item.label, /Mi voz.*No se puede deshacer/); await call(`/api/approvals/${encodeURIComponent(item.id)}/decision`, { approved }); return; } await new Promise((next) => setTimeout(next, 30)); } assert.fail('no pidió aprobación'); };
    assert.match(await order('borra la voz Mi voz', decide(false)), /no la borro/); assert.equal(files().length, 2); assert.match(await order('borra la voz Mi voz', decide(true)), /ya no queda nada de «Mi voz»/); assert.deepEqual(files(), []); assert.equal((await speak('janus', 'Hola.')).status, 503);
    assert.match(await order('vuelve a la voz de siempre'), /Ya suenan las voces de siempre/); assert.equal(existsSync(log), false, 'al motor no le llega ninguna variable que no esté en su lista');

    // Una voz propia puesta y la clave perdida para siempre: se puede volver a la de siempre y empezar de nuevo.
    await act('use', { id, slot: 'melanie' }); const slots = join(home, 'own-voices', 'en-uso.json'); assert.deepEqual(JSON.parse(readFileSync(slots, 'utf8')), ['melanie'], 'solo el puesto, sin el nombre de la voz'); await stop(); await start(randomBytes(32).toString('base64')); assert.equal((await call('/api/voice/profiles')).body.profiles[1].own, 'Voz propia');
    assert.equal((await act('release', { slot: 'janus' })).status, 200); assert.equal((await call('/api/voice/profiles')).body.profiles[1].own, 'Voz propia', 'soltar un puesto no suelta el otro');
    assert.match(await order('vuelve a la voz de siempre'), /Melanie vuelve a sonar como siempre/); assert.equal((await call('/api/voice/profiles')).body.profiles[1].own, undefined); assert.equal(existsSync(slots), false); assert.equal((await speak('melanie', 'Hola.')).status, 503); assert.ok(readdirSync(join(home, 'own-voices')).length, 'volver a la de siempre no borra nada');
    const fresh = await act('reset'); assert.equal(fresh.status, 200); assert.equal(fresh.body.locked, false); assert.equal(fresh.body.engine.error, ''); assert.deepEqual(readdirSync(join(home, 'own-voices')), []); assert.equal((await act('design', { description: 'mujer serena', name: 'Alba' })).body.voices.length, 1);
  } finally { await stop(); rmSync(home, { recursive: true, force: true }); }
});

test('preparar el motor: avance a la vista, llave fuera de los registros y velocidad ya medida al terminar', { timeout: 30_000 }, async () => {
  const home = mkdtempSync(join(tmpdir(), 'janus-motor-')), engineDir = join(home, 'motor'), seen = join(home, 'visto.json'), script = join(home, 'instala.mjs');
  writeFileSync(script, `import { existsSync, writeFileSync } from 'node:fs'; writeFileSync(${JSON.stringify(seen)}, JSON.stringify({ args: process.argv.slice(2), token: process.env.HF_TOKEN ?? '', secrets: Object.keys(process.env).filter((key) => /JANUS_.*KEY|ELEVENLABS/.test(key)) })); console.log(JSON.stringify({ step: 'descarga', text: 'Descargando la voz', percent: 40 }));
    if (process.argv.includes('nl')) {
      console.error('No hay espacio suficiente: hacen falta 900 MB.');
      process.exit(1);
    }
    // El instalador real termina después de medir. Sincronizar por el resultado, no por el reloj.
    const speedFile = ${JSON.stringify(join(engineDir, 'velocidad.json'))};
    const deadline = Date.now() + 20000;
    while (!existsSync(speedFile)) {
      if (Date.now() >= deadline) throw new Error('Falta la medida del motor de prueba');
      await new Promise(resolve => setTimeout(resolve, 25));
    }
`);
  process.env.JANUS_CREDENTIAL_VAULT_KEY = 'no-debe-salir'; let saved: string | null = null; const make = () => new VoiceForgeRuntime({ dir: join(home, 'voces'), engineDir, key: randomBytes(32), load: () => saved, save: (value) => { saved = value; }, installer: [process.execPath, script] }), runtime = make();
  const until = async (ready: () => boolean) => { for (let i = 0; i < 400 && !ready(); i += 1) await new Promise((next) => setTimeout(next, 25)); assert.ok(ready()); };
  try {
    assert.equal(runtime.view().engine.ready, false); await assert.rejects(runtime.act({ action: 'design', description: 'mujer' }), (error: unknown) => error instanceof VoiceForgeError && /preparar el motor/.test(error.message)); assert.throws(() => runtime.prepare({ token: 'contraseña' }), /hf_/);
    assert.match(await runtime.answer({ type: 'prepare' }, async () => assert.fail()), /Empiezo a preparar/); await until(() => runtime.view().engine.preparing?.percent === 40); assert.equal(runtime.view().engine.preparing!.text, 'Descargando la voz…'); assert.match(await runtime.answer({ type: 'prepare' }, async () => assert.fail()), /Ya lo estoy preparando/); installFakeEngine(engineDir, false); const installer = new OwnVoiceEngine({ dir: engineDir }); await installer.tryOut('es'); installer.stop(); // lo último que hace el instalador
    await until(() => !runtime.view().engine.preparing); const ready = runtime.view().engine; assert.equal(ready.error, ''); assert.equal(ready.ready, true); assert.ok(ready.speed && ready.speed.first >= 0 && ready.speed.ratio > 0); assert.ok(existsSync(join(engineDir, 'velocidad.json'))); assert.equal(make().view().engine.speed!.ratio, ready.speed.ratio, 'la medida se recuerda');
    runtime.prepare({ languages: ['es', 'nl', 'xx'], token: 'hf_llavedeprueba123' }); await until(() => !runtime.view().engine.preparing); const visto = JSON.parse(readFileSync(seen, 'utf8')) as { args: string[]; token: string; secrets: string[] }; assert.deepEqual(visto.args.slice(2), ['--languages', 'es,nl', '--cloning']); assert.equal(visto.token, 'hf_llavedeprueba123'); assert.deepEqual(visto.secrets, []);
    assert.doesNotMatch(JSON.stringify([runtime.view(), saved]), /hf_llave/); assert.ok(!process.env.HF_TOKEN); assert.equal(runtime.view().engine.ready, true, 'un fallo al ampliar no estropea lo que ya funcionaba');
  } finally { delete process.env.JANUS_CREDENTIAL_VAULT_KEY; runtime.stop(); rmSync(home, { recursive: true, force: true }); }
});
