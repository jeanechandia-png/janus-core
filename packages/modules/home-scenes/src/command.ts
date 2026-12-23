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
  | { type: 'status' }
  | { type: 'unconnected'; what: 'casa' | 'tv' }
  | { type: 'ask'; message: string };

const norm = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[¿?¡!«»".;:,]+(?=\s|$)|[¿¡«"]/g, ' ').replace(/\s+/g, ' ').trim();
const LEAD = /^(?:(?:hola|oye|hey|ok)\s+)?(?:janus\s+)?(?:por favor\s+)?(?:(?:me )?(?:puedes|podrias)\s+|quiero que\s+)?/;
const ON = /^(?:enciende(?:me)?|encender|encienda|prende(?:me)?|prender|prenda|activa(?:r)?|conecta(?:r)?|pon(?:me|er)?|ponga)\b/;
const OFF = /^(?:apaga(?:me|r)?|apague|quita(?:me|r)?|desactiva(?:r)?|desconecta(?:r)?)\b/;
const SHIFT = /^(?:sube(?:me|le)?|subir|baja(?:me|le)?|bajar|ajusta(?:r)?|cambia(?:r)?)\b/;
const LOOK = /^(?:muestra(?:me)?|ensena(?:me)?|abre(?:me)?|abrir|ver|mira)\b/;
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

export function parseHomeOrder(raw: string, things: readonly Thing[]): HomeOrder | null {
  const text = norm(raw).replace(LEAD, '').trim();
  if (!text || text.length > 140 || NOT_HOME.test(text)) return null;
  if (/^(?:ya )?(?:he llegado|llegue)(?: a casa| a la casa)?$|^(?:ya )?estoy en casa$/.test(text)) return scene('llegada', things);
  if (/^(?:me voy|salgo) de casa$/.test(text)) return scene('salida', things);
  if (/^(?:buenas noches|me voy a dormir)$/.test(text)) return things.length ? scene('buenas-noches', things) : null;
  if (/^(?:como esta (?:la|mi) casa|estado de (?:la|mi) casa|que (?:esta encendido|hay encendido|luces estan encendidas)(?: en casa)?)$/.test(text)) return things.length ? { type: 'status' } : { type: 'unconnected', what: 'casa' };

  const off = OFF.test(text), on = !off && ON.test(text), shift = SHIFT.test(text), look = LOOK.test(text);
  const tv = tvOrder(text, { on, off, shift, look }, things);
  if (tv) return tv;
  if (!on && !off && !shift && !look) return null;

  const body = text.replace(ON, '').replace(OFF, '').replace(SHIFT, '').replace(LOOK, '').trim();
  const noun = NOUNS.find(([pattern]) => pattern.test(body));
  const percent = body.match(/\b(\d{1,3})\s*(?:%|por ciento)/), degrees = percent ? null : body.match(/\b(\d{1,2}(?:[.,]\d)?)(?:\s*grados?)?\b/);
  const wanted = words(body.replace(/\d+(?:[.,]\d)?\s*%?/g, ' ')).filter((word) => !FILLER.has(word));

  const intent = parseIntent(text);
  if (off && /^(?:todo|todas las luces|todas|las luces)(?: (?:de|en) (?:la |mi )?casa)?$/.test(body)) return scene('todo-off', things);
  if (intent?.scene && /^navidad/.test(intent.scene) && (on || off)) return scene(off ? 'navidad-off' : 'navidad', things);
  if (/^(?:la |el )?(?:modo |escena )(?:de )?/.test(body) && on) {
    const label = body.replace(/^(?:la |el )?(?:modo |escena )(?:de )?/, '');
    const found = (Object.keys(SCENES) as SceneId[]).find((id) => norm(SCENES[id].label) === label || id === label);
    if (found) return scene(found, things);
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
    if (!qualifier.length && found.length > 1 && !plural) return { type: 'ask', message: `¿Cuál? Tengo: ${options}.` };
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

function scene(id: SceneId, things: readonly Thing[]): HomeOrder {
  return things.some((thing) => thing.kind !== 'tv') ? { type: 'scene', scene: id } : { type: 'unconnected', what: 'casa' };
}

function tvOrder(text: string, verb: { on: boolean; off: boolean; shift: boolean; look: boolean }, things: readonly Thing[]): HomeOrder | null {
  const names = /\b(?:tele|televisor|television|tv)\b/.test(text), bar = /\bbarra(?: de sonido)?\b/.test(text);
  const console = /\b(?:play ?station|ps ?5|la play|play 5)\b/.test(text), hdmi = text.match(/\bhdmi ?([1-4])\b/), volume = /\bvolumen\b/.test(text);
  const quiet = /^(?:silencia|silenciar|mute)\b/.test(text) || (verb.off && /\b(?:sonido|volumen)\b/.test(text));
  if (!names && !bar && !console && !hdmi && !(things.some((thing) => thing.kind === 'tv') && (volume || quiet))) return null;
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
