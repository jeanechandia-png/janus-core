'use strict';
/* ===== Janus dentro de claude.ai (la página que Jean abre en el iPhone) =====
 * Solo entra con `node build.cjs --claude`. El mismo dashboard, con datos reales: Gmail y Google Calendar de quien mira
 * (con su permiso, desde sus conectores) y Claude para conversar, resumir y buscar en Internet.
 * Va el primero: el resto del dashboard pide sus datos a /api/… y aquí se contesta desde esas fuentes.
 * Nada privado se escribe en la página; lo leído queda en este aparato. Lo que solo sabe la tablet se dice, no se inventa. */
// El iPhone puede vaciar o negar el almacén con la página abierta: lo escrito vive también en memoria. Sin esto, Hablar y Sala desaparecían (foto de Jean, 28-12-2026).
const safeStore = (name) => {
  const m = new Map(), s = () => window[name];
  return {
    getItem: (k) => { let v = null; try { v = s().getItem(k); } catch (_) { /* negado: queda la memoria */ } return v == null ? (m.has(k) ? m.get(k) : null) : v; },
    setItem: (k, v) => { m.set(k, String(v)); try { s().setItem(k, String(v)); } catch (_) { /* negado o lleno */ } },
    removeItem: (k) => { m.delete(k); try { s().removeItem(k); } catch (_) { /* negado */ } },
  };
};
const localStorage = safeStore('localStorage'), sessionStorage = safeStore('sessionStorage');
(() => { const m = document.createElement('meta'); m.name = 'janus-runtime'; m.content = 'core'; document.head.appendChild(m); sessionStorage.setItem('janus.founder.session', 'en-claude'); document.documentElement.dataset.enClaude = '1'; })();

const EC_TZ = 'Europe/Amsterdam', EC_MIN = 60000;
const ecKeep = {
  get: (k, d) => { try { const v = JSON.parse(localStorage.getItem('janus.ec.' + k)); return v == null ? d : v; } catch (_) { return d; } },
  set: (k, v) => { try { localStorage.setItem('janus.ec.' + k, JSON.stringify(v)); } catch (_) { /* sin sitio: queda en memoria */ } },
};
/** Estado de cada fuente: lo último bueno se conserva y se dice de cuándo es. */
const EC = { mail: { data: null }, fac: { data: null }, promo: { data: null }, git: { data: null }, cal: { data: null }, wx: ecKeep.get('wx', { data: null }), brief: ecKeep.get('brief', { data: null }), web: false, use: {}, turn: 0 };
const ecWait = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function ecUse(name) {
  if (EC.use[name]) return EC.use[name];
  for (let i = 0; i < 40 && !(window.claude && typeof window.claude.use === 'function'); i++) await ecWait(250);
  const got = window.claude && typeof window.claude.use === 'function' ? await window.claude.use(name).catch(() => null) : null;
  if (got) EC.use[name] = got; return got;
}
const ecNl = () => { try { return localStorage.getItem('janus.language.founder') === 'nl'; } catch (_) { return false; } }, ecT = (es, nl) => (ecNl() ? nl : es);
const EC_WHY_NL = { 'Falta tu permiso': 'Toestemming nodig', 'Conéctalo en claude.ai': 'Verbind het in claude.ai', 'No responde ahora': 'Reageert nu niet', 'Demasiadas consultas seguidas': 'Te veel verzoeken achter elkaar', 'No se pudo leer ahora': 'Nu niet te lezen' };
const EC_WHY = { not_granted: 'Falta tu permiso', denied: 'Falta tu permiso', server_not_connected: 'Conéctalo en claude.ai', server_unavailable: 'No responde ahora', rate_limited: 'Demasiadas consultas seguidas', upstream_error: 'No responde ahora' };
const ecWhy = (e) => EC_WHY[e && e.code] || 'No se pudo leer ahora';
async function ecTool(server, tool, input) {
  const mcp = await ecUse('mcp'); if (!mcp) { const e = new Error('Sin conectores'); e.code = 'server_not_connected'; throw e; }
  let last; for (let i = 0; i < 2; i++) { try { const r = await mcp.callTool(server, tool, input), p = r && r.payload; return typeof p === 'string' ? JSON.parse(p) : p || {}; } catch (e) { last = e; if (!e || !e.retryable) break; await ecWait(1200); } }
  throw last;
}
/** Una lectura por fuente a la vez. `every`: minutos que vale lo leído. */
async function ecLoad(key, every, read, force) {
  const S = EC[key]; if (S.busy) return S.busy; if (!force && S.at && Date.now() - S.at < every * EC_MIN) return S.data;
  S.busy = (async () => { try { S.data = await read(); S.at = Date.now(); S.err = ''; } catch (e) { S.err = ecWhy(e); if (e && /denied|not_granted/.test(e.code)) S.data = null; } S.busy = null; ecPaint(); return S.data; })();
  return S.busy;
}
const ecErr = (S) => ecT(S.err, EC_WHY_NL[S.err] || S.err);
let ecTimer = 0;
const ecPaint = () => { clearTimeout(ecTimer); ecTimer = setTimeout(() => { if (!escTyping()) rerender(); }, 60); };
