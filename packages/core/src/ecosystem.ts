/**
 * El ecosistema de InfinitySeed Group para JANUS: qué productos existen, dónde viven y qué órdenes se entienden.
 * Puro: sin red y sin modelo. La lectura y los cambios los hace packages/adapters/src/ecosystem-tool-adapter.ts.
 */
export type EcosystemPublish =
  | { type: 'hostinger'; domain: string }
  | { type: 'vercel'; project: string }
  | { type: 'manual'; note: string };

export interface EcosystemProduct {
  id: string;
  name: string;
  icon: string;
  kind: string;
  aliases: string[];
  url: string;
  repo?: string;
  branch?: string;
  /** Carpetas del repositorio con los textos de ESTE producto. Sin valor: todo el repositorio. */
  paths?: string[];
  /** Carpetas que comparte con otro producto: se avisa antes de cambiar. */
  sharedPaths?: string[];
  publish: EcosystemPublish;
}

export type EcosystemOrder =
  | { type: 'status'; productId: string | null }
  | { type: 'open' | 'refresh' | 'release' | 'undo'; productId: string }
  | { type: 'change'; productId: string; from: string; to: string }
  | { type: 'ask'; message: string };

const DOMAIN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function validateEcosystem(value: unknown): EcosystemProduct[] {
  const products = (value as { schemaVersion?: number; products?: unknown })?.products;
  if ((value as { schemaVersion?: number })?.schemaVersion !== 1 || !Array.isArray(products) || !products.length) throw new Error('ecosystem config is invalid');
  const ids = new Set<string>(), aliases = new Set<string>();
  for (const item of products as EcosystemProduct[]) {
    const bad = (reason: string): never => { throw new Error(`ecosystem product ${item?.id ?? '?'}: ${reason}`); };
    if (!/^[a-z0-9-]{2,40}$/.test(item?.id ?? '') || ids.has(item.id)) bad('id');
    ids.add(item.id);
    if (!item.name?.trim() || !item.kind?.trim() || !item.icon || !Array.isArray(item.aliases) || !item.aliases.length) bad('name');
    for (const alias of item.aliases) { if (alias !== plain(alias) || aliases.has(alias)) bad(`alias ${alias}`); aliases.add(alias); }
    const url = new URL(item.url);
    if (url.protocol !== 'https:' || url.username || url.password) bad('url');
    if (item.repo !== undefined && (!/^[\w.-]+\/[\w.-]+$/.test(item.repo) || !item.branch || /[\s~^:?*[\\]|\.\./.test(item.branch))) bad('repo');
    for (const path of [...(item.paths ?? []), ...(item.sharedPaths ?? [])]) if (path.startsWith('/') || path.includes('..')) bad('paths');
    const publish = item.publish;
    if (publish?.type === 'hostinger' ? !DOMAIN.test(publish.domain) : publish?.type === 'vercel' ? !/^[a-z0-9._-]{1,100}$/.test(publish.project) : publish?.type !== 'manual' || !publish.note?.trim()) bad('publish');
  }
  return products as EcosystemProduct[];
}

/** Minúsculas, sin acentos ni signos: para reconocer nombres dichos en voz alta. */
export function plain(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ]+/g, ' ').trim();
}

const GENERIC = /(?:^| )(?:web|pagina)(?: |$)/;
/** El producto nombrado y la frase sin su nombre (en su forma original, para no tocar los textos que se cambian). */
export function findProduct(text: string, products: readonly EcosystemProduct[]): EcosystemProduct | null {
  const said = ` ${plain(text)} `;
  let best: { product: EcosystemProduct; length: number } | null = null;
  for (const product of products) for (const alias of product.aliases) {
    // «la web», «la página principal» solo nombran un producto si no se dijo otro: «la web de APG» es APG.
    const length = GENERIC.test(alias) ? 0.5 : alias.length;
    if (said.includes(` ${alias} `) && length > (best?.length ?? 0)) best = { product, length };
  }
  return best?.product ?? null;
}

const LEAD = /^(?:(?:hola|oye|ok|okey|vale|bueno|por favor)[\s,]+)*(?:janus|yanus|jano)?[\s,.:]*(?:por favor[\s,]+)?/i;
const ALL = /\b(?:ecosistema|todo mi ecosistema|mis (?:productos|webs|paginas|landings|sitios|proyectos en linea)|(?:todas|todos) (?:las|los|mis) (?:webs|paginas|landings|sitios|productos))\b/;
const DOWN = /^(?:hay )?(?:algo|que|cual|alguna (?:web|pagina)|algun (?:sitio|producto))(?: (?:esta|hay|se ha))? ?(?:caid[oa]|apagad[oa]|fuera de linea|sin funcionar)$/;
const STATUS = /^(?:como (?:esta|estan|va|van|anda|andan|sigue|siguen)|(?:dame |dime )?(?:el )?estado|revisa|comprueba|verifica|(?:esta|estan) (?:caid|funcionando|en linea|activ|bien)|funciona|funcionan|que (?:productos|webs|paginas) (?:tengo|hay|conoces)|que conoces|reconoces|muestrame (?:mi|el|mis|todo)|ensename (?:mi|el|mis|todo)|lista)\b/;
const OPEN = /^(?:abre(?:me)?|abrir|muestrame|ensename|llevame a|entra en|quiero ver)\b/;
const REFRESH = /^(?:limpia|vacia|borra|refresca|actualiza|renueva) (?:la |el )?(?:cache|memoria)\b/;
const RELEASE = /^(?:publica|vuelve a publicar|republica|despliega|lanza)\b/;
const UNDO = /^(?:deshaz|deshacer|revierte|anula|vuelve atras)\b.*\b(?:cambio|ultimo)\b/;
const CHANGE = /^(?:(?:en|dentro de)\s.+?[\s,]+)?(?:cambia(?:me)?|cambiar|reemplaza|sustituye|corrige|modifica|donde (?:dice|pone))\b/;
const QUOTED = /[«“"']([^«»“”"]+?)[»”"'](?=[\s,.;:!?]|$)/g;

/** Quita «en RutaGo», «de la web de APG»… del borde del texto dictado, sin tocar el interior. */
function trimProduct(value: string, product: EcosystemProduct): string {
  let out = value.trim().replace(/^[\s,.;:]+|[\s,;:]+$/g, '');
  const words = out.split(/\s+/);
  for (let size = Math.min(8, words.length - 1); size > 0; size -= 1) {
    const tail = plain(words.slice(-size).join(' '));
    if (product.aliases.some((alias) => new RegExp(`^(?:en|de|para|dentro de) (?:la |el |mi )?(?:(?:web|pagina|landing|sitio)(?: principal)? (?:de |del )?)?(?:la |el )?${alias}$`).test(tail))) { out = words.slice(0, -size).join(' '); break; }
  }
  return out.replace(/[\s,;:]+$/, '').trim();
}

const FILLER = /^(?:la|el|mi|mis|los|las|lo|web|webs|pagina|landing|sitio|sitios|producto|proyecto|principal|de|del|en|un|una|a|ahora|hoy|esta|estan|linea|internet|online|vivo|por|favor|funcionando|funciona|caido|caida|activo|activa|bien|si|todo|version|nueva|otra|vez|cache|memoria|cliente|online|que|tal)$/;
/** La orden habla solo del producto: «cómo va el contrato de APG» no pregunta por la web de APG. */
function onlyProduct(text: string, verb: RegExp, product: EcosystemProduct): boolean {
  const alias = [...product.aliases].sort((a, b) => b.length - a.length).find((item) => ` ${text} `.includes(` ${item} `));
  if (!alias) return false;
  return ` ${text} `.replace(` ${alias} `, ' ').trim().replace(verb, ' ').split(' ').every((word) => !word || FILLER.test(word));
}

export function parseEcosystemOrder(raw: string, products: readonly EcosystemProduct[], options: { isKnowledgeChange?: (command: string) => boolean } = {}): EcosystemOrder | null {
  const command = raw.trim().replace(LEAD, '').trim();
  if (!command || command.length > 600) return null;
  const text = plain(command);

  if (CHANGE.test(text)) {
    let product = findProduct(command, products);
    const quoted = [...command.matchAll(QUOTED)].map((match) => match[1]!.trim()).filter(Boolean);
    // El producto se busca fuera del texto que se cambia: ese texto puede nombrar a otro producto.
    if (quoted.length === 2) product = findProduct(command.replace(QUOTED, ' · '), products);
    else product = findProduct(command.match(/^(?:en|dentro de)\s+(.+?)[\s,]+(?:c[aá]mbia|cambiar|reemplaza|sustituye|corrige|modifica|donde)/i)?.[1] ?? '', products) ?? products.find((item) => trimProduct(command, item) !== command.replace(/^[\s,.;:]+|[\s,;:]+$/g, '').trim()) ?? product;
    if (!product) return quoted.length === 2 ? { type: 'ask', message: `¿En qué producto? Tengo: ${products.map((item) => item.name).join(', ')}.` } : null;
    const target = product;
    if (quoted.length === 2) return { type: 'change', productId: product.id, from: quoted[0]!, to: quoted[1]! };
    // Precios, horarios y servicios de los asistentes tienen su propio circuito validado: no se roban aquí.
    if (options.isKnowledgeChange?.(command)) return null;
    const body = command.replace(/^(?:(?:en|dentro de)\s.+?[\s,]+)?(?=(?:c[aá]mbia|cambiar|reemplaza|sustituye|corrige|modifica|donde)\b)/i, '')
      .replace(/^(?:c[aá]mbia(?:me)?|cambiar|reemplaza|sustituye|corrige|modifica)\s+/i, '');
    const parts = body.split(/^donde (?:dice|pone)\s+|[\s,]+(?:pon|que diga|escribe)\s+|\s+por\s+/i).map((part) => trimProduct(part, target)).filter(Boolean);
    const clean = (value: string) => value.replace(/^(?:el texto|la frase|el t[ií]tulo|la palabra)\s+(?:que dice\s+|de\s+)?/i, '').trim();
    if (parts.length === 2 && clean(parts[0]!) && clean(parts[1]!)) return { type: 'change', productId: product.id, from: clean(parts[0]!), to: clean(parts[1]!) };
    return { type: 'ask', message: `Dime el texto exacto que ves y el nuevo. Por ejemplo: «en ${product.name} cambia "Reserva ahora" por "Pide tu cita"».` };
  }
  const product = findProduct(command, products);
  if (UNDO.test(text)) return product ? { type: 'undo', productId: product.id } : null;
  if (REFRESH.test(text)) return product && onlyProduct(text, REFRESH, product) ? { type: 'refresh', productId: product.id } : null;
  if (DOWN.test(text)) return { type: 'status', productId: null };
  if (RELEASE.test(text)) return product && onlyProduct(text, RELEASE, product) ? { type: 'release', productId: product.id } : null;
  if (STATUS.test(text)) {
    if (ALL.test(text)) return { type: 'status', productId: null };
    if (product && !OPEN.test(text) && onlyProduct(text, STATUS, product)) return { type: 'status', productId: product.id };
  }
  if (OPEN.test(text)) {
    if (ALL.test(text)) return { type: 'status', productId: null };
    if (product && onlyProduct(text, OPEN, product)) return { type: 'open', productId: product.id };
  }
  return null;
}

/** Textos que se pueden cambiar sin romper código: una frase visible, nunca una palabra suelta que pueda ser una instrucción. */
export function checkChangeText(from: string, to: string): string | null {
  if (from === to) return 'El texto nuevo es igual al que ya está.';
  if (from.length < 4 || from.length > 400 || to.length > 400 || !to.trim()) return 'El texto debe tener entre 4 y 400 caracteres.';
  if (/[<>"`\\{}&\n\r\u0000-\u001f]/.test(from + to)) return 'Solo puedo cambiar texto normal, sin símbolos de programación (< > { } & \\ ").';
  if (/^[\w./#-]+$/.test(from)) return 'Dime la frase completa, no una sola palabra: así no toco nada que no debo.';
  return null;
}
