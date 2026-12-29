'use strict';
// Sala de trabajo (Jean, 29-12-2026): proyectos a la izquierda y «Equipo» abajo del todo. Tablet y de lado: siempre abierta.
// Teléfono de pie: pestaña que se desliza sobre parte de la pantalla. Uso: node tests/sala.cjs (tras `npm run dashboard:build`)
const { chromium } = require('playwright'), { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '../../..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'janus-sala-')), fotos = process.env.SHOTS, P = 18600 + process.pid % 90;
let child, mal = 0; const pausa = (ms) => new Promise((r) => setTimeout(r, ms)), ok = (c, m) => { if (!c) mal++; console.log((c ? '✓ ' : '✗ ') + m); };
const start = async (pem) => { child = spawn(process.execPath, ['--import', 'tsx', 'apps/runtime/server.ts'], { cwd: root, stdio: 'ignore', env: { PATH: process.env.PATH, HOME: dir, PORT: String(P), JANUS_DB: dir + '/d/janus.db', JANUS_ENLACE_URL: 'off', ...(pem ? { JANUS_FOUNDER_PUBLIC_KEY_PEM: pem } : {}) } }); for (let i = 0; i < 120; i++) { try { if ((await fetch(`http://localhost:${P}/health`)).ok) return; } catch { /* aún no */ } await pausa(150); } throw new Error('el Core no arranca'); };
(async () => {
  const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    await start(); const ctx = await b.newContext({ deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-ES' }); await ctx.route(/open-meteo/, (r) => r.abort());
    const k = await ctx.newPage(); await k.goto(`http://localhost:${P}/manifest.webmanifest`); const pem = await k.evaluate(async () => { const m = await import('/founder-session.js'); return m.devicePublicKeyPem(await m.createDeviceKey()); }); child.kill(); await pausa(700); await start(pem); await k.close();
    const uno = async ([w, h, piel]) => {
      const q = `${w}x${h} ${piel}: `, pie = w < 600, p = await ctx.newPage(), err = []; p.setDefaultTimeout(15000); p.on('pageerror', (e) => err.push(e.message)); await p.setViewportSize({ width: w, height: h });
      await p.goto(`http://localhost:${P}/dashboard/${piel}`); await p.waitForFunction(() => sessionStorage.getItem('janus.founder.session') && document.querySelector('.jh-shell .jh-hero')); await p.evaluate(() => { location.hash = 'trabajo'; });
      await p.locator('.pj-eq .janus-team-panel').waitFor({ state: 'attached' }); await p.locator('#view .chx-c').waitFor(); await p.waitForTimeout(700); const foto = (n) => fotos && p.screenshot({ path: `${fotos}/sala-${w}${piel}${n}.png` });
      const mide = () => p.evaluate(() => { const R = (s) => { const e = document.querySelector(s), r = e && e.getBoundingClientRect(); return r && getComputedStyle(e).visibility !== 'hidden' && r.width ? [r.left, r.top, r.right, r.bottom] : null; }, V = document.documentElement, L = document.querySelector('.pjl');
        const fuera = [...document.querySelectorAll('.pjr b,.pj-t,.pj-eq .jtp-title')].filter((e) => { const g = document.createRange(); g.selectNodeContents(e); const a = g.getBoundingClientRect(), c = (e.closest('.pjr,.janus-team-panel') || e).getBoundingClientRect(); return a.right > c.right + 1 || a.bottom > c.bottom + 1 || a.top < c.top - 1 || getComputedStyle(e).textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1; }).map((e) => e.textContent);
        return { col: R('.pj-col'), eq: R('.pj-eq .janus-team-panel'), asa: R('.pj-asa'), thr: R('#thr'), caja: R('.chx-c'), cab: R('.chx-h'), fuera, n: document.querySelectorAll('.pjr').length, lista: L.scrollHeight - L.clientHeight, on: document.querySelector('.pjr.on b').textContent, W: innerWidth, H: innerHeight, sx: V.scrollWidth - innerWidth }; });
      let m = await mide(); await foto('');
      if (pie) {
        ok(!m.col && m.asa && m.asa[0] === 0 && m.asa[3] - m.asa[1] >= 44 && m.asa[1] >= m.cab[3], q + 'cerrada: solo asoma la pestaña, debajo de la cabecera');
        const cdp = await ctx.newCDPSession(p), desliza = async (a, z) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a, y: h * .5 }] }); for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a + (z - a) * i / 6, y: h * .5 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(450); };
        await p.tap('.pj-asa'); await p.waitForTimeout(450); m = await mide(); await foto('-abierta');
        ok(m.col && m.col[0] === 0 && m.col[2] < m.W * .85 && m.col[2] > m.W * .6, q + 'se desliza y tapa solo parte de la pantalla');
        await desliza(300, 60); ok(!(await mide()).col, q + 'el dedo hacia la izquierda la cierra'); await desliza(60, 300); m = await mide(); ok(m.col, q + 'el dedo hacia la derecha la abre');
        await p.touchscreen.tap(w - 20, h * .6); await p.waitForTimeout(450); ok(!(await mide()).col, q + 'tocar fuera la cierra'); await p.tap('.pj-asa'); await p.waitForTimeout(450); m = await mide();
      } else ok(m.col && m.col[0] === 0 && !m.asa && m.thr[0] >= m.col[2] - 1 && m.caja[0] >= m.col[2] - 1 && m.cab[0] >= m.col[2] - 1 && m.caja[2] <= m.W, q + 'siempre abierta, sin tapar la conversación');
      ok(m.n === 13 && !m.fuera.length && m.sx <= 0, q + 'los proyectos, con el nombre entero ' + m.fuera.join()); if (h > 700) ok(m.lista <= 1, q + 'la lista se ve entera');
      ok(m.eq && m.eq[3] <= m.H && m.eq[3] > m.H - 40 && m.eq[2] <= m.col[2], q + '«Equipo», abajo del todo');
      if (piel === 'b') ok(await p.evaluate(() => { const e = document.querySelector('.pj-eq .janus-team-panel'), s = getComputedStyle(e); return ![...(s.backgroundImage + s.boxShadow + getComputedStyle(document.querySelector('.pj-col')).borderRightColor).matchAll(/rgba?\((\d+), (\d+), (\d+)/g)].some(([, r, , a]) => +r > +a + 40); }), q + 'blanco y azul, sin dorado');
      await p.tap('.pjr[data-arg="rutago"]'); await p.waitForTimeout(500); m = await mide(); ok(m.on === 'RutaGo' && Boolean(m.col) === !pie && /RutaGo/.test(await p.locator('.chx-id').innerText()), q + 'se elige el proyecto ahí mismo' + (pie ? ' y la pestaña se cierra' : ''));
      await p.fill('#view .chx-c textarea', 'hola'); await p.waitForTimeout(150); ok(await p.evaluate(() => document.querySelector('#view .chx-c textarea').value === 'hola' && document.querySelector('.pj-eq .janus-team-panel')), q + 'se escribe y «Equipo» sigue en su sitio');
      if (pie) { await p.evaluate(() => document.activeElement.blur()); await p.tap('.pj-asa'); await p.waitForTimeout(450); } await p.tap('.pj-eq .janus-team-panel'); await p.locator('.janus-team-dialog[open]').waitFor(); ok(true, q + '«Equipo» abre su ventana'); await p.locator('.janus-team-dialog .jtp-dhead button').tap();
      if (pie) { await p.tap('.pj-asa'); await p.waitForTimeout(450); } await p.tap('.chx-m'); await p.waitForTimeout(400); ok(/Estado de Janus/.test(await p.locator('.chx-menu').innerText()) && await p.locator('.chx-menu [data-act="newChat"]').count() === 1, q + '«⋯» conserva estado, filtro y conversación nueva'); await foto('-menu');
      await p.evaluate(() => { location.hash = ''; }); await p.locator('#dash .jh-alerts>.janus-team-panel').waitFor(); ok(true, q + 'al volver, «Equipo» está al lado de «Redes»');
      ok(!err.length, q + 'sin errores ' + err.join('|')); await p.close();
    };
    const casos = [[1138, 712, 'a'], [1280, 800, 'b'], [932, 430, 'a'], [844, 390, 'b'], [430, 932, 'a'], [390, 760, 'b'], [800, 1180, 'a'], [1920, 1000, 'a'], [375, 667, 'a']];
    await Promise.all([0, 1, 2].map(async (n) => { for (let i = n; i < casos.length; i += 3) await uno(casos[i]); }));
    console.log(mal ? 'FALLAN ' + mal : 'SALA OK');
  } catch (e) { mal++; console.log('FALLO', e.message.slice(0, 700)); } finally { child?.kill(); await b.close(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(mal ? 1 : 0); }
})();
