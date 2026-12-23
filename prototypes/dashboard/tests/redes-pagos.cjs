'use strict';
// Redes y Pagos con un servidor de muestra + reparto sin huecos en tablet, ordenador y teléfono (vertical y horizontal).
// Uso: DASH_FILE=ruta.html [SHOTS=carpeta] node tests/redes-pagos.cjs
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const path = require('path'), fs = require('fs');
const HTML = fs.readFileSync(path.resolve(process.env.DASH_FILE || path.join(__dirname, '../dist/Janus-B-Platino-interactivo.html')), 'utf8').replace(/<meta name="janus-runtime"[^>]*>/, '').replace('<head>', '<head><meta name="janus-runtime" content="core">');
const SIZES = [[1280, 575], [1422, 639], [800, 1055], [1067, 479], [1920, 950], [390, 780], [844, 390]];
const VIEWS = ['clima', 'dia', 'familia', 'prioridades', 'janus', 'ingresos', 'alcance', 'chatbots', 'contenido', 'clientes', 'datos', 'radar', 'casos', 'cuentas', 'offline', 'ofertas', 'correo', 'redes', 'pagos', 'solicitudes', 'casa'];
const acc = (id, platform, name, state, extra) => Object.assign({ id, platform, name, url: 'https://example.com/' + id, brand: 'Marca de muestra', state, saved: '2026-10-01', live: false }, extra);
let social = { open: [acc('a', 'instagram', '@marca_nueva', 'current', { live: true, followers: 1240, opened: '2026-10-01' }), acc('b', 'threads', '@marca_nueva', 'unconfirmed'), acc('c', 'facebook', 'Marca nueva', 'unconfirmed')], closed: [acc('d', 'instagram', '@marca_vieja', 'closed', { closed: '2026-09-10' })],
  brands: ['Marca de muestra'], channels: [{ id: 'facebook:1', platform: 'facebook', name: 'Marca nueva', handle: null, url: 'https://example.com/c', followers: 88, posts: [{ text: 'Publicación de muestra', at: '2026-12-20T10:00:00Z', url: 'https://example.com/p', likes: 4, comments: 2 }] }],
  connected: { meta: true, threads: false }, problems: [], readAt: null, suiteUrl: 'https://business.facebook.com/', draft: null, published: [] };
const pay = (id, name, extra) => Object.assign({ id, name, currency: 'EUR', every: 'month', auto: true, active: true, source: 'none', state: 'undated', daysLeft: null, when: null, amount: null, known: true, manageUrl: 'https://example.com/' + id, usageUrl: null }, extra);
let payments = { today: '2026-12-23', remindDays: [2, 1], totals: [{ currency: 'EUR', minor: 1500 }, { currency: 'USD', minor: 1000 }], items: [
  pay('uno', 'Herramienta uno', { next: '2026-12-24', amountMinor: 1500, daysLeft: 1, state: 'soon' }), pay('dos', 'Herramienta dos', { next: '2027-01-09', amountMinor: 1000, currency: 'USD', daysLeft: 17, state: 'ok', live: true, usage: { used: 40, limit: 100, unit: 'créditos', at: '2026-12-23T10:00:00Z' } }), pay('claude', 'Claude', { usageUrl: 'https://example.com/uso' }), pay('icloud', 'iCloud+') ] };
const short = { social, payments };
/* Listas largas, como las reales: nada se estira dejando media tarjeta vacía. */
const long = { social: { ...social, channels: [], open: Array.from({ length: 9 }, (_, i) => acc('n' + i, ['facebook', 'instagram', 'threads'][i % 3], 'Cuenta de muestra ' + i, 'unconfirmed')), closed: [] },
  payments: { ...payments, items: payments.items.concat(Array.from({ length: 8 }, (_, i) => pay('p' + i, 'Herramienta ' + i, i % 2 ? { usageUrl: 'https://example.com/u' + i } : {}))) } };
const loose = () => Math.max(0, ...[...document.querySelectorAll('#view .cd')].map((c) => {
  const r = document.createRange(), w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT), at = [c.getBoundingClientRect().bottom]; let t;
  while ((t = w.nextNode())) if (t.data.trim()) { r.selectNodeContents(t); at.push(r.getBoundingClientRect().top); }
  for (const e of c.querySelectorAll('input,textarea,.btn')) at.push(e.getBoundingClientRect().top);
  at.sort((a, b) => a - b); return Math.max(...at.slice(1).map((v, i) => v - at[i]));
}));
let bad = 0; const ok = (c, m) => { if (!c) bad++; if (!c || !/^·/.test(m)) console.log((c ? '  ✓ ' : '  ✗ ') + m); };
/* Hueco = rectángulo vacío grande entre tarjetas; también nada se sale de lado ni se corta una hora. */
const measure = () => {
  const v = document.querySelector('#view .vb'), V = v.getBoundingClientRect(), C = 12, cols = Math.floor(v.clientWidth / C), rows = Math.floor(v.scrollHeight / C), g = Array.from({ length: rows }, () => new Uint8Array(cols)), ht = new Int32Array(cols); let best = 0;
  v.scrollTop = 0;
  for (const e of v.querySelectorAll('.cd,.kpi,.note,.topbar,.cutop,[class*=card],img,button,input,textarea,canvas')) { const q = e.getBoundingClientRect(); if (!q.width) continue; for (let y = Math.max(0, Math.floor((q.top - V.top) / C)); y < Math.min(rows, Math.ceil((q.bottom - V.top) / C)); y++) for (let x = Math.max(0, Math.floor((q.left - V.left) / C)); x < Math.min(cols, Math.ceil((q.right - V.left) / C)); x++) g[y][x] = 1; }
  for (let y = 0; y < rows; y++) { for (let x = 0; x < cols; x++) ht[x] = g[y][x] ? 0 : ht[x] + 1; for (let x = 0; x < cols; x++) { let m = 1e9; for (let k = x; k < cols && ht[k]; k++) { m = Math.min(m, ht[k]); if (m >= 4 && k - x >= 3) best = Math.max(best, m * (k - x + 1)); } } }
  return { hole: best * C * C, side: v.scrollWidth > v.clientWidth + 2 || document.documentElement.scrollWidth > innerWidth + 1, cut: [...v.querySelectorAll('input[type=time],input[type=date]')].some((e) => { const w = e.getBoundingClientRect().width; return w && w < 110; }) };
};
(async () => {
  const br = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--no-sandbox'] });
  const errs = [], sent = [];
  const open = async (width, height) => {
    const p = await br.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true }); p.setDefaultTimeout(60000); p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
    await p.addInitScript(() => sessionStorage.setItem('janus.founder.session', 'muestra'));
    await p.route('**/*', async (r) => {
      const q = r.request(), u = new URL(q.url()), json = (d) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(d) });
      if (u.pathname === '/panel.html') return r.fulfill({ contentType: 'text/html', body: HTML });
      if (!/^\/api\/(social|payments)/.test(u.pathname)) return u.protocol === 'data:' ? r.continue() : r.fulfill({ status: 404, body: '{}' });
      const body = q.method() === 'POST' ? q.postDataJSON() : null; if (body) sent.push([u.pathname, body]);
      if (u.pathname === '/api/payments' && body) payments = { ...payments, items: payments.items.map((x) => (x.id === body.id ? { ...x, next: body.next, daysLeft: 5, state: 'ok' } : x)) };
      if (u.pathname === '/api/social/accounts') { const a = social.open.find((x) => x.id === body.id); if (body.state === 'closed') social = { ...social, open: social.open.filter((x) => x !== a), closed: [{ ...a, state: 'closed' }, ...social.closed] }; }
      if (u.pathname === '/api/social/draft') social = { ...social, draft: { id: 'post_1', ...body, names: ['Facebook · Marca nueva'] } };
      if (u.pathname === '/api/social/publish') { social = { ...social, draft: null }; return json({ ...social, results: [{ ok: true }], message: 'Publicado en Facebook · Marca nueva.' }); }
      return json(u.pathname.startsWith('/api/social') ? social : payments);
    });
    await p.goto('http://janus.test/panel.html'); await p.waitForTimeout(700); return p;
  };
  const go = async (p, id) => { await p.evaluate((i) => { location.hash = '#' + i; }, id); await p.waitForTimeout(350); };
  ({ social, payments } = long);
  const queue = SIZES.slice(), check = async ([w, h]) => {
    const p = await open(w, h); let holes = 0;
    for (const id of ['redes', 'pagos']) { await go(p, id); await p.waitForSelector('#view .rp-list', { state: 'attached' }); await p.waitForTimeout(250); const gap = await p.evaluate(loose); if (gap > 230) holes++; ok(gap <= 230, `· ${w}x${h} ${id} con lista larga: hueco de ${Math.round(gap)} px dentro de una tarjeta`); }
    for (const id of VIEWS) {
      await go(p, id); const m = await p.evaluate(measure), limit = 30000;
      const fine = m.hole <= limit && !m.side && !m.cut; if (!fine) holes++; ok(fine, `· ${w}x${h} ${id}: ${JSON.stringify(m)}`);
      if (process.env.SHOTS && /^(redes|pagos)$/.test(id)) await p.screenshot({ path: path.join(process.env.SHOTS, `rp-${id}-${w}.png`) });
    }
    ok(!holes, `${w}x${h}: ${VIEWS.length} pestañas sin huecos, cortes ni desplazamiento lateral`); await p.close();
  };
  await Promise.all([0, 1, 2].map(async () => { while (queue.length) await check(queue.shift()); })); // de tres en tres: no satura el equipo
  ({ social, payments } = short);
  const p = await open(1280, 720), text = () => p.locator('#view').innerText();
  const tabs = await p.evaluate(() => [...document.querySelectorAll('.jh-more-list [data-go]')].map((e) => e.getAttribute('data-go')));
  await go(p, 'redes'); ok(tabs.indexOf('redes') === tabs.indexOf('correo') + 1, 'Redes tiene su propia pestaña al lado de Correo');
  ok((await text()).indexOf('@marca_nueva') < (await text()).indexOf('@marca_vieja'), 'las abiertas van antes que las cerradas');
  await p.click('[data-act="redState"][data-arg="b|closed"]'); await p.waitForTimeout(300); ok(sent.at(-1)[1].state === 'closed' && social.closed.length === 2, 'marcar «Está cerrada» la pasa aparte sin borrarla');
  await p.click('[data-act="redTo"]'); await p.fill('[data-rf="post.text"]', 'Texto de muestra'); await p.evaluate(() => document.dispatchEvent(new CustomEvent('janus:voice-ready'))); ok(await p.inputValue('[data-rf="post.text"]') === 'Texto de muestra', 'un repintado no borra lo escrito');
  await p.click('[data-act="redDraft"]'); await p.waitForTimeout(300); ok(!sent.some((s) => s[0].endsWith('/publish')) && /Se publicará en/i.test(await text()), 'revisar enseña el borrador y no publica');
  await p.click('[data-act="redPublish"]'); await p.waitForTimeout(300); ok(sent.at(-1)[1].confirm === true && /Publicado en/.test(await text()), 'publicar manda la confirmación y lo dice');
  await go(p, 'pagos'); ok(/15,00\s€ \+ 10,00\sUS?\$?/.test(await text()), 'los totales no mezclan euros y dólares');
  await p.click('[data-act="pagEdit"][data-arg="claude"]'); await p.fill('[data-rf="pagos.next"]', '2027-01-05'); await p.fill('[data-rf="pagos.amount"]', '10'); await p.click('[data-act="pagSave"]'); await p.waitForTimeout(300);
  ok(JSON.stringify(sent.at(-1)) === JSON.stringify(['/api/payments', { name: 'Claude', next: '2027-01-05', currency: 'EUR', every: 'month', auto: true, active: true, id: 'claude', amount: '10' }]), 'poner la fecha de un pago la guarda');
  ok(!errs.length, 'sin errores en la página' + (errs.length ? ': ' + errs[0] : ''));
  await br.close(); console.log(bad ? bad + ' fallo(s)' : 'Redes, Pagos y reparto: correcto'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
