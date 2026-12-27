'use strict';
/* ===== Distribución sin espacios muertos =====
 * Un solo reparto para todas las pestañas: mide cada tarjeta, la coloca en la columna donde menos hueco deja y cuadra
 * los finales. Teléfono vertical: una columna. Tablet vertical y teléfono horizontal: dos. Pantalla ancha: las de la vista. */
const FIT_OFF = '.vb-trabajo,.vb-companero';
const FIT_WIDE = { clima: '.wxc,.wxd', ingresos: '.cd:first-of-type', alcance: '.cd:first-of-type' }; // gráficos largos
const FIT_COLS = { ofertas: 2 }; // pocas tarjetas y una alta: dos columnas llenas, no tres medio vacías
const FIT_LAST = { clima: '.wxd' };
const FIT_PROPS = ['grid-column', 'grid-row', 'order', 'margin', 'height', 'align-self', 'justify-self', 'width'];
const FIT = { busy: false, wait: 0, size: null, seen: null };
const fitSet = (el, k, v) => el.style.setProperty(k, v, 'important');
function fitClear(vb) {
  vb.classList.remove('fit');
  vb.querySelectorAll('.fit-solo').forEach((e) => e.classList.remove('fit-solo'));
  ['display', 'grid-template-columns', 'grid-template-rows', 'grid-auto-rows', 'gap', 'align-content'].forEach((k) => vb.style.removeProperty(k));
  vb.querySelectorAll('.fit-box').forEach((e) => { e.classList.remove('fit-box'); e.style.removeProperty('display'); });
  vb.querySelectorAll('.fit-i').forEach((e) => { e.classList.remove('fit-i', 'fit-air'); FIT_PROPS.forEach((k) => e.style.removeProperty(k)); });
}
/** Las columnas de la plantilla se disuelven: lo que se reparte son las tarjetas. */
function fitItems(vb) {
  const out = [];
  const walk = (p) => Array.from(p.children).forEach((e) => {
    if (e.matches('.col3,.cright,.two2') && !e.matches('.amp-open')) { e.classList.add('fit-box'); fitSet(e, 'display', 'contents'); walk(e); }
    else if (e.nodeName !== 'DIALOG' && getComputedStyle(e).display !== 'none' && getComputedStyle(e).position !== 'fixed') out.push(e);
  });
  walk(vb);
  return out;
}
/** Reparto exacto con pocas tarjetas; con muchas, cada una a la columna más corta. */
function fitAssign(cards, n) {
  const home = (c) => Math.min(n - 1, c.col), pin = (c) => (c.pin != null && c.pin < n ? c.pin : null);
  const cost = (a, h) => { const top = Math.max(...h); return top + h.reduce((s, x) => s + (top - x), 0) * .8 + a.reduce((s, k, i) => s + (k !== home(cards[i]) ? 24 : 0), 0); };
  if (cards.length > 9) {
    const h = Array(n).fill(0);
    return cards.map((c) => { const k = pin(c) ?? h.indexOf(Math.min(...h)); h[k] += c.h[k]; return k; });
  }
  let best = null, low = Infinity; const a = [];
  (function go(i, h) {
    if (i === cards.length) { if (h.some((x) => !x)) return; const c = cost(a, h); if (c < low) { low = c; best = a.slice(); } return; }
    for (let k = 0; k < n; k++) { if (pin(cards[i]) != null && pin(cards[i]) !== k) continue; a[i] = k; const g = h.slice(); g[k] += cards[i].h[k]; go(i + 1, g); }
  })(0, Array(n).fill(0));
  return best || cards.map((c, i) => i % n);
}
function fitView() {
  const view = document.getElementById('view'), vb = view && !view.hidden && view.querySelector('.vb');
  if (!vb || vb.matches(FIT_OFF)) return;
  if (PANT.una() && !isPhone()) { fitClear(vb); return; } // una pestaña, un solo cuadro: nada que repartir
  const id = (vb.className.match(/vb-([a-z]+)/) || [])[1];
  const keep = [view, vb].map((e) => e.scrollTop);
  FIT.busy = true;
  fitClear(vb);
  const cs = getComputedStyle(vb), pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight), W = Math.floor(vb.clientWidth - pad);
  const stack = matchMedia('(max-width:47.5em),(max-height:31.25em)').matches; // teléfono: se desplaza la vista entera
  const base = getComputedStyle(vb).gridTemplateColumns.split(' ').map(parseFloat).filter((x) => x > 0);
  if (W < 600) { FIT.busy = false; return; }
  const left = vb.getBoundingClientRect().left, G = 10;
  const cards = [], tops = [], ends = [];
  const spot = new Map(Array.from(vb.querySelectorAll('.cd')).map((e) => [e, e.getBoundingClientRect().left - left]));
  const items = fitItems(vb).filter((e) => !e.matches('.amp-open'));
  let N = W < 1100 || stack ? 2 : Math.min(FIT_COLS[id] || 3, Math.max(2, Math.min(3, base.length)));
  let cols = N === base.length && !stack && base.length > 1 ? base.map((x) => x / base.reduce((s, y) => s + y, 0)) : Array(N).fill(1 / N);
  const wideSel = FIT_WIDE[id], lastSel = FIT_LAST[id], widest = cols.indexOf(Math.max(...cols));
  items.forEach((e) => {
    if (!e.matches('.cd')) { (cards.length && !e.matches('.kp2,.cutop,.topbar') ? ends : tops).push({ e }); return; }
    if (e.matches('.rp-end')) { ends.push({ e, card: true }); return; } // detalle largo: debajo de lo principal
    if (e.matches('.rp-form,.rp-one,.rp-wide')) { tops.push({ e, card: true }); return; } // formulario abierto o lista larga: arriba y a todo lo ancho
    const wide = wideSel && e.matches(wideSel);
    if (wide && N === 2) { (lastSel && e.matches(lastSel) ? ends : tops).push({ e, card: true }); return; }
    const x = spot.get(e) || 0; let col = 0, acc = 0;
    if (!stack) cols.forEach((c, i) => { if (x > (acc + c / 2) * W) col = Math.min(i + 1, N - 1); acc += c; }); else col = cards.length % N;
    cards.push({ e, card: true, col, pin: wide ? widest : e.matches('.wxtent') ? N - 1 : null, h: [] });
  });
  vb.classList.add('fit');
  // Una sola tarjeta con un mensaje corto: centrada y grande, no arriba con media pantalla vacía.
  if (cards.length === 1 && !cards[0].e.querySelector('input,select,textarea,.li2,.rdf,.rdo,.rdi') && cards[0].e.textContent.length < 420) cards[0].e.classList.add('fit-solo');
  if (cards.length && cards.length < N) { N = cards.length; cols = Array(N).fill(1 / N); cards.forEach((c, i) => { c.col = i; c.pin = null; }); }
  // Medidas: cada tarjeta a su altura natural con el ancho de cada columna posible.
  const wide = tops.concat(ends), px = cols.map((c) => Math.floor((W - G * (N - 1)) * c));
  px[N - 1] = W - G * (N - 1) - px.slice(0, -1).reduce((s, x) => s + x, 0);
  fitSet(vb, 'display', 'grid'); fitSet(vb, 'grid-template-columns', 'minmax(0,1fr)'); fitSet(vb, 'grid-template-rows', 'none'); fitSet(vb, 'grid-auto-rows', 'max-content'); fitSet(vb, 'gap', '0'); fitSet(vb, 'align-content', 'start');
  wide.concat(cards).forEach(({ e }) => { e.classList.add('fit-i'); fitSet(e, 'grid-column', '1/-1'); fitSet(e, 'grid-row', 'auto'); fitSet(e, 'order', '0'); fitSet(e, 'margin', '0'); fitSet(e, 'height', 'auto'); fitSet(e, 'align-self', 'start'); });
  // offsetHeight y no el rectángulo en pantalla: durante la entrada en profundidad la tarjeta se ve más pequeña de lo que es.
  wide.forEach((c) => { c.hh = c.e.offsetHeight + 1; });
  const seen = new Map();
  px.forEach((w, k) => {
    if (!seen.has(w)) { cards.forEach((c) => fitSet(c.e, 'width', w + 'px')); seen.set(w, cards.map((c) => c.e.offsetHeight + 1 + G)); }
    cards.forEach((c, i) => { c.h[k] = seen.get(w)[i]; });
  });
  // Colocación: filas de ancho completo arriba y abajo, columnas cuadradas en medio.
  const at = cards.length ? fitAssign(cards, N) : [];
  // Columnas iguales: la primera tarjeta, que es la principal, va siempre arriba a la izquierda.
  if (at[0] && !cards.some((c) => c.pin != null) && cols.every((c) => Math.abs(c - cols[0]) < .01)) { const k = at[0]; at.forEach((x, i) => { at[i] = x === k ? 0 : x === 0 ? k : x; }); }
  const colH = Array(N).fill(0);
  cards.forEach((c, i) => { colH[at[i]] += c.h[at[i]]; });
  const sum = (l) => l.reduce((s, c) => s + c.hh + G, 0), mid = Math.max(0, ...colH), natural = sum(tops) + mid + sum(ends) - G;
  const room = stack ? 0 : vb.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  let spare = Math.max(0, Math.floor(room - natural)); // la pantalla se llena hasta abajo
  const grow = wide.filter((c) => c.card), flex = mid + grow.reduce((s, c) => s + c.hh, 0) || 1;
  const put = (c, x0, x1, y0, h, own) => { c.x0 = x0; c.x1 = x1; c.y0 = y0; c.y1 = y0 + h; c.e.classList.toggle('fit-air', h - own > 28); };
  let y = 0; const wideRow = (c) => { const more = c.card ? Math.floor(spare * c.hh / flex) : 0; put(c, 0, W, y, c.hh + more, c.hh); y += c.hh + more + G; };
  tops.forEach(wideRow);
  if (cards.length) {
    const H = mid + Math.floor(spare * mid / flex); let x = 0;
    for (let k = 0; k < N; k++) {
      const mine = cards.filter((c, i) => at[i] === k); let yy = y, left2 = H - colH[k], tot = colH[k];
      mine.forEach((c, i) => { const add = i === mine.length - 1 ? left2 : Math.floor((H - colH[k]) * c.h[k] / tot); left2 -= add; put(c, x, x + px[k], yy, c.h[k] - G + add, c.h[k] - G); yy += c.h[k] + add; });
      x += px[k] + G;
    }
    y += H;
  }
  ends.forEach(wideRow);
  const line = (vals) => { const l = Array.from(new Set([0].concat(vals))).sort((a, b) => a - b); return { l, t: l.slice(1).map((v, i) => (v - l[i]) + 'px').join(' ') }; };
  const all = wide.concat(cards), X = line(all.flatMap((c) => [c.x0, c.x1])), Y = line(all.flatMap((c) => [c.y0, c.y1]));
  fitSet(vb, 'grid-template-columns', X.t); fitSet(vb, 'grid-template-rows', Y.t); fitSet(vb, 'grid-auto-rows', '0');
  all.forEach((c) => {
    c.e.style.removeProperty('width'); fitSet(c.e, 'align-self', 'stretch'); fitSet(c.e, 'justify-self', 'stretch');
    fitSet(c.e, 'grid-column', (X.l.indexOf(c.x0) + 1) + '/' + (X.l.indexOf(c.x1) + 1)); fitSet(c.e, 'grid-row', (Y.l.indexOf(c.y0) + 1) + '/' + (Y.l.indexOf(c.y1) + 1));
  });
  [view, vb].forEach((e, i) => { e.scrollTop = keep[i]; });
  FIT.busy = false;
}
const fitSoon = () => { if (!FIT.wait) FIT.wait = requestAnimationFrame(() => { FIT.wait = 0; fitView(); }); };
/* Los datos reales, las imágenes y las letras llegan después de pintar: se vuelve a cuadrar solo. */
(() => {
  const view = document.getElementById('view'); if (!view) return;
  new MutationObserver((l) => { if (!FIT.busy && l.some((m) => m.target !== view && (m.type !== 'childList' || m.addedNodes.length || m.removedNodes.length))) fitSoon(); }).observe(view, { childList: true, subtree: true, characterData: true });
  view.addEventListener('load', fitSoon, true); view.addEventListener('toggle', fitSoon, true);
  window.addEventListener('resize', fitSoon); document.fonts?.ready?.then(fitSoon);
})();
