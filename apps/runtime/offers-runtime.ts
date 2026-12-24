import { createHash } from 'node:crypto';
import type { FoundOffer } from '../../packages/adapters/src/offer-search-adapter.js';

/** Buscador de ofertas del dueño: su lista, lo último encontrado (se ve también sin Internet) y lo que las tiendas le mandan al correo. */
export interface OffersRuntimeOptions {
  load: () => string | null;
  save: (value: string) => void;
  /** Hoy, en la zona del dueño. */
  today: () => string;
  /** Hay clave para buscar en las tiendas. */
  ready: () => boolean;
  search: (product: string, today: string) => Promise<FoundOffer[]>;
  mail: () => Array<{ id: string; from: string; subject: string; at: string }>;
  now?: () => number;
}
export type OfferKind = 'grocery' | 'brand';
interface Watched { id: string; name: string; kind: OfferKind; at?: string; offers?: FoundOffer[] }
interface Saved { items: Watched[]; day: string; used: number; /** Tallas del dueño por marca. */ sizes?: Record<string, string> }
export type OfferIntent = { type: 'search' | 'add'; name: string } | { type: 'list' } | { type: 'size'; brand: string; size: string };

const MAX_ITEMS = 40, DAILY = 15;
const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const euros = (value: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(value / 100);
const day = (at: string) => new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long' }).format(new Date(at));
function productName(value: unknown): string {
  const name = typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f<>"«»“”]+/g, ' ').replace(/\s+/g, ' ').trim() : '';
  if (name.length < 2 || name.length > 80) throw new Error('Escribe el producto o la marca, por ejemplo «zapatillas Nike».');
  return name;
}
/** Tiendas que se abren con la búsqueda hecha; no necesitan clave ni gastan nada. */
export function storeLinks(name: string, kind: OfferKind): Array<{ label: string; url: string }> {
  const q = encodeURIComponent(name), google = { label: 'Google Shopping', url: `https://www.google.com/search?tbm=shop&hl=es&gl=nl&q=${q}` };
  return kind === 'grocery' ? [{ label: 'Albert Heijn', url: `https://www.ah.nl/zoeken?query=${q}` }, google] : [google];
}
const SIZE = /^\d{1,3}(?:[.,]\d)?(?: (?:o|y) \d{1,3}(?:[.,]\d)?)?$|^(?:xxs|xs|s|m|l|xl|xxl|xxxl)$/i;
/** «zapatillas Nike» + su talla en Nike. Una talla ya escrita manda. */
export function withSize(name: string, sizes: Record<string, string> | undefined, word: string): string {
  const low = ` ${plain(name)} `, brand = Object.keys(sizes ?? {}).find((key) => low.includes(` ${plain(key)} `));
  return brand && !/\b(?:talla|maat|size)\b|\b(?:3[4-9]|4[0-9]|5[0-2])(?:[.,]5)?\b/.test(low) ? `${name} ${word} ${sizes![brand]}` : name;
}
export function parseOfferIntent(command: string): OfferIntent | null {
  const text = command.trim().replace(/[¿?¡!.]+/g, ' ').replace(/^\s*(?:(?:hola|oye|hey)[\s,]+)?(?:janus[\s,]+)?/i, '').replace(/\s+/g, ' ').trim(), low = plain(text);
  if (/^(?:que|hay|dime|ensename|muestrame|cuales son)?\s*(?:las |mis )?(?:nuevas )?(?:ofertas|descuentos)(?: (?:hay|tengo|de hoy|para mi|hay hoy|nuevas|de la semana))*$/.test(low)) return { type: 'list' };
  const wear = /^(?:mi talla (?:de|en) (.{2,30}?) es(?: la)?|en (.{2,30}?) (?:soy|uso|calzo|estoy en|llevo)(?: (?:la )?(?:talla )?)?) ?(.{1,12})$/.exec(plain(command.trim().replace(/[¿?¡!]+|\.$/g, ' ').replace(/^\s*(?:janus[\s,]+)?/i, '').replace(/\s+/g, ' ').trim()));
  if (wear && SIZE.test(wear[3]!)) return { type: 'size', brand: (wear[1] ?? wear[2])!.replace(/^./, (letter) => letter.toUpperCase()), size: wear[3]!.replace(/\./g, ',') };
  const find = /^(?:busca|buscame|encuentra|encuentrame|hay|mira(?: si hay)?|quiero)\s+(?:las |alguna |algun |la mejor |el mejor )?(?:ofertas?|descuentos?|precio)\s+(?:de|para|en|del)\s+(.{2,80})$/.exec(low);
  // plain() conserva la longitud de cada letra compuesta: se recorta por el final sobre el texto original en su forma compuesta.
  const tail = (match: RegExpExecArray) => text.normalize('NFC').slice(-match[1]!.length).trim();
  if (find) return { type: 'search', name: tail(find) };
  const add = /^(?:vigila|sigue|avisame de|anade|agrega|mete)\s+(?:las )?ofertas\s+(?:de|para)\s+(.{2,80})$/.exec(low); if (add) return { type: 'add', name: tail(add) };
  const put = /^(?:anade|agrega|mete|pon)\s+(.{2,80}?)\s+(?:a|en)\s+(?:mis |las )ofertas$/.exec(low);
  return put ? { type: 'add', name: text.normalize('NFC').slice(low.indexOf(put[1]!), low.indexOf(put[1]!) + put[1]!.length).trim() } : null;
}

export class OffersRuntime {
  private readonly now: () => number;
  private readonly busy = new Set<string>();
  constructor(private readonly options: OffersRuntimeOptions) { this.now = options.now ?? Date.now; }

  private state(): Saved { const raw = this.options.load(); return { items: [], day: '', used: 0, ...(raw ? JSON.parse(raw) as Partial<Saved> : {}) }; }
  private write(change: (state: Saved) => void): void { const state = this.state(); change(state); this.options.save(JSON.stringify(state)); }
  private left(state = this.state()): number { return state.day === this.options.today() ? Math.max(0, DAILY - state.used) : DAILY; }

  view() {
    const state = this.state(), today = this.options.today();
    return {
      ready: this.options.ready(), left: this.left(state), mail: this.options.mail(),
      items: state.items.map((item) => ({ ...item, offers: (item.offers ?? []).filter((offer) => !offer.until || offer.until >= today), links: storeLinks(withSize(item.name, state.sizes, 'maat').replace(/ o /g, ' '), item.kind) })),
      sizes: Object.entries(state.sizes ?? {}).map(([brand, size]) => ({ brand, size })),
    };
  }
  add(value: unknown, kind: unknown): Watched {
    const name = productName(value), id = createHash('sha256').update(plain(name)).digest('hex').slice(0, 12), old = this.state().items.find((item) => item.id === id); if (old) return old;
    const item: Watched = { id, name, kind: kind === 'grocery' ? 'grocery' : 'brand' };
    this.write((state) => { if (state.items.length >= MAX_ITEMS) throw new Error('La lista está llena. Quita algo antes.'); state.items.push(item); });
    return item;
  }
  /** Talla vacía: se quita. */
  size(brand: unknown, size: unknown): void {
    const name = productName(brand).slice(0, 30), value = typeof size === 'string' ? size.trim().replace(/\./g, ',').replace(/\s+/g, ' ') : '';
    if (value && !SIZE.test(value)) throw new Error('Escribe la talla así: 41 o 40,5. O una letra: M, L, XL.');
    this.write((state) => { const sizes = Object.fromEntries(Object.entries(state.sizes ?? {}).filter(([key]) => plain(key) !== plain(name))); if (value) { if (Object.keys(sizes).length >= 30) throw new Error('Ya hay demasiadas tallas.'); sizes[name] = value; } state.sizes = sizes; });
  }
  remove(id: string): void { this.write((state) => { state.items = state.items.filter((item) => item.id !== id); }); }

  /** Una búsqueda real, solo cuando el dueño la pide. Si falla, lo último encontrado se queda como estaba. */
  private async look(name: string, id: string): Promise<FoundOffer[]> {
    if (!this.options.ready()) throw new Error('Para que busque yo, conecta «Conversación libre» en ☰ → Conexiones. Mientras tanto, abre las tiendas con sus botones.');
    if (!this.left()) throw new Error(`Hoy ya he hecho ${DAILY} búsquedas, que es el tope para no gastar de más. Mañana sigo.`);
    if (this.busy.has(id)) throw new Error('Ya lo estoy buscando.');
    this.busy.add(id);
    try {
      const today = this.options.today(); this.write((state) => { state.used = state.day === today ? state.used + 1 : 1; state.day = today; });
      const offers = await this.options.search(withSize(name, this.state().sizes, 'en talla'), today);
      this.write((state) => { const item = state.items.find((one) => one.id === id); if (item) { item.offers = offers; item.at = new Date(this.now()).toISOString(); } });
      return offers;
    } finally { this.busy.delete(id); }
  }
  async search(id: string): Promise<FoundOffer[]> { const item = this.state().items.find((one) => one.id === id); if (!item) throw new Error('Eso ya no está en tu lista.'); return await this.look(item.name, id); }

  intent(command: string): OfferIntent | null { return parseOfferIntent(command); }
  async answer(intent: OfferIntent): Promise<string> {
    const say = (offers: readonly FoundOffer[]) => offers.slice(0, 5).map((offer) => `• ${offer.title}: ${euros(offer.priceMinor)}${offer.regularMinor ? ` (antes ${euros(offer.regularMinor)})` : ''} en ${offer.store}`).join('\n');
    if (intent.type === 'size') { this.size(intent.brand, intent.size); return `Hecho: en ${intent.brand}, talla ${intent.size}. La uso en cada búsqueda.`; }
    if (intent.type === 'add') { const item = this.add(intent.name, undefined); return `Hecho: «${item.name}» está en tus ofertas.`; }
    if (intent.type === 'search') {
      const item = this.add(intent.name, undefined);
      try { const offers = await this.look(item.name, item.id); return offers.length ? `Esto he encontrado de «${item.name}»:\n${say(offers)}\nConfirma el precio en la tienda; los enlaces están en Ofertas.` : `No he encontrado ninguna oferta comprobable de «${item.name}» ahora.`; }
      catch (error) { const kept = this.view().items.find((one) => one.id === item.id); return `${error instanceof Error ? error.message : 'No pude buscar ahora.'}${kept?.at && kept.offers.length ? `\nLo último que vi, el ${day(kept.at)}:\n${say(kept.offers)}` : ''}`; }
    }
    const view = this.view(), found = view.items.filter((item) => item.offers.length);
    const parts = [...found.slice(0, 4).map((item) => `${item.name} (visto el ${day(item.at!)}):\n${say(item.offers.slice(0, 2))}`), ...(view.mail.length ? [`En tu correo: ${view.mail.slice(0, 3).map((mail) => `${mail.from}: ${mail.subject}`).join('; ')}.`] : [])];
    return parts.join('\n') || 'Todavía no tengo ofertas guardadas. Dime, por ejemplo: «busca ofertas de zapatillas Nike».';
  }
}
