'use strict';
/* ---- Puesta en marcha ---- */
function ecSetPlace(name) { const p = String(name || '').trim().slice(0, 60); if (!p) return; EC_FORM.place = p; ecKeep.set('place', p); EC.wx.data = null; EC.wx.at = 0; EC.wx.err = ''; ecKeep.set('wx', { data: null }); }
async function ecAll(force) {
  void ecGit(force); void ecPromo(force); const wx = ecWeather(force);
  await Promise.all([ecMail(force), ecCal(force)]); await Promise.all([MAIL.load(true), ecSort(EC.mail.data || []), Promise.race([wx, ecWait(20000)])]); MAIL.data = EC.mail.data ? ecMailView() : MAIL.data;
  if (EC.mail.data || EC.cal.data) await ecBrief(force); ecPaint();
}
Object.assign(SALA_ACTS, { ecAll: () => { void ecAll(true); }, ecWx: () => { void ecWeather(true); }, ecPlace: () => { ecSetPlace(EC_FORM.place); void ecWeather(true); } });
document.addEventListener('click', (ev) => { const c = ev.target.closest && ev.target.closest('[data-home-card]'), S = c && { prioridades: EC.mail, dia: EC.cal, clima: EC.wx, estado: EC.git }[c.dataset.homeCard]; if (S && S.err) void ecAll(true); });
setTimeout(() => void ecAll(false), 50);
setInterval(() => { if (!document.hidden) void ecAll(false); }, 5 * EC_MIN);
document.addEventListener('visibilitychange', () => { if (!document.hidden) void ecAll(false); });
