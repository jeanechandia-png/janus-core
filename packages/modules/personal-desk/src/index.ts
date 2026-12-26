/**
 * La mesa de Janus: lo que se le pide a un asistente cada día y no pertenece a otra pieza.
 * Puro: entiende la frase y hace cuentas; los datos los pone el anfitrión.
 */
export type Closed = 'call' | 'whatsapp' | 'music' | 'blinds' | 'door' | 'post';
export type DeskIntent =
  | { type: 'brief' } | { type: 'work' } | { type: 'pending' }
  | { type: 'say'; message: string }
  | { type: 'closed'; what: Closed; name?: string }
  | { type: 'money'; kind: 'expense' | 'income'; amountMinor: number; what: string }
  | { type: 'undo-money' }
  | { type: 'spent'; kind: 'expense' | 'income'; period: 'month' | 'last-month' | 'year' };

export const plain = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const clean = (text: string): string => text.normalize('NFC').replace(/\s+/g, ' ').trim()
  .replace(/^[¿¡\s]*(?:(?:hola|oye|hey|ok|vale)[ ,]+)?(?:janus\b[\s,.:]*)?(?:por favor[ ,]+)?/i, '').replace(/[¿¡]/g, '').replace(/[\s.!?]+$/, '').replace(/[ ,]+(?:por favor|janus)$/i, '');

const BRIEF = /^(?:(?:dame|dime|hazme|haz|quiero|leeme|cuentame|prepara(?:me)?) )?(?:el |un |mi )?(?:resumen|parte|informe)(?: (?:rapido|corto|breve))?(?: (?:del dia|de hoy|diario|general|de la manana|de todo))?$|^(?:ponme al dia|que me he perdido|que hay de nuevo|que novedades hay|novedades|como (?:va|pinta|viene) (?:el|mi) dia|resumeme el dia)$/;
const WORK = /^(?:(?:dime|recuerdame|cuentame) )?(?:en que (?:estamos|andamos|vamos|quedamos)(?: trabajando)?(?: (?:hoy|ahora))?|en que (?:estoy|estas) trabajando|que estamos haciendo|donde (?:nos quedamos|lo dejamos)|que proyectos (?:tengo|tenemos|hay)(?: (?:abiertos|activos|en marcha))?|(?:mis|los) proyectos|como van (?:mis|los) proyectos|(?:estado|resumen) de (?:mis|los) proyectos|lo que estamos trabajando)$/;
const PENDING = /^(?:que (?:esta|hay|queda|falta|sigue)(?: (?:por hacer|pendiente))?|que nos falta|(?:mis |los )?pendientes|(?:cuales son )?(?:mis|las) prioridades|que es lo (?:mas )?(?:importante|urgente)(?: (?:de )?hoy)?)$/;
const THANKS = /^(?:(?:muchas |mil )?gracias(?: por todo)?|(?:muy bien|perfecto|genial|vale|ok)[ ,]+gracias|te lo agradezco)$/;
const BYE = /^(?:adios|hasta (?:luego|manana|pronto)|chao|nos vemos)$/;
const MUSIC = /^(?:pon(?:me)?|reproduce|quiero (?:oir|escuchar)) (?:(?:algo de|un poco de|la|una) )?(?:musica|cancion|canciones|playlist|radio)\b/;
const NUMBER = '(?:\\d{1,3}(?:[.\\s]\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?)';

const toNumber = (raw: string): number => Number(/[.\s]\d{3}(?:\D|$)/.test(raw) || raw.includes(',') ? raw.replace(/[.\s]/g, '').replace(',', '.') : raw);
const write = (value: number): string => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 4, useGrouping: true }).format(value);

/** Cuentas dichas con palabras. Sin evaluar texto: solo números y las cuatro operaciones, el porcentaje y el IVA. */
export function calculate(text: string): string | null {
  const said = plain(clean(text)).replace(/^(?:cuanto (?:es|son|da|seria|hace)|calcula(?:me)?|dime cuanto (?:es|son)) /, '').replace(/\s*(?:euros?|€)/g, '').trim();
  const asked = said !== plain(clean(text)).replace(/\s*(?:euros?|€)/g, '').trim();
  const share = said.match(new RegExp(`^(?:el )?(${NUMBER}) ?(?:%|por ciento) (?:de|sobre) (${NUMBER})$`));
  if (share) return `El ${write(toNumber(share[1]!))} % de ${write(toNumber(share[2]!))} es ${write((toNumber(share[1]!) * toNumber(share[2]!)) / 100)}.`;
  const vat = said.match(new RegExp(`^(${NUMBER}) (mas|con|sin|menos) (?:el )?iva(?: (?:al|del) (\\d{1,2}) ?(?:%|por ciento))?$`));
  if (vat) { const rate = Number(vat[3] ?? 21), base = toNumber(vat[1]!), adds = vat[2] === 'mas' || vat[2] === 'con'; return `${write(base)} ${adds ? 'más' : 'sin'} el IVA del ${rate} % ${adds ? `son ${write(Math.round(base * (100 + rate)) / 100)}` : `son ${write(Math.round((base * 10_000) / (100 + rate)) / 100)}`}.`; }
  if (!asked) return null;
  const parts = said.replace(/\bmultiplicado por\b|\bpor\b|×|\*|(?<=\d) ?x ?(?=\d)/g, ' * ').replace(/\b(?:dividido|partido)(?: (?:entre|por|\*))?\b|\bentre\b|÷|\//g, ' / ').replace(/\/ \*/g, '/').replace(/\bmas\b|\+/g, ' + ').replace(/\bmenos\b/g, ' - ').replace(/\s+/g, ' ').trim();
  const tokens = parts.split(' '); if (tokens.length < 3 || tokens.length > 21 || tokens.length % 2 === 0) return null;
  if (!tokens.every((token, index) => (index % 2 ? /^[-+*/]$/ : new RegExp(`^${NUMBER}$`)).test(token))) return null;
  const sums: number[] = [toNumber(tokens[0]!)];
  for (let index = 1; index < tokens.length; index += 2) {
    const next = toNumber(tokens[index + 1]!), sign = tokens[index];
    if (sign === '/' && next === 0) return 'Entre cero no se puede dividir.';
    if (sign === '+') sums.push(next); else if (sign === '-') sums.push(-next); else sums.push(sign === '*' ? sums.pop()! * next : sums.pop()! / next);
  }
  const total = sums.reduce((sum, value) => sum + value, 0);
  return Number.isFinite(total) ? `Son ${write(total)}.` : null;
}

export function parseDeskIntent(command: string): DeskIntent | null {
  const text = clean(command); if (!text || text.length > 200) return null;
  const said = plain(text).replace(/[,;:]/g, ' ').replace(/\s+/g, ' ').trim();
  if (BRIEF.test(said)) return { type: 'brief' };
  if (WORK.test(said)) return { type: 'work' };
  if (PENDING.test(said)) return { type: 'pending' };
  if (THANKS.test(said)) return { type: 'say', message: 'A ti, Jean.' };
  if (BYE.test(said)) return { type: 'say', message: 'Hasta luego, Jean.' };
  const sum = calculate(text); if (sum) return { type: 'say', message: sum };

  // «Apunta un gasto de 20 euros en gasolina», «he gastado 20 euros en gasolina», «apunta un ingreso de 100 euros de RutaGo».
  const money = text.match(new RegExp(`^(?:(?:apunta|anota|registra|añade|agrega)(?:me)?\\s+(?:un\\s+|una\\s+)?(gasto|pago|compra|ingreso|cobro)\\s+de|(?:hoy\\s+)?(?:he|acabo de)\\s+(gastado|gastar|pagado|pagar|cobrado|cobrar|ingresado|ingresar))\\s+(${NUMBER})\\s*(?:€|euros?)(?:\\s+(?:en|de|por|para|a)\\s+(.{2,80}))?$`, 'i'));
  if (money) {
    const amountMinor = Math.round(toNumber(money[3]!) * 100); if (!(amountMinor > 0) || amountMinor > 100_000_000) return null;
    return { type: 'money', kind: /ingres|cobr/i.test(money[1] ?? money[2]!) ? 'income' : 'expense', amountMinor, what: (money[4] ?? '').trim() };
  }
  if (/^(?:anula|deshaz|quita|borra|cancela) (?:el |mi )?(?:ultimo )?(?:apunte|gasto|ingreso)$/.test(said)) return { type: 'undo-money' };
  const spent = said.match(/^(?:dime )?cuanto (?:dinero )?(?:(?:he|hemos|llevo|llevamos) )?(gastado|gastamos|gasto|ingresado|ingresos|cobrado|ganado)(?: (este mes|en el mes|el mes pasado|este ano|en lo que va de ano))?$|^(?:mis |los )?(gastos|ingresos) (?:de |del )?(este mes|mes|el mes pasado|mes pasado|este ano|ano)$/);
  if (spent) { const when = spent[2] ?? spent[4] ?? 'este mes'; return { type: 'spent', kind: /ingres|cobr|gan/.test(spent[1] ?? spent[3]!) ? 'income' : 'expense', period: /ano/.test(when) ? 'year' : /pasado/.test(when) ? 'last-month' : 'month' }; }

  // Lo que todavía no puede hacer: dicho claro y con lo más cercano que sí hace.
  const call = text.match(/^(?:llama(?:r)?|telefonea|marca)\s+(?:a|al)\s+(.{2,60})$/i); if (call) return { type: 'closed', what: 'call', name: call[1]! };
  if (/^(?:envia(?:le)?|manda(?:le)?|escribe(?:le)?)\b.*\b(?:whatsapp|wasap|sms|telegram)\b/.test(said)) return { type: 'closed', what: 'whatsapp' };
  if (MUSIC.test(said)) return { type: 'closed', what: 'music' };
  if (/^(?:abre|cierra|sube|baja) (?:la |las )?persianas?\b/.test(said)) return { type: 'closed', what: 'blinds' };
  if (/^(?:quien (?:esta|hay|llama) (?:en|a) la puerta|abre la puerta|quien llama al timbre)$/.test(said)) return { type: 'closed', what: 'door' };
  if (/^(?:publica|sube)\b.*\b(?:en|a) (?:mi |mis |el )?(?:instagram|facebook|threads|redes)\b/.test(said) && !/[:]/.test(text)) return { type: 'closed', what: 'post' };
  return null;
}

export function closedReply(intent: { what: Closed; name?: string }): string {
  switch (intent.what) {
    case 'call': return `Todavía no hago llamadas desde la tablet. Te lo recuerdo a la hora que digas: «recuérdame a las 5 llamar a ${intent.name ?? 'esa persona'}».`;
    case 'whatsapp': return 'Todavía no envío mensajes de WhatsApp: no hay ninguna conexión hecha. Te lo puedo recordar a la hora que me digas.';
    case 'music': return 'Todavía no pongo música en la tablet. En la tele sí, cuando esté conectada: «abre YouTube en la tele».';
    case 'blinds': return 'No tengo persianas conectadas. Si las tuyas son de Tuya o LSC, dime «conecta la casa» y te abro la pantalla.';
    case 'door': return 'No tengo ningún timbre ni cámara de la puerta conectados. Si tienes una cámara de Tuya o LSC, dime «conecta la casa».';
    case 'post': return 'Dime el texto en la misma frase y te dejo el borrador: «publica en Instagram: …». Antes de publicar te pido el visto bueno.';
  }
}
