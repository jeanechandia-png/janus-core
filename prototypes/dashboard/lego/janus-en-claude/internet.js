'use strict';
/* ---- Internet, por Claude, con sus fuentes a la vista ---- */
const ecHttps = (u) => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch (_) { return ''; } };
async function ecWeb(prompt) {
  const sample = await ecUse('sample'); if (!sample) { const e = new Error('Sin Claude'); e.code = 'server_unavailable'; throw e; }
  if (typeof sample.limits === 'function' && !(await sample.limits().catch(() => null))?.webSearch) { const e = new Error('Sin búsqueda'); e.code = 'not_granted'; throw e; }
  // Sin límite, una búsqueda que no vuelve dejaba el clima en «…» para siempre (foto de Jean, 28-12-2026).
  const r = await Promise.race([sample(prompt, { webSearch: true, modelTier: 'default' }), ecWait(90000).then(() => { const e = new Error('Tarda demasiado'); e.code = 'server_unavailable'; throw e; })]); EC.web = true;
  return { text: String(r.text || ''), sources: (r.sources || []).map((s) => ({ url: ecHttps(s.url), title: String(s.title || '').slice(0, 120) })).filter((s) => s.url) };
}
function ecJson(text) { const a = text.search(/[[{]/), z = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']')); return JSON.parse(text.slice(a, z + 1)); }
const ecNum = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v) : null);
// Su sitio, sin preguntar ni elegir ciudad (Jean, 27-12-2026). Solo cambia si él le dice a Janus que está en otro lugar.
const ecPlace = () => ecKeep.get('lugar', '__CLIMA_LUGAR_CLAUDE__'.startsWith('__') ? '' : '__CLIMA_LUGAR_CLAUDE__');
if (EC.wx.data && (EC.wx.data.place !== ecPlace() || !EC.wx.data.parts)) EC.wx = { data: null };
const ecWeather = (force) => ecLoad('wx', 90, async () => {
  const place = ecPlace(); if (!place) return null;
  const r = await ecWeb('Busca en Internet el tiempo actual y el pronóstico para ' + place + ' (Países Bajos) hoy, ' + ecDay() + ', y los tres días siguientes. De hoy da también la mañana (6-12 h), la tarde (12-18 h) y la noche (18-24 h), leídas de la previsión por horas o por partes del día: temperatura más alta del tramo, probabilidad de lluvia y estado. Usa servicios meteorológicos (KNMI, Buienradar, Weeronline, Weerplaza…). Viento y rachas en km/h. Si un dato no aparece en las fuentes, pon null: no lo calcules ni lo inventes.\nDevuelve solo JSON: {"temp":n|null,"sensacion":n|null,"estado":"soleado|parcial|nublado|lluvia|tormenta|nieve|niebla"|null,"viento":n|null,"rachas":n|null,"lluvia":n|null,"min":n|null,"max":n|null,"partes":{"manana":{"temp":n|null,"lluvia":n|null,"estado":"…"|null},"tarde":{…},"noche":{…}},"dias":[{"fecha":"AAAA-MM-DD","min":n|null,"max":n|null,"lluvia":n|null,"rachas":n|null,"estado":"…"|null}],"fuente":{"nombre":"…","url":"https://…"}}');
  const j = ecJson(r.text), day = (d) => ({ min: ecNum(d.min, -40, 50), max: ecNum(d.max, -40, 50), rain: ecNum(d.lluvia, 0, 100), gust: ecNum(d.rachas, 0, 200), sky: String(d.estado || '') });
  const src = j.fuente && ecHttps(j.fuente.url) ? { name: String(j.fuente.nombre || '').slice(0, 40), url: ecHttps(j.fuente.url) } : r.sources[0] ? { name: r.sources[0].title.slice(0, 40), url: r.sources[0].url } : null;
  const out = { place, temp: ecNum(j.temp, -40, 50), feel: ecNum(j.sensacion, -50, 55), wind: ecNum(j.viento, 0, 200), ...day({ ...j, estado: j.estado }), parts: Object.fromEntries(['manana', 'tarde', 'noche'].map((k) => { const x = (j.partes && j.partes[k]) || {}; return [k, { t: ecNum(x.temp, -40, 50), rain: ecNum(x.lluvia, 0, 100), sky: String(x.estado || '') }]; })), days: (Array.isArray(j.dias) ? j.dias : []).filter((d) => d && /^\d{4}-\d\d-\d\d$/.test(d.fecha) && d.fecha > ecDay()).slice(0, 4).map((d) => ({ date: d.fecha, ...day(d) })), src };
  if (!src || (out.temp == null && out.max == null)) { const e = new Error('Sin datos comprobables'); e.code = 'upstream_error'; throw e; }
  ecKeep.set('wx', { data: out, at: Date.now() }); return out;
}, force);
const ecWind = () => { const w = EC.wx.data; if (!w) return null; const all = [{ when: ecT('hoy', 'vandaag'), gust: Math.max(w.gust || 0, w.wind || 0) }, ...w.days.map((d) => ({ when: ecDayName(d.date), gust: d.gust || 0 }))]; return all.find((x) => x.gust >= 35) || null; };
const ecDayName = (iso) => { const n = Math.round((new Date(iso + 'T12:00:00Z') - new Date(ecDay() + 'T12:00:00Z')) / 864e5); return n === 0 ? ecT('hoy', 'vandaag') : n === 1 ? ecT('mañana', 'morgen') : new Date(iso + 'T12:00:00Z').toLocaleDateString(ecT('es-ES', 'nl-NL'), { weekday: 'long', day: 'numeric', ...(n > 6 ? { month: 'long' } : {}), timeZone: 'UTC' }); };
