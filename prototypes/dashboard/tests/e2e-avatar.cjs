'use strict';
// La cabeza dorada de Janus en teléfono, tablet y computador: única figura, emociones distintas, giro completo con el dedo y explosión con fuego vivo.
// Uso: PLAYWRIGHT_MODULE=… [SHOTS=carpeta] [SOLO=telefono] node tests/e2e-avatar.cjs   (necesita dist de las dos pieles)
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const path = require('path'), fs = require('fs'), SHOTS = process.env.SHOTS || '';
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ ') + m); };
const PANTALLAS = [['telefono', 390, 844, true], ['telefono-tumbado', 844, 390, true], ['tablet', 1280, 800, true], ['tablet-vertical', 800, 1280, true], ['computador', 1536, 864, false]];
/** Colores de la cara y del entorno, leídos del propio lienzo. */
const mide = (p, sel) => p.evaluate((s) => {
  const el = document.querySelector(s + ' .jh3'), c = el && el.querySelector('canvas'); if (!c || c.width < 60) return null;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let luz = 0, rojo = 0, tot = 0, hash = 0, sx = 0, sy = 0, sxx = 0, syy = 0, y3 = 0;
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; tot++; const r = d[i], g = d[i + 1], b = d[i + 2]; if (r > 235 && g > 215 && b < 200) { const n = i / 4, x = n % c.width / c.width, y = (n / c.width | 0) / c.width; luz++; sx += x; sy += y; sxx += x * x; syy += y * y; y3 += y * y * y; } if (r > 225 && g > 75 && g < 150 && b < 80) rojo++; if (i % 1012 === 0) hash = (hash * 31 + r + g + b) | 0; }
  // La forma de lo encendido (cantidad, ancho, alto y reparto arriba/abajo), sin que cuente dónde está la cabeza.
  const k = luz || 1, mx = sx / k, my = sy / k, dx = Math.sqrt(sxx / k - mx * mx), dy = Math.sqrt(syy / k - my * my), forma = [luz / tot, dx, dy, (y3 / k - 3 * my * dy * dy - my * my * my) / (dy * dy * dy || 1) / 10].map((v) => +v.toFixed(4));
  return { w: c.width, tot, luz, rojo, hash, forma, g: el.dataset.g, yaw: JanusHead(), aura: !!el.querySelector('.jh3-aura') };
}, sel);
(async () => {
  const br = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  // De dos en dos: sin tarjeta gráfica, cinco cabezas 3D a la vez dejan sin turno a los clics (CI, 27-12-2026).
  const cola = PANTALLAS.filter((x) => !process.env.SOLO || x[0] === process.env.SOLO), pantalla = async ([nom, w, h, touch]) => {
    const skin = (process.env.PIEL || (nom.includes('-') ? 'b' : 'a')) === 'b' ? 'B-Platino' : 'A-Obsidiana', F = 'file://' + path.join(__dirname, '../dist/Janus-' + skin + '-interactivo.html'), t = (m) => '[' + nom + ' · ' + skin[0] + '] ' + m;
    const ctx = await br.newContext({ viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1 }); await ctx.route(/^https?:/, (r) => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(20000); const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
    await p.addInitScript(() => { window.JanusHead = () => window.JanusActivity.head.yaw(); });
    await p.goto(F + '#trabajo'); await p.locator('#view .chx,#view .sala').first().waitFor(); if (await p.locator('.chx-m').count()) await p.locator('.chx-m').click(); await p.locator('#view .j3head .jh3 canvas').waitFor(); await p.waitForTimeout(1500);
    const sala = '#view .jsp', a = await mide(p, sala); ok(a && a.luz > 40 && a.rojo < 12, t('la cabeza se ve, con ojos y boca en luz dorada y sin rojo ' + JSON.stringify(a)));
    ok(await p.evaluate(() => ![window.Janus3D, window.JanusNexo3D, window.JanusCreatures3D, window.JanusStage3D, window.JanusCreatureSlot, window.Companion].some(Boolean) && !document.querySelector('[data-3d],[data-go="companero"]')), t('ni otros robots ni criaturas'));
    await p.locator('#view .avopen .btn').click(); await p.locator('.av-win .avchip').first().waitFor();
    ok(await p.evaluate(() => { const v = document.querySelector('.av-win'); return v.scrollWidth <= v.clientWidth + 1 && !v.querySelector('input[type=file]') && v.querySelectorAll('[data-act="voiceSet"]').length === 2; }), t('la ventana no se desplaza de lado, ofrece las dos voces y ningún otro personaje'));
    const caras = []; let previa = 0; for (const m of ['contento', 'triste', 'enojado', 'sorprendido', 'pensativo']) { await p.locator('.av-win [data-arg="' + m + '"]').click(); let x; for (let i = 0; i < 24; i++) { await p.waitForTimeout(i ? 250 : 700); x = await mide(p, '.av-win'); if (x.g === m && x.hash !== previa) break; } previa = x.hash; caras.push([m, x.forma]); /* se mide cuando el gesto ya está dibujado, tarde lo que tarde el equipo */ ok(x.rojo < Math.max(12, x.tot / 1000) && x.g === m, /* sombras de bronce: menos del 0,1 %; la explosión pasa del 4 % */ t(m + ': ' + JSON.stringify(x))); }
    const pares = caras.flatMap(([a, f], i) => caras.slice(i + 1).map(([b, g]) => [a + '/' + b, +Math.max(...f.map((v, j) => Math.abs(v - g[j]))).toFixed(4)])).sort((a, b) => a[1] - b[1]);
    ok(caras.length === 5 && pares[0][1] > .001, t('cada emoción cambia la cara; las dos más parecidas: ' + pares[0]));
    await p.evaluate(() => { const v = window.JanusGiro = { max: 0 }; setInterval(() => { v.max = Math.max(v.max, Math.abs(JanusHead())); }, 16); });
    await p.locator('.av-win [data-arg="explosion"]').click(); await p.evaluate(() => JanusActivity.head.mood('explosion', 900000)); await p.locator('.av-win .jh3-aura').waitFor(); const giro = []; for (let i = 0; i < 60 && (i < 8 || Math.abs(giro.at(-1)) > 25); i++) { await p.waitForTimeout(250); giro.push(Math.round(await p.evaluate(() => JanusHead()))); }
    const tope = await p.evaluate(() => Math.round(JanusGiro.max)); ok(tope > 120, t('la explosión empieza con una vuelta entera ' + tope + ' ' + giro.join()));
    const f1 = await mide(p, '.av-win'); ok(f1.aura && f1.rojo > 60, t('explosión: aura y ojos naranja rojizo ' + JSON.stringify(f1)));
    const fuego = () => p.evaluate(() => { const c = document.querySelector('.av-win .jh3-aura'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0, k = 0; for (let i = 0; i < d.length; i += 164) { k = (k * 31 + d[i] + d[i + 3]) | 0; n += d[i + 3] > 120; } return { k, n }; });
    const q = [await fuego()]; for (let i = 0; i < 24 && new Set(q.map((x) => x.k)).size < 4; i++) { await p.waitForTimeout(200); q.push(await fuego()); } ok(new Set(q.map((x) => x.k)).size >= 4 && q[0].n > 40, t('las llamas se mueven sin parar ' + JSON.stringify(q)));
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, 'explosion-' + nom + '.png') }); }
    await p.evaluate(() => JanusActivity.head.mood('atento', 900000)); await p.locator('.av-win .jh3-aura').waitFor({ state: 'detached' }); await p.waitForTimeout(600); const calm = await mide(p, '.av-win'); ok(!calm.aura && calm.rojo < 12, t('al terminar vuelve al dorado y el fuego se apaga'));
    await p.evaluate(() => document.querySelector('.av-win .jh3').scrollIntoView({ block: 'center' })); await p.waitForTimeout(300); const box = await p.locator('.av-win .jh3').boundingBox(), y = box.y + box.height * .6, giros = []; await p.mouse.move(box.x + 8, y); await p.mouse.down();
    for (let i = 1; i <= 12; i++) { await p.mouse.move(box.x + 8 + (box.width - 16) * i / 12, y); await p.waitForTimeout(50); giros.push(Math.round((await mide(p, '.av-win')).yaw)); }
    const lejos = giros.at(-1); await p.mouse.up(); ok(Math.max(...giros.map(Math.abs)) > 120, t('se gira con el dedo hasta verla por detrás ' + giros.join()));
    if (await p.evaluate(() => !!JanusActivity.head.pose())) await p.waitForFunction(() => JanusCabeza.lista(), null, { timeout: 60000 }).catch(async () => ok(false, t('la cabeza libre queda lista ' + await p.evaluate(() => JanusCabeza.fallo || 'sin respuesta'))));
    if (await p.evaluate(() => !!JanusActivity.head.pose())) for (const [n, dx, dy] of [['arriba', 0, -70], ['abajo', 0, 70], ['en diagonal', 55, -55]]) {
      await p.waitForFunction(() => JanusActivity.head.pose().libre < 8); // cada giro se mide desde el frente, no a mitad de la vuelta del anterior
      await p.evaluate(() => { document.querySelector('.av-win .jh3').scrollIntoView({ block: 'center' }); }); const c = await p.locator('.av-win .jh3').boundingBox(), x0 = c.x + c.width / 2, y0 = c.y + c.height * .6, antes = await p.evaluate(() => JanusActivity.head.pose()); await p.mouse.move(x0, y0); await p.mouse.down(); let lib = 0, cab = 0;
      for (let i = 1; i <= 6; i++) { await p.mouse.move(x0 + dx * i / 6, y0 + dy * i / 6); await p.waitForTimeout(60); const q = await p.evaluate(() => JanusActivity.head.pose()); lib = Math.max(lib, q.libre); cab = Math.max(cab, Math.abs(q.cabeceo - antes.cabeceo)); }
      await p.mouse.up(); ok(lib > 40 && cab > 25, t('gira también hacia ' + n + ': ' + Math.round(lib) + '°, cabeceo ' + Math.round(cab) + '°'));
    }
    ok(await p.locator('.av-win').count() === 1, t('girar no abre ni cierra nada')); let back; for (let i = 0; i < 40; i++) { await p.waitForTimeout(i ? 250 : 1500); back = await mide(p, '.av-win'); if (Math.abs(back.yaw) < 40) break; } ok(Math.abs(back.yaw) < 40 && lejos !== back.yaw, t('al soltarla vuelve a mirar de frente ' + Math.round(back.yaw)));
    await p.keyboard.press('Escape'); await p.waitForTimeout(500); ok(await p.locator('.av-win').count() === 0, t('se cierra'));
    await p.evaluate(() => { location.hash = '#companero'; }); await p.waitForTimeout(700); ok(await p.evaluate(() => !document.querySelector('#view .vb-companero') && (document.querySelector('#view:not([hidden]) .vb') || document.querySelector('.jh-shell')) !== null), t('un enlace antiguo a las criaturas no deja la pantalla vacía'));
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), t('sin desplazamiento lateral')); ok(!errs.length, t('sin errores ' + errs.join(' | '))); await ctx.close();
  };
  await Promise.all([0, 1].map(async () => { for (let x; (x = cola.shift());) await pantalla(x); }));
  await br.close(); console.log(bad ? '\nFALLAN ' + bad : '\nCABEZA DE JANUS: TODO OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
