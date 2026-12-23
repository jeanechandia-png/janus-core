// Lee el texto de un PDF en un hilo aparte: un archivo malicioso o enorme no bloquea ni tumba a Janus.
import { parentPort, workerData } from 'node:worker_threads';
import { extractText, getDocumentProxy } from 'unpdf';

try {
  const pdf = await getDocumentProxy(workerData.bytes, { maxImageSize: 1, verbosity: 0 });
  const pages = pdf.numPages, wanted = Array.from({ length: Math.min(pages, workerData.maxPages) }, (_, i) => i + 1);
  const { text } = await extractText(pdf, { pages: wanted });
  parentPort.postMessage({ pages, text: text.map((page, i) => (pages > 1 ? `[Página ${i + 1}]\n${page}` : page)).join('\n\n'), chars: text.join('').replace(/\s/g, '').length });
} catch (error) {
  parentPort.postMessage({ error: error?.name === 'PasswordException' ? 'password' : 'damaged' });
}
