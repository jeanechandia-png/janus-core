'use strict';
/* ---- Pestañas ---- */
const ecBtn = (name, label, cls) => '<span class="btn ' + (cls || '') + '"' + act(name) + '>' + label + '</span>';
const ecRow = (e, title, sub, extra) => '<div class="rp-row"><div class="rp-tx"><b>' + esc(title) + '</b><small>' + esc(sub) + '</small></div>' + (extra || '') + '</div>';
const ecFail = (S, what) => (S.err ? '<div class="note mono rdw" role="alert">⚠ ' + esc(what + ': ' + S.err.toLowerCase()) + '.</div>' : S.data ? '' : '<div class="rdt">Leyendo…</div>');
function ecEventRows(list) { return list.map((e) => ecRow('', e.t, [ecHour(e) + (e.to && !e.all ? ' – ' + e.to : ''), e.where, e.primary ? '' : e.cal].filter(Boolean).join(' · '), e.url ? rpLink(e.url, 'Abrir', e.t) : '')).join(''); }
function ecAgenda(list, S) {
  const days = [...new Set(list.map((e) => e.day))];
  return days.map((d) => panel('', '🗓', esc(ecDayName(d)[0].toUpperCase() + ecDayName(d).slice(1)), '', ecEventRows(list.filter((e) => e.day === d)))).join('') || panel('', '🗓', 'Agenda', '', ecFail(S, 'Tu agenda') || '<div class="rdt">No hay nada apuntado en las próximas semanas.</div>');
}
const ecTaskPanel = () => panel('', '📌', 'Tus tareas', String(ecTasks().length), (ecTasks().map((t) => '<div class="li2"><span>' + esc(t.x) + '</span><span class="btn"' + act('fdone', t.id, 'Hecho') + '>✔</span></div>').join('') || '<div class="rdt">Ninguna. Díselo a Janus: «apunta que…».</div>') + '<div class="note mono">Se guardan en este aparato.</div>');
const ecBodies = {
  resumen: () => {
    const B = ecBriefDay();
    return panel('rp-wide', '📌', 'Resumen de hoy', EC.brief.at && B ? ecRead(EC.brief) : '', (B ? '<p class="vt-t">' + esc(B.text) + '</p>' + B.todo.map((x) => '<div class="rp-row"><div class="rp-tx go" data-go="' + x.go + '" role="link" tabindex="0"><b>' + esc(x.t) + '</b></div></div>').join('') : '<div class="rdt">' + (EC.brief.busy ? 'Preparando tu resumen…' : esc(EC.brief.err || 'Leyendo tu correo y tu agenda…')) + '</div>') + '<div class="rdb">' + ecBtn('ecAll', '↻ Actualizar todo', 'go2') + '</div>') + ecTaskPanel();
  },
  estado: () => panel('rp-wide', '📁', 'En qué estamos', EC.git.data ? ecRead(EC.git) : '', ecFail(EC.git, 'Avisos de GitHub') + ecProjects().map(({ p, g }) => '<div class="rp-row"><div class="rp-tx"><b>' + esc(p.n) + '</b><span>' + esc([p.decl, p.eco ? '' : p.next].filter(Boolean).join(' · ')) + '</span><small>' + esc(g ? ecMove(g) + ': ' + g.last : 'Sin avisos en 7 días') + '</small></div>' + (g && g.failed ? pill('revisar', 'r') : '') + '<div class="rp-act">' + (p.eco ? rpLink('https://' + p.next, 'Abrir', p.n) : '') + (g && /^[\w.-]+$/.test(g.owner) && /^[\w.-]+$/.test(g.repo) ? rpLink('https://github.com/' + g.owner + '/' + g.repo + '/actions', 'GitHub', p.n) : '') + '</div></div>').join('') + '<div class="note mono">El movimiento sale de los avisos de GitHub que llegan a tu correo.</div>'),
  dia: () => ecAgenda((EC.cal.data || []).filter((e) => !ecOver(e)), EC.cal) + ecTaskPanel() + '<div class="rdb">' + ecBtn('ecAll', '↻ Actualizar') + '</div>',
  familia: () => ecAgenda((EC.cal.data || []).filter((e) => /famil/i.test(e.cal)), EC.cal),
  prioridades: () => { const wind = ecWind(), t = ecToday().filter((e) => !ecOver(e)); return (wind ? panel('', '⛺', 'Viento y carpa', '', '<p class="vt-t">Rachas de ' + wind.gust + ' km/h ' + esc(wind.when) + '. ' + ecTent(wind) + '.' + '</p>') : '') + (t.length ? panel('', '🗓', 'Hoy', String(t.length), ecEventRows(t)) : '') + (MAIL.data ? mailReader(MAIL.data) + mailPriority(MAIL.data) : panel('', '✉', 'Correos', '', ecFail(EC.mail, 'Tu correo'))) + ecTaskPanel(); },
  clima: () => {
    const w = EC.wx.data, S = EC.wx, wind = ecWind();
    return (w ? panel('rp-wide', '☀', esc(w.place), ecRead(S), '<p class="vt-t">' + esc([w.temp != null ? 'Ahora ' + ecDeg(w.temp) : '', w.sky, 'hoy de ' + ecDeg(w.min) + ' a ' + ecDeg(w.max), 'viento ' + ecKmh(w.wind), 'rachas ' + ecKmh(w.gust), w.rain != null ? 'lluvia ' + w.rain + '%' : ''].filter(Boolean).join(' · ')) + '</p>' +
      w.days.map((d) => ecRow('', ecDayName(d.date), [d.sky, 'rachas ' + ecKmh(d.gust), d.rain != null ? 'lluvia ' + d.rain + '%' : ''].filter(Boolean).join(' · '), '<b class="mono rp-n">' + ecDeg(d.min) + ' / ' + ecDeg(d.max) + '</b>')).join('') + '<div class="rdb">' + rpLink(w.src.url, 'Fuente: ' + (w.src.name || 'ver')) + ecBtn('ecWx', '↻ Actualizar') + '</div>') +
      panel('', '⛺', 'Viento y carpa', '', '<p class="vt-t">' + (wind ? 'Rachas de ' + wind.gust + ' km/h ' + esc(wind.when) + '. ' + ecTent(wind) + '.' : [w.gust, ...w.days.map((d) => d.gust)].some((n) => n == null) ? 'La fuente no da las rachas de todos los días: no puedo asegurarte que no haya viento fuerte.' : 'Sin rachas de 35 km/h o más en los días leídos.') + '</p>') : ecPlace() ? panel('', '☀', 'Clima', '', S.err ? ecFail(S, 'El tiempo') + '<div class="rdb">' + ecBtn('ecWx', '↻ Reintentar', 'go2') + '</div>' : '<div class="rdt">Buscando el tiempo de ' + esc(ecPlace()) + '…</div>') : '') +
      panel('', '📍', 'Tu ciudad', esc(ecPlace()), '<div class="cuf">' + rpInput('ec', 'place', 'Ciudad', EC_FORM.place, 'type="text" maxlength="60"') + '<span class="btn go2"' + act('ecPlace') + '>Guardar</span></div><div class="note mono">Se guarda en este aparato.</div>');
  },
};
Object.assign(TRUE_VIEWS, ecBodies);
trueBody = function (id) { return Object.prototype.hasOwnProperty.call(TRUE_VIEWS, id) ? TRUE_VIEWS[id]() : null; };
for (const id of Object.keys(ecBodies)) VIEWS[id] = (M, X, sub) => frame(id, sub, M, '');
verifiedDetail = function (id, body) { return body; };
TABS.splice(1, 0, ['resumen', '📌', 'Resumen'], ['estado', '📁', 'En qué estamos']);
/* Lo que se guarda con llave en la tablet no está en esta página: se dice y se ofrece lo que sí. */
for (const [id, text] of Object.entries({
  casa: 'Las luces y los aparatos se mandan desde Janus en tu tablet, cuando conectes Smart Life. Desde esta página no se puede.', pagos: 'Tus pagos y sus avisos se guardan en Janus, en tu tablet.', cuentas: 'La contabilidad se guarda en Janus, en tu tablet.', redes: 'Tus cuentas y publicaciones se llevan desde Janus, en tu tablet.',
  planes: 'Los planes guardados están en Janus, en tu tablet. Pídeme aquí «busca planes para el fin de semana» y te los busco.', archivos: 'Tus archivos se guardan en Janus, en tu tablet.', casos: 'Tus casos privados se guardan con llave en tu tablet.', solicitudes: 'Las solicitudes de tus productos se leen desde Janus, en tu tablet.', radar: 'El radar se consulta desde Janus, en tu tablet. Pídeme aquí lo que quieras buscar en Internet.', offline: 'Trabajar sin Internet es cosa de Janus en tu tablet. Esta página lo necesita.', janus: 'Los ajustes y aprobaciones de Janus están en tu tablet.', datos: 'Aquí leo tu Gmail y tu Google Calendar con tu permiso, y busco en Internet con Claude. Nada se guarda fuera de este aparato.',
})) if (VIEWS[id]) VIEWS[id] = (M, X, sub) => { const t = TABS.find((x) => x[0] === id); return frame(id, sub, M, panel('', t[1], ft(t[2]), '', '<p class="vt-t">' + esc(text) + '</p><div class="btns">' + trueGo('resumen', 'Ver el resumen', 'Samenvatting') + trueGo('trabajo', 'Pedírselo a Janus', 'Aan Janus vragen') + '</div>')); };
