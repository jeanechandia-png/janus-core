import assert from 'node:assert/strict';
import test from 'node:test';
import { markPaid, monthlyTotals, nextDue, nextOnDay, parseMoney, parsePaymentIntent, paymentState, paymentsFromCalendar, planReminders, rollForward, validatePayment, type Payment } from '../packages/modules/payments-watch/src/index.js';

const NOW = '2026-12-23T10:00:00.000Z', TODAY = '2026-12-23';
const make = (input: Record<string, unknown>, id = 'claude'): Payment => validatePayment(input, id, NOW);

test('el día pactado se conserva: 31 → 28 de febrero → 31, y los años bisiestos', () => {
  assert.equal(nextDue('2027-01-31', 'month', 31), '2027-02-28');
  assert.equal(nextDue('2027-02-28', 'month', 31), '2027-03-31');
  assert.equal(nextDue('2026-12-05', 'month'), '2027-01-05');
  assert.equal(nextDue('2028-02-29', 'year', 29), '2029-02-28');
  assert.equal(nextOnDay(TODAY, 5), '2027-01-05');
  assert.equal(nextOnDay(TODAY, 23), TODAY);
});

test('avisa dos días antes y un día antes; sin fecha no hay avisos', () => {
  const plan = planReminders([make({ next: '2027-01-05', amount: '21,99' }), make({}, 'icloud')], TODAY);
  assert.deepEqual(plan.map((item) => [item.date, item.time, item.text]), [
    ['2027-01-03', '09:00', 'En 2 días se paga Claude, €21,99 (5 de enero)'],
    ['2027-01-04', '09:00', 'Mañana se paga Claude, €21,99 (5 de enero)']]);
  assert.equal(planReminders([make({ next: '2026-12-24' })], TODAY).length, 1, 'el aviso ya pasado no se crea');
  assert.equal(planReminders([make({ next: '2027-01-05', active: false })], TODAY).length, 0);
});

test('lo automático avanza solo; lo manual queda atrasado hasta marcarlo pagado', () => {
  assert.equal(rollForward(make({ next: '2026-11-30' }), TODAY).next, '2026-12-30');
  const manual = make({ next: '2026-12-20', auto: false });
  assert.equal(rollForward(manual, TODAY).next, '2026-12-20');
  assert.equal(paymentState(manual, TODAY).state, 'late');
  const paid = markPaid(manual, TODAY, NOW);
  assert.equal(paid.next, '2027-01-20'); assert.equal(paid.lastPaid, TODAY);
  assert.equal(paymentState(make({}), TODAY).state, 'undated');
});

test('importes y datos no válidos', () => {
  assert.equal(parseMoney('€ 1.234,50'), 123450); assert.equal(parseMoney('9.00'), 900); assert.equal(parseMoney('22'), 2200);
  assert.equal(parseMoney('1.234'), 123400); assert.equal(parseMoney(''), undefined);
  assert.throws(() => parseMoney('mucho')); assert.throws(() => make({ next: '2027-02-30' })); assert.throws(() => make({ used: 'x' }));
  assert.throws(() => validatePayment({}, 'otro-pago', NOW), /nombre/); assert.throws(() => validatePayment({ name: 'x' }, '../x', NOW));
  assert.deepEqual(make({ used: '62', limit: '' }).usage, { used: 62, unit: '%', at: NOW });
});

test('los totales no mezclan monedas y lo anual cuenta la doceava parte', () => {
  assert.deepEqual(monthlyTotals([make({ amount: '10' }), make({ amount: '120', every: 'year' }), make({ amount: '9', currency: 'USD' }), make({ amount: '5', active: false })]),
    [{ currency: 'EUR', minor: 2000 }, { currency: 'USD', minor: 900 }]);
});

test('lee los pagos del calendario; un cobro para dos servicios cuenta una vez', () => {
  const list = paymentsFromCalendar([
    { title: 'Pago · Google AI Plus (Gemini + espacio de Google) · €3,50', date: '2027-01-03' }, { title: 'Pago · ElevenLabs · $12,40', date: '2027-02-01' },
    { title: 'Pago · ElevenLabs · $12,40', date: '2027-01-01' }, { title: 'JANUS — PAGAR SEGURO — recordatorio 1', date: '2027-01-01' }, { title: 'JANUS — PAGAR SEGURO — ÚLTIMO AVISO', date: '2027-01-01' },
    { title: 'Dentista', date: '2027-01-02' }, { title: 'Pagoda con Ana', date: '2027-01-02' }], NOW);
  assert.deepEqual(list.map((item) => [item.id, item.next, item.amountMinor, item.currency, item.sharedWith]), [
    ['elevenlabs', '2027-01-01', 1240, 'USD', undefined], ['cal-seguro', '2027-01-01', undefined, 'EUR', undefined],
    ['gemini', '2027-01-03', 350, 'EUR', undefined], ['google-one', '2027-01-03', undefined, 'EUR', 'Gemini']]);
  assert.equal(list[1]!.name, 'Seguro');
});

test('voz y texto: consultar, apuntar y marcar pagado, sin quitarle nada a los recordatorios', () => {
  assert.deepEqual(parsePaymentIntent('¿Qué tengo que pagar?', TODAY), { type: 'list' });
  assert.deepEqual(parsePaymentIntent('¿Cuándo se paga Claude?', TODAY), { type: 'list', service: 'claude' });
  assert.deepEqual(parsePaymentIntent('Claude se paga el día 5, 21,99 euros', TODAY), { type: 'set', service: 'claude', next: '2027-01-05', amountMinor: 2199, currency: 'EUR' });
  assert.deepEqual(parsePaymentIntent('el pago de iCloud es el 8 de enero', TODAY), { type: 'set', service: 'icloud', next: '2027-01-08' });
  assert.deepEqual(parsePaymentIntent('ya pagué Apple Music', TODAY), { type: 'paid', service: 'apple-music' });
  for (const other of ['recuérdame pagar Claude mañana a las 9', '¿qué tengo mañana?', 'hola', 'he pagado la luz', '¿qué es Claude?']) assert.equal(parsePaymentIntent(other, TODAY), null, other);
});
