/**
 * Motor de voz del propio aparato: Pocket TTS, de Kyutai (código MIT, pesos CC-BY-4.0). Funciona sin tarjeta gráfica y, una vez
 * instalado, sin Internet. Aquí están las versiones y huellas exactas que se aceptan y el cliente de su servidor local.
 */
import { createHash } from 'node:crypto';
import { VoiceForgeError, type EngineVoice, type VoiceEngine, type VoiceLanguage } from './types.js';
import type { BaseVoice } from './forge.js';

/** Cada archivo lleva su huella SHA-256 o, si su página la oculta hasta aceptar las condiciones, el identificador público que la contiene (`pointer`). */
export interface EngineFile { readonly name: string; readonly url: string; readonly bytes: number; readonly sha256?: string; readonly pointer?: string; readonly gated?: true }
export interface EngineBuild { readonly file: string; readonly folder: string; readonly sha256: string; readonly bytes: number }
const RELEASE = 'https://github.com/kyutai-labs/pocket-tts/releases/download/v4.0.1/';
/** Programa ya compilado por sus autores. Huellas publicadas por ellos (SHA256SUMS) y comprobadas el 27-12-2026. */
export const POCKET_ENGINE = Object.freeze({
  name: 'Pocket TTS', maker: 'Kyutai', version: '3.3.0', release: 'v4.0.1', codeLicense: 'MIT', weightsLicense: 'CC-BY-4.0', source: 'https://github.com/kyutai-labs/pocket-tts', credit: 'Pocket TTS, de Kyutai (CC BY 4.0)',
  builds: Object.freeze({
    'linux-arm64': { file: `${RELEASE}pocket-tts-3.3.0-aarch64-unknown-linux-gnu.tar.gz`, folder: 'pocket-tts-3.3.0-aarch64-unknown-linux-gnu', sha256: '2b9a727bffd86ea6d73370d675cbd91a7db118f11b7f5a60343c2d5da12b187a', bytes: 8172287 },
    'linux-x64': { file: `${RELEASE}pocket-tts-3.3.0-x86_64-unknown-linux-gnu.tar.gz`, folder: 'pocket-tts-3.3.0-x86_64-unknown-linux-gnu', sha256: '9abff0aa138a804e44052952d8c3bdaae247fb267ca8f4b83fe178897d1a0559', bytes: 8641335 },
    'darwin-arm64': { file: `${RELEASE}pocket-tts-3.3.0-aarch64-apple-darwin.tar.gz`, folder: 'pocket-tts-3.3.0-aarch64-apple-darwin', sha256: 'ee9ca6c7c000ee72c5846e3a8ba01d08f56636d94a614d2259c3f12b8fd69afa', bytes: 7696220 },
    'darwin-x64': { file: `${RELEASE}pocket-tts-3.3.0-x86_64-apple-darwin.tar.gz`, folder: 'pocket-tts-3.3.0-x86_64-apple-darwin', sha256: 'f04baa94d4fc47a689cc9f11ca2b0ba869dc002f9e78e15d387c6ecaeb1d654b', bytes: 8376592 },
  } as Readonly<Record<string, EngineBuild>>),
});
/** Una tablet Android usa el programa de Linux para ARM dentro de un Debian pequeño. */
export const buildFor = (platform: string, arch: string): EngineBuild | null => POCKET_ENGINE.builds[`${platform === 'android' ? 'linux' : platform}-${arch}`] ?? null;
/** En Android el programa corre aislado dentro de esta imagen oficial de Debian (28 MB), fijada por su huella. */
export const ANDROID_BOX = Object.freeze({ name: 'janus-voz', image: 'debian:bookworm-slim@sha256:8fc23199a66929a35c183c2592c022cd5a99f07fd512fc0e1b9cee4b7329fe2c' });

const HUB = 'https://huggingface.co/';
const OPEN = 'kyutai/pocket-tts-without-voice-cloning', GATED = 'kyutai/pocket-tts';
const FOLDER: Readonly<Record<VoiceLanguage, string>> = { es: 'spanish', nl: 'dutch' };
const REVISION = { cloning: '3e82814a68665eec246ff649b14c71331f955c06', open: '1e08e6a23401048648a9fdcfde2f89348215c2a7', tokenizer: '4e1e0a3e611c51c0b4ed8174fc10f32a54644303', voices: '0fc18535ef60b43603130f82832a2b6dbbe6b04b' } as const;
type Pin = readonly [fingerprint: string, bytes: number];
/** Huella y tamaño de cada archivo, tal como los publica Hugging Face para esas revisiones (leídos el 27-12-2026). `cloning` lleva el identificador público: su huella no se enseña sin aceptar las condiciones. */
const PINS: Readonly<Record<VoiceLanguage, { cloning: Pin; open: Pin; tokenizer: Pin; voices: Readonly<Record<string, Pin>> }>> = {
  es: {
    cloning: ['414da7210d576d3118d8eeeecd05ae91d61bd573', 219029196], open: ['c4988ff376692f2ab1e85b17350755b08f16e49c0b5f0de8b271efa9abd71de7', 219029196], tokenizer: ['9ade09bbdc64ab2b59952b90773fa0890b780ece4fd5aef0d36a00c6ad5f0531', 246610],
    voices: { lola: ['967b8f08639345ff5ad1a912a5542fe421518c3f80b87d52078c6726348ab1e7', 5457720], giovanni: ['3f4b9e1779eeb65311494e6571a024725d8e2027ebd43b4dc924c11f347b86be', 4130608] },
  },
  nl: {
    cloning: ['dde80306a4b8d42fa4ed3476b2d00eb17fe5be8a', 219029196], open: ['59b5c3249ab05e8b5fcb0a296e9b0cb0c0a20da5e1fd28c04bb90b2175612aeb', 219029196], tokenizer: ['e6f610b98c427641b4ab0e1024dca7843e3d6b620871a14b204932e42c5a1736', 245206],
    voices: { vera: ['b55621ad1fe1b361c199fea23a7f23b1b75b59996251805f6d14f445c2b5f104', 6686520], daan: ['be6b053e504c8345a9832c1e3676f539304a2921c416b7140ec5ebb5f95016c4', 3884848] },
  },
};
/** Voces de partida para diseñar. Solo de colecciones que permiten el uso comercial. */
export const BASE_VOICES: readonly BaseVoice[] = Object.freeze([
  { id: 'lola', gender: 'female', language: 'es', credit: 'Common Voice en español, de Mozilla (CC0)' },
  { id: 'giovanni', gender: 'male', language: 'es', credit: 'Common Voice en italiano, de Mozilla (CC0)' },
  { id: 'vera', gender: 'female', language: 'nl', credit: 'VCTK, de la Universidad de Edimburgo (CC BY 4.0)' },
  { id: 'daan', gender: 'male', language: 'nl', credit: 'CML-TTS en neerlandés (CC BY 4.0)' },
]);
const weight = (repo: string, path: string, revision: string, name: string, fingerprint: string, bytes: number): EngineFile => ({ name, url: `${HUB}${repo}/resolve/${revision}/${path}`, bytes, ...(repo === GATED ? { pointer: fingerprint, gated: true as const } : { sha256: fingerprint }) });
/** Identificador público (Git LFS) de un archivo con esa huella y ese tamaño: solo sale igual si la huella es la misma. */
export function pointerOf(sha256: string, bytes: number): string { const note = `version https://git-lfs.github.com/spec/v1\noid sha256:${sha256}\nsize ${bytes}\n`; return createHash('sha1').update(`blob ${note.length}\0${note}`).digest('hex'); }
/** ¿Es exactamente el archivo fijado? Sin huella con que comparar, la respuesta es no. */
export const isPinned = (file: EngineFile, sha256: string, bytes: number): boolean => bytes === file.bytes && (file.sha256 ? sha256 === file.sha256 : file.pointer ? pointerOf(sha256, bytes) === file.pointer : false);

/** Página donde el dueño acepta, una vez y gratis, las condiciones de los pesos que saben clonar. */
export const CLONING_TERMS_URL = `${HUB}${GATED}`;
export const HUB_TOKENS_URL = `${HUB}settings/tokens`;
export const HUB_HOST = 'huggingface.co';

/** Archivos de un idioma. Sin permiso para clonar se instala el modelo abierto; con él, el que además imita una muestra. */
export function engineFiles(language: VoiceLanguage, cloning: boolean): EngineFile[] {
  const pins = PINS[language], folder = `languages/${FOLDER[language]}`;
  return [
    cloning ? weight(GATED, `${folder}/model.safetensors`, REVISION.cloning, `${language}-clonar.safetensors`, ...pins.cloning) : weight(OPEN, `${folder}/model.safetensors`, REVISION.open, `${language}.safetensors`, ...pins.open),
    weight(OPEN, `${folder}/tokenizer.json`, REVISION.tokenizer, `${language}-palabras.json`, ...pins.tokenizer),
    ...BASE_VOICES.filter((voice) => voice.language === language).map((voice) => weight(OPEN, `${folder}/embeddings/${voice.id}.safetensors`, REVISION.voices, baseFile(voice.id, language), ...pins.voices[voice.id]!)),
  ];
}
export const baseFile = (base: string, language: VoiceLanguage): string => `${language}-voz-${base}.safetensors`;

/** Configuración del motor con todo en local: arranca sin red. Es la oficial del idioma, con las rutas de este aparato. */
export function engineConfig(language: VoiceLanguage, paths: { weights: string; tokenizer: string }): string {
  const drop = ['"', '“', '”', '„', '«', '»', '(', ')', '[', ']', ...(language === 'es' ? ['¡', '¿'] : [])].map((mark) => `  '${mark}': ''`);
  return [`weights_path: ${JSON.stringify(paths.weights)}`, 'replace_characters:', ...drop, "  '’': ''''", "  '‘': ''''", "  '–': ','",
    'flow_lm:', '  insert_bos_before_voice: true', '  dtype: float32', '  flow: { depth: 6, dim: 512 }', '  transformer: { d_model: 1024, hidden_scale: 4, max_period: 10000, num_heads: 16, num_layers: 6 }',
    `  lookup_table: { dim: 1024, n_bins: 4000, tokenizer: tokenizers, tokenizer_path: ${JSON.stringify(paths.tokenizer)} }`,
    'mimi:', '  dtype: float32', '  sample_rate: 24000', '  inner_dim: 32', '  outer_dim: 512', '  channels: 1', '  frame_rate: 12.5',
    '  seanet: { dimension: 512, channels: 1, n_filters: 64, n_residual_layers: 1, ratios: [6, 5, 4], kernel_size: 7, residual_kernel_size: 3, last_kernel_size: 3, dilation_base: 2, pad_mode: constant, compress: 2 }',
    '  transformer: { d_model: 512, num_heads: 8, num_layers: 2, layer_scale: 0.01, context: 250, dim_feedforward: 2048, input_dimension: 512, output_dimensions: [512] }',
    '  quantizer: { dimension: 32, output_dimension: 512 }', ''].join('\n');
}

export interface PocketEngineOptions {
  /** Dirección del servidor local; el anfitrión lo arranca si hace falta. */
  endpoint: (language: VoiceLanguage, signal?: AbortSignal) => Promise<string>;
  languages: () => readonly VoiceLanguage[];
  canClone: () => boolean;
  /**
   * Dónde recoge el motor la voz ya preparada (`.safetensors`): una dirección de este mismo aparato, que lee una vez y recuerda.
   * No puede ir dentro de la petición: el servidor rechaza más de 2 MB y una voz pesa entre 4 y 18. `done` avisa de que ya la tiene, o de que no la va a pedir.
   */
  voiceUrl: (voice: EngineVoice, signal?: AbortSignal) => Promise<{ url: string; done: (taken: boolean) => void }>;
  fetchImpl?: typeof fetch;
  /** Lo que se espera al primer sonido y entre trozo y trozo. */
  patienceMs?: number;
}
/** Habla con el servidor local de Pocket TTS y entrega el sonido según llega. */
export class PocketVoiceEngine implements VoiceEngine {
  readonly sampleRate = 24000;
  constructor(private readonly options: PocketEngineOptions) {}
  canClone(): boolean { return this.options.canClone(); }
  languages(): readonly VoiceLanguage[] { return this.options.languages(); }

  async *speak(text: string, voice: EngineVoice, signal?: AbortSignal): AsyncIterable<Uint8Array> {
    const url = await this.options.endpoint(voice.language, signal), from = await this.options.voiceUrl(voice, signal), stop = new AbortController();
    const quit = () => stop.abort(); signal?.addEventListener('abort', quit, { once: true }); if (signal?.aborted) quit();
    const patience = this.options.patienceMs ?? 60_000; let timer = setTimeout(quit, patience), ended = false;
    try {
      let response: Response, taken = false;
      try { response = await (this.options.fetchImpl ?? fetch)(new URL('/tts', url), { method: 'POST', body: new URLSearchParams({ text, voice_url: from.url }), redirect: 'error', signal: stop.signal }); taken = response.ok; }
      catch { throw failed(signal?.aborted ? 'Voz detenida.' : 'El motor de voz de este aparato no responde.'); }
      finally { from.done(taken); }
      if (!response.ok || !response.body) { await response.body?.cancel().catch(() => undefined); throw failed(`El motor de voz no pudo decirlo (error ${response.status}).`); }
      let head = new Uint8Array(0), started = false, odd: number | null = null;
      const reader = response.body.getReader();
      try {
        for (;;) {
          let next; try { next = await reader.read(); } catch { throw failed(signal?.aborted ? 'Voz detenida.' : 'El motor de voz se cortó a mitad de la frase.'); }
          if (next.done) { ended = true; break; }
          clearTimeout(timer); timer = setTimeout(quit, patience);
          let bytes: Uint8Array = next.value;
          if (!started) { // la cabecera WAV puede llegar partida
            const all = new Uint8Array(head.length + bytes.length); all.set(head); all.set(bytes, head.length); head = all;
            const at = dataStart(head); if (at < 0) { if (head.length > 4096) throw failed('El motor de voz contestó algo que no es sonido.'); continue; }
            started = true; bytes = head.subarray(at);
          }
          if (odd !== null) { const all = new Uint8Array(bytes.length + 1); all[0] = odd; all.set(bytes, 1); bytes = all; odd = null; }
          if (bytes.length % 2) { odd = bytes[bytes.length - 1]!; bytes = bytes.subarray(0, bytes.length - 1); }
          if (bytes.length) yield bytes;
        }
      } finally { if (!ended) { stop.abort(); await reader.cancel().catch(() => undefined); } } // quien escucha se fue: el motor deja de generar
      if (!started) throw failed('El motor de voz no devolvió sonido.');
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', quit); }
  }
}
const failed = (message: string) => new VoiceForgeError('engine_failed', message);
/** Dónde empieza el sonido en una cabecera WAV de 16 bits, un canal y 24 kHz; -1 si aún no ha llegado entera. */
function dataStart(head: Uint8Array): number {
  if (head.length < 12) return -1;
  const view = new DataView(head.buffer, head.byteOffset, head.byteLength), tag = (at: number) => String.fromCharCode(...head.subarray(at, at + 4));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw failed('El motor de voz contestó algo que no es sonido.');
  for (let at = 12; at + 8 <= head.length;) {
    const size = view.getUint32(at + 4, true);
    if (tag(at) === 'data') return at + 8;
    if (tag(at) === 'fmt ') { if (at + 24 > head.length) return -1; if (view.getUint16(at + 8, true) !== 1 || view.getUint16(at + 10, true) !== 1 || view.getUint32(at + 12, true) !== 24000 || view.getUint16(at + 22, true) !== 16) throw failed('El motor de voz devolvió un formato inesperado.'); }
    at += 8 + size + (size % 2);
  }
  return -1;
}
