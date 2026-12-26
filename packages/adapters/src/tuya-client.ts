import { createHash, createHmac } from 'node:crypto';

/**
 * Cliente mínimo de Tuya OpenAPI (los aparatos LSC Smart Connect se vinculan a esta nube).
 * Firma tomada del conector oficial @tuya/tuya-connector-nodejs 2.1.2: HMAC-SHA256(clientId + [token] + t + stringToSign).
 * La clave solo vive en memoria y en la configuración privada del aparato; nunca aparece en errores.
 */
export const TUYA_REGIONS = {
  eu: 'https://openapi.tuyaeu.com', 'eu-w': 'https://openapi-weaz.tuyaeu.com', us: 'https://openapi.tuyaus.com', 'us-e': 'https://openapi-ueaz.tuyaus.com',
} as const;
export type TuyaRegion = keyof typeof TUYA_REGIONS;
export interface TuyaOptions { clientId: string; secret: string; region?: TuyaRegion; baseUrl?: string; fetchImpl?: typeof fetch; now?: () => number }
export class TuyaError extends Error { constructor(readonly code: number, message: string) { super(message); this.name = 'TuyaError'; } }

const TOKEN_INVALID = new Set([1010, 1011, 1012]);
const PLAIN: Record<number, string> = {
  1004: 'La clave de Tuya no es correcta.', 1106: 'Tuya no autoriza esa operación: revisa que la cuenta de la app esté vinculada al proyecto.',
  2001: 'El aparato no responde: está sin corriente o sin Wi-Fi.', 2007: 'El servidor de Tuya elegido no es el de tu país.',
  28841002: 'La suscripción gratuita de Tuya caducó: hay que renovarla en la web de Tuya.', 28841105: 'El proyecto de Tuya no tiene activado ese permiso.',
};

/** Lo que la casa necesita de la nube de sus aparatos, venga del acceso que venga: proyecto de Tuya o clave única. */
export interface TuyaCommand { code: string; value: unknown }
export interface DeviceReading { online: boolean; values: Record<string, unknown> }
export interface DeviceFound { id: string; name: string; category: string; room?: string; controls: TuyaControls }
export interface CameraView { url: string; type: 'video' | 'photo' }
export interface HomeCloud {
  discover(): Promise<DeviceFound[]>;
  read(ids: readonly string[]): Promise<Record<string, DeviceReading>>;
  send(id: string, commands: readonly TuyaCommand[]): Promise<void>;
  camera(id: string): Promise<CameraView>;
  /** Cuánto vale una lectura cuando nadie ha dado una orden. */
  readonly restMs: number;
}

export class TuyaClient implements HomeCloud {
  readonly restMs = 5000;
  private token = ''; private expires = 0; private pending: Promise<void> | undefined;
  private readonly base: string; private readonly fetchImpl: typeof fetch; private readonly now: () => number;
  constructor(private readonly options: TuyaOptions) {
    this.base = options.baseUrl ?? TUYA_REGIONS[options.region ?? 'eu'];
    this.fetchImpl = options.fetchImpl ?? fetch; this.now = options.now ?? Date.now;
  }

  private async signed(method: 'GET' | 'POST', path: string, body: string, token: string): Promise<{ success?: boolean; code?: number; msg?: string; result?: unknown }> {
    const t = String(this.now());
    const stringToSign = [method, createHash('sha256').update(body).digest('hex'), '', path].join('\n');
    const sign = createHmac('sha256', this.options.secret).update(this.options.clientId + token + t + stringToSign).digest('hex').toUpperCase();
    const response = await this.fetchImpl(this.base + path, {
      method, signal: AbortSignal.timeout(10_000), redirect: 'error',
      headers: { client_id: this.options.clientId, sign, t, sign_method: 'HMAC-SHA256', ...(token ? { access_token: token } : {}), ...(body ? { 'content-type': 'application/json' } : {}) },
      ...(body ? { body } : {}),
    });
    return await response.json() as { success?: boolean };
  }
  private fail(body: { code?: number }): never {
    const code = Number(body.code) || 0;
    throw new TuyaError(code, PLAIN[code] ?? `Tuya rechazó la operación (código ${code}).`);
  }
  private async login(): Promise<void> {
    if (this.token && this.now() < this.expires) return;
    this.pending ??= (async () => {
      const body = await this.signed('GET', '/v1.0/token?grant_type=1', '', '');
      const result = body.result as { access_token?: string; expire_time?: number } | undefined;
      if (!body.success || !result?.access_token) this.fail(body);
      this.token = result!.access_token!; this.expires = this.now() + Math.max(60, (result!.expire_time ?? 3600) - 120) * 1000;
    })().finally(() => { this.pending = undefined; });
    await this.pending;
  }
  async request<T>(method: 'GET' | 'POST', path: string, payload?: unknown): Promise<T> {
    const body = payload === undefined ? '' : JSON.stringify(payload);
    for (let attempt = 0; ; attempt += 1) {
      await this.login();
      const answer = await this.signed(method, path, body, this.token);
      if (answer.success) return answer.result as T;
      if (attempt === 0 && TOKEN_INVALID.has(Number(answer.code))) { this.token = ''; continue; }
      this.fail(answer);
    }
  }

  async discover(): Promise<DeviceFound[]> {
    const found: DeviceFound[] = [];
    for (const device of await listTuyaDevices(this)) {
      const spec = await this.request<{ functions?: Array<{ code: string; values?: string }> }>('GET', `/v1.0/iot-03/devices/${encodeURIComponent(device.id)}/functions`).catch(() => ({ functions: [] }));
      found.push({ id: device.id, name: device.name, category: device.category, controls: tuyaControls(device.category, spec.functions ?? [], device.status ?? []) });
    }
    return found;
  }
  async read(ids: readonly string[]): Promise<Record<string, DeviceReading>> {
    const readings: Record<string, DeviceReading> = {}, batches = Array.from({ length: Math.ceil(ids.length / 20) }, (_, i) => ids.slice(i * 20, i * 20 + 20).join(','));
    await Promise.all(batches.map(async (batch) => {
      const [info, values] = await Promise.all([
        this.request<{ list?: Array<{ id: string; online: boolean }> }>('GET', `/v1.0/iot-03/devices?device_ids=${batch}`),
        this.request<Array<{ id: string; status?: Array<{ code: string; value: unknown }> }>>('GET', `/v1.0/iot-03/devices/status?device_ids=${batch}`),
      ]);
      for (const item of info.list ?? []) readings[item.id] = { online: item.online === true, values: Object.fromEntries((values.find((entry) => entry.id === item.id)?.status ?? []).map((entry) => [entry.code, entry.value])) };
    }));
    return readings;
  }
  async send(id: string, commands: readonly TuyaCommand[]): Promise<void> {
    await this.request('POST', `/v1.0/iot-03/devices/${encodeURIComponent(id)}/commands`, { commands });
  }
  /** Enlace temporal de vídeo en directo; lo emite Tuya y caduca solo. No se guarda ni se registra. */
  async camera(id: string): Promise<CameraView> {
    const result = await this.request<{ url?: string }>('POST', `/v1.0/devices/${encodeURIComponent(id)}/stream/actions/allocate`, { type: 'hls' });
    return { url: result?.url ?? '', type: 'video' };
  }
}

export interface TuyaControl { code: string; min?: number; max?: number; scale?: number }
export interface TuyaControls { switch?: TuyaControl; bright?: TuyaControl; temp?: TuyaControl; current?: TuyaControl }
export interface TuyaDevice { id: string; name: string; category: string; online: boolean; status: Array<{ code: string; value: unknown }> }

/** Categorías estándar de Tuya → tipo de aparato de la casa. */
const KIND: Record<string, string> = {
  dj: 'light', dd: 'light', xdd: 'light', fwd: 'light', dc: 'light', gyd: 'light', tyndj: 'light', tgq: 'light', tgkg: 'light',
  cz: 'plug', pc: 'plug', kg: 'plug', fs: 'fan', fsd: 'fan', qn: 'heater', rs: 'heater', wk: 'thermostat', wkf: 'thermostat', sp: 'camera',
};
export const tuyaKind = (category: string): string => KIND[category] ?? 'other';

const SWITCHES = ['switch_led', 'switch', 'switch_1', 'fan_switch', 'switch_fan'];
export function tuyaControls(category: string, functions: Array<{ code: string; values?: string }>, status: Array<{ code: string }>): TuyaControls {
  const spec = (code: string): TuyaControl => {
    try { const v = JSON.parse(functions.find((item) => item.code === code)?.values ?? '{}') as TuyaControl; return { code, ...(Number.isFinite(v.min) ? { min: v.min } : {}), ...(Number.isFinite(v.max) ? { max: v.max } : {}), ...(Number.isFinite(v.scale) ? { scale: v.scale } : {}) }; }
    catch { return { code }; }
  };
  const writable = (codes: string[]) => codes.find((code) => functions.some((item) => item.code === code));
  const control = category === 'sp' ? undefined : writable(SWITCHES), bright = writable(['bright_value_v2', 'bright_value']), temp = writable(['temp_set']);
  const current = ['temp_current', 'cur_temp', 'va_temperature'].find((code) => status.some((item) => item.code === code));
  return { ...(control ? { switch: { code: control } } : {}), ...(bright ? { bright: spec(bright) } : {}), ...(temp ? { temp: spec(temp) } : {}), ...(current ? { current: { code: current, ...(temp ? { scale: spec(temp).scale ?? 0 } : {}) } } : {}) };
}

/** Todos los aparatos de la cuenta de la app vinculada al proyecto. */
export async function listTuyaDevices(client: Pick<TuyaClient, 'request'>): Promise<TuyaDevice[]> {
  const found: TuyaDevice[] = []; let last = '';
  for (let page = 0; page < 10; page += 1) {
    // Los parámetros van en orden alfabético porque forman parte de la firma.
    const result = await client.request<{ devices?: TuyaDevice[]; has_more?: boolean; last_row_key?: string }>('GET', `/v1.0/iot-01/associated-users/devices?${last ? `last_row_key=${last}&` : ''}size=50`);
    found.push(...(result.devices ?? []));
    if (!result.has_more || !result.last_row_key || result.last_row_key === last) break;
    last = result.last_row_key;
  }
  return found;
}
