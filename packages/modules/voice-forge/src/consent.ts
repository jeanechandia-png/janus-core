/**
 * Permiso para clonar: la voz es de quien la tiene. Reglas heredadas de la decisión sobre la imagen y la voz de las personas
 * (rama `claude/likeness-voice-clone-standby`, ADR-009 y ADR-012), aquí sin lo que Janus todavía no usa.
 */
import { createHash } from 'node:crypto';
import { VoiceForgeError, type VoiceConsent, type VoiceLanguage } from './types.js';

export const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');
/** Aviso que acompaña a todo lo que suene con una voz clonada o diseñada. */
export const AI_DISCLOSURE: Readonly<Record<VoiceLanguage, string>> = Object.freeze({ es: 'Voz generada con IA.', nl: 'Stem gemaakt met AI.' });

export interface ConsentInput {
  subject: 'self' | 'adult';
  person: string;
  /** La persona es mayor de edad. */
  adult: boolean;
  /** La persona ha leído la autorización y la acepta. */
  agreed: boolean;
  /** Es una grabación original, no audio salido de otro servicio de voz. */
  original: boolean;
}

const STATEMENT: Readonly<Record<VoiceLanguage, (person: string) => string>> = {
  es: (person) => `Soy ${person}, soy mayor de edad y autorizo que se cree una voz con esta grabación. Puedo retirar este permiso cuando quiera.`,
  nl: (person) => `Ik ben ${person}, ik ben meerderjarig en ik geef toestemming om met deze opname een stem te maken. Ik kan deze toestemming altijd intrekken.`,
};
// Texto propio, neutro y sin datos de nadie: preguntas, sorpresa, pausas y casi todos los sonidos del idioma en unos veinte segundos.
const READING: Readonly<Record<VoiceLanguage, string>> = {
  es: 'Hoy hace una mañana tranquila y hablo con calma, como si charlara con un buen amigo. ¿Sabes qué es lo mejor? Que cada paso pequeño cuenta. ¡Qué alegría cuando algo sale bien! Y si un día no sale, respiro, lo corrijo y sigo adelante.',
  nl: 'Het is een rustige ochtend en ik praat ontspannen, alsof ik met een goede vriend zit te kletsen. Weet je wat het mooiste is? Dat elke kleine stap telt. Wat fijn als iets lukt! En als het een keer niet lukt, haal ik adem, verbeter ik het en ga ik verder.',
};
export const consentStatement = (language: VoiceLanguage, person: string): string => STATEMENT[language](person.trim());
/** Lo que se lee al grabar: primero la autorización, para que quede en la propia grabación, y después el texto de muestra. */
export const readingScript = (language: VoiceLanguage, person: string): string => `${consentStatement(language, person)} ${READING[language]}`;

const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
/** ¿Aparece ahí el nombre de una persona menor de la casa? */
export const namesMinor = (text: string, minors: readonly string[] = []): boolean => minors.some((name) => new RegExp(`(^|\\W)${fold(name).replace(/[^a-z0-9 ]/g, '')}(\\W|$)`).test(fold(text)));
export function grantConsent(input: ConsentInput, language: VoiceLanguage, sample: Uint8Array, now: Date, minors: readonly string[] = []): VoiceConsent {
  const person = String(input.person ?? '').replace(/\s+/g, ' ').trim();
  if (person.length < 2 || person.length > 60) throw new VoiceForgeError('consent_required', 'Dime de quién es la voz.');
  if (input.adult !== true || namesMinor(person, minors)) throw new VoiceForgeError('minor_blocked', 'Aquí solo se clonan voces de personas adultas.');
  if (input.original !== true) throw new VoiceForgeError('provider_output', 'Hace falta una grabación original de la persona. No vale el audio creado por ElevenLabs ni por otro servicio de voz.');
  if (input.agreed !== true || (input.subject !== 'self' && input.subject !== 'adult')) throw new VoiceForgeError('consent_required', 'Sin la autorización de la persona no puedo clonar su voz.');
  return { subject: input.subject, person, statement: consentStatement(language, person), grantedAt: now.toISOString(), sampleSha256: sha256(sample) };
}
