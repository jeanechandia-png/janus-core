import { createHash } from 'node:crypto';
import type { FamilyPlan } from '../../packages/adapters/src/plan-search-adapter.js';
import { PLANS_CHECKED, PLANS_SEED } from './plans-seed.js';
import type { DaySky } from './weather-runtime.js';

/** Planes con la niña del dueño: opción A y opción B con fecha, distancia, transporte, alojamiento, clima y coste. */
export interface PlansRuntimeOptions {
  load: () => string | null; save: (value: string) => void;
  today: () => string;
  /** Hora local: pasado el mediodía ya no se propone salir hoy. */
  hour?: () => number;
  ready: () => boolean;
  search: (input: { today: string; until: string; age?: number; lat: number; lon: number }) => Promise<FamilyPlan[]>;
  /** Lugar de casa y previsión por días, de la misma pieza que lleva el clima. */
  home: () => { place: string; lat: number; lon: number } | null;
  sky: () => Record<string, DaySky>;
  now?: () => number;
}
interface Saved { age?: number; plans: FamilyPlan[]; at?: string; tried?: string; day?: string; used?: number; gone: string[] }
export interface PlanView extends FamilyPlan { id: string; checked: string; km: number | null; day: string; dayWhy: string; totalMinor: number | null; stay: boolean; travel: string; links: Array<{ label: string; url: string }> }
const DAY = 86_400_000, WEEK = 7 * DAY, DAILY = 5, FAR_KM = 120, AHEAD = 45;
const add = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
const euros = (value: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: value % 100 ? 2 : 0 }).format(value / 100);
const spell = (date: string) => new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(Date.parse(`${date}T12:00:00Z`));
const idOf = (plan: FamilyPlan) => createHash('sha256').update(`${plan.title.toLowerCase()}|${plan.to}`).digest('hex').slice(0, 12);
/** Línea recta. La carretera siempre es algo más. */
export function kilometres(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return Math.round(12_742 * Math.asin(Math.sqrt(x)));
}
export type PlansIntent = { type: 'list' | 'search' };
export function parsePlansIntent(command: string): PlansIntent | null {
  const text = command.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[¿?¡!.,]/g, ' ').replace(/^\s*(?:(?:hola|oye|hey)\s+)?(?:janus\s+)?/, '').replace(/\s+/g, ' ').trim();
  const kid = '(?:con|para) (?:mi hija|la nina|la peque|mi nina|ella)', what = '(?:planes|actividades|festivales|fiestas|eventos|cosas)';
  if (new RegExp(`^(?:busca|buscame|encuentra) (?:nuev[ao]s )?${what}(?: \\w+){0,3} ${kid}(?: .{0,40})?$`).test(text)) return { type: 'search' };
  const when = '(?:el |este |esta )?(?:fin de semana|finde|sabado|domingo|vacaciones)';
  if (new RegExp(`^(?:(?:dime |busca |que )?(?:unos |algunos )?${what}(?: (?:hay|tenemos))? (?:para|de|en) ${when}|que (?:hago|hacemos|podemos hacer|puedo hacer|se puede hacer|hay)(?: para hacer)? ${when})$`).test(text)) return { type: 'list' };
  return new RegExp(`^(?:que ${what}(?: \\w+){0,3} ${kid}|(?:dime |ensename )?(?:los )?planes ${kid}|que (?:hago|hacemos|podemos hacer|puedo hacer) ${kid})(?: .{0,40})?$`).test(text) ? { type: 'list' } : null;
}

export class PlansRuntime {
  private readonly now: () => number;
  private busy = false;
  constructor(private readonly options: PlansRuntimeOptions) { this.now = options.now ?? Date.now; }
  private state(): Saved { const raw = this.options.load(); return { plans: [], gone: [], ...(raw ? JSON.parse(raw) as Partial<Saved> : {}) }; }
  private write(change: (state: Saved) => void): void { const state = this.state(); change(state); this.options.save(JSON.stringify(state)); }

  /** El mejor día que queda: abierto, y con la previsión a favor cuando ya la hay. Fuera de ella, fin de semana o vacaciones. */
  private bestDay(plan: FamilyPlan): { day: string; why: string } {
    const today = this.options.today(), sky = this.options.sky(), start = (this.options.hour?.() ?? 0) >= 13 && plan.to > today ? add(today, 1) : today, first = plan.from > start ? plan.from : start, days: string[] = [];
    for (let day = first; day <= plan.to && days.length < AHEAD; day = add(day, 1)) if (!plan.closed?.includes(day)) days.push(day);
    const free = days.filter((day) => [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay()) || (day >= '2026-12-19' && day <= '2027-01-03')), pool = free.length ? free : days, known = pool.filter((day) => sky[day]);
    if (!known.length) return { day: pool[0] ?? first, why: 'Todavía no hay previsión para ese día.' };
    const cost = (day: string) => { const item = sky[day]!; return plan.indoor ? item.wind / 4 : item.rain + Math.max(0, item.wind - 25) * 2 + Math.max(0, 5 - item.max) * 3; };
    const day = known.reduce((best, item) => (cost(item) < cost(best) ? item : best)), item = sky[day]!;
    return { day, why: `${item.min}° a ${item.max}°, lluvia ${item.rain} %, rachas de ${item.wind} km/h.${!plan.indoor && (item.rain >= 60 || item.wind >= 40) ? ' Mal día para estar fuera.' : ''}` };
  }
  private enrich(plan: FamilyPlan, checked: string, age: number | undefined): PlanView {
    const home = this.options.home(), km = home ? kilometres(home, plan) : null, { day, why } = this.bestDay(plan), stay = km !== null && km > FAR_KM, q = encodeURIComponent, to = q(plan.place);
    const free = plan.country === 'NL' && (age === undefined || (age >= 4 && age <= 11));
    const travel = !free ? 'Mira tren y coche en «Cómo llegar».' : day >= '2027-01-01' ? 'En transporte público, de 4 a 11 años viajan gratis contigo con Kids Vrij en su propia OV-pas (6 €, pídela antes).' : 'En tren, de 4 a 11 años: Railrunner, 2,50 € al día.';
    const known = plan.childMinor !== undefined && plan.adultMinor !== undefined;
    return { ...plan, id: idOf(plan), checked, km, day, dayWhy: why, totalMinor: known ? plan.childMinor! + plan.adultMinor! : null, stay, travel,
      links: [{ label: 'Web', url: plan.url }, { label: 'Cómo llegar', url: `https://www.google.com/maps/dir/?api=1&destination=${to}&travelmode=transit` }, ...(stay ? [{ label: 'Alojamiento', url: `https://www.google.com/maps/search/?api=1&query=${q(`hotel familiar cerca de ${plan.place}`)}` }] : [])] };
  }
  /** Menos es mejor: coste conocido de los dos, distancia, y ventaja para lo que sirve para conocer gente. */
  private weigh(plan: PlanView): number {
    const sky = this.options.sky()[plan.day], bad = !plan.indoor && sky && (sky.rain >= 60 || sky.wind >= 40) ? 60 : 0;
    return (plan.totalMinor ?? (plan.childMinor ?? 2_000) + 2_000) / 100 + (plan.km ?? 50) * 0.3 + (plan.stay ? 60 : 0) + bad - (plan.social ? 20 : 0);
  }
  view() {
    const state = this.state(), today = this.options.today(), until = add(today, AHEAD), seen = new Set<string>();
    const list = [...state.plans.map((plan) => this.enrich(plan, (state.at ?? '').slice(0, 10), state.age)), ...PLANS_SEED.map((plan) => this.enrich(plan, PLANS_CHECKED, state.age))]
      .filter((plan) => plan.to >= today && plan.from <= until && !state.gone.includes(plan.id) && !seen.has(plan.title.toLowerCase()) && Boolean(seen.add(plan.title.toLowerCase())))
      .sort((a, b) => this.weigh(a) - this.weigh(b));
    // La B es distinta de verdad: si la A es al aire libre, bajo techo; y al revés.
    const a = list[0], b = a ? list.slice(1).find((plan) => plan.indoor !== a.indoor) ?? list[1] : undefined;
    return { ready: this.options.ready(), home: this.options.home()?.place ?? '', age: state.age ?? null, at: state.at ?? null, left: state.day === today ? Math.max(0, DAILY - (state.used ?? 0)) : DAILY, a: a ?? null, b: b ?? null, more: list.filter((plan) => plan !== a && plan !== b) };
  }
  setAge(value: unknown): void {
    const age = value === '' || value === null ? undefined : Number(value); if (age !== undefined && !(Number.isInteger(age) && age >= 0 && age <= 17)) throw new Error('Escribe la edad en años, de 0 a 17.');
    this.write((state) => { if (age === undefined) delete state.age; else state.age = age; });
  }
  hide(id: string): void { this.write((state) => { state.gone = [...new Set([...state.gone, id])].slice(-200); }); }
  async refresh(): Promise<number> {
    const home = this.options.home(), state = this.state(), today = this.options.today();
    if (!this.options.ready()) throw new Error('Para que busque planes nuevos yo solo, conecta «Conversación libre» en ☰ → Conexiones.');
    if (!home) throw new Error('Todavía no sé desde dónde sales. Abre Clima y toca «Usar mi ubicación».');
    if (state.day === today && (state.used ?? 0) >= DAILY) throw new Error(`Hoy ya he buscado ${DAILY} veces. Mañana sigo.`);
    if (this.busy) throw new Error('Ya estoy buscando.');
    this.busy = true;
    try {
      this.write((next) => { next.used = next.day === today ? (next.used ?? 0) + 1 : 1; next.day = today; next.tried = new Date(this.now()).toISOString(); });
      const found = await this.options.search({ today, until: add(today, AHEAD), lat: home.lat, lon: home.lon, ...(state.age !== undefined ? { age: state.age } : {}) });
      const old = new Set(this.state().plans.map(idOf)), kept = found.length ? found : this.state().plans;
      this.write((next) => { next.plans = kept; next.at = new Date(this.now()).toISOString(); });
      return found.filter((plan) => !old.has(idOf(plan))).length;
    } finally { this.busy = false; }
  }
  /** Seguimiento activo: una búsqueda por semana y aviso solo si hay algo nuevo. Un fallo se reintenta al día siguiente. */
  async watch(notify: (title: string, body: string, tag: string) => Promise<boolean>): Promise<void> {
    const state = this.state(), now = this.now(), since = (at?: string) => (at ? now - Date.parse(at) : Infinity);
    if (!this.options.ready() || !this.options.home() || since(state.at) < WEEK || since(state.tried) < DAY) return;
    const fresh = await this.refresh().catch(() => 0); if (!fresh) return;
    await notify('JANUS · planes para la niña', `${fresh === 1 ? 'Hay un plan nuevo' : `Hay ${fresh} planes nuevos`}. Míralos en Planes: opción A y opción B.`, `plans:${this.options.today()}`);
  }
  intent(command: string): PlansIntent | null { return parsePlansIntent(command); }
  async answer(intent: PlansIntent): Promise<string> {
    let note = ''; if (intent.type === 'search') await this.refresh().catch((error: unknown) => { note = `${error instanceof Error ? error.message : 'No pude buscar ahora.'}\n`; });
    const { a, b } = this.view(); if (!a) return `${note}Ahora no tengo ningún plan con fecha próxima.`;
    const say = (name: string, plan: PlanView) => `Opción ${name}: ${plan.title}, en ${plan.place}. ${spell(plan.day).replace(/^./, (letter) => letter.toUpperCase())}. ${plan.totalMinor === 0 ? 'Gratis' : plan.totalMinor === null ? plan.priceNote ?? 'Precio en su web' : `${/^Desde/.test(plan.priceNote ?? '') ? 'Desde' : 'Unos'} ${euros(plan.totalMinor)} los dos`}${plan.km === null ? '' : `, a ${plan.km} km en línea recta`}${plan.stay ? ', mejor con una noche' : ''}. ${plan.dayWhy}`;
    return `${note}${say('A', a)}${b ? `\n${say('B', b)}` : ''}\nConfirma horario y precio en su web antes de salir.`;
  }
}
