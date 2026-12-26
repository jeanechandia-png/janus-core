import assert from 'node:assert/strict';
import test from 'node:test';
import { reminderCalendar } from '../packages/adapters/src/calendar-hub.js';
import { leadTime, nextRepeatDate, parseReminderIntent } from '../packages/core/src/reminder-intent.js';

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

test('«un día antes y 2 horas antes» son avisos, no texto', () => {
  const lead = (text: string) => { const one = at(text) as { text?: string; date?: string; time?: string; leads?: number[] }; return [one.text, one.date, one.time, one.leads]; };
  assert.deepEqual(lead('recuérdame el lunes a las 10 llamar al banco, un día antes y 2 horas antes'), ['Llamar al banco', '2026-12-28', '10:00', [1440, 120]]);
  assert.deepEqual(lead('recuérdame el lunes a las 10 y 2 horas antes llamar al banco'), ['Llamar al banco', '2026-12-28', '10:00', [120]]);
  assert.deepEqual(lead('recuérdame mañana a las 9 pasear, avísame media hora antes'), ['Pasear', '2026-12-27', '09:00', [30]]);
  assert.equal(lead('recuérdame mañana a las 9 llegar dos horas antes de la reunión')[3], undefined); // «antes de…» es parte de lo que hay que recordar
  assert.deepEqual(leadTime('2027-01-01', '01:00', 120), { date: '2026-12-31', time: '23:00' });
});

test('mover un recordatorio cambia solo lo que se dijo', () => {
  assert.deepEqual(at('cambia el recordatorio del seguro para el lunes'), { type: 'move', query: 'seguro', date: '2026-12-28' });
  assert.deepEqual(at('mueve el recordatorio de llamar al banco a las 12'), { type: 'move', query: 'llamar al banco', time: '12:00' });
  assert.deepEqual(at('pasa el aviso del seguro al 20 de enero a las 5 de la tarde'), { type: 'move', query: 'seguro', date: '2027-01-20', time: '17:00' });
  assert.equal(at('cambia el recordatorio del seguro').reason, 'when');
});
