import { randomUUID } from 'node:crypto';
import {
  PLATFORM_NAMES, checkPost, chronological, mergeAccount, parseSocialIntent, readSocialUrl,
  type SocialAccount, type SocialIntent, type SocialPlatform, type SocialPost,
} from '../../packages/modules/social-hub/src/index.js';
import type { AuthorityPrincipal } from '../../packages/core/src/authority.js';

/**
 * Redes del Founder: sus cuentas guardadas, lo que Meta y Threads dejan leer y publicar cuando él confirma.
 * Publicar son dos pasos: primero se prepara y se enseña; después él toca «Publicar». Cada borrador se usa una sola vez.
 */
export interface SocialRuntimeOptions {
  load: () => string | null;
  save: (value: string) => void;
  today: () => string;
  /** Enlaces que ya estaban en la biblioteca de referencias. */
  library: () => ReadonlyArray<{ id: string; label: string; url: string; tags: readonly string[] }>;
  token: (service: string) => Promise<string | undefined>;
  storeToken: (service: string, token: string, expiresAt?: string) => Promise<void>;
  /** Cambia la clave de una hora de Threads por una que Janus renueva sola. */
  exchangeThreads: (token: string, secret: string) => Promise<{ accessToken: string; expiresAt: string }>;
  /** Autoridad auditada; lanza si quien lo pide no puede. */
  authorize: (operation: string, principal: AuthorityPrincipal) => string;
  graphVersion?: string | undefined;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}
export interface ChannelPost { text: string; at: string | null; url: string | null; likes: number | null; comments: number | null }
export interface Channel { id: string; platform: SocialPlatform; name: string; handle: string | null; url: string | null; followers: number | null; posts: ChannelPost[] }
interface PageKey { id: string; name: string; token: string; instagram?: { id: string; handle: string } }
interface Published { at: string; channel: string; platform: SocialPlatform; text: string; url: string | null }
interface Stored { mine: SocialAccount[]; published: Published[] }
interface Draft { id: string; post: SocialPost; at: number }
type Json = Record<string, unknown>;

const FRESH_MS = 5 * 60_000, DRAFT_MS = 60 * 60_000, THREADS = 'https://graph.threads.com/v1.0';
const BRANDS: Readonly<Record<string, string>> = { 'infinity-group': 'InfinitySeed Group', 'la-tribuna': 'La Tribuna Virtual', 'jean-personal': 'Jean' };
/** Todo se gestiona también en la herramienta oficial de Meta. */
export const META_SUITE_URL = 'https://business.facebook.com/';
const obj = (value: unknown): Json => (value && typeof value === 'object' && !Array.isArray(value) ? value as Json : {});
const list = (value: unknown): Json[] => (Array.isArray(obj(value).data) ? (obj(value).data as unknown[]).map(obj) : []);
const str = (value: unknown): string | null => (typeof value === 'string' && value ? value : typeof value === 'number' ? String(value) : null);
const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const web = (value: unknown): string | null => { const text = str(value); return text && /^https:\/\//.test(text) ? text : null; };
const total = (value: unknown) => num(obj(obj(value).summary).total_count);

/** Respuesta de Meta sin el texto original, que podría llevar la clave. */
class SocialApiError extends Error { constructor(message: string, readonly unsure = false) { super(message); } }
function refusal(service: string, status: number, body: Json): SocialApiError {
  const code = num(obj(body.error).code);
  if (code === 190 || status === 401) return new SocialApiError(`La clave de ${service} caducó. Conéctala otra vez en ☰ → Conexiones.`);
  if (code === 10 || code === 200 || status === 403) return new SocialApiError(`A la clave de ${service} le falta permiso para esto.`);
  if (code === 4 || code === 17 || code === 32 || code === 613 || status === 429) return new SocialApiError(`${service} pide esperar: demasiadas peticiones por ahora.`);
  return new SocialApiError(`${service} no lo aceptó${code === null ? '' : ` (código ${code})`}.`, status >= 500);
}

export class SocialRuntime {
  private readonly fetchImpl: typeof fetch;
  private readonly graph: string;
  private channels: Channel[] = [];
  private readonly problems = new Map<string, string>();
  private readAt = 0;
  private busy: Promise<void> | null = null;
  private draft: Draft | null = null;
  private publishing = false;

  constructor(private readonly options: SocialRuntimeOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.graph = `https://graph.facebook.com/${options.graphVersion ?? 'v26.0'}`;
  }

  private stored(): Stored {
    const raw = this.options.load(); if (!raw) return { mine: [], published: [] };
    const data = obj(JSON.parse(raw)); if (!Array.isArray(data.mine) || !Array.isArray(data.published)) throw new Error('No pude leer tus redes guardadas.');
    return data as unknown as Stored;
  }

  /** Lo que él corrige manda; lo demás sale de la biblioteca, siempre «por confirmar». */
  accounts(): SocialAccount[] {
    const mine = new Map(this.stored().mine.map((item) => [item.id, item]));
    const known = this.options.library().flatMap((seed): SocialAccount[] => {
      const own = mine.get(seed.id); if (own) { mine.delete(seed.id); return [own]; }
      const tag = (name: string) => seed.tags.find((item) => item.startsWith(`${name}:`))?.slice(name.length + 1), saved = tag('added'), brand = BRANDS[tag('account') ?? ''] ?? '';
      try {
        const link = readSocialUrl(seed.url), loose = seed.label.match(/reference (\d+)$/i);
        return [{ id: seed.id, ...link, name: loose ? `Facebook por identificar ${loose[1]}` : seed.label.replace(/^[^—]+—\s*/, ''), brand, state: 'unconfirmed', ...(saved ? { saved } : {}) }];
      } catch { return []; }
    });
    return [...known, ...mine.values()];
  }

  private async call(service: 'Meta' | 'Threads', url: string, token: string, form?: Record<string, string>): Promise<Json> {
    const target = new URL(url); if (service === 'Threads') target.searchParams.set('access_token', token);
    let response: Response;
    try {
      response = await this.fetchImpl(target, { method: form ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(20_000),
        headers: { accept: 'application/json', ...(service === 'Meta' ? { authorization: `Bearer ${token}` } : {}) }, ...(form ? { body: new URLSearchParams(form) } : {}) });
    } catch { throw new SocialApiError(`${service} no respondió.`, true); }
    const body = obj(await response.json().catch(() => ({})));
    if (!response.ok || body.error) throw refusal(service, response.status, body);
    return body;
  }

  /* ── Conexión ── */
  private async readPages(token: string): Promise<PageKey[]> {
    const pages: PageKey[] = [];
    for (const page of list(await this.call('Meta', `${this.graph}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}&limit=100`, token))) {
      const id = str(page.id), key = str(page.access_token), instagram = obj(page.instagram_business_account), igId = str(instagram.id);
      if (id && key) pages.push({ id, name: str(page.name) ?? 'Página', token: key, ...(igId ? { instagram: { id: igId, handle: str(instagram.username) ?? '' } } : {}) });
    }
    return pages;
  }
  async connectMeta(token: string): Promise<string> {
    const pages = await this.readPages(token);
    if (!pages.length) throw new Error('La clave funciona, pero no trae ninguna página. Al crearla, marca tus páginas y el permiso «pages_show_list».');
    await this.options.storeToken('meta-pages', JSON.stringify(pages)); await this.options.storeToken('meta', token);
    this.readAt = 0; const linked = pages.filter((page) => page.instagram);
    return `Facebook conectado: ${pages.map((page) => page.name).join(', ')}.${linked.length ? ` Instagram: ${linked.map((page) => `@${page.instagram!.handle}`).join(', ')}.` : ' Ninguna de esas páginas tiene un Instagram profesional enlazado.'}`;
  }
  async connectThreads(short: string, secret: string): Promise<string> {
    if (!/^[a-z0-9]{16,128}$/i.test(secret)) throw new Error('Falta la clave secreta de Threads de tu app.');
    let long: { accessToken: string; expiresAt: string };
    try { long = await this.options.exchangeThreads(short, secret); } catch { throw new Error('Threads no aceptó esas claves. Genera la clave otra vez (dura una hora) y revisa la secreta.'); }
    const token = long.accessToken;
    const me = await this.call('Threads', `${THREADS}/me?fields=id,username`, token), handle = str(me.username);
    if (!handle) throw new Error('Threads no devolvió ninguna cuenta con esa clave.');
    await this.options.storeToken('threads', token, long.expiresAt); this.readAt = 0;
    return `Threads conectado: @${handle}.`;
  }
  private async pages(): Promise<PageKey[]> { const raw = await this.options.token('meta-pages'); return raw ? JSON.parse(raw) as PageKey[] : []; }

  /* ── Lectura ── */
  private async readMeta(): Promise<Channel[]> {
    const found = await Promise.all((await this.pages()).map(async (page): Promise<Channel[]> => {
      const info = await this.call('Meta', `${this.graph}/${page.id}?fields=name,link,followers_count,instagram_business_account{id,username,followers_count}`, page.token);
      const posts = list(await this.call('Meta', `${this.graph}/${page.id}/posts?fields=message,created_time,permalink_url,comments.summary(true).limit(0),reactions.summary(total_count).limit(0)&limit=5`, page.token).catch(() => ({})));
      const out: Channel[] = [{ id: `facebook:${page.id}`, platform: 'facebook', name: str(info.name) ?? page.name, handle: null, url: web(info.link), followers: num(info.followers_count),
        posts: posts.map((post) => ({ text: str(post.message) ?? '', at: str(post.created_time), url: web(post.permalink_url), likes: total(post.reactions), comments: total(post.comments) })) }];
      const instagram = obj(info.instagram_business_account), id = str(instagram.id), handle = str(instagram.username);
      if (id) {
        const media = list(await this.call('Meta', `${this.graph}/${id}/media?fields=caption,timestamp,permalink,like_count,comments_count&limit=5`, page.token).catch(() => ({})));
        out.push({ id: `instagram:${id}`, platform: 'instagram', name: handle ? `@${handle}` : 'Instagram', handle, url: handle ? `https://www.instagram.com/${handle}/` : null, followers: num(instagram.followers_count),
          posts: media.map((post) => ({ text: str(post.caption) ?? '', at: str(post.timestamp), url: web(post.permalink), likes: num(post.like_count), comments: num(post.comments_count) })) });
      }
      return out;
    }));
    return found.flat();
  }
  private async readThreads(token: string): Promise<Channel[]> {
    const me = await this.call('Threads', `${THREADS}/me?fields=id,username`, token), id = str(me.id), handle = str(me.username); if (!id || !handle) return [];
    const [posts, insight] = await Promise.all([
      this.call('Threads', `${THREADS}/${id}/threads?fields=text,timestamp,permalink&limit=5`, token).then(list).catch(() => []),
      this.call('Threads', `${THREADS}/${id}/threads_insights?metric=followers_count`, token).then(list).catch(() => []),
    ]);
    return [{ id: `threads:${id}`, platform: 'threads', name: `@${handle}`, handle, url: `https://www.threads.com/@${handle}`, followers: num(obj(insight[0]?.total_value).value),
      posts: posts.map((post) => ({ text: str(post.text) ?? '', at: str(post.timestamp), url: web(post.permalink), likes: null, comments: null })) }];
  }
  async refresh(force = false): Promise<void> {
    if (!force && Date.now() - this.readAt < FRESH_MS) return;
    this.busy ??= (async () => {
      const [pages, threads] = [await this.options.token('meta-pages'), await this.options.token('threads')];
      const part = async (service: string, on: boolean, platforms: SocialPlatform[], read: () => Promise<Channel[]>) => {
        this.problems.delete(service); if (!on) return [];
        try { return await read(); } catch (error) { this.problems.set(service, error instanceof SocialApiError ? error.message : `No pude leer ${service}.`); return this.channels.filter((item) => platforms.includes(item.platform)); }
      };
      const [one, two] = await Promise.all([part('Meta', Boolean(pages), ['facebook', 'instagram'], () => this.readMeta()), part('Threads', Boolean(threads), ['threads'], () => this.readThreads(threads!))]);
      this.channels = [...one, ...two]; this.readAt = Date.now();
    })().finally(() => { this.busy = null; });
    await this.busy;
  }

  view(connected: { meta: boolean; threads: boolean }) {
    const accounts = this.accounts(), claimed = new Set<string>();
    // La API solo devuelve cuentas que funcionan hoy: si coincide, está abierta sin que él tenga que marcarla.
    const live = accounts.map((item) => {
      const channel = item.handle ? this.channels.find((one) => one.platform === item.platform && one.handle?.toLowerCase() === item.handle!.toLowerCase()) : undefined;
      if (!channel || item.state === 'closed') return { ...item, live: false };
      claimed.add(channel.id); return { ...item, state: 'current' as const, live: true, followers: channel.followers };
    });
    for (const channel of this.channels) if (!claimed.has(channel.id) && channel.url) live.push({ id: channel.id, platform: channel.platform, name: channel.name, url: channel.url, ...(channel.handle ? { handle: channel.handle } : {}), brand: '', state: 'current', live: true, followers: channel.followers });
    return {
      ...chronological(live), brands: [...new Set([...Object.values(BRANDS), ...accounts.map((item) => item.brand).filter(Boolean)])],
      channels: this.channels, connected, problems: [...this.problems.values()], readAt: this.readAt ? new Date(this.readAt).toISOString() : null, suiteUrl: META_SUITE_URL,
      draft: this.openDraft(), published: this.stored().published.slice(-10).reverse(),
    };
  }

  /* ── Lo que él escribe ── */
  save(input: Record<string, unknown>): SocialAccount {
    const data = this.stored(), id = typeof input.id === 'string' ? input.id : '', before = id ? this.accounts().find((item) => item.id === id) : undefined;
    if (id && !before) throw new Error('Esa cuenta viene de Meta: se actualiza sola.');
    if (!before && this.accounts().length >= 100) throw new Error('La lista de redes está llena.');
    const next = mergeAccount(before, input, before?.id ?? `mia-${randomUUID().slice(0, 8)}`, this.options.today());
    if (!before && this.accounts().some((item) => item.url === next.url)) throw new Error('Ese enlace ya está en la lista.');
    this.options.save(JSON.stringify({ ...data, mine: [...data.mine.filter((item) => item.id !== next.id), next] }));
    return next;
  }

  private openDraft(): (SocialPost & { id: string; names: string[] }) | null {
    if (!this.draft || Date.now() - this.draft.at > DRAFT_MS) return null;
    return { id: this.draft.id, ...this.draft.post, names: this.draft.post.targets.map((id) => this.label(id)) };
  }
  private label(id: string) { const item = this.channels.find((one) => one.id === id); return item ? `${PLATFORM_NAMES[item.platform]} · ${item.name}` : 'Cuenta sin conectar'; }
  prepare(input: Record<string, unknown>) { this.draft = { id: `post_${randomUUID()}`, post: checkPost(input, this.channels), at: Date.now() }; return this.openDraft()!; }
  discard(): void { this.draft = null; }

  /** Publica el borrador que él acaba de ver. Si algo falla a medias, dice en qué cuenta y no reintenta solo. */
  async publish(id: string, principal: AuthorityPrincipal): Promise<{ results: Array<{ name: string; ok: boolean; url: string | null; error?: string }>; message: string }> {
    const draft = this.draft; if (!draft || draft.id !== id || !this.openDraft()) throw new Error('Esa publicación ya no está preparada. Prepárala otra vez.');
    if (this.publishing) throw new Error('Ya se está publicando.');
    const names = new Map(draft.post.targets.map((target) => [target, this.label(target)]));
    this.options.authorize(`Publicar en ${[...names.values()].join(', ')}`, principal);
    this.publishing = true; this.draft = null;
    try {
      const pages = await this.pages(), threads = await this.options.token('threads'), results: Array<{ name: string; ok: boolean; url: string | null; error?: string }> = [];
      for (const target of draft.post.targets) {
        const channel = this.channels.find((item) => item.id === target)!, name = names.get(target)!;
        try {
          const url = await this.send(channel, draft.post, pages, threads); results.push({ name, ok: true, url });
          const data = this.stored(); this.options.save(JSON.stringify({ ...data, published: [...data.published, { at: new Date().toISOString(), channel: name, platform: channel.platform, text: draft.post.text.slice(0, 300), url }].slice(-50) }));
        } catch (error) {
          const known = error instanceof SocialApiError;
          results.push({ name, ok: false, url: null, error: `${known ? error.message : 'No se pudo publicar.'}${known && !error.unsure ? '' : ' Mira la cuenta antes de repetirlo: puede haberse publicado.'}` });
        }
      }
      this.readAt = 0;
      return { results, message: results.map((item) => (item.ok ? `Publicado en ${item.name}.` : `${item.name}: ${item.error}`)).join(' ') };
    } finally { this.publishing = false; }
  }
  private async send(channel: Channel, post: SocialPost, pages: PageKey[], threads: string | undefined): Promise<string | null> {
    const [, id] = channel.id.split(':') as [string, string], full = post.link ? `${post.text}\n${post.link}` : post.text;
    if (channel.platform === 'threads') {
      if (!threads) throw new SocialApiError('Threads no está conectado.');
      const made = str((await this.call('Threads', `${THREADS}/${id}/threads`, threads, post.image ? { media_type: 'IMAGE', image_url: post.image, text: full } : { media_type: 'TEXT', text: full })).id);
      if (!made) throw new SocialApiError('Threads no preparó la publicación.');
      if (post.image) await this.ready('Threads', `${THREADS}/${made}?fields=status`, 'status', threads);
      const done = str((await this.call('Threads', `${THREADS}/${id}/threads_publish`, threads, { creation_id: made })).id);
      return done ? web((await this.call('Threads', `${THREADS}/${done}?fields=permalink`, threads).catch(() => ({} as Json))).permalink) : null;
    }
    const page = pages.find((item) => (channel.platform === 'facebook' ? item.id === id : item.instagram?.id === id)); if (!page) throw new SocialApiError('Esa cuenta ya no está conectada.');
    if (channel.platform === 'facebook') {
      const made = post.image ? await this.call('Meta', `${this.graph}/${id}/photos`, page.token, { url: post.image, caption: full }) : await this.call('Meta', `${this.graph}/${id}/feed`, page.token, { message: post.text, ...(post.link ? { link: post.link } : {}) });
      const done = str(made.post_id) ?? str(made.id);
      return done ? web((await this.call('Meta', `${this.graph}/${done}?fields=permalink_url`, page.token).catch(() => ({} as Json))).permalink_url) : null;
    }
    const made = str((await this.call('Meta', `${this.graph}/${id}/media`, page.token, { image_url: post.image!, caption: full })).id);
    if (!made) throw new SocialApiError('Instagram no preparó la publicación.');
    await this.ready('Meta', `${this.graph}/${made}?fields=status_code`, 'status_code', page.token);
    const done = str((await this.call('Meta', `${this.graph}/${id}/media_publish`, page.token, { creation_id: made })).id);
    return done ? web((await this.call('Meta', `${this.graph}/${done}?fields=permalink`, page.token).catch(() => ({} as Json))).permalink) : null;
  }
  /** La foto tarda en prepararse: se pregunta hasta un minuto. Aún no hay nada publicado. */
  private async ready(service: 'Meta' | 'Threads', url: string, field: string, token: string): Promise<void> {
    const sleep = this.options.sleep ?? ((ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); }));
    for (let turn = 0; turn < 12; turn += 1) {
      const state = str((await this.call(service, url, token))[field]);
      if (state === 'FINISHED') return;
      if (state === 'ERROR' || state === 'EXPIRED') throw new SocialApiError('No aceptó la foto. Tiene que ser un JPG público.');
      await sleep(5_000);
    }
    throw new SocialApiError('La foto tarda demasiado en prepararse. No se publicó nada ahí.');
  }

  /* ── Voz y chat ── */
  intent(command: string): SocialIntent | null { return parseSocialIntent(command); }
  answer(intent: SocialIntent): string {
    if (intent.type === 'draft') {
      const targets = this.channels.filter((item) => (intent.platform ? item.platform === intent.platform : item.platform !== 'instagram')).map((item) => item.id);
      if (!targets.length) return `Para publicar ahí falta conectar ${intent.platform ? PLATFORM_NAMES[intent.platform] : 'tus redes'} en ☰ → Conexiones.`;
      const draft = this.prepare({ targets, text: intent.text });
      return `Preparado para ${draft.names.join(' y ')}: «${draft.text}». No he publicado nada: revísalo en Redes y toca «Publicar».`;
    }
    const seen = this.channels.filter((item) => !intent.platform || item.platform === intent.platform);
    if (seen.length) return seen.map((item) => `${PLATFORM_NAMES[item.platform]} · ${item.name}: ${item.followers === null ? 'seguidores no disponibles' : `${item.followers} seguidores`}${item.posts[0]?.at ? `, última publicación el ${item.posts[0].at.slice(8, 10)}/${item.posts[0].at.slice(5, 7)}` : ''}.`).join('\n');
    const open = chronological(this.accounts()).open.filter((item) => !intent.platform || item.platform === intent.platform);
    return `${open.length ? `Tengo guardadas: ${open.map((item) => `${PLATFORM_NAMES[item.platform]} · ${item.name}`).join(', ')}.` : 'No tengo ninguna cuenta guardada ahí.'} Para ver seguidores y publicaciones falta conectarlas en ☰ → Conexiones.`;
  }
}
