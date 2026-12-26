'use strict';
/* ===== Redes sociales: las cuentas en orden cronológico, las cerradas aparte, y publicar con confirmación =====
 * Datos reales de GET /api/social (sesión del Founder y JANUS encendido). Nada se guarda en el navegador.
 * Lo compartido con «Pagos» (idioma, sesión, lectura y envío) vive aquí para no repetirlo. */
const RP_NL = {
  'Tus cuentas': 'Je accounts', 'Cuentas cerradas': 'Gesloten accounts', 'Publicar': 'Publiceren', 'Últimas publicaciones': 'Laatste berichten', 'Meta Business Suite': 'Meta Business Suite',
  'Las redes son privadas: entra con «Identificarme» para verlas.': 'Je sociale media zijn privé: log in om ze te zien.', 'Los pagos son privados: entra con «Identificarme» para verlos.': 'Je betalingen zijn privé: log in om ze te zien.',
  'Identificarme': 'Inloggen', 'Cargando…': 'Laden…', 'Abrir': 'Openen', 'Editar': 'Wijzigen', 'abierta': 'open', 'cerrada': 'gesloten', 'por confirmar': 'te bevestigen', 'conectada': 'verbonden',
  'Sigue abierta': 'Nog open', 'Está cerrada': 'Is gesloten', 'Añadir cuenta': 'Account toevoegen', 'Editar cuenta': 'Account wijzigen', 'Guardar': 'Opslaan', 'Cancelar': 'Annuleren',
  'Enlace': 'Link', 'Nombre': 'Naam', 'Marca': 'Merk', 'Estado': 'Status', 'Abierta desde (si lo sabes)': 'Open sinds (als je het weet)', 'Cerrada el (si lo sabes)': 'Gesloten op (als je het weet)',
  'Sin marca': 'Geen merk', 'seguidores': 'volgers', 'desde el ': 'sinds ', 'cerrada el ': 'gesloten op ', 'guardada el ': 'opgeslagen op ', 'Guardado.': 'Opgeslagen.',
  'Dime cuáles se cerraron: toca «Está cerrada» y pasan aparte. No se borra nada.': 'Zeg welke gesloten zijn: tik op “Is gesloten” en ze komen apart. Er wordt niets verwijderd.',
  'Conecta tus páginas una vez y desde aquí verás seguidores, comentarios y podrás publicar.': 'Verbind je pagina’s één keer: dan zie je hier volgers en reacties en kun je publiceren.', 'Conectar': 'Verbinden',
  '¿Dónde?': 'Waar?', 'Texto': 'Tekst', 'Enlace (opcional)': 'Link (optioneel)', 'Foto: dirección pública de un JPG (Instagram la necesita)': 'Foto: openbaar JPG-adres (nodig voor Instagram)', 'Revisar antes de publicar': 'Controleren voor publicatie',
  'Se publicará en': 'Wordt gepubliceerd op', 'Publicar ahora': 'Nu publiceren', 'No publicar': 'Niet publiceren', 'Nada sale hasta que toques «Publicar ahora».': 'Er gaat niets online tot je op “Nu publiceren” tikt.',
  'Sin publicaciones que mostrar.': 'Geen berichten om te tonen.', 'sin texto': 'zonder tekst', 'Actualizar': 'Vernieuwen', 'Publicado desde Janus': 'Gepubliceerd via Janus',
  'La herramienta oficial de Facebook e Instagram: bandeja de mensajes, calendario de publicaciones, estadísticas y anuncios.': 'De officiële tool van Facebook en Instagram: berichten, publicatiekalender, statistieken en advertenties.', 'Abrir Meta Business Suite': 'Meta Business Suite openen',
  'Próximos pagos': 'Komende betalingen', 'Consumo': 'Verbruik', 'Editar pago': 'Betaling wijzigen', 'Añadir pago': 'Betaling toevoegen', 'Al mes': 'Per maand', 'Falta la fecha': 'Datum ontbreekt', 'sin fecha': 'geen datum',
  'hoy': 'vandaag', 'mañana': 'morgen', 'atrasado': 'te laat', 'en ': 'over ', ' días': ' dagen', 'Importe': 'Bedrag', 'Moneda': 'Valuta', 'Próximo pago': 'Volgende betaling', 'Se paga': 'Betaling', 'cada mes': 'elke maand', 'cada año': 'elk jaar',
  'Se cobra solo': 'Automatische incasso', 'Lo sigo pagando': 'Ik betaal dit nog', 'Ya está pagado': 'Al betaald', 'Página de pago': 'Betaalpagina', 'Ver consumo': 'Verbruik bekijken', 'incluido en ': 'inbegrepen bij ', 'importe sin apuntar': 'bedrag onbekend', 'ya no lo pago': 'betaal ik niet meer',
  'Janus te avisa dos días antes y un día antes, a las 9:00.': 'Janus waarschuwt je twee dagen en één dag van tevoren, om 9:00.', 'Toca un pago para poner la fecha o el importe.': 'Tik op een betaling om datum of bedrag in te vullen.',
  'Consumo usado': 'Verbruikt', 'De un total de': 'Van een totaal van', 'Unidad': 'Eenheid', 'leído ahora': 'live gelezen', 'apuntado el ': 'genoteerd op ', 'Aquí el consumo no se puede leer solo: míralo en su página o apúntalo.': 'Dit verbruik kan niet automatisch gelezen worden: bekijk het op hun pagina of noteer het.',
  'cada suscripción': 'elk abonnement', 'por mes': 'per maand', 'Redes': 'Sociale media', 'Pagos': 'Betalingen', 'Añadir': 'Toevoegen', 'No se pudo leer ahora.': 'Kan nu niet lezen.', 'No se pudo guardar.': 'Opslaan is niet gelukt.', 'euros': 'euro', 'dólares': 'dollar', 'Me gusta': 'Vind-ik-leuks', 'comentarios': 'reacties',
};
const rt = (value) => (ft('Hoy') === 'Vandaag' && Object.prototype.hasOwnProperty.call(RP_NL, value) ? RP_NL[value] : value);
const rpDay = (day) => { const d = new Date(String(day).slice(0, 10) + 'T12:00:00Z'); return isNaN(d) ? '' : d.toLocaleDateString(ft('Hoy') === 'Vandaag' ? 'nl-NL' : 'es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); };
/** Lector y escritor de una sección privada: una sesión nueva empieza de cero. */
function privateSection(path) {
  const S = { data: null, err: '', msg: '', at: 0, busy: false, session: '', form: null };
  const session = () => (cuentasCore() ? sessionStorage.getItem('janus.founder.session') || '' : '');
  S.load = async (force) => {
    const now = session(); if (now !== S.session) Object.assign(S, { session: now, data: null, err: '', msg: '', at: 0, busy: false, form: null });
    if (!now || S.busy || (!force && Date.now() - S.at < 60000)) return;
    S.busy = true;
    try { const res = await fetch(path + (force === 'live' ? '?refresh=1' : ''), { headers: cuentasHeaders(), cache: 'no-store' }); if (!res.ok) throw new Error(res.status === 422 ? (await res.json().catch(() => ({}))).error || '' : ''); const out = await res.json(); if (now !== session()) return; S.data = out; S.err = ''; }
    catch (e) { if (now !== session()) return; S.err = (!(e instanceof TypeError) && !(e instanceof SyntaxError) && e.message) || rt('No se pudo leer ahora.'); }
    S.busy = false; S.at = Date.now(); rerender();
  };
  S.send = async (action, body) => {
    S.err = ''; S.msg = '';
    try {
      const res = await fetch(path + action, { method: 'POST', headers: cuentasHeaders(), body: JSON.stringify(body), cache: 'no-store' }), out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(res.status === 422 && out.error ? out.error : rt('No se pudo guardar.'));
      S.data = out; S.at = Date.now(); rerender(); return out;
    } catch (e) { S.err = e.message; rerender(); return null; }
  };
  return S;
}
const REDES = privateSection('/api/social');
/* Lo escrito vive aquí: un repintado no lo borra. data-rf="sección.campo". */
const RP_FORMS = { redes: () => REDES.form, post: () => REDES.post, pagos: () => PAGOS.form };
['input', 'change'].forEach((type) => document.addEventListener(type, (ev) => {
  const key = ev.target && ev.target.getAttribute && ev.target.getAttribute('data-rf'); if (!key) return;
  const [name, field] = key.split('.'), form = RP_FORMS[name] && RP_FORMS[name](); if (!form) return;
  form[field] = ev.target.type === 'checkbox' ? ev.target.checked : ev.target.value; if (type === 'change' && ev.target.matches('select')) rerender();
}));
const rpInput = (form, key, label, value, extra) => '<label>' + esc(rt(label)) + '<input class="csin" data-rf="' + form + '.' + key + '" value="' + esc(value == null ? '' : value) + '" ' + (extra || 'type="text" maxlength="80"') + '></label>';
const rpSelect = (form, key, label, value, options) => '<label>' + esc(rt(label)) + '<select class="csin" data-rf="' + form + '.' + key + '">' + options.map((o) => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(value) ? ' selected' : '') + '>' + esc(rt(o[1])) + '</option>').join('') + '</select></label>';
const rpCheck = (form, key, label, value) => '<label class="cuc"><input type="checkbox" data-rf="' + form + '.' + key + '"' + (value ? ' checked' : '') + '> ' + esc(rt(label)) + '</label>';
const rpSay = (S) => (S.err ? '<div class="note mono rdw" role="alert">⚠ ' + esc(S.err) + '</div>' : '') + (S.msg ? '<div class="note mono okc" role="status">' + esc(S.msg) + '</div>' : '');
const rpLink = (href, label, name) => '<a class="btn" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer"' + (name ? ' aria-label="' + esc(label + ': ' + name) + '"' : '') + '>' + esc(label) + '</a>';
const rpEmpty = (id, sub, M, icon, title, S, signin) => frame(id, sub, M, '<section class="cd rp-one"><span class="bb">' + icon + '</span><b class="serif">' + esc(title) + '</b><p>' + esc(cuentasCore() ? S.err || rt('Cargando…') : rt(signin)) + '</p>' + (cuentasCore() || !onCore() ? '' : '<button type="button" class="b3d jh-cta" data-founder-inline>' + rt('Identificarme') + '</button>') + '</section>');

REDES.post = { text: '', link: '', image: '', to: {} };
const RED_ICON = { facebook: '👥', instagram: '📷', threads: '💬', tiktok: '🎵', youtube: '🎬', linkedin: '💼', x: '✖', other: '🌐' };
const RED_NAME = { facebook: 'Facebook', instagram: 'Instagram', threads: 'Threads', tiktok: 'TikTok', youtube: 'YouTube', linkedin: 'LinkedIn', x: 'X', other: 'Web' };
const redIcon = (p) => '<span class="bb s">' + (RED_ICON[p] || '🌐') + '</span>';
function redRow(a) {
  const when = a.state === 'closed' && a.closed ? rt('cerrada el ') + rpDay(a.closed) : a.opened ? rt('desde el ') + rpDay(a.opened) : a.saved ? rt('guardada el ') + rpDay(a.saved) : '';
  const fixed = a.live && /^(facebook|instagram|threads):/.test(a.id);
  return '<div class="rp-row' + (a.state === 'closed' ? ' off' : '') + '">' + redIcon(a.platform) + '<div class="rp-tx"><b>' + esc(a.name) + '</b><small>' + esc([RED_NAME[a.platform], a.brand, when].filter(Boolean).join(' · ')) + '</small></div>' +
    (a.followers != null ? '<b class="mono rp-n">' + a.followers.toLocaleString('es-ES') + ' <small>' + esc(rt('seguidores')) + '</small></b>' : '') +
    pill(esc(rt(a.live ? 'conectada' : a.state === 'closed' ? 'cerrada' : a.state === 'current' ? 'abierta' : 'por confirmar')), a.state === 'closed' ? 'r' : a.state === 'current' ? 'g' : '') +
    '<div class="rp-act">' + (a.state === 'closed' ? '' : rpLink(a.url, rt('Abrir'), a.name)) +
    (a.state === 'unconfirmed' ? '<span class="btn"' + act('redState', a.id + '|current') + '>' + esc(rt('Sigue abierta')) + '</span><span class="btn r"' + act('redState', a.id + '|closed') + '>' + esc(rt('Está cerrada')) + '</span>' : '') +
    (fixed ? '' : '<span class="btn"' + act('redEdit', a.id) + ' aria-label="' + esc(rt('Editar') + ': ' + a.name) + '">' + esc(rt('Editar')) + '</span>') + '</div></div>';
}
function redForm(D) {
  const F = REDES.form;
  return panel('rp-form', '✍', rt(F.id ? 'Editar cuenta' : 'Añadir cuenta'), '', '<div class="cuf">' + rpInput('redes', 'url', 'Enlace', F.url, 'type="url" inputmode="url" maxlength="500" placeholder="https://www.instagram.com/…"') + rpInput('redes', 'name', 'Nombre', F.name) +
    rpInput('redes', 'brand', 'Marca', F.brand, 'type="text" maxlength="60" list="redBrands"') + '<datalist id="redBrands">' + D.brands.map((b) => '<option value="' + esc(b) + '">').join('') + '</datalist>' +
    rpSelect('redes', 'state', 'Estado', F.state, [['current', 'abierta'], ['closed', 'cerrada'], ['unconfirmed', 'por confirmar']]) + rpInput('redes', 'opened', 'Abierta desde (si lo sabes)', F.opened, 'type="date"') + (F.state === 'closed' ? rpInput('redes', 'closed', 'Cerrada el (si lo sabes)', F.closed, 'type="date"') : '') +
    '</div><div class="rdb"><span class="btn"' + act('redSave') + '>' + esc(rt('Guardar')) + '</span><span class="btn"' + act('redCancel') + '>' + esc(rt('Cancelar')) + '</span></div>');
}
function redPost(D) {
  const P = REDES.post, T = D.draft;
  if (!D.channels.length) return panel('', '🚀', rt('Publicar'), '', '<div class="rdt">' + esc(rt('Conecta tus páginas una vez y desde aquí verás seguidores, comentarios y podrás publicar.')) + '</div><div class="rdb"><button type="button" class="btn" data-janus-ecosystem="meta">🔌 ' + esc(rt('Conectar')) + '</button></div>');
  if (T) return panel('', '🚀', rt('Publicar'), '', '<div class="sb mono">' + esc(rt('Se publicará en')) + '</div><div class="rdt"><b>' + esc(T.names.join(' · ')) + '</b></div><blockquote class="rp-post">' + esc(T.text).replace(/\n/g, '<br>') + (T.link ? '<br><span class="mono">' + esc(T.link) + '</span>' : '') + (T.image ? '<br><span class="mono">🖼 ' + esc(T.image) + '</span>' : '') + '</blockquote><div class="rdb"><span class="btn go2"' + act('redPublish', T.id) + '>' + esc(rt('Publicar ahora')) + '</span><span class="btn r"' + act('redDiscard') + '>' + esc(rt('No publicar')) + '</span></div><div class="note mono">' + esc(rt('Nada sale hasta que toques «Publicar ahora».')) + '</div>');
  return panel('', '🚀', rt('Publicar'), '', '<div class="cuf"><fieldset class="rp-to"><legend>' + esc(rt('¿Dónde?')) + '</legend>' + D.channels.map((c) => '<span class="btn' + (P.to[c.id] ? ' on' : '') + '"' + act('redTo', c.id) + ' aria-pressed="' + !!P.to[c.id] + '">' + (RED_ICON[c.platform] || '') + ' ' + esc(c.name) + '</span>').join('') + '</fieldset>' +
    '<label>' + esc(rt('Texto')) + '<textarea class="csin" rows="4" maxlength="5000" data-rf="post.text">' + esc(P.text) + '</textarea></label>' + rpInput('post', 'link', 'Enlace (opcional)', P.link, 'type="url" maxlength="2000"') + rpInput('post', 'image', 'Foto: dirección pública de un JPG (Instagram la necesita)', P.image, 'type="url" maxlength="2000"') +
    '</div><div class="rdb"><span class="btn"' + act('redDraft') + '>' + esc(rt('Revisar antes de publicar')) + '</span></div>');
}
function vRedes(M, X, sub) {
  void REDES.load(false);
  const D = REDES.data; if (!D) return rpEmpty('redes', sub, M, '👥', rt('Redes'), REDES, 'Las redes son privadas: entra con «Identificarme» para verlas.');
  const unsure = D.open.some((a) => a.state === 'unconfirmed');
  const mine = panel(D.open.length > 3 ? 'rp-wide' : '', '👥', rt('Tus cuentas'), String(D.open.length), '<div class="rp-list">' + D.open.map(redRow).join('') + '</div>' + (unsure ? '<div class="note mono">' + esc(rt('Dime cuáles se cerraron: toca «Está cerrada» y pasan aparte. No se borra nada.')) + '</div>' : '') +
    '<div class="rdb"><span class="btn"' + act('redNew') + '>＋ ' + esc(rt('Añadir cuenta')) + '</span><span class="btn"' + act('redRefresh') + '>↻ ' + esc(rt('Actualizar')) + '</span></div>' + D.problems.map((p) => '<div class="note mono rdw">⚠ ' + esc(p) + '</div>').join('') + (REDES.form ? '' : rpSay(REDES)));
  const closed = D.closed.length ? panel('', '🔒', rt('Cuentas cerradas'), String(D.closed.length), D.closed.map(redRow).join('')) : '';
  const posts = D.channels.flatMap((c) => c.posts.map((p) => Object.assign({ c }, p))).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 10);
  const last = D.channels.length ? panel('', '🗓', rt('Últimas publicaciones'), '', posts.map((p) => '<div class="rp-row">' + redIcon(p.c.platform) + '<div class="rp-tx"><b>' + esc((p.text || rt('sin texto')).slice(0, 140)) + '</b><small>' + esc([p.c.name, p.at ? rpDay(p.at) : '', p.likes != null ? p.likes + ' ' + rt('Me gusta') : '', p.comments != null ? p.comments + ' ' + rt('comentarios') : ''].filter(Boolean).join(' · ')) + '</small></div>' + (p.url ? '<div class="rp-act">' + rpLink(p.url, rt('Abrir')) + '</div>' : '') + '</div>').join('') || '<div class="rdt">' + esc(rt('Sin publicaciones que mostrar.')) + '</div>') : '';
  const suite = panel('', '📊', 'Meta Business Suite', '', '<div class="rdt">' + esc(rt('La herramienta oficial de Facebook e Instagram: bandeja de mensajes, calendario de publicaciones, estadísticas y anuncios.')) + '</div><div class="rdb">' + rpLink(D.suiteUrl, rt('Abrir Meta Business Suite')) + '</div>' +
    (D.published.length ? '<div class="sb mono">' + esc(rt('Publicado desde Janus')) + '</div>' + D.published.slice(0, 4).map((p) => '<div class="rdt">' + esc(rpDay(p.at) + ' · ' + p.channel + ': ' + p.text.slice(0, 80)) + '</div>').join('') : ''));
  return frame('redes', sub, M, (REDES.form ? redForm(D).replace('</section>', rpSay(REDES) + '</section>') : '') + mine + redPost(D) + closed + last + suite);
}
VIEWS.redes = vRedes;
/* Al lado de Correo, como pidió el Founder. */
TABS.splice(TABS.findIndex((t) => t[0] === 'correo') + 1, 0, ['redes', '👥', 'Redes']);
const redFind = (id) => { const D = REDES.data; return D ? D.open.concat(D.closed).find((a) => a.id === id) : null; };
const REDES_ACTS = {
  redRefresh: () => REDES.load('live'),
  redNew: () => { REDES.err = REDES.msg = ''; REDES.form = { id: '', url: '', name: '', brand: '', state: 'current', opened: '', closed: '' }; },
  redEdit: (id) => { const a = redFind(id); if (!a) return; REDES.err = REDES.msg = ''; REDES.form = { id: a.id, url: a.url, name: a.name, brand: a.brand, state: a.state, opened: a.opened || '', closed: a.closed || '' }; },
  redCancel: () => { REDES.form = null; REDES.err = ''; },
  redState: (arg) => { const [id, state] = arg.split('|'); return REDES.send('/accounts', { id, state }); },
  redSave: async () => { const F = Object.assign({}, REDES.form); if (!F.id) delete F.id; if (F.state !== 'closed') delete F.closed; if (await REDES.send('/accounts', F)) { REDES.form = null; REDES.msg = rt('Guardado.'); rerender(); } },
  redTo: (id) => { REDES.post.to[id] = !REDES.post.to[id]; },
  redDraft: () => { const P = REDES.post; return REDES.send('/draft', { targets: Object.keys(P.to).filter((id) => P.to[id]), text: P.text, link: P.link, image: P.image }); },
  redDiscard: () => REDES.send('/discard', {}),
  redPublish: async (id) => { if (REDES.sending) return; REDES.sending = true; const out = await REDES.send('/publish', { id, confirm: true }); REDES.sending = false; if (out) { REDES.msg = out.message; if (out.results.every((r) => r.ok)) REDES.post = { text: '', link: '', image: '', to: {} }; rerender(); } },
};
