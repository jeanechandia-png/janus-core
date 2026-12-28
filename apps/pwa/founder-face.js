/**
 * Face ID del aparato para acciones delicadas (pieza LEGO reutilizable).
 *
 * Decisión del Founder (23-12-2026): JANUS entra solo con la llave del dispositivo; únicamente al APROBAR algo
 * delicado (pagar, dar acceso, borrar, abrir la puerta) pide además el Face ID o la huella del propio aparato.
 * Usa la llave de acceso (WebAuthn con verificación del usuario) ya soportada por el Core:
 *   /api/auth/passkey/status · register/options · register/verify · assert/options · assert/verify.
 * El Core nunca recibe la cara ni la huella: solo una firma del aparato. La prueba vale para UNA acción y caduca.
 *
 * Importar no tiene efectos secundarios.
 */
import { authHeaders } from './founder-session.js';

export function b64uToBuf(value) {
  const base = String(value).replace(/-/g, '+').replace(/_/g, '/');
  const padded = base + '='.repeat((4 - (base.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export function bufToB64u(buffer) {
  let binary = '';
  for (const byte of new Uint8Array(buffer)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function deviceFaceSupported() {
  return typeof navigator !== 'undefined' && Boolean(navigator.credentials) && typeof PublicKeyCredential !== 'undefined';
}

async function post(path, body = {}) {
  const response = await fetch(path, {
    method: 'POST', cache: 'no-store',
    headers: { ...authHeaders(), 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || data.message || `HTTP ${response.status}`);
  return data;
}

async function status() {
  const response = await fetch('/api/auth/passkey/status', { cache: 'no-store', headers: authHeaders() });
  if (!response.ok) return null;
  return response.json().catch(() => null);
}

/** Pide el Face ID para crear una llave de acceso y devuelve la respuesta lista para enviar. */
export async function createDeviceFace(options) {
  const pk = options.publicKey;
  const credential = await navigator.credentials.create({
    publicKey: {
      ...pk,
      challenge: b64uToBuf(pk.challenge),
      user: { ...pk.user, id: b64uToBuf(pk.user.id) },
      excludeCredentials: (pk.excludeCredentials || []).map((item) => ({ type: item.type, id: b64uToBuf(item.id) })),
    },
  });
  if (!credential) throw new Error('Alta cancelada.');
  return {
    challengeId: options.challengeId,
    clientDataJSON: bufToB64u(credential.response.clientDataJSON),
    attestationObject: bufToB64u(credential.response.attestationObject),
  };
}

/** Pide el Face ID con una llave ya creada y devuelve la firma lista para enviar. */
export async function assertDeviceFace(options) {
  const pk = options.publicKey;
  const credential = await navigator.credentials.get({
    publicKey: {
      ...pk,
      challenge: b64uToBuf(pk.challenge),
      allowCredentials: (pk.allowCredentials || []).map((item) => ({ type: item.type, id: b64uToBuf(item.id) })),
    },
  });
  if (!credential) throw new Error('Confirmación cancelada.');
  return {
    challengeId: options.challengeId,
    credentialId: bufToB64u(credential.rawId),
    clientDataJSON: bufToB64u(credential.response.clientDataJSON),
    authenticatorData: bufToB64u(credential.response.authenticatorData),
    signature: bufToB64u(credential.response.signature),
  };
}

/** Alta única de la llave de acceso en este aparato (pide el Face ID/huella del sistema). */
export async function enrollDeviceFace() {
  if (!deviceFaceSupported()) throw new Error('Este navegador no admite el Face ID del aparato.');
  await post('/api/auth/passkey/register/verify', await createDeviceFace((await post('/api/auth/passkey/register/options')).options));
}

/**
 * Devuelve el identificador de la prueba de Face ID para `action` (por ejemplo `confirm.finance.pay`).
 * Si el aparato aún no tiene llave de acceso y el Core permite el alta, la crea primero (una sola vez).
 */
export async function deviceFaceProof(action) {
  if (!deviceFaceSupported()) throw new Error('Este navegador no admite el Face ID del aparato.');
  const current = await status();
  if (!current?.enabled) throw new Error('El Face ID del aparato está desactivado en este JANUS.');
  if ((current.activePasskeys ?? 0) === 0) {
    if (!current.canEnrollNow) throw new Error('Falta activar el Face ID en este aparato. Ábrelo en la tablet donde corre JANUS.');
    await enrollDeviceFace();
  }
  const result = await post('/api/auth/passkey/assert/verify', await assertDeviceFace((await post('/api/auth/passkey/assert/options', { action })).options));
  const proofId = result.proof?.proofId ?? result.proof?.id;
  if (typeof proofId !== 'string' || !proofId) throw new Error('El Core no devolvió la prueba de Face ID.');
  return proofId;
}

/** Cabeceras para decidir una aprobación: añade la prueba de Face ID solo si la aprobación es delicada. */
export async function approvalDecisionHeaders(item, approved) {
  const headers = { ...authHeaders(), 'content-type': 'application/json' };
  if (approved && typeof item?.faceAction === 'string' && item.faceAction) {
    headers['x-janus-biometric-proof'] = await deviceFaceProof(item.faceAction);
  }
  return headers;
}
