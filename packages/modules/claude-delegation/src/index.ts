/** Encargos a Claude Code: entiende la frase y dispara la rutina del dueño. Sin dependencias. */
export type ErrandIntent = { type: 'send'; text: string } | { type: 'list' } | { type: 'empty' };
export interface RoutineLink { url: string; token: string }

const LEAD = /^\s*[¿¡]?\s*(?:(?:oye|hola|por favor|janus|necesito que|quiero que)[\s,.:]+)*/i;
const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const TO_CLAUDE = /^(?:(?:le\s+)?(?:d[ií]|p[ií]de|enc[aá]rga|m[aá]nda|p[aá]sa)(?:le|selo)?(?:\s+esto)?|(?:le\s+)?(?:digas|pidas|encargues|mandes|pases))\s+a\s+claude(?:\s+code)?\s*[:,]?\s*(?:que\s+|de\s+)?(.*)$/i;
const CLAUDE_DOES = /^(?:que\s+)?claude(?:\s+code)?\s*[:,]?\s+((?:implemente|desarrolle|programe|corrija|arregle|mejore|cree|haga|revise|termine|contin[uú]e|implementa|desarrolla|programa|corrige|arregla|mejora|crea|haz|revisa|termina|contin[uú]a)\b.*)$/i;
const WORK = /^((?:desarrolla|desarrolles|implementa|implementes|programa|programes)\s+.+)$/i;

/** `named`: solo si nombra a Claude. Sin nombrarlo valen «desarrolla…» e «implementa…», cuando nada más ha entendido la frase. */
export function parseErrand(command: string, named = true): ErrandIntent | null {
  const text = command.normalize('NFC').replace(/\s+/g, ' ').trim().replace(LEAD, '').replace(/^\s*[¿¡]/, '');
  if (!text || text.length > 4000) return null;
  const plain = fold(text).replace(/[?.!]+$/, '');
  if (/^(?:que|cuales|dime que|como va|como van)\b.*\bclaude\b/.test(plain) && /\b(?:encarg\w*|encargos?|trabaj\w*|haciendo|pendiente|va|van)\b/.test(plain)) return { type: 'list' };
  if (/^(?:mis\s+)?encargos(?:\s+(?:a|de)\s+claude)?$/.test(plain)) return { type: 'list' };
  const asked = TO_CLAUDE.exec(text) ?? CLAUDE_DOES.exec(text) ?? (named ? null : WORK.exec(text));
  if (!asked) return null;
  const what = asked[1]!.trim().replace(/[\s,:;]+$/, '');
  return what.length < 4 ? { type: 'empty' } : { type: 'send', text: what.charAt(0).toUpperCase() + what.slice(1) };
}

/** La dirección y la clave tal como las da Claude al crear el disparador. */
export function parseRoutineLink(address: string, token: string): RoutineLink | null {
  const url = address.trim().replace(/\/+$/, ''), key = token.trim().replace(/^Bearer\s+/i, '');
  return /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/[A-Za-z0-9_-]{6,120}\/fire$/.test(url) && /^[\x21-\x7e]{16,600}$/.test(key) ? { url, token: key } : null;
}

/** Un solo intento: repetirlo abriría otra sesión. Devuelve el enlace de la sesión. */
export async function fireErrand(link: RoutineLink, text: string, fetchImpl: typeof fetch = fetch): Promise<{ session: string }> {
  let response: Response;
  try {
    response = await fetchImpl(link.url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30_000),
      headers: { authorization: `Bearer ${link.token}`, 'content-type': 'application/json', 'anthropic-version': '2023-06-01', 'anthropic-beta': 'experimental-cc-routine-2026-04-01' }, body: JSON.stringify({ text }) });
  } catch { throw new Error('No sé si Claude recibió el encargo: se cortó la conexión. Míralo en claude.ai/code antes de repetirlo.'); }
  if (response.status === 401 || response.status === 403) throw new Error('Claude no aceptó la clave. Genera otra en la rutina y pégala en Conexiones → Claude Code.');
  if (response.status === 404) throw new Error('Esa rutina de Claude ya no existe. Conéctala otra vez en Conexiones → Claude Code.');
  if (response.status === 429) throw new Error('Has llegado al tope de encargos de tu plan de Claude por ahora. Prueba más tarde.');
  if (!response.ok) throw new Error(`Claude no aceptó el encargo (error ${response.status}).`);
  const data = (await response.json().catch(() => ({}))) as { claude_code_session_url?: unknown }, session = typeof data.claude_code_session_url === 'string' ? data.claude_code_session_url : '';
  return { session: /^https:\/\/claude\.ai\//.test(session) ? session : '' };
}
