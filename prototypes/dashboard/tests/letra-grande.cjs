'use strict';
// La letra nunca se sale de su botón aunque el aparato la agrande un 25 % (foto del iPhone de Jean, 27-12-2026). Tres formas de agrandarla, dos pieles, tres teléfonos, portada, «Más» y pestañas.
// Uso: PLAYWRIGHT_MODULE=… [SHOTS=carpeta] node tests/letra-grande.cjs   (necesita dist/Janus-en-Claude.html)
const fs = require('fs'), path = require('path'), { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), SHOTS = process.env.SHOTS || '';
const T = fs.readFileSync(path.join(__dirname, 'e2e-en-claude.cjs'), 'utf8'), falso = T.slice(T.indexOf('const falso = ') + 14, T.indexOf("for (const x of ['Propuesta")).trim().replace(/;$/, '');
const HTML = fs.readFileSync(path.join(__dirname, '../dist/Janus-en-Claude.html'), 'utf8'); let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ ') + m); };
const MODOS = {
  normal: (h) => h,
  ajuste: (h) => h.replace('<style>', '<style>html{text-size-adjust:125%}'), // la app lo pide en la raíz
  zoom: (h) => h.replace(/var\(--pt-letra,100%\)/g, 'calc(1.25*var(--pt-letra,100%))'), // multiplica lo que pida la página
  forzado: (h) => h.replace('</head>', '<style>html.html,html body.body,html .stage.stage.stage.stage,html .stage.stage.stage.stage *,html #pt-patron#pt-patron{text-size-adjust:125%!important}</style></head>').replace('<html', '<html class="html"').replace('<body', '<body class="body"'), // no deja corregirla
};
const mide = () => { // el dato del clima que baja de renglón queda recortado entero: no se ve, no cuenta
  const mal = [], vis = (e) => e.offsetParent && !e.closest('.jh-more:not([open]) .jh-more-list') && getComputedStyle(e).visibility !== 'hidden', cajas = [];
  for (const b of document.querySelectorAll('.jh-shell button,.jh-shell summary,.jh-last,#view .btn,#view .back')) {
    if (!vis(b)) continue; const c = b.getBoundingClientRect(), w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const n = w.currentNode; if (!n.data.trim() || n.parentElement.closest('.jh-badge,[aria-hidden]')) continue; const g = document.createRange(); g.selectNodeContents(n); const a = g.getBoundingClientRect(); if (a.width > 1 && (a.left < c.left + 1 || a.right > c.right - 1 || a.bottom > c.bottom + 1 || a.top < c.top - 1)) mal.push('«' + n.data.trim() + '» se sale'); }
  }
  for (const t of document.querySelectorAll('.jh-wx small,.jh-wx b,.jh-wx strong,.jh-wind,[data-founder-welcome],.jh-voz,.jh-brand time')) if (vis(t) && t.getBoundingClientRect().width > 1 && !(t.closest('.wx-now') && t.getBoundingClientRect().top >= t.closest('.wx-now').getBoundingClientRect().bottom - 1)) cajas.push([t.textContent.trim().slice(0, 18), t.getBoundingClientRect(), t]);
  cajas.forEach(([n, a, e], i) => { const h = e.closest('.jh-card,.jh-hero,.jh-header').getBoundingClientRect(); if (a.right > h.right - 4 || a.left < h.left + 4 || a.bottom > h.bottom) mal.push('«' + n + '» toca el borde'); cajas.slice(i + 1).forEach(([m, c, f]) => { if (!e.contains(f) && !f.contains(e) && a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 3 && c.top < a.bottom - 3) mal.push('«' + n + '» sobre «' + m + '»'); }); });
  return [...new Set(mal)];
};
(async () => {
  const br = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--no-sandbox'] }); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const casos = []; for (const m of Object.keys(MODOS)) for (const [w, h] of [[430, 780], [390, 760], [360, 640]]) casos.push([m, w, h, (casos.length + (w === 390 ? 1 : 0)) % 2 ? 'b' : 'a']);
  const uno = async () => { for (let c; (c = casos.shift());) { const [m, w, h, piel] = c, t = (x) => '[letra ' + m + ' · ' + w + '×' + h + ' ' + piel.toUpperCase() + '] ' + x;
    const p = await br.newPage({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: SHOTS ? 2 : 1 }); p.setDefaultTimeout(9000); await p.addInitScript(() => { try { localStorage.getItem('janus.ec.lugar') || localStorage.setItem('janus.ec.lugar', '"Ciudad de muestra"'); } catch (e) { } }); await p.addInitScript('(' + falso + ")('bien')");
    await p.route('**/*', (r) => { const u = r.request().url(); return u === 'https://pagina.example/' ? r.fulfill({ contentType: 'text/html', body: MODOS[m](HTML) }) : /^(data|blob):/.test(u) ? r.continue() : r.abort(); });
    await p.goto('https://pagina.example/'); await p.waitForFunction(() => /7°/.test(document.querySelector('[data-home-card="clima"]')?.textContent || '')); if (piel === 'b') await p.evaluate(() => document.querySelector('[data-act="skin"][data-arg="b"]').click()); await p.waitForTimeout(700);
    if (m === 'normal') { const v = await p.evaluate(() => document.documentElement.style.getPropertyValue('--pt-letra') || '100%'); ok(Math.abs(parseFloat(v) - 100) < 2, t('si el aparato no agranda la letra, Janus no la toca, tenga la letra que tenga · ' + v)); }
    const casa = await p.evaluate(mide), mas = []; ok(!casa.length, t('portada sin textos fuera ni encima ' + casa.slice(0, 5).join(' · '))); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'letra-' + m + '-' + w + piel + '.png') });
    await p.evaluate(() => { document.querySelector('.jh-more').open = true; }); await p.waitForTimeout(250); mas.push(...await p.evaluate(mide)); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'letra-mas-' + m + '-' + w + piel + '.png') });
    for (const r of ['prioridades', 'clima', 'correo', 'casa', 'pagos']) { await p.evaluate((x) => { location.hash = x; }, r); await p.waitForTimeout(250); mas.push(...(await p.evaluate(mide)).map((x) => r + ' ' + x)); }
    ok(!mas.length, t('«Más» y pestañas, igual ' + mas.slice(0, 5).join(' · '))); await p.close(); } };
  await Promise.all([uno(), uno(), uno()]);
  await br.close(); console.log(bad ? '\nFALLAN ' + bad : '\nLETRA GRANDE: TODO OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
