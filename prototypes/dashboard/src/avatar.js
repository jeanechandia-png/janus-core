'use strict';
/* ===== Janus: una sola figura =====
 * La cabeza dorada es la única versión aprobada (Founder, 26-12-2026). No hay otros robots, cuerpos, caras ni criaturas que elegir aquí:
 * las criaturas son de la aplicación de Kendra. Lo que cambia es lo que Janus siente, y lo dibuja lego/janus-activity.
 */
const AV_MOODS = [['contento', 'Contento'], ['alegre', 'Alegre'], ['carino', 'Cariñoso'], ['guino', 'Cómplice'], ['curioso', 'Curioso'], ['pensativo', 'Pensativo'], ['sorprendido', 'Sorprendido'], ['orgulloso', 'Orgulloso'], ['serio', 'Serio'], ['preocupado', 'Preocupado'], ['triste', 'Triste'], ['enojado', 'Enojado'], ['cansado', 'Cansado'], ['explosion', 'Explosión de energía']];
/** Janus en grande, igual en la Sala y en la ventana de aspecto. */
const janusFigure = (attrs) => '<div class="j3bot j3head" ' + (attrs || '') + '>' + miniJano() + '</div>';

/** Ajustes de Janus: una ventana aparte y completa. La Sala solo muestra la cabeza, su estado y el botón que la abre. */
const AV_UI = { open: false, mood: '' };
const avOpen = () => AV_UI.open;
function avatarButton() {
  return '<div class="btns avopen"><span class="btn"' + act('avToggle', '', 'Voz y ánimo de Janus') + ' aria-haspopup="dialog">' + gIco('sparkles') + esc(ft('Voz y ánimo')) + '</span></div>';
}
function avatarPanel() {
  if (!avOpen()) return '';
  const chip = (a, arg, label, on) => '<span class="avchip' + (on ? ' on' : '') + '"' + act(a, arg, label) + '>' + esc(ft(label)) + '</span>';
  const group = (title, body) => '<section class="avg2"><h3>' + esc(ft(title)) + '</h3><div class="avr">' + body + '</div></section>';
  return '<div class="avc av-win" role="dialog" aria-label="' + esc(ft('Voz y ánimo de Janus')) + '"><div class="av-top"><b>' + esc(ft('Voz y ánimo de Janus')) + '</b><span class="amp-x av-x"' + act('avToggle', '', 'Cerrar') + '>✕ ' + esc(ft('Cerrar')) + '</span></div>' +
    '<div class="av-body"><div class="av-see">' + janusFigure('role="img" aria-label="Janus"') + '<b>Janus</b><small>' + esc(ft('Gírala con el dedo')) + '</small></div><div class="av-opts">' +
    group('Voz', voiceSeg()) + group('Ánimo', AV_MOODS.map((m) => chip('avMood', m[0], m[1], m[0] === AV_UI.mood)).join('')) +
    group('Al responder', '<label class="avchip"><input type="checkbox" data-set="robot"' + (robotOn() ? ' checked' : '') + '>' + esc(ft('Mostrar a Janus junto a la respuesta')) + '</label>') +
    '</div></div></div>';
}
/** La ventana se vuelve a colocar en la capa superior tras cada redibujado y conserva su altura de lectura. */
function avatarWindow() {
  const win = document.querySelector('#view .av-win');
  if (!win) { if (AV_UI.open && ROUTE.v !== 'trabajo') AV_UI.open = false; return; }
  if (typeof win.showPopover === 'function' && !win.hasAttribute('popover')) { win.setAttribute('popover', 'manual'); try { win.showPopover(); } catch (e) { win.removeAttribute('popover'); } }
  win.scrollTop = AV_UI.top || 0; win.addEventListener('scroll', () => { AV_UI.top = win.scrollTop; }, { passive: true });
}
function avatarClose(fromHistory) {
  if (!AV_UI.open) return false;
  AV_UI.open = false; AV_UI.top = 0; AV_UI.mood = '';
  if (!fromHistory && history.state && history.state.janusAspecto) history.back();
  rerender(); return true;
}
window.addEventListener('popstate', () => { if (!(history.state && history.state.janusAspecto)) avatarClose(true); });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') avatarClose(); });
const AV_ACTS = {
  avToggle: () => { if (avatarClose()) return; AV_UI.open = true; try { history.pushState({ janusAspecto: true }, '', location.href); } catch (e) { } rerender(); },
  avMood: (m) => { AV_UI.mood = m; JanusActivity.head.mood(m, 10000); clearTimeout(AV_UI.timer); AV_UI.timer = setTimeout(() => { AV_UI.mood = ''; if (AV_UI.open) rerender(); }, 10000); }
};
