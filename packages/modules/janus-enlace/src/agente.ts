import { createHash, createPublicKey, generateKeyPairSync, randomBytes, randomInt, sign, timingSafeEqual } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { request as httpRequest, type ClientRequest, type IncomingMessage } from 'node:http';
import { dirname } from 'node:path';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { COOKIE, T, canalDe, cookieDe, cruzan, pack, reto, slices, unpack } from './trama.js';

/**
 * El lado de la tablet. Llama al relevo (nunca al revés: en casa no se abre ningún puerto), comprueba que quien pide
 * es un aparato dado de alta y solo entonces lo pasa al Janus de 127.0.0.1.
 */
export interface EnlaceDevice { id: string; name: string; createdAt: string; seenAt: string }
interface StoredDevice extends EnlaceDevice { tokenHash: string; publicKeyPem: string }
interface State { privateKeyPem: string; devices: StoredDevice[] }
/** Lo que la pieza necesita de un WebSocket. Lo pone quien la usa: la pieza no depende de ningún paquete. */
export interface EnlaceSocket {
  readonly readyState: number; readonly bufferedAmount: number;
  send(data: Buffer | string): void; terminate(): void;
  on(event: 'message', listener: (data: Buffer | ArrayBuffer | Buffer[], binary: boolean) => void): unknown;
  on(event: 'ping' | 'close' | 'error', listener: () => void): unknown;
}
/** Face ID del teléfono. Lo pone el núcleo (llaves de acceso con verificación del usuario); aquí nunca se ve una cara. */
export interface EnlaceCara {
  /** Opciones para entrar con una cara ya dada de alta (`null` si aún no hay ninguna) y para dar de alta una nueva. */
  opciones(): { entrar: object | null; alta: object };
  /** Comprueba la cara ya dada de alta. Lanza si no vale. */
  entra(respuesta: Record<string, unknown>): void;
  /** Comprueba una cara nueva SIN guardarla todavía: `guarda` se llama solo cuando el dueño dice que sí en la tablet. */
  nueva(respuesta: Record<string, unknown>): { guarda: () => void };
  /** Quitar los teléfonos olvida también sus caras: para volver hace falta otro sí en la tablet. */
  olvida(): void;
}
/** Un teléfono nuevo que espera el sí del dueño. `dibujo` se ve igual en los dos aparatos. */
export interface EnlaceVisita { id: string; name: string; dibujo: string }
export interface EnlaceOptions {
  cara: () => EnlaceCara | null;
  connect: (url: string) => EnlaceSocket;
  /** Dirección pública, siempre https (en pruebas, http://127.0.0.1). */
  url: string;
  port: number;
  statePath: string;
  now?: () => number;
  log?: (text: string) => void;
}
export interface Enlace {
  readonly origin: string;
  readonly connected: boolean;
  devices(): EnlaceDevice[];
  /** Llaves públicas de los aparatos dados de alta. */
  keys(): string[];
  /** El teléfono nuevo que espera el sí del dueño, si hay alguno. */
  waiting(): EnlaceVisita | null;
  /** El sí o el no del dueño, tocado en la tablet. `false` si esa visita ya no existe. */
  decide(id: string, yes: boolean): boolean;
  revoke(id?: string): number;
  /** El aparato que hace esta petición; `null` si no vino por el enlace. */
  device(request: IncomingMessage): EnlaceDevice | null;
  stop(): void;
}

const VISIT_MS = 3 * 60_000, MAX_VISITS = 3, MAX_DEVICES = 5, MAX_INPUT = 16 * 1024;
const DIBUJOS = ['⭐', '🍎', '🚗', '🐶', '🌙', '⚽', '🎸', '🌵', '🐟', '🎈', '🔑', '🍋'];
const MAX_BUFFER = 20 * 1024 * 1024, HIGH_WATER = 1024 * 1024;
const COOKIE_DAYS = 400, OPEN = 1;
const zip = promisify(gzip);
const sha = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const same = (one: string, two: string) => one.length === two.length && timingSafeEqual(Buffer.from(one), Buffer.from(two));
const publicView = ({ id, name, createdAt, seenAt }: StoredDevice): EnlaceDevice => ({ id, name, createdAt, seenAt });

function p256Pem(value: unknown): string {
  if (typeof value !== 'string' || value.length > 600) throw new Error('llave');
  const key = createPublicKey(value);
  if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') throw new Error('llave');
  return key.export({ type: 'spki', format: 'pem' }).toString();
}

export function startEnlace(options: EnlaceOptions): Enlace {
  const base = new URL(options.url), local = base.hostname === '127.0.0.1' || base.hostname === 'localhost';
  if (base.protocol !== 'https:' && !local) throw new Error('La dirección de Janus tiene que ser https.');
  const now = options.now ?? Date.now, log = options.log ?? (() => {});
  const inside = randomBytes(24).toString('base64url'); // marca interna: solo este proceso la conoce

  let state: State;
  const save = () => {
    mkdirSync(dirname(options.statePath), { recursive: true });
    const draft = `${options.statePath}.tmp`;
    writeFileSync(draft, JSON.stringify(state), { mode: 0o600 }); chmodSync(draft, 0o600); renameSync(draft, options.statePath);
  };
  try {
    if (!existsSync(options.statePath)) throw new Error('nuevo');
    state = JSON.parse(readFileSync(options.statePath, 'utf8')) as State;
    if (typeof state.privateKeyPem !== 'string' || !Array.isArray(state.devices)) throw new Error('ilegible');
  } catch {
    state = { privateKeyPem: generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), devices: [] };
    save();
  }
  const spki = createPublicKey(state.privateKeyPem).export({ type: 'spki', format: 'der' });
  const { canal } = canalDe(sha(spki));

  interface Visit extends EnlaceVisita { turno: string; llave: string; until: number; yes: boolean; guarda: () => void }
  let visits: Visit[] = [];
  const current = () => (visits = visits.filter((item) => item.until > now()));
  let socket: EnlaceSocket | null = null, ready = false, stopped = false, retry = 1000, timer: NodeJS.Timeout | undefined, alive = 0;
  let bigPage: { tag: string; data: Buffer } | null = null;
  const live = new Map<number, { upstream?: ClientRequest; parts?: Buffer[]; size: number }>();

  const findDevice = (header: string | string[] | undefined) => {
    const cookie = cookieDe(header);
    if (!cookie || cookie.canal !== canal) return null;
    const hash = sha(cookie.token);
    return state.devices.find((item) => same(item.tokenHash, hash)) ?? null;
  };
  const setCookie = (token: string) => `${COOKIE}=${canal}.${token}; Path=/; Max-Age=${COOKIE_DAYS * 86400}; Secure; HttpOnly; SameSite=Lax`;
  const seen = (device: StoredDevice) => {
    if (now() - Date.parse(device.seenAt) < 60 * 60_000) return;
    device.seenAt = new Date(now()).toISOString(); save();
  };

  function open() {
    if (stopped) return;
    const target = new URL('/enlace/tablet', base); target.protocol = local ? 'ws:' : 'wss:';
    const ws = options.connect(target.href);
    socket = ws; alive = now();
    const send = (type: number, id: number, content?: Buffer | string | object) => { if (ws.readyState === OPEN) ws.send(pack(type, id, content)); };
    const answer = (id: number, status: number, content: object, extra: Record<string, string> = {}) => {
      live.delete(id);
      send(T.RES, id, { s: status, h: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } });
      send(T.DATA, id, JSON.stringify(content)); send(T.FIN, id);
    };

    const deviceName = (agent: string) => /iPhone/i.test(agent) ? 'iPhone' : /iPad/i.test(agent) ? 'iPad' : /Android/i.test(agent) ? 'Android' : 'Ordenador';
    /** El aparato queda dentro: su llave vale como la del dueño hasta que se quite. */
    function admit(id: number, publicKeyPem: string, name: string) {
      const token = randomBytes(32).toString('base64url'), at = new Date(now()).toISOString();
      state.devices = [...state.devices.filter((item) => item.publicKeyPem !== publicKeyPem), { id: randomBytes(6).toString('hex'), name, createdAt: at, seenAt: at, tokenHash: sha(token), publicKeyPem }].slice(-MAX_DEVICES);
      save(); log(`aparato dentro: ${name}`);
      answer(id, 201, { ok: true }, { 'set-cookie': setCookie(token) });
    }

    /** La puerta: la cara y nada más. Un teléfono nuevo necesita además, una sola vez, el sí del dueño en la tablet. */
    function face(id: number, raw: Buffer) {
      let input: Record<string, unknown> = {};
      try { input = JSON.parse(raw.toString('utf8')) as Record<string, unknown>; } catch { /* se rechaza abajo */ }
      const cara = options.cara();
      if (!cara) { answer(id, 409, { ok: false, error: 'El Face ID está apagado en este Janus.' }); return; }
      if (input.paso === 'empieza') { answer(id, 200, { ok: true, ...cara.opciones() }); return; }
      if (input.paso === 'espera') {
        const visit = current().find((item) => typeof input.turno === 'string' && same(item.turno, input.turno));
        if (!visit) { answer(id, 403, { ok: false, error: 'No se confirmó en la tablet. Toca otra vez para entrar.' }); return; }
        if (!visit.yes) { answer(id, 202, { ok: true }); return; }
        visits = visits.filter((item) => item !== visit); admit(id, visit.llave, visit.name); return;
      }
      const name = deviceName(String(input.aparato ?? '')), respuesta = (input.respuesta && typeof input.respuesta === 'object' ? input.respuesta : {}) as Record<string, unknown>;
      let llave: string;
      try { llave = p256Pem(input.llave); } catch { answer(id, 422, { ok: false, error: 'Este navegador no pudo crear su llave segura.' }); return; }
      try {
        if (input.paso === 'entra') { cara.entra(respuesta); admit(id, llave, name); return; }
        if (input.paso === 'nueva') {
          if (current().length >= MAX_VISITS) { answer(id, 429, { ok: false, error: 'Hay otro teléfono esperando. Prueba en tres minutos.' }); return; }
          const { guarda } = cara.nueva(respuesta), free = DIBUJOS.filter((item) => !visits.some((visit) => visit.dibujo === item));
          const visit: Visit = { id: randomBytes(6).toString('hex'), turno: randomBytes(24).toString('base64url'), name, dibujo: free[randomInt(free.length)]!, llave, until: now() + VISIT_MS, yes: false, guarda };
          visits.push(visit); answer(id, 202, { ok: true, turno: visit.turno, dibujo: visit.dibujo }); return;
        }
      } catch { answer(id, 403, { ok: false, error: 'No se reconoció tu cara. Inténtalo otra vez.' }); return; }
      answer(id, 400, { ok: false, error: 'Petición no válida.' });
    }

    function forward(id: number, head: { m: string; u: string; h: Record<string, string> }) {
      const entry: { upstream?: ClientRequest; parts?: Buffer[]; size: number } = { size: 0 };
      live.set(id, entry);
      if (head.m === 'POST' && head.u === '/enlace/cara') { entry.parts = []; return; }
      const device = findDevice(head.h.cookie);
      if (!device) { live.delete(id); send(T.RES, id, { s: 401, puerta: true, h: {} }); send(T.FIN, id); return; }
      if (head.h.origin && head.h.origin !== base.origin) { answer(id, 403, { ok: false, error: 'Origen no permitido.' }); return; }
      // El iPhone copia el pase al icono, pero no la llave: se retira el pase de este navegador y la puerta pide la cara.
      if (head.m === 'POST' && head.u === '/enlace/sal') { answer(id, 200, { ok: true }, { 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax` }); return; }
      if (!/^\/(?!\/)/.test(head.u)) { answer(id, 400, { ok: false, error: 'Dirección no válida.' }); return; }
      seen(device);
      const headers = cruzan(head.h), accepts = /\bgzip\b/.test(String(headers['accept-encoding'] ?? '')), known = String(headers['if-none-match'] ?? ''), ranged = 'range' in headers;
      delete headers.cookie; delete headers['accept-encoding']; delete headers['if-none-match'];
      const upstream = httpRequest({ host: '127.0.0.1', port: options.port, method: head.m, path: head.u, headers: {
        ...headers, host: base.host, 'x-forwarded-for': 'enlace', 'x-forwarded-proto': 'https', 'x-janus-enlace': `${inside}.${device.id}`,
      } }, (response) => { void reply(id, head, response, accepts, known, ranged); });
      entry.upstream = upstream;
      upstream.on('error', () => { if (live.has(id)) answer(id, 502, { ok: false, error: 'Janus se está reiniciando.' }); });
    }

    async function reply(id: number, head: { m: string; u: string }, response: IncomingMessage, accepts: boolean, known: string, ranged: boolean) {
      const headers = cruzan(response.headers), status = response.statusCode ?? 502, type = String(headers['content-type'] ?? '');
      // Nada de lo que sale de la tablet puede quedarse en una caché compartida del camino.
      const stored = String(headers['cache-control'] ?? '');
      headers['cache-control'] = /no-store/.test(stored) ? 'private, no-store' : 'private, no-cache';
      headers.vary = 'cookie, accept-encoding';
      const page = head.m === 'GET' && status === 200 && !ranged && !head.u.startsWith('/api/') && !/no-store/.test(stored) && !headers['content-encoding'] && !/event-stream/.test(type);
      if (!page) {
        send(T.RES, id, { s: status, h: headers });
        response.on('data', (chunk: Buffer) => {
          for (const part of slices(chunk)) send(T.DATA, id, part);
          if (ws.bufferedAmount > HIGH_WATER) { response.pause(); const wait = setInterval(() => { if (ws.bufferedAmount > HIGH_WATER && ws.readyState === OPEN) return; clearInterval(wait); response.resume(); }, 25); }
        });
        response.on('end', () => { if (live.delete(id)) send(T.FIN, id); });
        response.on('error', () => { if (live.delete(id)) send(T.ABORT, id); });
        return;
      }
      // Páginas y piezas: si el teléfono ya tiene la misma, no viaja otra vez.
      try {
        const parts: Buffer[] = []; let size = 0;
        for await (const chunk of response as AsyncIterable<Buffer>) { size += chunk.length; if (size > MAX_BUFFER) throw new Error('demasiado grande'); parts.push(chunk); }
        if (!live.has(id)) return;
        let data: Buffer = Buffer.concat(parts);
        const tag = `"${sha(data).slice(0, 32)}"`;
        headers.etag = tag; delete headers['content-length'];
        if (known.split(',').some((item) => item.trim().replace(/^W\//, '') === tag)) { live.delete(id); send(T.RES, id, { s: 304, h: headers }); send(T.FIN, id); return; }
        if (accepts && data.length > 1024 && /^text\/|javascript|json|svg/.test(type)) {
          const packed = bigPage?.tag === tag ? bigPage.data : await zip(data, { level: 5 });
          if (data.length > 1024 * 1024) bigPage = { tag, data: packed };
          data = packed; headers['content-encoding'] = 'gzip';
        }
        headers['content-length'] = String(data.length);
        send(T.RES, id, { s: status, h: headers });
        for (const part of slices(data)) {
          while (ws.bufferedAmount > HIGH_WATER && ws.readyState === OPEN) await new Promise((next) => setTimeout(next, 15));
          if (!live.has(id)) return;
          send(T.DATA, id, part);
        }
        live.delete(id); send(T.FIN, id);
      } catch { if (live.delete(id)) send(T.ABORT, id); }
    }

    ws.on('message', (raw, binary) => {
      alive = now();
      if (!binary) {
        let control: { t?: string; nonce?: string; motivo?: string } = {};
        try { control = JSON.parse(String(raw)) as typeof control; } catch { return; }
        if (control.t === 'reto' && typeof control.nonce === 'string') {
          ws.send(JSON.stringify({ t: 'soy', llave: spki.toString('base64'), firma: sign('sha256', Buffer.from(reto(base.host, control.nonce)), state.privateKeyPem).toString('base64') }));
        } else if (control.t === 'listo') { ready = true; retry = 1000; log(`conectada con ${base.origin}`); }
        else if (control.t === 'no') log(`la dirección no aceptó esta tablet: ${control.motivo ?? ''}`);
        return;
      }
      const frame = unpack(raw as Buffer);
      if (!frame || !ready) return;
      if (frame.type === T.REQ) {
        try { forward(frame.id, JSON.parse(frame.body.toString('utf8')) as { m: string; u: string; h: Record<string, string> }); } catch { answer(frame.id, 400, { ok: false, error: 'Petición no válida.' }); }
        return;
      }
      const entry = live.get(frame.id);
      if (!entry) return;
      if (frame.type === T.BODY) {
        if (entry.parts) { entry.size += frame.body.length; if (entry.size > MAX_INPUT) answer(frame.id, 413, { ok: false, error: 'Demasiado grande.' }); else entry.parts.push(Buffer.from(frame.body)); }
        else entry.upstream?.write(Buffer.from(frame.body));
      } else if (frame.type === T.END) {
        if (entry.parts) face(frame.id, Buffer.concat(entry.parts));
        else entry.upstream?.end();
      } else if (frame.type === T.ABORT) { live.delete(frame.id); entry.upstream?.destroy(); }
    });
    ws.on('ping', () => { alive = now(); });
    ws.on('error', () => { /* se reintenta al cerrar */ });
    ws.on('close', () => {
      if (socket !== ws) return;
      ready = false; socket = null;
      for (const entry of live.values()) entry.upstream?.destroy();
      live.clear();
      if (stopped) return;
      timer = setTimeout(open, retry + randomInt(500)); timer.unref();
      retry = Math.min(retry * 2, 60_000);
    });
  }
  // Una conexión que calla más de 75 s está rota aunque el sistema no lo diga (la tablet cambió de wifi, se durmió…).
  const guard = setInterval(() => { if (socket && now() - alive > 75_000) socket.terminate(); }, 15_000); guard.unref();
  open();

  return {
    origin: base.origin,
    get connected() { return ready; },
    devices: () => state.devices.map(publicView),
    keys: () => state.devices.map((item) => item.publicKeyPem),
    waiting() { const visit = current().find((item) => !item.yes); return visit ? { id: visit.id, name: visit.name, dibujo: visit.dibujo } : null; },
    decide(id, yes) {
      const visit = current().find((item) => item.id === id && !item.yes);
      if (!visit) return false;
      if (yes) { visit.guarda(); visit.yes = true; visit.until = now() + VISIT_MS; } else visits = visits.filter((item) => item !== visit);
      return true;
    },
    revoke(id) {
      const before = state.devices.length;
      options.cara()?.olvida(); visits = [];
      state.devices = id ? state.devices.filter((item) => item.id !== id) : [];
      // Lo que ese aparato tuviera abierto se corta también (con un respiro para que salga la respuesta de esta orden).
      if (state.devices.length !== before) { save(); setTimeout(() => socket?.terminate(), 800).unref(); }
      return before - state.devices.length;
    },
    device(request) {
      const value = String(request.headers['x-janus-enlace'] ?? ''), at = value.indexOf('.');
      if (at < 0 || !same(value.slice(0, at), inside)) return null;
      const found = state.devices.find((item) => item.id === value.slice(at + 1));
      return found ? publicView(found) : null;
    },
    stop() { stopped = true; clearInterval(guard); clearTimeout(timer); socket?.terminate(); },
  };
}

/** En la tablet (Termux) la dirección viene puesta; en cualquier otro equipo solo si se indica. `off` la apaga. */
export function enlaceUrl(env: NodeJS.ProcessEnv, home = 'https://janus.infinityseed.group'): string | null {
  const value = env.JANUS_ENLACE_URL?.trim();
  if (value) return value.toLowerCase() === 'off' ? null : value;
  return env.PREFIX?.includes('com.termux') ? home : null;
}
