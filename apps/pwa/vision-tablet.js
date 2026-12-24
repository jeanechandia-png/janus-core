// JANUS · host de gestos para la tablet (navegador). Reutiliza el MISMO motor LEGO vision-gesture
// (servido en /vision-gesture.js desde packages/modules/vision-gesture/src/index.js); aquí no se duplica la lógica.
//
// Límites deliberados:
// - Se enciende al entrar el Founder (orden del 24-12-2026) o con su botón, y solo en las dashboards A/B (nunca en Kendra).
// - Cámara frontal en memoria; ni imágenes ni coordenadas salen del dispositivo ni se guardan.
// - Las intenciones actúan DENTRO de esta página (cursor, toque, desplazamiento, multimedia) y, para multimedia sin nada
//   sonando aquí, en la tele Samsung conectada por /api/home con la sesión del Founder. No autorizan nada.
// - Se apaga al ocultar la app, al cerrar la página, si la cámara se corta o si falla el reconocedor.
// - Zoom bimanual: no disponible en la tablet (la maqueta aprobada no se escala); se informa, no se simula.
import { createVisionController, handObservation } from './vision-gesture.js';

const TEXT = {
  es: {
    preparing: 'Preparando los gestos por primera vez (unos 17 MB). Puede tardar unos minutos…',
    signin: 'Para preparar los gestos, toca primero «Identificarme»',
    missing: 'No se pudieron preparar los gestos. Comprueba la conexión y vuelve a tocar el botón',
    starting: 'Gestos: abriendo la cámara…',
    ready: 'Gestos listos: muestra la palma abierta para activar',
    on: 'Gestos activos · índice = cursor · pinza = tocar · palma arriba/abajo = desplazar · palma de lado = siguiente/anterior · ✌ = reproducir/pausa · 👍👎 = volumen · puño = stop',
    'media.toggle': 'Reproducir / pausa', 'media.stop': 'Stop', 'media.next': 'Siguiente', 'media.previous': 'Anterior', 'media.up': 'Más volumen', 'media.down': 'Menos volumen', 'media.none': 'No hay nada reproduciéndose aquí ni tele conectada',
    off: 'Gestos en pausa: palma abierta para activar',
    zoom: 'El zoom con dos manos no está disponible en la tablet',
    stopped: 'Gestos apagados; cámara liberada',
    denied: 'Sin permiso de cámara: gestos apagados',
    failed: 'Gestos apagados por un error del reconocedor',
    unsupported: 'Este navegador no permite gestos con cámara',
  },
  nl: {
    preparing: 'Gebaren worden eenmalig voorbereid (ongeveer 17 MB). Dit kan enkele minuten duren…',
    signin: 'Tik eerst op “Inloggen” om de gebaren voor te bereiden',
    missing: 'Gebaren konden niet worden voorbereid. Controleer de verbinding en tik opnieuw',
    starting: 'Gebaren: camera wordt geopend…',
    ready: 'Gebaren klaar: toon een open hand om te activeren',
    on: 'Gebaren actief · wijsvinger = cursor · knijpen = tikken · hand omhoog/omlaag = scrollen · hand opzij = volgende/vorige · ✌ = afspelen/pauze · 👍👎 = volume · vuist = stop',
    'media.toggle': 'Afspelen / pauze', 'media.stop': 'Stop', 'media.next': 'Volgende', 'media.previous': 'Vorige', 'media.up': 'Harder', 'media.down': 'Zachter', 'media.none': 'Hier speelt niets af en er is geen tv gekoppeld',
    off: 'Gebaren gepauzeerd: open hand om te activeren',
    zoom: 'Zoomen met twee handen is niet beschikbaar op de tablet',
    stopped: 'Gebaren uit; camera vrijgegeven',
    denied: 'Geen cameratoestemming: gebaren uit',
    failed: 'Gebaren uit door een fout van de herkenner',
    unsupported: 'Deze browser ondersteunt geen gebaren met camera',
  },
};
export function visionText(lang, key) { return (TEXT[lang] || TEXT.es)[key] || TEXT.es[key] || ''; }

/** Resultado del worker → fotograma del motor LEGO (misma forma que produce el sidecar de escritorio). */
export function frameFromHands(hands) {
  const observed = (Array.isArray(hands) ? hands : []).slice(0, 2)
    .map((hand) => handObservation(hand?.landmarks, hand?.gesture))
    .filter(Boolean);
  // En la tablet la presencia se deduce de una mano visible; no hay detector facial ni saludo aquí.
  const frame = { present: observed.length > 0, hand: observed.length === 1 ? observed[0] : null };
  if (observed.length === 2) frame.hands = observed;
  return frame;
}

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const between = (n, low, high) => Math.max(low, Math.min(high, n));
// La mano entera tiene que caber en la imagen: esta zona central de la cámara equivale a toda la pantalla.
const REACH = { left: 0.2, right: 0.8, top: 0.28, bottom: 0.74 };
const HAND_MEMORY_MS = 1500;

/**
 * Sigue una mano real entre fotogramas y la entrega estable al motor:
 * - el cursor sale del nudillo del índice, que no se mueve al cerrar la pinza, y no de la punta;
 * - llega a los cuatro bordes, suaviza el temblor y queda quieto mientras se cierra la pinza;
 * - una detección perdida o una segunda mano en la imagen no apagan el control.
 */
export function createHandTracker({ memoryMs = HAND_MEMORY_MS } = {}) {
  let place = null, seenAt = -Infinity, hold = null, knuckle = null;
  const reading = (hand) => {
    if (!Array.isArray(hand?.landmarks) || hand.landmarks.length !== 21) return null;
    if (!hand.landmarks.every((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y) && p.x > -0.35 && p.x < 1.35 && p.y > -0.35 && p.y < 1.35)) return null;
    const points = hand.landmarks.map((p) => ({ x: between(p.x, 0, 1), y: between(p.y, 0, 1) }));
    const observed = handObservation(points, hand.gesture);
    if (!observed) return null;
    const raw = hand.landmarks, wrist = raw[0], size = gap(wrist, raw[9]) || 1;
    const out = (tip) => gap(raw[tip], wrist) / (gap(raw[tip - 2], wrist) || 1);
    observed.pinch = gap(raw[4], raw[8]) / size;
    // Señalar hacia la cámara o pinzar con los demás dedos recogidos confunde al clasificador; los dedos lo aclaran.
    if (observed.gesture !== 'Pointing_Up' && observed.gesture !== 'Open_Palm' && out(8) > 1.15 && [12, 16, 20].every((tip) => out(tip) < 0.9)) observed.gesture = 'Pointing_Up';
    if (observed.gesture === 'Closed_Fist' && observed.pinch < 0.3 && gap(raw[8], wrist) / size > 1.05) observed.gesture = 'None';
    return { observed, knuckle: raw[5] };
  };
  return {
    frame(hands, now) {
      const seen = (Array.isArray(hands) ? hands : []).slice(0, 2).map(reading).filter(Boolean);
      if (!seen.length) return { present: now - seenAt < memoryMs, hand: null };
      if (now - seenAt >= memoryMs) { place = null; hold = null; knuckle = null; }
      // Con dos manos manda la que ya mandaba.
      const chosen = seen.length === 1 ? seen[0] : knuckle
        ? seen.reduce((a, b) => (gap(a.knuckle, knuckle) <= gap(b.knuckle, knuckle) ? a : b))
        : seen.find((item) => item.observed.gesture === 'Open_Palm') ?? seen[0];
      knuckle = chosen.knuckle; seenAt = now;
      const goal = {
        x: between((1 - knuckle.x - REACH.left) / (REACH.right - REACH.left), 0, 1),
        y: between((knuckle.y - REACH.top) / (REACH.bottom - REACH.top), 0, 1),
      };
      if (!place) place = goal;
      else { const ease = between(0.3 + gap(goal, place) * 5, 0.3, 0.9); place = { x: place.x + (goal.x - place.x) * ease, y: place.y + (goal.y - place.y) * ease }; }
      const { observed } = chosen;
      if (observed.pinch > 0.6 || observed.gesture === 'Open_Palm') hold = null;
      else if (!hold) hold = { ...place };
      else if (gap(place, hold) > 0.09) hold = { ...place, free: true };
      const at = hold && !hold.free ? hold : place;
      return { present: true, hand: { ...observed, x: at.x, y: at.y } };
    },
  };
}

const ACTIONABLE = 'a[href],button,summary,[role="button"],[role="tab"],[role="link"],[data-go],input,select,label,[tabindex]:not([tabindex="-1"])';
const TAP_SLOP_PX = 48;

const scrolls = (win, node) => /(auto|scroll)/.test(win.getComputedStyle(node).overflowY || '') && node.scrollHeight > node.clientHeight + 1;
function scrollableAt(doc, win, element) {
  for (let node = element; node && node !== doc.body && node !== doc.documentElement; node = node.parentElement) if (scrolls(win, node)) return node;
  // Con una ventana abierta se mueve su contenido, no la página de detrás.
  const windows = doc.querySelectorAll ? [...doc.querySelectorAll('dialog[open],[popover]')].filter((node) => node.clientHeight && !/janus-vision/.test(String(node.className))) : [];
  const front = windows.at(-1);
  if (front) { const inside = [front, ...front.querySelectorAll('*')].filter((node) => scrolls(win, node)).sort((a, b) => b.clientHeight - a.clientHeight)[0]; if (inside) return inside; }
  return doc.scrollingElement || doc.documentElement;
}

/** El control bajo un punto: uno estándar o cualquier pieza que la página presente como pulsable. */
function controlAt(doc, win, left, top) {
  const element = doc.elementFromPoint(left, top);
  if (!element) return null;
  const known = element.closest?.(ACTIONABLE);
  if (known) return known;
  return win.getComputedStyle(element).cursor === 'pointer' ? element : null;
}
const NEAR = [[0, 0], ...[18, 34].flatMap((r) => [[0, -r], [r, 0], [0, r], [-r, 0], [r * 0.7, -r * 0.7], [r * 0.7, r * 0.7], [-r * 0.7, r * 0.7], [-r * 0.7, -r * 0.7]])];
const TYPING = 'input:not([type=button],[type=submit],[type=checkbox],[type=radio],[type=range],[type=file],[type=color]),textarea,[contenteditable="true"]';

/**
 * Traduce intenciones no autorizantes del motor a acciones dentro de la página.
 * Entorno inyectable (document/window) para probarlo sin navegador.
 */
/**
 * Multimedia por gestos en la tablet: primero lo que suena dentro de Janus (vídeo/audio de la página); si no hay nada,
 * la tele Samsung conectada (misma ruta /api/home que la pestaña «Casa»). Devuelve la clave del texto mostrado.
 */
export function pageMediaAction(doc, type, direction) {
  const all = doc.querySelectorAll ? [...doc.querySelectorAll('video,audio')].filter((node) => !node.srcObject) : [];
  const media = all.find((node) => !node.paused) || all.find((node) => node.currentTime > 0) || null;
  if (!media) return false;
  if (type === 'media.toggle') { if (media.paused) void media.play?.()?.catch?.(() => {}); else media.pause(); }
  else if (type === 'media.stop') { media.pause(); media.currentTime = 0; }
  else if (type === 'media.next' || type === 'media.previous') media.currentTime = Math.max(0, media.currentTime + (type === 'media.next' ? 10 : -10));
  else if (type === 'media.volume') media.volume = Math.max(0, Math.min(1, media.volume + (direction === 'up' ? 0.1 : -0.1)));
  return true;
}
const TV_KEY = { 'media.toggle': 'play', 'media.stop': 'stop', 'media.next': 'next', 'media.previous': 'previous' };
export function createTvMedia(headers = () => ({}), fetchImpl = fetch) {
  let tvId, playing = false;
  return async (type, direction) => {
    const auth = headers();
    if (!auth.authorization) return false;
    if (tvId === undefined) {
      const response = await fetchImpl('/api/home', { headers: auth, cache: 'no-store' }).catch(() => null);
      const data = response?.ok ? await response.json().catch(() => null) : null;
      tvId = data?.devices?.find((device) => device.kind === 'tv')?.id ?? null;
    }
    if (!tvId) return false;
    let key = type === 'media.volume' ? (direction === 'up' ? 'volumeUp' : 'volumeDown') : TV_KEY[type];
    if (type === 'media.toggle') { key = playing ? 'pause' : 'play'; playing = !playing; }
    if (!key) return false;
    const response = await fetchImpl('/api/home', { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ id: tvId, key }) }).catch(() => null);
    return Boolean(response?.ok);
  };
}

export function createIntentApplier({ doc, win, cursor, status, lang = () => 'es', media = async () => false }) {
  let x = 0.5, y = 0.5, pressed = null, pressAt = null, armed = false;
  const px = () => ({ left: Math.round(x * win.innerWidth), top: Math.round(y * win.innerHeight) });
  const show = (on) => { if (cursor) { cursor.hidden = !on; cursor.dataset.state = on ? 'on' : 'off'; } };
  const say = (key) => { if (status) status.textContent = visionText(lang(), key); };
  const place = () => { if (cursor) { const p = px(); cursor.style.transform = `translate(${p.left}px, ${p.top}px)`; } };
  const target = () => { const p = px(); const element = doc.elementFromPoint(p.left, p.top); return element && element !== cursor ? element : null; };
  // Una mano no es un ratón: si el cursor roza un control, cuenta como si estuviera encima.
  const control = () => { const p = px(); for (const [dx, dy] of NEAR) { const found = controlAt(doc, win, p.left + dx, p.top + dy); if (found) return found; } return null; };

  function apply(intent) {
    if (!intent || intent.authorizes !== false) return;
    switch (intent.type) {
      case 'control.on': armed = true; show(true); place(); say('on'); break;
      case 'control.off': armed = false; pressed = null; show(false); say('off'); break;
      case 'pointer.move': x = intent.x; y = intent.y; place(); if (cursor && armed && cursor.dataset.state !== 'press') cursor.dataset.state = control() ? 'over' : 'on'; break;
      case 'pointer.down': pressed = control() || target(); /* una tarjeta se amplía igual que con el dedo */ pressAt = px(); if (cursor) cursor.dataset.state = 'press'; break;
      case 'pointer.up': {
        const element = pressed; const start = pressAt; pressed = null; pressAt = null;
        if (cursor && armed) cursor.dataset.state = 'on';
        if (!element || !start) break;
        const end = px();
        if (Math.hypot(end.left - start.left, end.top - start.top) > TAP_SLOP_PX) break; // fue un arrastre, no un toque
        if (element.isConnected === false) break; // la página lo cambió mientras se pinzaba
        if (element.matches?.(TYPING)) element.focus();
        element.click();
        break;
      }
      case 'scroll': {
        const box = scrollableAt(doc, win, target());
        if (Number.isFinite(intent.speed)) { // palma apartada: movimiento seguido, más rápido cuanto más lejos
          const step = Math.round((box.clientHeight || win.innerHeight) * (0.03 + 0.09 * intent.speed));
          box.scrollBy({ top: intent.direction === 'down' ? step : -step, behavior: 'auto' });
          break;
        }
        const amount = Math.round((box.clientHeight || win.innerHeight) * 0.35);
        box.scrollBy({ top: intent.direction === 'down' ? amount : -amount, behavior: 'smooth' });
        break;
      }
      case 'zoom': say('zoom'); break;
      case 'media.toggle': case 'media.stop': case 'media.next': case 'media.previous': case 'media.volume': {
        const label = intent.type === 'media.volume' ? `media.${intent.direction === 'up' ? 'up' : 'down'}` : intent.type;
        if (pageMediaAction(doc, intent.type, intent.direction)) { say(label); break; }
        void Promise.resolve(media(intent.type, intent.direction)).then((done) => say(done ? label : 'media.none'), () => say('media.none'));
        break;
      }
      default: break; // presence.* y otras: sin efecto en la tablet
    }
  }
  return { apply, release: () => { pressed = null; pressAt = null; armed = false; show(false); }, state: () => ({ armed, x, y, pressing: Boolean(pressed) }) };
}

/** Comprueba sin descargar nada si la tablet ya tiene los activos locales. */
export async function visionAssetsReady(fetchImpl = fetch) {
  try {
    const response = await fetchImpl('/vision-assets/gesture_recognizer.task', { method: 'HEAD', cache: 'no-store' });
    return response.ok;
  } catch { return false; }
}

/** Primera vez: pide al Core de la propia tablet que descargue y verifique los activos. Requiere la sesión del Founder. */
export async function prepareVisionAssets(headers = {}, fetchImpl = fetch) {
  if (!headers.authorization) return 'signin';
  try {
    const response = await fetchImpl('/api/vision/prepare', { method: 'POST', headers, cache: 'no-store' });
    if (response.status === 401 || response.status === 403) return 'signin';
    return response.ok ? 'ready' : 'missing';
  } catch { return 'missing'; }
}

const REST_MS = 220, REST_AFTER_MS = 15_000; // sin manos a la vista mira con menos frecuencia: la tablet va más suelta
const FRAME_MS = 80; // ~12 fps: suficiente para el motor (umbrales de 180–600 ms) y prudente con la batería.

/** Arranca cámara + worker + motor. Devuelve { stop }. Nunca arranca sin una llamada explícita. */
export async function startTabletVision({ doc = document, win = window, status, cursor, lang = () => 'es', headers = {}, authHeaders, onStop = () => {} } = {}) {
  const say = (key) => { if (status) status.textContent = visionText(lang(), key); };
  if (!win.navigator?.mediaDevices?.getUserMedia || typeof win.Worker !== 'function' || typeof win.createImageBitmap !== 'function') {
    say('unsupported'); return null;
  }
  if (!(await visionAssetsReady())) {
    say('preparing');
    const prepared = await prepareVisionAssets(headers);
    if (prepared !== 'ready') { say(prepared); return null; }
  }
  say('starting');
  let stream;
  try {
    stream = await win.navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
  } catch { say('denied'); return null; }

  const video = doc.createElement('video');
  video.muted = true; video.playsInline = true; video.setAttribute('playsinline', ''); video.hidden = true;
  video.srcObject = stream;
  doc.body.append(video);
  const worker = new win.Worker('/vision-tablet-worker.js', { type: 'module' });
  // Tiempos de una mano real ante una tablet: pinza ágil y margen para que abrir una pestaña pesada no corte el control.
  const controller = createVisionController({ pinchHoldMs: 240, staleMs: 1500, scrollMs: 70, scrollHold: true, media: true });
  const tracker = createHandTracker();
  const applier = createIntentApplier({ doc, win, cursor, status, lang, media: createTvMedia(() => (typeof authHeaders === 'function' ? authHeaders() : headers)) });
  // Las ventanas de Janus se abren en la capa superior del navegador: el cursor y el aviso suben con ellas.
  const layer = [cursor, status?.element].filter((node) => typeof node?.showPopover === 'function');
  let fronts = -1;
  const toFront = () => {
    const open = doc.querySelectorAll('dialog[open],[popover]:popover-open:not(.janus-vision-cursor,.janus-vision-status)').length;
    if (open === fronts) return;
    fronts = open;
    for (const node of layer) { node.setAttribute('popover', 'manual'); try { node.hidePopover(); } catch { /* aún no estaba */ } try { node.showPopover(); } catch { /* sin capa superior */ } }
  };
  // Sin tocar la pantalla, la tablet se apagaría sola a media tarea.
  let awake = null;
  void win.navigator.wakeLock?.request('screen').then((lock) => { if (stopped) void lock.release(); else awake = lock; }, () => {});
  let stopped = false, busy = false, timer = null, lastT = 0, handAt = win.performance.now();

  function stop(reason = 'stopped') {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    for (const intent of controller.reset(reason)) applier.apply(intent);
    applier.release();
    try { worker.postMessage({ type: 'close' }); } catch { /* ya cerrado */ }
    setTimeout(() => worker.terminate(), 200);
    for (const track of stream.getTracks()) track.stop();
    video.srcObject = null; video.remove();
    void awake?.release().catch(() => {});
    doc.removeEventListener('visibilitychange', onHidden);
    win.removeEventListener('pagehide', onPageHide);
    say(reason === 'error' ? 'failed' : 'stopped');
    onStop(reason);
  }
  const onHidden = () => { if (doc.visibilityState === 'hidden') stop('hidden'); };
  const onPageHide = () => stop('pagehide');
  doc.addEventListener('visibilitychange', onHidden);
  win.addEventListener('pagehide', onPageHide);
  for (const track of stream.getVideoTracks()) track.addEventListener('ended', () => stop('camera-ended'));

  async function pump() {
    if (stopped) return;
    timer = setTimeout(pump, win.performance.now() - handAt > REST_AFTER_MS ? REST_MS : FRAME_MS);
    if (busy || video.readyState < 2) return;
    busy = true;
    try {
      const bitmap = await win.createImageBitmap(video);
      if (stopped) { bitmap.close(); return; }
      lastT = Math.max(lastT + 1, Math.round(win.performance.now()));
      worker.postMessage({ type: 'frame', bitmap, t: lastT }, [bitmap]);
    } catch { busy = false; }
  }
  worker.onmessage = (event) => {
    const message = event.data || {};
    if (message.type === 'ready') { say('ready'); void video.play().then(pump, () => stop('error')); return; }
    if (message.type === 'result') {
      busy = false;
      const now = win.performance.now(); if (message.hands?.length) handAt = now;
      toFront();
      for (const intent of controller.step(tracker.frame(message.hands, now), now)) applier.apply(intent);
      return;
    }
    if (message.type === 'error') stop('error');
  };
  worker.onerror = () => stop('error');
  worker.postMessage({ type: 'init' });
  return { stop: () => stop('stopped') };
}
