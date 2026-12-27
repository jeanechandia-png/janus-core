// Una sola vista (Jean, 27-12-2026): ninguna pestaña se desplaza ni parte un cuadro; lo que sobra, con «Más», en otra pantalla entera.
// Teléfono y tablet, de pie y tumbados, con el correo lleno y un mensaje largo. Uso: node tests/una-vista.cjs [html] [tamaño…]
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const D = path.join(__dirname, '..'), arg = process.argv.slice(2), HTML = fs.readFileSync(arg[0] && /html$/.test(arg[0]) ? arg[0] : path.join(D, 'dist/Janus-en-Claude.html'), 'utf8');
const T = fs.readFileSync(path.join(__dirname, 'e2e-en-claude.cjs'), 'utf8'), falso = T.slice(T.indexOf('const falso = ') + 14, T.indexOf("for (const x of ['Propuesta")).trim().replace(/;$/, '');
const pide = arg.filter((x) => /^\d+x\d+$/.test(x)), TAM = (pide.length ? pide : ['390x760', '430x860', '360x640', '844x390', '740x360', '1280x740', '1138x640', '800x1180', '1920x1000']).map((x) => x.split('x').map(Number));
let mal = 0, n = 0, varias = 0; const ok = (c, m) => { n++; if (!c) { mal++; console.log('  ✗ ' + m); } };
/** Más correo del que cabe y un mensaje de varias pantallas. */
const lleno = () => { const use = window.claude.use; window.claude.use = async (x) => { const api = await use(x); if (x !== 'mcp') return api; return { ...api, callTool: async (s, t, i) => { const r = await api.callTool(s, t, i), p = r.payload;
  if (t === 'search_threads' && p.threads && p.threads[0].id !== 'g1') { const b = p.threads[0]; for (let k = 0; k < 22; k++) { const c = JSON.parse(JSON.stringify(b)); c.id = 'x' + k + b.id; c.messages[0].id = 'mx' + k + b.id; c.messages[0].threadId = c.id; c.messages[0].subject = 'Asunto de muestra número ' + (k + 1); p.threads.push(c); } }
  if (t === 'get_thread') p.messages[0].plaintextBody += '\n\n' + Array.from({ length: 40 }, (_, k) => 'Párrafo ' + (k + 1) + ' de muestra, con bastante texto para que ocupe más de un renglón en cualquier aparato y se pueda comprobar.').join('\n\n');
  return r; } }; }; };
const mira = () => {
  const vb = document.querySelector('#view .vb'), B = vb.getBoundingClientRect(), W = innerWidth, H = innerHeight, sale = [], cd = [...vb.querySelectorAll('.cd')].filter((e) => e.getClientRects().length), fin = document.querySelector('#view .pt-sig').getClientRects().length ? document.querySelector('.pt-mas-b').getBoundingClientRect() : null;
  for (const e of [...vb.querySelectorAll('*')]) { const r = e.getBoundingClientRect(); if (!r.width || !r.height || e.closest('details:not([open])>:not(summary)') || e.closest('.pt-tramo') && !e.matches('.pt-tramo') || e.closest('svg') && !e.matches('svg')) continue; if (r.bottom > B.bottom + 1 || r.top < B.top - 1 || r.left < -1 || r.right > W + 1) sale.push(e.tagName + '.' + String(e.className.baseVal ?? e.className).slice(0, 20) + ' ' + Math.round(r.bottom) + '>' + Math.round(B.bottom)); }
  const F = [...vb.querySelectorAll('.pt-fuera')], puede = new Set(); F.forEach((e) => e.classList.remove('pt-fuera')); { const w = document.createTreeWalker(vb, 4); while (w.nextNode()) if (w.currentNode.parentElement.getClientRects().length) puede.add(w.currentNode); } F.forEach((e) => e.classList.add('pt-fuera'));
  const w = document.createTreeWalker(vb, 4), todo = [], ve = []; let k = 0; while (w.nextNode()) { const t = w.currentNode; if (!t.data.trim() || !puede.has(t) || t.parentElement.closest('.lb,script,style,[hidden],details:not([open])>:not(summary)')) continue; todo.push(k); const tr = t.parentElement.closest('.pt-tramo'); if (tr) ve.push('t' + tr.scrollTop + '-' + (tr.scrollTop + tr.clientHeight) + '/' + tr.scrollHeight); else if (t.parentElement.getClientRects().length) ve.push(k); k++; }
  return { sale: sale.slice(0, 3), mueve: getComputedStyle(vb).overflowY !== 'hidden' || document.documentElement.scrollWidth > W || document.documentElement.scrollHeight > H + 1, mas: !!fin, dentro: !fin || (fin.bottom <= H && fin.left >= 0 && fin.right <= W), col: (() => { const x = cd.map((e) => e.getBoundingClientRect().x).sort((a, b) => a - b); return x.filter((v, i) => !i || v - x[i - 1] > 20).length; })() /* 20 px: la tarjeta que entra aún se está posando */, cd: cd.length, uso: cd.length ? (Math.max(...cd.map((e) => e.getBoundingClientRect().bottom)) - B.top) / B.height : 0, todo, ve, txt: vb.innerText.trim().length };
};
(async () => {
  const br = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), cola = TAM.flatMap(([w, h]) => [[w, h]]);
  const uno = async ([w, h]) => {
    const p = await br.newPage({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true }), id = w + '×' + h + ' '; p.setDefaultTimeout(15000); p.on('pageerror', (e) => ok(false, id + 'error: ' + e.message)); await p.addInitScript('(' + falso + ")('bien')"); await p.addInitScript(lleno);
    await p.route('**/*', (r) => { const u = r.request().url(); return u === 'https://pagina.example/' ? r.fulfill({ contentType: 'text/html', body: HTML }) : /^(data|blob):/.test(u) ? r.continue() : r.abort(); }); await p.goto('https://pagina.example/'); await p.waitForTimeout(1500); if (h % 40 === 0) await p.evaluate(() => document.querySelector('[data-act="skin"][data-arg="b"]').click());
    ok(await p.evaluate(() => document.querySelector('.stage').scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth), id + 'la portada cabe en una vista');
    const recorre = async (r) => {
      ok(await p.evaluate(() => !document.getAnimations().some((x) => x.playState === 'paused' && /^(rise3d|hdr3d)$/.test(x.animationName))), id + r + ': ninguna tarjeta se queda parada e invisible al entrar');
      const vistos = new Set(), tramos = []; let m, pag = 0; for (; pag < 60; pag++) {
        await p.locator('#view .pt-sig').waitFor({ state: 'attached' }); m = await p.evaluate(mira); ok(!m.mueve && !m.sale.length, id + r + ' · pantalla ' + (pag + 1) + ': una vista, sin partir nada ' + JSON.stringify([m.mueve, m.sale])); ok(m.col <= 1 && m.txt > 0 && m.dentro, id + r + ' · pantalla ' + (pag + 1) + ': un solo cuadro, con contenido ' + JSON.stringify([m.col, m.txt, m.dentro]));
        for (const x of m.ve) typeof x === 'string' ? tramos.push(x) : vistos.add(x); if (!m.mas) break; await p.evaluate(() => document.querySelector('.pt-mas-b').click()); await p.waitForTimeout(40);
      }
      const L = [...new Set(tramos)].map((x) => x.slice(1).split(/[-/]/).map(Number)).sort((a, b) => a[0] - b[0]); let y = 0; for (const [a, b] of L) if (a <= y + 2) y = Math.max(y, b); const entero = !L.length || y >= L[0][2] - 2;
      ok(m.todo.every((k) => vistos.has(k) || L.length) && entero, id + r + ': pasando «Más» se ve todo (' + vistos.size + '/' + m.todo.length + ' ' + entero + ')'); if (pag) varias++;
      for (let k = pag; k > 0; k--) { await p.evaluate(() => document.querySelector('#view .vh>.back').click()); await p.waitForTimeout(90); } ok(await p.evaluate(() => !document.querySelector('#view.pt-otra')) && await p.evaluate(() => !document.querySelector('#view').hidden), id + r + ': «Atrás» vuelve a la primera pantalla'); return pag + 1;
    };
    const rutas = await p.evaluate(() => [...new Set([...document.querySelectorAll('.jh-shell [data-go]')].map((b) => b.dataset.go))].filter((r) => r && !/^trabajo/.test(r)).concat('pagos')), cuenta = [];
    for (const r of rutas) { await p.evaluate((r) => { location.hash = r; }, r); await p.waitForTimeout(260); cuenta.push(r + ':' + await recorre(r)); }
    await p.evaluate(() => { location.hash = 'correo'; }); await p.waitForTimeout(300); await p.evaluate(() => document.querySelector('#view [data-act="mailOpen"]').click()); await p.waitForFunction(() => /Párrafo 40/.test(document.querySelector('.ml-body')?.textContent || '')); await p.waitForTimeout(150); cuenta.push('mensaje:' + await recorre('correo abierto'));
    await p.close(); console.log('  ' + id + cuenta.filter((x) => !/:1$/.test(x)).join(' ')); };
  await Promise.all([0, 1, 2].map(async () => { while (cola.length) await uno(cola.shift()); })); await br.close();
  ok(varias > 5, 'se probaron pestañas de varias pantallas (' + varias + ')'); console.log(mal ? 'FALLAN ' + mal + ' de ' + n : 'UNA SOLA VISTA: ' + n + ' comprobaciones OK'); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
