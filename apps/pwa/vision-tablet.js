// JANUS · host de gestos para la tablet (navegador). Reutiliza el MISMO motor LEGO vision-gesture
// (servido en /vision-gesture.js desde packages/modules/vision-gesture/src/index.js); aquí no se duplica la lógica.
//
// Límites deliberados:
// - Solo se enciende por un toque explícito del Founder y solo en las dashboards A/B (nunca en Kendra).
// - Cámara frontal en memoria; ni imágenes ni coordenadas salen del dispositivo ni se guardan.
// - Las intenciones solo actúan DENTRO de esta página (cursor, toque, desplazamiento). No autorizan nada.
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
    on: 'Gestos activos · índice = cursor · pinza = tocar · palma arriba/abajo = desplazar · puño = pausa',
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
    on: 'Gebaren actief · wijsvinger = cursor · knijpen = tikken · hand op/neer = scrollen · vuist = pauze',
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

const ACTIONABLE = 'a[href],button,summary,[role="button"],[role="tab"],[role="link"],[data-go],input,select,label,[tabindex]:not([tabindex="-1"])';
const TAP_SLOP_PX = 48;

function scrollableAt(doc, win, element) {
  for (let node = element; node && node !== doc.body && node !== doc.documentElement; node = node.parentElement) {
    const style = win.getComputedStyle(node);
    if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1) return node;
  }
  return doc.scrollingElement || doc.documentElement;
}

/**
 * Traduce intenciones no autorizantes del motor a acciones dentro de la página.
 * Entorno inyectable (document/window) para probarlo sin navegador.
 */
export function createIntentApplier({ doc, win, cursor, status, lang = () => 'es' }) {
  let x = 0.5, y = 0.5, pressed = null, pressAt = null, armed = false;
  const px = () => ({ left: Math.round(x * win.innerWidth), top: Math.round(y * win.innerHeight) });
  const show = (on) => { if (cursor) { cursor.hidden = !on; cursor.dataset.state = on ? 'on' : 'off'; } };
  const say = (key) => { if (status) status.textContent = visionText(lang(), key); };
  const place = () => { if (cursor) { const p = px(); cursor.style.transform = `translate(${p.left}px, ${p.top}px)`; } };
  const target = () => { const p = px(); const element = doc.elementFromPoint(p.left, p.top); return element && element !== cursor ? element : null; };

  function apply(intent) {
    if (!intent || intent.authorizes !== false) return;
    switch (intent.type) {
      case 'control.on': armed = true; show(true); place(); say('on'); break;
      case 'control.off': armed = false; pressed = null; show(false); say('off'); break;
      case 'pointer.move': x = intent.x; y = intent.y; place(); break;
      case 'pointer.down': pressed = target()?.closest?.(ACTIONABLE) || null; pressAt = px(); if (cursor) cursor.dataset.state = 'press'; break;
      case 'pointer.up': {
        const element = pressed; const start = pressAt; pressed = null; pressAt = null;
        if (cursor && armed) cursor.dataset.state = 'on';
        if (!element || !start) break;
        const end = px();
        if (Math.hypot(end.left - start.left, end.top - start.top) > TAP_SLOP_PX) break; // fue un arrastre, no un toque
        if (target()?.closest?.(ACTIONABLE) !== element) break; // el dedo terminó fuera del mismo control
        element.click();
        break;
      }
      case 'scroll': {
        const box = scrollableAt(doc, win, target());
        const amount = Math.round((box.clientHeight || win.innerHeight) * 0.35);
        box.scrollBy({ top: intent.direction === 'down' ? amount : -amount, behavior: 'smooth' });
        break;
      }
      case 'zoom': say('zoom'); break;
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

const FRAME_MS = 80; // ~12 fps: suficiente para el motor (umbrales de 180–600 ms) y prudente con la batería.

/** Arranca cámara + worker + motor. Devuelve { stop }. Nunca arranca sin una llamada explícita. */
export async function startTabletVision({ doc = document, win = window, status, cursor, lang = () => 'es', headers = {}, onStop = () => {} } = {}) {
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
  const controller = createVisionController();
  const applier = createIntentApplier({ doc, win, cursor, status, lang });
  let stopped = false, busy = false, timer = null, lastT = 0;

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
    timer = setTimeout(pump, FRAME_MS);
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
      for (const intent of controller.step(frameFromHands(message.hands), win.performance.now())) applier.apply(intent);
      return;
    }
    if (message.type === 'error') stop('error');
  };
  worker.onerror = () => stop('error');
  worker.postMessage({ type: 'init' });
  return { stop: () => stop('stopped') };
}
