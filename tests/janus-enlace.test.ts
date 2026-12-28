import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, createPublicKey, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, request as httpRequest, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { enlaceUrl, startEnlace, type Enlace } from '../packages/modules/janus-enlace/src/agente.js';
import { canalDe, cookieDe, cruzan, pack, reto, unpack } from '../packages/modules/janus-enlace/src/trama.js';

// La carpeta queda dentro del repositorio para que el paquete encuentre `ws` igual que en el hosting.
const root = fileURLToPath(new URL('..', import.meta.url)), work = mkdtempSync(join(root, 'node_modules', '.enlace-'));
const connect = (url: string) => new WebSocket(url);
const until = async (check: () => boolean, ms = 8000) => { const end = Date.now() + ms; while (!check()) { if (Date.now() > end) throw new Error('tiempo'); await new Promise((next) => setTimeout(next, 20)); } };
const listen = (server: Server) => new Promise<number>((done) => server.listen(0, '127.0.0.1', () => done((server.address() as AddressInfo).port)));
interface Reply { status: number; headers: IncomingMessage['headers']; body: Buffer; text: string }
let relayPort = 0, relay: Server, janus: Server, janusPort = 0, enlace: Enlace;
const seen: Array<{ url: string; headers: IncomingMessage['headers']; body: string }> = [];
const ask = (path: string, options: { method?: string; headers?: Record<string, string>; body?: string | Buffer; port?: number } = {}) => new Promise<Reply>((done, fail) => {
  const outgoing = httpRequest({ host: '127.0.0.1', port: options.port ?? relayPort, path, method: options.method ?? 'GET', headers: { host: `127.0.0.1:${relayPort}`, ...options.headers } }, (response) => {
    const parts: Buffer[] = []; response.on('data', (chunk: Buffer) => parts.push(chunk)); response.on('error', fail);
    response.on('end', () => { const body = Buffer.concat(parts); done({ status: response.statusCode ?? 0, headers: response.headers, body, text: body.toString('utf8') }); });
  });
  outgoing.on('error', fail); outgoing.end(options.body);
});
const phoneKey = () => generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pem = (pair: ReturnType<typeof phoneKey>) => pair.publicKey.export({ type: 'spki', format: 'pem' }).toString();
const enroll = (codigo: string, llave = pem(phoneKey()), headers: Record<string, string> = {}) => ask('/enlace/alta', { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0)', ...headers }, body: JSON.stringify({ codigo, llave }) });
const cookieOf = (reply: Reply) => String(reply.headers['set-cookie']?.[0]).split(';')[0]!;
const big = Buffer.from('<!doctype html>' + 'janus '.repeat(500_000));

before(async () => {
  const { buildRelevo } = await import(pathToFileURL(join(root, 'scripts/enlace-paquete.mjs')).href) as { buildRelevo: (out: string) => string };
  buildRelevo(join(work, 'relevo'));
  const { createRelevo } = await import(pathToFileURL(join(work, 'relevo/relevo.mjs')).href) as { createRelevo: (options: object) => Server };
  janus = createServer((request, response) => {
    const chunks: Buffer[] = []; request.on('data', (chunk: Buffer) => { chunks.push(chunk); }); request.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      seen.push({ url: request.url ?? '', headers: request.headers, body });
      if (request.url === '/api/events') { response.writeHead(200, { 'content-type': 'text/event-stream' }); response.write('data: uno\n\n'); const t = setInterval(() => response.write('data: mas\n\n'), 40); response.on('close', () => { clearInterval(t); seen.push({ url: 'cerrado', headers: {}, body: '' }); }); return; }
      if (request.url === '/dashboard/a') { response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' }); response.end(big); return; }
      response.writeHead(request.url === '/api/nada' ? 404 : 200, { 'content-type': 'application/json', 'x-janus-enlace': 'fuga' }); response.end(JSON.stringify({ secreto: 'datos de Jean', body }));
    });
  });
  janusPort = await listen(janus);
  const holder = createServer(); relayPort = await listen(holder); await new Promise((done) => holder.close(done));
  relay = createRelevo({ host: `127.0.0.1:${relayPort}`, publicDir: join(work, 'relevo/publico'), ownerPath: join(work, 'dueno.json') });
  await new Promise<void>((done) => relay.listen(relayPort, '127.0.0.1', () => done()));
  enlace = startEnlace({ connect, url: `http://127.0.0.1:${relayPort}`, port: janusPort, statePath: join(work, 'enlace.json') });
  await until(() => enlace.connected);
});
after(() => { enlace.stop(); relay.close(); relay.closeAllConnections(); janus.close(); janus.closeAllConnections(); rmSync(work, { recursive: true, force: true }); });

test('tramas: ida y vuelta, basura rechazada y ninguna cabecera de confianza cruza', () => {
  assert.deepEqual(unpack(pack(5, 77, 'hola')), { type: 5, id: 77, body: Buffer.from('hola') });
  assert.equal(unpack(Buffer.from([9, 0, 0, 0, 1])), null); assert.equal(unpack(Buffer.alloc(2)), null);
  assert.deepEqual(cruzan({ 'X-Forwarded-For': '127.0.0.1', forwarded: 'x', 'x-janus-enlace': 'x', 'x-real-ip': 'x', connection: 'x', upgrade: 'x', accept: 'a' }), { accept: 'a' });
  assert.equal(cookieDe('__Host-janus=../../x'), null); assert.equal(cookieDe(undefined), null);
});

test('un extraño no ve nada: ni páginas, ni datos, ni piezas; solo la puerta y el icono', async () => {
  seen.length = 0;
  const forged = `__Host-janus=${'a'.repeat(32)}.${'b'.repeat(43)}`;
  for (const path of ['/', '/dashboard/a', '/api/events', '/api/ecosystem', '/health', '/kendra', '/app.js', '/index.html', '/api/auth/challenge', '//evil.example/x', '/enlace/tablet']) {
    const plain = await ask(path); assert.equal(plain.status, 401, path); assert.doesNotMatch(plain.text, /datos de Jean/);
    assert.notEqual((await ask(path, { headers: { cookie: forged } })).status, 200, path);
  }
  const door = await ask('/dashboard/a', { headers: { accept: 'text/html' } });
  assert.equal(door.status, 200); assert.match(door.text, /Ponlo en tu teléfono/); assert.match(door.text, /rel="apple-touch-icon" href="\/icons\/janus-icon-180\.png"/); assert.match(String(door.headers['cache-control']), /no-store/); assert.match(String(door.headers['content-security-policy']), /default-src 'none'/);
  for (const path of ['/manifest.webmanifest', '/icons/janus-icon-180.png', '/apple-touch-icon.png', '/founder-session.js', '/enlace/puerta.js']) assert.equal((await ask(path)).status, 200, path);
  assert.equal(seen.length, 0, 'ninguna petición de un extraño llegó a Janus');
  // Ni siquiera acertando el canal: la llave la comprueba la tablet.
  const { canal } = canalDe(createHash('sha256').update(createPublicKey(JSON.parse(readFileSync(join(work, 'enlace.json'), 'utf8')).privateKeyPem).export({ type: 'spki', format: 'der' })).digest('hex'));
  const near = await ask('/dashboard/a', { headers: { cookie: `__Host-janus=${canal}.${'b'.repeat(43)}`, accept: 'text/html' } }); assert.equal(near.status, 200); assert.match(near.text, /Ponlo en tu teléfono/); assert.equal(seen.length, 0);
});

test('una tablet falsa no puede hacerse pasar por la de Jean', async () => {
  const pair = phoneKey(), other = phoneKey();
  const answer = (firmante: typeof pair) => new Promise<string>((done) => {
    const ws = new WebSocket(`ws://127.0.0.1:${relayPort}/enlace/tablet`); ws.on('error', () => {}); ws.on('close', () => done('cerrada'));
    ws.on('message', (raw) => { const message = JSON.parse(String(raw)); if (message.t !== 'reto') { done(message.t); ws.terminate(); return; } ws.send(JSON.stringify({ t: 'soy', llave: pair.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'), firma: sign('sha256', Buffer.from(reto(`127.0.0.1:${relayPort}`, message.nonce)), firmante.privateKey).toString('base64') })); });
  });
  assert.equal(await answer(other), 'cerrada', 'firma ajena');
  assert.equal(await answer(pair), 'listo', 'antes del primer alta puede esperar, pero nada más');
});

test('con dos tablets y sin dueña no se adivina: nadie entra', async () => {
  const other = startEnlace({ connect, url: `http://127.0.0.1:${relayPort}`, port: janusPort, statePath: join(work, 'intrusa.json') }); await until(() => other.connected);
  assert.equal((await ask('/enlace/pide', { method: 'POST' })).status, 503); assert.equal((await enroll(enlace.code()!.code)).status, 503); assert.equal((await enroll(other.code()!.code)).status, 503);
  other.stop(); await new Promise((next) => setTimeout(next, 200)); assert.equal(enlace.keys().length, 0);
});

test('el código: caduca, vale una vez y muere a los cinco fallos', async () => {
  assert.equal((await enroll('123')).status, 422);
  assert.equal(enlace.requested(), null, 'nadie lo ha pedido: la tablet no enseña nada');
  const wanted = await ask('/enlace/pide', { method: 'POST' }); assert.equal(wanted.status, 200); assert.doesNotMatch(wanted.text, /\d/, 'el código no viaja al teléfono'); assert.equal(enlace.requested(), enlace.code()!.code);
  const first = enlace.code()!; assert.match(first.code, /^\d{3} \d{3}$/); assert.equal(first.minutes, 10);
  const wrong = String((Number(first.code.replace(' ', '')) + 1) % 1_000_000).padStart(6, '0');
  for (let i = 0; i < 5; i += 1) assert.equal((await enroll(wrong, undefined, { 'x-forwarded-for': `10.0.0.${i}` })).status, 403);
  assert.equal((await enroll(first.code, undefined, { 'x-forwarded-for': '10.0.0.9' })).status, 403, 'el bueno ya no vale tras cinco fallos');
  const second = enlace.code()!; assert.equal((await enroll(second.code, 'no es una llave', { 'x-forwarded-for': '10.0.0.10' })).status, 422);
  const good = await enroll(second.code, undefined, { 'x-forwarded-for': '10.0.0.11' }); assert.equal(good.status, 200, good.text); assert.equal(enlace.requested(), null, 'dentro ya, el código se quita de la tablet');
  assert.match(String(good.headers['set-cookie']), /^__Host-janus=[0-9a-f]{32}\.[\w-]{43}; Path=\/; Max-Age=\d+; Secure; HttpOnly; SameSite=Lax$/);
  assert.equal((await enroll(second.code, undefined, { 'x-forwarded-for': '10.0.0.12' })).status, 403, 'una sola vez');
  assert.deepEqual(enlace.devices().map((item) => item.name), ['iPhone']);
  const disk = readFileSync(join(work, 'enlace.json'), 'utf8'); assert.equal(statSync(join(work, 'enlace.json')).mode & 0o777, 0o600); assert.equal(disk.includes(cookieOf(good).split('.')[1]!), false, 'en disco solo queda la huella');
  const old = startEnlace({ connect, url: `http://127.0.0.1:${relayPort}`, port: janusPort, statePath: join(work, 'otra.json') });
  await new Promise((next) => setTimeout(next, 400)); assert.equal(old.connected, false, 'con dueña, ninguna otra tablet entra'); assert.equal(old.code(), null); old.stop();
});

test('el teléfono dado de alta usa Janus entero: página, órdenes, avisos en directo y nada se cuela en cachés', async () => {
  const cookie = cookieOf(await enroll(enlace.code()!.code, undefined, { 'x-forwarded-for': '10.0.1.1' })); seen.length = 0;
  const page = await ask('/', { headers: { cookie, 'accept-encoding': 'gzip', 'x-forwarded-for': '127.0.0.1', 'x-janus-enlace': 'falsa' } });
  assert.equal(page.status, 200); assert.deepEqual(gunzipSync(page.body), big); assert.ok(page.body.length < big.length / 10);
  assert.equal(page.headers['cache-control'], 'private, no-cache'); assert.match(String(page.headers.vary), /cookie/);
  const got = seen.at(-1)!; assert.equal(got.url, '/dashboard/a'); assert.equal(got.headers.cookie, undefined, 'la llave del enlace no llega a Janus'); assert.equal(got.headers['x-forwarded-for'], 'enlace'); assert.equal(got.headers['x-forwarded-proto'], 'https'); assert.equal(got.headers.host, `127.0.0.1:${relayPort}`); assert.notEqual(got.headers['x-janus-enlace'], 'falsa');
  assert.equal(enlace.device({ headers: got.headers } as IncomingMessage)?.name, 'iPhone'); assert.equal(enlace.device({ headers: { 'x-janus-enlace': 'falsa' } } as unknown as IncomingMessage), null);
  assert.deepEqual([(await ask('/', { headers: { cookie, 'if-none-match': String(page.headers.etag) } })).status, (await ask('/', { headers: { cookie, 'if-none-match': '"otra"' } })).status], [304, 200]);
  const body = 'ñ'.repeat(300_000), sent = await ask('/api/command', { method: 'POST', headers: { cookie, authorization: 'Bearer x', 'content-type': 'text/plain' }, body });
  assert.equal(JSON.parse(sent.text).body, body); assert.equal(seen.at(-1)!.headers.authorization, 'Bearer x'); assert.equal(sent.headers['x-janus-enlace'], undefined); assert.equal(sent.headers['cache-control'], 'private, no-cache');
  assert.equal((await ask('/api/nada', { headers: { cookie } })).status, 404);
  assert.equal((await ask('/api/command', { method: 'POST', headers: { cookie, origin: 'https://evil.example' }, body: '{}' })).status, 403);
  // Avisos en directo: llegan al momento y, al cerrar la app, Janus se entera.
  await new Promise<void>((done, fail) => { const live = httpRequest({ host: '127.0.0.1', port: relayPort, path: '/api/events', headers: { cookie } }, (response) => { let text = ''; response.on('data', (chunk) => { text += String(chunk); if (/uno[\s\S]*mas[\s\S]*mas/.test(text)) { live.destroy(); done(); } }); }); live.on('error', () => {}); live.end(); setTimeout(() => fail(new Error('sin avisos')), 4000).unref(); });
  await until(() => seen.some((item) => item.url === 'cerrado'));
  const many = await Promise.all(Array.from({ length: 60 }, (_, i) => ask(`/api/x${i}`, { headers: { cookie } }))); assert.ok(many.every((item) => item.status === 200));
});

test('quitar el teléfono lo deja fuera; la tablet apagada se dice y al volver sigue igual', async () => {
  const cookie = cookieOf(await enroll(enlace.code()!.code, undefined, { 'x-forwarded-for': '10.0.2.1' }));
  enlace.stop(); await until(() => !enlace.connected);
  await new Promise((next) => setTimeout(next, 100));
  const off = await ask('/', { headers: { cookie, accept: 'text/html' } }); assert.equal(off.status, 503); assert.match(off.text, /La tablet no está en línea/);
  enlace = startEnlace({ connect, url: `http://127.0.0.1:${relayPort}`, port: janusPort, statePath: join(work, 'enlace.json') }); await until(() => enlace.connected);
  assert.equal((await ask('/', { headers: { cookie } })).status, 200, 'no hay que volver a escribir el código');
  assert.ok(enlace.revoke() >= 1); assert.equal((await ask('/api/x', { headers: { cookie } })).status, 401); assert.equal(enlace.keys().length, 0);
});

test('demasiados intentos desde un mismo sitio se frenan en la dirección', async () => {
  let last = 0; for (let i = 0; i < 9; i += 1) last = (await enroll('000000', undefined, { 'x-forwarded-for': '10.9.9.9' })).status; assert.equal(last, 429);
});

test('la dirección viene puesta solo en la tablet', () => {
  assert.equal(enlaceUrl({}), null); assert.match(String(enlaceUrl({ PREFIX: '/data/data/com.termux/files/usr' })), /^https:\/\/janus\./);
  assert.equal(enlaceUrl({ PREFIX: '/data/data/com.termux/files/usr', JANUS_ENLACE_URL: 'off' }), null); assert.throws(() => startEnlace({ connect, url: 'http://ejemplo.test', port: 1, statePath: join(work, 'x.json') }));
});

test('Janus de verdad: el teléfono entra como el Founder solo mientras está dado de alta', { timeout: 60_000 }, async () => {
  const data = join(work, 'real'), tabletKey = phoneKey(), holder = createServer(), spare = createServer(), port = await listen(holder), out2 = await listen(spare); await Promise.all([holder, spare].map((server) => new Promise((done) => server.close(done))));
  const relayTwo = (await import(pathToFileURL(join(work, 'relevo/relevo.mjs')).href) as { createRelevo: (options: object) => Server }).createRelevo({ host: `localhost:${out2}`, publicDir: join(work, 'relevo/publico'), ownerPath: join(work, 'dueno-dos.json') });
  await new Promise<void>((done) => relayTwo.listen(out2, () => done()));
  writeFileSync(join(work, 'nada.env'), '');
  const child = spawn(process.execPath, ['--import', 'tsx', 'apps/runtime/server.ts'], { cwd: root, stdio: 'pipe', env: { PATH: process.env.PATH, HOME: work, PORT: String(port), JANUS_DB: join(data, 'janus.db'), JANUS_ENLACE_URL: `http://localhost:${out2}`, JANUS_FOUNDER_PUBLIC_KEY_PEM: pem(tabletKey) } as NodeJS.ProcessEnv });
  let out = ''; child.stdout.on('data', (chunk) => { out += String(chunk); }); child.stderr.on('data', (chunk) => { out += String(chunk); });
  const call = async (at: number, path: string, options: { method?: string; headers?: Record<string, string>; body?: object } = {}) => { const reply = await ask(path, { port: at, method: options.method ?? (options.body ? 'POST' : 'GET'), headers: { host: `localhost:${at}`, 'content-type': 'application/json', ...options.headers }, ...(options.body ? { body: JSON.stringify(options.body) } : {}) }); return { ...reply, json: (() => { try { return JSON.parse(reply.text); } catch { return null; } })() }; };
  const enter = async (at: number, pair: typeof tabletKey, headers: Record<string, string> = {}) => { const { json } = await call(at, '/api/auth/challenge', { headers, body: { principalId: 'founder' } }); const signature = sign('sha256', Buffer.from(json.challenge.signingPayload), { key: pair.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url'); return call(at, '/api/auth/verify', { headers, body: { challengeId: json.challenge.id, principalId: 'founder', signature } }); };
  try {
    await until(() => /\[enlace\] conectada/.test(out), 40_000).catch(() => assert.fail(out));
    const phone = phoneKey(); assert.notEqual((await enter(port, phone)).status, 200, 'sin alta, su llave no vale');
    const tablet = { authorization: `Bearer ${(await enter(port, tabletKey)).json.session.token}` };
    const row = (await call(port, '/api/ecosystem', { headers: tablet })).json.connections.find((item: { id: string }) => item.id === 'phone'); assert.equal(row.connected, false); assert.match(row.gives, /localhost/);
    const shown = (await call(port, '/api/ecosystem/connections', { headers: tablet, body: { id: 'phone' } })).json.message as string; const code = /\d{3} \d{3}/.exec(shown)![0];
    assert.equal((await call(port, '/api/phone-code', { headers: tablet })).json.code, null); assert.equal((await ask('/enlace/pide', { port: out2, method: 'POST', headers: { host: `localhost:${out2}` } })).status, 200);
    assert.equal((await call(port, '/api/phone-code', { headers: tablet })).json.code, code, 'sale solo en la tablet, y es el mismo'); assert.equal((await call(port, '/api/phone-code')).status, 401, 'sin sesión del Founder no se enseña');
    const joined = await ask('/enlace/alta', { port: out2, method: 'POST', headers: { host: `localhost:${out2}`, 'user-agent': 'iPhone' }, body: JSON.stringify({ codigo: code, llave: pem(phone) }) }); assert.equal(joined.status, 200, joined.text);
    const cookie = { cookie: cookieOf(joined) }, session = await enter(out2, phone, cookie); assert.equal(session.status, 200, session.text);
    const mine = { ...cookie, authorization: `Bearer ${session.json.session.token}` };
    assert.equal((await call(out2, '/api/auth/session', { headers: mine })).json.principal.role, 'founder_director'); assert.equal((await call(out2, '/api/auth/session', { headers: { authorization: mine.authorization } })).status, 401, 'sin la llave del enlace, ni con sesión');
    assert.deepEqual([(await call(out2, '/dashboard/a', { headers: cookie })).status, (await call(out2, '/dashboard-access.js', { headers: cookie })).status], [200, 200]);
    await ask('/enlace/pide', { port: out2, method: 'POST', headers: { host: `localhost:${out2}` } }); assert.equal((await call(out2, '/api/phone-code', { headers: mine })).json.code, null, 'por la dirección, nunca');
    const events = await new Promise<string>((done) => { const live = httpRequest({ host: '127.0.0.1', port: out2, path: '/api/events', headers: { host: `localhost:${out2}`, ...cookie } }, (response) => { done(`${response.statusCode} ${response.headers['content-type']}`); live.destroy(); }); live.on('error', () => {}); live.end(); });
    assert.match(events, /^200 text\/event-stream/);
    const face = (await call(out2, '/api/auth/passkey/status', { headers: mine })).json; assert.equal(face.canEnrollNow, true);
    const options = (await call(out2, '/api/auth/passkey/register/options', { headers: { ...mine, origin: `http://localhost:${out2}` }, body: {} })); assert.equal(typeof options.json, 'object');
    assert.match((await call(port, '/api/ecosystem/connections', { headers: tablet, body: { id: 'phone', input: 'quitar' } })).json.message, /Ya no pueden entrar/);
    assert.equal((await call(out2, '/api/auth/session', { headers: mine })).status, 401); assert.notEqual((await enter(port, phone)).status, 200, 'quitado, su llave deja de valer');
    assert.equal((await enter(port, tabletKey)).status, 200, 'la tablet sigue entrando como siempre');
  } finally { child.kill(); relayTwo.close(); relayTwo.closeAllConnections(); }
});
