'use strict';
/* ===== Pieza Lego janus-app: JANUS como app, con su logo aprobado (Jean, 27-12-2026) =====
 * En el computador, dentro de la app de Claude, «Más» ofrece «Instalar» (o «Abrir app» si ya está). La app instalada lleva el medallón aprobado.
 * Donde no se puede instalar desde la página (teléfono, navegador) el botón no aparece: nunca hay un botón que no haga nada.
 * El acceso de iPhone y iPad con el mismo logo lo genera perfil.cjs. */
const JAPP = { estado: '', api: null };
PANT.cabecera = ((base) => (tr) => {
  const t = { available: ecT('Instalar', 'Installeren'), installed: JAPP.api && JAPP.api.open ? ecT('Abrir app', 'Open app') : '' }[JAPP.estado];
  return t ? base(tr).replace('<h2>', '<button type="button" class="back pt-app" data-act="appInstala"><img src="' + IMG.app + '" alt="">' + esc(t) + '</button><h2>') : base(tr);
})(PANT.cabecera);
Object.assign(SALA_ACTS, {
  /** Claude enseña su propia ventana de confirmación; hay que llamarla en el mismo toque. */
  appInstala: () => { const a = JAPP.api; if (!a) return; (JAPP.estado === 'installed' ? a.open() : a.request()).then((r) => { if (r === 'installed' || r === 'unavailable') { JAPP.estado = r; render(); } }, () => { }); },
});
void ecUse('desktop').then(async (d) => {
  if (!d) return;
  if (d.app && d.app.dock) { d.app.dock.setIcon(IMG.app).catch(() => { }); return; } // ya es la app: su icono es el logo
  if (!d.install) return; JAPP.api = d.install; JAPP.estado = await d.install.state(); if (JAPP.estado !== 'unavailable') render();
}).catch(() => { });
