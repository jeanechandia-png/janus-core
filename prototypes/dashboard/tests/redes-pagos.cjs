'use strict';
// Redes, Pagos, Correo y Archivos con un servidor de muestra + reparto sin huecos en tablet, ordenador y teléfono (vertical y horizontal).
// Uso: DASH_FILE=ruta.html [SHOTS=carpeta] node tests/redes-pagos.cjs
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const path = require('path'), fs = require('fs');
const HTML = fs.readFileSync(path.resolve(process.env.DASH_FILE || path.join(__dirname, '../dist/Janus-B-Platino-interactivo.html')), 'utf8').replace(/<meta name="janus-runtime"[^>]*>/, '').replace('<head>', '<head><meta name="janus-runtime" content="core">');
const SIZES = process.env.SOLO ? [process.env.SOLO.split('x').map(Number)] : [[1280, 575], [1422, 639], [800, 1055], [1067, 479], [1920, 950], [390, 780], [844, 390]];
const VIEWS = ['clima', 'dia', 'familia', 'prioridades', 'janus', 'ingresos', 'alcance', 'chatbots', 'contenido', 'clientes', 'datos', 'radar', 'casos', 'cuentas', 'offline', 'ofertas', 'correo', 'redes', 'archivos', 'pagos', 'solicitudes', 'casa'];
const acc = (id, platform, name, state, extra) => Object.assign({ id, platform, name, url: 'https://example.com/' + id, brand: 'Marca de muestra', state, saved: '2026-10-01', live: false }, extra);
let social = { open: [acc('a', 'instagram', '@marca_nueva', 'current', { live: true, followers: 1240, opened: '2026-10-01' }), acc('b', 'threads', '@marca_nueva', 'unconfirmed'), acc('c', 'facebook', 'Marca nueva', 'unconfirmed')], closed: [acc('d', 'instagram', '@marca_vieja', 'closed', { closed: '2026-09-10' })],
  brands: ['Marca de muestra'], channels: [{ id: 'facebook:1', platform: 'facebook', name: 'Marca nueva', handle: null, url: 'https://example.com/c', followers: 88, posts: [{ text: 'Publicación de muestra', at: '2026-12-20T10:00:00Z', url: 'https://example.com/p', likes: 4, comments: 2 }] }],
  connected: { meta: true, threads: false }, problems: [], readAt: null, suiteUrl: 'https://business.facebook.com/', draft: null, published: [] };
const pay = (id, name, extra) => Object.assign({ id, name, currency: 'EUR', every: 'month', auto: true, active: true, source: 'none', state: 'undated', daysLeft: null, when: null, amount: null, known: true, manageUrl: 'https://example.com/' + id, usageUrl: null }, extra);
let payments = { today: '2026-12-23', remindDays: [2, 1], totals: [{ currency: 'EUR', minor: 1500 }, { currency: 'USD', minor: 1000 }], items: [
  pay('uno', 'Herramienta uno', { next: '2026-12-24', amountMinor: 1500, daysLeft: 1, state: 'soon' }), pay('dos', 'Herramienta dos', { next: '2027-01-09', amountMinor: 1000, currency: 'USD', daysLeft: 17, state: 'ok', live: true, usage: { used: 40, limit: 100, unit: 'créditos', at: '2026-12-23T10:00:00Z' } }), pay('claude', 'Claude', { usageUrl: 'https://example.com/uso' }), pay('icloud', 'iCloud+') ] };
const letter = (n, extra) => Object.assign({ id: 'mail_000000000001.7.' + n, key: 'k' + n, account: 'mail_000000000001', from: { name: 'Remitente de muestra ' + n, address: 'r' + n + '@cliente.example' }, subject: 'Asunto de muestra número ' + n, at: '2026-12-2' + (n % 3) + 'T10:00:00.000Z', unread: n < 4, answered: false, attachments: n === 1, priority: n < 3 }, extra);
let mail = { accounts: [{ id: 'mail_000000000001', address: 'uno@example.com', provider: 'Google', unread: 3, problem: null }, { id: 'mail_000000000002', address: 'dos@example.com', provider: 'iCloud', unread: 0, problem: 'La clave ya no vale: vuelve a conectarlo.' }], missing: [{ address: 'tres@example.com', label: 'Empresa' }],
  priority: [letter(1, { state: 'new', days: 1 }), letter(2, { state: 'waiting', days: 4 })], inbox: Array.from({ length: 30 }, (_, i) => letter(i + 1)), rules: [{ id: 'domain:cliente.example', kind: 'domain', value: 'cliente.example' }], followUpDays: 2 };
let viewed = null;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');
let files = { items: [{ id: 'att_1', name: 'contrato de muestra.pdf', type: 'application/pdf', size: 20480, createdAt: '2026-12-20T10:00:00Z' }, { id: 'att_2', name: 'foto.jpg', type: 'image/jpeg', size: 2048000, createdAt: '2026-12-19T10:00:00Z' }, { id: 'att_9', name: 'IMG_9.heic', type: 'image/heic', size: 9000000, createdAt: '2026-12-18T10:00:00Z' }], usedBytes: 2068480, maxBytes: 524288000, maxFileBytes: 20971520 };
const short = { social, payments };
/* Listas largas, como las reales: nada se estira dejando media tarjeta vacía. */
const long = { social: { ...social, channels: [], open: Array.from({ length: 9 }, (_, i) => acc('n' + i, ['facebook', 'instagram', 'threads'][i % 3], 'Cuenta de muestra ' + i, 'unconfirmed')), closed: [] },
  payments: { ...payments, items: payments.items.concat(Array.from({ length: 8 }, (_, i) => pay('p' + i, 'Herramienta ' + i, i % 2 ? { usageUrl: 'https://example.com/u' + i } : {}))) } };
const loose = () => Math.max(0, ...[...document.querySelectorAll('#view .cd')].map((c) => {
  const r = document.createRange(), w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT), at = c.matches('.pt-ult') ? [] : [c.getBoundingClientRect().bottom]; let t;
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
  const side = v.scrollWidth > v.clientWidth + 2 || document.documentElement.scrollWidth > innerWidth + 1;
  // Con «Más» a la vista, el pie no se queda medio vacío: si cabe algo más, entra. En la última pantalla se acaba donde se acaba.
  const mas = document.querySelector('#view .pt-sig button'), hayMas = !!mas && mas.getClientRects().length > 0, last = Math.max(V.top, ...[...v.querySelectorAll('*')].filter((e) => !e.children.length && e.getClientRects().length && !e.closest('.pt-fuera')).map((e) => e.getBoundingClientRect().bottom)), pie = hayMas ? Math.round((V.bottom - last) / V.height * 100) : 0;
  return { hole: pie, side, who: side ? [innerWidth, ...[...document.querySelectorAll('#app *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 4).map((e) => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right))].join(' | ') : '', cut: [...v.querySelectorAll('input[type=time],input[type=date]')].some((e) => { const w = e.getBoundingClientRect().width; return w && w < 110; }) };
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
      if (!/^\/api\/(social|payments|mail|attachments)/.test(u.pathname)) return u.protocol === 'data:' ? r.continue() : r.fulfill({ status: 404, body: '{}' });
      if (u.pathname === '/api/attachments' && q.method() === 'POST') { const name = decodeURIComponent(q.headers()['x-attachment-name']); if (/exe$/.test(name)) return r.fulfill({ status: 415, contentType: 'application/json', body: '{"ok":false,"error":"Tipo no admitido."}' }); files = { ...files, items: [{ id: 'att_3', name, type: 'text/plain', size: 4, createdAt: '2026-12-23T10:00:00Z' }, ...files.items] }; return json({ ok: true, id: 'att_3' }); }
      if (/^\/api\/attachments\/[^/]+\/read$/.test(u.pathname)) { const { question } = q.postDataJSON(); sent.push([u.pathname, { question }]); const photo = /att_9/.test(u.pathname) && !viewed; return json({ ok: true, needsView: photo ? ['att_9'] : [], text: photo ? 'falta la copia' : question ? 'Respuesta: ' + question : 'Es un contrato <b>de muestra</b>.' }); }
      if (/^\/api\/attachments\/[^/]+\/view$/.test(u.pathname)) { viewed = q.postDataBuffer(); return json({ ok: true }); }
      if (u.pathname === '/api/attachments/att_9') return r.fulfill({ contentType: 'image/png', body: PNG });
      if (/^\/api\/(attachments\/|mail\/file)/.test(u.pathname)) return r.fulfill({ contentType: 'application/octet-stream', body: 'hola' });
      const body = q.method() === 'POST' ? q.postDataJSON() : null; if (body) sent.push([u.pathname, body]);
      if (u.pathname === '/api/attachments') return json(files);
      if (u.pathname === '/api/mail/done') mail = { ...mail, priority: mail.priority.map((x) => (x.key === body.key ? { ...x, state: body.done ? 'done' : 'waiting' } : x)) };
      if (u.pathname === '/api/mail/open') return json({ ...mail, message: { id: body.id, key: 'k1', subject: 'Asunto <b>raro</b>', from: { name: 'Remitente', address: 'r1@cliente.example' }, to: 'uno@example.com', at: '2026-12-21T10:00:00Z', text: 'Hola <img src=x onerror=window.MALO=1>', files: [{ name: 'factura.pdf', type: 'application/pdf', size: 900 }], web: 'https://example.com/correo' } });
      if (u.pathname === '/api/mail/keep') return json({ ...mail, kept: 'factura.pdf' });
      if (u.pathname.startsWith('/api/mail')) return json(mail);
      if (u.pathname === '/api/payments' && body) payments = { ...payments, items: payments.items.map((x) => (x.id === body.id ? { ...x, next: body.next, daysLeft: 5, state: 'ok' } : x)) };
      if (u.pathname === '/api/social/accounts') { const a = social.open.find((x) => x.id === body.id); if (body.state === 'closed') social = { ...social, open: social.open.filter((x) => x !== a), closed: [{ ...a, state: 'closed' }, ...social.closed] }; }
      if (u.pathname === '/api/social/draft') social = { ...social, draft: { id: 'post_1', ...body, names: ['Facebook · Marca nueva'] } };
      if (u.pathname === '/api/social/publish') { social = { ...social, draft: null }; return json({ ...social, results: [{ ok: true }], message: 'Publicado en Facebook · Marca nueva.' }); }
      return json(u.pathname.startsWith('/api/social') ? social : payments);
    });
    await p.goto('http://janus.test/panel.html'); await p.waitForTimeout(700); return p;
  };
  const go = async (p, id) => { await p.evaluate((i) => { location.hash = '#' + i; }, id); await p.waitForTimeout(350); // se mide con las tarjetas ya posadas, no a mitad de su entrada
    await p.waitForFunction(() => !document.getAnimations().some((x) => x.effect?.target?.matches?.('#view .cd') && x.playState === 'running' && x.effect.getComputedTiming().iterations !== Infinity), null, { timeout: 5000 }); };
  ({ social, payments } = long);
  const queue = SIZES.slice(), check = async ([w, h]) => {
    const p = await open(w, h); let holes = 0;
    for (const id of ['redes', 'pagos']) { await go(p, id); await p.waitForSelector('#view .rp-list', { state: 'attached' }); await p.waitForTimeout(250); const gap = await p.evaluate(loose); if (gap > 230) holes++; ok(gap <= 230, `· ${w}x${h} ${id} con lista larga: hueco de ${Math.round(gap)} px dentro de una tarjeta`); }
    for (const id of VIEWS) {
      await go(p, id); const m = await p.evaluate(measure), limit = h < 600 ? 60 : 50; // % de la pantalla: un aviso con sus botones pasa entero a la siguiente
      const fine = m.hole <= limit && !m.side && !m.cut; if (!fine) holes++; ok(fine, `· ${w}x${h} ${id}: ${JSON.stringify(m)}`);
      if (process.env.SHOTS && /^(redes|pagos|correo|archivos|prioridades)$/.test(id)) await p.screenshot({ path: path.join(process.env.SHOTS, `rp-${id}-${w}.png`) });
    }
    ok(!holes, `${w}x${h}: ${VIEWS.length} pestañas sin huecos, cortes ni desplazamiento lateral`); await p.close();
  };
  await Promise.all([0, 1, 2].map(async () => { while (queue.length) await check(queue.shift()); })); // de tres en tres: no satura el equipo
  ({ social, payments } = short);
  const p = await open(1280, 720), text = () => p.locator('#view').innerText();
  // Una sola vista (27-12-2026): lo que no cabe está tras «Más». Se busca como lo haría Jean: pasando pantallas desde la primera.
  const halla = async (sel) => { const it = p.locator(sel).first(); await it.waitFor({ state: 'attached', timeout: 6000 }); if (await it.isVisible()) return it; for (let i = 0; i < 9 && await p.locator('#view .vh>.back[data-pt-atras]').count(); i++) { await p.locator('#view .vh>.back').click(); await p.waitForTimeout(120); } for (let i = 0; i < 9 && !(await it.isVisible()); i++) { const m = p.locator('#view [data-pt-mas]'); if (!(await m.isVisible())) break; await m.click(); await p.waitForTimeout(150); } return it; };
  const toca = async (sel) => (await halla(sel)).click({ timeout: 6000 }), escribe = async (sel, v) => (await halla(sel)).fill(v, { timeout: 6000 }), entero = () => p.locator('#view').evaluate((e) => e.textContent);
  const tabs = await p.evaluate(() => [...document.querySelectorAll('.jh-more-list [data-go]')].map((e) => e.getAttribute('data-go')));
  await go(p, 'redes'); ok(tabs.indexOf('redes') === tabs.indexOf('correo') + 1, 'Redes tiene su propia pestaña al lado de Correo');
  ok((await entero()).indexOf('@marca_nueva') < (await entero()).indexOf('@marca_vieja'), 'las abiertas van antes que las cerradas');
  await toca('[data-act="redState"][data-arg="b|closed"]'); await p.waitForTimeout(300); ok(sent.at(-1)[1].state === 'closed' && social.closed.length === 2, 'marcar «Está cerrada» la pasa aparte sin borrarla');
  await toca('[data-act="redTo"]'); await escribe('[data-rf="post.text"]', 'Texto de muestra'); await p.evaluate(() => document.dispatchEvent(new CustomEvent('janus:voice-ready'))); ok(await p.inputValue('[data-rf="post.text"]') === 'Texto de muestra', 'un repintado no borra lo escrito');
  await toca('[data-act="redDraft"]'); await p.waitForTimeout(300); ok(!sent.some((s) => s[0].endsWith('/publish')) && /Se publicará en/i.test(await text()), 'revisar enseña el borrador y no publica');
  await toca('[data-act="redPublish"]'); await p.waitForTimeout(300); ok(sent.at(-1)[1].confirm === true && /Publicado en/.test(await text()), 'publicar manda la confirmación y lo dice');
  await go(p, 'pagos'); ok(/15,00\s€ \+ 10,00\sUS?\$?/.test(await text()), 'los totales no mezclan euros y dólares');
  await toca('[data-act="pagEdit"][data-arg="claude"]'); await escribe('[data-rf="pagos.next"]', '2027-01-05'); await escribe('[data-rf="pagos.amount"]', '10'); await toca('[data-act="pagSave"]'); await p.waitForTimeout(300);
  ok(JSON.stringify(sent.at(-1)) === JSON.stringify(['/api/payments', { name: 'Claude', next: '2027-01-05', currency: 'EUR', every: 'month', auto: true, active: true, id: 'claude', amount: '10' }]), 'poner la fecha de un pago la guarda');
  await go(p, 'correo'); ok(await p.locator('#view .ml-chips .btn').count() === 3 && /tres@example\.com/.test(await entero()), 'Correo junta los buzones y dice qué falta por conectar');
  await toca('#view [data-act="mailOpen"]'); await p.waitForTimeout(300); ok(/Hola <img src=x/.test(await text()) && !(await p.evaluate(() => window.MALO)) && /Asunto <b>raro/.test(await text()), 'un correo se enseña como texto y no ejecuta nada');
  const [down] = await Promise.all([p.waitForEvent('download'), toca('[data-act="mailFile"]')]); ok(down.suggestedFilename() === 'factura.pdf', 'el archivo del correo se descarga');
  await toca('[data-act="mailKeep"]'); await p.waitForTimeout(300); ok(/Guardado en Archivos: factura\.pdf/.test(await text()), 'y se puede guardar en Archivos'); await toca('[data-act="mailClose"]');
  const asked = sent.length; await toca('[data-act="mailGone"]'); await p.waitForTimeout(150); ok(sent.length === asked && /¿Quitar\?/.test(await text()), 'quitar un buzón pregunta antes');
  await go(p, 'prioridades'); ok(/⏳? ?4 d/.test(await entero()), 'Prioridad dice cuánto lleva esperando cada correo');
  await escribe('[data-rf="mail.value"]', 'banco.example'); await toca('[data-act="mailRule"]'); await p.waitForTimeout(200); ok(sent.at(-1)[0] === '/api/mail/rules' && sent.at(-1)[1].value === 'banco.example', 'se añade a la lista prioritaria');
  await toca('[data-act="mailDone"]'); await p.waitForTimeout(200); ok(sent.at(-1)[1].done === true && await p.locator('#view .rp-row.off').count() === 1, 'marcar «Atendido» lo cierra');
  await go(p, 'prioridades'); ok(/Remitente de muestra 2/.test(await text()) && !/ejemplo/i.test(await text()), 'Prioridades enseña los correos reales, sin la muestra');
  await go(p, 'archivos'); await p.setInputFiles('[data-arc-pick]', [{ name: 'nota.txt', mimeType: 'text/plain', buffer: Buffer.from('hola') }, { name: 'malo.exe', mimeType: 'application/x-msdownload', buffer: Buffer.from('MZ') }]); await p.waitForFunction(() => /Subido: nota\.txt/.test(document.getElementById('view').innerText), null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(300);
  ok(/Subido: nota\.txt/.test(await text()) && /Tipo no admitido/.test(await text()) && !/malo\.exe/.test(await text()), 'subir varios: dice cuál entró y cuál no');
  const [got] = await Promise.all([p.waitForEvent('download'), toca('[data-act="arcGet"][data-arg="att_1"]')]); ok(got.suggestedFilename() === 'contrato de muestra.pdf', 'un archivo guardado se descarga con su nombre');
  await toca('[data-act="arcRead"][data-arg="att_1"]'); await p.waitForTimeout(400); ok(/Es un contrato <b>de muestra<\/b>\./.test(await p.locator('[data-arc-read]').innerText()), '«Leer» enseña lo que dice el archivo, como texto');
  await escribe('[data-rf="arcread.ask"]', '¿Cuándo vence?'); await toca('[data-act="arcAsk"]'); await p.waitForTimeout(400); ok(/Respuesta: ¿Cuándo vence\?/.test(await p.locator('[data-arc-read]').innerText()), 'y responde preguntas sobre él');
  await toca('[data-act="arcRead"][data-arg="att_9"]'); await p.waitForTimeout(900); ok(viewed && viewed[0] === 0xff && viewed[1] === 0xd8 && /Es un contrato/.test(await p.locator('[data-arc-read]').innerText()), 'una foto grande se prepara sola en JPEG y se lee'); await toca('[data-act="arcClose"]'); await p.waitForTimeout(150); ok(!await p.locator('[data-arc-read]').count(), 'cerrar la quita');
  ok(!errs.length, 'sin errores en la página' + (errs.length ? ': ' + errs[0] : ''));
  await br.close(); console.log(bad ? bad + ' fallo(s)' : 'Redes, Pagos, Correo, Archivos y reparto: correcto'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
