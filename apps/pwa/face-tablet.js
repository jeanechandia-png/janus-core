// JANUS · «Mírame la cara»: el alta, con permiso expreso, y la mirada breve al abrir la app.
//
// Límites deliberados:
// - La imagen no sale del aparato ni se guarda: el worker la convierte en números y JANUS CORE los compara con la plantilla cifrada.
// - Reconocer sirve para saludar y usar el contexto de su dueño. No abre sesión ni autoriza: una foto podría engañar a la cámara.
// - La mirada automática solo ocurre si su dueño hizo el alta y el navegador ya tiene permiso de cámara; dura segundos.
// - A quien no es su dueño no se le nombra ni se le guarda nada.
const API = '/api/identity/face/me';
const TEXT = {
  es: {
    title: 'Reconocer mi cara', close: 'Cerrar',
    intro: 'Janus aprenderá tu cara con la cámara de este aparato para saludarte y saber que eres tú. No se guarda ninguna foto: solo una plantilla cifrada, en tu Janus. Puedes borrarla cuando quieras.',
    limit: 'Para pagar, dar acceso, borrar o abrir la puerta se te seguirá pidiendo la huella o la cara del propio aparato.',
    first: 'La primera vez se descargan unos 13 MB.', start: 'Acepto, mírame', again: 'Volver a aprender mi cara', forget: 'Olvidar mi cara', test: 'Probar',
    preparing: 'Preparando el reconocimiento…', starting: 'Abriendo la cámara…', loading: 'Un momento, estoy calentando…',
    look: 'Mira a la cámara y mueve un poco la cabeza', closer: 'Acércate un poco', alone: 'Ponte solo tú delante', none: 'No te veo: busca más luz',
    done: 'Listo, Jean. Ya conozco tu cara.', known: 'Ya conozco tu cara.', isMe: 'Eres tú, Jean.', notMe: 'No te he reconocido. Prueba con más luz o vuelve a enseñarme tu cara.', forgotten: 'He olvidado tu cara.',
    signin: 'Toca primero «Identificarme».', missing: 'No se pudo preparar. Comprueba la conexión y vuelve a intentarlo.', denied: 'Falta el permiso de cámara. Dáselo a Janus en los ajustes del navegador.', unsupported: 'Este navegador no permite reconocer la cara.', failed: 'No salió bien. Vuelve a intentarlo.',
  },
  nl: {
    title: 'Mijn gezicht herkennen', close: 'Sluiten',
    intro: 'Janus leert je gezicht met de camera van dit apparaat, om je te begroeten en te weten dat jij het bent. Er wordt geen foto bewaard: alleen een versleuteld sjabloon, in jouw Janus. Je kunt het altijd wissen.',
    limit: 'Voor betalen, toegang geven, wissen of de deur openen vraagt het apparaat nog steeds je vingerafdruk of gezicht.',
    first: 'De eerste keer wordt ongeveer 13 MB gedownload.', start: 'Akkoord, kijk maar', again: 'Mijn gezicht opnieuw leren', forget: 'Mijn gezicht vergeten', test: 'Testen',
    preparing: 'Herkenning wordt voorbereid…', starting: 'Camera wordt geopend…', loading: 'Een moment, ik start op…',
    look: 'Kijk in de camera en beweeg je hoofd een beetje', closer: 'Kom iets dichterbij', alone: 'Zorg dat alleen jij in beeld bent', none: 'Ik zie je niet: zoek meer licht',
    done: 'Klaar, Jean. Ik ken je gezicht nu.', known: 'Ik ken je gezicht al.', isMe: 'Jij bent het, Jean.', notMe: 'Ik herkende je niet. Probeer meer licht of laat je gezicht opnieuw zien.', forgotten: 'Ik ben je gezicht vergeten.',
    signin: 'Tik eerst op “Inloggen”.', missing: 'Voorbereiden is niet gelukt. Controleer de verbinding en probeer het opnieuw.', denied: 'Geen cameratoestemming. Geef die in de browserinstellingen.', unsupported: 'Deze browser kan geen gezicht herkennen.', failed: 'Dat ging niet goed. Probeer het opnieuw.',
  },
};
export const faceText = (lang, key) => (TEXT[lang] || TEXT.es)[key] || TEXT.es[key] || '';
const fault = (key) => Object.assign(new Error(key), { key });
const ENROLL = 6, LOOK = 3, GOOD = 0.6, SPACING_MS = 350;

async function api(headers, method = 'GET', body) {
  const auth = headers(); if (!auth.authorization) throw fault('signin');
  const response = await fetch(API, { method, cache: 'no-store', headers: body ? { ...auth, 'content-type': 'application/json' } : auth, ...(body ? { body: JSON.stringify(body) } : {}) });
  const out = await response.json().catch(() => ({}));
  if (response.status === 401 || response.status === 403) throw fault('signin');
  if (!response.ok) throw Object.assign(fault('failed'), { said: out.error });
  return out;
}
export const faceStatus = (headers) => api(headers);

/** Prepara el reconocedor y solo entonces enciende la cámara frontal. `next()` da la siguiente toma; `close()` suelta la cámara siempre. */
export async function openFaceCamera({ win = window, doc = document, onStep = () => {} } = {}) {
  if (!win.navigator?.mediaDevices?.getUserMedia || typeof win.Worker !== 'function' || typeof win.OffscreenCanvas !== 'function' || typeof win.createImageBitmap !== 'function') throw fault('unsupported');
  const worker = new win.Worker('/face-tablet-worker.js', { type: 'module' }), video = doc.createElement('video');
  let stream = null, closed = false, waiting = null;
  const close = () => {
    if (closed) return; closed = true;
    worker.terminate(); for (const track of stream?.getTracks() ?? []) track.stop();
    video.srcObject = null; video.remove(); doc.removeEventListener('visibilitychange', hidden); win.removeEventListener('pagehide', close);
    waiting?.reject(fault('closed'));
  };
  const hidden = () => { if (doc.visibilityState === 'hidden') close(); };
  doc.addEventListener('visibilitychange', hidden); win.addEventListener('pagehide', close);
  const ask = (message, transfer = []) => new Promise((resolve, reject) => { waiting = { resolve, reject }; worker.postMessage(message, transfer); }).finally(() => { waiting = null; });
  worker.onmessage = ({ data }) => (data.type === 'error' ? waiting?.reject(fault('failed')) : waiting?.resolve(data));
  worker.onerror = () => waiting?.reject(fault('failed'));
  const camera = {
    video, close, get closed() { return closed; },
    async start() {
      try {
        onStep('loading'); await ask({ type: 'init' });
        if (closed) throw fault('closed');
        onStep('starting'); stream = await win.navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }).catch(() => { throw fault('denied'); });
        // Si la ventana se cerró mientras se pedía el permiso, la cámara no se queda encendida.
        if (closed) { for (const track of stream.getTracks()) track.stop(); throw fault('closed'); }
        video.muted = true; video.playsInline = true; video.setAttribute('playsinline', ''); video.srcObject = stream; await video.play();
      } catch (error) { close(); throw error.key ? error : fault('failed'); }
    },
    async next() {
      for (let i = 0; video.readyState < 2 && i < 100 && !closed; i += 1) await new Promise((done) => setTimeout(done, 50));
      if (closed) throw fault('closed');
      const bitmap = await win.createImageBitmap(video);
      if (closed) { bitmap.close(); throw fault('closed'); }
      return ask({ type: 'frame', bitmap }, [bitmap]);
    },
  };
  return camera;
}

/** Reúne `count` tomas buenas. `say` recibe la indicación para quien está delante. */
async function collect(camera, count, { timeoutMs, say = () => {} }) {
  const samples = [], until = Date.now() + timeoutMs; let missed = 0;
  while (samples.length < count && Date.now() < until) {
    const seen = await camera.next();
    const good = seen.vector && seen.quality >= GOOD;
    // Un fotograma suelto sin cara no cambia la indicación.
    missed = good ? 0 : missed + 1;
    say(missed < 3 ? 'look' : seen.faces > 1 ? 'alone' : seen.faces === 1 && !seen.near ? 'closer' : 'none', samples.length + (good ? 1 : 0));
    if (good) samples.push({ faces: 1, quality: seen.quality, vector: seen.vector });
    // Dos personas delante: no se nombra a nadie; se espera a que quede una.
    else if (seen.faces > 1) samples.length = 0;
    if (samples.length < count) await new Promise((done) => setTimeout(done, SPACING_MS));
  }
  return samples;
}

/** Mirada breve y silenciosa. true solo si es su dueño; ante cualquier duda, false y nada en pantalla. */
export async function lookAtOwner({ headers, win = window, doc = document, timeoutMs = 15_000 }) {
  let camera;
  try {
    const status = await faceStatus(headers);
    if (!status.enrolled || !status.installed) return false;
    if ((await win.navigator.permissions.query({ name: 'camera' })).state !== 'granted' || doc.visibilityState === 'hidden') return false;
    camera = await openFaceCamera({ win, doc }); await camera.start();
    const samples = await collect(camera, LOOK, { timeoutMs });
    camera.close();
    return samples.length === LOOK && (await api(headers, 'POST', { samples })).isMe === true;
  } catch { return false; } finally { camera?.close(); }
}

/** Ventana del alta, con su propia explicación y su botón para olvidar. */
export function openFaceDialog({ headers, lang = () => 'es', onKnown = () => {}, doc = document }) {
  const t = (key) => faceText(lang(), key), el = (tag, props = {}, ...children) => { const node = Object.assign(doc.createElement(tag), props); node.append(...children); return node; };
  const status = el('p', { className: 'janus-face-status' }), frame = el('div', { className: 'janus-face-frame', hidden: true }), bar = el('progress', { hidden: true, max: ENROLL, value: 0 });
  status.setAttribute('role', 'status');
  let camera = null, state = null;
  const button = (key, run) => el('button', { type: 'button', textContent: t(key), onclick: run });
  const start = button('start', () => void work(true)), test = button('test', () => void work(false)), forget = button('forget', async () => { try { state = await api(headers, 'DELETE'); status.textContent = t('forgotten'); } catch (error) { explain(error); } paint(); });
  const first = el('p', { textContent: t('first') });
  const dialog = el('dialog', { className: 'janus-3d-dialog janus-face-dialog' }, el('h2', { textContent: t('title') }), el('p', { textContent: t('intro') }), el('p', { textContent: t('limit') }), first, frame, bar, status, start, test, forget, button('close', () => dialog.close()));
  dialog.setAttribute('aria-label', t('title'));
  const explain = (error) => { if (error.key !== 'closed') status.textContent = error.said || t(error.key || 'failed'); };
  const paint = () => { const known = state?.enrolled === true; start.textContent = t(known ? 'again' : 'start'); test.hidden = forget.hidden = !known; first.hidden = state?.installed === true; };
  async function work(enrolling) {
    if (camera) return;
    for (const node of [start, test, forget]) node.disabled = true;
    try {
      if (!headers().authorization) throw fault('signin');
      if (!state?.installed) {
        status.textContent = t('preparing');
        const ready = await fetch('/api/vision/prepare?kit=face', { method: 'POST', headers: headers(), cache: 'no-store' });
        if (!ready.ok) throw fault(ready.status === 401 || ready.status === 403 ? 'signin' : 'missing');
        state = { ...state, installed: true };
      }
      if (!dialog.open) return;
      camera = await openFaceCamera({ doc, onStep: (key) => { status.textContent = t(key); } });
      if (!dialog.open) return;
      await camera.start();
      frame.replaceChildren(camera.video); frame.hidden = false;
      const count = enrolling ? ENROLL : LOOK; bar.max = count; bar.value = 0; bar.hidden = false;
      const samples = await collect(camera, count, { timeoutMs: 90_000, say: (key, have) => { status.textContent = t(key); bar.value = have; } });
      camera.close();
      if (samples.length < count) throw fault('none');
      const out = await api(headers, 'POST', enrolling ? { accept: true, samples } : { samples });
      if (enrolling) state = { ...state, enrolled: true };
      status.textContent = t(enrolling ? 'done' : out.isMe ? 'isMe' : 'notMe');
      if (enrolling || out.isMe) onKnown();
    } catch (error) { explain(error); } finally {
      camera?.close(); camera = null; frame.hidden = bar.hidden = true;
      for (const node of [start, test, forget]) node.disabled = false; paint();
    }
  }
  dialog.addEventListener('close', () => { camera?.close(); dialog.remove(); });
  doc.body.append(dialog); dialog.showModal(); paint();
  void faceStatus(headers).then((found) => { state = found; if (found.enrolled) status.textContent = t('known'); paint(); }, explain);
  return dialog;
}
