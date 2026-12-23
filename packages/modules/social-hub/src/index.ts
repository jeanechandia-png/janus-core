/**
 * Redes sociales: qué cuentas hay, cuáles siguen abiertas, cuáles se cerraron y qué se va a publicar.
 * Pieza pura: no llama a nadie ni guarda nada. Una cuenta de la que no se sabe el estado queda «por confirmar».
 */
export type SocialPlatform = 'facebook' | 'instagram' | 'threads' | 'tiktok' | 'youtube' | 'linkedin' | 'x' | 'other';
export type SocialState = 'current' | 'closed' | 'unconfirmed';
export interface SocialAccount {
  id: string; platform: SocialPlatform; name: string; url: string; handle?: string; brand: string; state: SocialState;
  /** Día en que se abrió, si el dueño lo dice. */
  opened?: string;
  /** Día en que se cerró, si el dueño lo dice. */
  closed?: string;
  /** Día en que el enlace quedó guardado: no es la fecha de apertura. */
  saved?: string;
}
export interface SocialPost { targets: string[]; text: string; link?: string; image?: string }

export const PLATFORM_NAMES: Readonly<Record<SocialPlatform, string>> = { facebook: 'Facebook', instagram: 'Instagram', threads: 'Threads', tiktok: 'TikTok', youtube: 'YouTube', linkedin: 'LinkedIn', x: 'X', other: 'Web' };
/** Límites oficiales de texto (Threads: 500; Instagram: 2.200). Facebook: tope propio de esta pieza. */
export const TEXT_LIMITS: Readonly<Partial<Record<SocialPlatform, number>>> = { threads: 500, instagram: 2200, facebook: 20_000 };

const HOSTS: ReadonlyArray<[RegExp, SocialPlatform]> = [
  [/^(?:[a-z-]+\.)?facebook\.com$|^fb\.com$|^fb\.me$/, 'facebook'], [/^(?:www\.)?instagram\.com$/, 'instagram'], [/^(?:www\.)?threads\.(?:com|net)$/, 'threads'],
  [/^(?:[a-z]+\.)?tiktok\.com$/, 'tiktok'], [/^(?:www\.|m\.)?youtube\.com$|^youtu\.be$/, 'youtube'], [/^(?:[a-z]+\.)?linkedin\.com$/, 'linkedin'], [/^(?:www\.|mobile\.)?(?:x|twitter)\.com$/, 'x'],
];
const TRACKING = /^(mibextid|igshid|igsh|stkn|fbclid|ref|ref_src|si|utm_[a-z]+)$/i;
const stamp = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const validDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(stamp(value)) && new Date(stamp(value)).toISOString().slice(0, 10) === value;
const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Reconoce la red y el nombre de la cuenta a partir del enlace y le quita el rastreo. */
export function readSocialUrl(raw: string): { platform: SocialPlatform; url: string; handle?: string } {
  const text = raw.trim();
  let url: URL; try { url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`); } catch { throw new Error('Ese enlace no es válido.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !/\.[a-z]{2,}$/i.test(url.hostname) || url.href.length > 500) throw new Error('Ese enlace no es válido.');
  for (const key of [...url.searchParams.keys()]) if (TRACKING.test(key)) url.searchParams.delete(key);
  url.hash = '';
  const platform = HOSTS.find(([host]) => host.test(url.hostname.toLowerCase()))?.[1] ?? 'other';
  const first = decodeURIComponent(url.pathname.split('/').filter(Boolean)[0] ?? '');
  const handle = platform === 'other' || platform === 'linkedin' || /^(share|profile\.php|p|reel|reels|watch|channel|groups|people|pages|stories|post)$/i.test(first) ? '' : first.replace(/^@/, '');
  return { platform, url: url.toString(), ...(/^[\w.-]{1,60}$/.test(handle) ? { handle } : {}) };
}

const text = (value: unknown, max: number, label: string): string => {
  const clean = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  if (clean.length > max) throw new Error(`${label}: como mucho ${max} caracteres.`);
  return clean;
};
const day = (value: unknown, label: string, today: string): string | undefined => {
  if (value === undefined || value === null || value === '') return undefined;
  if (!validDay(value)) throw new Error(`${label}: fecha no válida.`);
  if (value > today) throw new Error(`${label}: no puede ser una fecha futura.`);
  return value;
};

/** Junta lo que había con lo que el dueño escribe. Un campo que no viene se queda como estaba. */
export function mergeAccount(before: SocialAccount | undefined, input: Record<string, unknown>, id: string, today: string): SocialAccount {
  const link = input.url === undefined && before ? { platform: before.platform, url: before.url, ...(before.handle ? { handle: before.handle } : {}) } : readSocialUrl(String(input.url ?? ''));
  const name = input.name === undefined ? before?.name ?? '' : text(input.name, 80, 'Nombre');
  const state = input.state === undefined ? before?.state ?? 'current' : input.state;
  if (state !== 'current' && state !== 'closed' && state !== 'unconfirmed') throw new Error('Elige si la cuenta está abierta o cerrada.');
  const opened = 'opened' in input ? day(input.opened, 'Abierta desde', today) : before?.opened;
  const closed = state === 'closed' ? ('closed' in input ? day(input.closed, 'Cerrada el', today) : before?.closed) : undefined;
  if (opened && closed && closed < opened) throw new Error('No puede cerrarse antes de abrirse.');
  return { id, ...link, name: name || (link.handle ? `@${link.handle}` : PLATFORM_NAMES[link.platform]), brand: input.brand === undefined ? before?.brand ?? '' : text(input.brand, 60, 'Marca'), state,
    ...(opened ? { opened } : {}), ...(closed ? { closed } : {}), ...(before?.saved ? { saved: before.saved } : before ? {} : { saved: today }) };
}

const when = (item: SocialAccount) => (item.state === 'closed' ? item.closed ?? item.opened ?? item.saved : item.opened ?? item.saved) ?? '';
/** Orden cronológico, lo más reciente primero. Las cerradas van siempre aparte. */
export function chronological(accounts: readonly SocialAccount[]): { open: SocialAccount[]; closed: SocialAccount[] } {
  const sorted = [...accounts].sort((a, b) => when(b).localeCompare(when(a)) || a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name));
  return { open: sorted.filter((item) => item.state !== 'closed'), closed: sorted.filter((item) => item.state === 'closed') };
}

const publicUrl = (value: unknown, label: string): string | undefined => {
  const raw = typeof value === 'string' ? value.trim() : ''; if (!raw) return undefined;
  let url: URL; try { url = new URL(raw); } catch { throw new Error(`${label}: la dirección no es válida.`); }
  if (url.protocol !== 'https:' || url.username || url.password || raw.length > 2000) throw new Error(`${label}: tiene que empezar por https://`);
  return url.toString();
};
/** Comprueba una publicación contra las cuentas elegidas antes de enseñarla al dueño. No publica. */
export function checkPost(input: Record<string, unknown>, channels: ReadonlyArray<{ id: string; platform: SocialPlatform }>): SocialPost {
  const body = typeof input.text === 'string' ? input.text.replace(/\r\n/g, '\n').trim() : '';
  const targets = [...new Set(Array.isArray(input.targets) ? input.targets.map(String) : [])];
  if (!targets.length) throw new Error('Elige al menos una cuenta.');
  const chosen = targets.map((id) => { const found = channels.find((item) => item.id === id); if (!found) throw new Error('Esa cuenta no está conectada.'); return found; });
  const link = publicUrl(input.link, 'Enlace'), image = publicUrl(input.image, 'Foto');
  if (!body && !image) throw new Error('Escribe el texto.');
  for (const item of chosen) {
    const full = item.platform !== 'facebook' && link ? `${body}\n${link}` : body, limit = TEXT_LIMITS[item.platform] ?? 0, size = [...full].reduce((sum, char) => sum + (/\p{Extended_Pictographic}/u.test(char) ? new TextEncoder().encode(char).length : 1), 0);
    if (!limit) throw new Error(`Todavía no puedo publicar en ${PLATFORM_NAMES[item.platform]}.`);
    if (size > limit) throw new Error(`${PLATFORM_NAMES[item.platform]} admite ${limit} caracteres y este texto tiene ${size}.`);
    if (item.platform === 'instagram' && !image) throw new Error('Instagram necesita una foto: pega la dirección pública de un JPG.');
    if (item.platform !== 'facebook' && !body) throw new Error('Escribe el texto.');
  }
  return { targets, text: body, ...(link ? { link } : {}), ...(image ? { image } : {}) };
}

export type SocialIntent = { type: 'status'; platform?: SocialPlatform } | { type: 'draft'; platform?: SocialPlatform; text: string };
const said = (command: string): SocialPlatform | undefined => (Object.keys(PLATFORM_NAMES) as SocialPlatform[]).find((key) => key !== 'other' && key !== 'x' && new RegExp(`\\b${key}\\b`).test(plain(command)));
/** «Publica en Threads: …» deja un borrador; «¿cómo van mis redes?» da el estado. Lo demás no es de esta pieza. */
export function parseSocialIntent(command: string): SocialIntent | null {
  const clean = command.trim(), short = plain(clean).replace(/[¿?¡!]/g, ' ').replace(/\s+/g, ' ').trim(), platform = said(clean);
  const draft = clean.match(/^\s*(?:janus[,\s]+)?(?:publica|prepara una publicaci[oó]n|sube)\s+(?:esto\s+)?en\s+(?:mi\s+|mis\s+|el\s+)?(facebook|instagram|threads|redes(?: sociales)?)(?:\s+esto)?\s*[:,]\s*([\s\S]+)$/i);
  if (draft) { const target = plain(draft[1]!); return { type: 'draft', text: draft[2]!.trim().replace(/^[«"“]|[»"”]$/g, ''), ...(target.startsWith('redes') ? {} : { platform: target as SocialPlatform }) }; }
  if (/^(como (van|estan|va)|que tal|ensename|muestrame|abre|cuales son|dime)\b.*\bmis? (redes|instagram|facebook|threads)\b|^mis redes( sociales)?$|^cuantos seguidores\b/.test(short)) return { type: 'status', ...(platform ? { platform } : {}) };
  return null;
}
