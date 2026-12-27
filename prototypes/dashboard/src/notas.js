'use strict';
/* Menos es más (Jean, 27-12-2026): una nota larga de una pestaña se recoge en su símbolo «i» y se lee al tocarlo.
 * Nunca se recogen avisos ni errores (llevan role), ni nada que tenga botones. */
function foldNotes(view) {
  if (!view || view.hidden || view.querySelector(':scope>.vb-trabajo')) return;
  view.querySelectorAll('.vb .note.mono:not([role])').forEach((n) => {
    if (n.closest('.nota') || n.textContent.trim().length < 34 || n.querySelector('a,button,input,[data-act]')) return;
    const d = document.createElement('details'), s = document.createElement('summary'); d.className = 'nota'; s.setAttribute('aria-label', escT('Más información', 'Meer informatie')); s.innerHTML = '<img src="' + iconAsset('🛈') + '" alt="">';
    n.replaceWith(d); d.append(s, n);
  });
}
