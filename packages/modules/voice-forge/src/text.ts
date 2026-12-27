/** Del texto escrito al texto que se dice: sin adornos, con las cifras en palabras y los nombres como suenan. Español y neerlandés. */
import { LETTERS, sayFigures } from './figures.js';
import type { VoiceLanguage } from './types.js';

const ABBREVIATIONS: Readonly<Record<VoiceLanguage, ReadonlyArray<readonly [RegExp, string]>>> = {
  es: [[/\bSra\.\s/gi, 'señora '], [/\bSr\.\s/gi, 'señor '], [/\bDra\.\s/gi, 'doctora '], [/\bDr\.\s/gi, 'doctor '], [/\bEE\.?\s?UU\.?/g, 'Estados Unidos'], [/\bC\/\s?(?=\p{Lu})/gu, 'calle '], [/\bm[áa]x\.(?=\s-?\d+(?:[.,]\d+)?\s?[°º])/gi, 'máxima'], [/\bm[íi]n\.(?=\s-?\d+(?:[.,]\d+)?\s?[°º])/gi, 'mínima'], [/\bm[áa]x\.(?=\s)/gi, 'máximo'], [/\bm[íi]n\.(?=\s)/gi, 'mínimo'], [/\bp\.\s?ej\./gi, 'por ejemplo'], [/\betc\./g, 'etcétera.'], [/\bn\.?º\s?/gi, 'número '], [/\btel\.\s/gi, 'teléfono '], [/\bavda\.\s/gi, 'avenida '], [/\ba\.\s?m\.(?=\s|$)/gi, 'a eme'], [/\bp\.\s?m\.(?=\s|$)/gi, 'pe eme'], [/(?<=\d)\s?am\b/gi, ' a eme'], [/(?<=\d)\s?pm\b/gi, ' pe eme']],
  nl: [[/\bbijv\./gi, 'bijvoorbeeld'], [/\benz\./gi, 'enzovoort.'], [/\bdhr\.\s/gi, 'meneer '], [/\bmevr\.\s/gi, 'mevrouw '], [/\bnr\.\s/gi, 'nummer '], [/\bdr\.\s/gi, 'dokter '], [/\bo\.a\./gi, 'onder andere'], [/\bt\/m\b/gi, 'tot en met'], [/\bd\.w\.z\./gi, 'dat wil zeggen'], [/\bi\.p\.v\./gi, 'in plaats van'], [/\bm\.a\.w\./gi, 'met andere woorden'], [/\bi\.v\.m\./gi, 'in verband met'], [/\ba\.u\.b\./gi, 'alstublieft'], [/\bmax\.(?=\s)/gi, 'maximaal'], [/\bmin\.(?=\s)/gi, 'minimaal']],
};
/** Palabras que el motor leería con las letras del idioma, escritas como suenan. Elegidas con el motor real: así un transcriptor independiente recupera la original con las dos voces de partida. */
const SOUNDS: Readonly<Record<VoiceLanguage, ReadonlyArray<readonly [string, string]>>> = {
  es: [['Face ID', 'Feis Aidí'], ['e-?mails', 'imeils'], ['e-?mail', 'imeil'], ['apps', 'aplicaciones'], ['app', 'aplicación'], ['dashboard', 'dáshbord'], ['Gmail', 'Yimeil'], ['iPhone', 'Aifon'], ['iPad', 'Aipad'], ['iOS', 'i o ese'], ['Claude', 'Clod'], ['Facebook', 'Feisbuk'], ['GitHub', 'Guit Jab'], ['Hostinger', 'Jostinguer'], ['Netlify', 'Nétlifai']],
  nl: [['iOS', 'ie oo es']],
};
/** Siglas que se dicen letra a letra aunque lleven vocal o vayan en minúsculas. */
const SPELLED: Readonly<Record<VoiceLanguage, string>> = { es: 'usb|url|pdf|sms|gps|tv|html|jpg|png|kvk|btw|dni|itv|ong', nl: 'usb|url|pdf|sms|gps|tv|html|jpg|png|kvk|btw|bsn' }, CAPITALS: Readonly<Record<VoiceLanguage, string>> = { es: 'ID|UE', nl: 'ID|EU|AI' };
const whole = (words: string, flags = 'gu') => new RegExp(`(?<![\\p{L}\\d])(?:${words})(?![\\p{L}\\d])`, flags);
/** Nombres, marcas y siglas, como suenan. «PDF» no es «paf»: sin vocales, letra a letra. */
function aloud(input: string, language: VoiceLanguage, names: Readonly<Record<string, string>>): string {
  let text = input; for (const [name, sound] of Object.entries(names)) text = text.replace(whole(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), sound);
  for (const [word, sound] of SOUNDS[language]) text = text.replace(whole(word, 'giu'), sound);
  const spell = (word: string) => [...word.toUpperCase()].map((letter) => LETTERS[language][letter.charCodeAt(0) - 65] ?? '').join(' ');
  return text.replace(/(\p{Ll})(?=\p{Lu}{2,}(?!\p{L}))/gu, '$1 ').replace(whole(SPELLED[language], 'giu'), spell).replace(whole(CAPITALS[language]), spell).replace(whole('(?![VX]+(?!\\p{L}))(?=\\p{L}*[A-Z]\\p{L}*[A-Z])[BCDFGHJ-NP-TV-XZbcdfghj-np-tv-xz]{2,5}'), spell);
}

/** Texto listo para el motor: solo palabras y puntuación. `names` dice cómo suenan los nombres que el motor leería mal. */
export function speakable(input: string, language: VoiceLanguage = 'es', names: Readonly<Record<string, string>> = {}): string {
  let text = String(input ?? '').normalize('NFC').replace(/https?:\/\/\S+/g, ' ').replace(/\[[^\]\n]{1,30}\]/g, ' ').replace(/\u2212/g, '-').replace(/(\d)\s?\*\s?(?=\d)/g, '$1 x ').replace(/[*_#`~|<>{}\\^]/g, ' ');
  text = text.replace(/\p{Extended_Pictographic}|[\u200d\ufe0f\u20e3]|\p{Emoji_Modifier}/gu, ' ').replace(/\s*\n+\s*/g, (gap, at: number, all: string) => (/[.!?…:;,]$/.test(all.slice(0, at).trimEnd()) ? ' ' : '. '));
  text = text.replace(/[“”„«»"]/g, '').replace(/[‘’]/g, "'").replace(/…/g, '...'); for (const [from, to] of ABBREVIATIONS[language]) text = text.replace(from, to);
  return aloud(sayFigures(text, language), language, names).replace(/\s+/g, ' ').replace(/\s+([.,;:!?])/g, '$1').replace(/([.,;:!?])(?:\s*[,;:])+/g, '$1').replace(/^[\s.,;:]+/, '').trim();
}

/** Palabras que solo son de un idioma («en», «de», «al» o «van» existen en los dos) y letras que lo delatan. */
const COMMON: Readonly<Record<VoiceLanguage, RegExp>> = {
  es: /^(?:el|la|los|las|lo|que|y|por|para|con|una|uno|un|del|tu|tus|mi|mis|su|sus|es|son|muy|está|están|más|qué|cómo|hola|gracias|tienes|tiene|hay|ya|hoy|ayer|mañana|sí|no|he|has|ha|esto|eso|este|esta|nada|todo|vale|listo|hecho|claro|perfecto|buenos|buenas|días|tardes|noches|acuerdo|euros|correo)$/u,
  nl: /^(?:het|een|één|ik|je|jij|jullie|we|wij|niet|geen|dat|dit|deze|is|zijn|was|met|voor|op|naar|wat|wie|hoe|ook|bij|nog|wel|maar|want|hallo|dank|heb|hebt|heeft|hebben|jouw|mijn|uur|tot|of|om|aan|uit|goed|goede|nee|klaar|alles|graag|goedemorgen|goedemiddag|goedenavond|welterusten|morgen|vandaag|gisteren|vanavond|nieuwe?|berichten?|afspraak|afspraken|betaald|kan|kun|wil|wilt|moet|gaat|komt|staat|twee|drie|weet|daar|hier|nu)$/u,
};
const SHAPE: Readonly<Record<VoiceLanguage, RegExp>> = { es: /[ñáíóú]|ci[oó]n(?:es)?$/u, nl: /ij(?![aeiouáéíóú])|oe|aa|uu|(?<!^(?:l|cr|v|pos|prov))ee|(?<!^(?:c|z|micr))oo/u };
/** ¿En qué idioma está escrito? Cuenta las palabras de cada uno; ante la duda, el que se espera. */
export function languageOf(text: string, usual: VoiceLanguage): VoiceLanguage {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [], count = (of: VoiceLanguage) => words.filter((word) => COMMON[of].test(word) || SHAPE[of].test(word)).length, sure = (of: VoiceLanguage) => words.some((word) => COMMON[of].test(word));
  const es = count('es') + (/[¿¡]/.test(text) ? 1 : 0), nl = count('nl'), clear = (mine: number, other: number, of: VoiceLanguage) => mine > other * 2 && (mine > 1 || sure(of));
  return clear(nl, es, 'nl') ? 'nl' : clear(es, nl, 'es') ? 'es' : usual;
}
