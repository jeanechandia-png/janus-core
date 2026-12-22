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
  const file = VISION_TABLET_FILES.find((candidate) => candidate.served === served);
  if (!file) return null;
  const path = join(assetsDir, ...file.served.split('/'));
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
export async function verifyVisionTabletAssets(assetsDir: string): Promise<{ ok: boolean; missing: string[]; mismatched: string[] }> {
  const missing: string[] = [];
  const mismatched: string[] = [];
  for (const file of VISION_TABLET_REQUIRED) {
    const path = join(assetsDir, ...file.served.split('/'));
    if (!existsSync(path)) { missing.push(file.served); continue; }
    if ((await sha256File(path)) !== file.sha256) mismatched.push(file.served);
  }
  return { ok: missing.length === 0 && mismatched.length === 0, missing, mismatched };
}
