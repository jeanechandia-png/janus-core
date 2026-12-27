'use strict';
// JANUS como app: el icono es siempre el logo aprobado, byte a byte (orden de Jean, 27-12-2026).
const { test } = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const D = path.join(__dirname, '..'), { perfil, ICONO } = require('../lego/janus-app/perfil.cjs'), icono = (n) => fs.readFileSync(path.join(D, '../../apps/pwa/icons/janus-icon-' + n + '.png'));
test('iPhone: un solo icono, con el logo aprobado y la dirección pedida', () => {
  const p = perfil({ url: 'https://pagina.example/a?x=1&y=2' });
  assert.ok(Buffer.from(p.match(/<data>([^<]+)<\/data>/)[1], 'base64').equals(icono(180))); assert.strictEqual(ICONO.endsWith('janus-icon-180.png'), true);
  assert.deepStrictEqual(p.match(/com\.apple\.[\w.]+/g), ['com.apple.webClip.managed']); assert.match(p, /<string>https:\/\/pagina\.example\/a\?x=1&amp;y=2<\/string>/); assert.match(p, /<key>Label<\/key><string>JANUS<\/string>/); assert.match(p, /<key>IsRemovable<\/key><true\/>/); assert.match(p, /<key>PayloadRemovalDisallowed<\/key><false\/>/);
  const ids = p.match(/[0-9A-F]{8}(-[0-9A-F]{4}){3}-[0-9A-F]{12}/g); assert.strictEqual(new Set(ids).size, 2); assert.strictEqual(p, perfil({ url: 'https://pagina.example/a?x=1&y=2' }));
  assert.throws(() => perfil({ url: 'http://pagina.example/' }));
});
test('App instalable: los tres iconos son el logo aprobado', () => {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'janus-app-')), h = path.join(t, 'a.html'); fs.writeFileSync(h, '<title>Janus · Obsidiana</title><body></body>');
  execFileSync(process.execPath, [path.join(D, 'tools/pwa.cjs'), h, path.join(t, 'o')]); for (const n of [180, 192, 512]) assert.ok(fs.readFileSync(path.join(t, 'o', 'icon-' + n + '.png')).equals(icono(n)), String(n));
});
