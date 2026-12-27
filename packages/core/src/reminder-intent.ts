/**
 * Recordatorios por voz o texto («Janus, recuérdame mañana a las 9 llamar al gestor»).
 *
 * Módulo puro y local: no usa modelo ni red. Devuelve lo que entendió; guardar y contestar es cosa del runtime.
 * Regla: si falta el cuándo, se pregunta; una hora supuesta (p. ej. «por la mañana») se marca para decirlo en la respuesta.
 */
export type ReminderRepeat = 'daily' | 'weekly' | 'monthly';
/** self = solo quien habla · kid = solo la niña · both = actividad conjunta (los dos). */
export type ReminderAudience = 'self' | 'kid' | 'both';

export type ReminderIntent =
  | { type: 'create'; text: string; date: string; time: string; audience: ReminderAudience; repeat?: ReminderRepeat; /** Con «cada mes»: el día pedido, también cuando el mes es más corto. */ repeatDay?: number; /** Avisos previos, en minutos: «un día antes y 2 horas antes». */ leads?: number[]; assumedTime: boolean }
  /** «Cambia el recordatorio del seguro para el lunes»: solo cambia lo que se dijo. */
  | { type: 'move'; query: string; date?: string; time?: string }
  | { type: 'incomplete'; reason: 'when' | 'what' | 'past' | 'month-day' }
  | { type: 'list'; range: 'today' | 'tomorrow' | 'week' | 'all' | 'next' }
  /** Un día concreto: «¿qué tengo el jueves?». */
  | { type: 'list'; range: 'day'; date: string }
  /** `remove`: lo quita de la lista sin darlo por hecho. */
  | { type: 'complete'; query: string; remove?: boolean };

export interface ReminderIntentContext {
  /** Fecha y hora locales de la persona. */
  today: string;
  time: string;
  /** Hay calendarios conectados: «mi calendario» y «mis citas» se contestan aquí. */
  calendar?: boolean;
  /** Nombre con el que se menciona a la niña en la orden. */
  kidName?: string;
}

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const NUMBERS: Record<string, number> = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20, treinta: 30, cuarenta: 40 };
const NUMBER = `\\d{1,3}|${Object.keys(NUMBERS).join('|')}`;
const amount = (word: string): number => NUMBERS[word] ?? Number(word);

/** Sin tildes ni mayúsculas y con la MISMA longitud, para poder recortar sobre el texto original. */
function fold(value: string): string {
  return [...value].map((char) => {
    const plain = char.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return plain.length === char.length ? plain : char;
  }).join('');
}

const pad = (value: number) => String(value).padStart(2, '0');
function addDays(ymd: string, days: number): string {
  return new Date(Date.parse(`${ymd}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}
function validDate(year: number, month: number, day: number): string | null {
  const ymd = `${year}-${pad(month)}-${pad(day)}`;
  const parsed = new Date(`${ymd}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === ymd ? ymd : null;
}

/** Ese día del mes; si el mes no llega, su último día. */
function monthDate(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(Math.min(day, new Date(Date.UTC(year, month, 0)).getUTCDate()))}`;
}

/** Siguiente fecha de un recordatorio que se repite, siempre posterior a `after`. */
export function nextRepeatDate(date: string, repeat: ReminderRepeat, after: string, day = Number(date.slice(8))): string {
  if (repeat === 'monthly') {
    let [year, month] = [Number(date.slice(0, 4)), Number(date.slice(5, 7))], next = date;
    for (; next <= after; next = monthDate(year, month, day)) if (month === 12) { year += 1; month = 1; } else month += 1;
    return next;
  }
  const step = repeat === 'daily' ? 1 : 7;
  const behind = Math.floor((Date.parse(`${after}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000);
  return behind < 0 ? date : addDays(date, (Math.floor(behind / step) + 1) * step);
}

class Cutter {
  private readonly gone: boolean[];
  private readonly folded: string;
  constructor(private readonly original: string) {
    this.folded = fold(original);
    this.gone = new Array<boolean>(original.length).fill(false);
  }
  private view(): string { return [...Array(this.folded.length).keys()].map((i) => (this.gone[i] ? ' ' : this.folded[i])).join(''); }
  test(pattern: RegExp): boolean { return pattern.test(this.view()); }
  take(pattern: RegExp): RegExpExecArray | null {
    const match = pattern.exec(this.view());
    if (match) for (let i = match.index; i < match.index + match[0].length; i += 1) this.gone[i] = true;
    return match;
  }
  rest(): string { return [...Array(this.original.length).keys()].map((i) => (this.gone[i] ? ' ' : this.original[i])).join('').replace(/\s+/g, ' ').trim(); }
}

/** «el jueves», «pasado mañana», «el 14», «el 14 de enero» al final de una pregunta. */
function listedDay(all: string, today: string): string | null {
  if (/\bpasado manana[?.!]*$/.test(all)) return addDays(today, 2);
  const week = all.match(new RegExp(`\\b(?:el|este|proximo)\\s+(${WEEKDAYS.join('|')})[?.!]*$`));
  if (week) return addDays(today, ((WEEKDAYS.indexOf(week[1]!) - new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7) + 1);
  const exact = all.match(new RegExp(`\\bel\\s+(?:dia\\s+)?(\\d{1,2})(?:\\s+de\\s+(${MONTHS.join('|')}))?[?.!]*$`));
  if (!exact) return null;
  const year = Number(today.slice(0, 4)), month = exact[2] ? MONTHS.indexOf(exact[2]) + 1 : Number(today.slice(5, 7)), dayNumber = Number(exact[1]);
  const first = validDate(year, month, dayNumber); if (first && first >= today) return first;
  return exact[2] ? validDate(year + 1, month, dayNumber) : validDate(month === 12 ? year + 1 : year, month === 12 ? 1 : month + 1, dayNumber);
}

/**
 * Los días de una pregunta, estén donde estén: «mañana», «el sábado», «este fin de semana», «el 14 de enero», «esta semana».
 * `rest` es la frase sin esas palabras. Sin día dicho devuelve null.
 */
export function spokenDays(command: string, today: string): { from: string; days: number; rest: string } | null {
  const text = fold(command.normalize('NFC')), week = new Date(`${today}T00:00:00Z`).getUTCDay();
  const cut = (pattern: RegExp, from: (match: RegExpExecArray) => string | null, days = 1) => {
    const match = pattern.exec(text), date = match ? from(match) : null;
    return match && date ? { from: date, days, rest: `${text.slice(0, match.index)} ${text.slice(match.index + match[0].length)}`.replace(/\s+/g, ' ').trim() } : null;
  };
  const weekend = cut(/\b(?:(?:para|en|durante)\s+)?(?:el|este|proximo)?\s*(?:proximo\s+)?(?:fin de semana|finde)(?:\s+que viene)?\b/, () => addDays(today, week === 0 ? 0 : 6 - week), week === 0 ? 1 : 2);
  return weekend
    ?? cut(/\b(?:(?:para|en|durante)\s+)?(?:esta semana|la semana|toda la semana|los proximos dias|estos dias|los proximos \d dias)\b/, () => today, 7)
    ?? cut(/\b(?:para\s+|de\s+)?pasado manana\b/, () => addDays(today, 2))
    ?? cut(new RegExp(`\\b(?:para\\s+|de\\s+)?(?:el|este|proximo)?\\s*(?:proximo\\s+)?(?<!santo )(${WEEKDAYS.join('|')})(?:\\s+que viene)?\\b`), (match) => addDays(today, (WEEKDAYS.indexOf(match[1]!) - week + 7) % 7))
    ?? cut(new RegExp(`\\b(?:para\\s+|de\\s+)?el\\s+(?:dia\\s+)?(\\d{1,2})(?:\\s+de\\s+(${MONTHS.join('|')}))?\\b`), (match) => listedDay(`el ${match[1]}${match[2] ? ` de ${match[2]}` : ''}`, today))
    ?? cut(/\b(?:para\s+|de\s+)?(?:manana)(?:\s+por la (?:manana|tarde|noche))?\b(?<!(?:la|esta) manana)/, () => addDays(today, 1))
    ?? cut(/\b(?:para\s+|de\s+)?(?:hoy|ahora mismo|ahora|esta (?:manana|tarde|noche))\b/, () => today);
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** El aviso previo: mismo día y hora menos esos minutos. */
export function leadTime(date: string, time: string, minutes: number): { date: string; time: string } {
  const at = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) - minutes, days = Math.floor(at / 1440), rest = at - days * 1440;
  return { date: addDays(date, days), time: `${pad(Math.floor(rest / 60))}:${pad(rest % 60)}` };
}

export function parseReminderIntent(command: string, context: ReminderIntentContext, said: { date?: boolean; time?: boolean } = {}): ReminderIntent | null {
  const input = command.normalize('NFC').replace(/\s+/g, ' ').trim().replace(/^([¿¡\s]*(?:(?:oye|hola|ok|vale)[ ,]+)?(?:janus\b[\s,.:]*)?)(?:despi[eé]rtame|lev[aá]ntame)\b(.*)$/i, (_all, lead: string, rest: string) => `${lead}pon una alarma${/\b(?:tarde|noche|am|pm|en|dentro)\b|de la ma[nñ]ana/i.test(rest) ? rest : rest.replace(/\ba las? \S+(?: y (?:media|cuarto)| menos cuarto)?/i, '$& de la mañana')}`);
  if (!input || input.length > 600) return null;
  const kid = fold(context.kidName?.trim() || 'Kendra');
  const cut = new Cutter(input);
  cut.take(/^\s*[¿¡]?\s*(?:(?:oye|hola|ok|vale)[ ,]+)?janus\b[\s,.:]*/);
  const all = fold(cut.rest()).replace(/^[¿¡\s]+/, '');

  const complete = all.match(/^(?:completa|termina|cierra|marca)\s+(?:como\s+)?(?:hech[oa]\s+)?(?:el\s+|mi\s+)?(?:recordatorio|aviso)\s+(?:de\s+(?:que\s+)?)?(.{2,120}?)(?:\s+como\s+hech[oa])?[.!]*$/);
  if (complete) return { type: 'complete', query: complete[1]!.trim() };
  const remove = all.match(/^(?:borra|elimina|anula|quita|cancela|para|apaga)(?:me)?\s+(?:el\s+|la\s+|mi\s+|ese\s+|esa\s+)?(?:(recordatorio|aviso|cita)\s+(?:de\s+(?:que\s+)?|del\s+|con\s+)?(.{2,120}?)|(alarma|temporizador)(?:\s+de\s+(?:las?\s+)?.{1,40}?)?)[.!]*$/);
  if (remove) return { type: 'complete', query: (remove[2] ?? remove[3])!.trim(), remove: true };

  const move = all.match(/^(?:cambia|mueve|pasa|pospon|aplaza|retrasa|adelanta)(?:me)?\s+(?:el\s+|la\s+|mi\s+)?(?:recordatorio|aviso|alarma)\s+(?:de\s+(?:que\s+)?|del\s+)(?=\S)/);
  if (move) {
    const seen: { date?: boolean; time?: boolean } = {}, inner = parseReminderIntent(`recuérdame ${cut.rest().replace(/^[¿¡\s]+/, '').slice(move[0].length).replace(/\s+(?:para|al?)\s+(?=(?:el|la|las|dentro|ma[ñn]ana|pasado|hoy|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|\d{1,2})\b)/i, (gap) => (/a\s*$/i.test(gap) && !/para/i.test(gap) ? ' a ' : /al\s*$/i.test(gap) ? ' el ' : ' '))}`, context, seen);
    if (inner?.type !== 'create' || (!seen.date && !seen.time)) return { type: 'incomplete', reason: inner?.type === 'incomplete' ? inner.reason : 'when' };
    return { type: 'move', query: fold(inner.text).replace(/^(?:el|la|los|las|lo)\s+/, ''), ...(seen.date ? { date: inner.date } : {}), ...(seen.time ? { time: inner.time } : {}) };
  }

  // «Pon un temporizador de 5 minutos»: un aviso a la hora exacta en que termina.
  const timer = all.match(new RegExp(`^(?:pon|inicia|activa|programa|crea|haz)(?:me|nos)?\\s+(?:un\\s+|el\\s+)?(?:temporizador|timer|cuenta atras)\\s+(?:de|en|a|para|con)\\s+(?:(media)\\s+hora|(${NUMBER})\\s*(segundos?|minutos?|horas?)(?:\\s+y\\s+(media))?)(?:\\s+(?:para|de)\\s+(.{2,120}?))?[.!]*$`));
  if (timer) {
    const count = timer[1] ? 30 : amount(timer[2]!), unit = timer[1] ? 'm' : timer[3]![0]!;
    const minutes = unit === 'h' ? count * 60 + (timer[4] ? 30 : 0) : unit === 's' ? Math.max(1, Math.round(count / 60)) : count;
    if (!(minutes >= 1) || minutes > 1440) return { type: 'incomplete', reason: 'when' };
    const end = Number(context.time.slice(0, 2)) * 60 + Number(context.time.slice(3, 5)) + minutes, what = timer[5] ? `: ${input.replace(/[.!]+$/, '').slice(-timer[5].length)}` : '';
    return { type: 'create', text: `Temporizador${what}`, date: addDays(context.today, Math.floor(end / 1440)), time: `${pad(Math.floor((end % 1440) / 60))}:${pad(end % 60)}`, audience: 'self', assumedTime: false };
  }

  // Consultar. El correo conserva su ruta de siempre; el calendario externo también, mientras no esté conectado.
  if (!(context.calendar ? /\b(?:correos?|gmail|drive)\b/ : /\b(?:calendario|calendar|correos?|gmail|drive)\b/).test(all)) {
    const day = listedDay(all, context.today);
    if (day && /^(?:dime\s+|mira\s+)?que\s+(?:citas?\s+|reuniones\s+|planes\s+|recordatorios\s+)?(?:tengo|tenemos|hay)\b/.test(all)) return { type: 'list', range: 'day', date: day };
    if (context.calendar && !new RegExp(`\\b${escapeRegExp(kid)}\\b`).test(all)) {
      if (/\b(?:proxima|siguiente)\s+(?:cita|reunion)\b/.test(all) && /^(?:cual|cuando|dime|que|a que hora|mi)\b/.test(all)) return { type: 'list', range: 'next' };
      if (/^(?:(?:que|cuales|cual|dime|leeme|muestrame|ensename|lista|ver|mira|revisa|consulta)\b.*\b)?(?:mis?\s+)?(?:calendarios?|calendar|agenda|citas|reuniones)(?:\s+(?:tengo|hay))?(?:\s+(?:de|para|en))?(?:\s+(?:mi|el|la))?(?:\s+(?:calendario|agenda))?(?:\s+(?:de\s+|para\s+)?(?:hoy|manana|esta semana|la semana))?[?.!]*$/.test(all)) {
        return day ? { type: 'list', range: 'day', date: day } : { type: 'list', range: /\bhoy\b/.test(all) ? 'today' : /\bmanana\b/.test(all) ? 'tomorrow' : 'week' };
      }
    }
    const asksList = /^(?:que|cuales|cual|dime|leeme|muestrame|ensename|lista|ver)\b.*\brecordatorios?\b/.test(all)
      || /^(?:mis\s+)?recordatorios(?:\s+(?:de\s+)?(?:hoy|manana|pendientes|esta semana|de la semana))?[?.!]*$/.test(all)
      || /^(?:dime\s+)?que\s+(?:tengo|tenemos|hay)\s+(?:para\s+|que hacer\s+)?(?:hoy|manana|esta semana|pendiente)[?.!]*$/.test(all);
    if (asksList) return { type: 'list', range: /\bhoy\b/.test(all) ? 'today' : /\bmanana\b/.test(all) ? 'tomorrow' : /\bsemana\b/.test(all) ? 'week' : 'all' };
  }

  // Crear. «Recuérdame» basta; los verbos genéricos exigen que además haya fecha u hora.
  const strong = cut.take(/^\s*[¿¡]?\s*(?:(?:por favor|puedes|quiero que|necesito que)[ ,]+)?(?:me\s+|nos\s+)?(?:recuerda|recuerde|recuerdes|recordar)(me|nos|le|les)?\b/);
  const weak = strong ? null
    : cut.take(/^\s*(?:pon|crea|haz|programa|anade|agrega|apunta|anota)(me|nos|le)?\s+(?:un\s+|una\s+|el\s+)?(?:nuevo\s+|nueva\s+)?(?:recordatorio|aviso|alarma)\b/)
      ?? cut.take(/^\s*(?:apunta|anota|anade|agrega)(me|nos|le)?\s+(?:como|en|a)\s+(?:mis\s+)?tareas?\s*[:,]?/) // con hora, una tarea es un aviso
      ?? cut.take(/^\s*(?:avisa|agenda|apunta|anota|programa)(me|nos|le)?\b/);
  if (!strong && !weak) return null;
  // «Recuérdame qué dijimos», «recuérdame cuál es…» son preguntas, no avisos.
  if (/\brecu[eé]rda(?:me|nos)\s+(?:qué|cuál|cuáles|quién|quiénes|cómo|cuándo|cuánto|cuánta|cuántos|cuántas|dónde|por\s+qué)(?=\s)/iu.test(input)) return null;

  // ¿Para quién?
  const voice = (strong ?? weak)![1];
  let audience: ReminderAudience = 'self';
  const kidPattern = escapeRegExp(kid);
  if (cut.take(new RegExp(`^\\s*(?:a|para)\\s+(?:${kidPattern}\\s+y\\s+(?:a\\s+|para\\s+)?(?:mi|nosotros)|mi\\s+y\\s+(?:a\\s+|para\\s+)?${kidPattern}|los\\s+dos|ambos)\\b`))) audience = 'both';
  else if (cut.take(new RegExp(`^\\s*(?:a|para)\\s+${kidPattern}\\b`))) audience = voice === 'nos' || voice === 'me' ? 'both' : 'kid';
  else if (voice === 'nos' && cut.test(new RegExp(`\\b${kidPattern}\\b`))) audience = 'both';
  else if (voice === 'le' || voice === 'les') return null; // «recuérdale a Pedro…»: no es la agenda de la casa

  let repeat: ReminderRepeat | undefined;
  let date: string | null = null;
  let time: string | null = null;
  let explicitDay = false;
  let assumedTime = false;
  const nowMinutes = Number(context.time.slice(0, 2)) * 60 + Number(context.time.slice(3, 5));

  // Avisos previos: «…, un día antes y 2 horas antes». Van aparte de la hora, que sigue siendo la de la cita.
  const leads: number[] = [];
  for (let one: RegExpExecArray | null; (one = cut.take(new RegExp(`(?:,?\\s*\\b(?:y|e|con|avisame|aviso|tambien)\\s+|,\\s*)*\\b(?:(media)\\s+hora|(el|${NUMBER})\\s+(minutos?|horas?|dias?|semanas?))\\s+antes\\b(?!\\s+(?:de|del|que)\\b)`)));) {
    const unit = one[1] ? 'm' : one[3]![0]!, minutes = (one[1] ? 30 : one[2] === 'el' ? 1 : amount(one[2]!)) * ({ m: 1, h: 60, d: 1440, s: 10_080 }[unit] ?? 1);
    if (minutes > 0 && minutes <= 43_200 && !leads.includes(minutes)) leads.push(minutes);
  }

  // Relativo: «en 20 minutos», «dentro de media hora», «en 3 días».
  const relative = cut.take(new RegExp(`\\b(?:en|dentro de)\\s+(?:(media)\\s+hora|(${NUMBER})\\s+(minutos?|horas?|dias?|semanas?)(?:\\s+y\\s+(media))?)(?![a-z0-9])`));
  if (relative) {
    const count = relative[1] ? 30 : amount(relative[2]!);
    const unit = relative[1] ? 'minuto' : relative[3]!;
    if (unit.startsWith('minuto') || unit.startsWith('hora')) {
      const minutes = nowMinutes + (unit.startsWith('hora') ? count * 60 + (relative[4] ? 30 : 0) : count);
      date = addDays(context.today, Math.floor(minutes / 1440));
      time = `${pad(Math.floor((minutes % 1440) / 60))}:${pad(minutes % 60)}`;
    } else date = addDays(context.today, count * (unit.startsWith('semana') ? 7 : 1));
    explicitDay = true;
  }

  let weekday: RegExpExecArray | null = null, monthDay: number | undefined;
  const EACH_MONTH = '(?:cada\\s+mes|todos\\s+los\\s+meses|mensualmente|al\\s+mes)', MONTH_DAY = '(?:(?:el|los)\\s+)?(?:dias?\\s+)?(\\d{1,2}|primer(?:o)?(?:\\s+dia)?|ultimo(?:\\s+dia)?)';
  const monthly = cut.take(new RegExp(`\\b${MONTH_DAY}\\s+(?:de\\s+)?${EACH_MONTH}\\b`)) ?? cut.take(new RegExp(`\\b${EACH_MONTH}[,]?\\s+(?:(?:el|los)\\s+dias?\\s+|el\\s+)(\\d{1,2}|primer(?:\\s+dia)?|ultimo(?:\\s+dia)?)\\b`)) ?? cut.take(new RegExp(`\\b${EACH_MONTH}\\b`));
  if (monthly) {
    const said = monthly[1]; monthDay = !said ? Number(cut.take(/\b(?:el\s+)?dia\s+(\d{1,2})\b/)?.[1]) || undefined : said.startsWith('primer') ? 1 : said.startsWith('ultimo') ? 31 : Number(said);
    if (!monthDay || monthDay > 31) return { type: 'incomplete', reason: 'month-day' };
    repeat = 'monthly'; const first = monthDate(Number(context.today.slice(0, 4)), Number(context.today.slice(5, 7)), monthDay);
    date = first < context.today ? nextRepeatDate(first, 'monthly', context.today, monthDay) : first; explicitDay = true;
  }
  if (cut.take(/\b(?:todos los dias|cada dia|a diario|diariamente)\b/)) repeat = 'daily';
  else if ((weekday = cut.take(/\b(?:todos los|cada)\s+(lunes|martes|miercoles|jueves|viernes|sabados?|domingos?)\b/))) repeat = 'weekly';

  // Hora antes que el día: así «de la mañana» no se confunde con «mañana».
  let period: string | undefined;
  if (!time) {
    const minuteWords = 'y media|y cuarto|menos cuarto|y diez|y veinte|menos diez|menos veinte|y cinco|menos cinco';
    const clock = cut.take(new RegExp(`\\b(?:a|sobre|para)\\s+las?\\s+(\\d{1,2}|${Object.keys(NUMBERS).slice(0, 14).join('|')})(?:\\s*[:.h]\\s*(\\d{2}))?(?:\\s+(${minuteWords}))?(?:\\s*(?:horas|h)\\b)?(?:\\s*(?:de|por|en)\\s+la\\s+(manana|tarde|noche|madrugada)|\\s*(am|pm|a\\.m\\.|p\\.m\\.))?(?![a-z0-9])`));
    if (clock) {
      let hour = amount(clock[1]!);
      let minute = clock[2] ? Number(clock[2]) : 0;
      const extra = clock[3];
      if (extra) {
        const value = extra.endsWith('media') ? 30 : extra.endsWith('cuarto') ? 15 : amount(extra.split(' ')[1]!);
        if (extra.startsWith('menos')) { hour -= 1; minute = 60 - value; } else minute = value;
      }
      period = clock[4] ?? (clock[5]?.startsWith('p') ? 'tarde' : clock[5] ? 'manana' : undefined);
      if (!period) period = cut.take(/\b(?:por|de|en)\s+la\s+(manana|tarde|noche)\b/)?.[1] ?? cut.take(/\besta\s+(tarde|noche)\b/)?.[1];
      if (period === 'noche' && hour >= 1 && hour <= 4) { /* «la una de la noche» ya es la madrugada */ }
      else if ((period === 'tarde' || period === 'noche') && hour < 12) hour += 12;
      else if (period === 'manana' && hour === 12) hour = 0;
      // «a las 5» sin más se entiende por la tarde (y se dice); «05:00» es literal.
      else if (!period && hour >= 1 && hour <= 6 && !clock[1]!.startsWith('0')) { hour += 12; assumedTime = true; }
      if (hour === 12 && period === 'noche') hour = 24;
      if (hour === 24 && minute === 0) { hour = 23; minute = 59; }
      if (hour < 0 || hour > 23 || minute > 59) return { type: 'incomplete', reason: 'when' };
      time = `${pad(hour)}:${pad(minute)}`;
    } else if (cut.take(/\b(?:al|a)\s+mediodia\b/)) time = '12:00';
    else {
      const part = cut.take(/\b(?:por|en)\s+la\s+(manana|tarde|noche)\b/) ?? cut.take(/\besta\s+(manana|tarde|noche)\b/);
      if (part) {
        time = { manana: '09:00', tarde: '16:00', noche: '20:00' }[part[1] as 'manana' | 'tarde' | 'noche'];
        assumedTime = true;
        if (part[0].startsWith('esta')) { date = context.today; explicitDay = true; }
      }
    }
  }

  if (!date) {
    let match: RegExpExecArray | null;
    if (weekday || (match = cut.take(/\b(?:el\s+|este\s+)?(?:(proximo)\s+)?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)(?:\s+(que viene|proximo))?\b/))) {
      const name = weekday ? weekday[1]!.replace(/(sabado|domingo)s$/, '$1') : match![2]!;
      let delta = (WEEKDAYS.indexOf(name) - new Date(`${context.today}T00:00:00Z`).getUTCDay() + 7) % 7;
      if (delta === 0 && ((match! && (match![1] || match![3])) || (time !== null && time <= context.time))) delta = 7;
      date = addDays(context.today, delta);
      explicitDay = true;
    } else if (cut.take(/\bpasado\s+manana\b/)) { date = addDays(context.today, 2); explicitDay = true; }
    else if (cut.take(/\bmanana\b/)) { date = addDays(context.today, 1); explicitDay = true; }
    else if (cut.take(/\bhoy\b/)) { date = context.today; explicitDay = true; }
    else if (cut.take(/\b(?:la\s+)?(?:semana que viene|proxima semana)\b/)) { date = addDays(context.today, 7); explicitDay = true; }
    else if ((match = cut.take(new RegExp(`\\b(?:el\\s+)?(?:dia\\s+)?(\\d{1,2})\\s+de\\s+(${MONTHS.join('|')}|setiembre)(?:\\s+(?:de|del)\\s+(\\d{4}))?\\b`)))) {
      const month = match[2] === 'setiembre' ? 9 : MONTHS.indexOf(match[2]!) + 1;
      const year = Number(match[3] ?? context.today.slice(0, 4));
      date = validDate(year, month, Number(match[1]));
      if (date && date < context.today && !match[3]) date = validDate(year + 1, month, Number(match[1]));
      if (!date) return { type: 'incomplete', reason: 'when' };
      explicitDay = true;
    } else if ((match = cut.take(/\b(?:el\s+)?(?:dia\s+)?(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?\b/))) {
      const year = Number(match[3] ?? context.today.slice(0, 4));
      date = validDate(year, Number(match[2]), Number(match[1]));
      if (date && date < context.today && !match[3]) date = validDate(year + 1, Number(match[2]), Number(match[1]));
      if (!date) return { type: 'incomplete', reason: 'when' };
      explicitDay = true;
    } else if ((match = cut.take(/\b(?:el\s+)?dia\s+(\d{1,2})\b/))) {
      const [year, month] = [Number(context.today.slice(0, 4)), Number(context.today.slice(5, 7))];
      const sameMonth = validDate(year, month, Number(match[1]));
      date = sameMonth && sameMonth >= context.today ? sameMonth
        : month === 12 ? validDate(year + 1, 1, Number(match[1])) : validDate(year, month + 1, Number(match[1]));
      if (!date) return { type: 'incomplete', reason: 'when' };
      explicitDay = true;
    }
  }

  said.date = explicitDay; said.time = time !== null;
  if (weak && !date && !time && !repeat) return /\b(?:recordatorio|aviso|alarma)\b/.test(weak[0]) ? { type: 'incomplete', reason: 'when' } : null;

  let text = cut.rest().replace(/^[\s,.:;–-]+|[\s,.:;–-]+$/g, '');
  for (let previous = ''; previous !== text;) {
    previous = text;
    text = text.replace(/^(?:que|de que|de|para|y|a)\s+(?=\S)/iu, '').replace(/\s+(?:que|de|para|y|a|el|la|los|las)$/iu, '').replace(/^[\s,.:;–-]+|[\s,.:;–-]+$/g, '');
  }
  text = text.replace(/\s+([,.;:])/g, '$1');
  // Una alarma no necesita motivo. Sin decir mañana ni tarde, vale la próxima vez que el reloj marque esa hora.
  const alarm = Boolean(weak && /\balarma\b/.test(weak[0]));
  if (alarm && (!text || /^(?:que|de|para|por favor)$/iu.test(text))) text = 'Alarma';
  if (alarm && time && !relative && !repeat && /\ba\s+las?\s+(?:[1-9]|1[0-2]|[a-z]+)\b(?!\s*(?:de|por)\s+la|\s*[ap]\.?m)/.test(all)) {
    // Con el día dicho («mañana a las 6») es la hora de la mañana, que es para lo que se pone una alarma.
    const at = (Number(time.slice(0, 2)) % 12) * 60 + Number(time.slice(3, 5)), next = date && date !== context.today ? at : [at, at + 720, at + 1440].find((minute) => minute > nowMinutes)!;
    if (!date || date === context.today) date = addDays(context.today, Math.floor(next / 1440)); time = `${pad(Math.floor((next % 1440) / 60))}:${pad(next % 60)}`; assumedTime = true; explicitDay = true;
  }
  if (!text || /^(?:que|de|para|por favor)$/iu.test(text)) return { type: 'incomplete', reason: 'what' };
  if (!date && !time && !repeat) return { type: 'incomplete', reason: 'when' };

  if (!time) { time = '09:00'; assumedTime = true; if (date === context.today && time <= context.time && !repeat) return { type: 'incomplete', reason: 'when' }; }
  if (!date) date = time > context.time ? context.today : addDays(context.today, 1);
  if (date < context.today || (date === context.today && time < context.time)) {
    if (repeat) date = nextRepeatDate(date, repeat, context.today, monthDay);
    else if (explicitDay) return { type: 'incomplete', reason: 'past' };
  }
  return { type: 'create', text: text.charAt(0).toUpperCase() + text.slice(1, 300), date, time, audience, ...(repeat ? { repeat } : {}), ...(monthDay ? { repeatDay: monthDay } : {}), ...(leads.length ? { leads: leads.sort((one, two) => two - one) } : {}), assumedTime };
}
