'use strict';
/* ---- Agenda ---- */
const ecLocal = (d) => new Intl.DateTimeFormat('sv-SE', { timeZone: EC_TZ, dateStyle: 'short', timeStyle: 'medium' }).format(d).replace(' ', 'T');
const ecDay = (d) => ecLocal(d || new Date()).slice(0, 10);
async function ecEvents(from, to) {
  const cals = EC.cals || (EC.cals = (await ecTool('Google Calendar', 'list_calendars', {})).calendars || [{ id: undefined, summary: '' }]), out = [], failed = [];
  await Promise.all(cals.map(async (c) => {
    try { for (const e of (await ecTool('Google Calendar', 'list_events', { ...(c.id ? { calendarId: c.id } : {}), startTime: from, endTime: to, orderBy: 'startTime', pageSize: 100 })).events || []) if (e.status !== 'cancelled') { const s = e.start || {}, z = e.end || {}, all = !s.dateTime; out.push({ id: e.id, t: ecPlain(e.summary) || ecT('Sin título', 'Zonder titel'), all, day: all ? String(s.date).slice(0, 10) : ecDay(new Date(s.dateTime)), h: all ? '' : ecLocal(new Date(s.dateTime)).slice(11, 16), to: z.dateTime ? ecLocal(new Date(z.dateTime)).slice(11, 16) : '', end: z.dateTime || z.date || '', where: ecPlain(e.location), note: ecPlain(String(e.description || '').replace(/<br\s*\/?>|<\/(p|div|li)>|\n/gi, ' ¶ ')).split(' ¶ ').map((x) => x.replace(/¶/g, '').trim()).filter(Boolean).join('\n').slice(0, 6000), who: (e.attendees || []).filter((a) => !a.self && !a.resource).map((a) => ecPlain(a.displayName || a.email)).slice(0, 30), cal: ecPlain(c.summary), primary: !!c.primary || !c.id, url: /^https:\/\/(www|calendar)\.google\.com\//.test(e.htmlLink || '') ? e.htmlLink : '' }); } }
    catch (e) { failed.push(e); }
  }));
  if (failed.length === cals.length) { EC.cals = null; throw failed[0]; }
  return out.sort((a, b) => (a.day + (a.h || '00')).localeCompare(b.day + (b.h || '00')));
}
const ecCal = (force) => ecLoad('cal', 5, () => ecEvents(ecDay() + 'T00:00:00', ecDay(new Date(Date.now() + 35 * 864e5)) + 'T00:00:00'), force);
const ecOver = (e) => !e.all && e.end && new Date(e.end) < new Date();
