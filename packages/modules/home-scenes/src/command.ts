/**
 * Órdenes del titular sobre su casa, por voz o texto. Puro: decide QUÉ hacer; el anfitrión lo ejecuta.
 * Solo reconoce órdenes que empiezan por un verbo y nombran la casa, para no interceptar trabajo sobre webs o productos.
 */
import { parseIntent, SCENES, type SceneId } from './index.js';

export type ThingKind = 'light' | 'plug' | 'fan' | 'heater' | 'thermostat' | 'camera' | 'tv' | 'other';
export interface Thing { id: string; name: string; room: string; kind: ThingKind; tags?: string[] }
export interface ThingAction { deviceId: string; cmd: 'on' | 'off' | 'setTemp' | 'stepTemp' | 'brightness'; value?: number }
export type TvKey = 'on' | 'off' | 'volumeUp' | 'volumeDown' | 'mute' | 'play' | 'pause' | 'stop' | 'next' | 'previous' | 'home' | 'ps5' | 'hdmi1' | 'hdmi2' | 'hdmi3' | 'hdmi4' | 'youtube' | 'netflix';
export type HomeOrder =
  | { type: 'scene'; scene: SceneId }
  | { type: 'devices'; actions: ThingAction[]; names: string[] }
  | { type: 'tv'; key: TvKey; times: number }
  | { type: 'camera'; deviceId: string; name: string }
  /** Pregunta por el estado. `ids`: solo esos aparatos; `want`: preguntó si están encendidos o apagados. */
  | { type: 'status'; ids?: string[]; want?: 'on' | 'off' }
  | { type: 'unconnected'; what: 'casa' | 'tv' }
  /** `pick`: lo que haría con cada candidato; si solo uno está en el estado contrario, no hace falta preguntar. */
  | { type: 'ask'; message: string; pick?: ThingAction[] };

const norm = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[¿?¡!«»".;:,]+(?=\s|$)|[¿¡«"]/g, ' ').replace(/\s+/g, ' ').trim();
const LEAD = /^(?:(?:hola|oye|hey|ok|vale)\s+)?(?:janus\s+)?(?:por favor\s+)?(?:(?:me )?(?:puedes|podrias|ve a|vas a)\s+|(?:quiero|necesito|quisiera|me gustaria) que (?:me )?)?/;
const TAIL = /(?:\s+(?:janus|por favor|ahora(?: mismo)?|ya|gracias))+$/;
const ON = /^(?:enciende(?:me)?|encender|enciendas?|prende(?:me)?|prender|prendas?|activa(?:r)?|actives|conecta(?:r)?|conectes|pon(?:me|er)?|pongas?)\b/;
const OFF = /^(?:apaga(?:me|r)?|apagues?|quita(?:me|r)?|quites|desactiva(?:r)?|desactives|desconecta(?:r)?|desconectes)\b/;
const SHIFT = /^(?:sube(?:me|le)?|subir|subas|baja(?:me|le)?|bajar|bajes|ajusta(?:r)?|ajustes|cambia(?:r)?|cambies)\b/;
const LOOK = /^(?:muestra(?:me)?|ensena(?:me)?|abre(?:me)?|abrir|ver|mira)\b/;
/** Un «más tarde» no se ejecuta ahora: de la hora se encarga quien programa las órdenes. */
const LATER = /\b(?:en|dentro de) (?:\d+|un|una|dos|tres|cinco|diez|quince|veinte|treinta|media) (?:minutos?|horas?|h|min)\b|\ba las? \d{1,2}(?::\d{2})?\b(?!\s*(?:%|por ciento|grados))|\b(?:manana|pasado manana|todos los dias|cada (?:dia|noche|manana))\b/;
/** Preguntas de estado: «¿están encendidas las luces?», «¿he dejado algo encendido?». */
const STATE = /\b(?:(encendid[oa]s?|prendid[oa]s?|puest[oa]s?)|apagad[oa]s?)\b/;
const ASKING = /^(?:(?:dime|mira|comprueba|sabes|quiero saber) )?(?:si )?(?:que|cual(?:es)?|cuant[oa]s?|esta|estan|hay|queda|quedan|sigue|siguen|tengo|(?:me )?he dejado|(?:me )?deje|la|las|el|los)\b/;
const ASK_FILLER = new Set('que cual cuales cuanto cuanta cuantos cuantas esta estan hay queda quedan sigue siguen tengo he dejado deje algo alguna alguno algun algunas algunos cosa cosas aparato aparatos dime mira comprueba sabes quiero saber si o no todavia aun se me ha han quedado temperatura grados a hace'.split(' '));
const NOT_HOME = /\b(?:web|webs|pagina|paginas|sitio|landing|landings|chatbox|chatboxes|dashboard|app|codigo|repositorio|campana|tienda|cliente|clientes|producto)\b/;
const NOUNS: Array<[RegExp, ThingKind[]]> = [
  [/\b(?:luz|luces|lampara|lamparas|bombilla|bombillas)\b/, ['light']],
  [/\bventilador(?:es)?\b/, ['fan']],
  [/\b(?:calefaccion|calefactor|radiador(?:es)?|estufa|termostato)\b/, ['heater', 'thermostat']],
  [/\bcamaras?\b/, ['camera']],
  [/\benchufes?\b/, ['plug']],
];
const FILLER = new Set(('la el los las un una de del en al a por favor mi mis con para que ya ahora todo toda todos todas grados grado ciento intensidad brillo y '
  + 'luz luces lampara lamparas bombilla bombillas ventilador ventiladores calefaccion calefactor radiador radiadores estufa termostato camara camaras enchufe enchufes temperatura casa').split(' '));
const words = (text: string) => norm(text).split(' ').filter(Boolean);
const same = (a: string, b: string) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b.replace(/s$/, '')) || b.startsWith(a.replace(/s$/, ''))));

/** Aparatos cuyo nombre, habitación o etiqueta contiene todas las palabras dichas. */
const matching = (things: readonly Thing[], wanted: string[]) => things.filter((thing) => {
  const have = [thing.name, thing.room, ...(thing.tags ?? [])].flatMap(words);
  return wanted.every((word) => have.some((token) => same(word, token)));
});
const kindOf = (thing: Thing): ThingKind => thing.kind === 'plug' && /ventilador/.test(norm([thing.name, ...(thing.tags ?? [])].join(' '))) ? 'fan'
  : thing.kind === 'plug' && /\b(?:luz|luces|lampara|navidad|arbol|terraza|ambiente)\b/.test(norm([thing.name, ...(thing.tags ?? [])].join(' '))) ? 'light' : thing.kind;

/** `last`: los aparatos de la orden anterior, para «apágalas» o «vuelve a encenderla». */
export function parseHomeOrder(raw: string, things: readonly Thing[], last: readonly string[] = []): HomeOrder | null {
  const text = norm(raw).replace(LEAD, '').replace(TAIL, '').trim();
  if (!text || text.length > 140 || NOT_HOME.test(text) || LATER.test(text)) return null;
  const again = text.match(/^(?:vuelve a )?(enciende|encender|prende|prender|apaga|apagar)l[aeo]s?(?: otra vez)?$/), those = things.filter((thing) => last.includes(thing.id));
  if (again && those.length) return { type: 'devices', names: those.map((thing) => thing.name), actions: those.map((thing) => ({ deviceId: thing.id, cmd: again[1]!.startsWith('apag') ? 'off' : 'on' })) };
  if (/^(?:ya )?(?:he llegado|llegue)(?: a casa| a la casa)?$|^(?:ya )?estoy en casa$/.test(text)) return scene('llegada', things);
  if (/^(?:me voy|salgo) de casa$/.test(text)) return scene('salida', things);
  if (/^(?:buenas noches|me voy a dormir)$/.test(text)) return things.length ? scene('buenas-noches', things) : null;
  if (/^(?:como esta (?:la|mi) casa|estado de (?:la|mi) casa|esta todo bien en casa)$/.test(text)) return things.length ? { type: 'status' } : { type: 'unconnected', what: 'casa' };
  const question = stateQuestion(text, things);
  if (question) return question;

  const off = OFF.test(text), on = !off && ON.test(text), shift = SHIFT.test(text), look = LOOK.test(text);
  const tv = tvOrder(text, { on, off, shift, look }, things);
  if (tv) return tv;
  const body = text.replace(ON, '').replace(OFF, '').replace(SHIFT, '').replace(LOOK, '').trim();
  const mode = body.match(/^(?:la |el )?(?:modo|escena)(?: de)? (\S+(?: \S+)?)$/);
  if (!on && !off && !shift && !look && !mode) return null;
  const noun = NOUNS.find(([pattern]) => pattern.test(body));
  const percent = body.match(/\b(\d{1,3})\s*(?:%|por ciento)/), degrees = percent ? null : body.match(/\b(\d{1,2}(?:[.,]\d)?)(?:\s*grados?)?\b/);
  const wanted = words(body.replace(/\d+(?:[.,]\d)?\s*%?/g, ' ')).filter((word) => !FILLER.has(word));

  const intent = parseIntent(text);
  if (off && /^(?:todo|todas las luces|todas|las luces)(?: (?:de|en) (?:la |mi )?casa)?$/.test(body)) return scene('todo-off', things);
  if (intent?.scene && /^navidad/.test(intent.scene) && (on || off)) return scene(off ? 'navidad-off' : 'navidad', things);
  if (mode && (on || body === text)) {
    const label = mode[1]!, ids = Object.keys(SCENES) as SceneId[];
    const found = ids.find((id) => norm(SCENES[id].label) === label || id === label) ?? (/^(?:noche|dormir|sueno)$/.test(label) ? 'buenas-noches' : undefined);
    if (found) return scene(found, things);
    if (things.length && !/^(?:oscuro|claro|avion|texto|voz)$/.test(label)) return { type: 'ask', message: `No tengo la escena «${label}». Tengo: ${ids.map((id) => SCENES[id].label).join(', ')}.` };
  }

  if (!noun) {
    // Sin decir «luz» o «ventilador» solo vale el nombre de un aparato que existe.
    if (!wanted.length || look || body.split(' ').length > 6) return /\btemperatura\b/.test(body) && degrees ? devices(['heater', 'thermostat'], []) : null;
    const named = matching(things, wanted).filter((thing) => !['camera', 'tv', 'other'].includes(thing.kind));
    return named.length ? act(named) : null;
  }
  if (!things.some((thing) => thing.kind !== 'tv')) return { type: 'unconnected', what: 'casa' };
  return devices(noun[1], wanted);

  function devices(kinds: ThingKind[], qualifier: string[]): HomeOrder {
    const pool = things.filter((thing) => kinds.includes(kindOf(thing)));
    if (!pool.length) return things.length ? { type: 'ask', message: 'No tengo ningún aparato de ese tipo conectado.' } : { type: 'unconnected', what: 'casa' };
    const found = qualifier.length ? matching(pool, qualifier) : pool;
    const options = pool.slice(0, 8).map((thing) => thing.name).join(', ');
    if (!found.length) return { type: 'ask', message: `No encuentro ese aparato. Tengo: ${options}.` };
    if (kinds[0] === 'camera') return found.length === 1 && (look || on) ? { type: 'camera', deviceId: found[0]!.id, name: found[0]!.name }
      : found.length === 1 ? act(found) : { type: 'ask', message: `¿Qué cámara? Tengo: ${options}.` };
    const plural = /\b(?:luces|lamparas|bombillas|ventiladores|radiadores|enchufes|todo|todas|todos|calefaccion)\b/.test(body);
    if (!qualifier.length && found.length > 1 && !plural) { const wish = act(found); return { type: 'ask', message: `¿Cuál? Tengo: ${options}.`, ...(wish.type === 'devices' && (on || off) && !degrees && !percent ? { pick: wish.actions } : {}) }; }
    if (!qualifier.length && kinds[0] === 'plug' && found.length > 1) return { type: 'ask', message: `Dime qué enchufe: ${options}.` };
    return act(found);
  }
  function act(found: readonly Thing[]): HomeOrder {
    const down = /^baja/.test(text), up = /^sub/.test(text);
    const actions = found.flatMap((thing): ThingAction[] => {
      const heat = thing.kind === 'heater' || thing.kind === 'thermostat';
      if (off) return [{ deviceId: thing.id, cmd: 'off' }];
      if (heat && degrees) return [{ deviceId: thing.id, cmd: 'setTemp', value: Math.min(28, Math.max(5, Number(degrees[1]!.replace(',', '.')))) }];
      if (heat && (up || down)) return [{ deviceId: thing.id, cmd: 'stepTemp', value: down ? -1 : 1 }];
      if (thing.kind === 'light' && percent) return [{ deviceId: thing.id, cmd: 'brightness', value: Math.min(100, Math.max(1, Number(percent[1]))) }];
      return on ? [{ deviceId: thing.id, cmd: 'on' }] : [];
    });
    return actions.length ? { type: 'devices', actions, names: found.map((thing) => thing.name) } : { type: 'ask', message: 'Dime cuánto; por ejemplo: «pon la calefacción a 21» o «pon la luz al 40 %».' };
  }
}

/** ¿Pregunta por la casa? Sin aparatos que coincidan no es asunto suyo («¿está puesta la campaña?»). */
function stateQuestion(text: string, things: readonly Thing[]): HomeOrder | null {
  const state = text.match(STATE), heat = !state && /\b(?:temperatura|grados)\b/.test(text) && /\b(?:casa|calefaccion|termostato|salon|dormitorio|habitacion|cuarto|cocina)\b/.test(text);
  if ((!state && !heat) || !(heat ? /^(?:dime )?(?:a )?(?:que|cuantos|cual)\b/ : ASKING).test(text)) return null;
  const noun = heat ? undefined : NOUNS.find(([pattern]) => pattern.test(text)), tv = /\b(?:tele|televisor|television|tv)\b/.test(text);
  const wanted = words(text.replace(STATE, ' ')).filter((word) => !FILLER.has(word) && !ASK_FILLER.has(word) && !/^(?:tele|televisor|television|tv)$/.test(word));
  const kinds: ThingKind[] | null = heat ? ['heater', 'thermostat'] : tv ? ['tv'] : noun?.[1] ?? null;
  const pool = things.filter((thing) => (kinds ? kinds.includes(kindOf(thing)) : thing.kind !== 'camera' && thing.kind !== 'other'));
  if (!kinds && wanted.length && !matching(pool, wanted).length) return null;
  if (tv && !pool.length) return { type: 'unconnected', what: 'tv' };
  if (!things.some((thing) => thing.kind !== 'tv') && !tv) return { type: 'unconnected', what: 'casa' };
  const found = wanted.length ? matching(pool, wanted) : pool;
  if (!found.length) return { type: 'ask', message: pool.length ? `No encuentro ese aparato. Tengo: ${pool.slice(0, 8).map((thing) => thing.name).join(', ')}.` : 'No tengo ningún aparato de ese tipo conectado.' };
  return { type: 'status', ids: found.map((thing) => thing.id), ...(state ? { want: state[1] ? 'on' as const : 'off' as const } : {}) };
}

function scene(id: SceneId, things: readonly Thing[]): HomeOrder {
  return things.some((thing) => thing.kind !== 'tv') ? { type: 'scene', scene: id } : { type: 'unconnected', what: 'casa' };
}

function tvOrder(text: string, verb: { on: boolean; off: boolean; shift: boolean; look: boolean }, things: readonly Thing[]): HomeOrder | null {
  const names = /\b(?:tele|televisor|television|tv)\b/.test(text), bar = /\bbarra(?: de sonido)?\b/.test(text);
  const console = /\b(?:play ?station|ps ?5|la play|play 5)\b/.test(text), hdmi = text.match(/\bhdmi ?([1-4])\b/), volume = /\bvolumen\b/.test(text);
  const quiet = /^(?:silencia|silenciar|mute)\b/.test(text) || (verb.off && /\b(?:sonido|volumen)\b/.test(text));
  const app = /^(?:\S+ )?(?:youtube|netflix)$/.test(text) && (verb.on || verb.look);
  if (!names && !bar && !console && !hdmi && !app && !(things.some((thing) => thing.kind === 'tv') && (volume || quiet))) return null;
  const play = /^(?:reproduce|continua|sigue)\b/.test(text), pause = /^(?:pausa|para|deten)\b/.test(text);
  let key: TvKey | null = null, times = 1;
  if (quiet) key = 'mute';
  else if (volume && (verb.shift || verb.on)) {
    key = /^baja/.test(text) ? 'volumeDown' : /^sub/.test(text) ? 'volumeUp' : null;
    if (!key) return { type: 'ask', message: 'Puedo subir o bajar el volumen paso a paso: «sube el volumen 5».' };
    times = Math.min(20, Math.max(1, Number(text.match(/\b(\d{1,2})\b/)?.[1] ?? 3)));
  } else if ((bar || names) && verb.shift && /^(?:sub|baja)/.test(text)) { key = /^baja/.test(text) ? 'volumeDown' : 'volumeUp'; times = 3; }
  else if (/\byoutube\b/.test(text) && !verb.off) key = 'youtube';
  else if (/\bnetflix\b/.test(text) && !verb.off) key = 'netflix';
  else if (console && !verb.off && (verb.on || verb.shift || verb.look)) key = 'ps5';
  else if (console && verb.off) return { type: 'ask', message: 'La PlayStation 5 no admite que otra app la apague. Con «Conexión de dispositivo HDMI» activada en la consola, se apaga al apagar la tele: dime «apaga la tele».' };
  else if (hdmi) key = `hdmi${hdmi[1]}` as TvKey;
  else if (pause) key = 'pause'; else if (play) key = 'play';
  else if (verb.off) key = 'off'; else if (verb.on) key = 'on';
  if (!key) return null;
  return things.some((thing) => thing.kind === 'tv') ? { type: 'tv', key, times } : { type: 'unconnected', what: 'tv' };
}
