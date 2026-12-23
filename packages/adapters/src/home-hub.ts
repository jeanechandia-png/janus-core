import { existsSync, readFileSync } from 'node:fs';
import type { TuyaClient, TuyaControls } from './tuya-client.js';
import { SamsungTv } from './samsung-tv.js';
import type { Thing, ThingAction, TvKey } from '../../modules/home-scenes/src/command.js';

/** La casa del titular: inventario privado del aparato + nube de Tuya + televisor por red local. Cada acción informa su resultado propio. */
export interface HomeThing extends Thing { adapter?: 'tuya' | 'samsung-tv'; controls?: TuyaControls; host?: string; mac?: string; ps5Input?: number }
export interface HomeThingState { online: boolean; on?: boolean; temp?: number; current?: number; brightness?: number }
export interface HomeResult { deviceId: string; name: string; ok: boolean; verified: boolean; error?: string }
const KINDS = new Set(['light', 'plug', 'fan', 'heater', 'thermostat', 'camera', 'tv', 'other']);

export function readHomeThings(path: string): HomeThing[] {
  try {
    if (!existsSync(path)) return [];
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as { devices?: unknown };
    const list = Array.isArray(parsed) ? parsed : parsed?.devices;
    return !Array.isArray(list) ? [] : (list as HomeThing[]).filter((item) => item && typeof item.id === 'string' && typeof item.name === 'string' && typeof item.room === 'string' && KINDS.has(item.kind))
      .map((item) => ({ ...item, tags: Array.isArray(item.tags) ? item.tags.filter((tag) => typeof tag === 'string') : [] }));
  } catch { return []; }
}
const scaled = (value: number, scale = 0) => value / 10 ** scale;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class HomeHub {
  private cache: { at: number; states: Record<string, HomeThingState> } | undefined;
  private tvToken: string;
  constructor(private readonly options: { path: string; tuya?: TuyaClient; tvToken?: string; onTvToken?: (token: string) => void; settleMs?: number; tv?: (thing: HomeThing) => Pick<SamsungTv, 'run' | 'status'> }) { this.tvToken = options.tvToken ?? ''; }

  things(): HomeThing[] { return readHomeThings(this.options.path).filter((thing) => thing.adapter === 'samsung-tv' ? Boolean(thing.host) : Boolean(this.options.tuya)); }
  private tvOf(thing: HomeThing) {
    return this.options.tv?.(thing) ?? new SamsungTv({ host: thing.host!, ...(thing.mac ? { mac: thing.mac } : {}), ...(thing.ps5Input ? { ps5Input: thing.ps5Input } : {}), ...(this.tvToken ? { token: this.tvToken } : {}), onToken: (token) => { this.tvToken = token; this.options.onTvToken?.(token); } });
  }

  async states(fresh = false): Promise<Record<string, HomeThingState>> {
    if (!fresh && this.cache && Date.now() - this.cache.at < 5000) return this.cache.states;
    const states: Record<string, HomeThingState> = {}, things = this.things(), cloud = things.filter((thing) => thing.adapter !== 'samsung-tv');
    const batches = Array.from({ length: Math.ceil(cloud.length / 20) }, (_, i) => cloud.slice(i * 20, i * 20 + 20));
    await Promise.all([
      ...batches.map(async (batch) => {
        const ids = batch.map((thing) => thing.id).join(',');
        const [info, values] = await Promise.all([
          this.options.tuya!.request<{ list?: Array<{ id: string; online: boolean }> }>('GET', `/v1.0/iot-03/devices?device_ids=${ids}`),
          this.options.tuya!.request<Array<{ id: string; status?: Array<{ code: string; value: unknown }> }>>('GET', `/v1.0/iot-03/devices/status?device_ids=${ids}`),
        ]);
        for (const item of info.list ?? []) {
          const thing = batch.find((entry) => entry.id === item.id); if (!thing) continue;
          const status = values.find((entry) => entry.id === item.id)?.status;
          const read = (code?: string) => code ? status?.find((entry) => entry.code === code)?.value : undefined;
          const c = thing.controls ?? {}, on = read(c.switch?.code), temp = read(c.temp?.code), current = read(c.current?.code), bright = read(c.bright?.code);
          states[thing.id] = { online: item.online === true, ...(typeof on === 'boolean' ? { on } : {}), ...(typeof temp === 'number' ? { temp: scaled(temp, c.temp?.scale) } : {}),
            ...(typeof current === 'number' ? { current: scaled(current, c.current?.scale) } : {}), ...(typeof bright === 'number' ? { brightness: Math.round(100 * bright / (c.bright?.max ?? 1000)) } : {}) };
        }
      }),
      ...things.filter((thing) => thing.adapter === 'samsung-tv').map(async (thing) => { const state = await this.tvOf(thing).status(); states[thing.id] = { online: state.reachable, on: state.on }; }),
    ]);
    this.cache = { at: Date.now(), states };
    return states;
  }

  /** Envía cada orden una sola vez y después lee el estado real: «hecho» solo si el aparato lo confirma. */
  async execute(actions: readonly ThingAction[]): Promise<HomeResult[]> {
    const things = this.things(), before = actions.some((action) => action.cmd === 'stepTemp') ? await this.states(true) : {};
    const goals = new Map<string, HomeThingState>();
    const results = await Promise.all(actions.map(async (action): Promise<HomeResult> => {
      const thing = things.find((item) => item.id === action.deviceId), base = { deviceId: action.deviceId, name: thing?.name ?? action.deviceId };
      try {
        if (!thing) throw new Error('Ese aparato no está conectado.');
        if (thing.adapter === 'samsung-tv') { await this.tvOf(thing).run(action.cmd === 'off' ? 'off' : 'on'); return { ...base, ok: true, verified: false }; }
        const c = thing.controls ?? {}, commands: Array<{ code: string; value: unknown }> = [];
        if (action.cmd === 'on' || action.cmd === 'off') {
          if (!c.switch) throw new Error('no admite encendido remoto');
          commands.push({ code: c.switch.code, value: action.cmd === 'on' }); goals.set(thing.id, { online: true, on: action.cmd === 'on' });
        } else if (action.cmd === 'brightness') {
          if (!c.bright) throw new Error('no admite regular el brillo');
          const max = c.bright.max ?? 1000, min = c.bright.min ?? 10;
          if (c.switch) commands.push({ code: c.switch.code, value: true });
          commands.push({ code: c.bright.code, value: Math.max(min, Math.round(max * (action.value ?? 100) / 100)) });
        } else {
          if (!c.temp) throw new Error('no admite regular la temperatura');
          const previous = before[thing.id]?.temp;
          if (action.cmd === 'stepTemp' && previous === undefined) throw new Error('no informa su temperatura; dime una concreta');
          const wanted = Math.min(28, Math.max(5, action.cmd === 'stepTemp' ? previous! + (action.value ?? 0) : action.value ?? 20));
          const factor = 10 ** (c.temp.scale ?? 0), raw = Math.min(c.temp.max ?? Infinity, Math.max(c.temp.min ?? -Infinity, Math.round(wanted * factor)));
          if (c.switch) commands.push({ code: c.switch.code, value: true });
          commands.push({ code: c.temp.code, value: raw }); goals.set(thing.id, { online: true, temp: raw / factor });
        }
        await this.options.tuya!.request('POST', `/v1.0/iot-03/devices/${encodeURIComponent(thing.id)}/commands`, { commands });
        return { ...base, ok: true, verified: false };
      } catch (error) { goals.delete(action.deviceId); return { ...base, ok: false, verified: false, error: error instanceof Error ? error.message : 'falló' }; }
    }));
    this.cache = undefined;
    if (goals.size) {
      await wait(this.options.settleMs ?? 1200);
      const after = await this.states(true).catch(() => ({} as Record<string, HomeThingState>));
      for (const result of results) {
        const goal = goals.get(result.deviceId), real = after[result.deviceId];
        if (result.ok && goal && real?.online) result.verified = goal.on !== undefined ? real.on === goal.on : real.temp === goal.temp;
        if (result.ok && real && !real.online) { result.ok = false; result.error = 'sin conexión'; }
      }
    }
    return results;
  }

  async tv(key: TvKey, times: number): Promise<string> {
    const thing = this.things().find((item) => item.kind === 'tv'); if (!thing) throw new Error('La tele no está conectada.');
    this.cache = undefined;
    return this.tvOf(thing).run(key, times);
  }
  /** Enlace temporal de vídeo en directo; lo emite Tuya y caduca solo. No se guarda ni se registra. */
  async camera(deviceId: string): Promise<string> {
    const thing = this.things().find((item) => item.id === deviceId && item.kind === 'camera'); if (!thing) throw new Error('Esa cámara no está conectada.');
    const result = await this.options.tuya!.request<{ url?: string }>('POST', `/v1.0/devices/${encodeURIComponent(thing.id)}/stream/actions/allocate`, { type: 'hls' });
    if (!result?.url || !/^https:\/\//.test(result.url)) throw new Error('La cámara no entregó imagen.');
    return result.url;
  }
}

export function describeHomeResults(results: readonly HomeResult[], done: string): string {
  const good = results.filter((item) => item.ok), bad = results.filter((item) => !item.ok);
  const lines: string[] = [];
  if (good.length) lines.push(good.every((item) => item.verified) ? done : `${done} Orden enviada; ${good.length === 1 ? 'el aparato aún no la confirmó' : `${good.filter((item) => item.verified).length} de ${good.length} aparatos la confirmaron`}.`);
  if (bad.length) lines.push(`No pude con ${bad.slice(0, 4).map((item) => `${item.name} (${(item.error ?? 'falló').replace(/\.$/, '').toLowerCase()})`).join(', ')}${bad.length > 4 ? ` y ${bad.length - 4} más` : ''}.`);
  return lines.join(' ');
}
