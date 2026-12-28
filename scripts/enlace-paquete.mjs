#!/usr/bin/env node
// Prepara el paquete del relevo (dirección propia de Janus) para un hosting con Node.js. Junta las piezas de siempre; no hay copias en el repositorio.
//   node scripts/enlace-paquete.mjs [carpeta de salida]
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function buildRelevo(out) {
  const root = fileURLToPath(new URL('..', import.meta.url)), piece = join(root, 'packages/modules/janus-enlace'), pwa = join(root, 'apps/pwa');
  rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, 'publico'), { recursive: true });
  for (const file of ['server.js', 'relevo.mjs', 'puerta.mjs']) cpSync(join(piece, 'relevo', file), join(out, file));
  // trama.js es un módulo ES; server.js no. Se renombra al empaquetar para que cada uno se cargue como lo que es.
  cpSync(join(piece, 'src/trama.js'), join(out, 'trama.mjs'));
  writeFileSync(join(out, 'relevo.mjs'), readFileSync(join(out, 'relevo.mjs'), 'utf8').replace("'./trama.js'", "'./trama.mjs'"));
  for (const file of ['manifest.webmanifest', 'founder-session.js', 'founder-face.js']) cpSync(join(pwa, file), join(out, 'publico', file));
  for (const size of [180, 192, 512]) cpSync(join(pwa, 'icons', `janus-icon-${size}.png`), join(out, 'publico', `janus-icon-${size}.png`));
  cpSync(join(piece, 'relevo/puerta.js'), join(out, 'publico/puerta.js'));
  const { version } = JSON.parse(readFileSync(join(piece, 'module.json'), 'utf8')), ws = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).dependencies.ws;
  writeFileSync(join(out, 'package.json'), `${JSON.stringify({ name: 'janus-enlace', version, private: true, type: 'commonjs', main: 'server.js', scripts: { start: 'node server.js' }, engines: { node: '>=20' }, dependencies: { ws } }, null, 2)}\n`);
  return out;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(buildRelevo(resolve(process.argv[2] ?? 'dist-enlace')));
