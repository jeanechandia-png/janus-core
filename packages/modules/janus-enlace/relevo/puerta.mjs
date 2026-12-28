// Las dos únicas páginas propias del relevo. Sin datos: quien llegue sin ser de la casa no ve nada más.
const page = (body, script = '') => `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>JANUS</title><meta name="robots" content="noindex"><meta name="theme-color" content="#05070d"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="JANUS"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icons/janus-icon-180.png"><link rel="icon" href="/icons/janus-icon-192.png">
<style>*{box-sizing:border-box;margin:0}[hidden]{display:none!important}html{background:#05070d}body{min-height:100dvh;display:grid;place-items:center;padding:max(24px,env(safe-area-inset-top)) 22px max(24px,env(safe-area-inset-bottom));background:radial-gradient(120% 70% at 50% 0,#14233f 0,#05070d 62%);color:#f4f7ff;font:400 18px/1.45 -apple-system,BlinkMacSystemFont,"SF Pro Text",Inter,system-ui,sans-serif;text-align:center}
main{width:min(100%,380px);display:grid;gap:18px;justify-items:center}img{width:132px;height:132px;border-radius:30px;box-shadow:0 18px 44px #000a,0 0 0 1px #d8b25a55}h1{font-size:30px;letter-spacing:.22em;text-indent:.22em;font-weight:600}
ol{list-style:none;padding:0;display:grid;gap:10px;width:100%}li{display:flex;gap:12px;align-items:center;text-align:left;padding:14px 16px;border-radius:18px;background:linear-gradient(180deg,#1b2a49,#0f1a31);box-shadow:inset 0 1px 0 #ffffff24,0 10px 22px #0007}li b{flex:0 0 30px;height:30px;border-radius:50%;display:grid;place-items:center;background:#2f6bff;font-size:16px}
section{width:100%;display:grid;gap:14px}output{font-size:96px;line-height:1.15}details{width:100%}summary{min-height:44px;color:#c4d5ff;font-size:17px;cursor:pointer}li svg{width:1.15em;height:1.15em;vertical-align:-.2em;fill:none;stroke:#fff;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
button{width:100%;min-height:58px;border:0;border-radius:18px;color:#fff;font-family:inherit;font-size:20px;font-weight:650;line-height:1.2;background:linear-gradient(180deg,#4d86ff,#1f55e0);box-shadow:inset 0 1px 0 #ffffff59,0 6px 0 #143a9c,0 16px 26px #0008}button:active{transform:translateY(3px);box-shadow:inset 0 1px 0 #ffffff59,0 3px 0 #143a9c}button:disabled{opacity:.6}
.plain{background:none;box-shadow:none;min-height:44px;color:#c4d5ff;font-weight:500;font-size:17px}[role=status]{min-height:1.45em;color:#ffd98a}</style></head><body><main><img src="/icons/janus-icon-180.png" alt=""><h1>JANUS</h1>${body}</main>${script}</body></html>`;

export const puerta = page(`
<section id="espera"><p>Buscando la tablet…</p></section>
<section id="entrar" hidden><button type="button" id="cara">Entrar con mi cara</button><button type="button" class="plain" id="nuevo" hidden>Es un teléfono nuevo</button></section>
<section id="confirma" hidden><output id="dibujo"></output><p>Toca <strong>«Sí, soy yo»</strong> en la tablet.<br>Solo esta vez.</p></section>
<p role="status" id="aviso"></p>
<details id="icono" hidden><summary>Poner el icono en el teléfono</summary><ol id="pasos"></ol></details>`, '<script type="module" src="/enlace/puerta.js"></script>');

export const apagada = page('<p>La tablet no está en línea. Comprueba que esté encendida y con internet.</p><p role="status" id="aviso">Vuelvo a intentarlo solo…</p>', '<script type="module" src="/enlace/puerta.js"></script>');
