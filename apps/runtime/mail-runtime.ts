import { createHash } from 'node:crypto';
import { promises as dns } from 'node:dns';
import PostalMime from 'postal-mime';
import { ImapRefused, imapDate, imapQuote, withMailbox, type ImapAccount, type ImapBox, type ImapConnect } from '../../packages/adapters/src/imap-reader.js';
import type { MailMessage } from '../../packages/core/src/priority-case.js';
import {
  FOLLOW_UP_DAYS, MAIL_PROVIDERS, followUp, htmlToText, isPriority, mailAddress, mailDomain, parseMailIntent, priorityRule, providerOfDomain, providerOfExchanges, tidyText, unifiedInbox,
  type MailIntent, type MailItem, type MailProviderId, type PriorityItem, type PriorityRule,
} from '../../packages/modules/mail-hub/src/index.js';

/**
 * Los buzones del dueño, solo para leer. Las claves viven en la bóveda; los correos, en memoria. En disco solo quedan, cifradas,
 * la lista prioritaria y las huellas de lo atendido. Aquí no existe ninguna orden que envíe, responda, borre o marque nada.
 */
export interface MailRuntimeOptions {
  load: () => string | null;
  save: (value: string) => void;
  /** Lo guardado en la bóveda: JSON con los buzones y sus claves. */
  secret: () => Promise<string | undefined>;
  storeSecret: (value: string) => Promise<void>;
  /** Buzones que el dueño ya tiene apuntados en su biblioteca local. */
  known: () => ReadonlyArray<{ address: string; label: string }>;
  /** Aviso al teléfono, sin remitente ni asunto. */
  notify: (title: string, body: string, tag: string) => Promise<unknown>;
  /** Copia cifrada de lo último leído, para verlo sin Internet. Sin llave de cifrado no se guarda nada. */
  offline?: { load: () => string | null; save: (value: string) => void };
  connect?: ImapConnect;
  exchanges?: (domain: string) => Promise<string[]>;
  now?: () => number;
}
interface Box extends ImapAccount { id: string; address: string; provider: MailProviderId }
interface Saved { rules: PriorityRule[]; done: Record<string, string>; notified: Record<string, string>; reminded: Record<string, string>; primed: string[]; /** Avisos que no salieron (sin red): se repiten hasta entregarse. */ owed?: Partial<Record<'new' | 'late', string[]>> }
interface Feed { items: MailItem[]; /** Sin leer de verdad en los últimos 30 días, aunque no quepan todos en la lista. */ unread: number; tried: number; readAt: string | null; problem: string | null }
/** Lo que se puede leer sin Internet: la lista y el texto de lo prioritario y lo más reciente. Los archivos adjuntos, no. */
interface Kept { feeds: Record<string, Omit<Feed, 'tried' | 'problem'>>; texts: Record<string, Omit<Opened, 'files'> & { files: Array<{ name: string; type: string; size: number }> }> }
interface OpenedFile { name: string; type: string; bytes: Uint8Array }
interface Opened { id: string; key: string; subject: string; from: MailItem['from']; to: string; at: string; text: string; files: OpenedFile[]; web: string | null }
export interface MailView {
  accounts: Array<{ id: string; address: string; provider: string; unread: number; problem: string | null; readAt: string | null }>;
  missing: Array<{ address: string; label: string }>;
  priority: PriorityItem[]; inbox: Array<MailItem & { priority: boolean }>; rules: PriorityRule[]; followUpDays: number;
}

const DAY = 86_400_000, FRESH_MS = 2 * 60_000, RECENT_DAYS = 30, RECENT_MAX = 150, PRIORITY_DAYS = 90, PRIORITY_MAX = 25, OPEN_MAX = 30 * 1024 * 1024, KEEP_MS = 180 * DAY, TEXTS = 40, TEXT_MAX = 1024 * 1024;
const NO_NET = 'Sin Internet: esto es lo último que leí.';
const hash = (value: string) => createHash('sha256').update(value).digest('hex').slice(0, 24);
const accountId = (address: string) => `mail_${hash(address).slice(0, 12)}`;

/** Primero el sistema; si el aparato no resuelve MX (pasa en Android), por HTTPS. Solo se consulta el dominio. */
async function lookupExchanges(domain: string): Promise<string[]> {
  try { return (await dns.resolveMx(domain)).sort((a, b) => a.priority - b.priority).map((item) => item.exchange); } catch { /* por HTTPS */ }
  const response = await fetch(`https://dns.google/resolve?type=MX&name=${encodeURIComponent(domain)}`, { redirect: 'error', signal: AbortSignal.timeout(10_000) });
  return ((await response.json()) as { Answer?: Array<{ type: number; data: string }> }).Answer?.filter((item) => item.type === 15).map((item) => item.data.split(/\s+/).pop()!) ?? [];
}

export class MailRuntime {
  private readonly feeds = new Map<string, Feed>();
  private readonly opened = new Map<string, Opened>();
  private readonly now: () => number;
  private boxesNow: Box[] = [];
  private kept: Kept | null = null;
  private fetching: Promise<void> | null = null;
  private reading: Promise<void> | null = null;
  constructor(private readonly options: MailRuntimeOptions) { this.now = options.now ?? Date.now; }

  private state(): Saved {
    const empty: Saved = { rules: [], done: {}, notified: {}, reminded: {}, primed: [] }, raw = this.options.load(); if (!raw) return empty;
    return { ...empty, ...(JSON.parse(raw) as Partial<Saved>) };
  }
  private write(change: (state: Saved) => void): void {
    const state = this.state(); change(state);
    const recent = (map: Record<string, string>) => Object.fromEntries(Object.entries(map).filter(([, at]) => this.now() - Date.parse(at) < KEEP_MS));
    this.options.save(JSON.stringify({ ...state, done: recent(state.done), notified: recent(state.notified), reminded: recent(state.reminded) }));
  }
  private async boxes(): Promise<Box[]> {
    const raw = await this.options.secret(); this.boxesNow = raw ? JSON.parse(raw) as Box[] : [];
    // Tras un reinicio sin red, lo último leído vuelve a la pantalla en vez de una bandeja vacía.
    for (const box of this.boxesNow) { const old = this.keptNow().feeds[box.id]; if (old && !this.feeds.has(box.id)) this.feeds.set(box.id, { ...old, tried: 0, problem: null }); }
    return this.boxesNow;
  }
  private keptNow(): Kept {
    if (!this.kept) { this.kept = { feeds: {}, texts: {} }; try { const raw = this.options.offline?.load(); if (raw) this.kept = { ...this.kept, ...(JSON.parse(raw) as Partial<Kept>) }; } catch { /* copia ilegible: se vuelve a leer del buzón */ } }
    return this.kept;
  }
  private keep(): void {
    if (!this.options.offline) return; const kept = this.keptNow(), live = this.wanted();
    kept.feeds = Object.fromEntries([...this.feeds].filter(([, feed]) => feed.readAt).map(([id, { items, unread, readAt }]) => [id, { items, unread, readAt }]));
    kept.texts = Object.fromEntries(Object.entries(kept.texts).filter(([id]) => live.includes(id)));
    try { this.options.offline.save(JSON.stringify(kept)); } catch { /* sin sitio: se sigue viendo con red */ }
  }
  /** Lo que merece estar a mano sin red: lo prioritario abierto y lo más reciente. */
  private wanted(): string[] { return [...new Set([...this.priority().filter((item) => item.state !== 'done'), ...this.all()].map((item) => item.id))].slice(0, TEXTS); }
  /** Trae en segundo plano los textos que falten, sin adjuntos y sin marcar nada como leído. */
  private async fetchTexts(): Promise<void> {
    if (!this.options.offline) return;
    this.fetching ??= (async () => {
      const kept = this.keptNow(), ids = this.wanted().filter((id) => !kept.texts[id]); let added = 0;
      for (const box of this.boxesNow) {
        const mine = ids.filter((id) => id.startsWith(`${box.id}.`)); if (!mine.length || this.feeds.get(box.id)?.problem) continue;
        try {
          await withMailbox(box, async (session) => {
            for (const id of mine) {
              const [, validity, uid] = id.split('.'); if (session.validity !== Number(validity)) return;
              const [row] = await session.headers([Number(uid)]); if (!row || row.size > TEXT_MAX) continue;
              const raw = await session.raw(Number(uid)); if (!raw) continue;
              const mail = await this.parse(id, raw, box); kept.texts[id] = { ...mail, files: mail.files.map(({ name, type, bytes }) => ({ name, type, size: bytes.byteLength })) }; added++;
            }
          }, this.options.connect);
        } catch { /* se cortó la red: lo que falte, en la próxima vuelta */ }
      }
      if (added) this.keep();
    })().finally(() => { this.fetching = null; });
    await this.fetching;
  }

  // ── Conectar y quitar buzones ──
  async connect(account: string, key: string, host: string): Promise<string> {
    const address = mailAddress(account); if (!address) throw new Error('Escribe el correo completo.');
    const domain = mailDomain(address), manual = host.trim().toLowerCase();
    if (manual && !/^(?:[a-z0-9-]{1,63}\.)+[a-z]{2,24}$/.test(manual)) throw new Error('Ese servidor no es válido. Ejemplo: imap.midominio.com.');
    let provider: MailProviderId = providerOfDomain(domain) ?? 'other';
    if (provider === 'other' && !manual) {
      const found = providerOfExchanges(await (this.options.exchanges ?? lookupExchanges)(domain).catch(() => { throw new Error('No hubo respuesta por Internet. Inténtalo de nuevo.'); }));
      if (found === 'microsoft') throw new Error('Los correos de Microsoft todavía no los puedo leer: exigen otra forma de permiso.');
      if (!found) throw new Error('No reconozco quién lleva ese correo. Escribe también su servidor IMAP.');
      provider = found;
    }
    const info = MAIL_PROVIDERS[provider], server = manual ? { host: manual, port: 993 } : info.server!;
    const password = info.appPassword && !manual ? key.replace(/[\s-]/g, '').toLowerCase() : key.trim();
    if (info.appPassword && !manual && !/^[a-z]{16}$/.test(password)) throw new Error(`Esa no es una contraseña de app de ${info.name}: son 16 letras. No uses tu contraseña de siempre.`);
    if (!/^[\x21-\x7e][\x20-\x7e]{3,199}$/.test(password)) throw new Error('La clave pegada no tiene el formato correcto.');
    // iCloud pide el nombre sin dominio en unas cuentas y la dirección entera en otras (lo dice Apple): se prueban las dos.
    const secret = provider === 'icloud' ? password.match(/.{4}/g)!.join('-') : password, users = provider === 'icloud' ? [address.slice(0, address.indexOf('@')), address] : [address];
    let box: Box | null = null;
    for (const user of users) {
      const candidate: Box = { id: accountId(address), address, provider, ...server, user, password: secret };
      try { await withMailbox(candidate, async () => undefined, this.options.connect); box = candidate; break; } catch (error) {
        if (!(error instanceof ImapRefused)) throw new Error('No pude llegar al servidor de correo. Inténtalo de nuevo.');
      }
    }
    if (!box) throw new Error(`${info.name === 'Correo' ? 'El servidor' : info.name} no aceptó la clave para ese correo.${provider === 'google' ? ' Comprueba que la creaste dentro de esa misma cuenta.' : ''}`);
    await this.options.storeSecret(JSON.stringify([...(await this.boxes()).filter((item) => item.id !== box.id), box]));
    this.feeds.delete(box.id); await this.refresh(true);
    return `${address} conectado. Solo lectura: Janus no puede enviar ni borrar.`;
  }
  async disconnect(id: string): Promise<void> {
    const boxes = await this.boxes(); if (!boxes.some((box) => box.id === id)) throw new Error('Ese buzón no está conectado.');
    await this.options.storeSecret(JSON.stringify(boxes.filter((box) => box.id !== id))); await this.boxes(); this.feeds.delete(id); this.opened.clear();
    const kept = this.keptNow(); delete kept.feeds[id]; for (const key of Object.keys(kept.texts)) if (key.startsWith(`${id}.`)) delete kept.texts[key]; this.keep();
    this.write((state) => { state.primed = state.primed.filter((item) => item !== id); });
  }

  // ── Leer ──
  async refresh(force = false): Promise<void> {
    if (force && this.reading) await this.reading;
    this.reading ??= (async () => {
      const boxes = await this.boxes(), rules = this.state().rules;
      for (const id of this.feeds.keys()) if (!boxes.some((box) => box.id === id)) this.feeds.delete(id);
      await Promise.all(boxes.map(async (box) => {
        const old = this.feeds.get(box.id); if (!force && old && this.now() - old.tried < FRESH_MS) return;
        try { this.feeds.set(box.id, { ...await withMailbox(box, (session) => this.list(session, box, rules), this.options.connect), tried: this.now(), readAt: new Date(this.now()).toISOString(), problem: null }); }
        catch (error) { this.feeds.set(box.id, { items: old?.items ?? [], unread: old?.unread ?? 0, readAt: old?.readAt ?? null, tried: this.now(), problem: error instanceof ImapRefused ? 'La clave ya no vale: vuelve a conectarlo.' : NO_NET }); }
      }));
      this.keep();
    })().finally(() => { this.reading = null; });
    await this.reading;
  }
  /** Para la pantalla: si ya hay algo leído no hace esperar a un buzón que no contesta; lo nuevo entra en la siguiente vuelta. */
  async ready(force = false): Promise<void> {
    await this.boxes(); const wait = this.boxesNow.every((box) => this.feeds.get(box.id)?.readAt) ? (force ? 8_000 : 1_500) : 20_000;
    await Promise.race([this.refresh(force), new Promise<void>((resolve) => { setTimeout(resolve, wait).unref(); })]);
  }
  private async list(session: ImapBox, box: Box, rules: readonly PriorityRule[]): Promise<{ items: MailItem[]; unread: number }> {
    const recent = `SINCE ${imapDate(this.now() - RECENT_DAYS * DAY)}`, uids = new Set((await session.search(recent)).slice(-RECENT_MAX)), unread = (await session.search(`UNSEEN ${recent}`)).length, since = `SINCE ${imapDate(this.now() - PRIORITY_DAYS * DAY)}`;
    for (const rule of rules) {
      if (/[^\x20-\x7e]/.test(rule.value)) continue; // el buzón no busca símbolos como «€»: se mira solo en lo reciente
      const value = imapQuote(rule.kind === 'domain' ? `@${rule.value}` : rule.value);
      for (const uid of (await session.search(rule.kind === 'words' ? `${since} OR FROM ${value} SUBJECT ${value}` : `${since} FROM ${value}`)).slice(-PRIORITY_MAX)) uids.add(uid);
    }
    const items = await Promise.all((await session.headers([...uids])).map(async (row): Promise<MailItem> => {
      const mail = await PostalMime.parse(row.header), address = (mail.from?.address ?? '').toLowerCase();
      return { id: `${box.id}.${session.validity}.${row.uid}`, key: hash(mail.messageId ?? `${box.id}|${row.at}|${mail.subject ?? ''}`), account: box.id, from: { name: tidyText(mail.from?.name || address, 120), address },
        subject: tidyText(mail.subject ?? '', 300).replace(/\s+/g, ' '), at: row.at, unread: !row.flags.includes('\\seen'), answered: row.flags.includes('\\answered'), attachments: row.attachments };
    }));
    return { items, unread };
  }
  private all(): MailItem[] { return unifiedInbox([...this.feeds.values()].flatMap((feed) => feed.items)); }
  private priority(state = this.state()): PriorityItem[] { return followUp(this.all(), state.rules, state.done, this.boxesNow.map((box) => box.address), this.now()); }

  private since(): string { return new Date(this.now() - RECENT_DAYS * DAY).toISOString(); }

  view(): MailView {
    const state = this.state(), since = this.since();
    return {
      accounts: this.boxesNow.map((box) => { const feed = this.feeds.get(box.id); return { id: box.id, address: box.address, provider: MAIL_PROVIDERS[box.provider].name, unread: feed?.unread ?? 0, problem: feed?.problem ?? null, readAt: feed?.readAt ?? null }; }),
      missing: this.options.known().filter((item) => !this.boxesNow.some((box) => box.address === item.address.toLowerCase())).map(({ address, label }) => ({ address, label })),
      priority: this.priority(state).filter((item, index) => item.state !== 'done' || index < 40), inbox: this.all().filter((item) => item.at >= since).slice(0, 120).map((item) => ({ ...item, priority: isPriority(item, state.rules) })),
      rules: state.rules, followUpDays: FOLLOW_UP_DAYS,
    };
  }
  /** Correos recientes de tiendas con una oferta en el asunto: ya están en el buzón, no cuestan nada. */
  offers(): Array<{ id: string; from: string; subject: string; at: string }> {
    const since = this.since(), sign = /\d\s*%|korting|aanbieding|\bsale\b|\bdeals?\b|oferta|descuento|rebaja|promo|bonus|uitverkoop|black friday|\bgratis\b/i;
    return this.all().filter((item) => item.at >= since && sign.test(item.subject)).slice(0, 12).map((item) => ({ id: item.id, from: item.from.name, subject: item.subject, at: item.at }));
  }
  /** Para la portada: los números y los dos prioritarios que más urgen. */
  summary(): { accounts: number; unread: number; priority: number; stale: number; next: Array<{ from: string; subject: string; state: string; days: number }> } | null {
    if (!this.boxesNow.length) return null; const view = this.view();
    return { accounts: view.accounts.length, unread: view.accounts.reduce((sum, item) => sum + item.unread, 0), priority: view.priority.filter((item) => item.state !== 'done').length, stale: view.accounts.filter((item) => item.problem).length,
      next: view.priority.filter((item) => item.state !== 'done').sort((a, b) => b.days - a.days).slice(0, 2).map((item) => ({ from: item.from.name.slice(0, 40), subject: item.subject.slice(0, 80), state: item.state, days: item.days })) };
  }

  private async within<T>(id: string, job: (session: ImapBox, uid: number, box: Box) => Promise<T>): Promise<T> {
    const [, account, validity, uid] = id.match(/^(mail_[0-9a-f]{12})\.(\d+)\.(\d+)$/) ?? [], box = (await this.boxes()).find((item) => item.id === account); if (!box) throw new Error('Ese correo ya no está disponible.');
    return await withMailbox(box, async (session) => { if (session.validity !== Number(validity)) throw new Error('El buzón ha cambiado. Actualiza la lista.'); return await job(session, Number(uid), box); }, this.options.connect);
  }
  private async parse(id: string, raw: Uint8Array | string, box: Box): Promise<Opened> {
    const parsed = await PostalMime.parse(raw), from = { name: tidyText(parsed.from?.name || parsed.from?.address || '', 120), address: (parsed.from?.address ?? '').toLowerCase() };
    const listed = this.all().find((item) => item.id === id);
    return { id, key: listed?.key ?? hash(parsed.messageId ?? id), subject: tidyText(parsed.subject ?? '', 300), from, to: tidyText((parsed.to ?? []).map((item) => item.address ?? item.name).join(', '), 400), at: listed?.at ?? parsed.date ?? '',
      text: tidyText(parsed.text?.trim() ? parsed.text : htmlToText(parsed.html ?? '')),
      files: parsed.attachments.filter((item) => !(item.related && item.disposition !== 'attachment')).map((item, index) => ({ name: tidyText(item.filename ?? `archivo-${index + 1}`, 120).replace(/[\\/\n]/g, '_') || `archivo-${index + 1}`, type: item.mimeType, bytes: typeof item.content === 'string' ? Buffer.from(item.content) : new Uint8Array(item.content as ArrayBuffer) })),
      web: box.provider === 'google' && parsed.messageId ? `https://mail.google.com/mail/?authuser=${encodeURIComponent(box.address)}#search/rfc822msgid:${encodeURIComponent(parsed.messageId.replace(/[<>]/g, ''))}` : box.provider === 'icloud' ? 'https://www.icloud.com/mail/' : null };
  }
  /** Lo guardado se abre al momento, con red o sin ella; lo demás se baja del buzón. */
  async open(id: string): Promise<Omit<Opened, 'files'> & { files: Array<{ name: string; type: string; size: number }> }> {
    await this.boxes();
    const kept = this.opened.has(id) ? null : this.keptNow().texts[id]; if (kept && this.boxesNow.some((box) => id.startsWith(`${box.id}.`))) return kept;
    const mail = this.opened.get(id) ?? await this.download(id);
    return { ...mail, files: mail.files.map(({ name, type, bytes }) => ({ name, type, size: bytes.byteLength })) };
  }
  private async download(id: string): Promise<Opened> {
    const { raw, box } = await this.within(id, async (session, uid, owner) => {
      const [row] = await session.headers([uid]); if (!row) throw new Error('Ese correo ya no está en el buzón.');
      if (row.size > OPEN_MAX) throw new Error('Ese correo es demasiado grande para abrirlo aquí. Ábrelo en tu correo.');
      return { raw: await session.raw(uid), box: owner };
    }).catch((error: unknown) => { throw (error as NodeJS.ErrnoException | null)?.code ? new Error('Sin Internet: ese correo o archivo no lo tenía guardado. Ábrelo cuando vuelva la conexión.') : error; });
    if (!raw) throw new Error('Ese correo ya no está en el buzón.');
    const mail = await this.parse(id, raw, box);
    this.opened.set(id, mail); while (this.opened.size > 4) this.opened.delete(this.opened.keys().next().value!);
    return mail;
  }
  async file(id: string, index: number): Promise<OpenedFile> {
    const found = (this.opened.get(id) ?? await this.download(id)).files[index]; if (!found) throw new Error('Ese archivo no está en el correo.'); return found;
  }

  // ── Lista prioritaria y seguimiento ──
  async addRule(value: unknown): Promise<PriorityRule> {
    const rule = priorityRule(value);
    this.write((state) => { if (state.rules.length >= 60) throw new Error('La lista está llena. Quita alguno antes.'); if (!state.rules.some((item) => item.id === rule.id)) state.rules.push(rule); });
    await this.refresh(true);
    // Lo que ya estaba en el buzón no es una novedad: no se avisa de ello.
    this.write((state) => { const at = new Date(this.now()).toISOString(); for (const item of this.priority(state)) state.notified[item.key] ??= at; });
    return rule;
  }
  removeRule(id: string): void { this.write((state) => { state.rules = state.rules.filter((item) => item.id !== id); }); }
  mark(key: string, done: boolean): void {
    if (!this.all().some((item) => item.key === key)) throw new Error('Ese correo ya no está en la lista.');
    this.write((state) => { if (done) state.done[key] = new Date(this.now()).toISOString(); else delete state.done[key]; });
  }
  /** Repaso periódico: avisa de lo prioritario nuevo y, cada dos días, de lo que sigue sin respuesta hasta que se atiende. */
  async sweep(): Promise<void> {
    if (!(await this.boxes()).length) return; await this.refresh(); void this.fetchTexts();
    const state = this.state(), at = new Date(this.now()).toISOString(), ready = this.boxesNow.filter((box) => this.feeds.get(box.id)?.readAt).map((box) => box.id), open = this.priority(state).filter((item) => item.state !== 'done');
    const again = (key: string) => { const last = Date.parse(state.reminded[key] ?? ''); return !(this.now() - last < FOLLOW_UP_DAYS * DAY); };
    const fresh = open.filter((item) => !state.notified[item.key]), news = fresh.filter((item) => item.state === 'new' && state.primed.includes(item.account)), late = open.filter((item) => item.days >= FOLLOW_UP_DAYS && state.notified[item.key] && again(item.key));
    // Un correo ya atendido no se avisa aunque su aviso estuviera pendiente de salir.
    const still = (keys: string[] = []) => keys.filter((key) => open.some((item) => item.key === key)), owed = { new: [...new Set([...still(state.owed?.new), ...news.map((item) => item.key)])], late: [...new Set([...still(state.owed?.late), ...late.map((item) => item.key)])] };
    // Se apunta antes de avisar, como pendiente: así ni se repite cada cinco minutos ni se pierde si no hay red.
    if (fresh.length || late.length || ready.some((id) => !state.primed.includes(id)) || state.owed?.new?.length || state.owed?.late?.length) this.write((next) => { for (const item of fresh) next.notified[item.key] = at; for (const item of late) next.reminded[item.key] = at; next.primed = [...new Set([...next.primed, ...ready])]; next.owed = owed; });
    const tell = async (kind: 'new' | 'late', title: string, one: string, many: string) => {
      const keys = owed[kind]; if (!keys.length) return;
      const sent = await this.options.notify(title, keys.length === 1 ? one : many, `${kind === 'new' ? 'mail' : 'mail-late'}:${keys[0]!}`).catch(() => false);
      if (sent !== false) this.write((next) => { next.owed = { ...next.owed, [kind]: (next.owed?.[kind] ?? []).filter((key) => !keys.includes(key)) }; });
    };
    await tell('new', 'JANUS · correo prioritario', 'Ha llegado un correo prioritario. Ábrelo en tu dashboard.', `Han llegado ${owed.new.length} correos prioritarios. Ábrelos en tu dashboard.`);
    await tell('late', 'JANUS · correo sin responder', 'Un correo prioritario sigue sin respuesta.', `${owed.late.length} correos prioritarios siguen sin respuesta.`);
  }

  // ── Voz y texto ──
  intent(command: string): MailIntent | null { return parseMailIntent(command); }
  async answer(intent: MailIntent): Promise<string> {
    if (!(await this.boxes()).length) return 'Todavía no tengo ningún buzón conectado. Se conecta en ☰ → Conexiones → «Correo».';
    if (intent.type === 'prioritize') { const rule = await this.addRule(intent.value); return `Hecho: los correos de «${rule.value}» son prioritarios. Te avisaré cuando llegue uno nuevo.`; }
    await Promise.race([this.refresh(), new Promise<void>((resolve) => { setTimeout(resolve, 8_000).unref(); })]);
    const view = this.view(), broken = view.accounts.filter((item) => item.problem), tail = broken.length ? `\nSin leer ahora: ${broken.map((item) => item.address).join(', ')}.` : '';
    const line = (item: MailItem, note = '') => `• ${item.from.name}: ${item.subject || 'sin asunto'}${note}`;
    if (intent.scope === 'priority') {
      const open = view.priority.filter((item) => item.state !== 'done');
      if (!view.rules.length) return `Tu lista prioritaria está vacía. Dime, por ejemplo: «avísame de los correos de ana@empresa.com».${tail}`;
      return (open.length ? `${open.length === 1 ? 'Un correo prioritario' : `${open.length} correos prioritarios`} por atender:\n${open.slice(0, 8).map((item) => line(item, item.state === 'new' ? ' (nuevo)' : item.days ? ` (sin responder desde hace ${item.days} ${item.days === 1 ? 'día' : 'días'})` : ' (sin responder)')).join('\n')}` : 'No tienes correos prioritarios por atender.') + tail;
    }
    // Los que no caben en la lista también cuentan.
    const since = this.since(), hidden = [...this.feeds.values()].reduce((sum, feed) => sum + Math.max(0, feed.unread - feed.items.filter((item) => item.unread && item.at >= since).length), 0);
    const unread = this.all().filter((item) => item.unread && item.at >= since).map((item) => ({ ...item, priority: isPriority(item, view.rules) })), total = unread.length + hidden, first = [...unread.filter((item) => item.priority), ...unread.filter((item) => !item.priority)];
    return (total ? `${total === 1 ? 'Un correo sin leer' : `${total} correos sin leer`} de los últimos ${RECENT_DAYS} días:\n${first.slice(0, 8).map((item) => line(item, item.priority ? ' (prioritario)' : '')).join('\n')}${total > 8 ? `\n…y ${total - 8} más.` : ''}` : 'No tienes correos sin leer.') + tail;
  }

  // ── Casos prioritarios: el mismo buzón, sin otra autorización ──
  has(address: string): boolean { return this.boxesNow.some((box) => box.address === address.toLowerCase()); }
  /** Mensajes de esos dominios desde esa fecha que el caso todavía no ha visto. */
  async forCase(address: string, domains: readonly string[], since: string, seen: readonly string[]): Promise<MailMessage[]> {
    const box = (await this.boxes()).find((item) => item.address === address.toLowerCase()); if (!box) throw new Error('not authenticated');
    return await withMailbox(box, async (session) => {
      const uids = new Set<number>(); for (const domain of domains) for (const uid of await session.search(`SINCE ${imapDate(Date.parse(since))} FROM ${imapQuote(`@${domain}`)}`)) uids.add(uid);
      const out: MailMessage[] = [];
      for (const row of await session.headers([...uids].sort((a, b) => a - b).slice(-25))) {
        const head = await PostalMime.parse(row.header), id = row.messageId ?? hash(head.messageId ?? String(row.uid)); if (seen.includes(id)) continue;
        const start = await session.raw(row.uid, 60_000), body = start ? await PostalMime.parse(start) : null;
        out.push({ id, threadId: row.threadId ?? '', from: head.from ? `${head.from.name} <${head.from.address ?? ''}>` : '', subject: head.subject ?? '', date: row.at, snippet: tidyText(body?.text?.trim() ? body.text : htmlToText(body?.html ?? ''), 400) });
      }
      return out;
    }, this.options.connect);
  }
}
