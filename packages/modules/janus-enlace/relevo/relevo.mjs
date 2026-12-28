// El relevo: la dirección pública. Enseña la puerta y el icono; todo lo demás se lo pregunta a la tablet, que es quien decide.
import { createHash, createPublicKey, randomBytes, verify } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { WebSocketServer } from 'ws';
import { T, canalDe, cookieDe, cruzan, pack, reto, slices, unpack } from './trama.js';
import { apagada, puerta } from './puerta.mjs';

const MAX_TABLETS = 5, MAX_LIVE = 128, MAX_BODY = 40 * 1024 * 1024, HIGH_WATER = 4 * 1024 * 1024, WINDOW = 10 * 60_000;
const PUBLIC = {
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json; charset=utf-8'],
  '/icons/janus-icon-180.png': ['janus-icon-180.png', 'image/png'], '/icons/janus-icon-192.png': ['janus-icon-192.png', 'image/png'], '/icons/janus-icon-512.png': ['janus-icon-512.png', 'image/png'],
  '/apple-touch-icon.png': ['janus-icon-180.png', 'image/png'], '/apple-touch-icon-precomposed.png': ['janus-icon-180.png', 'image/png'], '/favicon.ico': ['janus-icon-192.png', 'image/png'],
  '/founder-session.js': ['founder-session.js', 'text/javascript; charset=utf-8'], '/founder-face.js': ['founder-face.js', 'text/javascript; charset=utf-8'], '/enlace/puerta.js': ['puerta.js', 'text/javascript; charset=utf-8'],
};
const SAFE = { 'strict-transport-security': 'max-age=31536000', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow' };
const DOOR_CSP = "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

export function createRelevo({ host, publicDir, ownerPath, now = Date.now }) {
  const tablets = new Map(); // canal → { ws, live, next }
  const fails = new Map();   // origen → momentos de los códigos fallidos
  let owner = null;
  try { if (existsSync(ownerPath)) owner = JSON.parse(readFileSync(ownerPath, 'utf8')).canal ?? null; } catch { owner = null; }
  const files = new Map(Object.entries(PUBLIC).map(([path, [file, type]]) => [path, { type, body: readFileSync(join(publicDir, file)) }]));

  const send = (response, status, type, body, extra = {}) => { response.writeHead(status, { ...SAFE, 'content-type': type, 'cache-control': 'private, no-store', 'content-length': Buffer.byteLength(body), ...extra }); response.end(response.req?.method === 'HEAD' ? undefined : body); };
  const say = (response, status, content) => send(response, status, 'application/json; charset=utf-8', JSON.stringify(content));
  const wantsPage = (request) => request.method === 'GET' && (request.headers['sec-fetch-mode'] === 'navigate' || /text\/html/.test(request.headers.accept ?? ''));
  const door = (request, response) => wantsPage(request) ? send(response, 200, 'text/html; charset=utf-8', puerta, { 'content-security-policy': DOOR_CSP }) : say(response, 401, { ok: false, error: 'Este aparato no está conectado con Janus.' });
  const asleep = (request, response) => wantsPage(request) ? send(response, 503, 'text/html; charset=utf-8', apagada, { 'content-security-policy': DOOR_CSP, 'retry-after': '10' }) : say(response, 503, { ok: false, error: 'La tablet no está en línea.' });

  const recent = (key) => { const list = (fails.get(key) ?? []).filter((at) => now() - at < WINDOW); if (list.length) fails.set(key, list); else fails.delete(key); return list; };
  const origin = (request) => String(request.headers['x-forwarded-for'] ?? '').split(',')[0].trim().slice(0, 64) || request.socket.remoteAddress || '?';

  /** La tablet de la casa. Sin dueña todavía, solo vale si hay una sola: con dos no se adivina. */
  const home = () => owner ? [owner, tablets.get(owner)] : tablets.size === 1 ? [...tablets][0] : [];

  /** El teléfono pide que su código salga en la tablet. */
  function call(request, response) {
    const from = `pide ${origin(request)}`, tablet = home()[1];
    if (!tablet) { request.resume(); say(response, 503, { ok: false, error: 'La tablet no está en línea.' }); return; }
    if (recent(from).length >= 12 || recent('pide').length >= 60) { request.resume(); say(response, 429, { ok: false, error: 'Demasiados intentos. Espera diez minutos.' }); return; }
    for (const key of [from, 'pide']) fails.set(key, [...recent(key), now()]);
    relay(tablet, request, response);
  }

  /** Pasa una petición a la tablet y devuelve lo que conteste, trozo a trozo. */
  function relay(tablet, request, response, body, onStatus) {
    if (tablet.live.size >= MAX_LIVE) { say(response, 503, { ok: false, error: 'Demasiadas peticiones a la vez.' }); request.resume(); return; }
    const id = tablet.next = (tablet.next % 0xfffffff0) + 1;
    tablet.live.set(id, { request, response, onStatus });
    tablet.ws.send(pack(T.REQ, id, { m: request.method, u: request.url, h: cruzan(request.headers) }));
    response.on('close', () => { if (tablet.live.delete(id) && tablet.ws.readyState === 1) tablet.ws.send(pack(T.ABORT, id)); });
    const push = (chunk) => { for (const part of slices(chunk)) tablet.ws.send(pack(T.BODY, id, part)); };
    if (body) { push(body); tablet.ws.send(pack(T.END, id)); return; }
    let size = 0;
    request.on('data', (chunk) => {
      if (!tablet.live.has(id)) return;
      size += chunk.length;
      if (size > MAX_BODY) { say(response, 413, { ok: false, error: 'El archivo es demasiado grande.' }); request.destroy(); return; }
      push(chunk);
      if (tablet.ws.bufferedAmount > HIGH_WATER) { request.pause(); const wait = setInterval(() => { if (tablet.ws.bufferedAmount > HIGH_WATER && tablet.ws.readyState === 1) return; clearInterval(wait); request.resume(); }, 25); }
    });
    request.on('end', () => { if (tablet.live.has(id) && tablet.ws.readyState === 1) tablet.ws.send(pack(T.END, id)); });
  }

  function enroll(request, response) {
    const from = origin(request);
    if (recent(from).length >= 8 || recent('*').length >= 60) { say(response, 429, { ok: false, error: 'Demasiados intentos. Espera diez minutos.' }); request.resume(); return; }
    const parts = []; let size = 0;
    request.on('data', (chunk) => { size += chunk.length; if (size <= 4096) parts.push(chunk); });
    request.on('end', () => {
      const wrong = () => { for (const key of [from, '*']) fails.set(key, [...recent(key), now()]); };
      let input = null;
      try { input = size <= 4096 ? JSON.parse(Buffer.concat(parts).toString('utf8')) : null; } catch { input = null; }
      const code = String(input?.codigo ?? '').replace(/\D/g, '');
      if (code.length !== 6) { wrong(); say(response, 422, { ok: false, error: 'El código tiene seis números.' }); return; }
      const [canal, tablet] = home();
      if (!tablet) { say(response, 503, { ok: false, error: 'La tablet no está en línea.' }); return; }
      const body = Buffer.from(JSON.stringify({ codigo: code, llave: String(input.llave ?? ''), aparato: String(request.headers['user-agent'] ?? '').slice(0, 300) }));
      relay(tablet, request, response, body, (status) => {
        if (status !== 200) { wrong(); return; }
        // La primera tablet que da de alta un teléfono se queda con la dirección: desde ahí no entra ninguna otra.
        if (!owner) { owner = canal; try { mkdirSync(dirname(ownerPath), { recursive: true }); writeFileSync(ownerPath, JSON.stringify({ canal }), { mode: 0o600 }); } catch (error) { console.error('No se pudo guardar la dueña', error.message); } for (const [other, item] of tablets) if (other !== canal) item.ws.terminate(); }
      });
    });
  }

  const server = createServer((request, response) => {
    let path;
    try { path = new URL(request.url, 'http://x').pathname; } catch { response.writeHead(400); response.end(); return; }
    const file = (request.method === 'GET' || request.method === 'HEAD') && files.get(path);
    if (file) { send(response, 200, file.type, file.body, { 'cache-control': 'public, max-age=300' }); return; }
    if (path === '/robots.txt') { send(response, 200, 'text/plain; charset=utf-8', 'User-agent: *\nDisallow: /\n'); return; }
    if (path === '/enlace/salud') { say(response, 200, { ok: true }); return; }
    if (path === '/enlace/alta') { if (request.method === 'POST') enroll(request, response); else say(response, 405, { ok: false }); return; }
    if (path === '/enlace/pide') { if (request.method === 'POST') call(request, response); else say(response, 405, { ok: false }); return; }
    const cookie = cookieDe(request.headers.cookie);
    if (!cookie) { request.resume(); door(request, response); return; }
    const tablet = tablets.get(cookie.canal);
    if (!tablet) { request.resume(); asleep(request, response); return; }
    if (path === '/') request.url = '/dashboard/a';
    relay(tablet, request, response);
  });

  const sockets = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 });
  server.on('upgrade', (request, socket, head) => {
    if (request.url !== '/enlace/tablet' || sockets.clients.size >= MAX_TABLETS * 2) { socket.destroy(); return; }
    sockets.handleUpgrade(request, socket, head, (ws) => greet(ws));
  });

  function greet(ws) {
    const nonce = randomBytes(24).toString('base64url');
    let canal = '', tablet = null;
    const late = setTimeout(() => ws.terminate(), 10_000);
    const refuse = (motivo) => { ws.send(JSON.stringify({ t: 'no', motivo })); ws.close(); };
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('error', () => {});
    ws.send(JSON.stringify({ t: 'reto', nonce }));
    ws.on('message', (raw, binary) => {
      if (!tablet) {
        if (binary || raw.length > 2048) { ws.terminate(); return; }
        let valid = false;
        try {
          const input = JSON.parse(String(raw)), der = Buffer.from(input.llave, 'base64'), key = createPublicKey({ key: der, format: 'der', type: 'spki' });
          valid = key.asymmetricKeyDetails?.namedCurve === 'prime256v1' && verify('sha256', Buffer.from(reto(host, nonce)), key, Buffer.from(input.firma, 'base64'));
          ({ canal } = canalDe(createHash('sha256').update(der).digest('hex')));
        } catch { valid = false; }
        if (!valid) { ws.terminate(); return; }
        if (owner && owner !== canal) { refuse('la dirección ya tiene su tablet'); return; }
        if (!tablets.has(canal) && tablets.size >= MAX_TABLETS) { refuse('ocupada'); return; }
        clearTimeout(late);
        const before = tablets.get(canal);
        tablet = { ws, live: new Map(), next: 0 }; tablets.set(canal, tablet); before?.ws.terminate();
        ws.send(JSON.stringify({ t: 'listo' }));
        return;
      }
      const frame = binary ? unpack(raw) : null, entry = frame && tablet.live.get(frame.id);
      if (!entry) return;
      const { request, response } = entry;
      if (frame.type === T.RES) {
        let head; try { head = JSON.parse(frame.body.toString('utf8')); } catch { head = { s: 502, h: {} }; }
        entry.onStatus?.(head.s);
        if (head.puerta) { tablet.live.delete(frame.id); request.resume(); door(request, response); return; }
        response.writeHead(head.s, { ...cruzan(head.h ?? {}), ...SAFE, 'x-frame-options': 'SAMEORIGIN', 'x-accel-buffering': 'no' }); response.flushHeaders();
        // Hay redes que retienen la cabecera hasta el primer dato: un comentario vacío abre los avisos en directo al momento.
        if (/event-stream/.test(String(head.h?.['content-type'] ?? ''))) response.write(':\n\n');
      } else if (frame.type === T.DATA) response.write(frame.body);
      else if (frame.type === T.FIN) { tablet.live.delete(frame.id); response.end(); }
      else if (frame.type === T.ABORT) { tablet.live.delete(frame.id); response.destroy(); }
    });
    ws.on('close', () => {
      clearTimeout(late);
      if (!tablet) return;
      if (tablets.get(canal) === tablet) tablets.delete(canal);
      for (const { request, response } of tablet.live.values()) { if (response.headersSent) response.destroy(); else asleep(request, response); }
      tablet.live.clear();
    });
  }
  const pulse = setInterval(() => { for (const ws of sockets.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 25_000);
  pulse.unref?.();
  server.on('close', () => { clearInterval(pulse); for (const ws of sockets.clients) ws.terminate(); });
  return server;
}
