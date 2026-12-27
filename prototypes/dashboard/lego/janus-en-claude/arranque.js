'use strict';
/* ---- Puesta en marcha ---- */
function ecSetPlace(name) { const p = String(name || '').trim().slice(0, 60); if (!p) return; EC_FORM.place = p; ecKeep.set('place', p); EC.wx.data = null; EC.wx.at = 0; EC.wx.err = ''; ecKeep.set('wx', { data: null }); }
async function ecAll(force) {
  void ecGit(force); void ecPromo(force); void ecBills(force); const wx = ecWeather(force);
  await Promise.all([ecMail(force), ecCal(force)]); await Promise.all([MAIL.load(true), ecSort(EC.mail.data || []), Promise.race([wx, ecWait(20000)])]); MAIL.data = EC.mail.data ? ecMailView() : MAIL.data;
  if (EC.mail.data || EC.cal.data) await ecBrief(force); ecPaint();
}
Object.assign(SALA_ACTS, { ecAll: () => { void ecAll(true); }, ecWx: () => { void ecWeather(true); }, ecCity: () => { const i = document.querySelector('.jh-city input'); if (i) i.focus(); }, ecPlace: () => { ecSetPlace(EC_FORM.place); void ecWeather(true); } });
document.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.matches && ev.target.matches('[data-rf="ec.place"]')) { ev.preventDefault(); ev.target.blur(); SALA_ACTS.ecPlace(); rerender(); } });
document.addEventListener('click', (ev) => { const c = ev.target.closest && ev.target.closest('[data-home-card]'), S = c && { clima: EC.wx }[c.dataset.homeCard]; if (S && S.err) void ecAll(true); });
setTimeout(() => void ecAll(false), 50);
setInterval(() => { if (!document.hidden) void ecAll(false); }, 5 * EC_MIN);
document.addEventListener('visibilitychange', () => { if (!document.hidden) void ecAll(false); });
