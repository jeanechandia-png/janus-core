/** El taller de voces: crear, clonar, escuchar, poner en uso y borrar. El anfitrión pone el motor, el cifrado y las pantallas. */
import { randomUUID } from 'node:crypto';
import { grantConsent, namesMinor, type ConsentInput } from './consent.js';
import { cleanShape, describeVoice, LiveShaper, readVoice, shapeSound, variant, type VoiceGender, type VoiceReading } from './shape.js';
import { languageOf, speakable } from './text.js';
import { VOICE_LANGUAGES, VoiceForgeError, type EngineVoice, type OwnVoice, type VoiceEngine, type VoiceLanguage, type VoiceShape, type VoiceStorage } from './types.js';
import { AI_NOTICE, checkSample, fromPcm16, readWav, tidySample, toPcm16, writeWav, type SampleReport, type Sound } from './wav.js';

/** Voz del motor sobre la que se diseña, con su licencia. */
export interface BaseVoice { id: string; gender: VoiceGender; language: VoiceLanguage; credit: string }
export interface VoiceForgeOptions {
  storage: VoiceStorage;
  engine: VoiceEngine;
  bases: readonly BaseVoice[];
  /** Personas menores de la casa: su voz no se clona aquí aunque alguien marque la casilla. */
  minors?: readonly string[];
  /** Nombres que el motor leería mal, por idioma, escritos como suenan. */
  names?: Readonly<Partial<Record<VoiceLanguage, Readonly<Record<string, string>>>>>;
  now?: () => Date;
  newId?: () => string;
}
interface State { v: 1; voices: OwnVoice[]; use: Record<string, string> }

export const MAX_VOICES = 24;
/** Lo que dice una voz cuando se la escucha por primera vez; también es la muestra de la que nace una voz diseñada. */
export const PREVIEW_TEXT: Readonly<Record<VoiceLanguage, string>> = Object.freeze({
  es: 'Hola, soy una voz creada en Janus. Hablo con calma y con claridad. ¿Te gusta cómo sueno? ¡Me encantaría acompañarte cada día!',
  nl: 'Hallo, ik ben een stem die in Janus is gemaakt. Ik praat rustig en duidelijk. Vind je dat ik goed klink? Ik help je graag, elke dag!',
});
const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const copy = (voice: OwnVoice): OwnVoice => structuredClone(voice);

export class VoiceForge {
  private readonly state: State;
  private readonly seeds = new Map<string, Uint8Array>(); private readonly readings = new Map<string, VoiceReading>();
  constructor(private readonly options: VoiceForgeOptions) { this.state = this.read(); }

  private read(): State {
    const saved = this.options.storage.load(); if (!saved) return { v: 1, voices: [], use: {} };
    // Un registro que no se entiende nunca se da por vacío: guardarlo encima borraría las voces.
    try { const state = JSON.parse(saved) as State; if (state.v === 1 && Array.isArray(state.voices) && state.use && typeof state.use === 'object') return state; } catch { /* se dice abajo */ }
    throw new VoiceForgeError('unreadable', 'No puedo leer las voces guardadas. No he cambiado nada.');
  }
  private save(): void { this.options.storage.save(JSON.stringify(this.state)); }
  private now(): Date { return this.options.now?.() ?? new Date(); }
  private voice(id: string): OwnVoice { const found = this.state.voices.find((item) => item.id === id); if (!found) throw new VoiceForgeError('not_found', 'No encuentro esa voz.'); return found; }

  list(): OwnVoice[] { return this.state.voices.map(copy); }
  get(id: string): OwnVoice { return copy(this.voice(id)); }
  /** Por nombre, sin mirar tildes ni mayúsculas. */
  named(name: string): OwnVoice | null { const found = this.state.voices.find((item) => fold(item.name) === fold(name)); return found ? copy(found) : null; }
  uses(): Record<string, string> { return { ...this.state.use }; }
  /** La voz propia que suena en ese puesto, o null si sigue la de siempre. */
  active(slot: string): OwnVoice | null { const found = this.state.voices.find((item) => item.id === this.state.use[slot]); return found ? copy(found) : null; }

  private name(wanted: string | undefined, fallback: string, except = ''): string {
    let name = String(wanted ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
    if (!name) { name = fallback; for (let i = 2; this.state.voices.some((item) => fold(item.name) === fold(name)); i += 1) name = `${fallback} ${i}`; }
    if (!/^[\p{L}\p{N}][\p{L}\p{N} .'-]{0,39}$/u.test(name)) throw new VoiceForgeError('bad_name', 'Ponle un nombre corto, solo con letras y números.');
    if (this.state.voices.some((item) => item.id !== except && fold(item.name) === fold(name))) throw new VoiceForgeError('name_taken', `Ya hay una voz que se llama «${name}». Dime otro nombre.`);
    return name;
  }
  private add(voice: Omit<OwnVoice, 'id' | 'createdAt' | 'sample' | 'revision'>, sound: Sound): OwnVoice {
    if (this.state.voices.length >= MAX_VOICES) throw new VoiceForgeError('too_many', `Ya hay ${MAX_VOICES} voces guardadas. Borra alguna que no uses.`);
    const id = `voz_${(this.options.newId ?? randomUUID)().replace(/[^A-Za-z0-9]/g, '').slice(0, 24)}`, sample = `${id}.wav`;
    this.options.storage.putFile(sample, writeWav(sound, voice.kind === 'design' ? AI_NOTICE : ''));
    const made: OwnVoice = { ...voice, id, sample, createdAt: this.now().toISOString(), revision: 1 };
    this.state.voices.push(made); this.save(); return copy(made);
  }

  /** Inventa una voz a partir de cómo la describen. No imita a nadie: transforma una voz base con licencia libre. */
  async design(input: { description: string; name?: string; language?: VoiceLanguage; base?: string; shape?: unknown }, signal?: AbortSignal): Promise<OwnVoice> {
    const language = input.language ?? 'es'; if (!VOICE_LANGUAGES.includes(language)) throw new VoiceForgeError('bad_sample', 'Ese idioma no está disponible.');
    const name = () => this.name(input.name, language === 'nl' ? 'Nieuwe stem' : 'Voz nueva'), description = String(input.description ?? '').replace(/\s+/g, ' ').trim().slice(0, 300), wanted = describeVoice(description);
    name(); const base = this.options.bases.find((item) => item.id === input.base) ?? this.base(language, wanted.gender);
    const sound = await this.collect(this.options.engine.speak(this.aloud(PREVIEW_TEXT[language], language), { kind: 'preset', name: base.id, language }, signal));
    return this.add({ name: name(), kind: 'design', language, base: base.id, description, shape: input.shape === undefined ? wanted.shape : cleanShape(input.shape), seconds: sound.samples.length / sound.rate }, sound);
  }
  private base(language: VoiceLanguage, gender: VoiceGender | null): BaseVoice {
    const own = this.options.bases.filter((item) => item.language === language), found = own.find((item) => !gender || item.gender === gender) ?? own[0] ?? this.options.bases[0];
    if (!found) throw new VoiceForgeError('engine_failed', 'El motor de voz no tiene ninguna voz de partida.');
    return found;
  }

  /** Clona la voz de una persona adulta que lo autoriza, desde una grabación original. */
  clone(input: { wav: Uint8Array; consent: ConsentInput; name?: string; language?: VoiceLanguage }): { voice: OwnVoice; report: SampleReport } {
    const language = input.language ?? 'es'; if (!VOICE_LANGUAGES.includes(language)) throw new VoiceForgeError('bad_sample', 'Ese idioma no está disponible.');
    if (!this.options.engine.canClone()) throw new VoiceForgeError('cloning_unavailable', 'Para clonar falta un permiso gratuito del motor. Está explicado en Voces propias.');
    const consent = grantConsent(input.consent, language, input.wav, this.now(), this.options.minors), name = this.adults(this.name(input.name, consent.person));
    const sound = readWav(input.wav), report = checkSample(sound); if (report.problems.length) throw new VoiceForgeError('bad_sample', report.problems.join(' '));
    const tidy = tidySample(sound, this.options.engine.sampleRate);
    return { voice: this.add({ name, kind: 'clone', language, consent, seconds: tidy.samples.length / tidy.rate }, tidy), report };
  }

  /** Cambia los matices de una voz diseñada. Hay que volver a escucharla antes de ponerla en uso. */
  adjust(id: string, shape: unknown): OwnVoice {
    const voice = this.voice(id); if (voice.kind !== 'design') throw new VoiceForgeError('not_found', 'Una voz clonada suena como la persona: no se ajusta.');
    voice.shape = cleanShape({ ...voice.shape, ...(shape && typeof shape === 'object' ? shape : {}) }); voice.revision += 1; this.save(); return copy(voice);
  }
  /** Otra voz distinta con la misma descripción. */
  another(id: string): OwnVoice { const voice = this.voice(id); return this.adjust(id, variant(describeVoice(voice.description ?? '').shape, voice.revision + 1)); }
  rename(id: string, name: string): OwnVoice { const voice = this.voice(id), next = this.name(name, voice.name, id); voice.name = voice.kind === 'clone' ? this.adults(next) : next; this.save(); return copy(voice); }
  /** Una voz clonada tampoco puede llevar el nombre de una persona menor de la casa. */
  private adults(name: string): string { if (namesMinor(name, this.options.minors)) throw new VoiceForgeError('minor_blocked', `Aquí solo se clonan voces de personas adultas: «${name}» no puede ser su nombre.`); return name; }

  /** Muestra inmediata de una voz diseñada mientras se ajusta: no usa el motor. PCM de 16 bits. */
  sketch(id: string, shape?: unknown): Uint8Array {
    const voice = this.voice(id); if (voice.kind !== 'design') throw new VoiceForgeError('not_found', 'Esa voz no se ajusta.');
    return toPcm16(shapeSound(this.sample(voice), shape === undefined ? voice.shape! : cleanShape({ ...voice.shape, ...(shape && typeof shape === 'object' ? shape : {}) })).samples);
  }
  /** Cómo suena de verdad, con el motor. Al terminar de oírla entera ya se puede poner en uso. */
  async *preview(id: string, text?: string, signal?: AbortSignal): AsyncIterable<Uint8Array> {
    const voice = this.voice(id), revision = voice.revision; let heard = false;
    for await (const part of this.speak(id, text?.trim() || PREVIEW_TEXT[voice.language], signal)) { heard = true; yield part; }
    if (heard && !signal?.aborted) this.listened(voice, revision);
  }
  private listened(voice: OwnVoice, revision: number): void { if (voice.heard === revision || !this.state.voices.includes(voice)) return; voice.heard = revision; this.save(); }

  /** El dueño la ha escuchado y la quiere en ese puesto. */
  use(slot: string, id: string): OwnVoice {
    const voice = this.voice(id); if (voice.heard !== voice.revision) throw new VoiceForgeError('not_approved', `Escucha primero a «${voice.name}»; si te gusta, la pongo.`);
    voice.approvedAt ??= this.now().toISOString(); this.state.use[slot] = id; this.save(); return copy(voice);
  }
  /** Vuelve la voz de siempre a ese puesto. */
  release(slot: string): boolean { const had = slot in this.state.use; delete this.state.use[slot]; if (had) this.save(); return had; }
  /** Borra la voz, su muestra y su autorización, y la quita de donde sonara. Retirar el permiso es esto. */
  remove(id: string): string[] {
    const voice = this.voice(id), freed = Object.keys(this.state.use).filter((slot) => this.state.use[slot] === id);
    this.options.storage.deleteFile(voice.sample); this.seeds.clear(); this.readings.clear(); for (const slot of freed) delete this.state.use[slot];
    this.state.voices = this.state.voices.filter((item) => item.id !== id); this.save(); return freed;
  }

  private aloud(text: string, language: VoiceLanguage): string { return speakable(text, language, this.options.names?.[language]); }
  private sample(voice: OwnVoice): Sound {
    const bytes = this.options.storage.getFile(voice.sample); if (!bytes) throw new VoiceForgeError('unreadable', `Falta la muestra de «${voice.name}». Créala de nuevo.`);
    return readWav(bytes);
  }
  /** Cómo hay que pedirle esta voz al motor. Con una diseñada y un motor que imita, se le da la muestra ya transformada. */
  private engineVoice(voice: OwnVoice, language: VoiceLanguage): EngineVoice {
    if (voice.kind === 'design' && !this.options.engine.canClone()) return { kind: 'preset', name: voice.base!, language };
    const key = `${voice.id}@${voice.revision}`; let wav = this.seeds.get(key);
    if (!wav) { wav = writeWav(voice.kind === 'clone' ? this.sample(voice) : shapeSound(this.sample(voice), voice.shape!)); this.seeds.set(key, wav); if (this.seeds.size > 3) this.seeds.delete(this.seeds.keys().next().value!); }
    return { kind: 'sample', key, wav, language };
  }
  /** Habla con esa voz. Entrega PCM de 16 bits a la frecuencia del motor según se va generando. `usual` es el idioma de la pantalla: decide cuando la frase no basta («Prima.», «Listo.»). */
  async *speak(id: string, text: string, signal?: AbortSignal, usual?: VoiceLanguage): AsyncIterable<Uint8Array> {
    const voice = this.voice(id), engine = this.options.engine, heard = languageOf(text, usual ?? voice.language), fluent = heard !== voice.language && engine.canClone() && engine.languages().includes(heard);
    const language = fluent ? heard : voice.language, said = this.aloud(text, language); if (!said) throw new VoiceForgeError('empty_text', 'No hay texto que decir.');
    if (voice.kind === 'clone' && !engine.canClone()) throw new VoiceForgeError('cloning_unavailable', 'Falta la pieza del motor que permite clonar.');
    const source = this.engineVoice(voice, language), gone = () => !this.state.voices.includes(voice); // si la borran a media frase, se calla
    if (source.kind === 'sample') { for await (const part of engine.speak(said, source, signal)) { if (gone()) return; yield part; } return; }
    const shaper = new LiveShaper(voice.shape!, this.reading(voice), engine.sampleRate); // sin imitación, la forma se aplica al sonido según sale del motor
    for await (const part of engine.speak(said, source, signal)) { if (gone()) return; const ready = shaper.push(fromPcm16(part)); if (ready.length) yield toPcm16(ready); }
    const rest = signal?.aborted ? null : shaper.end(); if (rest?.length) yield toPcm16(rest);
  }
  private reading(voice: OwnVoice): VoiceReading {
    const key = `${voice.id}@${voice.revision}`; let found = this.readings.get(key);
    if (!found) { found = readVoice(this.sample(voice), voice.shape!); this.readings.set(key, found); if (this.readings.size > 3) this.readings.delete(this.readings.keys().next().value!); }
    return found;
  }
  private async collect(stream: AsyncIterable<Uint8Array>): Promise<Sound> {
    const parts: Uint8Array[] = []; let size = 0; for await (const part of stream) { parts.push(part); size += part.length; }
    if (size < 2) throw new VoiceForgeError('engine_failed', 'El motor de voz no devolvió sonido.');
    const all = new Uint8Array(size); let at = 0; for (const part of parts) { all.set(part, at); at += part.length; }
    return { samples: fromPcm16(all), rate: this.options.engine.sampleRate };
  }
}
