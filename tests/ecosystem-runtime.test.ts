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
import { fakeCloud, soon } from './fixtures/calendar-world.js';
import { fakeMailbox, mailOf } from './fixtures/mail-world.js';

test('Founder: conecta, cambia un texto con su aprobación y lo deshace; sin sesión o sin aprobar no cambia nada', { timeout: 90_000 }, async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'janus-eco-core-')), database = join(scratch, 'test.db'), config = join(scratch, 'eco.json'), envFile = join(scratch, 'janus.env');
  writeFileSync(config, JSON.stringify({ schemaVersion: 1, products: [{ id: 'demo', name: 'Demo', icon: '🌐', kind: 'Web', aliases: ['demo'], url: 'https://demo.example/', repo: 'o/r', branch: 'main', publish: { type: 'hostinger', domain: 'demo.example' } }] }));
  writeFileSync(envFile, 'JANUS_DB="/x/janus.db"\n');
  const probe = createServer(); await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const port = (probe.address() as AddressInfo).port; await new Promise((resolve) => probe.close(resolve));
  const founder = generateKeyPairSync('ec', { namedCurve: 'prime256v1', publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  const base = `http://127.0.0.1:${port}`, cloud = await fakeCloud(), post = await fakeMailbox({ 'yo@gmail.com': { password: 'qrstuvwxyzabcdef', mails: [mailOf(1, 'Ana <ana@cliente.example>', 'Contrato', 3, { pdf: 'contrato.pdf' })] } });
  const child: ChildProcess = spawn(process.execPath, ['--import', 'tsx', '--import', './tests/fixtures/ecosystem-preload.ts', 'apps/runtime/server.ts'], { stdio: 'ignore', env: { ...process.env, PORT: String(port), JANUS_DB: database, JANUS_FOUNDER_PUBLIC_KEY_PEM: founder.publicKey, JANUS_TIME_ZONE: 'Europe/Amsterdam',
    JANUS_CREDENTIAL_VAULT_KEY: randomBytes(32).toString('base64'), JANUS_ECOSYSTEM_CONFIG: config, JANUS_ENV_FILE: envFile, JANUS_SECRETS_DIR: scratch, HOME: scratch, JANUS_DATA_DIR: scratch, GITHUB_TOKEN: '', HOSTINGER_API_TOKEN: '', VERCEL_TOKEN: '', ELEVENLABS_API_KEY: '',
    JANUS_MODEL_BASE_URL: '', JANUS_MODEL_NAME: '', JANUS_STT_BASE_URL: '', JANUS_TTS_BASE_URL: '', JANUS_KID_CHAT_MODEL: 'off', JANUS_KID_WEATHER: 'off', JANUS_TEST_CALENDARS: cloud.root, JANUS_TEST_IMAP: String(post.port) } });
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
    assert.match((await call('/api/ecosystem/connections', token, { id: 'home', key: secret })).body.error, /empieza por «sk-»/);
    const home = await call('/api/ecosystem/connections', token, { id: 'home', account: 'accesodeprueba01', key: secret }); assert.match(home.body.message, /Casa conectada: 1 aparato\. Luz terraza\./);
    const inventory = readFileSync(join(scratch, 'home-devices.local.json'), 'utf8'); assert.equal(JSON.parse(inventory).devices[0].room, 'terraza'); assert.ok(!inventory.includes(secret)); assert.match(readFileSync(envFile, 'utf8'), /JANUS_TUYA_REGION="?eu/);
    // Y con una sola clave, la de tuya.ai: conserva lo que ya había y no enseña la clave.
    assert.match((await call('/api/ecosystem/connections', token, { id: 'home', key: 'sk-EUotraclave0001' })).body.error, /ya no vale/); assert.match((await call('/api/ecosystem/connections', token, { id: 'home', key: 'sk-ZZotraclave0001' })).body.error, /región/);
    const single = await call('/api/ecosystem/connections', token, { id: 'home', key: 'sk-EUfixtureclave01' }); assert.match(single.body.message, /Casa conectada: 2 aparatos\. Luz terraza, Lamp 2\./);
    assert.match(readFileSync(envFile, 'utf8'), /JANUS_TUYA_API_KEY="?sk-EUfixtureclave01/); assert.ok(!readFileSync(join(scratch, 'home-devices.local.json'), 'utf8').includes('sk-EU'));
    // Una orden con hora se guarda cifrada, se ve y se quita hablando; sin identificarse, nada. La casa se estrena al reiniciar.
    const early = 'todas las mañanas a las 8 dime el tiempo'; assert.match((await say(early)).last!, /identifiques/);
    assert.match((await say('todas las noches a las 11 apaga la luz de la terraza', token)).last!, /primero hay que conectar/);
    assert.match((await say(early, token)).last!, /Programado: «Dime el tiempo», todos los días a las 08:00\./);
    { const sql = new DatabaseSync(database, { readOnly: true }); try { const rows = sql.prepare("SELECT * FROM books_settings WHERE key = 'scheduled-orders'").all(); assert.equal(rows.length, 1); assert.ok(!JSON.stringify(rows).includes('tiempo')); } finally { sql.close(); } }
    assert.match((await say('¿qué tienes programado?', token)).last!, /Dime el tiempo/); assert.match((await say('quita la orden programada del tiempo', token)).last!, /Quitada/);
    // Un encargo a Claude: sin identificarse o sin conectar no sale nada; la clave se guarda cifrada y mal copiada se rechaza.
    assert.match((await say('dile a Claude que mejore la portada')).last!, /identifiques/); assert.match((await say('dile a Claude que mejore la portada', token)).last!, /Conexiones → Claude Code/);
    assert.match((await say('desarrolla el tema de la clonación de voz', token)).last!, /Conexiones → Claude Code/); assert.match((await say('¿qué le he encargado a Claude?', token)).last!, /Todavía no/);
    const claudeKey = 'clave_de_rutina_' + 'k'.repeat(24); assert.match((await call('/api/ecosystem/connections', token, { id: 'claude', account: 'https://claude.ai/code/routines', key: claudeKey })).body.error, /termina en \/fire/);
    assert.match((await call('/api/ecosystem/connections', token, { id: 'claude', account: 'https://api.anthropic.com/v1/claude_code/routines/trig_prueba01/fire', key: claudeKey })).body.message, /Claude Code guardado/);
    assert.match((await call('/api/ecosystem/connections', token, { id: 'tv', host: '8.8.8.8' })).body.error, /red de casa/); assert.match((await call('/api/ecosystem/connections', token, { id: 'tv', input: '9' })).body.error, /del 1 al 4/);
    assert.equal((await call('/api/ecosystem/connections', '', { id: 'tv' })).status, 401);

    // Google y el iPhone: se comprueban, se leen y los recordatorios llegan al iPhone con su alarma; al completarlos, se quitan.
    const until = async (check: () => boolean) => { for (let turn = 0; turn < 100 && !check(); turn += 1) await new Promise((resolve) => setTimeout(resolve, 50)); assert.ok(check()); };
    const feed = 'https://calendar.google.com/calendar/ical/demo/private-fixture/basic.ics';
    assert.match((await call('/api/ecosystem/connections', token, { id: 'google', key: 'https://example.com/basic.ics' })).body.error, /no es la dirección secreta/);
    assert.equal((await call('/api/ecosystem/connections', token, { id: 'google', key: feed })).body.message, 'Google Calendar conectado.');
    assert.match((await call('/api/ecosystem/connections', token, { id: 'iphone', account: 'yo@example.com', key: 'MiClaveNormal123' })).body.error, /no es una contraseña de app/);
    assert.match((await call('/api/ecosystem/connections', token, { id: 'iphone', account: 'yo@example.com', key: 'zzzz zzzz zzzz zzzz' })).body.error, /Apple no aceptó/);
    assert.match((await call('/api/ecosystem/connections', token, { id: 'iphone', account: 'yo@example.com', key: 'abcd efgh ijkl mnop' })).body.message, /iPhone conectado: 1 calendario/);
    assert.match((await say('¿Cuándo es mi próxima cita?', token)).last!, /Tu próxima cita: Demo con cliente, mañana a las 1[34]:00/);
    const week = (await say('¿qué tengo esta semana?', token)).last!; assert.match(week, /Demo con cliente/); assert.match(week, /10:00: Peluquería & café/);
    assert.match((await say('¿Cuándo es mi próxima cita?')).last!, /identifiques/);
    assert.match((await say('Recuérdame mañana a las 9 llamar al gestor', token)).last!, /También te avisará el iPhone/);
    await until(() => cloud.files.size === 1); assert.match([...cloud.files.values()][0]!, /SUMMARY:Llamar al gestor[\s\S]*BEGIN:VALARM/);
    const mine = (await call('/api/work/agenda?scope=own', token)).body; assert.deepEqual(mine.events.map((item: any) => [item.date, item.title, item.source]), [[soon(1), 'Demo con cliente', 'google'], [soon(2), 'Peluquería & café', 'iphone']]);
    assert.deepEqual((await call('/api/founder/home-summary', token)).body.agenda.calendars, { connected: ['google', 'iphone'], stale: [] });
    await say('marca como hecho el recordatorio de llamar al gestor', token); await until(() => cloud.files.size === 0);

    // Correo: se conecta, se lee, se sigue y se baja; sin sesión, nada. Los archivos entran y salen iguales.
    for (const route of ['/api/mail', '/api/attachments']) assert.equal((await call(route)).status, 401);
    assert.equal((await call('/api/mail/open', '', { id: 'x' })).status, 401); assert.match((await say('¿tengo correos nuevos?')).last!, /identifiques/);
    assert.match((await say('¿tengo correos nuevos?', token)).last!, /ningún buzón conectado/); assert.equal((await call('/api/founder/home-summary', token)).body.mail, null);
    assert.match((await call('/api/ecosystem/connections', token, { id: 'mail', account: 'yo@gmail.com', key: 'zzzz zzzz zzzz zzzz' })).body.error, /Google no aceptó/);
    assert.match((await call('/api/ecosystem/connections', token, { id: 'mail', account: 'yo@gmail.com', key: 'qrst uvwx yzab cdef' })).body.message, /Solo lectura/);
    assert.match((await say('avísame de los correos de ana@cliente.example', token)).last!, /son prioritarios/); assert.match((await say('¿tengo correos prioritarios?', token)).last!, /Ana: Contrato \(nuevo\)/);
    const mailbox = (await call('/api/mail', token)).body, letter = mailbox.priority[0]; const { next, ...counts } = (await call('/api/founder/home-summary', token)).body.mail; assert.deepEqual(counts, { accounts: 1, unread: 1, priority: 1, stale: 0 }); assert.deepEqual(next.map((m: { from: string; subject: string; state: string }) => [m.from, m.subject, m.state]), [['Ana', 'Contrato', 'new']]);
    { const tr = await call('/api/mail/translate', token, { id: letter.id }); assert.equal(tr.status, 422); assert.match(tr.body.error, /Conversación libre/); assert.equal((await call('/api/mail/translate', '', { id: letter.id })).status, 401); }
    assert.equal((await call('/api/mail/open', token, { id: letter.id })).body.message.files[0].name, 'contrato.pdf');
    const raw = (route: string, init: RequestInit = {}) => fetch(base + route, { ...init, headers: { authorization: `Bearer ${token}`, ...(init.headers as Record<string, string>) } });
    const pdf = await raw(`/api/mail/file?id=${letter.id}&n=0`); assert.match(pdf.headers.get('content-disposition')!, /^attachment/); assert.equal(await pdf.text(), '%PDF-1.4 muestra');
    assert.equal((await call('/api/mail/keep', token, { id: letter.id, n: 0 })).body.kept, 'contrato.pdf'); assert.equal((await call('/api/mail/done', token, { key: letter.key })).body.priority[0].state, 'done');
    const upload = (name: string, body: string) => raw('/api/attachments', { method: 'POST', body, headers: { 'content-type': '', 'x-attachment-profile': 'founder-admin', 'x-attachment-source': 'device-file', 'x-attachment-name': encodeURIComponent(name) } });
    assert.equal((await upload('niño.txt', 'hola ñ')).status, 201); assert.equal((await upload('virus.exe', 'MZ')).status, 415);
    const files = (await call('/api/attachments', token)).body; assert.deepEqual(files.items.map((item: any) => item.name), ['niño.txt', 'contrato.pdf']); assert.ok(!('sha256' in files.items[0]));
    assert.equal(await (await raw(`/api/attachments/${files.items[0].id}`)).text(), 'hola ñ');
    assert.ok(post.seen.every((line) => /^(LOGIN|CAPABILITY|EXAMINE|UID SEARCH|UID FETCH)/.test(line))); assert.ok(!readFileSync(database).includes('cliente.example"'), 'la lista prioritaria va cifrada');

    const refused = await say(change, token, false); assert.match(refused.last!, /no cambié nada/); assert.deepEqual(refused.asked, ['Demo: «Reserva ahora» → «Pide tu taxi» · 1 página']);
    assert.match((await say(change, token)).last!, /Hecho y comprobado en Internet: Demo ya dice «Pide tu taxi»/);
    const view = await call('/api/ecosystem', token); assert.equal(view.body.products[0].last.to, 'Pide tu taxi'); assert.deepEqual(view.body.connections.map((item: any) => [item.id, item.connected]).slice(1, 4), [['github', true], ['hostinger', true], ['vercel', true]]);
    assert.ok(!/fixture_|private-fixture|mnop|yo@example|yo@gmail|cdef/.test(JSON.stringify(view.body)), 'ninguna clave vuelve a la pantalla');
    assert.match((await say('deshaz el último cambio de Demo', token)).last!, /ya dice «Reserva ahora»/);
  } finally {
    const exited = new Promise((resolve) => child.once('exit', resolve)); child.kill('SIGTERM'); await exited; cloud.close(); await post.close(); rmSync(scratch, { recursive: true, force: true });
  }
});
