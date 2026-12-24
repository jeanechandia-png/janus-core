'use strict';
/* ===== Pintar sin saltos =====
 * Antes cada cambio de estado (escuchar, pensar, el reloj…) borraba la pantalla y la volvía a crear: brincaba, perdía el
 * foco y un toque podía caer en un botón que ya no existía. Aquí se compara lo que se pidió pintar la última vez con lo
 * que se pide ahora y solo se toca la diferencia. Se comparan las PLANTILLAS, no la página: lo que otras piezas añaden
 * (menú, avisos con número, tarjetas con datos reales, robot 3D) se queda donde está. */
const PAINT = new WeakMap(); // anfitrión → { html, tree, at: nodo de plantilla → nodo en pantalla }
function paintBuild(html) { const t = document.createElement('template'); t.innerHTML = html; const box = document.importNode(t.content, true); iconize(box); return box; }
function paintLink(at, tpl, live) { at.set(tpl, live); for (let a = tpl.firstChild, b = live.firstChild; a && b; a = a.nextSibling, b = b.nextSibling) paintLink(at, a, b); }
function paintNew(at, tpl) { const live = tpl.cloneNode(true); paintLink(at, tpl, live); return live; }
// Un botón solo se reaprovecha para el mismo trabajo: «Identificarme» (que otra pieza desactiva) nunca se convierte en «Hablar».
const paintKey = (n) => n.nodeName + (/^(BUTTON|A|INPUT|SELECT)$/.test(n.nodeName) ? '|' + n.getAttribute('data-act') + '|' + n.getAttribute('data-go') + '|' + n.hasAttribute('data-founder-inline') : '') + (n.nodeType === 1 ? '|' + (n.classList[0] || '') + '|' + (n.id || n.getAttribute('data-f') || n.getAttribute('data-id') || n.getAttribute('data-home-card') || '') : '');
function paintAttrs(was, now, live) {
  for (const { name } of Array.from(was.attributes)) if (!now.hasAttribute(name) && name !== 'class') live.removeAttribute(name);
  for (const { name, value } of Array.from(now.attributes)) if (name !== 'class' && was.getAttribute(name) !== value) live.setAttribute(name, value);
  was.classList.forEach((c) => { if (!now.classList.contains(c)) live.classList.remove(c); });
  now.classList.forEach((c) => { if (!was.classList.contains(c)) live.classList.add(c); });
}
/** true si quedó al día; false si hay que rehacer este trozo (y solo este). */
function paintDiff(at, was, now, live) {
  if (was.isEqualNode(now)) { // igual que antes: solo se apunta la plantilla nueva
    (function keep(a, b) { const l = at.get(a); if (l) at.set(b, l); for (let x = a.firstChild, y = b.firstChild; x && y; x = x.nextSibling, y = y.nextSibling) keep(x, y); })(was, now);
    paintField(now, live); return true;
  }
  at.set(now, live);
  if (now.nodeType !== 1 && now.nodeType !== 11) { live.data = now.data; return true; }
  if (now.nodeType === 1) paintAttrs(was, now, live);
  const A = Array.from(was.childNodes), B = Array.from(now.childNodes);
  if (A.some((n) => at.get(n)?.parentNode !== live)) return false; // otra pieza cambió esta zona por dentro
  let i = 0, j = 0;
  while (i < A.length && i < B.length && paintKey(A[i]) === paintKey(B[i])) i++;
  while (j < A.length - i && j < B.length - i && paintKey(A[A.length - 1 - j]) === paintKey(B[B.length - 1 - j])) j++;
  const pair = (a, b) => { const l = at.get(a); if (!paintDiff(at, a, b, l)) l.replaceWith(paintNew(at, b)); };
  for (let k = 0; k < i; k++) pair(A[k], B[k]);
  for (let k = 1; k <= j; k++) pair(A[A.length - k], B[B.length - k]);
  A.slice(i, A.length - j).forEach((n) => at.get(n).remove());
  const fresh = B.slice(i, B.length - j).map((n) => paintNew(at, n));
  if (fresh.length) { if (j) at.get(B[B.length - j]).before(...fresh); else if (i) at.get(B[i - 1]).after(...fresh); else live.prepend(...fresh); }
  paintField(now, live);
  return true;
}
/** Lo escrito manda la aplicación (UI.draft y formularios), igual que cuando se rehacía todo. */
function paintField(now, live) {
  if (now.nodeType !== 1 && now.nodeType !== 11) return;
  const one = (t, l) => { if (t.nodeName === 'TEXTAREA' && l && l.value !== t.textContent) l.value = t.textContent; };
  if (now.nodeName === 'TEXTAREA') one(now, live);
  else { const T = now.querySelectorAll('textarea'), L = live.querySelectorAll('textarea'); T.forEach((t, k) => one(t, L[k])); }
}
function paintForget(host) { PAINT.delete(host); }
/** Pinta «html» en «host» tocando solo lo que cambia. Devuelve true si algo cambió. */
function paint(host, html) {
  const last = PAINT.get(host);
  if (last && last.html === html && host.firstChild) { paintField(last.tree, host); return false; }
  const tree = paintBuild(html);
  if (last && host.firstChild && paintDiff(last.at, last.tree, tree, host)) { last.html = html; last.tree = tree; return true; }
  const at = new WeakMap(); host.replaceChildren(...Array.from(tree.childNodes, (n) => paintNew(at, n))); at.set(tree, host);
  PAINT.set(host, { html, tree, at }); return true;
}
