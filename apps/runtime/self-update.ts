import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** «Actualízate»: la misma actualización de la tablet, pedida por voz o por escrito. Solo avanza la versión publicada; memoria y claves no se tocan. */
export function isUpdateOrder(command: string): boolean {
  const text = command.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[¿?¡!.,;:]/g, ' ').replace(/^\s*(?:(?:hola|oye|hey|venga|vale)\s+)*(?:janus\s+)?(?:por favor\s+)?/, '').replace(/\s+/g, ' ').trim();
  return /^(?:(?:puedes |quiero que te )?(?:actualizate|actualizarte|actualices)|actualiza(?:te)? (?:janus|la (?:app|aplicacion|tablet))|(?:busca|instala|descarga|pon)(?:te)? (?:la )?(?:ultima |nueva )?(?:version|actualizacion|actualizaciones)(?: nueva)?|ponte al dia|werk jezelf bij)(?: (?:ahora|ya|mismo|janus|por favor|a la ultima version))*$/.test(text);
}

export interface SelfUpdateOptions { appDir: string; lockDir: string; run?: (script: string) => Promise<{ code: number; last: string }>; restart?: (pid: number) => void; supervised?: number }
const runScript = (script: string) => new Promise<{ code: number; last: string }>((resolve) => {
  const child = spawn('sh', [script], { stdio: ['ignore', 'pipe', 'pipe'], env: process.env }); let out = '';
  const keep = (data: Buffer) => { out = (out + data.toString('utf8')).slice(-4000); };
  child.stdout.on('data', keep); child.stderr.on('data', keep);
  child.on('error', () => resolve({ code: 127, last: '' }));
  child.on('close', (code) => resolve({ code: code ?? 1, last: out.trim().split('\n').filter((line) => line.includes('[actualizador]')).at(-1)?.replace(/^.*\[actualizador\]\s*/, '') ?? '' }));
});

let busy = false;
/** Contesta con lo que ha pasado de verdad. `after` reinicia solo si hay versión nueva lista. */
export async function selfUpdate(options: SelfUpdateOptions): Promise<{ message: string; after?: () => void }> {
  const script = join(options.appDir, 'scripts/tablet/update-janus.sh'), pidFile = join(options.lockDir, 'child');
  const pid = existsSync(pidFile) ? Number(readFileSync(pidFile, 'utf8').trim()) : NaN;
  // Solo si el supervisor de la tablet lanzó ESTE proceso: nunca se toca otro programa.
  if (!Number.isInteger(pid) || pid < 2 || pid !== (options.supervised ?? process.ppid) || !existsSync(script)) return { message: 'En este equipo no me puedo actualizar solo; en tu tablet sí.' };
  if (busy) return { message: 'Ya me estoy actualizando. Vuelvo en un momento.' };
  busy = true;
  try {
    const { code, last } = await (options.run ?? runScript)(script);
    if (code === 0) return { message: 'Tengo una versión nueva. Me reinicio y vuelvo en menos de un minuto; no toques nada.', after: () => (options.restart ?? ((child) => { process.kill(child, 'SIGTERM'); }))(pid) };
    if (code === 10 && !/sin conexi[oó]n/.test(last)) return { message: 'Ya tengo la última versión.' };
    return { message: `No me he podido actualizar${last ? `: ${last}` : ''}. Sigo funcionando con la versión que tengo.` };
  } finally { busy = false; }
}
