// JANUS · «Voces propias»: crear una voz describiéndola, ajustarla de oído, clonar la de una persona adulta que lo autoriza y ponerla en uso.
// La grabación viaja solo del navegador al aparato donde corre Janus; ningún proveedor la recibe. Mientras la pantalla está abierta, Janus no escucha.
import { stopAssistantVoice } from './assistant-voice.js';
import { authHeaders, base64url, sessionToken } from './founder-session.js';
import { currentLanguage } from './language-buttons.js';
import { PcmTtsPlayer, playPcmStream } from './pcm-tts-player.js';

const T = {
  es: { title: 'Voces propias', back: '← Atrás', more: 'Más', next: 'Siguiente', signin: 'Toca «Identificarme» para ver tus voces.', wait: 'Un momento…', fail: 'No pude hacerlo ahora. Inténtalo otra vez.', gone: 'Janus no responde en este aparato. Abre Termux unos segundos y vuelve a intentarlo.',
    engine: 'Motor de voz', ready: 'Listo', first: (s) => `empieza a hablar en ${s}\u00a0s`, tongues: { es: 'español', nl: 'neerlandés' }, need: (mb) => `Falta prepararlo: ${mb}\u00a0MB que se descargan una sola vez. Después habla sin Internet.`, no: 'Este equipo no puede usarlo. Abre Janus en la tablet.', prepare: 'Preparar', retry: 'Reintentar',
    create: 'Crear voz', clone: 'Clonar voz', empty: 'Todavía no hay ninguna. Crea la primera describiéndola o clona la tuya.', describe: '¿Cómo quieres que sea?', example: 'Mujer joven, cálida y serena', name: 'Nombre', tongue: 'Idioma', make: 'Crear', making: 'Creando la voz. Tarda unos segundos…',
    kind: { design: 'Creada', clone: 'Clonada' }, as: (who) => `Suena como ${who}`, listen: 'Escuchar', stop: 'Parar', use: 'Usar', adjust: 'Ajustar', details: 'Detalles', remove: 'Borrar', loading: 'Preparando la voz…', learning: 'Aprendiendo la voz. La primera vez tarda un poco…', before: 'Escúchala entera primero. Si te gusta, la pones.',
    where: '¿En qué botón de «Voz de Janus» quieres que suene?', safe: 'La voz de siempre no se borra. Para volver a ella, toca otra vez el mismo botón.', off: (who) => `Hecho. ${who} vuelve a sonar como siempre.`,
    axes: { pitch: ['Grave', 'Aguda'], timbre: ['Madura', 'Joven'], pace: ['Pausada', 'Rápida'], melody: ['Serena', 'Expresiva'], tone: ['Cálida', 'Brillante'] }, save: 'Guardar', another: 'Otra distinta', sure: (name) => `¿Borrar «${name}» y su grabación? No se puede deshacer.`, yes: 'Sí, borrar', nope: 'No', gone2: 'Borrada.',
    locked: 'Tus voces no se pueden abrir: cambió la clave de cifrado de este aparato.', restart: 'Borrar todas', wipe: '¿Borrar las voces que ya no se abren y empezar de nuevo? No se puede deshacer. La voz de siempre vuelve a sonar.',
    given: (who, day) => `Autorizada por ${who} el ${day}. Al borrarla se retira el permiso.`, born: (credit) => `Nace de una voz libre: ${credit}`,
    whose: '¿De quién es la voz? Solo de personas adultas.', mine: 'La mía', other: 'Otra persona', person: 'Nombre de la persona', read: 'Léelo con naturalidad, en un sitio tranquilo y a un palmo del micrófono:', record: 'Grabar', finish: (s) => `Listo · ${s} s`, again: 'Repetir', file: 'Archivo', hear: 'Oír', clip: (s) => `Grabación lista: ${s} segundos.`, unreadable: 'No puedo leer ese archivo. Prueba con una nota de voz o un WAV.', blocked: 'El micrófono está bloqueado para Janus. Toca el candado junto a la dirección → Permisos → Micrófono → Permitir.', nomic: 'No llega sonido del micrófono. Cierra otra app que lo esté usando.',
    checks: { self: ['Soy mayor de edad y es mi voz.', 'Autorizo que se cree una voz con esta grabación.', 'La grabación es original: no sale de ElevenLabs ni de otro servicio de voz.'], adult: ['Es una persona mayor de edad.', 'Ha leído la autorización en la grabación y la acepta.', 'La grabación es original: no sale de ElevenLabs ni de otro servicio de voz.'] }, cloning: 'Guardando la voz…', missing: 'Falta la grabación.', tick: 'Marca las tres casillas para continuar.',
    unlock: 'Para clonar falta una pieza que Kyutai, los autores del motor, entrega gratis a quien acepta sus condiciones. Se hace una sola vez:', steps: ['Abre su página y acepta las condiciones.', 'Crea una llave de tipo «Read».', 'Pégala aquí.'], page: 'Condiciones', key: 'Crear llave', paste: 'Llave (empieza por hf_)', activate: 'Activar', once: (mb) => `Son ${mb}\u00a0MB. La llave solo se usa para esta descarga y no se guarda.`,
    foot: (notice, credit) => `${notice} Motor: ${credit}. Mientras esta pantalla está abierta, Janus no escucha.` },
  nl: { title: 'Eigen stemmen', back: '← Terug', more: 'Meer', next: 'Volgende', signin: 'Tik op “Inloggen” om je stemmen te zien.', wait: 'Een moment…', fail: 'Dat lukt nu niet. Probeer het opnieuw.', gone: 'Janus reageert niet op dit apparaat. Open Termux een paar seconden en probeer het opnieuw.',
    engine: 'Stemmotor', ready: 'Klaar', first: (s) => `begint na ${s}\u00a0s te praten`, tongues: { es: 'Spaans', nl: 'Nederlands' }, need: (mb) => `Nog niet klaargezet: ${mb}\u00a0MB, één keer downloaden. Daarna praat hij zonder internet.`, no: 'Dit apparaat kan hem niet gebruiken. Open Janus op de tablet.', prepare: 'Klaarzetten', retry: 'Opnieuw',
    create: 'Stem maken', clone: 'Stem klonen', empty: 'Er is er nog geen. Maak de eerste door hem te beschrijven of kloon die van jou.', describe: 'Hoe moet de stem klinken?', example: 'Jonge vrouw, warm en rustig', name: 'Naam', tongue: 'Taal', make: 'Maken', making: 'Stem maken. Dit duurt een paar seconden…',
    kind: { design: 'Gemaakt', clone: 'Gekloond' }, as: (who) => `Klinkt als ${who}`, listen: 'Luisteren', stop: 'Stoppen', use: 'Gebruiken', adjust: 'Aanpassen', details: 'Details', remove: 'Wissen', loading: 'Stem klaarzetten…', learning: 'De stem leren. De eerste keer duurt het iets langer…', before: 'Luister eerst helemaal. Vind je hem goed, dan zet je hem aan.',
    where: 'Bij welke knop van “Stem van Janus” moet hij klinken?', safe: 'De gewone stem wordt niet gewist. Wil je hem terug, tik dan nog eens op dezelfde knop.', off: (who) => `Klaar. ${who} klinkt weer zoals altijd.`,
    axes: { pitch: ['Laag', 'Hoog'], timbre: ['Volwassen', 'Jong'], pace: ['Rustig', 'Snel'], melody: ['Kalm', 'Expressief'], tone: ['Warm', 'Helder'] }, save: 'Bewaren', another: 'Een andere', sure: (name) => `“${name}” en de opname wissen? Dit kan niet ongedaan worden gemaakt.`, yes: 'Ja, wissen', nope: 'Nee', gone2: 'Gewist.',
    locked: 'Je stemmen kunnen niet worden geopend: de versleutelingscode van dit apparaat is veranderd.', restart: 'Alles wissen', wipe: 'De stemmen die niet meer opengaan wissen en opnieuw beginnen? Dit kan niet ongedaan worden gemaakt. De gewone stem klinkt weer.',
    given: (who, day) => `Toestemming van ${who} op ${day}. Bij wissen vervalt de toestemming.`, born: (credit) => `Gemaakt vanuit een vrije stem: ${credit}`,
    whose: 'Van wie is de stem? Alleen van volwassenen.', mine: 'Van mij', other: 'Iemand anders', person: 'Naam van de persoon', read: 'Lees dit ontspannen voor, op een rustige plek en vlak bij de microfoon:', record: 'Opnemen', finish: (s) => `Klaar · ${s} s`, again: 'Opnieuw', file: 'Bestand', hear: 'Afspelen', clip: (s) => `Opname klaar: ${s} seconden.`, unreadable: 'Ik kan dit bestand niet lezen. Probeer een spraakbericht of een WAV.', blocked: 'De microfoon is geblokkeerd voor Janus. Tik op het slotje naast het adres → Rechten → Microfoon → Toestaan.', nomic: 'Er komt geen geluid van de microfoon. Sluit een andere app die hem gebruikt.',
    checks: { self: ['Ik ben meerderjarig en het is mijn stem.', 'Ik geef toestemming om met deze opname een stem te maken.', 'De opname is origineel: niet gemaakt door ElevenLabs of een andere stemdienst.'], adult: ['Deze persoon is meerderjarig.', 'De persoon heeft de toestemming in de opname voorgelezen en gaat akkoord.', 'De opname is origineel: niet gemaakt door ElevenLabs of een andere stemdienst.'] }, cloning: 'Stem bewaren…', missing: 'De opname ontbreekt.', tick: 'Vink de drie vakjes aan om door te gaan.',
    unlock: 'Voor klonen ontbreekt een onderdeel dat Kyutai, de makers van de motor, gratis geeft aan wie de voorwaarden accepteert. Dit hoeft maar één keer:', steps: ['Open hun pagina en accepteer de voorwaarden.', 'Maak een sleutel van het type “Read”.', 'Plak hem hier.'], page: 'Voorwaarden', key: 'Sleutel maken', paste: 'Sleutel (begint met hf_)', activate: 'Activeren', once: (mb) => `${mb}\u00a0MB. De sleutel wordt alleen voor deze download gebruikt en niet bewaard.`,
    foot: (notice, credit) => `${notice} Motor: ${credit}. Zolang dit scherm open is, luistert Janus niet.` },
};
const tr = () => T[currentLanguage('founder')] || T.es, day = (iso) => new Date(iso).toLocaleDateString(currentLanguage('founder') === 'nl' ? 'nl-NL' : 'es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
const MOST_SECONDS = 60, FILE_SECONDS = 90;

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) { if (key.startsWith('on')) node.addEventListener(key.slice(2), value); else if (key in node) node[key] = value; else node.setAttribute(key, value); }
  node.append(...children.filter((child) => child !== null && child !== undefined && child !== false)); return node;
}
const icon = (name) => el('img', { className: 'jtp-icon', src: `/icons-3d/${name}.webp`, alt: '', decoding: 'sync' }), pic = (name) => el('div', { className: 'jv-pic' }, icon(name));

/** WAV de 16 bits y un canal. Pura. */
export function wavOf(samples, rate) {
  const out = new ArrayBuffer(44 + samples.length * 2), view = new DataView(out), word = (at, text) => { for (let i = 0; i < 4; i += 1) view.setUint8(at + i, text.charCodeAt(i)); };
  word(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); word(8, 'WAVE'); word(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); word(36, 'data'); view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i += 1) view.setInt16(44 + i * 2, samples[i], true);
  return out;
}
/** Los cinco matices de la pantalla y los seis del motor: cálida↔brillante mueve graves y agudos a la vez. Puras. */
export function readAxis(shape, axis, limits) { return axis === 'tone' ? (shape.brightness / limits.brightness[1] - shape.warmth / limits.warmth[1]) / 2 : shape[axis]; }
export function withAxis(shape, axis, value, limits) { return axis === 'tone' ? { ...shape, brightness: value * limits.brightness[1], warmth: -value * limits.warmth[1] } : { ...shape, [axis]: value }; }

/** Graba tal cual, sin los filtros de llamada del navegador: cambian el timbre y la voz clonada saldría peor. */
async function startRecording(onFrame) {
  const context = new AudioContext(); let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    await context.resume(); await context.audioWorklet.addModule('/pcm-capture-worklet.js');
  } catch (error) { stream?.getTracks().forEach((track) => track.stop()); void context.close(); throw error; }
  const node = new AudioWorkletNode(context, 'janus-pcm-capture', { numberOfOutputs: 1, processorOptions: { targetSampleRate: context.sampleRate, frameMs: 40 } }), source = context.createMediaStreamSource(stream), parts = []; let size = 0;
  node.port.onmessage = ({ data }) => { if (data?.type !== 'pcm') return; const part = new Int16Array(data.pcm); parts.push(part); size += part.length; onFrame(data.rms, size / context.sampleRate); };
  source.connect(node); node.connect(context.destination);
  return () => { node.port.onmessage = null; source.disconnect(); node.disconnect(); stream.getTracks().forEach((track) => track.stop()); const rate = context.sampleRate, samples = new Int16Array(size); void context.close(); let at = 0; for (const part of parts) { samples.set(part, at); at += part.length; } return { samples, rate }; };
}
/** Una nota de voz o cualquier audio que entienda el navegador. */
async function readFile(file) {
  const sound = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await file.arrayBuffer()), length = Math.min(sound.length, FILE_SECONDS * sound.sampleRate), samples = new Int16Array(length);
  const channels = Array.from({ length: sound.numberOfChannels }, (_, i) => sound.getChannelData(i));
  for (let i = 0; i < length; i += 1) { let sum = 0; for (const channel of channels) sum += channel[i]; samples[i] = Math.max(-32768, Math.min(32767, Math.round((sum / channels.length) * 32767))); }
  return { samples, rate: sound.sampleRate };
}

let opened = null;
export function openFounderVoices() {
  if (opened?.open) return opened;
  const player = new PcmTtsPlayer(), notes = new Map(), spaces = new Map(), seen = []; let data = null, panel = null, from = 0, next = 0, playing = null, stopRecording = null, timer = 0, busy = false;
  const resume = window.JanusListening?.pause?.(); stopAssistantVoice();
  const strip = el('section', { className: 'jv-engine' }), top = el('div', { className: 'jv-new' }), list = el('ul', { className: 'jv-list' }), foot = el('p', { className: 'jv-foot' });
  const exit = el('button', { type: 'button', className: 'jv-back', onclick: () => back() }), title = el('h2', { tabIndex: -1 }), more = el('button', { type: 'button', className: 'go jv-more', onclick: () => { seen.push(from); from = next; paint(); } });
  const body = el('div', { className: 'jv-body' }, el('div', { className: 'jv-side' }, strip, top, foot), el('div', { className: 'jv-main' }, list, more)), frame = el('div', { className: 'jv-marco' }, el('header', {}, exit, icon('mic'), title), body), dialog = opened = el('dialog', { className: 'janus-voz' }, frame);

  async function send(path, options = {}) {
    let response;
    try { response = await fetch(path, { cache: 'no-store', ...options, headers: { ...authHeaders(), ...options.headers } }); }
    catch (error) { throw error?.name === 'AbortError' ? error : new Error(tr().gone); }
    if (response.ok) return response;
    const problem = await response.json().catch(() => ({})); throw new Error(response.status === 401 || response.status === 403 ? tr().signin : (problem.code || response.status === 422) && problem.error ? problem.error : tr().fail);
  }
  const act = async (action, rest = {}) => { const next = await (await send('/api/voice/own', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, ...rest }) })).json(); if (next.engine) data = next; return next; };
  const changed = () => document.dispatchEvent(new CustomEvent('janus:own-voices-changed'));
  async function load() {
    if (!sessionToken()) { data = null; notes.set('all', tr().signin); paint(); return; }
    try { data = await (await send('/api/voice/own')).json(); notes.delete('all'); } catch (error) { notes.set('all', error.message); }
    paint(); watch();
  }
  /** Mientras se prepara el motor se sigue su avance sin repintar lo demás. */
  function watch() {
    clearTimeout(timer); if (!dialog.isConnected || !data?.engine.preparing) return;
    timer = setTimeout(async () => { try { data = await (await send('/api/voice/own')).json(); } catch { /* se reintenta */ } if (data?.engine.preparing) paintEngine(); else { hush(); panel = null; paint(); } watch(); }, 1500);
  }
  const note = (id, text) => { if (text) notes.set(id, text); else notes.delete(id); const node = dialog.querySelector(`[data-note="${id}"]`); if (!node) return; node.textContent = text || ''; const space = node.closest('[data-hueco]'); if (space) space.dataset.hueco = place(id); fit(); };
  const noteNode = (id) => el('p', { className: 'jv-note', role: 'status', 'data-note': id, textContent: notes.get(id) ?? '' });
  /** Al pulsar nada se mueve bajo el dedo (biblioteca, E10): cada aviso tiene guardado su sitio, el de la frase más larga que lleva en esta pantalla. */
  const place = (id, usual = '') => { const most = [spaces.get(id) ?? '', notes.get(id) ?? '', usual].sort((a, b) => b.length - a.length)[0]; spaces.set(id, most); return most; };
  const button = (label, onclick, props = {}) => el('button', { type: 'button', textContent: label, onclick, ...props }), submit = (label) => el('button', { type: 'submit', className: 'go', textContent: label });
  const bar = (...children) => el('div', { className: 'jv-act' }, ...children), field = (label, input) => el('label', {}, el('span', { textContent: label }), input), pair = (...fields) => el('div', { className: 'jv-par' }, ...fields);

  /* ── Una pantalla por tema. «← Atrás», el de la pantalla o el del aparato, sube un nivel: paso, voz, página y fuera ── */
  /** El micrófono solo está abierto mientras se ve la grabación: cualquier cambio de pantalla lo cierra. */
  function hush() { stopRecording?.(); stopRecording = null; }
  const show = (kind, id, build, usual) => { hush(); if (playing && playing.id !== id) silence(); spaces.clear(); panel = { kind, id, usual, node: build() }; note(id || 'new', ''); paint(); title.focus({ preventScroll: true }); };
  function leave() { hush(); silence(); spaces.clear(); notes.delete('new'); panel = null; paint(); }
  function back() { if (panel?.node.back?.()) return; if (panel) leave(); else if (seen.length) { from = seen.pop(); paint(); } else dialog.close(); }
  /** Nada que desplazar y nada fuera de su botón: primero cede un poco la letra; si aun así no caben todas las voces, vuelve a su tamaño y «Más» enseña las siguientes. */
  function fit() {
    const rows = [...list.children], roomy = frame.clientWidth >= 760 && frame.clientHeight > 500, start = roomy ? (frame.clientWidth > 1600 ? 24 : panel ? 21 : 19) : 17, alone = panel || rows.length <= from + 1;
    const boxes = [body, ...body.querySelectorAll('.jv-engine,.jv-card,.jv-list>li')], keys = [...body.querySelectorAll('button,.jv-act>a')];
    /** Cada tarjeta, con lo suyo dentro y su margen libre; cada botón, con su texto dentro. */
    const holds = (box) => { const end = box.getBoundingClientRect().bottom - parseFloat(getComputedStyle(box).paddingBottom) - parseFloat(getComputedStyle(box).borderBottomWidth) + 1; return !box.clientHeight || box.scrollHeight <= box.clientHeight + 1 && [...box.children].every((item) => item.getBoundingClientRect().bottom <= end); };
    const inside = (key) => { const text = document.createRange(); text.selectNodeContents(key); return !key.clientWidth || Math.max(text.getBoundingClientRect().width, parseFloat(getComputedStyle(key, '::after').width) || 0) <= key.clientWidth - 2 * parseFloat(getComputedStyle(key).paddingRight) + 1; };
    const fits = (size) => { body.style.fontSize = `${size}px`; return boxes.every(holds) && keys.every(inside); };
    /** Enseña las voces hasta esa; una sola se lleva toda la pantalla. */
    const see = (to) => { next = to; rows.forEach((item, i) => { item.hidden = !panel && (i < from || i >= to); item.classList.toggle('jv-solo', !panel && to - from === 1); }); };
    more.hidden = true; see(rows.length); for (let size = start; size >= (alone ? 10 : 14); size -= 1) if (fits(size)) return;
    if (alone) return; more.hidden = false;
    // La letra con la que caben más voces; a igual número, la mayor.
    const room = (size) => { see(rows.length); do see(next - 1); while (next > from + 1 && !fits(size)); return fits(size) ? next - from : 0; };
    let most = 0, letter = 10; for (let size = start - 1; size >= (most ? 14 : 10); size -= 1) { const count = room(size); if (count > most) { most = count; letter = size; } } room(letter);
  }
  /** El teclado en pantalla no rehace nada: el tamaño lo decide el aparato, y mientras se escribe la pantalla solo sube hasta el campo. */
  let wide = 0, tall = 0;
  function hold() {
    const field = dialog.contains(document.activeElement) && document.activeElement.matches('input:not([type=range],[type=checkbox])') ? document.activeElement : null;
    if (field && innerWidth === wide && innerHeight < tall) { frame.style.blockSize = `${tall}px`; field.scrollIntoView({ block: 'center' }); } else { wide = innerWidth; tall = innerHeight; frame.style.blockSize = ''; }
  }

  /* ── Escuchar ── */
  function silence() { const last = playing; playing = null; last?.controller.abort(); player.interrupt(); if (last && notes.get(last.id) === last.first) note(last.id, ''); }
  async function hear(id, shape, first = tr().loading, after = '') {
    if (!dialog.open) return; // la voz terminó de crearse con la pantalla ya cerrada
    const same = playing?.id === id && !shape; silence(); if (same) { paint(); return; }
    const mine = playing = { id, first, controller: new AbortController() }; note(id, shape ? '' : first); if (!shape) paint();
    try {
      await player.ensureContext();
      const response = await send('/api/voice/own/listen', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, ...(shape ? { shape } : {}) }), signal: mine.controller.signal });
      await playPcmStream(player, response, { expected: 14, signal: mine.controller.signal, onStart: () => { if (notes.get(id) === first) note(id, after); } });
      while (player.pending() && playing === mine) await new Promise((next) => setTimeout(next, 120));
      if (!shape && playing === mine) { playing = null; await load(); }
    } catch (error) { if (playing === mine) note(id, error?.name === 'AbortError' ? '' : error.message || tr().fail); }
    if (playing === mine) { playing = null; if (!shape) paint(); }
  }

  /* ── Crear ── */
  function createForm() {
    const t = tr(), tongues = data.engine.languages;
    return el('form', { className: 'jv-form', autocomplete: 'off', onsubmit: async (event) => {
      event.preventDefault(); if (busy) return; const form = event.currentTarget, go = form.querySelector('[type=submit]'), mine = panel; busy = go.disabled = true; note('new', t.making);
      try { const { id } = await act('design', { description: form.elements.description.value, name: form.elements.name.value, language: form.elements.language?.value ?? tongues[0] }); notes.delete('new'); if (panel !== mine) { paint(); return; } show('edit', id, () => editForm(id)); void hear(id); }
      catch (error) { note('new', error.message); } finally { busy = go.disabled = false; }
    } }, field(t.describe, el('input', { name: 'description', required: true, maxLength: 300, placeholder: t.example })), pair(field(t.name, el('input', { name: 'name', maxLength: 40, placeholder: 'Aurora' })), tongues.length > 1 && tongueField(tongues)), bar(submit(t.make)));
  }
  const tongueField = (tongues, onchange = () => {}) => field(tr().tongue, el('select', { name: 'language', onchange }, ...tongues.map((id) => el('option', { value: id, textContent: tr().tongues[id] }))));

  /* ── Ajustar ── */
  function editForm(id) {
    const t = tr(), limits = data.limits, voice = data.voices.find((item) => item.id === id); let shape = { ...voice.shape };
    const inputs = Object.entries(t.axes).map(([axis, [left, right]]) => {
      const [low, high] = axis === 'tone' ? [-1, 1] : limits[axis], input = el('input', { type: 'range', min: low, max: high, step: (high - low) / 60, 'aria-label': `${left} – ${right}`, onchange: () => { shape = withAxis(shape, axis, Number(input.value), limits); void hear(id, shape); } });
      input.set = () => { input.value = readAxis(shape, axis, limits); }; input.set(); return el('div', { className: 'jv-axis' }, el('span', { textContent: left }), input, el('span', { textContent: right }));
    }), again = () => inputs.forEach((row) => row.children[1].set());
    return el('div', { className: 'jv-form' }, ...inputs, bar(
      button(t.save, async () => { try { silence(); data.voices.find((item) => item.id === id).heard = false; await act('adjust', { id, shape }); paint(); void hear(id); } catch (error) { note(id, error.message); } }, { className: 'go' }),
      button(t.another, async () => { try { await act('another', { id }); shape = { ...data.voices.find((item) => item.id === id).shape }; again(); paint(); void hear(id, shape); } catch (error) { note(id, error.message); } })), voice.credit && el('small', { textContent: t.born(voice.credit) }));
  }
  const detailsForm = (voice) => el('div', { className: 'jv-form' }, el('p', { textContent: tr().given(voice.person, day(voice.grantedAt)) }));
  const removeButton = (voice) => button(tr().remove, () => { silence(); show('remove', voice.id, () => el('div', { className: 'jv-form' }, el('p', { textContent: tr().sure(voice.name) }), bar(button(tr().yes, async () => { try { await act('remove', { id: voice.id }); panel = null; from = seen.length = 0; notes.set('new', tr().gone2); changed(); paint(); } catch (error) { note(voice.id, error.message); } }), button(tr().nope, leave, { className: 'go' })))); });

  /** Si cambió la clave de cifrado, las voces guardadas no se abren nunca más: aquí se borran para poder crear otras. */
  const restartForm = () => el('div', { className: 'jv-form' }, el('p', { textContent: tr().wipe }), bar(button(tr().yes, async () => { try { await act('reset'); panel = null; notes.set('new', tr().gone2); changed(); paint(); } catch (error) { note('new', error.message); } }), button(tr().nope, leave, { className: 'go' })));

  /* ── Usar ── */
  const useForm = (voice) => el('div', { className: 'jv-form' }, el('p', { textContent: tr().where }), el('div', { className: 'jv-act jv-who', role: 'group', 'aria-label': tr().where }, ...Object.entries(data.slots).map(([slot, who]) => {
    const on = voice.slots.includes(slot);
    return button(who, async () => { try { await act(on ? 'release' : 'use', { id: voice.id, slot }); panel = null; if (on) notes.set(voice.id, tr().off(who)); changed(); paint(); } catch (error) { note(voice.id, error.message); } }, { 'aria-pressed': String(on) });
  })), el('small', { textContent: tr().safe }));

  /* ── Clonar, en tres pasos: de quién es, la grabación y el permiso ── */
  function cloneForm() {
    const t = tr(), tongues = data.engine.languages; let who = 'self', clip = null, step = 0, asked = 0;
    if (!data.engine.cloning) return unlockForm();
    const person = el('input', { name: 'person', required: true, maxLength: 60, value: data.slots.janus }), script = el('blockquote', { className: 'jv-script' }), meter = el('i'), level = el('div', { className: 'jv-level', 'aria-hidden': 'true' }, meter), checks = el('div', { className: 'jv-checks' });
    const picker = el('input', { type: 'file', accept: 'audio/*', hidden: true }), tongue = () => form.elements.language?.value ?? tongues[0];
    const read = async () => { const mine = asked += 1; try { const { script: words } = await act('script', { person: person.value, language: tongue() }); if (mine === asked) { script.textContent = words; fit(); } } catch (error) { note('new', error.message); } };
    const paintChecks = () => checks.replaceChildren(...t.checks[who].map((text) => el('label', { className: 'jv-check' }, el('input', { type: 'checkbox' }), el('span', { textContent: text }))));
    const choose = [['self', t.mine], ['adult', t.other]].map(([id, label]) => button(label, () => { who = id; choose.forEach((item) => item.setAttribute('aria-pressed', String(item.dataset.who === id))); person.value = id === 'self' ? data.slots.janus : ''; paintChecks(); if (id === 'adult') person.focus(); }, { 'data-who': id, 'aria-pressed': String(id === who) }));
    const keep = (sound) => { clip = sound; rec.textContent = t.again; rec.className = ''; ahead.className = 'go'; play.disabled = false; note('new', t.clip(Math.round(sound.samples.length / sound.rate))); };
    const end = () => { const stop = stopRecording; stopRecording = null; level.classList.remove('on'); if (stop) keep(stop()); };
    const rec = button(t.record, async () => {
      if (stopRecording) { end(); return; } silence(); note('new', ''); rec.disabled = true;
      try { stopRecording = await startRecording((rms, seconds) => { if (!stopRecording) return; meter.style.inlineSize = `${Math.min(100, Math.sqrt(rms) * 220)}%`; rec.textContent = t.finish(Math.floor(seconds)); if (seconds >= MOST_SECONDS) end(); }); if (!dialog.open || !form.isConnected || step !== 1) hush(); else { level.classList.add('on'); play.disabled = true; rec.className = 'go'; ahead.className = ''; } }
      catch (error) { note('new', error?.name === 'NotAllowedError' ? t.blocked : t.nomic); } finally { rec.disabled = false; }
    }, { className: 'go', 'data-hueco': t.finish(MOST_SECONDS) }), play = button(t.hear, async () => { silence(); try { await player.ensureContext(); await player.enqueue(clip.samples.slice().buffer, `audio/pcm;rate=${clip.rate};channels=1;format=s16le`); } catch { note('new', t.fail); } }, { disabled: true }), ahead = button(t.next, undefined, { type: 'submit' });
    picker.addEventListener('change', async () => { const file = picker.files[0]; picker.value = ''; if (!file) return; try { keep(await readFile(file)); } catch { note('new', t.unreadable); } });
    const parts = [
      [el('p', { textContent: t.whose }), el('div', { className: 'jv-act jv-who', role: 'group', 'aria-label': t.whose }, ...choose), pair(field(t.person, person), tongues.length > 1 && tongueField(tongues)), bar(submit(t.next))],
      [el('p', { textContent: t.read }), script, level, bar(rec, button(t.file, () => picker.click()), play), bar(ahead)],
      [checks, field(t.name, el('input', { name: 'name', maxLength: 40, placeholder: data.slots.janus })), bar(submit(t.clone))],
    ].map((children) => el('fieldset', {}, ...children));
    const go = (to) => { if (stopRecording) end(); step = to; parts.forEach((part, i) => { part.hidden = part.disabled = i !== to; }); form.dataset.step = `${to + 1}/${parts.length}`; notes.delete('new'); paint(); title.focus({ preventScroll: true }); };
    const form = el('form', { className: 'jv-form', autocomplete: 'off', onsubmit: async (event) => {
      event.preventDefault(); if (busy) return; if (step === 0) { go(1); void read(); return; }
      if (step === 1) { if (stopRecording) end(); if (clip) go(2); else note('new', t.missing); return; }
      const [adult, agreed, original] = [...checks.querySelectorAll('input')].map((box) => box.checked); if (!adult || !agreed || !original) { note('new', t.tick); return; }
      const last = parts[2].querySelector('[type=submit]'), mine = panel; busy = last.disabled = true; silence(); note('new', t.cloning);
      try {
        const about = base64url(new TextEncoder().encode(JSON.stringify({ subject: who, person: person.value, adult, agreed, original, name: form.elements.name.value, language: tongue() })));
        const next = await (await send('/api/voice/own/clone', { method: 'POST', headers: { 'content-type': 'audio/wav', 'x-janus-voice-consent': about }, body: wavOf(clip.samples, clip.rate) })).json();
        data = next; notes.delete('new'); if (panel !== mine) { paint(); return; } panel = null; paint(); void hear(next.id, undefined, t.learning, next.advice.join(' '));
      } catch (error) { note('new', error.message); } finally { busy = last.disabled = false; }
    } }, ...parts, picker);
    form.back = () => step > 0 && (go(step - 1), true); form.dataset.step = `1/${parts.length}`; parts.forEach((part, i) => { part.hidden = part.disabled = i > 0; }); paintChecks(); return form;
  }
  function unlockForm() {
    const t = tr(), link = (href, label) => bar(el('a', { href, target: '_blank', rel: 'noopener', textContent: label }));
    return el('form', { className: 'jv-form', autocomplete: 'off', onsubmit: async (event) => {
      event.preventDefault(); const field = event.currentTarget.elements.token, token = field.value.trim(); field.value = ''; try { await act('prepare', { token, languages: data.engine.languages }); leave(); watch(); } catch (error) { note('new', error.message); }
    } }, el('p', { textContent: t.unlock }), el('ol', { className: 'jv-steps' }, el('li', {}, el('span', { textContent: t.steps[0] }), link(data.engine.termsUrl, t.page)), el('li', {}, el('span', { textContent: t.steps[1] }), link(data.engine.tokensUrl, t.key)), el('li', {}, field(t.steps[2], el('input', { name: 'token', type: 'password', required: true, autocomplete: 'off', spellcheck: false, placeholder: 'hf_…', 'aria-label': t.paste })))),
    el('small', { textContent: t.once(data.engine.size.clone) }), bar(submit(t.activate)));
  }

  /* ── Pintar ── */
  function paintEngine() {
    const t = tr(), engine = data?.engine; strip.hidden = !engine || Boolean(panel) || seen.length > 0; if (!engine) return; const step = engine.preparing;
    const text = step ? step.text : data.locked ? t.locked : engine.error || (engine.ready ? [t.ready, engine.languages.map((id) => t.tongues[id]).join(', '), engine.speed && t.first(Math.max(0.1, engine.speed.first).toLocaleString(currentLanguage('founder') === 'nl' ? 'nl-NL' : 'es-ES', { maximumFractionDigits: 1 }))].filter(Boolean).join('\u00a0· ') : engine.possible ? t.need(engine.size.design) : t.no);
    strip.replaceChildren(pic('speaker'), el('p', { role: 'status' }, el('strong', { textContent: data.locked ? t.title : t.engine }), el('span', { className: 'jv-di', 'data-hueco': !engine.ready && engine.possible ? t.need(engine.size.design) : '' }, el('span', { className: engine.ready && !engine.error && !step ? 'ok' : '', textContent: text }))),
      ...(data.locked && !step ? [button(t.restart, () => show('restart', '', restartForm), { className: 'go' })] : step ? [el('progress', step.percent === null ? { max: 100 } : { max: 100, value: step.percent })] : !engine.ready && engine.possible ? [button(engine.error ? t.retry : t.prepare, async () => { try { await act('prepare', { languages: ['es'] }); paint(); watch(); } catch (error) { engine.error = error.message; paintEngine(); fit(); } }, { className: 'go' })] : []));
  }
  function row(voice) {
    const t = tr(), here = panel?.id === voice.id ? panel.kind : '', loud = playing?.id === voice.id, names = voice.slots.map((slot) => data.slots[slot]);
    return el('li', { 'data-voice': voice.id, className: here && 'jv-one' }, pic('mic'), el('div', { className: 'jv-tx', 'data-hueco': place(voice.id, t.before) }, el('div', {}, el('strong', { textContent: voice.name }), el('div', { className: 'jv-di' }, el('div', {}, names.length ? el('small', { className: 'ok', textContent: t.as(names.join(' · ')) }) : null, el('small', { textContent: [t.kind[voice.kind], voice.description].filter(Boolean).join('\u00a0· ') })), noteNode(voice.id)))),
      here !== 'remove' && bar(button(loud ? t.stop : t.listen, () => void hear(voice.id), { 'data-k': `l${voice.id}`, 'data-hueco': loud ? t.listen : t.stop, className: loud || !voice.heard ? 'go' : '', 'aria-label': `${loud ? t.stop : t.listen}: ${voice.name}` }),
        here !== 'use' && button(t.use, () => { if (!voice.heard && !names.length) { note(voice.id, t.before); return; } show('use', voice.id, () => useForm(voice)); }, { 'data-k': `u${voice.id}`, 'aria-label': `${t.use}: ${voice.name}` }),
        !here && (voice.kind === 'design' ? button(t.adjust, () => show('edit', voice.id, () => editForm(voice.id)), { 'aria-label': `${t.adjust}: ${voice.name}` }) : button(t.details, () => show('info', voice.id, () => detailsForm(voice)), { 'aria-label': `${t.details}: ${voice.name}` })),
        ['edit', 'info'].includes(here) && removeButton(voice)),
      here ? panel.node : null);
  }
  /** La voz más nueva va la primera: lo recién creado o clonado queda a la vista, nunca detrás de «Más». */
  function paint() {
    const t = tr(), focus = dialog.contains(document.activeElement) ? document.activeElement : null, key = focus?.dataset?.k, engine = data?.engine, able = engine?.ready && !engine.preparing && !data.locked, voices = [...(data?.voices ?? [])].reverse(); if (panel?.id && !voices.some((voice) => voice.id === panel.id)) panel = null; if (from >= voices.length) from = seen.length = 0; const later = seen.length > 0;
    dialog.classList.toggle('b', Boolean(document.querySelector('.stage.b'))); dialog.setAttribute('aria-label', t.title); body.className = `jv-body ${panel ? 'uno' : later ? 'mas' : able ? 'todo' : 'motor'}`;
    exit.textContent = t.back; more.textContent = t.more; title.textContent = panel ? [panel.id ? voices.find((voice) => voice.id === panel.id)?.name : t[panel.kind], panel.node.dataset.step].filter(Boolean).join(' · ') : t.title;
    paintEngine(); top.replaceChildren(...(panel && !panel.id ? [el('section', { className: 'jv-card' }, pic('mic'), panel.node, el('div', { className: 'jv-di', 'data-hueco': place('new', panel.usual) }, noteNode('new')))] : able && !panel && !later ? [button(t.create, () => show('create', '', createForm, t.making), { className: 'go' }), button(t.clone, () => show('clone', '', cloneForm, data.engine.cloning ? t.tick : '')), noteNode('new')] : [noteNode('new')]), data && noteNode('all') || '');
    list.replaceChildren(...(panel ? voices.filter((voice) => voice.id === panel.id) : voices).map(row), ...(!data ? [el('li', {}, pic('mic'), noteNode('all'))] : able && !voices.length && !panel ? [el('li', {}, pic('mic'), el('p', { textContent: t.empty }))] : []));
    foot.hidden = !data || Boolean(panel) || later; foot.textContent = data ? t.foot(data.notice[currentLanguage('founder') === 'nl' ? 'nl' : 'es'], engine.credit).replace('CC BY 4.0', 'CC\u00a0BY\u00a04.0') : '';
    fit(); if (key) dialog.querySelector(`[data-k="${key}"]`)?.focus({ preventScroll: true }); else if (focus?.isConnected) focus.focus({ preventScroll: true });
  }

  const relabel = () => { if (panel) leave(); else paint(); }, again = () => void load(), refit = new ResizeObserver(() => fit());
  // Un aviso ya leído se va al tocar otra cosa y deja ver lo que tapaba.
  dialog.addEventListener('click', () => { for (const id of [...notes.keys()]) if (id !== 'all' && id !== 'new' && id !== playing?.id) note(id, ''); }, true);
  dialog.addEventListener('cancel', (event) => { if (event.target === dialog && (panel || seen.length)) { event.preventDefault(); back(); } });
  dialog.addEventListener('close', () => { clearTimeout(timer); refit.disconnect(); removeEventListener('resize', hold); hush(); panel = null; silence(); void player.close(); dialog.remove(); if (opened === dialog) opened = null; document.removeEventListener('janus:language-changed', relabel); document.removeEventListener('janus:founder-session-changed', again); resume?.(); });
  document.addEventListener('janus:language-changed', relabel); document.addEventListener('janus:founder-session-changed', again);
  notes.set('all', tr().wait); document.body.append(dialog); dialog.showModal(); hold(); addEventListener('resize', hold); paint(); title.focus({ preventScroll: true }); refit.observe(body); void load(); return dialog;
}
