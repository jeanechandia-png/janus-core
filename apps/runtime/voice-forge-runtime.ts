/** Voces propias en Janus: las guarda cifradas, une el taller con el motor de este aparato y atiende a la pantalla y a la voz. */
import { spawn, type ChildProcess } from 'node:child_process';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OwnVoiceEngine } from '../../packages/adapters/src/own-voice-engine.js';
import {
  AI_DISCLOSURE, BASE_VOICES, CLONING_TERMS_URL, HUB_TOKENS_URL, POCKET_ENGINE, SHAPE_LIMITS, VOICE_LANGUAGES, VoiceForge, VoiceForgeError, buildFor, engineFiles, readingScript,
  type ConsentInput, type OwnVoice, type VoiceForgeIntent, type VoiceLanguage, type VoiceStorage,
} from '../../packages/modules/voice-forge/src/index.js';

/** Puestos donde puede sonar una voz propia: los dos botones de «Voz de Janus». */
export const OWN_VOICE_SLOTS = { janus: 'Jean', melanie: 'Melanie' } as const;
export type OwnVoiceSlot = keyof typeof OWN_VOICE_SLOTS;
const isSlot = (value: unknown): value is OwnVoiceSlot => value === 'janus' || value === 'melanie';
/** Cómo suenan los nombres de la casa en español: sin esto el motor dice «Jean» y «Janus» con jota. Van como los dicta el Founder (packages/core/src/transcript-interpretation.ts); en pantalla se escriben igual que siempre. */
export const HOUSE_NAMES: Readonly<Partial<Record<VoiceLanguage, Readonly<Record<string, string>>>>> = { es: { 'InfinitySeed Group': 'Infíniti Sid Grup', InfinitySeed: 'Infíniti Sid', Janus: 'Yanus', JANUS: 'Yanus', Jean: 'Lleán', Melanie: 'Mélani', RutaGo: 'Ruta Go', IBA: 'i be a' } };
const MARK = Buffer.from('JVOZ1\n');
/** Qué puestos tienen voz propia. Va en claro y sin nombres: si un día las voces no se pueden abrir, Janus lo dice en vez de hablar con otra. */
const IN_USE = 'en-uso.json';

export interface VoiceForgeRuntimeOptions {
  /** Carpeta de las voces (cifradas) y carpeta del motor. */
  dir: string; engineDir: string;
  key: Buffer | null;
  /** `null` si no hay nada guardado; `''` si lo hay y no se puede leer. */
  load: () => string | null; save: (value: string) => void;
  minors?: readonly string[];
  engine?: OwnVoiceEngine;
  /** Solo pruebas: qué se ejecuta para preparar el motor. */
  installer?: string[];
}
interface Preparing { text: string; percent: number | null }

export class VoiceForgeRuntime {
  readonly engine: OwnVoiceEngine;
  private made: VoiceForge | null = null;
  private preparing: Preparing | null = null; private installer: ChildProcess | null = null; private trouble = '';
  constructor(private readonly options: VoiceForgeRuntimeOptions) {
    this.engine = options.engine ?? new OwnVoiceEngine({ dir: options.engineDir, prepared: { get: (name) => this.read(name), put: (name, bytes) => { this.learned(name, bytes); } } });
    this.engine.clean();
  }

  /* ── Archivos: AES-256-GCM con el nombre dentro del sello, para que uno no pueda ocupar el lugar de otro ── */
  private path(name: string): string { if (!/^[A-Za-z0-9_@.-]{1,120}$/.test(name) || name.startsWith('.')) throw new VoiceForgeError('unreadable', 'Nombre de archivo no válido.'); return join(this.options.dir, `${name}.voz`); }
  private write(name: string, bytes: Uint8Array): void {
    const { key, dir } = this.options, target = this.path(name); let body: Buffer = Buffer.from(bytes);
    if (key) { const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, iv); cipher.setAAD(Buffer.from(name)); const sealed = Buffer.concat([cipher.update(body), cipher.final()]); body = Buffer.concat([MARK, iv, cipher.getAuthTag(), sealed]); }
    mkdirSync(dir, { recursive: true, mode: 0o700 }); writeFileSync(`${target}.nuevo`, body, { mode: 0o600 }); renameSync(`${target}.nuevo`, target);
  }
  private read(name: string): Uint8Array | null {
    let raw: Buffer; try { raw = readFileSync(this.path(name)); } catch { return null; }
    if (!raw.subarray(0, MARK.length).equals(MARK)) return raw; if (!this.options.key) return null;
    try { const at = MARK.length, open = createDecipheriv('aes-256-gcm', this.options.key, raw.subarray(at, at + 12)); open.setAAD(Buffer.from(name)); open.setAuthTag(raw.subarray(at + 12, at + 28)); return Buffer.concat([open.update(raw.subarray(at + 28)), open.final()]); } catch { return null; }
  }
  /** Lo aprendido se guarda solo si esa voz sigue existiendo. Lo de antes de retocarla se borra al aprender la nueva. */
  private learned(name: string, bytes: Uint8Array): void {
    const voice = this.forge.list().find((item) => name.startsWith(`${item.id}@`)); if (!voice) return; this.write(name, bytes);
    if (name.startsWith(`${voice.id}@${voice.revision}-`)) for (const file of readdirSync(this.options.dir)) if (file.startsWith(`${voice.id}@`) && !file.startsWith(`${voice.id}@${voice.revision}-`)) rmSync(join(this.options.dir, file), { force: true });
  }
  /** Borra la muestra y todo lo que el motor aprendió de ella. */
  private erase(voiceId: string): void { this.engine.forget(voiceId); if (existsSync(this.options.dir)) for (const file of readdirSync(this.options.dir)) if (file.startsWith(`${voiceId}.`) || file.startsWith(`${voiceId}@`)) rmSync(join(this.options.dir, file), { force: true }); }

  get forge(): VoiceForge {
    const storage: VoiceStorage = { load: this.options.load, save: (value) => { this.options.save(value); this.mark(Object.keys((JSON.parse(value) as { use: Record<string, string> }).use)); }, putFile: (name, bytes) => { this.write(name, bytes); }, getFile: (name) => this.read(name), deleteFile: (name) => { this.erase(name.replace(/\.wav$/, '')); } };
    if (this.options.load() === '') throw new VoiceForgeError('unreadable', 'No puedo abrir tus voces propias: la clave de cifrado de este aparato ha cambiado. Para seguir con la de siempre, dime «vuelve a la voz de siempre».');
    return this.made ??= new VoiceForge({ storage, engine: this.engine.voice, bases: BASE_VOICES, names: HOUSE_NAMES, ...(this.options.minors ? { minors: this.options.minors } : {}) });
  }

  private get locked(): boolean { try { return !this.forge; } catch { return true; } }
  private get marks(): string[] { try { return (JSON.parse(readFileSync(join(this.options.dir, IN_USE), 'utf8')) as unknown[]).filter(isSlot); } catch { return []; } }
  private mark(slots: readonly string[]): void {
    const file = join(this.options.dir, IN_USE); if (!slots.length) { rmSync(file, { force: true }); return; }
    mkdirSync(this.options.dir, { recursive: true, mode: 0o700 }); writeFileSync(file, JSON.stringify([...slots].sort()), { mode: 0o600 });
  }

  /** La voz propia que suena en ese puesto; null si sigue la de siempre. */
  active(slot: string): OwnVoice | null { try { return this.forge.active(slot); } catch { return null; } }
  /** ¿Ese puesto es de una voz propia? También si está puesta y no se puede abrir: entonces no habla otra en su lugar. */
  taken(slot: string): boolean { return this.locked ? this.marks.includes(slot) : this.active(slot) !== null; }
  /** `usual`: el idioma de la pantalla, por si la frase es tan corta que no se sabe. */
  speaker(slot: string): ((text: string, usual?: VoiceLanguage) => AsyncIterable<Uint8Array>) | null {
    if (!this.taken(slot)) return null; const voice = this.active(slot);
    return voice ? (text, usual) => this.engine.timed(this.forge.speak(voice.id, text, undefined, usual)) : () => { void this.forge; throw new VoiceForgeError('unreadable', 'No puedo abrir tus voces propias.'); }; // «forge» ya lanza el motivo exacto
  }
  names(): string[] { return this.locked ? [] : this.forge.list().map((voice) => voice.name); }
  /** Vuelve la voz de siempre a ese puesto, aunque la propia ya no se pueda abrir. */
  private free(slot: string): boolean { if (!this.locked) return this.forge.release(slot); const { marks } = this; this.mark(marks.filter((item) => item !== slot)); return marks.includes(slot); }
  /** Solo si las voces ya no se pueden abrir: fuera lo ilegible, para poder crear otras. */
  private reset(): void {
    if (!this.locked) throw new VoiceForgeError('not_found', 'Tus voces se abren bien: no hay nada que rehacer.'); this.engine.stop(); this.made = null;
    if (existsSync(this.options.dir)) for (const file of readdirSync(this.options.dir)) if (/\.voz(?:\.nuevo)?$/.test(file) || file === IN_USE) rmSync(join(this.options.dir, file), { force: true });
    this.options.save(JSON.stringify({ v: 1, voices: [], use: {} }));
  }
  /** Si una voz propia está en uso, el motor se prepara antes de la primera frase. */
  warm(): void { const voice = this.active('melanie') ?? this.active('janus'); if (voice) this.engine.warm(voice.language); }
  stop(): void { this.installer?.kill(); this.engine.stop(); }

  view() {
    const install = this.engine.installed(), languages = this.engine.languages(), possible = buildFor(process.platform, process.arch) !== null, megas = (cloning: boolean) => Math.round(engineFiles('es', cloning).reduce((sum, file) => sum + file.bytes, (buildFor(process.platform, process.arch)?.bytes ?? 0)) / 1e6);
    let voices: OwnVoice[] = [], uses: Record<string, string> = {}, error = this.trouble; try { voices = this.forge.list(); uses = this.forge.uses(); } catch (problem) { error = message(problem); }
    return {
      engine: { ready: languages.length > 0, possible, languages, cloning: this.engine.canClone(), preparing: this.preparing, error, speed: this.engine.speed, name: `${POCKET_ENGINE.name} ${install?.version ?? POCKET_ENGINE.version}`, credit: POCKET_ENGINE.credit, size: { design: megas(false), clone: megas(true) }, termsUrl: CLONING_TERMS_URL, tokensUrl: HUB_TOKENS_URL, sealed: Boolean(this.options.key) },
      voices: voices.map((voice) => ({ id: voice.id, name: voice.name, kind: voice.kind, language: voice.language, description: voice.description ?? '', shape: voice.shape ?? null, seconds: Math.round(voice.seconds), credit: BASE_VOICES.find((base) => base.id === voice.base)?.credit ?? '', heard: voice.heard === voice.revision, person: voice.consent?.person ?? '', grantedAt: voice.consent?.grantedAt ?? '', slots: Object.keys(uses).filter((slot) => uses[slot] === voice.id) })),
      locked: this.locked, slots: OWN_VOICE_SLOTS, limits: SHAPE_LIMITS, languages: VOICE_LANGUAGES, notice: AI_DISCLOSURE,
    };
  }

  /** Órdenes de la pantalla. La sesión del dueño ya está comprobada. */
  async act(body: Record<string, unknown>): Promise<Record<string, unknown>> {
    const id = String(body.id ?? ''), language = body.language === 'nl' ? 'nl' as const : 'es' as const;
    switch (body.action) { // esto vale también cuando las voces guardadas no se pueden abrir
      case 'reset': this.reset(); return {};
      case 'release': if (!isSlot(body.slot)) throw new VoiceForgeError('not_found', 'Ese puesto no existe.'); this.free(body.slot); return {};
      case 'prepare': this.prepare({ languages: Array.isArray(body.languages) ? body.languages.map(String) : ['es'], token: typeof body.token === 'string' ? body.token.trim() : '' }); return {};
    }
    const { forge } = this;
    switch (body.action) {
      case 'design': { this.need(); const voice = await forge.design({ description: String(body.description ?? ''), name: String(body.name ?? ''), language: this.engine.languages().includes(language) ? language : this.engine.languages()[0]! }); return { id: voice.id }; }
      case 'adjust': return { id: forge.adjust(id, body.shape).id };
      case 'another': return { id: forge.another(id).id };
      case 'rename': return { id: forge.rename(id, String(body.name ?? '')).id };
      case 'use': if (!isSlot(body.slot)) throw new VoiceForgeError('not_found', 'Ese puesto no existe.'); forge.use(body.slot, id); this.warm(); return { id };
      case 'remove': forge.remove(id); return {};
      case 'script': return { script: readingScript(language, String(body.person ?? '').trim() || 'Jean') };
      default: throw new VoiceForgeError('not_found', 'No conozco esa orden.');
    }
  }
  clone(wav: Uint8Array, about: Record<string, unknown>): Record<string, unknown> {
    if (!this.options.key) throw new VoiceForgeError('unreadable', 'Falta la clave de cifrado de este aparato: sin ella no guardo la voz de nadie.');
    const consent: ConsentInput = { subject: about.subject === 'adult' ? 'adult' : 'self', person: String(about.person ?? ''), adult: about.adult === true, agreed: about.agreed === true, original: about.original === true };
    const { voice, report } = this.forge.clone({ wav, consent, name: String(about.name ?? ''), language: about.language === 'nl' ? 'nl' : 'es' }); return { id: voice.id, advice: report.advice };
  }
  /** Oír una voz: con matices en prueba, al instante; sin ellos, con el motor y tal como hablará. */
  async *listen(body: Record<string, unknown>, signal: AbortSignal): AsyncIterable<Uint8Array> {
    const id = String(body.id ?? ''); if (body.shape !== undefined) { yield this.forge.sketch(id, body.shape); return; }
    this.need(); yield* this.engine.timed(this.forge.preview(id, typeof body.text === 'string' ? body.text.slice(0, 300) : undefined, signal));
  }
  private need(): void { if (!this.engine.languages().length) throw new VoiceForgeError('engine_failed', this.preparing ? 'El motor de voz todavía se está preparando.' : 'Antes hay que preparar el motor de voz: menú ☰ → Voces propias.'); }

  /** Descarga y comprueba el motor en segundo plano. La llave solo viaja al instalador y se olvida. */
  prepare(options: { languages?: string[]; token?: string } = {}): void {
    if (this.preparing) return; const languages = (options.languages ?? ['es']).filter((item): item is VoiceLanguage => (VOICE_LANGUAGES as readonly string[]).includes(item)), token = options.token ?? '';
    if (token && !/^hf_[A-Za-z0-9]{10,200}$/.test(token)) throw new VoiceForgeError('cloning_unavailable', 'Esa llave no parece de Hugging Face: empieza por «hf_».');
    const [program, ...base] = this.options.installer ?? [process.execPath, '--import', 'tsx', fileURLToPath(new URL('../../scripts/tablet/own-voice-provision.ts', import.meta.url))];
    const clean = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/KEY|TOKEN|SECRET|PASSWORD|PEM/i.test(name)));
    this.preparing = { text: 'Preparando el motor…', percent: null }; this.trouble = ''; let line = '', wrong = '';
    const child = this.installer = spawn(program!, [...base, '--dir', this.options.engineDir, '--languages', languages.length ? languages.join(',') : 'es', ...(token ? ['--cloning'] : [])], { cwd: fileURLToPath(new URL('../../', import.meta.url)), stdio: ['ignore', 'pipe', 'pipe'], env: { ...clean, ...(token ? { HF_TOKEN: token } : {}) } });
    child.stdout!.setEncoding('utf8').on('data', (text: string) => { const lines = (line + text).split('\n'); line = lines.pop() ?? ''; for (const item of lines) try { const step = JSON.parse(item) as { step?: string; text?: string; percent?: number }; if (step.step === 'probar') this.engine.stop(); if (step.text) this.preparing = { text: `${step.text}…`, percent: step.percent ?? null }; } catch { /* otra salida */ } });
    child.stderr!.setEncoding('utf8').on('data', (text: string) => { wrong = (wrong + text).slice(-1000); });
    const done = (code: number | null) => { if (this.installer !== child) return; this.installer = null; if (code !== 0) { this.preparing = null; this.trouble = wrong.trim().split('\n').pop()?.slice(0, 300) || 'No se pudo preparar el motor. Vuelve a intentarlo.'; return; } this.engine.reload(); this.preparing = null; this.engine.warm(this.engine.languages()[0] ?? 'es'); };
    child.once('error', () => { done(-1); }); child.once('exit', (code) => { done(code); });
  }
  /** Respuesta a una orden hablada o escrita del dueño. */
  async answer(intent: VoiceForgeIntent, approve: (label: string) => Promise<{ approved: boolean; status: string }>): Promise<string> {
    const where = 'menú ☰ → Voces propias';
    try {
      const find = (name: string) => { const voice = this.forge.named(name); if (!voice) throw new VoiceForgeError('not_found', `No tengo ninguna voz propia que se llame «${name}».`); return voice; };
      switch (intent.type) {
        case 'open': return `Para clonar una voz hay que grabarla o traer una grabación original: ${where} → Clonar.`;
        case 'prepare': if (this.preparing) return `Ya lo estoy preparando: ${this.preparing.text}`; if (this.engine.languages().length) return 'El motor de voz ya está preparado en este aparato.'; this.prepare(); return `Empiezo a preparar el motor de voz. Son unos ${this.view().engine.size.design} megas y solo se descargan una vez; sigue el avance en ${where}.`;
        case 'list': { const { voices } = this.view(); this.forge; return voices.length ? `Tus voces propias: ${voices.map((voice) => `«${voice.name}» (${voice.kind === 'clone' ? 'clonada' : 'creada'}${voice.slots.length ? `, suena en ${voice.slots.map((slot) => OWN_VOICE_SLOTS[slot as OwnVoiceSlot]).join(' y ')}` : ''})`).join(', ')}.` : 'Todavía no tienes voces propias. Dime, por ejemplo: «crea una voz de mujer cálida que se llame Aurora».'; }
        case 'design': { this.need(); const voice = await this.forge.design({ description: intent.description, name: intent.name, language: this.engine.languages()[0]! }); return `He creado la voz «${voice.name}». Escúchala y ajústala en ${where}.`; }
        case 'use': { const voice = find(intent.name), slot = intent.slot || 'janus'; this.forge.use(slot, voice.id); this.warm(); return `Hecho: «${voice.name}» suena ahora cuando eliges ${OWN_VOICE_SLOTS[slot]}. ${slot === 'janus' ? 'La voz de Melanie no cambia.' : 'Para volver a la de siempre, dime «vuelve a la voz de siempre».'}`; }
        case 'release': { const freed = (Object.keys(OWN_VOICE_SLOTS) as OwnVoiceSlot[]).filter((slot) => this.free(slot)); return freed.length ? `Hecho: ${freed.map((slot) => OWN_VOICE_SLOTS[slot]).join(' y ')} ${freed.length > 1 ? 'vuelven' : 'vuelve'} a sonar como siempre.` : 'Ya suenan las voces de siempre.'; }
        case 'remove': { const voice = find(intent.name), outcome = await approve(`Borrar la voz propia «${voice.name}» y su grabación. No se puede deshacer.`); if (!outcome.approved) return outcome.status === 'expired' ? 'Pasó el tiempo sin tu aprobación: la voz sigue ahí.' : 'De acuerdo, no la borro.'; this.forge.remove(voice.id); return `Borrada: ya no queda nada de «${voice.name}».`; }
      }
    } catch (error) { return message(error); }
  }
}
/** Lo que se puede enseñar de un fallo: nunca rutas ni detalles internos. */
export const message = (error: unknown): string => (error instanceof VoiceForgeError ? error.message : 'La voz propia no está disponible ahora mismo.');
