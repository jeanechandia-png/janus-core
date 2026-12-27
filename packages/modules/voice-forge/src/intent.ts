/** Órdenes habladas sobre las voces propias. Solo frases claras: cambiar entre las voces de siempre lo atiende la pantalla. */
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

export function parseVoiceForge(command: string): VoiceForgeIntent | null {
  const text = command.normalize('NFC').replace(/\s+/g, ' ').trim().replace(LEAD, '').replace(/^\s*[¿¡]/, ''); if (!text || text.length > 400) return null;
  const plain = fold(text).replace(/[?.!]+$/, '').replace(/\s+(?:por favor|gracias|janus)$/, '');
  if (!/\bvo(?:z|ces)\b|^clon/.test(plain)) return null;
  if (/^(?:que|cuales|cuantas|dime|lista|ensename|muestrame|ver|ve|abre|abreme)\b.*\bvoces\b.*\b(?:propias?|creadas?|clonadas?|he creado|has creado|mias)\b/.test(plain) || /^(?:mis\s+)?voces (?:propias|creadas|clonadas)$/.test(plain)) return /^(?:ensename|muestrame|ver|ve|abre|abreme)\b/.test(plain) ? { type: 'open' } : { type: 'list' };
  if (/^(?:clon(?:a|ar|ame|es|emos)|haz(?:me)? un clon de|crea(?:me)? un clon de)\b.*\b(?:voz|voces)\b/.test(plain) || /^graba(?:r)? mi voz para clonarla$/.test(plain)) return { type: 'open' };
  if (/^(?:prepara|instala|activa|descarga)(?:r|me)?\b.*\b(?:motor|voz propia|voces propias)\b/.test(plain) && /\b(?:voz|voces)\b/.test(plain)) return { type: 'prepare' };
  if (/^(?:vuelve|volver|regresa|deja|quita|desactiva)\b.*\b(?:voz de siempre|voces de siempre|voz oficial|voces oficiales|voz propia|voces propias)\b/.test(plain)) return { type: 'release' };
  const made = /^(?:crea|creame|crear|disena|disename|disenar|inventa|inventame|inventar|desarrolla|genera|generame|hazme|haz)\s+(?:tu\s+)?(?:una\s+)?(?:nueva\s+)?voz\b(.*)$/i.exec(fold(text));
  if (made) {
    const rest = text.slice(text.length - made[1]!.length), named = /[,\s]+(?:que se llame|ll[aá]mala|con (?:el )?nombre(?: de)?|de nombre|llamada)\s+(.+)$/i.exec(rest);
    return { type: 'design', description: tidy((named ? rest.slice(0, named.index) : rest).replace(/^\s*(?:nueva|propia)\b/i, '')), name: named ? tidy(named[1]!).slice(0, 40) : '' };
  }
  const asked = /^(?:usa|usar|pon|ponme|poner|activa|habla con|cambia a|elige|borra|borrar|elimina|eliminar)\s+(?:la\s+)?voz\s+(?:propia\s+)?(?:de\s+|llamada\s+)?(.+)$/i.exec(fold(text).replace(/[?.!]+$/, ''));
  if (!asked) return null;
  const rest = tidy(text.replace(/[?.!]+$/, '').slice(-asked[1]!.length)), slot = /\s+(?:para|como|en lugar de|en vez de)\s+(?:la\s+(?:voz\s+)?(?:de\s+)?)?(melanie|jean|janus)$/i.exec(rest), name = tidy(slot ? rest.slice(0, slot.index) : rest);
  if (!name || OFFICIAL.test(fold(name)) || name.length > 40) return null;
  if (/^(?:borra|borrar|elimina|eliminar)\b/i.test(fold(text))) return { type: 'remove', name };
  return { type: 'use', name, slot: slot ? (/^melanie$/i.test(slot[1]!) ? 'melanie' : 'janus') : '' };
}
