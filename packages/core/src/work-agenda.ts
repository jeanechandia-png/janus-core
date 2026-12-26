/**
 * Agenda del colaborador (plantilla laboral).
 *
 * Privacidad (decisión del CEO, 10-nov-2026):
 * - 'private': recordatorios personales. Solo los ve su dueño. El CEO NO los recibe por ninguna ruta.
 * - 'work':    todo lo relacionado con la empresa. Lo ven su dueño y el CEO.
 * Reglas que no dependen de la interfaz: la disponibilidad de trabajo y cualquier elemento ligado a un
 * proyecto son SIEMPRE 'work' (un asunto de empresa no puede marcarse como privado).
 * Módulo puro: la persistencia vive en SqliteStore y la autorización en el runtime.
 */
export type WorkAgendaKind = 'reminder' | 'availability';
export type WorkAgendaVisibility = 'private' | 'work';

export interface WorkAgendaItem {
  id: string;
  principalId: string;
  kind: WorkAgendaKind;
  visibility: WorkAgendaVisibility;
  /** Día local de la persona, AAAA-MM-DD. */
  date: string;
  /** HH:MM (opcional). En disponibilidad es la hora de inicio. */
  time?: string;
  endTime?: string;
  text: string;
  projectId?: string;
  /** Zona horaria IANA del dispositivo que lo creó: los avisos saltan a la hora local de la persona. */
  timeZone?: string;
  /** Se repite: al pasar el día, el mismo elemento avanza a la fecha siguiente. */
  repeat?: 'daily' | 'weekly' | 'monthly';
  /** Solo con «cada mes»: el día pedido (1–31). En los meses más cortos vale su último día. */
  repeatDay?: number;
  done: boolean;
  createdAt: string;
  updatedAt: string;
}

export const WORK_AGENDA_TEXT_MAX = 500;
export const WORK_AGENDA_MAX_ITEMS = 400;

const SAFE_ID = /^[A-Za-z0-9_.:-]{1,128}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function validDate(value: string): boolean {
  if (!DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validTimeZone(value: string | undefined): value is string {
  if (!value || value.length > 64) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: value }); return true; } catch { return false; }
}

export function validateWorkAgendaItem(item: WorkAgendaItem): WorkAgendaItem {
  if (!SAFE_ID.test(item.id)) throw new Error('agenda item id is invalid');
  if (!item.principalId.trim()) throw new Error('agenda principal is required');
  if (item.kind !== 'reminder' && item.kind !== 'availability') throw new Error('agenda kind is invalid');
  if (!validDate(item.date)) throw new Error('agenda date is invalid');
  if (item.time !== undefined && !TIME.test(item.time)) throw new Error('agenda time is invalid');
  if (item.endTime !== undefined && !TIME.test(item.endTime)) throw new Error('agenda end time is invalid');
  if (item.time && item.endTime && item.endTime <= item.time) throw new Error('agenda end time must be after start');
  if (item.repeat !== undefined && item.repeat !== 'daily' && item.repeat !== 'weekly' && item.repeat !== 'monthly') throw new Error('agenda repeat is invalid');
  const repeatDay = item.repeat === 'monthly' ? item.repeatDay ?? Number(item.date.slice(8)) : undefined;
  if (repeatDay !== undefined && !(Number.isInteger(repeatDay) && repeatDay >= 1 && repeatDay <= 31)) throw new Error('agenda repeat day is invalid');
  const text = item.text.trim();
  if (item.kind === 'reminder' && !text) throw new Error('agenda text is required');
  if (text.length > WORK_AGENDA_TEXT_MAX) throw new Error('agenda text is too long');
  if (item.projectId !== undefined && !SAFE_ID.test(item.projectId)) throw new Error('agenda project id is invalid');
  if (!Number.isFinite(Date.parse(item.createdAt)) || !Number.isFinite(Date.parse(item.updatedAt))) {
    throw new Error('agenda timestamps are invalid');
  }
  // Un asunto de empresa nunca es privado, lo pida quien lo pida.
  const visibility: WorkAgendaVisibility = item.kind === 'availability' || item.projectId
    ? 'work'
    : item.visibility === 'work' ? 'work' : 'private';
  return {
    id: item.id,
    principalId: item.principalId.trim(),
    kind: item.kind,
    visibility,
    date: item.date,
    ...(item.time ? { time: item.time } : {}),
    ...(item.endTime ? { endTime: item.endTime } : {}),
    text,
    ...(item.projectId ? { projectId: item.projectId } : {}),
    ...(validTimeZone(item.timeZone) ? { timeZone: item.timeZone } : {}),
    ...(item.repeat ? { repeat: item.repeat } : {}),
    ...(repeatDay ? { repeatDay } : {}),
    done: item.done === true,
    createdAt: new Date(item.createdAt).toISOString(),
    updatedAt: new Date(item.updatedAt).toISOString(),
  };
}

function byWhen(a: WorkAgendaItem, b: WorkAgendaItem): number {
  const ka = `${a.date} ${a.time ?? '99:99'} ${a.id}`;
  const kb = `${b.date} ${b.time ?? '99:99'} ${b.id}`;
  return ka < kb ? -1 : ka > kb ? 1 : 0;
}

/** Lo que ve la propia persona: todo lo suyo (privado incluido), nada de nadie más. */
export function agendaForOwner(items: readonly WorkAgendaItem[], principalId: string, fromDate?: string): WorkAgendaItem[] {
  return items
    .filter((item) => item.principalId === principalId && (!fromDate || item.date >= fromDate || !item.done))
    .map((item) => ({ ...item }))
    .sort(byWhen);
}

/** Lo que ve el CEO: solo asuntos de empresa. Los privados no salen ni resumidos ni contados. */
export function agendaForFounder(items: readonly WorkAgendaItem[], principalId?: string): WorkAgendaItem[] {
  return items
    .filter((item) => item.visibility === 'work' && (!principalId || item.principalId === principalId))
    .map((item) => ({ ...item }))
    .sort(byWhen);
}
