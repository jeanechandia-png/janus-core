// JANUS · recordatorios del Founder en las dashboards A/B. Usa la agenda ya existente del Core (/api/work/agenda):
// los mismos elementos que se crean hablando con Janus. No guarda una segunda agenda en el navegador.
// Avisos: con la app abierta, en pantalla y con la voz oficial (la del aparato, solo sin conexión); con la app cerrada, notificación (Web Push).
import { authHeaders, sessionToken } from './founder-session.js';
import { currentLanguage } from './language-buttons.js';
import { speakOfficial } from './assistant-voice.js';

const TEXT = {
  es: { title: 'Recordatorios', what: '¿Qué te recuerdo?', date: 'Día', time: 'Hora', repeat: 'Repetir', once: 'Una vez', daily: 'Cada día', weekly: 'Cada semana', monthly: 'Cada mes',
    kid: 'También para Kendra', add: 'Añadir', close: 'Cerrar', empty: 'No tienes recordatorios pendientes.', done: 'Hecho', remove: 'Quitar', late: 'Atrasado',
    today: 'Hoy', tomorrow: 'Mañana', signin: 'Toca «Identificarme» para usar tus recordatorios.', fail: 'No se pudo guardar. Inténtalo otra vez.',
    kidOnce: 'En la agenda de Kendra solo se pueden poner avisos de una vez.', kidFail: 'Está en tu agenda, pero no se pudo añadir a la de Kendra.',
    push: 'Activar avisos con la app cerrada', pushOn: 'Avisos activados en este dispositivo.', pushSent: 'Aviso de prueba enviado: debería aparecer ahora.',
    pushNotSent: 'Avisos activados, pero el de prueba no salió. Comprueba la conexión.', pushDenied: 'Las notificaciones están bloqueadas para JANUS en los ajustes del navegador.',
    pushOff: 'Este Janus todavía no tiene la clave de avisos.', pushNo: 'Este navegador no admite avisos con la app cerrada.', say: 'Recordatorio', later: 'En 10 minutos',
    events: 'Tus calendarios · 7 días', noEvents: 'Sin citas en los próximos 7 días.', stale: 'Ahora no se puede actualizar: ', allDay: 'Todo el día',
    hint: 'También puedes decírselo a Janus: «recuérdame mañana a las 9 llamar al gestor».' },
  nl: { title: 'Herinneringen', what: 'Waaraan herinner ik je?', date: 'Dag', time: 'Tijd', repeat: 'Herhalen', once: 'Eén keer', daily: 'Elke dag', weekly: 'Elke week', monthly: 'Elke maand',
    kid: 'Ook voor Kendra', add: 'Toevoegen', close: 'Sluiten', empty: 'Je hebt geen openstaande herinneringen.', done: 'Klaar', remove: 'Verwijderen', late: 'Te laat',
    today: 'Vandaag', tomorrow: 'Morgen', signin: 'Tik op “Inloggen” om je herinneringen te gebruiken.', fail: 'Opslaan is niet gelukt. Probeer het opnieuw.',
    kidOnce: 'In de agenda van Kendra kunnen alleen eenmalige herinneringen.', kidFail: 'Het staat in jouw agenda, maar kon niet aan die van Kendra worden toegevoegd.',
    push: 'Meldingen met gesloten app inschakelen', pushOn: 'Meldingen staan aan op dit apparaat.', pushSent: 'Testmelding verzonden: die zou nu moeten verschijnen.',
    pushNotSent: 'Meldingen staan aan, maar de testmelding is niet verzonden. Controleer de verbinding.', pushDenied: 'Meldingen zijn voor JANUS geblokkeerd in de browserinstellingen.',
    pushOff: 'Deze Janus heeft nog geen meldingssleutel.', pushNo: 'Deze browser ondersteunt geen meldingen met gesloten app.', say: 'Herinnering', later: 'Over 10 minuten',
    events: 'Je agenda’s · 7 dagen', noEvents: 'Geen afspraken in de komende 7 dagen.', stale: 'Kan nu niet worden bijgewerkt: ', allDay: 'Hele dag',
    hint: 'Je kunt het Janus ook zeggen (in het Spaans): “recuérdame mañana a las 9 llamar al gestor”.' },
};
const t = (key) => (TEXT[currentLanguage('founder')] || TEXT.es)[key];
const pad = (n) => String(n).padStart(2, '0');
export const localStamp = (date) => ({ date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`, time: `${pad(date.getHours())}:${pad(date.getMinutes())}` });

/** Lo que ya toca y todavía no se enseñó en este dispositivo. Pura. */
export function dueNow(items, now, seen) {
  return items.filter((item) => item.kind === 'reminder' && !item.done && item.time && item.date === now.date && item.time <= now.time && !seen.has(`${item.id}@${item.date}@${item.time}`));
}

const SEEN = 'janus.founder.agenda.seen';
function loadSeen() { try { return new Set(JSON.parse(localStorage.getItem(SEEN) || '[]')); } catch { return new Set(); } }
function saveSeen(seen) { try { localStorage.setItem(SEEN, JSON.stringify([...seen].slice(-200))); } catch { /* sin almacenamiento */ } }

async function api(path, method = 'GET', body) {
  const response = await fetch(path, { method, cache: 'no-store', headers: { ...authHeaders(), ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15000) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok !== true) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node && key !== 'list') node[key] = value; else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

async function enablePush() {
  if (!('serviceWorker' in navigator) || typeof window.PushManager !== 'function' || typeof Notification !== 'function') return t('pushNo');
  const info = await api('/api/work/push');
  if (!info.enabled) return t('pushOff');
  if ((await Notification.requestPermission()) !== 'granted') return t('pushDenied');
  const registration = await navigator.serviceWorker.ready;
  const raw = atob((info.publicKey + '='.repeat((4 - (info.publicKey.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  const key = Uint8Array.from(raw, (char) => char.charCodeAt(0));
  const subscription = (await registration.pushManager.getSubscription()) || (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
  await api('/api/work/push/subscription', 'POST', subscription.toJSON());
  const test = await api('/api/work/push/test', 'POST');
  return test.sent > 0 ? t('pushSent') : t('pushNotSent');
}

/** Monta la lista y la vigilancia. Devuelve { open }. */
export function mountFounderAgenda() {
  let items = [], events = [], calendars = null, dialog = null, notice = '', busy = false;
  const alerts = el('div', { className: 'janus-agenda-alerts' });
  alerts.setAttribute('role', 'alert');
  document.body.append(alerts);

  async function load() {
    if (!sessionToken()) { items = []; events = []; calendars = null; return; }
    const data = await api('/api/work/agenda?scope=own');
    items = data.items.filter((item) => item.kind === 'reminder'); events = data.events ?? []; calendars = data.calendars ?? null;
  }
  const changed = () => document.dispatchEvent(new CustomEvent('janus:founder-agenda-changed'));
  async function run(action) {
    if (busy) return;
    busy = true; notice = '';
    try { await action(); await load(); changed(); } catch { notice = sessionToken() ? t('fail') : t('signin'); }
    busy = false; paint();
  }

  function dayLabel(date) {
    const today = localStamp(new Date()).date, tomorrow = localStamp(new Date(Date.now() + 86400000)).date;
    if (date === today) return t('today');
    if (date === tomorrow) return t('tomorrow');
    const label = new Intl.DateTimeFormat(currentLanguage('founder') === 'nl' ? 'nl-NL' : 'es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
    return date < today ? `${t('late')} · ${label}` : label;
  }

  async function add(form) {
    const data = new FormData(form), text = String(data.get('text') || '').trim(), repeat = String(data.get('repeat') || ''), kid = data.get('kid') === 'on';
    if (!text) return;
    if (kid && repeat) { notice = t('kidOnce'); paintNotice(); return; }
    const when = { date: String(data.get('date')), time: String(data.get('time')) };
    await run(async () => {
      // El Core entiende la frase completa («recuérdame en tres minutos…»): lo que vale es lo que devuelve guardado.
      const { item } = await api('/api/work/agenda', 'POST', { kind: 'reminder', visibility: 'private', text, ...when, ...(repeat ? { repeat } : {}), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
      form.reset();
      if (kid) await api('/api/parent/kid/agenda', 'POST', { item: { title: item.text.slice(0, 80), date: item.date, time: item.time, kind: 'actividad' } }).catch(() => { notice = t('kidFail'); });
    });
  }

  let list, status, outside;
  const SOURCE = { google: 'Google', iphone: 'iPhone' };
  /** Citas de Google y del iPhone: se ven aquí y se cambian en su propia app. */
  function paintOutside() {
    outside.hidden = !sessionToken() || !calendars?.connected?.length;
    if (outside.hidden) { outside.replaceChildren(); return; }
    const stale = calendars.stale.map((key) => SOURCE[key]).filter(Boolean);
    outside.replaceChildren(el('h3', { textContent: t('events') }), ...(stale.length ? [el('p', { className: 'janus-agenda-status', textContent: t('stale') + stale.join(', ') })] : []),
      el('ul', { className: 'janus-agenda-list' }, ...(events.length ? events.map((item) => el('li', {}, el('div', {}, el('strong', { textContent: item.title }),
        el('small', { textContent: [dayLabel(item.date), item.time ? item.time + (item.endTime ? `–${item.endTime}` : '') : t('allDay'), SOURCE[item.source]].filter(Boolean).join(' · ') })))) : [el('li', { textContent: t('noEvents') })])));
  }
  const paintNotice = () => { if (status) status.textContent = notice; };
  function paint() {
    if (!dialog) return;
    paintNotice(); paintOutside();
    const pending = items.filter((item) => !item.done);
    list.replaceChildren(...(!sessionToken() ? [el('li', { textContent: t('signin') })] : pending.length ? pending.map((item) => el('li', {},
      el('div', {}, el('strong', { textContent: item.text }), el('small', { textContent: [dayLabel(item.date), item.time, item.repeat && t(item.repeat)].filter(Boolean).join(' · ') })),
      el('button', { type: 'button', textContent: t('done'), onclick: () => run(() => api(`/api/work/agenda/${encodeURIComponent(item.id)}`, 'PUT', { done: true })) }),
      el('button', { type: 'button', textContent: t('remove'), onclick: () => run(() => api(`/api/work/agenda/${encodeURIComponent(item.id)}`, 'DELETE')) }),
    )) : [el('li', { textContent: t('empty') })]));
  }

  async function open() {
    if (dialog) return;
    const now = localStamp(new Date(Date.now() + 3600000));
    list = el('ul', { className: 'janus-agenda-list' }); outside = el('section', { className: 'janus-agenda-outside', hidden: true });
    status = el('p', { className: 'janus-agenda-status' }); status.setAttribute('role', 'status');
    const field = (label, input) => el('label', {}, el('span', { textContent: label }), input);
    const repeat = el('select', { name: 'repeat' }, ...[['', 'once'], ['daily', 'daily'], ['weekly', 'weekly'], ['monthly', 'monthly']].map(([value, key]) => el('option', { value, textContent: t(key) })));
    const form = el('form', { className: 'janus-agenda-form', onsubmit: (event) => { event.preventDefault(); void add(event.currentTarget); } },
      field(t('what'), el('input', { name: 'text', required: true, maxLength: 300, autocomplete: 'off' })),
      field(t('date'), el('input', { name: 'date', type: 'date', required: true, defaultValue: now.date, min: localStamp(new Date()).date })),
      field(t('time'), el('input', { name: 'time', type: 'time', required: true, defaultValue: now.time })),
      field(t('repeat'), repeat),
      el('label', { className: 'janus-agenda-kid' }, el('input', { name: 'kid', type: 'checkbox' }), el('span', { textContent: t('kid') })),
      el('button', { type: 'submit', textContent: t('add') }));
    dialog = el('dialog', { className: 'janus-3d-dialog janus-agenda-dialog' }, el('h2', { textContent: t('title') }), list, outside, form, status,
      el('p', { className: 'janus-agenda-hint', textContent: t('hint') }),
      el('button', { type: 'button', textContent: t('push'), onclick: async (event) => {
        const button = event.currentTarget; button.disabled = true;
        try { notice = await enablePush(); } catch { notice = sessionToken() ? t('fail') : t('signin'); }
        button.disabled = false; paintNotice();
      } }),
      el('button', { type: 'button', textContent: t('close'), onclick: () => dialog.close() }));
    dialog.addEventListener('close', () => { dialog.remove(); dialog = null; notice = ''; });
    document.body.append(dialog); dialog.showModal(); paint();
    try { await load(); } catch { notice = t('fail'); }
    paint();
  }

  function alertFor(item) {
    const card = el('div', { className: 'janus-agenda-alert' }, el('strong', { textContent: `${item.time} · ${item.text}` }),
      el('button', { type: 'button', textContent: t('done'), onclick: () => { card.remove(); void run(() => api(`/api/work/agenda/${encodeURIComponent(item.id)}`, 'PUT', { done: true })); } }),
      ...(item.repeat ? [] : [el('button', { type: 'button', textContent: t('later'), onclick: () => { card.remove(); const next = localStamp(new Date(Date.now() + 600000)); void run(() => api(`/api/work/agenda/${encodeURIComponent(item.id)}`, 'PUT', next)); } })]),
      el('button', { type: 'button', textContent: t('close'), onclick: () => card.remove() }));
    alerts.append(card);
    try {
      navigator.vibrate?.([200, 100, 200]);
      void speakOfficial(`${t('say')}: ${item.text}`);
    } catch { /* sin voz del dispositivo: queda el aviso en pantalla */ }
  }
  async function watch() {
    if (!sessionToken() || document.hidden) return; // con la app oculta avisa la notificación
    try { await load(); } catch { return; }
    const seen = loadSeen(), due = dueNow(items, localStamp(new Date()), seen);
    for (const item of due) { seen.add(`${item.id}@${item.date}@${item.time}`); alertFor(item); }
    if (due.length) saveSeen(seen);
    if (dialog && !busy && !dialog.contains(document.activeElement?.closest('form'))) paint();
  }
  setInterval(() => void watch(), 20000);
  document.addEventListener('visibilitychange', () => void watch());
  document.addEventListener('janus:founder-session-changed', () => void watch());
  document.addEventListener('click', (event) => { if (event.target.closest?.('[data-janus-agenda]')) void open(); });
  void watch();
  return { open };
}
