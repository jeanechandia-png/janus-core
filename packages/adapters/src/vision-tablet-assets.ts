// JANUS · activos locales del host de gestos para la tablet (navegador).
// Fuente ÚNICA de versiones, URLs y huellas: la usan el Core (para servirlos) y
// scripts/tablet/provision-vision.ts (para descargarlos y verificarlos una vez).
// Los binarios NUNCA entran en Git: viven en la tablet (~/janus-data/vision-assets).
// Huellas calculadas el 14-12-2026 sobre las descargas oficiales (registry.npmjs.org y storage.googleapis.com).
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const VISION_TABLET_PACKAGE = Object.freeze({
  name: '@mediapipe/tasks-vision',
  version: '1.4.0',
  license: 'Apache-2.0',
  tarball: 'https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-1.4.0.tgz',
  integrity: 'sha512-XWynWyK9Zv9b7EjFt9gIRLe9GYUubpi0r7y8Tsr/4uoharaPxG1SpntU8l0XT47QenylzuvXnjQBzgnuAamc/g==',
});

// Ruta versionada («/1/»), no «latest»: el contenido no puede cambiar sin cambiar este archivo.
export const VISION_TABLET_MODEL = Object.freeze({
  url: 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task',
  sha256: '97952348cf6a6a4915c2ea1496b4b37ebabc50cbbf80571435643c455f2b0482',
  bytes: 8373440,
});

export interface VisionTabletFile {
  /** Nombre servido bajo /vision-assets/ (lista cerrada). */
  readonly served: string;
  /** Ruta dentro del paquete npm («package/...») o null para el modelo. */
  readonly packagePath: string | null;
  readonly sha256: string;
  readonly contentType: string;
}

export const VISION_TABLET_FILES: readonly VisionTabletFile[] = Object.freeze([
  { served: 'vision_bundle.mjs', packagePath: 'package/vision_bundle.mjs', sha256: '17897aaa970254b67480e15e574a07eefff881b837e64e686e0b09ccd1db80e6', contentType: 'text/javascript; charset=utf-8' },
  { served: 'wasm/vision_wasm_module_internal.js', packagePath: 'package/wasm/vision_wasm_module_internal.js', sha256: '046d9379701c7dfe637daa64abfa9a7202b5600ce1ea59a8fed86a57bb7a35e7', contentType: 'text/javascript; charset=utf-8' },
  { served: 'wasm/vision_wasm_module_internal.wasm', packagePath: 'package/wasm/vision_wasm_module_internal.wasm', sha256: '14066d89e6339d0a5957754adb33f95e2e8b68a1276183d77dc7125e360cf48f', contentType: 'application/wasm' },
  { served: 'LICENSE', packagePath: 'package/LICENSE', sha256: '', contentType: 'text/plain; charset=utf-8' },
  { served: 'NOTICE', packagePath: 'package/NOTICE', sha256: '', contentType: 'text/plain; charset=utf-8' },
  { served: 'gesture_recognizer.task', packagePath: null, sha256: VISION_TABLET_MODEL.sha256, contentType: 'application/octet-stream' },
].map((file) => Object.freeze(file)));

/** Archivos ejecutables o de modelo: deben coincidir byte a byte. LICENSE/NOTICE se conservan como documentación. */
export const VISION_TABLET_REQUIRED = VISION_TABLET_FILES.filter((file) => file.sha256 !== '');

export const VISION_TABLET_PREFIX = '/vision-assets/';

// Reconocer la cara del dueño: segundo juego de activos, en su propia carpeta, para no tocar una instalación de gestos ya válida.
// Huellas calculadas el 23-12-2026 sobre la descarga oficial de registry.npmjs.org. Código MIT; el proyecto original está archivado
// y la licencia de los pesos no la hemos podido confirmar aparte de la del paquete que los distribuye.
export const FACE_TABLET_PACKAGE = Object.freeze({
  name: '@vladmandic/face-api',
  version: '1.7.15',
  license: 'MIT',
  tarball: 'https://registry.npmjs.org/@vladmandic/face-api/-/face-api-1.7.15.tgz',
  integrity: 'sha512-WDMmK3CfNLo8jylWqMoQgf4nIst3M0fzx1dnac96wv/dvMTN4DxC/Pq1DGtduDk1lktCamQ3MIDXFnvrdHTXDw==',
});
const faceModel = (name: string, manifest: string, weights: string): VisionTabletFile[] => [
  { served: `face/${name}_model-weights_manifest.json`, packagePath: `package/model/${name}_model-weights_manifest.json`, sha256: manifest, contentType: 'application/json; charset=utf-8' },
  { served: `face/${name}_model.bin`, packagePath: `package/model/${name}_model.bin`, sha256: weights, contentType: 'application/octet-stream' },
];
export const FACE_TABLET_FILES: readonly VisionTabletFile[] = Object.freeze([
  { served: 'face/face-api.mjs', packagePath: 'package/dist/face-api.esm.js', sha256: '14f0e9813f6d9f14a9cdafb6543a74835ebb13085090e2942310a7a737f55d9a', contentType: 'text/javascript; charset=utf-8' },
  ...faceModel('tiny_face_detector', '5d1af4849ac48d5b985f4a9b16010c512353ddd6fcc63d50fd0bc9e9e64296e5', 'b7503ce7df31039b1c43316a9b865cab6a70dd748cc602d3fa28b551503c3871'),
  ...faceModel('face_landmark_68', 'ca4886639f86e99b39fed0c155f81b63317225773bd9616716e887b0153389c9', '4611ef65c87d836d03d684b30eec4d195d8b219fa1dd58fc58945831c6b9299b'),
  ...faceModel('face_recognition', 'cbaffa501b0b9275a12b63357a6843e7e30c054e1c9151e1a5f879b26e32986b', 'b413e420d6840b2775fba32008db6f3cddb07d485967fb42cfcf379c16a8c589'),
  { served: 'face/LICENSE', packagePath: 'package/LICENSE', sha256: '9a3442b79acaf4fbc7c2e07b7e2d8f84af9bb3871bf08a69d80304ab00640e9a', contentType: 'text/plain; charset=utf-8' },
].map((file) => Object.freeze(file)));
/** Carpeta hermana: preparar los gestos sustituye la suya entera y no debe llevarse esta por delante. */
export const faceTabletAssetsDir = (assetsDir: string): string => `${assetsDir}-face`;

/**
 * Política del worker: el reconocedor solo puede cargar código y datos del MISMO origen local.
 * Bloquea la telemetría que @mediapipe/tasks-vision envía a odml.pa.googleapis.com (sin opción de desactivarla en la API;
 * comprobado en Chromium el 14-12-2026: sin esta política sale la petición, con ella no).
 */
export const VISION_TABLET_WORKER_CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'";

export function visionTabletAssetsDir(env: NodeJS.ProcessEnv, dbPath: string): string {
  const explicit = env.JANUS_VISION_ASSETS_DIR?.trim();
  if (explicit) return explicit;
  return join(dbPath === '' || dbPath === ':memory:' ? join(process.cwd(), 'data') : dirname(dbPath), 'vision-assets');
}

/** Resuelve SOLO nombres de la lista cerrada; cualquier otro path → null (sin recorrer carpetas). */
export function resolveVisionTabletAsset(assetsDir: string, pathname: string): { path: string; contentType: string } | null {
  if (!pathname.startsWith(VISION_TABLET_PREFIX)) return null;
  const served = pathname.slice(VISION_TABLET_PREFIX.length);
  const face = FACE_TABLET_FILES.find((candidate) => candidate.served === served), file = face ?? VISION_TABLET_FILES.find((candidate) => candidate.served === served);
  if (!file) return null;
  const path = join(face ? faceTabletAssetsDir(assetsDir) : assetsDir, ...file.served.split('/'));
  if (!existsSync(path) || !statSync(path).isFile()) return null;
  return { path, contentType: file.contentType };
}

export function sha256File(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(path).on('data', (chunk) => hash.update(chunk)).on('error', reject).on('end', () => resolve(hash.digest('hex')));
  });
}

/** Comprueba la instalación local sin red. */
export async function verifyVisionTabletAssets(assetsDir: string, required: readonly VisionTabletFile[] = VISION_TABLET_REQUIRED): Promise<{ ok: boolean; missing: string[]; mismatched: string[] }> {
  const missing: string[] = [];
  const mismatched: string[] = [];
  for (const file of required) {
    const path = join(assetsDir, ...file.served.split('/'));
    if (!existsSync(path)) { missing.push(file.served); continue; }
    if ((await sha256File(path)) !== file.sha256) mismatched.push(file.served);
  }
  return { ok: missing.length === 0 && mismatched.length === 0, missing, mismatched };
}
