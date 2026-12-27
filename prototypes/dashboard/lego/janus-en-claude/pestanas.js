'use strict';
/* ---- Pestañas: un resumen de filas cortas. Tocar una fila abre su propia pantalla con toda la información ---- */
const ecBtn = (name, label, cls) => '<span class="btn ' + (cls || '') + '"' + act(name) + '>' + label + '</span>';
/** Fila de resumen: símbolo, título en una línea y su cifra. `to`: la pantalla que abre. */
const ecLine = (e, title, fig, to, cls) => '<div class="rp-row ec-l' + (to ? ' go"' + ' data-go="' + esc(to) + '" role="link" tabindex="0"' : '"') + '><span class="bb s">' + e + '</span><b class="ec-tt">' + esc(title) + '</b><em class="' + (cls || '') + '">' + esc(fig || '') + '</em>' + (to ? '<i aria-hidden="true">›</i>' : '') + '</div>';
const ecFact = (e, label, value) => (value ? '<div class="ec-f"><span class="bb s">' + e + '</span><small>' + esc(label) + '</small><b>' + esc(value) + '</b></div>' : '');
const ecTiles = (list) => '<div class="ec-tiles">' + list.map(([e, label, v]) => '<div><span class="bb s">' + e + '</span><b>' + esc(v) + '</b><small>' + esc(label) + '</small></div>').join('') + '</div>';
const ecBack = (id, label) => '<div class="rdb"><span class="btn" data-go="' + id + '" role="link" tabindex="0">← ' + esc(ft(label)) + '</span></div>';
const ecFail = (S) => (S.err ? '<div class="rdw" role="alert">⚠ ' + esc(ecErr(S)) + '.</div>' : S.data ? '' : '<div class="rdt">' + ecT('Leyendo…', 'Lezen…') + '</div>');
const ecCap = (t) => t[0].toUpperCase() + t.slice(1), ecAll1 = () => '<div class="rdb">' + ecBtn('ecAll', '↻ ' + ecT('Actualizar', 'Vernieuwen')) + '</div>';
const ecEventRows = (list) => list.map((e) => ecLine(e.primary ? '🗓' : '🌟', e.t, ecHour(e), 'dia/' + encodeURIComponent(e.id + '~' + e.day))).join('');
function ecAgenda(list, S, e = '🗓', t = 'Mi día') {
  const days = [...new Set(list.map((e) => e.day))];
  if (PANT.una()) return panel('rp-wide', e, ft(t), '', (days.map((d) => ecDia(ecCap(ecDayName(d))) + ecEventRows(list.filter((x) => x.day === d))).join('') || ecFail(S) || '<div class="rdt">' + ecT('Libre', 'Vrij') + '</div>') + ecAll1());
  return days.map((d) => panel('', '🗓', esc(ecCap(ecDayName(d))), '', ecEventRows(list.filter((e) => e.day === d)))).join('') || panel('', '🗓', 'Agenda', '', ecFail(S) || '<div class="rdt">' + ecT('Libre', 'Vrij') + '</div>');
}
/** En el teléfono, una pestaña es una sola tarjeta a pantalla completa: los apartados son rótulos dentro de ella. */
const ecDia = (t) => '<h3 class="pt-r">' + esc(t) + '</h3>';
const ecTaskRows = () => ecTasks().map((t) => '<div class="li2"><span>📌 ' + esc(t.x) + '</span><span class="btn"' + act('fdone', t.id, 'Hecho') + '>✔</span></div>').join('');
const ecTaskPanel = () => panel('', '📌', ecT('Tareas', 'Taken'), String(ecTasks().length), ecTasks().map((t) => '<div class="li2"><span>' + esc(t.x) + '</span><span class="btn"' + act('fdone', t.id, 'Hecho') + '>✔</span></div>').join('') + '<div class="note mono">' + ecT('Dile a Janus «apunta que…». Se guardan en este aparato.', 'Zeg tegen Janus “noteer dat…”. Ze blijven op dit apparaat.') + '</div>');
const ecWindText = (wind) => wind.gust + ' km/h · ' + wind.when;
/** Prioridad en el teléfono: todo lo urgente en una sola tarjeta, de más a menos, y las facturas a un toque. */
const ecPrioridad = (wind, t) => {
  const mail = MAIL.data ? mailPriority(MAIL.data).replace(/^<section[\s\S]*?<div class="pb">/, '').replace(/<\/div><\/section>$/, '') : ecFail(EC.mail), n = (EC.fac.data || []).length;
  return panel('rp-wide', '🎯', ft('Prioridad'), '', (wind ? ecLine('⛺', ecT(ecTent(wind), wind.gust > 40 ? 'Tent opruimen' : 'Tent vastzetten') + ' · ' + ecWindText(wind), '', 'clima', 'r') : '') + ecLine('🧾', ft('Facturas'), n ? String(n) : EC.fac.data ? '✔' : '…', 'pagos') +
    (t.length ? ecDia(ecT('Hoy', 'Vandaag')) + ecEventRows(t) : '') + ecDia(ft('Correos')) + mail + (ecTasks().length ? ecDia(ecT('Tareas', 'Taken')) + ecTaskRows() : ''));
};
const ecBodies = {
  resumen: () => {
    const B = ecBriefDay();
    return panel('rp-wide', '📌', ecT('Hoy', 'Vandaag'), EC.brief.at && B ? ecRead(EC.brief) : '', (B ? '<p class="vt-t">' + esc(B.text) + '</p>' + B.todo.map((x, i) => ecLine({ correo: '✉', dia: '🗓', clima: '☀', resumen: '📌' }[x.go] || '🎯', x.t, '', x.go === 'resumen' ? '' : x.go)).join('') : '<div class="rdt">' + esc(EC.brief.err ? ecErr(EC.brief) : ecT('Leyendo…', 'Lezen…')) + '</div>') + (PANT.una() && ecTasks().length ? ecDia(ecT('Tareas', 'Taken')) + ecTaskRows() : '') + ecAll1()) + (PANT.una() ? '' : ecTaskPanel());
  },
  estado: () => panel('rp-wide', '🚀', ft('Estado'), EC.git.data ? ecRead(EC.git) : '', ecFail(EC.git) + ecProjects().map(({ p, g }) => ecLine(p.e || '📁', p.n, g ? (g.failed ? '⚠ ' + g.failed : '✔ ' + g.n) : '—', 'estado/' + p.id, g && g.failed ? 'r' : '')).join('')),
  dia: () => ecAgenda((EC.cal.data || []).filter((e) => !ecOver(e)), EC.cal) + (PANT.una() ? '' : ecTaskPanel() + ecAll1()),
  familia: () => ecAgenda((EC.cal.data || []).filter((e) => /famil/i.test(e.cal)), EC.cal, '🌟', 'Familia'),
  prioridades: () => { if (MAIL.data && MAIL.open) return mailReader(MAIL.data); const wind = ecWind(), t = ecToday().filter((e) => !ecOver(e)); if (PANT.una()) return ecPrioridad(wind, t); return (wind ? panel('', '⛺', ecT(ecTent(wind), wind.gust > 40 ? 'Tent opruimen' : 'Tent vastzetten'), '', ecLine('💨', ecWindText(wind), '', 'clima')) : '') + (t.length ? panel('', '🗓', ecT('Hoy', 'Vandaag'), String(t.length), ecEventRows(t)) : '') + (MAIL.data ? mailPriority(MAIL.data) : panel('', '✉', ft('Correos'), '', ecFail(EC.mail))) + ecTaskPanel(); },
  clima: () => {
    const w = EC.wx.data, S = EC.wx, wind = ecWind(), hole = w && [w.gust, ...w.days.map((d) => d.gust)].some((n) => n == null);
    return (w ? panel('rp-wide', '☀', esc(w.place), ecRead(S), ecTiles([['🌡', ecT('Ahora', 'Nu'), ecDeg(w.temp)], ['☀', ecT('Hoy', 'Vandaag'), ecDeg(w.min) + ' / ' + ecDeg(w.max)], ['💨', ecT('Viento', 'Wind'), ecKmh(w.wind)], ...(isPhone() ? [['⚡', ecT('Rachas', 'Windstoten'), ecKmh(w.gust)]] : []), ['💧', ecT('Lluvia', 'Regen'), w.rain == null ? '—' : w.rain + '%'], ['⛺', ecT('Carpa', 'Tent'), wind ? '⚠ ' + wind.gust : hole ? '?' : '✔']]) +
      ecTiles(ecParts(w).map(([n, x], i) => [['🌅', '☀', '🌙'][i], n + (x.rain == null ? '' : ' · ' + x.rain + '%'), ecDeg(x.t)])) +
      w.days.map((d) => ecLine('🗓', ecCap(new Date(d.date + 'T12:00:00Z').toLocaleDateString(ecT('es-ES', 'nl-NL'), { weekday: 'long', day: 'numeric', timeZone: 'UTC' })), ecDeg(d.min) + ' / ' + ecDeg(d.max), 'clima/' + d.date)).join('') + '<div class="rdb">' + rpLink(w.src.url, ecT('Fuente', 'Bron'), w.src.name) + ecBtn('ecWx', '↻ ' + ecT('Actualizar', 'Vernieuwen')) + '</div>' + (hole ? '<div class="note mono">' + ecT('La fuente no da las rachas de todos los días: no puedo asegurarte que no haya viento fuerte.', 'De bron geeft niet voor elke dag windstoten: ik kan harde wind niet uitsluiten.') + '</div>' : ''))
      : ecPlace() ? panel('', '☀', ft('Clima'), '', S.err ? ecFail(S) + '<div class="rdb">' + ecBtn('ecWx', '↻ ' + ecT('Reintentar', 'Opnieuw'), 'go2') + '</div>' : '<div class="rdt">' + ecT('Leyendo…', 'Lezen…') + '</div>') : panel('', '☀', ft('Clima'), '', '<div class="rdt">' + ecT('Sin ubicación. Dile a Janus dónde estás.', 'Geen locatie. Vertel Janus waar je bent.') + '</div>'));
  },
};
/* Tercer nivel: todo lo que se sabe de esa cita, ese proyecto o ese día. */
const ecDetails = {
  dia: (key) => { const e = (EC.cal.data || []).find((x) => encodeURIComponent(x.id + '~' + x.day) === key || x.id + '~' + x.day === key); return e && ecBack('dia', 'Mi día') + panel('rp-wide', '🗓', esc(e.t), '', ecFact('🗓', ecT('Día', 'Dag'), ecCap(ecDayName(e.day))) + ecFact('🕐', ecT('Hora', 'Tijd'), ecHour(e) + (e.to && !e.all ? ' – ' + e.to : '')) + ecFact('📍', ecT('Lugar', 'Plaats'), e.where) + ecFact('👥', ecT('Con', 'Met'), (e.who || []).join(', ')) + ecFact('📁', ecT('Calendario', 'Agenda'), e.cal) + (e.note ? '<div class="ml-body ec-note">' + esc(e.note) + '</div>' : '') + (e.url ? '<div class="rdb">' + rpLink(e.url, ecT('Abrir en Calendar', 'Openen in Calendar'), e.t) + '</div>' : '')); },
  estado: (id) => { const x = ecProjects().find((y) => y.p.id === id); if (!x) return null; const { p, g } = x, git = g && /^[\w.-]+$/.test(g.owner) && /^[\w.-]+$/.test(g.repo); return ecBack('estado', 'Estado') + panel('rp-wide', p.e || '📁', esc(p.n), '', ecFact('🚀', ft('Estado'), p.decl) + ecFact('⏭', ecT('Siguiente', 'Volgende'), p.eco ? '' : p.next) + (g ? ecFact(g.failed ? '⚠' : '✔', ecT('7 días', '7 dagen'), (g.failed ? g.failed + ecT(' fallos · ', ' fouten · ') : '') + g.n + ecT(' avisos', ' meldingen')) + ecFact('🕐', ecT('Último', 'Laatste'), ecAgo(g.at) + ' · ' + g.last) : ecFact('🕐', ecT('7 días', '7 dagen'), ecT('Sin avisos', 'Geen meldingen'))) + '<div class="rdb">' + (p.eco ? rpLink('https://' + p.next, ecT('Abrir', 'Openen'), p.n) : '') + (git ? rpLink('https://github.com/' + g.owner + '/' + g.repo + '/actions', 'GitHub', p.n) : '') + '</div><div class="note mono">' + ecT('El movimiento sale de los avisos de GitHub que llegan a tu correo.', 'De activiteit komt uit de GitHub-meldingen in je e-mail.') + '</div>'); },
  clima: (date) => { const w = EC.wx.data, d = w && w.days.find((x) => x.date === date); return d && ecBack('clima', 'Clima') + panel('rp-wide', '☀', esc(ecCap(ecDayName(d.date))), esc(w.place), ecTiles([['🌡', ecT('Mín / máx', 'Min / max'), ecDeg(d.min) + ' / ' + ecDeg(d.max)], ...(isPhone() ? [['⚡', ecT('Rachas', 'Windstoten'), ecKmh(d.gust)]] : []), ['💧', ecT('Lluvia', 'Regen'), d.rain == null ? '—' : d.rain + '%'], ['☁', ecT('Cielo', 'Lucht'), ecT(d.sky || '—', { soleado: 'zonnig', parcial: 'half bewolkt', nublado: 'bewolkt', lluvia: 'regen', tormenta: 'onweer', nieve: 'sneeuw', niebla: 'mist' }[d.sky] || '—')], ['⛺', ecT('Carpa', 'Tent'), d.gust == null ? '?' : d.gust >= 35 ? '⚠' : '✔']]) + '<div class="rdb">' + rpLink(w.src.url, ecT('Fuente', 'Bron'), w.src.name) + '</div>'); },
};
/* Anexo de Prioridad: las facturas que están en su correo. Tocar una abre el correo entero, con «Traducir al español». */
const ecBillPanel = (n) => { const L = EC.fac.data || []; return panel(n ? '' : 'rp-wide', '🧾', ft('Facturas'), L.length ? String(L.length) : '', (L.length ? L.slice(0, n || 99).map((m) => mailRow(MAIL.data || { priority: [], accounts: [], rules: [] }, m)).join('') : ecFail(EC.fac) || '<div class="rdt">' + ecT('Nada', 'Niets') + '</div>') + (n && L.length > n ? '<div class="rdb"><span class="btn go2" data-go="pagos" role="link" tabindex="0">' + ecoAll() + '</span></div>' : '')); };
facturasAnexo = () => ecBillPanel(4);
let EC_SUB = '';
Object.assign(TRUE_VIEWS, ecBodies);
trueBody = function (id) { return Object.prototype.hasOwnProperty.call(TRUE_VIEWS, id) ? (EC_SUB && ecDetails[id] && ecDetails[id](EC_SUB)) || TRUE_VIEWS[id]() : null; };
for (const id of Object.keys(ecBodies)) VIEWS[id] = (M, X, sub) => { EC_SUB = sub || ''; const out = frame(id, sub, M, ''); EC_SUB = ''; return out; };
verifiedDetail = function (id, body) { return body; };
TABS.splice(1, 0, ['resumen', '📌', 'Resumen'], ['estado', '🚀', 'Estado']);
VIEWS.pagos = (M, X, sub) => frame('pagos', sub, M, MAIL.data && MAIL.open ? mailReader(MAIL.data) : ecBillPanel(0));
/* Lo que se guarda con llave en la tablet no está en esta página: se dice en dos palabras y se ofrece lo que sí. */
for (const [id, es, nl] of [
  ['casa'], ['cuentas'], ['redes'], ['archivos'], ['casos'], ['solicitudes'], ['janus'],
  ['planes', 'Aquí: «busca planes para el fin de semana».', 'Hier: “zoek uitjes voor het weekend”.'], ['radar', 'Aquí: pídeme qué buscar en Internet.', 'Hier: vraag me wat ik moet opzoeken.'], ['offline', 'Esta página necesita Internet.', 'Deze pagina heeft internet nodig.'], ['datos'],
]) if (VIEWS[id]) VIEWS[id] = (M, X, sub) => { return frame(id, sub, M, panel(id === 'datos' ? '' : 'pt-vacia', ...PANT.titulo(id, sub).slice(1, 2), ft(PANT.titulo(id, sub)[2]), '', (id === 'datos' ? ecLine('✉', 'Gmail', EC.mail.err ? '⚠' : EC.mail.data ? '✔' : '…', 'correo') + ecLine('🗓', 'Google Calendar', EC.cal.err ? '⚠' : EC.cal.data ? '✔' : '…', 'dia') + ecLine('🌐', 'Internet', EC.wx.data || EC.web ? '✔' : '…') + '<div class="note mono">' + ecT('Leo tu Gmail y tu Google Calendar con tu permiso, y busco en Internet con Claude. Lo leído se guarda solo en este aparato.', 'Ik lees je Gmail en Google Calendar met jouw toestemming en zoek op internet met Claude. Wat ik lees blijft op dit apparaat.') + '</div>'
  : '<p class="vt-t">📱 ' + (isPhone() ? ecT('Solo en tu tablet', 'Alleen op je tablet') : ecT('Solo en la app de Janus', 'Alleen in de Janus-app')) + '</p>' + (es ? '<p class="rdt">' + ecT(es, nl) + '</p>' : '')) + '<div class="btns">' + trueGo('trabajo', 'Pedir a Janus', 'Vraag Janus') + '</div>')); };
