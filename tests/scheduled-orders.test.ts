import assert from 'node:assert/strict';
import test from 'node:test';
import { ScheduledOrdersRuntime, type ScheduledRunner } from '../apps/runtime/scheduled-orders-runtime.js';
import { parseReminderIntent } from '../packages/core/src/reminder-intent.js';
import type { Thing } from '../packages/modules/home-scenes/src/command.js';
import { HomeTalk } from '../packages/modules/home-scenes/src/talk.js';
import { dueState, nextRun } from '../packages/modules/scheduled-orders/src/index.js';

const things: Thing[] = [{ id: 'a', name: 'Luz del salón', room: 'salón', kind: 'light' }, { id: 'b', name: 'Luz de la cocina', room: 'cocina', kind: 'light' }, { id: 'c', name: 'Calefactor', room: 'dormitorio', kind: 'heater' }, { id: 't', name: 'Tele', room: 'salón', kind: 'tv' }];
/** 26-12-2026 es sábado. */
function world(connected = things) {
  const state = { saved: null as string | null, now: { date: '2026-12-26', time: '18:00' }, ran: [] as string[], told: [] as string[], fail: false };
  const home = (order: string) => new HomeTalk().parse('x', order, connected);
  const runners: ScheduledRunner[] = [
    { id: 'home', can: (order) => { const found = home(order); return !found || found.type === 'status' || found.type === 'camera' ? false : found.type === 'ask' ? found.message : found.type === 'unconnected' ? 'Falta conectar la casa.' : true; }, run: async (order) => { state.ran.push(order); if (state.fail) throw new Error('la luz no contesta.'); return { ok: true, text: 'hecho.' }; } },
    { id: 'weather', can: (order, asked) => asked && /tiempo/.test(order), run: async (order) => { state.ran.push(order); return { ok: true, text: 'Sol.' }; } },
  ];
  const orders = new ScheduledOrdersRuntime({ load: () => state.saved, save: (value) => { state.saved = value; }, now: () => state.now, when: (text, now) => parseReminderIntent(text, { today: now.date, time: now.time }), runners, notify: async (message) => { state.told.push(`${message.title} · ${message.body}`); return 1; }, reachable: () => true });
  return { state, orders, say: (text: string) => { const intent = orders.intent(text); return intent ? orders.answer(intent) : null; }, plan: (text: string) => { const intent = orders.intent(text); return intent?.type === 'create' ? [intent.order, intent.date, intent.time, intent.days?.join('') ?? ''].join('|') : intent?.type ?? null; } };
}

test('entiende la hora y la repetición como se dicen de verdad', () => {
  const { plan } = world();
  assert.equal(plan('Janus, todas las noches a las 11 apaga las luces'), 'Apaga las luces|2026-12-26|23:00|0123456');
  assert.equal(plan('apaga las luces todas las noches a las once'), 'Apaga las luces|2026-12-26|23:00|0123456');
  assert.equal(plan('Apaga la luz del salón a las 23:30'), 'Apaga la luz del salón|2026-12-26|23:30|');
  assert.equal(plan('Enciende la luz del salón en 10 minutos'), 'Enciende la luz del salón|2026-12-26|18:10|');
  assert.equal(plan('de lunes a viernes a las 7 de la mañana enciende la luz de la cocina'), 'Enciende la luz de la cocina|2026-12-28|07:00|12345');
  assert.equal(plan('cada lunes a las 8:15 enciende la luz de la cocina'), 'Enciende la luz de la cocina|2026-12-28|08:15|1');
  assert.equal(plan('Los fines de semana a las 10 de la mañana enciende la luz del salón'), 'Enciende la luz del salón|2026-12-27|10:00|06');
  assert.equal(plan('Programa que todas las mañanas a las 8 me digas el tiempo')?.split('|').slice(1).join('|'), '2026-12-27|08:00|0123456');
  assert.equal(plan('apaga las luces a la 1 de la noche')?.split('|').slice(1).join('|'), '2026-12-27|01:00|');
});

test('no se mete en lo que se pide para ahora ni en recordatorios, preguntas o trabajo', () => {
  const { plan } = world();
  for (const text of ['apaga las luces', 'apaga las luces ahora', 'apaga las luces hoy', 'buenas noches', 'recuérdame a las 9 apagar las luces', 'pon una alarma a las 7', 'pon un temporizador de 10 minutos', '¿qué tiempo hará mañana a las 8?',
    '¿está encendida la luz del salón?', 'no apagues las luces a las 11', 'publica la web a las 8', 'sube la calefacción a 20 grados', 'cambia el horario de la web a las 9', 'avísame a las 8 del partido']) assert.equal(plan(text), null, text);
});

test('pregunta o avisa cuando falta algo, sin programar a medias', () => {
  const { say, state } = world(), empty = world([]);
  assert.match(say('programa que se apaguen… apaga las luces') ?? '', /hora|^$/); assert.match(empty.say('todas las noches a las 11 apaga las luces')!, /Falta conectar/);
  assert.equal(state.saved, null); assert.equal(empty.state.saved, null);
});

test('cumple una vez, avanza antes de ejecutar, cuenta el resultado y no llega tarde', async () => {
  const { say, state, orders } = world();
  assert.match(say('todas las noches a las 11 apaga las luces')!, /Programado: «Apaga las luces», todos los días a las 23:00\./);
  assert.match(say('todas las noches a las 11 apaga las luces')!, /Ya la tenía/); assert.match(say('enciende la luz del salón en 10 minutos')!, /hoy a las 18:10/);
  assert.equal(await orders.sweep(), 0); state.now = { date: '2026-12-26', time: '18:11' }; assert.equal(await orders.sweep(), 1); assert.equal(await orders.sweep(), 0);
  assert.deepEqual(state.ran, ['Enciende la luz del salón']); assert.equal(orders.list().length, 1, 'la de una sola vez se va'); assert.match(say('¿qué tienes programado?')!, /Ya pasó: «Enciende la luz del salón», hoy a las 18:10\. Hecho: hecho\./);
  state.now = { date: '2026-12-26', time: '23:00' }; state.fail = true; await orders.sweep(); assert.equal(orders.list()[0]!.date, '2026-12-27'); assert.match(state.told.at(-1)!, /no se pudo · Apaga las luces: la luz no contesta/); assert.match(say('¿qué tienes programado?')!, /La última vez: la luz no contesta/);
  state.now = { date: '2026-12-28', time: '01:00' }; const before = state.ran.length; await orders.sweep(); assert.equal(state.ran.length, before, 'dos horas tarde no se cumple'); assert.match(state.told.at(-1)!, /no la cumplí/); assert.equal(orders.list()[0]!.date, '2026-12-29');
});

test('se ven y se quitan hablando', () => {
  const { say, orders } = world();
  say('todas las noches a las 11 apaga las luces'); say('de lunes a viernes a las 7 de la mañana enciende la luz de la cocina');
  assert.match(say('qué órdenes tienes programadas')!, /todos los días a las 23:00[\s\S]*de lunes a viernes a las 07:00/);
  assert.match(say('quita la orden programada de la cocina')!, /Quitada: «Enciende la luz de la cocina»/); assert.equal(orders.list().length, 1);
  assert.match(say('quita todas las órdenes programadas')!, /Quitada/); assert.match(say('¿qué hay programado?')!, /ninguna/);
});

test('fechas: semana, hora límite y cambio de día', () => {
  assert.equal(nextRun({ date: '2026-12-25', days: [1, 2, 3, 4, 5] }, '2026-12-25'), '2026-12-28'); assert.equal(nextRun({ date: '2026-12-25' }, '2026-12-25'), null);
  assert.equal(dueState({ date: '2026-12-26', time: '23:55' }, { date: '2026-12-27', time: '00:05' }), 'run'); assert.equal(dueState({ date: '2026-12-26', time: '23:55' }, { date: '2026-12-27', time: '00:20' }), 'late');
});
