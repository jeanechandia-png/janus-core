// La puerta: instalar → código que sale solo en la tablet → Face ID → Janus. La llave del teléfono nace aquí y no sale de él.
import { createDeviceKey, devicePublicKeyPem, loadDeviceKey, signIn } from '/founder-session.js';
import { deviceFaceSupported, enrollDeviceFace } from '/founder-face.js';

const $ = (id) => document.getElementById(id), HOME = '/dashboard/a';
const only = (id) => { for (const name of ['instalar', 'espera', 'entrar', 'cara']) $(name).hidden = name !== id; };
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

if (!$('entrar')) {
  // La tablet no contesta: en cuanto vuelva, se entra solo.
  setInterval(async () => { if (!document.hidden && await fetch('/health', { cache: 'no-store' }).then((r) => r.ok || r.status === 401, () => false)) location.reload(); }, 5000);
} else {
  /** Pide que el código salga en la tablet. Si aún no está conectada, se sigue intentando solo. */
  const ask = async () => {
    const status = await fetch('/enlace/pide', { method: 'POST', cache: 'no-store' }).then((r) => r.status, () => 0);
    if (status === 503 || status === 0) { only('espera'); setTimeout(ask, 5000); return; }
    if ($('entrar').hidden) { only('entrar'); $('codigo').focus(); }
  };
  if (installed || !phone) void ask();
  else { $('pasos').innerHTML = [...steps(), 'Abre <strong>JANUS</strong> desde su icono'].map((text, i) => `<li><b>${i + 1}</b><span>${text}</span></li>`).join(''); only('instalar'); $('aqui').onclick = () => { void ask(); }; }
  $('codigo').oninput = (event) => {
    $('aviso').textContent = '';
    const digits = event.target.value.replace(/\D/g, '').slice(0, 6);
    event.target.value = [digits.slice(0, 3), digits.slice(3)].filter(Boolean).join(' ');
  };
  $('entrar').onsubmit = async (event) => {
    event.preventDefault();
    const button = event.target.querySelector('button'); button.disabled = true; $('aviso').textContent = 'Comprobando…';
    try {
      const pair = await loadDeviceKey() ?? await createDeviceKey();
      const response = await fetch('/enlace/alta', { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ codigo: $('codigo').value, llave: await devicePublicKeyPem(pair) }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'No se pudo entrar. Inténtalo otra vez.');
      $('aviso').textContent = '';
      const session = await signIn(pair).catch(() => null);
      if (session && deviceFaceSupported()) only('cara'); else location.replace(HOME);
    } catch (error) { $('aviso').textContent = error?.name === 'TypeError' ? 'No hay conexión. Inténtalo otra vez.' : error.message; if (error?.name !== 'TypeError') { $('codigo').value = ''; void ask(); } }
    button.disabled = false;
  };
  $('faceid').onclick = async () => {
    $('faceid').disabled = true; $('aviso').textContent = '';
    try { await enrollDeviceFace(); location.replace(HOME); }
    catch { $('aviso').textContent = 'No se activó. Puedes intentarlo otra vez o entrar sin ello.'; $('faceid').disabled = false; }
  };
  $('luego').onclick = () => location.replace(HOME);
}
