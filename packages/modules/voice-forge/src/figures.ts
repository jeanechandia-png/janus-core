/** Cifras en palabras, como las diría una persona: cantidades, horas, fechas, precios, tramos, medidas y teléfonos. Español y neerlandés. */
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
const WEEK: Readonly<Record<VoiceLanguage, string[]>> = { es: 'lunes martes miércoles jueves viernes sábado domingo'.split(' '), nl: 'maandag dinsdag woensdag donderdag vrijdag zaterdag zondag'.split(' ') };
const SHORT_DAY = { es: 'lun|mar|mi[eé]|jue|vie|s[aá]b|dom', nl: 'ma|di|wo|do|vr|za|zo' }, SHORT_MONTH = { es: 'ene|feb|mar|abr|may|jun|jul|ago|sept?|oct|nov|dic', nl: 'jan|feb|mrt|apr|mei|jun|jul|aug|sept?|okt|nov|dec' };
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
/** El 1 suelto es «één»: con «een» el motor dice el artículo y «21» suena a «2n». */
const loose = (n: number): string => (n === 1 ? 'één' : dutch(n));
function dutch(n: number): string {
  if (n < 20) return NL_LOW[n]!;
  if (n < 100) { const one = n % 10; return one ? `${NL_LOW[one]}${/e$/.test(NL_LOW[one]!) ? 'ën' : 'en'}${NL_TENS[Math.floor(n / 10)]}` : NL_TENS[n / 10]!; }
  if (n < 1000) { const h = Math.floor(n / 100); return (h === 1 ? 'honderd' : `${NL_LOW[h]}honderd`) + (n % 100 ? dutch(n % 100) : ''); }
  if (n < 1e6) { const k = Math.floor(n / 1000); return (k === 1 ? 'duizend' : `${dutch(k)}duizend`) + (n % 1000 ? ` ${loose(n % 1000)}` : ''); }
  return `${loose(Math.floor(n / 1e6))} miljoen` + (n % 1e6 ? ` ${loose(n % 1e6)}` : '');
}
/** Número entero en palabras, hasta 999 millones; más allá, cifra a cifra. */
export function numberWords(value: number, language: VoiceLanguage): string {
  const n = Math.abs(Math.trunc(value)); if (n > 999_999_999) return digits(String(n), language);
  return (value < 0 ? (language === 'nl' ? 'min ' : 'menos ') : '') + (language === 'nl' ? loose(n) : spanish(n));
}
const digits = (text: string, language: VoiceLanguage) => [...text.replace(/\D/g, '')].map((d) => numberWords(Number(d), language)).join(' ');
/** Un teléfono se entiende mejor de dos en dos. */
const phone = (text: string, language: VoiceLanguage) => (text.replace(/\D/g, '').match(/\d{3}$|\d{2}(?=\d{2}|$|\d{3}$)|\d+/g) ?? []).map((pair) => digits(pair, language)).join(', ');
const FEMININE = /(?:as?|i[oó]n(?:es)?|dad(?:es)?|tud(?:es)?)$|^(?:vez|veces|noches?|tardes?|clases?|llaves?|calles?|manos?|fotos?|luz|luces|voz|voces|imagen|im[aá]genes|orden|[oó]rdenes)$/i;
const MASCULINE = /^(?:d[ií]as?|problemas?|programas?|temas?|sistemas?|mapas?|idiomas?|planetas?|esquemas?|avi[oó]n(?:es)?|cami[oó]n(?:es)?|guardias?|gigas?|megas?)$/i;

/** Tras estas palabras el número va suelto: «del uno al cinco», no «del un al cinco». */
const LINK = /^(?:y|e|o|u|a|al|de|del|en|con|por|para|que|es|son|ni|más|menos|entre|hasta|sobre|sin|se|la|el|los|las|lo|punto)$/i;
/** «1.250,50», «1250.5», «3,5» → parte entera y decimales. En Europa el punto separa miles y la coma, decimales. */
function parts(text: string): { whole: number; rest: string } {
  const clean = text.replace(/[ \u00a0\u202f]/g, ''), grouped = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(clean), [whole = '0', rest = ''] = (grouped ? clean.replace(/\./g, '') : clean).split(/[.,]/);
  return { whole: Number(whole), rest };
}
function amount(text: string, language: VoiceLanguage, next = ''): string {
  const { whole, rest } = parts(text); let said = numberWords(whole, language);
  if (rest) return `${said} ${language === 'nl' ? 'komma' : 'coma'} ${/^0/.test(rest) || rest.length > 3 ? digits(rest, language) : numberWords(Number(rest), language)}`;
  if (/^0\d/.test(text)) return digits(text, language); // «0042» es un código, no cuarenta y dos
  if (language === 'es' && next && !LINK.test(next)) said = (FEMININE.test(next) && !MASCULINE.test(next) ? said.replace(/uno$/, 'una').replace(/([cn])ientos\b(?! millones)/g, '$1ientas') : short(said)) + (whole >= 1e6 && whole % 1e6 === 0 ? ' de' : '');
  return said;
}
/** Moneda, monedas, céntimo, céntimos. */
const CASH: Readonly<Record<VoiceLanguage, Readonly<Record<'€' | '$', readonly [string, string, string, string]>>>> = {
  es: { '€': ['euro', 'euros', 'céntimo', 'céntimos'], $: ['dólar', 'dólares', 'centavo', 'centavos'] }, nl: { '€': ['euro', 'euro', 'cent', 'cent'], $: ['dollar', 'dollar', 'cent', 'cent'] },
};
function money(text: string, language: VoiceLanguage, coin: '€' | '$' = '€', scale = ''): string {
  const { whole, rest } = parts(text), cents = rest ? Number(rest.padEnd(2, '0').slice(0, 2)) : 0, [one, many, penny, pennies] = CASH[language][coin];
  if (scale) return `${short(amount(text, language))} ${scale}${language === 'es' && !/^mil$/i.test(scale) ? ' de' : ''} ${many}`; // «$1.200 millones»
  if (rest.length > 2) return `${amount(text, language)} ${many}`; // un cambio de moneda: «0,0055 euros» no son cero euros
  if (language === 'nl') return !whole && cents ? `${numberWords(cents, 'nl')} ${penny}` : `${numberWords(whole, 'nl')} ${one}${cents ? ` ${numberWords(cents, 'nl')}` : ''}`;
  const main = `${short(numberWords(whole, 'es'))}${whole >= 1e6 && whole % 1e6 === 0 ? ' de' : ''} ${whole === 1 ? one : many}`, small = `${short(numberWords(cents, 'es'))} ${cents === 1 ? penny : pennies}`;
  return !cents ? main : !whole ? small : `${main} con ${numberWords(cents, 'es')}`;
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
export const LETTERS: Readonly<Record<VoiceLanguage, readonly string[]>> = {
  es: 'a,be,ce,de,e,efe,ge,hache,i,jota,ka,ele,eme,ene,o,pe,cu,erre,ese,te,u,uve,uve doble,equis,i griega,zeta'.split(','),
  nl: 'aa,bee,see,dee,ee,ef,gee,haa,ie,jee,kaa,el,em,en,oo,pee,kuu,er,es,tee,uu,vee,wee,iks,ij,zet'.split(','),
};
const ORDINALS = 'primer segund tercer cuart quint sext séptim octav noven décim'.split(' ');
/** Orden en neerlandés: derde, achtste, twintigste. */
function dutchNth(n: number): string {
  const said = dutch(n), last = n % 100; if (last === 1) return said.replace(/een$/, 'eerste'); if (last === 3) return said.replace(/drie$/, 'derde');
  return said + (last === 8 || last >= 20 || !last ? 'ste' : 'de');
}
/** Cifra con sus miles y sus decimales, y las palabras que la multiplican. */
const SCALE = 'mil|mill[oó]n(?:es)?|miljoen|miljard';
const NUMBER = '\\d{1,3}(?:[.\\u00a0\\u202f]\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?';
/** Detrás de un precio o una cantidad: «100 €/mes». */
const PER: Readonly<Record<VoiceLanguage, Readonly<Record<string, string>>>> = {
  es: { mes: 'al mes', año: 'al año', día: 'al día', dia: 'al día', semana: 'por semana', hora: 'por hora', h: 'por hora', persona: 'por persona', noche: 'por noche', unidad: 'por unidad', ud: 'por unidad', usuario: 'por usuario', kilo: 'por kilo', kg: 'por kilo', litro: 'por litro', l: 'por litro' },
  nl: { maand: 'per maand', mnd: 'per maand', jaar: 'per jaar', dag: 'per dag', week: 'per week', uur: 'per uur', u: 'per uur', persoon: 'per persoon', nacht: 'per nacht', stuk: 'per stuk', kilo: 'per kilo', kg: 'per kilo', liter: 'per liter', l: 'per liter' },
};
const DAY_BEFORE = /(?:^|[\s(])(?:el|d[ií]a|del|al|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|op|maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag),?\s+$/i, NOT_DAY = /^\s?(?:[%€$°]|(?:h|horas|uur|u|min|euros?|de)(?!\p{L}))/u;
/** «Paso 1/2» cuenta pasos; «1/2 taza» es media taza. */
const COUNTER = /(?:paso|p[aá]g(?:ina|\.)?|parte|cap[ií]tulo|episodio|foto|fase|etapa|nivel|ronda|stap|pagina|deel|hoofdstuk|aflevering|niveau|ronde)\s+$/i;
/** «10.30» es una hora detrás de «a las» u «om», salvo que lo que siga sea una medida: «van 2.50 tot 3.50 euro». */
const MEASURE = '(?:%|€|\\$|(?:euros?|dollars?|d[oó]lares|km|kg|cm|mm|ml|m|g|l|mil|millones|miljoen|miljard|procent|por ciento|grados|graden|kilos?|metros?|meter|kil[oó]metros|kilometer|litros?|liter|gram(?:os)?)(?!\\p{L}))', NOT_TIME = `(?!\\d|[.,]\\d|\\s?${MEASURE}|\\s(?:tot|en|a|y)\\s(?:las?\\s)?[\\d.,]+\\s?${MEASURE})`;
const HOUR = '([01]?\\d|2[0-3])';

/** Días y meses abreviados, enteros: «sáb 27 dic», «ma t/m vr», «L-V». Solo en una fecha o en un tramo: sueltos son palabras («mar», «do»). */
function unshorten(input: string, language: VoiceLanguage): string {
  const day = SHORT_DAY[language], month = SHORT_MONTH[language], full = (options: string, names: string[], word: string) => names[options.split('|').findIndex((one) => new RegExp(`^${one}$`, 'i').test(word))]!, on = (word: string) => full(day, WEEK[language], word), alone = (inner: string) => `(?<![\\p{L}\\d])${inner}(?![\\p{L}\\d])`;
  return input.replace(/(?<![\p{L}\d])L\s?[-–]\s?([VSD])(?![\p{L}\d])/gu, (all, to: string) => (language === 'es' ? `lunes a ${WEEK.es['VSD'.indexOf(to) + 4]}` : all))
    .replace(new RegExp(alone(`(${day})\\.?\\s?(t/m|[-–]|${language === 'nl' ? 'tot(?: en met)?' : 'a'})\\s?(${day})`), 'giu'), (_all, a: string, link: string, b: string) => `${on(a)} ${language === 'es' ? 'a' : /^tot$/i.test(link) ? 'tot' : 'tot en met'} ${on(b)}`)
    .replace(new RegExp(`(?<![\\p{L}\\d])(${day})\\.?,?\\s(?=\\d{1,2}(?:[-/]\\d{1,2}(?!\\d)|\\s(?:de\\s)?(?:${month}|${MONTHS[language].join('|')})(?!\\p{L})))`, 'giu'), (_all, a: string) => `${on(a)} `)
    .replace(new RegExp(`(?<=(?<![\\d.,/-])\\d{1,2})\\s(?:de\\s)?(${month})(?![\\p{L}\\d])(?:\\.(?=\\s[\\p{Ll}\\d]))?(?:\\s(?:de\\s)?(\\d{4})(?!\\d))?`, 'giu'), (_all, m: string, y?: string) => { const of = language === 'es' ? ' de ' : ' '; return `${of}${full(month, MONTHS[language], m)}${y ? of + y : ''}`; });
}

/** Fechas, fracciones y tramos, antes de leer las cifras sueltas: «27/12», «1/2 taza», «10:00-11:30», «10-20 €». */
function spans(input: string, language: VoiceLanguage): string {
  const nl = language === 'nl', real = (d: string, m: string) => Number(d) >= 1 && Number(d) <= 31 && Number(m) >= 1 && Number(m) <= 12;
  const date = (d: string, m: string, y = '') => { const day = Number(d), year = y && numberWords(Number(y) + (y.length === 2 ? 2000 : 0), language); return nl ? `${numberWords(day, 'nl')} ${MONTHS.nl[Number(m) - 1]}${year && ` ${year}`}` : `${numberWords(day, 'es')} de ${MONTHS.es[Number(m) - 1]}${year && ` de ${year}`}`; };
  const dated = (all: string, at: number, whole: string) => DAY_BEFORE.test(whole.slice(0, at)) && !NOT_DAY.test(whole.slice(at + all.length));
  const link = (at: number, whole: string, time = false) => { const before = whole.slice(0, at), among = /(?:^|\s)(?:entre|tussen)(\s+las?)?\s+$/i.exec(before); return among ? (nl ? ' en ' : time && among[1] ? ' y las ' : ' y ') : nl ? ' tot ' : /(?:^|\s)(?:del|d[ií]as)\s+$/i.test(before) ? ' al ' : ' a '; };
  return input
    .replace(/\b(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?Z?)?(?![\d-])/g, (all, y: string, m: string, d: string, time?: string) => (real(d, m) ? date(d, m, y) + (time ? `, ${time}` : '') : all))
    .replace(/(?<![\d/.-])(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})(?!\d|[/.-]\d)/g, (all, d: string, gap: string, m: string, y: string) => (real(d, m) && (gap !== '.' || y.length === 4) ? date(d, m, y) : all))
    .replace(/(?<![\d/.,-])([123])\/([234])\s+(\p{L}+)/gu, (all, n: string, of: string, word: string, at: number, whole: string) => {
      if (COUNTER.test(whole.slice(0, at)) || dated(all.slice(0, 3), at, whole)) return all;
      const unit = UNITS[language].find(([sign]) => sign === word)?.[1], noun = unit ? (nl ? unit : unit.replace(/s$/, '')) : word, part = /^partes?$/.test(noun), link = noun === 'de' || part ? '' : 'de ';
      switch (`${n}/${of}`) {
        case '1/2': return nl ? (noun === 'van' ? 'de helft van' : `een ${/(?:je|uur)$/.test(noun) ? 'half' : 'halve'} ${noun}`) : noun === 'de' ? 'la mitad de' : `${FEMININE.test(noun) && !MASCULINE.test(noun) ? 'media' : 'medio'} ${noun}`;
        case '1/4': return nl ? `een kwart ${noun}` : `${part ? 'una cuarta' : 'un cuarto'} ${link}${noun}`;
        case '3/4': return nl ? `driekwart ${noun}` : `${part ? 'tres cuartas' : 'tres cuartos'} ${link}${noun}`;
        case '1/3': return nl ? (noun === 'van' ? 'een derde van' : all) : link ? all : `${part ? 'una tercera' : 'un tercio'} ${noun}`;
        case '2/3': return nl ? (noun === 'van' ? 'twee derde van' : all) : link ? all : `${part ? 'dos terceras' : 'dos tercios'} ${noun}`;
        default: return all;
      }
    })
    .replace(/(?<=\bvan\s)(\d{1,2})-(\d{1,2})\s(tot(?:\sen\smet)?)\s(\d{1,2})-(\d{1,2})(?![\d-])/gi, (all, d: string, m: string, until: string, d2: string, m2: string) => (nl && real(d, m) && real(d2, m2) ? `${date(d, m)} ${until} ${date(d2, m2)}` : all))
    .replace(/(?<![\d/.,-])(\d{1,2})([/-])(\d{1,2})(?!\d|[/.,-]\d)/g, (all, a: string, gap: string, b: string, at: number, whole: string) => {
      if (all !== '24/7' && real(a, b) && !COUNTER.test(whole.slice(0, at)) && (Number(a) > 12 && (nl || gap === '/') ? !NOT_DAY.test(whole.slice(at + all.length)) : dated(all, at, whole))) return date(a, b);
      return gap === '-' ? all : `${a}${all === '24/7' ? ' ' : nl ? ' van ' : ' de '}${b}`;
    })
    .replace(new RegExp(`(?<![\\d:.,-])${HOUR}:([0-5]\\d)\\s?[-–]\\s?${HOUR}:([0-5]\\d)(?![\\d:])(?:\\s?(?:h|horas|uur|u)\\b)?`, 'g'), (...found: unknown[]) => { const [, h, m, h2, m2, at, whole] = found as [string, string, string, string, string, number, string]; return `${clock(Number(h), Number(m), language)}${link(at, whole, true)}${clock(Number(h2), Number(m2), language)}`.replace(/ en punto/g, ''); })
    .replace(new RegExp(`(?<![\\p{L}\\d.,:/-])([€$]\\s?)?(${NUMBER})(\\s?[€$%])?[-–](?:[€$]\\s?)?(${NUMBER})(?!\\d|[:/.,-]\\d)`, 'gu'), (all, coin: string | undefined, a: string, sign: string | undefined, b: string, at: number, whole: string) => {
      const from = parts(a).whole, to = parts(b).whole, code = /^0\d/.test(a) || /^0\d/.test(b) || (/^\d{5,}$/.test(b) && a.length < b.length) || (from >= to && (nl || a.length > 2)); // «06-12345678», «2026-001» y «4821-33» no son un tramo
      if (code) return `${coin ?? ''}${a}${sign ?? ''} ${b}`;
      const tail = coin ?? sign ?? ''; return `${a}${link(at, whole)}${b}${tail && !/^\s?[€$%]/.test(whole.slice(at + all.length)) ? ` ${tail.trim()}` : ''}`;
    });
}

/** Todas las cifras de una frase, en palabras. */
export function sayFigures(input: string, language: VoiceLanguage): string {
  const nl = language === 'nl', dot = nl ? ' punt ' : ' punto ', said = (n: string) => digits(n, language), hour = (h: string, m: string) => clock(Number(h), Number(m), language);
  // Como se escribe no es como se dice: «+31 (0)6», «10 000 €», «25,-», «100 €/mes».
  let text = unshorten(input, language).replace(/(\+\d{1,3})\s?\(0\)\s?/g, '$1 ').replace(/\((\+\d{1,3})\)/g, '$1').replace(/(?<![\d.,])\d{1,3}(?: \d{3})+(?=\s?(?:[€$]|euros?\b))/g, (all) => all.replace(/ /g, '')).replace(/(\d),--?(?!\d)/g, '$1');
  text = text.replace(/(\d)\s-\s(?=[\d.,]+\s*=)/g, nl ? '$1 min ' : '$1 menos ').replace(/(\d)\s?\/\s?(?=[\d.,]+\s*=)/g, nl ? '$1 gedeeld door ' : '$1 entre ');
  text = text.replace(new RegExp(`(?<=[\\d€$])\\s?/\\s?(${Object.keys(PER[language]).join('|')})(?!\\p{L})`, 'gu'), (_all, word: string) => ` ${PER[language][word]}`);
  text = spans(text, language).replace(/\s*[—–→·•]\s*/g, ', ').replace(/&/g, nl ? ' en ' : ' y ').replace(/(^|[.!?:]\s|\s)-\s+/g, (_all, before: string) => (/\S/.test(before) || !before ? before : ', '));
  text = text.replace(/(?<=\S)@(?=\S)/g, nl ? ' apenstaartje ' : ' arroba ').replace(/(?<=[\p{L}\d])\.(?=\p{Ll}{2,}(?![\p{L}\d@]))/gu, dot);
  text = text.replace(/(\d|\p{Lu}-)([A-Z])(?![\p{L}\d])/gu, (_all, before: string, letter: string) => `${before.replace('-', '')} ${LETTERS[language][letter.charCodeAt(0) - 65]}`);
  // Versiones y direcciones de red: «v2.5», «versión 3.10» y «192.168.1.10» llevan puntos, no comas.
  text = text.replace(/(?<=versi[oóe]n?\s)v(?=\d)/giu, '').replace(/(?<![\p{L}\d])v(?=\d)/gu, nl ? 'versie ' : 'versión ').replace(/(?<=versi[oóe]n?\s)\d+(?:\.\d+)+(?![\d,])/giu, (all) => all.replace(/\./g, dot));
  text = text.replace(/(?<![\d.])\d+(?:\.\d+){2,}(?!\d)/g, (all) => (/^\d{1,3}(?:\.\d{3})+$/.test(all) ? all : all.replace(/\./g, dot)));
  text = text.replace(/(\d)\/(\d)/g, nl ? '$1 van $2' : '$1 de $2').replace(/(\d)-(?=\d)/g, '$1 ').replace(/([€$])\s?-\s?(?=\d)/g, '-$1').replace(/(^|[\s(:])-(?=[€$]?\s?\d)/g, nl ? '$1min ' : '$1menos ');
  text = text.replace(/(\d)\s?[x×]\s?(?=\d)/g, (_all, n: string, at: number, whole: string) => `${n} ${!nl ? 'por' : /^[^.;!?]*=/.test(whole.slice(at)) ? 'keer' : 'bij'} `).replace(/(?<![\d.,])(\d+)\s?[x×](?![\p{L}\d])/gu, (_all, n: string) => (nl ? `${n} keer` : n === '1' ? 'una vez' : `${n} veces`));
  // Horas y duraciones: «8:45», «a las 17.45», «1h30».
  text = text.replace(new RegExp(`(?<![\\d:])${HOUR}:([0-5]\\d)(?!\\d|:\\d)(?:\\s?(?:h|horas|uur|u)\\b)?`, 'g'), (_all, h: string, m: string) => hour(h, m)).replace(new RegExp(`\\b${HOUR}\\.([0-5]\\d)\\s?(?:h|horas|uur|u)\\b`, 'g'), (_all, h: string, m: string) => hour(h, m)).replace(/(\d):(?=\d)/g, '$1 ');
  text = text.replace(new RegExp(`(?<=\\b(?:${nl ? 'om|van|tot|vanaf|rond|v[oó][oó]r|tussen|na' : 'las?'})\\s)${HOUR}\\.([0-5]\\d)${NOT_TIME}`, 'gu'), (_all, h: string, m: string) => hour(h, m)); if (nl) text = text.replace(new RegExp(`(?<![\\d.,])${HOUR}\\.([0-5]\\d)(?=\\stot\\s)${NOT_TIME}`, 'gu'), (_all, h: string, m: string) => hour(h, m));
  text = text.replace(nl ? /\b(\d{1,2})\s?u\s?([0-5]\d)(?!\d)/g : /\b(\d{1,2})\s?h\s?([0-5]\d)(?!\d)(?:\s?min\b)?/g, (_all, h: string, m: string, at: number, whole: string) => {
    if (nl || /\blas?\s$/i.test(whole.slice(0, at))) return hour(h, m);
    return `${Number(h) === 1 ? 'una hora' : `${numberWords(Number(h), 'es').replace(/uno$/, 'una')} horas`}${Number(m) ? ` y ${m === '30' ? 'media' : `${short(numberWords(Number(m), 'es'))} minutos`}` : ''}`;
  });
  if (!nl) text = text.replace(/(?<=\b(?:a|de|desde|hasta|sobre|hacia|entre)\slas?\s)(1|21)(?![\d.,:/])/gi, (n) => (n === '1' ? 'una' : 'veintiuna'));
  // Dinero y porcentajes. «$1,234.56» viene escrito a la americana.
  text = text.replace(/\$\s?\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?(?!\d)/g, (all) => all.replace(/,/g, '').replace('.', ','));
  text = text.replace(new RegExp(`(?:US)?([€$])\\s?(${NUMBER})(?:\\s(${SCALE})(?!\\p{L}))?|(${NUMBER})(?:\\s(${SCALE}))?\\s?(€|(?:US)?\\$|EUR\\b|euros?\\b|USD\\b|d[oó]lares\\b|dollars?\\b)`, 'gu'), (_all, coin?: string, n?: string, scale?: string, n2?: string, scale2?: string, coin2?: string) => money((n ?? n2)!, language, (coin ?? (/^(?:€|e)/i.test(coin2!) ? '€' : '$')) as '€' | '$', scale ?? scale2 ?? ''));
  text = text.replace(new RegExp(`(${NUMBER})\\s?%`, 'g'), (_all, n: string) => `${amount(n, language)} ${nl ? 'procent' : 'por ciento'}`);
  text = nl ? text.replace(/(?<![\p{L}\d.,])(\d{1,3})(?:ste|de|e)(?!\p{L})/gu, (_all, n: string) => dutchNth(Number(n)))
    : text.replace(/\b(\d{1,2})\.?([ºª]|er(?!\p{L})|[rdtmvn]?[oa](?!\p{L}))/gu, (all, n: string, end: string) => { const at = Number(n); return at >= 1 && at <= 10 ? ORDINALS[at - 1] + (end === 'er' ? '' : /[ªa]$/.test(end) ? 'a' : 'o') : /[ºª]/.test(end) ? n : all; }).replace(/(\d{3})º/g, '$1 grados');
  // Un código, o el 112, se dice cifra a cifra; un año no es un código.
  text = text.replace(/(?<=\b(?:c[oó]digo|clave|pin|code|pincode)\b[^\d\n]{0,12})(?!(?:19|20)\d\d(?!\d))\d{4,8}(?!\d|[.,]\d)/gi, said).replace(/(?<=\b(?:al|el|bel|naar)\s)112(?!\d|[.,]\d)/gi, said);
  for (const [unit, word] of UNITS[language]) text = text.replace(new RegExp(`(?<![\\d.,])(${NUMBER})\\s?${unit}(?![\\p{L}\\d/])`, 'gu'), (_all, n: string) => (parts(n).whole === 1 && !parts(n).rest ? `${nl ? 'één' : word === 'horas' ? 'una' : 'un'} ${nl ? word.replace('graden', 'graad').replace('minuten', 'minuut').replace('seconden', 'seconde') : word.replace(/s(?=\s|$)/g, '')}` : `${amount(n, language, word.split(' ')[0])} ${word}`));
  text = text.replace(/(?<![\p{L}\d])(\+?\d[\d ]{6,}\d)(?![\d.,]*\d)/gu, (all) => (/^\+|^0/.test(all) || all.replace(/\D/g, '').length > 9 || / /.test(all.trim()) ? phone(all, language) : all));
  text = text.replace(new RegExp(`(?<![\\p{L}\\d])(${NUMBER})(?!\\d)(?:(\\s)(\\p{L}+)|(?=(\\p{L})))?`, 'gu'), (_all, n: string, gap?: string, next?: string, glued?: string) => `${amount(n, language, next)}${gap ?? (glued ? ' ' : '')}${next ?? ''}`);
  return text.replace(/(\p{L})(\d+)(?=(\p{L})?)/gu, (_all, letter: string, n: string, after?: string) => `${letter} ${numberWords(Number(n), language)}${after ? ' ' : ''}`).replace(/\+/g, nl ? ' plus ' : ' más ').replace(/=/g, nl ? ' is ' : ' es ').replace(/\s\/\s|\//g, ' ');
}
