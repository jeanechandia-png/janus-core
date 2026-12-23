// JANUS · la casa por el Core real: sesión del Founder, orden hablada, pestaña Casa y Kendra dentro de su límite.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

test('Founder: «apaga la luz de la terraza» llega al aparato y se confirma; sin sesión no se abre nada', { timeout: 60_000 }, async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'janus-casa-core-')), database = join(scratch, 'test.db'), path = join(scratch, 'casa.json');
  const lamp = { switch_led: true }, sent: unknown[] = [];
  const cloud = createServer((request, response) => {
    let body = ''; request.on('data', (part) => { body += part; }); request.on('end', () => {
      const url = request.url!; let result: unknown = true;
      if (url.startsWith('/v1.0/token')) result = { access_token: 't', expire_time: 7200 };
      else if (url.startsWith('/v1.0/iot-03/devices/status')) result = [{ id: 'l1', status: [{ code: 'switch_led', value: lamp.switch_led }] }];
      else if (url.startsWith('/v1.0/iot-03/devices?')) result = { list: [{ id: 'l1', online: true }, { id: 'c1', online: true }] };
      else if (url.endsWith('/commands')) { const { commands } = JSON.parse(body); sent.push([url, commands]); lamp.switch_led = commands[0].value; }
      else if (url.endsWith('/stream/actions/allocate')) result = { url: 'https://camara.example/x.m3u8' };
      response.end(JSON.stringify({ success: true, result }));
    });
  });
  await new Promise<void>((resolve) => cloud.listen(0, '127.0.0.1', resolve));
  const probe = createServer(); await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const port = (probe.address() as AddressInfo).port; await new Promise((resolve) => probe.close(resolve));
  writeFileSync(path, JSON.stringify({ devices: [{ id: 'l1', name: 'Luz terraza', room: 'terraza', kind: 'light', tags: ['terraza'], adapter: 'tuya', controls: { switch: { code: 'switch_led' } } },
    { id: 'c1', name: 'Cámara entrada', room: 'entrada', kind: 'camera', adapter: 'tuya', controls: {} }] }));
  const founder = generateKeyPairSync('ec', { namedCurve: 'prime256v1', publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  const base = `http://127.0.0.1:${port}`;
  const child: ChildProcess = spawn(process.execPath, ['--import', 'tsx', 'apps/runtime/server.ts'], { stdio: 'ignore', env: { ...process.env, PORT: String(port), JANUS_DB: database, JANUS_FOUNDER_PUBLIC_KEY_PEM: founder.publicKey, JANUS_TIME_ZONE: 'Europe/Amsterdam',
    JANUS_CREDENTIAL_VAULT_KEY: randomBytes(32).toString('base64'), JANUS_HOME_DEVICES_PATH: path, JANUS_TUYA_CLIENT_ID: 'id', JANUS_TUYA_CLIENT_SECRET: 'secreto-casa', JANUS_TUYA_BASE_URL: `http://127.0.0.1:${(cloud.address() as AddressInfo).port}`,
    JANUS_MODEL_BASE_URL: '', JANUS_MODEL_NAME: '', JANUS_STT_BASE_URL: '', JANUS_TTS_BASE_URL: '', JANUS_KID_CHAT_MODEL: 'off', JANUS_KID_WEATHER: 'off' } });
  const call = async (route: string, token = '', body?: unknown) => {
    const response = await fetch(base + route, { method: body === undefined ? 'GET' : 'POST', headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, body: await response.json() as any };
  };
  const say = async (command: string, token = '') => {
    const { body } = await call('/api/command', token, { text: command });
    for (let attempt = 0; attempt < 200; attempt += 1) {
      if (['completed', 'failed', 'blocked'].includes((await call('/api/runs/' + body.runId, token)).body.snapshot?.status)) break;
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    const sql = new DatabaseSync(database, { readOnly: true });
    try { return JSON.parse((sql.prepare("SELECT payload_json FROM events WHERE run_id = ? AND type = 'artifact.updated'").get(body.runId) as { payload_json: string }).payload_json); } finally { sql.close(); }
  };
  try {
    for (let attempt = 0; ; attempt += 1) { try { if ((await fetch(base + '/health')).ok) break; } catch { /* arrancando */ } if (attempt > 200) throw new Error('no arrancó'); await new Promise((resolve) => setTimeout(resolve, 50)); }
    assert.equal((await call('/api/home')).status, 401);
    assert.equal((await call('/api/home', '', { id: 'l1', cmd: 'off' })).status, 401);
    const { body } = await call('/api/auth/challenge', '', { principalId: 'founder' });
    const signature = sign('sha256', Buffer.from(body.challenge.signingPayload), founder.privateKey).toString('base64url');
    const token = (await call('/api/auth/verify', '', { principalId: 'founder', challengeId: body.challenge.id, signature })).body.session.token as string;
    assert.match(JSON.stringify(await say('apaga la luz de la terraza')), /identifiques/); assert.equal(sent.length, 0);
    assert.match(JSON.stringify(await say('Janus, apaga la luz de la terraza', token)), /Luz terraza: apagado\./);
    assert.deepEqual(sent, [['/v1.0/iot-03/devices/l1/commands', [{ code: 'switch_led', value: false }]]]);
    const view = await call('/api/home', token);
    assert.deepEqual(view.body.devices.map((item: any) => [item.name, item.online, item.on]), [['Luz terraza', true, false], ['Cámara entrada', true, undefined]]);
    assert.ok(!JSON.stringify(view.body).includes('secreto-casa'));
    assert.match((await call('/api/home', token, { id: 'l1', cmd: 'on' })).body.message, /encendido/);
    assert.equal((await call('/api/home', token, { id: 'c1', camera: true })).body.url, 'https://camara.example/x.m3u8');
    assert.equal((await call('/api/home', token, { id: 'l1', cmd: 'borrar' })).status, 400);
  } finally {
    const exited = new Promise((resolve) => child.once('exit', resolve)); child.kill('SIGTERM'); await exited;
    await new Promise((resolve) => cloud.close(resolve)); rmSync(scratch, { recursive: true, force: true });
  }
});
