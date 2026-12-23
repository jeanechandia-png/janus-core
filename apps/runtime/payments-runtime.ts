import {
  PAYMENT_SERVICES, longDay, markPaid, money, monthlyTotals, parsePaymentIntent, paymentState, paymentsFromCalendar, planReminders, rollForward, serviceOf, validatePayment, whenText,
  type Payment, type PaymentIntent, type PaymentUsage,
} from '../../packages/modules/payments-watch/src/index.js';
import type { WorkAgendaItem } from '../../packages/core/src/work-agenda.js';

/** Pagos y consumos del dueño: une lo que él apunta, lo que dice su calendario y lo que un proveedor deja leer. Solo su cuenta. */
export interface PaymentsRuntimeOptions {
  load: () => string | null;
  save: (value: string) => void;
  today: () => string;
  timeZone?: string | undefined;
  calendarEvents: (from: string, to: string) => ReadonlyArray<{ title: string; date: string }>;
  agenda: { list: () => WorkAgendaItem[]; upsert: (item: WorkAgendaItem) => void; remove: (id: string) => void; changed: () => void };
  elevenLabsKey: () => Promise<string | undefined>;
  fetchImpl?: typeof fetch;
}
type Row = Payment & { source: 'manual' | 'calendar' | 'provider' | 'none'; sharedWith?: string; live?: boolean };
interface ProviderReading { usage: PaymentUsage; next?: string; amountMinor?: number }

const PREFIX = 'ag_pay_', CALENDAR_PREFIX = 'ag_payc_', READING_FRESH_MS = 10 * 60_000;
/** Avisos de pagos que ya vienen de un calendario conectado: ese calendario ya suena en el teléfono. */
export const isCalendarPaymentReminder = (id: string) => id.startsWith(CALENDAR_PREFIX);
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export class PaymentsRuntime {
  private readonly fetchImpl: typeof fetch;
  private reading: ProviderReading | null = null;
  private readAt = 0;
  private busy: Promise<void> | null = null;

  constructor(private readonly options: PaymentsRuntimeOptions) { this.fetchImpl = options.fetchImpl ?? fetch; }

  private stored(): Payment[] {
    const raw = this.options.load(); if (!raw) return [];
    const list = JSON.parse(raw) as unknown; if (!Array.isArray(list)) throw new Error('No pude leer tus pagos guardados.');
    return list as Payment[];
  }
  private write(list: Payment[]): void { this.options.save(JSON.stringify(list)); this.refreshReminders(); }

  /** Lo apuntado a mano manda; lo que falte se completa con el calendario y con el proveedor. */
  rows(): Row[] {
    const today = this.options.today(), now = new Date().toISOString(), saved = new Map(this.stored().map((item) => [item.id, rollForward(item, today)]));
    const seen = new Map(paymentsFromCalendar(this.options.calendarEvents(today, addDays(today, 62)), now).map((item) => [item.id, item]));
    const ids = [...new Set([...PAYMENT_SERVICES.map((item) => item.id), ...saved.keys(), ...seen.keys()])];
    return ids.map((id): Row => {
      const mine = saved.get(id), dated = seen.get(id), reading = id === 'elevenlabs' ? this.reading : null;
      const base: Payment = mine ?? { id, name: PAYMENT_SERVICES.find((item) => item.id === id)?.name ?? dated!.name, currency: 'EUR', every: 'month', auto: true, active: true, updatedAt: now };
      const merged: Row = { ...base, source: mine?.next ? 'manual' : dated ? 'calendar' : reading?.next ? 'provider' : 'none' };
      if (!mine?.next && dated) {
        merged.next = dated.next!; merged.day = dated.day!; if (dated.sharedWith) merged.sharedWith = dated.sharedWith;
        if (mine?.amountMinor === undefined && dated.amountMinor !== undefined) { merged.amountMinor = dated.amountMinor; merged.currency = dated.currency; }
      } else if (!mine?.next && reading?.next) { merged.next = reading.next; merged.day = Number(reading.next.slice(8)); }
      if (merged.amountMinor === undefined && !merged.sharedWith && reading?.amountMinor !== undefined) { merged.amountMinor = reading.amountMinor; merged.currency = 'USD'; }
      if (reading) { merged.usage = reading.usage; merged.live = true; }
      return merged;
    });
  }

  view() {
    const today = this.options.today(), rows = this.rows();
    const order = (item: Row) => item.next ?? '9999';
    return {
      today, remindDays: [2, 1], totals: monthlyTotals(rows),
      items: rows.sort((a, b) => Number(b.active) - Number(a.active) || order(a).localeCompare(order(b)) || a.name.localeCompare(b.name)).map((item) => {
        const known = PAYMENT_SERVICES.find((service) => service.id === item.id);
        return { ...item, ...paymentState(item, today), when: item.next ? whenText(item.next, today) : null, amount: item.amountMinor === undefined ? null : money(item.amountMinor, item.currency),
          known: Boolean(known), manageUrl: known?.manageUrl ?? null, usageUrl: known?.usageUrl ?? null };
      }),
    };
  }
  /** Lo que toca en los próximos días, para la portada. */
  soon(days = 7) { return this.view().items.filter((item) => item.active && item.daysLeft !== null && item.daysLeft <= days).slice(0, 3).map(({ name, amount, when, state, daysLeft, next }) => ({ name, amount, when, state, daysLeft, next })); }

  save(input: Record<string, unknown>): Payment {
    const list = this.stored(), now = new Date().toISOString();
    let id = typeof input.id === 'string' && input.id ? input.id : '';
    if (!id) {
      const name = typeof input.name === 'string' ? input.name.trim() : '';
      if (!name) throw new Error('Falta el nombre.');
      const slug = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
      id = serviceOf(name)?.id ?? (slug ? `mio-${slug}` : '');
      if (list.some((item) => item.id === id)) throw new Error(`${name} ya está en la lista.`);
    }
    if (list.length >= 80 && !list.some((item) => item.id === id)) throw new Error('La lista de pagos está llena.');
    const row = this.rows().find((item) => item.id === id), before = list.find((item) => item.id === id);
    const next = validatePayment({ ...(row && !before ? { name: row.name } : {}), ...input }, id, now, before);
    this.write([...list.filter((item) => item.id !== id), next]);
    return next;
  }
  paid(id: string): Payment {
    const row = this.rows().find((item) => item.id === id); if (!row) throw new Error('Ese pago no está en la lista.');
    const { source: _source, sharedWith: _shared, live: _live, ...payment } = row;
    const done = markPaid(payment, this.options.today(), new Date().toISOString());
    this.write([...this.stored().filter((item) => item.id !== id), done]);
    return done;
  }

  /** Deja en la agenda exactamente los avisos que tocan: dos días antes y un día antes de cada pago. */
  refreshReminders(): void {
    const today = this.options.today(), now = new Date().toISOString(), rows = this.rows();
    const wanted = new Map(planReminders(rows.filter((item) => !item.sharedWith), today).map((item) => {
      const fromCalendar = rows.find((row) => item.id.startsWith(`${PREFIX}${row.id}_`))?.source === 'calendar';
      const id = fromCalendar ? item.id.replace(PREFIX, CALENDAR_PREFIX) : item.id;
      return [id, { ...item, id }];
    }));
    let changed = false;
    for (const item of this.options.agenda.list()) {
      if (!item.id.startsWith(PREFIX) && !item.id.startsWith(CALENDAR_PREFIX)) continue;
      const plan = wanted.get(item.id);
      if (!plan) { this.options.agenda.remove(item.id); changed = true; continue; }
      wanted.delete(item.id);
      if (plan.text !== item.text) { this.options.agenda.upsert({ ...item, text: plan.text, updatedAt: now }); changed = true; }
    }
    for (const plan of wanted.values()) {
      this.options.agenda.upsert({ ...plan, principalId: 'founder', kind: 'reminder', visibility: 'private', done: false, createdAt: now, updatedAt: now, ...(this.options.timeZone ? { timeZone: this.options.timeZone } : {}) }); changed = true;
    }
    if (changed) this.options.agenda.changed();
  }

  /** Consumo real de ElevenLabs con la clave ya conectada. Claude, ChatGPT y Gemini no ofrecen este dato para sus suscripciones. */
  async refreshUsage(force = false): Promise<void> {
    if (!force && Date.now() - this.readAt < READING_FRESH_MS) return;
    this.busy ??= (async () => {
      this.readAt = Date.now();
      const key = await this.options.elevenLabsKey(); if (!key) { this.reading = null; return; }
      const response = await this.fetchImpl('https://api.elevenlabs.io/v1/user/subscription', { headers: { 'xi-api-key': key }, redirect: 'error', signal: AbortSignal.timeout(10_000) });
      if (!response.ok) { if (response.status === 401 || response.status === 403) this.reading = null; return; }
      const data = await response.json() as { character_count?: unknown; character_limit?: unknown; next_invoice?: { amount_due_cents?: unknown; next_payment_attempt_unix?: unknown } | null };
      if (typeof data.character_count !== 'number' || typeof data.character_limit !== 'number') return;
      const at = data.next_invoice?.next_payment_attempt_unix, due = data.next_invoice?.amount_due_cents;
      this.reading = { usage: { used: data.character_count, limit: data.character_limit, unit: 'créditos', at: new Date().toISOString() },
        ...(typeof at === 'number' && at > 0 ? { next: new Date(at * 1000).toISOString().slice(0, 10) } : {}), ...(typeof due === 'number' && Number.isInteger(due) && due > 0 ? { amountMinor: due } : {}) };
    })().catch(() => { /* sin red: vale la última lectura */ }).finally(() => { this.busy = null; });
    await this.busy;
  }

  intent(command: string): PaymentIntent | null { return parsePaymentIntent(command, this.options.today()); }
  answer(intent: PaymentIntent): string {
    const today = this.options.today();
    if (intent.type === 'paid') { const item = this.paid(intent.service); return `Hecho: ${item.name} pagado.${item.next ? ` El próximo es el ${longDay(item.next)}.` : ''}`; }
    if (intent.type === 'set') {
      const item = this.save({ id: intent.service, next: intent.next, active: true, ...(intent.amountMinor === undefined ? {} : { amount: (intent.amountMinor / 100).toFixed(2), currency: intent.currency }) });
      return `Apuntado: ${item.name}${item.amountMinor === undefined ? '' : `, ${money(item.amountMinor, item.currency)}`}, el ${longDay(item.next!)}. Te aviso dos días antes y un día antes.`;
    }
    const rows = this.view().items.filter((item) => item.active);
    const line = (item: typeof rows[number]) => `${item.name}${item.amount ? `, ${item.amount}` : ''}: ${item.when}`;
    if (intent.service) {
      const item = rows.find((row) => row.id === intent.service);
      return item?.next ? `${line(item)}.` : 'No tengo la fecha de ese pago. Dímela así: «Claude se paga el día 5, 21,99 euros».';
    }
    const dated = rows.filter((item) => item.next), missing = rows.filter((item) => !item.next).map((item) => item.name);
    const until = addDays(today, 31), near = dated.filter((item) => item.next! <= until);
    return [near.length ? `Próximos pagos:\n${near.map((item) => `· ${line(item)}`).join('\n')}` : 'No hay pagos con fecha en los próximos 31 días.', missing.length ? `Sin fecha todavía: ${missing.join(', ')}.` : ''].filter(Boolean).join('\n');
  }
}
