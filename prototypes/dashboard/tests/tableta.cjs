// Portada de la TABLET aprobada por Jean el 27-12-2026, igual en oscuro y en claro (docs/aprobados/tableta-*.webp). Uso: node tests/tableta.cjs [html]
const fs = require('fs'), path = require('path'), assert = require('assert'), { chromium } = require('playwright');
const D = path.join(__dirname, '..'), HTML = fs.readFileSync(process.argv[2] || path.join(D, 'dist/Janus-en-Claude.html'), 'utf8');
const T = fs.readFileSync(path.join(__dirname, 'e2e-en-claude.cjs'), 'utf8'), falso = T.slice(T.indexOf('const falso = ') + 14, T.indexOf("for (const x of ['Propuesta")).trim().replace(/;$/, '').replace("let text = 'Respuesta de muestra.'", "let text = 'Primer párrafo de muestra.\\n\\n\\n- Uno\\n- Dos\\n\\nÚltimo.'");
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const caja = (p, q) => p.evaluate((q) => { const e = [...document.querySelectorAll(q)].find((x) => x.getClientRects().length); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; }, q);
async function abre(b, s, w, h, sinDatos) {
  const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true }); p.on('pageerror', (e) => { throw e; });
  await p.addInitScript(() => { try { localStorage.getItem('janus.ec.lugar') || localStorage.setItem('janus.ec.lugar', '"Ciudad de muestra"'); } catch (e) { } }); await p.addInitScript('(' + (sinDatos ? falso.replace('rachas: 44, lluvia: 60, min: 4, max: 9', 'rachas: 23, lluvia: 60, min: null, max: null') : falso) + ")('bien')");
  await p.route('**/*', (r) => { const u = r.request().url(); return u === 'https://pagina.example/' ? r.fulfill({ contentType: 'text/html', body: HTML }) : /^(data|blob):/.test(u) ? r.continue() : r.abort(); });
  await p.goto('https://pagina.example/'); await p.waitForTimeout(1800);
  if (s === 'b') { await p.evaluate(() => document.querySelector('[data-act="skin"][data-arg="b"]').click()); await p.waitForTimeout(400); }
  return p;
}
async function portada(b, s, w, h) {
  const p = await abre(b, s, w, h), id = s + ' ' + w + '×' + h + ': ';
  const c0 = await caja(p, '.jh-robot .jh3'), h0 = await caja(p, '.jh-hero'); ok(Math.min(c0.w, c0.h) >= Math.min(h0.h * .42, w * .17), // en la imagen aprobada ocupa el 47 % del alto del panel
    id + 'la cabeza es la protagonista (' + Math.round(c0.h) + ')');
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
// El teléfono tumbado enseña ESTA misma portada, a escala: ni otra composición, ni barra propia, ni clima agrandado (Jean, 27-12-2026).
async function tumbado(b, s, w, h, sinDatos) {
  const p = await abre(b, s, w, h, sinDatos), id = s + (sinDatos ? ' sin datos' : '') + ' tumbado ' + w + '×' + h + ': ';
  const mira = async (que) => {
    const m = await p.evaluate(() => {
      const ve = (q) => [...document.querySelectorAll('.jh-shell ' + q)].filter((e) => e.getClientRects().length), c = (q) => { const r = ve(q)[0]?.getBoundingClientRect(); return r && { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
      const pisa = []; const bs = ve(':is(button,summary)').filter((e) => !e.closest('.jh-more-list,.jh-thread')); bs.forEach((x, i) => bs.slice(i + 1).forEach((y) => { const a = x.getBoundingClientRect(), z = y.getBoundingClientRect(); if (Math.min(a.right, z.right) - Math.max(a.left, z.left) > 1 && Math.min(a.bottom, z.bottom) - Math.max(a.top, z.top) > 1 && !x.contains(y) && !y.contains(x)) pisa.push((x.innerText || x.className) + '/' + (y.innerText || y.className)); }));
      const letra = (e) => { const t = document.createTreeWalker(e, 4), l = []; while (t.nextNode()) if (t.currentNode.data.trim() && !t.currentNode.parentElement.closest('.jh-badge')) { const g = document.createRange(); g.selectNodeContents(t.currentNode); l.push(...g.getClientRects()); } return l; };
      const corta = bs.filter((e) => { const r = e.getBoundingClientRect(); return letra(e).some((t) => t.left < r.left - .5 || t.right > r.right + .5 || t.bottom > r.bottom + .5); }).map((e) => e.innerText), wx = ve('[data-home-card="clima"]')[0], w0 = wx.getBoundingClientRect(), fuera = [...wx.querySelectorAll('b,small,strong,img,i')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > w0.right || r.left < w0.left || r.bottom > w0.bottom || r.top < w0.top); }).length;
      return { cab: c('.jh-robot .jh3'), ho: c('.jh-robot'), who: c('.jh-who'), chat: c('.jh-chat'), hero: c('.jh-hero'), hd: c('.jh-header'), wx: c('[data-home-card="clima"]'), nav: c('.jh-nav'), comp: c('.jh-composer'), txt: wx.innerText, dib: [...wx.querySelectorAll('.wx-next img')].filter((e) => e.getClientRects().length).length, barra: ve('.jh-bar').length, azules: ve('.jh-nav>.jh-cta,.jh-nav>.jh-more>summary').length, acc: ve('.jh-go .jh-cta').length, sobra: document.documentElement.scrollWidth - innerWidth, pisa, corta, fuera };
    });
    ok(!m.barra && m.comp && m.acc === 2 && m.azules === 8, id + que + 'las piezas de la tablet, sin barra propia'); ok(m.ho.x < m.chat.x && m.ho.r <= m.chat.x + 2, id + que + 'cabeza a la izquierda y lo demás a su derecha'); ok(m.wx.x >= m.hd.r - 1 && Math.abs(m.wx.y - m.hd.y) < 3 && m.wx.w <= w * .38, id + que + 'clima pequeño, arriba a la derecha');
    ok(m.dib === 3 && /Lluvia/.test(m.txt) && !/Rachas|—/.test(m.txt) && !m.fuera, id + que + 'el clima, con sus dibujos y dentro de su tarjeta (' + m.txt.replace(/\n/g, ' ') + ', fuera ' + m.fuera + ')'); ok(m.who.y >= m.hero.y && m.comp.b <= m.hero.b + 1 && m.hero.b <= m.nav.y && m.nav.b <= h + 1 && m.sobra <= 0, id + que + 'todo en una pantalla ' + JSON.stringify([m.hero.y, m.who.y, m.comp.b, m.hero.b, m.nav.y, m.nav.b]));
    ok(!m.pisa.length, id + que + 'nada encima de nada: ' + m.pisa); ok(!m.corta.length, id + que + 'ningún texto cortado: ' + m.corta); return m;
  };
  const m = await mira(''); ok(Math.min(m.cab.w, m.cab.h) >= Math.min(m.hero.h * .42, w * .17), id + 'la cabeza es la protagonista (' + Math.round(m.cab.h) + ')');
  if (sinDatos) return p.close(); // sin mínima ni máxima no se pinta «— / —», y las rachas no aparecen nunca
  // Escribir abre el chat entero, como en el teléfono de pie; al volver, la conversación está en la portada.
  await p.locator('.jh-tx').tap(); await p.waitForSelector('#view .chx'); ok(true, id + 'escribir abre el chat'); await p.locator('.chx-b').first().tap(); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('.jh-shell .jh-quick button').click()); await p.waitForTimeout(900); if (await p.locator('#view .chx').count()) await p.locator('.chx-b').first().tap(); await p.waitForFunction(() => document.querySelectorAll('.jh-thread .msg').length > 1); await p.waitForTimeout(300); const v = await mira('conversando: '); ok(v.cab.h >= h * .24, id + 'conversando, la cabeza sigue presente (' + Math.round(v.cab.h) + ')');
  const g = await p.evaluate(() => [...document.querySelectorAll('.jh-thread .msg')].map((m) => { const b = m.querySelector('.bub'), c = getComputedStyle(b), q = m.querySelector('small').getBoundingClientRect(), r = b.getBoundingClientRect(); return parseFloat(c.borderTopWidth) >= 2 && /gradient/.test(c.backgroundImage) && (q.left >= r.right - 1 || q.right <= r.left + 1); })); ok(g.length > 1 && g.every(Boolean), id + 'globos de cristal con la hora al lado');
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
// «Más»: símbolo AL LADO del texto, aire entre botones, letra entera y todo a la vista (Jean, 27-12-2026). En su página y en el programa de la tablet.
async function mas(b, html, s, w, h) {
  const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: true, isMobile: w < 900 }), id = 'Más ' + s + ' ' + w + '×' + h + ': '; await p.addInitScript(() => { try { localStorage.getItem('janus.ec.lugar') || localStorage.setItem('janus.ec.lugar', '"Ciudad de muestra"'); } catch (e) { } }); await p.addInitScript('(' + falso + ")('bien')");
  await p.route('**/*', (r) => { const u = r.request().url(); return u === 'https://pagina.example/' ? r.fulfill({ contentType: 'text/html', body: html }) : /^(data|blob):/.test(u) ? r.continue() : r.abort(); });
  await p.goto('https://pagina.example/'); await p.waitForSelector('.jh-more'); await p.waitForTimeout(700);
  if (s === 'b') { await p.evaluate(() => document.querySelector('[data-act="skin"][data-arg="b"]').click()); await p.waitForTimeout(500); }
  await p.evaluate(() => { document.querySelector('.jh-more').open = true; }); await p.waitForTimeout(400);
  const g = await p.evaluate(() => { const L = document.querySelector('.jh-more-list'), B = [...L.querySelectorAll(':scope>.jh-cta')].filter((e) => e.offsetParent).map((e) => { const c = [...e.children].filter((x) => !x.matches('em')), i = c[0].getBoundingClientRect(), x = c.at(-1), k = document.createRange(); k.selectNodeContents(x); const t = k.getBoundingClientRect(), r = e.getBoundingClientRect(); return { n: x.innerText, l: r.left, t: r.top, r: r.right, b: r.bottom, lado: t.left >= i.right - 1 && Math.abs(t.top + t.bottom - i.top - i.bottom) < 14, cabe: t.right <= r.right - 3 && i.left >= r.left + 2, px: parseFloat(getComputedStyle(x).fontSize) }; });
    let x = 1e9, y = 1e9; for (const a of B) for (const c of B) { if (a === c) continue; if (Math.abs(a.t - c.t) < 8 && c.l > a.l) x = Math.min(x, c.l - a.r); if (c.t >= a.b - 4 && Math.min(a.r, c.r) - Math.max(a.l, c.l) > 5) y = Math.min(y, c.t - a.b); }
    return { n: B.length, mal: B.filter((q) => !q.lado || !q.cabe).map((q) => q.n), px: Math.min(...B.map((q) => q.px)), x, y, sobra: L.scrollHeight - L.clientHeight, fin: Math.max(...B.map((q) => q.b)) }; });
  const bajo = h < 500; ok(g.n > 20 && !g.mal.length, id + 'símbolo al lado y texto entero ' + g.mal); ok(g.x >= (bajo ? 12 : 18) && g.y >= (bajo ? 9 : 20), id + 'aire entre botones ' + Math.round(g.x) + '/' + Math.round(g.y)); ok(g.px >= (bajo ? 11 : 15), id + 'letra ' + g.px); ok(g.sobra <= 1 && g.fin <= h, id + 'todo a la vista'); await p.close();
}
/** Recién abierto y sin mensajes, con el clima sin llegar y el almacén vaciado por el iPhone: SIEMPRE el diseño aprobado (foto de Jean, 28-12-2026). */
async function reciente(b, html, s, w, h) {
  const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: true, isMobile: w < 900 }), id = 'recién abierto ' + s + ' ' + w + '×' + h + ': ', suya = html === HTML;
  await p.addInitScript(() => { try { localStorage.getItem('janus.ec.lugar') || localStorage.setItem('janus.ec.lugar', '"Ciudad de muestra"'); } catch (e) { } }); await p.addInitScript('(' + falso + ")('bien')");
  await p.addInitScript(() => { const u = window.claude.use; let uno; window.claude = { use: async (k) => { const x = await u(k); if (k !== 'sample' || !x) return x; return uno = uno || Object.assign((i, o = {}) => (o.webSearch ? new Promise(() => { }) : x(i, o)), x); } }; });
  await p.route('**/*', (r) => { const u = r.request().url(); return u === 'https://pagina.example/' ? r.fulfill({ contentType: 'text/html', body: html }) : /^(data|blob):/.test(u) ? r.continue() : r.abort(); });
  await p.goto('https://pagina.example/'); await p.waitForSelector('.jh-more'); await p.waitForTimeout(1200); if (s === 'b') await p.evaluate(() => document.querySelector('[data-act="skin"][data-arg="b"]').click());
  await p.evaluate(() => { try { sessionStorage.clear(); } catch (e) { } document.dispatchEvent(new CustomEvent('janus:voice-ready')); }); await p.waitForTimeout(700);
  const g = await p.evaluate(() => { const c = (q) => { const e = document.querySelector(q); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, t = document.querySelector('.jh-thread'); return { cab: c('.jh-robot'), jh3: c('.jh-robot .jh3') || c('.jh-robot'), hab: c('.jh-go .talk'), sala: c('.jh-go .jh-sala'), hilo: c('.jh-thread'), msg: t.querySelectorAll('.msg').length, txt: t.innerText, comp: c('.jh-composer'), hero: c('.jh-hero'), wx: c('[data-home-card="clima"]'), wt: document.querySelector('[data-home-card="clima"]').innerText.replace('›', '').trim(), nav: c('.jh-nav'), hdx: c('.jh-header').r }; });
  ok(g.hab && g.sala && g.sala.b <= g.hero.b, id + 'Hablar y Sala, a la vista'); ok(g.msg === 1 && !/simulado|undefined|NaN/.test(g.txt), id + 'la conversación la abre Janus: ' + g.txt); ok(h > w ? g.hilo.y >= g.cab.y && g.hilo.w >= w * .85 : g.hilo.x >= g.cab.r - 2 && g.hilo.w >= w * .65, id + 'cabeza a la izquierda y chat ancho'); ok(g.jh3.y >= g.hero.y && g.jh3.b <= g.hero.b, id + 'la cabeza, entera');
  ok(g.comp.b <= g.hero.b && g.hero.b <= g.nav.y + 1, id + 'nada pisa los botones'); ok(g.wx.w >= (w < 1000 && w > 850 || w === 780 ? 130 : 195) && g.wx.r <= w && g.hdx <= g.wx.x, id + 'el clima ocupa su sitio (' + Math.round(g.wx.w) + ')'); if (suya) ok(/leyendo/.test(g.wt), id + 'el clima dice que está leyendo: ' + g.wt); await p.close();
}
(async () => {
  const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  if (process.env.SOLO === 'mas') { const t = fs.readFileSync(path.join(D, 'dist/Janus-A-Obsidiana-interactivo.html'), 'utf8'); for (const y of [['a', 1280, 800], ['b', 1138, 640], ['b', 844, 390], ['a', 667, 375], ['a', 800, 1280], ['b', 1920, 1080]]) for (const x of [HTML, t]) await mas(b, x, ...y).catch((e) => console.log(x === t ? 'tablet' : 'página', e.message.split('\n')[0])); await b.close(); return console.log('más', n); }
  const solo = process.env.SOLO === 'reciente', echado = solo ? [] : [['a', 811, 353], ['b', 811, 353], ['a', 844, 390], ['b', 932, 430], ['a', 740, 360], ['b', 667, 375], ['a', 811, 353, true]]; for (let i = 0; i < echado.length; i += 2) await Promise.all(echado.slice(i, i + 2).map((x) => tumbado(b, ...x)));
  const tab = fs.readFileSync(path.join(D, 'dist/Janus-A-Obsidiana-interactivo.html'), 'utf8'), pares = (solo ? [] : [HTML, tab]).flatMap((x) => [['a', 1280, 800], ['b', 1138, 640], ['b', 844, 390], ['a', 667, 375], ['a', 800, 1280], ['b', 1920, 1080]].map((y) => [x, ...y])); for (let i = 0; i < pares.length; i += 3) await Promise.all(pares.slice(i, i + 3).map((x) => mas(b, ...x)));
  const nuevos = [HTML, tab].flatMap((x) => [['a', 832, 362], ['b', 844, 390], ['a', 667, 375], ['b', 1138, 640], ['a', 1280, 800], ['b', 1920, 1080], ['a', 900, 700], ['b', 780, 600], ['a', 800, 1280]].map((y) => [x, ...y])); for (let i = 0; i < nuevos.length; i += 3) await Promise.all(nuevos.slice(i, i + 3).map((x) => reciente(b, ...x)));
  if (process.env.SOLO === 'reciente') { await b.close(); return console.log('recién abierto', n); }
  { const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); await p.addInitScript('(' + falso + ")('bien')"); await p.route('**/*', (r) => r.request().url() === 'https://pagina.example/' ? r.fulfill({ contentType: 'text/html', body: HTML.replace(/__CLIMA_LUGAR_CLAUDE__'\.startsWith\('__'\) \? '' : '[^']*'/, "__'.startsWith('__') ? '' : ''") }) : r.abort()); await p.goto('https://pagina.example/'); await p.waitForSelector('.jh-more'); await p.evaluate(() => { localStorage.removeItem('janus.ec.lugar'); location.hash = 'clima'; }); await p.waitForTimeout(600); ok(/Sin ubicación|°/.test(await p.locator('#view .vb').innerText()), 'Clima sin ubicación: lo dice, no sale en blanco'); await p.close(); }
  await Promise.all([quietos(b, 1280, 740), quietos(b, 800, 1180), quietos(b, 1138, 640)]);
  await Promise.all([portada(b, 'a', 1280, 740), portada(b, 'b', 1280, 740)]); await Promise.all([portada(b, 'a', 1138, 640), portada(b, 'b', 1340, 800)]);
  await Promise.all([teclado(b, 'portada'), teclado(b, 'sala')]); for (const m of ['quieto', 'mueve', 'repinta']) await toque(b, m);
  await b.close(); console.log('tableta: ' + n + ' comprobaciones OK');
})().catch((e) => { console.error('✗ ' + e.message.slice(0, 600)); process.exit(1); });
