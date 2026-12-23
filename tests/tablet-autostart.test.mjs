import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ensureAutostart } from '../scripts/tablet/autostart.mjs';

const PREFIX = '/data/data/com.termux/files/usr';
test('abrir Termux arranca Janus: un solo bloque, sin tocar lo demás', (t) => {
  const HOME = mkdtempSync(join(tmpdir(), 'janus-auto-')); t.after(() => rmSync(HOME, { recursive: true, force: true }));
  const rc = join(HOME, '.bashrc');
  writeFileSync(rc, 'alias hola="echo hola"');
  assert.equal(ensureAutostart({ HOME, PREFIX: '/usr' }), false, 'fuera de Termux no se toca nada');
  assert.equal(ensureAutostart({ HOME, PREFIX, JANUS_AUTOSTART: 'off' }), false);
  assert.equal(readFileSync(rc, 'utf8'), 'alias hola="echo hola"');
  assert.equal(ensureAutostart({ HOME, PREFIX }), true);
  assert.equal(ensureAutostart({ HOME, PREFIX }), false, 'no se repite');
  const text = readFileSync(rc, 'utf8');
  assert.ok(text.startsWith('alias hola="echo hola"\n'));
  assert.equal(text.match(/>>> JANUS/g).length, 1);
  const open = () => spawnSync('sh', [rc], { encoding: 'utf8', env: { ...process.env, HOME } });
  assert.equal(open().stdout, '', 'sin instalación no dice nada');
  mkdirSync(join(HOME, '.termux', 'boot'), { recursive: true });
  writeFileSync(join(HOME, '.termux', 'boot', 'janus-start.sh'), 'touch "$HOME/arrancado"\n');
  assert.match(open().stdout, /JANUS en marcha/);
  assert.ok(existsSync(join(HOME, 'arrancado')));
});
