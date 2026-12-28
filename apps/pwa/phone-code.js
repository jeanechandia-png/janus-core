import { currentLanguage } from './language-buttons.js';
import { authHeaders, sessionToken } from './founder-session.js';

/**
 * «Mi teléfono»: cuando el teléfono abre JANUS desde su icono por primera vez, el código sale SOLO en la tablet, en grande.
 * El código lo crea la pieza janus-enlace; aquí solo se enseña, y únicamente en el propio aparato y con el Founder dentro.
 */
const EVERY_MS = 4_000;
const TEXT = {
  es: { title: 'Código para tu teléfono', hint: 'Escríbelo en el teléfono.', close: 'Cerrar' },
  nl: { title: 'Code voor je telefoon', hint: 'Typ hem in op je telefoon.', close: 'Sluiten' },
};
export const onThisDevice = (host) => host === 'localhost' || host === '127.0.0.1' || host === '[::1]';

export function mountPhoneCode({ host = location.hostname } = {}) {
  if (!onThisDevice(host)) return null;
  let dialog = null, shown = '', dismissed = '', busy = false;
  const hide = () => { dialog?.remove(); dialog = null; shown = ''; };
  function show(code) {
    if (code === shown || code === dismissed) return;
    hide(); shown = code;
    const text = TEXT[currentLanguage('founder')] ?? TEXT.es;
    dialog = document.createElement('dialog'); dialog.className = 'janus-eco-dialog janus-phone-code'; dialog.setAttribute('aria-label', text.title);
    const title = document.createElement('h2'), digits = document.createElement('output'), hint = document.createElement('p'), close = document.createElement('button');
    title.textContent = text.title; digits.textContent = code; hint.textContent = text.hint; close.type = 'button'; close.className = 'go'; close.textContent = text.close;
    close.addEventListener('click', () => dialog?.close());
    dialog.addEventListener('close', () => { if (shown) dismissed = shown; hide(); });
    dialog.append(title, digits, hint, close); document.body.append(dialog); dialog.showModal();
  }
  async function look() {
    if (busy || document.hidden || !sessionToken()) return;
    busy = true;
    try {
      const response = await fetch('/api/phone-code', { headers: authHeaders(), cache: 'no-store' });
      const code = response.ok ? (await response.json()).code : null;
      if (code) show(String(code)); else if (response.ok) hide(); // ya entró, o caducó
    } catch { /* sin conexión con JANUS: se vuelve a mirar */ }
    busy = false;
  }
  const timer = setInterval(look, EVERY_MS); void look();
  document.addEventListener('visibilitychange', () => { void look(); });
  addEventListener('pagehide', () => clearInterval(timer));
  return { look };
}
