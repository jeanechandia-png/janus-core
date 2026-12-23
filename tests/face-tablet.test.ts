import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { DEVICE_FACE_MODEL, DEVICE_FACE_POLICY, deviceFaceSamples } from '../packages/adapters/src/face-recognition-adapter.js';
import { FACE_TABLET_FILES, VISION_TABLET_FILES, VISION_TABLET_WORKER_CSP, faceTabletAssetsDir, resolveVisionTabletAsset, verifyVisionTabletAssets } from '../packages/adapters/src/vision-tablet-assets.js';
import { EncryptedVault, FaceIdentifier, MemoryVaultStorage, cosine } from '../packages/modules/face-id/src/index.js';

/** Caras de mentira: `toward` mezcla dos direcciones para elegir el parecido. */
const axis = (n: number) => Array.from({ length: 128 }, (_, i) => (i === n ? 1.46 : 0));
const mix = (a: number[], b: number[], share: number) => a.map((x, i) => x * Math.sqrt(1 - share * share) + b[i]! * share);
const ME = axis(0), take = (share: number, side: number) => ({ faces: 1, quality: 0.9, vector: mix(ME, axis(side), share) });
const ENROLL = [take(0.1, 1), take(0.1, 2), take(0.1, 3), take(0.1, 4), take(0.1, 5), take(0, 6)], AGAIN = [take(0.2, 7), take(0.2, 8), take(0.2, 9)];
// Parecido 0,92: el que llegan a tener dos personas distintas con este modelo.
const LOOKALIKE = [0, 1, 2].map(() => ({ faces: 1, quality: 0.9, vector: mix(ME, axis(20), Math.sqrt(1 - 0.92 * 0.92)) }));

test('módulo: alta y reconocimiento con números del propio aparato, con el umbral de su modelo', async () => {
  const id = new FaceIdentifier({ vault: new EncryptedVault(new MemoryVaultStorage(), randomBytes(32)), modelPolicies: { [DEVICE_FACE_MODEL]: DEVICE_FACE_POLICY } });
  assert.equal(id.readsPhotos, false);
  await assert.rejects(id.enrollEmbeddings('founder', deviceFaceSamples(ENROLL)), /No active consent/, 'sin permiso expreso no hay alta');
  const me = { id: 'founder', displayName: 'Jean' };
  await id.grantConsent({ subject: { ...me, role: 'primary_owner' }, grantedBy: { ...me, relation: 'self' }, purposes: ['personalization'], statement: 'Acepto que se reconozca mi cara en casa.' });
  await assert.rejects(id.enrollEmbeddings('founder', deviceFaceSamples(ENROLL.slice(0, 3))), /At least 5/);
  await assert.rejects(id.enrollEmbeddings('founder', deviceFaceSamples([...ENROLL, ...LOOKALIKE])), /not consistent/, 'dos personas mezcladas no hacen un alta');
  await assert.rejects(id.enrollEmbeddings('founder', deviceFaceSamples([...ENROLL.slice(0, 5), { faces: 1, quality: 0.3, vector: ME }])), /low quality/);
  await id.enrollEmbeddings('founder', deviceFaceSamples(ENROLL)); await assert.rejects(id.identify(new Uint8Array(64).fill(1, 3).map((x, i) => [0xff, 0xd8, 0xff][i] ?? x)), /No photo model/);
  const seen = await id.identifyEmbeddings(deviceFaceSamples(AGAIN)); assert.deepEqual([seen.decision, seen.subjectId, seen.authorizes], ['match', 'founder', false]);
  assert.ok(cosine(ME, LOOKALIKE[0]!.vector) > 0.915); assert.equal((await id.identifyEmbeddings(deviceFaceSamples(LOOKALIKE))).decision, 'unknown', 'alguien parecido no es él');
  assert.equal((await id.identifyEmbeddings(deviceFaceSamples([...AGAIN, { faces: 2 }]))).decision, 'multiple_faces', 'con otra persona delante no se nombra a nadie');
  assert.equal((await id.identifyEmbeddings(deviceFaceSamples([{ faces: 0 }]))).decision, 'no_face');
  await id.revokeConsent('founder'); assert.equal((await id.identifyEmbeddings(deviceFaceSamples(AGAIN))).decision, 'unknown');
});

test('las tomas del navegador se validan: solo números, y pocos', () => {
  for (const bad of [undefined, [], Array(11).fill(take(0, 1)), [{ faces: 1, vector: [1, 2] }], [{ faces: 1, vector: Array(128).fill(0) }], [{ faces: 1, vector: Array(128).fill('x') }], [{ faces: 1, vector: Array(128).fill(1e9) }], [{ faces: -1 }], ['foto']]) assert.throws(() => deviceFaceSamples(bad));
});

test('activos: huella en todos, carpeta propia y lista cerrada; los gestos ya instalados siguen siendo válidos', async (t) => {
  const dir = join(mkdtempSync(join(tmpdir(), 'janus-face-')), 'vision-assets'); t.after(() => rmSync(join(dir, '..'), { recursive: true, force: true }));
  assert.ok(FACE_TABLET_FILES.every((file) => /^[0-9a-f]{64}$/.test(file.sha256) && file.served.startsWith('face/')));
  assert.ok(!VISION_TABLET_FILES.some((file) => file.served.startsWith('face/')));
  assert.equal(resolveVisionTabletAsset(dir, '/vision-assets/face/LICENSE'), null);
  mkdirSync(join(faceTabletAssetsDir(dir), 'face'), { recursive: true }); writeFileSync(join(faceTabletAssetsDir(dir), 'face', 'LICENSE'), 'otra cosa');
  assert.match(resolveVisionTabletAsset(dir, '/vision-assets/face/LICENSE')!.path, /vision-assets-face/);
  assert.equal(resolveVisionTabletAsset(dir, '/vision-assets/face/../../janus.db'), null);
  const state = await verifyVisionTabletAssets(faceTabletAssetsDir(dir), FACE_TABLET_FILES); assert.equal(state.ok, false); assert.deepEqual(state.mismatched, ['face/LICENSE']);
});

test('Core: alta, reconocer y olvidar con la sesión del Founder; no autoriza, no guarda fotos y crea sola su llave', async (t) => {
  const probe = createServer(); await new Promise<void>((done) => probe.listen(0, '127.0.0.1', done)); const port = (probe.address() as { port: number }).port; await new Promise((done) => probe.close(done));
  const dir = mkdtempSync(join(tmpdir(), 'janus-face-core-')), base = `http://127.0.0.1:${port}`, vault = join(dir, 'face-vault.enc.json');
  const keys = generateKeyPairSync('ec', { namedCurve: 'prime256v1', publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  const child = spawn(process.execPath, ['--import', 'tsx', 'apps/runtime/server.ts'], { stdio: 'ignore', env: { ...process.env, PORT: String(port), JANUS_DB: join(dir, 'janus.db'), JANUS_VISION_ASSETS_DIR: join(dir, 'vision-assets'), JANUS_TIME_ZONE: 'Europe/Amsterdam', JANUS_FACE_ID_ENABLED: '', JANUS_FACE_VAULT_PATH: vault,
    JANUS_CREDENTIAL_VAULT_KEY: randomBytes(32).toString('base64'), JANUS_CREDENTIAL_VAULT_PATH: join(dir, 'credentials.json'), JANUS_FOUNDER_PUBLIC_KEY_PEM: keys.publicKey, JANUS_MODEL_BASE_URL: '', JANUS_MODEL_NAME: '', GITHUB_TOKEN: '', NETLIFY_AUTH_TOKEN: '', GOOGLE_ACCESS_TOKEN: '' } });
  t.after(() => { child.kill('SIGKILL'); rmSync(dir, { recursive: true, force: true }); });
  for (let i = 0; i < 150; i += 1) { if (await fetch(`${base}/health`).then((r) => r.ok, () => false)) break; await new Promise((done) => setTimeout(done, 100)); }
  const call = async (path: string, method: string, body?: unknown, headers: Record<string, string> = {}) => { const response = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: response.status, body: await response.json() as any }; };
  const { challenge } = (await call('/api/auth/challenge', 'POST', { principalId: 'founder' })).body;
  const { session } = (await call('/api/auth/verify', 'POST', { challengeId: challenge.id, principalId: 'founder', signature: sign('sha256', Buffer.from(challenge.signingPayload), keys.privateKey).toString('base64url') })).body;
  const auth = { authorization: `Bearer ${session.token}` }, me = '/api/identity/face/me';
  for (const method of ['GET', 'POST', 'DELETE']) assert.ok([401, 403].includes((await call(me, method, method === 'POST' ? { samples: AGAIN } : undefined)).status), `${method} exige sesión`);
  assert.deepEqual((await call(me, 'GET', undefined, auth)).body, { ok: true, enrolled: false, installed: false }); assert.equal(existsSync(vault), false, 'mirar no crea nada');
  assert.equal((await call(me, 'POST', { samples: AGAIN }, auth)).status, 409);
  assert.equal((await call(me, 'POST', { accept: true, samples: ENROLL.slice(0, 2) }, auth)).status, 422); assert.equal((await call(me, 'POST', { accept: true, samples: ['x'] }, auth)).status, 400);
  assert.equal((await call(me, 'POST', { accept: true, samples: ENROLL }, auth)).status, 200); assert.equal((await call(me, 'GET', undefined, auth)).body.enrolled, true);
  assert.deepEqual((await call(me, 'POST', { samples: AGAIN }, auth)).body, { ok: true, decision: 'match', isMe: true, authorizes: false });
  assert.equal((await call(me, 'POST', { samples: LOOKALIKE }, auth)).body.isMe, false);
  assert.doesNotMatch(readFileSync(vault, 'utf8'), /Jean|centroid/, 'la plantilla está cifrada');
  assert.equal((await call('/api/identity/face?sessionId=x', 'POST', undefined, auth)).status, 503, 'la ruta de fotos sigue apagada sin su servicio');
  assert.equal((await call(me, 'DELETE', undefined, auth)).body.enrolled, false); assert.equal((await call(me, 'POST', { samples: AGAIN }, auth)).body.isMe, false);
  const worker = await fetch(`${base}/face-tablet-worker.js`); assert.equal(worker.headers.get('content-security-policy'), VISION_TABLET_WORKER_CSP);
});

test('aplicación: se carga al usarla, nada de fotos guardadas ni de terceros, y no existe en Kendra', () => {
  const read = (name: string) => readFileSync(`apps/pwa/${name}`, 'utf8'), access = read('dashboard-access.js'), host = read('face-tablet.js') + read('face-tablet-worker.js');
  assert.equal(access.match(/await import\('\.\/face-tablet\.js'\)/g)!.length, 2); assert.doesNotMatch(access, /^import .*face-tablet/m);
  assert.doesNotMatch(host, /localStorage|indexedDB|toDataURL|toBlob|https?:/); assert.doesNotMatch(read('kendra.js'), /face-tablet/);
  assert.match(host, /state !== 'granted'/, 'al abrir la app nunca aparece una petición de cámara');
  for (const path of ['/face-tablet.js', '/face-tablet-worker.js']) assert.ok(read('sw.js').includes(`'${path}'`), path);
});
