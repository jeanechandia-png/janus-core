'use strict';
/* ===== Ampliar: tocar una tarjeta la abre en una ventana grande; tocar una fila abre su detalle =====
 * No hay copia: es la MISMA tarjeta en la capa superior del navegador, así que sus botones y datos siguen vivos.
 * También ajusta el menú superior: solo muestra pestañas enteras y el resto queda en «Más». */
const AMP = { v: '', key: null, fresh: false };
const AMP_ROW = /^(mSel|dSel|clSel|cSel|casoSel|radarSel|soliSel)$/;
const AMP_OFF = '.vb-trabajo,.vb-companero'; // la sala de chat y el juego ya son pantallas completas
const ampView = () => document.getElementById('view');
const ampCards = () => { const v = ampView(); return !v || v.hidden ? [] : Array.from(v.querySelectorAll('.vb .cd, .vb .cright')).filter((c) => !c.closest(AMP_OFF)); };
const ampFind = () => (AMP.key === 'detail' ? ampView().querySelector('.vb .amp-detail') : ampCards()[AMP.key]) || null;
function ampOpen(card) {
  const key = card.classList.contains('amp-detail') ? 'detail' : ampCards().indexOf(card);
  if (key === -1) return false;
  const was = AMP.key !== null;
  AMP.v = ROUTE.v; AMP.key = key; AMP.fresh = true;
  // «Atrás» de Android cierra la ventana, no la pestaña.
  if (!was) { try { if (!(history.state && history.state.janusAmp)) history.pushState({ janusAmp: 1 }, '', location.href); } catch (e) { } }
  rerender();
  return true;
}
function ampClose(fromHistory) {
  if (AMP.key === null) return false;
  const key = AMP.key; AMP.key = null;
  if (!fromHistory) { try { if (history.state && history.state.janusAmp) { history.back(); } } catch (e) { } }
  rerender();
  const back = key === 'detail' ? ampView().querySelector('.amp-detail') : ampCards()[key];
  back?.querySelector('.amp-b')?.focus({ preventScroll: true });
  return true;
}
/* Se llama en cada render, antes de restaurar los desplazamientos. */
function ampApply() {
  document.querySelectorAll('.tabs-all').forEach((n) => n.remove());
  if (AMP.key !== null && AMP.v !== ROUTE.v) AMP.key = null;
  ampCards().forEach((c) => {
    if (c.classList.contains('cright')) return;
    const lb = c.querySelector(':scope>.lb'); if (!lb) return;
    c.classList.add('amp-c');
    const b = document.createElement('button'); b.type = 'button'; b.className = 'amp-b'; b.textContent = '⤢';
    b.setAttribute('aria-label', ft('Ampliar')); b.title = ft('Ampliar'); lb.append(b);
  });
  const card = AMP.key === null ? null : ampFind();
  document.documentElement.classList.toggle('amp-on', !!card);
  if (!card) { AMP.key = null; return; }
  let lb = card.querySelector(':scope>.lb');
  if (!lb) { lb = document.createElement('div'); lb.className = 'lb mono'; lb.append(document.createTextNode(ft('Detalle'))); card.prepend(lb); }
  lb.querySelector('.amp-b')?.remove();
  const x = document.createElement('button'); x.type = 'button'; x.className = 'amp-x'; x.textContent = '✕ ' + ft('Cerrar'); lb.append(x);
  // Texto, iconos y gráficos crecen con la pantalla (y con el zoom del navegador), nunca por debajo de su tamaño.
  const k = isPhone() ? 1 : clamp(Math.min(innerWidth / 1000, innerHeight / 480), 1.15, 2.6);
  card.classList.add('amp-open'); if (AMP.fresh) card.classList.add('amp-in');
  card.style.setProperty('--amp-k', k.toFixed(2));
  card.style.setProperty('--amp-w', Math.floor(Math.min(innerWidth * (isPhone() || PANT.una() ? 1 : .94), 1150 * k) / k) + 'px');
  card.style.setProperty('--amp-h', Math.floor(innerHeight * (isPhone() || PANT.una() ? 1 : .94) / k) + 'px');
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-label', lb.textContent.replace(/[✕⤢]/g, '').replace(ft('Cerrar'), '').trim());
  if (typeof card.showPopover === 'function') { card.setAttribute('popover', 'manual'); try { card.showPopover(); } catch (e) { } }
  if (AMP.fresh) { x.focus({ preventScroll: true }); card.scrollTop = 0; }
  AMP.fresh = false;
}
/* Devuelve true si el toque ya quedó atendido. */
function ampClick(ev) {
  const t = ev.target, open = AMP.key === null ? null : ampFind();
  if (t.closest('.tabs-all')) return false;
  if (open) {
    if (t.closest('.amp-x') || !open.contains(t)) { ev.preventDefault(); ampClose(); return true; }
  }
  if (t.closest('button:not(.amp-b),label,summary,video,audio,canvas')) return false;
  const row = t.closest('[data-act]');
  if (row && AMP_ROW.test(row.getAttribute('data-act')) && ampView().contains(row)) {
    trigger(row);
    const d = ampView().querySelector('.vb .amp-detail'); if (d) ampOpen(d);
    ev.preventDefault(); return true;
  }
  if (open || t.closest('[data-act],[data-go]')) return false;
  const home = t.closest('.jh-card');
  if (home) { const b = home.querySelector('.jh-detail'); if (!b) return false; ev.preventDefault(); trigger(b); return true; }
  const card = t.closest('.amp-c') || t.closest('#view .amp-detail'); if (!card) return false;
  ev.preventDefault(); return ampOpen(card);
}
window.addEventListener('popstate', () => {
  if (AMP.key !== null && !(history.state && history.state.janusAmp)) ampClose(true);
  else if (AMP.key === null && history.state && history.state.janusAmp) { try { history.replaceState(null, '', location.href); } catch (e) { } }
});
window.addEventListener('resize', () => { if (AMP.key !== null && !document.querySelector('.amp-open input:focus,.amp-open select:focus,.amp-open textarea:focus')) rerender(); });

/* Menú superior: ninguna pestaña cortada ni arrastre lateral. */
let tabsWatch = null;
function fitTabs() {
  const nav = document.querySelector('#view:not([hidden]) .vh .tabs'); if (!nav || (PANT.una() && !isPhone())) return;
  let more = nav.querySelector('.tb-more');
  if (!more) {
    more = document.createElement('span'); more.className = 'tb2 tb-more'; more.setAttribute('data-act', 'tabsAll'); more.setAttribute('role', 'button'); more.tabIndex = 0;
    more.innerHTML = '<i>' + iconSvg('🧩') + '</i><em class="mono">' + esc(ft('Más')) + '</em>'; nav.append(more);
  }
  // El título ocupa lo mismo en A y en B: ambas muestran siempre las mismas pestañas.
  const vt = nav.parentElement.querySelector(':scope>.vt'); if (vt) vt.style.minWidth = isPhone() ? '0' : ((vt.dataset.jg || vt.textContent).length * 1.35) + 'rem';
  const tabs = Array.from(nav.querySelectorAll('.tb2:not(.tb-more)'));
  tabs.forEach((t) => t.classList.remove('tb-off')); more.classList.add('tb-off');
  const over = () => nav.scrollWidth > nav.clientWidth;
  if (over()) {
    more.classList.remove('tb-off');
    // Se mide una vez y se ocultan juntas: medir después de cada una paraba la pantalla al abrir la Sala y al escribir.
    let extra = nav.scrollWidth - nav.clientWidth; const wide = tabs.map((t) => t.offsetWidth), off = [];
    for (let i = tabs.length - 1; i >= 0 && extra > 0; i--) if (!tabs[i].classList.contains('on')) { extra -= wide[i]; off.push(tabs[i]); }
    off.forEach((t) => t.classList.add('tb-off'));
    for (let i = tabs.length - 1; i >= 0 && over(); i--) if (!tabs[i].classList.contains('on')) tabs[i].classList.add('tb-off');
  }
  nav.scrollLeft = 0;
  if (typeof ResizeObserver === 'function') {
    if (!tabsWatch) tabsWatch = new ResizeObserver(() => requestAnimationFrame(fitTabs));
    if (tabsWatch.el !== nav) { tabsWatch.disconnect(); tabsWatch.el = nav; tabsWatch.observe(nav); }
  }
}
const AMP_ACTS = {
  tabsAll: () => {
    setTimeout(() => {
      const nav = document.querySelector('#view .vh .tabs'); if (!nav) return;
      const box = document.createElement('div'); box.className = 'tabs-all'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', ft('Más'));
      nav.querySelectorAll('.tb2:not(.tb-more)').forEach((t) => { const c = t.cloneNode(true); c.classList.remove('tb-off'); box.append(c); });
      nav.closest('.vh').append(box);
      if (typeof box.showPopover === 'function') { box.setAttribute('popover', 'auto'); try { box.showPopover(); } catch (e) { } }
      box.querySelector('.on')?.focus({ preventScroll: true });
    }, 0);
  }
};
