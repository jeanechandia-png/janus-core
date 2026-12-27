/** Del texto escrito al texto que se dice: cifras, horas, precios y símbolos en palabras. Español y neerlandés. */
import type { VoiceLanguage } from './types.js';

const ES_LOW = 'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve'.split(' ');
const ES_TENS = ' diez veinte treinta cuarenta cincuenta sesenta setenta ochenta noventa'.split(' ');
const ES_HUNDREDS = ' ciento doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos'.split(' ');
const NL_LOW = 'nul een twee drie vier vijf zes zeven acht negen tien elf twaalf dertien veertien vijftien zestien zeventien achttien negentien'.split(' ');
const NL_TENS = '  twintig dertig veertig vijftig zestig zeventig tachtig negentig'.split(' ');
const MONTHS: Readonly<Record<VoiceLanguage, string[]>> = {
  es: 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' '),
  nl: 'januari februari maart april mei juni juli augustus september oktober november december'.split(' '),
};
/** «uno» pierde la o delante de un nombre: un euro, veintiún mil. */
const short = (words: string) => words.replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un');

function spanish(n: number): string {
  if (n < 30) return ES_LOW[n]!;
  if (n < 100) return ES_TENS[Math.floor(n / 10)]! + (n % 10 ? ` y ${ES_LOW[n % 10]}` : '');
  if (n === 100) return 'cien';
  if (n < 1000) return ES_HUNDREDS[Math.floor(n / 100)]! + (n % 100 ? ` ${spanish(n % 100)}` : '');
  if (n < 1e6) { const k = Math.floor(n / 1000); return (k === 1 ? 'mil' : `${short(spanish(k))} mil`) + (n % 1000 ? ` ${spanish(n % 1000)}` : ''); }
  const m = Math.floor(n / 1e6); return (m === 1 ? 'un millón' : `${short(spanish(m))} millones`) + (n % 1e6 ? ` ${spanish(n % 1e6)}` : '');
}
function dutch(n: number): string {
  if (n < 20) return NL_LOW[n]!;
  if (n < 100) { const one = n % 10; return one ? `${NL_LOW[one]}${/e$/.test(NL_LOW[one]!) ? 'ën' : 'en'}${NL_TENS[Math.floor(n / 10)]}` : NL_TENS[n / 10]!; }
  if (n < 1000) { const h = Math.floor(n / 100); return (h === 1 ? 'honderd' : `${NL_LOW[h]}honderd`) + (n % 100 ? dutch(n % 100) : ''); }
  if (n < 1e6) { const k = Math.floor(n / 1000); return (k === 1 ? 'duizend' : `${dutch(k)}duizend`) + (n % 1000 ? ` ${dutch(n % 1000)}` : ''); }
  const m = Math.floor(n / 1e6); return `${dutch(m)} miljoen` + (n % 1e6 ? ` ${dutch(n % 1e6)}` : '');
}
/** Número entero en palabras, hasta 999 millones; más allá, cifra a cifra. */
export function numberWords(value: number, language: VoiceLanguage): string {
  const n = Math.abs(Math.trunc(value)); if (n > 999_999_999) return digits(String(n), language);
  return (value < 0 ? (language === 'nl' ? 'min ' : 'menos ') : '') + (language === 'nl' ? dutch(n) : spanish(n));
}
const digits = (text: string, language: VoiceLanguage) => [...text.replace(/\D/g, '')].map((d) => numberWords(Number(d), language)).join(' ');
/** Un teléfono se entiende mejor de dos en dos. */
const phone = (text: string, language: VoiceLanguage) => (text.replace(/\D/g, '').match(/\d{3}$|\d{2}(?=\d{2}|$|\d{3}$)|\d+/g) ?? []).map((pair) => digits(pair, language)).join(', ');
const FEMININE = /(?:as?|i[oó]n(?:es)?|dad(?:es)?|tud(?:es)?)$|^(?:vez|veces|noches?|tardes?|clases?|llaves?|calles?|manos?|fotos?|luz|luces|voz|voces|imagen|im[aá]genes|orden|[oó]rdenes)$/i;
const MASCULINE = /^(?:d[ií]as?|problemas?|programas?|temas?|sistemas?|mapas?|idiomas?|planetas?|esquemas?|avi[oó]n(?:es)?|cami[oó]n(?:es)?|guardias?|gigas?|megas?)$/i;

/** Tras estas palabras el número va suelto: «del uno al cinco», no «del un al cinco». */
const LINK = /^(?:y|e|o|u|a|al|de|del|en|con|por|para|que|es|son|ni|más|menos|entre|hasta|sobre|sin|se|la|el|los|las|lo)$/i;
/** «1.250,50», «1250.5», «3,5» → parte entera y decimales. En Europa el punto separa miles y la coma, decimales. */
function parts(text: string): { whole: number; rest: string } {
  const clean = text.replace(/[ \u00a0\u202f]/g, ''), grouped = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(clean), [whole = '0', rest = ''] = (grouped ? clean.replace(/\./g, '') : clean).split(/[.,]/);
  return { whole: Number(whole), rest };
}
function amount(text: string, language: VoiceLanguage, next = ''): string {
  const { whole, rest } = parts(text); let said = numberWords(whole, language);
  if (rest) return `${said} ${language === 'nl' ? 'komma' : 'coma'} ${/^0/.test(rest) || rest.length > 3 ? digits(rest, language) : numberWords(Number(rest), language)}`;
  if (language === 'es' && next && !LINK.test(next)) said = FEMININE.test(next) && !MASCULINE.test(next) ? said.replace(/uno$/, 'una').replace(/cientos\b/g, 'cientas') : short(said);
  return said;
}
function money(text: string, language: VoiceLanguage): string {
  const { whole, rest } = parts(text), cents = rest ? Number(rest.padEnd(2, '0').slice(0, 2)) : 0;
  if (language === 'nl') return !whole && cents ? `${numberWords(cents, 'nl')} cent` : `${numberWords(whole, 'nl')} euro${cents ? ` ${numberWords(cents, 'nl')}` : ''}`;
  const euros = `${short(numberWords(whole, 'es'))}${whole >= 1e6 && whole % 1e6 === 0 ? ' de' : ''} ${whole === 1 ? 'euro' : 'euros'}`, small = `${short(numberWords(cents, 'es'))} ${cents === 1 ? 'céntimo' : 'céntimos'}`;
  return !cents ? euros : !whole ? small : `${euros} con ${numberWords(cents, 'es')}`;
}
function clock(hour: number, minute: number, language: VoiceLanguage): string {
  if (language === 'nl') return `${numberWords(hour, 'nl')} uur${minute ? ` ${numberWords(minute, 'nl')}` : ''}`;
  const said = hour === 1 ? 'una' : numberWords(hour, 'es').replace(/uno$/, 'una');
  return !minute ? `${said} en punto` : minute < 10 ? `${said} cero ${numberWords(minute, 'es')}` : `${said} ${hour <= 12 ? 'y ' : ''}${minute === 30 && hour <= 12 ? 'media' : minute === 15 && hour <= 12 ? 'cuarto' : numberWords(minute, 'es')}`;
}
const UNITS: Readonly<Record<VoiceLanguage, ReadonlyArray<readonly [string, string]>>> = {
  es: [['km/h', 'kilómetros por hora'], ['km[2²]', 'kilómetros cuadrados'], ['m[2²]', 'metros cuadrados'], ['m[3³]', 'metros cúbicos'], ['km', 'kilómetros'], ['kg', 'kilos'], ['cm', 'centímetros'], ['mm', 'milímetros'], ['ml', 'mililitros'], ['°C', 'grados'], ['ºC', 'grados'], ['°', 'grados'], ['min', 'minutos'], ['GB', 'gigas'], ['MB', 'megas'], ['m', 'metros'], ['h', 'horas'], ['s', 'segundos'], ['g', 'gramos'], ['l', 'litros']],
  nl: [['km/u', 'kilometer per uur'], ['km[2²]', 'vierkante kilometer'], ['m[2²]', 'vierkante meter'], ['m[3³]', 'kubieke meter'], ['km', 'kilometer'], ['kg', 'kilo'], ['cm', 'centimeter'], ['mm', 'millimeter'], ['ml', 'milliliter'], ['°C', 'graden'], ['°', 'graden'], ['min', 'minuten'], ['GB', 'gigabyte'], ['MB', 'megabyte'], ['m', 'meter'], ['u', 'uur'], ['s', 'seconden'], ['g', 'gram'], ['l', 'liter']],
};
const ABBREVIATIONS: Readonly<Record<VoiceLanguage, ReadonlyArray<readonly [RegExp, string]>>> = {
  es: [[/\bSra\.\s/g, 'señora '], [/\bSr\.\s/g, 'señor '], [/\bDra\.\s/g, 'doctora '], [/\bDr\.\s/g, 'doctor '], [/\bp\.\s?ej\./gi, 'por ejemplo'], [/\betc\./g, 'etcétera.'], [/\bn\.?º\s?/gi, 'número '], [/\btel\.\s/gi, 'teléfono '], [/\bavda\.\s/gi, 'avenida '], [/\ba\.\s?m\.(?=\s|$)/gi, 'a eme'], [/\bp\.\s?m\.(?=\s|$)/gi, 'pe eme']],
  nl: [[/\bbijv\./gi, 'bijvoorbeeld'], [/\benz\./gi, 'enzovoort.'], [/\bdhr\.\s/gi, 'meneer '], [/\bmevr\.\s/gi, 'mevrouw '], [/\bnr\.\s/gi, 'nummer '], [/\bdr\.\s/gi, 'dokter '], [/\bo\.a\./gi, 'onder andere']],
};
const LETTERS: Readonly<Record<VoiceLanguage, readonly string[]>> = {
  es: 'a,be,ce,de,e,efe,ge,hache,i,jota,ka,ele,eme,ene,o,pe,cu,erre,ese,te,u,uve,uve doble,equis,i griega,zeta'.split(','),
  nl: 'aa,bee,see,dee,ee,ef,gee,haa,ie,jee,kaa,el,em,en,oo,pee,kuu,er,es,tee,uu,vee,wee,iks,ij,zet'.split(','),
};
/** Palabras que el motor leería con las letras del idioma, escritas como suenan. Elegidas con el motor real: así un transcriptor independiente recupera la original con las dos voces de partida. */
const SOUNDS: Readonly<Record<VoiceLanguage, ReadonlyArray<readonly [string, string]>>> = {
  es: [['Face ID', 'Feis Aidí'], ['e-?mails', 'imeils'], ['e-?mail', 'imeil'], ['apps', 'aplicaciones'], ['app', 'aplicación'], ['dashboard', 'dáshbord'], ['Gmail', 'Yimeil'], ['iPhone', 'Aifon'], ['iPad', 'Aipad'], ['Claude', 'Clod'], ['Facebook', 'Feisbuk'], ['GitHub', 'Guit Jab'], ['Hostinger', 'Jostinguer'], ['Netlify', 'Nétlifai']],
  nl: [],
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
const ORDINALS = 'primer segund tercer cuart quint sext séptim octav noven décim'.split(' ');
const NUMBER = '\\d{1,3}(?:[.\\u00a0\\u202f]\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?';

/** Texto listo para el motor: solo palabras y puntuación. `names` dice cómo suenan los nombres que el motor leería mal. */
export function speakable(input: string, language: VoiceLanguage = 'es', names: Readonly<Record<string, string>> = {}): string {
  const nl = language === 'nl'; let text = String(input ?? '').normalize('NFC').replace(/https?:\/\/\S+/g, ' ').replace(/\[[^\]\n]{1,30}\]/g, ' ').replace(/[*_#`~|<>{}\\^]/g, ' ');
  text = text.replace(/\p{Extended_Pictographic}|[\u200d\ufe0f\u20e3]|\p{Emoji_Modifier}/gu, ' ').replace(/\s*\n+\s*/g, (gap, at: number, all: string) => (/[.!?…:;,]$/.test(all.slice(0, at).trimEnd()) ? ' ' : '. '));
  text = text.replace(/[“”„«»"]/g, '').replace(/[‘’]/g, "'").replace(/…/g, '...').replace(/\s*[—–→·•]\s*/g, ', ').replace(/&/g, nl ? ' en ' : ' y ');
  text = text.replace(/(^|[.!?:]\s|\s)-\s+/g, (_all, before: string) => (/\S/.test(before) || !before ? before : ', '));
  for (const [from, to] of ABBREVIATIONS[language]) text = text.replace(from, to);
  text = text.replace(/(?<=\S)@(?=\S)/g, nl ? ' apenstaartje ' : ' arroba ').replace(/(?<=[\p{L}\d])\.(?=\p{Ll}{2,}(?![\p{L}\d@]))/gu, nl ? ' punt ' : ' punto ');
  text = text.replace(/(\d|\p{Lu}-)([A-Z])(?![\p{L}\d])/gu, (_all, before: string, letter: string) => `${before.replace('-', '')} ${LETTERS[language][letter.charCodeAt(0) - 65]}`);
  text = text.replace(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/g, (all, d: string, m: string, y: string) => (Number(m) >= 1 && Number(m) <= 12 && Number(d) >= 1 && Number(d) <= 31 ? (nl ? `${numberWords(Number(d), 'nl')} ${MONTHS.nl[Number(m) - 1]} ${numberWords(Number(y), 'nl')}` : `${d === '1' || d === '01' ? 'uno' : numberWords(Number(d), 'es')} de ${MONTHS.es[Number(m) - 1]} de ${numberWords(Number(y), 'es')}`) : all));
  text = text.replace(/\b\d+(?:\.\d+){2,}\b/g, (all) => (/^\d{1,3}(?:\.\d{3})+$/.test(all) ? all : all.replace(/\./g, nl ? ' punt ' : ' punto '))).replace(/(\d)\/(\d)/g, nl ? '$1 van $2' : '$1 de $2').replace(/(\d)-(?=\d)/g, '$1 ').replace(/(^|\s)-(?=\d)/g, nl ? '$1min ' : '$1menos ');
  text = text.replace(/\b([01]?\d|2[0-3]):([0-5]\d)(?!\d|:\d)(?:\s?(?:h|horas|uur|u)\b)?/g, (_all, h: string, m: string) => clock(Number(h), Number(m), language)).replace(/\b([01]?\d|2[0-3])\.([0-5]\d)\s?(?:h|horas|uur|u)\b/g, (_all, h: string, m: string) => clock(Number(h), Number(m), language));
  text = text.replace(new RegExp(`€\\s?(${NUMBER})|(${NUMBER})\\s?(?:€|EUR\\b|euros?\\b)`, 'g'), (_all, a?: string, b?: string) => money((a ?? b)!, language));
  text = text.replace(new RegExp(`(${NUMBER})\\s?%`, 'g'), (_all, n: string) => `${amount(n, language)} ${nl ? 'procent' : 'por ciento'}`);
  if (!nl) text = text.replace(/\b(\d{1,2})\.?([ºª])/g, (all, n: string, g: string) => (Number(n) >= 1 && Number(n) <= 10 ? ORDINALS[Number(n) - 1] + (g === 'ª' ? 'a' : 'o') : all.replace(/\D/g, '')));
  for (const [unit, word] of UNITS[language]) text = text.replace(new RegExp(`(?<![\\d.,])(${NUMBER})\\s?${unit}(?![\\p{L}\\d/])`, 'gu'), (_all, n: string) => (parts(n).whole === 1 && !parts(n).rest ? `${nl ? 'één' : word === 'horas' ? 'una' : 'un'} ${nl ? word : word.replace(/s(?=\s|$)/g, '')}` : `${amount(n, language, word.split(' ')[0])} ${word}`));
  text = text.replace(/(?<![\p{L}\d])(\+?\d[\d ]{6,}\d)(?![\d.,]*\d)/gu, (all) => (/^\+|^0/.test(all) || all.replace(/\D/g, '').length > 9 || / /.test(all.trim()) ? phone(all, language) : all));
  text = text.replace(new RegExp(`(?<![\\p{L}\\d])(${NUMBER})(?!\\d)(?:(\\s)(\\p{L}+))?`, 'gu'), (_all, n: string, gap?: string, next?: string) => `${amount(n, language, next)}${gap ?? ''}${next ?? ''}`);
  text = text.replace(/(\p{L})(\d+)/gu, (_all, letter: string, n: string) => `${letter} ${numberWords(Number(n), language)}`).replace(/\+/g, nl ? ' plus ' : ' más ').replace(/=/g, nl ? ' is ' : ' es ').replace(/\s\/\s|\//g, ' ');
  return aloud(text, language, names).replace(/\s+/g, ' ').replace(/\s+([.,;:!?])/g, '$1').replace(/([.,;:!?])(?:\s*[,;:])+/g, '$1').replace(/^[\s.,;:]+/, '').trim();
}

const COMMON: Readonly<Record<VoiceLanguage, RegExp>> = {
  es: /(?<!\p{L})(?:el|la|los|las|que|y|por|para|con|una|un|del|al|se|tu|te|es|son|muy|está|más|qué|hola|gracias|tienes|hay)(?!\p{L})|[ñ¿¡]/giu,
  nl: /(?<!\p{L})(?:het|een|van|ik|je|jij|niet|dat|zijn|met|voor|op|naar|wat|hoe|ook|bij|nog|wel|hallo|dank|hebt|heb|jouw|deze|wij|uur|en)(?!\p{L})|ij|oe/giu,
};
/** ¿En qué idioma está escrito? Ante la duda, el de la voz. */
export function languageOf(text: string, usual: VoiceLanguage): VoiceLanguage {
  const es = text.match(COMMON.es)?.length ?? 0, nl = text.match(COMMON.nl)?.length ?? 0;
  return nl >= 2 && nl > es * 2 ? 'nl' : es >= 2 && es > nl * 2 ? 'es' : usual;
}
