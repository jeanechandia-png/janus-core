// La portada cabe ENTERA en la pantalla de la tablet con cualquier zoom del navegador, nada obliga a deslizar de lado,
// y los dos micrófonos hacen su trabajo: Dictar escribe sin enviar; Hablar con Janus escucha, contesta y vuelve a escuchar.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const path = require('path'), fails = [], ok = (v, name) => { console.log((v ? 'ok ' : 'FALLO ') + name); if (!v) fails.push(name); };
const file = (skin) => 'file://' + path.join(__dirname, '../dist/' + (skin === 'a' ? 'Janus-A-Obsidiana' : 'Janus-B-Platino') + '-interactivo.html');
// Ventana real de una tablet de 1280×~590 a 67, 75, 80, 90 y 100 %, y de pie.
const SIZES = [[1910, 880], [1707, 787], [1600, 737], [1422, 655], [1280, 590], [1280, 560], [1194, 834], [800, 1055], [1194, 1575]];
const TABS = ['trabajo', 'clima', 'dia', 'familia', 'planes', 'prioridades', 'janus', 'ingresos', 'pagos', 'redes', 'solicitudes', 'correo', 'archivos', 'clientes', 'chatbots', 'casa'];
const lateral = () => { const bad = []; if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('página');
  document.querySelectorAll('.stage *').forEach((e) => { if (e.offsetParent && /auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 2) bad.push(String(e.className).slice(0, 30)); }); return bad; };
(async () => {
  const b = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--no-sandbox'] });
  await Promise.all(['a', 'b'].map(async (skin) => {
    const ctx = await b.newContext({ viewport: { width: 1600, height: 737 }, hasTouch: true, locale: 'es-ES' });
    await ctx.addInitScript(() => {
      sessionStorage.setItem('janus.greeted', '1'); window.__sr = [];
      window.SpeechRecognition = window.webkitSpeechRecognition = class {
        start() { this.on = true; window.__sr.push(this); } stop() { this.end(); }
        abort() { if (this.on) { this.on = false; setTimeout(() => { this.onerror?.({ error: 'aborted' }); this.onend?.(); }); } }
        end() { this.on = false; this.onend?.(); }
        say(...parts) { this.onresult?.({ resultIndex: 0, results: parts.map((t) => Object.assign([{ transcript: t }], { isFinal: true })) }); }
      };
    });
    const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(String(e))); await p.route(/^https?:/, (r) => r.abort());
    await p.goto(file(skin)); await p.locator('.jh-shell').waitFor();
    for (const [width, height] of SIZES) {
      await p.setViewportSize({ width, height }); await p.waitForTimeout(600);
      const m = await p.evaluate(() => {
        const stage = document.querySelector('.stage'), box = (e) => e.getBoundingClientRect();
        const cut = [...document.querySelectorAll('.jh-header button,.jh-hero,.jh-chat [data-act],.jh-presence button,.jh-card,.jh-detail,.jh-nav>*')].filter((e) => { const r = box(e); return r.width && (r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.top < -1 || r.left < -1); }).map((e) => e.textContent.trim().slice(0, 20));
        const text = [...document.querySelectorAll('.jh-cta>span,.jh-card h2')].filter((e) => e.offsetParent && e.scrollWidth > e.parentElement.clientWidth + 2).map((e) => e.textContent.trim());
        const small = [...document.querySelectorAll('.jh-nav>*,.jh-presence>.b3d,.jh-send')].filter((e) => box(e).height < 38).length;
        return { extra: Math.max(stage.scrollHeight - stage.clientHeight, document.documentElement.scrollHeight - innerHeight), blank: innerHeight - box(document.querySelector('.jh-nav')).bottom, cut, text, small };
      });
      ok(m.extra <= 1 && m.blank < 30 && !m.cut.length && !m.text.length && !m.small && !(await p.evaluate(lateral)).length, `${skin} ${width}×${height}: portada entera, sin deslizar ni cortar ${JSON.stringify(m)}`);
    }
    for (const [width, height] of [[1600, 737], [1280, 590], [800, 1055]]) {
      await p.setViewportSize({ width, height }); const bad = [];
      for (const tab of TABS) { await p.evaluate((t) => { location.hash = '#' + t; }, tab); await p.waitForTimeout(140); const l = await p.evaluate(lateral); if (l.length) bad.push(tab + ': ' + l.join(', ')); }
      ok(!bad.length, `${skin} ${width}×${height}: ninguna pestaña se desliza de lado ${bad.join(' | ')}`);
    }
    await p.setViewportSize({ width: 1600, height: 737 }); await p.evaluate(() => { location.hash = ''; }); await p.locator('.jh-shell').waitFor();
    const mic = p.locator('.jh-shell .jh-mic'), box = p.locator('.jh-shell textarea[data-f=msg]'), live = () => p.evaluate(() => window.__sr.filter((r) => r.on).length);
    const speak = (...t) => p.evaluate((t) => window.__sr.filter((r) => r.on).at(-1).say(...t), t), end = (error) => p.evaluate((error) => { const r = window.__sr.filter((x) => x.on).at(-1); if (error) r.onerror({ error }); r.end(); }, error);
    await mic.click(); await speak('compra', 'compra pan'); ok(await box.inputValue() === 'compra pan', skin + ': dictar escribe mientras hablas y no repite palabras');
    ok(await p.locator('.jh-shell .jh3:visible').count() === 1 && await p.locator('.jh-robot .jh3').isVisible(), skin + ': la cabeza de Janus se ve mientras escucha');
    await end('aborted'); await p.waitForTimeout(400); ok(await live() === 1 && !(await p.locator('.jh-shell .mmsg').count()), skin + ': «aborted» no se enseña y sigue escuchando');
    await speak('y leche'); ok(await box.inputValue() === 'compra pan y leche', skin + ': la frase siguiente se suma');
    await mic.click(); ok(await live() === 0 && await box.inputValue() === 'compra pan y leche' && !(await p.locator('.jh-thread .msg.me').count()), skin + ': segundo toque para, conserva el texto y no envía nada');
    await box.fill('');
    await p.locator('.jh-shell .jh-robot').click(); ok(await live() === 1 && await p.locator('.jh-shell .talk.on').count() === 1, skin + ': tocar a Janus empieza a hablar con él');
    await speak('qué tengo hoy'); await p.waitForTimeout(1900); ok(await p.locator('.jh-thread .msg.me').count() >= 1, skin + ': al callar, lo dicho se envía solo');
    ok(await p.waitForFunction(() => window.__sr.filter((r) => r.on).length === 1 && document.querySelectorAll('.jh-thread .msg').length >= 2, null, { timeout: 15000 }).then(() => true, () => false), skin + ': contesta y vuelve a escuchar');
    await p.locator('.jh-shell .talk').click(); ok(await live() === 0, skin + ': otro toque apaga el micrófono');
    await mic.click(); await end('not-allowed'); ok(/Permisos/.test(await p.locator('.jh-shell .mmsg').textContent()), skin + ': permiso negado se explica en claro');
    ok(!errs.length, skin + ': sin errores JS ' + errs.join('|')); await ctx.close();
  }));
  await b.close(); if (fails.length) { console.error('JANUS portada: ' + fails.length + ' fallo(s)'); process.exit(1); }
})();
