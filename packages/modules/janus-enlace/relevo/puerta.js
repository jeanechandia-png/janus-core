// La puerta: Face ID y dentro. La llave del teléfono nace aquí y no sale de él; la cara tampoco: solo una firma del aparato.
import { createDeviceKey, devicePublicKeyPem, loadDeviceKey, signIn } from '/founder-session.js';
import { assertDeviceFace, createDeviceFace, deviceFaceSupported } from '/founder-face.js';

const $ = (id) => document.getElementById(id), HOME = '/dashboard/a';
const only = (id) => { for (const name of ['espera', 'entrar', 'confirma']) $(name).hidden = name !== id; };
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const phone = /iPhone|iPad|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
// Dónde está el botón en cada Safari: desde iOS 27 «Compartir» va dentro de las tres rayitas de la barra de la dirección.
const RAYITAS = '<svg viewBox="0 0 24 24" aria-label="tres rayitas"><path d="M4 6h16M4 12h16M4 18h10"/></svg>', FLECHA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/></svg>';
function steps() {
  const safari = Number(/Version\/(\d+)/.exec(navigator.userAgent)?.[1] ?? 0), add = 'Toca <strong>Añadir a pantalla de inicio</strong>';
  if (/Android/i.test(navigator.userAgent)) return ['Toca <strong>⋮</strong>, arriba a la derecha', add];
  if (safari >= 27) return [`Toca las tres rayitas ${RAYITAS} junto a la dirección`, `Toca <strong>Compartir</strong> ${FLECHA}`, add];
  return [`Toca <strong>Compartir</strong> ${FLECHA} (si no lo ves, está dentro de <strong>⋯</strong>)`, add];
}

const say = (text) => { $('aviso').textContent = text; };
const waitText = (text) => { $('espera').firstElementChild.textContent = text; only('espera'); };
const later = (ms) => new Promise((next) => setTimeout(next, ms));

/** Un paso de la puerta. Sin red cuenta como tablet apagada. */
async function step(paso, extra = {}) {
  try {
    const response = await fetch('/enlace/cara', { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ paso, ...extra }) });
    return { status: response.status, data: await response.json().catch(() => ({})) };
  } catch { return { status: 503, data: { error: 'No hay conexión. Inténtalo otra vez.' } }; }
}

let ready = null, busy = false;
/** Las opciones se piden antes de tocar: así el Face ID sale en el mismo toque. Caducan a los dos minutos. */
async function prepare() {
  if (busy || document.hidden) return;
  const { status, data } = await step('empieza');
  if (busy) return;
  if (status === 200) { ready = data; if ($('entrar').hidden) only('entrar'); return; }
  ready = null;
  if (status === 401) waitText('La tablet está recibiendo la mejora. Déjala encendida: entro solo en cuanto termine.');
  else if (status === 503) waitText('La tablet todavía no está conectada. Déjala encendida y con internet.');
  else waitText(data.error || 'Un momento…');
}

async function enter(isNew) {
  if (busy || !ready) return;
  busy = true; say(''); $('cara').disabled = $('nuevo').disabled = true;
  const options = ready, fresh = isNew || !options.entrar;
  try {
    const respuesta = await (fresh ? createDeviceFace(options.alta) : assertDeviceFace(options.entrar));
    const pair = await loadDeviceKey() ?? await createDeviceKey();
    let { status, data } = await step(fresh ? 'nueva' : 'entra', { respuesta, llave: await devicePublicKeyPem(pair) });
    if (status === 202) {
      const { turno } = data; $('dibujo').textContent = data.dibujo; only('confirma');
      while (status === 202 || status === 503) { await later(1500); ({ status, data } = await step('espera', { turno })); }
    }
    if (status !== 201) throw new Error(data.error || 'No se pudo entrar. Inténtalo otra vez.');
    waitText('Entrando…'); await signIn(pair).catch(() => null); location.replace(HOME); return;
  } catch (error) {
    // Cancelado, o este teléfono todavía no tiene su cara dada de alta.
    say(['NotAllowedError', 'AbortError'].includes(error?.name) ? 'No se completó el Face ID. Toca otra vez.' : error?.name === 'InvalidStateError' ? 'Tu cara ya está en este teléfono. Toca «Entrar con mi cara».' : error.message);
    $('nuevo').hidden = fresh;
  }
  busy = false; ready = null; $('cara').disabled = $('nuevo').disabled = false; only('entrar'); void prepare();
}

if (!$('cara')) {
  // La tablet no contesta: en cuanto vuelva, se entra solo.
  setInterval(async () => { if (!document.hidden && await fetch('/health', { cache: 'no-store' }).then((r) => r.ok || r.status === 401, () => false)) location.reload(); }, 5000);
} else if (!deviceFaceSupported()) waitText('Abre esta misma dirección en Safari: aquí no funciona el Face ID.');
else {
  $('cara').onclick = () => { void enter(false); };
  $('nuevo').onclick = () => { void enter(true); };
  if (phone && !installed) { $('pasos').innerHTML = steps().map((text, i) => `<li><b>${i + 1}</b><span>${text}</span></li>`).join(''); $('icono').hidden = false; }
  void prepare();
  setInterval(() => { if (!ready) void prepare(); }, 5000);
  setInterval(() => { void prepare(); }, 60_000);
  document.addEventListener('visibilitychange', () => { void prepare(); });
}
