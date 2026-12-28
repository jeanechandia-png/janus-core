import { randomUUID } from 'node:crypto';
import { parseRoutineLink } from '../../packages/modules/claude-delegation/src/index.js';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { EcosystemToolAdapter, type SiteCheck } from '../../packages/adapters/src/ecosystem-tool-adapter.js';
import { isHomeAddress } from '../../packages/adapters/src/samsung-tv.js';
import type { AuthorityPrincipal } from '../../packages/core/src/authority.js';
import type { ApprovalOutcome, ApprovalRequestInput } from '../../packages/core/src/approval-queue.js';
import { validateEcosystem, type EcosystemOrder, type EcosystemProduct } from '../../packages/core/src/ecosystem.js';
import { AppleCalendar, isGoogleFeed, readGoogleFeed, type CalendarSource } from '../../packages/adapters/src/calendar-hub.js';
import type { DefaultToolGateway } from '../../packages/gateways/src/tool-gateway.js';

/**
 * El ecosistema del Founder dentro del Core: estado real, órdenes con su visto bueno, historial y conexiones.
 * Una sola vía para voz, texto y pantalla. Las claves entran una vez, se comprueban antes de guardarse y nunca se devuelven.
 */
export type ConnectionId = 'voice' | 'github' | 'hostinger' | 'vercel' | 'model' | 'google' | 'iphone' | 'home' | 'tv' | 'meta' | 'threads' | 'mail' | 'claude' | 'phone';
/** Un dato que pide la pantalla. `secret`: no se muestra al escribirlo. */
export interface ConnectionField { name: 'key' | 'account' | 'host' | 'input'; label: string; secret?: boolean; optional?: boolean }
export interface EcosystemChange { at: string; productId: string; from: string; to: string; published: boolean }

export interface EcosystemRuntimeOptions {
  configPath: string;
  /** Historial de cambios; sin ruta (pruebas en memoria) no se guarda en disco. */
  historyPath?: string;
  gateway: DefaultToolGateway;
  token: (service: string) => Promise<string | undefined>;
  configured: (service: string) => boolean;
  voiceReady: () => boolean;
  modelReady: () => boolean;
  homeReady: () => boolean;
  tvReady: () => boolean;
  calendarReady: (source: CalendarSource) => boolean;
  /** Los calendarios cambiaron de cuenta: se vuelven a leer ya. */
  calendarConnected: (source: CalendarSource) => void;
  storeToken: (service: string, token: string) => Promise<void>;
  mailReady?: () => boolean;
  /** Dirección propia para el teléfono; sin ella la conexión no se enseña. */
  phone?: { address: string; devices: () => ReadonlyArray<{ name: string; createdAt: string }>; code: () => { code: string; minutes: number } | null; revoke: () => number };
  /** Comprueba y guarda un buzón, solo para leer. */
  connectMail?: (account: string, key: string, host: string) => Promise<string>;
  /** Comprueba y guarda una red social. Devuelve lo que se dice en pantalla. */
  connectSocial?: (id: 'meta' | 'threads', key: string, secret: string) => Promise<string>;
  /** Autoridad auditada para una operación; lanza si quien la pide no puede. */
  authorize: (operation: string, principal: AuthorityPrincipal) => string;
  requestApproval: (input: ApprovalRequestInput) => Promise<ApprovalOutcome>;
  fetchImpl?: typeof fetch;
}

interface OrderContext { runId: string; principal: AuthorityPrincipal; say: (text: string) => Promise<void> }

const STATUS_FRESH_MS = 60_000;
const CONNECTIONS: ReadonlyArray<{ id: ConnectionId; name: string; gives: string; where?: string; /** Una página de claves por proveedor. */ links?: ReadonlyArray<{ label: string; url: string }>; steps: string; fields?: readonly ConnectionField[]; action?: string; /** Admite varias cuentas. */ several?: boolean }> = [
  { id: 'phone', name: 'Mi teléfono', gives: 'Abrir este mismo Janus en tu teléfono, desde su icono.', steps: 'En el teléfono abre la dirección, añádela a la pantalla de inicio y abre su icono: el código saldrá solo en esta pantalla.', action: 'Ver el código', several: true,
    fields: [{ name: 'input', label: 'Para desconectar los teléfonos escribe QUITAR', optional: true }] },
  { id: 'voice', name: 'Voces', gives: 'La voz oficial de Melanie y la tuya clonada.', where: 'https://elevenlabs.io/app/developers/api-keys', steps: 'ElevenLabs → Developers → API Keys → Create key. Si te pide permisos, activa «Text to Speech», «Voices» (leer) y «Agents» (leer).' },
  { id: 'github', name: 'GitHub', gives: 'Guardar los cambios en el código de cada producto.', where: 'https://github.com/settings/personal-access-tokens/new', steps: 'Repositorios: todos los tuyos. Permiso «Contents»: Read and write.' },
  { id: 'hostinger', name: 'Hostinger', gives: 'Publicar en InfinitySeed Group, RutaGo, APG y JP CLIPRZ.', where: 'https://hpanel.hostinger.com/profile/api', steps: 'Hostinger → Perfil → API → Nuevo token.' },
  { id: 'vercel', name: 'Vercel', gives: 'Publicar en Infinity Business Assistant.', where: 'https://vercel.com/account/settings/tokens', steps: 'Vercel → Account Settings → Tokens → Create.' },
  { id: 'model', name: 'Conversación libre', gives: 'Preguntarle cualquier cosa y que busque ofertas en las tiendas. Anthropic te cobra según el uso.', where: 'https://platform.claude.com/settings/keys', steps: 'Claude Platform → API keys → Create key.' },
  { id: 'mail', name: 'Correo', gives: 'Ver todos tus buzones juntos, con tu lista prioritaria. Solo lectura: Janus no puede enviar ni borrar.', where: 'https://myaccount.google.com/apppasswords', several: true,
    links: [{ label: 'Clave de Gmail', url: 'https://myaccount.google.com/apppasswords' }, { label: 'Clave de iCloud', url: 'https://account.apple.com/account/manage' }],
    steps: 'Uno por uno. Gmail o correo de empresa en Google: entra con ESA cuenta en el enlace de abajo, escribe «Janus» y copia las 16 letras (Google pide tener la verificación en dos pasos). iCloud: sirve una contraseña de app de account.apple.com, la misma que usaste para el calendario.',
    fields: [{ name: 'account', label: 'Correo' }, { name: 'key', label: 'Contraseña de app (16 letras)', secret: true }, { name: 'host', label: 'Servidor IMAP (solo si Janus te lo pide)', optional: true }] },
  { id: 'google', name: 'Google Calendar', gives: 'Ver tus citas de Google. Solo lectura.', where: 'https://calendar.google.com/calendar/u/0/r/settings', steps: 'En la web de Google Calendar: Configuración → elige tu calendario en la columna izquierda → «Integrar el calendario» → copia la «Dirección secreta en formato iCal».',
    fields: [{ name: 'key', label: 'Dirección secreta', secret: true }] },
  { id: 'iphone', name: 'Calendario del iPhone', gives: 'Ver tus citas de iCloud y recibir en el iPhone los avisos de Janus, aunque la tablet esté apagada.', where: 'https://account.apple.com/account/manage', steps: 'Cuenta de Apple → Inicio de sesión y seguridad → Contraseñas de apps → crea una llamada «Janus». No uses tu contraseña de siempre.',
    fields: [{ name: 'account', label: 'Correo de tu cuenta de Apple' }, { name: 'key', label: 'Contraseña de app (16 letras)', secret: true }] },
  { id: 'meta', name: 'Facebook e Instagram', gives: 'Ver seguidores y publicaciones, y publicar cuando tú confirmes.', where: 'https://developers.facebook.com/tools/explorer/', steps: 'Explorador de la API Graph → elige tu app → añade los permisos pages_show_list, pages_read_engagement, pages_manage_posts, instagram_basic e instagram_content_publish → genera la clave y marca tus páginas → abre el depurador y toca «Extend Access Token» → copia esa.' },
  { id: 'threads', name: 'Threads', gives: 'Ver seguidores y publicaciones, y publicar cuando tú confirmes.', where: 'https://developers.facebook.com/tools/explorer/', steps: 'Necesitas una app de Meta con el caso de uso de Threads y tu cuenta aceptada como probadora. En el Explorador de la API Graph elige «threads.com», marca threads_basic, threads_manage_insights y threads_content_publish, y genera la clave. La clave secreta de Threads está en los ajustes de esa app.',
    fields: [{ name: 'key', label: 'Clave generada', secret: true }, { name: 'account', label: 'Clave secreta de Threads de tu app', secret: true }] },
  { id: 'claude', name: 'Claude Code', gives: 'Encargarle trabajo de código hablando: «dile a Claude que…». Usa tu plan de Claude y siempre te pide el visto bueno.', where: 'https://claude.ai/code/routines', steps: 'En claude.ai/code/routines crea una rutina llamada «Janus» con el repositorio janus-core → en «Trigger» añade «API» y guarda → ábrela para editarla, copia la dirección y pulsa «Generate token». Claude enseña la clave una sola vez.',
    fields: [{ name: 'account', label: 'Dirección (termina en /fire)' }, { name: 'key', label: 'Clave generada', secret: true }] },
  { id: 'home', name: 'Casa', gives: 'Luces, calefacción, ventilador y cámaras de Smart Connect.', where: 'https://tuya.ai/', steps: 'En tuya.ai entra con «Get started» y la misma cuenta de la app donde están tus aparatos (Smart Life o Tuya Smart); luego «More» → «API key management», crea la clave y pégala aquí. Es gratuita y empieza por «sk-».',
    fields: [{ name: 'key', label: 'Clave de Tuya', secret: true }, { name: 'account', label: 'Access ID (solo si usas un proyecto de Tuya)', optional: true }] },
  { id: 'tv', name: 'Tele Samsung', gives: 'La tele, su barra de sonido y la entrada de la PlayStation.', steps: 'Enciende la tele y ten su mando a mano: preguntará si permites el acceso. Elige «Permitir».', action: 'Buscar la tele',
    fields: [{ name: 'input', label: 'HDMI de la PlayStation, del 1 al 4 (si lo sabes)', optional: true }, { name: 'host', label: 'Dirección IP de la tele (solo si no la encuentra)', optional: true }] },
];

export class EcosystemRuntime {
  readonly products: EcosystemProduct[];
  readonly adapter: EcosystemToolAdapter;
  private readonly checks = new Map<string, SiteCheck>();
  private readonly fetchImpl: typeof fetch;
  private history: EcosystemChange[] = [];
  private checking: Promise<void> | null = null;
  private busy = false;

  constructor(private readonly options: EcosystemRuntimeOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.products = validateEcosystem(JSON.parse(readFileSync(options.configPath, 'utf8')));
    this.adapter = new EcosystemToolAdapter({ products: this.products, fetchImpl: this.fetchImpl, tokenProvider: (service) => options.token(service) });
    options.gateway.register(this.adapter);
    try { if (options.historyPath && existsSync(options.historyPath)) this.history = (JSON.parse(readFileSync(options.historyPath, 'utf8')) as EcosystemChange[]).slice(-50); } catch { /* historial ilegible: se empieza otro */ }
  }

  private async refresh(ids: readonly string[], force = false): Promise<void> {
    const due = this.products.filter((product) => ids.includes(product.id) && (force || Date.now() - Date.parse(this.checks.get(product.id)?.checkedAt ?? '1970-01-01') > STATUS_FRESH_MS));
    await Promise.all(due.map(async (product) => { this.checks.set(product.id, await this.adapter.check(product)); }));
  }

  /** Lo que la pantalla necesita, sin claves ni rutas internas. */
  async snapshot(force = false): Promise<Record<string, unknown>> {
    this.checking ??= this.refresh(this.products.map((product) => product.id), force).finally(() => { this.checking = null; });
    await this.checking;
    return {
      products: this.products.map((product) => {
        const check = this.checks.get(product.id), last = this.history.filter((item) => item.productId === product.id).at(-1);
        return { id: product.id, name: product.name, icon: product.icon, kind: product.kind, url: product.url, up: check?.up ?? null, ms: check?.ms ?? null, checkedAt: check?.checkedAt ?? null,
          editable: Boolean(product.repo), publishes: product.publish.type !== 'manual', ...(product.publish.type === 'manual' ? { note: product.publish.note } : {}), ...(last ? { last } : {}) };
      }),
      connections: this.connections(),
    };
  }

  /** Para el resumen hablado: cuántos responden y lo último que se publicó. */
  async summary(): Promise<{ total: number; down: string[]; last: string | null }> {
    await this.snapshot();
    const last = this.history.filter((item) => item.published).at(-1), name = (id: string) => this.products.find((product) => product.id === id)?.name ?? id;
    return { total: this.products.length, down: this.products.filter((product) => this.checks.get(product.id)?.up === false).map((product) => product.name), last: last ? `${name(last.productId)}, ${last.at.slice(8, 10)}/${last.at.slice(5, 7)}` : null };
  }

  connections(): Array<Record<string, unknown>> {
    const phone = this.options.phone, linked = phone?.devices() ?? [];
    return CONNECTIONS.filter((item) => item.id !== 'phone' || phone).map((item) => ({ ...item, ...(item.id === 'phone' ? { gives: `${item.gives} Dirección: ${phone!.address}${linked.length ? ` · Conectado: ${linked.map((device) => device.name).join(', ')}` : ''}` } : {}), connected: item.id === 'phone' ? linked.length > 0 : item.id === 'voice' ? this.options.voiceReady() : item.id === 'model' ? this.options.modelReady() : item.id === 'google' || item.id === 'iphone' ? this.options.calendarReady(item.id) : item.id === 'home' ? this.options.homeReady() : item.id === 'tv' ? this.options.tvReady() : item.id === 'mail' ? Boolean(this.options.mailReady?.()) : item.id === 'claude' ? this.options.configured('claude-routine') : item.id === 'meta' ? this.options.configured('meta-pages') : this.options.configured(item.id) }));
  }

  async run(order: EcosystemOrder, context: OrderContext): Promise<string> {
    if (order.type === 'ask') return order.message;
    if (order.type === 'status') {
      const list = order.productId ? this.products.filter((item) => item.id === order.productId) : this.products;
      await this.refresh(list.map((item) => item.id), true);
      const line = (product: EcosystemProduct) => { const check = this.checks.get(product.id)!; return check.up ? `${product.name}: en línea.` : `${product.name}: no responde${check.status ? ` (error ${check.status})` : ''}.`; };
      const down = list.filter((product) => !this.checks.get(product.id)!.up);
      if (order.productId) return line(list[0]!) + (down.length ? '' : ` ${list[0]!.url}`);
      return down.length ? `${list.length - down.length} de ${list.length} en línea. ${down.map(line).join(' ')}` : list.length === 1 ? `Tu producto está en línea: ${list[0]!.name}.` : `Tus ${list.length} productos están en línea: ${list.map((product) => product.name).join(', ')}.`;
    }
    const product = this.products.find((item) => item.id === order.productId)!;
    if (order.type === 'open') return `${product.name}: ${product.url}`;
    // Un cambio a la vez: dos publicaciones simultáneas podrían pisarse.
    if (this.busy) return 'Estoy terminando otro cambio. En cuanto acabe, vuelve a pedírmelo.';
    this.busy = true;
    try {
      if (order.type === 'refresh') return await this.execute(product, 'cache.refresh', {}, `Limpiar la memoria de ${product.name}`, context, () => `${product.name}: lista. Quien entre ahora ve la última versión.`);
      if (order.type === 'release') {
        if (product.publish.type !== 'vercel') return this.adapter.releaseNote(product);
        return await this.execute(product, 'site.deploy', {}, `Publicar otra vez ${product.name} desde su código`, context, () => `${product.name}: publicado y en línea.`);
      }
      const last = this.history.filter((item) => item.productId === product.id).at(-1);
      if (order.type === 'undo' && !last) return `No tengo ningún cambio mío guardado en ${product.name}.`;
      const wanted = order.type === 'change' ? { from: order.from, to: order.to } : { from: last!.to, to: last!.from };
      await context.say(`Busco «${wanted.from}» en ${product.name}…`);
      const change = await this.adapter.prepare(product, wanted.from, wanted.to);
      const where = change.live.length ? `${change.pages || change.live.length} ${(change.pages || change.live.length) === 1 ? 'página' : 'páginas'}` : `${change.codeCount} ${change.codeCount === 1 ? 'lugar' : 'lugares'}`;
      const label = `${product.name}: «${change.from}» → «${change.to}» · ${where}${change.shared ? ' · texto compartido con la otra barbería' : ''}${product.publish.type === 'manual' ? ' · se guarda en el código, sin publicar' : ''}`;
      await context.say(`${label}. Toca «Aprobar» para hacerlo.`);
      return await this.execute(product, 'text.publish', { from: change.from, to: change.to }, label, context, (output) => {
        const published = output.published === true;
        this.remember({ at: new Date().toISOString(), productId: product.id, from: change.from, to: change.to, published });
        return published ? `Hecho y comprobado en Internet: ${product.name} ya dice «${change.to}».` : `Guardado en el código de ${product.name}, todavía sin publicar. ${String(output.note ?? '')}`.trim();
      });
    } catch (error) { return error instanceof Error ? error.message : 'No pude hacerlo ahora.'; } finally { this.busy = false; }
  }

  private async execute(product: EcosystemProduct, action: string, input: Record<string, unknown>, label: string, context: OrderContext, done: (output: Record<string, unknown>) => string): Promise<string> {
    const operation = `ecosystem.${action}`, authorityDecisionHash = this.options.authorize(operation, context.principal);
    if (action !== 'cache.refresh') {
      const outcome = await this.options.requestApproval({ runId: context.runId, actionId: `${action}:${product.id}`, label, tool: 'ecosystem', operation, risk: 'high', reversible: action === 'text.publish', target: new URL(product.url).host });
      if (!outcome.approved) return outcome.status === 'expired' ? 'Pasó el tiempo sin tu aprobación: no cambié nada.' : 'De acuerdo, no cambié nada.';
    }
    const result = await this.options.gateway.execute({ tool: 'ecosystem', action, input: { ...input, productId: product.id }, idempotencyKey: `${context.runId}:${action}:${product.id}`, authorization: { privileged: true, authorityDecisionHash } },
      async (progress) => { if (progress.phase === 'progress' && progress.message) await context.say(progress.message); });
    if (!result.ok) return `${product.name}: ${result.error ?? 'no pude hacerlo ahora.'}`;
    this.checks.delete(product.id);
    return done((result.output ?? {}) as Record<string, unknown>);
  }

  private remember(change: EcosystemChange): void {
    this.history = [...this.history, change].slice(-50);
    const path = this.options.historyPath; if (!path) return;
    try { mkdirSync(dirname(path), { recursive: true, mode: 0o700 }); const temp = `${path}.${process.pid}.tmp`; writeFileSync(temp, JSON.stringify(this.history, null, 2), { mode: 0o600 }); renameSync(temp, path); } catch (error) { console.warn(`Ecosystem history: ${error instanceof Error ? error.message : 'error'}`); }
  }

  /** Comprueba la clave contra el servicio real y solo entonces la guarda. `restart`: hace falta reiniciar para usarla. */
  async connect(id: unknown, rawKey: unknown, extra: Record<string, unknown> = {}): Promise<{ message: string; restart: boolean }> {
    const key = typeof rawKey === 'string' ? rawKey.trim() : '';
    if (!CONNECTIONS.some((item) => item.id === id)) throw new Error('Esa conexión no existe.');
    const text = (name: ConnectionField['name']) => (typeof extra[name] === 'string' ? extra[name].trim() : '');
    if (id === 'phone') {
      const phone = this.options.phone, word = text('input').toLowerCase();
      if (!phone) throw new Error('Esa conexión no está disponible en este dispositivo.');
      if (word === 'quitar') { const gone = phone.revoke(); return { message: gone ? 'Teléfonos desconectados. Ya no pueden entrar.' : 'No había ningún teléfono conectado.', restart: false }; }
      if (word) throw new Error('Para desconectar los teléfonos escribe exactamente QUITAR. Para ver el código, deja la casilla vacía.');
      const code = phone.code();
      if (!code) throw new Error('Todavía no hay conexión con la dirección. Comprueba el internet de la tablet e inténtalo en un minuto.');
      return { message: `Código: ${code.code}. Escríbelo en el teléfono, en ${phone.address}. Vale ${code.minutes} minutos y una sola vez.`, restart: false };
    }
    if (id === 'tv') {
      const host = text('host'), input = text('input');
      if (input && !/^[1-4]$/.test(input)) throw new Error('El HDMI es un número del 1 al 4.');
      if (host && !isHomeAddress(host)) throw new Error('Esa no es una dirección de la red de casa. Ejemplo: 192.168.1.40.');
      const home = await homeSetup();
      home.saveHome(await home.connectTv({ ...(host ? { host } : {}), ...(input ? { ps5Input: Number(input) } : {}) }));
      return { message: 'Tele conectada.', restart: true };
    }
    if (id === 'iphone') {
      const user = text('account'), password = key.replace(/[\s-]/g, '').toLowerCase();
      if (!/^[^\s@:]+@[^\s@:]+\.[^\s@:]+$/.test(user)) throw new Error('Escribe el correo completo de tu cuenta de Apple.');
      if (!/^[a-z]{16}$/.test(password)) throw new Error('Esa no es una contraseña de app: son 16 letras, en cuatro grupos de cuatro.');
      const account = { user, password: password.match(/.{4}/g)!.join('-') }, found = await new AppleCalendar(account, this.fetchImpl).discover();
      await this.options.storeToken('iphone-calendar', JSON.stringify(account)); this.options.calendarConnected('iphone');
      return { message: `iPhone conectado: ${found.calendars.length} ${found.calendars.length === 1 ? 'calendario' : 'calendarios'}. Tus recordatorios irán a uno nuevo llamado «JANUS».`, restart: false };
    }
    if (id === 'mail') {
      if (!this.options.connectMail) throw new Error('El correo no está disponible en este dispositivo.');
      return { message: await this.options.connectMail(text('account'), key, text('host')), restart: false };
    }
    if (id === 'claude') {
      const link = parseRoutineLink(text('account'), key);
      if (!link) throw new Error('Revisa los dos datos: la dirección empieza por https://api.anthropic.com/v1/claude_code/routines/ y termina en /fire, y la clave va entera.');
      await this.options.storeToken('claude-routine', JSON.stringify(link));
      return { message: 'Claude Code guardado. Comprobarlo abriría una sesión, así que se comprueba con tu primer encargo: «dile a Claude que…».', restart: false };
    }
    if (!/^[\x21-\x7e]{16,600}$/.test(key)) throw new Error('La clave pegada no tiene el formato correcto.');
    const probe = async (url: string, headers: Record<string, string>) => { try { return await this.fetchImpl(url, { headers, redirect: 'error', signal: AbortSignal.timeout(20_000) }); } catch { throw new Error('No hubo respuesta por Internet. Inténtalo de nuevo.'); } };
    const bearer = { authorization: `Bearer ${key}`, 'user-agent': 'janus-core' };
    if (id === 'github') {
      const repos = [...new Set(this.products.flatMap((product) => product.repo ?? []))];
      const seen = await Promise.all(repos.map(async (repo) => (await probe(`https://api.github.com/repos/${repo}`, bearer)).ok));
      if (!seen.some(Boolean)) throw new Error('GitHub no aceptó la clave.');
      const missing = repos.filter((_repo, index) => !seen[index]).map((repo) => repo.split('/')[1]);
      if (missing.length) throw new Error(`La clave no ve estos repositorios: ${missing.join(', ')}. Créala con acceso a todos.`);
      await this.options.storeToken('github', key); return { message: 'GitHub conectado.', restart: false };
    }
    if (id === 'hostinger') {
      const response = await probe('https://developers.hostinger.com/api/hosting/v1/websites?per_page=100', bearer); if (!response.ok) throw new Error('Hostinger no aceptó la clave.');
      const domains = new Set(((await response.json()) as { data?: Array<{ domain: string }> }).data?.map((item) => item.domain));
      const missing = this.products.flatMap((product) => (product.publish.type === 'hostinger' && !domains.has(product.publish.domain) ? [product.name] : []));
      if (missing.length) throw new Error(`Esa cuenta no tiene: ${missing.join(', ')}.`);
      await this.options.storeToken('hostinger', key); return { message: 'Hostinger conectado.', restart: false };
    }
    if (id === 'google') {
      if (!isGoogleFeed(key)) throw new Error('Esa no es la dirección secreta. Empieza por https://calendar.google.com/calendar/ical/ y termina en basic.ics.');
      await readGoogleFeed(key, this.fetchImpl); await this.options.storeToken('google-calendar', key); this.options.calendarConnected('google');
      return { message: 'Google Calendar conectado.', restart: false };
    }
    if (id === 'vercel') {
      if (!(await probe('https://api.vercel.com/v2/teams?limit=1', bearer)).ok) throw new Error('Vercel no aceptó la clave.');
      await this.options.storeToken('vercel', key); return { message: 'Vercel conectado.', restart: false };
    }
    if (id === 'home') {
      const clientId = text('account'), home = await homeSetup(), single = home.isTuyaKey(key);
      if (!single && key.startsWith('sk-')) throw new Error('Esa clave no es de una región de Tuya que Janus conozca. Cópiala otra vez entera.');
      if (!single && !clientId) throw new Error('Esa no es la clave de tuya.ai: empieza por «sk-». Si usas un proyecto de Tuya, falta el Access ID.');
      if (!single && !/^[a-z0-9]{10,64}$/i.test(clientId)) throw new Error('El Access ID no está completo.');
      const known = home.readInventory(home.homePaths().inventory), found = await (single ? home.connectTuyaKey({ key, known, fetchImpl: this.fetchImpl }) : home.connectTuya({ clientId, secret: key, known, fetchImpl: this.fetchImpl }));
      home.saveHome(found);
      return { message: `Casa conectada: ${found.devices.length} ${found.devices.length === 1 ? 'aparato' : 'aparatos'}. ${found.devices.map((item) => item.name).join(', ')}.`, restart: true };
    }
    if (id === 'meta' || id === 'threads') {
      if (!this.options.connectSocial) throw new Error('Las redes no están disponibles en este dispositivo.');
      return { message: await this.options.connectSocial(id, key, text('account')), restart: false };
    }
    const tablet = new URL('../../scripts/tablet/', import.meta.url);
    if (id === 'voice') {
      const voice = await import(new URL('connect-voice.mjs', tablet).href) as { findVoices: (key: string, fetchImpl: typeof fetch) => Promise<{ melanie: string; jean: string }>; connectVoice: (input: Record<string, unknown>) => Promise<unknown> };
      await voice.connectVoice({ ...(await voice.findVoices(key, this.fetchImpl)), key, fetchImpl: this.fetchImpl });
      return { message: 'Voces comprobadas: Melanie y la tuya.', restart: true };
    }
    const response = await probe('https://api.anthropic.com/v1/models?limit=100', { 'x-api-key': key, 'anthropic-version': '2023-06-01' }); if (!response.ok) throw new Error('Anthropic no aceptó la clave.');
    // Se prueba con una respuesta real mínima: una clave válida sin saldo no sirve para conversar.
    const models = ((await response.json()) as { data?: Array<{ id: string }> }).data?.map((item) => item.id) ?? [];
    const candidates = [...new Set([models.find((name) => name.includes('opus')), models.find((name) => name.includes('sonnet')), models[0]])].filter((name): name is string => Boolean(name));
    let model = '', refused = 'Esa cuenta no tiene ningún modelo disponible.';
    for (const candidate of candidates) {
      const trial = await this.fetchImpl('https://api.anthropic.com/v1/messages', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(60_000), headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: candidate, max_tokens: 1024, messages: [{ role: 'user', content: 'Responde solo: sí' }] }) }).catch(() => { throw new Error('No hubo respuesta por Internet. Inténtalo de nuevo.'); });
      if (trial.ok) { model = candidate; break; }
      if (/credit|billing/i.test(await trial.text())) refused = 'La clave es correcta, pero la cuenta de Anthropic no tiene saldo.';
    }
    if (!model) throw new Error(refused);
    const file = resolve(process.env.JANUS_ENV_FILE || join(process.env.JANUS_SECRETS_DIR || join(process.env.HOME || homedir(), 'janus-secrets'), 'janus.env'));
    if (!existsSync(file)) throw new Error('Falta la configuración de Janus en este dispositivo.');
    const { setEnvValue } = await import(new URL('configure-local.mjs', tablet).href) as { setEnvValue: (text: string, name: string, value: string) => string };
    const temp = `${file}.${randomUUID()}.tmp`;
    writeFileSync(temp, setEnvValue(setEnvValue(readFileSync(file, 'utf8'), 'JANUS_ANTHROPIC_API_KEY', key), 'JANUS_ANTHROPIC_MODEL', model), { mode: 0o600, flag: 'wx' }); renameSync(temp, file);
    return { message: 'Conversación libre conectada.', restart: true };
  }
}

interface HomeSetup {
  homePaths: () => { inventory: string }; readInventory: (file: string) => unknown[]; saveHome: (found: object) => void;
  isTuyaKey: (key: string) => boolean; connectTuyaKey: (input: Record<string, unknown>) => Promise<{ devices: Array<{ name: string }> }>;
  connectTuya: (input: Record<string, unknown>) => Promise<{ devices: Array<{ name: string }> }>; connectTv: (input: Record<string, unknown>) => Promise<object>;
}
/** El mismo alta de la casa que en Termux; se carga solo al usarla. */
const homeSetup = async () => await import(new URL('../../scripts/tablet/connect-home.mjs', import.meta.url).href) as HomeSetup;

/** Solo se reinicia si el supervisor de la tablet lo va a levantar de nuevo; si no, se pide hacerlo a mano. */
export function supervised(env: NodeJS.ProcessEnv = process.env, parent = process.ppid): boolean {
  try { return readFileSync(join(env.JANUS_DATA_DIR || join(env.HOME || homedir(), 'janus-data'), 'janus.lock', 'child'), 'utf8').trim() === String(parent); } catch { return false; }
}
