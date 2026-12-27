/** Órdenes habladas sobre las voces propias. Solo frases claras: cambiar entre las voces de siempre lo atiende la pantalla, y la voz de la tele, de un anuncio o de un agente no son cosa suya. */
export type VoiceForgeIntent =
  | { type: 'list' } | { type: 'open' } | { type: 'prepare' }
  | { type: 'design'; description: string; name: string }
  | { type: 'use'; name: string; slot: 'janus' | 'melanie' | '' }
  | { type: 'release' } | { type: 'remove'; name: string };

const LEAD = /^\s*[¿¡]?\s*(?:(?:oye|hola|por favor|janus|necesito que|quiero que|puedes|me puedes|quiero|quisiera|necesito)[\s,.:]+)*/i;
const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const tidy = (value: string) => value.replace(/^[\s«"“'.,:;]+|[\s»"”'.,:;!?]+$/g, '').trim();
/** Las de siempre no son voces propias: «pon la voz de Melanie» sigue siendo cosa del selector. */
const OFFICIAL = /^(?:de\s+)?(?:melanie|jean|janus|siempre|la de siempre|oficial|mujer|hombre|femenina|masculina|voz|tu|mi|mia|otra)$/;
/** Aquí «voz» es un encargo o de otro aparato: la voz en off de un anuncio, el agente de una web, la tele. */
const ELSEWHERE = /\ben off\b|\b(?:agentes?|webs?|sitios?|paginas?|chats?|chatbox|bots?|anuncios?|videos?|presentacion(?:es)?|spots?|locucion(?:es)?|cancion(?:es)?|podcasts?|reels?|llamadas?|telefonos?|moviles?|whatsapp|tele|television|tv|radio|altavoz|altavoces|musica|mensajes?|audios?|notas?)\b/;
/** Lo que se puede añadir detrás del nombre sin que cambie la orden. */
const EXTRA = /^(?:[\s,.]+(?:ahora|ya|por favor|gracias|janus|siempre|otra vez|de nuevo|para (?:todo|siempre|hablar(?:me)?|hablar conmigo)|de ahora en adelante|desde ahora|a partir de ahora))*$/;

/** `voices` son los nombres de las voces propias que existen: «usa la voz Aurora» es una orden suya solo si Aurora existe. */
export function parseVoiceForge(command: string, voices: readonly string[] = []): VoiceForgeIntent | null {
  const text = command.normalize('NFC').replace(/\s+/g, ' ').trim().replace(LEAD, '').replace(/^\s*[¿¡]/, ''); if (!text || text.length > 400) return null;
  const plain = fold(text).replace(/[?.!]+$/, '').replace(/\s+(?:por favor|gracias|janus)$/, '');
  if (!/\bvo(?:z|ces)\b/.test(plain)) return null; const mine = /\b(?:voz propia|voces propias)\b/.test(plain), elsewhere = !mine && ELSEWHERE.test(plain);
  if (!elsewhere && /^(?:que|cuales|cuantas|dime|lista|ensename|muestrame|ver|ve|abre|abreme)\b.*\bvoces\b.*\b(?:propias?|creadas?|clonadas?|he creado|has creado|mias)\b/.test(plain) || /^(?:mis\s+)?voces (?:propias|creadas|clonadas)$/.test(plain)) return /^(?:ensename|muestrame|ver|ve|abre|abreme)\b/.test(plain) ? { type: 'open' } : { type: 'list' };
  if (!elsewhere && /^(?:clon(?:a|ar|ame|es|emos)|(?:haz|hazme|crea|creame) un clon de)\s+(?:(?:mi|mis|la|las|una|tu|su|esta|otra|nuestra|nuestras)\s+)?(?:propia\s+|nueva\s+)?(?:voz|voces)\b/.test(plain) || /^graba(?:r)? mi voz para clonarla$/.test(plain)) return { type: 'open' };
  if (!elsewhere && /^(?:prepara|instala|activa|descarga)(?:r|me)?\b.*\b(?:motor de voz|motor de (?:la|las|mi|mis|tu|tus) (?:voz|voces)|voz propia|voces propias)\b/.test(plain)) return { type: 'prepare' };
  if (!elsewhere && /^(?:vuelve|volver|regresa|deja|quita|desactiva)\b.*\b(?:voz de siempre|voces de siempre|voz oficial|voces oficiales|voz propia|voces propias)\b/.test(plain)) return { type: 'release' };
  const made = elsewhere ? null : /^(?:crea|creame|crear|disena|disename|disenar|inventa|inventame|inventar|desarrolla|genera|generame|hazme|haz)\s+(?:tu\s+)?(?:una\s+)?(?:nueva\s+)?voz\b(.*)$/i.exec(fold(text));
  if (made) {
    const rest = text.slice(text.length - made[1]!.length), named = /[,\s]+(?:que se llame|ll[aá]mala|con (?:el )?nombre(?: de)?|de nombre|llamada)\s+(.+)$/i.exec(rest);
    return { type: 'design', description: tidy((named ? rest.slice(0, named.index) : rest).replace(/^\s*(?:nueva|propia)\b/i, '')), name: named ? tidy(named[1]!).slice(0, 40) : '' };
  }
  const asked = /^(?:usa|usar|pon|ponme|poner|activa|habla con|cambia a|elige|borra|borrar|elimina|eliminar)\s+(?:la\s+|mi\s+)?voz\s+(propia\s+)?(?:de\s+|llamada\s+)?(.+)$/i.exec(fold(text).replace(/[?.!]+$/, '')); if (!asked) return null;
  let rest = tidy(text.replace(/[?.!]+$/, '').slice(-asked[2]!.length)); const drop = /^(?:borra|elimina)/.test(plain);
  const known = [...voices].sort((a, b) => b.length - a.length).find((name) => { const at = fold(name); return fold(rest) === at || (fold(rest).startsWith(at) && /[^\p{L}\p{N}]/u.test(fold(rest)[at.length]!)); });
  if (OFFICIAL.test(fold(rest)) || (!known && !asked[1])) return null;
  const after = known ? rest.slice(known.length) : rest, slot = /(?:^|\s+)(?:para|como|en lugar de|en vez de)\s+(?:la\s+(?:voz\s+)?(?:de\s+)?)?(melanie|jean|janus)\b/i.exec(after);
  if (known) { if (!EXTRA.test(fold(slot ? after.replace(slot[0], '') : after))) return null; rest = known; } else if (slot) rest = tidy(rest.slice(0, slot.index));
  if (!rest || rest.length > 40) return null;
  return drop ? { type: 'remove', name: rest } : { type: 'use', name: rest, slot: slot ? (/^melanie$/i.test(slot[1]!) ? 'melanie' : 'janus') : '' };
}
