/**
 * Previsión por horas desde Open-Meteo (https://open-meteo.com): sin clave, gratuita para uso no comercial (tope de
 * 10 000 llamadas/día) y con atribución CC BY 4.0 («Datos: Open-Meteo.com»). Solo lectura; sin secretos.
 * Variables horarias: temperature_2m, apparent_temperature, precipitation_probability, precipitation, wind_speed_10m,
 * uv_index (las tres últimas y la sensación térmica: POR CONFIRMAR contra la respuesta real; si faltan, se omiten sin romper).
 */
import type { HourForecast } from '../../modules/kid-dashboard/src/outfit.js';

export const OPEN_METEO_ATTRIBUTION = 'Datos: Open-Meteo.com (CC BY 4.0)';

export interface OpenMeteoOptions {
  lat: number;
  lon: number;
  timeZone: string;
  /** Días de previsión, de 1 a 7. */
  days?: number;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
  timeoutMs?: number;
}

export type ForecastByDay = Record<string, HourForecast[]>;

export class OpenMeteoError extends Error {
  constructor(message: string, readonly code: 'bad_input' | 'http' | 'network' | 'shape') {
    super(message);
    this.name = 'OpenMeteoError';
  }
}

export async function fetchHourlyForecast(options: OpenMeteoOptions): Promise<ForecastByDay> {
  const { lat, lon } = options;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new OpenMeteoError('Coordenadas no válidas', 'bad_input');
  if (!/^[A-Za-z_]+(?:\/[A-Za-z_+-]+){0,2}$/.test(options.timeZone)) throw new OpenMeteoError('Zona horaria no válida', 'bad_input');
  const base = new URL(options.baseUrl ?? 'https://api.open-meteo.com');
  if (base.protocol !== 'https:' || !/(^|\.)open-meteo\.com$/.test(base.hostname)) throw new OpenMeteoError('Solo se admite https y open-meteo.com', 'bad_input');

  const url = new URL('/v1/forecast', base);
  url.searchParams.set('latitude', lat.toFixed(4));
  url.searchParams.set('longitude', lon.toFixed(4));
  url.searchParams.set('hourly', 'temperature_2m,apparent_temperature,precipitation_probability,precipitation,wind_speed_10m,uv_index,wind_gusts_10m,weather_code,visibility,is_day');
  url.searchParams.set('wind_speed_unit', 'kmh');
  url.searchParams.set('timezone', options.timeZone);
  url.searchParams.set('forecast_days', String(Math.min(7, Math.max(1, Math.floor(options.days ?? 2)))));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 8_000);
  let body: unknown;
  try {
    const response = await (options.fetchImpl ?? fetch)(url, { signal: controller.signal, headers: { accept: 'application/json' } });
    if (!response.ok) throw new OpenMeteoError(`Open-Meteo respondió ${response.status}`, 'http');
    body = await response.json();
  } catch (error) {
    if (error instanceof OpenMeteoError) throw error;
    throw new OpenMeteoError('No se pudo consultar el tiempo', 'network');
  } finally {
    clearTimeout(timer);
  }

  const hourly = (body as { hourly?: Record<string, unknown> } | null)?.hourly;
  const times = hourly?.time;
  const temps = hourly?.temperature_2m;
  if (!Array.isArray(times) || !Array.isArray(temps) || times.length !== temps.length) throw new OpenMeteoError('Respuesta inesperada de Open-Meteo', 'shape');
  const series = (key: string): unknown[] | undefined => (Array.isArray(hourly?.[key]) ? (hourly![key] as unknown[]) : undefined);
  const feels = series('apparent_temperature');
  const prob = series('precipitation_probability');
  const mm = series('precipitation');
  const wind = series('wind_speed_10m');
  const uv = series('uv_index');
  const gust = series('wind_gusts_10m');
  const code = series('weather_code');
  const visibility = series('visibility');
  const daylight = series('is_day');
  const num = (list: unknown[] | undefined, index: number) => (typeof list?.[index] === 'number' && Number.isFinite(list[index] as number) ? (list[index] as number) : undefined);

  const out: ForecastByDay = {};
  times.forEach((stamp, index) => {
    const match = typeof stamp === 'string' ? stamp.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):00$/) : null;
    const temp = num(temps, index);
    if (!match || temp === undefined) return;
    const hour: HourForecast = { hour: Number(match[2]), tempC: temp };
    const f = num(feels, index); if (f !== undefined) hour.feelsLikeC = f;
    const p = num(prob, index); if (p !== undefined) hour.precipProb = p;
    const m = num(mm, index); if (m !== undefined) hour.precipMm = m;
    const w = num(wind, index); if (w !== undefined) hour.windKmh = w;
    const u = num(uv, index); if (u !== undefined) hour.uv = u;
    const g = num(gust, index); if (g !== undefined) hour.gustKmh = g;
    const c = num(code, index); if (c !== undefined) hour.code = c;
    const v = num(visibility, index); if (v !== undefined) hour.visKm = Math.round(v / 100) / 10;
    const d = num(daylight, index); if (d !== undefined) hour.day = d === 1;
    (out[match[1]!] ??= []).push(hour);
  });
  return out;
}

export interface FoundPlace { name: string; region: string; country: string; lat: number; lon: number }

/** Busca un lugar por su nombre con el buscador de Open-Meteo, el mismo que usa la portada. */
export async function findPlace(name: string, options: { language?: string; fetchImpl?: typeof fetch; timeoutMs?: number } = {}): Promise<FoundPlace | null> {
  const wanted = name.replace(/[\u0000-\u001f<>]+/g, ' ').trim().slice(0, 80);
  if (wanted.length < 2) throw new OpenMeteoError('Ese lugar no es válido', 'bad_input');
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.searchParams.set('name', wanted); url.searchParams.set('count', '5'); url.searchParams.set('language', options.language ?? 'es'); url.searchParams.set('format', 'json');
  let body: unknown;
  try {
    const response = await (options.fetchImpl ?? fetch)(url, { signal: AbortSignal.timeout(options.timeoutMs ?? 6_000), headers: { accept: 'application/json' } });
    if (!response.ok) throw new OpenMeteoError(`El buscador de lugares respondió ${response.status}`, 'http');
    body = await response.json();
  } catch (error) {
    if (error instanceof OpenMeteoError) throw error;
    throw new OpenMeteoError('No se pudo buscar el lugar', 'network');
  }
  const first = ((body as { results?: Array<Record<string, unknown>> } | null)?.results ?? []).find((item) => typeof item.latitude === 'number' && typeof item.longitude === 'number' && typeof item.name === 'string');
  return first ? { name: String(first.name), region: typeof first.admin1 === 'string' ? first.admin1 : '', country: typeof first.country === 'string' ? first.country : '', lat: first.latitude as number, lon: first.longitude as number } : null;
}
