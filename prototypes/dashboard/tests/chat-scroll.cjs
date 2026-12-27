'use strict';
// Regresión (Samsung, 23-12-2026): el chat saltaba solo al primer mensaje y la portada se movía hacia un lateral vacío.
// Uso: DASH_FILE=ruta.html node tests/chat-scroll.cjs
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const path = require('path');
const F = 'file://' + path.resolve(process.env.DASH_FILE || path.join(__dirname, '../dist/Janus-B-Platino-interactivo.html'));
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ ') + m); };
(async () => {
  const br = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--no-sandbox'] });
  const p = await br.newPage({ viewport: { width: 1280, height: 720 } }); p.setDefaultTimeout(20000);
  await p.route('**/api.open-meteo.com/**', (r) => r.abort());
  const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await p.goto(F); await p.waitForSelector('#thr', { state: 'attached' });
  const look = () => p.evaluate(() => { const t = document.getElementById('thr'); return { top: Math.round(t.scrollTop), gap: Math.round(t.scrollHeight - t.scrollTop - t.clientHeight), room: t.scrollHeight - t.clientHeight }; });
  const redraw = async () => { await p.evaluate(() => document.dispatchEvent(new CustomEvent('janus:founder-session-changed'))); await p.waitForTimeout(120); return look(); };
  for (let i = 0; i < 10; i++) { await p.fill('textarea[data-f="msg"]', 'Mensaje de prueba ' + i + ' ' + 'texto '.repeat(12)); await p.click('[data-act="send"]'); await p.waitForTimeout(150); }
  await p.waitForTimeout(5000); // respuestas simuladas de la vista previa
  let s = await redraw();
  ok(s.room > 200, 'hay conversación suficiente para desplazarse (' + s.room + ' px)');
  ok(s.gap < 5, 'tras redibujar se ve el último mensaje (faltan ' + s.gap + ' px)');
  s = await redraw(); ok(s.gap < 5, 'un segundo redibujado tampoco salta (faltan ' + s.gap + ' px)');
  await p.hover('#thr'); await p.mouse.wheel(0, 90 - (await look()).top); await p.waitForTimeout(400);
  s = await redraw(); ok(Math.abs(s.top - 90) < 3, 'si estaba leyendo más arriba, se queda ahí (' + s.top + ' px)');
  await p.mouse.wheel(0, 99999); await p.waitForTimeout(500); await p.mouse.wheel(0, -30); await p.waitForTimeout(700); s = await look();
  ok(s.gap < 5, 'un roce a pocos píxeles del final no deja cortado el último mensaje (faltan ' + s.gap + ' px)');
  const top = await p.evaluate(async () => { const a = document.getElementById('app'); a.scrollTop = 30; await new Promise((r) => setTimeout(r, 900)); return a.scrollTop; });
  ok(top === 0, 'un roce no deja la cabecera cortada (' + top + ' px)');
  await p.evaluate(() => { location.hash = '#clima'; }); await p.waitForTimeout(300);
  for (const r of ['#trabajo/janus', '#']) {
    await p.evaluate((h) => { location.hash = h; }, r); await p.waitForTimeout(500); s = await look();
    ok(s.gap < 5, 'al abrir ' + (r === '#' ? 'la portada' : 'la Sala') + ' se ve lo último (faltan ' + s.gap + ' px)');
  }
  await p.reload(); await p.waitForSelector('#thr', { state: 'attached' }); await p.waitForTimeout(900); s = await look();
  ok(s.gap < 5, 'al volver a abrir Janus se ve lo último (faltan ' + s.gap + ' px)');
  for (const [width, height] of [[900, 520], [1340, 620], [2680, 1240]]) { // zoom de Chrome 150 %, 100 % y 50 %
    await p.setViewportSize({ width, height }); await p.waitForTimeout(250);
    const m = await p.evaluate(() => { const a = document.getElementById('app'); a.scrollLeft = 9999; const side = a.scrollLeft + window.scrollX; a.scrollTop = 99999;
      const cut = [...document.querySelectorAll('.jh-shell .jh-cta, .jh-card')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).length;
      const nav = document.querySelector('.jh-nav').getBoundingClientRect(); return { side, cut, blank: Math.round(a.clientHeight - nav.bottom) }; });
    ok(m.side === 0 && m.cut === 0, width + ' px: no se mueve hacia los lados ni corta botones (' + JSON.stringify(m) + ')');
    ok(m.blank >= -1, width + ' px: bajando se llega a la barra inferior completa');
  }
  ok(errs.length === 0, 'sin errores JS ' + errs.join(' | '));
  await br.close(); console.log(bad ? 'FALLAN ' + bad : 'CHAT SCROLL: TODO OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
