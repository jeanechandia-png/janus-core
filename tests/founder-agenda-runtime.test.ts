// JANUS · agenda del Founder en el Core real: por voz, por texto y desde el panel; actividades conjuntas con Kendra y avisos.
import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn, type ChildProcess } from 'node:child_process';
import { createECDH, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

test('Founder: recordatorio hablado o escrito → agenda propia cifrada, conjunta con Kendra, avisos y repetición', { timeout: 60_000 }, async () => {
  const founder = generateKeyPairSync('ec', { namedCurve: 'prime256v1', publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  const scratch = mkdtempSync(join(tmpdir(), 'janus-founder-agenda-'));
  const database = join(scratch, 'test.db');
  const listener = createServer();
  await new Promise<void>((resolve) => listener.listen(0, '127.0.0.1', resolve));
  const port = (listener.address() as { port: number }).port;
  await new Promise<void>((resolve) => listener.close(() => resolve()));
  const base = `http://127.0.0.1:${port}`;
  let child: ChildProcess | undefined;
  const start = async () => {
    child = spawn(process.execPath, ['--import', 'tsx', 'apps/runtime/server.ts'], { env: { ...process.env,
      PORT: String(port), JANUS_DB: database, JANUS_FOUNDER_PUBLIC_KEY_PEM: founder.publicKey, JANUS_TIME_ZONE: 'Europe/Amsterdam',
      JANUS_CREDENTIAL_VAULT_KEY: randomBytes(32).toString('base64'),
      JANUS_PUSH_VAPID_PRIVATE_KEY: generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({ format: 'jwk' }).d,
      JANUS_VISION_ASSETS_DIR: join(scratch, 'vision'), JANUS_MODEL_BASE_URL: '', JANUS_MODEL_NAME: '', JANUS_STT_BASE_URL: '', JANUS_TTS_BASE_URL: '',
      JANUS_KID_CHAT_MODEL: 'off', JANUS_KID_WEATHER: 'off',
    }, stdio: 'ignore' });
    for (let attempt = 0; attempt < 200; attempt += 1) {
      try { if ((await fetch(base + '/health')).ok) return; } catch { /* arrancando */ }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error('runtime did not start');
  };
  const stop = async () => {
    if (!child || child.exitCode !== null) return;
    const exited = new Promise<void>((resolve) => child!.once('exit', () => resolve()));
    child.kill('SIGTERM'); await exited;
  };
  const call = async (path: string, token = '', body?: unknown, method = body === undefined ? 'GET' : 'POST') => {
    const response = await fetch(base + path, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, body: await response.json() as any };
  };
  const login = async () => {
    const { body } = await call('/api/auth/challenge', '', { principalId: 'founder' });
    const signature = sign('sha256', Buffer.from(body.challenge.signingPayload), founder.privateKey).toString('base64url');
    return (await call('/api/auth/verify', '', { principalId: 'founder', challengeId: body.challenge.id, signature })).body.session.token as string;
  };
  const answer = async (runId: string): Promise<string> => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const status = (await call('/api/runs/' + runId)).body.snapshot?.status;
      if (['completed', 'failed', 'blocked'].includes(status)) {
        assert.equal(status, 'completed');
        const sql = new DatabaseSync(database, { readOnly: true });
        try { return JSON.parse((sql.prepare("SELECT payload_json FROM events WHERE run_id = ? AND type = 'artifact.updated'").get(runId) as { payload_json: string }).payload_json).preview; } finally { sql.close(); }
      }
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    throw new Error('run did not finish');
  };
  const ask = async (text: string, token = '') => answer((await call('/api/command', token, { text })).body.runId);

  try {
    await start();
    const token = await login();

    assert.match(await ask('Recuérdame mañana a las 9 llamar al gestor'), /identifiques/, 'sin sesión no se guarda nada');
    assert.match(await ask('Recuérdame mañana a las 9 llamar al gestor', token), /Apuntado: «Llamar al gestor», mañana a las 09:00\..*activa los avisos/);
    assert.match(await ask('Recuérdame llamar al gestor', token), /¿Para cuándo\?/);
    const spoken = await call('/api/voice/utterance', token, { sessionId: 'agenda-voice', text: 'Recuérdanos a Kendra y a mí mañana a las 11 ir a la piscina', final: true });
    assert.match(await answer(spoken.body.result.runId), /en tu agenda y en la de Kendra/);

    const own = await call('/api/work/agenda?scope=own', token);
    assert.deepEqual(own.body.items.map((item: any) => [item.time, item.text, item.visibility]), [['09:00', 'Llamar al gestor', 'private'], ['11:00', 'Ir a la piscina', 'private']]);
    assert.equal((await call('/api/work/agenda', token)).body.items.length, 0, 'lo privado no aparece en la vista del equipo');
    assert.equal((await call('/api/work/agenda?scope=own')).status, 401);
    const kid = await call('/api/parent/kid/overview?kidId=kendra', token);
    assert.deepEqual(kid.body.agenda.map((item: any) => [item.time, item.title, item.createdBy]), [['11:00', 'Ir a la piscina', 'parent']]);

    const sql = new DatabaseSync(database);
    assert.ok(!(sql.prepare('SELECT item_json FROM work_agenda_items').all() as Array<{ item_json: string }>).some((row) => /gestor|piscina/.test(row.item_json)), 'cifrado en reposo');

    assert.match(await ask('¿Qué recordatorios tengo?', token), /mañana a las 09:00: Llamar al gestor[\s\S]*piscina/);
    assert.match(await ask('Marca como hecho el recordatorio de llamar al gestor', token), /Hecho: «Llamar al gestor»/);
    assert.doesNotMatch(await ask('mis recordatorios', token), /gestor/);

    // Panel: la frase completa manda sobre las casillas; un texto normal conserva día y hora elegidos.
    const later = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    const phrase = await call('/api/work/agenda', token, { kind: 'reminder', text: 'Recuérdame mañana a las siete beber agua', date: later, time: '02:26' });
    assert.deepEqual([phrase.body.item.text, phrase.body.item.time], ['Beber agua', '07:00']);
    assert.notEqual(phrase.body.item.date, later);
    const plain = await call('/api/work/agenda', token, { kind: 'reminder', text: 'Beber agua', date: later, time: '02:26' });
    assert.deepEqual([plain.body.item.text, plain.body.item.date, plain.body.item.time], ['Beber agua', later, '02:26']);
    for (const item of [phrase, plain]) await call('/api/work/agenda/' + item.body.item.id, token, undefined, 'DELETE');
    assert.match(await ask('Hola', token), /Estoy en marcha/);

    // Panel: repetición; al pasar el día avanza sola a hoy y vuelve a estar pendiente.
    const past = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);
    const created = await call('/api/work/agenda', token, { kind: 'reminder', visibility: 'private', text: 'Vitamina', date: past, time: '08:00', repeat: 'daily', timeZone: 'UTC' });
    assert.equal(created.status, 201);
    assert.equal((await call('/api/work/agenda', token, { text: 'x', date: past, repeat: 'hourly' })).status, 400);
    await call('/api/work/agenda/' + created.body.item.id, token, { done: true }, 'PUT');
    sql.close(); await stop(); await start();
    const again = await login();
    const rolled = (await call('/api/work/agenda?scope=own', again)).body.items.find((item: any) => item.id === created.body.item.id);
    assert.deepEqual([rolled.date, rolled.done, rolled.repeat], [new Date().toISOString().slice(0, 10), false, 'daily']);

    // Avisos con la app cerrada: el Founder registra su dispositivo; sin sesión, no.
    const push = await call('/api/work/push', again);
    assert.equal(push.body.enabled, true);
    const device = createECDH('prime256v1'); device.generateKeys();
    const subscription = { endpoint: 'https://fcm.googleapis.com/fcm/send/prueba', keys: { p256dh: device.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') } };
    assert.equal((await call('/api/work/push/subscription', '', subscription)).status, 401);
    assert.equal((await call('/api/work/push/subscription', again, subscription)).status, 201);
    assert.equal((await call('/api/work/push/test', '', {})).status, 401);

    assert.equal((await call('/api/vision/prepare', '', {})).status, 401, 'preparar gestos exige al Founder');
  } finally {
    await stop();
    rmSync(scratch, { recursive: true, force: true });
  }
});
