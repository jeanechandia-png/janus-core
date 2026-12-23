import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ecosystemWorld as world } from './fixtures/ecosystem-world.js';
import { replaceText, writtenForms } from '../packages/adapters/src/ecosystem-tool-adapter.js';
import { checkChangeText, parseEcosystemOrder, validateEcosystem } from '../packages/core/src/ecosystem.js';
import { isKnowledgeChangeRequest } from '../packages/orchestrator/src/deterministic-planner.js';
import { parseHomeOrder } from '../packages/modules/home-scenes/src/command.js';

const products = validateEcosystem(JSON.parse(readFileSync(new URL('../config/ecosystem.json', import.meta.url), 'utf8')));
const order = (text: string) => parseEcosystemOrder(text, products, { isKnowledgeChange: isKnowledgeChangeRequest });

test('reconoce los ocho productos y las órdenes habladas de siempre', () => {
  assert.deepEqual(products.map((item) => item.id), ['web', 'chatbox', 'iba', 'rutago', 'apg', '3kings', 'jp', 'ralegal']);
  for (const [said, expected] of [
    ['Janus, ¿cómo está mi ecosistema?', { type: 'status', productId: null }], ['revisa todas mis webs', { type: 'status', productId: null }], ['¿hay algo caído?', { type: 'status', productId: null }],
    ['¿Cómo está RutaGo?', { type: 'status', productId: 'rutago' }], ['estado de la web de APG', { type: 'status', productId: 'apg' }], ['¿está funcionando IBA?', { type: 'status', productId: 'iba' }],
    ['abre three kings', { type: 'open', productId: '3kings' }], ['Janus abre la página de JP CLIPRZ', { type: 'open', productId: 'jp' }], ['enséñame RA Legal', { type: 'open', productId: 'ralegal' }],
    ['limpia la caché de ruta go', { type: 'refresh', productId: 'rutago' }], ['publica IBA', { type: 'release', productId: 'iba' }], ['deshaz el último cambio de APG', { type: 'undo', productId: 'apg' }],
    ['En RutaGo cambia «Reserva ahora» por «Pide tu taxi»', { type: 'change', productId: 'rutago', from: 'Reserva ahora', to: 'Pide tu taxi' }],
    ['cambia reserva ahora por pide tu taxi en la web de RutaGo', { type: 'change', productId: 'rutago', from: 'reserva ahora', to: 'pide tu taxi' }],
    ['Janus, en APG donde dice Taxi 24 horas pon Taxi día y noche', { type: 'change', productId: 'apg', from: 'Taxi 24 horas', to: 'Taxi día y noche' }],
  ] as const) assert.deepEqual(order(said), expected, said);
  // El texto cambiado puede nombrar a otro producto sin confundir el destino; la pantalla usa el nombre completo.
  assert.deepEqual(order('En InfinitySeed Group cambia «APG Taxi Barcelona» por «APG Taxi»'), { type: 'change', productId: 'web', from: 'APG Taxi Barcelona', to: 'APG Taxi' });
  assert.deepEqual(order('en RutaGo cambia taxis de infinity seed por taxis de la ciudad'), { type: 'change', productId: 'rutago', from: 'taxis de infinity seed', to: 'taxis de la ciudad' });
  for (const item of products) assert.deepEqual(order(`En ${item.name} cambia «Texto de hoy» por «Texto nuevo»`), { type: 'change', productId: item.id, from: 'Texto de hoy', to: 'Texto nuevo' }, item.name);
  assert.equal(order('en RutaGo cambia el botón')?.type, 'ask');
  assert.equal(order('cambia «A tiempo» por «Siempre a tiempo»')?.type, 'ask');
});

test('no se queda con frases que no son suyas', () => {
  for (const said of ['¿cómo va el contrato de APG?', 'publica el conocimiento del chatbox', 'abre el correo de RutaGo', 'recuérdame mañana llamar a APG', 'cuando iba a casa', 'cambia el precio del plan básico del chatbox a 39 euros', 'abre la terraza', 'apaga la luz de la terraza', '¿cómo estás?'])
    assert.equal(order(said), null, said);
  assert.equal(parseHomeOrder('abre RutaGo', []), null);
});

test('solo cambia texto normal: ni código ni palabras sueltas', () => {
  assert.equal(checkChangeText('Reserva ahora', 'Pide tu taxi'), null);
  for (const [from, to] of [['Reserva ahora', '<script>x</script>'], ['button', 'otra cosa'], ['Reserva ahora', 'dice "hola"'], ['Reserva ahora', 'Reserva ahora'], ['Reserva ahora', 'a\\nb']]) assert.ok(checkChangeText(from!, to!), `${from} → ${to}`);
  assert.deepEqual(replaceText('a="Atención rápida";b="Atenci\\xf3n r\\xe1pida";c="Atenci\\u00f3n r\\u00e1pida"', 'Atención rápida', 'Atención día y noche').hits, 3);
  assert.deepEqual(writtenForms([{ path: 'a', content: 'Melanie, tu asistente de voz' }], 'melanie tu asistente de vóz'), ['Melanie, tu asistente de voz']);
});

test('cambia la web y su código a la vez, renueva la dirección del archivo guardado y no toca respaldos', async () => {
  const w = world(), prepared = await w.adapter().prepare(w.demo, 'reserva ahora', 'pide tu taxi');
  assert.deepEqual([prepared.from, prepared.to, prepared.pages], ['Reserva ahora', 'Pide tu taxi', 1]); assert.deepEqual(w.calls, [], 'preparar no escribe nada');
  const result = await w.publish(prepared.from, prepared.to); assert.equal(result.ok, true, result.error);
  assert.match(w.site.get('index.html')!, /a\.js\?v=2-j1.*Pide tu taxi/s); assert.equal(w.site.get('a.js'), 'const t="Pide tu taxi";');
  assert.equal(w.site.get('respaldo/index.html'), 'Reserva ahora'); assert.equal(w.repo.get('src/a.js'), 'const t="Pide tu taxi";'); assert.match(w.repo.get('index.html')!, /v=2-j1/); assert.equal(w.repo.get('docs/x.html'), 'Reserva ahora');
  const back = await w.publish('Pide tu taxi', 'Reserva ahora'); assert.equal(back.ok, true); assert.match(w.site.get('index.html')!, /v=2-j2.*Reserva ahora/s);
});

test('si la web no queda bien o el código cambió entretanto, repone lo que había', async () => {
  for (const flag of ['breakSite', 'rejectCommit'] as const) {
    const w = world(), before = new Map(w.site), code = new Map(w.repo); w.flags[flag] = true;
    const result = await w.publish('Reserva ahora', 'Pide tu taxi');
    assert.equal(result.ok, false); assert.match(result.error!, /He repuesto la página como estaba/); assert.deepEqual(w.site, before); assert.deepEqual(w.repo, code);
  }
});

test('sin conexión no cambia nada y dice qué falta', async () => {
  const w = world(); await assert.rejects(w.adapter('').prepare(w.demo, 'Reserva ahora', 'Pide tu taxi'), /Falta conectar GitHub.*Conexiones/);
  await assert.rejects(w.adapter().prepare(w.demo, 'No existe aquí', 'Otra cosa'), /No encuentro/); assert.deepEqual(w.calls, []);
});
