// Portada de la TABLET aprobada por Jean el 27-12-2026, igual en oscuro y en claro (docs/aprobados/tableta-*.webp). Uso: node tests/tableta.cjs [html]
const fs = require('fs'), path = require('path'), assert = require('assert'), { chromium } = require('playwright');
const D = path.join(__dirname, '..'), HTML = fs.readFileSync(process.argv[2] || path.join(D, 'dist/Janus-en-Claude.html'), 'utf8');
const T = fs.readFileSync(path.join(__dirname, 'e2e-en-claude.cjs'), 'utf8'), falso = T.slice(T.indexOf('const falso = ') + 14, T.indexOf("for (const x of ['Propuesta")).trim().replace(/;$/, '').replace("let text = 'Respuesta de muestra.'", "let text = 'Primer párrafo de muestra.\\n\\n\\n- Uno\\n- Dos\\n\\nÚltimo.'");
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const caja = (p, q) => p.evaluate((q) => { const e = [...document.querySelectorAll(q)].find((x) => x.getClientRects().length); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; }, q);
async function abre(b, s, w, h) {
  const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true }); p.on('pageerror', (e) => { throw e; });
  await p.addInitScript('(' + falso + ")('bien')");
  await p.route('**/*', (r) => { const u = r.request().url(); return u === 'https://pagina.example/' ? r.fulfill({ contentType: 'text/html', body: HTML }) : /^(data|blob):/.test(u) ? r.continue() : r.abort(); });
  await p.goto('https://pagina.example/'); await p.waitForTimeout(1800);
  if (s === 'b') { await p.evaluate(() => document.querySelector('[data-act="skin"][data-arg="b"]').click()); await p.waitForTimeout(400); }
  return p;
}
async function portada(b, s, w, h) {
  const p = await abre(b, s, w, h), id = s + ' ' + w + '×' + h + ': ';
  const c0 = await caja(p, '.jh-robot .jh3'); ok(Math.min(c0.w, c0.h) >= h * .42, id + 'la cabeza es la protagonista (' + Math.round(c0.h) + ')');
  await p.evaluate(() => document.querySelector('.jh-shell .jh-quick button').click()); await p.waitForFunction(() => document.querySelectorAll('.jh-thread .msg').length > 1);
  await p.waitForTimeout(300);
  const cab = await caja(p, '.jh-robot .jh3'), hilo = await caja(p, '.jh-thread'), comp = await caja(p, '.jh-composer'), qk = await caja(p, '.jh-quick'), wx = await caja(p, '[data-home-card="clima"]'), hd = await caja(p, '.jh-header'), nav = await caja(p, '.jh-nav'), env = await caja(p, '.jh-send'), dic = await caja(p, '.jh-composer .dict');
  ok(cab.w >= w * .17 && cab.r <= hilo.x + 2, id + 'conversando, la cabeza sigue grande y a la izquierda'); ok(hilo.w >= w * .68, id + 'el chat es ancho (' + Math.round(hilo.w) + ')'); ok(hilo.h >= h * .3, id + 'el chat es alto (' + Math.round(hilo.h) + ')');
  ok(comp.w <= w * .62 && qk.w <= w * .62, id + 'la caja de escribir y sus botones no van de lado a lado'); ok(wx.w <= w * .34 && wx.x >= hd.r - 1, id + 'el clima es una tarjeta junto a la cabecera');
  ok(Math.max(env.h, dic.h) <= 42, id + 'Enviar y Dictar, finos'); ok(comp.b <= nav.y && nav.b <= h + 1, id + 'todo en una pantalla');
  const t = await p.evaluate(() => { const e = document.querySelector('.jh-brand time'), c = getComputedStyle(e); return { px: parseFloat(c.fontSize), g: +c.fontWeight, wx: document.querySelector('[data-home-card="clima"]').innerText, sobra: document.documentElement.scrollWidth - innerWidth }; });
  ok(t.px >= 17 && t.g >= 800, id + 'fecha y hora gruesas'); ok(/Lluvia/.test(t.wx) && !/Rachas/.test(t.wx), id + 'lluvia sí, rachas no'); ok(t.sobra <= 0, id + 'sin desplazamiento lateral');
  // El chat: letra contenida, sin líneas vacías, la hora al lado, y cada globo una lámina de cristal que flota.
  const g = await p.evaluate(() => [...document.querySelectorAll('.jh-thread .msg')].map((m) => { const b = m.querySelector('.bub'), c = getComputedStyle(b), h = m.querySelector('small'), r = b.getBoundingClientRect(), q = h.getBoundingClientRect(); return { px: parseFloat(c.fontSize), lh: parseFloat(c.lineHeight) / parseFloat(c.fontSize), alto: r.height, lado: q.left >= r.right - 1 || q.right <= r.left + 1, borde: parseFloat(c.borderTopWidth), sombra: c.boxShadow.split('rgb').length, cristal: /rgba\([^)]*0?\.\d+\)/.test(c.backgroundImage) && c.backgroundColor === 'rgba(0, 0, 0, 0)' }; }));
  ok(g.length > 1 && g.every((x) => x.px >= 15 && x.px <= 17.5 && x.lh <= 1.4 && x.lado), id + 'texto del chat compacto ' + JSON.stringify(g)); ok(g.at(-1).alto <= g.at(-1).px * 1.35 * 4 + 40, id + 'sin líneas vacías entre párrafos (' + g.at(-1).alto + ')'); ok(g.every((x) => x.cristal && x.borde >= 2 && x.sombra >= 6), id + 'los globos son láminas de cristal');
  for (const v of ['correo', 'clima', 'dia', 'prioridades', 'redes', 'ofertas']) {
    await p.evaluate((v) => { location.hash = v; }, v); await p.waitForSelector('#view .vb-' + v);
    const m = await p.evaluate(() => { const ve = (q) => [...document.querySelectorAll('#view ' + q)].filter((e) => e.getClientRects().length); const cs = ve('.vb .cd').map((e) => Math.round(e.getBoundingClientRect().x)), vb = document.querySelector('#view .vb').getBoundingClientRect(); return { sobra: ve('.tabs').length + ve('.nt').length + ve('.amp-b').length, col: new Set(cs).size, w: vb.width, b: vb.bottom, mas: ve('.pt-mas-b').length, txt: document.querySelector('#view .vb').innerText }; });
    ok(m.sobra === 0, id + v + ' sin otras pestañas, flecha ni ventanas'); ok(m.col <= 1, id + v + ' un solo cuadro'); ok(m.w >= w * .94 && m.b >= h - (m.mas ? 110 : 30), id + v + ' a pantalla completa'); if (v === 'clima') ok(!/Rachas/.test(m.txt), id + 'Clima sin rachas');
  }
  await p.close();
}
// El teclado encoge la pantalla útil, no el aparato: la caja, el foco y lo escrito se quedan.
async function teclado(b, donde) {
  const p = await abre(b, 'a', 1280, 740), c = await p.context().newCDPSession(p), alto = (h) => c.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: h, deviceScaleFactor: 1, mobile: true, screenWidth: 1280, screenHeight: 800 });
  await alto(740); if (donde === 'sala') { await p.evaluate(() => { location.hash = 'trabajo'; }); await p.waitForTimeout(400); }
  await p.locator('[data-f="msg"]:visible').first().tap(); await p.evaluate(() => { window.caja = document.activeElement; }); await p.keyboard.type('Hola '); await alto(380); await p.waitForTimeout(500); await p.keyboard.type('Janus'); await p.waitForTimeout(150);
  const e = await p.evaluate(() => { const r = window.caja.getBoundingClientRect(); return { misma: document.activeElement === window.caja, v: window.caja.value, ve: r.top >= 0 && r.bottom <= innerHeight }; });
  ok(e.misma && e.v === 'Hola Janus' && e.ve, donde + ': con el teclado abierto se sigue escribiendo ' + JSON.stringify(e)); await alto(740); await p.waitForTimeout(300); ok(await p.evaluate(() => document.activeElement === window.caja), donde + ': al cerrarlo, igual'); await p.close();
}
// Un toque, una acción: aparato lento, dedo que se mueve y pantalla que se repinta con el dedo apoyado.
async function toque(b, modo) {
  const p = await abre(b, 'a', 1280, 740), c = await p.context().newCDPSession(p); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await p.evaluate(() => { window.idas = []; addEventListener('hashchange', () => idas.push(location.hash.slice(1))); });
  for (const r of ['correo', 'clientes', 'casa']) {
    const q = await p.evaluate((r) => { const x = document.querySelector('.jh-shell [data-go="' + r + '"]').getBoundingClientRect(); return [x.x + x.width / 2, x.y + x.height / 2]; }, r), pt = (x, y) => [{ x, y }];
    await p.evaluate(() => { idas.length = 0; }); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(...q) }); if (modo === 'mueve') await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(q[0] + 9, q[1] + 7) });
    if (modo === 'repinta') await p.evaluate(() => document.querySelectorAll('.jh-shell>header,.jh-shell>nav').forEach((e) => e.replaceWith(e.cloneNode(true)))); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await p.waitForFunction(() => idas.length > 0, null, { timeout: 4000 }).catch(() => { }); await p.waitForTimeout(500); assert.deepStrictEqual(await p.evaluate(() => idas), [r], modo + ' · ' + r + ': un toque abre su pestaña, una vez'); n++;
    await p.evaluate(() => { location.hash = ''; }); await p.waitForTimeout(700);
  }
  await p.close();
}
// Al pulsar «Hablar» o «Dictar» ningún botón cambia de sitio bajo el dedo, y solo hay un «Parar» a la vista.
async function quietos(b, w, h) {
  const c = await b.newContext({ viewport: { width: w, height: h } }); await c.addInitScript(() => { window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { } stop() { this.onend?.(); } abort() { } }; sessionStorage.setItem('janus.greeted', '1'); });
  const p = await c.newPage(); await p.route(/^https?:/, (r) => r.abort()); await p.goto('file://' + path.join(D, 'dist/Janus-A-Obsidiana-interactivo.html')); await p.waitForSelector('.jh-shell .talk'); await p.waitForTimeout(900);
  const sitio = () => p.evaluate(() => [...document.querySelectorAll('.jh-shell :is(button,summary,a.b3d,textarea)')].filter((e) => !e.closest('.esc,.jh-more-list') && e.offsetWidth).map((e) => [e.dataset.act || e.className, e.offsetLeft, e.offsetTop, e.offsetWidth].join()));
  for (const conversa of [false, true]) {
    if (conversa) { await p.locator('.jh-quick button').first().click(); await p.waitForFunction(() => document.querySelectorAll('.jh-thread .msg').length > 1 && !document.querySelector('.jh-typing'), null, { timeout: 15000 }); await p.waitForTimeout(600); }
    for (const q of ['.jh-shell .talk', '.jh-shell .jh-mic']) {
      const antes = await sitio(); await p.locator(q).click(); await p.waitForSelector('.jh-shell .esc'); await p.waitForTimeout(400);
      assert.deepStrictEqual(await sitio(), antes, w + 'x' + h + ' ' + q + ': al pulsar no se mueve ningún botón'); n++;
      ok(await p.evaluate(() => [...document.querySelectorAll('.jh-shell button')].filter((e) => e.offsetWidth && /^Parar$/.test(e.textContent.trim())).length) === 1, w + 'x' + h + ' ' + q + ': un solo «Parar»');
      await p.locator(q).click(); await p.waitForFunction(() => !document.querySelector('.jh-shell .esc')); await p.waitForTimeout(300); assert.deepStrictEqual(await sitio(), antes, w + 'x' + h + ' ' + q + ': al parar, tampoco'); n++;
    }
  }
  await c.close();
}
(async () => {
  const b = await chromium.launch();
  await Promise.all([quietos(b, 1280, 740), quietos(b, 800, 1180), quietos(b, 1138, 640)]);
  await Promise.all([portada(b, 'a', 1280, 740), portada(b, 'b', 1280, 740)]); await Promise.all([portada(b, 'a', 1138, 640), portada(b, 'b', 1340, 800)]);
  await Promise.all([teclado(b, 'portada'), teclado(b, 'sala')]); for (const m of ['quieto', 'mueve', 'repinta']) await toque(b, m);
  await b.close(); console.log('tableta: ' + n + ' comprobaciones OK');
})().catch((e) => { console.error('✗ ' + e.message.slice(0, 600)); process.exit(1); });
