// iCloud y Google Calendar de mentira para las pruebas; sin datos reales.
import { createServer } from 'node:http';

export const ics = (...events: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//prueba//ES', ...events.map((body) => `BEGIN:VEVENT\r\n${body.trim().split(/\n\s*/).join('\r\n')}\r\nEND:VEVENT`), 'END:VCALENDAR'].join('\r\n');
// El día se cuenta en Ámsterdam, como la agenda: en UTC la prueba fallaba entre las 00:00 y las 02:00.
export const soon = (days: number) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date(Date.now() + days * 86_400_000));

/** iCloud simulado: descubrimiento, calendarios, consulta y escritura. Anota todo lo que se le pide. */
export async function fakeCloud() {
  const files = new Map<string, string>(), log: string[] = []; let own = false, online = true;
  const personal = ics(`UID:p\nDTSTART;TZID=Europe/Amsterdam:${soon(2).replaceAll('-', '')}T100000\nDTEND;TZID=Europe/Amsterdam:${soon(2).replaceAll('-', '')}T110000\nSUMMARY:Peluquería & café`);
  const wrap = (body: string) => `<?xml version="1.0"?><D:multistatus xmlns:D="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">${body}</D:multistatus>`;
  const item = (href: string, prop: string) => `<D:response><D:href>${href}</D:href><D:propstat><D:prop>${prop}</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`;
  const calendar = (href: string) => item(href, '<D:resourcetype><D:collection/><c:calendar/></D:resourcetype>');
  const server = createServer(async (request, response) => {
    let body = ''; for await (const chunk of request) body += chunk;
    const path = request.url!, method = request.method!; log.push(`${method} ${path}`);
    const reply = (status: number, text = '') => { response.writeHead(status, { 'content-type': 'application/xml' }); response.end(text); };
    if (!online) return void reply(503);
    if (path.endsWith('/basic.ics')) return void reply(200, ics(`UID:g\nDTSTART:${soon(1).replaceAll('-', '')}T120000Z\nDTEND:${soon(1).replaceAll('-', '')}T130000Z\nSUMMARY:Demo con cliente`));
    if (request.headers.authorization !== `Basic ${Buffer.from('yo@example.com:abcd-efgh-ijkl-mnop').toString('base64')}`) return void reply(401);
    if (method === 'PROPFIND' && path === '/') return void reply(207, wrap(item('/', '<D:current-user-principal><D:href>/1/principal/</D:href></D:current-user-principal>')));
    if (method === 'PROPFIND' && path === '/1/principal/') return void reply(207, wrap(item(path, '<c:calendar-home-set><D:href>/1/calendars/</D:href></c:calendar-home-set>')));
    if (method === 'PROPFIND') return void reply(207, wrap(item('/1/calendars/', '<D:resourcetype><D:collection/></D:resourcetype>') + calendar('/1/calendars/casa/') + (own ? calendar('/1/calendars/janus-recordatorios/') : '')));
    if (method === 'REPORT') return void reply(207, wrap(item(`${path}p.ics`, `<c:calendar-data>${personal.replaceAll('&', '&amp;')}</c:calendar-data>`)));
    if (method === 'MKCALENDAR') { own = true; return void reply(201); }
    if (method === 'PUT') { files.set(path, body); return void reply(201); }
    if (method === 'DELETE') return void reply(files.delete(path) ? 204 : 404);
    reply(405);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return { files, log, root: `http://127.0.0.1:${(server.address() as { port: number }).port}/`, set: (value: boolean) => { online = value; }, close: () => server.close() };
}
