// Se carga antes del servidor en las pruebas: todo lo que saldría a Internet llega al mundo de mentira.
import { syncBuiltinESMExports } from 'node:module';
import net from 'node:net';
import tls from 'node:tls';
import { ecosystemWorld } from './ecosystem-world.js';
const { fetchImpl } = ecosystemWorld(), real = globalThis.fetch;
const calendars = process.env.JANUS_TEST_CALENDARS;
globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => calendars && /^https:\/\/(?:caldav\.icloud|calendar\.google)\.com\//.test(String(input)) ? real(new URL(new URL(String(input)).pathname, calendars), init) : /^https:/.test(String(input instanceof Request ? input.url : input)) ? fetchImpl(input as string, init) : real(input, init)) as typeof fetch;
// El correo tampoco sale a Internet: la conexión segura del lector va al buzón de mentira.
if (process.env.JANUS_TEST_IMAP) { const port = Number(process.env.JANUS_TEST_IMAP); tls.connect = (() => net.connect(port, '127.0.0.1')) as unknown as typeof tls.connect; syncBuiltinESMExports(); }
