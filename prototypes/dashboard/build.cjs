'use strict';
// Ensambla el dashboard A (Obsidiana) en un único HTML autónomo.
// Uso: node build.cjs [--out ruta.html]
// Datos personales: si existen local/real.js y local/names.json se usan; si no, ejemplo público.
const fs = require('fs');
const path = require('path');
const D = __dirname;
const rd = (p) => fs.readFileSync(path.join(D, p), 'utf8');
const has = (p) => fs.existsSync(path.join(D, p));
const b64 = (p) => fs.readFileSync(path.join(D, p)).toString('base64');
const px2rem = (css) => css.replace(/(-?\d*\.?\d+)px/g, (_, n) => (parseFloat(n) / 16).toFixed(4).replace(/0+$/, '').replace(/\.$/, '') + 'rem');
const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;');

const skinArg = process.argv.indexOf('--skin');
const pielDe = () => { const i = process.argv.indexOf('--asistente'); return i > 0 ? JSON.parse(fs.readFileSync(process.argv[i + 1], 'utf8')).piel : process.argv[skinArg + 1]; };
const SKIN = (skinArg > 0 || process.argv.includes('--asistente')) && pielDe() === 'b' ? 'b' : 'a';
const KENDRA = process.argv.includes('--kendra'); // juego de criaturas (src/companero.js): solo para Kendra, con su propio archivo
const CLAUDE = process.argv.includes('--claude'); // la página que Jean abre en claude.ai: mismo dashboard, con Gmail, Calendar y Claude
// Asistente personalizado de un cliente: mismas piezas, con su configuración (lego/janus-asistente). Sin --asistente, nada cambia.
const asiArg = process.argv.indexOf('--asistente'), CASA = asiArg > 0 ? require('./lego/janus-asistente/identidad.cjs') : null, ASIS = CASA ? CASA.lee(path.resolve(process.argv[asiArg + 1])) : null;
const outArg = process.argv.indexOf('--out');
const OUT = outArg > 0 ? process.argv[outArg + 1] : path.join(D, 'dist', ASIS ? 'Asistente-' + ASIS.id + '.html' : KENDRA ? 'Janus-Kendra-Companero.html' : CLAUDE ? 'Janus-en-Claude.html' : SKIN === 'b' ? 'Janus-B-Platino-interactivo.html' : 'Janus-A-Obsidiana-interactivo.html');

// Un dashboard servido por Core no puede incluir datos del Founder dentro
// de HTML estático accesible sin bearer; el generador es solo una capa visual.
const PUBLIC_SAFE = process.env.JANUS_DASH_PUBLIC_SAFE === '1' || process.argv.includes('--asistente'); // un cliente nunca recibe datos del titular
const NAMES = Object.assign({ __HIJA__: 'Hija', __CLIENTE_IBA__: 'Cliente', __CONTACTO_FIRMA__: 'Proveedor', __EDAD_HIJA__: '8', __CIUDAD__: 'Ciudad', __CLIMA_LUGAR__: 'Ámsterdam', __LAT__: '52.37', __LON__: '4.90', __CLIMA_LUGAR_CLAUDE__: '' },
  !PUBLIC_SAFE && has('local/names.json') ? JSON.parse(rd('local/names.json')) : {});
const realFile = !PUBLIC_SAFE && has('local/real.js') ? 'local/real.js' : 'src/real.example.js';

const svg = (f) => 'data:image/svg+xml;base64,' + b64('assets/' + f);
const moon = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><radialGradient id="m" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#FFF7DC"/><stop offset=".6" stop-color="#E9D9A8"/><stop offset="1" stop-color="#9C8650"/></radialGradient><mask id="k"><rect width="64" height="64" fill="#fff"/><circle cx="42" cy="22" r="20" fill="#000"/></mask></defs><circle cx="30" cy="34" r="22" fill="url(#m)" mask="url(#k)"/><circle cx="48" cy="44" r="1.6" fill="#FFF3C4"/><circle cx="52" cy="30" r="1.1" fill="#FFF3C4"/></svg>').toString('base64');
const IMG = { sun: svg('wx-sun.svg'), part: svg('wx-partly.svg'), cloud: svg('wx-cloud.svg'), rain: svg('wx-rain.svg'), moon, medal: 'data:image/png;base64,' + b64('assets/medal.png'), mic: 'data:image/webp;base64,' + b64('assets/mic-vintage.webp') };
if (KENDRA) Object.assign(IMG, { cLumi: 'data:image/jpeg;base64,' + b64('assets/creatures/lumi.jpg'), cBombo: 'data:image/jpeg;base64,' + b64('assets/creatures/bombo.jpg'), cMusgo: 'data:image/jpeg;base64,' + b64('assets/creatures/musgo.jpg'), cNimbo: 'data:image/jpeg;base64,' + b64('assets/creatures/nimbo.jpg') });

const files = ['src/skin-map.js', 'src/lib.js', 'src/icons.js', 'src/pintar.js', 'src/weather.js', 'src/data.js', realFile, 'src/dash.js', 'src/dash-b.js', 'src/phone.js', 'src/telefono.js', 'src/phonev.js', 'src/views.js', 'src/verdad.js', 'vendor/deal-radar.js', 'vendor/cited-answer.js', 'src/ofertas.js', 'src/radar.js', 'src/casos.js', 'src/solicitudes.js', 'lego/janus-oraciones/janus-oraciones.js', 'src/oraciones.js', 'src/cuentas.js', 'src/redes.js', 'src/pagos.js', 'src/correo.js', 'src/ofertas-vivo.js', 'src/planes.js', 'src/archivos.js', 'lego/janus-offline/janus-offline.js', 'src/offline.js', 'lego/janus-tareas/janus-tareas.js', 'lego/janus-volumen/janus-volumen.js', 'src/tareas.js', 'lego/janus-interpreter/janus-interpreter.js', 'vendor/companion.js', 'lego/janus-family-guide/janus-child-safety.js', 'lego/janus-family-guide/janus-child-conversation.js', 'lego/janus-avatar-catalog/janus-avatar-catalog.js', 'src/companero.js', 'src/avatar.js', 'vendor/home-scenes.js', 'src/casa.js', 'src/briefing.js', 'vendor/drone-weather.js', 'vendor/three-r160.min.js', 'vendor/gltf-kit.js', 'lego/janus-creatures-3d/janus-creatures-3d.js', 'lego/janus-face-3d/janus-face-3d.js', 'lego/janus-creature-slot/janus-creature-slot.js', 'lego/janus-model-gateway/janus-model-gateway.js', 'vendor/jsqr.js', 'lego/janus-attach/janus-attach.js', 'src/adjuntos.js', 'lego/janus-stage-3d/janus-stage-3d.js', 'src/phonea2.js', 'src/clima2.js', 'lego/janus-activity/cabeza-viva.js', 'lego/janus-activity/janus-activity.js', 'lego/janus-gold/janus-gold.js', 'src/projects.js', 'src/sala.js', 'src/escucha.js', 'src/vivo.js', 'src/depth.js', 'src/ampliar.js', 'src/distribucion.js', 'src/chat.js', 'lego/janus-proyectos/janus-proyectos.js', 'src/notas.js', 'lego/janus-pantalla/janus-pantalla.js', 'lego/janus-pantalla/paginas.js', 'lego/janus-pantalla/toque.js', 'src/app.js'];
// Las criaturas y su juego son de Kendra: nunca entran en la dashboard del Founder (orden del 26-12-2026).
const DE_KENDRA = new Set(['vendor/companion.js', 'lego/janus-family-guide/janus-child-safety.js', 'lego/janus-family-guide/janus-child-conversation.js', 'lego/janus-avatar-catalog/janus-avatar-catalog.js', 'src/companero.js', 'vendor/three-r160.min.js', 'vendor/gltf-kit.js', 'lego/janus-creatures-3d/janus-creatures-3d.js', 'lego/janus-face-3d/janus-face-3d.js', 'lego/janus-creature-slot/janus-creature-slot.js', 'lego/janus-stage-3d/janus-stage-3d.js']);
// La app de Kendra no lleva la pieza de pantallas completas ni la cabeza nueva: queda exactamente como está.
const SIN_KENDRA = new Set(['lego/janus-pantalla/janus-pantalla.js', 'lego/janus-pantalla/paginas.js', 'lego/janus-pantalla/toque.js', 'lego/janus-proyectos/janus-proyectos.js', 'lego/janus-activity/cabeza-viva.js', 'src/telefono.js']);
const usados = KENDRA ? files.filter((f) => !SIN_KENDRA.has(f)) : files.filter((f) => !DE_KENDRA.has(f));
// Pieza Lego lego/janus-en-claude: su manifiesto dice qué archivos leen los datos (van primero) y cuáles los pintan (justo antes del arranque).
if (CLAUDE) { const L = 'lego/janus-en-claude/', m = JSON.parse(rd(L + 'manifest.json')); usados.unshift(...m.datos.map((f) => L + f)); usados.splice(usados.indexOf('src/app.js'), 0, ...m.vistas.map((f) => L + f)); for (const [k, f] of Object.entries(m.arte)) IMG[k] = 'data:image/webp;base64,' + b64(f); usados.splice(usados.indexOf('src/app.js'), 0, 'lego/janus-app/janus-app.js'); IMG.app = 'data:image/png;base64,' + b64('../../apps/pwa/icons/janus-icon-192.png'); }
// El dashboard de Jean no lleva datos de ejemplo ni escondidos: en su página y en el que sirve su Janus, los moldes van vacíos.
const REALES = CLAUDE || PUBLIC_SAFE;
const vacio = (v, k) => (Array.isArray(v) ? v.map((x) => vacio(x)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([n, x]) => [n, vacio(x, n)])) : k === 'id' || k === 'go' ? v : typeof v === 'string' ? '' : typeof v === 'number' ? 0 : typeof v === 'boolean' ? false : v); // la forma, sin contenido
const sinEjemplos = () => { const { DATA, REAL } = new Function(['src/lib.js', 'src/data.js', realFile].map(rd).join('\n').replace(/__[A-Z]+__/g, '0') + '\nreturn { DATA, REAL };')(); return "'use strict';\nconst DATA = " + JSON.stringify(vacio(DATA)) + ';\nconst REAL = ' + JSON.stringify(vacio(REAL)) + ';\n'; };
const cruda = (f) => (!REALES ? rd(f) : f === 'src/data.js' ? sinEjemplos() : f === realFile ? '' : rd(f));
const pieza = (f) => (ASIS ? (f === 'src/app.js' ? CASA.ajustes(ASIS) : '') + CASA.pieza(f, cruda(f), ASIS) : cruda(f));
if (ASIS && ASIS.logo) IMG.medal = 'data:image/' + (/\.webp$/.test(ASIS.logo) ? 'webp' : 'png') + ';base64,' + fs.readFileSync(CASA.medalla(ASIS, path.dirname(path.resolve(process.argv[asiArg + 1])))).toString('base64');

const GA = 'lego/janus-gold/assets/pulido/', gw = (f) => 'data:image/webp;base64,' + b64(GA + f);
const GLY = JSON.parse(rd(GA + 'glyphs.json')).chars;
const GOLD = { wm: gw('janus.webp'), i: {}, g: {} };
for (const f of fs.readdirSync(path.join(D, GA))) if (/^i-.*\.webp$/.test(f)) GOLD.i[f.slice(2, -5)] = gw(f);
[...GLY].forEach((ch, i) => { GOLD.g[ch] = gw('g' + i + '.webp'); });
GOLD.m = JSON.parse(rd('lego/janus-gold/icon-map.json'));
GOLD.o = {}; for (const f of fs.readdirSync(path.join(D, 'lego/janus-gold/assets/obj'))) if (f.endsWith('.webp')) GOLD.o[f.slice(0, -5)] = 'data:image/webp;base64,' + b64('lego/janus-gold/assets/obj/' + f);
// Iconos en alta definición (320 px): sustituyen a su versión anterior del mismo nombre. La app de Kendra conserva los suyos.
if (!KENDRA) Object.assign(GOLD.m, JSON.parse(rd('lego/janus-gold/icon-map-hd.json')));
if (!KENDRA) for (const f of fs.readdirSync(path.join(D, 'lego/janus-gold/assets/obj-hd'))) if (f.endsWith('.webp')) GOLD.o[f.slice(0, -5)] = 'data:image/webp;base64,' + b64('lego/janus-gold/assets/obj-hd/' + f);
const MARBLE = "url(\"data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="430" height="1100"><filter id="m"><feTurbulence type="fractalNoise" baseFrequency=".004 .012" numOctaves="5" seed="7"/><feColorMatrix values="0 0 0 0 .62  0 0 0 0 .5  0 0 0 0 .34  0 0 0 -2.6 1.55"/></filter><rect width="100%" height="100%" fill="#0a0908"/><rect width="100%" height="100%" filter="url(#m)" opacity=".55"/></svg>') + "\")";
// La cabeza dorada de Janus girando 360 grados (tools/cabeza3d): un fotograma por ángulo; el otro lado es su espejo.
const GIRO = Object.fromEntries(fs.readdirSync(path.join(D, 'lego/janus-activity/assets/giro')).filter((f) => f.endsWith('.webp')).map((f) => [String(+f.slice(1, 4)), 'data:image/webp;base64,' + b64('lego/janus-activity/assets/giro/' + f)]));
let js = 'window.JANUS_GIRO=' + JSON.stringify(GIRO) + ';\nconst BUILD_SKIN=' + JSON.stringify(SKIN) + ';\nconst IMG=' + JSON.stringify(IMG) + ';\nconst GOLD=' + JSON.stringify(GOLD) + ';\n' + usados.map(pieza).join('\n');
const FONTS = [['Cinzel', 700, 'cinzel-latin-700'], ['Cinzel', 900, 'cinzel-latin-900'], ['Bodoni Moda', 500, 'bodoni-moda-latin-500'], ['Bodoni Moda', 700, 'bodoni-moda-latin-700'], ['Instrument Sans', 400, 'instrument-sans-latin-400'], ['Instrument Sans', 500, 'instrument-sans-latin-500'], ['Instrument Sans', 600, 'instrument-sans-latin-600'], ['IBM Plex Mono', 400, 'ibm-plex-mono-latin-400'], ['IBM Plex Mono', 500, 'ibm-plex-mono-latin-500'], ['IBM Plex Mono', 600, 'ibm-plex-mono-latin-600'],
  // Piel B · Platino
  ['Sora', 600, 'sora-latin-600'], ['Sora', 700, 'sora-latin-700'], ['Manrope', 400, 'manrope-latin-400'], ['Manrope', 500, 'manrope-latin-500'], ['Manrope', 600, 'manrope-latin-600'], ['Manrope', 700, 'manrope-latin-700'], ['DM Mono', 400, 'dm-mono-latin-400'], ['DM Mono', 500, 'dm-mono-latin-500']];
// Tipografías incrustadas (OFL): nítidas y idénticas en cualquier dispositivo, también sin conexión.
const fontCss = FONTS.map(([f, w, file]) => "@font-face{font-family:'" + f + "';font-style:normal;font-weight:" + w + ";font-display:block;src:url(data:font/woff2;base64," + b64('assets/fonts/' + file + '-normal.woff2') + ") format('woff2')}").join('\n');
const stageCss = rd('src/companero-stage.css').split('/* Portada Founder aprobada');
const originalStageCss = stageCss[0];
const tabletCss = stageCss.length > 1 ? '/* Portada Founder aprobada' + stageCss.slice(1).join('/* Portada Founder aprobada') : '';
let css = rd('src/base.css') + rd('src/views.css') + rd('src/depth.css') + rd('lego/janus-activity/janus-activity.css') + rd('src/sala.css') + rd('lego/janus-gold/janus-gold.css') + rd('src/premium.css') + rd('src/phone.css') + rd('src/phonev.css') + rd('src/companero.css') + originalStageCss + rd('src/phonea2.css') + rd('src/enviar.css') + rd('src/adjuntos.css') + rd('lego/janus-attach/janus-attach.css') + rd('lego/janus-interpreter/janus-interpreter.css');
// Piel B · Platino: el CSS de A se traduce de paleta (misma fuente de verdad) y se añade el diseño propio del dashboard B.
const SkinMap = require('./tools/skin-map.cjs');
const A_FILES = ['src/base.css', 'src/views.css', 'src/depth.css', 'lego/janus-activity/janus-activity.css', 'src/sala.css', 'lego/janus-gold/janus-gold.css', 'src/premium.css', 'src/phone.css', 'src/phonev.css', 'src/companero.css', 'src/phonea2.css', 'src/enviar.css', 'src/adjuntos.css'];
css += rd('src/skin.css');
// Legibilidad (orden del CEO 10-nov-2026): en la piel A los textos pequeños suben ~28 % (mín. +2 px, máx. 13 px) y se
// añade la capa de grosor, contraste y relieve. La piel B se genera aparte (cssB) y no cambia.
const legibleFonts = (src) => src.replace(/font-size:\s*(\d*\.?\d+)px/g, (m, n) => { const v = parseFloat(n); if (v >= 12) return m; const up = Math.max(v * 1.28, v + 2); return 'font-size:' + (Math.round(Math.min(up, 13) * 2) / 2) + 'px'; });
css = legibleFonts(css) + rd('src/legible.css');
const cssB = A_FILES.map((f) => SkinMap.mapCss(rd(f))).join('\n');
css = ':root{--marble:' + MARBLE + '}\n' + css + '\n' + cssB + '\n' + rd('src/dash-b.css') + '\n' + originalStageCss;
// «Teléfono» lo decide el aparato, no el alto que deja el teclado: en la tablet, al abrirse el teclado todo pasaba a teléfono, se rehacía la pantalla y la caja de escribir se perdía (Jean, 27-12-2026).
const aparato = (t) => (KENDRA ? t : t.replace(/\(max-height:\s*31\.25em\)/g, '((max-height:31.25em) and ((max-device-width:37.49em) or (max-device-height:37.49em)))').replace(/\(min-height:\s*31\.26em\)/g, '((min-height:31.26em) or ((min-device-width:37.5em) and (min-device-height:37.5em)))'));
for (const [k, v] of Object.entries(NAMES)) { js = js.split(k).join(v); css = css.split(k).join(v); }

const head = ASIS ? '' : CLAUDE ? '<meta name="claude:search" content="Janus, el dashboard de Jean: resumen del día, correos, agenda, clima, ofertas y proyectos.">' : '';
const body = '<div class="stage a" id="app"><div id="dash" style="display:contents"></div><div id="view" hidden></div></div>\n<script>\n(function(){\n' + js + '\n})();\n</script>';
let html = aparato('<!doctype html>\n<html lang="es">\n<head>\n<meta charset="utf-8">\n' +
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n' +
  '<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="mobile-web-app-capable" content="yes">\n' +
  '<meta name="color-scheme" content="dark">\n<title>' + esc(ASIS ? ASIS.asistente : SKIN === 'b' ? 'Janus · Platino' : 'Janus · Obsidiana') + '</title>\n' + head + '\n<style>\n' + fontCss + '\n' +
  'html{font-size:min(1.34vw,1.9185vh);-webkit-text-size-adjust:100%}\n' +
  'html,body{margin:0;height:100%;overflow:hidden;background:#07070a}\n*{box-sizing:border-box}\n' +
  '.stage{width:100vw;height:100vh;height:100dvh;overflow:hidden;position:relative}\n' +
  '@media (max-aspect-ratio:1/1){.stage{height:69.85vw;top:calc((100dvh - 69.85vw) / 2)}}\n' +
  px2rem(css) + '\n' + tabletCss + '\n' + rd('src/ampliar.css') + '\n' + rd('src/portada.css') + (KENDRA ? '' : '\n' + rd('src/telefono.css')) + (CLAUDE ? '\n' + rd('../../apps/pwa/language-buttons.css') + '\n' + rd('lego/janus-en-claude/janus-en-claude.css') : '') + (KENDRA ? '' : '\n' + rd('lego/janus-pantalla/janus-pantalla.css') + '\n' + rd('lego/janus-pantalla/tableta.css') + '\n' + rd('lego/janus-proyectos/janus-proyectos.css')) + (CLAUDE ? '\n' + rd('lego/janus-app/janus-app.css') : '') + '\n</style>\n</head>\n<body>\n' + body + '\n</body>\n</html>\n');
if (ASIS) { const i = html.indexOf('</style>'); html = CASA.estilo(html.slice(0, i)) + html.slice(i); }
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html);
console.log('ok', OUT, (html.length / 1024).toFixed(0) + ' KB', '· datos:', realFile, '· nombres:', PUBLIC_SAFE ? 'genéricos-seguros' : (has('local/names.json') ? 'local' : 'genéricos'));
// Variante para vista previa navegable alojada (Artifact): sin esqueleto propio.
const artArg = process.argv.indexOf('--artifact');
if (artArg > 0) {
  const art = html.replace(/^<!doctype html>\n<html lang="es">\n<head>\n<meta charset="utf-8">\n<meta name="viewport"[^\n]*\n/, '').replace('</head>\n<body>\n', '').replace('\n</body>\n</html>\n', '\n');
  fs.writeFileSync(process.argv[artArg + 1], art);
  console.log('artifact', process.argv[artArg + 1], (art.length / 1024).toFixed(0) + ' KB');
}
