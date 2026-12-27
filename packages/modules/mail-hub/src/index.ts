/**
 * Correo: varios buzones en una sola bandeja, con lista prioritaria y seguimiento. Pieza pura: no abre conexiones, no guarda
 * claves ni mensajes y no conoce ninguna dirección. No existe aquí ninguna función que envíe, responda, borre o mueva correo.
 */
export type MailProviderId = 'google' | 'icloud' | 'yahoo' | 'hostinger' | 'other';
export interface MailServer { host: string; port: number }
export interface MailProviderInfo { id: MailProviderId; name: string; server?: MailServer; /** 16 letras creadas para una sola app. */ appPassword: boolean }

export const MAIL_PROVIDERS: Readonly<Record<MailProviderId, MailProviderInfo>> = {
  google: { id: 'google', name: 'Google', server: { host: 'imap.gmail.com', port: 993 }, appPassword: true },
  icloud: { id: 'icloud', name: 'iCloud', server: { host: 'imap.mail.me.com', port: 993 }, appPassword: true },
  yahoo: { id: 'yahoo', name: 'Yahoo', server: { host: 'imap.mail.yahoo.com', port: 993 }, appPassword: true },
  hostinger: { id: 'hostinger', name: 'Hostinger', server: { host: 'imap.hostinger.com', port: 993 }, appPassword: false },
  other: { id: 'other', name: 'Correo', appPassword: false },
};
const DOMAINS: Readonly<Record<string, MailProviderId>> = { 'gmail.com': 'google', 'googlemail.com': 'google', 'icloud.com': 'icloud', 'me.com': 'icloud', 'mac.com': 'icloud', 'yahoo.com': 'yahoo', 'yahoo.es': 'yahoo', 'yahoo.nl': 'yahoo' };
const EXCHANGES: ReadonlyArray<[RegExp, MailProviderId | 'microsoft']> = [
  [/(^|\.)(google|googlemail)\.com$/, 'google'], [/(^|\.)icloud\.com$/, 'icloud'], [/(^|\.)yahoodns\.net$/, 'yahoo'], [/(^|\.)hostinger\.(com|email)$/, 'hostinger'], [/(^|\.)outlook\.com$/, 'microsoft'],
];

const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ADDRESS = /^[a-z0-9._%+-]{1,64}@(?:[a-z0-9-]{1,63}\.)+[a-z]{2,24}$/;
const DOMAIN = /^(?:[a-z0-9-]{1,63}\.)+[a-z]{2,24}$/;

/** Dirección normalizada, o null. Un dictado con tilde («peña») vale: las direcciones no la llevan. */
export function mailAddress(value: unknown): string | null {
  const address = typeof value === 'string' ? plain(value).trim() : '';
  return ADDRESS.test(address) ? address : null;
}
export const mailDomain = (address: string): string => address.slice(address.lastIndexOf('@') + 1).toLowerCase();
export const providerOfDomain = (domain: string): MailProviderId | null => DOMAINS[domain] ?? null;
/** Quién lleva el correo de un dominio propio, según sus servidores MX. No se adivina: null si no se reconoce. */
export function providerOfExchanges(exchanges: readonly string[]): MailProviderId | 'microsoft' | null {
  for (const exchange of exchanges) { const host = exchange.toLowerCase().replace(/\.$/, ''), found = EXCHANGES.find(([pattern]) => pattern.test(host)); if (found) return found[1]; }
  return null;
}

export interface MailItem {
  id: string;
  /** Estable entre buzones y sesiones; sirve para el seguimiento. */
  key: string;
  account: string; from: { name: string; address: string }; subject: string; at: string;
  unread: boolean; answered: boolean; attachments: boolean;
}
export type PriorityKind = 'address' | 'domain' | 'words';
export interface PriorityRule { id: string; kind: PriorityKind; value: string }

/** «ana@empresa.com», «@empresa.com» o «empresa.com», o unas palabras del nombre o del asunto. */
export function priorityRule(value: unknown): PriorityRule {
  const raw = typeof value === 'string' ? plain(value).replace(/\s+/g, ' ').trim() : '';
  if (mailAddress(raw)) return { id: `address:${raw}`, kind: 'address', value: raw };
  const domain = raw.replace(/^@/, '');
  if (DOMAIN.test(domain)) return { id: `domain:${domain}`, kind: 'domain', value: domain };
  if (raw.length < 3 || raw.length > 60 || /[@"\\\r\n]/.test(raw)) throw new Error('Escribe un correo, un dominio o al menos tres letras del nombre o del asunto.');
  return { id: `words:${raw}`, kind: 'words', value: raw };
}
export const isPriority = (item: Pick<MailItem, 'from' | 'subject'>, rules: readonly PriorityRule[]): boolean => rules.some((rule) => rule.kind === 'address' ? item.from.address === rule.value
  : rule.kind === 'domain' ? mailDomain(item.from.address) === rule.value || mailDomain(item.from.address).endsWith(`.${rule.value}`)
    : plain(`${item.from.name} ${item.subject}`).includes(rule.value));

export type FollowState = 'new' | 'waiting' | 'done';
export interface PriorityItem extends MailItem { state: FollowState; days: number }
/** Días que llevan sin respuesta antes de recordarlo. */
export const FOLLOW_UP_DAYS = 2;

/** Lo prioritario con su seguimiento: atendido si se respondió desde cualquier aparato o si el dueño lo marcó. */
export function followUp(items: readonly MailItem[], rules: readonly PriorityRule[], done: Readonly<Record<string, string>>, own: readonly string[], now: number): PriorityItem[] {
  const order: Record<FollowState, number> = { new: 0, waiting: 1, done: 2 };
  return items.filter((item) => !own.includes(item.from.address) && isPriority(item, rules))
    .map((item): PriorityItem => ({ ...item, state: item.answered || done[item.key] ? 'done' : item.unread ? 'new' : 'waiting', days: Math.max(0, Math.floor((now - Date.parse(item.at)) / 86_400_000)) }))
    .sort((a, b) => Number(a.state === 'done') - Number(b.state === 'done') || (a.state === 'done' ? b.at.localeCompare(a.at) : order[a.state] - order[b.state] || a.at.localeCompare(b.at)));
}
/** Una bandeja: lo más nuevo primero y el mismo mensaje recibido en dos buzones, una sola vez. */
export function unifiedInbox(items: readonly MailItem[]): MailItem[] {
  const seen = new Set<string>();
  return [...items].sort((a, b) => b.at.localeCompare(a.at)).filter((item) => !seen.has(item.key) && Boolean(seen.add(item.key)));
}

export type MailIntent = { type: 'list'; scope: 'new' | 'priority' } | { type: 'prioritize'; value: string };
/** Solo consultas y la lista prioritaria. Cualquier orden de enviar, borrar o cambiar algo no es para esta pieza. */
export function parseMailIntent(text: string): MailIntent | null {
  const said = plain(text).replace(/[¿?¡!]/g, ' ').replace(/\bsin (?:responder|contestar)\b/g, 'sin respuesta').replace(/\s+/g, ' ').trim();
  if (said.length > 160 || !/\b(correos?|e-?mails?|mails?|bandeja|gmail)\b/.test(said)) return null;
  if (/\b(recuerda\w*|envi\w*|manda\w*|escrib\w*|redact\w*|respond\w*|contest\w*|reenvi\w*|borr\w*|elimin\w*|archiv\w*|cambi\w*|publi\w*|web|pagina|campana|conect\w*|contrasena|busc\w*|stuur|verstuur|schrijf|beantwoord|verwijder)\b/.test(said)) return null;
  const rule = said.match(/^(?:avisame (?:de|con|si llegan?|cuando lleguen?)(?: los| un)? correos? de|pon(?:me)? (?:los correos de|como prioritarios? a|como prioritarios? los correos de)|marca como prioritarios? (?:a|los correos de)) (.{3,60}?)(?: (?:como|en) (?:la lista )?prioritari[oa]s?)?$/);
  if (rule) return { type: 'prioritize', value: rule[1]!.replace(/\.$/, '') };
  if (/\b(prioritari\w*|importantes?|pendientes?|sin (responder|respuesta|atender)|seguimiento|belangrijke?)\b/.test(said)) return { type: 'list', scope: 'priority' };
  if (/\b(tengo|hay|nuevos?|llegado|llego|leer|leeme|lee|dime|ver|mira|muestra\w*|ensena\w*|revisa|resum\w*|sin leer|ultimos?|nieuwe|heb ik)\b/.test(said)) return { type: 'list', scope: 'new' };
  return null;
}

/** Texto legible de un correo que solo trae HTML. Nunca se enseña el HTML: sin rastreadores, sin enlaces disfrazados. */
export function htmlToText(html: string): string {
  const entity: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', euro: '€', copy: '©', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
  return html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(style|script|head|title|template)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/h[1-6]|\/table|\/blockquote)\b[^>]*>/gi, '\n').replace(/<li\b[^>]*>/gi, '• ').replace(/<\/t[dh]\b[^>]*>/gi, ' ').replace(/<[^>]*>/g, '')
    .replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/gi, (all, dec?: string, hex?: string, name?: string) => { if (name) return entity[name.toLowerCase()] ?? all; const code = dec ? Number(dec) : parseInt(hex!, 16); return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ''; });
}
/** Sin caracteres invisibles (se usan para esconder texto) ni montañas de líneas vacías. */
export const tidyText = (text: string, max = 60_000): string => text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u00ad\u034f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, '')
  .split('\n').map((line) => line.replace(/[ \t\u00a0]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
