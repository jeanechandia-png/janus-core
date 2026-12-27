'use strict';
/* ===== Janus dentro de claude.ai · lo que se ve =====
 * Va justo antes de src/app.js, solo con `node build.cjs --claude`. No dibuja otro producto: rellena la misma portada y las mismas
 * pestañas con los datos de src/en-claude.js. Lo que solo funciona en la tablet lo dice; nunca enseña un ejemplo. */
wxLocate = function () { }; // aquí la ciudad se escribe una vez: la página no pide la ubicación
const EC_FORM = { place: ecPlace() };
RP_FORMS.ec = () => EC_FORM;
const ecTasks = () => ST.newFollow.filter((f) => !(ST.follow[f.id] || {}).done);
const ecToday = () => (EC.cal.data || []).filter((e) => e.day === ecDay());
const ecOpenMail = () => (EC.mail.data ? ecMailView().priority.filter((m) => m.state !== 'done') : []);
const ecAgo = (at) => { const d = Math.max(0, Math.round((Date.now() - new Date(at)) / EC_MIN)); return d < 60 ? d + ' min' : d < 1440 ? Math.round(d / 60) + ecT(' h', ' u') : Math.round(d / 1440) + ' d'; };
const ecRead = (S) => (S.at ? '↻ ' + new Date(S.at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: EC_TZ }) : '');
const ecNone = (S, text) => '<p class="jh-empty">' + esc(S.err ? ecErr(S) : S.data ? text : '…') + '</p>';
const ecHour = (e) => (e.all ? ecT('Día', 'Dag') : e.h);
const ecLi = (rows) => '<ul>' + rows.map(([a, b]) => '<li><b>' + esc(a) + '</b> ' + esc(b) + '</li>').join('') + '</ul>';
const ecTent = (w) => (w.gust > 40 ? 'Recoge la carpa' : 'Asegura la carpa');
const ecPic = { soleado: 'sun', parcial: 'part', nublado: 'cloud', lluvia: 'rain', tormenta: 'rain', nieve: 'rain', niebla: 'cloud' };
const ecSky = (s) => IMG[ecPic[s] || 'part'], ecDeg = (n) => (n == null ? '—' : n + '°'), ecKmh = (n) => (n == null ? '—' : n + ' km/h');
