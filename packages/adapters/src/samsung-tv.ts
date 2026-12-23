import { createSocket } from 'node:dgram';
import { isIPv4 } from 'node:net';
import WebSocket from 'ws';

/**
 * Televisor Samsung (Tizen) por la red de casa: mando a distancia por WebSocket en el puerto 8002.
 * La primera vez el televisor pregunta en pantalla si permite el acceso y entrega un permiso, que se guarda en privado.
 * La barra de sonido conectada por HDMI eARC/ARC obedece al volumen del televisor.
 */
export interface SamsungTvOptions { host: string; mac?: string; token?: string; ps5Input?: number; onToken?: (token: string) => void; secureUrl?: string; infoUrl?: string; keyDelayMs?: number; wake?: (mac: string) => Promise<void> }
export const isHomeAddress = (host: string) => isIPv4(host) && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host);

const KEYS: Record<string, string> = { volumeUp: 'KEY_VOLUP', volumeDown: 'KEY_VOLDOWN', mute: 'KEY_MUTE', play: 'KEY_PLAY', pause: 'KEY_PAUSE', stop: 'KEY_STOP', next: 'KEY_FF', previous: 'KEY_REWIND', home: 'KEY_HOME', hdmi1: 'KEY_HDMI1', hdmi2: 'KEY_HDMI2', hdmi3: 'KEY_HDMI3', hdmi4: 'KEY_HDMI4' };
const APPS: Record<string, string[]> = { youtube: ['111299001912'], netflix: ['3201907018807', '11101200001'] };

export async function wakeOnLan(mac: string): Promise<void> {
  const bytes = Buffer.from(mac.replace(/[^0-9a-f]/gi, ''), 'hex');
  if (bytes.length !== 6) throw new Error('Dirección del televisor no válida.');
  const packet = Buffer.concat([Buffer.alloc(6, 0xff), ...Array.from({ length: 16 }, () => bytes)]);
  await new Promise<void>((resolve, reject) => {
    const socket = createSocket('udp4');
    socket.once('error', (error) => { socket.close(); reject(error); });
    socket.bind(() => { socket.setBroadcast(true); socket.send(packet, 9, '255.255.255.255', (error) => { socket.close(); if (error) reject(error); else resolve(); }); });
  });
}

export class SamsungTv {
  private token: string;
  constructor(private readonly options: SamsungTvOptions) {
    if (!isHomeAddress(options.host) && !options.secureUrl) throw new Error('El televisor debe estar en la red de casa.');
    this.token = options.token ?? '';
  }
  private get info() { return this.options.infoUrl ?? `http://${this.options.host}:8001/api/v2/`; }

  async status(): Promise<{ reachable: boolean; on: boolean; name?: string; mac?: string }> {
    try {
      const body = await (await fetch(this.info, { signal: AbortSignal.timeout(2500), redirect: 'error' })).json() as { device?: { name?: string; PowerState?: string; wifiMac?: string } };
      return { reachable: true, on: body.device?.PowerState !== 'standby', ...(body.device?.name ? { name: body.device.name } : {}), ...(body.device?.wifiMac ? { mac: body.device.wifiMac } : {}) };
    } catch { return { reachable: false, on: false }; }
  }

  /** Abre el mando. `waitMs` largo solo al emparejar, mientras se acepta en la pantalla del televisor. */
  async keys(names: string[], waitMs = 6000): Promise<void> {
    const url = new URL(this.options.secureUrl ?? `wss://${this.options.host}:8002/api/v2/channels/samsung.remote.control`);
    url.searchParams.set('name', Buffer.from('JANUS').toString('base64'));
    if (this.token) url.searchParams.set('token', this.token);
    // El televisor usa un certificado propio; la conexión no sale de la red de casa (comprobado en el constructor).
    const socket = new WebSocket(url, { rejectUnauthorized: false, handshakeTimeout: 4000 });
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('El televisor no dio permiso a tiempo.')), waitMs);
        socket.on('error', () => { clearTimeout(timer); reject(new Error('No llego al televisor. Comprueba que esté encendido y en la misma Wi-Fi.')); });
        socket.on('message', (raw) => {
          let message: { event?: string; data?: { token?: string } }; try { message = JSON.parse(String(raw)); } catch { return; }
          if (message.event === 'ms.channel.connect') {
            clearTimeout(timer);
            const token = message.data?.token;
            if (token && String(token) !== this.token) { this.token = String(token); this.options.onToken?.(this.token); }
            resolve();
          } else if (message.event === 'ms.channel.unauthorized' || message.event === 'ms.channel.timeOut') { clearTimeout(timer); reject(new Error('El televisor no dio permiso. Repite la conexión y elige «Permitir» en su pantalla.')); }
        });
      });
      for (const [index, name] of names.entries()) {
        if (index) await new Promise((resolve) => setTimeout(resolve, this.options.keyDelayMs ?? 220));
        socket.send(JSON.stringify({ method: 'ms.remote.control', params: { Cmd: 'Click', DataOfCmd: name, Option: 'false', TypeOfRemote: 'SendRemoteKey' } }));
      }
      if (names.length) await new Promise((resolve) => setTimeout(resolve, this.options.keyDelayMs ?? 220));
    } finally { socket.close(); }
  }

  async run(key: string, times = 1): Promise<string> {
    if (key === 'on') {
      const state = await this.status();
      if (state.reachable && state.on) return 'La tele ya estaba encendida.';
      if (state.reachable) await this.keys(['KEY_POWER']);
      else {
        if (!this.options.mac) throw new Error('No llego al televisor. Enciéndelo una vez con el mando.');
        await (this.options.wake ?? wakeOnLan)(this.options.mac);
        return 'He enviado la señal de encendido a la tele; tarda unos segundos.';
      }
      return 'Tele encendida.';
    }
    if (key === 'off') {
      const state = await this.status();
      if (!state.reachable || !state.on) return 'La tele ya estaba apagada.';
      await this.keys(['KEY_POWER']); return 'Tele apagada.';
    }
    if (key === 'ps5') {
      const input = this.options.ps5Input;
      if (!input) throw new Error('Falta saber en qué entrada HDMI está la PlayStation. Dime, por ejemplo, «pon la tele en HDMI 2».');
      await this.keys([`KEY_HDMI${input}`]); return 'Tele en la entrada de la PlayStation. La consola se enciende con su mando.';
    }
    if (APPS[key]) {
      for (const id of APPS[key]) {
        const response = await fetch(`${this.info}applications/${id}`, { method: 'POST', signal: AbortSignal.timeout(5000), redirect: 'error' }).catch(() => null);
        if (response?.ok) return `Abriendo ${key === 'youtube' ? 'YouTube' : 'Netflix'} en la tele.`;
      }
      throw new Error('La tele no abrió esa aplicación.');
    }
    const code = KEYS[key]; if (!code) throw new Error('Esa orden no existe en el mando.');
    await this.keys(Array.from({ length: Math.min(20, Math.max(1, times)) }, () => code));
    return key === 'volumeUp' ? `Volumen subido ${times}.` : key === 'volumeDown' ? `Volumen bajado ${times}.` : key === 'mute' ? 'Sonido silenciado o devuelto.' : 'Hecho en la tele.';
  }
}
