import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { OwnVoiceEngine, engineCommand, hostEnvironment } from '../packages/adapters/src/own-voice-engine.js';
import { OWN_VOICE_MIME, OwnVoiceTtsGateway } from '../packages/adapters/src/own-voice-tts-adapter.js';
import { VoiceForgeError, fromPcm16, trackPitch, writeWav, type EngineVoice } from '../packages/modules/voice-forge/src/index.js';
import { installFakeEngine } from './fixtures/own-voice-lab.js';

const root = mkdtempSync(join(tmpdir(), 'janus-motor-voz-')), engines: OwnVoiceEngine[] = [];
after(() => { for (const engine of engines) engine.stop(); rmSync(root, { recursive: true, force: true }); });
const wait = async (ready: () => boolean, what: string, ms = 8000) => { const until = Date.now() + ms; while (!ready()) { if (Date.now() > until) assert.fail(`No llegó: ${what}`); await new Promise((next) => setTimeout(next, 25)); } };
const all = async (stream: AsyncIterable<Uint8Array>) => { const parts: Uint8Array[] = []; for await (const part of stream) parts.push(part); return Buffer.concat(parts); };
const pitch = (pcm: Uint8Array) => { const list = [...trackPitch({ samples: fromPcm16(pcm), rate: 24000 })].filter((x) => x > 0).sort((a, b) => a - b); return Math.round(list[list.length >> 1] ?? 0); };

function install(name: string, cloning: boolean, extraEnv: Record<string, string> = {}, options: { idleMs?: number; startMs?: number } = {}) {
  const dir = join(root, name), log = join(root, `${name}.log`); installFakeEngine(dir, cloning);
  const kept = new Map<string, Uint8Array>(), make = () => { const engine = new OwnVoiceEngine({ dir, prepared: { get: (key) => kept.get(key) ?? null, put: (key, bytes) => { kept.set(key, bytes); } }, extraEnv: { FAKE_POCKET_LOG: log, ...extraEnv }, ...options }); engines.push(engine); return engine; };
  const notes = () => (existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line) as Record<string, unknown>) : []);
  return { dir, engine: make(), make, notes, kept };
}
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const lola: EngineVoice = { kind: 'preset', name: 'lola', language: 'es' }, code = (wanted: string, text = /./) => (error: unknown) => error instanceof VoiceForgeError && error.code === wanted && text.test(error.message);

test('arranca solo cuando hace falta, habla con la voz pedida y no recibe ninguna llave de Janus', async () => {
  process.env.JANUS_CREDENTIAL_VAULT_KEY = 'no-debe-salir'; const { engine, notes } = install('sencillo', false);
  try {
    assert.equal(engine.running(), false); assert.deepEqual(engine.languages(), ['es']); assert.equal(engine.canClone(), false);
    const pcm = await all(engine.voice.speak('Hola, ¿cómo estás hoy?', lola)); assert.equal(pitch(pcm) > 130 && pitch(pcm) < 150, true, `${pitch(pcm)} Hz`);
    await all(engine.voice.speak('Otra frase.', lola)); const log = notes(); assert.equal(log.filter((item) => item.serve).length, 1, 'un solo motor para todo'); assert.deepEqual(log[0]!.env, []); assert.equal(log[0]!.quantize, true);
    assert.deepEqual(log.filter((item) => item.tts).map((item) => item.voice), ['voz.safetensors', 'voz.safetensors'], 'la voz viaja en cada petición: el servidor solo tiene una neutra');
    await assert.rejects(all(engine.voice.speak('Hola', { kind: 'sample', key: 'x@1', wav: writeWav({ samples: new Float32Array(100), rate: 24000 }), language: 'es' })), code('cloning_unavailable'));
  } finally { delete process.env.JANUS_CREDENTIAL_VAULT_KEY; }
});
test('aprende una muestra una sola vez, la recuerda tras reiniciar y no deja la grabación en claro', async () => {
  const { engine, make, notes, kept, dir } = install('clon', true), sample: EngineVoice = { kind: 'sample', key: 'voz_1@1', wav: writeWav({ samples: new Float32Array(24000).fill(0.1), rate: 24000 }), language: 'es' };
  const [one, two] = await Promise.all([all(engine.voice.speak('Una frase para probar.', sample)), all(engine.voice.speak('Otra frase para probar.', sample))]); assert.ok(one.length && two.length);
  assert.equal(notes().filter((item) => item.export).length, 1); assert.deepEqual([...kept.keys()], ['voz_1@1-es-3.3.0.estado']); assert.deepEqual(readdirSync(join(dir, 'tmp')), [], 'ni rastro de la muestra');
  engine.stop(); await all(make().voice.speak('Tras reiniciar.', sample)); assert.equal(notes().filter((item) => item.export).length, 1, 'no se vuelve a aprender'); const f0 = notes().filter((item) => item.tts).map((item) => item.f0); assert.equal(new Set(f0).size, 1); assert.notEqual(f0[0], 140);
});
test('se cierra solo sin uso, vuelve a arrancar si hace falta y se cierra aunque Janus muera de golpe', async () => {
  const { engine, notes, dir } = install('ocioso', false, {}, { idleMs: 300 }); await all(engine.voice.speak('Hola.', lola)); const first = Number(notes()[0]!.pid); await wait(() => !alive(first), 'cierre por falta de uso'); assert.equal(engine.running(), false);
  await all(engine.voice.speak('Hola.', lola)); assert.equal(notes().filter((item) => item.serve).length, 2);
  const second = Number(notes().filter((item) => item.serve)[1]!.pid); process.kill(second, 'SIGKILL'); await wait(() => !engine.running(), 'darse cuenta de la caída'); assert.ok((await all(engine.voice.speak('Hola.', lola))).length, 'se recupera de una caída');
  const code = `import { OwnVoiceEngine } from ${JSON.stringify(pathToFileURL(fileURLToPath(new URL('../packages/adapters/src/own-voice-engine.ts', import.meta.url))).href)}; const e = new OwnVoiceEngine({ dir: ${JSON.stringify(dir)}, extraEnv: { FAKE_POCKET_LOG: ${JSON.stringify(join(root, 'ocioso.log'))} } }); e.warm('es'); setInterval(() => undefined, 1000);`;
  const before = notes().filter((item) => item.serve).length, janus = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code], { cwd: fileURLToPath(new URL('..', import.meta.url)), stdio: 'ignore' });
  await wait(() => notes().filter((item) => item.serve).length > before, 'motor del otro Janus', 15000); const orphan = Number(notes().filter((item) => item.serve).at(-1)!.pid); assert.ok(alive(orphan)); janus.kill('SIGKILL'); await wait(() => !alive(orphan), 'que no quede un motor suelto');
});
test('si no puede, lo dice claro, sin rutas del aparato y sin insistir en bucle', async () => {
  const slow = install('lento', false, { FAKE_POCKET_START_MS: '5000' }, { startMs: 400 }); await assert.rejects(all(slow.engine.voice.speak('Hola', lola)), code('engine_failed', /tarda demasiado/));
  const sick = install('roto', false); writeFileSync(join(sick.dir, 'pocket-tts'), '#!/bin/sh\necho "Error: no such file $0" >&2\nexit 3\n');
  await assert.rejects(all(sick.engine.voice.speak('Hola', lola)), (error: unknown) => code('engine_failed', /no arrancó\. Error: no such file/)(error) && !(error as Error).message.includes(root)); const at = Date.now(); await assert.rejects(all(sick.engine.voice.speak('Hola', lola)), code('engine_failed')); assert.ok(Date.now() - at < 100, 'el segundo intento no espera');
  const cut = install('corte', false); await assert.rejects(all(cut.engine.voice.speak('SE CORTA esta frase a la mitad', lola)), code('engine_failed', /mitad/));
  writeFileSync(join(cut.dir, 'es.safetensors'), 'a medias, con otro tamaño'); assert.equal(cut.engine.installed(), null, 'incompleto no cuenta como instalado'); assert.equal(new OwnVoiceEngine({ dir: join(root, 'nada') }).installed(), null);
});
test('en Android corre encerrado: solo ve su carpeta y no hereda llaves', () => {
  assert.deepEqual(engineCommand('/datos/motor', ['serve', '--port', '1'], { box: 'janus-voz', env: { TMPDIR: '/datos/motor/tmp' } }), ['proot-distro', 'login', 'janus-voz', '--isolated', '--bind', '/datos/motor:/datos/motor', '--env', 'TMPDIR=/datos/motor/tmp', '--', '/datos/motor/pocket-tts', 'serve', '--port', '1']);
  assert.deepEqual(hostEnvironment({ PATH: 'a', PREFIX: 'b', TERMUX_VERSION: '1', JANUS_CREDENTIAL_VAULT_KEY: 'x', ELEVENLABS_API_KEY: 'x', HF_TOKEN: 'x', GITHUB_TOKEN: 'x' }), { PATH: 'a', PREFIX: 'b', TERMUX_VERSION: '1' });
});
test('la voz propia va delante; sin ella suena la de siempre y un fallo nunca salta a un proveedor', async () => {
  const asked: string[] = [], next = { async *synthesize(text: string) { asked.push(text); yield { bytes: new Uint8Array([1]), mimeType: 'audio/mpeg' }; } };
  const gateway = new OwnVoiceTtsGateway({ next, own: (id) => (id === 'mia' ? async function* () { yield new Uint8Array([1, 2]); } : id === 'rota' ? async function* () { throw new VoiceForgeError('engine_failed', 'No responde.'); } : null) }), gather = async (id: string) => { const list = []; for await (const chunk of gateway.synthesize('hola', id)) list.push(chunk); return list; };
  assert.deepEqual(await gather('mia'), [{ bytes: new Uint8Array([1, 2]), mimeType: OWN_VOICE_MIME }]); await assert.rejects(gather('rota'), code('engine_failed')); assert.deepEqual(asked, []); assert.equal((await gather('melanie-default'))[0]!.mimeType, 'audio/mpeg'); assert.deepEqual(asked, ['hola']);
  await assert.rejects(async () => { for await (const _ of new OwnVoiceTtsGateway({ own: () => null }).synthesize('hola', 'x')) assert.fail(); }, { code: 'not_configured' });
});
test('instalador: nada sin su huella, nada a medias y la llave no aparece en ningún sitio', () => {
  const script = fileURLToPath(new URL('../scripts/tablet/own-voice-provision.ts', import.meta.url)), dir = join(root, 'nuevo'), from = join(root, 'descargas'); mkdirSync(from);
  const run = (...args: string[]) => spawnSync(process.execPath, ['--import', 'tsx', script, '--dir', dir, ...args], { encoding: 'utf8', cwd: fileURLToPath(new URL('..', import.meta.url)), env: { ...process.env, HF_TOKEN: 'hf_llave_de_prueba', JANUS_ENV_FILE: join(root, 'no-hay.env') } });
  const missing = run('--check'); assert.equal(missing.status, 1); assert.match(missing.stderr, /no está preparado/); assert.match(run('--languages', 'fr').stderr, /Idiomas disponibles/); assert.match(run('--from', from).stderr, /Falta .* en /);
  for (const name of ['pocket-tts-3.3.0-x86_64-unknown-linux-gnu.tar.gz', 'pocket-tts-3.3.0-aarch64-unknown-linux-gnu.tar.gz', 'pocket-tts-3.3.0-aarch64-apple-darwin.tar.gz', 'pocket-tts-3.3.0-x86_64-apple-darwin.tar.gz']) writeFileSync(join(from, name), 'otra cosa');
  const wrong = run('--from', from); assert.equal(wrong.status, 1); assert.match(wrong.stderr, /no coincide con su huella/); assert.deepEqual(readdirSync(dir), [], 'no deja nada a medias'); for (const result of [missing, wrong]) assert.doesNotMatch(result.stdout + result.stderr, /hf_llave/);
});
