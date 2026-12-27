#!/usr/bin/env node
// Motor de mentira con el mismo trato que el de verdad (Pocket TTS 3.3.0): mismas órdenes, mismo servidor, mismos errores.
// La «voz» es un tono; su altura depende de la voz pedida, para poder comprobar cuál sonó.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { join } from 'node:path';

const [command, ...args] = process.argv.slice(2), option = (name) => { const at = args.indexOf(name); return at < 0 ? undefined : args[at + 1]; };
const journal = process.env.FAKE_POCKET_LOG, note = (line) => { if (journal) appendFileSync(journal, JSON.stringify(line) + '\n'); };
const tone = (bytes) => 110 + (createHash('sha256').update(bytes).digest()[0] ?? 0) % 60;
if (command === '--version') { console.log('pocket-tts 3.3.0'); process.exit(0); }
const config = option('--config') ? readFileSync(option('--config'), 'utf8') : '', weights = /^weights_path: "(.+)"$/m.exec(config)?.[1] ?? '', clones = weights.includes('clonar');
if (config && (!existsSync(weights) || !existsSync(/tokenizer_path: "(.+?)"/.exec(config)?.[1] ?? ''))) { console.error('Error: missing weights'); process.exit(1); }

if (command === 'export-voice') {
  const [from, to] = args; if (!clones) { console.error('Error: voice cloning unsupported'); process.exit(1); }
  const wav = readFileSync(from); if (wav.toString('latin1', 0, 4) !== 'RIFF') process.exit(1);
  await new Promise((next) => setTimeout(next, Number(process.env.FAKE_POCKET_LEARN_MS ?? 0))); writeFileSync(to, `STATE:${tone(wav)}`); note({ export: true, bytes: wav.length }); process.exit(0);
}
if (command !== 'serve') { console.error('unknown command'); process.exit(2); }
const voice = option('--default-voice'); if (!voice || !existsSync(voice)) { console.error('Error: default voice'); process.exit(1); }
note({ serve: true, pid: process.pid, port: option('--port'), quantize: args.includes('--quantize'), threads: process.env.RAYON_NUM_THREADS ?? null, env: Object.keys(process.env).filter((key) => /KEY|TOKEN|SECRET|JANUS/.test(key)) });

const pitchOf = (name, bytes) => { const text = bytes.toString('latin1', 0, 40); if (name.endsWith('.safetensors')) { const state = /^STATE:(\d+)/.exec(text); return state ? Number(state[1]) : null; } return clones && text.startsWith('RIFF') ? tone(bytes) : null; };
// Como el de verdad: recoge la voz una vez, deja copia en ~/.cache/pocket_tts, recuerda las dos últimas y, sin certificados en el sistema, no abre ni una dirección local.
const known = new Map(), collect = async (url) => {
  if (known.has(url)) return known.get(url);
  const folder = join(process.env.HOME, '.cache', 'pocket_tts'), copy = join(folder, `${createHash('sha256').update(url).digest('hex')}.safetensors`); mkdirSync(folder, { recursive: true });
  if (!existsSync(copy)) {
    if (!/BEGIN CERTIFICATE/.test(existsSync(process.env.SSL_CERT_FILE ?? '') ? readFileSync(process.env.SSL_CERT_FILE, 'utf8') : '')) { console.error(`ERROR: cannot download ${url}: No CA certificates were loaded from the system`); return null; }
    const got = await fetch(url); if (!got.ok) { console.error(`ERROR: cannot download ${url}: ${got.status}`); note({ refused: got.status }); return null; } writeFileSync(copy, Buffer.from(await got.arrayBuffer()));
  }
  const bytes = readFileSync(copy); note({ collected: bytes.length }); if (known.size >= 2) known.delete(known.keys().next().value); known.set(url, bytes); return bytes;
};
const server = http.createServer(async (request, response) => {
  if (request.url === '/health') { response.setHeader('content-type', 'application/json'); response.end('{"status":"healthy"}'); return; }
  if (request.url !== '/tts' || request.method !== 'POST') { response.statusCode = 404; response.end(); return; }
  const fail = (status, detail) => { response.statusCode = status; response.setHeader('content-type', 'application/json'); response.end(JSON.stringify({ detail })); };
  const parts = []; for await (const part of request) parts.push(part); const body = Buffer.concat(parts); if (body.length > 2 * 1024 * 1024) return fail(400, 'Request payload is too large');
  const form = await new Response(body, { headers: { 'content-type': request.headers['content-type'] ?? '' } }).formData().catch(() => null), text = form?.get('text'), address = form?.get('voice_url');
  if (typeof text !== 'string') return fail(422, 'Field required'); if (!text.trim()) return fail(400, 'Text cannot be empty');
  if (address && !/^(?:https?|hf):\/\//.test(address)) return fail(400, 'voice_url must start with http://, https://, or hf://');
  const bytes = address ? await collect(address) : readFileSync(voice), f0 = bytes && pitchOf(address || voice, bytes);
  note({ tts: text, voice: address || voice, f0 }); if (!f0) { response.statusCode = 500; response.end('Internal Server Error'); return; }
  const rate = 24000, total = Math.round(rate * (0.4 + text.length * 0.05)), head = Buffer.alloc(44); // unos 20 caracteres por segundo
  head.write('RIFF', 0); head.writeUInt32LE(2_000_000_036, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(2_000_000_000, 40);
  response.writeHead(200, { 'content-type': 'audio/wav' }); response.write(head.subarray(0, 20)); response.write(head.subarray(20));
  let phase = 0; const state = [[0, 0], [0, 0]], formants = [650, 1300];
  for (let at = 0; at < total && !response.destroyed; at += 1920) {
    const chunk = Buffer.alloc(Math.min(1920, total - at) * 2);
    for (let i = 0; i < chunk.length / 2; i += 1) {
      const t = (at + i) / rate, on = Math.sin(2 * Math.PI * 0.7 * t) > -0.8 ? 1 : 0; phase += (f0 * (1 + 0.08 * Math.sin(2 * Math.PI * 0.9 * t))) / rate; let x = 0; if (phase >= 1) { phase -= 1; x = on; }
      let y = 0; formants.forEach((hz, k) => { const r = Math.exp((-Math.PI * 80) / rate), s = state[k], v = x + 2 * r * Math.cos((2 * Math.PI * hz) / rate) * s[0] - r * r * s[1]; s[1] = s[0]; s[0] = v; y += v; });
      chunk.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(y * 2600))), i * 2);
    }
    if (text.includes('SE CORTA') && at > 4000) { await new Promise((next) => setTimeout(next, 60)); response.destroy(); note({ cut: true }); return; }
    if (!response.write(chunk)) await new Promise((next) => { response.once('drain', next); response.once('close', next); });
    const slow = Number(process.env[`FAKE_POCKET_SLOW_${process.env.RAYON_NUM_THREADS}`] ?? process.env.FAKE_POCKET_SLOW ?? 0); if (slow) await new Promise((next) => setTimeout(next, slow));
  }
  if (response.destroyed) note({ gone: true }); else response.end();
});
const late = Number(process.env.FAKE_POCKET_START_MS ?? 0);
setTimeout(() => server.listen(Number(option('--port')), option('--host'), () => console.error(`\u001b[32mINFO\u001b[0m: Server running on http://127.0.0.1:${server.address().port} (Press CTRL+C to quit)`)), late);
process.on('SIGTERM', () => { note({ stop: true }); process.exit(0); });
