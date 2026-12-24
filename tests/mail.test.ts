import assert from 'node:assert/strict';
import { connect } from 'node:net';
import test from 'node:test';
import { imapQuote, withMailbox } from '../packages/adapters/src/imap-reader.js';
import { followUp, htmlToText, isPriority, mailAddress, parseMailIntent, priorityRule, providerOfDomain, providerOfExchanges, tidyText, type MailItem } from '../packages/modules/mail-hub/src/index.js';
import { MailRuntime } from '../apps/runtime/mail-runtime.js';
import { fakeMailbox, mailOf } from './fixtures/mail-world.js';

const item = (key: string, extra: Partial<MailItem> = {}): MailItem => ({ id: key, key, account: 'a', from: { name: 'Ana Ruiz', address: 'ana@cliente.example' }, subject: 'Contrato', at: '2026-12-20T10:00:00.000Z', unread: false, answered: false, attachments: false, ...extra });

test('proveedores: por dominio o por sus MX; lo desconocido no se adivina', () => {
  assert.equal(mailAddress(' Dueño.Peña@Gmail.com '), 'dueno.pena@gmail.com'); assert.equal(mailAddress('sin arroba'), null);
  assert.deepEqual([providerOfDomain('gmail.com'), providerOfDomain('icloud.com'), providerOfDomain('empresa.example')], ['google', 'icloud', null]);
  assert.equal(providerOfExchanges(['SMTP.GOOGLE.COM.']), 'google'); assert.equal(providerOfExchanges(['mx1.hostinger.com']), 'hostinger');
  assert.equal(providerOfExchanges(['x.mail.protection.outlook.com']), 'microsoft'); assert.equal(providerOfExchanges(['google.com.trampa.example']), null);
});
test('lista prioritaria: correo, dominio y palabras; un dominio parecido no cuela', () => {
  assert.ok(isPriority(item('1'), [priorityRule('ANA@cliente.example')])); assert.ok(isPriority(item('1'), [priorityRule('@cliente.example')])); assert.ok(isPriority(item('1', { subject: 'Reunión' }), [priorityRule('reunion')]));
  assert.ok(!isPriority(item('1', { from: { name: '', address: 'x@malcliente.example' }, subject: '' }), [priorityRule('cliente.example')]));
  assert.throws(() => priorityRule('ab'), /tres letras/); assert.throws(() => priorityRule('a"\r\nX LOGOUT'), /Escribe/);
});
test('seguimiento: responder o marcar lo cierra; lo propio no cuenta y lo más viejo va antes', () => {
  const rules = [priorityRule('cliente.example')], now = Date.parse('2026-12-23T12:00:00Z');
  const list = followUp([item('viejo', { at: '2026-12-15T10:00:00.000Z' }), item('nuevo', { unread: true }), item('reciente'), item('contestado', { answered: true }), item('marcado'), item('mio', { from: { name: 'Yo', address: 'yo@cliente.example' } })], rules, { marcado: '2026-12-22T00:00:00Z' }, ['yo@cliente.example'], now);
  assert.deepEqual(list.map((entry) => [entry.key, entry.state, entry.days]).slice(0, 3), [['nuevo', 'new', 3], ['viejo', 'waiting', 8], ['reciente', 'waiting', 3]]);
  assert.deepEqual(list.slice(3).map((entry) => entry.state), ['done', 'done']); assert.equal(list.length, 5);
});
test('órdenes: consultar y priorizar; enviar, borrar o recordar no son de aquí', () => {
  assert.deepEqual(parseMailIntent('¿Tengo correos nuevos?'), { type: 'list', scope: 'new' }); assert.deepEqual(parseMailIntent('dime los correos prioritarios'), { type: 'list', scope: 'priority' });
  assert.deepEqual(parseMailIntent('Avísame de los correos de ana@cliente.example'), { type: 'prioritize', value: 'ana@cliente.example' }); assert.deepEqual(parseMailIntent('heb ik nieuwe mail?'), { type: 'list', scope: 'new' });
  for (const other of ['Prepara un correo para el cliente', 'Envía un correo a Ana', 'borra los correos nuevos', 'recuérdame leer el correo mañana', 'cambia el correo de la web', 'hola']) assert.equal(parseMailIntent(other), null, other);
});
test('un correo HTML sale como texto: sin código, sin imágenes remotas y sin letras invisibles', () => {
  assert.equal(tidyText(htmlToText('<style>p{}</style><p>Hola&nbsp;Jean</p><script>alert(1)</script><img src="https://rastreo.example/x.gif"><ul><li>Uno</li></ul>&euro;5 &#x1F600;\u200b')), 'Hola Jean\n• Uno\n€5 😀');
  assert.throws(() => imapQuote('a\r\nJ9 DELETE INBOX')); assert.equal(imapQuote('a"b\\'), '"a\\"b\\\\"');
});

test('buzones: conecta, lee, avisa, abre y baja archivos sin cambiar nada en el servidor', async () => {
  let now = Date.parse('2026-12-23T12:00:00Z'); const m = (uid: number, from: string, subject: string, days: number, options = {}) => mailOf(uid, from, subject, days, { now, ...options });
  const personal = [m(1, 'Ana Ruiz <ana@cliente.example>', '=?utf-8?Q?Contrato_de_dise=C3=B1o?=', 5, { flags: ['\\Seen'] }), m(2, 'Tienda <ofertas@tienda.example>', 'Rebajas', 1, { html: '<p>Oferta</p><img src="https://r.example/p.gif">' }), m(3, 'Socio <s@socio.example>', 'Factura', 2, { pdf: 'factura.pdf', flags: ['\\Seen'] }), m(4, 'Ana Ruiz <ana@cliente.example>', 'Antiguo', 60, { flags: ['\\Seen', '\\Answered'] })];
  const work = [m(9, 'Tienda <ofertas@tienda.example>', 'Rebajas', 1, { id: 'm2' }), m(10, 'Banco <b@banco.example>', 'Extracto', 3)];
  const world = await fakeMailbox({ 'dueno@gmail.com': { password: 'abcdefghijklmnop', mails: personal }, 'dueno@icloud.com': { password: 'aaaa-bbbb-cccc-dddd', mails: work } });
  let saved: string | null = null, secret = ''; const pushed: string[][] = [], hosts: string[] = [];
  const runtime = new MailRuntime({ load: () => saved, save: (value) => { saved = value; }, secret: async () => secret || undefined, storeSecret: async (value) => { secret = value; }, known: () => [{ address: 'dueno@icloud.com', label: 'iCloud' }], notify: async (...args) => { pushed.push(args); },
    connect: (host) => { hosts.push(host); return connect(world.port, '127.0.0.1'); }, exchanges: async (domain) => { if (domain === 'empresa.example') return ['smtp.google.com']; if (domain === 'office.example') return ['a.mail.protection.outlook.com']; return ['mx.raro.example']; }, now: () => now });
  try {
    assert.match(await runtime.answer({ type: 'list', scope: 'new' }), /ningún buzón conectado/);
    await assert.rejects(runtime.connect('dueno@gmail.com', 'MiClaveDeSiempre1!', ''), /16 letras/); assert.equal(world.seen.length, 0);
    await assert.rejects(runtime.connect('dueno@gmail.com', 'zzzz zzzz zzzz zzzz', ''), /Google no aceptó/); assert.equal(secret, '');
    await assert.rejects(runtime.connect('a@office.example', 'x'.repeat(16), ''), /Microsoft/); await assert.rejects(runtime.connect('a@raro.example', 'x'.repeat(16), ''), /servidor IMAP/);
    assert.match(await runtime.connect('dueno@gmail.com', 'abcd efgh ijkl mnop', ''), /conectado/);
    assert.match(await runtime.connect('Dueno@icloud.com', 'aaaabbbbccccdddd', ''), /Solo lectura/); // usuario corto rechazado, dirección entera aceptada
    assert.deepEqual([...new Set(hosts)], ['imap.gmail.com', 'imap.mail.me.com']); assert.ok(world.seen.includes('LOGIN dueno') && world.seen.includes('LOGIN dueno@icloud.com'));

    let view = runtime.view(); assert.deepEqual(view.accounts.map((box) => [box.address, box.unread, box.problem]), [['dueno@gmail.com', 1, null], ['dueno@icloud.com', 2, null]]); assert.equal(view.missing.length, 0);
    assert.deepEqual(view.inbox.map((mail) => mail.subject), ['Rebajas', 'Factura', 'Extracto', 'Contrato de diseño']); assert.equal(view.inbox[1]!.attachments, true); assert.equal(view.inbox[0]!.attachments, false);
    await runtime.addRule('cliente.example'); view = runtime.view(); assert.deepEqual(view.priority.map((mail) => [mail.subject, mail.state, mail.days]), [['Contrato de diseño', 'waiting', 5], ['Antiguo', 'done', 60]]);

    // Lo que ya estaba no se anuncia como nuevo; lo que lleva días sin respuesta, una sola vez.
    await runtime.sweep(); assert.deepEqual(pushed.map((entry) => entry[0]), ['JANUS · correo sin responder']);
    now += 3 * 60_000; personal.push(m(5, 'Ana Ruiz <ana@cliente.example>', 'Firmado', 0)); await runtime.sweep(); now += 3 * 60_000; await runtime.sweep();
    assert.equal(pushed.length, 2); assert.match(pushed[1]!.join(' '), /correo prioritario/); assert.ok(!/Ana|Firmado|cliente/.test(JSON.stringify(pushed)));
    assert.match(await runtime.answer({ type: 'list', scope: 'priority' }), /2 correos prioritarios por atender:\n• Ana Ruiz: Firmado \(nuevo\)\n• Ana Ruiz: Contrato de diseño \(sin responder desde hace 5 días\)/); assert.match(await runtime.answer({ type: 'list', scope: 'new' }), /^3 correos sin leer/);
    // Responder desde el teléfono lo cierra; marcarlo aquí también.
    personal[0]!.flags.push('\\Answered'); await runtime.refresh(true); runtime.mark(runtime.view().priority[0]!.key, true); assert.ok(runtime.view().priority.every((mail) => mail.state === 'done')); assert.deepEqual(runtime.summary(), { accounts: 2, unread: 4, priority: 0, stale: 0, next: [] });

    const invoice = view.inbox.find((mail) => mail.subject === 'Factura')!, opened = await runtime.open(invoice.id); assert.match(opened.text, /Aquí va la factura, ñandú/); assert.deepEqual(opened.files, [{ name: 'factura.pdf', type: 'application/pdf', size: 16 }]);
    assert.equal(Buffer.from((await runtime.file(invoice.id, 0)).bytes).toString(), '%PDF-1.4 muestra'); assert.match(opened.web ?? '', /^https:\/\/mail\.google\.com\/mail\/\?authuser=dueno%40gmail\.com#search\/rfc822msgid:m3%40example\.com$/); await assert.rejects(runtime.file(invoice.id, 4), /no está/); await assert.rejects(runtime.open('mail_000000000000.1.1'), /ya no está/);
    const promo = await runtime.open(runtime.view().inbox.find((mail) => mail.subject === 'Rebajas' && mail.id.endsWith('.2'))!.id); assert.equal(promo.text, 'Oferta'); assert.ok(!/r\.example/.test(JSON.stringify(promo)));
    const found = await runtime.forCase('dueno@gmail.com', ['cliente.example'], new Date(now - 90 * 86_400_000).toISOString(), []); assert.equal(found.length, 3); assert.match(found[0]!.threadId, /^[0-9a-f]{16}$/); assert.match(found[0]!.snippet ?? '', /Texto de/);

    // Solo lectura de verdad, y nada privado en lo guardado.
    assert.ok(world.seen.every((line) => /^(LOGIN|CAPABILITY$|EXAMINE INBOX$|UID SEARCH |UID FETCH )/.test(line)), world.seen.join('\n')); assert.ok(world.seen.filter((line) => /BODY/.test(line.replace('BODYSTRUCTURE', ''))).every((line) => line.includes('BODY.PEEK[')));
    assert.ok(!/abcdefgh|Contrato|Firmado|ana@/.test(saved!)); assert.ok(!/abcdefgh|aaaa-bbbb/.test(JSON.stringify(runtime.view())));

    world.state.down = true; await runtime.refresh(true); assert.match(runtime.view().accounts[0]!.problem!, /lo último que leí/); assert.ok(runtime.view().inbox.length > 0); world.state.down = false;
    world.state.validity = 8; await assert.rejects(runtime.open(runtime.view().inbox.at(-1)!.id), /Actualiza la lista/);
    await runtime.disconnect(view.accounts[0]!.id); assert.deepEqual(runtime.view().accounts.map((box) => box.address), ['dueno@icloud.com']); assert.ok(!secret.includes('abcdefgh'));
  } finally { await world.close(); }
});
test('un buzón con mucho movimiento cuenta todo lo no leído, y una palabra con símbolos no lo bloquea', async () => {
  const now = Date.parse('2026-12-23T12:00:00Z'), world = await fakeMailbox({ 'mucho@gmail.com': { password: 'abcdefghijklmnop', mails: Array.from({ length: 400 }, (_, i) => mailOf(i + 1, `R${i} <r${i}@lista.example>`, i === 399 ? 'Oferta 5€' : `Aviso ${i}`, (400 - i) / 20, { now })) } });
  let saved: string | null = null, secret = '';
  const runtime = new MailRuntime({ load: () => saved, save: (value) => { saved = value; }, secret: async () => secret || undefined, storeSecret: async (value) => { secret = value; }, known: () => [], notify: async () => undefined, connect: () => connect(world.port, '127.0.0.1'), now: () => now });
  try {
    await runtime.connect('mucho@gmail.com', 'abcdefghijklmnop', ''); await runtime.addRule('oferta 5€'); const view = runtime.view();
    assert.deepEqual([view.accounts[0]!.unread, view.accounts[0]!.problem, view.inbox.length, view.priority.length], [400, null, 120, 1]); assert.match(await runtime.answer({ type: 'list', scope: 'new' }), /^400 correos sin leer[\s\S]*…y 392 más\.$/);
  } finally { await world.close(); }
});
test('una respuesta cortada no deja la lectura colgada', async () => {
  const world = await fakeMailbox({}); world.state.down = true;
  try { await assert.rejects(withMailbox({ host: 'x', port: 1, user: 'u', password: 'p' }, async () => undefined, () => connect(world.port, '127.0.0.1'))); } finally { await world.close(); }
});
