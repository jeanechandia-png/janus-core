// JANUS · gestos en la tablet: host de navegador sobre el MISMO motor LEGO vision-gesture.
// Sin cámara ni red: fotogramas sintéticos, DOM mínimo inyectado, Core real en loopback y aprovisionador con archivos locales.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import {
  VISION_TABLET_FILES, VISION_TABLET_MODEL, VISION_TABLET_WORKER_CSP, resolveVisionTabletAsset, verifyVisionTabletAssets,
} from '../packages/adapters/src/vision-tablet-assets.js';

// La PWA importa './vision-gesture.js', que el Core sirve desde el módulo LEGO. En Node se reproduce ese mapeo exacto.
async function loadHost() {
  const dir = mkdtempSync(join(tmpdir(), 'janus-vision-host-'));
  copyFileSync(resolve('apps/pwa/vision-tablet.js'), join(dir, 'vision-tablet.js'));
  writeFileSync(join(dir, 'vision-gesture.js'), `export * from ${JSON.stringify(pathToFileURL(resolve('packages/modules/vision-gesture/src/index.js')).href)};\n`);
  return import(pathToFileURL(join(dir, 'vision-tablet.js')).href);
}

// 21 landmarks: muñeca en (0.5, 0.8), nudillo medio en (0.5, 0.6) → escala 0.2; índice (8) y pulgar (4) parametrizables.
function landmarks({ tip = { x: 0.5, y: 0.3 }, thumb = { x: 0.3, y: 0.5 } } = {}) {
  const points = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.6 }));
  points[0] = { x: 0.5, y: 0.8 };
  points[9] = { x: 0.5, y: 0.6 };
  points[8] = tip;
  points[4] = thumb;
  return points;
}

function fakeDom(target: { click: () => void; closest: (s: string) => unknown }) {
  const scrolled: number[] = [];
  const scrollingElement = { clientHeight: 1000, scrollBy: ({ top }: { top: number }) => scrolled.push(top) };
  const doc = {
    body: {}, documentElement: {}, scrollingElement,
    elementFromPoint: () => target,
  };
  const win = { innerWidth: 1000, innerHeight: 800, getComputedStyle: () => ({ overflowY: 'visible' }) };
  const cursor = { hidden: true, dataset: {} as Record<string, string>, style: {} as Record<string, string> };
  const status = { textContent: '' };
  return { doc, win, cursor, status, scrolled };
}

test('frameFromHands: una mano → hand; dos manos → hands; datos inválidos → sin presencia', async () => {
  const host = await loadHost();
  const one = host.frameFromHands([{ landmarks: landmarks(), gesture: 'Open_Palm' }]);
  assert.equal(one.present, true);
  assert.equal(one.hand.gesture, 'Open_Palm');
  assert.equal(one.hands, undefined);
  assert.ok(Math.abs(one.hand.x - 0.5) < 1e-9, 'espejo de cámara frontal aplicado por el motor');
  const two = host.frameFromHands([{ landmarks: landmarks(), gesture: 'Open_Palm' }, { landmarks: landmarks({ tip: { x: 0.2, y: 0.3 } }), gesture: 'Open_Palm' }]);
  assert.equal(two.hands.length, 2);
  assert.equal(two.hand, null);
  const none = host.frameFromHands([{ landmarks: [{ x: 2, y: 0 }], gesture: 'Open_Palm' }]);
  assert.deepEqual(none, { present: false, hand: null });
  assert.deepEqual(host.frameFromHands(undefined), { present: false, hand: null });
});

test('aplicador: solo intenciones no autorizantes; toque = pinza sostenida y soltada sobre el mismo control', async () => {
  const host = await loadHost();
  let clicks = 0;
  const button = { click: () => { clicks += 1; }, closest: () => button };
  const dom = fakeDom(button);
  const applier = host.createIntentApplier({ doc: dom.doc, win: dom.win, cursor: dom.cursor, status: dom.status });
  applier.apply({ type: 'control.on' }); // sin authorizes:false → ignorada
  assert.equal(dom.cursor.hidden, true);
  applier.apply({ type: 'control.on', authorizes: false });
  assert.equal(dom.cursor.hidden, false);
  assert.match(dom.status.textContent, /Gestos activos/);
  applier.apply({ type: 'pointer.move', x: 0.25, y: 0.5, authorizes: false });
  assert.equal(dom.cursor.style.transform, 'translate(250px, 400px)');
  applier.apply({ type: 'pointer.down', authorizes: false });
  applier.apply({ type: 'pointer.up', authorizes: false });
  assert.equal(clicks, 1);
  // Arrastre largo: no es un toque.
  applier.apply({ type: 'pointer.down', authorizes: false });
  applier.apply({ type: 'pointer.move', x: 0.6, y: 0.5, authorizes: false });
  applier.apply({ type: 'pointer.up', authorizes: false });
  assert.equal(clicks, 1);
  applier.apply({ type: 'scroll', direction: 'down', authorizes: false });
  applier.apply({ type: 'scroll', direction: 'up', authorizes: false });
  assert.deepEqual(dom.scrolled, [350, -350]);
  applier.apply({ type: 'zoom', direction: 'in', authorizes: false });
  assert.match(dom.status.textContent, /no está disponible en la tablet/);
  applier.apply({ type: 'control.off', authorizes: false });
  assert.equal(dom.cursor.hidden, true);
});

test('motor real de extremo a extremo: palma arma, índice mueve, pinza sostenida toca, puño pausa', async () => {
  const host = await loadHost();
  const { createVisionController } = await import(pathToFileURL(resolve('packages/modules/vision-gesture/src/index.js')).href);
  let clicks = 0;
  const button = { click: () => { clicks += 1; }, closest: () => button };
  const dom = fakeDom(button);
  const applier = host.createIntentApplier({ doc: dom.doc, win: dom.win, cursor: dom.cursor, status: dom.status, lang: () => 'nl' });
  const controller = createVisionController();
  let now = 1000;
  const feed = (hands: unknown, ms = 80) => { now += ms; for (const intent of controller.step(host.frameFromHands(hands), now)) applier.apply(intent); };
  for (let i = 0; i < 8; i += 1) feed([{ landmarks: landmarks(), gesture: 'Open_Palm' }]);
  assert.equal(applier.state().armed, true);
  assert.match(dom.status.textContent, /Gebaren actief/);
  feed([{ landmarks: landmarks({ tip: { x: 0.7, y: 0.4 } }), gesture: 'Pointing_Up' }]);
  assert.ok(Math.abs(applier.state().x - 0.3) < 1e-9);
  // Pinza: pulgar junto al índice (distancia relativa < 0.22) mantenida ≥ 450 ms → pointer.down; soltar → pointer.up → toque.
  const pinch = landmarks({ tip: { x: 0.7, y: 0.4 }, thumb: { x: 0.71, y: 0.41 } });
  for (let i = 0; i < 8; i += 1) feed([{ landmarks: pinch, gesture: 'None' }]);
  assert.equal(applier.state().pressing, true);
  feed([{ landmarks: landmarks({ tip: { x: 0.7, y: 0.4 }, thumb: { x: 0.4, y: 0.6 } }), gesture: 'None' }]);
  assert.equal(clicks, 1);
  feed([{ landmarks: landmarks(), gesture: 'Closed_Fist' }]);
  assert.equal(applier.state().armed, false);
  assert.equal(dom.cursor.hidden, true);
});

test('activos: lista cerrada, sin recorrido de carpetas, CSP del worker solo mismo origen', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'janus-vision-assets-'));
  mkdirSync(join(dir, 'wasm'));
  writeFileSync(join(dir, 'vision_bundle.mjs'), 'x');
  writeFileSync(join(dir, 'secreto.txt'), 'no');
  assert.ok(resolveVisionTabletAsset(dir, '/vision-assets/vision_bundle.mjs'));
  for (const bad of ['/vision-assets/secreto.txt', '/vision-assets/../secreto.txt', '/vision-assets/wasm/../vision_bundle.mjs', '/vision-assets/', '/otro/vision_bundle.mjs']) {
    assert.equal(resolveVisionTabletAsset(dir, bad), null, bad);
  }
  assert.equal(resolveVisionTabletAsset(dir, '/vision-assets/gesture_recognizer.task'), null, 'no existe → null');
  assert.match(VISION_TABLET_WORKER_CSP, /connect-src 'self'/);
  assert.doesNotMatch(VISION_TABLET_WORKER_CSP, /https?:|\*/);
  const check = await verifyVisionTabletAssets(dir);
  assert.equal(check.ok, false);
  assert.ok(check.mismatched.includes('vision_bundle.mjs'));
  assert.ok(VISION_TABLET_FILES.every((file) => !file.served.includes('..')));
  assert.match(VISION_TABLET_MODEL.url, /\/float16\/1\//, 'modelo en ruta versionada, no «latest»');
  rmSync(dir, { recursive: true, force: true });
});

test('aprovisionador: --check sin activos falla con mensaje claro; un paquete alterado nunca se instala', () => {
  const dir = mkdtempSync(join(tmpdir(), 'janus-vision-provision-'));
  const env = { ...process.env, JANUS_ENV_FILE: join(dir, 'no-env'), JANUS_VISION_ASSETS_DIR: join(dir, 'assets') };
  const script = ['--import', 'tsx', 'scripts/tablet/provision-vision.ts'];
  const check = spawnSync(process.execPath, [...script, '--check'], { env, encoding: 'utf8', timeout: 20_000 });
  assert.equal(check.status, 1);
  assert.match(check.stderr, /NO PREPARADO/);
  writeFileSync(join(dir, 'fake.tgz'), randomBytes(64));
  writeFileSync(join(dir, 'fake.task'), randomBytes(64));
  const bad = spawnSync(process.execPath, [...script, '--package-file', join(dir, 'fake.tgz'), '--model-file', join(dir, 'fake.task')], { env, encoding: 'utf8', timeout: 20_000 });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /no coincide con la integridad fijada/);
  const after = spawnSync(process.execPath, [...script, '--check'], { env, encoding: 'utf8', timeout: 20_000 });
  assert.equal(after.status, 1, 'nada instalado tras el rechazo');
  rmSync(dir, { recursive: true, force: true });
});

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((done, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', () => done()); });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  await new Promise((done) => server.close(done));
  return address.port;
}

test('Core real: worker con CSP propia, motor LEGO en ruta exacta y activos ausentes → 404', async (t) => {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const assets = mkdtempSync(join(tmpdir(), 'janus-vision-runtime-'));
  const child = spawn(process.execPath, ['--import', 'tsx', 'apps/runtime/server.ts'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port), JANUS_DB: ':memory:', JANUS_VISION_ASSETS_DIR: assets, JANUS_CREDENTIAL_VAULT_KEY: randomBytes(32).toString('base64'), JANUS_CREDENTIAL_VAULT_PATH: '', JANUS_MODEL_BASE_URL: '', JANUS_MODEL_NAME: '', GITHUB_TOKEN: '', NETLIFY_AUTH_TOKEN: '', GOOGLE_ACCESS_TOKEN: '' },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  t.after(() => { child.kill('SIGKILL'); rmSync(assets, { recursive: true, force: true }); });
  const deadline = Date.now() + 15_000;
  for (;;) {
    try { if ((await fetch(`${base}/health`)).ok) break; } catch { /* arrancando */ }
    if (Date.now() > deadline) throw new Error('el servidor no arrancó');
    await new Promise((done) => setTimeout(done, 100));
  }
  const worker = await fetch(`${base}/vision-tablet-worker.js`);
  assert.equal(worker.status, 200);
  assert.equal(worker.headers.get('content-security-policy'), VISION_TABLET_WORKER_CSP);
  assert.match(worker.headers.get('content-type') || '', /javascript/);
  const engine = await fetch(`${base}/vision-gesture.js`);
  assert.equal(engine.status, 200);
  assert.equal(await engine.text(), readFileSync('packages/modules/vision-gesture/src/index.js', 'utf8'), 'el mismo motor, sin copia');
  assert.equal((await fetch(`${base}/vision-assets/gesture_recognizer.task`, { method: 'HEAD' })).status, 404);
  writeFileSync(join(assets, 'gesture_recognizer.task'), 'modelo');
  const model = await fetch(`${base}/vision-assets/gesture_recognizer.task`, { method: 'HEAD' });
  assert.equal(model.status, 200);
  assert.equal(model.headers.get('cache-control'), 'no-store');
  assert.equal((await fetch(`${base}/vision-assets/..%2Fjanus.db`)).status, 404);
  assert.equal((await fetch(`${base}/vision-assets/gesture_recognizer.task`, { method: 'POST' })).status, 405);
  const sw = readFileSync('apps/pwa/sw.js', 'utf8');
  for (const path of ['/vision-tablet.js', '/vision-tablet-worker.js', '/vision-gesture.js']) assert.ok(sw.includes(`'${path}'`), path);
  assert.doesNotMatch(sw, /vision-assets/, 'el modelo no se duplica en la caché del service worker');
});

test('capa de acceso: el control vive en el menú existente, se activa solo al tocar y nunca en Kendra', () => {
  const access = readFileSync('apps/pwa/dashboard-access.js', 'utf8');
  assert.match(access, /data-vision-toggle/);
  assert.match(access, /await import\('\.\/vision-tablet\.js'\)/, 'carga diferida: nada se abre al cargar la página');
  const kendra = readFileSync('apps/pwa/kendra.js', 'utf8');
  assert.doesNotMatch(kendra, /vision-tablet/);
  const host = readFileSync('apps/pwa/vision-tablet.js', 'utf8');
  assert.doesNotMatch(host, /fetch\([^)]*https?:/, 'el host no contacta servicios externos');
  assert.doesNotMatch(host, /localStorage|indexedDB|toDataURL|toBlob/, 'no guarda imágenes ni datos');
});

test('primera vez sin Termux: la app pide al Core que prepare los gestos y exige la sesión del Founder', async () => {
  const host = await loadHost();
  const calls: Array<{ url: string; method?: string }> = [];
  const reply = (status: number) => async (url: string, init: { method?: string }) => { calls.push({ url, method: init.method }); return { status, ok: status === 200 }; };
  assert.equal(await host.prepareVisionAssets({}, reply(200)), 'signin');
  assert.equal(calls.length, 0, 'sin sesión no se pide nada');
  const headers = { authorization: 'Bearer prueba' };
  assert.equal(await host.prepareVisionAssets(headers, reply(200)), 'ready');
  assert.deepEqual(calls, [{ url: '/api/vision/prepare', method: 'POST' }]);
  assert.equal(await host.prepareVisionAssets(headers, reply(401)), 'signin');
  assert.equal(await host.prepareVisionAssets(headers, reply(502)), 'missing');
});

// ── Manos reales ─────────────────────────────────────────────────────────────────────────────────────────────────
type Shape = 'palma' | 'indice' | 'pinza' | 'puno';
const REAL = JSON.parse(readFileSync(resolve('tests/fixtures/vision-real-hands.json'), 'utf8')) as Record<Shape, Array<[number, number]>>;
const LABEL: Record<Shape, string> = { palma: 'Open_Palm', indice: 'Pointing_Up', pinza: 'None', puno: 'Closed_Fist' };
/** La mano de la foto, con el nudillo del índice en (x, y) de la cámara; `towards` la acerca a otra postura. */
function realHand(shape: Shape, x: number, y: number, towards?: Shape, amount = 0) {
  const at = (name: Shape) => REAL[name].map(([px, py]) => ({ x: px - REAL[name][5]![0] + x, y: py - REAL[name][5]![1] + y }));
  const from = at(shape), to = at(towards ?? shape);
  return { gesture: amount ? 'None' : LABEL[shape], landmarks: from.map((p, i) => ({ x: p.x + (to[i]!.x - p.x) * amount, y: p.y + (to[i]!.y - p.y) * amount })) };
}
/** Dónde poner el nudillo en la cámara para señalar un punto de la pantalla (0–1). */
const aim = (sx: number, sy: number): [number, number] => [1 - (0.2 + 0.6 * sx), 0.28 + 0.46 * sy];

async function realSession() {
  const host = await loadHost();
  const { createVisionController } = await import(pathToFileURL(resolve('packages/modules/vision-gesture/src/index.js')).href);
  const clicks: Array<[number, number]> = [];
  let at: [number, number] = [0, 0];
  const page = { click: () => clicks.push(at), closest: () => page };
  const dom = fakeDom(page);
  dom.doc.elementFromPoint = ((left: number, top: number) => { at = [left, top]; return page; }) as never;
  const applier = host.createIntentApplier({ doc: dom.doc, win: dom.win, cursor: dom.cursor, status: dom.status });
  const controller = createVisionController({ pinchHoldMs: 240, staleMs: 1500, scrollMs: 70, scrollHold: true });
  const tracker = host.createHandTracker();
  let now = 1000;
  const feed = (hands: unknown[], times = 1, ms = 80) => { for (let i = 0; i < times; i += 1) { now += ms; for (const intent of controller.step(tracker.frame(hands, now), now)) applier.apply(intent); } };
  const arm = () => { feed([realHand('palma', 0.5, 0.5)], 8); assert.equal(applier.state().armed, true); };
  const pinchAt = (x: number, y: number) => {
    feed([realHand('indice', x, y)], 14);
    for (const amount of [0.2, 0.4, 0.6, 0.8]) feed([realHand('indice', x, y, 'pinza', amount)]); // la mano se cierra poco a poco
    feed([realHand('pinza', x, y)], 5);
    for (const amount of [0.8, 0.5, 0.2]) feed([realHand('indice', x, y, 'pinza', amount)]);
    feed([realHand('indice', x, y)]);
  };
  return { applier, dom, clicks, feed, arm, pinchAt };
}

test('mano real: la pinza toca donde se apunta, en el centro y en las cuatro esquinas', async () => {
  for (const [sx, sy] of [[0.5, 0.5], [0.04, 0.05], [0.96, 0.05], [0.04, 0.95], [0.96, 0.95]] as const) {
    const s = await realSession();
    s.arm(); s.pinchAt(...aim(sx, sy));
    assert.equal(s.clicks.length, 1, `un toque en ${sx},${sy}`);
    assert.ok(Math.hypot(s.clicks[0]![0] - sx * 1000, s.clicks[0]![1] - sy * 800) < 22, `cae a menos de medio botón: ${s.clicks[0]} para ${sx * 1000},${sy * 800}`);
  }
});

test('mano real: perder un instante la mano, una segunda mano o una pausa del equipo no apagan el control; el puño sí', async () => {
  const s = await realSession();
  s.arm(); s.feed([realHand('indice', 0.5, 0.5)], 4);
  s.feed([], 8); assert.equal(s.applier.state().armed, true, '640 ms sin verla');
  s.feed([realHand('indice', 0.5, 0.5)], 2, 1200); assert.equal(s.applier.state().armed, true, 'página ocupada 1,2 s');
  s.feed([realHand('puno', 0.9, 0.7), realHand('indice', 0.5, 0.5)], 3); assert.equal(s.applier.state().armed, true, 'la otra mano, en reposo, no manda');
  s.feed([realHand('puno', 0.5, 0.5)], 1); assert.equal(s.applier.state().armed, false, 'puño = pausa');
  const gone = await realSession();
  gone.arm(); gone.feed([], 25); assert.equal(gone.applier.state().armed, false, 'sin mano, se apaga solo');
  assert.equal(s.clicks.length + gone.clicks.length, 0, 'nada se pulsa solo');
});

test('mano real: la palma apartada desplaza seguido y volver al centro lo detiene sin deshacer lo avanzado', async () => {
  const s = await realSession();
  s.arm(); assert.equal(s.dom.scrolled.length, 0);
  s.feed([realHand('palma', 0.5, 0.62)], 12);
  const down = s.dom.scrolled.length;
  assert.ok(down >= 8 && s.dom.scrolled.every((n) => n > 0));
  s.feed([realHand('palma', 0.5, 0.5)], 12);
  assert.ok(s.dom.scrolled.length - down <= 3 && s.dom.scrolled.every((n) => n > 0), 'se para; no vuelve atrás');
  s.feed([realHand('palma', 0.5, 0.38)], 8);
  assert.ok(s.dom.scrolled.at(-1)! < 0);
  assert.equal(s.clicks.length, 0);
});
