/** Voces propias: qué es una voz, de quién sale y qué debe ofrecer un motor. Sin dependencias. */
export type VoiceLanguage = 'es' | 'nl';
export const VOICE_LANGUAGES: readonly VoiceLanguage[] = ['es', 'nl'];

/** Cómo se transforma una voz base para obtener otra distinta. Todo en 0 / 1 deja la voz como estaba. */
export interface VoiceShape {
  /** Semitonos; negativo = más grave. */
  pitch: number;
  /** Tamaño aparente de la garganta: por encima de 1 suena más pequeña y joven; por debajo, más grande. */
  timbre: number;
  /** Velocidad: 0,9 es más pausada. */
  pace: number;
  /** Melodía: 0,8 es más serena; 1,2, más expresiva. */
  melody: number;
  /** Decibelios en agudos: claridad. */
  brightness: number;
  /** Decibelios en graves: cuerpo. */
  warmth: number;
}

/** Quién autorizó la voz. Solo adultos: la voz de un menor tiene su propio circuito y aquí se rechaza. */
export interface VoiceConsent {
  /** `self`: quien graba es quien la autoriza. `adult`: otra persona adulta que leyó la autorización en la grabación. */
  subject: 'self' | 'adult';
  person: string;
  statement: string;
  grantedAt: string;
  /** Huella de la grabación autorizada: otra grabación necesita otra autorización. */
  sampleSha256: string;
}

export interface OwnVoice {
  id: string;
  name: string;
  kind: 'design' | 'clone';
  language: VoiceLanguage;
  createdAt: string;
  /** Cuándo la aceptó el dueño: la primera vez que la puso en uso. */
  approvedAt?: string;
  /** Archivo cifrado con la muestra maestra (clon) o la muestra base (diseño). */
  sample: string;
  seconds: number;
  /** Revisión que el dueño ha escuchado entera; sin escucharla no se pone en uso. */
  heard?: number;
  /** Solo diseño. */
  base?: string;
  description?: string;
  shape?: VoiceShape;
  /** Solo clon. */
  consent?: VoiceConsent;
  /** Cambia cada vez que la voz suena distinta; invalida lo que se hubiera guardado con la versión anterior. */
  revision: number;
}

/** Voz tal como la entiende un motor: una de las suyas o una muestra de audio. */
export type EngineVoice = { language: VoiceLanguage } & ({ kind: 'preset'; name: string } | { kind: 'sample'; wav: Uint8Array; key: string });

export interface VoiceEngine {
  readonly sampleRate: number;
  /** Idiomas instalados en este aparato. */
  languages(): readonly VoiceLanguage[];
  /** ¿Puede imitar una muestra? Sin ello solo hay voces diseñadas. */
  canClone(): boolean;
  /** Audio PCM de 16 bits, un canal, a trozos de muestras enteras según se genera. */
  speak(text: string, voice: EngineVoice, signal?: AbortSignal): AsyncIterable<Uint8Array>;
}

/** Dónde guarda el anfitrión. Los archivos llegan en claro: cifrarlos es trabajo suyo. */
export interface VoiceStorage {
  load(): string | null;
  save(state: string): void;
  putFile(name: string, bytes: Uint8Array): void;
  getFile(name: string): Uint8Array | null;
  deleteFile(name: string): void;
}

export type VoiceForgeCode =
  | 'bad_sample' | 'consent_required' | 'minor_blocked' | 'provider_output' | 'bad_name' | 'name_taken' | 'too_many'
  | 'not_found' | 'not_approved' | 'cloning_unavailable' | 'engine_failed' | 'empty_text' | 'unreadable';
/** El mensaje está escrito para enseñarse tal cual. */
export class VoiceForgeError extends Error { constructor(readonly code: VoiceForgeCode, message: string) { super(message); } }
