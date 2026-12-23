#!/usr/bin/env node
// Conecta la casa a JANUS en ESTE dispositivo: aparatos de LSC Smart Connect (nube Tuya) y televisor Samsung.
// Las claves se escriben aquí; la secreta no se ve. Nunca van en la orden, en Git ni en el registro.
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createSocket } from 'node:dgram';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline';
import { register } from 'tsx/esm/api';
import { loadEnvFile } from '../lib/env-file.mjs';
import { setEnvValue } from './configure-local.mjs';

register();
const { TuyaClient, listTuyaDevices, tuyaControls, tuyaKind } = await import('../../packages/adapters/src/tuya-client.ts');
const { SamsungTv } = await import('../../packages/adapters/src/samsung-tv.ts');

function writePrivate(file, text) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const temp = `${file}.tmp-${process.pid}`;
  writeFileSync(temp, text, { mode: 0o600, flag: 'wx' });
  renameSync(temp, file); chmodSync(file, 0o600);
}
const plain = (text) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const ROOMS = [['terraza', /terra[zs]a|balcon|jardin|tuin/], ['cocina', /cocina|keuken/], ['dormitorio', /dormitorio|cuarto|habitacion|cama|slaapkamer/], ['salón', /salon|sala|living|woonkamer|comedor/], ['baño', /bano|badkamer/], ['pasillo', /pasillo|entrada|hall|gang/]];
const roomOf = (name) => ROOMS.find(([, pattern]) => pattern.test(plain(name)))?.[0] ?? 'casa';
function tagsOf(name, kind, room) {
  if (/navidad|arbol|kerst/.test(plain(name))) return ['navidad'];
  if (kind !== 'light') return [];
  return room === 'terraza' ? ['terraza'] : room === 'pasillo' ? ['ambiente', 'noche'] : ['dormitorio', 'cocina'].includes(room) ? ['ambiente', 'despertar'] : ['ambiente'];
}

/** Lee los aparatos reales de la cuenta. Conserva nombres, habitaciones y etiquetas que el titular ya hubiera cambiado. */
export async function discoverHome(client, known = []) {
  const found = [];
  for (const device of await listTuyaDevices(client)) {
    const spec = await client.request('GET', `/v1.0/iot-03/devices/${encodeURIComponent(device.id)}/functions`).catch(() => ({ functions: [] }));
    const kind = tuyaKind(device.category), mine = known.find((item) => item.id === device.id), room = mine?.room ?? roomOf(device.name);
    found.push({ id: device.id, name: mine?.name ?? device.name.trim(), room, kind: mine?.kind ?? kind, tags: mine?.tags ?? tagsOf(device.name, kind, room), adapter: 'tuya', controls: tuyaControls(device.category, spec.functions ?? [], device.status ?? []) });
  }
  return found;
}

/** Dirección de este aparato en la red de casa; no envía nada. */
async function localAddress() {
  return new Promise((done) => { const socket = createSocket('udp4'); socket.once('error', () => { socket.close(); done(null); }); socket.connect(53, '192.0.2.1', () => { const { address } = socket.address(); socket.close(); done(address); }); });
}
export async function findTv(address, fetchImpl = fetch) {
  if (!/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(address ?? '')) return [];
  const base = address.split('.').slice(0, 3).join('.'), found = [];
  const hosts = Array.from({ length: 254 }, (_, i) => `${base}.${i + 1}`);
  for (let i = 0; i < hosts.length; i += 64) await Promise.all(hosts.slice(i, i + 64).map(async (host) => {
    try {
      const { device } = await (await fetchImpl(`http://${host}:8001/api/v2/`, { signal: AbortSignal.timeout(1500), redirect: 'error' })).json();
      if (device && /tizen|samsung/i.test([device.OS, device.type, device.name].join(' '))) found.push({ host, name: device.name || 'Tele Samsung', ...(device.wifiMac ? { mac: device.wifiMac } : {}) });
    } catch { /* no es un televisor */ }
  }));
  return found;
}

export function homePaths(env = process.env) {
  const secrets = resolve(env.JANUS_SECRETS_DIR || join(env.HOME || homedir(), 'janus-secrets'));
  const envFile = resolve(env.JANUS_ENV_FILE || join(secrets, 'janus.env'));
  if (!existsSync(envFile)) throw new Error('Falta la configuración de Janus en este dispositivo.');
  const values = {}; loadEnvFile(envFile, values);
  return { envFile, values, inventory: resolve(values.JANUS_HOME_DEVICES_PATH || join(secrets, 'home-devices.local.json')) };
}
export function readInventory(file) { try { return JSON.parse(readFileSync(file, 'utf8')).devices ?? []; } catch { return []; } }

/** Guarda solo lo comprobado. Lo que no se vuelve a conectar se conserva como estaba. */
export function saveHome({ tuya, devices, tv, tvToken }, env = process.env) {
  const { envFile, inventory } = homePaths(env), current = readInventory(inventory);
  const cloud = devices ?? current.filter((item) => item.adapter !== 'samsung-tv'), screens = tv ? [tv] : current.filter((item) => item.adapter === 'samsung-tv');
  writePrivate(inventory, JSON.stringify({ devices: [...cloud, ...screens] }, null, 2) + '\n');
  let text = readFileSync(envFile, 'utf8');
  const next = { JANUS_HOME_DEVICES_PATH: inventory, ...(tuya ? { JANUS_TUYA_CLIENT_ID: tuya.clientId, JANUS_TUYA_CLIENT_SECRET: tuya.secret, JANUS_TUYA_REGION: tuya.region } : {}), ...(tvToken ? { JANUS_SAMSUNG_TV_TOKEN: tvToken } : {}) };
  for (const [name, value] of Object.entries(next)) text = setEnvValue(text, name, value);
  writePrivate(envFile, text);
}

/** Comprueba la cuenta de Tuya en los dos centros de datos europeos y devuelve los aparatos reales. No guarda nada. */
export async function connectTuya({ clientId, secret, known = [], fetchImpl = fetch }) {
  let problem;
  for (const region of ['eu', 'eu-w']) {
    try {
      const devices = await discoverHome(new TuyaClient({ clientId, secret, region, fetchImpl }), known);
      if (devices.length) return { tuya: { clientId, secret, region }, devices };
      problem = new Error('Tuya responde, pero no hay aparatos: falta vincular la cuenta de la app al proyecto.');
    } catch (error) { problem ??= error; }
  }
  throw problem.name === 'TuyaError' || /^Tuya responde/.test(problem.message) ? problem : new Error('No hubo respuesta de Tuya. Inténtalo de nuevo.');
}

/** Empareja la tele de la red de casa: pregunta en su pantalla y devuelve el permiso. No guarda nada. */
export async function connectTv({ host, ps5Input, find = async () => findTv(await localAddress()), open = (options) => new SamsungTv(options) } = {}) {
  const found = host ? undefined : (await find())[0], address = host || found?.host;
  if (!address) throw new Error('No encuentro la tele. Enciéndela, comprueba que use la misma Wi-Fi que la tablet y repite; si sigue igual, escribe su dirección IP.');
  let tvToken = '';
  const tv = open({ host: address, onToken: (token) => { tvToken = token; } });
  await tv.keys([], 60000);
  const state = await tv.status(), mac = found?.mac ?? state.mac;
  return { tvToken, tv: { id: 'tv-samsung', name: found?.name ?? state.name ?? 'Tele', room: 'salón', kind: 'tv', tags: ['tele'], adapter: 'samsung-tv', host: address, ...(mac ? { mac } : {}), ...(ps5Input >= 1 && ps5Input <= 4 ? { ps5Input } : {}) } };
}

function asker() {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true }), write = rl._writeToOutput.bind(rl);
  return { close: () => rl.close(), ask: (question, hidden = false) => new Promise((done) => {
    process.stdout.write(question); rl._writeToOutput = hidden ? () => {} : write;
    rl.question('', (answer) => { rl._writeToOutput = write; if (hidden) process.stdout.write('\n'); done(answer.trim()); });
  }) };
}

async function main() {
  const { inventory } = homePaths(), known = readInventory(inventory), io = asker(), result = {};
  try {
    const clientId = await io.ask('1) Pega el Access ID de Tuya (Intro para saltar): ');
    if (clientId) {
      const secret = await io.ask('   Pega el Access Secret (no se verá): ', true);
      try {
        Object.assign(result, await connectTuya({ clientId, secret, known }));
        console.log(`   ${result.devices.length} aparatos conectados:`); for (const item of result.devices) console.log(`   - ${item.name} (${item.room})`);
      } catch (error) { console.log('   ' + error.message); }
    }
    if (/^s/i.test(await io.ask('2) ¿Buscar la tele Samsung? Enciéndela primero (s/n): '))) {
      const [found] = await findTv(await localAddress());
      const host = found?.host ?? await io.ask('   No la encuentro sola. Escribe su dirección IP (Intro para saltar): ');
      if (host) {
        try {
          console.log('   Mira la tele y elige «Permitir» con el mando.');
          const paired = await connectTv(found ? { find: async () => [found] } : { host });
          const input = Number(await io.ask('   ¿En qué HDMI está la PlayStation 5? (1-4, Intro si no lo sabes): '));
          Object.assign(result, paired, { tv: { ...paired.tv, ...(input >= 1 && input <= 4 ? { ps5Input: input } : {}) } });
          console.log('   Tele conectada.');
        } catch (error) { console.log('   ' + error.message); }
      }
    }
  } finally { io.close(); }
  if (!result.devices && !result.tv) { console.log('No se ha cambiado nada.'); return; }
  saveHome(result);
  console.log('Casa guardada. Cierra Janus y vuelve a abrirlo para usarla.');
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => { console.error('No se pudo completar: ' + error.message); process.exitCode = 1; });
}
