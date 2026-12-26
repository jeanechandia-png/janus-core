/* ===== JANUS VOLUMEN · pieza =====
 * Entiende cuándo se habla del volumen de la voz de Janus. Con una tele conectada, «sube el volumen» es de la tele. */
(function (root) {
  const MIN = 20, MAX = 200, STEP = 25;
  const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9% ]/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^((oye|hola|por favor|janus|quiero que|necesito que|puedes|me|un poco) )+/, '').replace(/ (por favor|janus|gracias|un poco)$/, '');
  function parse(text, tv) {
    const t = plain(text); if (!t || t.split(' ').length > 9 || /\b(tele|television|televisor|tv|barra|musica|web|video|chatbox)\b/.test(t)) return null;
    if (/^(que|a que|cuanto) volumen\b|^como (esta|tienes) el volumen$/.test(t)) return tv ? null : { type: 'ask' };
    const mine = /\b(tu|su) (volumen|voz)\b|\bhabl\w+\b|\bvoz\b/.test(t), bare = /\b(volumen|sonido)\b/.test(t);
    if (!mine && !(bare && !tv)) return null;
    const n = t.match(/\bal? (\d{1,3})\b/); if (n && /\b(volumen|voz|sonido)\b/.test(t)) return { type: 'set', value: Math.min(MAX, Math.max(MIN, Number(n[1]))) };
    if (/\b(maximo|tope)\b/.test(t) && bare) return { type: 'set', value: MAX };
    if (/^(sube|subir|subas|aumenta)\b.*\b(volumen|voz|sonido)\b|^habl\w+ (un poco )?mas (alto|fuerte)$/.test(t)) return { type: 'step', value: STEP };
    if (/^(baja|bajar|bajes|reduce)\b.*\b(volumen|voz|sonido)\b|^habl\w+ (un poco )?mas (bajo|bajito|suave|flojo)$/.test(t)) return { type: 'step', value: -STEP };
    return null;
  }
  const apply = (order, now) => Math.min(MAX, Math.max(MIN, order.type === 'set' ? order.value : order.type === 'step' ? now + order.value : now));
  root.JanusVolumen = { parse, apply, MIN, MAX };
})(typeof window !== 'undefined' ? window : globalThis);
