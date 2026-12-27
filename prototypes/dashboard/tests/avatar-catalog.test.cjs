'use strict';
/** Una sola figura de Janus: la cabeza dorada. Las criaturas son de Kendra y no entran en la dashboard del Founder. Sin red ni navegador. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const BASE = path.join(__dirname, '..'), read = (p) => fs.readFileSync(path.join(BASE, p), 'utf8');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const run = (rel, window) => { const c = vm.createContext({ window, console }); vm.runInContext(read(rel), c, { filename: rel }); return c.window; };

test('el catálogo solo tiene las cuatro criaturas de Kendra', () => {
  const catalog = run('lego/janus-avatar-catalog/janus-avatar-catalog.js', {}).JanusAvatarCatalog;
  assert.equal(catalog.ids.join(','), 'lumi,bombo,musgo,nimbo'); assert.equal(catalog.riggableIds.join(','), 'lumi,bombo,musgo,nimbo');
  for (const id of ['nexo-masculino', 'nexo-femenino', 'robot', 'cabeza', 'cara']) assert.equal(catalog.get(id), null, id);
  assert.equal(catalog.casting('lumi').authority, 'none');
});
test('los robots retirados no existen en la biblioteca, el código ni la aplicación', () => {
  for (const gone of ['lego/janus-nexo-3d', 'lego/janus-3d']) assert.equal(fs.existsSync(path.join(BASE, gone)), false, gone);
  const files = [...walk(path.join(BASE, 'src')), ...walk(path.join(BASE, 'lego')), ...walk(path.join(BASE, '../../apps'))].filter((f) => /\.(js|cjs|ts|css|html)$/.test(f) && !/node_modules/.test(f));
  assert.ok(files.length > 60);
  for (const f of files) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /nexo-masculino|nexo-femenino|JanusNexo3D|\bJanus3D\b|robotSvg/, path.relative(BASE, f));
});
test('la dashboard del Founder se ensambla sin criaturas ni su juego', () => {
  const build = read('build.cjs'), kid = /const DE_KENDRA = new Set\(\[([^\]]+)\]\)/.exec(build)[1];
  for (const f of ['src/companero.js', 'janus-creatures-3d.js', 'janus-stage-3d.js', 'janus-creature-slot.js', 'janus-avatar-catalog.js', 'companion.js', 'three-r160.min.js']) assert.ok(kid.includes(f), f);
  assert.match(build, /KENDRA \? files\.filter\(\(f\) => !SIN_KENDRA\.has\(f\)\) : files\.filter\(\(f\) => !DE_KENDRA\.has\(f\)\)/);
  const suyo = /const SIN_KENDRA = new Set\(\[([^\]]+)\]\)/.exec(build)[1]; // y la app de Kendra, sin las piezas de la pantalla del Founder
  for (const f of ['janus-pantalla.js', 'paginas.js', 'toque.js', 'cabeza-viva.js']) assert.ok(suyo.includes(f), f);
});
test('la cabeza da la vuelta entera y cada emoción es distinta; solo la explosión enciende los ojos', () => {
  const frames = fs.readdirSync(path.join(BASE, 'lego/janus-activity/assets/giro')).filter((f) => f.endsWith('.webp')).map((f) => +f.slice(1, 4)).sort((a, b) => a - b);
  assert.deepEqual(frames, [...Array.from({ length: 31 }, (_, i) => i), ...Array.from({ length: 50 }, (_, i) => 33 + i * 3)]); // el otro medio giro es el espejo
  const { head } = run('lego/janus-activity/janus-activity.js', {}).JanusActivity, seen = new Set();
  const h = (mood) => ({ mood, until: 1e9, mouth: 0, heard: -1e9, blink: 0, look: { x: 0, y: 0 } });
  for (const mood of head.MOODS) { const f = head.cara('listo', 1000, h(mood)); seen.add(JSON.stringify([f.l, f.r, f.m])); assert.equal(f.furia, mood === 'explosion' ? 1 : 0, mood); }
  assert.equal(seen.size, head.MOODS.length); assert.ok(head.MOODS.length >= 14);
  assert.match(read('src/avatar.js'), /\['explosion', 'Explosión de energía'\]/);
});
