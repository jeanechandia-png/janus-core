import { inflateRawSync } from 'node:zlib';
import { pdfText } from '../../packages/adapters/src/pdf-text.js';
import type { ModelGateway } from '../../packages/gateways/src/contracts.js';
import type { FileAttachmentStore, StoredAttachment } from '../../packages/modules/chat-attachments/src/index.js';
import {
  NOT_IN_FILE, looksScanned, officeText, parseReadIntent, readKind, readMessages, soundsLikeQuestion, type ReadIntent, type ReadPart,
} from '../../packages/modules/file-reader/src/index.js';

/** Cuánto tiempo «¿y cuándo vence?» se entiende como una pregunta sobre lo último leído. */
const FOLLOW_MS = 10 * 60_000, SHOWN = 3000;
const CONNECT = 'Para eso necesito una IA conectada: ☰ → Conexiones → «Conversación libre».';

export interface FileReaderOptions {
  store: FileAttachmentStore;
  /** El modelo que puede usarse ahora, o null (sin conexión, sin configurar o proyecto «solo modelo propio»). */
  gateway: (localOnly: boolean) => ModelGateway | null;
  now?: () => number;
}
export interface ReadResult { text: string; /** Fotos que el navegador debe reducir antes de poder enseñarlas. */ needsView: string[] }

/** Lee los archivos del dueño: el texto, en el aparato; las fotos y los escaneados, con el modelo que tenga conectado. */
export class FileReaderRuntime {
  private readonly last = new Map<string, { ids: string[]; at: number }>();
  private readonly now: () => number;
  constructor(private readonly options: FileReaderOptions) { this.now = options.now ?? Date.now; }

  private async part(file: StoredAttachment): Promise<ReadPart & { needsView?: boolean }> {
    const kind = readKind(file.type), base = { name: file.name, kind: kind ?? 'text' } as const;
    if (!kind) return { ...base, problem: 'es de un tipo que no sé leer.' };
    if (kind === 'image') {
      const view = this.options.store.readView(file);
      return view ? { ...base, media: view } : { ...base, needsView: true, problem: 'es una foto muy grande o en formato de iPhone. Ábrela en Archivos y toca «Leer»: la preparo ahí.' };
    }
    const bytes = this.options.store.readBytes(file);
    if (!bytes) return { ...base, problem: 'ya no está en el almacén.' };
    try {
      if (kind === 'text') return { ...base, text: new TextDecoder('utf-8').decode(bytes) };
      if (kind === 'office') {
        const { text, pages } = officeText(bytes, file.type, (data, maxOutputLength) => inflateRawSync(data, { maxOutputLength }));
        return text ? { ...base, text, ...(pages ? { pages } : {}) } : { ...base, problem: 'no tiene texto.' };
      }
      const pdf = await pdfText(bytes);
      return looksScanned('x'.repeat(Math.min(pdf.chars, 1e6)), Math.min(pdf.pages, 200)) ? { ...base, pages: pdf.pages, media: { mimeType: file.type, bytes } } : { ...base, pages: pdf.pages, text: pdf.text };
    } catch (error) { return { ...base, problem: error instanceof RangeError ? 'es demasiado grande para abrirlo.' : `no se puede abrir: ${error instanceof Error ? error.message : 'está dañado.'}` }; }
  }

  async read(ids: readonly string[], principalId: string, question: string, { maybe = false, localOnly = false } = {}): Promise<ReadResult> {
    const files = ids.flatMap((id) => this.options.store.get(id, principalId) ?? []);
    if (!files.length) throw new Error('Ese archivo ya no existe.');
    const parts = await Promise.all(files.map((file) => this.part(file))), readable = parts.filter((part) => !part.problem);
    const needsView = files.filter((_, i) => parts[i]!.needsView).map((file) => file.id), notes = parts.filter((part) => part.problem).map((part) => `«${part.name}» ${part.problem}`);
    const result = (text: string): ReadResult => ({ text: [text, ...notes].filter(Boolean).join('\n\n'), needsView });
    if (!readable.length) return result('');
    this.last.set(principalId, { ids: files.map((file) => file.id), at: this.now() });
    const gateway = this.options.gateway(localOnly);
    if (!gateway) return result(this.asIs(readable, CONNECT));
    try {
      const answer = await gateway.complete({ messages: readMessages(readable, question, { maybe, owner: 'Jean' }), temperature: 0 });
      return maybe && answer.text.includes(NOT_IN_FILE) ? { text: '', needsView: [] } : result(answer.text.trim());
    } catch (error) {
      console.warn(`Files: ${error instanceof Error ? error.message.slice(0, 200) : 'error'}`);
      return result(this.asIs(readable, 'La IA conectada no pudo leerlo ahora. Revisa ☰ → Conexiones → «Conversación libre» o inténtalo de nuevo.'));
    }
  }

  /** Sin modelo se enseña el texto tal cual; de una foto no se inventa nada. */
  private asIs(parts: readonly ReadPart[], why: string): string {
    const texts = parts.filter((part) => part.text !== undefined);
    return [...texts.map((part) => `Esto pone en «${part.name}»${part.pages && part.pages > 1 ? ` (${part.pages} páginas)` : ''}:\n${part.text!.slice(0, SHOWN)}${part.text!.length > SHOWN ? '\n…' : ''}`),
      ...parts.filter((part) => part.media).map((part) => `«${part.name}» es ${part.kind === 'image' ? 'una foto' : 'un PDF escaneado'}.`), ...(texts.length === parts.length && why === CONNECT ? ['Para resumirlo o preguntarme cosas, conecta una IA: ☰ → Conexiones → «Conversación libre».'] : [why])].join('\n\n');
  }

  /** «Lee la última foto», «¿qué dice el PDF de la gestoría?». null: no habla de un archivo suyo. */
  intent(command: string, principalId: string): ReadIntent | null { return parseReadIntent(command, this.options.store.list(principalId).map((file) => file.name)); }

  async answer(intent: ReadIntent, principalId: string, command: string, localOnly = false): Promise<string> {
    const files = this.options.store.list(principalId), last = this.last.get(principalId);
    const fits = (file: StoredAttachment) => intent.pick === 'name' ? file.name === intent.name : !intent.only || (readKind(file.type) === 'image') === (intent.only === 'image');
    const recent = intent.pick === 'last' && last && this.now() - last.at < FOLLOW_MS && !/[úu]ltim|laatste/i.test(command) ? files.find((file) => last.ids.includes(file.id) && fits(file)) : undefined;
    const file = recent ?? files.find(fits);
    return file ? (await this.read([file.id], principalId, command, { localOnly })).text : `No tengo ${intent.pick === 'last' && intent.only === 'image' ? 'ninguna foto' : 'ningún documento'} en Archivos. Envíamelo con «+» o súbelo en la pestaña «Archivos».`;
  }

  /** Una pregunta suelta poco después de leer algo: primero se mira si la responde ese archivo. null si no va de eso. */
  async followUp(command: string, principalId: string): Promise<string | null> {
    const last = this.last.get(principalId);
    if (!last || this.now() - last.at > FOLLOW_MS || !soundsLikeQuestion(command) || !this.options.gateway(false)) return null;
    const { ids, at } = last, { text } = await this.read(ids, principalId, command, { maybe: true }).catch(() => ({ text: '' }));
    if (!text) this.last.set(principalId, { ids, at });
    return text || null;
  }
}
