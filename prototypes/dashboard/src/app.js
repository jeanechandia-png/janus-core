'use strict';
/* ===== Router, render y eventos ===== */
const $root = document.getElementById('app');
let ROUTE = { v: '', sub: '' };
function parseHash() { const h = decodeURIComponent((location.hash || '').replace(/^#\/?/, '')); const i = h.indexOf('/'); return i < 0 ? { v: h, sub: '' } : { v: h.slice(0, i), sub: h.slice(i + 1) }; }
// La portada se redibuja sola (reloj, clima, sesión, avisos). El chat no puede volver al principio por eso:
// sigue en el último mensaje, o donde el Founder lo dejó si estaba leyendo más arriba.
const THREAD_SCROLL = { key: '', top: 0, end: true, touched: 0, node: null };
function pinThread() {
  const thr = document.getElementById('thr');
  if (!thr) return;
  if (thr.querySelector(':scope>.empty')) { thr.scrollTop = 0; return; }
  thr.scrollTop = THREAD_SCROLL.end ? thr.scrollHeight : THREAD_SCROLL.top;
}
// Al abrir la Sala, cambiar de proyecto o volver a la aplicación: siempre en el último mensaje.
function openThreadAtEnd() { THREAD_SCROLL.end = true; pinThread(); }
const threadSize = typeof ResizeObserver === 'function' ? new ResizeObserver(pinThread) : null;
function keepThreadScroll() {
  const thr = document.getElementById('thr');
  if (!thr) { THREAD_SCROLL.key = ''; return; }
  const key = (ROUTE.v || 'inicio') + '/' + String(UI.pSel || '');
  if (key !== THREAD_SCROLL.key) { THREAD_SCROLL.key = key; THREAD_SCROLL.end = true; THREAD_SCROLL.touched = 0; }
  if (threadSize && THREAD_SCROLL.node !== thr) { // letras, iconos o teclado cambian la altura después de pintar
    threadSize.disconnect(); threadSize.observe(thr); Array.from(thr.children).forEach((m) => threadSize.observe(m)); THREAD_SCROLL.node = thr;
  }
  pinThread();
}
// Solo el dedo, la rueda o el teclado del Founder mueven la conversación hacia atrás; un redibujado, nunca.
['pointerdown', 'touchmove', 'wheel', 'keydown'].forEach((n) => document.addEventListener(n, (ev) => { if (ev.target.closest?.('#thr')) THREAD_SCROLL.touched = Date.now(); }, { capture: true, passive: true }));
document.addEventListener('scroll', (ev) => {
  const t = ev.target;
  if (t.id !== 'thr' || !t.isConnected) return;
  if (Date.now() - THREAD_SCROLL.touched < 2500) THREAD_SCROLL.touched = Date.now(); else return; // la inercia prolonga el gesto
  THREAD_SCROLL.top = t.scrollTop;
  THREAD_SCROLL.end = t.scrollHeight - t.scrollTop - t.clientHeight < 40;
}, true);
// Un roce no deja nada a medias: a pocos píxeles del final, el chat se queda en el último mensaje; y la cabecera, entera.
document.addEventListener('scrollend', (ev) => {
  const t = ev.target;
  if (t.id === 'thr' && t.isConnected && THREAD_SCROLL.end) { pinThread(); return; }
  if (t.scrollTop > 0 && t.scrollTop < 48 && t.contains?.(document.querySelector('.jh-header'))) {
    t.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
}, true);
document.addEventListener('visibilitychange', () => { if (!document.hidden) openThreadAtEnd(); });
addEventListener('pageshow', openThreadAtEnd);
let VIEW_LAST = {};
function render() {
  // Janus puede contestar mientras se escribe: el cursor sigue donde estaba.
  const typing = document.activeElement?.matches?.('[data-f="msg"]') ? { a: document.activeElement.selectionStart, b: document.activeElement.selectionEnd } : null;
  const M = model(), X = derived(M);
  const dash = document.getElementById('dash'), view = document.getElementById('view');
  const routeKey = ROUTE.v + '/' + ROUTE.sub;
  const sameDetail = !view.hidden && view.dataset.renderedRoute === routeKey;
  const scrollTargets = '.vb, .vb .cd, .vb .cright, .vb .tll, .vb .mls, .vb .fls, .vb .lg2, .vb .rls';
  const panes = sameDetail ? Array.from(view.querySelectorAll(scrollTargets), el => [el.scrollTop, el.scrollLeft]) : [];
  const previousTabs = sameDetail ? view.querySelector('.tabs')?.scrollLeft : undefined;
  const skin = skinNow(), phone = isPhone() && !(innerWidth >= 780 && innerWidth > innerHeight), isB = skin === 'b';
  // Un solo producto: el teléfono abre la misma portada que la tablet; solo cambian las medidas (portada.css).
  const tabletHome = !ROUTE.v || ROUTE.v === 'inicio';
  $root.className = 'stage ' + skin + (isB && phone ? ' pl-flow' : '') + (tabletHome ? ' janus-home-layout' : '');
  // A: sin cambios. B: el dashboard de tablet se compone aparte; el resto (teléfono, vistas de detalle, Sala) es el HTML de A con la paleta traducida.
  const sk = (h) => (isB ? SkinMap.mapHtml(h) : h);
  if (tabletHome) paint(dash, renderApprovedTabletHome(M, X));
  else { paintForget(dash); dash.innerHTML = ''; }
  if (ROUTE.v && VIEWS[ROUTE.v] && !tabletHome) {
    // La Sala se pinta por diferencias. Las demás pestañas se rehacen solo si su contenido cambió de verdad.
    const html = sk(VIEWS[ROUTE.v](M, X, ROUTE.sub)), plain = ROUTE.v !== 'companero' && AMP.key === null && !VIEW_LAST.amp;
    if (ROUTE.v === 'trabajo') { if (!sameDetail) paintForget(view); paint(view, html); }
    else {
      paintForget(view);
      if (sameDetail && plain && VIEW_LAST.html === html && VIEW_LAST.skin === skin) { keepThreadScroll(); if (typeof fitSoon === 'function') fitSoon(); return; }
      view.innerHTML = html;
    }
    VIEW_LAST = { html, skin, amp: AMP.key !== null };
    view.hidden = false;
    view.dataset.renderedRoute = routeKey;
    dash.setAttribute('aria-hidden', 'true');
    document.title = 'Janus · ' + ft(TABS.find((t) => t[0] === ROUTE.v)[2]);
    const tabs = view.querySelector('.tabs');
    ampApply();
    if (sameDetail) {
      if (tabs && previousTabs !== undefined) tabs.scrollLeft = previousTabs;
      view.querySelectorAll(scrollTargets).forEach((el, i) => {
        if (panes[i]) [el.scrollTop, el.scrollLeft] = panes[i];
      });
    } else {
      view.scrollTop = 0;
      centerTab();
    }
  }
  else { AMP.key = null; document.documentElement.classList.remove('amp-on'); view.hidden = true; paintForget(view); view.innerHTML = ''; VIEW_LAST = {}; dash.removeAttribute('aria-hidden'); document.title = 'Janus · ' + (isB ? 'Platino' : 'Obsidiana'); }
  foldNotes(view);
  decorate(ROUTE.v || '');
  avatarWindow();
  if (window.JanusStage3D) JanusStage3D.hydrate(document);
  if (typeof cpAfterRender === 'function') cpAfterRender();
  syncFounderMedal();
  fitTabs();
  fitView();
  if (sameDetail) view.querySelectorAll(scrollTargets).forEach((el, i) => { if (panes[i]) [el.scrollTop, el.scrollLeft] = panes[i]; });
  keepThreadScroll();
  if (typeof chatGrow === 'function') chatGrow();
  if (typing) { const box = [...document.querySelectorAll('[data-f="msg"]')].find((e) => e.offsetParent); if (box) { box.focus({ preventScroll: true }); try { box.setSelectionRange(typing.a, typing.b); } catch (e) { } } }
  if (typeof vivoFloat === 'function') vivoFloat();
}
function rerender() { render(); }
function centerTab() { const tb = document.querySelector('#view .tabs'), on = tb && tb.querySelector('.tb2.on'); if (on) { const a = tb.getBoundingClientRect(), b = on.getBoundingClientRect(); tb.scrollLeft += (b.left + b.width / 2) - (a.left + a.width / 2); } }
function go(r) {
  // Un botón no puede aparentar que funciona abriendo el dashboard por una ruta inexistente.
  // El detalle posterior a la barra es un subpanel de una vista original, no una nueva aplicación.
  const viewId = String(r || '').split('/')[0];
  if (viewId && !Object.prototype.hasOwnProperty.call(VIEWS, viewId)) {
    console.error('JANUS_UI_ROUTE_NOT_REGISTERED: ' + viewId);
    return false;
  }
  const target = r ? '#' + r : '#';
  if (location.hash === target || (!r && (location.hash === '' || location.hash === '#'))) { onRoute(); return true; }
  location.hash = target;
  return true;
}
function onRoute() { UI.mas = false; ROUTE = parseHash(); if (!ROUTE.v || !VIEWS[ROUTE.v]) ROUTE = { v: '', sub: '' }; render(); }
window.addEventListener('hashchange', onRoute);
document.addEventListener('janus:founder-session-changed', rerender);
document.addEventListener('janus:voice-ready', rerender);
// La bandera existente actualiza la portada, sin crear otra sesión ni perder el borrador.
document.addEventListener('janus:language-changed', event => { if (event.detail?.scope === 'founder') render(); });
try { for (const q of [PHONE_MQ, TUMBADO_MQ]) matchMedia(q).addEventListener('change', () => render()); } catch (e) { }
window.addEventListener('popstate', onRoute);

const field = (name) => { const el = document.querySelector('#view [data-f="' + name + '"]'); return el ? el.value.trim() : ''; };
const ACTS = {
  clH: (a) => { const M = model(); if (String(a)[0] === 'a') UI.clH = +String(a).slice(1); else UI.clH = clamp((UI.clH == null ? M.raw.nowIdx : UI.clH) + (+a), 0, M.raw.hourly.length - 1); UI.clDay = Math.floor(UI.clH / 24); ROUTE.sub = ''; },
  clDay: (a) => { UI.clDay = +a; UI.clH = UI.clDay * 24 + 8; ROUTE.sub = ''; },
  clMetric: (a) => { UI.clMetric = a; },
  dDay: (a) => { UI.dDay = +a; UI.dSel = null; ROUTE.sub = ''; },
  dSel: (a) => { UI.dSel = a; ROUTE.sub = ''; },
  evDone: (a) => { ST.done[a] = !ST.done[a]; saveState(); },
  evAdd: () => { const t = field('evT'), h = field('evH'); if (!t || !/^\d\d:\d\d$/.test(h)) return; const id = 'loc' + Date.now(); ST.localEv.push({ id, day: UI.dDay, h, t, e: '📌', amb: field('evA') || 'p', dur: 30, where: '', note: 'Añadido en este dispositivo' }); UI.dSel = id; saveState(); },
  evDel: (a) => { ST.localEv = ST.localEv.filter((x) => x.id !== a); UI.dSel = null; saveState(); },
  kDay: (a) => { UI.kDay = +a; ROUTE.sub = ''; },
  lleva: (a) => { ST.lleva[a] = !ST.lleva[a]; saveState(); },
  mFilter: (a) => { UI.mFilter = +a; },
  mSel: (a) => { UI.mSel = a; ROUTE.sub = ''; },
  mail: (a) => { const [id, k] = a.split('|'); const m = ST.mail[id] = ST.mail[id] || {}; m[k] = !m[k]; saveState(); },
  fp: (a) => { const [id, d] = a.split('|'); const f = ST.follow[id] = ST.follow[id] || {}; const base = (DATA.follow.concat(ST.newFollow).find((x) => x.id === id) || { p: 0 }).p; f.p = clamp((f.p != null ? f.p : base) + (+d), 0, 100); if (f.p === 100) f.done = true; saveState(); },
  fdone: (a) => { const f = ST.follow[a] = ST.follow[a] || {}; f.done = !f.done; saveState(); },
  fAdd: () => { const t = field('fT'); if (!t) return; ST.newFollow.push({ id: 'nf' + Date.now(), x: t, p: 0, due: field('fD') || 'hoy', steps: [] }); saveState(); },
  appr: (a) => { const [id, v] = a.split('|'); if (v) ST.appr[id] = v; else delete ST.appr[id]; saveState(); },
  iPer: (a) => { UI.iPer = +a; }, iSel: (a) => { UI.iSel = UI.iSel === a ? null : a; ROUTE.sub = ''; },
  aPer: (a) => { UI.aPer = +a; },
  upd: (a) => { ST.upd[a] = !ST.upd[a]; saveState(); },
  cSort: (a) => { UI.cSort = a; }, cSel: (a) => { UI.cSel = a; ROUTE.sub = ''; },
  clCat: (a) => { UI.clCat = a; UI.clSel = 0; ROUTE.sub = ''; }, clSel: (a) => { UI.clSel = +a; },
  masCerrar: () => { PANT.cierra(); },
  skin: (a) => { ST.settings.skin = a === 'b' ? 'b' : 'a'; saveState(); PANT.cierra(); },
  mode: (a) => { ST.settings.mode = a; saveState(); if (a === 'vivo') refreshWeather(); },
  wxReload: () => { refreshWeather(); },
  geoSearch: async () => { const q = field('geoQ'); if (!q) return; UI.geoMsg = 'Buscando…'; rerender(); try { UI.geo = await geocode(q); UI.geoMsg = UI.geo.length ? 'Toca un resultado' : 'Sin resultados'; } catch (e) { UI.geo = []; UI.geoMsg = 'No se pudo buscar (sin conexión)'; } rerender(); },
  geoPick: (a) => { const g = UI.geo[+a]; if (!g) return; Object.assign(ST.settings, { lat: g.lat, lon: g.lon, place: g.name, placeSrc: 'elegida', mode: 'vivo' }); WX.picked = true; UI.geo = []; UI.geoMsg = ''; saveState(); refreshWeather(); },
  geoMe: () => { if (!navigator.geolocation) { UI.geoMsg = 'Este navegador no da ubicación'; return; } UI.geoMsg = 'Pidiendo permiso…'; navigator.geolocation.getCurrentPosition((p) => { Object.assign(ST.settings, { lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3), place: 'Mi ubicación', placeSrc: 'GPS', mode: 'vivo' }); WX.picked = true; UI.geoMsg = ''; saveState(); refreshWeather(); }, (e) => { UI.geoMsg = 'Ubicación no disponible: ' + e.message; rerender(); }, { timeout: 10000, maximumAge: 600000 }); },
  reset: () => { resetState(); Object.assign(UI, { clDay: null, clH: null, dSel: null, mSel: 'm0', iSel: null }); refreshWeather(); }
};
Object.assign(ACTS, SALA_ACTS, RADAR_ACTS, CASOS_ACTS, (typeof SOLI_ACTS === 'object' ? SOLI_ACTS : {}), (typeof ORA_ACTS === 'object' ? ORA_ACTS : {}), CUENTAS_ACTS, REDES_ACTS, PAGOS_ACTS, CORREO_ACTS, OFERTAS_ACTS, PLANES_ACTS, ARCHIVOS_ACTS, OFFL_ACTS, AMP_ACTS, (typeof COMP_ACTS === 'object' ? COMP_ACTS : {}), HOME_ACTS, BRIEF_ACTS, AV_ACTS, ATT_ACTS);
if (typeof slotWire === 'function') slotWire();
setTimeout(wxLocate, 1200); document.addEventListener('visibilitychange', () => { if (!document.hidden) wxLocate(); });
async function refreshWeather() { if (ST.settings.mode !== 'vivo') { rerender(); return; } if (!WX.live && WX.status !== 'error') { WX.status = 'loading'; wxRestore(); rerender(); } await loadLiveWeather(); rerender(); }

function trigger(el) {
  if (el.hasAttribute('data-act')) {
    const id = el.getAttribute('data-act');
    if (!Object.prototype.hasOwnProperty.call(ACTS, id) || typeof ACTS[id] !== 'function') {
      // Antes se devolvía true aunque no hubiera función: un botón visualmente activo pero inerte.
      console.error('JANUS_UI_ACTION_NOT_REGISTERED: ' + id);
      return false;
    }
    const result = ACTS[id](el.getAttribute('data-arg'));
    if (!(result && typeof result.then === 'function')) rerender();
    return true;
  }
  if (el.hasAttribute('data-go')) return go(el.getAttribute('data-go'));
  return false;
}
// «Más» se cierra tocando fuera de la lista: en el teléfono la lista tapa su propio botón.
document.addEventListener('click', (ev) => { document.querySelectorAll('.jh-more[open]').forEach((d) => { if (!d.contains(ev.target)) { ev.preventDefault(); ev.stopPropagation(); d.open = false; } }); }, true);
// «Hablar» es pequeño: tocar justo a su alrededor, dentro de la barra, también cuenta.
document.addEventListener('click', (ev) => { const bar = ev.target; if (!bar.classList || !bar.classList.contains('jh-bar')) return; const t = bar.querySelector('.talk'); if (t && ev.clientX > t.getBoundingClientRect().left - 5) t.click(); });
$root.addEventListener('click', (ev) => {
  if (ev.target.closest('input,select,textarea,a[href]') && !(AMP.key !== null && !ev.target.closest('.amp-open'))) return;
  if (ampClick(ev)) return;
  const el = ev.target.closest('[data-act],[data-go]');
  if (el && $root.contains(el)) { ev.preventDefault(); trigger(el); return; }
  const ro = ev.target.closest('[data-ro]'); if (ro) showRo(ro);
});
function showRo(el) { const box = el.closest('.cd'); if (!box) return; const t = box.querySelector('.ro'); if (t) t.textContent = el.getAttribute('data-ro'); box.querySelectorAll('[data-ro].on').forEach((x) => x.classList.remove('on')); el.classList.add('on'); }
$root.addEventListener('pointerover', (ev) => { const ro = ev.target.closest('[data-ro]'); if (ro && ev.pointerType === 'mouse') showRo(ro); });
$root.addEventListener('keydown', (ev) => {
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches('[data-act],[data-go]')) { ev.preventDefault(); trigger(ev.target); }
  if (ev.key === 'Enter' && ev.target.matches('[data-f="geoQ"]')) ACTS.geoSearch();
});
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && ROUTE.v && !document.querySelector('.tabs-all') && !ampClose()) go(''); });
const UNIT = { tentWarn: ' km/h', tentBad: ' km/h', rainBad: '%', windBad: ' km/h', feelCold: '°', feelGlove: '°' };
$root.addEventListener('input', (ev) => { const k = ev.target.getAttribute('data-set'); if (!k || ev.target.type !== 'range') return; ST.settings[k] = +ev.target.value; const o = document.querySelector('[data-out="' + k + '"]'); if (o) o.textContent = ev.target.value + (UNIT[k] || ''); });
$root.addEventListener('change', (ev) => {
  const k = ev.target.getAttribute('data-set'); if (!k) return;
  let v = ev.target.value;
  if (ev.target.type === 'range' || ev.target.type === 'number') { v = +v; if (k === 'goal') v = clamp(v || 5000, 100, 1e7); }
  else if (ev.target.type === 'time' && !/^\d\d:\d\d$/.test(v)) return;
  else if (ev.target.type === 'checkbox') v = ev.target.checked;
  ST.settings[k] = v;
  if (k === 'rainBad') ST.settings.rainWarn = Math.max(10, v - 20);
  if (k === 'windBad') ST.settings.windWarn = Math.max(8, v - 8);
  saveState(); rerender();
});
/* Reloj: en vivo se refresca cada 15 min el clima; el reloj de pantalla cada minuto */
loadState();
ROUTE = parseHash(); if (!VIEWS[ROUTE.v]) ROUTE = { v: '', sub: '' };
render();
if (ST.settings.mode === 'vivo') refreshWeather();
setInterval(() => { if (ST.settings.mode === 'vivo' && WX.live) { if (!wxRestore()) { WX.live.nowMin += 1; if (WX.live.nowMin >= 1440) { WX.live.nowMin -= 1440; } WX.live.nowIdx = clamp(Math.floor(WX.live.nowIdx / 24) * 24 + Math.floor(WX.live.nowMin / 60), 0, WX.live.hourly.length - 1); } if (!document.querySelector('#view input:focus,#view select:focus,#dash textarea:focus')) rerender(); } }, 60000);
setInterval(() => { if (ST.settings.mode === 'vivo') refreshWeather(); }, 15 * 60000);
/* En cuanto vuelve internet se pone al día solo; mientras falte, se reintenta cada minuto. */
window.addEventListener('online', () => { if (ST.settings.mode === 'vivo') refreshWeather(); });
setInterval(() => { if (ST.settings.mode === 'vivo' && (WX.status === 'saved' || WX.status === 'error') && navigator.onLine !== false) refreshWeather(); }, 60000);

/* Inclinación 3D de paneles de detalle: sigue al puntero (ratón/lápiz) o al dedo mientras se toca. */
(function tilt() {
  let cur = null;
  const off = () => { if (cur) { cur.classList.remove('tilt'); cur.style.removeProperty('--rx'); cur.style.removeProperty('--ry'); cur = null; } };
  const on = (ev) => {
    if (ev.pointerType === 'touch') return off(); // Un gesto táctil desplaza, no inclina la tarjeta.
    const v = document.getElementById('view'); if (!v || v.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return off();
    const cd = ev.target.closest && ev.target.closest('#view .cd'); if (cd !== cur) off(); if (!cd) return;
    const r = cd.getBoundingClientRect(), px = (ev.clientX - r.left) / r.width - .5, py = (ev.clientY - r.top) / r.height - .5;
    cd.style.setProperty('--ry', (px * 5).toFixed(2) + 'deg'); cd.style.setProperty('--rx', (-py * 4).toFixed(2) + 'deg'); cd.classList.add('tilt'); cur = cd;
  };
  document.addEventListener('pointermove', on, { passive: true });
  document.addEventListener('pointerdown', on, { passive: true });
  document.addEventListener('pointercancel', off, { passive: true });
  document.addEventListener('pointerleave', off, { passive: true });
  window.addEventListener('hashchange', off);
})();

/* Aplique táctil breve: no transforma la tarjeta ni se adueña del gesto de scroll. */
(function reactiveFounderCards() {
  const selector = '.jh-card,.jh-hero,#view .vb .cd';
  let activeTouch = null;
  let latestCard = null;
  const effects = new WeakMap();
  function clear(card) {
    const current = effects.get(card);
    if (!current) return;
    clearTimeout(current.timer);
    current.layer.remove();
    card.classList.remove('janus-card-lit');
    effects.delete(card);
  }
  function light(card) {
    if (!card) return;
    if (latestCard) clear(latestCard);
    latestCard = card;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const layer = document.createElement('span');
    layer.className = 'janus-card-sheen' + (reduced ? ' static' : '');
    layer.setAttribute('aria-hidden', 'true');
    card.append(layer);
    card.classList.add('janus-card-lit');
    effects.set(card, { layer, timer: setTimeout(() => clear(card), reduced ? 240 : 720) });
  }
  document.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    const card = event.target.closest?.(selector);
    if (!card || event.target.closest('input,textarea,select,[contenteditable="true"]')) return;
    if (event.pointerType === 'touch') activeTouch = { id: event.pointerId, card, x: event.clientX, y: event.clientY };
    light(card);
  }, { passive: true });
  function endTouch(event, cancel) {
    if (activeTouch?.id !== event.pointerId) return;
    if (cancel) clear(activeTouch.card);
    activeTouch = null;
  }
  document.addEventListener('pointermove', event => {
    if (activeTouch?.id === event.pointerId && Math.hypot(event.clientX - activeTouch.x, event.clientY - activeTouch.y) > 10) endTouch(event, true);
  }, { passive: true });
  document.addEventListener('pointercancel', e => endTouch(e, true), { passive: true });
  document.addEventListener('pointerup', e => endTouch(e, false), { passive: true });
  window.addEventListener('hashchange', () => { if (latestCard) clear(latestCard); latestCard = null; activeTouch = null; });
  document.addEventListener('keydown', event => {
    if (event.repeat || event.isComposing || (event.key !== 'Enter' && event.key !== ' ')) return;
    if (event.target.closest?.('button,a[href],summary')) light(event.target.closest(selector));
  });
})();

// Luz del medallón: verde girando con conexión, gris sin ella (sin repintar la dashboard).
const jmSync = () => { for (const el of document.querySelectorAll('.jmw')) { el.classList.toggle('off', navigator.onLine === false); el.title = navigator.onLine === false ? 'Sin conexión' : 'Conectado'; } };
window.addEventListener('online', jmSync); window.addEventListener('offline', jmSync);

function syncFounderMedal() {
  const button = document.querySelector('[data-founder-robot]');
  if (!button) return;
  const ready = navigator.onLine !== false && typeof JanusGateway !== 'undefined' && JanusGateway.coreConnected();
  button.dataset.coreReady = String(ready);
  button.title = ft(ready ? 'Núcleo JANUS disponible' : 'Conexión con el núcleo no verificada');
}
// La portada dice si el núcleo contesta; se repinta solo cuando eso cambia, no en cada comprobación.
let coreShown = null;
window.addEventListener('janus:core-health', () => {
  syncFounderMedal();
  const now = JanusGateway.coreConnected() + '|' + !!JanusGateway.coreIssue();
  if (now !== coreShown) { coreShown = now; if (!ROUTE.v || ROUTE.v === 'inicio' || ROUTE.v === 'trabajo') rerender(); }
});
window.addEventListener('offline', syncFounderMedal);
