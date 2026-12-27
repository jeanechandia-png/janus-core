// Voz propia delante de cualquier otra: si el dueño puso una suya en ese puesto, suena esa; si no, la de siempre.
// Si la voz propia falla se dice; nunca se cambia a escondidas por la de un proveedor.
import type { SpeechOutputChunk, TextToSpeechGateway } from '../../gateways/src/contracts.js';

export const OWN_VOICE_MIME = 'audio/pcm;rate=24000;channels=1;format=s16le';
export interface OwnVoiceTtsOptions {
  /** La voz propia de ese puesto, o null si sigue la de siempre. */
  own(voiceId: string): ((text: string, usual?: 'es' | 'nl') => AsyncIterable<Uint8Array>) | null;
  next?: TextToSpeechGateway;
}
export class OwnVoiceTtsGateway implements TextToSpeechGateway {
  constructor(private readonly options: OwnVoiceTtsOptions) {}
  /** `usual`: idioma de la pantalla. Solo lo usa la voz propia. */
  async *synthesize(text: string, voiceId: string, usual?: 'es' | 'nl'): AsyncIterable<SpeechOutputChunk> {
    const speak = this.options.own(voiceId);
    if (speak) { for await (const bytes of speak(text, usual)) yield { bytes, mimeType: OWN_VOICE_MIME }; return; }
    if (!this.options.next) throw Object.assign(new Error('No hay voz configurada.'), { code: 'not_configured' });
    yield* this.options.next.synthesize(text, voiceId);
  }
}
