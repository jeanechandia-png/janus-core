import assert from 'node:assert/strict';
import test from 'node:test';
import { reminderCalendar } from '../packages/adapters/src/calendar-hub.js';
import { nextRepeatDate, parseReminderIntent } from '../packages/core/src/reminder-intent.js';

const at = (text: string, today = '2026-12-26') => parseReminderIntent(text, { today, time: '10:00' }) as { type: string; reason?: string; text?: string; date?: string; time?: string; repeat?: string; repeatDay?: number };

test('«cada mes» se repite de verdad, y pregunta el día si falta', () => {
  for (const said of ['recuérdame cada mes el día 1 pagar el seguro', 'recuérdame el día 1 de cada mes pagar el seguro', 'recuérdame pagar el seguro el 1 de cada mes', 'recuérdame todos los meses el día 1 pagar el seguro', 'recuérdame el primer día de cada mes pagar el seguro', 'recuérdame cada mes pagar el seguro el día 1'])
    assert.deepEqual([at(said).text, at(said).date, at(said).repeat, at(said).repeatDay], ['Pagar el seguro', '2027-01-01', 'monthly', 1], said);
  assert.deepEqual([at('recuérdame el último día de cada mes a las 8 de la noche cerrar cuentas').date, at('recuérdame el último día de cada mes a las 8 de la noche cerrar cuentas').time], ['2026-12-31', '20:00']);
  assert.equal(at('recuérdame el día 26 de cada mes pagar el seguro').date, '2027-01-26'); // hoy a las 9 ya pasó
  assert.equal(at('recuérdame cada mes pagar el seguro').reason, 'month-day');
  assert.equal(at('recuérdame mañana pagar el mes de enero').repeat, undefined);
});

test('el 31 usa el último día de los meses cortos y luego vuelve al 31', () => {
  assert.equal(nextRepeatDate('2027-01-31', 'monthly', '2027-01-31', 31), '2027-02-28');
  assert.equal(nextRepeatDate('2027-02-28', 'monthly', '2027-02-28', 31), '2027-03-31');
  assert.equal(nextRepeatDate('2026-12-05', 'monthly', '2027-03-20', 5), '2027-04-05');
  const ics = (repeatDay: number, date: string) => reminderCalendar({ id: 'a', text: 'x', date, time: '09:00', repeat: 'monthly', repeatDay }, 'Europe/Amsterdam');
  assert.match(ics(1, '2027-01-01'), /RRULE:FREQ=MONTHLY;BYMONTHDAY=1\r/); assert.match(ics(31, '2027-01-31'), /RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1\r/);
});
