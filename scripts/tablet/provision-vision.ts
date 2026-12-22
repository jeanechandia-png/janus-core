// JANUS · prepara UNA vez en la tablet los activos del control por gestos (navegador).
//
//   npm run vision:tablet:provision            descarga y verifica (paquete npm fijado + modelo versionado)
//   npm run vision:tablet:provision -- --check solo comprueba lo instalado, sin red
//   ... -- --package-file X.tgz --model-file Y.task   sin red: usa archivos ya descargados (se verifican igual)
//
// Sin coste, sin claves, sin tocar SQLite ni ~/janus-secrets. Destino: JANUS_VISION_ASSETS_DIR o, por defecto,
// la carpeta de la memoria (dirname de JANUS_DB) + /vision-assets → en la tablet ~/janus-data/vision-assets.
// Nada se escribe si una huella no coincide; la instalación previa válida no se toca.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadEnvFile } from '../lib/env-file.mjs';
import {
  VISION_TABLET_FILES, VISION_TABLET_MODEL, VISION_TABLET_PACKAGE, sha256File,
  verifyVisionTabletAssets, visionTabletAssetsDir,
} from '../../packages/adapters/src/vision-tablet-assets.js';

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };

if (flag('--help')) {
  console.log('Uso: npm run vision:tablet:provision [-- --check] [--dir CARPETA] [--package-file tasks-vision.tgz --model-file gesture_recognizer.task]');
  process.exit(0);
}

const envFile = process.env.JANUS_ENV_FILE?.trim() || join(process.env.JANUS_SECRETS_DIR?.trim() || join(homedir(), 'janus-secrets'), 'janus.env');
if (existsSync(envFile)) loadEnvFile(envFile);
const dbPath = process.env.JANUS_DB?.trim() || join(process.env.JANUS_DATA_DIR?.trim() || join(homedir(), 'janus-data'), 'janus.db');
const target = option('--dir') || visionTabletAssetsDir(process.env, dbPath);

function fail(message: string): never {
  console.error(`[vision] ${message}`);
  process.exit(1);
}

async function download(url: string): Promise<Buffer> {
  const response = await fetch(url, { redirect: 'error' });
  if (!response.ok) throw new Error(`HTTP ${response.status} en ${new URL(url).host}`);
  return Buffer.from(await response.arrayBuffer());
}

async function main(): Promise<void> {
  const current = await verifyVisionTabletAssets(target);
  if (flag('--check')) {
    if (current.ok) { console.log(`[vision] LISTO: activos verificados en ${target}`); return; }
    fail(`NO PREPARADO en ${target}. Faltan: ${current.missing.join(', ') || '—'}; huella distinta: ${current.mismatched.join(', ') || '—'}`);
  }
  if (current.ok) { console.log(`[vision] Ya preparado y verificado en ${target}; no se descarga nada.`); return; }

  const work = mkdtempSync(join(tmpdir(), 'janus-vision-'));
  try {
    // 1) Paquete npm fijado: integridad sha512 publicada por el registro.
    const packageFile = option('--package-file');
    const tgz = packageFile ? readFileSync(packageFile) : await download(VISION_TABLET_PACKAGE.tarball);
    const integrity = 'sha512-' + createHash('sha512').update(tgz).digest('base64');
    if (integrity !== VISION_TABLET_PACKAGE.integrity) fail(`El paquete ${VISION_TABLET_PACKAGE.name}@${VISION_TABLET_PACKAGE.version} no coincide con la integridad fijada. No se instala.`);
    const tgzPath = join(work, 'package.tgz');
    writeFileSync(tgzPath, tgz);
    const wanted = VISION_TABLET_FILES.filter((file) => file.packagePath).map((file) => file.packagePath!);
    const untar = spawnSync('tar', ['-xzf', tgzPath, '-C', work, ...wanted], { encoding: 'utf8' });
    if (untar.status !== 0) fail(`No se pudo extraer el paquete con tar: ${(untar.stderr || untar.error?.message || '').trim()}`);

    // 2) Modelo versionado: SHA-256 y tamaño fijados.
    const modelFile = option('--model-file');
    const model = modelFile ? readFileSync(modelFile) : await download(VISION_TABLET_MODEL.url);
    if (model.length !== VISION_TABLET_MODEL.bytes || createHash('sha256').update(model).digest('hex') !== VISION_TABLET_MODEL.sha256) {
      fail('El modelo de gestos no coincide con la huella fijada. No se instala.');
    }

    // 3) Ensamblar en una carpeta temporal hermana, verificar cada archivo y sustituir de una vez.
    const staging = `${target}.staging-${process.pid}`;
    rmSync(staging, { recursive: true, force: true });
    for (const file of VISION_TABLET_FILES) {
      const destination = join(staging, ...file.served.split('/'));
      mkdirSync(dirname(destination), { recursive: true });
      if (file.packagePath) copyFileSync(join(work, ...file.packagePath.split('/')), destination);
      else writeFileSync(destination, model);
      if (file.sha256 && (await sha256File(destination)) !== file.sha256) {
        rmSync(staging, { recursive: true, force: true });
        fail(`Huella distinta en ${file.served}. No se instala.`);
      }
    }
    writeFileSync(join(staging, 'provenance.json'), JSON.stringify({
      package: { name: VISION_TABLET_PACKAGE.name, version: VISION_TABLET_PACKAGE.version, license: VISION_TABLET_PACKAGE.license, integrity: VISION_TABLET_PACKAGE.integrity },
      model: { url: VISION_TABLET_MODEL.url, sha256: VISION_TABLET_MODEL.sha256 },
      preparedAt: new Date().toISOString(),
    }, null, 2) + '\n');
    mkdirSync(dirname(target), { recursive: true });
    const previous = `${target}.previous-${process.pid}`;
    if (existsSync(target)) renameSync(target, previous);
    renameSync(staging, target);
    rmSync(previous, { recursive: true, force: true });
    const final = await verifyVisionTabletAssets(target);
    if (!final.ok) fail('La verificación final falló.');
    console.log(`[vision] LISTO: ${VISION_TABLET_PACKAGE.name}@${VISION_TABLET_PACKAGE.version} y modelo de gestos verificados en ${target}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
