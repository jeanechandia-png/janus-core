import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import ICAL from 'ical.js';

/**
 * Los calendarios del Founder: Google (dirección secreta iCal, solo lectura) y iPhone (iCloud, CalDAV).
 * Lee todos los suyos sin cambiarlos. Escribe SOLO en un calendario propio de iCloud, «JANUS», donde copia los
 * recordatorios con su alarma: así avisa el iPhone aunque el Core esté apagado.
 */
export type CalendarSource = 'google' | 'iphone';
export interface CalendarEvent { title: string; date: string; time?: string; endTime?: string; start: number; end: number; source: CalendarSource; routine: boolean }
export interface CalendarReminder { id: string; text: string; date: string; time?: string; repeat?: 'daily' | 'weekly' | 'monthly'; repeatDay?: number; timeZone?: string; done?: boolean }

const DAY = 86_400_000;
const MAX_BYTES = 12_000_000;

// ── Hora local ──
const formatters = new Map<string, Intl.DateTimeFormat>();
function wall(ms: number, zone: string): { date: string; time: string } {
  let format = formatters.get(zone);
  if (!format) formatters.set(zone, format = new Intl.DateTimeFormat('en-CA', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }));
  const part = Object.fromEntries(format.formatToParts(ms).map((item) => [item.type, item.value]));
  return { date: `${part.year}-${part.month}-${part.day}`, time: `${part.hour}:${part.minute}` };
}
/** Hora de pared en una zona → instante. */
export function zonedInstant(date: string, time: string, zone: string): number {
  const wanted = Date.parse(`${date}T${time}:00Z`);
  let guess = wanted;
  for (let turn = 0; turn < 2; turn += 1) { const seen = wall(guess, zone); guess += wanted - Date.parse(`${seen.date}T${seen.time}:00Z`); }
  return guess;
}
const knownZone = (zone: string) => { try { wall(0, zone); return true; } catch { return false; } };
const pad = (value: number) => String(value).padStart(2, '0');

function instant(time: ICAL.Time, tzid: string | undefined, zone: string): number {
  const date = `${time.year}-${pad(time.month)}-${pad(time.day)}`, clock = `${pad(time.hour)}:${pad(time.minute)}`;
  if (time.zone?.tzid === 'UTC') return Date.parse(`${date}T${clock}:00Z`);
  if (tzid && !knownZone(tzid) && time.zone && time.zone.tzid !== 'floating') return time.toUnixTime() * 1000; // zonas de Outlook: valen las reglas del propio archivo
  return zonedInstant(date, clock, tzid && knownZone(tzid) ? tzid : zone);
}

/** iCalendar → citas entre dos instantes, con repeticiones, excepciones y cancelaciones resueltas. Pura. */
export function readCalendar(text: string, source: CalendarSource, from: number, to: number, zone: string): CalendarEvent[] {
  const groups = new Map<string, ICAL.Component[]>();
  for (const root of [ICAL.parse(text)].flat().length ? new ICAL.Component(ICAL.parse(text)).getAllSubcomponents('vevent') : []) {
    const uid = String(root.getFirstPropertyValue('uid') ?? groups.size);
    groups.set(uid, [...(groups.get(uid) ?? []), root]);
  }
  const found: CalendarEvent[] = [];
  const add = (item: ICAL.Event, start: ICAL.Time, end: ICAL.Time, routine: boolean) => {
    if (String(item.component.getFirstPropertyValue('status') ?? '').toUpperCase() === 'CANCELLED') return;
    const tzid = (name: string) => item.component.getFirstProperty(name)?.getFirstParameter('tzid') || undefined;
    const title = String(item.summary ?? '').replace(/\s+/g, ' ').trim().slice(0, 160) || 'Cita sin título';
    if (start.isDate) {
      const first = Date.UTC(start.year, start.month - 1, start.day), last = Math.max(Date.UTC(end.year, end.month - 1, end.day), first + DAY);
      for (let day = first; day < last && day - first < 62 * DAY; day += DAY) {
        const date = new Date(day).toISOString().slice(0, 10), begin = zonedInstant(date, '00:00', zone);
        if (begin + DAY > from && begin < to) found.push({ title, date, start: begin, end: begin + DAY, source, routine });
      }
      return;
    }
    const begin = instant(start, tzid('dtstart'), zone), finish = Math.max(begin, instant(end, tzid('dtend') ?? tzid('dtstart'), zone));
    if (Math.max(finish, begin + 1) <= from || begin >= to) return;
    const at = wall(begin, zone), until = wall(finish, zone);
    found.push({ title, ...at, ...(finish > begin && until.date === at.date ? { endTime: until.time } : {}), start: begin, end: finish, source, routine });
  };
  for (const parts of groups.values()) {
    try {
      const master = parts.find((part) => !part.hasProperty('recurrence-id'));
      const changed = parts.filter((part) => part !== master);
      if (!master) { for (const part of changed) { const item = new ICAL.Event(part); add(item, item.startDate, item.endDate, false); } continue; }
      const event = new ICAL.Event(master, { exceptions: changed });
      if (!event.isRecurring()) { add(event, event.startDate, event.endDate, false); continue; }
      const rule = master.getFirstPropertyValue('rrule') as ICAL.Recur | null;
      const routine = rule?.freq === 'DAILY' && (rule.interval ?? 1) === 1 || ((rule?.parts?.BYDAY as unknown[] | undefined)?.length ?? 0) >= 5;
      const walk = event.iterator();
      for (let turn = 0, next = walk.next(); next && turn < 20_000; turn += 1, next = walk.next()) {
        const day = Date.UTC(next.year, next.month - 1, next.day);
        if (day > to + 31 * DAY) break;
        if (day < from - 62 * DAY) continue;
        const one = event.getOccurrenceDetails(next); add(one.item, one.startDate, one.endDate, routine);
      }
    } catch { /* una cita ilegible no tapa las demás */ }
  }
  return found.sort((a, b) => a.start - b.start);
}

// ── Lo que JANUS escribe en el iPhone ──
const CET = ['BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD'];
const CET_ZONES = new Set(['Europe/Amsterdam', 'Europe/Madrid', 'Europe/Brussels', 'Europe/Berlin', 'Europe/Paris', 'Europe/Rome']);
const compact = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '');
function fold(line: string): string {
  const out: string[] = []; let row = '';
  for (const char of line) { if (Buffer.byteLength(row + char) > 73) { out.push(row); row = ' '; } row += char; }
  return [...out, row].join('\r\n');
}
/** El 31 en un mes de 30 es su último día: se piden los candidatos y se toma el mayor que exista. */
const monthRule = (day: number): string => day <= 28 ? `;BYMONTHDAY=${day}` : `;BYMONTHDAY=${[28, 29, 30, 31].filter((one) => one <= day).join(',')};BYSETPOS=-1`;
export function reminderCalendar(item: CalendarReminder, zone: string, now = Date.now()): string {
  const tz = item.timeZone && knownZone(item.timeZone) ? item.timeZone : zone, time = item.time ?? '09:00', local = Boolean(item.repeat) && CET_ZONES.has(tz);
  const text = item.text.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//InfinitySeed Group//JANUS//ES', 'CALSCALE:GREGORIAN',
    ...(local ? ['BEGIN:VTIMEZONE', `TZID:${tz}`, ...CET, 'END:VTIMEZONE'] : []),
    'BEGIN:VEVENT', `UID:${item.id}@janus`, `DTSTAMP:${compact(now)}`,
    local ? `DTSTART;TZID=${tz}:${item.date.replaceAll('-', '')}T${time.replace(':', '')}00` : `DTSTART:${compact(zonedInstant(item.date, time, tz))}`,
    'DURATION:PT15M', ...(item.repeat ? [`RRULE:FREQ=${item.repeat.toUpperCase()}${item.repeat === 'monthly' ? monthRule(item.repeatDay ?? Number(item.date.slice(8))) : ''}`] : []), `SUMMARY:${text}`, 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text}`, 'TRIGGER:PT0S', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}

// ── XML mínimo para CalDAV: árbol con nombres sin prefijo ──
interface Xml { name: string; text: string; kids: Xml[] }
const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (value: string) => value.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => (hex || dec ? String.fromCodePoint(parseInt(hex ?? dec, hex ? 16 : 10)) : ENTITY[name] ?? all));
export function readXml(source: string): Xml {
  const root: Xml = { name: '', text: '', kids: [] }, stack = [root];
  for (const match of source.matchAll(/<!\[CDATA\[([\s\S]*?)\]\]>|<[?!][^>]*>|<(\/?)(?:[\w.-]+:)?([\w.-]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)/g)) {
    const top = stack.at(-1)!;
    if (match[1] !== undefined) top.text += match[1];
    else if (match[6] !== undefined) top.text += decode(match[6]);
    else if (match[3]) {
      if (match[2]) { if (stack.length > 1) stack.pop(); continue; }
      const node: Xml = { name: match[3].toLowerCase(), text: '', kids: [] }; top.kids.push(node); if (!match[5]) stack.push(node);
    }
  }
  return root;
}
const all = (node: Xml, name: string): Xml[] => node.kids.flatMap((kid) => [...(kid.name === name ? [kid] : []), ...all(kid, name)]);
const hrefIn = (node: Xml, name: string) => all(node, name).flatMap((item) => all(item, 'href'))[0]?.text.trim();

type FetchLike = typeof fetch;
/** Petición que solo sigue redirecciones dentro de los servidores de confianza: la clave nunca sale de ellos. */
async function trusted(fetchImpl: FetchLike, address: string, init: RequestInit, trust: (url: URL) => boolean): Promise<{ response: Response; url: string }> {
  let url = new URL(address);
  for (let hop = 0; hop < 4; hop += 1) {
    if (!trust(url)) throw new Error('El calendario respondió desde una dirección que no reconozco.');
    let response: Response;
    try { response = await fetchImpl(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(25_000) }); } catch { throw new Error('No hubo respuesta por Internet. Inténtalo de nuevo.'); }
    const next = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null;
    if (!next) return { response, url: url.href };
    url = new URL(next, url);
  }
  throw new Error('El calendario no respondió como se esperaba.');
}
async function limited(response: Response): Promise<string> {
  const chunks: Uint8Array[] = []; let size = 0;
  if (response.body) for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) { size += chunk.byteLength; if (size > MAX_BYTES) throw new Error('Ese calendario es demasiado grande.'); chunks.push(chunk); }
  return Buffer.concat(chunks).toString('utf8');
}

// ── Google: dirección secreta ──
export function isGoogleFeed(value: string): boolean {
  try { const url = new URL(value); return url.protocol === 'https:' && url.hostname === 'calendar.google.com' && !url.username && !url.port && /^\/calendar\/ical\/[^/]+\/private-[^/]+\/basic\.ics$/.test(url.pathname); } catch { return false; }
}
export async function readGoogleFeed(address: string, fetchImpl: FetchLike = fetch): Promise<string> {
  const { response } = await trusted(fetchImpl, address, { headers: { accept: 'text/calendar' } }, (url) => url.protocol === 'https:' && /(^|\.)(google|googleusercontent)\.com$/.test(url.hostname));
  const text = response.ok ? await limited(response) : '';
  if (!text.startsWith('BEGIN:VCALENDAR')) throw new Error('Google no aceptó esa dirección. Copia de nuevo la «Dirección secreta en formato iCal».');
  return text;
}

// ── iPhone: iCloud por CalDAV ──
export interface AppleAccount { user: string; password: string }
export interface AppleCalendars { home: string; calendars: string[]; janus: string | null }
const NS = 'xmlns="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav"';
const JANUS_PATH = 'janus-recordatorios/';
export class AppleCalendar {
  private readonly trust: (url: URL) => boolean;
  constructor(private readonly account: AppleAccount, private readonly fetchImpl: FetchLike = fetch, private readonly root = 'https://caldav.icloud.com/') {
    const own = new URL(root);
    this.trust = (url) => url.origin === own.origin || (own.hostname.endsWith('icloud.com') && url.protocol === 'https:' && !url.port && /(^|\.)icloud\.com$/.test(url.hostname));
  }

  private async send(method: string, url: string, body?: string, headers: Record<string, string> = {}): Promise<{ response: Response; url: string }> {
    const sent = await trusted(this.fetchImpl, url, { method, ...(body ? { body } : {}), headers: { authorization: `Basic ${Buffer.from(`${this.account.user}:${this.account.password}`).toString('base64')}`, ...(body ? { 'content-type': 'application/xml; charset=utf-8' } : {}), ...headers } }, this.trust);
    if (sent.response.status === 401 || sent.response.status === 403) throw new Error('Apple no aceptó los datos. Usa el correo de tu cuenta de Apple y una contraseña de app, no la de siempre.');
    return sent;
  }
  private async tree(method: string, url: string, body: string, depth: '0' | '1'): Promise<{ xml: Xml; url: string }> {
    const sent = await this.send(method, url, body, { depth });
    if (sent.response.status !== 207) throw new Error('iCloud no respondió como se esperaba. Inténtalo de nuevo.');
    return { xml: readXml(await limited(sent.response)), url: sent.url };
  }

  async discover(): Promise<AppleCalendars> {
    const me = await this.tree('PROPFIND', this.root, `<propfind ${NS}><prop><current-user-principal/></prop></propfind>`, '0');
    const principal = hrefIn(me.xml, 'current-user-principal'); if (!principal) throw new Error('No encuentro tu calendario de iCloud.');
    const mine = await this.tree('PROPFIND', new URL(principal, me.url).href, `<propfind ${NS}><prop><C:calendar-home-set/></prop></propfind>`, '0');
    const set = hrefIn(mine.xml, 'calendar-home-set'); if (!set) throw new Error('No encuentro tu calendario de iCloud.');
    const home = new URL(set.endsWith('/') ? set : `${set}/`, mine.url).href;
    const list = await this.tree('PROPFIND', home, `<propfind ${NS}><prop><displayname/><resourcetype/><C:supported-calendar-component-set/></prop></propfind>`, '1');
    const janus = new URL(JANUS_PATH, home).href, calendars: string[] = []; let own: string | null = null;
    // Los nombres de los componentes van en atributos: se leen aparte del árbol.
    for (const item of all(list.xml, 'response')) {
      const href = item.kids.find((kid) => kid.name === 'href')?.text.trim();
      if (!href || !all(item, 'resourcetype').some((type) => type.kids.some((kid) => kid.name === 'calendar'))) continue;
      const address = new URL(href, list.url).href;
      if (address === janus) own = janus; else calendars.push(address);
    }
    return { home, calendars, janus: own };
  }

  /** Citas de los calendarios de la persona. El de JANUS no se lee: sus avisos ya están en el Core. */
  async read(found: AppleCalendars, from: number, to: number, zone: string): Promise<CalendarEvent[]> {
    const query = `<C:calendar-query ${NS}><prop><C:calendar-data/></prop><C:filter><C:comp-filter name="VCALENDAR"><C:comp-filter name="VEVENT"><C:time-range start="${compact(from)}" end="${compact(to)}"/></C:comp-filter></C:comp-filter></C:filter></C:calendar-query>`;
    const lists = await Promise.all(found.calendars.map(async (address) => {
      const sent = await this.send('REPORT', address, query, { depth: '1' });
      if (sent.response.status !== 207) return []; // listas de Recordatorios y calendarios suscritos no admiten esta consulta
      return all(readXml(await limited(sent.response)), 'calendar-data').flatMap((item) => { try { return readCalendar(item.text.trim(), 'iphone', from, to, zone); } catch { return []; } });
    }));
    return lists.flat();
  }

  async ensureJanus(found: AppleCalendars): Promise<string> {
    if (found.janus) return found.janus;
    const address = new URL(JANUS_PATH, found.home).href;
    const { response } = await this.send('MKCALENDAR', address, `<C:mkcalendar ${NS}><set><prop><displayname>JANUS</displayname><C:supported-calendar-component-set><C:comp name="VEVENT"/></C:supported-calendar-component-set></prop></set></C:mkcalendar>`);
    if (!response.ok && response.status !== 405) throw new Error('iCloud no me dejó crear el calendario «JANUS».');
    return found.janus = address;
  }
  async put(janus: string, item: CalendarReminder, zone: string): Promise<void> {
    const { response } = await this.send('PUT', new URL(`${encodeURIComponent(item.id)}.ics`, janus).href, reminderCalendar(item, zone), { 'content-type': 'text/calendar; charset=utf-8' });
    if (!response.ok) throw new Error('iCloud no guardó el aviso.');
  }
  /** Solo quita avisos que JANUS puso en su propio calendario. */
  async remove(janus: string, id: string): Promise<void> {
    const { response } = await this.send('DELETE', new URL(`${encodeURIComponent(id)}.ics`, janus).href);
    if (!response.ok && response.status !== 404 && response.status !== 410) throw new Error('iCloud no quitó el aviso.');
  }
}

// ── Punto único para el Core ──
export interface CalendarHubOptions {
  /** Copia cifrada de lo último leído. */
  offline?: { load: () => string | null; save: (value: string) => void };
  zone: string;
  /** Lo guardado en la bóveda: `google` = direcciones separadas por espacio; `iphone` = JSON {user,password}. */
  secret: (source: CalendarSource) => Promise<string | undefined>;
  configured: (source: CalendarSource) => boolean;
  reminders: () => CalendarReminder[];
  /** Qué avisos están ya en el iPhone: solo identificadores y huellas, nunca el texto. */
  statePath?: string;
  fetchImpl?: FetchLike;
  appleRoot?: string;
}
interface Feed { events: CalendarEvent[]; at: number; tried: number; failed: boolean }
const FRESH_MS = 5 * 60_000, PAST_DAYS = 1, NEXT_DAYS = 200;

export class CalendarHub {
  private readonly feeds = new Map<CalendarSource, Feed>();
  private readonly fetchImpl: FetchLike;
  private apple: { key: string; client: AppleCalendar; found: AppleCalendars } | null = null;
  private loading: Promise<void> | null = null;
  private syncing: Promise<void> | null = null;
  private sent: Record<string, string> = {};
  constructor(private readonly options: CalendarHubOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    // Tras un reinicio sin Internet, las citas ya leídas siguen a la vista.
    try { const raw = options.offline?.load(); if (raw) for (const [source, feed] of Object.entries(JSON.parse(raw) as Partial<Record<CalendarSource, { events: CalendarEvent[]; at: number }>>)) if (feed) this.feeds.set(source as CalendarSource, { events: feed.events, at: feed.at, tried: 0, failed: false }); } catch { /* se vuelve a leer */ }
    try { if (options.statePath && existsSync(options.statePath)) this.sent = JSON.parse(readFileSync(options.statePath, 'utf8')) as Record<string, string>; } catch { /* se vuelve a copiar */ }
  }

  sources(): CalendarSource[] { return (['google', 'iphone'] as const).filter((source) => this.options.configured(source)); }
  /** Conectados que ahora no responden: se enseña lo último leído y se dice. */
  stale(): CalendarSource[] { return this.sources().filter((source) => this.feeds.get(source)?.failed); }
  forget(source: CalendarSource): void { this.feeds.delete(source); if (source === 'iphone') { this.apple = null; } this.keep(); }
  private keep(): void { try { this.options.offline?.save(JSON.stringify(Object.fromEntries([...this.feeds].filter(([, feed]) => feed.at).map(([source, { events, at }]) => [source, { events, at }])))); } catch { /* sin sitio: sigue en memoria */ } }

  private async account(): Promise<{ client: AppleCalendar; found: AppleCalendars }> {
    const key = await this.options.secret('iphone'); if (!key) throw new Error('iPhone sin conectar');
    if (this.apple?.key !== key) { const client = new AppleCalendar(JSON.parse(key) as AppleAccount, this.fetchImpl, this.options.appleRoot); this.apple = { key, client, found: await client.discover() }; }
    return this.apple;
  }

  async refresh(force = false): Promise<void> {
    this.loading ??= Promise.all(this.sources().map(async (source) => {
      const old = this.feeds.get(source);
      if (!force && old && Date.now() - old.tried < FRESH_MS) return;
      const from = Date.now() - PAST_DAYS * DAY, to = Date.now() + NEXT_DAYS * DAY;
      try {
        let events: CalendarEvent[];
        if (source === 'google') {
          const texts = await Promise.all(((await this.options.secret('google')) ?? '').split(/\s+/).filter(Boolean).map((address) => readGoogleFeed(address, this.fetchImpl)));
          events = texts.flatMap((text) => readCalendar(text, 'google', from, to, this.options.zone));
        } else { const { client, found } = await this.account(); events = await client.read(found, from, to, this.options.zone); }
        this.feeds.set(source, { events, at: Date.now(), tried: Date.now(), failed: false }); this.keep();
      } catch { if (source === 'iphone') this.apple = null; this.feeds.set(source, { events: old?.events ?? [], at: old?.at ?? 0, tried: Date.now(), failed: true }); }
    })).then(() => undefined).finally(() => { this.loading = null; });
    await this.loading;
  }

  /** Citas ya leídas entre dos fechas locales, incluidas. La misma cita en Google y en el iPhone sale una vez. */
  events(first: string, last: string): CalendarEvent[] {
    const seen = new Set<string>();
    return this.sources().flatMap((source) => this.feeds.get(source)?.events ?? []).filter((item) => item.date >= first && item.date <= last)
      .sort((a, b) => a.start - b.start || Number(Boolean(a.time)) - Number(Boolean(b.time)))
      .filter((item) => { const key = `${item.date}|${item.time ?? ''}|${item.title.toLowerCase()}`; return !seen.has(key) && Boolean(seen.add(key)); });
  }

  /** Deja el calendario «JANUS» del iPhone igual que los recordatorios pendientes. Se llama tras cada cambio y cada minuto. */
  async sync(): Promise<void> {
    if (!this.options.configured('iphone')) return;
    this.syncing ??= this.copy().catch(() => { /* sin red: se reintenta en la próxima vuelta */ }).finally(() => { this.syncing = null; });
    await this.syncing;
  }
  private async copy(): Promise<void> {
    const now = Date.now(), wanted = new Map<string, { item: CalendarReminder; mark: string }>(), keep = new Set<string>();
    for (const item of this.options.reminders()) {
      const passed = !item.repeat && zonedInstant(item.date, item.time ?? '09:00', item.timeZone && knownZone(item.timeZone) ? item.timeZone : this.options.zone) <= now;
      if (passed) { keep.add(item.id); continue; } // ya sonó: queda como historial
      if (item.done) continue;
      // Lo que se repite avanza de fecha solo; el aviso del iPhone ya se repite, así que la fecha no cuenta como cambio.
      const when = item.repeat === 'daily' ? 'daily' : item.repeat === 'weekly' ? `weekly${new Date(`${item.date}T00:00:00Z`).getUTCDay()}` : item.repeat === 'monthly' ? `monthly${item.repeatDay ?? item.date.slice(8)}` : item.date;
      wanted.set(item.id, { item, mark: createHash('sha256').update([item.id, when, item.time ?? '', item.timeZone ?? '', item.text].join('\0')).digest('hex').slice(0, 24) });
    }
    const add = [...wanted].filter(([id, { mark }]) => this.sent[id] !== mark), drop = Object.keys(this.sent).filter((id) => !wanted.has(id) && !keep.has(id));
    if (!add.length && !drop.length) return;
    const { client, found } = await this.account(), janus = await client.ensureJanus(found);
    try {
      for (const [id, { item, mark }] of add) { await client.put(janus, item, this.options.zone); this.sent[id] = mark; }
      for (const id of drop) { await client.remove(janus, id); delete this.sent[id]; }
    } finally { this.save(); }
  }
  private save(): void {
    const path = this.options.statePath; if (!path) return;
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    writeFileSync(`${path}.tmp`, JSON.stringify(this.sent), { mode: 0o600 }); renameSync(`${path}.tmp`, path);
  }
}
