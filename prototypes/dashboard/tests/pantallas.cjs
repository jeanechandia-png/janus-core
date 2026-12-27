'use strict';
// Filtro de medidas: todas las pestañas en teléfono, tablet y computadora, vertical y horizontal.
// Nada se sale por los lados, ninguna pestaña del menú se corta, y tocar una tarjeta la abre en grande.
// Uso: node tests/pantallas.cjs [a|b] [ancho x alto ...]
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const path = require('path');
const skin = process.argv[2] === 'a' ? 'A-Obsidiana' : 'B-Platino';
const sizes = process.argv.length > 3 ? process.argv.slice(3) : ['390x844', '844x390', '834x1194', '1194x834', '1340x620', '1920x1080'];
const F = 'file://' + path.join(__dirname, '../dist/Janus-' + skin + '-interactivo.html');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('  ✗ ' + m); } };
(async () => {
  const br = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--no-sandbox'] });
  await Promise.all(sizes.map(async (size) => {
    const [width, height] = size.split('x').map(Number);
    const p = await br.newPage({ viewport: { width, height }, hasTouch: true }); p.setDefaultTimeout(20000);
    await p.route('**/api.open-meteo.com/**', (r) => r.abort());
    const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
    await p.goto(F + '#clima'); await p.waitForSelector('#view .vb');
    const routes = await p.evaluate(() => [...new Set([...document.querySelectorAll('#view .vh .tb2[data-go]')].map((t) => t.dataset.go))].filter((r) => r !== 'inicio'));
    ok(routes.length > 15, size + ': faltan pestañas (' + routes.length + ')');
    for (const r of routes) {
      await p.evaluate((h) => { location.hash = '#' + h; }, r); await p.waitForTimeout(250);
      if (await p.locator('#view .chx').count()) { ok(await p.evaluate(() => { const b = document.querySelector('#view .chx').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth + 1 && Math.abs(b.height - innerHeight) < 2 && !document.querySelector('#view .chx').querySelector('.chx-c')?.matches('[hidden]'); }), size + ': el chat ocupa toda la pantalla'); continue; }
      const m = await p.evaluate(() => {
        const v = document.querySelector('#view .vb'), nav = document.querySelector('#view .vh .tabs').getBoundingClientRect();
        const out = [...v.querySelectorAll('.cd,.btn,.lb,.kpi')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > innerWidth + 1 || b.left < -1); }).map((e) => e.className).slice(0, 3);
        const cut = [...document.querySelectorAll('#view .vh .tb2:not(.tb-off)')].filter((e) => { const b = e.getBoundingClientRect(); return b.right > nav.right + 1.5 || b.left < nav.left - 1.5; }).map((e) => e.textContent);
        const over = [...v.querySelectorAll('.cd>.lb')].filter((l) => { const b = l.querySelector('.amp-b'); if (!b) return false; const k = b.getBoundingClientRect(), t = document.createRange(); const n = [...l.childNodes].find((x) => x.nodeType === 3 && x.data.trim()); if (!n) return false; t.selectNodeContents(n); return [...t.getClientRects()].some((q) => q.right > k.left + 1 && q.bottom > k.top && q.top < k.bottom); }).map((l) => l.textContent);
        return { side: v.scrollWidth - v.clientWidth, out, cut, over };
      });
      ok(m.side <= 1 && !m.out.length, size + ' ' + r + ': algo se sale por los lados ' + JSON.stringify(m));
      ok(!m.cut.length, size + ' ' + r + ': pestañas cortadas ' + m.cut);
      ok(!m.over.length, size + ' ' + r + ': el título pisa el botón ' + m.over);
    }
    await p.evaluate(() => { location.hash = '#contenido'; }); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('#view .vb .amp-b').click()); await p.waitForTimeout(400);
    const w = await p.evaluate(() => { const o = document.querySelector('.amp-open'); if (!o) return null; const b = o.getBoundingClientRect(); return { w: b.width / innerWidth, side: o.scrollWidth - o.clientWidth, in: b.left >= -1 && b.right <= innerWidth + 1 && b.top >= -1 && b.bottom <= innerHeight + 1 }; });
    ok(w && w.w > .8 && w.side <= 1 && w.in, size + ': la tarjeta abre en grande y completa ' + JSON.stringify(w));
    await p.goBack(); await p.waitForTimeout(300);
    ok(await p.evaluate(() => !document.querySelector('.amp-open') && location.hash === '#contenido'), size + ': Atrás cierra la tarjeta y deja la pestaña');
    ok(!errs.length, size + ': errores JS ' + errs.join(' | ')); await p.close();
  }));
  await br.close(); console.log(bad ? 'FALLAN ' + bad : 'PANTALLAS ' + skin + ': TODO OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
