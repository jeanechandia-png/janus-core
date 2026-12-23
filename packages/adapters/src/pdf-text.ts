import { Worker } from 'node:worker_threads';

export interface PdfText { pages: number; text: string; /** Letras reales, sin contar los rótulos de página. */ chars: number }

/** Texto de un PDF, sin red y con límite de tiempo, páginas y memoria. */
export function pdfText(bytes: Uint8Array, options: { timeoutMs?: number; maxPages?: number } = {}): Promise<PdfText> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./pdf-text-worker.mjs', import.meta.url), {
      workerData: { bytes: new Uint8Array(bytes), maxPages: options.maxPages ?? 200 }, resourceLimits: { maxOldGenerationSizeMb: 384 }, execArgv: [], env: {},
    });
    const finish = (settle: () => void) => { clearTimeout(timer); void worker.terminate(); settle(); };
    const fail = (message: string) => finish(() => reject(new Error(message)));
    const timer = setTimeout(() => fail('Ese PDF tarda demasiado en abrirse.'), options.timeoutMs ?? 30_000);
    worker.once('message', (out: PdfText & { error?: string }) => (out.error
      ? fail(out.error === 'password' ? 'Ese PDF está protegido con contraseña.' : 'Ese PDF está dañado y no se puede abrir.') : finish(() => resolve(out))));
    worker.once('error', () => fail('Ese PDF no se puede abrir.'));
  });
}
