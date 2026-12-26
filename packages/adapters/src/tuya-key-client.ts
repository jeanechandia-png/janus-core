import { TuyaError, tuyaControls, type CameraView, type DeviceFound, type DeviceReading, type HomeCloud, type TuyaCommand } from './tuya-client.js';

/**
 * Los mismos aparatos de Tuya con una sola clave, la que cada persona crea en tuya.ai; no hace falta un proyecto de desarrollador.
 * Rutas, regiones y errores: repositorios oficiales tuya/tuya-smart-control-cli y tuya/tuya-openclaw-skills (diciembre de 2026).
 * Tuya lo ofrece en fase de prueba y con límites de consulta: por eso se lee poco en reposo y nunca se repite una orden.
 */
const CENTRES: Record<string, string> = {
  EU: 'https://openapi.tuyaeu.com', WE: 'https://openapi-weaz.tuyaeu.com', AZ: 'https://openapi.tuyaus.com', UE: 'https://openapi-ueaz.tuyaus.com',
  IN: 'https://openapi.tuyain.com', SG: 'https://openapi-sg.iotbing.com', AY: 'https://openapi.tuyacn.com',
};
const centreOf = (key: string) => CENTRES[key.slice(3, 5).toUpperCase()];
/** ¿Tiene la forma de una clave de tuya.ai, de una región conocida? */
export const isTuyaKey = (key: string): boolean => /^sk-[\x21-\x7e]{10,}$/.test(key) && Boolean(centreOf(key));

const GONE = 'La clave de Tuya ya no vale. Crea otra en tuya.ai y pégala en Conexiones → Casa.', BUSY = 'Tuya ha llegado a su límite de consultas. Prueba dentro de unos minutos.';
const PLAIN: Record<string, string> = {
  1010: GONE, 401: GONE, 403: GONE, 10010: 'Tuya no encuentra la cuenta de esa clave. Crea otra en tuya.ai con la misma cuenta de la app.', 429: BUSY,
  40000901: 'Ese aparato ya no está en tu cuenta de Tuya.', 2001: 'El aparato no responde: está sin corriente o sin Wi-Fi.',
};
interface Property { code: string; accessMode?: string; typeSpec?: { min?: number; max?: number; scale?: number } }
interface Capture { bucket?: string; image_object_key?: string; encryption_key?: string; status?: string; message_for_user?: string }

export interface TuyaKeyOptions { key: string; baseUrl?: string; fetchImpl?: typeof fetch; wait?: (ms: number) => Promise<unknown> }

export class TuyaKeyClient implements HomeCloud {
  readonly restMs = 120_000;
  private readonly base: string; private readonly fetchImpl: typeof fetch; private readonly wait: (ms: number) => Promise<unknown>;
  constructor(private readonly options: TuyaKeyOptions) {
    const base = options.baseUrl ?? centreOf(options.key); if (!base) throw new Error('Esa clave no es de tuya.ai.');
    this.base = base; this.fetchImpl = options.fetchImpl ?? fetch; this.wait = options.wait ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  async request<T>(method: 'GET' | 'POST', path: string, payload?: unknown): Promise<T> {
    for (let turn = 0; ; turn += 1) {
      const response = await this.fetchImpl(this.base + path, { method, redirect: 'error', signal: AbortSignal.timeout(10_000), headers: { authorization: `Bearer ${this.options.key}`, 'content-type': 'application/json' }, ...(payload === undefined ? {} : { body: JSON.stringify(payload) }) });
      const answer = await response.json().catch(() => ({})) as { success?: boolean; code?: number | string; result?: unknown };
      if (answer.success) return answer.result as T;
      // Solo se repite lo que no llegó a hacerse: una consulta fallida o una orden rechazada por el límite.
      if (turn < 2 && (response.status === 429 || (method === 'GET' && response.status >= 500))) { await this.wait(Math.min(5, Number(response.headers.get('retry-after')) || turn + 1) * 1000); continue; }
      const code = String(answer.code ?? response.status);
      throw new TuyaError(Number(code) || 0, PLAIN[code] ?? PLAIN[response.status] ?? `Tuya rechazó la operación (código ${code}).`);
    }
  }

  async discover(): Promise<DeviceFound[]> {
    const { devices = [] } = await this.request<{ devices?: Array<{ device_id: string; name: string; category: string }> }>('GET', '/v1.0/end-user/devices/all');
    const rooms = await this.rooms().catch(() => ({} as Record<string, string>));
    return inTurns(devices, 4, async (device) => {
      const properties = await this.request<{ model?: string }>('GET', `/v1.0/end-user/devices/${encodeURIComponent(device.device_id)}/model`)
        .then((result) => (JSON.parse(result.model ?? '{}') as { services?: Array<{ properties?: Property[] }> }).services?.flatMap((service) => service.properties ?? []) ?? []).catch(() => [] as Property[]);
      const writable = properties.filter((item) => item.accessMode?.includes('w')).map((item) => ({ code: item.code, values: JSON.stringify(item.typeSpec ?? {}) }));
      return { id: device.device_id, name: device.name, category: device.category, ...(rooms[device.device_id] ? { room: rooms[device.device_id]! } : {}), controls: tuyaControls(device.category, writable, properties) };
    });
  }
  /** La habitación que el titular ya puso en la app, para no preguntársela otra vez. */
  private async rooms(): Promise<Record<string, string>> {
    const placed: Record<string, string> = {}, { homes = [] } = await this.request<{ homes?: Array<{ home_id: string }> }>('GET', '/v1.0/end-user/homes/all');
    for (const { home_id: home } of homes.slice(0, 5)) {
      const path = `/v1.0/end-user/homes/${encodeURIComponent(home)}`;
      const [{ rooms = [] }, { devices = [] }] = await Promise.all([this.request<{ rooms?: Array<{ room_id: string; name: string }> }>('GET', `${path}/rooms`), this.request<{ devices?: Array<{ device_id: string; room_id?: string }> }>('GET', `${path}/devices`)]);
      for (const device of devices) { const room = rooms.find((item) => item.room_id === device.room_id)?.name.trim().toLowerCase(); if (room) placed[device.device_id] = room; }
    }
    return placed;
  }
  async read(ids: readonly string[]): Promise<Record<string, DeviceReading>> {
    const seen = await inTurns(ids, 5, async (id) => [id, await this.request<{ online?: boolean; properties?: Record<string, unknown> } | null>('GET', `/v1.0/end-user/devices/${encodeURIComponent(id)}/detail`)] as const);
    return Object.fromEntries(seen.map(([id, detail]) => [id, { online: detail?.online === true, values: detail?.properties ?? {} }]));
  }
  async send(id: string, commands: readonly TuyaCommand[]): Promise<void> {
    await this.request('POST', `/v1.0/end-user/devices/${encodeURIComponent(id)}/shadow/properties/issue`, { properties: JSON.stringify(Object.fromEntries(commands.map((item) => [item.code, item.value]))) });
  }
  /** Este acceso no da vídeo en directo: la cámara hace una foto y Tuya entrega un enlace que caduca. */
  async camera(id: string): Promise<CameraView> {
    const path = `/v1.0/end-user/ipc/${encodeURIComponent(id)}/capture`, what = { device_id: id, capture_type: 'PIC' };
    const slot = await this.request<Capture>('POST', `${path}/allocate`, { capture_json: JSON.stringify({ ...what, pic_count: 1 }) });
    if (slot.status !== 'ACCEPTED') throw new Error('La cámara no aceptó hacer la foto.');
    const wanted = JSON.stringify({ ...what, bucket: slot.bucket, image_object_key: slot.image_object_key, encryption_key: slot.encryption_key, user_privacy_consent_accepted: true });
    for (let turn = 0; turn < 8; turn += 1) {
      await this.wait(2000);
      const ready = await this.request<{ status?: string; decrypt_image_url?: string }>('POST', `${path}/resolve`, { resolve_json: wanted });
      if (ready.status !== 'NOT_READY') return { url: ready.decrypt_image_url ?? '', type: 'photo' };
    }
    throw new Error('La cámara no entregó la foto a tiempo.');
  }
}

/** Como mucho `size` peticiones a la vez, para no agotar el límite de Tuya de golpe. */
async function inTurns<I, O>(items: readonly I[], size: number, run: (item: I) => Promise<O>): Promise<O[]> {
  const done: O[] = [];
  for (let at = 0; at < items.length; at += size) done.push(...await Promise.all(items.slice(at, at + size).map(run)));
  return done;
}
