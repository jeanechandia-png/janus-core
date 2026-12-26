/** Datos del día con su fuente. Puro: entiende la pregunta, lee lo descargado y redacta; el anfitrión descarga. */
export const SOURCES = {
  rates: { name: 'Banco Central Europeo', url: 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml' },
  news: {
    es: [{ name: 'BBC News Mundo', url: 'https://feeds.bbci.co.uk/mundo/rss.xml' }, { name: 'DW', url: 'https://rss.dw.com/xml/rss-sp-all' }],
    nl: [{ name: 'la NOS, en neerlandés', url: 'https://feeds.nos.nl/nosnieuwsalgemeen' }],
  },
} as const;
export type NewsPlace = keyof typeof SOURCES.news;
export type InfoIntent = { type: 'news'; place: NewsPlace } | { type: 'rate'; from: string; to: string; amount: number };
export interface Rates { date: string; perEuro: Readonly<Record<string, number>> }

const COINS: ReadonlyArray<readonly [string, RegExp, string, string]> = [
  ['EUR', /^euros?$|^€$/, 'euro', 'euros'], ['CAD', /^dolar(?:es)? canadienses?$/, 'dólar canadiense', 'dólares canadienses'], ['AUD', /^dolar(?:es)? australianos?$/, 'dólar australiano', 'dólares australianos'],
  ['USD', /^dolar(?:es)?(?: (?:americanos?|estadounidenses?))?$|^\$$/, 'dólar', 'dólares'], ['GBP', /^libras?(?: esterlinas?)?$/, 'libra esterlina', 'libras esterlinas'], ['CHF', /^francos?(?: suizos?)?$/, 'franco suizo', 'francos suizos'],
  ['COP', /^pesos?(?: colombianos?)?$/, 'peso colombiano', 'pesos colombianos'], ['MXN', /^pesos? mexicanos?$/, 'peso mexicano', 'pesos mexicanos'], ['BRL', /^real(?:es)?(?: brasilenos?)?$/, 'real brasileño', 'reales brasileños'],
  ['JPY', /^yen(?:es)?$/, 'yen', 'yenes'], ['CNY', /^yuan(?:es)?$/, 'yuan', 'yuanes'], ['TRY', /^liras?(?: turcas?)?$/, 'lira turca', 'liras turcas'],
];
const plain = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const coin = (said: string): string | null => COINS.find(([, pattern]) => pattern.test(said.trim()))?.[0] ?? null;
const named = (code: string, many: boolean): string => { const found = COINS.find(([id]) => id === code)!; return many ? found[3] : found[2]; };
const amountOf = (raw: string): number => Number(/\.\d{3}(?:\D|$)/.test(raw) || raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw);
const write = (value: number): string => new Intl.NumberFormat('es-ES', { minimumFractionDigits: value < 1 ? 4 : 2, maximumFractionDigits: value < 1 ? 4 : 2, useGrouping: true }).format(value);

export function parseInfoIntent(command: string): InfoIntent | null {
  const said = plain(command).replace(/[¿?¡!.]+(?=\s|$)|[¿¡]/g, '').replace(/\s+/g, ' ').trim()
    .replace(/^(?:(?:hola|oye) )?(?:janus[ ,:]+)?(?:por favor[ ,]+)?/, '').replace(/[ ,]+(?:por favor|janus)$/, '');
  if (!said || said.length > 120) return null;
  const news = said.match(/^(?:(?:dame|dime|lee|leeme|cuentame|quiero|ponme|busca|resume|resumeme) )?(?:(?:que|cuales son las|las|los|hay|algunas) )*(?:ultimas )?(?:noticias|titulares)(?: (?:hay|tenemos))?(?: (?:de |del )?(?:hoy|ahora|el dia|dia|mundo|la manana))*(?: (?:de|en) (?:los )?(holanda|paises bajos|aqui))?(?: hoy)?$/)
    ?? said.match(/^que (?:esta pasando|pasa|ha pasado)(?: hoy)? en (?:el mundo|los (paises bajos)|(holanda))(?: hoy)?$/);
  if (news) return { type: 'news', place: news[1] || news[2] ? 'nl' : 'es' };
  const clean = said.replace(/ (?:hoy|ahora)$/, '');
  const swap = clean.match(/^(?:(?:a )?cuantos? (?:son|es|valen|vale)|convierte(?:me)?|cambia(?:me)?|pasa(?:me)?|a cuanto equivalen) ([\d.,]+) ?(.+?) (?:en|a) (.+)$/) ?? clean.match(/^([\d.,]+) ?(.+?) (?:en|a) (.+)$/);
  if (swap) { const from = coin(swap[2]!), to = coin(swap[3]!), amount = amountOf(swap[1]!); return from && to && from !== to && amount > 0 && amount < 1e12 ? { type: 'rate', from, to, amount } : null; }
  const worth = clean.match(/^(?:(?:dime |cual es )?(?:a )?(?:cuanto (?:vale|esta|cuesta)|como esta|el (?:cambio|precio|valor) (?:de|del)|(?:cambio|precio|valor) (?:de|del)|cotizacion del?)) (?:el |la |un |una )?(.+?)(?: (?:en|a|con el|frente al) (.+))?$/);
  if (!worth) return null;
  const from = coin(worth[1]!); if (!from) return null;
  const to = worth[2] ? coin(worth[2]) : from === 'EUR' ? 'USD' : 'EUR';
  return to && to !== from ? { type: 'rate', from, to, amount: 1 } : null;
}

export function parseRates(xml: string): Rates | null {
  const date = xml.match(/time=['"](\d{4}-\d{2}-\d{2})['"]/)?.[1], perEuro: Record<string, number> = { EUR: 1 };
  for (const [tag] of xml.matchAll(/<Cube\b[^>]*>/g)) {
    const code = tag.match(/currency=['"]([A-Z]{3})['"]/)?.[1], rate = Number(tag.match(/rate=['"]([\d.]+)['"]/)?.[1]);
    if (code && Number.isFinite(rate) && rate > 0) perEuro[code] = rate;
  }
  return date && Object.keys(perEuro).length > 5 ? { date, perEuro } : null;
}

export function rateReply({ from, to, amount }: Extract<InfoIntent, { type: 'rate' }>, rates: Rates): string {
  const missing = [from, to].find((code) => !rates.perEuro[code]);
  if (missing) return `El Banco Central Europeo no publica el cambio del ${named(missing, false)}, así que no te doy una cifra sin fuente oficial.`;
  const result = (amount / rates.perEuro[from]!) * rates.perEuro[to]!, day = new Date(`${rates.date}T12:00:00Z`).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const start = amount === 1 ? `${/^(?:libra|lira)/.test(named(from, false)) ? 'Una' : 'Un'} ${named(from, false)}` : `${new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2, useGrouping: true }).format(amount)} ${named(from, true)}`;
  return `${start} ${amount === 1 ? 'vale' : 'son'} ${write(result)} ${named(to, true)}. Es el cambio oficial del Banco Central Europeo del ${day}; tu banco puede cobrar otro.`;
}

const entities: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (text: string): string => text.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1')
  .replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w+));/gi, (all, dec: string, hex: string, name: string) => { const code = dec ? Number(dec) : hex ? parseInt(hex, 16) : 0; return code ? (code <= 0x10ffff ? String.fromCodePoint(code) : '') : entities[name?.toLowerCase()] ?? all; })
  .replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

export function parseHeadlines(xml: string, limit = 5): string[] {
  const titles: string[] = [];
  for (const [, item] of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/g)) {
    const title = decode(item!.match(/<title\b[^>]*>([\s\S]*?)<\/title>/)?.[1] ?? '').slice(0, 180);
    if (title.length > 8 && !titles.includes(title)) titles.push(title); if (titles.length === limit) break;
  }
  return titles;
}
export const newsReply = (source: string, titles: readonly string[]): string => `Titulares de ${source}: ${titles.map((title) => title.replace(/[.\s]+$/, '')).join('. ')}.`;
