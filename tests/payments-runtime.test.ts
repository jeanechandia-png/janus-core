import assert from 'node:assert/strict';
import test from 'node:test';
import { PaymentsRuntime, isCalendarPaymentReminder } from '../apps/runtime/payments-runtime.js';
import type { WorkAgendaItem } from '../packages/core/src/work-agenda.js';

function rig(events: Array<{ title: string; date: string }> = [], key?: string) {
  let book: string | null = null, today = '2026-12-23'; const agenda = new Map<string, WorkAgendaItem>();
  const payments = new PaymentsRuntime({
    load: () => book, save: (value) => { book = value; }, today: () => today, calendarEvents: () => events,
    agenda: { list: () => [...agenda.values()], upsert: (item) => { agenda.set(item.id, item); }, remove: (id) => { agenda.delete(id); }, changed: () => {} },
    elevenLabsKey: async () => key,
    fetchImpl: (async () => new Response(JSON.stringify({ character_count: 40, character_limit: 100, next_invoice: { amount_due_cents: 1000, next_payment_attempt_unix: Date.parse('2027-01-09T12:00:00Z') / 1000 } }))) as unknown as typeof fetch,
  });
  return { payments, agenda, day: (value: string) => { today = value; } };
}
const row = (rigged: ReturnType<typeof rig>, id: string) => rigged.payments.view().items.find((item) => item.id === id)!;

test('trae las herramientas que pidió el dueño, sin inventar fechas ni importes', () => {
  const r = rig(), items = r.payments.view().items;
  for (const id of ['claude', 'chatgpt', 'gemini', 'kling', 'icloud', 'apple-music', 'google-one', 'elevenlabs']) { const item = items.find((one) => one.id === id); assert.ok(item, id); assert.equal(item.next, undefined, id); assert.equal(item.amount, null, id); }
  assert.equal(r.agenda.size, 0);
});

test('con fecha avisa dos días antes y un día antes; cambiarla mueve los avisos y pagar pasa al mes siguiente', () => {
  const r = rig(); r.payments.save({ id: 'claude', next: '2027-01-10', amount: '10' });
  const days = () => [...r.agenda.values()].map((item) => item.date).sort();
  assert.deepEqual(days(), ['2027-01-08', '2027-01-09']);
  r.payments.save({ id: 'claude', next: '2027-01-20' }); assert.deepEqual(days(), ['2027-01-18', '2027-01-19']); assert.equal(row(r, 'claude').amountMinor, 1000);
  r.payments.paid('claude'); assert.equal(row(r, 'claude').next, '2027-02-20');
  r.payments.save({ id: 'claude', active: false }); assert.equal(r.agenda.size, 0);
});

test('lo del calendario se marca aparte para no avisar dos veces en el teléfono', () => {
  const r = rig([{ title: 'Pago · Gemini · €3', date: '2027-01-05' }]); r.payments.refreshReminders();
  assert.equal(row(r, 'gemini').next, '2027-01-05'); assert.equal(r.agenda.size, 2); assert.ok([...r.agenda.keys()].every(isCalendarPaymentReminder));
});

test('el consumo de ElevenLabs se lee de verdad; sin clave no aparece', async () => {
  const none = rig(); await none.payments.refreshUsage(true); assert.equal(row(none, 'elevenlabs').usage, undefined);
  const r = rig([], 'clave'); await r.payments.refreshUsage(true); const item = row(r, 'elevenlabs');
  assert.deepEqual([item.usage?.used, item.usage?.limit, item.live, item.next], [40, 100, true, '2027-01-09']);
});

test('Hostinger: cada suscripción con su fecha y su importe; lo que no se renueva no avisa; sin clave queda la fila general', async () => {
  let book: string | null = null; const agenda = new Map<string, WorkAgendaItem>(), asked: string[] = []; let token: string | undefined = 'clave';
  const payments = new PaymentsRuntime({
    load: () => book, save: (value) => { book = value; }, today: () => '2026-12-23', calendarEvents: () => [],
    agenda: { list: () => [...agenda.values()], upsert: (item) => { agenda.set(item.id, item); }, remove: (id) => { agenda.delete(id); }, changed: () => {} },
    elevenLabsKey: async () => undefined, hostingerToken: async () => token,
    fetchImpl: (async (url: string) => { asked.push(String(url)); return new Response(JSON.stringify([
      { id: 'Abc_1', name: 'Hosting demo', status: 'active', billing_period: 1, billing_period_unit: 'year', currency_code: 'EUR', renewal_price: 1200, is_auto_renewed: true, next_billing_at: '2027-01-10T00:00:00Z' },
      { id: 'Abc_2', name: 'Dominio demo', status: 'active', billing_period: 2, billing_period_unit: 'year', currency_code: 'EUR', renewal_price: 2000, is_auto_renewed: true, next_billing_at: '2027-02-10T00:00:00Z' },
      { id: 'Abc_3', name: 'Prueba demo', status: 'in_trial', billing_period: 1, billing_period_unit: 'year', currency_code: 'EUR', renewal_price: 900, is_auto_renewed: false, expires_at: '2027-03-01T00:00:00Z', next_billing_at: null },
      { id: 'Abc_4', name: 'Baja demo', status: 'cancelled' },
    ])); }) as unknown as typeof fetch,
  });
  const ids = () => payments.view().items.filter((item) => item.id.startsWith('hostinger')).map((item) => item.id).sort();
  assert.deepEqual(ids(), ['hostinger']);
  await payments.refreshUsage(true); payments.refreshReminders();
  assert.deepEqual(asked, ['https://developers.hostinger.com/api/billing/v1/subscriptions']);
  assert.deepEqual(ids(), ['hostinger-abc-1', 'hostinger-abc-2', 'hostinger-abc-3']);
  const by = (id: string) => payments.view().items.find((item) => item.id === id)!;
  assert.deepEqual([by('hostinger-abc-1').next, by('hostinger-abc-1').amountMinor, by('hostinger-abc-1').manageUrl], ['2027-01-10', 1200, 'https://hpanel.hostinger.com/']);
  assert.equal(by('hostinger-abc-2').amountMinor, undefined); assert.match(by('hostinger-abc-2').plan!, /€20,00 cada 24 meses/);
  assert.equal(by('hostinger-abc-3').active, false); assert.match(by('hostinger-abc-3').plan!, /Sin renovación/);
  assert.deepEqual([...agenda.values()].map((item) => item.date).sort(), ['2027-01-08', '2027-01-09', '2027-02-08', '2027-02-09']);
  assert.match(payments.answer({ type: 'list', service: 'hostinger' }), /Hosting demo[\s\S]*Dominio demo/);
  token = undefined; await payments.refreshUsage(true); assert.deepEqual(ids(), ['hostinger']);
});
