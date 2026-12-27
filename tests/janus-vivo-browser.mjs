// Janus en directo, en un navegador de verdad y con Core encendido: saluda y escucha solo, entiende la frase entera,
// abre pantallas sin cortar la charla y nunca enseña un error técnico. El servicio de voz se simula: no gasta nada.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import net from 'node:net';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = resolve(import.meta.dirname, '..'), dir = mkdtempSync(join(tmpdir(), 'janus-vivo-'));
const free = net.createServer(); await new Promise((ok) => free.listen(0, '127.0.0.1', ok)); const port = free.address().port; await new Promise((ok) => free.close(ok));
const base = 'http://127.0.0.1:' + port, keys = generateKeyPairSync('ec', { namedCurve: 'prime256v1', publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const env = { ...process.env, PORT: String(port), HOME: dir, JANUS_DB: ':memory:', JANUS_BIND_HOST: '127.0.0.1', JANUS_CREDENTIAL_VAULT_KEY: randomBytes(32).toString('base64'), JANUS_CREDENTIAL_VAULT_PATH: join(dir, 'vault'), JANUS_FOUNDER_PUBLIC_KEY_PEM: keys.publicKey, JANUS_KID_WEATHER: 'off', JANUS_RADAR_INTERVAL_MIN: '0' };
for (const key of Object.keys(env)) if (/TOKEN|API_KEY|JANUS_MODEL_|JANUS_STT_|JANUS_TTS_|GOOGLE_OAUTH/.test(key)) delete env[key];
const core = spawn(process.execPath, ['--import', 'tsx', join(root, 'apps/runtime/server.ts')], { cwd: root, env, stdio: 'ignore' });
const post = (path, body) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
const ok = (label) => console.log('OK · ' + label); let browser;

/** Micrófono y servicio de voz de mentira, manejados desde la prueba. */
const fakes = (token) => {
  sessionStorage.setItem('janus.founder.session', token);
  const Real = window.WebSocket; window.__ws = [];
  window.WebSocket = class {
    constructor(url, protocol) { if (!/elevenlabs/.test(url)) return new Real(url, protocol); this.sent = []; window.__ws.push(this); setTimeout(() => { this.onopen?.(); this.push({ type: 'conversation_initiation_metadata', conversation_initiation_metadata_event: { agent_output_audio_format: 'pcm_16000' } }); }, 250); }
    send(text) { const m = JSON.parse(text); this.sent.push(m); if (m.type === 'user_message') setTimeout(() => this.push({ type: 'agent_response', agent_response_event: { agent_response: '[happy] Te recomiendo algo ligero.' } }), 100); }
    push(data) { this.onmessage?.({ data: JSON.stringify(data) }); } close() { this.closed = true; }
  };
  let gain; window.__voice = (on) => { gain.gain.value = on === true ? 0.4 : on === 'mudo' ? 0 : Number(on) || 0.0005; }; // una habitación en silencio nunca es cero
  navigator.mediaDevices.getUserMedia = async (ask) => {
    if (ask.video) throw new DOMException('sin cámara', 'NotAllowedError');
    const c = new AudioContext(); await c.resume(); const tone = c.createOscillator(), out = c.createMediaStreamDestination(); gain = c.createGain(); gain.gain.value = 0.0005; tone.frequency.value = 220; tone.connect(gain).connect(out); tone.start(); window.__mics = (window.__mics || 0) + 1; window.__ask = ask.audio; return out.stream;
  };
};
const sound = Buffer.alloc(32000 * 3); for (let i = 0; i < sound.length / 2; i++) sound.writeInt16LE(Math.round(9000 * Math.sin(i / 8)), i * 2);
try {
  for (let i = 0; i < 200; i++) { try { if ((await fetch(base + '/health')).ok) break; } catch { /* arrancando */ } await new Promise((r) => setTimeout(r, 100)); }
  const { challenge } = await post('/api/auth/challenge', { principalId: 'founder' });
  const { session } = await post('/api/auth/verify', { principalId: 'founder', challengeId: challenge.id, signature: sign('sha256', Buffer.from(challenge.signingPayload), keys.privateKey).toString('base64url') });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 740 }, hasTouch: true, locale: 'es-ES', serviceWorkers: 'block', permissions: ['microphone', 'geolocation'], geolocation: { latitude: 51.93, longitude: 5.94 }, reducedMotion: 'reduce' });
  await ctx.addInitScript(fakes, session.token);
  const p = await ctx.newPage(), errors = []; p.on('pageerror', (e) => { if (!/reading 'update'/.test(e.message)) errors.push(e.message); /* aquí el navegador lleva apagado el servicio de actualización */ }); let asked = '';
  await p.route(/open-meteo/, (r) => { asked = r.request().url(); return r.abort(); });
  const voces = []; let dayLeft = true; await p.route('**/api/voice/live', (r) => { const body = r.request().postDataJSON(); if (body.profile) voces.push(body.profile); return r.fulfill(dayLeft ? { json: { ok: true, url: 'wss://api.elevenlabs.io/prueba', secondsLeft: 800 } } : { status: 503, json: { ok: false, code: 'daily_limit', error: 'Hoy ya se usaron los minutos de conversación.', body } }); });
  const ws = (fn, arg) => p.evaluate(fn, arg), esc = (name) => p.waitForFunction((n) => document.querySelector('.esc')?.dataset.esc === n, name, { timeout: 15000 });

  await p.goto(base + '/dashboard/b'); await p.locator('.jh-shell').waitFor(); await p.waitForTimeout(1500);
  await p.touchscreen.tap(640, 8); // un toque cualquiera: ningún botón
  await esc('escucha'); assert.equal(await ws(() => window.__mics), 1); ok('un toque en cualquier sitio y ya está escuchando, sin pulsar ningún botón');
  await p.waitForFunction(() => window.__ws.length === 1); ok('tras el saludo la charla ya está abierta: no hay que hablar fuerte para que atienda');
  await ws(() => { window.__ws[0].onclose({ code: 1000, reason: '' }); window.__ws = []; }); await esc('escucha'); await p.waitForTimeout(1500); assert.equal(await ws(() => window.__ws.length), 0); ok('después, en silencio, no se abre ni se gasta nada');
  assert.match(asked, /51\.93.*5\.94/); assert.equal(await p.locator('[data-home-card="clima"]').innerText().then((t) => /Ámsterdam/.test(t)), false); ok('el tiempo se pide para donde está, no para Ámsterdam');
  await p.locator('.jh-shell .janus-access-menu summary').click(); await p.evaluate(() => { const h = document.querySelector('.jh-shell .jh-header'); h.replaceWith(h.cloneNode(false)); }); await p.waitForTimeout(150);
  assert.equal(await p.locator('.janus-access-menu').evaluate((m) => m.open), true); await p.locator('.janus-access-menu summary').click(); await p.evaluate(() => document.dispatchEvent(new CustomEvent('janus:founder-session-changed'))); ok('un redibujado no cierra el menú que se está usando');
  assert.equal(await p.locator('.esc svg.mj').count(), 0); assert.equal(await p.locator('.jh-shell .jh3:visible').count(), 1); await p.waitForFunction(() => { const c = document.querySelector('.jh-robot .jh3 canvas'); return c?.width > 20 && c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data[3] > 200; }); const faces = new Set(); for (let i = 0; i < 90 && faces.size < 2; i++) { faces.add(await p.locator('.jh-robot .jh3').getAttribute('data-g')); await p.waitForTimeout(60); }
  assert.ok(faces.has('atento') && faces.has('parpado'), [...faces].join()); assert.equal(await p.locator('.jh-robot .jh3').evaluate((e) => getComputedStyle(e).animationName), 'jh3listen'); ok('solo la cabeza de Janus: atiende, parpadea y se mueve aun con «reducir movimiento»');

  await ws(() => window.__voice(true)); await p.waitForFunction(() => window.__ws.length === 1 && window.__ws[0].sent.filter((m) => m.user_audio_chunk).length > 12);
  const first = await ws(() => { const s = window.__ws[0].sent, i = s.findIndex((m) => m.user_audio_chunk); return { kind: s[0].type, before: s.slice(i, i + 40).reduce((n, m) => n + atob(m.user_audio_chunk || '').length, 0) / 32000, context: s.some((m) => m.type === 'contextual_update') }; });
  assert.equal(first.kind, 'conversation_initiation_client_data'); assert.ok(first.before > 0.6, String(first.before)); assert.ok(first.context); ok('al hablar se abre la charla y manda también lo dicho antes de abrirse');
  await ws(() => { window.__voice(false); window.__ws[0].push({ type: 'tentative_user_transcript', tentative_user_transcription_event: { user_transcript: 'enséñame el' } }); });
  await p.waitForFunction(() => /enséñame el/.test(document.querySelector('[data-esc-live]')?.textContent)); ok('las palabras se ven mientras habla');
  await ws((audio) => { const w = window.__ws[0]; w.push({ type: 'user_transcript', user_transcription_event: { user_transcript: 'enséñame el tiempo' } }); w.push({ type: 'client_tool_call', client_tool_call: { tool_name: 'abrir_pantalla', tool_call_id: 't1', parameters: { pantalla: 'clima' } } });
    for (let i = 0; i < 3; i++) w.push({ type: 'audio', audio_event: { event_id: i + 1, audio_base_64: audio } }); w.push({ type: 'agent_response', agent_response_event: { agent_response: '[happy] Aquí tienes el tiempo.' } }); }, sound.toString('base64'));
  await p.waitForFunction(() => location.hash === '#clima'); await p.locator('#janus-float .jh3').waitFor();
  assert.equal(await p.locator('#janus-float .esc').getAttribute('data-js'), 'hablando'); assert.equal(await ws(() => window.__ws[0].closed), undefined); assert.equal(await ws(() => window.__ws[0].sent.find((m) => m.type === 'client_tool_result')?.is_error), false); ok('Janus abre la pantalla y sigue hablando, con su cabeza a la vista');
  const mouth = new Set(); for (let i = 0; i < 40; i++) { mouth.add(await p.locator('#janus-float .jh3').getAttribute('data-g')); await p.waitForTimeout(50); } assert.ok(mouth.has('abierta') || mouth.has('media'), [...mouth].join()); ok('la boca se mueve con la voz');
  await ws(() => window.JanusEntry.open('mail')); await p.locator('dialog[open] #janus-float').waitFor(); assert.ok(await p.locator('#janus-float').isVisible()); assert.equal(await ws(() => window.__ws[0].closed), undefined); ok('con una ventana abierta encima la charla sigue y Janus se ve');
  await ws(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); location.hash = '#trabajo'; }); await p.waitForTimeout(400);
  assert.match(await p.locator('#view').innerText(), /enséñame el tiempo[\s\S]*Aquí tienes el tiempo\./); assert.doesNotMatch(await p.locator('#view').innerText(), /\[happy\]/); ok('lo hablado queda escrito en la Sala');
  await ws(() => { location.hash = ''; }); await p.locator('.jh-shell .esc').waitFor(); assert.equal(await p.locator('#janus-float').count(), 0);

  const box = () => p.locator('.jh-shell textarea[data-f=msg]'), write = async (text) => { await box().fill(text); await p.locator('.jh-shell .jh-send').click(); }, thread = () => p.locator('#thr').innerText();
  const says = async (re, timeout = 15000) => { try { await p.waitForFunction((s) => new RegExp(s).test(document.getElementById('thr')?.innerText), re.source, { timeout }); } catch { assert.fail('no salió ' + re + ' en: ' + await thread()); } };
  await write('Hola'); await says(/Hola, Jean\. Aquí estoy|Te recomiendo algo ligero/); ok('a «Hola» contesta como una persona');
  await write('¿qué me recomiendas para cenar?'); await says(/Te recomiendo algo ligero\./); ok('lo que no es una función lo conversa');
  await write('conecta mi correo'); await p.locator('dialog.janus-eco-dialog[open]').waitFor(); ok('«conecta mi correo» abre la pantalla exacta'); await ws(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));

  let cut = 2; await p.route('**/api/command', (r) => (cut-- > 0 ? r.abort() : r.continue()));
  await write('Buenas tardes'); await p.waitForTimeout(6000); const after = await thread(); assert.doesNotMatch(after, /failed|fetch|acceso pendiente/i); assert.ok(after.split('Buenas tardes').at(-1).trim().length > 5, after); ok('si Janus se corta un momento, lo vuelve a intentar solo y contesta');

  await box().focus(); await box().pressSequentially('escribo mientras'); await ws(() => window.__ws[0].push({ type: 'agent_response', agent_response_event: { agent_response: 'Sigo aquí.' } })); await p.waitForTimeout(300);
  assert.equal(await box().inputValue(), 'escribo mientras'); assert.ok(await box().evaluate((e) => e === document.activeElement)); await says(/Sigo aquí\./); ok('se puede escribir mientras Janus contesta: ni borra ni cierra el teclado'); await box().fill('');
  await ws(() => { const w = window.__ws[0]; w.onclose({ code: 1000, reason: '' }); }); await esc('escucha'); await p.waitForTimeout(300); const before = await ws(() => window.__ws.length);
  await ws(() => window.__voice(0.02)); await p.waitForFunction((n) => window.__ws.length === n + 1, before); await p.waitForFunction(() => { const m = window.__ws.at(-1).sent.filter((x) => x.user_audio_chunk).at(-1); if (!m) return false; const raw = atob(m.user_audio_chunk); let top = 0; for (let i = 0; i + 1 < raw.length; i += 2) { const v = (raw.charCodeAt(i) | raw.charCodeAt(i + 1) << 8) << 16 >> 16; top = Math.max(top, Math.abs(v)); } return top > 2000; }); ok('una voz floja también abre la charla y llega con volumen suficiente');
  await ws(() => { window.__voice(0); window.__ws.at(-1).onclose({ code: 1000, reason: '' }); }); await esc('escucha'); await p.waitForTimeout(400);
  await p.locator('.jh-shell .jh-robot').click(); await p.waitForFunction((n) => window.__ws.length === n + 2, before); assert.equal(await p.locator('.jh-shell .talk.on').count(), 1); ok('tocar a Janus mientras escucha no lo apaga: abre la charla al momento');
  const pide = async (id, orden) => { await ws(([i, o]) => window.__ws.at(-1).push({ type: 'client_tool_call', client_tool_call: { tool_name: 'janus', tool_call_id: i, parameters: { orden: o } } }), [id, orden]); await p.waitForFunction((i) => window.__ws.at(-1).sent.some((m) => m.type === 'client_tool_result' && m.tool_call_id === i), id); return ws((i) => window.__ws.at(-1).sent.find((m) => m.tool_call_id === i).result, id); };
  assert.match(await pide('k1', 'apunta como tarea llamar al gestor'), /Apuntada: «Llamar al gestor»/); assert.match(await pide('k2', '¿qué tareas tengo?'), /una tarea pendiente: «Llamar al gestor»/); assert.match(await pide('k3', 'tarea hecha: el gestor'), /Hecha: «Llamar al gestor»/); assert.match(await pide('k4', 'mis tareas'), /No tienes tareas pendientes/); ok('las tareas se apuntan, se repasan y se cierran hablando');
  assert.match(await pide('m1', 'habla más alto'), /Mi voz, al 125 %/); assert.equal(await p.evaluate(() => localStorage.getItem('janus-volume')), '125'); assert.match(await pide('m2', 'volumen al 100'), /al 100 %/); ok('«habla más alto» cambia el volumen de su voz y lo recuerda');
  assert.match(await pide('r1', 'resumen del día'), /Hoy (?:no )?tienes/); assert.match(await pide('r2', '¿cuánto es el 21 % de 200?'), /42/); ok('el resumen del día y una cuenta se contestan en plena charla');
  const abiertas = await ws(() => window.__ws.length); await ws(() => window.__ws.at(-1).push({ type: 'client_tool_call', client_tool_call: { tool_name: 'janus', tool_call_id: 'v1', parameters: { orden: 'pon mi voz' } } }));
  await p.waitForFunction((n) => window.__ws.length === n + 1, abiertas, { timeout: 15000 }); assert.equal(voces.at(-1), 'janus'); assert.equal(await ws((n) => window.__ws[n - 1].closed, abiertas), true); await says(/Desde ahora te hablo con tu voz/); await esc('escucha'); ok('«pon mi voz» en plena charla la cambia al momento y sigue conversando');
  await ws(() => window.JanusAssistantVoice.select('melanie')); await p.waitForFunction((n) => window.__ws.length === n + 2, abiertas); assert.equal(voces.at(-1), 'melanie'); assert.equal(await p.locator('.jh-shell .talk.on').count(), 1); ok('elegir a Melanie con un toque también cambia la charla abierta');
  // El servicio de voz oye la frase y se queda mudo: Janus contesta igual, y lo que ya hizo no lo repite.
  const dice = (t) => ws((x) => window.__ws.at(-1).push({ type: 'user_transcript', user_transcription_event: { user_transcript: x } }), t), estado = () => p.evaluate(() => { const st = JSON.parse(Object.values(localStorage).find((v) => v.includes('"newFollow"'))); return { chat: Object.values(st.chats).sort((a, b) => b.length - a.length)[0].map((m) => m.t), tareas: st.newFollow.map((t) => t.x) }; }), hasta = async (f) => { for (let i = 0; i < 100; i++) { const e = await estado(); if (f(e)) return e; await p.waitForTimeout(250); } throw new Error('No llegó: ' + JSON.stringify((await estado()).chat.slice(-4))); }, antes = (await estado()).chat.length;
  await dice('cuéntame algo bonito'); assert.match((await hasta((e) => e.chat.length >= antes + 2)).chat.at(-1), /Te recomiendo algo ligero/); await esc('escucha'); ok('si el servicio de voz se queda mudo, contesta por otro camino y sigue escuchando');
  const van = await ws(() => window.__ws.length); await p.locator('.jh-shell .jh-robot').click(); await p.waitForFunction((n) => window.__ws.length === n + 1, van); await dice('apunta como tarea comprar bombillas'); await pide('k5', 'apunta como tarea comprar bombillas');
  assert.equal((await hasta((e) => /Apuntada: «Comprar bombillas»/.test(e.chat.at(-1)))).tareas.filter((t) => t === 'Comprar bombillas').length, 1); await esc('escucha'); ok('una orden ya hecha se cuenta una vez y no se repite');
  const otra = await ctx.newPage(); await otra.addInitScript(() => { let tocado = false; addEventListener('pointerdown', () => { tocado = true; }, true); Object.defineProperty(navigator, 'userActivation', { get: () => ({ hasBeenActive: tocado, isActive: tocado }) }); });
  await otra.goto(base + '/dashboard/b'); await otra.getByText('Toca la pantalla una vez y empezamos a hablar.').first().waitFor(); ok('si el navegador exige un toque, lo dice en vez de callar'); await otra.touchscreen.tap(640, 8); await otra.waitForFunction(() => document.querySelector('.esc')?.dataset.esc === 'escucha', null, { timeout: 15000 });
  await p.waitForFunction(() => /en la otra ventana de Janus/.test(document.body.innerText), null, { timeout: 8000 }); assert.equal(await p.locator('.esc').count(), 0); ok('con dos ventanas abiertas escucha solo una y la otra lo dice'); await otra.close(); await p.bringToFront();
  const vuelve = await ws(() => window.__ws.length); await p.locator('.jh-shell .jh-robot').click(); await p.waitForFunction((n) => window.__ws.length === n + 1, vuelve);
  await ws(() => { window.__ws.at(-1).onclose({ code: 1000, reason: '' }); window.__voice('mudo'); }); const mics = await ws(() => window.__mics); await p.waitForFunction((n) => window.__mics === n + 1, mics, { timeout: 12000 }); assert.equal(await ws(() => window.__ask.noiseSuppression), false); await ws(() => window.__voice('mudo'));
  await p.waitForFunction(() => /No llega sonido del micrófono/.test(document.body.innerText), null, { timeout: 12000 }); assert.equal(await p.locator('.jh-shell .talk.on').count(), 1); ok('un micrófono mudo se vuelve a pedir solo y, si sigue igual, lo dice y sigue escuchando'); await ws(() => window.__voice(false));
  await p.locator('.jh-shell .talk').click(); await p.waitForTimeout(500); assert.equal(await p.locator('.esc').count(), 0); assert.equal(await ws(() => window.__ws.at(-1).closed), true); await ws(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(800); assert.equal(await p.locator('.esc').count(), 0); ok('si lo paras, se queda parado');
  dayLeft = false; await p.locator('.jh-shell .jh-robot').click(); await p.waitForFunction(() => /minutos de conversación/.test(document.body.innerText)); ok('al acabarse los minutos del día lo dice en claro');
  assert.deepEqual(errors, []); console.log('JANUS en directo: todo bien');
} finally { await browser?.close(); core.kill(); rmSync(dir, { recursive: true, force: true }); }
