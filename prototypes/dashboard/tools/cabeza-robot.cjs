'use strict';
/* Los nueve gestos de la cabeza del robot de Janus, en una imagen de 3×3 celdas para lego/janus-activity.
 * Parte de la cabeza dorada que ya usa el producto (lego/janus-gold/assets/obj/bot.webp, la de «Estado de Janus») y solo
 * cambia lo que enseña su visor: ojos y boca de la misma luz ámbar. Si cambia el robot, se vuelve a ejecutar.
 *   NODE_PATH=$(npm root -g) SHARP_MODULE=<ruta de sharp> node tools/cabeza-robot.cjs [salida.webp]
 * El orden de las celdas es el de GESTO en janus-activity.js. */
const { chromium } = require('playwright'), { join } = require('node:path');
const sharp = require(process.env.SHARP_MODULE || 'sharp');
const here = (p) => join(__dirname, '..', p), CELL = 264, K = 900; // las medidas de abajo están en un lienzo de 900
(async () => {
  const base = 'data:image/png;base64,' + (await sharp(here('lego/janus-gold/assets/obj/bot.webp')).resize(K, K, { kernel: 'lanczos3' }).sharpen({ sigma: 2.2, m1: .4, m2: 1.1 }).png().toBuffer()).toString('base64');
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] }), page = await browser.newPage();
  const shots = await page.evaluate(async ({ base, K }) => {
    const robot = new Image(); robot.src = base; await robot.decode();
    const AMBAR = ['#FFF3A0', '#FFB21E'], AZUL = ['#D6E8FF', '#4E8DFF'];
    // El visor mira un poco a su derecha: el ojo de ese lado se ve más estrecho, igual que en el original.
    const EYES = [{ x: 404, y: 578, w: 1 }, { x: 660, y: 569, w: .8 }], MOUTH = { x: 540, y: 690, tilt: -.035 };
    const cells = [
      { eye: 'o', mouth: 'smile' }, { eye: 'shut', mouth: 'smile' }, { eye: 'o', mouth: 'half' }, { eye: 'o', mouth: 'open' },
      { eye: 'joy', mouth: 'laugh', y: 8 }, { eye: 'think', mouth: 'side', turn: -.09 }, { eye: 'sad', mouth: 'frown', turn: .07, color: AZUL }, { eye: 'wow', mouth: 'ooh' }, { eye: 'firm', mouth: 'line' },
    ];
    const blank = document.createElement('canvas'); blank.width = blank.height = K; const b = blank.getContext('2d'); b.drawImage(robot, 0, 0);
    // Visor apagado: se tapa la expresión fija con el negro del propio cristal, con borde difuso.
    const off = (x, y, rx, ry) => { b.save(); b.translate(x, y); b.scale(rx, ry); const g = b.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(9,6,4,1)'); g.addColorStop(.74, 'rgba(9,6,4,1)'); g.addColorStop(1, 'rgba(9,6,4,0)'); b.fillStyle = g; b.beginPath(); b.arc(0, 0, 1, 0, 7); b.fill(); b.restore(); };
    off(408, 588, 122, 118); off(657, 578, 92, 112); off(538, 686, 116, 66); off(535, 610, 120, 90);
    const oval = (c, rx, ry, dx = 0, dy = 0) => { c.beginPath(); c.ellipse(dx, dy, rx, ry, 0, 0, 7); c.fill(); };
    const arc = (c, w, h, t) => { c.lineWidth = t; c.lineCap = 'round'; c.beginPath(); c.moveTo(-w, 0); c.quadraticCurveTo(0, h * 2, w, 0); c.stroke(); };
    const eye = { // s: −1 ojo izquierdo de la imagen, 1 el derecho
      o: (c) => oval(c, 64, 68), wow: (c) => oval(c, 76, 88), joy: (c) => { c.translate(0, 26); arc(c, 60, -40, 27); }, shut: (c) => { c.translate(0, 8); arc(c, 58, 13, 17); },
      think: (c, s) => { c.beginPath(); c.rect(-120, s < 0 ? -34 : -140, 240, 260); c.clip(); oval(c, s < 0 ? 58 : 66, s < 0 ? 60 : 70, 14, -20); },
      sad: (c, s) => { c.beginPath(); c.moveTo(-130, s < 0 ? 30 : -78); c.lineTo(130, s < 0 ? -78 : 30); c.lineTo(130, 140); c.lineTo(-130, 140); c.clip(); oval(c, 62, 62, 0, 10); },
      firm: (c) => { c.beginPath(); c.rect(-120, -26, 240, 160); c.clip(); oval(c, 64, 62, 0, 0); },
    };
    const bowl = (c, w, up, down) => { c.beginPath(); c.moveTo(-w, 0); c.quadraticCurveTo(0, up * 2, w, 0); c.quadraticCurveTo(w * .8, down * 1.25, 0, down * 1.25); c.quadraticCurveTo(-w * .8, down * 1.25, -w, 0); c.closePath(); c.lineJoin = 'round'; c.lineWidth = 12; c.fill(); c.stroke(); };
    const mouth = {
      smile: (c) => { c.translate(0, -6); arc(c, 58, 21, 18); }, half: (c) => { c.translate(0, -14); bowl(c, 48, 5, 34); }, open: (c) => { c.translate(0, -26); bowl(c, 56, 3, 68); }, laugh: (c) => { c.translate(0, -30); bowl(c, 84, 10, 62); },
      side: (c) => { c.translate(16, 2); c.rotate(-.12); arc(c, 34, 0, 17); }, frown: (c) => { c.translate(0, 14); arc(c, 52, -19, 18); }, ooh: (c) => oval(c, 30, 38, 0, 4), line: (c) => arc(c, 46, 0, 18),
    };
    return cells.map((g) => {
      const cv = document.createElement('canvas'), light = document.createElement('canvas'); cv.width = cv.height = light.width = light.height = K; const c = cv.getContext('2d'), l = light.getContext('2d'), [core, halo] = g.color || AMBAR;
      l.fillStyle = l.strokeStyle = core;
      EYES.forEach((e, i) => { l.save(); l.translate(e.x, e.y); l.scale(e.w, 1); eye[g.eye](l, i ? 1 : -1); l.restore(); });
      l.save(); l.translate(MOUTH.x, MOUTH.y); l.rotate(MOUTH.tilt); mouth[g.mouth](l); l.restore();
      c.translate(K / 2, K * .62); c.rotate(g.turn || 0); c.translate(-K / 2, -K * .62); c.drawImage(blank, 0, 0);
      for (const [blur, alpha] of [[46, .75], [20, .9]]) { c.save(); c.globalAlpha = alpha; c.shadowColor = halo; c.shadowBlur = blur; c.drawImage(light, 0, 0); c.restore(); } // resplandor sobre el cristal
      c.drawImage(light, 0, 0); return cv.toDataURL('image/png');
    });
  }, { base, K });
  await browser.close();
  const cut = { left: 34, top: 30, width: 836, height: 836 };
  const tiles = await Promise.all(shots.map(async (s, i) => ({ left: (i % 3) * CELL, top: Math.floor(i / 3) * CELL, input: await sharp(Buffer.from(s.split(',')[1], 'base64')).extract(cut).resize(CELL, CELL, { kernel: 'lanczos3' }).png().toBuffer() })));
  const out = process.argv[2] || here('lego/janus-activity/assets/cabeza.webp');
  await sharp({ create: { width: CELL * 3, height: CELL * 3, channels: 4, background: '#0000' } }).composite(tiles).webp({ quality: 88, alphaQuality: 95 }).toFile(out); console.log(out);
})();
