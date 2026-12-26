/** Órdenes con hora. Puro: decide QUÉ y CUÁNDO; el anfitrión guarda, ejecuta y avisa. */
export interface ScheduledOrder {
  id: string;
  /** La orden sin la hora: «Apaga las luces». */
  order: string;
  /** Próxima fecha y hora locales. */
  date: string;
  time: string;
  /** Días de la semana en que se repite (0 = domingo). Sin días, se cumple una sola vez. */
  days?: number[];
  createdAt: string;
  last?: { at: string; ok: boolean; text: string };
  /** Era de una sola vez y ya pasó: se conserva un día para poder contar cómo quedó. */
  finished?: boolean;
}
/** Lo que devuelve el analizador de fechas del anfitrión. */
export interface When { type: string; reason?: string; text?: string; date?: string; time?: string; repeat?: string; audience?: string; assumedTime?: boolean }
export type ScheduleIntent =
  | { type: 'create'; order: string; date: string; time: string; days?: number[]; assumedTime: boolean }
  | { type: 'say'; message: string }
  | { type: 'list' }
  | { type: 'remove'; query: string };
export interface ScheduleContext {
  today: string;
  time: string;
  when(text: string): When | null;
  /** `true`: sabe cumplirla. Un texto: la entiende, pero falta algo y eso es lo que hay que contestar. `asked`: se pidió programarla o repetirla. */
  can(order: string, asked: boolean): boolean | string;
}
export const LATE_LIMIT_MINUTES = 15;
export const MAX_SCHEDULED = 60;

const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const DAY = 86_400_000;
const addDays = (ymd: string, days: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
const weekday = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay();
const minutes = (date: string, time: string) => Date.parse(`${date}T${time}:00Z`) / 60_000;
const NAMES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const ALL = [0, 1, 2, 3, 4, 5, 6], WORK = [1, 2, 3, 4, 5], REST = [0, 6];

/** Se busca con y sin tildes porque el dictado las pone o no. */
const GROUPS: Array<[RegExp, number[], string]> = [
  [/\b(?:todos los días |todos los dias )?(?:de lunes a viernes|entre semana|(?:todos )?los días laborables|(?:todos )?los dias laborables|(?:todos )?los días de trabajo)\b/i, WORK, 'todos los días'],
  [/(?:\btodos )?\b(?:los|cada) (?:fines de semana|fin de semana|findes?)\b|\bcada (?:fin de semana|finde)\b/i, REST, 'todos los días'],
  [/\b(?:todas las|cada|por las) (?:mañanas?|mananas?)(?![\p{L}])/iu, ALL, 'todos los días por la mañana'],
  [/\b(?:todas las|cada|por las) tardes?\b/i, ALL, 'todos los días por la tarde'],
  [/\b(?:todas las|cada|por las) noches?\b/i, ALL, 'todos los días por la noche'],
];
const POLITE = /^\s*[¿¡]?\s*(?:(?:oye|hola|ok|vale)[ ,]+)?(?:janus\b[\s,.:]*)?(?:por favor[ ,]+)?(?:(?:quiero|necesito) que\s+)?/i;
const ANOTHER = /^(?:me\s+|nos\s+)?(?:recuerd|recordar|avisa|avise|apunta|anota|agenda|agend)|^(?:pon|crea|haz|programa|anade|agrega|quita|cancela|borra)(?:me|nos)?\s+(?:un|una|el|la|mi)?\s*(?:nuev[oa]\s+)?(?:recordatorio|aviso|alarma|temporizador|timer|cita|reunion|cuenta atras)\b/;
const WORDS = '(?:ordenes|orden|cosas?|acciones|accion|programaciones|programacion)';

export function parseScheduleIntent(command: string, context: ScheduleContext): ScheduleIntent | null {
  const input = command.normalize('NFC').replace(/\s+/g, ' ').trim().replace(POLITE, '').replace(/[\s.!?]+$/, '');
  if (!input || input.length > 300) return null;
  const all = fold(input);
  if (new RegExp(`^(?:que|cuales|dime|muestrame|ensename|lee|leeme|ver|mira|hay|tienes|tengo)\\b.{0,40}\\bprogramad[oa]s?(?: para (?:hoy|manana|la casa))?$`).test(all) || new RegExp(`^(?:mis |las |tus )?(?:${WORDS} programadas?|programaciones)$`).test(all)) return { type: 'list' };
  const remove = all.match(new RegExp(`^(?:quita|cancela|borra|elimina|anula|para)(?:me)?\\s+(?:(?:la|lo|las|el|mi|mis|tod[oa]s?(?: l[oa]s?)?)\\s+)*(?:${WORDS}(?:\\s+programad[oa]s?)?|programad[oa]s?)\\b\\s*(.*)$`));
  if (remove && /\bprograma/.test(all)) return { type: 'remove', query: /\btod[oa]s?\b/.test(all.slice(0, all.length - remove[1]!.length)) && !remove[1] ? '*' : remove[1]!.replace(/^(?:de|que|para|con)\s+/, '').trim() };
  if (ANOTHER.test(all)) return null;

  const asked = /^(?:programa|programame|deja programad[oa])\b/.test(all);
  let text = input.replace(/^(?:programa(?:me)?|deja programad[oa])\s*(?:(?:para )?que\s+)?[,:]?\s*/i, ''), days: number[] | undefined;
  for (const [pattern, group, plain] of GROUPS) if (pattern.test(text)) { text = text.replace(pattern, plain); days = group; break; }
  const when = context.when(`pon una alarma ${text}`);
  if (!when) return null;
  if (when.type === 'incomplete') return asked && when.reason === 'when' && context.can(text, true) !== false ? { type: 'say', message: '¿A qué hora? Dímelo completo, por ejemplo: «todas las noches a las 11 apaga las luces».' } : null;
  if (when.type !== 'create' || !when.text || !when.date || !when.time || (when.audience && when.audience !== 'self')) return null;
  // «Apaga las luces hoy» no lleva hora: es una orden para ahora mismo.
  if (when.assumedTime && !when.repeat && when.date === context.today && !/\b(?:manana|tarde|noche|las? (?:\d|[a-z]))/.test(all)) return null;
  const repeats = Boolean(days ?? when.repeat), can = context.can(when.text, asked || repeats);
  if (can === false) return null;
  if (typeof can === 'string') return { type: 'say', message: can };
  if (when.repeat === 'monthly') return { type: 'say', message: 'Las órdenes programadas pueden ser de una vez, de cada día o de cada semana. Cada mes solo puedo recordártelo.' };
  if (!days && when.repeat) days = when.repeat === 'weekly' ? [weekday(when.date)] : ALL;
  let date = when.date; if (days) while (!days.includes(weekday(date))) date = addDays(date, 1);
  return { type: 'create', order: when.text, date, time: when.time, ...(days ? { days: [...days] } : {}), assumedTime: Boolean(when.assumedTime) };
}

/** La siguiente vez, siempre después de `today`; `null` si era de una sola vez. */
export function nextRun(item: Pick<ScheduledOrder, 'date' | 'days'>, today: string): string | null {
  if (!item.days?.length) return null;
  let date = addDays(item.date > today ? item.date : today, 1); while (!item.days.includes(weekday(date))) date = addDays(date, 1);
  return date;
}

/** ¿Toca ya? «late»: su hora pasó hace demasiado para cumplirla sin sorpresas. */
export function dueState(item: Pick<ScheduledOrder, 'date' | 'time'>, now: { date: string; time: string }): 'wait' | 'run' | 'late' {
  const behind = minutes(now.date, now.time) - minutes(item.date, item.time);
  return behind < 0 ? 'wait' : behind <= LATE_LIMIT_MINUTES ? 'run' : 'late';
}

export function describeSchedule(item: Pick<ScheduledOrder, 'date' | 'time' | 'days'>, today: string): string {
  const set = item.days?.length ? [...item.days].sort().join() : '';
  const day = item.date === today ? 'hoy' : item.date === addDays(today, 1) ? 'mañana' : `el ${NAMES[weekday(item.date)]} ${Number(item.date.slice(8))}/${Number(item.date.slice(5, 7))}`;
  const often = !set ? day : set === ALL.join() ? 'todos los días' : set === WORK.join() ? 'de lunes a viernes' : set === REST.join() ? 'los fines de semana' : `cada ${item.days!.map((value) => NAMES[value]).join(', ')}`;
  return `${often} a las ${item.time}`;
}

const EMPTY = new Set(['las', 'los', 'del', 'que', 'una', 'para', 'por', 'orden', 'ordenes', 'programada', 'programadas']);
const stems = (value: string) => fold(value).split(/[^a-z0-9:]+/).filter((word) => word.length > 2 && !EMPTY.has(word)).map((word) => word.slice(0, 4));
/** «La de apagar las luces» encuentra «Apaga las luces»; también vale la hora. */
export function findScheduled(items: readonly ScheduledOrder[], query: string): ScheduledOrder[] {
  if (query === '*') return [...items];
  const wanted = stems(query); if (!wanted.length) return items.length === 1 ? [...items] : [];
  return items.filter((item) => { const has = [...stems(item.order), ...stems(describeSchedule(item, item.date))]; const clock = `${Number(item.time.slice(0, 2)) % 12 || 12}`; return wanted.every((word) => has.includes(word) || word === clock || item.time.startsWith(word)); });
}

export function validateScheduled(value: unknown): ScheduledOrder | null {
  const item = value as ScheduledOrder;
  const good = item && typeof item.id === 'string' && typeof item.order === 'string' && item.order.length > 0 && item.order.length <= 300 && /^\d{4}-\d\d-\d\d$/.test(item.date) && /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time)
    && (item.days === undefined || (Array.isArray(item.days) && item.days.length > 0 && item.days.every((day) => ALL.includes(day))));
  return good ? item : null;
}
