// Se carga antes del servidor en las pruebas: todo lo que saldría a Internet llega al mundo de mentira.
import { ecosystemWorld } from './ecosystem-world.js';
const { fetchImpl } = ecosystemWorld(), real = globalThis.fetch;
const calendars = process.env.JANUS_TEST_CALENDARS;
globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => calendars && /^https:\/\/(?:caldav\.icloud|calendar\.google)\.com\//.test(String(input)) ? real(new URL(new URL(String(input)).pathname, calendars), init) : /^https:/.test(String(input instanceof Request ? input.url : input)) ? fetchImpl(input as string, init) : real(input, init)) as typeof fetch;
