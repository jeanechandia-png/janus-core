'use strict';
// Filtro de coherencia del teléfono (Jean, 27-12-2026): cada botón abre su pestaña, a pantalla completa y solo con su tema; «Más» cabe entero; la versión blanca es blanca y azul.
// Uso: PLAYWRIGHT_MODULE=… [SHOTS=carpeta] node tests/una-pestana.cjs   (necesita dist/Janus-en-Claude.html)
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), path = require('path'), fs = require('fs'), SHOTS = process.env.SHOTS || '';
const F = 'file://' + path.join(__dirname, '../dist/Janus-en-Claude.html'); let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ ') + m); };
const IGUAL = { hoy: 'mi dia', prioridad: 'prioridad' }, limpio = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').replace(/ \d+$/, '').trim();
(async () => {
  const br = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--no-sandbox'] }); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  await Promise.all([[390, 760, 'a'], [390, 760, 'b'], [360, 640, 'a'], [430, 860, 'b']].map(async ([w, h, piel]) => {
    const p = await br.newPage({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: SHOTS ? 2 : 1 }), t = (m) => '[' + w + '×' + h + ' ' + piel.toUpperCase() + '] ' + m, errs = []; p.setDefaultTimeout(9000); p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
    await p.route(/^https?:/, (r) => r.abort()); await p.goto(F); await p.locator('.jh-more summary').waitFor(); await p.waitForTimeout(700);
    await p.locator('.jh-more summary').tap(); await p.waitForTimeout(300); await p.locator('.pt-piel.pt-' + piel).tap(); await p.waitForTimeout(400);
    ok(await p.evaluate((x) => document.querySelector('#app').classList.contains(x) && !document.querySelector('.jh-more').open, piel), t('la opción elegida se aplica y se ve la portada'));
    await p.locator('.jh-more summary').tap(); await p.waitForTimeout(400);
    const mas = await p.evaluate(() => {
      const L = document.querySelector('.jh-more-list'), B = [...L.querySelectorAll('button,a')].filter((e) => e.offsetParent).map((e) => ({ t: e.innerText.trim(), r: e.getBoundingClientRect(), c: [...e.querySelectorAll('span')].some((s) => s.scrollWidth > s.clientWidth + 1) })), mal = [];
      B.forEach((a, i) => { if (a.r.bottom > innerHeight || a.r.right > innerWidth || a.r.left < 0) mal.push('fuera ' + a.t); B.slice(i + 1).forEach((b) => { if (a.r.left < b.r.right + 5 && b.r.left < a.r.right + 5 && a.r.top < b.r.bottom + 8 && b.r.top < a.r.bottom + 8) mal.push(a.t + '×' + b.t); }); });
      return { n: B.length, mal, alto: L.scrollHeight <= L.clientHeight + 1, pulsada: L.querySelectorAll('.pt-piel[aria-pressed="true"]').length };
    });
    ok(mas.n > 20 && mas.alto && !mas.mal.length && mas.pulsada === 1, t('«Más»: ' + mas.n + ' botones en una sola pantalla, con aire entre ellos ' + mas.mal.slice(0, 4).join())); if (SHOTS) await p.screenshot({ path: SHOTS + '/mas-' + w + piel + '.png' });
    await p.goBack(); await p.waitForTimeout(300); ok(await p.evaluate(() => !document.querySelector('.jh-more').open && document.querySelector('.jh-shell').getBoundingClientRect().width > 0), t('«Atrás» del teléfono cierra «Más»'));
    const botones = await p.evaluate(() => [...document.querySelectorAll('.jh-alerts [data-go],.jh-nav>[data-go],.jh-more-list [data-go]')].map((b) => [[...b.children].find((x) => x.matches('span:not(.jh-symbol)')).textContent.trim(), b.dataset.go])), mal = [], raro = [];
    for (const [rot, ruta] of botones) {
      await p.evaluate(() => { location.hash = ''; }); await p.waitForTimeout(60); await p.evaluate((r) => { [...document.querySelectorAll('.jh-shell [data-go]')].find((b) => b.dataset.go === r).click(); }, ruta); await p.waitForTimeout(140);
      // En una máquina lenta la pestaña tarda más en pintarse: se espera a verla llena (3 s como mucho) y después se mide igual.
      await p.waitForFunction(() => { const c = [...document.querySelectorAll('#view .vb .cd')].filter((e) => e.offsetParent && e.getBoundingClientRect().height > 1).at(-1); return c && c.getBoundingClientRect().bottom > innerHeight * .8; }, null, { timeout: 3000 }).catch(() => {});
      const v = await p.evaluate(() => {
        const V = document.querySelector('#view'), H = V.querySelector('.vh h1'), b = V.querySelector('.vb'), r = V.getBoundingClientRect(), vis = (e) => e.offsetParent && e.getBoundingClientRect().height > 1, ult = b && [...b.querySelectorAll('.cd')].filter(vis).at(-1)?.getBoundingClientRect();
        return { titulo: (H && (H.dataset.jg || H.getAttribute('aria-label') || H.textContent)) || '', todo: r.top <= 0 && Math.round(r.width) === innerWidth && Math.round(r.height) === innerHeight, otras: [...V.querySelectorAll('.vh .tb2,.vh .tabs button')].filter(vis).length, llena: !!ult && ult.bottom > innerHeight * .8, lado: b ? b.scrollWidth > b.clientWidth + 2 : true, volver: !!V.querySelector('.vh .back') };
      });
      const T = limpio(v.titulo), R = limpio(rot); if (T !== (IGUAL[R] || R)) mal.push(rot + ' → «' + v.titulo + '»'); if (!v.todo || v.otras || !v.llena || v.lado || !v.volver) raro.push(rot + ' ' + JSON.stringify(v));
    }
    ok(!mal.length, t(botones.length + ' botones: cada uno abre su pestaña y se llama igual ' + mal.join(' · '))); ok(!raro.length, t('cada pestaña, a pantalla completa y sin otros temas ' + raro.slice(0, 3).join(' · ')));
    if (piel === 'b') { // Ni marcos, ni líneas, ni fondos, ni letras doradas. La cabeza aprobada, la medalla y los iconos son imágenes y no entran aquí.
      const oro = []; for (const r of ['', 'prioridades', 'clima', 'correo', 'resumen', 'casa', 'trabajo']) { await p.evaluate((x) => { location.hash = x; }, r); await p.waitForTimeout(250); oro.push(...await p.evaluate((ruta) => { const esOro = (c) => { const m = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?/.exec(c); if (!m || (m[4] !== undefined && +m[4] < .25)) return false; const [R, G, B] = [+m[1], +m[2], +m[3]]; return R > 110 && R > B + 45 && G > B + 15; }, o = []; for (const e of document.querySelectorAll('.stage,.jh-shell *,#view *')) { if (!e.offsetParent || e.closest('.pt-piel,.jh3,svg,.jh-robot')) continue; const s = getComputedStyle(e), q = { letra: e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) ? s.color : '', borde: parseFloat(s.borderTopWidth) ? s.borderTopColor : '', bajo: parseFloat(s.borderBottomWidth) ? s.borderBottomColor : '', fondo: s.backgroundColor }; for (const k in q) if (esOro(q[k])) o.push(ruta + ' ' + k + ' .' + e.className + ' ' + q[k]); for (const c of (s.backgroundImage.match(/rgba?\([^)]+\)/g) || [])) if (esOro(c)) { o.push(ruta + ' degradado .' + e.className + ' ' + c); break; } } return o; }, r)); }
      ok(!oro.length, t('blanco y azul, sin dorado en marcos, líneas, fondos ni letras ' + [...new Set(oro)].slice(0, 12).join(' · '))); await p.evaluate(() => { location.hash = ''; }); await p.waitForTimeout(250); if (SHOTS) await p.screenshot({ path: SHOTS + '/portada-' + w + piel + '.png' });
    }
    ok(!errs.length, t('sin errores ' + errs.join())); await p.close();
  }));
  await br.close(); console.log(bad ? '\nFALLAN ' + bad : '\nUNA PESTAÑA, UNA PANTALLA: TODO OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
