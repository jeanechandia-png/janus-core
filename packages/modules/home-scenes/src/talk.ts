import { parseHomeOrder, type HomeOrder, type Thing, type ThingAction } from './command.js';

/** Lo que un aparato dice de sí mismo; mismo significado que en el conector de la casa. */
export interface SeenState { online?: boolean; on?: boolean }

const MINUTE = 60_000;
const VERB = /^(?:la|el|las|los|todas?|todos?|ambas?|ambos|dos|esa|ese|si|sí)\b/i;

/** El hilo de una conversación sobre la casa: «apágalas» o «la del salón» se entienden por lo que se acaba de decir. */
export class HomeTalk {
  private readonly threads = new Map<string, { ids: string[]; pick: ThingAction[]; at: number }>();
  constructor(private readonly now: () => number = Date.now) {}

  parse(who: string, command: string, things: readonly Thing[]): HomeOrder | null {
    const thread = this.threads.get(who), age = thread ? this.now() - thread.at : Infinity;
    const text = command.trim().replace(/[.!¡¿?]+/g, '');
    if (thread?.pick.length && age < 1.5 * MINUTE && VERB.test(text) && text.split(/\s+/).length <= 6) {
      if (/^(?:todas?|todos?|las dos|los dos|ambas|ambos)$/i.test(text)) return this.done(who, { type: 'devices', actions: thread.pick, names: thread.pick.map((item) => things.find((thing) => thing.id === item.deviceId)?.name ?? item.deviceId) });
      const chosen = parseHomeOrder(`${thread.pick[0]!.cmd === 'off' ? 'apaga' : 'enciende'} ${text}`, things.filter((thing) => thread.pick.some((item) => item.deviceId === thing.id)));
      if (chosen?.type === 'devices') return this.done(who, chosen);
    }
    const order = parseHomeOrder(command, things, age < 10 * MINUTE ? thread!.ids : []);
    return order && this.done(who, order);
  }

  private done(who: string, order: HomeOrder): HomeOrder {
    const ids = order.type === 'devices' ? order.actions.map((item) => item.deviceId) : order.type === 'status' ? order.ids ?? [] : [];
    const pick = order.type === 'ask' ? order.pick ?? [] : [];
    if (ids.length || pick.length) this.threads.set(who, { ids: ids.length ? ids : pick.map((item) => item.deviceId), pick, at: this.now() });
    return order;
  }
}

/** «Apaga la luz» con varias luces: si solo una está encendida, es esa y no hace falta preguntar. */
export function onlyCandidate(pick: readonly ThingAction[], states: Readonly<Record<string, SeenState>>): ThingAction | null {
  const known = pick.every((item) => states[item.deviceId]?.on !== undefined);
  const left = pick.filter((item) => states[item.deviceId]?.on === (item.cmd === 'off'));
  return known && left.length === 1 ? left[0]! : null;
}

/** «¿Está encendida la luz del salón?» se contesta con sí o no, y sin suponer nada si no hay conexión. */
export function yesOrNo(name: string, want: 'on' | 'off', state: SeenState | undefined): string {
  if (!state?.online || state.on === undefined) return `No lo sé: ${name} no contesta ahora.`;
  return `${state.on === (want === 'on') ? 'Sí' : 'No'}: ${name}, ${state.on ? 'encendido' : 'apagado'}.`;
}
