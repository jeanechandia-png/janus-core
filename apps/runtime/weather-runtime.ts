import type { FoundPlace, ForecastByDay } from '../../packages/adapters/src/open-meteo-adapter.js';
import { spokenDays } from '../../packages/core/src/reminder-intent.js';
import { dayVerdict, type HourWx } from '../../packages/modules/drone-weather/src/index.js';

/** El tiempo por voz o texto, en el mismo lugar que enseña el dashboard. Lo último leído se queda guardado y sirve sin Internet. */
export interface WeatherRuntimeOptions {
  load: () => string | null;
  save: (value: string) => void;
  timeZone: string;
  fetchDays: (place: { lat: number; lon: number }) => Promise<ForecastByDay>;
  /** Busca otro lugar por su nombre («en Madrid»). */
  findPlace?: (name: string) => Promise<FoundPlace | null>;
  local: () => { date: string; time: string };
  now?: () => number;
}
/** El día de 9 a 20 h, para planear. */
export interface DaySky { min: number; max: number; rain: number; wind: number }
/** Horas seguidas con viento por encima del límite. `level` 2 = viento fuerte. */
export interface WindEpisode { date: string; from: number; to: number; peak: number; level: 1 | 2; start: number; end: number }
interface Told { stage: 'early' | 'soon'; start: number; end: number; level: number }
interface Saved { place: string; lat: number; lon: number; at?: number; days?: ForecastByDay; wind?: { warn: number; danger: number }; told?: Told[] }
/** Para qué se pregunta: el tiempo en general, si llueve, el viento, si se puede montar la carpa o volar el dron. */
export type SkyUse = 'general' | 'lluvia' | 'viento' | 'carpa' | 'dron';
export interface SkyAsk { use: SkyUse; from?: string; days?: number; place?: string }
export type WeatherIntent = { day: 0 | 1 | 2; rain: boolean } | { wind: true } | { windFrom: number } | { ask: SkyAsk };
// Límites que dio el dueño para su carpa: desde 35 km/h ya es malo; desde 40, viento fuerte.
export const WIND_LIMITS = { warn: 35, danger: 40 } as const;
const HOUR = 3_600_000, AHEAD_H = 48, SOON_H = 3, hourOf = (date: string, hour: number) => Date.parse(`${date}T00:00:00Z`) / HOUR + hour;
const dateOf = (hour: number) => new Date(hour * HOUR).toISOString().slice(0, 10), clock = (hour: number) => `${String(((hour % 24) + 24) % 24).padStart(2, '0')}:00`;
/** «Tu ubicación» es como la portada llama al GPS; hablando se dice «tu zona». */
const spoken = (place: string) => (/^(?:tu ubicaci[oó]n|jouw locatie)$/i.test(place) ? 'tu zona' : place);
const FRESH_MS = 30 * 60_000, NAMES = ['Hoy', 'Mañana', 'Pasado mañana'] as const;

// Sitios de la casa: «qué temperatura hace en el salón» lo contesta la casa, no el cielo.
const INDOORS = /^(?:(?:el|la|mi|los|las)\s+)?(?:casa|salon|cocina|dormitorio|habitacion|cuarto|bano|oficina|terraza|jardin|garaje|comedor|pasillo|calle|fuera|exterior)$/;
/** La misma pregunta dicha de otra forma, para otro día, otro lugar, la carpa o el dron. */
export function parseSkyAsk(command: string, today: string): SkyAsk | null {
  let text = command.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[¿?¡!,;"«»]|\.(?=\s|$)/g, ' ').replace(/^\s*(?:(?:hola|oye|hey|vale|ok|y)\s+)*(?:janus\s+)?(?:(?:me )?(?:puedes|podrias) (?:decirme|mirar|ver)\s+|dime\s+|mira\s+|quiero saber\s+|sabes\s+)?(?:si\s+)?/, '').replace(/\s+/g, ' ').trim();
  if (!text || text.length > 140) return null;
  const said = spokenDays(text, today); if (said) text = said.rest;
  text = text.replace(/ (?:a?fuera|en la calle|en el exterior|por aqui|aqui)$/, '').replace(/ (?:de|del|para|en|a)$/, '').trim();
  const goal = / para (?:(?:poner|montar|sacar) )?(?:la |mi )?(carpa|tienda|toldo)$| para (?:volar )?(?:el |mi )?(dron)$/.exec(text); if (goal) return { use: goal[1] ? 'carpa' : 'dron', ...(said ? { from: said.from, days: said.days } : {}) };
  const spot = (/^(?:el |dame el |dame la |la )?(?:clima|pronostico|prevision|temperatura)\b/.test(text) ? / (?:en|por|de) ([a-z][a-z' -]{1,50})$/ : / (?:en|por) ([a-z][a-z' -]{1,50})$/).exec(text), place = spot && !INDOORS.test(spot[1]!.trim()) && !/^(?:coche|bici|moto|avion|tren|general|total)\b/.test(spot[1]!) ? spot[1]!.replace(/^(?:la ciudad de|el pueblo de)\s+/, '').trim() : '';
  if (spot && !place) return null;
  if (spot) text = text.slice(0, spot.index).trim();
  const can = '(?:(?:se )?(?:puedo|puede|podemos|podria|podre|deberia|conviene|es (?:un )?buen (?:dia|momento) para|hace (?:un )?(?:buen )?(?:dia|tiempo) para)\\s+)';
  const use: SkyUse | null = new RegExp(`^${can}?(?:volar|sacar|usar|llevar)(?: con)?(?: el| mi| un)? d(?:ron|rone)$|^(?:como esta el (?:dia|tiempo|viento) )?(?:para )?(?:el |mi )?dron$`).test(text) ? 'dron'
    : new RegExp(`^${can}?(?:poner|montar|dejar|abrir|sacar|plantar|usar|instalar)(?: puesta| montada| fuera)?(?: la| mi| una)? (?:carpa|tienda(?: de campana)?|toldo|sombrilla)(?: puesta| montada| fuera)?$|^(?:aguanta(?:ra)?|peligra|recojo|quito|como (?:esta|estara)|hay que (?:recoger|quitar)|tengo que (?:recoger|quitar))(?: la| mi)? carpa$|^(?:la |mi )?carpa$`).test(text) ? 'carpa'
      : /^(?:(?:va a|puede) llover|llovera|llueve|esta lloviendo|lluvia|hay(?: riesgo de)? lluvia|habra lluvia|(?:necesito|hace falta|me llevo|cojo|llevo)(?: el| un)? paraguas|nevara|va a nevar)$/.test(text) ? 'lluvia'
        : /^(?:(?:cuanto|que|como esta el|como estara el) viento(?: (?:hace|hara|hay|habra|va a hacer|tenemos))?|(?:hace|hara|hay|habra|va a hacer|va a haber|viene) (?:mucho )?viento(?: fuerte)?|(?:el )?viento)$/.test(text) ? 'viento'
          : /^(?:(?:que|como|cual es el|cual es la) (?:tiempo|clima|temperatura|pronostico|prevision)(?: (?:hace|hara|hay|habra|va a hacer|esta|estara|tenemos|tendremos|se espera))?|como (?:esta|estara|va a estar|viene|pinta) (?:el )?(?:tiempo|clima|dia)|(?:dame |dime )?(?:el |la )?(?:tiempo|clima|pronostico|prevision(?: del tiempo)?|temperatura)|cuantos grados(?: (?:hace|hara|hay|habra))?|(?:a )?que temperatura (?:estamos|hace)|(?:hace|hara|va a hacer|tendremos) (?:mucho |buen |mal )?(?:frio|calor|sol|tiempo|bueno|malo))$/.test(text) ? 'general' : null;
  return use ? { use, ...(said ? { from: said.from, days: said.days } : {}), ...(place ? { place } : {}) } : null;
}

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
  intent(command: string): WeatherIntent | null { const ask = parseWeatherIntent(command) ? null : parseSkyAsk(command, this.options.local().date); return ask ? { ask } : parseWeatherIntent(command); }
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
  private readonly elsewhere = new Map<string, { at: number; place: string; days: ForecastByDay }>();
  /** La previsión de otro lugar. Se guarda media hora en memoria: no toca el lugar del dueño ni la vigilancia del viento. */
  private async forecastFor(name: string): Promise<{ place: string; days: ForecastByDay }> {
    const key = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(), kept = this.elsewhere.get(key); if (kept && this.now() - kept.at < FRESH_MS) return kept;
    if (!this.options.findPlace) throw new Error('Solo sé el tiempo de tu zona.');
    const found = await this.options.findPlace(name).catch(() => { throw new Error('Ahora no puedo leer el tiempo de otro lugar: no hay Internet o el servicio no responde.'); });
    if (!found) throw new Error(`No encuentro ningún lugar que se llame «${name.slice(0, 60)}».`);
    const days = await this.options.fetchDays(found).catch(() => { throw new Error('Ahora no puedo leer el tiempo de otro lugar: no hay Internet o el servicio no responde.'); });
    const value = { at: this.now(), place: found.country ? `${found.name} (${found.country})` : found.name, days };
    this.elsewhere.set(key, value); if (this.elsewhere.size > 20) this.elsewhere.delete(this.elsewhere.keys().next().value!);
    return value;
  }
  private dayName(date: string): string {
    const n = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${this.options.local().date}T00:00:00Z`)) / 86_400_000);
    return n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', weekday: 'long', day: 'numeric' }).format(Date.parse(`${date}T00:00:00Z`)).replace(/^./, (letter) => letter.toUpperCase());
  }
  /** Un día contado para lo que se pregunta. Solo dice lo que está en la previsión; sin horas de ese día, null. */
  private dayLine(use: SkyUse, date: string, all: ForecastByDay[string], many: boolean): string | null {
    const local = this.options.local(), today = date === local.date, hours = today ? all.filter((item) => item.hour >= Number(local.time.slice(0, 2))) : all.filter((item) => item.hour >= 7), list = hours.length ? hours : all;
    if (!list.length) return null;
    const force = (item: ForecastByDay[string][number]) => Math.round(Math.max(item.gustKmh ?? 0, item.windKmh ?? 0)), top = list.reduce((best, item) => (force(item) > force(best) ? item : best), list[0]!), peak = force(top);
    const wet = list.reduce((best, item) => ((item.precipProb ?? 0) > (best.precipProb ?? 0) ? item : best), list[0]!), chance = Math.round(wet.precipProb ?? 0), temps = list.map((item) => Math.round(item.tempC)), low = Math.min(...temps), high = Math.max(...temps);
    const degrees = low === high ? `${low}°` : `${low}° a ${high}°`, rain = chance >= 30 ? `lluvia probable (${chance} %) sobre las ${clock(wet.hour)}` : `sin lluvia a la vista (${chance} %)`, gusts = `rachas de hasta ${peak} km/h`, name = this.dayName(date);
    if (use === 'lluvia') return `${name}: ${rain}.`;
    if (use === 'viento') return `${name}: ${gusts}${peak >= 20 ? ` sobre las ${clock(top.hour)}` : ''}.`;
    if (use === 'dron') {
      const sky: HourWx[] = list.map((item) => ({ h: item.hour, t: Math.round(item.tempC), w: Math.round(item.windKmh ?? 0), g: force(item), r: Math.round(item.precipProb ?? 0), mm: item.precipMm ?? 0, ...(item.visKm === undefined ? {} : { vis: item.visKm }), storm: (item.code ?? 0) >= 95, day: item.day ?? (item.hour >= 9 && item.hour <= 16) }));
      if (!sky.some((item) => item.day)) return `${name}: ya no queda luz de día para volar.`;
      const verdict = dayVerdict(sky);
      return `${name}: ${verdict.verdict === 'si' ? `sí puedes volar, ${verdict.windows.map((slot) => `de ${clock(slot.from)} a ${clock(slot.to)}`).join(' y ')}` : verdict.verdict === 'precaucion' ? `con precaución: ${verdict.reasons.join(', ')}` : `mejor no vueles: ${verdict.reasons.join(', ')}`}.`;
    }
    if (use === 'carpa') {
      const { warn, danger } = this.limits(), over = list.filter((item) => force(item) >= warn);
      if (!over.length) return `${name}: sí, puedes poner la carpa: ${gusts} (tu límite es ${warn}), ${rain}.`;
      const from = over[0]!.hour, to = over.at(-1)!.hour + 1;
      return `${name}: ${peak >= danger ? 'no, mejor sin carpa' : 'solo bien sujeta'}: ${gusts}, ${from + 1 >= to ? `sobre las ${clock(from)}` : `entre las ${clock(from)} y las ${clock(to)}`}.`;
    }
    const nowPart = today && !many ? `ahora ${Math.round(list[0]!.tempC)}°${list[0]!.feelsLikeC === undefined || Math.abs(list[0]!.feelsLikeC - list[0]!.tempC) < 2 ? '' : ` (sensación ${Math.round(list[0]!.feelsLikeC)}°)`}; ` : '';
    return `${name}: ${nowPart}${degrees}, ${rain}, ${gusts}.`;
  }
  async ask(ask: SkyAsk): Promise<string> {
    let place: string, days: ForecastByDay, stale = '';
    if (ask.place) ({ place, days } = await this.forecastFor(ask.place));
    else {
      if (!this.state()) return 'Todavía no sé de qué lugar. Dime la ciudad, por ejemplo «¿qué tiempo hace en Ámsterdam?», o abre Clima y toca «Usar mi ubicación».';
      let offline = false; await this.refresh().catch(() => { offline = true; });
      const saved = this.state()!; place = spoken(saved.place); days = saved.days ?? {};
      if (!saved.days) return 'Ahora no hay Internet y no tengo guardada ninguna previsión.';
      if (offline && saved.at) stale = ` Sin Internet: es la previsión guardada el ${new Intl.DateTimeFormat('es-ES', { timeZone: this.options.timeZone, day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(saved.at)}.`;
    }
    const from = ask.from ?? this.options.local().date, count = Math.min(7, Math.max(1, Math.floor(ask.days ?? 1))), dates = Object.keys(days).sort();
    const wanted = Array.from({ length: count }, (_, i) => dateOf(hourOf(from, i * 24))).filter((date) => (days[date] ?? []).length > 0);
    if (!wanted.length) return dates.length ? `La previsión que tengo de ${place} llega hasta el ${this.dayName(dates.at(-1)!).toLowerCase()}: de ese día aún no hay datos.` : `No tengo previsión de ${place}.`;
    const lines = wanted.map((date) => this.dayLine(ask.use, date, days[date]!, wanted.length > 1)).filter((line): line is string => line !== null);
    return `${lines.length > 1 ? `En ${place}:\n${lines.join('\n')}` : lines[0]!.replace(/^([^:]+):/, `$1 en ${place}:`)}${stale}`;
  }
  async answer(intent: WeatherIntent): Promise<string> {
    if ('ask' in intent) return await this.ask(intent.ask);
    if ('windFrom' in intent) { const danger = Math.max(intent.windFrom, this.limits().danger); this.setLimits(intent.windFrom, danger); return `Hecho: te aviso del viento desde ${intent.windFrom} km/h.`; }
    if (!this.state()) return 'Todavía no sé de qué lugar. Abre Clima una vez y toca «Usar mi ubicación».';
    let offline = false; await this.refresh().catch(() => { offline = true; });
    if ('wind' in intent) {
      const { warn } = this.limits(), list = this.windEpisodes(), state = this.state()!;
      if (!state.days) return 'Ahora no hay Internet y no tengo guardada ninguna previsión.';
      const old = offline ? ' Sin Internet: es la última previsión guardada.' : '';
      return `${list.length ? `Viento en ${spoken(state.place)}: ${list.slice(0, 3).map((item) => this.windLine(item)).join('; ')}. ${list.some((item) => item.level === 2) ? 'Recoge la carpa antes.' : 'Asegura la carpa.'}` : `No veo viento de ${warn} km/h o más en ${spoken(state.place)} en los próximos días. La carpa puede quedarse.`}${old}`;
    }
    const saved = this.state()!, { date, time } = this.options.local(), key = new Date(Date.parse(`${date}T00:00:00Z`) + intent.day * 86_400_000).toISOString().slice(0, 10), hours = saved.days?.[key] ?? [];
    if (!hours.length) return offline ? 'Ahora no hay Internet y no tengo guardada la previsión de ese día.' : 'No tengo la previsión de ese día.';
    const hour = Number(time.slice(0, 2)), ahead = intent.day ? hours.filter((item) => item.hour >= 7) : hours.filter((item) => item.hour >= hour), list = ahead.length ? ahead : hours;
    const temps = list.map((item) => Math.round(item.tempC)), wet = list.reduce((best, item) => ((item.precipProb ?? 0) > (best.precipProb ?? 0) ? item : best), list[0]!), chance = Math.round(wet.precipProb ?? 0), wind = Math.round(Math.max(...list.map((item) => item.windKmh ?? 0)));
    const rain = chance >= 30 ? `lluvia probable (${chance} %) sobre las ${wet.hour}:00` : `sin lluvia a la vista (${chance} %)`, name = `${NAMES[intent.day]} en ${spoken(saved.place)}`;
    const stale = offline && saved.at ? ` Sin Internet: es la previsión guardada el ${new Intl.DateTimeFormat('es-ES', { timeZone: this.options.timeZone, day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(saved.at)}.` : '';
    if (intent.rain) return `${name}: ${rain}.${stale}`;
    const nowLine = intent.day ? '' : `ahora ${Math.round(list[0]!.tempC)}°, `, low = Math.min(...temps), high = Math.max(...temps);
    return `${name}: ${nowLine}${low === high ? `${low}°` : `entre ${low}° y ${high}°`}, ${rain}, viento de hasta ${wind} km/h.${stale}`;
  }
}
