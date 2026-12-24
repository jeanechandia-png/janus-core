// Filtro de efecto: servidor JANUS real + sesión real del dueño. Pulsa cada control visible y mide si ocurre ALGO
// (pantalla, ruta, petición, diálogo, foco). «Registrado» no es «funciona»: eso ya lo mira action-inventory.cjs.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { configureLocal } from '../../../scripts/tablet/configure-local.mjs';
import { loadEnvFile } from '../../../scripts/lib/env-file.mjs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = resolve(import.meta.dirname, '../../..'), dir = mkdtempSync(join(tmpdir(), 'janus-efecto-')), port = 20000 + process.pid % 20000, origin = `http://127.0.0.1:${port}`;
const env = { ...process.env, HOME: dir, JANUS_APP_DIR: root, JANUS_DATA_DIR: join(dir, 'data'), JANUS_SECRETS_DIR: join(dir, 'secrets'), PORT: String(port), JANUS_ENV_FILE: join(dir, 'secrets/janus.env'), JANUS_KID_WEATHER: 'off', JANUS_RADAR_INTERVAL_MIN: '0', JANUS_BIND_HOST: '127.0.0.1' };
for (const k of Object.keys(env)) if (/TOKEN|API_KEY|PUBLIC_KEY_PEM|VAULT_KEY|JANUS_MODEL_|JANUS_.*_MODEL|JANUS_STT_|JANUS_TTS_|GOOGLE_OAUTH/.test(k)) delete env[k];
delete env.JANUS_DB;
let child, log = '', stopping = false;
const stop = () => new Promise((r) => { stopping = true; if (!child || child.exitCode !== null || child.signalCode !== null) return r(); const c = child, t = setTimeout(() => c.kill('SIGKILL'), 4000); c.once('exit', () => { clearTimeout(t); r(); }); c.kill('SIGTERM'); });
async function start() {
  stopping = false;
  const e = { ...env }; loadEnvFile(env.JANUS_ENV_FILE, e);
  child = spawn(process.execPath, ['--import', 'tsx', join(root, 'apps/runtime/server.ts')], { cwd: root, env: e });
  child.on('exit', (code, sig) => { if (!stopping) { console.log('FALLO el servidor se cayó solo: código ' + code + ' ' + sig + '\n' + log.slice(-2500)); process.exitCode = 1; } });
  child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 150; i++) { try { if ((await fetch(origin + '/health')).ok) return; } catch { } await new Promise((r) => setTimeout(r, 100)); }
  throw new Error('sin servidor: ' + log.slice(-800));
}
const TABS = ['', 'trabajo', 'clima', 'dia', 'familia', 'planes', 'prioridades', 'janus', 'ingresos', 'pagos', 'redes', 'solicitudes', 'correo', 'archivos', 'clientes', 'chatbots', 'casa', 'alcance', 'contenido', 'datos', 'ofertas', 'radar', 'casos', 'cuentas', 'offline', 'oraciones'];
const SEL = '[data-act],[data-go],button,a[href],summary,[data-janus-ecosystem]';
const out = [], skin = process.argv[2] || 'b';
let b;
try {
  configureLocal(env); await start();
  b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 740 }, hasTouch: true, locale: 'es-ES', acceptDownloads: true });
  await ctx.route('**/*', (r) => (r.request().url().startsWith(origin + '/') ? r.continue() : r.abort()));
  const p0 = await ctx.newPage(); await p0.goto(origin + '/'); await p0.locator('#founderLinkButton').click();
  const [dl] = await Promise.all([p0.waitForEvent('download'), p0.locator('#founderKeyDownload').click()]);
  const pem = join(dir, 'k.pem'); await dl.saveAs(pem); await stop(); configureLocal(env, pem); await start();
  const [part, parts] = (process.env.PARTE || '1/1').split('/').map(Number), queue = (process.env.SOLO_TABS?.split(',') || TABS).filter((_, i) => i % parts === part - 1);
  const worker = async () => {
    const p = await ctx.newPage(); let reqs = [], errs = [], popup = 0, dlg = 0;
    p.on('request', (r) => { if (!/\/health|\/api\/events/.test(r.url())) reqs.push(r.method() + ' ' + new URL(r.url()).pathname); });
    p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => { dlg++; void d.dismiss(); }); p.on('popup', (w) => { popup++; void w.close(); }); p.on('download', () => { popup++; });
    const open = async (tab) => { await p.goto(`${origin}/dashboard/${skin}#${tab}`); await p.reload(); await p.waitForFunction(() => sessionStorage.getItem('janus.founder.session'), null, { timeout: 15000 }).catch(() => errs.push('SIN SESIÓN')); await p.waitForTimeout(900); };
    const sig = () => p.evaluate(() => { const c = document.body.cloneNode(true); c.querySelectorAll('.janus-card-sheen,.dt,script,style,canvas').forEach((e) => e.remove()); c.querySelectorAll('.janus-card-lit').forEach((e) => e.classList.remove('janus-card-lit'));
      return location.href + '|' + c.innerHTML.replace(/\d\d:\d\d/g, '').replace(/ style="[^"]*"/g, '') + '|' + [...document.querySelectorAll('input,select,textarea')].map((e) => e.value).join() + '|' + [...document.querySelectorAll('.stage *')].filter((e) => e.scrollTop || e.scrollLeft).map((e) => e.scrollTop + ',' + e.scrollLeft).join(); });
    for (let tab; (tab = queue.shift()) !== undefined;) {
      await open(tab);
      const list = await p.evaluate((SEL) => { const seen = new Set(); return [...document.querySelectorAll(SEL)].flatMap((e, i) => { const r = e.getBoundingClientRect(); if (!r.width || !e.checkVisibility({ visibilityProperty: true }) || e.closest('[inert],[aria-hidden=true]')) return [];
        const act = e.dataset.act || '', name = (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60), key = act ? act + (['', 'go'].includes(act) ? name : '') : (e.dataset.go !== undefined ? 'go:' + e.dataset.go : name);
        if (/^(Nederlands|Español)$/.test(name)) return []; if (seen.has(key) || e.closest('.tabs') || e.closest('.jh-nav') && location.hash.length > 1) return []; seen.add(key); return [{ i, cls: e.tagName + '.' + (e.classList[0] || ''), act, go: e.dataset.go, name, off: e.disabled || e.getAttribute('aria-disabled') === 'true' }]; }).slice(0, 40); }, SEL);
      const home = p.url();
      for (const c of list) {
        if (c.off) { out.push({ tab, ...c, r: 'desactivado' }); continue; }
        const find = () => p.evaluateHandle(({ SEL, c }) => [...document.querySelectorAll(SEL)].find((e) => (e.dataset.act || '') === c.act && e.dataset.go === c.go && (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60) === c.name && e.getBoundingClientRect().width && e.checkVisibility({ visibilityProperty: true }))
          || [...document.querySelectorAll(SEL)].filter((e) => (e.dataset.act || '') === c.act && e.dataset.go === c.go && e.tagName + '.' + (e.classList[0] || '') === c.cls && e.getBoundingClientRect().width)[0] || null, { SEL, c });
        let h = (await find()).asElement(); if (!h) { await open(tab); h = (await find()).asElement(); }
        if (!h) { out.push({ tab, ...c, r: 'desaparece' }); continue; }
        reqs = []; errs = []; popup = dlg = 0; const before = await sig(); let hit = 'ok';
        await h.click({ timeout: 5000 }).catch((e) => { hit = /intercepts/.test(e.message) ? 'tapado' : 'no pulsable'; errs.push(e.message.split('\n').slice(-4).join(' ').slice(0, 200)); });
        await p.waitForTimeout(350); const after = await sig().catch(() => 'nav'), msg = await p.evaluate(() => [...document.querySelectorAll('[role=alert],.mmsg,.err,[class*=err]')].filter((e) => e.offsetParent).map((e) => e.textContent.trim().slice(0, 120)).filter(Boolean).slice(0, 2)).catch(() => []);
        out.push({ tab, ...c, r: hit !== 'ok' ? hit : errs.length ? 'error JS' : before !== after || popup || dlg ? 'efecto' : reqs.some((q) => !/\/api\/voice|\/icons/.test(q)) ? 'solo red' : 'SIN EFECTO', reqs: reqs.slice(0, 3), errs: errs.slice(0, 2), msg });
        if (before !== after || p.url() !== home) await open(tab);
      }
    }
    await p.close();
  };
  if (!process.env.SOLO_PORTADA) await Promise.all(Array.from({ length: 4 }, worker));
  if (process.env.SOLO_BOTONES) throw 0;
  // Verdad: con JANUS encendido ninguna pestaña enseña los datos de la vista previa.
  const FALSO = /4\.650|287\.900|Barbería en Huissen|Clínica dental|Documento por firmar|Bloque de estudio|Excursión escolar|99,6%|PR #42|21 OCT|\bEJEMPLO\b|datos locales o de ejemplo/i, q = await ctx.newPage(), mal = [];
  await q.goto(`${origin}/dashboard/${skin}`); await q.waitForFunction(() => sessionStorage.getItem('janus.founder.session')); await q.waitForTimeout(1500);
  for (const t of TABS) { await q.evaluate((t) => { location.hash = '#' + t; }, t); await q.waitForTimeout(350); const x = await q.evaluate(() => (document.querySelector('#view:not([hidden])') || document.querySelector('#dash')).innerText); const f = x.match(FALSO); if (f) mal.push((t || 'portada') + ': ' + f[0]); if (process.env.FOTOS && ['ingresos', 'chatbots', 'janus', 'dia'].includes(t)) await q.screenshot({ path: process.env.FOTOS + '-' + t + '.png' }); }
  await q.close(); out.push({ tab: 'todas', name: 'sin datos inventados ' + mal.join(' | '), r: mal.length ? 'FALLO' : 'efecto' }); console.log((mal.length ? 'FALLO ' : 'ok ') + 'sin datos inventados ' + mal.join(' | '));
  // «Tu visto bueno» tiene que preguntar a la cola real y contestar, no solo abrir un panel con un error.
  const v = await ctx.newPage(); let cola = 0; v.on('response', (r) => { if (new URL(r.url()).pathname === '/api/approvals') cola = r.status(); });
  await v.goto(`${origin}/dashboard/${skin}`); await v.waitForFunction(() => sessionStorage.getItem('janus.founder.session')); await v.waitForTimeout(800); await v.getByText('Tu visto bueno').first().click(); await v.waitForTimeout(800);
  const dice = await v.evaluate(() => document.querySelector('.janus-approvals-panel')?.textContent || ''), bien = cola === 200 && !/No pude/.test(dice); await v.close();
  out.push({ tab: '', name: 'tu visto bueno consulta la cola', r: bien ? 'efecto' : 'FALLO' }); console.log((bien ? 'ok ' : 'FALLO ') + 'tu visto bueno consulta la cola: ' + cola + ' · ' + dice.slice(0, 120));
  // Portada: idioma, estabilidad al hablar, dictar y repintar, y núcleo apagado.
  await ctx.addInitScript(() => { window.__sr = []; window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { window.__sr.push(this); } stop() { this.onend?.(); } abort() { } }; sessionStorage.setItem('janus.greeted', '1'); });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('requestfailed', (r) => console.log('   red: ' + r.method() + ' ' + new URL(r.url()).pathname + ' ' + r.failure()?.errorText)); if (process.env.TRAZA) p.on('response', (r) => /command|health|session|challenge/.test(r.url()) && console.log('   ' + new Date().toISOString().slice(17, 23), r.status(), new URL(r.url()).pathname)); await p.goto(`${origin}/dashboard/${skin}`); await p.waitForFunction(() => sessionStorage.getItem('janus.founder.session')); await p.waitForTimeout(2500);
  const say = (ok, name) => { out.push({ tab: 'portada', name, r: ok ? 'efecto' : 'FALLO' }); console.log((ok ? 'ok ' : 'FALLO ') + name); };
  for (const [lang, word] of [['Nederlands', 'Dicteren'], ['Español', 'Dictar']]) { await p.getByRole('button', { name: lang, exact: true }).first().click(); await p.waitForTimeout(400); say((await p.locator('.jh-shell .jh-mic').textContent()).includes(word), 'idioma ' + lang); }
  const steps = { 'repintar sin cambios': () => p.evaluate(() => { document.dispatchEvent(new CustomEvent('janus:voice-ready')); }), 'cambia el minuto': () => p.evaluate(() => { const D = Date; window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [D.now() + 60000])); } }; document.dispatchEvent(new CustomEvent('janus:voice-ready')); window.Date = D; }),
    'hablar': () => p.locator('.jh-shell .talk').click(), 'parar de hablar': () => p.locator('.jh-shell .talk').click(), 'dictar': () => p.locator('.jh-shell .jh-mic').click(), 'parar de dictar': () => p.locator('.jh-shell .jh-mic').click() };
  for (const [name, run] of Object.entries(steps)) {
    // Se mide la colocación (sin las animaciones decorativas) de todo lo que no es el hilo ni la tira de escucha.
    await p.evaluate(() => { window.__pos = (e) => e.offsetLeft + ',' + e.offsetTop + ',' + e.offsetWidth; window.__n = [...document.querySelectorAll('.jh-shell *:not(.ji-gl):not(.janus-card-sheen)')].filter((e) => !e.closest('.esc')).map((e) => [e, e.closest('.jh-chat') || !/^(BUTTON|SECTION|NAV|HEADER|MAIN|H1|H2)$/.test(e.tagName) ? null : window.__pos(e)]); });
    await run(); await p.waitForTimeout(900);
    const m = await p.evaluate(() => { const lost = window.__n.filter(([e]) => !e.isConnected).length, mv = window.__n.filter(([e, was]) => was && e.isConnected && window.__pos(e) !== was); return { total: window.__n.length, lost, moved: mv.length, que: mv.slice(0, 4).map(([e, was]) => e.tagName + '.' + e.className + ' ' + was + ' → ' + window.__pos(e)) }; });
    say(m.lost === 0 && m.moved === 0, 'sin saltos · ' + name + ' ' + JSON.stringify(m));
  }
  const send = async (t) => { await p.locator('.jh-shell textarea[data-f=msg]').fill(t); await p.locator('.jh-shell .jh-send').click(); };
  await send('hola'); await p.waitForFunction(() => document.querySelectorAll('.jh-thread .msg.ja').length > 0, null, { timeout: 15000 }).catch(() => {});
  say(await p.locator('.jh-shell textarea[data-f=msg]').inputValue() === '', 'al enviar, la caja queda vacía'); console.log('   respuesta a «hola»: ' + (await p.locator('.jh-thread .msg.ja').last().textContent().catch(() => 'NINGUNA')));
  if (process.env.FOTO) await p.screenshot({ path: process.env.FOTO + '-viva.png' });
  await stop(); await send('hola otra vez'); await p.waitForFunction(() => /apagado/.test(document.querySelector('.jh-thread .msg.ja:last-child')?.textContent || ''), null, { timeout: 15000 }).catch(() => {});
  // La respuesta espera hasta 45 s por si JANUS solo se está actualizando; después explica qué hacer.
  await p.waitForFunction(() => /abre la app Termux/.test([...document.querySelectorAll('.jh-thread .msg.ja')].at(-1)?.textContent || ''), null, { timeout: 60000 }).catch(() => {});
  const text = await p.locator('.jh-shell').innerText(); say(!/Failed to fetch/.test(text) && /abre la app Termux/.test(await p.locator('.jh-thread .msg.ja').last().textContent()), 'núcleo apagado: el chat lo explica'); say(/apagado/.test(await p.locator('.jh-state').textContent()) && await p.locator('.jh-state').isVisible(), 'núcleo apagado: la portada lo dice');
  if (process.env.FOTO) await p.screenshot({ path: process.env.FOTO + '-apagado.png' });
  console.log('   estado: ' + await p.locator('.jh-who').innerText());
  await start(); say(await p.waitForFunction(() => /conectado/.test(document.querySelector('.jh-state')?.textContent || ''), null, { timeout: 40000 }).then(() => true, () => false), 'al volver el núcleo, la portada se recupera sola'); console.log('   estado: ' + await p.locator('.jh-who').innerText());
  await send('¿sigues ahí?'); await p.waitForTimeout(6000); const back = await p.locator('.jh-thread .msg.ja').last().textContent(); console.log('   ' + back); say(!/apagado|sesión autorizada/.test(back), 'y vuelve a contestar sin tocar nada');
} catch (e) { if (e !== 0) { console.log('FALLO de la prueba: ' + String(e.message).slice(0, 300)); process.exitCode = 1; } } finally { await b?.close(); await stop(); rmSync(dir, { recursive: true, force: true }); }
if (!out.length) { console.log('FALLO: no se ha probado ningún control'); process.exitCode = 1; }
const n = {}; out.forEach((x) => { n[x.r] = (n[x.r] || 0) + 1; }); console.log(JSON.stringify(n), 'controles distintos:', out.length);
out.filter((x) => x.r !== 'efecto').forEach((x) => console.log([x.r, x.tab || 'portada', x.act || x.go || '-', x.name, (x.errs || []).join()].join(' | ')));
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
if (out.some((x) => ['SIN EFECTO', 'error JS', 'tapado', 'FALLO'].includes(x.r))) process.exitCode = 1;
