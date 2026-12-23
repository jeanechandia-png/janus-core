// JANUS arranca solo al abrir Termux: sin escribir órdenes. Android puede cerrar Termux y, con él, el Core.
// Añade UN bloque marcado al final de ~/.bashrc y conserva intacto lo demás. JANUS_AUTOSTART=off lo desactiva.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const START = '# >>> JANUS: arranca solo al abrir Termux >>>';
const END = '# <<< JANUS <<<';
const BLOCK = `${START}
if [ -f "$HOME/.termux/boot/janus-start.sh" ]; then
  sh "$HOME/.termux/boot/janus-start.sh"
  echo "JANUS en marcha. Ya puedes volver a Chrome."
fi
${END}`;

/** Devuelve true si escribió el bloque. No hace nada fuera de Termux ni si ya está. */
export function ensureAutostart(env = process.env) {
  if (!/com\.termux/.test(env.PREFIX || '') || env.JANUS_AUTOSTART?.trim().toLowerCase() === 'off') return false;
  const file = join(env.HOME || homedir(), '.bashrc');
  const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  if (text.includes(START)) return false;
  writeFileSync(file, `${text}${text && !text.endsWith('\n') ? '\n' : ''}${BLOCK}\n`);
  return true;
}
