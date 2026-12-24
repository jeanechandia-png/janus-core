'use strict';
/* ===== Planes con __HIJA__ (GET /api/plans) =====
 * Opción A y opción B con día, clima, distancia, transporte, alojamiento y coste. Funciona sin internet con lo guardado. */
Object.assign(RP_NL, {
  'Planes': 'Uitjes', 'Planes con __HIJA__': 'Uitjes met __HIJA__', 'Los planes son privados: entra con «Identificarme» para verlos.': 'Uitjes zijn privé: log in om ze te zien.', 'Opción A': 'Optie A', 'Opción B': 'Optie B', 'Más planes': 'Meer uitjes', 'Gratis': 'Gratis', 'los dos': 'samen', 'Precio en su web': 'Prijs op hun site', 'en línea recta': 'hemelsbreed', 'Mejor día': 'Beste dag', 'Clima': 'Weer', 'Distancia': 'Afstand', 'Transporte': 'Vervoer', 'Alojamiento': 'Overnachting', 'Coste': 'Kosten', 'Horario': 'Tijden', 'Ida y vuelta en el día.': 'Heen en terug op één dag.', 'Mejor con una noche: queda lejos.': 'Beter met een nacht: het is ver.', 'Toca «Usar mi ubicación» en Clima.': 'Tik op “Mijn locatie gebruiken” bij Weer.', 'Web': 'Site', 'Cómo llegar': 'Route', 'A mi agenda': 'In mijn agenda', 'En tu agenda, con aviso el día antes.': 'In je agenda, met herinnering de dag ervoor.', 'No me interesa': 'Niet interessant', 'Buscar planes nuevos': 'Nieuwe uitjes zoeken', 'Buscando… puede tardar un minuto.': 'Zoeken… dit kan een minuut duren.', 'Edad': 'Leeftijd', 'Guardar': 'Opslaan', 'Confirma horario y precio en su web.': 'Controleer tijden en prijs op hun site.', 'leído el ': 'gelezen op ', 'hasta el ': 't/m ', 'desde ': 'vanaf ',
  'Janus busca planes nuevos cada semana y te avisa. Solo sale la edad y la zona, nunca su nombre.': 'Janus zoekt elke week nieuwe uitjes en meldt het. Alleen leeftijd en regio gaan mee, nooit haar naam.', 'Conecta «Conversación libre» y Janus buscará planes nuevos cada semana.': 'Verbind “Vrij gesprek” en Janus zoekt elke week nieuwe uitjes.', 'Ahora no hay planes con fecha próxima.': 'Er zijn nu geen uitjes binnenkort.',
});
const PLANES = Object.assign(privateSection('/api/plans'), { looking: false, kid: { age: '' } });
RP_FORMS.planes = () => PLANES.kid;
const planCost = (p) => (p.totalMinor === 0 ? rt('Gratis') : p.totalMinor != null ? (/^Desde/.test(p.priceNote || '') ? rt('desde ') : '') + pagMoney(p.totalMinor, 'EUR') + ' ' + rt('los dos') : rt('Precio en su web'));
const planActs = (p) => '<div class="rdb">' + p.links.map((l, i) => rpLink(l.url, rt(l.label), p.title).replace('class="btn"', 'class="btn' + (i ? '' : ' go2') + '"')).join('') + '<span class="btn"' + act('planSave', p.id) + '>🗓 ' + esc(rt('A mi agenda')) + '</span><span class="btn"' + act('planHide', p.id) + '>' + esc(rt('No me interesa')) + '</span></div>';
const planDay = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString(ft('Hoy') === 'Vandaag' ? 'nl-NL' : 'es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
function planCard(p, name) {
  const row = (e, k, v) => '<div class="kvr pl-r"><span class="bb s">' + e + '</span><span>' + esc(rt(k)) + '</span><b>' + esc(v) + '</b></div>';
  return panel('pl-card', '🌟', rt(name), planCost(p), '<b class="serif pl-t">' + esc(p.title) + '</b><p class="pl-a">' + esc(p.about) + '</p>' +
    row('🗓', 'Mejor día', planDay(p.day) + ' · ' + rt('hasta el ') + rpDay(p.to)) + (p.hours ? row('🕐', 'Horario', p.hours) : '') + row('⛅', 'Clima', p.dayWhy) +
    row('📍', 'Distancia', p.place + (p.km == null ? ' · ' + rt('Toca «Usar mi ubicación» en Clima.') : ' · ' + p.km + ' km ' + rt('en línea recta'))) + row('🚆', 'Transporte', p.travel) + row('🏠', 'Alojamiento', rt(p.stay ? 'Mejor con una noche: queda lejos.' : 'Ida y vuelta en el día.')) + row('💶', 'Coste', [planCost(p), p.priceNote].filter(Boolean).join(' · ')) +
    planActs(p) + '<div class="note mono">' + esc(rt('Confirma horario y precio en su web.') + (p.checked ? ' · ' + rt('leído el ') + rpDay(p.checked) : '')) + '</div>');
}
function vPlanes(M, X, sub) {
  void PLANES.load(false);
  const D = PLANES.data; if (!D) return rpEmpty('planes', sub, M, '🌟', rt('Planes'), PLANES, 'Los planes son privados: entra con «Identificarme» para verlos.');
  if (PLANES.kid.age === '' && D.age != null) PLANES.kid.age = String(D.age);
  const more = D.more.map((p) => '<div class="of-one"><div class="of-h"><b>' + esc(p.title) + '</b><small>' + esc(planCost(p)) + '</small></div><div>' + esc(p.about) + '</div><small>' + esc([p.place, p.km == null ? '' : p.km + ' km', rt('hasta el ') + rpDay(p.to)].filter(Boolean).join(' · ')) + '</small>' + planActs(p) + '</div>').join('');
  const find = '<div class="cuf rp-two">' + rpInput('planes', 'age', 'Edad', PLANES.kid.age, 'type="number" min="0" max="17" inputmode="numeric"') + '<div class="rdb"><span class="btn"' + act('planAge') + '>' + esc(rt('Guardar')) + '</span>' + (D.ready ? (PLANES.looking ? '<span class="note mono" role="status">' + esc(rt('Buscando… puede tardar un minuto.')) + '</span>' : '<span class="btn go2"' + act('planLook') + '>🔎 ' + esc(rt('Buscar planes nuevos')) + '</span>') : '<button type="button" class="btn" data-janus-ecosystem="model">🔌 ' + esc(rt('Conectar')) + '</button>') + '</div></div><div class="note mono">' + esc(rt(D.ready ? 'Janus busca planes nuevos cada semana y te avisa. Solo sale la edad y la zona, nunca su nombre.' : 'Conecta «Conversación libre» y Janus buscará planes nuevos cada semana.')) + '</div>' + rpSay(PLANES);
  return frame('planes', sub, M, (D.a ? '<div class="two2">' + planCard(D.a, 'Opción A') + (D.b ? planCard(D.b, 'Opción B') : '') + '</div>' : '<section class="cd rp-one"><p>' + esc(rt('Ahora no hay planes con fecha próxima.')) + '</p></section>') + (more ? panel('rp-wide rp-end', '🌟', rt('Más planes'), String(D.more.length), '<div class="of-grid">' + more + '</div>') : '') + panel('rp-wide rp-end', '🔎', rt('Buscar planes nuevos'), '', find));
}
VIEWS.planes = vPlanes;
TABS.push(['planes', '🌟', 'Planes']);
document.addEventListener('janus:connected', (ev) => { if (ev.detail === 'model') void PLANES.load(true); });
const planById = (id) => { const D = PLANES.data; return D && [D.a, D.b].concat(D.more).find((p) => p && p.id === id); };
const PLANES_ACTS = {
  planAge: () => PLANES.send('/age', { age: PLANES.kid.age === '' ? '' : +PLANES.kid.age }),
  planHide: (id) => PLANES.send('/hide', { id }),
  planLook: async () => { if (PLANES.looking) return; PLANES.looking = true; rerender(); await PLANES.send('/search', {}); PLANES.looking = false; rerender(); },
  /* Dos avisos, como el resto de sus citas: el día antes y el mismo día por la mañana. */
  planSave: async (id) => {
    const p = planById(id); if (!p) return; PLANES.err = PLANES.msg = '';
    const before = new Date(Date.parse(p.day + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10), now = new Date(), today = now.getFullYear() + '-' + pad2(now.getMonth() + 1) + '-' + pad2(now.getDate());
    const list = [[before, '18:00', rt('Mañana') + ': '], [p.day, '08:30', rt('Hoy') + ': ']].filter((x) => x[0] > today || (x[0] === today && x[1] > pad2(now.getHours()) + ':' + pad2(now.getMinutes())));
    try { for (const x of list) { const r = await fetch('/api/work/agenda', { method: 'POST', headers: cuentasHeaders(), cache: 'no-store', body: JSON.stringify({ kind: 'reminder', visibility: 'private', text: (x[2] + p.title + ' · ' + p.place).slice(0, 180), date: x[0], time: x[1], timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }) }); if (!r.ok) throw new Error(); } PLANES.msg = rt('En tu agenda, con aviso el día antes.'); document.dispatchEvent(new CustomEvent('janus:founder-agenda-changed')); }
    catch (e) { PLANES.err = rt('No se pudo guardar.'); }
    rerender();
  },
};
