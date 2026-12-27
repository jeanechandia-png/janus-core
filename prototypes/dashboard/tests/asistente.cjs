'use strict';
// Un asistente personalizado sale solo de su configuración y no lleva nada del titular de Janus. Uso: node tests/asistente.cjs
const { execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), D = path.join(__dirname, '..');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); let mal = 0; const ok = (c, m) => { if (!c) mal++; console.log((c ? '  ✓ ' : '  ✗ ') + m); };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asi-')), out = path.join(tmp, 'a.html'), cfg = path.join(D, 'lego/janus-asistente/ejemplo.json'), C = JSON.parse(fs.readFileSync(cfg, 'utf8'));
execFileSync(process.execPath, [path.join(D, 'build.cjs'), '--asistente', cfg, '--out', out]);
const html = fs.readFileSync(out, 'utf8').replace(/base64,[A-Za-z0-9+/=]+/g, '');
for (const w of ['Jean', 'InfinitySeed', 'echandia', 'Patrón', 'RutaGo', '3 Kings', 'RA Legal', 'Tribuna', 'JP CLIPRZ', '/kendra', 'App de Kendra']) ok(!html.includes(w), 'no lleva «' + w + '»');
const malo = path.join(tmp, 'm.json'); fs.writeFileSync(malo, JSON.stringify({ ...C, empresa: 'x', clave: 'sk_' + 'a1b2c3d4e5f6' })); let paro = false; try { execFileSync(process.execPath, [path.join(D, 'build.cjs'), '--asistente', malo, '--out', out + 'x'], { stdio: 'pipe' }); } catch (e) { paro = /ASISTENTE_CONFIG/.test(String(e.stderr)); } ok(paro, 'una clave en la configuración detiene la compilación');
(async () => {
  const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  await Promise.all([[1280, 740], [390, 760]].map(async ([w, h]) => {
    const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: true, isMobile: w < 500 }), errs = []; p.on('pageerror', (e) => errs.push(String(e))); await p.route(/^https?:/, (r) => r.abort()); await p.goto('file://' + out); await p.locator('.jh-shell').waitFor(); await p.waitForTimeout(800); const t = w + '×' + h + ': ';
    ok((await p.title()).startsWith(C.asistente) && !/Janus|Jean/i.test(await p.evaluate(() => document.body.innerText)), t + 'se presenta con su nombre');
    ok(await p.locator('.jh-wordmark').first().evaluate((e) => e.getBoundingClientRect().width > 40), t + 'lleva su rótulo en oro');
    ok(await p.locator('[data-go="familia"],[data-go="redes"],a[href="/familiar"]').evaluateAll((l) => l.every((e) => !e.getClientRects().length)), t + 'solo enseña las pestañas contratadas');
    if (w > 500) ok(await p.evaluate(() => { const r = [...document.querySelectorAll('.jh-nav>*')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect()); return Math.abs((r[0].left + r.at(-1).right) / 2 - innerWidth / 2) < 4; }), t + 'la fila de botones queda centrada');
    for (const id of C.pestanas) { await p.evaluate((i) => { location.hash = '#' + i; }, id); await p.waitForTimeout(200); if (!(await p.locator('#view .vh').isVisible()) || /Janus|Jean|Kendra/i.test(await p.locator('#view').innerText())) ok(false, t + id + ' abre y no nombra al titular'); }
    ok(!errs.length, t + 'todas las pestañas abren sin errores ' + errs.slice(0, 2).join(' | ')); await p.close();
  }));
  await b.close(); fs.rmSync(tmp, { recursive: true, force: true }); console.log(mal ? mal + ' fallo(s)' : 'TODO BIEN'); process.exit(mal ? 1 : 0);
})();
