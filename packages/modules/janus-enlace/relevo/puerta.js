// La puerta: instalar → código de la tablet → Face ID → Janus. La llave del teléfono nace aquí y no sale de él.
import { createDeviceKey, devicePublicKeyPem, loadDeviceKey, signIn } from '/founder-session.js';
import { deviceFaceSupported, enrollDeviceFace } from '/founder-face.js';

const $ = (id) => document.getElementById(id), HOME = '/dashboard/a';
const only = (id) => { for (const name of ['instalar', 'entrar', 'cara']) $(name).hidden = name !== id; };
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const phone = /iPhone|iPad|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));

if (!$('entrar')) {
  // La tablet no contesta: en cuanto vuelva, se entra solo.
  setInterval(async () => { if (!document.hidden && await fetch('/health', { cache: 'no-store' }).then((r) => r.ok || r.status === 401, () => false)) location.reload(); }, 5000);
} else {
  only(installed || !phone ? 'entrar' : 'instalar');
  $('aqui').onclick = () => { only('entrar'); $('codigo').focus(); };
  $('codigo').oninput = (event) => {
    const digits = event.target.value.replace(/\D/g, '').slice(0, 10);
    event.target.value = [digits.slice(0, 4), digits.slice(4, 7), digits.slice(7)].filter(Boolean).join(' ');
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
    } catch (error) { $('aviso').textContent = error?.name === 'TypeError' ? 'No hay conexión. Inténtalo otra vez.' : error.message; }
    button.disabled = false;
  };
  $('faceid').onclick = async () => {
    $('faceid').disabled = true; $('aviso').textContent = '';
    try { await enrollDeviceFace(); location.replace(HOME); }
    catch { $('aviso').textContent = 'No se activó. Puedes intentarlo otra vez o entrar sin ello.'; $('faceid').disabled = false; }
  };
  $('luego').onclick = () => location.replace(HOME);
}
