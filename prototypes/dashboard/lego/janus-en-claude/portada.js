'use strict';
/* ---- Portada: el chat, la franja del clima y ocho botones. Lo demás está en su pestaña o en «Más» (Jean, 27-12-2026) ---- */
HOME_KEYS.unshift(['resumen', 'Resumen', '📌']);
wxHome = function () {
  const w = EC.wx.data, S = EC.wx; if (!ecPlace()) return '<div class="jh-city" data-act="ecCity"><input data-rf="ec.place" value="' + esc(EC_FORM.place) + '" type="text" maxlength="60" autocomplete="address-level2" enterkeyhint="done" placeholder="' + ecT('Escribe tu ciudad', 'Typ je stad') + '" aria-label="' + ecT('Tu ciudad', 'Jouw stad') + '"><button type="button" class="b3d jh-cta" data-act="ecPlace">' + ecT('Ver', 'Toon') + '</button></div>';
  if (!w) return S.err ? ecNone(S) : '<p class="jh-empty">…</p>';
  const wind = ecWind();
  const days = w.days.slice(0, 3).map((d) => '<span><small>' + esc(new Date(d.date + 'T12:00:00Z').toLocaleDateString(ecT('es-ES', 'nl-NL'), { weekday: 'short', timeZone: 'UTC' })) + '</small><img src="' + ecSky(d.sky) + '" alt=""><b>' + ecDeg(d.max) + '</b></span>').join('');
  return '<div class="jh-wx"><div class="wx-now"><img src="' + ecSky(w.sky) + '" alt=""><strong>' + ecDeg(w.temp != null ? w.temp : w.max) + '</strong><p><b>' + ecDeg(w.min) + ' / ' + ecDeg(w.max) + '</b><small>' + esc(w.place) + '</small></p></div>' +
    '<p class="wx-air"><span>' + ecT('Rachas', 'Stoten') + ' <b>' + ecKmh(w.gust) + '</b></span><span>' + ecT('Lluvia', 'Regen') + ' <b>' + (w.rain == null ? '—' : w.rain + '%') + '</b></span></p>' + (days ? '<div class="wx-next">' + days + '</div>' : '') +
    (wind ? '<p class="jh-wind' + (wind.gust > 40 ? ' bad' : '') + '" role="status">⛺ ' + wind.gust + ' km/h · ' + esc(wind.when) + '</p>' : '') + '</div>';
};
const ecStatus = () => { const bad = [[EC.mail, ecT('correo', 'e-mail')], [EC.cal, ecT('agenda', 'agenda')]].filter(([S]) => S.err).map((x) => x[1]); return bad.length ? '⚠ ' + ecT('Sin leer: ', 'Niet gelezen: ') + bad.join(', ') : EC.mail.data && EC.cal.data ? ecT('Conectado', 'Verbonden') : ecT('Conectando…', 'Verbinden…'); };
renderApprovedTabletHome = ((base) => (M, X) => {
  const unread = (EC.mail.data || []).filter((m) => m.unread).length, state = ecStatus(), h = base(M, X);
  return h.replace('<p data-founder-welcome hidden></p>', () => '<p data-founder-welcome>' + esc(dayGreeting()) + '</p>').replace(/<p class="jh-state[^>]*>[^<]*/, () => '<p class="jh-state' + (state[0] === '⚠' ? ' ec-bad' : /…$/.test(state) ? '' : ' ok') + '" role="status">' + esc(state))
    .replace('data-home-badge="mail" hidden>', () => (unread ? 'data-home-badge="mail">' + unread : 'data-home-badge="mail" hidden>'))
    .replace('</header><section class="jh-hero"', () => ecLangs() + '</header><section class="jh-hero"');
})(renderApprovedTabletHome);
