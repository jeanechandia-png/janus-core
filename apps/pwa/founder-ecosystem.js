// JANUS · «Mi ecosistema» y «Conexiones» en las dashboards A/B: los productos reales, su estado, sus textos y las claves que los abren.
// Los cambios entran como una orden normal (/api/command): misma aprobación, mismo historial que por voz. Ninguna clave se guarda en el navegador.
import { authHeaders, coreAnswers, sessionToken } from './founder-session.js';
import { currentLanguage } from './language-buttons.js';

const T = {
  es: { title: 'Mi ecosistema', products: 'Productos', links: 'Conexiones', close: 'Cerrar', signin: 'Toca «Identificarme» para ver tu ecosistema.', wait: 'Comprobando…', fail: 'No pude hacerlo ahora. Inténtalo otra vez.', pause: 'Janus se está reiniciando. Espero y lo intento otra vez…', gone: 'Janus no responde en este aparato. Abre Termux unos segundos y vuelve a intentarlo.', kept: 'La clave no se ha rechazado.',
    up: 'En línea', down: 'No responde', open: 'Abrir', edit: 'Cambiar texto', undo: 'Deshacer', from: 'Texto que ves ahora', to: 'Texto nuevo', go: 'Continuar', cancel: 'Cancelar', approve: 'Aprobar', reject: 'No',
    ask: 'Revísalo. Nada cambia hasta que apruebes.', symbols: 'Escribe solo texto normal, sin comillas ni símbolos < > { }.', short: 'Escribe la frase completa, no una sola palabra.', last: (item) => `Último cambio: «${item.to}»`,
    say: 'También puedes decírselo a Janus: «en RutaGo cambia “Reserva ahora” por “Pide tu taxi”».', on: 'Conectado', off: 'Sin conectar', key: 'Pega aquí la clave', connect: 'Conectar', change: 'Cambiar clave', more: 'Añadir otro', where: 'Crear la clave', again: 'Conectar de nuevo', look: 'Buscando… Mira la tele y elige «Permitir» con el mando.', secret: 'La clave se comprueba, se guarda solo en este dispositivo y no se vuelve a mostrar.', live: 'EN VIVO', count: (n, all) => `${n} de ${all} en línea` },
  nl: { title: 'Mijn ecosysteem', products: 'Producten', links: 'Verbindingen', close: 'Sluiten', signin: 'Tik op “Inloggen” om je ecosysteem te zien.', wait: 'Controleren…', fail: 'Dat lukt nu niet. Probeer het opnieuw.', pause: 'Janus start opnieuw op. Ik wacht en probeer het nog eens…', gone: 'Janus reageert niet op dit apparaat. Open Termux een paar seconden en probeer het opnieuw.', kept: 'De sleutel is niet geweigerd.',
    up: 'Online', down: 'Reageert niet', open: 'Openen', edit: 'Tekst wijzigen', undo: 'Ongedaan maken', from: 'Tekst die je nu ziet', to: 'Nieuwe tekst', go: 'Doorgaan', cancel: 'Annuleren', approve: 'Goedkeuren', reject: 'Nee',
    ask: 'Controleer het. Er verandert niets zonder jouw goedkeuring.', symbols: 'Gebruik alleen gewone tekst, zonder aanhalingstekens of de tekens < > { }.', short: 'Typ de hele zin, niet één woord.', last: (item) => `Laatste wijziging: “${item.to}”`,
    say: 'Je kunt het Janus ook zeggen (in het Spaans): “en RutaGo cambia…”.', on: 'Verbonden', off: 'Niet verbonden', key: 'Plak hier de sleutel', connect: 'Verbinden', change: 'Sleutel wijzigen', more: 'Nog een toevoegen', where: 'Sleutel maken', again: 'Opnieuw verbinden', look: 'Zoeken… Kijk naar de tv en kies “Toestaan” met de afstandsbediening.', secret: 'De sleutel wordt gecontroleerd, alleen op dit apparaat bewaard en niet meer getoond.', live: 'LIVE', count: (n, all) => `${n} van ${all} online` },
};
const NL_LINKS = {
  phone: ['Mijn telefoon', 'Deze zelfde Janus op je telefoon openen, via het pictogram.', 'Code tonen', { input: 'Typ QUITAR om de telefoons los te koppelen' }],
  mail: ['E-mail', 'Al je mailboxen bij elkaar, met je prioriteitenlijst. Alleen lezen: Janus kan niets versturen of verwijderen.', '', { account: 'E-mail', key: 'App-wachtwoord (16 letters)', host: 'IMAP-server (alleen als Janus erom vraagt)' }],
  voice: ['Stemmen', 'De officiële stem van Melanie en jouw gekloonde stem.'], github: ['GitHub', 'Wijzigingen bewaren in de code van elk product.'], hostinger: ['Hostinger', 'Publiceren op InfinitySeed Group, RutaGo, APG en JP CLIPRZ.'],
  vercel: ['Vercel', 'Publiceren op Infinity Business Assistant.'], model: ['Vrij gesprek', 'Alles kunnen vragen. Anthropic rekent per gebruik.'],
  google: ['Google Calendar', 'Je Google-afspraken zien. Alleen lezen.', '', { key: 'Geheim adres' }],
  iphone: ['Agenda van de iPhone', 'Je iCloud-afspraken zien en Janus-herinneringen op de iPhone krijgen, ook als de tablet uit staat.', '', { account: 'E-mail van je Apple-account', key: 'App-wachtwoord (16 letters)' }],
  meta: ['Facebook en Instagram', 'Volgers en berichten zien, en publiceren als jij het bevestigt.'], threads: ['Threads', 'Volgers en berichten zien, en publiceren als jij het bevestigt.', '', { key: 'Gegenereerde sleutel', account: 'Threads-geheim van je app' }],
  claude: ['Claude Code', 'Programmeerwerk uitbesteden door het te zeggen. Gebruikt je Claude-abonnement en vraagt altijd je akkoord.', '', { account: 'Adres (eindigt op /fire)', key: 'Gegenereerde sleutel' }],
  home: ['Huis', 'Lampen, verwarming, ventilator en camera’s van Smart Connect.', '', { key: 'Tuya-sleutel', account: 'Access ID (alleen met een Tuya-project)' }], tv: ['Samsung-tv', 'De tv, de soundbar en de ingang van de PlayStation.', 'Tv zoeken', { input: 'HDMI van de PlayStation, 1 tot 4 (als je het weet)', host: 'IP-adres van de tv (alleen als hij niet gevonden wordt)' }],
};
// Los mismos objetos 3D del resto de la dashboard.
const LINK_ICON = { phone: 'smartphone', mail: 'mail', voice: 'mic', github: 'octopus', hostinger: 'globe', vercel: 'rocket', model: 'message-circle', google: 'calendar-days', iphone: 'smartphone', home: 'house', tv: 'clapperboard', claude: 'brain', meta: 'users', threads: 'message-circle' };
const PRODUCT_ICON = { '🌐': 'globe', '🤖': 'bot', '🧠': 'brain', '📍': 'map-pin', '🚗': 'car', '✂': 'scissors', '⚖': 'scale' };
const tr = () => T[currentLanguage('founder')] || T.es;

/** Aviso antes de enviar, para no hacer esperar por algo que el Core va a rechazar. Pura. */
export function textProblem(from, to, t = T.es) {
  if (/[«»“”"'`<>{}\\&]/.test(from + to)) return t.symbols;
  return /^[\w./#-]*$/.test(from.trim()) || !to.trim() ? t.short : '';
}

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) { if (key.startsWith('on')) node.addEventListener(key.slice(2), value); else if (key in node) node[key] = value; else node.setAttribute(key, value); }
  node.append(...children.filter((child) => child !== null && child !== undefined)); return node;
}
async function api(path, body) {
  const response = await send(path, body);
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok === false) throw new Error(response.status === 422 && data.error ? data.error : tr().fail);
  return data;
}
/** Sin respuesta del Core el navegador dice «Failed to fetch»: aquí se traduce a algo que se entienda. */
async function send(path, body) {
  try { return await fetch(path, { method: body ? 'POST' : 'GET', cache: 'no-store', headers: { ...authHeaders(), ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(90000) }); }
  catch (error) { throw error?.name === 'TypeError' ? Object.assign(new Error(tr().gone), { offline: true }) : new Error(tr().fail); }
}
/** Espera a que el Core vuelva (hasta 90 s) y renueva la sesión: al reiniciarse, la anterior ya no vale. */
async function coreBack() {
  for (let turn = 0; turn < 30; turn += 1) {
    if (await coreAnswers()) { await renewSession(); return true; }
    await new Promise((next) => setTimeout(next, 3000));
  }
  return false;
}
async function renewSession() {
  const token = sessionToken(), alive = token && await fetch('/api/auth/session', { cache: 'no-store', headers: authHeaders() }).then((response) => response.status !== 401, () => true);
  if (alive) return;
  document.dispatchEvent(new CustomEvent('janus:core-restarted')); // la entrada automática de siempre (dashboard-access.js)
  for (let turn = 0; turn < 40 && (!sessionToken() || sessionToken() === token); turn += 1) await new Promise((next) => setTimeout(next, 250));
}

export function mountFounderEcosystem() {
  let data = null, dialog = null, body = null, tab = 'products', editing = '', linking = '', loading = null, run = null, busy = '';
  const notes = new Map(); // estado por fila: se conserva al repintar

  async function load(force = false) {
    if (!sessionToken()) { data = null; paint(); return; }
    loading ??= api(`/api/ecosystem${force ? '?refresh=1' : ''}`).then((next) => { data = next; }).catch(() => { if (!data) notes.set('all', tr().fail); }).finally(() => { loading = null; });
    await loading; paint();
  }

  /** Envía la orden y la sigue hasta el final; la aprobación aparece en la misma fila. */
  async function order(product, text) {
    if (run) return;
    const mine = run = { id: '', product: product.id, approval: null, stop: null }; notes.set(product.id, tr().wait); editing = ''; paint();
    try {
      const { runId } = await api('/api/command', { text, inputMode: 'text' }); mine.id = runId;
      await new Promise((resolve) => {
        let answered = false;
        const finish = () => { if (answered) return; answered = true; clearInterval(timer); stream.close(); resolve(); };
        const stream = new EventSource(`/api/events?runId=${encodeURIComponent(runId)}`);
        stream.onmessage = (message) => {
          let event; try { event = JSON.parse(message.data); } catch { return; }
          if (event.runId && event.runId !== runId) return;
          if (event.type === 'artifact.updated' && typeof event.payload?.preview === 'string') { notes.set(product.id, event.payload.preview); paint(); }
          if (/^run\.(completed|failed|blocked|cancelled)$/.test(event.type)) { if (event.type !== 'run.completed') notes.set(product.id, tr().fail); finish(); }
        };
        const timer = setInterval(async () => {
          try {
            const [{ pending }, state] = await Promise.all([api('/api/approvals'), api(`/api/runs/${encodeURIComponent(runId)}`)]);
            const next = pending.find((item) => item.runId === runId) ?? null;
            if (next?.id !== mine.approval?.id) { mine.approval = next; paint(); }
            // Terminó sin que llegaran sus avisos (la tableta estuvo dormida): se cierra igual.
            if (/^(completed|failed|blocked|cancelled)$/.test(String(state.snapshot?.status ?? state.snapshot?.state ?? ''))) setTimeout(finish, 1500);
          } catch { /* se reintenta */ }
        }, 1500);
      });
    } catch (error) { notes.set(product.id, error.message); }
    run = null; await load();
  }
  async function decide(approved) {
    const item = run?.approval; if (!item) return;
    run.approval = null; notes.set(run.product, tr().wait); paint();
    await api(`/api/approvals/${encodeURIComponent(item.id)}/decision`, { approved }).catch(() => {});
  }
  async function connect(link, form) {
    const sent = { id: link.id };
    for (const input of form.querySelectorAll('input')) { sent[input.name] = input.value; if (input.type === 'password') input.value = ''; }
    if (!link.action && !sent.key?.trim()) return;
    if (busy) return;
    busy = link.id; form.querySelector('[type="submit"]').disabled = true; notes.set(link.id, link.action ? tr().look : tr().wait); paintNote(link.id);
    try {
      // Comprobar y guardar una clave se puede repetir sin efecto doble; por eso aquí, y solo aquí, se reintenta.
      const result = await api('/api/ecosystem/connections', sent).catch(async (error) => {
        if (!error.offline) throw error;
        notes.set(link.id, tr().pause); paintNote(link.id);
        if (!await coreBack()) throw error;
        return api('/api/ecosystem/connections', sent);
      }); notes.set(link.id, result.message); if (!link.several) linking = ''; document.dispatchEvent(new CustomEvent('janus:connected', { detail: link.id }));
      if (result.restarting) { paint(); await new Promise((next) => setTimeout(next, 4000)); await coreBack(); }
    } catch (error) { busy = ''; notes.set(link.id, error.offline && sent.key ? `${error.message} ${tr().kept}` : error.message); paint(); return; }
    busy = ''; await load();
  }

  const button = (label, name, onclick, extra = {}) => el('button', { type: 'button', textContent: label, 'aria-label': `${label}: ${name}`, onclick, ...extra });
  const icon = (name = 'link') => el('img', { className: 'jtp-icon', src: `/icons-3d/${name}.webp`, alt: '', decoding: 'async' });
  const paintNote = (id) => { const node = body?.querySelector(`[data-note="${id}"]`); if (node) node.textContent = notes.get(id) ?? ''; };
  const note = (id) => el('p', { className: 'janus-eco-note', role: 'status', 'data-note': id, textContent: notes.get(id) ?? '' });

  function productRow(product) {
    const t = tr(), active = run?.product === product.id, state = product.up === null ? t.wait : product.up ? t.up : t.down;
    const form = editing === product.id ? el('form', { className: 'janus-eco-form', onsubmit: (event) => {
      event.preventDefault(); const from = event.currentTarget.elements.from.value.trim(), to = event.currentTarget.elements.to.value.trim(), wrong = textProblem(from, to, t);
      if (wrong) { notes.set(product.id, wrong); paintNote(product.id); return; }
      void order(product, `En ${product.name} cambia «${from}» por «${to}»`);
    } }, el('label', {}, el('span', { textContent: t.from }), el('input', { name: 'from', required: true, minLength: 4, maxLength: 400, autocomplete: 'off' })),
    el('label', {}, el('span', { textContent: t.to }), el('input', { name: 'to', required: true, maxLength: 400, autocomplete: 'off' })),
    el('div', { className: 'janus-eco-act' }, el('button', { type: 'submit', className: 'go', textContent: t.go }), button(t.cancel, product.name, () => { editing = ''; notes.delete(product.id); paint(); }))) : null;
    const actions = active && run.approval ? el('div', { className: 'janus-eco-act' }, button(t.approve, product.name, () => decide(true), { className: 'go' }), button(t.reject, product.name, () => decide(false)))
      : form || active ? null : el('div', { className: 'janus-eco-act' }, el('a', { href: product.url, target: '_blank', rel: 'noopener', textContent: t.open, 'aria-label': `${t.open}: ${product.name}` }),
        ...(product.editable ? [button(t.edit, product.name, () => { editing = product.id; notes.delete(product.id); paint(); body.querySelector('[name="from"]')?.focus(); }, { disabled: Boolean(run) })] : []),
        ...(product.last ? [button(t.undo, product.name, () => order(product, `deshaz el último cambio de ${product.name}`), { disabled: Boolean(run) })] : []));
    return el('li', { 'data-product': product.id }, icon(PRODUCT_ICON[product.icon]),
      el('div', { className: 'janus-eco-tx' }, el('strong', { textContent: product.name }), el('small', { className: product.up === false ? 'bad' : product.up ? 'ok' : '', textContent: state }),
        ...(product.last ? [el('small', { textContent: t.last(product.last) })] : []), ...(product.note && currentLanguage('founder') !== 'nl' ? [el('small', { textContent: product.note })] : [])),
      actions, form, note(product.id));
  }
  function linkRow(link) {
    const t = tr(), nl = currentLanguage('founder') === 'nl' ? NL_LINKS[link.id] : null, name = nl?.[0] ?? link.name, fields = link.fields ?? [{ name: 'key', label: t.key, secret: true }], open = linking === link.id;
    return el('li', { 'data-link': link.id }, icon(LINK_ICON[link.id]),
      el('div', { className: 'janus-eco-tx' }, el('strong', { textContent: name }), el('small', { className: link.connected ? 'ok' : '', textContent: link.connected ? t.on : t.off }), el('small', { textContent: nl?.[1] ?? link.gives })),
      open ? null : el('div', { className: 'janus-eco-act' }, button(link.connected ? (link.several ? t.more : link.action ? t.again : t.change) : t.connect, name, () => { linking = link.id; notes.delete(link.id); paint(); }, link.connected ? {} : { className: 'go' })),
      open ? el('form', { className: 'janus-eco-form', autocomplete: 'off', onsubmit: (event) => { event.preventDefault(); void connect(link, event.currentTarget); } },
        el('p', { textContent: link.steps }), link.links ? el('div', { className: 'janus-eco-act' }, ...link.links.map((item) => el('a', { href: item.url, target: '_blank', rel: 'noopener', textContent: item.label }))) : link.where ? el('a', { href: link.where, target: '_blank', rel: 'noopener', textContent: t.where, 'aria-label': `${t.where}: ${name}` }) : null,
        ...fields.map((field) => el('label', {}, el('span', { textContent: nl?.[3]?.[field.name] ?? field.label }), el('input', { name: field.name, type: field.secret ? 'password' : 'text', required: !field.optional, autocomplete: 'off', spellcheck: false, autocapitalize: 'off' }))),
        el('div', { className: 'janus-eco-act' }, el('button', { type: 'submit', className: 'go', disabled: Boolean(busy), textContent: link.action ? nl?.[2] ?? link.action : t.connect }), button(t.cancel, name, () => { linking = ''; notes.delete(link.id); paint(); }))) : null,
      note(link.id));
  }
  function paint() {
    paintInline(); if (!dialog) return;
    // No se repinta mientras escribe: perdería lo que lleva escrito.
    const typing = body.contains(document.activeElement) && document.activeElement.matches('input') && document.activeElement.value;
    if (typing && !run) return;
    const t = tr(), scroll = body.scrollTop;
    for (const node of dialog.querySelectorAll('[role="tab"]')) { node.setAttribute('aria-selected', String(node.dataset.tab === tab)); node.textContent = node.dataset.tab === 'products' ? t.products : t.links; }
    const rows = !data ? [el('li', {}, el('p', { textContent: !sessionToken() ? t.signin : notes.get('all') ?? t.wait }))] : tab === 'products' ? data.products.map(productRow) : data.connections.map(linkRow);
    body.replaceChildren(el('ul', { className: 'janus-eco-list' }, ...rows), el('p', { className: 'janus-agenda-hint', textContent: tab === 'products' ? t.say : t.secret }));
    body.scrollTop = scroll;
  }
  /** Estado real junto al proyecto abierto en la Sala. */
  function paintInline() {
    for (const node of document.querySelectorAll('[data-eco-live]')) {
      const product = data?.products.find((item) => item.id === node.dataset.ecoLive), t = tr();
      const text = !sessionToken() ? t.signin : !product || product.up === null ? t.wait : product.up ? t.up : t.down;
      if (node.textContent !== text) node.textContent = text;
    }
  }
  function open(wanted = 'products') {
    // «voice», «meta»…: abre Conexiones con ese formulario ya desplegado.
    linking = wanted === 'products' || wanted === 'links' ? '' : wanted; tab = wanted === 'products' ? wanted : 'links'; if (dialog) { paint(); return; }
    const t = tr(), choose = (id) => el('button', { type: 'button', role: 'tab', 'data-tab': id, onclick: () => { tab = id; editing = ''; linking = ''; paint(); } });
    body = el('div', { className: 'janus-eco-body' });
    dialog = el('dialog', { className: 'janus-3d-dialog janus-eco-dialog', 'aria-label': t.title }, el('header', {}, el('h2', { textContent: t.title }), el('button', { type: 'button', textContent: t.close, onclick: () => dialog.close() })), el('div', { className: 'janus-eco-tabs', role: 'tablist' }, choose('products'), choose('links')), body);
    dialog.addEventListener('close', () => { dialog.remove(); dialog = null; body = null; editing = ''; linking = ''; if (!run) notes.clear(); });
    document.body.append(dialog); dialog.showModal(); paint(); void load(true).then(() => { body?.querySelector('form')?.scrollIntoView({ block: 'nearest' }); });
  }
  document.addEventListener('click', (event) => { const target = event.target.closest?.('[data-janus-ecosystem]'); if (target) { event.preventDefault(); event.stopPropagation(); open(target.dataset.janusEcosystem || 'products'); } }, true);
  document.addEventListener('janus:founder-session-changed', () => { data = null; if (!busy) notes.clear(); if (dialog || document.querySelector('[data-eco-live]')) void load(); });
  document.addEventListener('janus:language-changed', paint);
  let last = 0;
  const root = document.getElementById('app');
  if (root) new MutationObserver(() => { if (!document.querySelector('[data-eco-live]')) return; paintInline(); if (Date.now() - last > 60000) { last = Date.now(); void load(); } }).observe(root, { childList: true, subtree: true });
  return { open };
}
