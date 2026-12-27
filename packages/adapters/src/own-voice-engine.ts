// Motor de las voces propias en este aparato: arranca cuando hace falta, se para solo y prepara cada voz una única vez.
// Lo instala scripts/tablet/own-voice-provision.ts. En Android el programa corre encerrado en un Debian mínimo que solo ve la carpeta del motor.
// El servidor escucha en 127.0.0.1 con una voz neutra: la voz de una persona viaja en cada petición y nunca queda servida a otras aplicaciones.
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { POCKET_ENGINE, PocketVoiceEngine, VoiceForgeError, baseFile, type EngineVoice, type VoiceLanguage } from '../../modules/voice-forge/src/index.js';

export interface EngineInstall {
  v: 1; version: string; preparedAt: string;
  /** Presente en Android: nombre del contenedor donde corre. */
  box?: string;
  /** Por idioma: si sabe clonar y el tamaño de cada archivo ya verificado por su huella. */
  languages: Partial<Record<VoiceLanguage, { cloning: boolean; files: Record<string, number> }>>;
}
export const ENGINE_PROGRAM = 'pocket-tts', ENGINE_RECORD = 'installed.json';
export const engineConfigFile = (language: VoiceLanguage): string => `${language}.yaml`;

/** Orden completa para ejecutar el motor en este aparato. */
export function engineCommand(dir: string, args: string[], options: { box?: string; env?: Record<string, string> } = {}): string[] {
  const program = join(dir, ENGINE_PROGRAM); if (!options.box) return [program, ...args];
  return ['proot-distro', 'login', options.box, '--isolated', '--bind', `${dir}:${dir}`, ...Object.entries(options.env ?? {}).flatMap(([key, value]) => ['--env', `${key}=${value}`]), '--', program, ...args];
}
// El motor vive colgado de la entrada de este proceso: si Janus termina, aunque sea de golpe, se cierra y no queda nada suelto.
const LEASH = `exec 3<&0; "$@" </dev/null 3<&- & p=$!; ( cat <&3 >/dev/null; trap '' TERM; kill -TERM 0; sleep 2; kill -KILL 0 ) 2>/dev/null & wait $p`;

export interface OwnVoiceEngineOptions {
  dir: string;
  /** Lo ya preparado de cada voz, guardado cifrado por el anfitrión. */
  prepared?: { get(name: string): Uint8Array | null; put(name: string, bytes: Uint8Array): void };
  idleMs?: number; startMs?: number; threads?: number;
  /** Solo pruebas: variables para el motor de mentira. */
  extraEnv?: Record<string, string>;
}
interface Server { url: string; stop(): void; idle?: NodeJS.Timeout }

export class OwnVoiceEngine {
  private readonly servers = new Map<VoiceLanguage, Promise<Server>>();
  private readonly preparing = new Map<string, Promise<Uint8Array>>();
  private readonly memory = new Map<string, Uint8Array>();
  private readonly children = new Set<() => void>();
  private coldUntil = 0; private why = '';
  readonly voice: PocketVoiceEngine;
  constructor(private readonly options: OwnVoiceEngineOptions) {
    this.voice = new PocketVoiceEngine({ languages: () => this.languages(), canClone: () => this.canClone(), voiceFile: (voice, signal) => this.voiceFile(voice, signal), endpoint: async (language) => (await this.server(language)).url });
  }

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
  stop(): void { for (const stop of [...this.children]) stop(); this.servers.clear(); this.memory.clear(); }
  /** Tras instalar o ampliar el motor, lo que hubiera en marcha es viejo. */
  reload(): void { this.stop(); this.coldUntil = 0; }
  forget(voiceId: string): void { for (const name of [...this.memory.keys()]) if (name.startsWith(`${voiceId}@`)) this.memory.delete(name); }

  /** El motor nunca recibe las llaves de Janus: solo lo imprescindible para arrancar. */
  private environment(): Record<string, string> { return { TMPDIR: this.temp(), RAYON_NUM_THREADS: String(this.options.threads ?? 4), ...this.options.extraEnv }; }
  private temp(): string { const tmp = join(this.options.dir, 'tmp'); mkdirSync(tmp, { recursive: true, mode: 0o700 }); return tmp; }
  private launch(args: string[], box: string | undefined) {
    const env = this.environment(), line = engineCommand(this.options.dir, args, { ...(box ? { box } : {}), env });
    const child = spawn('sh', ['-c', LEASH, 'sh', ...line], { detached: true, stdio: ['pipe', 'ignore', 'pipe'], env: box ? hostEnvironment() : { PATH: process.env.PATH ?? '', HOME: env.TMPDIR!, LANG: 'C.UTF-8', ...env } });
    let said = ''; child.stderr!.setEncoding('utf8').on('data', (text: string) => { said = (said + text).slice(-2000); }); child.stdin!.on('error', () => undefined);
    const stop = () => { child.stdin!.end(); }; this.children.add(stop);
    const ended = new Promise<number>((resolve) => { child.once('error', () => resolve(-1)); child.once('exit', (code) => resolve(code ?? -1)); }).finally(() => { this.children.delete(stop); });
    return { stop, ended, said: () => said.replace(/\u001b\[[0-9;]*m/g, '').trim().split('\n').pop()?.replaceAll(this.options.dir, '…').slice(0, 160) ?? '' };
  }

  private server(language: VoiceLanguage): Promise<Server> {
    const found = this.servers.get(language);
    if (found) { void found.then((server) => this.touch(language, server), () => undefined); return found; }
    if (Date.now() < this.coldUntil) return Promise.reject(broken(this.why)); // acaba de fallar: no insistir en bucle
    const started = this.start(language); this.servers.set(language, started);
    started.then((server) => this.touch(language, server), (error: Error) => { if (this.servers.get(language) === started) this.servers.delete(language); this.why = error.message; this.coldUntil = Date.now() + 5000; });
    return started;
  }
  private touch(language: VoiceLanguage, server: Server): void {
    clearTimeout(server.idle); server.idle = setTimeout(() => { this.servers.delete(language); server.stop(); }, this.options.idleMs ?? 10 * 60_000); server.idle.unref();
  }
  private async start(language: VoiceLanguage): Promise<Server> {
    const install = this.installed(), item = install?.languages[language]; if (!install || !item) throw broken('Falta preparar el motor de voz en este aparato.');
    const neutral = Object.keys(item.files).find((name) => name.startsWith(`${language}-voz-`)); if (!neutral) throw broken('El motor de voz está incompleto.');
    const port = await freePort(), url = `http://127.0.0.1:${port}`, job = this.launch(['serve', '--host', '127.0.0.1', '--port', String(port), '--config', join(this.options.dir, engineConfigFile(language)), '--default-voice', join(this.options.dir, neutral), '--quantize'], install.box);
    let gone = false; void job.ended.then(() => { gone = true; if (this.servers.get(language) === mine) this.servers.delete(language); });
    const mine = this.servers.get(language), until = Date.now() + (this.options.startMs ?? 90_000);
    while (!gone && Date.now() < until) {
      const healthy = await fetch(`${url}/health`, { signal: AbortSignal.timeout(2000), redirect: 'error' }).then(async (response) => response.ok && ((await response.json()) as { status?: string }).status === 'healthy').catch(() => false);
      if (healthy && !gone) return { url, stop: job.stop };
      await new Promise((resolve) => setTimeout(resolve, 120));
    }
    job.stop(); throw broken(gone ? `El motor de voz no arrancó. ${job.said()}`.trim() : 'El motor de voz tarda demasiado en arrancar.');
  }

  private remember(name: string, bytes: Uint8Array): Uint8Array { this.memory.delete(name); this.memory.set(name, bytes); if (this.memory.size > 3) this.memory.delete(this.memory.keys().next().value!); return bytes; }
  private async voiceFile(voice: EngineVoice, signal?: AbortSignal): Promise<{ bytes: Uint8Array; kind: 'state' }> {
    const name = voice.kind === 'preset' ? baseFile(voice.name, voice.language) : `${voice.key}-${voice.language}-${POCKET_ENGINE.version}.estado`, kept = this.memory.get(name);
    if (kept) return { bytes: this.remember(name, kept), kind: 'state' };
    if (voice.kind === 'preset') { try { return { bytes: this.remember(name, readFileSync(join(this.options.dir, name))), kind: 'state' }; } catch { throw broken('Falta una voz de partida: vuelve a preparar el motor.'); } }
    const saved = this.options.prepared?.get(name); if (saved) return { bytes: this.remember(name, saved), kind: 'state' };
    let job = this.preparing.get(name); if (!job) { job = this.study(voice.wav, voice.language).then((bytes) => { this.options.prepared?.put(name, bytes); return bytes; }).finally(() => this.preparing.delete(name)); this.preparing.set(name, job); }
    const bytes = await job; if (signal?.aborted) throw broken('Voz detenida.'); return { bytes: this.remember(name, bytes), kind: 'state' };
  }
  /** El motor escucha la muestra una sola vez; lo que aprende se reutiliza en cada frase. La muestra en claro dura lo que tarda. */
  private async study(wav: Uint8Array, language: VoiceLanguage): Promise<Uint8Array> {
    const install = this.installed(); if (!install?.languages[language]?.cloning) throw new VoiceForgeError('cloning_unavailable', 'Falta la pieza del motor que permite clonar.');
    const box = mkdtempSync(join(this.temp(), 'voz-')), from = join(box, 'muestra.wav'), to = join(box, 'voz.safetensors');
    try {
      chmodSync(box, 0o700); writeFileSync(from, wav, { mode: 0o600 });
      const job = this.launch(['export-voice', from, to, '--config', join(this.options.dir, engineConfigFile(language))], install.box), limit = setTimeout(job.stop, 3 * 60_000), code = await job.ended; clearTimeout(limit);
      if (code !== 0 || !existsSync(to)) throw broken(`El motor de voz no pudo aprender esa voz. ${job.said()}`.trim());
      return readFileSync(to);
    } finally { rmSync(box, { recursive: true, force: true }); }
  }
}
/** Lo que Termux necesita para abrir el contenedor. Ninguna llave. */
export const hostEnvironment = (env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv => Object.fromEntries(Object.entries(env).filter(([key]) => /^(?:PATH|HOME|PREFIX|TMPDIR|LANG|SHELL|LD_PRELOAD|LD_LIBRARY_PATH|BOOTCLASSPATH|EXTERNAL_STORAGE|ANDROID_[A-Z_]+|TERMUX[A-Z_]*)$/.test(key)));
const broken = (message: string) => new VoiceForgeError('engine_failed', message);
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => { const probe = createServer(); probe.once('error', reject); probe.listen(0, '127.0.0.1', () => { const { port } = probe.address() as { port: number }; probe.close(() => resolve(port)); }); });
}
