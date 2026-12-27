'use strict';
/* ===== Pieza Lego janus-pantalla · páginas: una sola vista, nada que desplazar (Jean, 27-12-2026) =====
 * «La pantalla debe ser de una sola vista, no de desplazamientos para abajo, ni derecha ni izquierda… Si hay algo más que
 * ver, se pone un botón que diga Más y se abre otra pestaña del tamaño de la pantalla entera.»
 * Reparte lo que hay en la pestaña en pantallas completas. Nunca parte una fila ni un cuadro: lo que no cabe entero pasa
 * a la siguiente. Un texto más alto que la pantalla (un correo largo) se reparte por renglones enteros.
 * «Atrás», el de la pantalla o el del aparato, vuelve a la pantalla anterior. La conversación con Janus queda fuera. */
{
  const EN = {}; // pestaña → pantalla en la que está
  let hecho = null; // la pantalla que se está viendo
  const clave = () => location.hash + (typeof MAIL !== 'undefined' && MAIL.open ? '|' + MAIL.open : '');
  const caja = (e) => e.getBoundingClientRect(), px = (v) => parseFloat(v) || 0;
  const limpia = (vista) => {
    vista.querySelectorAll('.pt-fuera').forEach((e) => e.classList.remove('pt-fuera'));
    vista.querySelectorAll('.pt-tramo').forEach((e) => { e.classList.remove('pt-tramo'); e.style.removeProperty('height'); e.scrollTop = 0; });
  };
  const DIBUJO = 'img,svg,canvas,video,input,textarea,select,button,.jiw', CORTE = '.ora-2>div+div'; // CORTE: lo que siempre empieza en su propia pantalla
  /** Solo se abre un cuadro que es una lista de filas; un aviso con sus botones va siempre entero (nunca «Publicar» sin ver qué se publica). */
  const lista = (s) => { const n = {}; for (const x of s) { const k = x.e.tagName + x.e.className; n[k] = (n[k] || 0) + 1; } return Math.max(0, ...Object.values(n)) >= 3 || s.filter((x) => x.e.matches('.rp-row,.li2,.kvr')).length > 1 ? s : null; };
  /** Lo más grande que se puede mover entero: baja solo dentro de lo que no cabe. */
  function piezas(el, alto, out, tope) { // `tope`: a partir de qué alto se abre un cuadro en sus filas
    for (const e of el.children) {
      const r = caja(e), cs = getComputedStyle(e); if (cs.display === 'contents') { piezas(e, alto, out, tope); continue; } if (r.width < 1 || r.height < 1 || cs.position === 'absolute' || (!e.textContent.trim() && !e.matches(DIBUJO) && !e.querySelector(DIBUJO))) continue;
      const texto = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()), hijos = [...e.children].some((h) => !/^inline/.test(getComputedStyle(h).display) && getComputedStyle(h).position !== 'absolute' && caja(h).height > 1);
      if (r.height <= (tope || alto * (out.length ? .7 : 1)) || !e.children.length || texto || !hijos) out.push({ e, a: r.top, b: r.bottom, largo: r.height > alto, corte: (e.closest(CORTE) || 0) !== (out.length ? out.at(-1).e.closest(CORTE) || 0 : 0), sub: !tope && r.height > alto * .25 && r.height <= alto && hijos && !texto ? lista(piezas(e, alto, [], alto * .2)) : null }); else piezas(e, alto, out, tope);
    }
    return out;
  }
  const ROTULO = '.pt-r,.lb,.sb,h2,h3,h4'; // un rótulo nunca se queda solo al pie
  const fin = (vb) => { let f = -1e9; for (const e of vb.querySelectorAll(':scope>*,.cd,.cd>.pb')) { const r = caja(e); if (!r.height) continue; const m = e.matches('.cd'), cs = getComputedStyle(e); f = Math.max(f, r.bottom, e.scrollHeight > e.clientHeight + 1 ? r.top + e.scrollHeight + (m ? px(cs.paddingBottom) : e.matches('.pb') ? 14 : 0) : -1e9); } return f; };
  /** Enseña solo estas piezas; `t` es el tramo de un texto largo: { x, y, h }. */
  function pinta(vb, P, de, a, t) {
    const vivos = new Set(), sube = (e, f) => { for (let p = e.parentElement; p && p !== vb; p = p.parentElement) f(p); };
    P.forEach(({ e }, i) => { const va = i >= de && i < a, tr = t && t.i === i ? t : null; e.classList.toggle('pt-fuera', !va); e.classList.toggle('pt-tramo', !!tr); if (tr) { e.style.setProperty('height', tr.h + 'px', 'important'); e.scrollTop = tr.y; } else e.style.removeProperty('height'); if (va) sube(e, (p) => vivos.add(p)); });
    for (const { e } of P) sube(e, (p) => p.classList.toggle('pt-fuera', !vivos.has(p)));
  }
  /** Llena una pantalla desde el cursor { i, y } midiendo de verdad. Devuelve lo que enseña y por dónde sigue. */
  function llena(vb, P, c) {
    const pie = caja(vb).bottom - px(getComputedStyle(vb).paddingBottom), libre = () => pie - fin(vb), fila = (i) => { let n = i + 1, b = P[i].b; while (n < P.length && !P[i].largo && !P[n].largo && P[n].a < b - 2) { b = Math.max(b, P[n].b); n++; } while (n < P.length && !P[n - 1].largo && P[n].e.matches('.nota')) n++; return n; }; // el icono de información va con lo suyo, nunca solo
    let de = c.i, a = de, t = null;
    const tramo = (i, y) => { const e = P[i].e; pinta(vb, P, de, i + 1, { i, y, h: 1 }); const cs = getComputedStyle(e), lh = px(cs.lineHeight) || px(cs.fontSize) * 1.4, todo = e.scrollHeight, z = caja(e).width / e.offsetWidth || 1, r = Math.floor((libre() + 1) / z / lh); if (r < 3 && i > de) return null; const h = Math.min(Math.max(1, r) * lh, todo - y); return { i, y, h, sigue: y + h < todo - 2 }; };
    if (P[de].largo) { t = tramo(de, c.y); a = de + 1; pinta(vb, P, de, a, t); if (t.sigue) return { de, a, t, sig: { i: de, y: t.y + t.h } }; }
    else { // primero a ojo, por la posición que tenían; luego se corrige midiendo
      const alto = pie - caja(vb).top; a = fila(de); while (a < P.length && !P[a].largo && !P[a].corte && P[fila(a) - 1].b - P[de].a < alto * .8) a = fila(a); pinta(vb, P, de, a, t);
      while (libre() < -1 && a > de + 1) { let k = de; while (fila(k) < a) k = fila(k); a = k > de ? k : a - 1; pinta(vb, P, de, a, t); }
    }
    while (a < P.length && !P[a].corte) { if (P[a].largo) { const x = tramo(a, 0); if (x && !t) { t = x; const i = a; a++; pinta(vb, P, de, a, t); if (t.sigue) return { de, a, t, sig: { i, y: t.y + t.h } }; continue; } pinta(vb, P, de, a, t); break; } const n = fila(a); let entra = P[n - 1].b - P[a].a <= libre() + 40; if (entra) { pinta(vb, P, de, n, t); entra = libre() >= -1; if (!entra) pinta(vb, P, de, a, t); }
      if (entra) { a = n; continue; }
      const s = P[a].sub; if (!s || s.length < 2 || libre() < (pie - caja(vb).top) * .25) break; // queda mucho sitio: el cuadro siguiente se abre y entran sus primeras filas
      s[0].corte = P[a].corte; P[a].e.classList.remove('pt-fuera'); P.splice(a, 1, ...s); pinta(vb, P, de, a, t);
    }
    if (a < P.length && a - 1 > de && P[a - 1].e.matches(ROTULO)) { a--; pinta(vb, P, de, a, t); }
    return { de, a, t, sig: a < P.length ? { i: a, y: 0 } : null };
  }
  let plan = null; // reparto ya medido: pasar de pantalla es inmediato
  /** Se mide la pantalla quieta: la animación de entrada la encoge un instante. */
  PANT.pagina = (fuerza) => { const v = document.getElementById('view'), an = v && v.getAnimations && v.classList.contains('enter') ? v.getAnimations({ subtree: true }).filter((x) => /^(rise3d|hdr3d)$/.test(x.animationName) && x.playState === 'running') : [], t = an.map((x) => x.currentTime); try { an.forEach((x) => { const f = x.effect.getComputedTiming().endTime; if (isFinite(f)) x.currentTime = f - .01; }); reparte(fuerza); } finally { an.forEach((x, i) => { if (x.playState !== 'idle') x.currentTime = t[i]; }); /* idle: la tarjeta se ocultó al medir y ya tiene otra entrada; tocar la vieja la dejaba parada y la tarjeta invisible */ } };
  const reparte = (fuerza) => {
    const vista = document.getElementById('view'), vb = vista && !vista.hidden && vista.querySelector('.vb:not(.vb-trabajo)'); if (!vb || !vb.offsetParent) { hecho = null; return; }
    if (document.documentElement.classList.contains('pt-teclado') || (vb.contains(document.activeElement) && document.activeElement.matches('input,textarea,select') && plan && plan.vb === vb && plan.P.every((x) => x.e.isConnected))) return; // escribiendo no se mueve nada
    const q = clave(), firma = [q, innerWidth, innerHeight, vb.textContent].join('|'), sana = plan && plan.vb === vb && plan.firma === firma && plan.P.every((x) => x.e.isConnected); const cabe = sana && fin(vb) <= caja(vb).bottom + 1; if (!fuerza && cabe && hecho === (EN[q] || 0)) return;
    let sig = vista.querySelector('.pt-sig'); if (!sig) { sig = document.createElement('nav'); sig.className = 'pt-sig'; sig.innerHTML = '<button type="button" class="pt-mas-b" data-pt-mas><span></span></button>'; vista.append(sig); }
    const nl = escNl(), t = nl ? 'Meer' : 'Más', sp = sig.querySelector('span'); if (sp.textContent !== t) sp.textContent = t;
    if (!sana || fuerza === 'mide' || (!fuerza && !cabe)) {
      limpia(vista); vista.classList.remove('pt-varias', 'pt-ultima', 'pt-otra', 'pt-lista'); vb.scrollTop = 0; plan = { vb, firma, P: [], pags: [] };
      if (vb.scrollHeight > vb.clientHeight + 1 || fin(vb) > caja(vb).bottom + 1 || vb.querySelector(CORTE)) { vista.classList.add('pt-varias'); const cs = getComputedStyle(vb), cd = vb.querySelector('.cd'), cc = cd && getComputedStyle(cd), marco = cc ? px(cc.paddingTop) + px(cc.paddingBottom) + px(cc.borderTopWidth) + px(cc.borderBottomWidth) : 0; plan.P = piezas(vb, vb.clientHeight - px(cs.paddingTop) - px(cs.paddingBottom) - marco, []); }
    }
    let n = 0; const { P, pags } = plan;
    if (P.length) {
      vista.classList.remove('pt-ultima', 'pt-lista'); const quiere = EN[q] || 0; let x; for (; ; n++) { x = pags[n]; if (!x) { const antes = pags[n - 1]; x = pags[n] = llena(vb, P, antes ? antes.sig : { i: 0, y: 0 }); } if (n >= quiere || !x.sig) break; }
      const nv = novedad(q, P, x); if (nv >= 0) { for (n = 0; ; n++) { x = pags[n] = pags[n] || llena(vb, P, pags[n - 1].sig); if (nv < x.a || !x.sig) break; } toque = null; if (n !== (EN[q] || 0)) try { history.pushState({ ptPag: n }, '', location.href); } catch (e) { } }
      pinta(vb, P, x.de, x.a, x.t); vista.classList.toggle('pt-ultima', !x.sig); vista.classList.toggle('pt-otra', n > 0); const ult = [...vb.querySelectorAll('.cd')].filter((e) => e.getClientRects().length).at(-1); vb.querySelectorAll('.pt-ult').forEach((e) => e !== ult && e.classList.remove('pt-ult')); if (ult) ult.classList.add('pt-ult'); vista.classList.add('pt-lista'); vb.scrollTop = 0;
    }
    EN[q] = n; hecho = n; const at = vista.querySelector('.vh>.back'); if (at) { if (n > 0) at.setAttribute('data-pt-atras', nl ? '← Terug' : '← Atrás'); else at.removeAttribute('data-pt-atras'); }
  };
  /* Al pulsar un botón, la respuesta se ve: si sale en otra pantalla, se va a ella. Lo que ya está a la vista no mueve nada. */
  let toque = null; const plano = (e) => e.textContent.replace(/\s+/g, ' ').trim();
  document.addEventListener('click', (ev) => { const b = ev.target.closest && ev.target.closest('#view .vb [data-act]'), vb = b && b.closest('.vb'); toque = vb ? { q: clave(), antes: plano(vb), hasta: Date.now() + 8000 } : null; }, true);
  const novedad = (q, P, x) => {
    if (!toque || toque.q !== q || Date.now() > toque.hasta || !P.length) return -1;
    const nueva = (p) => { const t = plano(p.e); return t && !toque.antes.includes(t); };
    const dicho = P.findIndex((p) => { const m = p.e.matches('.okc,.rdw') ? p.e : p.e.querySelector('.okc,.rdw'); return m && !toque.antes.includes(plano(m)); }); // «Publicado», «Guardado» o un aviso siempre se ve
    if (dicho >= 0) return dicho >= x.de && dicho < x.a ? -1 : dicho;
    return P.slice(x.de, x.a).some(nueva) ? -1 : P.findIndex(nueva);
  };
  const ir = (n) => { toque = null; EN[clave()] = Math.max(0, n); PANT.pagina(true); };
  document.addEventListener('click', (ev) => {
    const mas = ev.target.closest && ev.target.closest('[data-pt-mas]'), atras = ev.target.closest && ev.target.closest('#view .vh>.back[data-pt-atras]'); if (!mas && !atras) return;
    ev.preventDefault(); ev.stopImmediatePropagation(); const n = EN[clave()] || 0;
    if (mas) { try { history.pushState({ ptPag: n + 1 }, '', location.href); } catch (e) { } ir(n + 1); } else if (history.state && history.state.ptPag === n) history.back(); else ir(n - 1);
  }, true);
  /* Elegir una oración abre su pantalla. */
  document.addEventListener('click', (ev) => { if (!ev.target.closest || !ev.target.closest('#view .ora-2>div:first-child [data-act]')) return; setTimeout(() => { if (!plan || !plan.P.length) return; const i = plan.P.findIndex((x) => x.corte); let n = 0; for (EN[clave()] = 0; n < 9; n++) { ir(n); const x = plan.pags[n]; if (!x || x.de >= i || !x.sig) break; } if (n) try { history.pushState({ ptPag: n }, '', location.href); } catch (e) { } }, 120); });
  window.addEventListener('popstate', () => { const q = clave(); if (q in EN) { EN[q] = (history.state && history.state.ptPag) || 0; PANT.pagina(true); } });
  window.addEventListener('hashchange', () => { if (!(history.state && history.state.ptPag)) EN[clave()] = 0; }); // al entrar en una pestaña, desde el principio
  document.addEventListener('focusout', () => setTimeout(() => PANT.pagina(), 60)); document.addEventListener('toggle', () => PANT.pagina('mide'), true);
}
