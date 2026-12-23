// Servidor IMAP de mentira para las pruebas: apunta cada orden que recibe y rechaza todo lo que no sea leer.
import { createServer, type AddressInfo, type Socket } from 'node:net';

export interface FakeMail { uid: number; raw: string; flags: string[]; at: number }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], two = (value: number) => String(value).padStart(2, '0');
const stamp = (time: number) => { const d = new Date(time); return `${two(d.getUTCDate())}-${MONTHS[d.getUTCMonth()]}-${d.getUTCFullYear()} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())} +0000`; };
const day = (value: string) => { const [d, m, y] = value.split('-'); return Date.UTC(Number(y), MONTHS.indexOf(m!), Number(d)); };

/** Un correo con texto y, si se pide, un PDF adjunto. */
export function mailOf(uid: number, from: string, subject: string, daysAgo: number, options: { flags?: string[]; html?: string; pdf?: string; id?: string; now?: number } = {}): FakeMail {
  const at = (options.now ?? Date.now()) - daysAgo * 86_400_000, head = [`From: ${from}`, 'To: dueno@example.com', `Subject: ${subject}`, `Message-ID: <${options.id ?? `m${uid}`}@example.com>`, `Date: ${new Date(at).toUTCString()}`, 'MIME-Version: 1.0'];
  const body = options.html ? ['Content-Type: text/html; charset=utf-8', '', options.html] : options.pdf ? ['Content-Type: multipart/mixed; boundary="B"', '', '--B', 'Content-Type: text/plain; charset=utf-8', '', 'Aquí va la factura, ñandú.', '--B', `Content-Type: application/pdf; name="${options.pdf}"`, `Content-Disposition: attachment; filename="${options.pdf}"`, 'Content-Transfer-Encoding: base64', '', Buffer.from('%PDF-1.4 muestra').toString('base64'), '--B--', '']
    : ['Content-Type: text/plain; charset=utf-8', '', `Texto de ${subject}`];
  return { uid, raw: [...head, ...body].join('\r\n'), flags: options.flags ?? [], at };
}

export async function fakeMailbox(accounts: Record<string, { password: string; mails: FakeMail[] }>) {
  const seen: string[] = [], state = { validity: 7, down: false };
  const server = createServer((socket: Socket) => {
    socket.on('error', () => {}); if (state.down) { socket.destroy(); return; }
    let mails: FakeMail[] | null = null, examined = false, pending = ''; socket.write('* OK listo\r\n');
    socket.on('data', (chunk) => {
      pending += chunk.toString('utf8');
      for (let at = pending.indexOf('\r\n'); at >= 0; at = pending.indexOf('\r\n')) {
        const line = pending.slice(0, at); pending = pending.slice(at + 2);
        const [, tag, text] = line.match(/^(\S+) (.*)$/)!, login = text!.match(/^LOGIN "([^"]*)" "([^"]*)"$/); seen.push(login ? `LOGIN ${login[1]}` : text!);
        const done = (result = 'OK hecho') => socket.write(`${tag} ${result}\r\n`);
        if (login) { const found = accounts[login[1]!]; if (found?.password !== login[2]) { done('NO [AUTHENTICATIONFAILED] clave'); continue; } mails = found!.mails; done(); continue; }
        if (!mails) { done('BAD entra primero'); continue; }
        if (text === 'CAPABILITY') { socket.write('* CAPABILITY IMAP4rev1 X-GM-EXT-1\r\n'); done(); continue; }
        if (text === 'EXAMINE INBOX') { examined = true; socket.write(`* ${mails.length} EXISTS\r\n* OK [UIDVALIDITY ${state.validity}] ok\r\n`); done('OK [READ-ONLY] hecho'); continue; }
        const search = text!.match(/^UID SEARCH (?:UNSEEN )?SINCE (\S+)(?: (OR )?FROM "([^"]*)"(?: SUBJECT "([^"]*)")?)?$/), fetch = text!.match(/^UID FETCH ([\d,]+) \((.*)\)$/);
        if (!examined || (!search && !fetch)) { done('BAD orden no permitida'); continue; }
        if (search) {
          const header = (raw: string, name: string) => raw.match(new RegExp(`^${name}: (.*)$`, 'm'))![1]!.toLowerCase(), needle = search[3]?.toLowerCase();
          const hit = mails.filter((mail) => mail.at >= day(search[1]!) && (!text!.includes('UNSEEN') || !mail.flags.includes('\\Seen')) && (needle === undefined || header(mail.raw, 'From').includes(needle) || (search[2] && header(mail.raw, 'Subject').includes(search[4]!.toLowerCase()))));
          socket.write(`* SEARCH${hit.map((mail) => ` ${mail.uid}`).join('')}\r\n`); done(); continue;
        }
        for (const mail of mails.filter((item) => fetch![1]!.split(',').includes(String(item.uid)))) {
          const limit = fetch![2]!.match(/BODY\.PEEK\[\]<0\.(\d+)>/), whole = Buffer.from(mail.raw), headers = /HEADER\.FIELDS/.test(fetch![2]!);
          const part = headers ? Buffer.from(`${mail.raw.split('\r\n\r\n')[0]}\r\n\r\n`) : limit ? whole.subarray(0, Number(limit[1])) : whole;
          const about = headers ? `FLAGS (${mail.flags.join(' ')}) INTERNALDATE "${stamp(mail.at)}" RFC822.SIZE ${whole.length} BODYSTRUCTURE (("text" "plain" NIL NIL NIL "7bit" 1 1)${/Content-Disposition: attachment/.test(mail.raw) ? '("application" "pdf" ("name" {3}\r\na"b) NIL NIL "base64" 9 NIL ("attachment" ("filename" "x.pdf")))' : ''} "mixed") X-GM-THRID 1311768467463790320 X-GM-MSGID ${1311768467463790320n + BigInt(mail.uid)} ` : '';
          // En trozos, como llega por la red de verdad.
          const out = Buffer.concat([Buffer.from(`* ${mail.uid} FETCH (UID ${mail.uid} ${about}BODY[${headers ? 'HEADER.FIELDS (FROM SUBJECT DATE MESSAGE-ID)' : ''}]${limit ? '<0>' : ''} {${part.length}}\r\n`), part, Buffer.from(')\r\n')]);
          for (let from = 0; from < out.length; from += 997) socket.write(out.subarray(from, from + 997));
        }
        done();
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { port: (server.address() as AddressInfo).port, seen, state, close: () => new Promise<void>((resolve) => { server.close(() => resolve()); }) };
}
