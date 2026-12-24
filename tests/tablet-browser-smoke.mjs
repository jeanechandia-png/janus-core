// Nodo real + navegador: alta local, inicio de sesión, cifrado persistente y PWA sin conexión.
// PLAYWRIGHT_MODULE puede apuntar a una instalación de Playwright externa al producto.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import net from 'node:net';
import { configureLocal } from '../scripts/tablet/configure-local.mjs';
import { loadEnvFile } from '../scripts/lib/env-file.mjs';
import { verifyApprovedGlbs } from './helpers/approved-glb-browser.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = resolve(import.meta.dirname, '..');
const dir = mkdtempSync(join(tmpdir(), 'janus-tablet-browser-'));
const portServer = net.createServer();
await new Promise(done => portServer.listen(0, '127.0.0.1', done));
const port = portServer.address().port;
await new Promise(done => portServer.close(done));
const origin = `http://127.0.0.1:${port}`;
const env = { ...process.env, HOME: dir, JANUS_APP_DIR: root, JANUS_DATA_DIR: join(dir, 'data'), JANUS_SECRETS_DIR: join(dir, 'secrets'), PORT: String(port),
  JANUS_ENV_FILE: join(dir, 'secrets/janus.env'), JANUS_KID_WEATHER: 'off', JANUS_RADAR_INTERVAL_MIN: '0', JANUS_BIND_HOST: '127.0.0.1',
};
for (const key of Object.keys(env)) {
  if (/TOKEN|API_KEY|PUBLIC_KEY_PEM|VAULT_KEY|JANUS_MODEL_|JANUS_.*_MODEL|JANUS_STT_|JANUS_TTS_|GOOGLE_OAUTH/.test(key)) delete env[key];
}
delete env.JANUS_DB;
let child, browser;
let log = '';
let stage = 'initialisation';
const browserErrors = [];
const checks = [];
const ok = label => { checks.push(label); console.log('OK · ' + label); };
async function stop() {
  if (child && child.exitCode === null && child.signalCode === null) {
    const exited = new Promise(done => child.once('exit', done));
    const timer = setTimeout(() => child.kill('SIGKILL'), 5000);
    child.kill('SIGTERM'); await exited; clearTimeout(timer);
  }
}
async function start() {
  // Own the actual Core PID so restarting cannot leave an orphan listening on this port.
  const runtimeEnv = { ...env };
  loadEnvFile(env.JANUS_ENV_FILE, runtimeEnv);
  child = spawn(process.execPath, ['--import', 'tsx', join(root, 'apps/runtime/server.ts')], { cwd: root, env: runtimeEnv, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', d => { log += d; }); child.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error('Runtime exited: ' + log.slice(-1200));
    try { const r = await fetch(origin + '/health', { headers: { connection: 'close' }, cache: 'no-store' }); if (r.ok) return; } catch { /* wait */ }
    await new Promise(done => setTimeout(done, 100));
  }
  throw new Error('Runtime timeout');
}

/** El aspecto 3D se elige en ☰; tocar a Janus en la portada es para hablar con él. */
async function openNexo(page) {
  const menu = page.locator('.jh-shell .janus-access-menu');
  if (!await menu.evaluate(el => el.open)) await menu.locator('summary').click();
  await menu.getByRole('button', { name: /JANUS 02 NEXO/ }).click();
}
async function verifyTeamCta(page, skin) {
  const panel = page.locator('.jh-shell .janus-team-panel');
  await panel.waitFor({ state: 'visible' });
  assert.equal(await panel.count(), 1);
  const mark = await panel.evaluate(link => {
    const peer = document.querySelector('.jh-shell .jh-alerts .b3d');
    const label = link.querySelector('.jtp-title');
    const style = getComputedStyle(link), labelStyle = getComputedStyle(label), peerStyle = getComputedStyle(peer);
    return { label: label.textContent, transform: labelStyle.textTransform, sameBlue: style.backgroundImage === peerStyle.backgroundImage,
      sameColor: labelStyle.color === peerStyle.color, sameHeight: style.minHeight === peerStyle.minHeight,
      path: new URL(link.href).pathname };
  });
  assert.deepEqual(mark, { label: 'Mi equipo', transform: 'none', sameBlue: true, sameColor: true, sameHeight: true, path: '/work/team' },
    'Mi equipo reutiliza la familia azul y conserva su destino (' + skin + ')');
}

try {
  configureLocal(env);
  await start();
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
  await context.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(20000);
  page.on('pageerror', error => browserErrors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') browserErrors.push(message.text()); });
  stage = 'owner key creation';
  await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Nederlands' }).click();
  await page.getByRole('button', { name: 'Dit apparaat koppelen' }).waitFor();
  await page.getByRole('link', { name: 'Kendra’s app openen' }).waitFor();
  await page.getByRole('button', { name: 'Español' }).click();
  const secondTab = await context.newPage();
  await secondTab.goto(origin + '/');
  await Promise.all([page, secondTab].map(tab => tab.locator('#founderLinkButton').click()));
  await secondTab.locator('#founderKeyBox').waitFor({ state: 'visible' });
  await page.locator('#founderKeyBox').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#founderKeyText').inputValue(), await secondTab.locator('#founderKeyText').inputValue());
  await secondTab.close();
  ok('dos pestañas de alta obtienen la misma llave del dispositivo');
  const downloadReady = page.waitForEvent('download');
  await page.locator('#founderKeyDownload').click();
  const download = await downloadReady;
  assert.equal(download.suggestedFilename(), 'janus-founder-public.pem');
  const publicPath = join(dir, 'founder-public.pem'); await download.saveAs(publicPath);
  const publicText = readFileSync(publicPath, 'utf8');
  assert.match(publicText, /BEGIN PUBLIC KEY/); assert.doesNotMatch(publicText, /PRIVATE/);
  ok('vinculación desde la interfaz real; descarga exclusivamente pública');
  stage = 'local deployment check';
  await promisify(execFile)(process.execPath, ['scripts/tablet/check-install.mjs', '--runtime'], { cwd: root, env });
  const slot = await fetch(origin + '/approved-3d/janus-creature-slot.js');
  assert.equal(slot.status, 200);
  assert.equal(await slot.text(), readFileSync(join(root, 'prototypes/dashboard/lego/janus-creature-slot/janus-creature-slot.js'), 'utf8'),
    'Kendra/Controles y A/B conservan una única implementación GLB con huella verificable');
  ok('diagnóstico de entrega identifica las tres pantallas y los archivos servidos por este Core');
  stage = 'first owner sign-in';
  await stop(); configureLocal(env, publicPath); await start();
  const authorityStatus = await (await fetch(origin + '/api/auth/status', { cache:'no-store' })).json();
  assert.equal(authorityStatus.authority.founderConfigured, true);
  assert.equal(authorityStatus.authority.activeSessions, 0);
  await page.goto(origin + '/dashboard/a', { waitUntil: 'domcontentloaded' });
  const founderTabCount = context.pages().length;
  // Orden del Founder (23-12-2026): con la llave del aparato ya registrada, JANUS entra solo, sin tocar nada.
  // El botón sigue siendo la vía manual si la entrada automática no llega.
  const autoWelcome = await page.locator('[data-founder-welcome]').waitFor({state:'visible', timeout:8000}).then(() => true, () => false);
  if (!autoWelcome) {
    await page.locator('.jh-presence button[data-founder-inline]').click();
    await page.locator('[data-founder-welcome]').waitFor({state:'visible'});
  }
  assert.match(await page.locator('[data-founder-welcome]').textContent(), /^Hola, Jean, (?:buenos días|buenas tardes|buenas noches)\.$/);
  assert.equal(page.url(), origin + '/dashboard/a');
  assert.equal(context.pages().length, founderTabCount);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[data-founder-welcome]').waitFor({state:'visible'});
  assert.match(await page.locator('[data-founder-welcome]').textContent(), /^Hola, Jean, (?:buenos días|buenas tardes|buenas noches)\.$/);
  assert.equal(page.url(), origin + '/dashboard/a');
  await page.locator('[data-layout="approved-option-2"]').waitFor();
  await verifyTeamCta(page, 'Obsidiana');
  if (process.env.SHOTS) {
    mkdirSync(process.env.SHOTS, { recursive: true });
    await page.screenshot({ path: join(process.env.SHOTS, 'founder-a-tablet.png') });
  }
  const confirmed = await page.evaluate(async () => {
    const token = sessionStorage.getItem('janus.founder.session') || '';
    const response = await fetch('/api/auth/session', { cache:'no-store', headers:{authorization:'Bearer '+token} });
    const body = await response.json();
    return { validFormat: /^janus_auth_[A-Za-z0-9_-]{43}$/.test(token), status: response.status, role: body.principal?.role };
  });
  assert.deepEqual(confirmed, { validFormat:true, status:200, role:'founder_director' });
  ok('llave del navegador conservada; autenticación real tras reiniciar el nodo');
  stage = 'authenticated bilingual access menu';
  await page.getByRole('button', {name:'Nederlands'}).click();
  const menu = page.locator('.janus-access-menu');
  await menu.locator('summary').getAttribute('aria-label').then(label => assert.equal(label, 'Toegang en bediening van JANUS'));
  await menu.locator('summary').click();
  await menu.getByRole('link', {name:"Kendra's app", exact:true}).waitFor();
  await menu.locator('summary').click();
  await page.getByRole('button', {name:'Español'}).click();
  assert.equal(await menu.locator('summary').getAttribute('aria-label'), 'Accesos y controles de JANUS');
  ok('menú Founder bilingüe conserva la ruta infantil independiente');
  stage = 'reactive cards and existing 3D-object icons';
  for (const skin of ['a','b']) {
    await page.goto(origin + '/dashboard/' + skin);
    const card = page.locator('[data-home-card="clima"]');
    await card.waitFor();
    await card.locator('.jh-icon').evaluate(img => img.decode?.().catch(() => {}));
    assert.ok(await card.locator('.jh-icon').evaluate(img =>
      img.complete && img.naturalWidth > 0 && img.getBoundingClientRect().width >= 30), skin + ': icono cargado y visible');
    assert.match(await card.locator('.jh-detail').getAttribute('aria-label'), /Ver detalle: Clima|Details bekijken: Weer/i);
    const more = page.locator('.jh-more');
    await more.locator('summary').click();
    assert.deepEqual(await more.locator('.jh-more-list .jh-cta').evaluateAll(buttons =>
      buttons.filter(button => button.scrollWidth > button.clientWidth + 2).map(button => button.textContent)), [],
      skin + ': menú Más sin recortar destinos');
    await more.locator('summary').click();
    const at = { pointerType:'touch', pointerId:41, isPrimary:true, button:0, clientX:120, clientY:240 };
    const effect = card.locator('.janus-card-sheen');
    await card.locator('h2').dispatchEvent('pointerdown', at);
    assert.deepEqual(await effect.evaluate(el => [getComputedStyle(el).animationName, getComputedStyle(el).pointerEvents]),
      ['janus-card-light-down','none']);
    await card.dispatchEvent('pointermove', { ...at, clientY:265 });
    assert.equal(await effect.count(), 0, 'deslizar cancela el destello sin cambiar página');
    await page.emulateMedia({ reducedMotion:'reduce' });
    await card.dispatchEvent('pointerdown', at);
    assert.equal(await effect.evaluate(el => getComputedStyle(el).animationName), 'none');
    await card.dispatchEvent('pointercancel', at);
    await page.emulateMedia({ reducedMotion:'no-preference' });
    await card.locator('.jh-detail').click();
    await page.locator('#view > .vb-clima').waitFor();
    const inner = page.locator('#view > .vb-clima .cd').first();
    await inner.dispatchEvent('pointerdown', at);
    assert.equal(await inner.locator('.janus-card-sheen').count(), 1);
    assert.equal(await inner.evaluate(el => el.classList.contains('tilt')), false);
    await inner.dispatchEvent('pointercancel', at);
  }
  await page.goto(origin + '/dashboard/a');
  await page.locator('[data-layout="approved-option-2"]').waitFor();
  ok('iconos grandes y brillo táctil sin interferir con scroll, navegación o movimiento reducido');
  stage = 'voice picker contrast and reconnection';
  for (const skin of ['b','a']) {
    await page.goto(origin + '/dashboard/' + skin); await page.locator('[data-founder-welcome]').waitFor({state:'visible'});
    await menu.locator('summary').click();
    const picker = menu.locator('select[aria-label="Voz de Janus"]'); await picker.scrollIntoViewIfNeeded();
    const look = await picker.evaluate(el => {
      const css = getComputedStyle(el), rgb = value => value.match(/[\d.]+/g).map(Number), light = ([r,g,b]) => [r,g,b].map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126,.7152,.0722][i], 0);
      const ink = light(rgb(css.color)), paper = rgb(css.backgroundColor), back = light(paper);
      return { solid: (paper[3] ?? 1) === 1, ratio: (Math.max(ink, back) + .05) / (Math.min(ink, back) + .05), height: el.getBoundingClientRect().height, clipped: el.scrollWidth > el.clientWidth + 2 };
    });
    assert.ok(look.solid && look.ratio >= 4.5 && look.height >= 44 && !look.clipped, skin + ': selector de voz legible ' + JSON.stringify(look));
    // Ningún botón de la cabecera corta su texto, con «Aprobar» a la vista o sin él.
    for (const waiting of [true, false]) {
      const cut = await page.evaluate(show => { document.querySelector('.jh-header .janus-approvals').hidden = !show;
        return [...document.querySelectorAll('.jh-alerts > .jh-cta')].filter(b => { const r = document.createRange(); r.selectNodeContents(b); const t = r.getBoundingClientRect(), c = b.getBoundingClientRect(); return b.offsetWidth && (t.right > c.right - 2 || t.left < c.left + 2); }).map(b => b.textContent); }, waiting);
      assert.deepEqual(cut, [], `${skin}: cabecera sin cortar texto (Aprobar ${waiting ? 'visible' : 'oculto'})`);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/voz-${skin}-${waiting}.png` });
    }
    await menu.locator('summary').click();
  }
  {
    // El Core se cae justo al pulsar «Conectar» y vuelve con las sesiones borradas: Janus espera, entra solo y repite.
    const token = () => page.evaluate(() => sessionStorage.getItem('janus.founder.session'));
    const before = await token(), sent = [];
    const outage = async route => {
      sent.push(route.request().headers().authorization);
      if (sent.length > 1) return route.fulfill({ json: { ok:true, restarting:false, message:'Clave comprobada.' } });
      await page.request.post(origin + '/api/auth/logout', { headers: { authorization: 'Bearer ' + before } });
      return route.abort('connectionrefused');
    };
    await context.route('**/api/ecosystem/connections', outage);
    await page.evaluate(() => { const go = document.createElement('button'); go.dataset.janusEcosystem = 'github'; go.id = 'abre-conexion'; document.body.append(go); go.click(); });
    const link = page.locator('[data-link="github"]'); await link.locator('input[name=key]').fill('clave-de-muestra-123456');
    await link.locator('button[type=submit]').click();
    await link.locator('[data-note]').filter({ hasText:'Clave comprobada.' }).waitFor({ timeout:20000 });
    assert.equal(sent.length, 2); assert.equal(sent[0], 'Bearer ' + before); assert.equal(sent[1], 'Bearer ' + await token()); assert.notEqual(await token(), before);
    await context.unroute('**/api/ecosystem/connections', outage);
    await page.getByRole('button', { name:'Cerrar', exact:true }).click(); await page.evaluate(() => document.getElementById('abre-conexion').remove());
  }
  ok('selector de voz legible en A y B; una conexión cortada espera, entra y se repite sola');
  stage = 'Founder speaks only on demand';
  assert.equal(await page.locator('[data-act="readLastResponse"]').count(), 0, 'sin respuesta real no se ofrecen créditos de voz');
  await page.evaluate(() => {
    window.JanusGateway.ask = async () => ({text:'Respuesta de Core para validar la interfaz.', via:'core', label:'JANUS CORE'});
    window.__voiceRequests = [];
    window.JanusAssistantVoice.speak = async text => { window.__voiceRequests.push(text); return true; };
  });
  await page.locator('.jh-chat textarea[data-f="msg"]').fill('Prueba controlada de respuesta');
  await page.locator('.jh-chat [data-act="send"]').click();
  const readReply = page.getByRole('button', {name:'Escuchar respuesta',exact:true});
  await readReply.waitFor();
  assert.deepEqual(await page.evaluate(() => window.__voiceRequests), [], 'sin reproducción automática');
  await readReply.click();
  assert.deepEqual(await page.evaluate(() => window.__voiceRequests), ['Respuesta de Core para validar la interfaz.']);
  await page.reload();
  await page.locator('[data-layout="approved-option-2"]').waitFor();
  ok('Founder ofrece oír solo una respuesta de Core bajo petición, sin llamar al proveedor en la prueba');
  stage = 'Founder NEXO identity and voice';
  await openNexo(page);
  const nexoDialog = page.locator('dialog.janus-3d-dialog').last();
  await nexoDialog.getByRole('button', {name:'Melanie NEXO',exact:true}).click();
  assert.equal(await page.evaluate(() => window.JanusAssistantVoice.selected()), 'melanie');
  await nexoDialog.getByRole('button', {name:'Janus NEXO',exact:true}).click();
  assert.equal(await page.evaluate(() => window.JanusAssistantVoice.selected()), 'melanie', 'cambiar de robot no cambia la voz oficial');
  await page.keyboard.press('Escape');
  await nexoDialog.waitFor({state:'detached'});
  ok('cambiar de NEXO conserva la voz oficial de Melanie');
  stage = 'authenticated home data';
  const summary=await page.evaluate(async()=>{
    const allowed=await fetch('/api/founder/home-summary',{cache:'no-store',headers:{authorization:'Bearer '+sessionStorage.getItem('janus.founder.session')}});
    const denied=await fetch('/api/founder/home-summary',{cache:'no-store'});
    return {denied:denied.status,allowed:allowed.status,body:await allowed.json()};
  });
  assert.ok([401,403].includes(summary.denied));
  assert.equal(summary.allowed,200, 'Core: '+(summary.body.error || summary.allowed));
  assert.equal(summary.body.ok,true);
  assert.equal(summary.body.revenue.minor,null,'no fabricated revenue in empty SQLite');
  assert.equal(summary.body.agenda.source,'janus-work-agenda');
  await page.locator('[data-home-card="dia"] .jh-card-body').getByText('Sin citas pendientes en JANUS',{exact:true}).waitFor();
  await page.locator('[data-home-card="ingresos"] .jh-card-body').getByText('Sin datos verificados',{exact:true}).waitFor();
  await page.locator('[data-home-card="dia"] .jh-detail').click();
  await page.locator('[data-founder-live="dia"]').getByText('Sin citas pendientes en JANUS',{exact:true}).waitFor();
  await page.locator('.vh [data-go=""]').click();
  await page.locator('[data-layout="approved-option-2"]').waitFor();
  ok('portada consulta fuentes privadas reales y no inventa ventas');
  stage='verified Founder medallion and tablet detail navigation';
  const medal = page.locator('[data-founder-robot][data-core-ready="true"]');
  await medal.waitFor();
  assert.equal(await medal.evaluate(el => getComputedStyle(el, '::after').animationName), 'jm-orbit');
  assert.equal(await medal.locator('img').evaluate(el => getComputedStyle(el).animationName), 'jm-spin');
  const reading = {chatbots:'.hbr .hl',prioridades:'.ml2 .who',familia:'.cl2',janus:'.li2'};
  for (const skin of ['a','b']) for (const id of Object.keys(reading)) {
    await page.goto(origin + '/dashboard/' + skin + '#' + id);
    const header = page.locator('#view > .vh');
    await header.waitFor();
    const measured = await page.waitForFunction(() => {
      const el = document.querySelector('#view > .vh');
      if (!el?.parentElement) return null;
      const box = el.getBoundingClientRect();
      return box.height > 0 ? { top: box.top, bottom: box.bottom, height: innerHeight, viewTop: el.parentElement.getBoundingClientRect().top } : null;
    });
    const bounds = await measured.jsonValue();
    assert.ok(bounds.top >= 0 && bounds.bottom <= bounds.height, id + ': cabecera visible dentro del viewport ' + JSON.stringify(bounds));
    // Los datos reales pueden redibujar la cabecera mientras se mide: se espera a la medida de un elemento presente.
    await page.waitForFunction(() => {
      const el = document.querySelector('#view > .vh .tb2 em'), style = el && getComputedStyle(el);
      return style && parseFloat(style.fontSize) >= 15 && Number(style.fontWeight) >= 700;
    }, null, { timeout: 5000 }).catch(() => assert.fail(id + ': pestañas con cuerpo y grosor legibles'));
    const card = page.locator('#view > .vb .cd').first();
    // Sin cajas con desplazamiento propio (orden del titular): la tarjeta muestra todo su contenido y se abre en grande al tocarla.
    assert.deepEqual(await card.evaluate(el => [el.scrollHeight <= el.clientHeight + 2, el.scrollWidth <= el.clientWidth + 2, !!el.querySelector('.amp-b')]), [true, true, true], skin + '/' + id + ': tarjeta completa y ampliable');
    const heading = card.locator('.lb').first();
    const paragraph = page.locator('#view > .vb ' + reading[id]).first();
    for (const [locator, size, weight] of [[heading,22,700],[paragraph,18,600]]) {
      const actual = await locator.evaluate(el => {
        const font = getComputedStyle(el);
        return [parseFloat(font.fontSize), Number(font.fontWeight), font.fontFamily];
      });
      assert.ok(actual[0] >= size && actual[1] >= weight && /system-ui/.test(actual[2]),
        skin + '/' + id + ': letra interior no cumple ' + JSON.stringify(actual));
    }
    await card.dispatchEvent('pointerdown', {pointerType:'touch'});
    assert.equal(await card.evaluate(el => el.classList.contains('tilt')), false);
    await header.locator('[data-go=""]').click();
    await page.locator('[data-layout="approved-option-2"]').waitFor();
  }
  ok('pestañas interiores: cabecera, tamaño, tarjeta completa y ampliable y gesto táctil sin inclinación');
  for (const skin of ['a','b']) for (const id of ['casa','ingresos','alcance','contenido']) {
    await page.goto(origin + '/dashboard/' + skin + '#' + id);
    const panel = page.locator('#view > .vb-' + id);
    await panel.waitFor();
    const clipped = await panel.evaluate(el => [...el.querySelectorAll(':scope > .cd, .kp2 .kpi, .kp2 .kpi .k')]
      .filter(card => card.clientHeight && (card.scrollHeight > card.clientHeight + 2 || card.scrollWidth > card.clientWidth + 2))
      .map(card => [card.className, card.scrollHeight, card.clientHeight, card.scrollWidth, card.clientWidth]));
    assert.deepEqual(clipped, [], skin + '/' + id + ': contenido cortado');
    if (id === 'contenido') {
      const wrapping = await panel.locator(':scope > .cd > .pb > .seg').evaluate(seg => {
        const card = seg.closest('.cd');
        const options = [...seg.querySelectorAll('.sg')];
        // Reproduce el peor caso en el mismo selector: otra fuente o mayor escala de texto.
        options.forEach(option => { option.style.fontSize = '21px'; option.style.letterSpacing = '1px'; });
        try {
          const rows = new Set(options.map(option => option.offsetTop)).size;
          return { rows, group: seg.scrollWidth - seg.clientWidth, card: card.scrollWidth - card.clientWidth };
        } finally {
          options.forEach(option => { option.style.removeProperty('font-size'); option.style.removeProperty('letter-spacing'); });
        }
      });
      assert.ok(wrapping.rows >= 2 && wrapping.group <= 2 && wrapping.card <= 2,
        skin + ': Reels debe envolver sus filtros sin recorte aun con texto ampliado ' + JSON.stringify(wrapping));
    }
    if (id === 'ingresos') assert.ok(await panel.locator('.stk2c').evaluateAll(bars =>
      bars.some(bar => bar.clientHeight >= 16)), skin + ': barras semanales dibujadas');
    if (id === 'alcance') assert.ok(await panel.locator('.plot > svg').first().evaluate(svg =>
      svg.getBoundingClientRect().height >= 140), skin + ': gráfico de alcance con altura legible');
    await page.locator('#view > .vh [data-go=""]').click();
    await page.locator('[data-layout="approved-option-2"]').waitFor();
  }
  ok('Casa, Ingresos, Alcance y Contenido: tarjetas sin recorte en las dos apariencias Founder');
  stage='integration readiness with isolated credentials';
  const readiness=await page.evaluate(async()=>{
    const path='/api/founder/integration-readiness';
    const denied=await fetch(path,{method:'POST',cache:'no-store'});
    const allowed=await fetch(path,{method:'POST',cache:'no-store',headers:{authorization:'Bearer '+sessionStorage.getItem('janus.founder.session')}});
    return {denied:denied.status,allowed:allowed.status,body:await allowed.json()};
  });
  assert.ok([401,403].includes(readiness.denied));
  assert.equal(readiness.allowed,200);
  assert.equal(readiness.body.results.find(x=>x.service==='gmail').state,'needs_auth');
  assert.equal(readiness.body.results.find(x=>x.service==='calendar').state,'needs_auth');
  assert.ok(!readiness.body.results.some(x=>x.state==='verified'));
  ok('integraciones: sin credenciales no se simula conexión ni se permite acceso anónimo');
  stage = 'integration readiness without credentials';
  const integration=await page.evaluate(async()=>{
    const allowed=await fetch('/api/founder/integration-readiness',{method:'POST',cache:'no-store',headers:{authorization:'Bearer '+sessionStorage.getItem('janus.founder.session')}});
    const denied=await fetch('/api/founder/integration-readiness',{method:'POST',cache:'no-store'});
    return {denied:denied.status,allowed:allowed.status,body:await allowed.json()};
  });
  assert.ok([401,403].includes(integration.denied));
  assert.equal(integration.allowed,200);
  assert.equal(integration.body.ok,true);
  assert.equal(integration.body.results.find(item=>item.service==='gmail').state,'needs_auth');
  assert.equal(integration.body.results.find(item=>item.service==='calendar').state,'needs_auth');
  ok('verificador real protege acceso y no presenta cuentas de prueba como conectadas');
  stage = 'encrypted case persistence';
  const caseId = await page.evaluate(async () => {
    const response = await fetch('/api/cases', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + sessionStorage.getItem('janus.founder.session') }, body: JSON.stringify({ id: 'tablet-smoke-case', title: 'Tablet smoke fixture', category: 'Personal / Privado', context: 'PRIVATE_TABLET_FIXTURE_1126', status: 'waiting_reply' }) });
    const body = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(body));
    return body.case?.id || body.id;
  });
  assert.ok(caseId, 'case id');
  await stop();
  assert.ok(!readFileSync(join(dir, 'data/janus.db')).includes(Buffer.from('PRIVATE_TABLET_FIXTURE_1126')), 'no private case text stored in plaintext');
  await start();
  await page.goto(origin + '/?returnTo=%2Fdashboard%2Fb#approvals');
  await page.waitForFunction(() => !sessionStorage.getItem('janus.founder.session'));
  await page.locator('#founderSignInButton').click();
  await page.waitForURL(origin + '/dashboard/b');
  await page.locator('[data-layout="approved-option-2"]').waitFor();
  await verifyTeamCta(page, 'Platino');
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'founder-b-tablet.png') });
  const stored = await page.evaluate(async id => {
    const response = await fetch('/api/cases', { headers: { authorization: 'Bearer ' + sessionStorage.getItem('janus.founder.session') } });
    const body = await response.json();
    return { status: response.status, sessionPresent: Boolean(sessionStorage.getItem('janus.founder.session')), error: body.error, text: JSON.stringify(body.cases?.find(item => item.id === id)) };
  }, caseId);
  assert.equal(stored.status, 200, 'sesión presente: ' + stored.sessionPresent + ', Core: ' + (stored.error || stored.status)); assert.match(stored.text, /PRIVATE_TABLET_FIXTURE_1126/);
  ok('caso cifrado conservado en SQLite después de parada y reinicio');
  stage = 'parent controls and child pairing';
  await page.goto(origin + '/');
  await page.locator('#founderSignOutButton').click();
  await page.locator('#kendraOpenPanel').click();
  await page.reload(); // el alta inicial de la llave puede exigir reiniciar el Core
  await page.locator('#founderSignInButton').click();
  await page.getByRole('button', { name: 'Emparejar un dispositivo nuevo' }).click();
  await page.waitForFunction(() => document.querySelector('.kp-code')?.textContent.startsWith('Código: '));
  const code = (await page.locator('.kp-code').textContent()).split(' ')[1];
  const kidContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await kidContext.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
  const kid = await kidContext.newPage();
  kid.on('pageerror', error => browserErrors.push(error.message));
  await kid.goto(origin + '/kendra');
  await kid.getByRole('button', { name: 'Nederlands' }).click();
  await kid.getByLabel("Papa's code").fill('INVALID');
  await kid.getByRole('button', { name: 'Activeren' }).click();
  await kid.getByRole('alert').getByText(/Deze code is ongeldig/).waitFor();
  await kid.getByLabel("Papa's code").fill(code);
  await kid.getByRole('button', { name: 'Español' }).click();
  assert.equal(await kid.getByLabel('Código de papá').inputValue(), code);
  await kid.getByRole('alert').getByText(/Ese código no sirve/).waitFor();
  ok('alta infantil ES/NL, error de código real y cambio de idioma conservando la entrada');
  await kid.getByRole('button', { name: 'Activar' }).click();
  await kid.locator('.kid-home-grid').waitFor();
  assert.equal(await kid.evaluate(() => sessionStorage.getItem('janus.founder.session')), null);
  await kid.reload();
  await kid.locator('.kid-home-grid').waitFor();
  assert.equal(await kid.getByRole('button', { name:'Pídele que camine', exact:true }).count(), 0,
    'Kendra no ve un control de marcha sin un personaje aprobado y capaz de caminar');
  const denial = await kid.evaluate(async () => (await fetch('/api/parent/kid/overview?kidId=kendra', {
    headers: { authorization: 'Bearer ' + localStorage.getItem('kendra.device.v1') }
  })).status);
  assert.ok([401, 403].includes(denial));
  const secondRowVisible = await kid.evaluate(() => {
    const nextRow = document.querySelector('.kid-media h3').getBoundingClientRect();
    return nextRow.bottom <= document.querySelector('nav.tabs').getBoundingClientRect().top;
  });
  assert.ok(secondRowVisible, 'La fila de vídeos y recordatorios debe empezar a la vista a 1280×800');
  if (process.env.SHOTS) {
    mkdirSync(process.env.SHOTS, { recursive: true });
    await kid.screenshot({ path: join(process.env.SHOTS, 'kendra-inicio-tablet.png') });
  }
  await kid.evaluate(() => window.JanusGLTF.MeshoptDecoder.ready);
  stage = 'child scene selection and persistence';
  await kid.getByRole('button', {name:'Nederlands'}).click();
  await kid.getByRole('navigation', {name:'Onderdelen'}).waitFor();
  await kid.getByRole('button', {name:'Mijn scherm',exact:true}).click();
  const sceneDialog = kid.getByRole('dialog', {name:'Mijn scherm'});
  await sceneDialog.getByRole('button', {name:'Podium',exact:true}).click();
  await sceneDialog.getByRole('checkbox').check();
  await sceneDialog.getByRole('button', {name:'Opslaan',exact:true}).click();
  await kid.locator('main[data-scene="c"]').waitFor();
  await kid.reload();
  await kid.locator('main[data-scene="c"]').waitFor();
  await kid.getByRole('navigation', {name:'Onderdelen'}).getByRole('button',{name:'Mijn dag',exact:true}).click();
  await kid.locator('main[data-scene="b"]').waitFor();
  await kid.getByRole('navigation', {name:'Onderdelen'}).getByRole('button',{name:'Start',exact:true}).click();
  await kid.locator('main[data-scene="c"]').waitFor();
  await kid.getByRole('button',{name:'Mijn scherm',exact:true}).click();
  await sceneDialog.getByRole('button',{name:'Wandeling',exact:true}).click();
  await sceneDialog.getByRole('button',{name:'Annuleren',exact:true}).click();
  await kid.locator('main[data-scene="c"]').waitFor();
  await kid.getByRole('button',{name:'Español'}).click();
  await kid.getByRole('navigation',{name:'Secciones'}).waitFor();
  ok('escenas infantiles ES/NL: guardar, recargar, actividad automática, volver y cancelar');
  const setPracticeWindow = async (allowedFrom, allowedUntil) => {
    const status = await page.evaluate(async limits => (await fetch('/api/parent/kid/settings', {
      method: 'PUT', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + sessionStorage.getItem('janus.founder.session') },
      body: JSON.stringify({ kidId: 'kendra', timeZone: 'UTC', limits }),
    })).status, { allowedFrom, allowedUntil });
    assert.equal(status, 200);
  };
  await page.getByLabel('Objetivo de práctica').selectOption('mat-amigos');
  await page.getByRole('button', {name:'Guardar objetivo'}).click();
  await page.getByText('Objetivo en curso · Completa el diez').waitFor();
  await setPracticeWindow('00:00', '00:00');
  await kid.getByRole('navigation').getByRole('button', { name: 'School', exact: true }).click();
  await kid.getByText(/Ahora toca descansar/).first().waitFor();
  assert.equal(await kid.locator('.kid-school-subject').count(), 0);
  const hour = new Date().getUTCHours();
  const hourAt = delta => String((hour + delta + 24) % 24).padStart(2, '0') + ':00';
  await setPracticeWindow(hourAt(-2), hourAt(2));
  await kid.getByRole('button', { name: 'Reintentar', exact: true }).click();
  const goalSection = kid.locator('section').filter({has: kid.getByRole('heading', {name:'Mi objetivo', exact:true})});
  await goalSection.getByRole('button', {name:'Completa el diez', exact:true}).first().click();
  const finishExercise = async () => {
    await kid.getByRole('button', {name:'Siguiente', exact:true}).click();
    await kid.getByRole('button', {name:'Terminar', exact:true}).click();
  };
  await finishExercise();
  await kid.getByRole('button', {name:'2', exact:true}).click();
  await kid.getByText(/Buen intento/).waitFor();
  await kid.getByRole('button', {name:'Elegir otro ejercicio'}).click();
  const review = kid.getByRole('heading', {name:'Para volver a practicar', exact:true});
  await review.locator('..').getByRole('button', {name:'Completa el diez'}).click();
  await finishExercise();
  await kid.getByRole('button', {name:'3', exact:true}).click();
  await kid.getByText(/7 \+ 3 = 10/).waitFor();
  await kid.getByRole('button', {name:'Elegir otro ejercicio'}).click();
  await kid.getByRole('heading', {name:'Objetivo completado'}).waitFor();
  assert.equal(await review.count(), 0);
  await kid.getByRole('button', {name:'Nederlands'}).click();
  await kid.getByRole('heading', {name:'Oefendoel behaald'}).waitFor();
  await kid.getByRole('button', {name:'Español'}).click();
  await page.locator('#kendraPanel').getByRole('button', {name:'Actualizar',exact:true}).click();
  await page.getByText('Objetivo completado · Completa el diez').waitFor();
  ok('objetivo parental, repaso tras error y confirmación bilingüe del acierto en ambas sesiones');
  await kid.getByRole('navigation').getByRole('button', { name: 'Baile', exact: true }).click();
  await kid.getByRole('heading', { name: 'Baile', exact: true }).waitFor();
  stage = 'private four-GLB browser acceptance';
  if (await verifyApprovedGlbs({ page, kid, origin })) ok('cuatro GLB privados en sus dashboards reales, sin proveedores de pago');
  await kidContext.close();
  await page.locator('#founderSignOutButton').click();
  await page.locator('#kendraPanel').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#kendraPanel').textContent(), '');
  ok('código del tutor, dispositivo infantil independiente, reentrada, School y Baile; controles privados cerrados al salir');

  stage = 'dashboard navigation';
  for (const route of ['/dashboard/a', '/dashboard/b', '/kendra']) {
    const response = await page.goto(origin + route, { waitUntil: 'domcontentloaded' });
    assert.equal(response.status(), 200);
    assert.ok(await page.locator('link[rel=manifest]').count());
    if (route.startsWith('/dashboard')) {
      await page.locator('[data-layout="approved-option-2"]').waitFor();
    }
  }
  ok('dashboards A/B y Kendra servidas por el Core con sus manifests');
  stage = 'service worker installation';
  await page.waitForFunction(async () => Boolean((await navigator.serviceWorker.getRegistration('/'))?.active));
  await page.waitForFunction(async () => Boolean(await caches.match('/dashboard/a')) && Boolean(await caches.match('/dashboard/b')));
  const privateCached = await page.evaluate(async () => {
    for (const name of await caches.keys()) for (const request of await (await caches.open(name)).keys()) {
      if (new URL(request.url).pathname.startsWith('/api/')) return true;
    }
    return false;
  });
  assert.equal(privateCached, false);
  stage = 'offline navigation';
  await context.setOffline(true);
  for (const route of ['/dashboard/a', '/dashboard/b', '/kendra']) {
    const response = await page.goto(origin + route, { waitUntil: 'domcontentloaded' });
    assert.equal(response.status(), 200); assert.ok(await page.locator('#app').count());
  }
  ok('apertura sin conexión de las tres pantallas; ninguna API privada en caché');
  await context.setOffline(false);
  await context.close();
  console.log(`Tablet browser smoke: ${checks.length} bloques PASS (Chromium; Android físico pendiente).`);
} catch (error) {
  console.error('Tablet browser diagnostic:', JSON.stringify({ stage, browserErrors: browserErrors.slice(-12), runtime: log.slice(-1200) }));
  throw error;
} finally {
  await browser?.close(); await stop(); rmSync(dir, { recursive: true, force: true });
}
