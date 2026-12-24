import assert from 'node:assert/strict';
import { connect } from 'node:net';
import test from 'node:test';
import { MailRuntime } from '../apps/runtime/mail-runtime.js';
import { OffersRuntime, parseOfferIntent, storeLinks } from '../apps/runtime/offers-runtime.js';
import { WeatherRuntime, parseWeatherIntent } from '../apps/runtime/weather-runtime.js';
import { CalendarHub } from '../packages/adapters/src/calendar-hub.js';
import { readOffers, searchOffers } from '../packages/adapters/src/offer-search-adapter.js';
import { fakeMailbox, mailOf } from './fixtures/mail-world.js';

const box = () => { let value: string | null = null; return { load: () => value, save: (next: string) => { value = next; }, get text() { return value ?? ''; } }; };
const reply = (offers: unknown[], urls: string[], extra: Record<string, unknown> = {}) => ({ stop_reason: 'end_turn', content: [{ type: 'web_search_tool_result', content: urls.map((url) => ({ type: 'web_search_result', url, title: 't' })) }, { type: 'text', text: `Mira esto {raro} ${JSON.stringify({ offers })}` }], ...extra });

test('ofertas: solo pasa lo que tiene precio y una dirección que la búsqueda leyó', () => {
  const good = { title: 'Air Max 90', store: 'Tienda', price: 99.95, regular: 149.99, url: 'https://tienda.example/air#x', until: '2026-12-31' };
  const list = readOffers(reply([good, { ...good, url: 'https://inventada.example/a' }, { ...good, title: 'http', url: 'http://tienda.example/air' }, { ...good, title: 'js', url: 'javascript:alert(1)' }, { ...good, title: 'gratis', price: 0 }, { ...good, title: 'sin rebaja', price: 200 }], ['https://tienda.example/air']).content);
  assert.deepEqual(list.map((item) => [item.title, item.priceMinor, item.regularMinor]), [['Air Max 90', 9995, 14999], ['sin rebaja', 20000, undefined]]);
  assert.deepEqual(readOffers([{ type: 'text', text: 'nada' }]), []);
});
test('ofertas: la petición limita búsquedas, sigue una pausa y explica los fallos', async () => {
  const sent: Array<Record<string, any>> = []; const answers = [new Response(JSON.stringify({ stop_reason: 'pause_turn', content: [{ type: 'web_search_tool_result', content: [{ url: 'https://a.example/1' }] }] })), new Response(JSON.stringify(reply([{ title: 'A', store: 'S', price: 5, url: 'https://a.example/1' }], [])))];
  const base = { baseUrl: 'https://api.anthropic.com', model: 'm', token: async () => 'k' };
  const found = await searchOffers('café "x"', '2026-12-24', { ...base, fetchImpl: (async (_url: string, init: RequestInit) => { sent.push(JSON.parse(String(init.body))); return answers.shift()!; }) as unknown as typeof fetch });
  assert.equal(found[0]!.priceMinor, 500); assert.equal(sent.length, 2); assert.equal(sent[0]!.tools[0].max_uses, 3); assert.equal(sent[1]!.messages.length, 2);
  await assert.rejects(searchOffers('a', 'd', { ...base, fetchImpl: (async () => new Response('{}', { status: 401 })) as unknown as typeof fetch }), /no acepta la clave/);
  await assert.rejects(searchOffers('a', 'd', { ...base, fetchImpl: (async () => { throw new Error('x'); }) as unknown as typeof fetch }), /no hay Internet/);
});
test('ofertas: guarda lo encontrado, lo enseña sin Internet, respeta el tope y no gasta sin clave', async () => {
  let ready = false, down = false, calls = 0; const disk = box();
  const make = () => new OffersRuntime({ ...disk, today: () => '2026-12-24', ready: () => ready, now: () => Date.parse('2026-12-24T10:00:00Z'), mail: () => [{ id: '1', from: 'Tienda', subject: '20% korting', at: '2026-12-23T10:00:00Z' }],
    search: async () => { calls++; if (down) throw new Error('Ahora no hay Internet.'); return [{ title: 'Air', store: 'S', priceMinor: 9995, url: 'https://s.example/a' }, { title: 'Caducada', store: 'S', priceMinor: 1, until: '2026-12-01', url: 'https://s.example/b' }]; } });
  const offers = make(); assert.match(await offers.answer({ type: 'search', name: 'Nike Air' }), /conecta «Conversación libre»/); assert.equal(calls, 0);
  ready = true; assert.match(await offers.answer({ type: 'search', name: 'nike air' }), /99,95/); assert.equal(offers.view().items.length, 1); assert.deepEqual(offers.view().items[0]!.offers.map((item) => item.title), ['Air']);
  down = true; const after = make(); assert.match(await after.answer({ type: 'search', name: 'Nike Air' }), /no hay Internet[\s\S]*Lo último que vi[\s\S]*99,95/); assert.match(await after.answer({ type: 'list' }), /Air[\s\S]*20% korting/);
  for (let i = 0; i < 20; i++) await after.answer({ type: 'search', name: 'Nike Air' }); assert.equal(calls, 15); assert.equal(after.view().left, 0);
  assert.throws(() => after.add('x', 'brand'), /Escribe/); after.remove(after.view().items[0]!.id); assert.equal(after.view().items.length, 0);
  assert.equal(new URL(storeLinks('pan & té', 'grocery')[0]!.url).searchParams.get('query'), 'pan & té');
});
test('órdenes de ofertas y del tiempo: las suyas sí, las de otros no', () => {
  assert.deepEqual(parseOfferIntent('Janus, busca ofertas de zapatillas Niño'), { type: 'search', name: 'zapatillas Niño' }); assert.deepEqual(parseOfferIntent('¿Qué ofertas hay?'), { type: 'list' }); assert.deepEqual(parseOfferIntent('añade café Lavazza a mis ofertas'), { type: 'add', name: 'café Lavazza' });
  for (const other of ['prepara una oferta para el cliente', 'cambia la oferta de la web', 'recuérdame mirar ofertas mañana', 'hola']) assert.equal(parseOfferIntent(other), null, other);
  assert.deepEqual(parseWeatherIntent('¿Qué tiempo hace?'), { day: 0, rain: false }); assert.deepEqual(parseWeatherIntent('va a llover mañana'), { day: 1, rain: true }); assert.deepEqual(parseWeatherIntent('¿Qué tiempo hará pasado mañana?'), { day: 2, rain: false }); assert.deepEqual(parseWeatherIntent('llueve esta mañana'), { day: 0, rain: true });
  for (const other of ['cuánto tiempo tengo', 'abre clima', 'cambia el tiempo de la reunión', 'tiempo de entrega']) assert.equal(parseWeatherIntent(other), null, other);
});
test('tiempo: contesta y, sin Internet y tras reiniciar, usa lo guardado y lo dice', async () => {
  let down = false, now = Date.parse('2026-12-24T09:00:00Z'); const disk = box();
  const make = () => new WeatherRuntime({ ...disk, timeZone: 'Europe/Amsterdam', now: () => now, local: () => ({ date: '2026-12-24', time: '10:00' }), fetchDays: async () => { if (down) throw new Error('red'); return { '2026-12-24': [{ hour: 10, tempC: 6, precipProb: 10, windKmh: 12 }, { hour: 15, tempC: 9, precipProb: 80, windKmh: 30 }], '2026-12-25': [{ hour: 9, tempC: 3, precipProb: 0 }] }; } });
  const weather = make(); assert.match(await weather.answer({ day: 0, rain: false }), /Todavía no sé/); assert.throws(() => weather.place({ lat: 'x', lon: 1, place: 'a' }), /no es válido/);
  weather.place({ lat: 52.37, lon: 4.9, place: 'Ámsterdam' }); assert.match(await weather.answer({ day: 0, rain: false }), /ahora 6°.*entre 6° y 9°.*80 %.*15:00/);
  down = true; now += 2 * 3_600_000; const text = await make().answer({ day: 1, rain: true }); assert.match(text, /Mañana en Ámsterdam: sin lluvia/); assert.match(text, /Sin Internet: es la previsión guardada/);
});
test('correo y calendario: sin Internet y tras reiniciar se sigue leyendo lo último', async () => {
  const now = Date.now(), m = (uid: number, subject: string) => mailOf(uid, 'Tienda <t@tienda.example>', subject, 1, { now });
  const world = await fakeMailbox({ 'dueno@gmail.com': { password: 'abcdefghijklmnop', mails: [m(1, '20% korting'), m(2, 'Factura')] } });
  let secret = '', down = false; const state = box(), copy = box();
  const make = () => new MailRuntime({ ...state, offline: copy, secret: async () => secret || undefined, storeSecret: async (value) => { secret = value; }, known: () => [], notify: async () => undefined, now: () => now, connect: () => connect(down ? 1 : world.port, '127.0.0.1') });
  try {
    const first = make(); await first.connect('dueno@gmail.com', 'abcdefghijklmnop', ''); await first.sweep();
    for (let i = 0; i < 100 && !/"texts":\{"mail_/.test(copy.text); i++) await new Promise((done) => setTimeout(done, 20));
    assert.deepEqual(first.offers().map((item) => item.subject), ['20% korting']);
    down = true; const again = make(); await again.ready(); await again.refresh(true);
    const view = again.view(); assert.equal(view.inbox.length, 2); assert.match(view.accounts[0]!.problem!, /Sin Internet/); assert.ok(view.accounts[0]!.readAt);
    assert.equal((await again.open(view.inbox[0]!.id)).id, view.inbox[0]!.id); await assert.rejects(again.file(view.inbox[0]!.id, 0), /Sin Internet/);
    await again.disconnect(view.accounts[0]!.id); assert.ok(!copy.text.includes('Factura')); assert.ok(!copy.text.includes('abcdefghijklmnop'));
  } finally { await world.close(); }
  const day = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10).replace(/-/g, ''), feed = `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:1\r\nDTSTART;VALUE=DATE:${day}\r\nSUMMARY:Dentista\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`, saved = box(); let off = false;
  const hub = () => new CalendarHub({ zone: 'Europe/Amsterdam', offline: saved, secret: async () => 'https://calendar.google.com/calendar/ical/a/private-b/basic.ics', configured: (source) => source === 'google', reminders: () => [], fetchImpl: (async () => { if (off) throw new Error('red'); return new Response(feed); }) as never });
  await hub().refresh(); off = true; const later = hub(); await later.refresh(); assert.deepEqual(later.events('2020-01-01', '2099-01-01').map((item) => item.title), ['Dentista']); assert.deepEqual(later.stale(), ['google']);
});
test('correo prioritario: ningún aviso se pierde por falta de red y se insiste cada dos días hasta atenderlo', async () => {
  let now = Date.parse('2026-12-20T12:00:00Z'), online = true; const sent: string[] = [], state = box(); let secret = '';
  const mails = [mailOf(1, 'Banco <b@banco.example>', 'Hola', 1, { now })], world = await fakeMailbox({ 'dueno@gmail.com': { password: 'abcdefghijklmnop', mails } });
  const mail = new MailRuntime({ ...state, secret: async () => secret || undefined, storeSecret: async (value) => { secret = value; }, known: () => [], now: () => now, connect: () => connect(world.port, '127.0.0.1'), notify: async (title) => { if (!online) return false; sent.push(title); return true; } });
  const later = async (ms: number) => { now += ms; await mail.sweep(); }, DAY = 86_400_000;
  try {
    await mail.connect('dueno@gmail.com', 'abcdefghijklmnop', ''); await mail.addRule('cliente.example'); await mail.sweep();
    mails.push(mailOf(2, 'Ana <ana@cliente.example>', 'Contrato', 0, { now })); online = false; await later(300_000); assert.deepEqual(sent, []);
    online = true; await later(300_000); await later(300_000); assert.deepEqual(sent, ['JANUS · correo prioritario']);
    assert.deepEqual(mail.summary()!.next.map((item) => [item.from, item.subject, item.state]), [['Ana', 'Contrato', 'new']]);
    await later(2 * DAY); await later(DAY); assert.equal(sent.length, 2); await later(DAY); assert.equal(sent.length, 3); assert.equal(sent[2], 'JANUS · correo sin responder');
    online = false; await later(2 * DAY); mail.mark(mail.view().priority[0]!.key, true); online = true; await later(2 * DAY); assert.equal(sent.length, 3);
  } finally { await world.close(); }
});
test('viento: avisa por la carpa desde 35 km/h, una vez al verlo venir y otra tres horas antes, y no lo pierde sin red', async () => {
  const sent: string[] = [], disk = box(); let clockNow = { date: '2026-12-24', time: '10:00' }, online = false, now = 1, gusts: Record<number, number> = { 14: 36, 15: 47, 16: 41, 18: 35 };
  const day = (date: string, wind: Record<number, number>) => ({ [date]: Array.from({ length: 24 }, (_, hour) => ({ hour, tempC: 5, windKmh: 12, gustKmh: wind[hour] ?? 20 })) });
  const weather = new WeatherRuntime({ ...disk, timeZone: 'Europe/Amsterdam', now: () => now, local: () => clockNow, fetchDays: async () => ({ ...day('2026-12-24', { 8: 60 }), ...day('2026-12-25', gusts), ...day('2026-12-28', { 5: 90 }) }) });
  const push = async (title: string, body: string) => { if (!online) return false; sent.push(`${title} | ${body}`); return true; };
  assert.deepEqual(weather.limits(), { warn: 35, danger: 40 }); weather.place({ lat: 52, lon: 5, place: 'Casa', picked: true }); await weather.refresh();
  assert.deepEqual(weather.windEpisodes().map((item) => [item.date, item.from, item.to, item.peak, item.level]), [['2026-12-25', 14, 19, 47, 2], ['2026-12-28', 5, 6, 90, 2]]);
  await weather.watch(push); assert.equal(sent.length, 0); online = true; await weather.watch(push); await weather.watch(push);
  assert.deepEqual(sent, ['JANUS · viento fuerte | Rachas de hasta 47 km/h mañana de 14:00 a 19:00. Recoge la carpa.']);
  gusts = { ...gusts, 13: 35 }; now += 3_600_000; await weather.refresh(); await weather.watch(push); assert.equal(sent.length, 1);
  clockNow = { date: '2026-12-25', time: '11:05' }; await weather.watch(push); await weather.watch(push); assert.equal(sent.length, 2); assert.match(sent[1]!, /hoy de 13:00 a 19:00/);
  assert.deepEqual(weather.reminders().slice(0, 2).map((item) => [item.id, item.date, item.time]), [['viento-2026-12-25-1-24', '2026-12-24', '13:00'], ['viento-2026-12-25-1-2', '2026-12-25', '11:00']]);
  assert.match(await weather.answer(parseWeatherIntent('¿va a hacer viento fuerte?')!), /47 km\/h.*Recoge la carpa/s); assert.match(await weather.answer(parseWeatherIntent('avísame si el viento pasa de 60 km/h')!), /desde 60/); assert.deepEqual(weather.limits(), { warn: 60, danger: 60 });
  weather.place({ lat: 40, lon: 1, place: 'Otro aparato' }); assert.deepEqual(weather.windEpisodes().map((item) => item.peak), [90]); assert.throws(() => weather.setLimits(50, 40), /límite/);
});
test('ofertas: la talla de cada marca entra sola en la búsqueda', async () => {
  const asked: string[] = [], disk = box(), offers = new OffersRuntime({ ...disk, today: () => '2026-12-24', ready: () => true, mail: () => [], search: async (product) => { asked.push(product); return []; } });
  assert.deepEqual(parseOfferIntent('en Marca Uno soy 41 o 40.5'), { type: 'size', brand: 'Marca uno', size: '41 o 40,5' }); assert.equal(parseOfferIntent('en Barcelona estoy en casa'), null);
  await offers.answer(parseOfferIntent('mi talla en Acme es 41 o 40,5')!); await offers.answer({ type: 'search', name: 'botas Acme' }); await offers.answer({ type: 'search', name: 'botas Acme 39' }); await offers.answer({ type: 'search', name: 'café' });
  assert.deepEqual(asked, ['botas Acme en talla 41 o 40,5', 'botas Acme 39', 'café']); assert.match(offers.view().items[0]!.links[0]!.url, /maat%2041%2040%2C5/);
  offers.size('acme', ''); assert.deepEqual(offers.view().sizes, []); assert.throws(() => offers.size('Acme', 'grande'), /talla/);
});
