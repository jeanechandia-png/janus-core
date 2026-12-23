// Se carga antes del servidor en las pruebas: todo lo que saldría a Internet llega al mundo de mentira.
import { ecosystemWorld } from './ecosystem-world.js';
const { fetchImpl } = ecosystemWorld(), real = globalThis.fetch;
globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => /^https:/.test(String(input instanceof Request ? input.url : input)) ? fetchImpl(input as string, init) : real(input, init)) as typeof fetch;
