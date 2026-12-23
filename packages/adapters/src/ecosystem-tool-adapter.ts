import type { ToolAdapter, ToolProgress, ToolRequest, ToolResult } from '../../gateways/src/contracts.js';
import type { EcosystemProduct } from '../../core/src/ecosystem.js';
import { checkChangeText } from '../../core/src/ecosystem.js';
import { isRecord, requestJson, type JsonHttpResult } from './http-json.js';

/**
 * Lee y cambia los productos del ecosistema en su sitio de siempre: el mismo repositorio y la misma web, nunca una copia.
 *
 * Cambio de un texto (`text.publish`):
 *  1. busca la frase en el código del producto (rama que está en producción) y en la web publicada;
 *  2. Hostinger: sube solo los archivos que cambian, limpia la caché y vuelve a leerlos por Internet; si algo no coincide, repone los de antes;
 *     Vercel: publica la rama y espera a que termine;
 *  3. guarda el mismo cambio en el repositorio, para que la siguiente publicación no lo deshaga.
 * Sin GitHub conectado no cambia nada: la web y su código nunca quedan distintos.
 */
export interface EcosystemToolAdapterOptions {
  products: readonly EcosystemProduct[];
  tokenProvider: (service: 'github' | 'hostinger' | 'vercel') => Promise<string | undefined>;
  fetchImpl?: typeof fetch;
  githubApi?: string;
  hostingerApi?: string;
  vercelApi?: string;
  /** Pausa entre lecturas de comprobación; las pruebas la ponen a 0. */
  waitMs?: number;
}

export interface SiteCheck { productId: string; up: boolean; status: number; ms: number; title: string; checkedAt: string }
interface TextFile { path: string; content: string }
interface LiveFile extends TextFile { url: string; cached: boolean }
export interface PreparedChange { product: EcosystemProduct; from: string; to: string; code: TextFile[]; codeCount: number; live: LiveFile[]; pages: number; head: string; tree: string; shared: boolean }

const TEXT_FILE = /\.(?:tsx?|jsx?|mjs|html|json)$/;
const NOT_CONTENT = /^(?:docs|tools|tests?|scripts|evidence|e2e|qa|node_modules|\.github)\/|^app\/api\/|^public\/widget\/|(?:^|\/)(?:vendor|package(?:-lock)?\.json|tsconfig\.json)|\.(?:test|spec)\.|\.min\.js$/;
const NOT_PAGE = /respaldo|\/api\/|\/admin|\.(?:css|png|webp|avif|jpe?g|svg|ico|woff2?|webmanifest|json|xml|txt|pdf|mp[34])$/i;
// Unidad a unidad: el texto plegado mide lo mismo que el original y las posiciones coinciden.
const fold = (text: string) => text.replace(/[A-Z]|[^\x00-\x7f]/g, (unit) => (unit.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() || unit)[0]!);
const count = (text: string, piece: string) => (piece ? text.split(piece).length - 1 : 0);
const jsEscape = (text: string, short: boolean) => text.replace(/[^\x20-\x7e]/g, (char) => { const code = char.charCodeAt(0); return short && code <= 0xff ? `\\x${code.toString(16).padStart(2, '0')}` : `\\u${code.toString(16).padStart(4, '0')}`; });
const FORMS: Array<(text: string) => string> = [(text) => text, (text) => text.replaceAll("'", '&#x27;'), (text) => jsEscape(text, true), (text) => jsEscape(text, false)];

/** Cambia la frase en todas las formas en que un archivo puede guardarla (acentos escapados, comilla HTML). */
export function replaceText(content: string, from: string, to: string): { content: string; hits: number } {
  const seen = new Set<string>(); let hits = 0, out = content;
  for (const form of FORMS) {
    const old = form(from); if (seen.has(old)) continue; seen.add(old);
    const found = count(out, old); if (!found) continue;
    hits += found; out = out.split(old).join(form(to));
  }
  return { content: out, hits };
}

/** Lo dictado rara vez trae las mismas mayúsculas, acentos y comas: devuelve cómo está escrito de verdad. */
export function writtenForms(files: readonly TextFile[], said: string): string[] {
  if (files.some((file) => file.content.includes(said))) return [said];
  const words = fold(said).split(/[^a-z0-9ñ]+/).filter(Boolean), forms = new Set<string>();
  if (words.length < 2) return [];
  const pattern = new RegExp(`(?<![a-z0-9ñ])${words.join('[^a-z0-9ñ<>{}"`\\\\]{1,4}')}(?![a-z0-9ñ])`, 'g');
  for (const { content } of files) {
    if (content.length > 1_500_000) continue;
    for (const match of fold(content).matchAll(pattern)) { forms.add(content.slice(match.index, match.index + match[0].length)); if (forms.size > 5) break; }
  }
  return [...forms];
}

async function pool<T, R>(items: readonly T[], size: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (next < items.length) { const index = next++; out[index] = await run(items[index]!); } }));
  return out;
}

export class EcosystemToolAdapter implements ToolAdapter {
  readonly name = 'ecosystem';
  readonly capabilities: string[] = ['site.check', 'cache.refresh', 'text.publish', 'site.deploy'];
  private readonly fetchImpl: typeof fetch;
  private readonly github: string;
  private readonly hostinger: string;
  private readonly vercel: string;
  private readonly waitMs: number;

  constructor(private readonly options: EcosystemToolAdapterOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.github = options.githubApi ?? 'https://api.github.com';
    this.hostinger = options.hostingerApi ?? 'https://developers.hostinger.com';
    this.vercel = options.vercelApi ?? 'https://api.vercel.com';
    this.waitMs = options.waitMs ?? 2_000;
  }

  async execute(request: ToolRequest, onProgress: (progress: ToolProgress) => void | Promise<void>): Promise<ToolResult> {
    const product = this.options.products.find((item) => item.id === request.input.productId);
    if (!product) return { ok: false, error: 'Ese producto no está en el ecosistema.' };
    const step = async (message: string, percent: number) => { await onProgress({ phase: 'progress', message: `${product.name}: ${message}`, percent }); };
    try {
      if (request.action === 'site.check') return { ok: true, output: { ...(await this.check(product)) } };
      if (request.action === 'cache.refresh') { await this.refreshCache(product); return { ok: true, output: { productId: product.id } }; }
      if (request.action === 'site.deploy') {
        if (product.publish.type !== 'vercel') return { ok: false, error: this.releaseNote(product) };
        await step('publicando', 20);
        const url = await this.deployVercel(product, step);
        return { ok: true, output: { productId: product.id, published: true }, externalReference: url };
      }
      if (request.action === 'text.publish') {
        const from = String(request.input.from ?? ''), to = String(request.input.to ?? '');
        await step('comprobando que nadie lo haya cambiado mientras tanto', 10);
        const prepared = await this.prepare(product, from, to);
        if (prepared.from !== from || prepared.to !== to) return { ok: false, error: 'El texto cambió mientras esperaba tu aprobación. No he tocado nada; vuelve a pedírmelo.' };
        return await this.apply(prepared, step);
      }
      return { ok: false, error: `Acción no disponible: ${request.action}` };
    } catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'No pude hacerlo ahora.' }; }
  }

  async check(product: EcosystemProduct): Promise<SiteCheck> {
    const started = Date.now(), base = { productId: product.id, checkedAt: new Date(started).toISOString() };
    try {
      const response = await this.fetchImpl(product.url, { redirect: 'follow', cache: 'no-store', signal: AbortSignal.timeout(20_000) });
      const html = (await response.text()).slice(0, 400_000), title = html.match(/<title[^>]*>([^<]{1,200})/i)?.[1]?.trim() ?? '';
      return { ...base, up: response.ok && Boolean(title), status: response.status, ms: Date.now() - started, title };
    } catch { return { ...base, up: false, status: 0, ms: Date.now() - started, title: '' }; }
  }

  /** Busca la frase y calcula el cambio completo sin escribir nada. Los errores ya vienen en palabras para el titular. */
  async prepare(product: EcosystemProduct, said: string, wanted: string): Promise<PreparedChange> {
    if (!product.repo || !product.branch) throw new Error(product.publish.type === 'manual' ? product.publish.note : `No tengo el código de ${product.name}.`);
    let to = wanted.trim().replaceAll("'", '’');
    const problem = checkChangeText(said, to); if (problem) throw new Error(problem);
    await this.requireToken('github');
    if (product.publish.type !== 'manual') await this.requireToken(product.publish.type);
    const { head, tree, files } = await this.readCode(product);
    const forms = writtenForms(files, said);
    if (!forms.length) throw new Error(`No encuentro «${said}» en ${product.name}. Dímelo tal como se lee en la página.`);
    if (forms.length > 1) throw new Error(`Está escrito de varias formas: ${forms.map((form) => `«${form}»`).join(', ')}. Dime cuál entre comillas.`);
    const from = forms[0]!;
    if (from !== said && /^\p{Lu}/u.test(from) && /^\p{Ll}/u.test(to)) to = to[0]!.toUpperCase() + to.slice(1);
    let codeCount = 0;
    const code = files.flatMap((file) => { const next = replaceText(file.content, from, to); codeCount += next.hits; return next.hits ? [{ path: file.path, content: next.content }] : []; });
    let live: LiveFile[] = [], pages = 0;
    if (product.publish.type === 'hostinger') {
      const published = await this.readLive(product);
      live = published.flatMap((file) => { const next = replaceText(file.content, from, to); return next.hits ? [{ ...file, content: next.content }] : []; });
      if (!live.length) throw new Error(`«${from}» está en el código de ${product.name}, pero no en la página publicada. No he tocado nada.`);
      pages = live.filter((file) => file.path.endsWith('.html')).length;
      // Un archivo que el navegador guarda varios días necesita dirección nueva; si no, quien ya entró seguiría viendo el texto anterior.
      for (const asset of live.filter((file) => file.cached && !file.path.endsWith('.html'))) {
        const name = asset.path.split('/').pop()!, versioned = new RegExp(`(${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?:\\?v=([\\w.-]+))?`, 'g');
        const bump = (content: string) => content.replace(versioned, (_all, start: string, version = '') => { const [, stem, times] = version.match(/^(.*?)(?:-?j(\d+))?$/)!; return `${start}?v=${stem ? `${stem}-` : ''}j${Number(times ?? 0) + 1}`; });
        const touch = <T extends TextFile>(all: readonly T[], changed: T[]) => { for (const file of all) { const known = changed.find((item) => item.path === file.path), source = known ?? file, next = bump(source.content); if (next === source.content) continue; if (known) known.content = next; else changed.push({ ...file, content: next }); } };
        touch(published.filter((file) => file.path.endsWith('.html')), live); touch(files.filter((file) => file.path.endsWith('.html')), code);
      }
    }
    return { product, from, to, code, codeCount, live, pages, head, tree, shared: code.some((file) => product.sharedPaths?.some((path) => file.path.startsWith(path))) };
  }

  releaseNote(product: EcosystemProduct): string {
    return product.publish.type === 'manual' ? product.publish.note : `${product.name} ya se publica con cada cambio que me pides: dime qué texto quieres cambiar.`;
  }

  private async apply(change: PreparedChange, step: (message: string, percent: number) => Promise<void>): Promise<ToolResult> {
    const { product } = change;
    if (product.publish.type === 'hostinger') {
      await step('publicando el cambio', 35);
      const before = await pool(change.live, 6, async (file) => ({ ...file, content: (await this.download(file.url)).content }));
      const restore = async () => { await this.upload(product, before); await this.refreshCache(product); };
      try {
        await this.upload(product, change.live); await this.refreshCache(product);
        await step('comprobando la página en Internet', 65);
        if (!(await this.matches(change.live))) throw new Error('La página publicada no mostró el cambio.');
        await step('guardando el cambio en su código', 85);
        const commit = await this.commit(change);
        return { ok: true, output: { productId: product.id, published: true, files: change.live.length, pages: change.pages, commit }, externalReference: product.url };
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'Falló la publicación.';
        try { await restore(); return { ok: false, error: `${reason} He repuesto la página como estaba.` }; } catch { return { ok: false, error: `${reason} Tampoco pude reponer la página anterior: revísala en ${product.url}` }; }
      }
    }
    await step('guardando el cambio en su código', 35);
    const commit = await this.commit(change);
    if (product.publish.type === 'manual') return { ok: true, output: { productId: product.id, published: false, commit, note: product.publish.note }, externalReference: `https://github.com/${product.repo}/commit/${commit}` };
    await step('publicando', 50);
    try { await this.deployVercel(product, step); } catch (error) { return { ok: false, error: `El cambio quedó guardado en el código, pero no se publicó: ${error instanceof Error ? error.message : 'sin respuesta'}` }; }
    return { ok: true, output: { productId: product.id, published: true, commit }, externalReference: product.url };
  }

  // ── Código del producto (GitHub) ────────────────────────────────────────────────────────────────────────────────
  private async readCode(product: EcosystemProduct): Promise<{ head: string; tree: string; files: TextFile[] }> {
    const base = `/repos/${product.repo}`;
    const commit = await this.git('GET', `${base}/commits/${encodeURIComponent(product.branch!)}`), body = commit as { sha: string; commit: { tree: { sha: string } } };
    const listing = await this.git('GET', `${base}/git/trees/${body.commit.tree.sha}?recursive=1`) as { truncated?: boolean; tree: Array<{ path: string; type: string; sha: string; size?: number }> };
    if (listing.truncated) throw new Error(`El código de ${product.name} es demasiado grande para leerlo desde aquí.`);
    const wanted = listing.tree.filter((item) => item.type === 'blob' && TEXT_FILE.test(item.path) && (item.size ?? 0) < 900_000 && !NOT_CONTENT.test(item.path) && (!product.paths || product.paths.some((path) => item.path.startsWith(path))));
    if (wanted.length > 700) throw new Error(`El código de ${product.name} tiene demasiados archivos para buscar ahí.`);
    const files = await pool(wanted, 10, async (item) => {
      const blob = await this.git('GET', `${base}/git/blobs/${item.sha}`) as { content: string };
      return { path: item.path, content: Buffer.from(blob.content, 'base64').toString('utf8') };
    });
    return { head: body.sha, tree: body.commit.tree.sha, files };
  }

  private async commit(change: PreparedChange): Promise<string> {
    const base = `/repos/${change.product.repo}`, entries = await pool(change.code, 5, async (file) => {
      const blob = await this.git('POST', `${base}/git/blobs`, { content: Buffer.from(file.content, 'utf8').toString('base64'), encoding: 'base64' }) as { sha: string };
      return { path: file.path, mode: '100644', type: 'blob', sha: blob.sha };
    });
    const tree = await this.git('POST', `${base}/git/trees`, { base_tree: change.tree, tree: entries }) as { sha: string };
    const commit = await this.git('POST', `${base}/git/commits`, { message: `Texto: «${change.from}» → «${change.to}»\n\nPedido por el titular a Janus.`, tree: tree.sha, parents: [change.head] }) as { sha: string };
    // Sin forzar: si alguien publicó entretanto, GitHub lo rechaza y no se pisa su trabajo.
    await this.git('PATCH', `${base}/git/refs/heads/${change.product.branch!.split('/').map(encodeURIComponent).join('/')}`, { sha: commit.sha, force: false });
    return commit.sha;
  }

  private async git(method: 'GET' | 'POST' | 'PATCH', path: string, body?: unknown): Promise<unknown> {
    const token = await this.requireToken('github');
    return this.unwrap(await requestJson({ fetchImpl: this.fetchImpl, url: this.github + path, method, headers: { authorization: `Bearer ${token}`, 'x-github-api-version': '2022-11-28', 'user-agent': 'janus-core' }, ...(body === undefined ? {} : { body }), service: 'GitHub', timeoutMs: 40_000, maxBytes: 12 * 1024 * 1024 }), 'GitHub');
  }

  // ── Página publicada ────────────────────────────────────────────────────────────────────────────────────────────
  private async download(url: string): Promise<{ status: number; content: string; cached: boolean; type: string }> {
    const target = new URL(url); target.searchParams.set('janus', Date.now().toString(36));
    const response = await this.fetchImpl(target, { cache: 'no-store', redirect: 'follow', signal: AbortSignal.timeout(20_000) });
    const control = response.headers.get('cache-control') ?? '';
    return { status: response.status, content: response.ok ? await response.text() : '', cached: /immutable/.test(control) || (Number(control.match(/max-age=(\d+)/)?.[1] ?? 0) > 0 && !/no-cache/.test(control)), type: response.headers.get('content-type') ?? '' };
  }

  /** Las páginas enlazadas y los archivos que usan. Lo que ya no enlaza nadie (respaldos, versiones viejas) no se toca. */
  private async readLive(product: EcosystemProduct): Promise<LiveFile[]> {
    const origin = new URL(product.url).origin, queue = [new URL(product.url).pathname], seen = new Set(queue), scripts = new Set<string>(), out: LiveFile[] = [];
    while (queue.length && seen.size <= 60) {
      const batch = queue.splice(0, 6);
      const read = await Promise.all(batch.map(async (pathname) => {
        const page = await this.download(origin + pathname); if (page.status !== 200 || !page.type.includes('html')) return null;
        let path = decodeURIComponent(pathname).replace(/^\//, '');
        if (!path || path.endsWith('/')) path += 'index.html';
        else if (!/\.html?$/.test(path)) { const flat = await this.download(`${origin}/${path}.html`); path = flat.status === 200 && flat.content === page.content ? `${path}.html` : `${path}/index.html`; }
        return { path, url: origin + pathname, content: page.content, cached: false };
      }));
      for (const page of read) {
        if (!page || out.some((file) => file.path === page.path)) continue;
        out.push(page);
        const here = (value: string) => { try { const url = new URL(value.replaceAll('&amp;', '&'), page.url); return url.origin === origin ? url.pathname : null; } catch { return null; } };
        for (const match of page.content.matchAll(/<a\b[^>]*?\bhref="([^"#?]+)/g)) { const next = here(match[1]!); if (next && !NOT_PAGE.test(next) && !seen.has(next)) { seen.add(next); queue.push(next); } }
        for (const match of page.content.matchAll(/<script\b[^>]*?\bsrc="([^"?]+)/g)) { const next = here(match[1]!); if (next) scripts.add(next); }
        for (const match of page.content.matchAll(/static\/chunks\/[^"'\\ ?]+?\.js/g)) scripts.add(`/_next/${match[0]}`);
      }
    }
    const assets = await pool([...scripts].filter((path) => !/vendor|\.min\.js$/.test(path)), 8, async (pathname): Promise<LiveFile | null> => {
      const file = await this.download(origin + pathname);
      return file.status === 200 && file.content.length < 3_000_000 && !file.type.includes('html') ? { path: decodeURIComponent(pathname).slice(1), url: origin + pathname, content: file.content, cached: file.cached } : null;
    });
    return [...out, ...assets.filter((file): file is LiveFile => file !== null)];
  }

  private async matches(files: readonly LiveFile[]): Promise<boolean> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      if (attempt) await new Promise((resolve) => setTimeout(resolve, this.waitMs));
      const same = await pool(files, 6, async (file) => { try { return (await this.download(file.url)).content === file.content; } catch { return false; } });
      if (same.every(Boolean)) return true;
    }
    return false;
  }

  // ── Hostinger ───────────────────────────────────────────────────────────────────────────────────────────────────
  private async hosting(product: EcosystemProduct): Promise<{ username: string; domain: string; headers: Record<string, string> }> {
    if (product.publish.type !== 'hostinger') throw new Error(this.releaseNote(product));
    const { domain } = product.publish, headers = { authorization: `Bearer ${await this.requireToken('hostinger')}` };
    const sites = this.unwrap(await requestJson({ fetchImpl: this.fetchImpl, url: `${this.hostinger}/api/hosting/v1/websites?per_page=100`, headers, service: 'Hostinger' }), 'Hostinger') as { data?: Array<{ domain: string; username: string | null }> };
    const username = sites.data?.find((item) => item.domain === domain)?.username;
    if (!username) throw new Error(`No veo ${domain} en tu cuenta de Hostinger.`);
    return { username, domain, headers };
  }

  private async refreshCache(product: EcosystemProduct): Promise<void> {
    const { username, domain, headers } = await this.hosting(product);
    this.unwrap(await requestJson({ fetchImpl: this.fetchImpl, url: `${this.hostinger}/api/hosting/v1/accounts/${encodeURIComponent(username)}/websites/${domain}/cache/clear`, method: 'DELETE', headers, service: 'Hostinger' }), 'Hostinger');
  }

  private async upload(product: EcosystemProduct, files: readonly TextFile[]): Promise<void> {
    const { username, domain, headers } = await this.hosting(product);
    const access = this.unwrap(await requestJson({ fetchImpl: this.fetchImpl, url: `${this.hostinger}/api/hosting/v1/files/upload-urls`, method: 'POST', headers, body: { username, domain }, service: 'Hostinger' }), 'Hostinger') as { url?: string; auth_key?: string; rest_auth_key?: string };
    if (!access.url || !access.auth_key || !access.rest_auth_key) throw new Error('Hostinger no abrió la subida de archivos.');
    const auth = { 'x-auth': access.auth_key, 'x-auth-rest': access.rest_auth_key, 'tus-resumable': '1.0.0' };
    for (const file of files) {
      const bytes = Buffer.from(file.content, 'utf8'), target = `${access.url.replace(/\/$/, '')}/${file.path.split('/').map(encodeURIComponent).join('/')}?override=true`;
      const send = async (method: 'POST' | 'PATCH', extra: Record<string, string>, body?: Buffer) => this.fetchImpl(target, { method, redirect: 'error', headers: { ...auth, ...extra }, ...(body ? { body: body as unknown as BodyInit } : {}), signal: AbortSignal.timeout(60_000) });
      const opened = await send('POST', { 'upload-length': String(bytes.length), 'upload-offset': '0' });
      const sent = opened.ok ? await send('PATCH', { 'content-type': 'application/offset+octet-stream', 'upload-offset': '0' }, bytes) : opened;
      if (!sent.ok) throw new Error(`Hostinger no aceptó el archivo (${sent.status}).`);
    }
  }

  // ── Vercel ──────────────────────────────────────────────────────────────────────────────────────────────────────
  private async deployVercel(product: EcosystemProduct, step: (message: string, percent: number) => Promise<void>): Promise<string> {
    if (product.publish.type !== 'vercel') throw new Error(this.releaseNote(product));
    const headers = { authorization: `Bearer ${await this.requireToken('vercel')}` }, project = product.publish.project, [org, repo] = product.repo!.split('/');
    const call = async (path: string, body?: unknown) => this.unwrap(await requestJson({ fetchImpl: this.fetchImpl, url: this.vercel + path, method: body ? 'POST' : 'GET', headers, ...(body ? { body } : {}), service: 'Vercel', timeoutMs: 40_000 }), 'Vercel') as any;
    let team = '', id = '';
    for (const candidate of ['', ...((await call('/v2/teams?limit=50')).teams ?? []).map((item: { id: string }) => item.id)]) {
      const found = await requestJson({ fetchImpl: this.fetchImpl, url: `${this.vercel}/v9/projects/${project}${candidate ? `?teamId=${candidate}` : ''}`, headers, service: 'Vercel' });
      if (found.ok && isRecord(found.body) && typeof found.body.id === 'string') { team = candidate; id = found.body.id; break; }
    }
    if (!id) throw new Error(`No veo ${product.name} en tu cuenta de Vercel.`);
    const scope = team ? `teamId=${team}` : '';
    const created = await call(`/v13/deployments?forceNew=1${scope ? `&${scope}` : ''}`, { name: project, project: id, target: 'production', gitSource: { type: 'github', org, repo, ref: product.branch } });
    for (let attempt = 0; attempt < 120; attempt += 1) {
      const state = (await call(`/v13/deployments/${created.id}${scope ? `?${scope}` : ''}`)).readyState;
      if (state === 'READY') { if (!(await this.check(product)).up) throw new Error('Se publicó, pero la página no responde.'); return product.url; }
      if (state === 'ERROR' || state === 'CANCELED') throw new Error('Vercel no pudo construir la versión nueva; sigue en línea la anterior.');
      if (attempt % 5 === 0) await step('construyendo la versión nueva', Math.min(95, 55 + attempt));
      await new Promise((resolve) => setTimeout(resolve, this.waitMs * 2.5));
    }
    throw new Error('Vercel sigue construyendo; míralo en unos minutos.');
  }

  private async requireToken(service: 'github' | 'hostinger' | 'vercel'): Promise<string> {
    const token = (await this.options.tokenProvider(service))?.trim();
    if (!token) throw new Error(`Falta conectar ${{ github: 'GitHub', hostinger: 'Hostinger', vercel: 'Vercel' }[service]}. Hazlo una sola vez en ☰ → Conexiones.`);
    return token;
  }

  private unwrap(result: JsonHttpResult, service: string): unknown {
    if (result.ok) return result.body;
    if (result.status === 401 || result.status === 403) throw new Error(`${service} no aceptó la clave o le falta permiso. Revísala en ☰ → Conexiones.`);
    if (service === 'GitHub' && (result.status === 409 || result.status === 422)) throw new Error('Alguien guardó otro cambio en ese código al mismo tiempo.');
    throw new Error(result.status ? `${service} respondió con un error (${result.status}).` : `${service} no respondió.`);
  }
}
