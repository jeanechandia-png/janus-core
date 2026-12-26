/* ===== Tareas hablando o escribiendo =====
 * La misma lista de «Prioridades»: se apunta, se repasa, se marca hecha y se quita con una frase. Vive en este aparato.
 * Con dos tareas parecidas no elige: pregunta cuál. */
const tareasVivas = () => ST.newFollow.filter((f) => !(ST.follow[f.id] || {}).done);
/* El volumen de su voz vive en el reproductor (pcm-tts-player.js); donde Janus no suena, no se promete nada. */
function ordenVolumen(text) {
  const player = window.JanusVolume, o = !player || typeof JanusVolumen === 'undefined' ? null : JanusVolumen.parse(text, window.JanusTvLinked === true); if (!o) return '';
  const before = player.get(), now = JanusVolumen.apply(o, before); player.set(now);
  if (o.type === 'ask') return 'Mi voz está al ' + now + ' %.';
  return now === before ? 'Ya estoy al ' + (now >= JanusVolumen.MAX ? 'máximo. Si aún me oyes bajo, sube el volumen con los botones de la tablet.' : 'mínimo.') : 'Mi voz, al ' + now + ' %.';
}
function ordenTarea(text) {
  const vol = ordenVolumen(text); if (vol) return vol;
  const o = typeof JanusTareas === 'undefined' ? null : JanusTareas.parse(text); if (!o) return '';
  const open = tareasVivas(), names = (l) => l.map((t) => '«' + t.x + '»').join(', ');
  if (o.type === 'add') {
    if (open.some((t) => t.x.toLowerCase() === o.text.toLowerCase())) return 'Ya la tenías apuntada: «' + o.text + '».';
    ST.newFollow.push({ id: 'nf' + Date.now(), x: o.text, p: 0, due: '', steps: [] }); saveState();
    return 'Apuntada: «' + o.text + '». ' + (open.length ? 'Tienes ' + (open.length + 1) + ' tareas pendientes.' : 'Es tu única tarea pendiente.');
  }
  if (o.type === 'list') return open.length ? (open.length === 1 ? 'Tienes una tarea pendiente: ' : 'Tienes ' + open.length + ' tareas pendientes: ') + names(open.slice(0, 8)) + (open.length > 8 ? ' y ' + (open.length - 8) + ' más' : '') + '.' : 'No tienes tareas pendientes.';
  const hit = JanusTareas.find(open, o.query);
  if (!hit.length) return 'No encuentro esa tarea.' + (open.length ? ' Pendientes: ' + names(open.slice(0, 8)) + '.' : ' No tienes ninguna pendiente.');
  if (hit.length > 1) return 'Hay varias parecidas: ' + names(hit) + '. Dime cuál.';
  if (o.type === 'done') ST.follow[hit[0].id] = Object.assign({}, ST.follow[hit[0].id], { done: true, p: 100 }); else ST.newFollow = ST.newFollow.filter((t) => t.id !== hit[0].id);
  saveState(); const left = open.length - 1;
  return (o.type === 'done' ? 'Hecha: ' : 'Quitada: ') + '«' + hit[0].x + '». ' + (left ? 'Te quedan ' + left + '.' : 'No te queda ninguna.');
}
