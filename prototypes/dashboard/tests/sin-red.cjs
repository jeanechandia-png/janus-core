// Internet va y viene: lo último leído del tiempo sigue en pantalla con su hora, y al volver la red se pone al día solo.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const path = require('path'), fails = [], ok = (v, name) => { console.log((v ? 'ok ' : 'FALLO ') + name); if (!v) fails.push(name); };
const start = new Date(); start.setHours(0, 0, 0, 0);
const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString();
const days = [...Array(16)].map((_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return iso(d).slice(0, 10); }), hours = days.flatMap((d) => [...Array(24)].map((_, h) => d + 'T' + String(h).padStart(2, '0') + ':00'));
let gust = 12;
const forecast = (t) => { const H = { time: hours, temperature_2m: hours.map(() => t), wind_gusts_10m: hours.map(() => gust) }, D = { time: days, weather_code: days.map(() => 1), temperature_2m_max: days.map(() => t + 2), temperature_2m_min: days.map(() => t - 2), precipitation_probability_max: days.map(() => 5), wind_speed_10m_max: days.map(() => 9), sunrise: days.map((d) => d + 'T08:40'), sunset: days.map((d) => d + 'T16:30') };
  return { utc_offset_seconds: -start.getTimezoneOffset() * 60, hourly: H, daily: D, current: { time: iso(new Date()).slice(0, 16), temperature_2m: t, apparent_temperature: t, weather_code: 1, wind_speed_10m: 9, wind_direction_10m: 90, wind_gusts_10m: 12, is_day: 1 } }; };
(async () => {
  const b = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 1600, height: 737 }, locale: 'es-ES' }), p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await ctx.addInitScript(() => sessionStorage.setItem('janus.greeted', '1'));
  let net = true, t = 11; await ctx.route(/^https?:/, (r) => (net && /open-meteo/.test(r.request().url()) ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify(forecast(t)) }) : r.abort()));
  const home = 'file://' + path.join(__dirname, '../dist/Janus-B-Platino-interactivo.html'), card = () => p.locator('[data-home-card="clima"], .jh-card').filter({ has: p.locator('.jh-wx,.jh-empty') }).first().innerText();
  const until = async (re) => { for (let i = 0; i < 40; i++) { const text = await card().catch(() => ''); if (re.test(text)) return text; await p.waitForTimeout(100); } return card().catch(() => ''); };
  await p.goto(home); let text = await until(/11°/); ok(/11°/.test(text) && !/Sin internet/.test(text), 'con internet enseña la lectura de ahora');
  net = false; await p.reload(); text = await until(/Sin internet/); ok(/11°/.test(text) && /Sin internet · guardado \d\d:\d\d/.test(text), 'sin internet y recién abierto sigue la última lectura, con su hora: ' + text.replace(/\n+/g, ' '));
  await p.evaluate(() => { location.hash = '#clima'; }); await p.waitForTimeout(400); let view = await p.locator('#view').innerText(); for (let i = 0; i < 6 && await p.locator('#view [data-pt-mas]').isVisible(); i++) { await p.locator('#view [data-pt-mas]').click(); await p.waitForTimeout(150); view += '\n' + await p.locator('#view').innerText(); } // lo demás, tras «Más» ok(/Sin internet · guardado/i.test(view) && !/EJEMPLO/.test(view) && /15 días|16 días/i.test(view), 'la pestaña Clima tampoco vuelve al ejemplo');
  net = true; t = 7; await p.evaluate(() => { location.hash = ''; window.dispatchEvent(new Event('online')); }); text = await until(/7°/); ok(/7°/.test(text) && !/Sin internet/.test(text), 'al volver internet se actualiza solo');
  // Guardado de hace tres días: se ven los días que quedan, y la medición vieja no pasa por actual.
  net = false; await p.evaluate(() => { const v = JSON.parse(localStorage.getItem('janus.wx.last')), back = (s) => { const d = new Date(s.slice(0, 10) + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 3); return d.toISOString().slice(0, 10) + s.slice(10); }; for (const k of ['sunrise', 'sunset', 'time']) v.j.daily[k] = v.j.daily[k].map(back); v.j.hourly.time = v.j.hourly.time.map(back); v.j.current.temperature_2m = 40; v.at -= 3 * 86400000; localStorage.setItem('janus.wx.last', JSON.stringify(v)); });
  await p.reload(); text = await until(/Sin internet/); ok(/7°/.test(text) && !/40°/.test(text) && /guardado \d\d\/\d\d /.test(text), 'tres días sin internet: previsión de hoy y fecha de la lectura');
  // Viento para la carpa: lo explica la pestaña Clima, arriba del todo.
  net = true; gust = 47; await p.evaluate(() => localStorage.removeItem('janus.wx.last'));
  for (const [width, height] of [[1600, 737], [1280, 800], [800, 1000]]) { // orden del 27-12-2026: en la portada de la tablet, solo la lluvia; ni rachas ni carpa
    await p.setViewportSize({ width, height }); await p.goto(home); await p.reload(); await until(/11°|7°/);
    ok(await p.locator('.jh-wx .wx-air').isVisible() && !(await p.locator('.jh-wind').isVisible()) && !/Rachas/.test(await card()), 'portada solo con la lluvia a ' + width + '×' + height);
  }
  await p.setViewportSize({ width: 1600, height: 737 }); await p.evaluate(() => { location.hash = '#clima'; }); await p.waitForTimeout(500);
  ok(await p.locator('#view .wxtent').evaluate((e) => /Recoge la carpa/.test(e.textContent) && e.getBoundingClientRect().top < 200).catch(() => false), 'Clima enseña «Viento y carpa» sin bajar');
  ok(!errs.length, 'sin errores ' + errs.slice(0, 2).join(' | '));
  await b.close(); console.log(fails.length ? 'FALLOS: ' + fails.length : 'TODO BIEN'); process.exit(fails.length ? 1 : 0);
})();
