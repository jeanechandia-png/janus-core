// JANUS · control real de la casa: órdenes habladas, firma de Tuya, estado confirmado y televisor Samsung.
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { WebSocketServer } from 'ws';
import { parseHomeOrder, type Thing } from '../packages/modules/home-scenes/src/command.js';
import { HomeTalk, onlyCandidate, yesOrNo } from '../packages/modules/home-scenes/src/talk.js';
import { TuyaClient, listTuyaDevices, tuyaControls } from '../packages/adapters/src/tuya-client.js';
import { TuyaKeyClient, isTuyaKey } from '../packages/adapters/src/tuya-key-client.js';
import { SamsungTv, isHomeAddress } from '../packages/adapters/src/samsung-tv.js';
import { HomeHub, describeHomeResults } from '../packages/adapters/src/home-hub.js';

const home: Thing[] = [
  { id: 'l1', name: 'Luz terraza', room: 'terraza', kind: 'light' }, { id: 'l2', name: 'Lámpara salón', room: 'salón', kind: 'light', tags: ['ambiente'] },
  { id: 'f1', name: 'Ventilador', room: 'dormitorio', kind: 'plug' }, { id: 'h1', name: 'Calefacción', room: 'salón', kind: 'thermostat' },
  { id: 'c1', name: 'Cámara entrada', room: 'entrada', kind: 'camera' }, { id: 'p1', name: 'Nevera', room: 'cocina', kind: 'plug' }, { id: 'tv', name: 'Tele', room: 'salón', kind: 'tv' },
];
const actions = (text: string) => { const order = parseHomeOrder(text, home); return order?.type === 'devices' ? order.actions.map((a) => [a.deviceId, a.cmd, a.value].filter((v) => v !== undefined).join(':')).join(' ') : order; };

test('entiende órdenes de la casa y no toca el trabajo', () => {
  assert.equal(actions('Janus, apaga la luz de la terraza'), 'l1:off');
  assert.equal(actions('Enciende las luces'), 'l1:on l2:on');
  assert.equal(actions('pon la calefacción a 21'), 'h1:setTemp:21');
  assert.equal(actions('pon la calefacción a 90'), 'h1:setTemp:28');
  assert.equal(actions('baja la calefacción'), 'h1:stepTemp:-1');
  assert.equal(actions('¿Puedes encender el ventilador?'), 'f1:on');
  assert.equal(actions('pon la luz del salón al 40 %'), 'l2:brightness:40');
  assert.deepEqual(parseHomeOrder('apaga la luz', home), { type: 'ask', message: '¿Cuál? Tengo: Luz terraza, Lámpara salón.', pick: [{ deviceId: 'l1', cmd: 'off' }, { deviceId: 'l2', cmd: 'off' }] });
  assert.match((parseHomeOrder('apaga la luz del garaje', home) as { message: string }).message, /No encuentro/);
  assert.deepEqual(parseHomeOrder('apaga todo', home), { type: 'scene', scene: 'todo-off' });
  assert.deepEqual(parseHomeOrder('buenas noches', home), { type: 'scene', scene: 'buenas-noches' });
  assert.deepEqual(parseHomeOrder('muéstrame la cámara de la entrada', home), { type: 'camera', deviceId: 'c1', name: 'Cámara entrada' });
  assert.deepEqual(parseHomeOrder('sube el volumen 5', home), { type: 'tv', key: 'volumeUp', times: 5 });
  assert.deepEqual(parseHomeOrder('baja la barra de sonido', home), { type: 'tv', key: 'volumeDown', times: 3 });
  assert.deepEqual(parseHomeOrder('pon la Play', home), { type: 'tv', key: 'ps5', times: 1 });
  assert.deepEqual(parseHomeOrder('apaga la tele', home), { type: 'tv', key: 'off', times: 1 });
  assert.deepEqual(parseHomeOrder('apaga la luz', []), { type: 'unconnected', what: 'casa' });
  for (const text of ['Activa la web de RA Legal', 'Pon en producción la landing de APG', 'me voy a reunir con Robin', 'Abre el informe de ventas', 'Cambia el precio a 21', 'Quita a Mariel del equipo',
    'Enciende la campaña de Navidad', 'Prepara un correo para el cliente', 'Hola', 'para mañana prepara el informe', 'activa el plan de pagos', 'pon la reunión a las 9']) assert.equal(parseHomeOrder(text, home), null, text);
  for (const text of ['sube el volumen', 'buenas noches']) assert.equal(parseHomeOrder(text, []), null, text);
});

test('entiende cómo se le habla de verdad: preguntas, seguimiento, aplicaciones de la tele y nada antes de su hora', () => {
  const ask = (text: string, last: string[] = []) => { const order = parseHomeOrder(text, home, last); return order?.type === 'status' ? `${order.want ?? 'todo'}:${order.ids?.join(' ') ?? ''}` : order; };
  assert.equal(ask('¿Están encendidas las luces?'), 'on:l1 l2'); assert.equal(ask('¿las luces están apagadas?'), 'off:l1 l2');
  assert.equal(ask('¿está encendida la luz de la terraza?'), 'on:l1'); assert.equal(ask('¿Hay alguna luz encendida?'), 'on:l1 l2');
  for (const text of ['¿He dejado algo encendido?', '¿qué hay encendido?', '¿qué está encendido en casa?', 'dime si hay algo encendido']) assert.equal(ask(text), 'on:l1 l2 f1 h1 p1 tv', text);
  assert.equal(ask('¿está puesta la calefacción?'), 'on:h1'); assert.equal(ask('¿a qué temperatura está la casa?'), 'todo:h1'); assert.equal(ask('¿está encendida la tele?'), 'on:tv'); assert.equal(ask('¿cómo está la casa?'), 'todo:');
  assert.equal(actions('quiero que enciendas la luz del salón por favor Janus'), 'l2:on'); assert.equal(actions('necesito que me apagues el ventilador ahora mismo'), 'f1:off'); assert.equal(actions('enciende el ventilador ya'), 'f1:on');
  assert.deepEqual(parseHomeOrder('apágalas', home, ['l1', 'l2']), { type: 'devices', names: ['Luz terraza', 'Lámpara salón'], actions: [{ deviceId: 'l1', cmd: 'off' }, { deviceId: 'l2', cmd: 'off' }] }); assert.equal(parseHomeOrder('apágalas', home), null);
  assert.deepEqual(parseHomeOrder('buenas noches Janus', home), { type: 'scene', scene: 'buenas-noches' }); assert.deepEqual(parseHomeOrder('modo noche', home), { type: 'scene', scene: 'buenas-noches' });
  assert.match((parseHomeOrder('pon el modo cine', home) as { message: string }).message, /^No tengo la escena «cine»\. Tengo: Llegada/); assert.deepEqual(parseHomeOrder('modo cine', []), null);
  assert.deepEqual(parseHomeOrder('pon Netflix', home), { type: 'tv', key: 'netflix', times: 1 }); assert.deepEqual(parseHomeOrder('abre YouTube', []), { type: 'unconnected', what: 'tv' });
  for (const text of ['apaga la luz del salón en 10 minutos', 'enciende la calefacción a las 7', 'apaga las luces mañana', 'enciende la luz de la terraza todos los días']) assert.equal(parseHomeOrder(text, home), null, `todavía no: ${text}`);
  assert.equal(actions('pon la calefacción a 21 grados'), 'h1:setTemp:21');
  for (const text of ['¿está puesta la campaña?', '¿están apagadas las webs?', '¿qué tengo hoy?', 'pon el modo oscuro', '¿qué temperatura hace en Madrid?', '¿hay correos?', 'el informe está puesto en la carpeta', 'busca vídeos en YouTube de drones']) assert.equal(parseHomeOrder(text, home), null, text);
});

function cloud() {
  const state: Record<string, Record<string, unknown>> = { l1: { switch_led: true, bright_value_v2: 500 }, h1: { switch: true, temp_set: 200, temp_current: 187 } };
  const offline = new Set<string>(), sent: Array<{ id: string; commands: Array<{ code: string; value: unknown }> }> = []; let tokens = 0, valid = '';
  const fetchImpl = (async (input: string, init: RequestInit) => {
    const url = new URL(input), h = init.headers as Record<string, string>, body = (init.body as string) ?? '', path = url.pathname + url.search;
    const expected = createHmac('sha256', 'secreto').update('cliente' + (h.access_token ?? '') + h.t + `${init.method}\n${createHash('sha256').update(body).digest('hex')}\n\n${path}`).digest('hex').toUpperCase();
    const reply = (value: unknown) => new Response(JSON.stringify(value));
    if (h.sign !== expected) return reply({ success: false, code: 1004, msg: 'sign invalid secreto' });
    if (path === '/v1.0/token?grant_type=1') { valid = 'tok' + ++tokens; return reply({ success: true, result: { access_token: valid, expire_time: 7200 } }); }
    if (h.access_token !== valid) return reply({ success: false, code: 1010 });
    const ids = url.searchParams.get('device_ids')?.split(',') ?? [];
    if (url.pathname === '/v1.0/iot-01/associated-users/devices') return reply({ success: true, result: { devices: [{ id: 'l1', name: 'Luz terraza', category: 'dj', online: true, status: [] }], has_more: false } });
    if (url.pathname === '/v1.0/iot-03/devices') return reply({ success: true, result: { list: ids.map((id) => ({ id, online: !offline.has(id) })) } });
    if (url.pathname === '/v1.0/iot-03/devices/status') return reply({ success: true, result: ids.map((id) => ({ id, status: Object.entries(state[id] ?? {}).map(([code, value]) => ({ code, value })) })) });
    const id = url.pathname.match(/devices\/(\w+)\/commands$/)?.[1];
    if (id) { const { commands } = JSON.parse(body); sent.push({ id, commands }); for (const c of commands) if (!offline.has(id)) state[id]![c.code] = c.value; return reply({ success: true, result: true }); }
    return reply({ success: false, code: 1106 });
  }) as unknown as typeof fetch;
  return { fetchImpl, sent, offline, state, expire: () => { valid = 'otro'; }, tokens: () => tokens };
}

test('Tuya: firma válida, renovación del permiso, escala real y confirmación por estado leído', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'janus-casa-'));
  try {
    const path = join(dir, 'casa.json'), fake = cloud(), tuya = new TuyaClient({ clientId: 'cliente', secret: 'secreto', fetchImpl: fake.fetchImpl });
    const controls = tuyaControls('wk', [{ code: 'switch', values: '{}' }, { code: 'temp_set', values: '{"min":50,"max":350,"scale":1,"step":5}' }], [{ code: 'temp_current' }]);
    assert.deepEqual(controls.temp, { code: 'temp_set', min: 50, max: 350, scale: 1 });
    writeFileSync(path, JSON.stringify({ devices: [
      { id: 'l1', name: 'Luz terraza', room: 'terraza', kind: 'light', adapter: 'tuya', controls: tuyaControls('dj', [{ code: 'switch_led' }, { code: 'bright_value_v2', values: '{"min":10,"max":1000}' }], []) },
      { id: 'h1', name: 'Calefacción', room: 'salón', kind: 'thermostat', adapter: 'tuya', controls }] }));
    assert.equal((await listTuyaDevices(tuya))[0]!.name, 'Luz terraza');
    const hub = new HomeHub({ path, tuya, settleMs: 1 });
    assert.deepEqual((await hub.states(true)).h1, { online: true, on: true, temp: 20, current: 18.7 });
    fake.expire();
    const results = await hub.execute([{ deviceId: 'l1', cmd: 'off' }, { deviceId: 'h1', cmd: 'stepTemp', value: 1 }]);
    assert.equal(fake.tokens(), 2, 'permiso caducado: se renueva una vez');
    assert.ok(results.every((item) => item.ok && item.verified));
    assert.deepEqual(fake.sent, [{ id: 'l1', commands: [{ code: 'switch_led', value: false }] }, { id: 'h1', commands: [{ code: 'switch', value: true }, { code: 'temp_set', value: 210 }] }]);
    fake.offline.add('l1');
    const [lost] = await hub.execute([{ deviceId: 'l1', cmd: 'on' }]);
    assert.equal(lost!.ok, false);
    assert.equal(describeHomeResults([lost!], 'Hecho.'), 'No pude con Luz terraza (sin conexión).');
    assert.deepEqual(new HomeHub({ path }).things(), [], 'sin credenciales no hay aparatos');
    const wrong = new TuyaClient({ clientId: 'cliente', secret: 'malo', fetchImpl: fake.fetchImpl });
    await assert.rejects(wrong.request('GET', '/v1.0/x'), (error: Error) => /clave de Tuya/.test(error.message) && !/secreto|malo/.test(error.message));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Samsung: guarda el permiso, envía teclas y no apaga una tele ya apagada', async () => {
  const keys: string[] = [], tokens: string[] = [], seen: Array<string | null> = []; let power = 'on';
  const server = createServer((_request, response) => response.end(JSON.stringify({ device: { name: 'Tele', PowerState: power, wifiMac: 'aa:bb:cc:dd:ee:ff' } })));
  const sockets = new WebSocketServer({ server });
  sockets.on('connection', (socket, request) => {
    seen.push(new URL(request.url!, 'http://x').searchParams.get('token'));
    socket.send(JSON.stringify({ event: 'ms.channel.connect', data: { token: '777' } }));
    socket.on('message', (raw) => keys.push(JSON.parse(String(raw)).params.DataOfCmd));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  try {
    let woke = '';
    const make = (infoUrl = `http://127.0.0.1:${port}/`) => new SamsungTv({ host: '192.168.1.20', mac: 'aa:bb:cc:dd:ee:ff', ps5Input: 2, keyDelayMs: 5, secureUrl: `ws://127.0.0.1:${port}/api/v2/channels/samsung.remote.control`, infoUrl, onToken: (token) => tokens.push(token), wake: async (mac) => { woke = mac; } });
    const tv = make();
    await tv.run('volumeUp', 3); await tv.run('ps5'); await tv.run('off');
    assert.deepEqual(keys, ['KEY_VOLUP', 'KEY_VOLUP', 'KEY_VOLUP', 'KEY_HDMI2', 'KEY_POWER']);
    assert.deepEqual(tokens, ['777']); assert.deepEqual(seen, [null, '777', '777']);
    power = 'standby';
    assert.match(await tv.run('off'), /ya estaba apagada/); assert.equal(keys.length, 5);
    await make('http://127.0.0.1:9/').run('on'); assert.equal(woke, 'aa:bb:cc:dd:ee:ff');
    assert.throws(() => new SamsungTv({ host: '8.8.8.8' }), /red de casa/);
    assert.ok(isHomeAddress('192.168.1.20') && !isHomeAddress('evil.example'));
  } finally { for (const client of sockets.clients) client.terminate(); sockets.close(); await new Promise((resolve) => server.close(resolve)); }
});

test('alta en la tablet: descubre, conserva lo editado y guarda las claves solo en privado', async () => {
  const { discoverHome, findTv, readInventory, saveHome } = await import('../scripts/tablet/connect-home.mjs' as string);
  const dir = mkdtempSync(join(tmpdir(), 'janus-alta-'));
  try {
    const envFile = join(dir, 'janus.env'), env = { HOME: dir, JANUS_SECRETS_DIR: dir, JANUS_ENV_FILE: envFile };
    writeFileSync(envFile, 'JANUS_DB="/x/janus.db"\n');
    const client = { discover: async () => [{ id: 'a1', name: 'Luz terraza', category: 'dj', controls: {} }, { id: 'a2', name: 'Kerstboom', category: 'cz', controls: {} }, { id: 'a3', name: 'Lamp 3', category: 'dj', room: 'despacho', controls: {} }] };
    const devices = await discoverHome(client, [{ id: 'a1', name: 'Terraza grande', room: 'terraza', kind: 'light', tags: ['terraza'] }]);
    assert.deepEqual(devices.map((d: Thing) => [d.name, d.room, d.kind, d.tags]), [['Terraza grande', 'terraza', 'light', ['terraza']], ['Kerstboom', 'casa', 'plug', ['navidad']], ['Lamp 3', 'despacho', 'light', ['ambiente']]], 'lo editado manda; si no, la habitación de la app; si no, el nombre');
    const [tv] = await findTv('192.168.7.9', (async (url: string) => { if (!url.includes('192.168.7.44:')) throw new Error('nadie'); return new Response(JSON.stringify({ device: { name: 'QLED', OS: 'Tizen', wifiMac: 'aa' } })); }));
    assert.deepEqual(tv, { host: '192.168.7.44', name: 'QLED', mac: 'aa' });
    assert.deepEqual(await findTv('8.8.8.8'), []);
    saveHome({ tuya: { clientId: 'idpublico', secret: 'muysecreto', region: 'eu' }, devices }, env);
    saveHome({ tv: { id: 'tv', name: 'QLED', room: 'salón', kind: 'tv', adapter: 'samsung-tv', host: '192.168.7.44' }, tvToken: '99' }, env);
    const inventory = join(dir, 'home-devices.local.json'), saved = readFileSync(envFile, 'utf8');
    assert.equal(readInventory(inventory).length, 4, 'conectar la tele no borra las luces');
    assert.ok(!readFileSync(inventory, 'utf8').includes('muysecreto')); assert.equal(statSync(inventory).mode & 0o777, 0o600); assert.equal(statSync(envFile).mode & 0o777, 0o600);
    for (const line of ['JANUS_DB="/x/janus.db"', 'JANUS_TUYA_CLIENT_SECRET="muysecreto"', 'JANUS_SAMSUNG_TV_TOKEN="99"']) assert.ok(saved.includes(line), line);
    saveHome({ tuya: { key: 'sk-EUclave123456' } }, env);
    const single = readFileSync(envFile, 'utf8'); assert.ok(single.includes('JANUS_TUYA_API_KEY="sk-EUclave123456"') && single.includes('JANUS_TUYA_CLIENT_SECRET="muysecreto"'), 'la clave única se suma; no borra el proyecto'); assert.equal(readInventory(inventory).length, 4);
    saveHome({ tuya: { clientId: 'idpublico', secret: 'muysecreto', region: 'eu' } }, env); assert.match(readFileSync(envFile, 'utf8'), /JANUS_TUYA_API_KEY=""/, 'vuelve a mandar lo último que conectó');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('alta desde la pantalla: la tele se busca sola, pide permiso una vez y admite dirección escrita', async () => {
  const { connectTv } = await import('../scripts/tablet/connect-home.mjs' as string);
  const opened: string[] = [];
  const open = ({ host, onToken }: { host: string; onToken: (token: string) => void }) => ({ keys: async () => { opened.push(host); onToken('77'); }, status: async () => ({ reachable: true, on: true, name: 'QLED', mac: 'bb' }) });
  const found = await connectTv({ find: async () => [{ host: '192.168.7.44', name: 'Salón', mac: 'aa' }], ps5Input: 2, open });
  assert.deepEqual([found.tvToken, found.tv.host, found.tv.name, found.tv.mac, found.tv.ps5Input], ['77', '192.168.7.44', 'Salón', 'aa', 2]);
  const typed = await connectTv({ host: '192.168.7.50', find: async () => { throw new Error('no debe buscar'); }, open });
  assert.deepEqual([typed.tv.name, typed.tv.mac, 'ps5Input' in typed.tv], ['QLED', 'bb', false]);
  await assert.rejects(connectTv({ find: async () => [], open }), /No encuentro la tele/);
  assert.deepEqual(opened, ['192.168.7.44', '192.168.7.50']);
});

/** tuya.ai simulado, con las mismas rutas y respuestas que publican sus repositorios oficiales. */
function keyCloud() {
  const props: Record<string, Record<string, unknown>> = { l1: { switch_led: true, bright_value: 500, work_mode: 'white' }, h1: { switch: true, temp_set: 20, temp_current: 187 } };
  const models: Record<string, unknown[]> = {
    l1: [{ code: 'switch_led', accessMode: 'rw', typeSpec: { type: 'bool' } }, { code: 'bright_value', accessMode: 'rw', typeSpec: { type: 'value', min: 10, max: 1000, scale: 0 } }],
    h1: [{ code: 'switch', accessMode: 'rw', typeSpec: { type: 'bool' } }, { code: 'temp_set', accessMode: 'rw', typeSpec: { type: 'value', min: 5, max: 35, scale: 0 } }, { code: 'temp_current', accessMode: 'ro', typeSpec: { type: 'value', scale: 1 } }],
  };
  const calls: string[] = [], sent: unknown[] = [], offline = new Set<string>(); let busy = 0, dead = false, shots = 0;
  const fetchImpl = (async (input: string, init: RequestInit) => {
    const url = new URL(input), path = url.pathname, body = init.body ? JSON.parse(init.body as string) : undefined; calls.push(`${init.method} ${path}`);
    const reply = (result: unknown, status = 200) => new Response(JSON.stringify({ success: true, result }), { status });
    if ((init.headers as Record<string, string>).authorization !== 'Bearer sk-EUclave123456' || dead) return new Response(JSON.stringify({ success: false, code: 1010, msg: 'token invalid sk-EUclave123456' }));
    if (busy > 0) { busy -= 1; return new Response(JSON.stringify({ success: false, code: 429, msg: 'Too Many Requests' }), { status: 429 }); }
    if (path === '/v1.0/end-user/devices/all') return reply({ devices: [{ device_id: 'l1', name: 'Lamp 1', category: 'dj', online: true }, { device_id: 'h1', name: 'Calefacción', category: 'wk', online: true }, { device_id: 'c1', name: 'Cámara', category: 'sp', online: true }], total: 3 });
    if (path === '/v1.0/end-user/homes/all') return reply({ homes: [{ home_id: '9', name: 'Casa' }] });
    if (path === '/v1.0/end-user/homes/9/rooms') return reply({ rooms: [{ room_id: '1', name: 'Terraza' }] });
    if (path === '/v1.0/end-user/homes/9/devices') return reply({ devices: [{ device_id: 'l1', room_id: '1' }, { device_id: 'h1' }] });
    const [, id, what] = path.match(/^\/v1\.0\/end-user\/(?:devices|ipc)\/(\w+)\/(.+)$/) ?? [];
    if (what === 'model') return id === 'c1' ? new Response(JSON.stringify({ success: false, code: 40000903 })) : reply({ model: JSON.stringify({ modelId: 'x', services: [{ code: '', properties: models[id!] }] }) });
    if (what === 'detail') return reply({ device_id: id, online: !offline.has(id!), properties: props[id!] ?? {} });
    if (what === 'shadow/properties/issue') { assert.equal(typeof body.properties, 'string', 'Tuya espera un texto JSON'); const next = JSON.parse(body.properties); sent.push([id, next]); if (!offline.has(id!)) Object.assign(props[id!]!, next); return reply({}); }
    if (what === 'capture/allocate') { assert.equal(JSON.parse(body.capture_json).capture_type, 'PIC'); return reply({ status: 'ACCEPTED', bucket: 'b', image_object_key: '/x.jpg', encryption_key: 'k' }); }
    if (what === 'capture/resolve') { assert.equal(JSON.parse(body.resolve_json).image_object_key, '/x.jpg'); shots += 1; return reply(shots < 2 ? { status: 'NOT_READY', error_code: 'OBJECT_NOT_READY' } : { status: 'ACCEPTED', decrypt_image_url: 'https://foto.example/x.jpg' }); }
    return new Response(JSON.stringify({ success: false, code: 1108 }), { status: 404 });
  }) as unknown as typeof fetch;
  return { fetchImpl, calls, sent, offline, props, hold: (times: number) => { busy = times; }, kill: () => { dead = true; } };
}

test('una sola clave de tuya.ai: descubre la casa con sus habitaciones, manda, confirma y no repite órdenes', async () => {
  const { connectTuyaKey } = await import('../scripts/tablet/connect-home.mjs' as string);
  const dir = mkdtempSync(join(tmpdir(), 'janus-clave-')), key = 'sk-EUclave123456', fake = keyCloud();
  try {
    assert.ok(isTuyaKey(key) && !isTuyaKey('sk-ZZclave123456') && !isTuyaKey('secreto_de_prueba') && !isTuyaKey('sk-EU'));
    const found = await connectTuyaKey({ key, fetchImpl: fake.fetchImpl });
    assert.deepEqual(found.devices.map((item: Thing) => [item.id, item.name, item.room, item.kind]), [['l1', 'Lamp 1', 'terraza', 'light'], ['h1', 'Calefacción', 'casa', 'thermostat'], ['c1', 'Cámara', 'casa', 'camera']]);
    assert.deepEqual(found.devices[0].controls, { switch: { code: 'switch_led' }, bright: { code: 'bright_value', min: 10, max: 1000, scale: 0 } });
    assert.deepEqual(found.devices[2].controls, {}, 'una cámara sin modelo no impide conectar lo demás');
    const path = join(dir, 'casa.json'); writeFileSync(path, JSON.stringify({ devices: found.devices }));
    const waits: number[] = [], tuya = new TuyaKeyClient({ key, fetchImpl: fake.fetchImpl, wait: async (ms) => { waits.push(ms); } }), hub = new HomeHub({ path, tuya, settleMs: 1 });
    const order = parseHomeOrder('apaga la luz de la terraza', hub.things()); assert.equal(order?.type, 'devices', 'la habitación de la app basta para nombrar «Lamp 1»');
    fake.calls.length = 0;
    const [done] = await hub.execute(order!.type === 'devices' ? order!.actions : []); assert.ok(done!.ok && done!.verified); assert.equal(fake.props.l1!.switch_led, false);
    assert.deepEqual(fake.calls, ['POST /v1.0/end-user/devices/l1/shadow/properties/issue', 'GET /v1.0/end-user/devices/l1/detail'], 'solo se consulta el aparato que cambió');
    await hub.execute([{ deviceId: 'h1', cmd: 'stepTemp', value: 1 }, { deviceId: 'l1', cmd: 'brightness', value: 40 }]);
    assert.deepEqual(fake.sent, [['l1', { switch_led: false }], ['h1', { switch: true, temp_set: 21 }], ['l1', { switch_led: true, bright_value: 400 }]]);
    assert.deepEqual((await hub.states()).h1, { online: true, on: true, temp: 21, current: 187 });
    fake.calls.length = 0; await hub.states(); assert.equal(fake.calls.length, 0, 'en reposo no gasta el límite de Tuya');
    fake.hold(1); assert.ok((await hub.execute([{ deviceId: 'l1', cmd: 'off' }]))[0]!.verified, 'límite pasajero: espera y sigue'); assert.deepEqual(waits, [1000]);
    fake.offline.add('l1'); assert.equal(describeHomeResults(await hub.execute([{ deviceId: 'l1', cmd: 'on' }]), 'Hecho.'), 'No pude con Lamp 1 (sin conexión).');
    assert.deepEqual(await hub.camera('c1'), { url: 'https://foto.example/x.jpg', type: 'photo' });
    fake.hold(9); await assert.rejects(tuya.read(['h1']), /límite de consultas/); fake.hold(0);
    fake.kill(); await assert.rejects(tuya.read(['h1']), (error: Error) => /ya no vale/.test(error.message) && !error.message.includes(key));
    await assert.rejects(connectTuyaKey({ key, fetchImpl: fake.fetchImpl }), /ya no vale/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('la conversación sobre la casa se sigue: elegir una, «apágala» y sí o no', () => {
  let now = 0; const talk = new HomeTalk(() => now);
  const asked = talk.parse('jean', 'apaga la luz', home); assert.equal(asked?.type, 'ask');
  const chosen = talk.parse('jean', 'la de la terraza', home); assert.equal(chosen?.type, 'devices');
  if (chosen?.type !== 'devices') return;
  assert.deepEqual(chosen.actions.map((item) => item.cmd), ['off']); const id = chosen.actions[0]!.deviceId;
  assert.deepEqual(talk.parse('jean', 'vuelve a encenderla', home), { type: 'devices', names: chosen.names, actions: [{ deviceId: id, cmd: 'on' }] });
  assert.equal(talk.parse('otra persona', 'vuelve a encenderla', home), null, 'cada quien tiene su hilo');
  now += 11 * 60_000; assert.equal(talk.parse('jean', 'apágala', home), null, 'pasados diez minutos ya no se supone');
  const pick = [{ deviceId: 'a', cmd: 'off' as const }, { deviceId: 'b', cmd: 'off' as const }];
  assert.equal(onlyCandidate(pick, { a: { on: true }, b: { on: false } })?.deviceId, 'a');
  assert.equal(onlyCandidate(pick, { a: { on: true }, b: { on: true } }), null); assert.equal(onlyCandidate(pick, { a: { on: true } }), null, 'sin saber el estado de todas, pregunta');
  assert.equal(yesOrNo('Luz terraza', 'on', { online: true, on: false }), 'No: Luz terraza, apagado.'); assert.match(yesOrNo('Luz terraza', 'on', undefined), /^No lo sé/);
});
