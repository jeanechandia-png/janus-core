// JANUS · recordatorios por voz o texto: interpretación local, sin modelo ni red.
import assert from 'node:assert/strict';
import test from 'node:test';
import { nextRepeatDate, parseReminderIntent } from '../packages/core/src/reminder-intent.js';

const at = { today: '2026-12-22', time: '10:30' }; // martes
const create = (text: string) => {
  const intent = parseReminderIntent(text, at);
  assert.equal(intent?.type, 'create', `${text} → ${JSON.stringify(intent)}`);
  return intent as Extract<NonNullable<typeof intent>, { type: 'create' }>;
};

test('fecha, hora y texto de frases habituales', () => {
  const cases: Array<[string, string, string, string]> = [
    ['Recuérdame mañana a las 9 llamar al gestor', '2026-12-23', '09:00', 'Llamar al gestor'],
    ['Janus, recuérdame que mañana por la mañana tengo que enviar la factura de APG', '2026-12-23', '09:00', 'Tengo que enviar la factura de APG'],
    ['recuerdame en 20 minutos sacar la ropa', '2026-12-22', '10:50', 'Sacar la ropa'],
    ['Recuérdame dentro de media hora revisar el correo', '2026-12-22', '11:00', 'Revisar el correo'],
    ['Recuérdame en una hora y media salir', '2026-12-22', '12:00', 'Salir'],
    ['Recuérdame llamar a la abogada de Kendra el viernes a las cinco y media de la tarde', '2026-12-25', '17:30', 'Llamar a la abogada de Kendra'],
    ['Recuérdame comprar pan a las 9 de la noche', '2026-12-22', '21:00', 'Comprar pan'],
    ['Recuérdame comprar pan a las 9', '2026-12-23', '09:00', 'Comprar pan'],
    ['Recuérdame esta noche revisar la caja', '2026-12-22', '20:00', 'Revisar la caja'],
    ['Pon un recordatorio para el 6 de enero a las 11:15: regalos', '2027-01-06', '11:15', 'Regalos'],
    ['Avísame pasado mañana a las 18:45 de la reunión con RA Legal', '2026-12-24', '18:45', 'La reunión con RA Legal'],
    ['Agenda una reunión con el gestor el lunes a las 10', '2026-12-28', '10:00', 'Una reunión con el gestor'],
    ['Recuérdame el día 2 pagar el alquiler', '2027-01-02', '09:00', 'Pagar el alquiler'],
    ['Recuérdame a las 11 menos cuarto beber agua', '2026-12-22', '10:45', 'Beber agua'],
  ];
  for (const [text, date, time, title] of cases) {
    const intent = create(text);
    assert.deepEqual([intent.date, intent.time, intent.text], [date, time, title], text);
  }
});

test('la hora supuesta se marca; la dicha no', () => {
  assert.equal(create('Recuérdame mañana pagar el IVA').assumedTime, true);
  assert.equal(create('Recuérdame mañana a las 5 pagar el IVA').time, '17:00');
  assert.equal(create('Recuérdame mañana a las 5 pagar el IVA').assumedTime, true);
  assert.equal(create('Recuérdame mañana a las 05:30 ir al aeropuerto').time, '05:30');
  assert.equal(create('Recuérdame mañana a las 9 pagar el IVA').assumedTime, false);
});

test('repetición diaria y semanal', () => {
  const daily = create('Recuérdame todos los días a las 8 tomar la vitamina');
  assert.deepEqual([daily.repeat, daily.date, daily.time], ['daily', '2026-12-23', '08:00']);
  const weekly = create('Recuérdame cada martes a las 9 enviar el informe');
  assert.deepEqual([weekly.repeat, weekly.date], ['weekly', '2026-12-29']);
  assert.equal(nextRepeatDate('2026-12-22', 'daily', '2026-12-22'), '2026-12-23');
  assert.equal(nextRepeatDate('2026-12-01', 'weekly', '2026-12-22'), '2026-12-29');
  assert.equal(nextRepeatDate('2026-12-30', 'weekly', '2026-12-22'), '2026-12-30');
});

test('actividades conjuntas: para mí, para Kendra o para los dos', () => {
  assert.equal(create('Recuérdame mañana a las 9 el cole de Kendra').audience, 'self');
  assert.equal(create('Recuérdale a Kendra mañana a las 8 llevar la mochila').audience, 'kid');
  assert.equal(create('Recuérdanos a Kendra y a mí el sábado a las 11 ir a la piscina').audience, 'both');
  const joint = create('Recuérdanos a Kendra y a mí el sábado a las 11 ir a la piscina');
  assert.deepEqual([joint.text, joint.date], ['Ir a la piscina', '2026-12-26']);
  assert.equal(parseReminderIntent('Recuérdale a Pedro mañana a las 9 el informe', at), null);
});

test('si falta el cuándo o ya pasó, se pregunta en vez de inventar', () => {
  assert.deepEqual(parseReminderIntent('Recuérdame llamar al gestor', at), { type: 'incomplete', reason: 'when' });
  assert.deepEqual(parseReminderIntent('Recuérdame mañana a las 9', at), { type: 'incomplete', reason: 'what' });
  assert.deepEqual(parseReminderIntent('Recuérdame hoy a las 9 llamar', at), { type: 'incomplete', reason: 'past' });
  assert.deepEqual(parseReminderIntent('Recuérdame el 31 de febrero llamar', at), { type: 'incomplete', reason: 'when' });
});

test('consultar y completar', () => {
  assert.deepEqual(parseReminderIntent('¿Qué tengo hoy?', at), { type: 'list', range: 'today' });
  assert.deepEqual(parseReminderIntent('Janus, ¿qué recordatorios tengo?', at), { type: 'list', range: 'all' });
  assert.deepEqual(parseReminderIntent('mis recordatorios de mañana', at), { type: 'list', range: 'tomorrow' });
  assert.deepEqual(parseReminderIntent('marca como hecho el recordatorio de llamar al gestor', at), { type: 'complete', query: 'llamar al gestor' });
});

test('un día concreto; y, con calendarios conectados, «mi calendario» y «mis citas»', () => {
  const linked = { ...at, calendar: true };
  for (const [text, date] of [['¿Qué tengo el jueves?', '2026-12-24'], ['¿Qué tengo el martes?', '2026-12-29'], ['qué tengo pasado mañana', '2026-12-24'], ['¿Qué citas tengo el 14 de enero?', '2027-01-14'], ['¿Qué tengo el día 2?', '2027-01-02']] as const) assert.deepEqual(parseReminderIntent(text, linked), { type: 'list', range: 'day', date }, text);
  for (const [text, range] of [['Qué tengo hoy en el calendario', 'today'], ['¿Qué citas tengo mañana?', 'tomorrow'], ['Janus, mira mi agenda de esta semana', 'week'], ['mis citas', 'week'], ['¿Cuándo es mi próxima cita?', 'next'], ['muéstrame mi calendario', 'week']] as const) assert.deepEqual(parseReminderIntent(text, linked), { type: 'list', range }, text);
  for (const text of ['Muéstrame la agenda de Kendra', 'Qué dice el manual sobre la agenda de los barberos', 'Publica el calendario editorial', 'Lee mis correos de hoy']) assert.equal(parseReminderIntent(text, linked), null, text);
});

test('no secuestra otras órdenes', () => {
  for (const text of ['Recuérdame qué dijimos ayer de la landing', 'Recuérdame cuál es el precio del chatbot', 'Qué tengo hoy en el calendario',
    'Avísame cuando termines', 'Agenda', 'Anota esta instrucción: responder siempre de usted', 'Publica la landing mañana', 'Dame una frase de Séneca', '']) {
    assert.equal(parseReminderIntent(text, at), null, text);
  }
});

test('temporizadores, alarmas y quitar sin dar por hecho', () => {
  const timer = parseReminderIntent('Pon un temporizador de 10 minutos', at); assert.equal(timer?.type, 'create');
  assert.equal(parseReminderIntent('Pon una alarma mañana a las 7', at)?.type, 'create');
  assert.deepEqual(parseReminderIntent('Quita el recordatorio de llamar al gestor', at), { type: 'complete', query: 'llamar al gestor', remove: true });
});

test('una tarea con hora es un aviso, y se guarda sin la palabra «tarea»', () => {
  const at = { today: '2026-12-26', time: '18:00', calendar: true };
  assert.deepEqual(parseReminderIntent('añade a mis tareas pagar el agua a las 10', at), { type: 'create', text: 'Pagar el agua', date: '2026-12-27', time: '10:00', audience: 'self', assumedTime: false });
  assert.equal((parseReminderIntent('apunta como tarea llamar al gestor mañana a las 5 de la tarde', at) as { text: string }).text, 'Llamar al gestor');
});
