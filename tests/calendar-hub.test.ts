import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import ICAL from 'ical.js';
import { fakeCloud, ics, soon } from './fixtures/calendar-world.js';
import { AppleCalendar, CalendarHub, isGoogleFeed, readCalendar, reminderCalendar, zonedInstant, type CalendarReminder } from '../packages/adapters/src/calendar-hub.js';

const ZONE = 'Europe/Amsterdam';
const at = (date: string, time = '00:00') => zonedInstant(date, time, ZONE);

test('lee horas, zonas, días completos, repeticiones, cambios y cancelaciones en la hora de casa', () => {
  const text = ics(
    'UID:a\nDTSTART:20270105T090000Z\nDTEND:20270105T100000Z\nSUMMARY:En UTC',
    'UID:b\nDTSTART;TZID=America/New_York:20270105T090000\nDTEND;TZID=America/New_York:20270105T093000\nSUMMARY:Llamada',
    'UID:c\nDTSTART;VALUE=DATE:20270106\nDTEND;VALUE=DATE:20270108\nSUMMARY:Viaje',
    'UID:d\nDTSTART;TZID=Europe/Amsterdam:20261201T080000\nDTEND;TZID=Europe/Amsterdam:20261201T090000\nRRULE:FREQ=WEEKLY;BYDAY=TU\nEXDATE;TZID=Europe/Amsterdam:20270112T080000\nSUMMARY:Reunión',
    'UID:d\nRECURRENCE-ID;TZID=Europe/Amsterdam:20270105T080000\nDTSTART;TZID=Europe/Amsterdam:20270105T110000\nDTEND;TZID=Europe/Amsterdam:20270105T120000\nSUMMARY:Reunión movida',
    'UID:e\nDTSTART:20270105T130000Z\nSTATUS:CANCELLED\nSUMMARY:No va',
    'UID:f\nDTSTART;TZID=Europe/Amsterdam:20261201T070000\nDURATION:PT30M\nRRULE:FREQ=DAILY\nSUMMARY:Rutina',
  );
  const found = readCalendar(text, 'google', at('2027-01-05'), at('2027-01-13'), ZONE);
  const line = (item: (typeof found)[number]) => `${item.date} ${item.time ?? '--'} ${item.title}`;
  const own = found.filter((item) => !item.routine).map(line);
  assert.deepEqual(own, ['2027-01-05 10:00 En UTC', '2027-01-05 11:00 Reunión movida', '2027-01-05 15:00 Llamada', '2027-01-06 -- Viaje', '2027-01-07 -- Viaje']);
  assert.equal(found.filter((item) => item.title === 'Rutina').length, 8);
  // El cambio de hora no mueve una cita semanal.
  const spring = readCalendar(text, 'google', at('2027-03-20'), at('2027-04-08'), ZONE).filter((item) => item.title === 'Reunión');
  assert.deepEqual(spring.map((item) => item.time), ['08:00', '08:00', '08:00']);
});

test('el aviso para el iPhone lleva alarma, repite a la misma hora y no admite texto que rompa el archivo', () => {
  const one = reminderCalendar({ id: 'ag_1', text: 'Comprar pan, leche; y más\nEND:VEVENT', date: '2027-07-01', time: '09:30' }, ZONE);
  const event = new ICAL.Component(ICAL.parse(one)).getAllSubcomponents('vevent');
  assert.equal(event.length, 1); assert.equal(event[0]!.getFirstPropertyValue('summary'), 'Comprar pan, leche; y más\nEND:VEVENT');
  assert.match(one, /DTSTART:20270701T073000Z/); assert.match(one, /BEGIN:VALARM\r\nACTION:DISPLAY[\s\S]*TRIGGER:PT0S/);
  assert.ok(one.split('\r\n').every((row) => Buffer.byteLength(row) <= 75));
  const weekly = readCalendar(reminderCalendar({ id: 'ag_2', text: 'Basura', date: '2027-03-22', time: '20:00', repeat: 'weekly' }, ZONE), 'iphone', at('2027-03-20'), at('2027-04-08'), ZONE);
  assert.deepEqual(weekly.map((item) => `${item.date} ${item.time}`), ['2027-03-22 20:00', '2027-03-29 20:00', '2027-04-05 20:00']);
});

test('solo acepta la dirección secreta de Google y no la sigue fuera de Google', async () => {
  assert.ok(isGoogleFeed('https://calendar.google.com/calendar/ical/yo%40example.com/private-abc123/basic.ics'));
  for (const bad of ['http://calendar.google.com/calendar/ical/a/private-b/basic.ics', 'https://calendar.google.com.evil.example/calendar/ical/a/private-b/basic.ics', 'https://calendar.google.com/calendar/ical/a/public/basic.ics', 'x']) assert.equal(isGoogleFeed(bad), false);
  let calls = 0;
  const hub = new CalendarHub({ zone: ZONE, configured: (source) => source === 'google', reminders: () => [], secret: async () => 'https://calendar.google.com/calendar/ical/a/private-b/basic.ics',
    fetchImpl: (async () => { calls += 1; return new Response(null, { status: 302, headers: { location: 'https://evil.example/x' } }); }) as typeof fetch });
  await hub.refresh(); assert.equal(calls, 1); assert.deepEqual(hub.stale(), ['google']); assert.deepEqual(hub.events('2020-01-01', '2040-01-01'), []);
});

test('iPhone: lee sus calendarios, copia los avisos solo en «JANUS», los actualiza y no toca nada más', async () => {
  const cloud = await fakeCloud(), dir = mkdtempSync(join(tmpdir(), 'janus-cal-')), statePath = join(dir, 'estado.json');
  try {
    let items: CalendarReminder[] = [{ id: 'ag_a', text: 'Llamar al gestor', date: soon(1), time: '09:00' }, { id: 'ag_b', text: 'Agua', date: soon(0), time: '08:00', repeat: 'daily' }, { id: 'ag_c', text: 'Ya pasó', date: soon(-3), time: '09:00' }];
    const make = () => new CalendarHub({ zone: ZONE, statePath, appleRoot: cloud.root, configured: (source) => source === 'iphone', reminders: () => items, secret: async () => JSON.stringify({ user: 'yo@example.com', password: 'abcd-efgh-ijkl-mnop' }) });
    const hub = make(); await hub.refresh(); await hub.sync();
    assert.deepEqual(hub.events(soon(0), soon(5)).map((item) => `${item.date} ${item.time} ${item.title}`), [`${soon(2)} 10:00 Peluquería & café`]);
    const folder = '/1/calendars/janus-recordatorios/'; assert.deepEqual([...cloud.files.keys()].sort(), [`${folder}ag_a.ics`, `${folder}ag_b.ics`]);
    assert.doesNotMatch(readFileSync(statePath, 'utf8'), /gestor|Agua|example/);
    // Reiniciado y sin cambios, no vuelve a escribir; lo que se repite avanza de día sin duplicarse.
    items = items.map((item) => (item.repeat ? { ...item, date: soon(1) } : item)); const before = cloud.log.length; const again = make(); await again.sync(); assert.equal(cloud.log.length, before);
    items = [{ ...items[0]!, time: '11:00' }]; await again.sync(); assert.deepEqual([...cloud.files.keys()], [`${folder}ag_a.ics`]); assert.match(cloud.files.get(`${folder}ag_a.ics`)!, /DTSTART/);
    // Sin conexión no se pierde: se reintenta.
    items = [...items, { id: 'ag_d', text: 'Nuevo', date: soon(3), time: '10:00' }]; cloud.set(false); await again.sync(); assert.equal(cloud.files.size, 1); cloud.set(true); await again.sync(); assert.equal(cloud.files.size, 2);
    items = items.map((item) => ({ ...item, done: true })); await again.sync(); assert.equal(cloud.files.size, 0);
    assert.ok(cloud.log.filter((row) => /^(PUT|DELETE|MKCALENDAR)/.test(row)).every((row) => row.includes(folder)));
    await assert.rejects(new AppleCalendar({ user: 'yo@example.com', password: 'otra' }, fetch, cloud.root).discover(), /contraseña de app/);
  } finally { cloud.close(); rmSync(dir, { recursive: true, force: true }); }
});
