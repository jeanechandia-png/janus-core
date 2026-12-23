'use strict';
/* ===== Avatar de Janus · el MISMO robot de la Sala se transforma =====
 * No hay sección aparte: el robot que está junto al chat (dashboard del teléfono y Sala) cambia de FORMA y de ÁNIMO.
 *   formas: robot · cabeza (cabeza del robot con ojos y boca expresivos) · cara (ojos y sonrisa flotantes) · Lumi · Bombo · Musgo · Nimbo
 *   Si hay un GLB importado (robot hiperrealista o criaturas) en JanusCreatureSlot, se usa en lugar del procedural.
 * Persistencia: ST.settings.form / ST.settings.eyes. Lo dibuja lego/janus-3d; aquí solo está el estado, los controles y las reacciones.
 */
const AV_FORMS = window.JanusAvatarCatalog ? JanusAvatarCatalog.options() : [['nexo-masculino', 'Janus · NEXO masculino'], ['nexo-femenino', 'Melanie · NEXO femenino'], ['robot', 'Robot clásico'], ['cabeza', 'Cabeza'], ['cara', 'Cara'], ['lumi', 'Lumi'], ['bombo', 'Bombo'], ['musgo', 'Musgo'], ['nimbo', 'Nimbo']];
const AV_MOODS = [['alegre', 'Alegre'], ['contento', 'Contento'], ['triste', 'Triste'], ['enojado', 'Enojado'], ['sorprendido', 'Sorprendido'], ['pensativo', 'Pensativo']];
const AV_EYES = [['#FFD36A', 'Dorado'], ['#59E4D4', 'Turquesa'], ['#8EC8FF', 'Cielo'], ['#FF8FB6', 'Rosa'], ['#B79CFF', 'Lila'], ['#9BE564', 'Lima']];
const AV_CREAT = window.JanusAvatarCatalog ? [...JanusAvatarCatalog.creatureIds] : ['lumi', 'bombo', 'musgo', 'nimbo'];
const avForm = () => (window.Janus3D && Janus3D.FORMS && Janus3D.FORMS.includes(ST.settings.form) ? ST.settings.form : (window.JanusAvatarCatalog ? JanusAvatarCatalog.defaultId : 'nexo-masculino'));
const avOptions = () => (window.JanusAvatarCatalog ? JanusAvatarCatalog.options((typeof ST !== 'undefined' && ST.settings && ST.settings.avatarAliases) || {}) : AV_FORMS);
const avFormName = (f) => (avOptions().find((x) => x[0] === f) || [0, 'Robot'])[1];

/** Aspecto (pelo, ropa, accesorios) de la criatura elegida: el mismo que se configura en el Vestidor. */
function avLookFor(f) {
  if (!AV_CREAT.includes(f) || typeof Companion === 'undefined' || typeof compState !== 'function') return null;
  try { const C = compState(), p = Companion.newKitProfile('hija', CHILD, f); p.names = C.names; p.looks = C.looks; Companion.worldOf(p); return hexLook(Companion.lookOf(p)); } catch (e) { return null; }
}
/** Lleva el estado guardado al robot 3D (se llama en cada render; solo reconstruye si algo cambió de verdad). */
function avatarSync() {
  const J = window.Janus3D; if (!J || !J.setForm) return;
  const f = avForm(); J.setEyes(ST.settings.eyes || '#FFD36A'); J.setLook(avLookFor(f)); J.setForm(f);
}
/** Aspecto de Janus: una ventana aparte y completa. La Sala solo muestra el robot, su estado y el botón que la abre. */
const AV_UI = { open: false };
const avOpen = () => AV_UI.open;
function avatarButton() {
  return '<div class="btns avopen"><span class="btn"' + act('avToggle', '', 'Cambiar el aspecto de Janus') + ' aria-haspopup="dialog">' + gIco('sparkles') + esc(ft('Cambiar aspecto')) + '</span></div>';
}
function avatarPanel() {
  if (!avOpen()) return '';
  const cur = avForm(), eyes = ST.settings.eyes || '#FFD36A', S = window.JanusCreatureSlot, sl = S && S.supported && S.supported() ? S : null, inf = sl && sl.info ? sl.info('robot') : null;
  const chip = (a, arg, label, on) => '<span class="avchip' + (on ? ' on' : '') + '"' + act(a, arg, label) + '>' + esc(label) + '</span>';
  const live = window.Janus3D && Janus3D.mood ? Janus3D.mood() : 'contento';
  const approvedNexo = cur === 'nexo-masculino' || cur === 'nexo-femenino';
  const group = (title, body) => '<section class="avg2"><h3>' + esc(ft(title)) + '</h3><div class="avr">' + body + '</div></section>';
  const forms = (creature) => avOptions().filter((f) => AV_CREAT.includes(f[0]) === creature).map((f) => chip('avForm', f[0], f[1], f[0] === cur)).join('');
  const slot = (id, label, info) => '<label class="avchip cpfile">' + esc(info ? 'Cambiar modelo de ' + label : 'Añadir modelo de ' + label) + '<input type="file" accept=".glb,model/gltf-binary" data-slotfile="' + id + '" aria-label="Añadir archivo GLB de ' + esc(label) + '"></label>' +
    (info ? '<span class="avchip"' + act('cpSlotDel', id, 'Quitar el modelo de ' + label) + '>Quitar ' + esc(info.name) + '</span>' : '');
  const nexo = (window.JanusAvatarCatalog ? JanusAvatarCatalog.nexoIds : ['nexo-masculino', 'nexo-femenino']).map((id) => slot(id, avFormName(id), sl && sl.info ? sl.info(id) : null)).join('');
  return '<div class="avc av-win" role="dialog" aria-label="' + esc(ft('Aspecto de Janus')) + '"><div class="av-top"><b>' + esc(ft('Aspecto de Janus')) + '</b><span class="amp-x av-x"' + act('avToggle', '', 'Cerrar') + '>✕ ' + esc(ft('Cerrar')) + '</span></div>' +
    '<div class="av-body"><div class="av-see"><div class="j3bot" data-3d="bot" data-id="bot-aspecto" role="img" aria-label="Janus"><img class="j3d-fb" src="' + GOLD.o.bot + '" alt=""></div><b>' + esc(avFormName(cur)) + '</b></div><div class="av-opts">' +
    group('Personaje', forms(false)) + group('Criaturas', forms(true)) + group('Ánimo', AV_MOODS.map((m) => chip('avMood', m[0], m[1], m[0] === live)).join('')) +
    (approvedNexo ? '' : group('Color de los ojos', AV_EYES.map((c) => '<span class="avsw' + (c[0].toLowerCase() === String(eyes).toLowerCase() ? ' on' : '') + '" style="--c:' + c[0] + '"' + act('avEyes', c[0], 'Ojos ' + c[1]) + '></span>').join(''))) +
    group('Al responder', '<label class="avchip"><input type="checkbox" data-set="robot"' + (robotOn() ? ' checked' : '') + '>' + esc(ft('Mostrar a Janus junto a la respuesta')) + '</label>') +
    (sl ? '<details class="av-more"' + (AV_UI.more ? ' open' : '') + '><summary>' + esc(ft('Usar un modelo 3D propio (archivo GLB)')) + '</summary><div class="avr">' + slot('robot', 'Robot clásico', inf) + nexo + '</div>' +
      (typeof COMP_UI !== 'undefined' && COMP_UI.slotMsg ? '<p>' + esc(COMP_UI.slotMsg) + '</p>' : '') + '</details>' : '') +
    '</div></div></div>';
}
/** La ventana se vuelve a colocar en la capa superior tras cada redibujado y conserva su altura de lectura. */
function avatarWindow() {
  const win = document.querySelector('#view .av-win');
  if (!win) { if (AV_UI.open && ROUTE.v !== 'trabajo') AV_UI.open = false; return; }
  if (typeof win.showPopover === 'function' && !win.hasAttribute('popover')) { win.setAttribute('popover', 'manual'); try { win.showPopover(); } catch (e) { win.removeAttribute('popover'); } }
  win.scrollTop = AV_UI.top || 0; win.addEventListener('scroll', () => { AV_UI.top = win.scrollTop; }, { passive: true });
  win.querySelector('.av-more')?.addEventListener('toggle', (e) => { AV_UI.more = e.target.open; });
}
function avatarClose(fromHistory) {
  if (!AV_UI.open) return false;
  AV_UI.open = false; AV_UI.top = 0;
  if (!fromHistory && history.state && history.state.janusAspecto) history.back();
  rerender(); return true;
}
window.addEventListener('popstate', () => { if (!(history.state && history.state.janusAspecto)) avatarClose(true); });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') avatarClose(); });
const AV_ACTS = {
  avToggle: () => { if (avatarClose()) return; AV_UI.open = true; try { history.pushState({ janusAspecto: true }, '', location.href); } catch (e) { } rerender(); },
  avForm: (f) => { const J = window.Janus3D; if (!J || !J.FORMS.includes(f)) return; ST.settings.form = f; saveState(); avatarSync(); J.react(2.4, 'alegre'); },
  avNext: () => { const ids = AV_FORMS.map((x) => x[0]), i = ids.indexOf(avForm()); AV_ACTS.avForm(ids[(i + 1) % ids.length]); },
  avMood: (m) => { const J = window.Janus3D; if (J) { J.setMood(m, 10); J.react(1.6); } },
  avEyes: (hex) => { ST.settings.eyes = hex; saveState(); avatarSync(); }
};
