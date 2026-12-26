// JANUS · la casa real del Founder en la pestaña «Casa» de A y B. Lee y ordena por /api/home; no guarda nada en el navegador.
import { authHeaders, sessionToken } from './founder-session.js';
import { currentLanguage } from './language-buttons.js';

const T = {
  es: { live: 'EN VIVO', unlinked: 'SIN CONECTAR', signin: 'Toca «Identificarme» para ver tu casa.', none: 'Tu casa todavía no está conectada.', link: 'Conectar mi casa', wait: 'Comprobando…', on: 'encendido', off: 'apagado', gone: 'sin conexión', linked: 'conectado', see: 'Ver', turnOn: 'Encender', turnOff: 'Apagar',
    fail: 'No pude hacerlo ahora.', say: 'También puedes decírselo a Janus: «apaga la luz de la terraza», «pon la calefacción a 21», «sube el volumen de la tele».', up: 'Más', down: 'Menos', mute: 'Silencio', count: (n, t) => `${n} de ${t} encendidos`, cam: 'Cámara en directo', close: 'Cerrar', camFail: 'Este navegador no puede mostrar la imagen de la cámara.', photo: 'Foto de este momento. Tuya la descifra en su nube para enseñártela; Janus no la guarda.', empty: 'Sin órdenes en esta sesión.' },
  nl: { live: 'LIVE', unlinked: 'NIET VERBONDEN', signin: 'Tik op “Inloggen” om je huis te zien.', none: 'Je huis is nog niet verbonden.', link: 'Mijn huis verbinden', wait: 'Controleren…', on: 'aan', off: 'uit', gone: 'geen verbinding', linked: 'verbonden', see: 'Bekijken', turnOn: 'Aan', turnOff: 'Uit',
    fail: 'Dat lukt nu niet.', say: 'Je kunt het Janus ook zeggen (in het Spaans): “apaga la luz de la terraza”.', up: 'Harder', down: 'Zachter', mute: 'Dempen', count: (n, t) => `${n} van ${t} aan`, cam: 'Live camera', close: 'Sluiten', camFail: 'Deze browser kan het camerabeeld niet tonen.', photo: 'Foto van dit moment. Tuya ontsleutelt hem in de cloud; Janus bewaart hem niet.', empty: 'Nog geen opdrachten in deze sessie.' },
};
const tr = () => T[currentLanguage('founder')] || T.es;
const comma = (value) => String(value).replace('.', ',');

/** Texto de estado de un aparato. Pura. */
export function deviceLine(device, t = T.es) {
  if (!device.online) return t.gone;
  return [device.on === undefined ? '' : device.on ? t.on : t.off, device.temp === undefined ? '' : comma(device.temp) + '°', device.current === undefined ? '' : `(${comma(device.current)}°)`].filter(Boolean).join(' · ') || t.linked;
}

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) { if (key.startsWith('on')) node.addEventListener(key.slice(2), value); else if (key in node) node[key] = value; else node.setAttribute(key, value); }
  node.append(...children); return node;
}

export function mountFounderCasa() {
  const root = document.getElementById('app'); if (!root) return;
  let data = null, token = '', loading = false, busy = false, notice = '', log = [], stamp = 0;
  const painted = new WeakMap();
  const button = (label, name, run) => el('button', { type: 'button', className: 'btn2 jcasa-b', textContent: label, 'aria-label': `${label}: ${name}`, disabled: busy, onclick: (event) => { event.stopPropagation(); void run(); } });

  async function call(body) {
    const response = await fetch('/api/home', { method: body ? 'POST' : 'GET', cache: 'no-store', headers: { ...authHeaders(), ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(25000) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.ok !== true) throw new Error(response.status === 502 && result.error ? result.error : tr().fail);
    if (Array.isArray(result.devices)) window.JanusTvLinked = result.devices.some((device) => device.kind === 'tv'); // «sube el volumen» es de la tele si hay una
    return result;
  }
  async function load() {
    token = sessionToken() || '';
    if (!token) { data = null; paint(); return; }
    if (loading) return; loading = true;
    const mine = token;
    try { const next = await call(); if (mine === sessionToken()) { data = next; } } catch (error) { notice = error.message; }
    loading = false; stamp++; paint();
  }
  async function send(body) {
    if (busy) return; busy = true; notice = tr().wait; stamp++; paint();
    try { notice = (await call(body)).message || ''; log = [new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) + ' · ' + notice, ...log].slice(0, 8); } catch (error) { notice = error.message; }
    busy = false; stamp++; paint(); await load();
  }
  async function camera(device) {
    if (busy) return; busy = true; notice = tr().wait; stamp++; paint();
    try {
      const { url, type } = await call({ id: device.id, camera: true }), t = tr(), photo = type === 'photo';
      const view = photo ? el('img', { src: url, alt: `${t.cam}: ${device.name}` }) : el('video', { autoplay: true, muted: true, controls: true, playsInline: true, src: url }), text = el('p', { textContent: photo ? t.photo : '' });
      const dialog = el('dialog', { className: 'jcasa-cam', 'aria-label': t.cam }, el('strong', { textContent: device.name }), view, text, el('button', { type: 'button', className: 'btn2', textContent: t.close, onclick: () => dialog.close() }));
      view.addEventListener('error', () => { text.textContent = t.camFail; });
      dialog.addEventListener('close', () => { view.removeAttribute('src'); view.load?.(); dialog.remove(); });
      document.body.append(dialog); dialog.showModal(); notice = '';
    } catch (error) { notice = error.message; }
    busy = false; stamp++; paint();
  }
  function controls(device) {
    const t = tr(), name = device.name;
    if (device.kind === 'camera') return [button(t.see, name, () => camera(device))];
    const list = device.canSwitch ? [button(device.on ? t.turnOff : t.turnOn, name, () => send(device.kind === 'tv' ? { id: device.id, key: device.on ? 'off' : 'on' } : { id: device.id, cmd: device.on ? 'off' : 'on' }))] : [];
    if (device.canTemp) list.push(button('−1°', name, () => send({ id: device.id, cmd: 'stepTemp', value: -1 })), button('+1°', name, () => send({ id: device.id, cmd: 'stepTemp', value: 1 })));
    if (device.kind === 'tv') { list.push(button(t.down, name, () => send({ id: device.id, key: 'volumeDown' })), button(t.up, name, () => send({ id: device.id, key: 'volumeUp' })), button(t.mute, name, () => send({ id: device.id, key: 'mute' }))); if (device.ps5) list.push(button('PS5', name, () => send({ id: device.id, key: 'ps5' }))); }
    return list;
  }
  function content(part) {
    const t = tr(), line = (text) => el('p', { textContent: text });
    if (!sessionToken()) return [line(t.signin)];
    if (part === 'log') return log.length ? log.map(line) : [line(t.empty)];
    if (part === 'how') return [line(t.say)];
    if (!data) return [line(notice || t.wait)];
    if (!data.connected) return [line(t.none), ...(part === 'devices' ? [el('button', { type: 'button', className: 'btn2', textContent: t.link, 'data-janus-ecosystem': 'links' })] : [])];
    if (part === 'scenes') return [el('div', { className: 'a2sc' }, ...data.scenes.map((scene) => button(scene.label, 'Casa', () => send({ scene: scene.id })))), ...(notice ? [el('p', { textContent: notice, role: 'status' })] : [])];
    return [...(data.problem ? [line(data.problem)] : []), ...data.devices.map((device) => el('div', { className: 'jcasa-d' }, el('span', { className: 'tx' }, el('b', { textContent: device.name }), el('small', { textContent: `${device.room} · ${deviceLine(device, t)}` })), el('span', { className: 'jcasa-c' }, ...controls(device))))];
  }
  function paint() {
    for (const node of root.querySelectorAll('[data-home-live]')) {
      const key = `${node.dataset.homeLive}|${stamp}|${busy}|${currentLanguage('founder')}|${Boolean(sessionToken())}`;
      if (painted.get(node) === key) continue; painted.set(node, key); node.replaceChildren(...content(node.dataset.homeLive));
    }
    if (root.querySelector('[data-home-live]')) for (const badge of root.querySelectorAll('.vh .src.ex')) {
      const text = data?.connected ? tr().live : tr().unlinked; if (badge.textContent !== text) badge.textContent = text;
    }
    for (const node of root.querySelectorAll('[data-home-summary]')) {
      const t = tr(), able = data?.devices?.filter((item) => item.on !== undefined) ?? [];
      const text = !sessionToken() ? t.signin : !data ? t.wait : !data.connected ? t.none : t.count(able.filter((item) => item.on).length, able.length);
      if (node.textContent !== text) node.textContent = text;
    }
  }
  // Los botones de escena de la portada mandan a la casa real, no al ejemplo.
  const scene = (event) => {
    const target = event.target.closest?.('[data-act="scene"]'); if (!target || (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault(); event.stopImmediatePropagation(); void send({ scene: target.dataset.arg });
  };
  root.addEventListener('click', scene, true); root.addEventListener('keydown', scene, true);
  const visible = () => root.querySelector('[data-home-live],[data-home-summary]');
  let last = 0;
  new MutationObserver(() => { if (visible() && Date.now() - last > 15000) { last = Date.now(); void load(); } paint(); }).observe(root, { childList: true, subtree: true });
  document.addEventListener('janus:founder-session-changed', () => { data = null; log = []; notice = ''; stamp++; paint(); void load(); });
  document.addEventListener('janus:language-changed', paint);
  setInterval(() => { if (!document.hidden && visible() && !busy) void load(); }, 30000);
  if (visible()) void load(); else paint();
}
