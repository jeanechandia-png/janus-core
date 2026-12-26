import assert from 'node:assert/strict';
import test from 'node:test';
import { ErrandsRuntime } from '../apps/runtime/errands-runtime.js';
import { parseErrand, parseRoutineLink } from '../packages/modules/claude-delegation/src/index.js';

const url = 'https://api.anthropic.com/v1/claude_code/routines/trig_prueba01/fire', token = 'clave_de_rutina_' + 'k'.repeat(24);

test('un encargo a Claude se entiende dicho de muchas formas, y lo demás no', () => {
  const cases: Record<string, string> = {
    'Dile a Claude que mejore la portada de APG': 'send:Mejore la portada de APG', 'Janus, encárgale a Claude revisar los correos de IBA': 'send:Revisar los correos de IBA', 'pídele a Claude Code que arregle el chat.': 'send:Arregle el chat.', 'quiero que le digas a Claude que termine RutaGo': 'send:Termine RutaGo', 'que Claude implemente la voz propia': 'send:Implemente la voz propia',
    'dile a Claude': 'empty', '¿Qué le he encargado a Claude?': 'list', '¿cómo va el encargo de Claude?': 'list',
    'desarrolla el tema de la clonación de voz': '', '¿qué es Claude?': '', 'enciende la luz': '', 'dile a Kendra que venga': '', 'hola': '',
  };
  for (const [said, want] of Object.entries(cases)) { const r = parseErrand(said); assert.equal(r ? r.type + (r.type === 'send' ? ':' + r.text : '') : '', want, said); }
  assert.deepEqual(parseErrand('desarrolla el tema de la clonación de voz', false), { type: 'send', text: 'Desarrolla el tema de la clonación de voz' });
  assert.equal(parseErrand('qué desarrolla esa empresa', false), null);
});

test('solo sale con el visto bueno, una vez, y queda el enlace para seguirlo', async () => {
  let saved: string | null = null, answer = { approved: false, status: 'rejected' }, status = 200; const sent: Array<{ url: string; init: RequestInit }> = [], asked: string[] = [];
  const make = (link: string | null) => new ErrandsRuntime({ load: () => saved, save: (value) => { saved = value; }, link: async () => link, now: () => new Date('2026-12-26T10:00:00Z'),
    fetchImpl: (async (to: string, init: RequestInit) => { sent.push({ url: to, init }); return new Response(JSON.stringify({ claude_code_session_url: 'https://claude.ai/code/session_prueba' }), { status }); }) as typeof fetch });
  const go = (runtime: ErrandsRuntime, command = 'dile a Claude que mejore la portada') => runtime.answer(parseErrand(command)!, async () => {}, async (label) => { asked.push(label); return answer; });
  assert.match(await go(make(null)), /Conexiones → Claude Code/); assert.equal(asked.length, 0);
  const ready = make(JSON.stringify({ url, token }));
  assert.match(await go(ready), /no le encargo nada/); assert.equal(sent.length, 0); assert.match(asked[0]!, /Mejore la portada/);
  answer = { approved: true, status: 'approved' }; const done = await go(ready);
  assert.match(done, /Encargado a Claude/); assert.match(done, /https:\/\/claude\.ai\/code\/session_prueba/); assert.equal(sent.length, 1); assert.equal(sent[0]!.url, url);
  assert.match(String((JSON.parse(String(sent[0]!.init.body)) as { text: string }).text), /visto bueno[\s\S]*Mejore la portada/); assert.ok(!done.includes(token) && !saved!.includes(token));
  assert.match(await go(ready, '¿qué le he encargado a Claude?'), /Mejore la portada.*26\/12.*session_prueba/);
  status = 429; assert.match(await go(ready), /tope de encargos/); status = 401; assert.match(await go(ready), /no aceptó la clave/); assert.equal(sent.length, 3);
});

test('la dirección de la rutina se comprueba antes de guardarla', () => {
  assert.ok(parseRoutineLink(url, token)); assert.equal(parseRoutineLink(url, 'Bearer ' + token)!.token, token);
  for (const bad of ['https://claude.ai/code/routines', 'http://api.anthropic.com/v1/claude_code/routines/trig_prueba01/fire', 'https://api.anthropic.com.malo.com/v1/claude_code/routines/trig_prueba01/fire']) assert.equal(parseRoutineLink(bad, token), null, bad);
});
