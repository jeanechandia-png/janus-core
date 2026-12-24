import type { ForecastByDay } from '../../packages/adapters/src/open-meteo-adapter.js';

/** El tiempo por voz o texto, en el mismo lugar que enseña el dashboard. Lo último leído se queda guardado y sirve sin Internet. */
export interface WeatherRuntimeOptions {
  load: () => string | null;
  save: (value: string) => void;
  timeZone: string;
  fetchDays: (place: { lat: number; lon: number }) => Promise<ForecastByDay>;
  local: () => { date: string; time: string };
  now?: () => number;
}
/** El día de 9 a 20 h, para planear. */
export interface DaySky { min: number; max: number; rain: number; wind: number }
/** Horas seguidas con viento por encima del límite. `level` 2 = viento fuerte. */
export interface WindEpisode { date: string; from: number; to: number; peak: number; level: 1 | 2; start: number; end: number }
interface Told { stage: 'early' | 'soon'; start: number; end: number; level: number }
interface Saved { place: string; lat: number; lon: number; at?: number; days?: ForecastByDay; wind?: { warn: number; danger: number }; told?: Told[] }
export type WeatherIntent = { day: 0 | 1 | 2; rain: boolean } | { wind: true } | { windFrom: number };
// Límites que dio el dueño para su carpa: desde 35 km/h ya es malo; desde 40, viento fuerte.
export const WIND_LIMITS = { warn: 35, danger: 40 } as const;
const HOUR = 3_600_000, AHEAD_H = 48, SOON_H = 3, hourOf = (date: string, hour: number) => Date.parse(`${date}T00:00:00Z`) / HOUR + hour;
const dateOf = (hour: number) => new Date(hour * HOUR).toISOString().slice(0, 10), clock = (hour: number) => `${String(((hour % 24) + 24) % 24).padStart(2, '0')}:00`;
const FRESH_MS = 30 * 60_000, NAMES = ['Hoy', 'Mañana', 'Pasado mañana'] as const;

export function parseWeatherIntent(command: string): WeatherIntent | null {
  const text = command.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[¿?¡!.,]/g, ' ').replace(/^\s*(?:(?:hola|oye|hey)\s+)?(?:janus\s+)?/, '').replace(/\s+/g, ' ').trim();
  const when = '(?: (?:ahora|hoy|manana|pasado manana|esta (?:tarde|noche|manana)))*';
  const from = /^(?:avisame|avisa|alertame)(?: (?:si|cuando))?(?: el| haya)? (?:viento|vientos)(?: \w+){0,4} (\d{2})(?: ?(?:km|kilometros)(?: ?\/ ?h| por hora)?)?$/.exec(text);
  if (from) return { windFrom: Number(from[1]) };
  if (new RegExp(`^(?:(?:dime )?(?:cuanto|que) viento (?:hace|hara|hay|habra|va a hacer)|(?:va a hacer|hara|hace|hay|habra|viene|vienen) (?:mucho )?(?:viento|vientos)(?: fuertes?)?|(?:hay )?(?:alertas?|avisos?) de vientos?(?: fuertes?)?|vientos? fuertes?|(?:como (?:esta|estara) |aguanta(?:ra)? |peligra )(?:mi |la )carpa)${when}$`).test(text)) return { wind: true };
  const rain = new RegExp(`^(?:va a llover|llovera|llueve|necesito (?:el )?paraguas)${when}$`).test(text);
  if (!rain && !new RegExp(`^(?:(?:dime )?(?:que|como) (?:tiempo|clima|temperatura) (?:hace|hara|hay|habra|va a hacer)|(?:dime )?como (?:esta|estara) el (?:tiempo|clima)|(?:dime )?(?:el )?(?:clima|tiempo|pronostico)|que tal (?:el )?(?:tiempo|clima)|(?:hace|hara) (?:frio|calor))${when}(?: para (?:hoy|manana))?$`).test(text)) return null;
  return { day: /pasado manana/.test(text) ? 2 : /(?<!esta )manana$/.test(text) ? 1 : 0, rain };
}

export class WeatherRuntime {
  private readonly now: () => number;
  constructor(private readonly options: WeatherRuntimeOptions) { this.now = options.now ?? Date.now; }
  private state(): Saved | null { const raw = this.options.load(); return raw ? JSON.parse(raw) as Saved : null; }

  /** El dashboard avisa del lugar elegido; cambiarlo descarta la previsión del anterior. */
  place(value: { lat?: unknown; lon?: unknown; place?: unknown; picked?: unknown }): void {
    const { lat, lon } = value, name = typeof value.place === 'string' ? value.place.replace(/[\u0000-\u001f<>]+/g, ' ').trim().slice(0, 60) : '';
    if (typeof lat !== 'number' || typeof lon !== 'number' || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180) || !name) throw new Error('Ese lugar no es válido.');
    // Otro aparato con su lugar por defecto no mueve la vigilancia: solo la cambia quien elige el lugar a propósito.
    const old = this.state(); if (old && (value.picked !== true || (old.lat === lat && old.lon === lon && old.place === name))) return;
    this.options.save(JSON.stringify({ place: name, lat, lon, ...(old?.wind ? { wind: old.wind } : {}) } satisfies Saved));
  }
  async refresh(): Promise<void> {
    const saved = this.state(); if (!saved || (saved.at && this.now() - saved.at < FRESH_MS)) return;
    const days = await this.options.fetchDays(saved), current = this.state();
    if (current && current.lat === saved.lat && current.lon === saved.lon) this.options.save(JSON.stringify({ ...current, days, at: this.now() } satisfies Saved));
  }
  intent(command: string): WeatherIntent | null { return parseWeatherIntent(command); }
  home(): { place: string; lat: number; lon: number } | null { const saved = this.state(); return saved ? { place: saved.place, lat: saved.lat, lon: saved.lon } : null; }
  daily(): Record<string, DaySky> {
    return Object.fromEntries(Object.entries(this.state()?.days ?? {}).flatMap(([date, list]) => {
      const hours = list.filter((item) => item.hour >= 9 && item.hour <= 20); if (hours.length < 6) return [];
      const temps = hours.map((item) => Math.round(item.tempC));
      return [[date, { min: Math.min(...temps), max: Math.max(...temps), rain: Math.round(Math.max(...hours.map((item) => item.precipProb ?? 0))), wind: Math.round(Math.max(...hours.map((item) => Math.max(item.gustKmh ?? 0, item.windKmh ?? 0)))) }]];
    }));
  }
  limits(): { warn: number; danger: number } { return this.state()?.wind ?? { ...WIND_LIMITS }; }
  setLimits(warn: unknown, danger: unknown): { warn: number; danger: number } {
    if (typeof warn !== 'number' || typeof danger !== 'number' || !(warn >= 15) || !(danger <= 120) || !(danger >= warn)) throw new Error('El límite de viento va de 15 a 120 km/h, y el fuerte no puede ser menor que el primero.');
    const state = this.state(); if (!state) throw new Error('Todavía no sé de qué lugar. Abre Clima una vez y toca «Usar mi ubicación».');
    const wind = { warn: Math.round(warn), danger: Math.round(danger) }; this.options.save(JSON.stringify({ ...state, wind, told: [] } satisfies Saved)); return wind;
  }
  private hourNow(): number { const { date, time } = this.options.local(); return hourOf(date, Number(time.slice(0, 2))); }
  /** Tramos con viento por encima del límite que aún no han terminado. Cuenta la racha: es la que se lleva una carpa. */
  windEpisodes(): WindEpisode[] {
    const state = this.state(); if (!state?.days) return [];
    const { warn, danger } = this.limits(), now = this.hourNow(), out: WindEpisode[] = [];
    const hours = Object.entries(state.days).flatMap(([date, list]) => list.map((item) => ({ at: hourOf(date, item.hour), force: Math.round(Math.max(item.gustKmh ?? 0, item.windKmh ?? 0)) }))).filter((item) => item.force >= warn).sort((a, b) => a.at - b.at);
    for (const { at, force } of hours) {
      const last = out.at(-1), level = force >= danger ? 2 : 1;
      if (last && at - last.end <= 2) { last.end = at + 1; last.to = (at + 1) % 24; if (force > last.peak) last.peak = force; if (level > last.level) last.level = level; }
      else out.push({ date: dateOf(at), from: at % 24, to: (at + 1) % 24, peak: force, level, start: at, end: at + 1 });
    }
    return out.filter((item) => item.end > now);
  }
  private windLine(item: WindEpisode): string {
    const now = this.hourNow(), day = (hour: number) => { const n = Math.floor(hour / 24) - Math.floor(now / 24); return n === 0 ? 'hoy' : n === 1 ? 'mañana' : new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', weekday: 'long', day: 'numeric' }).format(hour * HOUR); };
    const until = Math.floor((item.end - 1) / 24) === Math.floor(item.start / 24) ? '' : `${day(item.end)} `;
    return `rachas de hasta ${item.peak} km/h ${item.start <= now ? `ahora y hasta ${until ? `${until}a ` : ''}las ${clock(item.end)}` : `${day(item.start)} de ${clock(item.start)} a ${until}${clock(item.end)}`}`;
  }
  /** Repaso periódico: avisa al verlo venir (hasta dos días antes) y otra vez tres horas antes. Lo que no sale por falta de red se repite. */
  async watch(notify: (title: string, body: string, tag: string) => Promise<boolean>): Promise<void> {
    const now = this.hourNow();
    for (const item of this.windEpisodes()) {
      if (item.start - now > AHEAD_H) continue;
      const stage = item.start - now <= SOON_H ? 'soon' as const : 'early' as const;
      const known = (this.state()?.told ?? []).some((old) => (old.stage === stage || old.stage === 'soon') && old.level >= item.level && item.start <= old.end + 3 && old.start <= item.end + 3);
      if (known) continue;
      const sent = await notify(item.level === 2 ? 'JANUS · viento fuerte' : 'JANUS · cuidado con el viento', `${this.windLine(item).replace(/^r/, 'R')}. ${item.level === 2 ? 'Recoge la carpa.' : 'Asegura la carpa.'}`, `wind:${stage}:${item.date}`).catch(() => false);
      const state = this.state(); if (sent && state) this.options.save(JSON.stringify({ ...state, told: [...(state.told ?? []).filter((old) => old.end > now - 24), { stage, start: item.start, end: item.end, level: item.level }] } satisfies Saved));
    }
  }
  /** Para el calendario del iPhone: suenan aunque la tablet esté apagada, un día antes y dos horas antes. */
  reminders(): Array<{ id: string; text: string; date: string; time: string }> {
    const seen = new Map<string, number>();
    return this.windEpisodes().slice(0, 6).flatMap((item) => {
      const n = (seen.get(item.date) ?? 0) + 1; seen.set(item.date, n);
      const text = `${item.level === 2 ? 'Viento fuerte' : 'Cuidado con el viento'}: hasta ${item.peak} km/h desde las ${clock(item.start)}. ${item.level === 2 ? 'Recoge' : 'Asegura'} la carpa.`;
      return [24, 2].map((before) => ({ id: `viento-${item.date}-${n}-${before}`, text, date: dateOf(item.start - before), time: clock(item.start - before) }));
    });
  }
  async answer(intent: WeatherIntent): Promise<string> {
    if ('windFrom' in intent) { const danger = Math.max(intent.windFrom, this.limits().danger); this.setLimits(intent.windFrom, danger); return `Hecho: te aviso del viento desde ${intent.windFrom} km/h.`; }
    if (!this.state()) return 'Todavía no sé de qué lugar. Abre Clima una vez y toca «Usar mi ubicación».';
    let offline = false; await this.refresh().catch(() => { offline = true; });
    if ('wind' in intent) {
      const { warn } = this.limits(), list = this.windEpisodes(), state = this.state()!;
      if (!state.days) return 'Ahora no hay Internet y no tengo guardada ninguna previsión.';
      const old = offline ? ' Sin Internet: es la última previsión guardada.' : '';
      return `${list.length ? `Viento en ${state.place}: ${list.slice(0, 3).map((item) => this.windLine(item)).join('; ')}. ${list.some((item) => item.level === 2) ? 'Recoge la carpa antes.' : 'Asegura la carpa.'}` : `No veo viento de ${warn} km/h o más en ${state.place} en los próximos días. La carpa puede quedarse.`}${old}`;
    }
    const saved = this.state()!, { date, time } = this.options.local(), key = new Date(Date.parse(`${date}T00:00:00Z`) + intent.day * 86_400_000).toISOString().slice(0, 10), hours = saved.days?.[key] ?? [];
    if (!hours.length) return offline ? 'Ahora no hay Internet y no tengo guardada la previsión de ese día.' : 'No tengo la previsión de ese día.';
    const hour = Number(time.slice(0, 2)), ahead = intent.day ? hours.filter((item) => item.hour >= 7) : hours.filter((item) => item.hour >= hour), list = ahead.length ? ahead : hours;
    const temps = list.map((item) => Math.round(item.tempC)), wet = list.reduce((best, item) => ((item.precipProb ?? 0) > (best.precipProb ?? 0) ? item : best), list[0]!), chance = Math.round(wet.precipProb ?? 0), wind = Math.round(Math.max(...list.map((item) => item.windKmh ?? 0)));
    const rain = chance >= 30 ? `lluvia probable (${chance} %) sobre las ${wet.hour}:00` : `sin lluvia a la vista (${chance} %)`, name = `${NAMES[intent.day]} en ${saved.place}`;
    const stale = offline && saved.at ? ` Sin Internet: es la previsión guardada el ${new Intl.DateTimeFormat('es-ES', { timeZone: this.options.timeZone, day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(saved.at)}.` : '';
    if (intent.rain) return `${name}: ${rain}.${stale}`;
    const nowLine = intent.day ? '' : `ahora ${Math.round(list[0]!.tempC)}°, `, low = Math.min(...temps), high = Math.max(...temps);
    return `${name}: ${nowLine}${low === high ? `${low}°` : `entre ${low}° y ${high}°`}, ${rain}, viento de hasta ${wind} km/h.${stale}`;
  }
}
