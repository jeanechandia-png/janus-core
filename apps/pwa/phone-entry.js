import { currentLanguage } from './language-buttons.js';
import { authHeaders, sessionToken } from './founder-session.js';

/**
 * «Mi teléfono»: un teléfono nuevo ya pasó su Face ID y espera el sí del Founder. Se pregunta una sola vez, en la tablet.
 * El mismo dibujo sale en los dos aparatos: así se sabe que es ese teléfono y no el de otra persona. Sin códigos.
 */
const EVERY_MS = 2_500;
const TEXT = {
  es: { title: '¿Eres tú?', hint: (name) => `Un ${name} quiere entrar en JANUS. Di que sí solo si tu teléfono enseña este mismo dibujo.`, yes: 'Sí, soy yo', no: 'No soy yo' },
  nl: { title: 'Ben jij dit?', hint: (name) => `Een ${name} wil JANUS openen. Zeg alleen ja als je telefoon dezelfde afbeelding toont.`, yes: 'Ja, dat ben ik', no: 'Nee, niet ik' },
};
export const onThisDevice = (host) => host === 'localhost' || host === '127.0.0.1' || host === '[::1]';

export function mountPhoneEntry({ host = location.hostname } = {}) {
  if (!onThisDevice(host)) return null;
  let dialog = null, shown = '', busy = false;
  const hide = () => { dialog?.remove(); dialog = null; shown = ''; };
  const answer = async (id, yes) => {
    hide();
    await fetch('/api/phone-entry', { method: 'POST', headers: { ...authHeaders(), 'content-type': 'application/json' }, body: JSON.stringify({ id, yes }) }).catch(() => {}); // sin conexión: vuelve a preguntar
  };
  function show(visit) {
    if (visit.id === shown) return;
    hide(); shown = visit.id;
    const text = TEXT[currentLanguage('founder')] ?? TEXT.es;
    dialog = document.createElement('dialog'); dialog.className = 'janus-eco-dialog janus-phone-entry'; dialog.setAttribute('aria-label', text.title);
    const title = document.createElement('h2'), sign = document.createElement('output'), hint = document.createElement('p'), yes = document.createElement('button'), no = document.createElement('button');
    title.textContent = text.title; sign.textContent = visit.dibujo; hint.textContent = text.hint(visit.name);
    yes.type = no.type = 'button'; yes.className = 'go'; yes.textContent = text.yes; no.textContent = text.no;
    yes.addEventListener('click', () => { void answer(visit.id, true); }); no.addEventListener('click', () => { void answer(visit.id, false); });
    dialog.addEventListener('cancel', (event) => event.preventDefault());
    dialog.append(title, sign, hint, yes, no); document.body.append(dialog); dialog.showModal();
  }
  async function look() {
    if (busy || document.hidden || !sessionToken()) return;
    busy = true;
    try {
      const response = await fetch('/api/phone-entry', { headers: authHeaders(), cache: 'no-store' });
      if (response.ok) { const { visit } = await response.json(); if (visit) show(visit); else hide(); }
    } catch { /* sin conexión con JANUS: se vuelve a mirar */ }
    busy = false;
  }
  const timer = setInterval(look, EVERY_MS); void look();
  document.addEventListener('visibilitychange', () => { void look(); });
  addEventListener('pagehide', () => clearInterval(timer));
  return { look };
}
