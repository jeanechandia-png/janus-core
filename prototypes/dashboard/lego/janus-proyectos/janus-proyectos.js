'use strict';
/* ===== Pieza Lego janus-proyectos · la Sala como sala de trabajo (Jean, 29-12-2026) =====
 * «Al lado izquierdo quiero proyectos y la lista de los proyectos. Y en la parte de abajo del todo un botón para mi equipo.»
 * Tablet, computador y teléfono de lado: la columna está siempre abierta. Teléfono de pie: es una pestaña que se desliza
 * desde la izquierda y tapa solo parte de la pantalla; se elige el proyecto ahí mismo y se cierra sola.
 * La lista es la misma de siempre (mismas acciones, mismo hilo por proyecto). «Equipo» lo pone la aplicación en su hueco. */
const PROY_FIJA = '(min-width:37.5em)'; // el mismo ancho que enciende la columna en janus-proyectos.css
const PROY = {
  fija: () => { try { return matchMedia(PROY_FIJA).matches; } catch (e) { return false; } },
  clase: () => ' con-pj' + (UI.pjOpen && !PROY.fija() ? ' pj-on' : ''),
  nueva: (P) => seg('pFilter', UI.pFilter, PGRP) + '<div class="btn2 mono"' + act('newChat', P.id, 'Nueva conversación') + '>' + esc(ft('＋ Nueva conversación')) + '</div>', // filtro y conversación nueva siguen en «⋯», donde estaban
  html: (P, list) => {
    const T = escT, abierta = !!UI.pjOpen, t = T('Proyectos', 'Projecten');
    return '<div class="pj-velo" data-act="pjCierra" aria-hidden="true"></div><aside class="pj-col" aria-label="' + t + '"><h2 class="pj-t">' + t + (UI.pFilter === 'todos' ? '' : ' · ' + esc(ft((PGRP.find((g) => g[0] === UI.pFilter) || PGRP[0])[1]))) + '</h2>' +
      '<div class="pjl">' + list.map((p) => { const n = chatsOf(p.id).length; return '<div class="pjr' + (p.id === P.id ? ' on' : '') + '"' + act('pSel', p.id, p.n) + (p.id === P.id ? ' aria-current="true"' : '') + '><span class="bb s">' + p.e + '</span><b>' + esc(p.n) + '</b>' + (n ? '<span class="ct">' + n + '</span>' : '') + '</div>'; }).join('') + '</div>' +
      '<div class="pj-eq" data-janus-team-slot></div></aside>' +
      '<button type="button" class="pj-asa" data-act="pjAbre" aria-expanded="' + abierta + '"><span class="bb s">📁</span><b>' + t + '</b><i aria-hidden="true">' + (abierta ? '‹' : '›') + '</i></button>';
  }
};
Object.assign(SALA_ACTS, {
  pjAbre: () => { UI.pjOpen = !UI.pjOpen; },
  pjCierra: () => { UI.pjOpen = false; },
  pSel: ((base) => (a) => { UI.pjOpen = false; base(a); })(SALA_ACTS.pSel)
});
/* El dedo también la desliza: hacia la derecha se abre, hacia la izquierda se cierra. */
{
  let t0 = null;
  document.addEventListener('touchstart', (ev) => { const t = ev.touches[0]; t0 = ev.touches.length === 1 && !PROY.fija() && ev.target.closest?.('#view .chx.con-pj') && !ev.target.closest('textarea,.seg') ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
  document.addEventListener('touchend', (ev) => {
    if (!t0) return; const t = ev.changedTouches[0], dx = t.clientX - t0.x, dy = Math.abs(t.clientY - t0.y); t0 = null;
    if (Math.abs(dx) < 60 || dy > Math.abs(dx) * .6 || (dx > 0) === !!UI.pjOpen) return;
    UI.pjOpen = dx > 0; rerender();
  }, { passive: true });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && UI.pjOpen && ROUTE.v === 'trabajo') { UI.pjOpen = false; rerender(); } });
  addEventListener('hashchange', () => { if (!/^#trabajo/.test(location.hash)) UI.pjOpen = false; });
}
