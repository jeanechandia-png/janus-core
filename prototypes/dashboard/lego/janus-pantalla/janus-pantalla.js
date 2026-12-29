'use strict';
/* ===== Pieza Lego janus-pantalla: una pestaña, una pantalla (Jean, 27-12-2026) =====
 * En el teléfono, cada botón abre su propia pantalla completa y solo habla de su tema; «Más» también es una pantalla,
 * con todos los botones en relieve y las dos versiones: Opción A (negro y oro) y Opción B (fondo claro).
 * El título de cada pantalla dice lo mismo que el botón que la abre, en cualquier aparato. */
const PANT_ABRE = hhmm();
Object.assign(PANT, {
  /** ¿Cada pestaña ocupa la pantalla entera y habla solo de su tema? Sí, en teléfono, tablet y computador (Jean, 27-12-2026). */
  una: () => true,
  /** Sin mensajes, la conversación la abre Janus: la portada es SIEMPRE la aprobada, nunca otra distribución (Jean, 28-12-2026). No se guarda ni se manda a nadie. */
  apertura: () => jaMsg({ who: 'ja', at: PANT_ABRE, via: 'Janus', t: PANT.dia() }),
  dia: () => dayGreeting() + (document.documentElement.lang === 'nl' ? ' Zeg het maar.' : ' Te escucho.'),
  rotulo: (simbolo, texto) => simbolo + '<span>' + texto + '</span>',
  aprobar: 'Aprobar', // una palabra (Jean, 27-12-2026)
  /** [id, icono, título] de una pantalla. */
  titulo: (id, sub) => (id === 'janus' && sub === 'aprob' ? ['janus', '✅', PANT.aprobar] : TABS.find((x) => x[0] === id)),
  ruta: (r) => (r === 'trabajo/janus' ? 'proyectos' : r),
  cabecera: (tr) => '<header class="pt-mas"><button type="button" class="back" data-act="masCerrar">← Dashboard</button><h2>' + esc(tr('Más')) + '</h2></header>',
  /** Las dos opciones llenan justo el final de la última fila: `n` son los botones que van antes. */
  pieles(isB, nl) {
    const n = TABS.filter((t) => !['inicio', 'trabajo'].includes(t[0]) && t[3] !== 'anexo').length + (EN_CLAUDE() ? 0 : 2);
    return [['a', nl ? 'Optie A' : 'Opción A', nl ? 'Donker' : 'Oscura'], ['b', nl ? 'Optie B' : 'Opción B', nl ? 'Licht' : 'Clara']].map(([k, t, d]) =>
      '<button type="button" class="b3d jh-cta pt-piel pt-' + k + ' pt-n' + (n % 4) + '" data-act="skin" data-arg="' + k + '" aria-pressed="' + ((k === 'b') === isB) + '"><i aria-hidden="true"></i><span>' + t + '<small>' + d + '</small></span></button>').join('');
  },
  cierra() { UI.mas = false; const d = document.querySelector('.jh-more'); if (d) d.open = false; if (history.state && history.state.janusMas) { try { history.back(); } catch (e) { } } },
  /** La letra nunca se sale de su botón, diga lo que diga el aparato (Jean, 27-12-2026: su iPhone agranda la letra de la página).
   *  1) Se mide un texto patrón y se devuelve la letra a su tamaño. 2) Cada familia de botones encoge su letra, toda por igual, si aun así no cabe. */
  ajusta() {
    const R = document.documentElement; if (!document.querySelector('.stage')) return;
    let p = document.getElementById('pt-patron'); if (!p) { p = document.createElement('div'); p.id = 'pt-patron'; p.setAttribute('aria-hidden', 'true'); p.textContent = 'Por aprobar Solicitudes'; p.style.cssText = 'position:fixed;left:0;top:-300px;visibility:hidden;white-space:nowrap;letter-spacing:0;font:800 100px/1 Inter,system-ui,sans-serif;pointer-events:none'; document.body.append(p); }
    const mide = () => { const x = p.getBoundingClientRect().width / patron(p); return x > .5 && x < 3 ? x : 1; }, letra = (v) => { PANT.letra = v; for (const x of ['--pt-letra', '-webkit-text-size-adjust', 'text-size-adjust']) R.style.setProperty(x, v.toFixed(1) + '%', x[0] === '-' && x[1] === '-' ? '' : 'important'); };
    let k = mide(); if (Math.abs(k - 1) >= .015) { const v = (PANT.letra || 100) / k; if (v > 50 && v < 200) { letra(v); const n = mide(); if (Math.abs(n - 1) > Math.abs(k - 1) - .01) letra(100); k = mide(); } }
    if (k < 1.015) k = 1; if (k > 1) PANT.encoge(k); // el aparato no deja corregirla: se compensa texto a texto
    for (const [n, q] of tumbado() || document.querySelector('.jh-alerts>.janus-team-panel') ? TUMBADO : FAMILIAS) {
      if (n > 'l' && n < 'q' && !document.querySelector('.jh-more[open]')) continue; let f = 1 / k; const antes = parseFloat(R.style.getPropertyValue('--fit-' + n)) || 1;
      for (const b of document.querySelectorAll(q)) { const s = [...b.children].filter((x) => x.matches('span:not(.jh-symbol,.jtp-lamps)')).at(-1); if (!s || !b.offsetParent) continue; const g = document.createRange(); g.selectNodeContents(s); const w = g.getBoundingClientRect().width / antes, otros = n === 'p' || (n === 'm' && getComputedStyle(b).flexDirection === 'row') ? b.firstElementChild.offsetWidth + 14 : 0, hay = b.clientWidth - otros - (n !== 'a' ? 8 : tumbado() ? 4 : 6); if (w > 0 && hay > 0) f = Math.min(f, hay / w); }
      f = Math.max(.55, Math.floor(f * 100) / 100); if (f !== antes) R.style.setProperty('--fit-' + n, f);
    }
  },
});
PANT.encoge = (k) => { const c = parseFloat(getComputedStyle(document.getElementById('pt-patron')).fontSize) / 100 || 1, L = [...document.querySelectorAll('.stage *')].filter((e) => !(e.__pt && e.style.fontSize === e.__pt) && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && !e.closest(FAMILIAS.map((x) => x[1]).join())).map((e) => [e, parseFloat(getComputedStyle(e).fontSize)]); for (const [e, z] of L) { e.style.setProperty('font-size', (z / c / k).toFixed(2) + 'px', 'important'); e.__pt = e.style.fontSize; } };
/** Ancho verdadero del texto patrón con la letra que tenga ESTE aparato: el lienzo no obedece al ajuste de letra de la página. Comparar con el ancho de «Inter», que iPhone y Samsung no traen, cambiaba toda la letra sin motivo (27-12-2026). */
const patron = (p) => { const x = (patron.x = patron.x || document.createElement('canvas').getContext('2d')); x.font = '800 100px Inter,system-ui,sans-serif'; return x.measureText(p.textContent).width || 1e9; };
const FAMILIAS = [['b', '.jh-alerts>.jh-cta,.jh-nav>.jh-cta,.jh-more>summary'], ['q', '.jh-quick button'], ['m', '.jh-more-list>.jh-cta:not(.pt-piel)'], ['p', '.jh-more-list>.pt-piel']];
/** Teléfono tumbado, o con «Equipo» en la fila: arriba caben botones estrechos y abajo anchos; «Solicitudes» no encoge la letra de los de abajo. */
const TUMBADO = [['a', FAMILIAS[0][1].split(',')[0]], ['b', FAMILIAS[0][1].split(',').slice(1).join()], ...FAMILIAS.slice(1)];
/* Se repasa tras cada repintado, al girar el teléfono, al abrir «Más» y cuando la letra termina de cargar. */
{ let q = 0, z = 0; const pide = () => { if (!q) q = requestAnimationFrame(() => { q = 0; PANT.ajusta(); if (PANT.pagina) { PANT.pagina(); clearTimeout(z); z = setTimeout(() => PANT.pagina(), 260); /* cuando iconos y letra ya tienen su tamaño */ } }); };
  const arranca = () => { const r = document.querySelector('#app') || document.body; new MutationObserver(pide).observe(r, { childList: true, subtree: true, characterData: true }); pide(); };
  /* Si la fila de arriba cambia de ancho (entra el aviso de aprobaciones), la letra se ajusta antes de pintarse: nunca se ve fuera del botón. */
  const fila = window.ResizeObserver && new ResizeObserver(() => PANT.ajusta()); let vista = null; const mira = () => { const f = document.querySelector('.jh-header>.jh-alerts'); if (fila && f !== vista) { if (vista) fila.unobserve(vista); vista = f; if (f) fila.observe(f); } }; new MutationObserver(mira).observe(document.documentElement, { childList: true, subtree: true });
  if (document.body && document.querySelector('#app')) arranca(); else document.addEventListener('DOMContentLoaded', arranca);
  window.addEventListener('resize', pide); window.addEventListener('pageshow', pide); document.addEventListener('toggle', () => PANT.ajusta(), true); /* al momento: «Más» nunca se ve un instante con la letra fuera */ if (document.fonts) { document.fonts.ready.then(pide); document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', pide); } }
/* «Atrás» del teléfono cierra «Más» y vuelve a la portada. */
document.addEventListener('toggle', (ev) => {
  const d = ev.target; if (!d.matches || !d.matches('.jh-more') || !!UI.mas === d.open) return; UI.mas = d.open;
  if (d.open) { try { if (!(history.state && history.state.janusMas)) history.pushState({ janusMas: 1 }, '', location.href); } catch (e) { } }
}, true);
/* Cambiar de pantalla o ir «Atrás» siempre deja «Más» cerrado: la portada puede no repintarse si nada más cambió. */
for (const ev of ['popstate', 'hashchange']) window.addEventListener(ev, () => { const d = document.querySelector('.jh-more'); if (d && d.open && !(history.state && history.state.janusMas && !location.hash)) { UI.mas = false; d.open = false; } });
/* El botón y su pantalla se llaman igual. */
{ const x = HOME_ASK.find((y) => y[1] === 'Por aprobar'); if (x) x[1] = PANT.aprobar; }
for (const [id, t] of [['familia', 'Familia'], ['correo', 'Correos']]) { const x = TABS.find((y) => y[0] === id); if (x) x[2] = t; }
TABS.push(['proyectos', '📁', 'Proyectos', 'anexo']);
VIEWS.proyectos = (M, X, sub) => frame('proyectos', sub, M, panel('rp-wide', '📁', ft('Proyectos'), String(PROJECTS.length), PROJECTS.map((p) => '<div class="rp-row pt-p go" data-go="trabajo/' + esc(p.id) + '" role="link" tabindex="0"><span class="bb s">' + p.e + '</span><b>' + esc(p.n) + '</b>' + (chatsOf(p.id).length ? '<em>' + chatsOf(p.id).length + '</em>' : '') + '<i aria-hidden="true">›</i></div>').join('')));
