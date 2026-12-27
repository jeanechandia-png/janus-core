// JANUS · «Voces propias»: crear una voz describiéndola, ajustarla de oído, clonar la de una persona adulta que lo autoriza y ponerla en uso.
// La grabación viaja solo del navegador al aparato donde corre Janus; ningún proveedor la recibe. Mientras la ventana está abierta, Janus no escucha.
import { stopAssistantVoice } from './assistant-voice.js';
import { authHeaders, base64url, sessionToken } from './founder-session.js';
import { currentLanguage } from './language-buttons.js';
import { PcmTtsPlayer, playPcmStream } from './pcm-tts-player.js';

const T = {
  es: { title: 'Voces propias', close: 'Cerrar', signin: 'Toca «Identificarme» para ver tus voces.', wait: 'Un momento…', fail: 'No pude hacerlo ahora. Inténtalo otra vez.', gone: 'Janus no responde en este aparato. Abre Termux unos segundos y vuelve a intentarlo.',
    engine: 'Motor de voz', ready: 'Listo', first: (s) => `empieza a hablar en ${s} s`, tongues: { es: 'español', nl: 'neerlandés' }, need: (mb) => `Falta prepararlo: ${mb} MB que se descargan una sola vez. Después habla sin Internet.`, no: 'Este equipo no puede usarlo. Abre Janus en la tablet.', prepare: 'Preparar el motor', retry: 'Reintentar',
    create: 'Crear una voz', clone: 'Clonar una voz', empty: 'Todavía no hay ninguna. Crea la primera describiéndola o clona la tuya.', describe: '¿Cómo quieres que sea?', example: 'Mujer joven, cálida y serena', name: 'Nombre', tongue: 'Idioma', make: 'Crear', making: 'Creando la voz. Tarda unos segundos…', made: 'Lista. Escúchala y ajústala a tu gusto.', cancel: 'Cancelar',
    kind: { design: 'Creada', clone: 'Clonada' }, as: (who) => `Suena como ${who}`, listen: 'Escuchar', stop: 'Parar', use: 'Usar', adjust: 'Ajustar', details: 'Detalles', remove: 'Borrar', loading: 'Preparando la voz…', learning: 'Aprendiendo la voz. La primera vez tarda un poco…', before: 'Escúchala entera primero. Si te gusta, la pones.',
    where: '¿En qué botón de «Voz de Janus» quieres que suene?', put: (who) => `En el de ${who}`, take: (who) => `Quitarla del de ${who}`, safe: 'La voz de siempre no se borra: vuelve cuando quites esta.', on: (who) => `Hecho. Suena cuando eliges ${who}.`, off: (who) => `Hecho. ${who} vuelve a sonar como siempre.`,
    axes: { pitch: ['Grave', 'Aguda'], timbre: ['Madura', 'Joven'], pace: ['Pausada', 'Rápida'], melody: ['Serena', 'Expresiva'], tone: ['Cálida', 'Brillante'] }, save: 'Guardar y escuchar', another: 'Otra distinta', sure: (name) => `¿Borrar «${name}» y su grabación? No se puede deshacer.`, yes: 'Sí, borrar', nope: 'No', gone2: 'Borrada.',
    given: (who, day) => `Autorizada por ${who} el ${day}. Al borrarla se retira el permiso.`, born: (credit) => `Nace de una voz libre: ${credit}`,
    whose: '¿De quién es la voz?', mine: 'Es la mía', other: 'De otra persona adulta', person: 'Nombre de la persona', read: 'Léelo con naturalidad, en un sitio tranquilo y a un palmo del micrófono:', record: 'Grabar', finish: (s) => `Terminar · ${s} s`, again: 'Grabar otra vez', file: 'Traer una grabación', hear: 'Oír la grabación', clip: (s) => `Grabación lista: ${s} segundos.`, unreadable: 'No puedo leer ese archivo. Prueba con una nota de voz o un WAV.', blocked: 'El micrófono está bloqueado para Janus. Toca el candado junto a la dirección → Permisos → Micrófono → Permitir.', nomic: 'No llega sonido del micrófono. Cierra otra app que lo esté usando.',
    checks: { self: ['Soy mayor de edad y es mi voz.', 'Autorizo que se cree una voz con esta grabación.', 'La grabación es original: no sale de ElevenLabs ni de otro servicio de voz.'], adult: ['Es una persona mayor de edad.', 'Ha leído la autorización en la grabación y la acepta.', 'La grabación es original: no sale de ElevenLabs ni de otro servicio de voz.'] }, cloning: 'Guardando la voz…', missing: 'Falta la grabación.', tick: 'Marca las tres casillas para continuar.',
    unlock: 'Para clonar falta una pieza que Kyutai, los autores del motor, entrega gratis a quien acepta sus condiciones. Se hace una sola vez:', steps: ['Abre su página y acepta las condiciones.', 'Crea una llave de tipo «Read».', 'Pégala aquí.'], page: 'Aceptar condiciones', key: 'Crear la llave', paste: 'Llave (empieza por hf_)', activate: 'Activar la clonación', once: (mb) => `Son ${mb} MB. La llave solo se usa para esta descarga y no se guarda.`,
    foot: (notice, credit) => `${notice} Motor: ${credit}. Mientras esta ventana está abierta, Janus no escucha.` },
  nl: { title: 'Eigen stemmen', close: 'Sluiten', signin: 'Tik op “Inloggen” om je stemmen te zien.', wait: 'Een moment…', fail: 'Dat lukt nu niet. Probeer het opnieuw.', gone: 'Janus reageert niet op dit apparaat. Open Termux een paar seconden en probeer het opnieuw.',
    engine: 'Stemmotor', ready: 'Klaar', first: (s) => `begint na ${s} s te praten`, tongues: { es: 'Spaans', nl: 'Nederlands' }, need: (mb) => `Nog niet klaargezet: ${mb} MB, één keer downloaden. Daarna praat hij zonder internet.`, no: 'Dit apparaat kan hem niet gebruiken. Open Janus op de tablet.', prepare: 'Motor klaarzetten', retry: 'Opnieuw proberen',
    create: 'Stem maken', clone: 'Stem klonen', empty: 'Er is er nog geen. Maak de eerste door hem te beschrijven of kloon die van jou.', describe: 'Hoe moet de stem klinken?', example: 'Jonge vrouw, warm en rustig', name: 'Naam', tongue: 'Taal', make: 'Maken', making: 'Stem maken. Dit duurt een paar seconden…', made: 'Klaar. Luister en pas hem aan zoals jij wilt.', cancel: 'Annuleren',
    kind: { design: 'Gemaakt', clone: 'Gekloond' }, as: (who) => `Klinkt als ${who}`, listen: 'Luisteren', stop: 'Stoppen', use: 'Gebruiken', adjust: 'Aanpassen', details: 'Details', remove: 'Verwijderen', loading: 'Stem klaarzetten…', learning: 'De stem leren. De eerste keer duurt het iets langer…', before: 'Luister eerst helemaal. Vind je hem goed, dan zet je hem aan.',
    where: 'Bij welke knop van “Stem van Janus” moet hij klinken?', put: (who) => `Bij ${who}`, take: (who) => `Weghalen bij ${who}`, safe: 'De gewone stem wordt niet gewist: hij komt terug als je deze weghaalt.', on: (who) => `Klaar. Hij klinkt als je ${who} kiest.`, off: (who) => `Klaar. ${who} klinkt weer zoals altijd.`,
    axes: { pitch: ['Laag', 'Hoog'], timbre: ['Volwassen', 'Jong'], pace: ['Rustig', 'Snel'], melody: ['Kalm', 'Expressief'], tone: ['Warm', 'Helder'] }, save: 'Bewaren en luisteren', another: 'Een andere', sure: (name) => `“${name}” en de opname verwijderen? Dit kan niet ongedaan worden gemaakt.`, yes: 'Ja, verwijderen', nope: 'Nee', gone2: 'Verwijderd.',
    given: (who, day) => `Toestemming van ${who} op ${day}. Als je hem verwijdert, vervalt de toestemming.`, born: (credit) => `Gemaakt vanuit een vrije stem: ${credit}`,
    whose: 'Van wie is de stem?', mine: 'Van mij', other: 'Van een andere volwassene', person: 'Naam van de persoon', read: 'Lees dit ontspannen voor, op een rustige plek en vlak bij de microfoon:', record: 'Opnemen', finish: (s) => `Klaar · ${s} s`, again: 'Opnieuw opnemen', file: 'Opname kiezen', hear: 'Opname beluisteren', clip: (s) => `Opname klaar: ${s} seconden.`, unreadable: 'Ik kan dit bestand niet lezen. Probeer een spraakbericht of een WAV.', blocked: 'De microfoon is geblokkeerd voor Janus. Tik op het slotje naast het adres → Rechten → Microfoon → Toestaan.', nomic: 'Er komt geen geluid van de microfoon. Sluit een andere app die hem gebruikt.',
    checks: { self: ['Ik ben meerderjarig en het is mijn stem.', 'Ik geef toestemming om met deze opname een stem te maken.', 'De opname is origineel: niet gemaakt door ElevenLabs of een andere stemdienst.'], adult: ['Deze persoon is meerderjarig.', 'De persoon heeft de toestemming in de opname voorgelezen en gaat akkoord.', 'De opname is origineel: niet gemaakt door ElevenLabs of een andere stemdienst.'] }, cloning: 'Stem bewaren…', missing: 'De opname ontbreekt.', tick: 'Vink de drie vakjes aan om door te gaan.',
    unlock: 'Voor klonen ontbreekt een onderdeel dat Kyutai, de makers van de motor, gratis geeft aan wie de voorwaarden accepteert. Dit hoeft maar één keer:', steps: ['Open hun pagina en accepteer de voorwaarden.', 'Maak een sleutel van het type “Read”.', 'Plak hem hier.'], page: 'Voorwaarden accepteren', key: 'Sleutel maken', paste: 'Sleutel (begint met hf_)', activate: 'Klonen activeren', once: (mb) => `${mb} MB. De sleutel wordt alleen voor deze download gebruikt en niet bewaard.`,
    foot: (notice, credit) => `${notice} Motor: ${credit}. Zolang dit venster open is, luistert Janus niet.` },
};
const tr = () => T[currentLanguage('founder')] || T.es, day = (iso) => new Date(iso).toLocaleDateString(currentLanguage('founder') === 'nl' ? 'nl-NL' : 'es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
const MOST_SECONDS = 60, FILE_SECONDS = 90;

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) { if (key.startsWith('on')) node.addEventListener(key.slice(2), value); else if (key in node) node[key] = value; else node.setAttribute(key, value); }
  node.append(...children.filter((child) => child !== null && child !== undefined && child !== false)); return node;
}
const icon = (name) => el('img', { className: 'jtp-icon', src: `/icons-3d/${name}.webp`, alt: '', decoding: 'sync' });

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
  if (opened) return opened;
  const player = new PcmTtsPlayer(), notes = new Map(); let data = null, panel = null, playing = null, stopRecording = null, timer = 0, busy = false;
  const resume = window.JanusListening?.pause?.(); stopAssistantVoice();
  const strip = el('section', { className: 'janus-voz-engine', 'aria-label': tr().engine }), top = el('div', { className: 'janus-voz-new' }), list = el('ul', { className: 'janus-eco-list' }), foot = el('p', { className: 'janus-agenda-hint' });
  const body = el('div', { className: 'janus-eco-body' }, strip, top, list, foot);
  const dialog = opened = el('dialog', { className: 'janus-3d-dialog janus-eco-dialog', 'aria-label': tr().title }, el('header', {}, el('h2', { textContent: tr().title }), el('button', { type: 'button', textContent: tr().close, onclick: () => dialog.close() })), body);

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
    timer = setTimeout(async () => { try { data = await (await send('/api/voice/own')).json(); } catch { /* se reintenta */ } if (data.engine.preparing) paintEngine(); else { panel = null; paint(); } watch(); }, 1500);
  }
  const note = (id, text) => { if (text) notes.set(id, text); else notes.delete(id); const node = dialog.querySelector(`[data-note="${id}"]`); if (node) node.textContent = text || ''; };
  const noteNode = (id) => el('p', { className: 'janus-eco-note', role: 'status', 'data-note': id, textContent: notes.get(id) ?? '' });
  const button = (label, onclick, props = {}) => el('button', { type: 'button', textContent: label, onclick, ...props });
  const show = (kind, id, build) => { panel = panel?.kind === kind && panel.id === id ? null : { kind, id, node: build() }; note(id || 'new', ''); paint(); panel?.node.querySelector('input,textarea,button')?.focus({ preventScroll: true }); panel?.node.scrollIntoView({ block: 'nearest' }); };

  /* ── Escuchar ── */
  function silence() { playing?.controller.abort(); playing = null; player.interrupt(); }
  async function hear(id, shape, first = tr().loading) {
    const same = playing?.id === id && !shape; silence(); if (same) { paint(); return; }
    const mine = playing = { id, controller: new AbortController() }; note(id, shape ? '' : first); if (!shape) paint();
    try {
      await player.ensureContext();
      const response = await send('/api/voice/own/listen', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, ...(shape ? { shape } : {}) }), signal: mine.controller.signal });
      await playPcmStream(player, response, { expected: 9, signal: mine.controller.signal, onStart: () => { if (notes.get(id) === first) note(id, ''); } });
      while (player.pending() && playing === mine) await new Promise((next) => setTimeout(next, 120));
      if (!shape && playing === mine) { playing = null; notes.delete(id); await load(); }
    } catch (error) { if (playing === mine) note(id, error?.name === 'AbortError' ? '' : error.message || tr().fail); }
    if (playing === mine) { playing = null; if (!shape) paint(); }
  }

  /* ── Crear ── */
  function createForm() {
    const t = tr(), tongues = data.engine.languages;
    return el('form', { className: 'janus-eco-form', autocomplete: 'off', onsubmit: async (event) => {
      event.preventDefault(); if (busy) return; const form = event.currentTarget, submit = form.querySelector('[type=submit]'); busy = submit.disabled = true; note('new', t.making);
      try { const { id } = await act('design', { description: form.elements.description.value, name: form.elements.name.value, language: form.elements.language?.value ?? tongues[0] }); panel = null; notes.delete('new'); show('edit', id, () => editForm(id)); note(id, t.made); void hear(id); }
      catch (error) { note('new', error.message); } finally { busy = submit.disabled = false; }
    } }, el('label', {}, el('span', { textContent: t.describe }), el('input', { name: 'description', required: true, maxLength: 300, placeholder: t.example })), el('label', {}, el('span', { textContent: t.name }), el('input', { name: 'name', maxLength: 40, placeholder: 'Aurora' })), tongues.length > 1 && tongueField(tongues),
    el('div', { className: 'janus-eco-act' }, el('button', { type: 'submit', className: 'go', textContent: t.make }), button(t.cancel, () => { panel = null; note('new', ''); paint(); })));
  }
  const tongueField = (tongues, onchange = () => {}) => el('label', {}, el('span', { textContent: tr().tongue }), el('select', { name: 'language', onchange }, ...tongues.map((id) => el('option', { value: id, textContent: tr().tongues[id] }))));

  /* ── Ajustar ── */
  function editForm(id) {
    const t = tr(), limits = data.limits, voice = data.voices.find((item) => item.id === id); let shape = { ...voice.shape };
    const inputs = Object.entries(t.axes).map(([axis, [left, right]]) => {
      const [low, high] = axis === 'tone' ? [-1, 1] : limits[axis], input = el('input', { type: 'range', min: low, max: high, step: (high - low) / 60, 'aria-label': `${left} – ${right}`, onchange: () => { shape = withAxis(shape, axis, Number(input.value), limits); void hear(id, shape); } });
      input.set = () => { input.value = readAxis(shape, axis, limits); }; input.set(); return el('div', { className: 'janus-voz-axis' }, el('span', { textContent: left }), input, el('span', { textContent: right }));
    }), again = () => inputs.forEach((row) => row.children[1].set());
    return el('div', { className: 'janus-eco-form' }, ...inputs, el('div', { className: 'janus-eco-act' },
      button(t.save, async () => { try { silence(); data.voices.find((item) => item.id === id).heard = false; await act('adjust', { id, shape }); paint(); void hear(id); } catch (error) { note(id, error.message); } }, { className: 'go' }),
      button(t.another, async () => { try { await act('another', { id }); shape = { ...data.voices.find((item) => item.id === id).shape }; again(); paint(); void hear(id, shape); } catch (error) { note(id, error.message); } }), removeButton(voice)), voice.credit && el('small', { textContent: t.born(voice.credit) }));
  }
  const detailsForm = (voice) => el('div', { className: 'janus-eco-form' }, el('p', { textContent: tr().given(voice.person, day(voice.grantedAt)) }), el('div', { className: 'janus-eco-act' }, removeButton(voice)));
  const removeButton = (voice) => button(tr().remove, () => { panel = null; show('remove', voice.id, () => el('div', { className: 'janus-eco-form' }, el('p', { textContent: tr().sure(voice.name) }), el('div', { className: 'janus-eco-act' }, button(tr().yes, async () => { silence(); try { await act('remove', { id: voice.id }); panel = null; notes.set('new', tr().gone2); changed(); paint(); } catch (error) { note(voice.id, error.message); } }), button(tr().nope, () => { panel = null; paint(); })))); });

  /* ── Usar ── */
  const useForm = (voice) => el('div', { className: 'janus-eco-form' }, el('p', { textContent: tr().where }), el('div', { className: 'janus-eco-act' }, ...Object.entries(data.slots).map(([slot, who]) => {
    const on = voice.slots.includes(slot);
    return button(on ? tr().take(who) : tr().put(who), async () => { try { await act(on ? 'release' : 'use', { id: voice.id, slot }); panel = null; notes.set(voice.id, on ? tr().off(who) : tr().on(who)); changed(); paint(); } catch (error) { note(voice.id, error.message); } }, on ? {} : { className: 'go' });
  })), el('small', { textContent: tr().safe }));

  /* ── Clonar ── */
  function cloneForm() {
    const t = tr(), tongues = data.engine.languages; let who = 'self', clip = null;
    if (!data.engine.cloning) return unlockForm();
    const person = el('input', { name: 'person', required: true, maxLength: 60, value: data.slots.janus }), script = el('blockquote', { className: 'janus-voz-script' }), meter = el('i'), level = el('div', { className: 'janus-voz-level', hidden: true, 'aria-hidden': 'true' }, meter), checks = el('div', { className: 'janus-voz-checks' });
    const picker = el('input', { type: 'file', accept: 'audio/*', hidden: true }), tongue = () => form.elements.language?.value ?? tongues[0]; let asked = 0;
    const read = async () => { const mine = asked += 1; try { const { script: words } = await act('script', { person: person.value, language: tongue() }); if (mine === asked) script.textContent = words; } catch (error) { note('new', error.message); } };
    const paintChecks = () => checks.replaceChildren(...t.checks[who].map((text) => el('label', { className: 'janus-voz-check' }, el('input', { type: 'checkbox' }), el('span', { textContent: text }))));
    const choose = [['self', t.mine], ['adult', t.other]].map(([id, label]) => button(label, () => { who = id; choose.forEach((item) => item.setAttribute('aria-pressed', String(item.dataset.who === id))); person.value = id === 'self' ? data.slots.janus : ''; paintChecks(); void read(); if (id === 'adult') person.focus(); }, { 'data-who': id, 'aria-pressed': String(id === who) }));
    const keep = (sound) => { clip = sound; rec.textContent = t.again; play.hidden = false; note('new', t.clip(Math.round(sound.samples.length / sound.rate))); };
    const end = () => { const stop = stopRecording; stopRecording = null; level.hidden = true; if (stop) keep(stop()); };
    const rec = button(t.record, async () => {
      if (stopRecording) { end(); return; } silence(); note('new', ''); rec.disabled = true;
      try { stopRecording = await startRecording((rms, seconds) => { if (!stopRecording) return; meter.style.inlineSize = `${Math.min(100, Math.sqrt(rms) * 220)}%`; rec.textContent = t.finish(Math.floor(seconds)); if (seconds >= MOST_SECONDS) end(); }); if (!dialog.isConnected) { stopRecording(); stopRecording = null; } else { level.hidden = false; play.hidden = true; } }
      catch (error) { note('new', error?.name === 'NotAllowedError' ? t.blocked : t.nomic); } finally { rec.disabled = false; }
    }, { className: 'go' }), play = button(t.hear, async () => { silence(); try { await player.ensureContext(); await player.enqueue(clip.samples.slice().buffer, `audio/pcm;rate=${clip.rate};channels=1;format=s16le`); } catch { note('new', t.fail); } }, { hidden: true });
    picker.addEventListener('change', async () => { const file = picker.files[0]; picker.value = ''; if (!file) return; try { keep(await readFile(file)); } catch { note('new', t.unreadable); } });
    const form = el('form', { className: 'janus-eco-form', autocomplete: 'off', onsubmit: async (event) => {
      event.preventDefault(); if (busy) return; if (stopRecording) end(); if (!clip) { note('new', t.missing); return; } const [adult, agreed, original] = [...checks.querySelectorAll('input')].map((box) => box.checked); if (!adult || !agreed || !original) { note('new', t.tick); return; }
      const submit = form.querySelector('[type=submit]'); busy = submit.disabled = true; silence(); note('new', t.cloning);
      try {
        const about = base64url(new TextEncoder().encode(JSON.stringify({ subject: who, person: person.value, adult, agreed, original, name: form.elements.name.value, language: tongue() })));
        const next = await (await send('/api/voice/own/clone', { method: 'POST', headers: { 'content-type': 'audio/wav', 'x-janus-voice-consent': about }, body: wavOf(clip.samples, clip.rate) })).json();
        data = next; panel = null; notes.delete('new'); paint(); void hear(next.id, undefined, [t.learning, ...next.advice].join(' '));
      } catch (error) { note('new', error.message); } finally { busy = submit.disabled = false; }
    } }, el('p', { textContent: t.whose }), el('div', { className: 'janus-eco-act janus-voz-who', role: 'group', 'aria-label': t.whose }, ...choose), el('label', {}, el('span', { textContent: t.person }), person), tongues.length > 1 && tongueField(tongues, () => void read()),
    el('p', { textContent: t.read }), script, level, el('div', { className: 'janus-eco-act' }, rec, button(t.file, () => picker.click()), play), picker, checks, el('label', {}, el('span', { textContent: t.name }), el('input', { name: 'name', maxLength: 40, placeholder: data.slots.janus })),
    el('div', { className: 'janus-eco-act' }, el('button', { type: 'submit', className: 'go', textContent: t.clone }), button(t.cancel, () => { stopRecording?.(); stopRecording = null; silence(); panel = null; note('new', ''); paint(); })));
    person.addEventListener('change', () => void read()); paintChecks(); queueMicrotask(() => void read()); return form;
  }
  function unlockForm() {
    const t = tr(), link = (href, label) => el('a', { href, target: '_blank', rel: 'noopener', textContent: label });
    return el('form', { className: 'janus-eco-form', autocomplete: 'off', onsubmit: async (event) => {
      event.preventDefault(); const field = event.currentTarget.elements.token, token = field.value.trim(); field.value = ''; try { await act('prepare', { token, languages: data.engine.languages }); note('new', ''); paint(); watch(); } catch (error) { note('new', error.message); }
    } }, el('p', { textContent: t.unlock }), el('ol', { className: 'janus-voz-steps' }, el('li', {}, el('span', { textContent: t.steps[0] }), el('div', { className: 'janus-eco-act' }, link(data.engine.termsUrl, t.page))), el('li', {}, el('span', { textContent: t.steps[1] }), el('div', { className: 'janus-eco-act' }, link(data.engine.tokensUrl, t.key))), el('li', {}, el('label', {}, el('span', { textContent: t.steps[2] }), el('input', { name: 'token', type: 'password', required: true, autocomplete: 'off', spellcheck: false, placeholder: t.paste, 'aria-label': t.paste })))),
    el('small', { textContent: t.once(data.engine.size.clone) }), el('div', { className: 'janus-eco-act' }, el('button', { type: 'submit', className: 'go', textContent: t.activate }), button(t.cancel, () => { panel = null; note('new', ''); paint(); })));
  }

  /* ── Pintar ── */
  function paintEngine() {
    const t = tr(), engine = data?.engine; strip.hidden = !engine; if (!engine) return; const step = engine.preparing;
    const text = step ? step.text : engine.error || (engine.ready ? [t.ready, engine.languages.map((id) => t.tongues[id]).join(', '), engine.speed && t.first(Math.max(0.1, engine.speed.first).toLocaleString(currentLanguage('founder') === 'nl' ? 'nl-NL' : 'es-ES', { maximumFractionDigits: 1 }))].filter(Boolean).join(' · ') : engine.possible ? t.need(engine.size.design) : t.no);
    strip.replaceChildren(icon('speaker'), el('p', { role: 'status' }, el('strong', { textContent: t.engine }), el('span', { className: engine.ready && !engine.error && !step ? 'ok' : '', textContent: text })),
      ...(step ? [el('progress', step.percent === null ? { max: 100 } : { max: 100, value: step.percent })] : !engine.ready && engine.possible ? [button(engine.error ? t.retry : t.prepare, async () => { try { await act('prepare', { languages: ['es'] }); paint(); watch(); } catch (error) { note('new', error.message); } }, { className: 'go' })] : []));
  }
  function row(voice) {
    const t = tr(), here = panel?.id === voice.id, loud = playing?.id === voice.id, names = voice.slots.map((slot) => data.slots[slot]);
    return el('li', { 'data-voice': voice.id }, icon('mic'), el('div', { className: 'janus-eco-tx' }, el('strong', { textContent: voice.name }), names.length ? el('small', { className: 'ok', textContent: t.as(names.join(' · ')) }) : null, el('small', { textContent: [t.kind[voice.kind], voice.description].filter(Boolean).join(' · ') })),
      el('div', { className: 'janus-eco-act' }, button(loud ? t.stop : t.listen, () => void hear(voice.id), { 'data-k': `l${voice.id}`, className: voice.heard ? '' : 'go', 'aria-label': `${loud ? t.stop : t.listen}: ${voice.name}` }),
        button(t.use, () => { if (!voice.heard && !names.length) { note(voice.id, t.before); return; } show('use', voice.id, () => useForm(voice)); }, { 'data-k': `u${voice.id}`, 'aria-expanded': String(here && panel.kind === 'use'), 'aria-label': `${t.use}: ${voice.name}` }),
        voice.kind === 'design' ? button(t.adjust, () => show('edit', voice.id, () => editForm(voice.id)), { 'data-k': `e${voice.id}`, 'aria-expanded': String(here && panel.kind === 'edit'), 'aria-label': `${t.adjust}: ${voice.name}` }) : button(t.details, () => show('info', voice.id, () => detailsForm(voice)), { 'data-k': `e${voice.id}`, 'aria-expanded': String(here && panel.kind === 'info'), 'aria-label': `${t.details}: ${voice.name}` })),
      here ? panel.node : null, noteNode(voice.id));
  }
  function paint() {
    const t = tr(), focus = dialog.contains(document.activeElement) ? document.activeElement : null, key = focus?.dataset?.k, scroll = body.scrollTop, making = panel?.kind === 'create' || panel?.kind === 'clone';
    paintEngine(); const able = data?.engine.ready && !data.engine.preparing;
    top.replaceChildren(...(making ? [panel.node] : able ? [button(t.create, () => show('create', '', createForm), { className: 'go' }), button(t.clone, () => show('clone', '', cloneForm))] : []), noteNode('new'), noteNode('all'));
    list.replaceChildren(...(data?.voices ?? []).map(row), ...(able && !data.voices.length && !making ? [el('li', {}, el('p', { textContent: t.empty }))] : []));
    foot.textContent = data ? t.foot(data.notice[currentLanguage('founder') === 'nl' ? 'nl' : 'es'], data.engine.credit) : '';
    body.scrollTop = scroll; if (key) dialog.querySelector(`[data-k="${key}"]`)?.focus({ preventScroll: true }); else if (focus?.isConnected) focus.focus({ preventScroll: true });
  }

  const relabel = () => { dialog.setAttribute('aria-label', tr().title); dialog.querySelector('h2').textContent = tr().title; dialog.querySelector('header button').textContent = tr().close; panel = null; paint(); }, again = () => void load();
  dialog.addEventListener('close', () => { clearTimeout(timer); stopRecording?.(); stopRecording = null; silence(); void player.close(); dialog.remove(); opened = null; document.removeEventListener('janus:language-changed', relabel); document.removeEventListener('janus:founder-session-changed', again); resume?.(); });
  document.addEventListener('janus:language-changed', relabel); document.addEventListener('janus:founder-session-changed', again);
  notes.set('all', tr().wait); document.body.append(dialog); dialog.showModal(); paint(); void load(); return dialog;
}
