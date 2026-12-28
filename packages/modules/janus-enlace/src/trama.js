// Tramas del enlace: [tipo · 1 byte][petición · 4 bytes][contenido]. Las usan la tablet y el relevo; sin dependencias.
export const T = Object.freeze({ REQ: 1, BODY: 2, END: 3, RES: 4, DATA: 5, FIN: 6, ABORT: 7 });
export const TROZO = 64 * 1024;

export function pack(type, id, content = '') {
  const body = Buffer.isBuffer(content) ? content : Buffer.from(typeof content === 'string' ? content : JSON.stringify(content), 'utf8');
  const head = Buffer.allocUnsafe(5);
  head[0] = type; head.writeUInt32BE(id, 1);
  return Buffer.concat([head, body]);
}
export function unpack(raw) {
  const data = Buffer.isBuffer(raw) ? raw : Array.isArray(raw) ? Buffer.concat(raw) : Buffer.from(raw);
  if (data.length < 5 || data[0] < T.REQ || data[0] > T.ABORT) return null;
  return { type: data[0], id: data.readUInt32BE(1), body: data.subarray(5) };
}
/** Trozos de tamaño fijo: ninguna respuesta grande ocupa la conexión entera. */
export function* slices(buffer) { for (let at = 0; at < buffer.length; at += TROZO) yield buffer.subarray(at, at + TROZO); }

/** Lo que firma la tablet para demostrar quién es. Lleva la dirección: no sirve para otro relevo. */
export const reto = (host, nonce) => `janus-enlace-v1\n${host}\n${nonce}`;
/** De la huella de la llave salen el canal (32 letras) y las 4 cifras con las que empieza el código. */
export const canalDe = (huella) => ({ canal: huella.slice(0, 32), marca: String(parseInt(huella.slice(32, 44), 16) % 10_000).padStart(4, '0') });

const HOP = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'proxy-connection', 'te', 'trailer', 'transfer-encoding', 'upgrade']);
/** Cabeceras que pueden cruzar. Ninguna de confianza llega desde fuera. */
export function cruzan(headers) {
  const out = {};
  for (const [key, value] of Object.entries(headers)) {
    const name = key.toLowerCase();
    if (value === undefined || HOP.has(name) || name === 'forwarded' || name.startsWith('x-forwarded-') || name.startsWith('x-real-') || name.startsWith('x-janus-enlace')) continue;
    out[name] = value;
  }
  return out;
}
export const COOKIE = '__Host-janus';
export function cookieDe(header) {
  const found = String(header ?? '').split(';').map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE}=`));
  const match = /^([0-9a-f]{32})\.([A-Za-z0-9_-]{43})$/.exec(found?.slice(COOKIE.length + 1) ?? '');
  return match ? { canal: match[1], token: match[2] } : null;
}
