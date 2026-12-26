/**
 * Pagos y consumos: qué se paga, cuándo, cuánto y con qué avisos. Pieza pura: no guarda, no llama a nadie y no trae
 * fechas ni precios de nadie. Lo que no se sabe se queda sin fecha; nunca se rellena con una suposición.
 */
export type PaymentEvery = 'month' | 'year';
export type PaymentCurrency = 'EUR' | 'USD';
export interface PaymentUsage { used: number; limit?: number; unit: string; at: string }
export interface Payment {
  id: string; name: string; plan?: string; amountMinor?: number; currency: PaymentCurrency; every: PaymentEvery;
  /** Próximo cobro, AAAA-MM-DD. Sin él no hay avisos. */
  next?: string;
  /** Día del mes pactado: un 31 pasa por el 28 de febrero y vuelve al 31. */
  day?: number;
  /** El proveedor cobra solo: al pasar la fecha avanza al ciclo siguiente. Si no, queda pendiente hasta marcarlo pagado. */
  auto: boolean; lastPaid?: string; usage?: PaymentUsage; active: boolean; updatedAt: string;
}
export interface PaymentService { id: string; name: string; match: RegExp; manageUrl: string; usageUrl?: string }

/** Servicios conocidos: solo nombre y página oficial. */
export const PAYMENT_SERVICES: readonly PaymentService[] = [
  { id: 'claude', name: 'Claude', match: /\bclaude\b|\banthropic\b/, manageUrl: 'https://claude.ai/settings/billing', usageUrl: 'https://claude.ai/settings/usage' },
  { id: 'chatgpt', name: 'ChatGPT', match: /chat ?gpt|\bopenai\b/, manageUrl: 'https://chatgpt.com/' },
  { id: 'gemini', name: 'Gemini', match: /\bgemini\b|google ai\b/, manageUrl: 'https://one.google.com/' },
  { id: 'google-one', name: 'Google · espacio', match: /google one|espacio (de |en )?google|google ?(space|drive|storage)|google · espacio/, manageUrl: 'https://one.google.com/', usageUrl: 'https://one.google.com/storage' },
  { id: 'kling', name: 'Kling AI', match: /\bkling\b/, manageUrl: 'https://app.klingai.com/' },
  { id: 'elevenlabs', name: 'ElevenLabs', match: /eleven ?labs|11 ?labs/, manageUrl: 'https://elevenlabs.io/app/subscription' },
  { id: 'icloud', name: 'iCloud', match: /\bi ?cloud\b/, manageUrl: 'https://apps.apple.com/account/subscriptions' },
  { id: 'apple-music', name: 'Apple Music', match: /apple music/, manageUrl: 'https://apps.apple.com/account/subscriptions' },
  { id: 'netlify', name: 'Netlify', match: /\bnetlify\b/, manageUrl: 'https://app.netlify.com/' },
  { id: 'hostinger', name: 'Hostinger', match: /\bhostinger\b/, manageUrl: 'https://hpanel.hostinger.com/' },
];
export const REMIND_DAYS = [2, 1] as const;

const DAY = 86_400_000;
const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const stamp = (date: string) => Date.parse(`${date}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const validDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(stamp(value)) && iso(stamp(value)) === value;
export const daysBetween = (from: string, to: string) => Math.round((stamp(to) - stamp(from)) / DAY);
const lastOfMonth = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

/** El cobro siguiente al dado, respetando el día pactado. */
export function nextDue(date: string, every: PaymentEvery, day = Number(date.slice(8))): string {
  const year = Number(date.slice(0, 4)), month = Number(date.slice(5, 7)) - 1;
  const at = new Date(Date.UTC(every === 'year' ? year + 1 : year, every === 'year' ? month : month + 1, 1));
  return iso(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), Math.min(day, lastOfMonth(at.getUTCFullYear(), at.getUTCMonth()))));
}
/** Primer día `day` del mes desde hoy, incluido hoy. */
export function nextOnDay(today: string, day: number): string {
  const year = Number(today.slice(0, 4)), month = Number(today.slice(5, 7)) - 1;
  const here = iso(Date.UTC(year, month, Math.min(day, lastOfMonth(year, month))));
  return here >= today ? here : nextDue(here, 'month', day);
}

/** «12,99», «€ 1.234,50», «9.00» → céntimos. */
export function parseMoney(value: unknown): number | undefined {
  const text = String(value ?? '').replace(/[€$\s]|eur(os?)?|usd|d[oó]lares/gi, '');
  if (!text) return undefined;
  const at = Math.max(text.lastIndexOf(','), text.lastIndexOf('.')), cents = at >= 0 && text.length - at <= 3 ? text.slice(at + 1) : '';
  const whole = (cents || at === text.length - 1 ? text.slice(0, at) : text).replace(/[.,]/g, '');
  if (!/^\d{1,7}$/.test(whole) || !/^\d{0,2}$/.test(cents)) throw new Error('Escribe el importe con números, por ejemplo 21,99.');
  return Number(whole) * 100 + Number(cents.padEnd(2, '0'));
}
export const money = (minor: number, currency: PaymentCurrency) => `${currency === 'USD' ? '$' : '€'}${String(Math.floor(minor / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${String(minor % 100).padStart(2, '0')}`;

export const serviceOf = (text: string) => PAYMENT_SERVICES.find((item) => item.match.test(plain(text)));

/** Datos escritos por el dueño → pago válido. Lanza un texto que se puede enseñar tal cual. */
export function validatePayment(input: Record<string, unknown>, id: string, now: string, before?: Payment): Payment {
  if (!/^[a-z0-9-]{1,48}$/.test(id)) throw new Error('Ese pago no es válido.');
  const known = PAYMENT_SERVICES.find((item) => item.id === id);
  const text = (key: string, max: number) => typeof input[key] === 'string' ? (input[key] as string).trim().slice(0, max) : undefined;
  const name = text('name', 60) || before?.name || known?.name;
  if (!name) throw new Error('Falta el nombre.');
  const next = input.next === undefined ? before?.next : input.next === null || input.next === '' ? undefined : input.next;
  if (next !== undefined && !validDay(next)) throw new Error('La fecha no es válida.');
  const amountMinor = input.amount === undefined ? before?.amountMinor : parseMoney(input.amount);
  const plan = text('plan', 60) ?? before?.plan;
  let usage = before?.usage;
  if (input.used !== undefined) {
    const number = (value: unknown) => { const n = Number(String(value ?? '').replace(',', '.')); if (!Number.isFinite(n) || n < 0) throw new Error('El consumo se escribe con números.'); return n; };
    usage = input.used === null || input.used === '' ? undefined
      : { used: number(input.used), ...(input.limit ? { limit: number(input.limit) } : {}), unit: text('unit', 24) || '%', at: now };
  }
  return {
    id, name, ...(plan ? { plan } : {}), ...(amountMinor === undefined ? {} : { amountMinor }),
    currency: input.currency === 'USD' || input.currency === 'EUR' ? input.currency : before?.currency ?? 'EUR',
    every: input.every === 'year' || input.every === 'month' ? input.every : before?.every ?? 'month',
    ...(next ? { next, day: next === before?.next && before.day ? before.day : Number(next.slice(8)) } : {}),
    auto: typeof input.auto === 'boolean' ? input.auto : before?.auto ?? true,
    ...(before?.lastPaid ? { lastPaid: before.lastPaid } : {}), ...(usage ? { usage } : {}),
    active: typeof input.active === 'boolean' ? input.active : before?.active ?? true, updatedAt: now,
  };
}

/** Lo que el proveedor cobra solo avanza al pasar la fecha. Lo demás se queda atrasado hasta que el dueño diga «pagado». */
export function rollForward(payment: Payment, today: string): Payment {
  if (!payment.auto || !payment.next || payment.next >= today) return payment;
  let next = payment.next;
  while (next < today) next = nextDue(next, payment.every, payment.day);
  return { ...payment, next };
}
export function markPaid(payment: Payment, today: string, now: string): Payment {
  if (!payment.next) return { ...payment, lastPaid: today, updatedAt: now };
  let next = nextDue(payment.next, payment.every, payment.day);
  while (next < today) next = nextDue(next, payment.every, payment.day);
  return { ...payment, next, lastPaid: today, updatedAt: now };
}

export type PaymentState = 'late' | 'today' | 'soon' | 'ok' | 'undated';
export const paymentState = (payment: Pick<Payment, 'next'>, today: string): { state: PaymentState; daysLeft: number | null } => {
  if (!payment.next) return { state: 'undated', daysLeft: null };
  const daysLeft = daysBetween(today, payment.next);
  return { state: daysLeft < 0 ? 'late' : daysLeft === 0 ? 'today' : daysLeft <= 2 ? 'soon' : 'ok', daysLeft };
};
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const longDay = (date: string) => `${Number(date.slice(8))} de ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
export const whenText = (date: string, today: string) => {
  const left = daysBetween(today, date);
  return left < 0 ? `atrasado desde el ${longDay(date)}` : left === 0 ? 'hoy' : left === 1 ? 'mañana' : left === 2 ? `en 2 días, el ${longDay(date)}` : `el ${longDay(date)}`;
};

export interface PaymentReminder { id: string; date: string; time: string; text: string }
/** Avisos de cada pago: dos días antes y un día antes, a las 09:00. */
export function planReminders(payments: readonly Payment[], today: string, time = '09:00'): PaymentReminder[] {
  return payments.filter((item) => item.active && item.next).flatMap((item) => REMIND_DAYS.map((before) => ({
    id: `ag_pay_${item.id}_${item.next}_${before}`, date: iso(stamp(item.next!) - before * DAY), time,
    text: `${before === 1 ? 'Mañana se paga' : `En ${before} días se paga`} ${item.name}${item.amountMinor === undefined ? '' : `, ${money(item.amountMinor, item.currency)}`} (${longDay(item.next!)})`,
  }))).filter((item) => item.date >= today);
}

/** Total al mes por moneda; lo anual cuenta la doceava parte. No mezcla euros con dólares. */
export function monthlyTotals(payments: readonly Payment[]): { currency: PaymentCurrency; minor: number }[] {
  return (['EUR', 'USD'] as const).map((currency) => ({ currency, minor: payments.filter((item) => item.active && item.currency === currency)
    .reduce((sum, item) => sum + Math.round((item.amountMinor ?? 0) / (item.every === 'year' ? 12 : 1)), 0) })).filter((item) => item.minor > 0);
}

export interface PaymentEvent { title: string; date: string }
/** Citas «Pago · ElevenLabs · $12,40» o «Pagar seguro» de su calendario → fecha e importe. La primera de cada una manda. */
export function paymentsFromCalendar(events: readonly PaymentEvent[], now: string): (Payment & { sharedWith?: string })[] {
  const found = new Map<string, Payment & { sharedWith?: string }>();
  for (const event of [...events].sort((a, b) => a.date.localeCompare(b.date))) {
    const title = event.title.replace(/^\s*janus\s*[—–:·-]+\s*/i, '').replace(/\s*[—–:·-]+\s*(recordatorio( \d+)?|[uú]ltimo aviso)\s*$/i, '');
    const parts = title.match(/^\s*(?:pago|pagar)\b(?:\s+(?:de|del|el|la)\b)?\s*[—–:·-]*\s*(.+?)(?:\s*[·:—–-]\s*([€$]\s*\d[\d.,]*|\d[\d.,]*\s*(?:€|\$|eur|usd)))?\s*$/i);
    if (!parts) continue;
    let amountMinor: number | undefined; try { amountMinor = parseMoney(parts[2]); } catch { /* sin importe */ }
    const currency: PaymentCurrency = /\$|usd/i.test(parts[2] ?? '') ? 'USD' : 'EUR';
    const label = parts[1]!, known = PAYMENT_SERVICES.filter((item) => item.match.test(plain(label)));
    const base = { currency, every: 'month' as const, next: event.date, day: Number(event.date.slice(8)), auto: true, active: true, updatedAt: now };
    if (!known.length) {
      const id = `cal-${plain(label).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}`;
      if (id !== 'cal-' && !found.has(id)) found.set(id, { ...base, id, name: label.charAt(0).toUpperCase() + (label === label.toUpperCase() ? label.slice(1).toLowerCase() : label.slice(1)), ...(amountMinor === undefined ? {} : { amountMinor }) });
      continue;
    }
    // Un solo cobro puede cubrir dos servicios (Gemini y el espacio de Google): el importe cuenta una vez.
    known.forEach((item, index) => { if (!found.has(item.id)) found.set(item.id, { ...base, id: item.id, name: item.name, ...(index ? { sharedWith: known[0]!.name } : amountMinor === undefined ? {} : { amountMinor }) }); });
  }
  return [...found.values()];
}

export type PaymentIntent = { type: 'total' } | { type: 'list'; service?: string } | { type: 'paid'; service: string } | { type: 'set'; service: string; next: string; amountMinor?: number; currency?: PaymentCurrency };
/** «¿Qué tengo que pagar?», «¿cuándo se paga Claude?», «Claude se paga el día 5, 21,99 euros», «ya pagué iCloud». */
export function parsePaymentIntent(text: string, today: string): PaymentIntent | null {
  const said = plain(text).replace(/[¿?¡!]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^recuerd|^recordar/.test(said)) return null;
  const service = serviceOf(said);
  if (service && /\b(ya )?(he pagado|pague|esta pagad[oa])\b/.test(said)) return { type: 'paid', service: service.id };
  const day = said.match(/\b(?:el|cada)(?: dia)? (\d{1,2})\b(?: de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre))?/);
  if (service && day && /\bpag(o|a|ar|an)\b|\bcobra/.test(said) && !/^(cuando|que|cuanto)\b/.test(said)) {
    const number = Number(day[1]); if (number < 1 || number > 31) return null;
    let next = nextOnDay(today, number);
    if (day[2]) { const month = MONTHS.indexOf(day[2]), year = Number(today.slice(0, 4)); if (number > lastOfMonth(year, month)) return null; next = iso(Date.UTC(year, month, number)); if (next < today) next = nextDue(next, 'year'); }
    const cost = said.match(/(\d+(?:[.,]\d{1,2})?) ?(euros?|€|dolares|\$|usd)|([€$]) ?(\d+(?:[.,]\d{1,2})?)/);
    return { type: 'set', service: service.id, next, ...(cost ? { amountMinor: parseMoney(cost[1] ?? cost[4])!, currency: /dol|\$|usd/.test(cost[2] ?? cost[3]!) ? 'USD' as const : 'EUR' as const } : {}) };
  }
  if (service && /^(cuando|que dia|cuanto)\b.*\b(pag|cobra|vence|renueva)/.test(said)) return { type: 'list', service: service.id };
  if (/^(?:dime )?cuanto (?:pago|gasto|me gasto|cuestan?|suman?|son)\b.*\b(?:suscripci\w+|servicios|cuotas)\b/.test(said)) return { type: 'total' };
  if (/^(que|cuales|dime|cuando)\b.{0,20}\b(pagos|suscripciones|facturas|recibos)\b(?!.*\b(clientes?|cobrar)\b)/.test(said)) return { type: 'list' };
  if (/^(que|cuanto)\b.*\b(tengo|hay|me toca|debo|falta)\b.*\bpagar\b|\b(proximos|mis) pagos\b|\bmis suscripciones\b|\bpagos (pendientes|del mes|de este mes)\b/.test(said)) return { type: 'list' };
  return null;
}
