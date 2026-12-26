'use strict';
/* ---- Portada: la misma, con lo suyo dentro ---- */
wxHome = function () {
  const w = EC.wx.data, S = EC.wx; if (!ecPlace()) return '<p class="jh-empty">¿En qué ciudad estás?</p><p class="jh-note">Toca y escríbela. Se hace una sola vez.</p>';
  if (!w) return S.err ? ecNone(S) : '<p class="jh-empty">Buscando el tiempo de ' + esc(ecPlace()) + '…</p>';
  const wind = ecWind();
  return '<div class="jh-wx"><div class="wx-now"><img src="' + ecSky(w.sky) + '" alt=""><strong>' + ecDeg(w.temp != null ? w.temp : w.max) + '</strong><p><b>' + esc(w.sky ? w.sky[0].toUpperCase() + w.sky.slice(1) : 'Hoy') + '</b><small>' + (w.temp != null ? 'hoy ' + ecDeg(w.min) + '/' + ecDeg(w.max) + ' · ' : 'máxima · ') + esc(w.place) + '</small></p></div>' +
    '<div class="wx-next">' + w.days.slice(0, 3).map((d) => '<span class="day"><small>' + esc(ecDayName(d.date).split(' ')[0]) + '</small><b>' + ecDeg(d.min) + '/' + ecDeg(d.max) + '</b></span>').join('') + '</div>' +
    '<p class="wx-air"><span>Viento <b>' + ecKmh(w.wind) + '</b></span><span>Rachas <b>' + ecKmh(w.gust) + '</b></span><span>Lluvia <b>' + (w.rain == null ? '—' : w.rain + '%') + '</b></span></p>' + (wind ? '<p class="jh-wind' + (wind.gust > 40 ? ' bad' : '') + '" role="status">⛺ Rachas de ' + wind.gust + ' km/h · ' + esc(wind.when) + '</p>' : '') + '</div>';
};
function ecHomeCards() {
  const B = ecBriefDay(), mail = ecOpenMail(), wind = ecWind(), tasks = ecTasks(), today = ecToday().filter((e) => !ecOver(e)), next = (EC.cal.data || []).find((e) => e.day > ecDay()), moved = ecProjects().filter((x) => x.g), O = ecOffersView(), found = O.items.flatMap((i) => i.offers.map((o) => [pagMoney(o.priceMinor, 'EUR'), o.title + ' · ' + o.store]));
  return {
    resumen: B ? '<p>' + esc(B.text) + '</p>' + (B.todo.length ? ecLi(B.todo.map((x, i) => [i + 1 + '.', x.t])) : '') : '<p class="jh-empty">' + esc(EC.brief.busy ? 'Preparando tu resumen…' : EC.brief.err ? EC.brief.err + '.' : 'Leyendo tu correo y tu agenda…') + '</p>',
    prioridades: (wind ? '<p>⛺ ' + ecTent(wind) + ': ' + wind.gust + ' km/h ' + esc(wind.when) + '</p>' : '') + (mail.length || tasks.length ? ecLi(mail.slice(0, 3).map((m) => [m.from.name, m.subject]).concat(tasks.slice(0, 2).map((t) => ['Tarea', t.x]))) : ecNone(EC.mail, 'Nada urgente en tu correo.')),
    dia: today.length || next ? ecLi(today.slice(0, 3).map((e) => [ecHour(e), e.t]).concat(next && today.length < 3 ? [[ecDayName(next.day), (next.all ? '' : next.h + ' ') + next.t]] : [])) + (today.length ? '' : '<p class="jh-note">Hoy no queda nada en tu agenda.</p>') : ecNone(EC.cal, 'Sin citas en las próximas semanas.'),
    trabajo: moved.length ? ecLi(moved.slice(0, 3).map(({ p, g }) => [p.s || p.n, (g.failed ? g.failed + (g.failed === 1 ? ' fallo' : ' fallos') : g.n + (g.n === 1 ? ' aviso' : ' avisos')) + ' · ' + ecAgo(g.at)])) : ecNone(EC.git, 'Sin avisos de tus proyectos en 7 días.'),
    ofertas: found.length ? ecLi(found.slice(0, 3)) : O.items.length ? '<p class="jh-empty">' + O.items.length + ' en tu lista.</p><p class="jh-note">Toca para buscar.</p>' : O.mail.length ? ecLi(O.mail.slice(0, 3).map((m) => [m.from, m.subject])) : '<p class="jh-empty">Tu lista está vacía.</p><p class="jh-note">Toca y escribe qué quieres comprar.</p>',
  };
}
const ecStatus = () => { const bad = [[EC.mail, 'tu correo'], [EC.cal, 'tu agenda']].filter(([S]) => S.err).map((x) => x[1]); return bad.length ? 'Sin leer: ' + bad.join(' y ') : EC.mail.data && EC.cal.data ? 'Conectado a tu correo y tu agenda' : 'Conectando con tu correo y tu agenda…'; };
renderApprovedTabletHome = ((base) => (M, X) => {
  const C = ecHomeCards(), today = ecToday().filter((e) => !ecOver(e) && !e.all)[0], unread = (EC.mail.data || []).filter((m) => m.unread).length, body = (html, id, inner) => html.replace(new RegExp('(data-home-card="' + id + '"[\\s\\S]*?<div class="jh-card-body">)[\\s\\S]*?(</div></section>)'), (_, a, z) => a + inner + z);
  let h = base(M, X); for (const id of ['prioridades', 'dia']) h = body(h, id, C[id]);
  const card = (id, label, e, inner) => '<section class="jh-card go" data-go="' + id + '" data-home-card="' + id + '" aria-label="' + label + '"><header><h2><span class="jh-symbol" aria-hidden="true"><img class="jh-icon" src="' + iconAsset(e) + '" alt=""></span>' + label + '</h2><button class="jh-detail" type="button" data-go="' + id + '" aria-label="Ver detalle: ' + label + '"><span aria-hidden="true">›</span></button></header><div class="jh-card-body">' + inner + '</div></section>';
  return h.replace('<main class="jh-cards">', () => '<main class="jh-cards">' + card('resumen', 'Resumen de hoy', '📌', C.resumen)).replace('</main>', () => card('estado', 'En qué estamos', '📁', C.trabajo) + card('ofertas', 'Ofertas', '🏷', C.ofertas) + '</main>')
    .replace('<p data-founder-welcome hidden></p>', () => '<p data-founder-welcome>' + esc(dayGreeting()) + '</p>').replace(/<p class="jh-state[^>]*>[^<]*/, () => '<p class="jh-state' + (/^Sin leer/.test(ecStatus()) ? ' ec-bad' : '') + '" role="status">' + esc(ecStatus()))
    .replace('<span data-founder-live="dia"></span>', () => '<span data-founder-live="dia">' + esc(today ? today.h + ' ' + today.t : EC.cal.data ? 'Sin más citas' : '') + '</span>').replace('data-home-badge="mail" hidden>', () => (unread ? 'data-home-badge="mail">' + unread : 'data-home-badge="mail" hidden>'));
})(renderApprovedTabletHome);
