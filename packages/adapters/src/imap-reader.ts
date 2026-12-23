import { connect as tlsConnect } from 'node:tls';
import type { Duplex } from 'node:stream';

/**
 * Lector IMAP mínimo y de SOLO LECTURA. El buzón se abre con EXAMINE (el servidor rechaza cualquier cambio) y los mensajes se
 * piden con BODY.PEEK (no se marcan como leídos). No hay ninguna otra orden: ni STORE, ni COPY, ni EXPUNGE, ni APPEND, ni envío.
 */
export interface ImapAccount { host: string; port: number; user: string; password: string }
export interface ImapHeader { uid: number; flags: string[]; at: string; size: number; attachments: boolean; header: Buffer; threadId?: string; messageId?: string }
export type ImapConnect = (host: string, port: number) => Duplex;
export class ImapRefused extends Error { override name = 'ImapRefused'; }

type Part = string | Buffer;
const TIMEOUT_MS = 20_000, MAX_LITERAL = 40 * 1024 * 1024;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const imapDate = (time: number): string => { const day = new Date(time); return `${day.getUTCDate()}-${MONTHS[day.getUTCMonth()]}-${day.getUTCFullYear()}`; };
/** Cadena IMAP segura: sin saltos de línea nadie puede colar una segunda orden. */
export const imapQuote = (value: string): string => {
  if (/[^\x20-\x7e]/.test(value)) throw new Error('Ese texto no se puede usar en el buzón.');
  return `"${value.replace(/[\\"]/g, '\\$&')}"`;
};
const secure: ImapConnect = (host, port) => tlsConnect({ host, port, servername: host, minVersion: 'TLSv1.2' });

/** Una conexión corta: entrar, leer y salir. `job` recibe la sesión ya abierta en modo lectura. */
export async function withMailbox<T>(account: ImapAccount, job: (box: ImapBox) => Promise<T>, connect: ImapConnect = secure): Promise<T> {
  const box = new ImapBox(connect(account.host, account.port));
  try { await box.open(account.user, account.password); return await job(box); } finally { box.close(); }
}

export class ImapBox {
  validity = 0;
  private gmail = false;
  private tag = 0;
  private chunks: Buffer[] = [];
  private size = 0;
  private wake: (() => void) | null = null;
  private failure: Error | null = null;

  constructor(private readonly socket: Duplex) {
    socket.on('data', (chunk: Buffer) => { this.chunks.push(chunk); this.size += chunk.length; this.wake?.(); });
    const stop = (error?: Error) => { this.failure ??= error ?? new Error('El servidor de correo cerró la conexión.'); this.wake?.(); };
    socket.on('error', stop); socket.on('close', () => stop()); socket.on('end', () => stop());
  }
  close(): void { this.failure ??= new Error('cerrado'); this.socket.destroy(); }

  private async more(): Promise<void> {
    const before = this.size; if (this.failure) throw this.failure;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => { this.wake = null; this.failure ??= new Error('El servidor de correo no respondió a tiempo.'); reject(this.failure); }, TIMEOUT_MS);
      this.wake = () => { clearTimeout(timer); this.wake = null; resolve(); };
    });
    if (this.size === before && this.failure) throw this.failure;
  }
  private buffer(): Buffer { if (this.chunks.length !== 1) this.chunks = [Buffer.concat(this.chunks)]; return this.chunks[0]!; }
  private take(count: number): Buffer { const all = this.buffer(), out = all.subarray(0, count); this.chunks = [all.subarray(count)]; this.size -= count; return out; }
  private async line(): Promise<string> {
    for (;;) {
      const at = this.buffer().indexOf('\r\n'); if (at >= 0) { const text = this.take(at).toString('utf8'); this.take(2); return text; }
      if (this.size > 1024 * 1024) throw new Error('Respuesta del correo demasiado larga.');
      await this.more();
    }
  }
  /** Una respuesta completa: texto y bloques binarios intercalados. */
  private async response(): Promise<Part[]> {
    const parts: Part[] = [];
    for (;;) {
      const text = await this.line(), literal = text.match(/\{(\d{1,10})\+?\}$/); parts.push(text);
      if (!literal) return parts;
      const count = Number(literal[1]); if (count > MAX_LITERAL) throw new Error('Ese correo es demasiado grande para abrirlo aquí.');
      while (this.size < count) await this.more();
      parts.push(Buffer.from(this.take(count)));
    }
  }
  private async command(text: string): Promise<Part[][]> {
    const tag = `J${this.tag += 1}`, lines: Part[][] = []; this.socket.write(`${tag} ${text}\r\n`);
    for (;;) {
      const parts = await this.response(), first = String(parts[0]);
      if (first.startsWith(`${tag} `)) { if (/^\S+ OK\b/i.test(first)) return lines; throw new ImapRefused(first.slice(tag.length + 1, tag.length + 200)); }
      if (first.startsWith('* ')) lines.push(parts);
    }
  }

  async open(user: string, password: string): Promise<void> {
    const hello = String((await this.response())[0]); if (!/^\* (OK|PREAUTH)\b/i.test(hello)) throw new Error('El servidor de correo no está disponible.');
    await this.command(`LOGIN ${imapQuote(user)} ${imapQuote(password)}`);
    this.gmail = (await this.command('CAPABILITY')).some((parts) => /\bX-GM-EXT-1\b/i.test(String(parts[0])));
    for (const parts of await this.command('EXAMINE INBOX')) { const found = String(parts[0]).match(/UIDVALIDITY (\d+)/i); if (found) this.validity = Number(found[1]); }
  }
  /** Identificadores de los mensajes que cumplen el criterio, del más antiguo al más nuevo. */
  async search(criteria: string): Promise<number[]> {
    return (await this.command(`UID SEARCH ${criteria}`)).flatMap((parts) => { const text = String(parts[0]); return /^\* SEARCH\b/i.test(text) ? (text.slice(8).match(/\d+/g) ?? []).map(Number) : []; }).sort((a, b) => a - b);
  }
  private async fetch(uids: readonly number[], items: string): Promise<Array<{ text: string; body: Buffer | null }>> {
    if (!uids.length) return [];
    return (await this.command(`UID FETCH ${uids.join(',')} (${items})`)).filter((parts) => /^\* \d+ FETCH\b/i.test(String(parts[0]))).map((parts) => {
      let text = '', body: Buffer | null = null;
      parts.forEach((part, index) => { if (typeof part === 'string') text += part; else if (/BODY\[[^\]]*\](?:<\d+>)? \{\d+\+?\}$/i.test(String(parts[index - 1]))) body = part; else text += JSON.stringify(part.toString('utf8')); });
      return { text, body };
    });
  }
  async headers(uids: readonly number[]): Promise<ImapHeader[]> {
    const rows = await this.fetch(uids, `UID FLAGS INTERNALDATE RFC822.SIZE BODYSTRUCTURE${this.gmail ? ' X-GM-THRID X-GM-MSGID' : ''} BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE MESSAGE-ID)]`);
    return rows.flatMap(({ text, body }) => {
      const uid = Number(text.match(/\bUID (\d+)/i)?.[1]), at = Date.parse(text.match(/INTERNALDATE "\s*([^"]+)"/i)?.[1] ?? '');
      if (!uid || !body) return [];
      const hex = (name: string) => { const value = text.match(new RegExp(`${name} (\\d+)`, 'i'))?.[1]; return value ? BigInt(value).toString(16) : undefined; };
      const threadId = hex('X-GM-THRID'), messageId = hex('X-GM-MSGID');
      return [{ uid, flags: (text.match(/FLAGS \(([^)]*)\)/i)?.[1] ?? '').toLowerCase().split(/\s+/).filter(Boolean), at: new Date(Number.isFinite(at) ? at : 0).toISOString(), size: Number(text.match(/RFC822\.SIZE (\d+)/i)?.[1] ?? 0),
        attachments: /\("attachment"/i.test(text), header: body, ...(threadId ? { threadId } : {}), ...(messageId ? { messageId } : {}) }];
    });
  }
  /** El mensaje tal cual llegó; con `limit`, solo su principio. */
  async raw(uid: number, limit?: number): Promise<Buffer | null> { return (await this.fetch([uid], `UID BODY.PEEK[]${limit ? `<0.${limit}>` : ''}`))[0]?.body ?? null; }
}
