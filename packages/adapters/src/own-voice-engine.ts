// Motor de las voces propias en este aparato: arranca cuando hace falta, se para solo y prepara cada voz una única vez.
// Lo instala scripts/tablet/own-voice-provision.ts. En Android el programa corre encerrado en un Debian mínimo que solo ve la carpeta del motor.
// El servidor escucha en 127.0.0.1 con una voz neutra. La voz de una persona la recoge él en una dirección que nadie más conoce, así que ninguna otra aplicación puede hablar con ella.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer as createDesk, type Server as Desk } from 'node:http';
import { join } from 'node:path';
import { rootCertificates } from 'node:tls';
import { BASE_VOICES, POCKET_ENGINE, PocketVoiceEngine, VoiceForgeError, baseFile, type EngineVoice, type VoiceEngine, type VoiceLanguage } from '../../modules/voice-forge/src/index.js';

export interface EngineInstall {
  v: 1; version: string; preparedAt: string;
  /** Presente en Android: nombre del contenedor donde corre. */
  box?: string;
  /** Por idioma: si sabe clonar y el tamaño de cada archivo ya verificado por su huella. */
  languages: Partial<Record<VoiceLanguage, { cloning: boolean; files: Record<string, number> }>>;
}
export const ENGINE_PROGRAM = 'pocket-tts', ENGINE_RECORD = 'installed.json', ENGINE_SPEED = 'velocidad.json';
/** Lo que tarda este aparato: segundos hasta la primera palabra, segundos de voz por segundo de trabajo y los hilos con los que va mejor. */
export interface EngineSpeed { first: number; ratio: number; threads?: number }
export const engineConfigFile = (language: VoiceLanguage): string => `${language}.yaml`;

/** Orden completa para ejecutar el motor en este aparato. */
export function engineCommand(dir: string, args: string[], options: { box?: string; env?: Record<string, string> } = {}): string[] {
  const program = join(dir, ENGINE_PROGRAM); if (!options.box) return [program, ...args];
  // Las variables se ponen ya dentro: el contenedor impone su propio HOME, y ahí deja el motor copia de lo que recoge.
  return ['proot-distro', 'login', options.box, '--isolated', '--bind', `${dir}:${dir}`, '--', '/usr/bin/env', ...Object.entries(options.env ?? {}).map(([key, value]) => `${key}=${value}`), program, ...args];
}
// El motor vive colgado de la entrada de este proceso: si Janus termina, aunque sea de golpe, se cierra y no queda nada suelto.
const LEASH = `exec 3<&0; "$@" </dev/null 3<&- & p=$!; ( cat <&3 >/dev/null; trap '' TERM; kill -TERM 0; sleep 2; kill -KILL 0 ) 2>/dev/null & wait $p`;

export interface OwnVoiceEngineOptions {
  dir: string;
  /** Lo ya preparado de cada voz, guardado cifrado por el anfitrión. */
  prepared?: { get(name: string): Uint8Array | null; put(name: string, bytes: Uint8Array): void };
  idleMs?: number; startMs?: number;
  /** Sin decirlo: los que salieron mejor al medir este aparato, o cuatro. */
  threads?: number;
  /** Solo pruebas: variables para el motor de mentira. */
  extraEnv?: Record<string, string>;
}
interface Server { url: string; stop(): void; idle?: NodeJS.Timeout }
const THREADS = [2, 4] as const;
/** Frase corta para arrancar y frase larga para medir. */
const TRIAL: Readonly<Record<VoiceLanguage, readonly [string, string]>> = {
  es: ['Hola.', 'El motor de voz ya funciona en este aparato, y esta frase sirve para medir su velocidad.'],
  nl: ['Hallo.', 'De spraakmotor werkt nu op dit apparaat, en deze zin dient om de snelheid te meten.'],
};

export class OwnVoiceEngine {
  private readonly servers = new Map<VoiceLanguage, Promise<Server>>();
  private readonly preparing = new Map<string, Promise<void>>();
  /** Por voz que se está aprendiendo: la carpeta donde espera su muestra en claro y cómo dejarlo. */
  private readonly studies = new Map<string, { box: string; stop(): void }>(); private readonly forgotten = new Set<string>();
  private readonly children = new Set<() => void>();
  private readonly prepared: NonNullable<OwnVoiceEngineOptions['prepared']>;
  /** Por voz ya preparada: su dirección secreta y cuántas peticiones la esperan. */
  private readonly places = new Map<string, { path: string; waiting: number }>();
  private desk: { server: Desk; url: Promise<string> } | null = null;
  /** Frases que suenan ahora, si al callar hay que cerrar el motor, y cuántas veces hubo que esperar a que arrancara o aprendiera. */
  private phrases = 0; private closing = false; private waits = 0;
  private coldUntil = 0; private why = ''; private round = 0; private measured: EngineSpeed | null | undefined; private trying: number | undefined;
  readonly voice: VoiceEngine;
  constructor(private readonly options: OwnVoiceEngineOptions) {
    const kept = new Map<string, Uint8Array>(); this.prepared = options.prepared ?? { get: (name) => kept.get(name) ?? null, put: (name, bytes) => { kept.set(name, bytes); } };
    const pocket = new PocketVoiceEngine({ languages: () => this.languages(), canClone: () => this.canClone(), voiceUrl: (voice, signal) => this.offer(voice, signal), endpoint: async (language) => (await this.server(language)).url });
    this.voice = { sampleRate: pocket.sampleRate, languages: () => pocket.languages(), canClone: () => pocket.canClone(), speak: (text, voice, signal) => this.phrase(pocket.speak(text, voice, signal)) };
  }
  private async *phrase(sound: AsyncIterable<Uint8Array>): AsyncIterable<Uint8Array> { this.phrases += 1; try { yield* sound; } finally { this.phrases -= 1; if (this.closing && !this.phrases) this.stop(); } }

  /** Lo instalado y completo, o null. Las huellas se comprobaron al instalar; aquí basta con que esté todo y con su tamaño. */
  installed(): EngineInstall | null {
    try {
      const record = JSON.parse(readFileSync(join(this.options.dir, ENGINE_RECORD), 'utf8')) as EngineInstall; if (record.v !== 1 || record.version !== POCKET_ENGINE.version || !existsSync(join(this.options.dir, ENGINE_PROGRAM))) return null;
      const languages = Object.fromEntries(Object.entries(record.languages).filter(([language, item]) => existsSync(join(this.options.dir, engineConfigFile(language as VoiceLanguage))) && Object.entries(item.files).every(([name, bytes]) => statSync(join(this.options.dir, name)).size === bytes)));
      return Object.keys(languages).length ? { ...record, languages } : null;
    } catch { return null; }
  }
  languages(): VoiceLanguage[] { return Object.keys(this.installed()?.languages ?? {}) as VoiceLanguage[]; }
  canClone(): boolean { return Object.values(this.installed()?.languages ?? {}).some((item) => item?.cloning); }
  running(): boolean { return this.servers.size > 0; }
  /** Arranca ya, para que la primera frase no espere. Nunca lanza. */
  warm(language: VoiceLanguage): void { if (this.languages().includes(language)) void this.server(language).catch(() => undefined); }
  /** Cierra el motor. Lo que estuviera sonando se corta. */
  stop(): void { this.round += 1; this.closing = false; for (const stop of [...this.children]) stop(); this.servers.clear(); this.desk?.server.close(); this.desk = null; this.places.clear(); if (existsSync(this.options.dir)) this.sweep(); }
  /** Tras instalar o ampliar el motor, lo que hubiera en marcha es viejo. */
  reload(): void { this.stop(); this.coldUntil = 0; this.measured = undefined; }
  /** Voz borrada: ni se termina de aprender, ni se guarda, ni vuelve a sonar, y su muestra en claro desaparece ya. El motor recuerda las últimas que recogió: para olvidarla se cierra, en cuanto acabe la frase que otra voz esté diciendo. */
  forget(voiceId: string): void {
    const mine = (name: string) => name.startsWith(`${voiceId}@`); this.forgotten.add(voiceId);
    for (const [name, study] of this.studies) if (mine(name)) { study.stop(); rmSync(study.box, { recursive: true, force: true }); }
    const known = [...this.places.keys()].filter(mine); if (!known.length) return; for (const name of known) this.places.delete(name);
    if (this.phrases) this.closing = true; else this.stop();
  }
  /** Tras un cierre de golpe puede quedar aquí una grabación o una voz en claro. Lo llama Janus al arrancar; el instalador no, que comparte la carpeta con un motor en marcha. */
  clean(): void { rmSync(join(this.options.dir, 'tmp'), { recursive: true, force: true }); }

  /** Lo que tarda de verdad este aparato; null si aún no se ha medido. */
  get speed(): EngineSpeed | null {
    if (this.measured === undefined) try { const { first, ratio, threads } = JSON.parse(readFileSync(join(this.options.dir, ENGINE_SPEED), 'utf8')) as EngineSpeed; this.measured = first >= 0 && ratio > 0 ? { first, ratio, ...(THREADS.some((known) => known === threads) ? { threads } : {}) } : null; } catch { this.measured = null; }
    return this.measured;
  }
  private get threads(): number | undefined { return this.options.threads ?? this.trying ?? this.speed?.threads; }
  /** Deja pasar el sonido y, si la frase es larga, apunta lo que ha tardado. */
  async *timed(stream: AsyncIterable<Uint8Array>, tell?: (speed: EngineSpeed) => void): AsyncIterable<Uint8Array> {
    const start = performance.now(), { waits } = this; let first = 0, size = 0;
    for await (const part of stream) { first ||= performance.now(); size += part.length; yield part; }
    const heard = size / 48000, spent = (performance.now() - start) / 1000; if (heard < 2 || !spent) return;
    const { threads } = this, speed = { first: Math.round(first - start) / 1000, ratio: Math.round((heard / spent) * 100) / 100, ...(threads ? { threads } : {}) }; tell?.(speed); if (this.trying === undefined && waits === this.waits) this.note(speed); // ni las pruebas ni una frase que esperó al arranque dicen lo que tarda
  }
  private note(speed: EngineSpeed): void { this.measured = speed; try { writeFileSync(join(this.options.dir, ENGINE_SPEED), JSON.stringify(speed), { mode: 0o600 }); } catch { /* solo informativo */ } }
  /** Prueba de verdad: habla en ese idioma con todo el camino que usa Janus, y mide. Falla si no suena. */
  async tryOut(language: VoiceLanguage): Promise<EngineSpeed> {
    const base = BASE_VOICES.find((item) => item.language === language); if (!base) throw broken('El motor de voz está incompleto.');
    const say = (text: string) => this.voice.speak(text, { kind: 'preset', name: base.id, language }), found: EngineSpeed[] = [];
    for await (const _ of say(TRIAL[language][0])) { /* el arranque no cuenta */ } for await (const _ of this.timed(say(TRIAL[language][1]), (speed) => { found.push(speed); })) { /* solo se mide */ }
    if (!found[0]) throw broken('El motor de voz no devolvió sonido.'); return found[0];
  }
  /** Con cuántos hilos va mejor este aparato. Casi empatados, gana el menor: calienta menos y deja sitio al resto de Janus. */
  async tune(language: VoiceLanguage): Promise<EngineSpeed> {
    let best: EngineSpeed | null = null;
    try { for (const threads of THREADS) { this.stop(); this.trying = threads; const speed = await this.tryOut(language); if (!best || speed.ratio > best.ratio * 1.1) best = speed; } } finally { this.trying = undefined; this.stop(); }
    this.note(best!); return best!;
  }

  /** El motor nunca recibe las llaves de Janus: solo lo imprescindible para arrancar. */
  private environment(): Record<string, string> { const tmp = this.temp(); return { HOME: tmp, TMPDIR: tmp, SSL_CERT_FILE: this.roots(), RAYON_NUM_THREADS: String(this.threads ?? 4), ...this.options.extraEnv }; }
  private temp(): string { const tmp = join(this.options.dir, 'tmp'); mkdirSync(tmp, { recursive: true, mode: 0o700 }); return tmp; }
  /** El Debian mínimo no trae certificados, y sin ninguno el motor no abre ni una dirección de este mismo aparato. */
  private roots(): string { const file = join(this.options.dir, 'certificados.pem'); if (!existsSync(file)) writeFileSync(file, `${rootCertificates.join('\n')}\n`, { mode: 0o600 }); return file; }
  private launch(args: string[], box: string | undefined) {
    const env = this.environment(), line = engineCommand(this.options.dir, args, { ...(box ? { box } : {}), env });
    const child = spawn('sh', ['-c', LEASH, 'sh', ...line], { detached: true, stdio: ['pipe', 'ignore', 'pipe'], env: box ? hostEnvironment() : { PATH: process.env.PATH ?? '', LANG: 'C.UTF-8', ...env } });
    let said = '', address = ''; child.stderr!.setEncoding('utf8').on('data', (text: string) => { said = (said + text).replace(/\u001b\[[0-9;]*m/g, '').slice(-2000); address ||= /running on (http:\/\/127\.0\.0\.1:\d+) /.exec(said)?.[1] ?? ''; }); child.stdin!.on('error', () => undefined);
    const stop = () => { child.stdin!.end(); }; this.children.add(stop);
    const ended = new Promise<number>((resolve) => { child.once('error', () => resolve(-1)); child.once('exit', (code) => resolve(code ?? -1)); }).finally(() => { this.children.delete(stop); });
    return { stop, ended, address: () => address, said: () => said.trim().split('\n').pop()?.replaceAll(this.options.dir, '…').replace(/https?:\S+/g, '…').slice(0, 160) ?? '' };
  }

  private server(language: VoiceLanguage): Promise<Server> {
    const found = this.servers.get(language);
    if (found) { void found.then((server) => this.touch(language, server, found), () => undefined); return found; }
    if (Date.now() < this.coldUntil) return Promise.reject(broken(this.why)); // acaba de fallar: no insistir en bucle
    const { round } = this, started = this.start(language); this.servers.set(language, started);
    started.then((server) => this.touch(language, server, started), (error: Error) => { if (this.servers.get(language) === started) this.servers.delete(language); if (round === this.round) { this.why = error.message; this.coldUntil = Date.now() + 5000; } }); // cerrarlo a propósito no es un fallo
    return started;
  }
  private touch(language: VoiceLanguage, server: Server, started: Promise<Server>): void {
    clearTimeout(server.idle); server.idle = setTimeout(() => { if (this.phrases) { this.touch(language, server, started); return; } if (this.servers.get(language) === started) this.servers.delete(language); server.stop(); }, this.options.idleMs ?? 10 * 60_000); server.idle.unref();
  }
  private async start(language: VoiceLanguage): Promise<Server> {
    const install = this.installed(), item = install?.languages[language]; if (!install || !item) throw broken('Falta preparar el motor de voz en este aparato.');
    const neutral = Object.keys(item.files).find((name) => name.startsWith(`${language}-voz-`)); if (!neutral) throw broken('El motor de voz está incompleto.');
    const { round } = this; await null; if (round !== this.round) throw broken('Voz detenida.'); // «server» lo apunta antes de seguir
    const job = this.launch(['serve', '--host', '127.0.0.1', '--port', '0', '--config', join(this.options.dir, engineConfigFile(language)), '--default-voice', join(this.options.dir, neutral), '--quantize'], install.box);
    let gone = false; void job.ended.then(() => { gone = true; if (this.servers.get(language) === mine) this.servers.delete(language); });
    const mine = this.servers.get(language), until = Date.now() + (this.options.startMs ?? 90_000);
    while (!gone && Date.now() < until) {
      const url = job.address(); // el puerto lo elige y lo dice el propio motor: otro programa no puede ponerse en su lugar
      const healthy = url && await fetch(`${url}/health`, { signal: AbortSignal.timeout(2000), redirect: 'error' }).then(async (response) => response.ok && ((await response.json()) as { status?: string }).status === 'healthy').catch(() => false);
      if (healthy && !gone) { this.waits += 1; return { url, stop: job.stop }; }
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    job.stop(); throw broken(gone ? `El motor de voz no arrancó. ${job.said()}`.trim() : 'El motor de voz tarda demasiado en arrancar.');
  }

  /** Deja la voz lista y dice dónde recogerla. Cada una se prepara una sola vez. */
  private async offer(voice: EngineVoice, signal?: AbortSignal): Promise<{ url: string; done: (taken: boolean) => void }> {
    const gone = () => voice.kind === 'sample' && this.forgotten.has(voice.key.split('@')[0]!); if (gone()) throw broken('Esa voz se ha borrado.');
    const name = voice.kind === 'preset' ? baseFile(voice.name, voice.language) : `${voice.key}-${voice.language}-${POCKET_ENGINE.version}.estado`;
    if (!this.places.has(name) && !this.ready(name)) {
      if (voice.kind === 'preset') throw broken('Falta una voz de partida: vuelve a preparar el motor.');
      let job = this.preparing.get(name); if (!job) { job = this.study(name, voice.wav, voice.language).then((bytes) => { if (!gone()) this.prepared.put(name, bytes); }).finally(() => this.preparing.delete(name)); this.preparing.set(name, job); }
      await job.catch((error: unknown) => { throw gone() ? broken('Esa voz se ha borrado.') : error; }); this.waits += 1;
    }
    const url = await this.open(); if (gone() || signal?.aborted) throw broken('Voz detenida.');
    const place = this.places.get(name) ?? { path: `/${randomBytes(24).toString('hex')}.safetensors`, waiting: 0 }; this.places.set(name, place); place.waiting += 1;
    return { url: url + place.path, done: (taken) => { place.waiting -= 1; this.sweep(); if (!taken) setTimeout(() => this.sweep(), 5000).unref(); } }; // si se fue antes de tiempo, el motor aún puede estar escribiéndola
  }
  private ready(name: string): Uint8Array | null { if (name.endsWith('.estado')) return this.prepared.get(name); try { return readFileSync(join(this.options.dir, name)); } catch { return null; } }
  /** Mostrador donde el motor recoge las voces: solo contesta en su dirección y mientras hay una petición en marcha. */
  private open(): Promise<string> {
    if (this.desk) return this.desk.url;
    const server = createDesk((request, response) => {
      const name = [...this.places].find(([, place]) => place.waiting > 0 && place.path === request.url)?.[0], bytes = name && request.method === 'GET' ? this.ready(name) : null;
      if (!bytes) { response.statusCode = 404; response.end(); return; } response.writeHead(200, { 'content-length': bytes.length, 'cache-control': 'no-store' }); response.end(bytes);
    }).unref();
    const url = new Promise<string>((resolve, reject) => { server.once('error', () => { if (this.desk?.server === server) this.desk = null; reject(broken('No pude entregar la voz al motor.')); }); server.listen(0, '127.0.0.1', () => { resolve(`http://127.0.0.1:${(server.address() as { port: number }).port}`); }); });
    this.desk = { server, url }; return url;
  }
  /** El motor deja en su carpeta copia de lo que recoge: fuera en cuanto la tiene en memoria. */
  private sweep(): void { if (![...this.places.values()].some((place) => place.waiting > 0)) rmSync(join(this.options.dir, 'tmp', '.cache'), { recursive: true, force: true }); }
  /** El motor escucha la muestra una sola vez; lo que aprende se reutiliza en cada frase. La muestra en claro dura lo que tarda. */
  private async study(name: string, wav: Uint8Array, language: VoiceLanguage): Promise<Uint8Array> {
    const install = this.installed(); if (!install?.languages[language]?.cloning) throw new VoiceForgeError('cloning_unavailable', 'Falta la pieza del motor que permite clonar.');
    const box = mkdtempSync(join(this.temp(), 'voz-')), from = join(box, 'muestra.wav'), to = join(box, 'voz.safetensors');
    try {
      chmodSync(box, 0o700); writeFileSync(from, wav, { mode: 0o600 });
      const job = this.launch(['export-voice', from, to, '--config', join(this.options.dir, engineConfigFile(language))], install.box); this.studies.set(name, { box, stop: job.stop }); const limit = setTimeout(job.stop, 3 * 60_000), code = await job.ended; clearTimeout(limit);
      if (code !== 0 || !existsSync(to)) throw broken(`El motor de voz no pudo aprender esa voz. ${job.said()}`.trim());
      return readFileSync(to);
    } finally { this.studies.delete(name); rmSync(box, { recursive: true, force: true }); }
  }
}
/** Lo que Termux necesita para abrir el contenedor. Ninguna llave. */
export const hostEnvironment = (env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv => Object.fromEntries(Object.entries(env).filter(([key]) => /^(?:PATH|HOME|PREFIX|TMPDIR|LANG|SHELL|LD_PRELOAD|LD_LIBRARY_PATH|BOOTCLASSPATH|EXTERNAL_STORAGE|ANDROID_[A-Z_]+|TERMUX[A-Z_]*)$/.test(key)));
const broken = (message: string) => new VoiceForgeError('engine_failed', message);
