import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, createPublicKey, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, request as httpRequest, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { enlaceUrl, startEnlace, type Enlace, type EnlaceCara } from '../packages/modules/janus-enlace/src/agente.js';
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
// La cara de prueba: «buena» entra si ya se guardó una; una nueva solo se guarda con el sí de la tablet.
let saved = 0;
const cara = (): EnlaceCara => ({
  opciones: () => ({ entrar: saved ? { prueba: 1 } : null, alta: { prueba: 2 } }),
  entra: (answer) => { if (!saved || answer.cara !== 'buena') throw new Error('cara'); },
  nueva: (answer) => { if (answer.cara !== 'buena') throw new Error('cara'); return { guarda: () => { saved += 1; } }; },
  olvida: () => { saved = 0; },
});
const door = (paso: string, extra: object = {}, headers: Record<string, string> = {}, port = relayPort) => ask('/enlace/cara', { port, method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_0)', ...(port === relayPort ? {} : { host: `localhost:${port}` }), ...headers }, body: JSON.stringify({ paso, ...extra }) });
const visit = (from: string, llave = pem(phoneKey())) => door('nueva', { llave, respuesta: { cara: 'buena' } }, { 'x-forwarded-for': from });
/** Alta completa: Face ID, el sí en la tablet y dentro. */
const join1 = async (from: string) => { const asked = await visit(from); assert.equal(asked.status, 202, asked.text); assert.equal(enlace.decide(enlace.waiting()!.id, true), true); return door('espera', { turno: JSON.parse(asked.text).turno }, { 'x-forwarded-for': from }); };
const cookieOf = (reply: Reply) => String(reply.headers['set-cookie']?.[0]).split(';')[0]!;
/** Un Face ID de mentira con cuentas de verdad: crea llaves y firma como lo hace un teléfono. */
function authenticator(origin: string) {
  const pair = phoneKey(), id = randomBytes(20), jwk = pair.publicKey.export({ format: 'jwk' }), hash = (data: Buffer | string) => createHash('sha256').update(data).digest();
  const client = (type: string, challenge: string) => Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  const data = (flags: number, more = Buffer.alloc(0)) => Buffer.concat([hash(new URL(origin).hostname), Buffer.from([flags, 0, 0, 0, 0]), more]);
  return {
    create(options: { challengeId: string; publicKey: { challenge: string } }, face = true) {
      const key = Buffer.concat([Buffer.from([0xa5, 1, 2, 3, 0x26, 0x20, 1, 0x21, 0x58, 32]), Buffer.from(jwk.x!, 'base64url'), Buffer.from([0x22, 0x58, 32]), Buffer.from(jwk.y!, 'base64url')]);
      const auth = data(face ? 0x45 : 0x41, Buffer.concat([Buffer.alloc(16), Buffer.from([0, id.length]), id, key]));
      const text = (value: string) => Buffer.concat([Buffer.from([0x60 + value.length]), Buffer.from(value)]);
      const attestation = Buffer.concat([Buffer.from([0xa3]), text('fmt'), text('none'), text('attStmt'), Buffer.from([0xa0]), text('authData'), Buffer.from([0x58, auth.length]), auth]);
      return { challengeId: options.challengeId, clientDataJSON: client('webauthn.create', options.publicKey.challenge).toString('base64url'), attestationObject: attestation.toString('base64url') };
    },
    get(options: { challengeId: string; publicKey: { challenge: string } }) {
      const auth = data(0x05), json = client('webauthn.get', options.publicKey.challenge);
      return { challengeId: options.challengeId, credentialId: id.toString('base64url'), clientDataJSON: json.toString('base64url'), authenticatorData: auth.toString('base64url'), signature: sign('sha256', Buffer.concat([auth, hash(json)]), pair.privateKey).toString('base64url') };
    },
  };
}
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
  enlace = startEnlace({ cara, connect, url: `http://127.0.0.1:${relayPort}`, port: janusPort, statePath: join(work, 'enlace.json') });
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
  assert.equal(door.status, 200); assert.match(door.text, /Entrar con mi cara/); assert.match(door.text, /rel="apple-touch-icon" href="\/icons\/janus-icon-180\.png"/); assert.match(String(door.headers['cache-control']), /no-store/); assert.match(String(door.headers['content-security-policy']), /default-src 'none'/);
  for (const path of ['/manifest.webmanifest', '/icons/janus-icon-180.png', '/apple-touch-icon.png', '/founder-session.js', '/enlace/puerta.js']) assert.equal((await ask(path)).status, 200, path);
  assert.equal(seen.length, 0, 'ninguna petición de un extraño llegó a Janus');
  // Ni siquiera acertando el canal: la llave la comprueba la tablet.
  const { canal } = canalDe(createHash('sha256').update(createPublicKey(JSON.parse(readFileSync(join(work, 'enlace.json'), 'utf8')).privateKeyPem).export({ type: 'spki', format: 'der' })).digest('hex'));
  const near = await ask('/dashboard/a', { headers: { cookie: `__Host-janus=${canal}.${'b'.repeat(43)}`, accept: 'text/html' } }); assert.equal(near.status, 200); assert.match(near.text, /Entrar con mi cara/); assert.equal(seen.length, 0);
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
  const other = startEnlace({ cara, connect, url: `http://127.0.0.1:${relayPort}`, port: janusPort, statePath: join(work, 'intrusa.json') }); await until(() => other.connected);
  assert.equal((await door('empieza')).status, 503); assert.equal((await visit('10.0.0.1')).status, 503);
  other.stop(); await new Promise((next) => setTimeout(next, 200)); assert.equal(enlace.keys().length, 0);
});

test('solo la cara: la primera vez con el sí de la tablet, después sin nada más y nunca con códigos', async () => {
  assert.equal((await ask('/enlace/cara')).status, 405); assert.equal((await door('otra')).status, 422);
  assert.equal(enlace.waiting(), null, 'nadie llama: la tablet no pregunta nada');
  assert.deepEqual(JSON.parse((await door('empieza')).text), { ok: true, entrar: null, alta: { prueba: 2 } });
  assert.equal((await door('entra', { llave: pem(phoneKey()), respuesta: { cara: 'buena' } }, { 'x-forwarded-for': '10.0.0.2' })).status, 403, 'una cara sin dar de alta no entra');
  assert.equal((await door('nueva', { llave: pem(phoneKey()), respuesta: { cara: 'mala' } }, { 'x-forwarded-for': '10.0.0.2' })).status, 403);
  assert.equal((await visit('10.0.0.2', 'no es una llave')).status, 422); assert.equal(enlace.waiting(), null);
  const mine = pem(phoneKey()), asked = await visit('10.0.0.3', mine), { turno, dibujo } = JSON.parse(asked.text); assert.equal(asked.status, 202); assert.equal(asked.headers['set-cookie'], undefined);
  const seenOnTablet = enlace.waiting()!; assert.equal(seenOnTablet.dibujo, dibujo, 'el mismo dibujo en los dos'); assert.equal(seenOnTablet.name, 'iPhone'); assert.equal(JSON.stringify(seenOnTablet).includes(turno), false);
  assert.equal((await door('espera', { turno })).status, 202, 'sin el sí, espera'); assert.equal(enlace.keys().length, 0); assert.equal(saved, 0);
  assert.equal((await door('espera', { turno: 'x'.repeat(turno.length) })).status, 403, 'nadie entra con el turno de otro');
  // Un segundo teléfono a la vez enseña otro dibujo, y un «no» lo deja fuera.
  const other = JSON.parse((await visit('10.0.0.4')).text); assert.notEqual(other.dibujo, dibujo);
  assert.equal(enlace.decide(seenOnTablet.id, true), true); assert.equal(enlace.decide(seenOnTablet.id, true), false, 'un sí vale una vez');
  assert.equal(enlace.decide(enlace.waiting()!.id, false), true); assert.equal((await door('espera', { turno: other.turno })).status, 403);
  const good = await door('espera', { turno }); assert.equal(good.status, 201, good.text); assert.deepEqual(enlace.keys(), [mine]); assert.equal(saved, 1);
  assert.match(String(good.headers['set-cookie']), /^__Host-janus=[0-9a-f]{32}\.[\w-]{43}; Path=\/; Max-Age=\d+; Secure; HttpOnly; SameSite=Lax$/);
  assert.equal((await door('espera', { turno })).status, 403, 'una sola vez');
  const again = await door('entra', { llave: mine, respuesta: { cara: 'buena' } }, { 'x-forwarded-for': '10.0.0.5' }); assert.equal(again.status, 201, 'desde ahora, solo la cara'); assert.equal(enlace.waiting(), null); assert.equal(enlace.devices().length, 1);
  assert.equal((await door('entra', { llave: mine, respuesta: { cara: 'mala' } }, { 'x-forwarded-for': '10.0.0.5' })).status, 403);
  const disk = readFileSync(join(work, 'enlace.json'), 'utf8'); assert.equal(statSync(join(work, 'enlace.json')).mode & 0o777, 0o600); assert.equal(disk.includes(cookieOf(again).split('.')[1]!), false, 'en disco solo queda la huella');
  const old = startEnlace({ cara, connect, url: `http://127.0.0.1:${relayPort}`, port: janusPort, statePath: join(work, 'otra.json') });
  await new Promise((next) => setTimeout(next, 400)); assert.equal(old.connected, false, 'con dueña, ninguna otra tablet entra'); old.stop();
});

test('una visita sin respuesta caduca a los tres minutos y no se acumulan', async () => {
  let clock = Date.now(); const { createRelevo } = await import(pathToFileURL(join(work, 'relevo/relevo.mjs')).href) as { createRelevo: (options: object) => Server };
  const holder = createServer(), at = await listen(holder); await new Promise((done) => holder.close(done));
  const two = createRelevo({ host: `localhost:${at}`, publicDir: join(work, 'relevo/publico'), ownerPath: join(work, 'dueno-reloj.json') }); await new Promise<void>((done) => two.listen(at, () => done()));
  const home = startEnlace({ cara, connect, url: `http://localhost:${at}`, port: janusPort, statePath: join(work, 'reloj.json'), now: () => clock });
  try {
    await until(() => home.connected);
    const call = () => door('nueva', { llave: pem(phoneKey()), respuesta: { cara: 'buena' } }, {}, at), first = JSON.parse((await call()).text), { id } = home.waiting()!;
    await call(); await call(); assert.equal((await call()).status, 429);
    clock += 3 * 60_000 + 1; assert.equal(home.waiting(), null); assert.equal(home.decide(id, true), false, 'un sí tardío no vale'); assert.equal((await door('espera', { turno: first.turno }, {}, at)).status, 403); assert.equal(home.keys().length, 0);
  } finally { home.stop(); two.close(); two.closeAllConnections(); }
});

test('el teléfono dado de alta usa Janus entero: página, órdenes, avisos en directo y nada se cuela en cachés', async () => {
  const cookie = cookieOf(await join1('10.0.1.1')); seen.length = 0;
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
  const cookie = cookieOf(await join1('10.0.2.1'));
  enlace.stop(); await until(() => !enlace.connected);
  await new Promise((next) => setTimeout(next, 100));
  const off = await ask('/', { headers: { cookie, accept: 'text/html' } }); assert.equal(off.status, 503); assert.match(off.text, /La tablet no está en línea/);
  enlace = startEnlace({ cara, connect, url: `http://127.0.0.1:${relayPort}`, port: janusPort, statePath: join(work, 'enlace.json') }); await until(() => enlace.connected);
  assert.equal((await ask('/', { headers: { cookie } })).status, 200, 'no hay que volver a hacer nada');
  assert.ok(enlace.revoke() >= 1); assert.equal((await ask('/api/x', { headers: { cookie } })).status, 401); assert.equal(enlace.keys().length, 0); assert.equal(saved, 0, 'su cara también se olvida');
  assert.equal((await door('entra', { llave: pem(phoneKey()), respuesta: { cara: 'buena' } }, { 'x-forwarded-for': '10.0.2.2' })).status, 403);
});

test('un icono con el pase pero sin la llave vuelve a la puerta; los demás siguen dentro', async () => {
  const cookie = cookieOf(await join1('10.0.3.1')); seen.length = 0;
  assert.equal((await ask('/enlace/sal', { method: 'POST' })).status, 401, 'sin pase no hay nada que retirar');
  assert.equal((await ask('/enlace/sal', { method: 'POST', headers: { cookie, origin: 'https://evil.example' } })).status, 403);
  const out = await ask('/enlace/sal', { method: 'POST', headers: { cookie } }); assert.equal(out.status, 200);
  assert.match(String(out.headers['set-cookie']?.[0]), /^__Host-janus=; Path=\/; Max-Age=0; Secure; HttpOnly/); assert.equal(seen.length, 0, 'no llega a Janus');
  assert.match((await ask('/', { headers: { accept: 'text/html' } })).text, /Entrar con mi cara/);
  assert.equal((await ask('/', { headers: { cookie } })).status, 200, 'Safari, con el mismo pase, sigue dentro');
  assert.equal((await door('entra', { llave: pem(phoneKey()), respuesta: { cara: 'buena' } }, { 'x-forwarded-for': '10.0.3.1' })).status, 201, 'y el icono entra solo con la cara');
});

test('demasiados intentos desde un mismo sitio se frenan en la dirección', async () => {
  let last = 0; for (let i = 0; i < 13; i += 1) last = (await door('entra', { llave: pem(phoneKey()), respuesta: { cara: 'mala' } }, { 'x-forwarded-for': '10.9.9.9' })).status; assert.equal(last, 429);
});

test('la dirección viene puesta solo en la tablet', () => {
  assert.equal(enlaceUrl({}), null); assert.match(String(enlaceUrl({ PREFIX: '/data/data/com.termux/files/usr' })), /^https:\/\/janus\./);
  assert.equal(enlaceUrl({ PREFIX: '/data/data/com.termux/files/usr', JANUS_ENLACE_URL: 'off' }), null); assert.throws(() => startEnlace({ cara, connect, url: 'http://ejemplo.test', port: 1, statePath: join(work, 'x.json') }));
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
    assert.match((await call(port, '/api/ecosystem/connections', { headers: tablet, body: { id: 'phone' } })).json.message, /Entrar con mi cara/);
    // Face ID de verdad (WebAuthn): el aparato firma, la tablet dice que sí y desde ahí basta la cara.
    const device = authenticator(`http://localhost:${out2}`), start = async () => JSON.parse((await door('empieza', {}, {}, out2)).text);
    const first = await start(); assert.equal(first.entrar, null);
    assert.equal((await call(port, '/api/phone-entry', { headers: tablet })).json.visit, null);
    assert.equal((await door('nueva', { llave: pem(phone), respuesta: device.create(first.alta, false) }, {}, out2)).status, 403, 'sin Face ID no hay alta');
    const knock = await door('nueva', { llave: pem(phone), respuesta: device.create((await start()).alta) }, {}, out2); assert.equal(knock.status, 202, knock.text);
    const { turno, dibujo } = JSON.parse(knock.text), asked = (await call(port, '/api/phone-entry', { headers: tablet })).json.visit; assert.equal(asked.dibujo, dibujo);
    assert.equal((await call(port, '/api/phone-entry')).status, 401, 'sin sesión del Founder no se pregunta'); assert.equal((await call(port, '/api/phone-entry', { body: { id: asked.id, yes: true } })).status, 401);
    assert.equal((await start()).entrar, null, 'sin el sí, esa cara no queda guardada');
    assert.equal((await call(port, '/api/phone-entry', { headers: tablet, body: { id: asked.id, yes: true } })).json.ok, true);
    const joined = await door('espera', { turno }, {}, out2); assert.equal(joined.status, 201, joined.text);
    const next = await start(), again = await door('entra', { llave: pem(phone), respuesta: device.get(next.entrar) }, {}, out2); assert.equal(again.status, 201, 'la segunda vez, solo la cara');
    assert.equal((await door('entra', { llave: pem(phoneKey()), respuesta: device.get(next.entrar) }, {}, out2)).status, 403, 'la misma firma no vale dos veces');
    const cookie = { cookie: cookieOf(again) }, session = await enter(out2, phone, cookie); assert.equal(session.status, 200, session.text);
    const mine = { ...cookie, authorization: `Bearer ${session.json.session.token}` };
    assert.equal((await call(out2, '/api/auth/session', { headers: mine })).json.principal.role, 'founder_director'); assert.equal((await call(out2, '/api/auth/session', { headers: { authorization: mine.authorization } })).status, 401, 'sin la llave del enlace, ni con sesión');
    assert.deepEqual([(await call(out2, '/dashboard/a', { headers: cookie })).status, (await call(out2, '/dashboard-access.js', { headers: cookie })).status], [200, 200]);
    await door('nueva', { llave: pem(phoneKey()), respuesta: authenticator(`http://localhost:${out2}`).create((await start()).alta) }, {}, out2); const stranger = (await call(port, '/api/phone-entry', { headers: tablet })).json.visit;
    assert.equal((await call(out2, '/api/phone-entry', { headers: mine })).json.visit, null, 'por la dirección, nunca'); assert.equal((await call(out2, '/api/phone-entry', { headers: mine, body: { id: stranger.id, yes: true } })).status, 403);
    const events = await new Promise<string>((done) => { const live = httpRequest({ host: '127.0.0.1', port: out2, path: '/api/events', headers: { host: `localhost:${out2}`, ...cookie } }, (response) => { done(`${response.statusCode} ${response.headers['content-type']}`); live.destroy(); }); live.on('error', () => {}); live.end(); });
    assert.match(events, /^200 text\/event-stream/);
    const face = (await call(out2, '/api/auth/passkey/status', { headers: mine })).json; assert.equal(face.activePasskeys, 1, 'la misma cara sirve para aprobar'); assert.equal(face.canEnrollNow, false);
    assert.match((await call(port, '/api/ecosystem/connections', { headers: tablet, body: { id: 'phone', input: 'quitar' } })).json.message, /Ya no pueden entrar/);
    assert.equal((await call(out2, '/api/auth/session', { headers: mine })).status, 401); assert.notEqual((await enter(port, phone)).status, 200, 'quitado, su llave deja de valer');
    assert.equal((await start()).entrar, null, 'quitado, su cara también');
    assert.equal((await enter(port, tabletKey)).status, 200, 'la tablet sigue entrando como siempre');
  } finally { child.kill(); relayTwo.close(); relayTwo.closeAllConnections(); }
});
