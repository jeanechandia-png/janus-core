'use strict';
/* ===== Archivos: subir y descargar los del Founder =====
 * El mismo almacén que usa el botón «+» del chat (/api/attachments): aquí se ven, se suben y se bajan. */
Object.assign(RP_NL, {
  'Archivos': 'Bestanden', 'Los archivos son privados: entra con «Identificarme» para verlos.': 'Je bestanden zijn privé: log in om ze te zien.', 'Subir archivos': 'Bestanden uploaden', 'Subiendo…': 'Uploaden…', 'Tus archivos': 'Je bestanden', 'Todavía no hay archivos. Sube el primero o guarda uno desde un correo.': 'Nog geen bestanden. Upload de eerste of bewaar er een uit een e-mail.',
  'Fotos, PDF, Word, Excel, PowerPoint y texto, hasta ': 'Foto’s, pdf, Word, Excel, PowerPoint en tekst, tot ', ' cada uno. Lo que envías con «+» en el chat también queda aquí.': ' per stuk. Wat je met “+” in de chat stuurt, komt hier ook.', 'usados de': 'gebruikt van', 'Subido: ': 'Geüpload: ', 'No se pudo subir.': 'Uploaden is niet gelukt.', 'Buscar por nombre': 'Zoeken op naam', 'Nada con ese nombre.': 'Niets met die naam.', 'foto': 'foto', 'documento': 'document',
});
const ARCHIVOS = privateSection('/api/attachments');
Object.assign(ARCHIVOS, { find: { q: '' }, shown: 40, up: '' });
RP_FORMS.arc = () => ARCHIVOS.find;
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
    (list.slice(0, ARCHIVOS.shown).map((f) => '<div class="rp-row"><span class="bb s">' + (f.type.startsWith('image/') ? '🖼' : '📄') + '</span><div class="rp-tx"><b>' + esc(f.name) + '</b><small>' + esc([rt(f.type.startsWith('image/') ? 'foto' : 'documento'), kbText(f.size), rpDay(f.createdAt)].join(' · ')) + '</small></div><div class="rp-act"><span class="btn"' + act('arcGet', f.id) + ' aria-label="' + esc(rt('Descargar') + ': ' + f.name) + '">⬇ ' + esc(rt('Descargar')) + '</span></div></div>').join('') ||
      '<div class="rdt">' + esc(rt(D.items.length ? 'Nada con ese nombre.' : 'Todavía no hay archivos. Sube el primero o guarda uno desde un correo.')) + '</div>') + (list.length > ARCHIVOS.shown ? '<div class="rdb"><span class="btn"' + act('arcMore') + '>' + esc(rt('Ver más')) + '</span></div>' : ''));
  return frame('archivos', sub, M, up + all);
}
VIEWS.archivos = vArchivos;
TABS.splice(TABS.findIndex((t) => t[0] === 'redes') + 1, 0, ['archivos', '📁', 'Archivos']);
document.addEventListener('change', (ev) => { if (ev.target && ev.target.matches && ev.target.matches('[data-rf="arc.q"]')) rerender(); });
const ARCHIVOS_ACTS = {
  arcUp: () => { if (!ARCHIVOS.up) arcPick.click(); return Promise.resolve(); },
  arcMore: () => { ARCHIVOS.shown += 40; },
  arcGet: async (id) => { const f = ARCHIVOS.data.items.find((x) => x.id === id); ARCHIVOS.err = ARCHIVOS.msg = ''; try { await saveFile('/api/attachments/' + encodeURIComponent(id), f.name); } catch (e) { ARCHIVOS.err = e.message; } rerender(); },
};
