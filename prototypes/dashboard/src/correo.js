'use strict';
/* ===== Correo: todos los buzones en una bandeja, la lista prioritaria y su seguimiento =====
 * Datos reales de GET /api/mail (sesión del Founder y JANUS encendido). Solo lectura: desde aquí no se envía ni se borra nada.
 * Nada se guarda en el navegador. Un correo se enseña siempre como texto: sin imágenes remotas ni rastreadores. */
Object.assign(RP_NL, {
  'Pegar la clave en Janus': 'Sleutel in Janus plakken', 'Crear la clave en Google': 'Sleutel maken bij Google', 'Crear la clave en Apple': 'Sleutel maken bij Apple', 'Entra con la cuenta que quieres conectar.': 'Log in met het account dat je wilt verbinden.', 'Escribe «Janus» y copia las 16 letras. Google pide tener la verificación en dos pasos.': 'Typ “Janus” en kopieer de 16 letters. Google vereist verificatie in twee stappen.', 'Pégalas en Janus. Repite con cada cuenta.': 'Plak ze in Janus. Herhaal dit voor elk account.', 'Entra con tu cuenta de Apple.': 'Log in met je Apple-account.', 'Inicio de sesión y seguridad → Contraseñas de apps → crea «Janus». Vale la misma del calendario.': 'Inloggen en beveiliging → App-specifieke wachtwoorden → maak “Janus”. Dat van de agenda werkt ook.', 'Pégala en Janus con tu correo de iCloud.': 'Plak het in Janus met je iCloud-adres.',
  'Traducir al español': 'Vertalen naar het Spaans', 'Ver original': 'Origineel tonen', 'Traduciendo…': 'Vertalen…', 'Traducción de Janus': 'Vertaling van Janus', 'Correo muy largo: falta el final. Míralo en el original.': 'Lange e-mail: het einde ontbreekt. Bekijk het origineel.', 'Por responder': 'Beantwoorden', 'Ampliar': 'Alles',
  'Sin Internet: esto es lo último que leí.': 'Geen internet: dit is wat ik het laatst las.',
  'Correo': 'E-mail', 'El correo es privado: entra con «Identificarme» para verlo.': 'Je e-mail is privé: log in om hem te zien.', 'Prioridad': 'Prioriteit', 'Bandeja': 'Inbox', 'Buzones': 'Mailboxen', 'Vigilar a': 'Volgen',
  'nuevo': 'nieuw', 'sin responder': 'onbeantwoord', 'atendido': 'afgehandeld', 'hace ': 'al ', 'Atendido': 'Afgehandeld', 'Sigue pendiente': 'Nog open', 'Nada pendiente.': 'Niets open.',
  'Añade a quién vigilar.': 'Voeg toe wie je wilt volgen.', 'Persona, empresa o tema': 'Persoon, bedrijf of onderwerp',
  'Todos': 'Alle', 'sin asunto': 'geen onderwerp', 'Ver más': 'Meer tonen', 'sin leer': 'ongelezen', 'Quitar': 'Verwijderen', '¿Quitar?': 'Verwijderen?', 'Conectar otro buzón': 'Nog een mailbox verbinden', 'Conectar mis buzones': 'Mijn mailboxen verbinden', 'por conectar': 'nog te verbinden', 'conectado': 'verbonden', 'revisar': 'controleren',
  'De: ': 'Van: ', 'Para: ': 'Aan: ', 'Cerrar': 'Sluiten', 'Hacer prioritario': 'Prioriteit geven', 'Abrir en mi correo': 'Openen in mijn mail', 'Archivos del correo': 'Bijlagen', 'Descargar': 'Downloaden', 'Guardar en Archivos': 'Bewaren in Bestanden', 'Guardado en Archivos: ': 'Bewaard in Bestanden: ', 'Este correo no trae texto.': 'Deze e-mail bevat geen tekst.', 'Abriendo…': 'Openen…',
  'Solo lectura: Janus no puede enviar ni borrar.': 'Alleen lezen: Janus kan niets versturen of verwijderen.', 'Cada buzón se conecta una sola vez y queda guardado con llave en tu tablet.': 'Elke mailbox verbind je één keer; de sleutel blijft beveiligd op je tablet.', 'Se marca solo cuando respondes, desde cualquier aparato. Si no, te lo recuerdo cada dos días.': 'Wordt vanzelf afgevinkt als je antwoordt, op welk apparaat ook. Anders herinner ik je om de twee dagen.', 'Ningún correo en los últimos 30 días.': 'Geen e-mail in de laatste 30 dagen.', 'No se pudo descargar.': 'Downloaden is niet gelukt.', 'Prioritario': 'Prioriteit', ' día': ' dag',
});
const MAIL = privateSection('/api/mail');
Object.assign(MAIL, { rule: { value: '' }, box: '', shown: 10, ask: '', open: null });
RP_FORMS.mail = () => MAIL.rule;
/** Baja un archivo privado con la sesión, sin dejar su dirección en ninguna parte. */
async function saveFile(path, name) {
  const res = await fetch(path, { headers: cuentasHeaders(), cache: 'no-store' }); if (!res.ok) throw new Error(rt('No se pudo descargar.'));
  const url = URL.createObjectURL(await res.blob()), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const kbText = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1).replace('.', ',') + ' MB');
const mailWhen = (at) => { const d = new Date(at), nl = ft('Hoy') === 'Vandaag' ? 'nl-NL' : 'es-ES'; return isNaN(d) ? '' : d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString(nl, { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString(nl, { day: 'numeric', month: 'short' }); };
const mailBox = (D, id) => { const a = D.accounts.find((x) => x.id === id); return a ? a.address : ''; };
const mailDays = (n) => rt('hace ') + n + rt(n === 1 ? ' día' : ' días');
function mailRow(D, m, follow) {
  const state = follow ? pill(esc(m.state === 'new' ? rt('nuevo') : m.state === 'done' ? '✔' : '⏳' + (m.days ? ' ' + m.days + ' d' : '')), m.state === 'done' ? 'g' : m.state === 'waiting' && m.days >= D.followUpDays ? 'r' : '') : m.priority ? pill('🎯') : '';
  return '<div class="rp-row' + (follow && m.state === 'done' ? ' off' : '') + '"><div class="rp-tx go' + (m.unread ? ' ml-new' : '') + '"' + act('mailOpen', m.id) + ' aria-label="' + esc(rt('Abrir') + ': ' + (m.subject || rt('sin asunto')) + ', ' + m.from.name) + '"><b>' + esc(m.from.name) + '</b><span>' + esc(m.subject || rt('sin asunto')) + (m.attachments ? ' 📎' : '') + '</span><small>' + esc([mailWhen(m.at), D.accounts.length > 1 ? mailBox(D, m.account) : ''].filter(Boolean).join(' · ')) + '</small></div>' + state +
    (follow ? '<div class="rp-act"><span class="btn"' + act('mailDone', m.key + '|' + (m.state === 'done' ? 0 : 1)) + ' aria-label="' + esc(rt(m.state === 'done' ? 'Sigue pendiente' : 'Atendido') + ': ' + (m.subject || m.from.name)) + '">' + (m.state === 'done' ? '↻' : '✔') + '</span></div>' : '') + '</div>';
}
function mailReader(D) {
  const O = MAIL.open; if (!O) return '';
  if (!O.id) return panel('rp-form', '✉', rt('Abriendo…'), '', '<div class="rdt">' + esc(rt('Cargando…')) + '</div>');
  const pri = D.priority.find((p) => p.key === O.key);
  const tr = O.show && O.tr;
  return panel('rp-form rp-wide ml-read', '✉', esc((tr && tr.subject) || O.subject || rt('sin asunto')), '', '<div class="rdb ml-top"><span class="btn"' + act('mailClose') + '>← ' + esc(rt('Correo')) + '</span>' + (O.text ? '<span class="btn go2"' + act('mailTr') + ' aria-pressed="' + !!tr + '">🌐 ' + esc(rt(O.busy ? 'Traduciendo…' : tr ? 'Ver original' : 'Traducir al español')) + '</span>' : '') + '</div>' + rpSay(MAIL) + '<div class="rdt"><b>' + esc(rt('De: ')) + '</b>' + esc(O.from.name === O.from.address ? O.from.address : O.from.name + ' · ' + O.from.address) + '<br><b>' + esc(rt('Para: ')) + '</b>' + esc(O.to) + '<br>' + esc(new Date(O.at).toLocaleString(ft('Hoy') === 'Vandaag' ? 'nl-NL' : 'es-ES', { dateStyle: 'medium', timeStyle: 'short' })) + '</div>' +
    (tr ? '<div class="sb mono">🌐 ' + esc(rt('Traducción de Janus')) + '</div>' : '') + '<div class="ml-body" tabindex="0">' + esc((tr ? tr.text : O.text) || rt('Este correo no trae texto.')) + '</div>' + (tr && tr.cut ? '<p class="rdt" role="status">' + esc(rt('Correo muy largo: falta el final. Míralo en el original.')) + '</p>' : '') +
    (O.files.length ? '<div class="sb mono">📎 ' + esc(rt('Archivos del correo')) + '</div>' + O.files.map((f, i) => '<div class="rp-row"><div class="rp-tx"><b>' + esc(f.name) + '</b><small>' + kbText(f.size) + '</small></div><div class="rp-act"><span class="btn"' + act('mailFile', i) + ' aria-label="' + esc(rt('Descargar') + ': ' + f.name) + '">⬇ ' + esc(rt('Descargar')) + '</span><span class="btn"' + act('mailKeep', i) + ' aria-label="' + esc(rt('Guardar en Archivos') + ': ' + f.name) + '">' + esc(rt('Guardar en Archivos')) + '</span></div></div>').join('') : '') +
    '<div class="rdb"><span class="btn"' + act('mailClose') + '>' + esc(rt('Cerrar')) + '</span>' + (pri ? '<span class="btn"' + act('mailDone', O.key + '|' + (pri.state === 'done' ? 0 : 1)) + '>' + esc(rt(pri.state === 'done' ? 'Sigue pendiente' : 'Atendido')) + '</span>' : O.from.address ? '<span class="btn"' + act('mailRule', O.from.address) + '>🎯 ' + esc(rt('Hacer prioritario')) + '</span>' : '') + (O.web ? rpLink(O.web, rt('Abrir en mi correo')) : '') + '</div>');
}
const mailConnect = (label, cls) => '<button type="button" class="btn ' + (cls || '') + '" data-janus-ecosystem="mail">🔌 ' + esc(rt(label)) + '</button>';
const mailPriority = (D) => panel('', '🎯', rt('Prioridad'), String(D.priority.filter((m) => m.state !== 'done').length), (D.priority.map((m) => mailRow(D, m, true)).join('') || '<div class="rdt">' + esc(rt(D.rules.length ? 'Nada pendiente.' : 'Añade a quién vigilar.')) + '</div>') +
  '<div class="sb mono">' + esc(rt('Vigilar a')) + '</div><div class="rp-act">' + D.rules.map((r) => '<span class="btn"' + act('mailUnrule', r.id) + ' aria-label="' + esc(rt('Quitar') + ': ' + r.value) + '">' + esc(r.kind === 'domain' ? '@' + r.value : r.value) + ' ✕</span>').join('') + '</div>' +
  '<div class="cuf ml-add">' + rpInput('mail', 'value', 'Persona, empresa o tema', MAIL.rule.value, 'type="text" maxlength="100" autocapitalize="off" spellcheck="false"') + '<span class="btn"' + act('mailRule') + '>＋ ' + esc(rt('Añadir')) + '</span></div>' + (D.priority.length ? '<div class="note mono">' + esc(rt('Se marca solo cuando respondes, desde cualquier aparato. Si no, te lo recuerdo cada dos días.')) + '</div>' : ''));
function mailBoxes(D) {
  return panel('', '📥', rt('Buzones'), String(D.accounts.length), D.accounts.map((a) => '<div class="rp-row"><div class="rp-tx"><b>' + esc(a.address) + '</b><small>' + esc(a.problem ? rt(a.problem) + (a.readAt ? ' (' + mailWhen(a.readAt) + ')' : '') : a.provider + ' · ' + a.unread + ' ' + rt('sin leer')) + '</small></div>' + pill(esc(rt(a.problem ? 'revisar' : 'conectado')), a.problem ? 'r' : 'g') + '<div class="rp-act"><span class="btn' + (MAIL.ask === a.id ? ' r' : '') + '"' + act('mailGone', a.id) + ' aria-label="' + esc(rt('Quitar') + ': ' + a.address) + '">' + esc(rt(MAIL.ask === a.id ? '¿Quitar?' : 'Quitar')) + '</span></div></div>').join('') +
    D.missing.map((a) => '<div class="rp-row"><div class="rp-tx"><b>' + esc(a.address) + '</b><small>' + esc(a.label) + '</small></div>' + pill(esc(rt('por conectar'))) + '</div>').join('') +
    '<div class="rdb">' + mailConnect(D.accounts.length ? 'Conectar otro buzón' : 'Conectar mis buzones', D.accounts.length ? '' : 'go2') + '</div><div class="note mono">🔒 ' + esc(rt('Solo lectura: Janus no puede enviar ni borrar.')) + (D.accounts.length ? '' : ' ' + esc(rt('Cada buzón se conecta una sola vez y queda guardado con llave en tu tablet.'))) + '</div>');
}
/** Sin buzones todavía: los pasos exactos de cada uno, con sus dos botones a la vista. */
function mailStart(D) {
  const one = (e, name, url, where, steps) => panel('ml-start', e, name, '', '<ol class="ml-steps">' + steps.map((t) => '<li>' + esc(rt(t)) + '</li>').join('') + '</ol><div class="rdb">' + rpLink(url, rt(where), name) + mailConnect('Pegar la clave en Janus', 'go2') + '</div><div class="note mono">🔒 ' + esc(rt('Solo lectura: Janus no puede enviar ni borrar.')) + '</div>');
  return one('✉', 'Gmail', 'https://myaccount.google.com/apppasswords', 'Crear la clave en Google', ['Entra con la cuenta que quieres conectar.', 'Escribe «Janus» y copia las 16 letras. Google pide tener la verificación en dos pasos.', 'Pégalas en Janus. Repite con cada cuenta.']) +
    one('📱', 'iCloud', 'https://account.apple.com/account/manage', 'Crear la clave en Apple', ['Entra con tu cuenta de Apple.', 'Inicio de sesión y seguridad → Contraseñas de apps → crea «Janus». Vale la misma del calendario.', 'Pégala en Janus con tu correo de iCloud.']);
}
function vCorreo(M, X, sub) {
  void MAIL.load(false);
  const D = MAIL.data; if (!D) { MAIL.open = null; return rpEmpty('correo', sub, M, '✉', rt('Correo'), MAIL, 'El correo es privado: entra con «Identificarme» para verlo.'); }
  if (!D.accounts.length) return frame('correo', sub, M, mailStart(D) + (D.missing.length ? mailBoxes(D) : '') + rpSay(MAIL));
  const list = D.inbox.filter((m) => !MAIL.box || m.account === MAIL.box), chips = D.accounts.length > 1 ? '<div class="rp-act ml-chips">' + [{ id: '', address: rt('Todos') }].concat(D.accounts).map((a) => '<span class="btn' + (MAIL.box === a.id ? ' on' : '') + '"' + act('mailBox', a.id) + ' aria-pressed="' + (MAIL.box === a.id) + '">' + esc(a.address) + '</span>').join('') + '</div>' : '';
  const inbox = panel('', '✉', rt('Bandeja'), D.accounts.reduce((n, a) => n + (!MAIL.box || a.id === MAIL.box ? a.unread : 0), 0) + ' ' + rt('sin leer'), chips + (list.slice(0, MAIL.shown).map((m) => mailRow(D, m, false)).join('') || '<div class="rdt">' + esc(rt('Ningún correo en los últimos 30 días.')) + '</div>') +
    '<div class="rdb">' + (list.length > MAIL.shown ? '<span class="btn"' + act('mailMore') + '>' + esc(rt('Ver más')) + '</span>' : '') + '<span class="btn"' + act('mailRefresh') + '>↻ ' + esc(rt('Actualizar')) + '</span></div>' + rpSay(MAIL));
  if (MAIL.open) return frame('correo', sub, M, mailReader(D)); // un correo abierto ocupa su propia pantalla
  if (PANT.una()) return frame('correo', sub, M, inbox + mailBoxes(D)); // en el teléfono, solo el correo: lo prioritario tiene su pestaña
  return frame('correo', sub, M, '<div class="col3">' + mailPriority(D) + mailBoxes(D) + '</div>' + inbox);
}
VIEWS.correo = vCorreo;
/* Un buzón recién conectado en «Conexiones» aparece sin recargar. */
document.addEventListener('janus:connected', (ev) => { if (ev.detail === 'mail') void MAIL.load(true); });
const mailPath = (i) => '/api/mail/file?id=' + encodeURIComponent(MAIL.open.id) + '&n=' + i;
const CORREO_ACTS = {
  mailRefresh: () => MAIL.load('live'),
  mailMore: () => { MAIL.shown += 20; },
  mailBox: (id) => { MAIL.box = id || ''; MAIL.shown = 10; },
  mailOpen: async (id) => { MAIL.err = MAIL.msg = ''; MAIL.open = {}; rerender(); const out = await MAIL.send('/open', { id }); MAIL.open = out ? out.message : null; rerender(); const top = document.querySelector('#view .ml-read'); if (top) top.scrollIntoView({ block: 'start' }); },
  mailTr: async () => {
    const O = MAIL.open; if (!O || !O.id || O.busy) return; if (O.tr) { O.show = !O.show; rerender(); return; }
    O.busy = true; rerender(); const out = await MAIL.send('/translate', { id: O.id }); O.busy = false; if (out && out.translation) { O.tr = out.translation; O.show = true; } rerender();
  },
  mailClose: () => { MAIL.open = null; MAIL.err = MAIL.msg = ''; },
  mailDone: (arg) => { const [key, done] = arg.split('|'); return MAIL.send('/done', { key, done: done === '1' }); },
  mailRule: async (value) => { if (await MAIL.send('/rules', { value: value || MAIL.rule.value })) { if (!value) MAIL.rule.value = ''; MAIL.msg = rt('Guardado.'); rerender(); } },
  mailUnrule: (id) => MAIL.send('/rules', { remove: id }),
  mailGone: (id) => { if (MAIL.ask !== id) { MAIL.ask = id; return undefined; } MAIL.ask = ''; if (MAIL.box === id) MAIL.box = ''; return MAIL.send('/disconnect', { id }); },
  mailFile: async (i) => { try { await saveFile(mailPath(i), MAIL.open.files[i].name); } catch (e) { MAIL.err = e.message; } rerender(); },
  mailKeep: async (i) => { const out = await MAIL.send('/keep', { id: MAIL.open.id, n: Number(i) }); if (out) { MAIL.msg = rt('Guardado en Archivos: ') + out.kept; void ARCHIVOS.load(true); rerender(); } },
};
