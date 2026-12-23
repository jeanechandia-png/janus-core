'use strict';
/* ===== Archivos: subir, descargar y leer los del Founder =====
 * El mismo almacén que usa el botón «+» del chat (/api/attachments): aquí se ven, se suben, se bajan y se leen.
 * Leer lo hace JANUS CORE; el navegador solo prepara una copia ligera de las fotos grandes o de iPhone. */
Object.assign(RP_NL, {
  'Archivos': 'Bestanden', 'Los archivos son privados: entra con «Identificarme» para verlos.': 'Je bestanden zijn privé: log in om ze te zien.', 'Subir archivos': 'Bestanden uploaden', 'Subiendo…': 'Uploaden…', 'Tus archivos': 'Je bestanden', 'Todavía no hay archivos. Sube el primero o guarda uno desde un correo.': 'Nog geen bestanden. Upload de eerste of bewaar er een uit een e-mail.',
  'Fotos, PDF, Word, Excel, PowerPoint y texto, hasta ': 'Foto’s, pdf, Word, Excel, PowerPoint en tekst, tot ', ' cada uno. Lo que envías con «+» en el chat también queda aquí.': ' per stuk. Wat je met “+” in de chat stuurt, komt hier ook.', 'usados de': 'gebruikt van', 'Subido: ': 'Geüpload: ', 'No se pudo subir.': 'Uploaden is niet gelukt.', 'Buscar por nombre': 'Zoeken op naam', 'Nada con ese nombre.': 'Niets met die naam.', 'foto': 'foto', 'documento': 'document',
  'Leer': 'Lezen', 'Leyendo…': 'Lezen…', 'Pregunta sobre este archivo': 'Vraag over dit bestand', 'Preguntar': 'Vragen', 'No se pudo leer.': 'Lezen is niet gelukt.', 'Este navegador no puede abrir esa foto de iPhone. Envíala como JPG o haz una captura de pantalla.': 'Deze browser kan die iPhone-foto niet openen. Stuur hem als JPG of maak een schermafbeelding.',
});
const ARCHIVOS = privateSection('/api/attachments');
Object.assign(ARCHIVOS, { find: { q: '' }, shown: 40, up: '', read: null });
RP_FORMS.arc = () => ARCHIVOS.find;
RP_FORMS.arcread = () => ARCHIVOS.read || {};
const arcApi = async (id, way, init) => { const res = await fetch('/api/attachments/' + encodeURIComponent(id) + way, Object.assign({}, init, { headers: Object.assign({}, cuentasHeaders(), init.headers) })), out = await res.json().catch(() => ({})); if (!res.ok) throw new Error(out.error || rt('No se pudo leer.')); return out; };
/** Copia JPEG de hasta 2000 px para que Janus pueda mirarla. El original se queda como está. */
async function arcView(id) {
  const res = await fetch('/api/attachments/' + encodeURIComponent(id), { headers: cuentasHeaders(), cache: 'no-store' }); if (!res.ok) throw new Error(rt('No se pudo leer.'));
  const bmp = await createImageBitmap(await res.blob()).catch(() => { throw new Error(rt('Este navegador no puede abrir esa foto de iPhone. Envíala como JPG o haz una captura de pantalla.')); });
  const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k)); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  const body = await new Promise((done) => c.toBlob(done, 'image/jpeg', 0.85)); if (!body) throw new Error(rt('No se pudo leer.'));
  await arcApi(id, '/view', { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body });
}
async function arcAsk(R) {
  const question = R.ask.trim(); R.busy = true; R.err = ''; rerender();
  try {
    const read = () => arcApi(R.id, '/read', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question }) });
    let out = await read(); if (out.needsView.length) { await arcView(R.id); out = await read(); }
    R.text = out.text; R.ask = '';
  } catch (e) { R.err = e.message; }
  R.busy = false; if (ARCHIVOS.read === R) rerender();
}
const arcReadBox = (R) => '<div class="rdt" data-arc-read style="white-space:pre-wrap" aria-live="polite">' + esc(R.busy ? rt('Leyendo…') : R.text) + '</div>' + (R.err ? '<div class="rdt" role="alert">' + esc(R.err) + '</div>' : '') +
  '<div class="cuf">' + rpInput('arcread', 'ask', 'Pregunta sobre este archivo', R.ask, 'maxlength="500"') + '</div><div class="rdb"><span class="btn go2"' + act('arcAsk') + '>' + esc(rt('Preguntar')) + '</span><span class="btn"' + act('arcClose') + '>' + esc(rt('Cerrar')) + '</span></div>';
/* El selector vive fuera del escenario: un repintado no lo quita mientras se elige el archivo. */
const arcPick = document.createElement('input'); arcPick.type = 'file'; arcPick.multiple = true; arcPick.hidden = true; arcPick.setAttribute('data-arc-pick', ''); arcPick.setAttribute('aria-hidden', 'true'); document.body.appendChild(arcPick);
arcPick.addEventListener('change', async () => {
  const files = [...arcPick.files], done = [], wrong = []; arcPick.value = ''; if (!files.length || ARCHIVOS.up) return; ARCHIVOS.err = ARCHIVOS.msg = '';
  for (const file of files) {
    ARCHIVOS.up = file.name; rerender();
    try {
      const res = await fetch('/api/attachments', { method: 'POST', headers: Object.assign({}, cuentasHeaders(), { 'content-type': file.type || 'application/octet-stream', 'x-attachment-profile': 'founder-admin', 'x-attachment-source': 'device-file', 'x-attachment-name': encodeURIComponent(file.name) }), body: file }), out = await res.json().catch(() => ({}));
      if (res.ok) done.push(file.name); else wrong.push(out.error || rt('No se pudo subir.'));
    } catch (e) { wrong.push(rt('No se pudo subir.')); }
  }
  ARCHIVOS.up = ''; await ARCHIVOS.load(true); ARCHIVOS.msg = done.length ? rt('Subido: ') + done.join(', ') : ''; ARCHIVOS.err = wrong.join(' '); rerender();
});
function vArchivos(M, X, sub) {
  void ARCHIVOS.load(false);
  const D = ARCHIVOS.data; if (!D) return rpEmpty('archivos', sub, M, '📁', rt('Archivos'), ARCHIVOS, 'Los archivos son privados: entra con «Identificarme» para verlos.');
  const q = ARCHIVOS.find.q.trim().toLowerCase(), list = D.items.filter((f) => f.name.toLowerCase().includes(q));
  const up = panel('', '📥', rt('Subir archivos'), '', '<div class="rdt">' + esc(rt('Fotos, PDF, Word, Excel, PowerPoint y texto, hasta ') + kbText(D.maxFileBytes) + rt(' cada uno. Lo que envías con «+» en el chat también queda aquí.')) + '</div><div class="rdb"><span class="btn go2"' + act('arcUp') + '>＋ ' + esc(ARCHIVOS.up ? rt('Subiendo…') + ' ' + ARCHIVOS.up : rt('Subir archivos')) + '</span></div>' + rpSay(ARCHIVOS) + '<div class="note mono">' + esc(kbText(D.usedBytes) + ' ' + rt('usados de') + ' ' + kbText(D.maxBytes)) + '</div>');
  const all = panel('', '📁', rt('Tus archivos'), String(D.items.length), (D.items.length > 8 ? '<div class="cuf">' + rpInput('arc', 'q', 'Buscar por nombre', ARCHIVOS.find.q, 'type="search" maxlength="80"') + '</div>' : '') +
    (list.slice(0, ARCHIVOS.shown).map((f) => '<div class="rp-row"><span class="bb s">' + (f.type.startsWith('image/') ? '🖼' : '📄') + '</span><div class="rp-tx"><b>' + esc(f.name) + '</b><small>' + esc([rt(f.type.startsWith('image/') ? 'foto' : 'documento'), kbText(f.size), rpDay(f.createdAt)].join(' · ')) + '</small></div><div class="rp-act"><span class="btn"' + act('arcRead', f.id) + ' aria-label="' + esc(rt('Leer') + ': ' + f.name) + '">📖 ' + esc(rt('Leer')) + '</span><span class="btn"' + act('arcGet', f.id) + ' aria-label="' + esc(rt('Descargar') + ': ' + f.name) + '">⬇ ' + esc(rt('Descargar')) + '</span></div></div>' + (ARCHIVOS.read && ARCHIVOS.read.id === f.id ? arcReadBox(ARCHIVOS.read) : '')).join('') ||
      '<div class="rdt">' + esc(rt(D.items.length ? 'Nada con ese nombre.' : 'Todavía no hay archivos. Sube el primero o guarda uno desde un correo.')) + '</div>') + (list.length > ARCHIVOS.shown ? '<div class="rdb"><span class="btn"' + act('arcMore') + '>' + esc(rt('Ver más')) + '</span></div>' : ''));
  return frame('archivos', sub, M, up + all);
}
VIEWS.archivos = vArchivos;
TABS.splice(TABS.findIndex((t) => t[0] === 'redes') + 1, 0, ['archivos', '📁', 'Archivos']);
document.addEventListener('change', (ev) => { if (ev.target && ev.target.matches && ev.target.matches('[data-rf="arc.q"]')) rerender(); });
const ARCHIVOS_ACTS = {
  arcUp: () => { if (!ARCHIVOS.up) arcPick.click(); return Promise.resolve(); },
  arcRead: (id) => { ARCHIVOS.read = { id, text: '', ask: '', busy: false, err: '' }; void arcAsk(ARCHIVOS.read); return Promise.resolve(); },
  arcAsk: () => { if (ARCHIVOS.read && !ARCHIVOS.read.busy) void arcAsk(ARCHIVOS.read); return Promise.resolve(); },
  arcClose: () => { ARCHIVOS.read = null; },
  arcMore: () => { ARCHIVOS.shown += 40; },
  arcGet: async (id) => { const f = ARCHIVOS.data.items.find((x) => x.id === id); ARCHIVOS.err = ARCHIVOS.msg = ''; try { await saveFile('/api/attachments/' + encodeURIComponent(id), f.name); } catch (e) { ARCHIVOS.err = e.message; } rerender(); },
};
