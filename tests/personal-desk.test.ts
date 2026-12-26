import assert from 'node:assert/strict';
import test from 'node:test';
import { DeskRuntime, type DeskOptions } from '../apps/runtime/desk-runtime.js';
import { calculate, closedReply, parseDeskIntent } from '../packages/modules/personal-desk/src/index.js';

test('lo de cada día se entiende dicho de muchas formas y no se queda con lo ajeno', () => {
  const cases: Record<string, string> = {
    'resumen del día': 'brief', 'Janus, ponme al día.': 'brief', 'dame el resumen de hoy, por favor': 'brief', '¿qué hay de nuevo?': 'brief', '¿En qué estamos?': 'work', '¿en qué estamos trabajando?': 'work', '¿qué proyectos tengo?': 'work', '¿cómo van mis proyectos?': 'work',
    '¿qué está pendiente?': 'pending', '¿qué falta?': 'pending', 'mis prioridades': 'pending', 'gracias': 'say', 'muchas gracias, Janus': 'say', 'llama a Ana': 'closed', 'manda un WhatsApp a Ana': 'closed', 'pon música': 'closed', 'publica en Instagram una foto': 'closed',
    'apunta un gasto de 20 euros en gasolina': 'money', 'he gastado 12,50 € en parking': 'money', 'apunta un ingreso de 1.200 euros de RutaGo': 'money', '¿cuánto he gastado este mes?': 'spent', '¿cuánto hemos ingresado este año?': 'spent', 'anula el último apunte': 'undo-money',
    'resumen del contrato de Ana': '', 'dame el resumen de mis correos': '', 'publica en Instagram: abrimos mañana': '', 'recuérdame llamar a Ana': '', 'enciende la luz': '', '¿qué tengo hoy?': '', 'apunta 20 minutos de paseo': '', 'gracias a eso cambia la portada': '', 'cierra el proyecto': '', '¿qué falta en la web de APG?': '',
  };
  for (const [said, want] of Object.entries(cases)) assert.equal(parseDeskIntent(said)?.type ?? '', want, said);
  assert.deepEqual(parseDeskIntent('apunta un ingreso de 1.200 euros de RutaGo'), { type: 'money', kind: 'income', amountMinor: 120_000, what: 'RutaGo' });
  assert.match(closedReply(parseDeskIntent('llama a Ana') as never), /recuérdame a las 5 llamar a Ana/);
});

test('las cuentas salen bien y nunca se ejecuta texto', () => {
  const sums: Record<string, string> = { '¿cuánto es 15 por ciento de 230?': '34,5', 'el 21% de 1.000': '210', 'cuánto es 12 por 8 más 4': 'Son 100.', 'cuánto son 100 dividido entre 8': '12,5', 'calcula 10 - 2,5': '', '121 sin iva': '100', '100 más iva': '121', 'cuánto es 5 entre 0': 'cero' };
  for (const [said, want] of Object.entries(sums)) { const got = calculate(said); if (want) assert.ok(got?.includes(want), `${said} → ${got}`); }
  for (const said of ['cuánto es process.exit()', 'cuánto es la luz', '20', '12 por 8']) assert.equal(calculate(said), null, said);
});

test('el resumen junta lo real, dice lo que falta y aguanta una fuente caída', async () => {
  const base: DeskOptions = { weather: async () => 'Hoy en Demo: 8°.', agenda: async () => ['a las 09:00, Gestor'], mail: () => ({ unread: 3, priority: 1, next: [{ from: 'Ana', subject: 'Contrato' }] }), payments: () => [{ name: 'Demo', amount: '9,00 €', when: 'mañana' }], approvals: () => ['Publicar Demo'],
    projects: () => ['Uno', 'Dos'], products: async () => ({ total: 2, down: ['Demo'], last: 'Uno, 25/12' }), errands: () => ['Mejorar portada'], scheduled: () => [], missing: () => ['casa'], money: () => 'x', undoMoney: () => 'x', spent: () => 'x' };
  const all = await new DeskRuntime(base).answer({ type: 'brief' });
  for (const part of [/09:00, Gestor/, /8°/, /3 sin leer, 1 prioritario/, /Ana, «Contrato»/, /Demo, 9,00 € \(mañana\)/, /visto bueno: Publicar Demo/, /No responde: Demo/, /Sin conectar todavía: casa/]) assert.match(all, part);
  assert.match(await new DeskRuntime(base).answer({ type: 'work' }), /Uno y Dos[\s\S]*Uno, 25\/12[\s\S]*«Mejorar portada»/);
  const broken = await new DeskRuntime({ ...base, weather: async () => { throw new Error('sin red'); }, mail: () => null, products: async () => { throw new Error('sin red'); } }).answer({ type: 'brief' });
  assert.match(broken, /Gestor/); assert.ok(!/sin red|Correo:/.test(broken));
});
