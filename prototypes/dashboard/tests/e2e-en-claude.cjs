'use strict';
/* La página de claude.ai con conectores y Claude simulados: los datos entran, nada inventado, nada se hace sin permiso.
 * Uso: node build.cjs --claude && node tests/e2e-en-claude.cjs   ·  SOLO=telefono  ·  SHOTS=carpeta */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'), fs = require('fs'), path = require('path');
const HTML = fs.readFileSync(path.join(__dirname, '../dist/Janus-en-Claude.html'), 'utf8');
const TAM = { telefono: [390, 760], 'telefono-tumbado': [844, 390], tablet: [1280, 800], computador: [1440, 900] };
let bad = 0; const ok = (c, m, d) => { if (!c) bad++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (!c && d ? ' → ' + d : '')); };
/** Corre dentro de la página: imita window.claude con datos de muestra. */
const falso = (modo) => {
  const iso = (h, m = 0, d = 0) => { const x = new Date(Date.now() + d * 864e5); return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam', dateStyle: 'short' }).format(x) + 'T' + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':00+01:00'; };
  const hilo = (id, name, subject, snippet, extra) => ({ id, messageCount: 1, viewUrl: 'https://mail.google.com/mail/#all/' + id, messages: [{ id: 'm' + id, threadId: id, date: new Date(Date.now() - 36e5).toISOString(), sender: name + ' <' + id + '@cliente.example>', addressDisplayNames: [{ displayName: name, emailAddress: id + '@cliente.example' }], toRecipients: ['yo@example.com'], labelIds: ['INBOX', 'UNREAD'], subject, snippet, ...extra }] });
  const log = window.LLAMADAS = [], err = (code) => Object.assign(new Error(code), { code, retryable: false });
  const mcp = { callTool: async (server, tool, input) => {
    log.push([server, tool, input]); if (modo === 'sin-permiso') throw err('not_granted');
    let p = {};
    if (tool === 'search_threads') p = /github/.test(input.query) && /^from/.test(input.query) ? { threads: [hilo('g1', 'GitHub', '[muestra/janus-core] Run failed: test - main (abc)', ''), hilo('g2', 'GitHub', '[muestra/mobility-platform] PR merged', '')] } : /promotions newer/.test(input.query) ? { threads: [hilo('p1', 'Tienda de muestra', '20% korting en zapatillas', 'solo hoy')] } : { threads: [hilo('c1', 'Clienta de muestra', 'Presupuesto <img src=x onerror=window.MALO=1>', 'Necesito respuesta hoy &amp; ma&ntilde;ana'), hilo('c2', 'Boletín de muestra', 'Novedades de la semana', 'Lee más')] };
    if (tool === 'get_thread') p = { id: input.threadId, messages: [{ ...hilo(input.threadId, 'Clienta de muestra', 'Presupuesto', '').messages[0], plaintextBody: 'Hola <script>window.MALO=1</script>, ¿puedes enviarme el presupuesto?' }] };
    if (tool === 'list_calendars') p = { calendars: [{ id: 'uno', summary: 'Principal', primary: true }, { id: 'fam', summary: 'Familia' }] };
    if (tool === 'list_events') p = input.calendarId === 'fam' ? { events: [{ id: 'f1', summary: 'Plan familiar de muestra', start: { date: iso(0, 0, 2).slice(0, 10) }, end: { date: iso(0, 0, 3).slice(0, 10) } }] } : { events: [{ id: 'e1', summary: 'Reunión de muestra', start: { dateTime: iso(23, 50) }, end: { dateTime: iso(23, 59) }, htmlLink: 'https://www.google.com/calendar/event?eid=1' }, { id: 'e2', summary: 'Cita de mañana', start: { dateTime: iso(10, 0, 1) }, end: { dateTime: iso(11, 0, 1) } }] };
    return { payload: p };
  } };
  const clima = () => ({ temp: 7, sensacion: 4, estado: 'nublado', viento: 28, rachas: 44, lluvia: 60, min: 4, max: 9, dias: [1, 2, 3].map((d) => ({ fecha: iso(0, 0, d).slice(0, 10), min: 3, max: 8, lluvia: null, rachas: 20, estado: 'lluvia' })), fuente: { nombre: 'Fuente de muestra', url: 'https://tiempo.example/hoy' } });
  const sample = async (input, o = {}) => {
    const all = typeof input === 'string' ? input : input.map((m) => m.content).join('\n'), last = typeof input === 'string' ? input : input.at(-1).content; log.push(['claude', o.webSearch ? 'web' : 'charla', all]); if (modo === 'sin-permiso') throw err('not_granted');
    if (o.webSearch) { const sources = [{ url: 'https://tiempo.example/hoy', title: 'Fuente de muestra' }, { url: 'javascript:alert(1)', title: 'mala' }]; if (/pronóstico/.test(all)) return { text: '```json\n' + JSON.stringify(clima()) + '\n```', sources }; if (/ofertas vigentes/.test(all)) return { text: JSON.stringify([{ titulo: 'Zapatilla de muestra', tienda: 'Tienda', precio: 59.95, antes: 89.95, hasta: null, url: 'https://tienda.example/1' }, { titulo: 'Sin enlace', tienda: 'X', precio: 10, url: 'javascript:1' }]), sources }; return { text: 'Dato de Internet.', sources }; }
    const T = Object.fromEntries((o.tools || []).map((t) => [t.name, t.execute])); let text = 'Respuesta de muestra.';
    if (/apunta/.test(last)) { await T.tareas({ accion: 'apuntar', texto: 'Llamar al taller' }); text = 'Apuntado.'; }
    if (/cita con/.test(last)) { await T.proponer_cita({ titulo: 'Dentista', inicio: '2027-01-08T10:00:00', fin: '2027-01-08T10:30:00' }); text = 'Te dejo la cita para que la apruebes.'; }
    if (/internet/.test(last)) { await T.buscar_en_internet({ pregunta: 'algo' }); text = 'Esto dice la fuente.'; }
    o.onText && o.onText({ text: text.slice(0, 8), delta: '' }); await new Promise((r) => setTimeout(r, 150)); return { text };
  };
  sample.json = async (input) => { log.push(['claude', 'json', input]); if (modo === 'sin-permiso') throw err('not_granted'); return /ordena el correo/.test(input) ? [{ id: 'c1', importante: true, motivo: 'Pide respuesta hoy' }, { id: 'c2', importante: false }] : { resumen: 'Responde a la clienta y asegura la carpa.', hacer: [{ que: 'Contestar el presupuesto', ruta: 'correo' }, { que: 'Recoger la carpa', ruta: 'clima' }] }; };
  sample.limits = async () => ({ webSearch: true });
  window.claude = { use: async (n) => ({ mcp, sample }[n] || null) };
};
for (const x of ['Propuesta Potensic', 'Barbería en Huissen', 'Llamada cliente', 'Producir Reel', 'Bloque de estudio']) ok(!HTML.includes(x), 'el archivo no lleva datos de ejemplo: ' + x);
(async () => {
  const br = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--no-sandbox'] }), shots = process.env.SHOTS; if (shots) fs.mkdirSync(shots, { recursive: true });
  const abre = async (w, h, modo, city) => {
    const p = await br.newPage({ viewport: { width: w, height: h }, hasTouch: w < 1400, isMobile: w < 900, deviceScaleFactor: shots ? 2 : 1 }); p.setDefaultTimeout(20000); p.errs = []; p.fuera = [];
    p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 200))); await p.addInitScript(falso, modo); if (city) await p.addInitScript((c) => { if (!localStorage.getItem('janus.ec.place')) localStorage.setItem('janus.ec.place', JSON.stringify(c)); }, city);
    await p.route('**/*', (r) => { const u = r.request().url(); if (u === 'https://pagina.example/') return r.fulfill({ contentType: 'text/html', body: HTML }); if (!/^(data|blob):|^https:\/\/pagina\.example\/health$/.test(u)) p.fuera.push(u); return /^(data|blob):/.test(u) ? r.continue() : r.abort(); });
    await p.goto('https://pagina.example/'); return p;
  };
  for (const [name, [w, h]] of Object.entries(TAM)) {
    if (process.env.SOLO && process.env.SOLO !== name) continue; console.log('\n[' + name + ']');
    const p = await abre(w, h, 'bien', 'Ciudad de muestra'), txt = (s) => p.locator(s).first().innerText(), foto = (n) => (shots ? p.screenshot({ path: path.join(shots, name + '-' + n + '.png') }) : null), ir = async (v) => { await p.evaluate((x) => { location.hash = '#' + x; }, v); await p.waitForTimeout(350); };
    await p.waitForFunction(() => /Responde a la clienta/.test(document.querySelector('[data-home-card="resumen"]')?.textContent || ''));
    const cards = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-home-card]')].map((c) => [c.dataset.homeCard, c.innerText.replace(/\s+/g, ' ')])));
    ok(/Clienta de muestra/.test(cards.prioridades) && /carpa: 44/.test(cards.prioridades) && !/Bolet/.test(cards.prioridades), 'Prioridades: el correo que pide algo y el viento, sin el boletín', cards.prioridades);
    ok(/Reunión de muestra/.test(cards.dia) && /Cita de mañana/.test(cards.dia), 'Mi día: sus citas', cards.dia); ok(/7°/.test(cards.clima) && /44 km\/h/.test(cards.clima), 'Clima: el leído, con rachas', cards.clima);
    ok(/Janus|RutaGo/.test(cards.estado) && /fallo/.test(cards.estado), 'En qué estamos: movimiento de los proyectos', cards.estado); ok(/korting/.test(cards.ofertas), 'Ofertas: las del correo', cards.ofertas);
    ok(/Hola, Jean/.test(await p.evaluate(() => document.querySelector('[data-founder-welcome]').textContent)) && /Conectado/.test(await p.evaluate(() => document.querySelector('.jh-state').textContent)), 'saluda y dice a qué está conectado');
    ok(await p.evaluate(() => [...document.querySelectorAll('.jh-who .jh-voz')].filter((b) => b.offsetParent).length) === 2, 'las dos voces, a la vista'); await foto('portada'); if (w < 900) { await p.evaluate(() => document.querySelector('.jh-cards').scrollIntoView()); await p.waitForTimeout(250); await foto('tarjetas'); }
    const cortes = await p.evaluate(() => [...document.querySelectorAll('.jh-cards .jh-card')].filter((c) => { const b = c.querySelector('.jh-card-body'); return b.clientHeight < 40 || b.scrollHeight > b.clientHeight + 3 || b.scrollWidth > b.clientWidth + 2; }).map((c) => c.dataset.homeCard)); ok(!cortes.length, 'ninguna tarjeta de la portada corta lo que dice', cortes.join());
    const rutas = await p.evaluate(() => [...new Set([...document.querySelectorAll('.jh-more-list [data-go],.jh-nav [data-go]')].map((b) => b.dataset.go.split('/')[0]))]), raros = [];
    for (const v of ['resumen', 'estado', 'correo', ...rutas]) {
      await ir(v); const r = await p.evaluate(() => { const b = document.querySelector('#view .vb') || document.querySelector('#view'); const h = document.querySelector('#view .vh h1.vt'), g = h && h.querySelector('svg'); return { cut: !!g && g.getBoundingClientRect().right > h.getBoundingClientRect().right + 2, t: (b.innerText || '').replace(/\s+/g, ' '), side: b.scrollWidth > b.clientWidth + 2 || document.documentElement.scrollWidth > innerWidth + 1, dead: [...document.querySelectorAll('#view [data-janus-ecosystem],#view [data-janus-agenda],#view a[href^="/"]')].some((e) => e.offsetParent) }; });
      if (r.side || r.dead || r.cut || r.t.length < 20 || /EJEMPLO|de ejemplo|simulad|Identificarme|vista previa/i.test(r.t)) raros.push(v + (r.cut ? ' (título cortado)' : r.side ? ' (se va de lado)' : r.dead ? ' (botón muerto)' : ' «' + (/.{0,30}(EJEMPLO|de ejemplo|simulad|Identificarme|vista previa).{0,30}/i.exec(r.t) || [r.t])[0].slice(0, 80) + '»')); if (['resumen', 'estado', 'correo', 'dia', 'prioridades', 'clima', 'ofertas', 'casa'].includes(v)) await foto(v);
    }
    ok(!raros.length, 'todas las pestañas: reales u honestas, sin botones muertos ni desplazamiento lateral', raros.join(' · '));
    await ir('correo'); await p.locator('#view [data-act="mailOpen"]').first().click(); await p.waitForFunction(() => /puedes enviarme/.test(document.querySelector('.ml-body')?.textContent || '')); ok(!(await p.evaluate(() => window.MALO)), 'abre un correo como texto, sin ejecutar nada');
    await ir('ofertas'); await p.fill('[data-rf="ofertas.name"]', 'Zapatillas'); await p.locator('[data-act="ofAdd"]').first().click(); await p.locator('[data-act="ofLook"]').first().click(); await p.waitForFunction(() => /59,95/.test(document.querySelector('#view').textContent)); ok(!/Sin enlace/.test(await txt('#view .vb')), 'busca ofertas y descarta la que no trae enlace');
    await ir('trabajo'); const di = async (t, espera) => { await p.locator('[data-f="msg"]:visible').first().fill(t); await p.locator('[data-act="send"]:visible').first().click(); await p.waitForFunction((e) => new RegExp(e).test([...document.querySelectorAll('#thr .msg.ja')].map((x) => x.textContent).join('|')), espera); };
    await di('apunta llamar al taller', 'Apuntado'); await ir('resumen'); ok(/Llamar al taller/.test(await txt('#view .vb')), 'apunta una tarea y sale en Resumen');
    await ir('trabajo'); await di('busca en internet algo', 'Esto dice la fuente'); ok(await p.evaluate(() => { const a = [...document.querySelectorAll('#thr .msg.ja a')]; return a.length === 1 && a[0].href.startsWith('https://tiempo.example'); }), 'contesta con sus fuentes, solo https');
    await di('pon una cita con el dentista', 'para que la apruebes'); const crear = () => p.evaluate(() => window.LLAMADAS.filter((c) => c[1] === 'create_event')); ok(!(await crear()).length, 'la cita no se crea sin su permiso'); ok(await p.evaluate(() => getComputedStyle([...document.querySelectorAll('#thr .msg.ja .bub')].at(-2)).whiteSpace) === 'pre-wrap', 'las propuestas respetan sus líneas', await p.evaluate(() => { const b = [...document.querySelectorAll('#thr .msg.ja .bub')].at(-2); return getComputedStyle(b).whiteSpace + JSON.stringify(b.textContent); })); await foto('sala');
    await p.locator('[data-act="apprOk"]').last().click(); await p.waitForFunction(() => /Apuntado en tu Google Calendar/.test(document.querySelector('#thr').textContent)); const c = await crear(); ok(c.length === 1 && c[0][2].startTime === '2027-01-08T10:00:00' && c[0][2].overrideReminders.map((x) => x.minutes).join() === '1440,120', 'al aprobar se crea una vez, con aviso un día y 2 horas antes', JSON.stringify(c));
    const web = await p.evaluate(() => window.LLAMADAS.filter((x) => x[1] === 'web').map((x) => x[2]).join(' ')); ok(!/cliente\.example|Clienta|Reunión/.test(web), 'nada privado en las búsquedas de Internet');
    ok(!p.fuera.length, 'la página no llama a ningún otro sitio', p.fuera.slice(0, 3).join()); ok(!p.errs.length, 'sin errores', p.errs.join(' | ')); await p.close();
  }
  if (!process.env.SOLO || process.env.SOLO === 'telefono') {
    console.log('\n[sin permiso y sin ciudad]'); const p = await abre(390, 760, 'sin-permiso', ''); await p.waitForFunction(() => /Falta tu permiso/.test(document.querySelector('[data-home-card="dia"]')?.textContent || ''));
    ok(/ciudad/.test(await p.locator('[data-home-card="clima"]').innerText()), 'pregunta la ciudad en vez de suponerla'); ok(/Sin leer/.test(await p.evaluate(() => document.querySelector('.jh-state').textContent)), 'dice qué no ha podido leer');
    await p.locator('[data-f="msg"]:visible').first().fill('hola'); await p.locator('[data-act="send"]:visible').first().click(); await p.waitForFunction(() => /Falta tu permiso para usar Claude/.test(document.querySelector('#thr').textContent)); ok(true, 'el chat explica qué permiso falta'); ok(!p.errs.length, 'sin errores', p.errs.join(' | ')); await p.close();
  }
  await br.close(); console.log(bad ? '\n' + bad + ' fallo(s)' : '\nTODO OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error('✗', String(e).slice(0, 700)); process.exit(1); });
