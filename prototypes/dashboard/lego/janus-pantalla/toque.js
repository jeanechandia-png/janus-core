'use strict';
/* ===== Pieza Lego janus-pantalla · tocar y escribir en la tablet (Jean, 27-12-2026) =====
 * «Los botones responden al segundo o tercer toque»: si la pantalla se repinta entre apoyar y levantar el dedo, o el dedo
 * se mueve unos píxeles, el navegador se queda sin «clic». Aquí el toque vale siempre a la primera, y nunca dos veces. */
(function toqueFirme() {
  const SEL = '[data-act],[data-go],button,summary,a[href],label,[role="button"],[role="link"]', MARGEN = 24, LARGO = 700;
  const clave = (e) => [e.nodeName, e.getAttribute('data-act'), e.getAttribute('data-go'), e.getAttribute('data-arg'), e.getAttribute('aria-label') || e.textContent.trim().slice(0, 40)].join('|');
  let T = null, hecho = null, pulsado = null;
  const suelta = () => { pulsado?.classList.remove('pt-pulsa'); pulsado = null; };
  document.addEventListener('pointerdown', (ev) => {
    T = null; if (ev.pointerType !== 'touch' || !ev.isPrimary || isPhone()) return;
    const el = ev.target.closest?.(SEL); if (!el || el.disabled || ev.target.closest('input,textarea,select')) return;
    T = { id: ev.pointerId, el, k: clave(el), x: ev.clientX, y: ev.clientY, t: Date.now(), clic: false, libre: !!el.closest('.jh-robot,.jh3') };
    if (!T.libre) { suelta(); pulsado = el; el.classList.add('pt-pulsa'); setTimeout(suelta, 450); } // la señal, en el mismo instante del toque
  }, { capture: true, passive: true });
  document.addEventListener('pointercancel', () => { T = null; suelta(); }, { capture: true, passive: true }); // empezó a desplazar
  document.addEventListener('click', (ev) => {
    if (ev.isTrusted && hecho && Date.now() - hecho.t < 700 && Math.hypot(ev.clientX - hecho.x, ev.clientY - hecho.y) < MARGEN) { hecho = null; ev.preventDefault(); ev.stopImmediatePropagation(); return; }
    if (T) T.clic = true;
  }, true);
  document.addEventListener('pointerup', (ev) => {
    const t = T; if (!t || t.id !== ev.pointerId) return;
    if (Date.now() - t.t > LARGO || Math.hypot(ev.clientX - t.x, ev.clientY - t.y) > (t.libre ? 6 : MARGEN)) { T = null; return; } // mantener pulsado, arrastrar o girar la cabeza no es tocar
    setTimeout(() => {
      if (t.clic) return; if (T === t) T = null;
      const el = t.el.isConnected && t.el.getClientRects().length ? t.el : [...document.querySelectorAll(t.el.nodeName)].find((e) => e.getClientRects().length && clave(e) === t.k);
      if (el) { hecho = { t: Date.now(), x: t.x, y: t.y }; el.click(); }
    }, 90);
  }, { capture: true, passive: true });
})();
/* Con el teclado abierto la portada no se reordena ni encoge: queda la conversación y la caja, enteras, encima del teclado. */
(function teclado() {
  const R = document.documentElement, alto = {}; let puesto = false;
  const campo = () => !!document.activeElement?.matches?.('textarea,input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button])');
  const mira = () => {
    if (isPhone()) { if (puesto) { puesto = false; R.classList.remove('pt-teclado'); R.style.removeProperty('font-size'); } return; }
    const w = innerWidth, h = Math.min(innerHeight, window.visualViewport?.height || innerHeight), max = alto[w] = campo() ? Math.max(alto[w] || 0, h) : h, si = campo() && h < max * .78;
    if (si !== puesto) {
      puesto = si; R.classList.toggle('pt-teclado', si);
      if (si) { R.style.setProperty('--pt-u', Math.max(6.6, Math.min(w / (w > max ? 128 : 84), max / (w > max ? 59 : 112))) + 'px'); R.style.setProperty('font-size', Math.min(w * .0134, max * .019185) + 'px'); } else R.style.removeProperty('font-size');
    }
    if (si) { const t = document.querySelector('#thr'); if (t) t.scrollTop = t.scrollHeight; }
  };
  window.addEventListener('resize', mira); window.visualViewport?.addEventListener('resize', mira); document.addEventListener('focusin', () => setTimeout(mira, 60)); document.addEventListener('focusout', () => setTimeout(mira, 250)); mira();
})();
