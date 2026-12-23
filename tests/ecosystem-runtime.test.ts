// JANUS · el ecosistema por el Core real: sesión del Founder, orden, aprobación, publicación, deshacer y conexiones.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

test('Founder: conecta, cambia un texto con su aprobación y lo deshace; sin sesión o sin aprobar no cambia nada', { timeout: 90_000 }, async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'janus-eco-core-')), database = join(scratch, 'test.db'), config = join(scratch, 'eco.json'), envFile = join(scratch, 'janus.env');
  writeFileSync(config, JSON.stringify({ schemaVersion: 1, products: [{ id: 'demo', name: 'Demo', icon: '🌐', kind: 'Web', aliases: ['demo'], url: 'https://demo.example/', repo: 'o/r', branch: 'main', publish: { type: 'hostinger', domain: 'demo.example' } }] }));
  writeFileSync(envFile, 'JANUS_DB="/x/janus.db"\n');
  const probe = createServer(); await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const port = (probe.address() as AddressInfo).port; await new Promise((resolve) => probe.close(resolve));
  const founder = generateKeyPairSync('ec', { namedCurve: 'prime256v1', publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  const base = `http://127.0.0.1:${port}`;
  const child: ChildProcess = spawn(process.execPath, ['--import', 'tsx', '--import', './tests/fixtures/ecosystem-preload.ts', 'apps/runtime/server.ts'], { stdio: 'ignore', env: { ...process.env, PORT: String(port), JANUS_DB: database, JANUS_FOUNDER_PUBLIC_KEY_PEM: founder.publicKey, JANUS_TIME_ZONE: 'Europe/Amsterdam',
    JANUS_CREDENTIAL_VAULT_KEY: randomBytes(32).toString('base64'), JANUS_ECOSYSTEM_CONFIG: config, JANUS_ENV_FILE: envFile, JANUS_SECRETS_DIR: scratch, HOME: scratch, JANUS_DATA_DIR: scratch, GITHUB_TOKEN: '', HOSTINGER_API_TOKEN: '', VERCEL_TOKEN: '', ELEVENLABS_API_KEY: '',
    JANUS_MODEL_BASE_URL: '', JANUS_MODEL_NAME: '', JANUS_STT_BASE_URL: '', JANUS_TTS_BASE_URL: '', JANUS_KID_CHAT_MODEL: 'off', JANUS_KID_WEATHER: 'off' } });
  const call = async (route: string, token = '', body?: unknown) => {
    const response = await fetch(base + route, { method: body === undefined ? 'GET' : 'POST', headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, body: await response.json() as any };
  };
  /** Da la orden y, si llega a la cola de aprobaciones, decide. Devuelve lo último que dijo Janus. */
  const say = async (command: string, token = '', approved = true) => {
    const { body } = await call('/api/command', token, { text: command }), asked: string[] = [];
    for (let attempt = 0; attempt < 400; attempt += 1) {
      if (token) for (const item of (await call('/api/approvals', token)).body.pending.filter((entry: any) => entry.runId === body.runId)) { asked.push(item.label); await call(`/api/approvals/${item.id}/decision`, token, { approved }); }
      if (['completed', 'failed', 'blocked'].includes((await call('/api/runs/' + body.runId, token)).body.snapshot?.status)) break;
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    const sql = new DatabaseSync(database, { readOnly: true });
    try { const said = (sql.prepare("SELECT payload_json FROM events WHERE run_id = ? AND type = 'artifact.updated'").all(body.runId) as Array<{ payload_json: string }>).map((row) => JSON.parse(row.payload_json).preview as string); return { last: said.at(-1), asked }; } finally { sql.close(); }
  };
  try {
    for (let attempt = 0; ; attempt += 1) { try { if ((await fetch(base + '/health')).ok) break; } catch { /* arrancando */ } if (attempt > 300) throw new Error('no arrancó'); await new Promise((resolve) => setTimeout(resolve, 50)); }
    assert.equal((await call('/api/ecosystem')).status, 401); assert.equal((await call('/api/ecosystem/connections', '', { id: 'github', key: 'x'.repeat(30) })).status, 401);
    const { body } = await call('/api/auth/challenge', '', { principalId: 'founder' });
    const signature = sign('sha256', Buffer.from(body.challenge.signingPayload), founder.privateKey).toString('base64url');
    const token = (await call('/api/auth/verify', '', { principalId: 'founder', challengeId: body.challenge.id, signature })).body.session.token as string;
    assert.match((await say('¿cómo está mi ecosistema?')).last!, /identifiques/);
    assert.match((await say('¿cómo está mi ecosistema?', token)).last!, /en línea: Demo\./);

    const change = 'en Demo cambia «Reserva ahora» por «Pide tu taxi»';
    assert.match((await say(change, token)).last!, /Falta conectar GitHub/);
    const bad = await call('/api/ecosystem/connections', token, { id: 'github', key: 'clave_mala_' + 'x'.repeat(20) }); assert.equal(bad.status, 422); assert.match(bad.body.error, /no aceptó/);
    for (const id of ['github', 'hostinger', 'vercel']) assert.equal((await call('/api/ecosystem/connections', token, { id, key: `fixture_${id}_` + 'k'.repeat(30) })).body.ok, true, id);
    for (const id of ['voice', 'model']) { const result = await call('/api/ecosystem/connections', token, { id, key: `fixture_${id}_` + 'k'.repeat(30) }); assert.equal(result.body.ok, true, JSON.stringify(result.body)); assert.equal(result.body.restarting, false, 'sin supervisor no se apaga solo'); }
    const saved = readFileSync(envFile, 'utf8'); assert.match(saved, /JANUS_DB="\/x\/janus\.db"/); assert.match(saved, /JANUS_ANTHROPIC_MODEL="?modelo-opus-prueba/); assert.match(saved, /JANUS_TTS_PROVIDER="?elevenlabs/);
    const voices = JSON.parse(readFileSync(join(scratch, 'assistant-voices.local.json'), 'utf8')).profiles; assert.deepEqual([voices.melanie.providerVoiceId, voices.janus.providerVoiceId], ['FixtureMelanie01234', 'FixtureJean01234567']);

    // La casa se conecta igual, sin Termux: dos claves para Tuya; la tele, con un botón.
    const secret = 'secreto_de_prueba_' + 'k'.repeat(14);
    const wrongHome = await call('/api/ecosystem/connections', token, { id: 'home', account: 'accesoequivocado', key: secret }); assert.equal(wrongHome.status, 422); assert.match(wrongHome.body.error, /clave de Tuya no es correcta/);
    assert.match((await call('/api/ecosystem/connections', token, { id: 'home', key: secret })).body.error, /Falta el Access ID/);
    const home = await call('/api/ecosystem/connections', token, { id: 'home', account: 'accesodeprueba01', key: secret }); assert.match(home.body.message, /Casa conectada: 1 aparato\. Luz terraza\./);
    const inventory = readFileSync(join(scratch, 'home-devices.local.json'), 'utf8'); assert.equal(JSON.parse(inventory).devices[0].room, 'terraza'); assert.ok(!inventory.includes(secret)); assert.match(readFileSync(envFile, 'utf8'), /JANUS_TUYA_REGION="?eu/);
    assert.match((await call('/api/ecosystem/connections', token, { id: 'tv', host: '8.8.8.8' })).body.error, /red de casa/); assert.match((await call('/api/ecosystem/connections', token, { id: 'tv', input: '9' })).body.error, /del 1 al 4/);
    assert.equal((await call('/api/ecosystem/connections', '', { id: 'tv' })).status, 401);

    const refused = await say(change, token, false); assert.match(refused.last!, /no cambié nada/); assert.deepEqual(refused.asked, ['Demo: «Reserva ahora» → «Pide tu taxi» · 1 página']);
    assert.match((await say(change, token)).last!, /Hecho y comprobado en Internet: Demo ya dice «Pide tu taxi»/);
    const view = await call('/api/ecosystem', token); assert.equal(view.body.products[0].last.to, 'Pide tu taxi'); assert.deepEqual(view.body.connections.map((item: any) => [item.id, item.connected]).slice(1, 4), [['github', true], ['hostinger', true], ['vercel', true]]);
    assert.ok(!/fixture_/.test(JSON.stringify(view.body)), 'ninguna clave vuelve a la pantalla');
    assert.match((await say('deshaz el último cambio de Demo', token)).last!, /ya dice «Reserva ahora»/);
  } finally {
    const exited = new Promise((resolve) => child.once('exit', resolve)); child.kill('SIGTERM'); await exited; rmSync(scratch, { recursive: true, force: true });
  }
});
