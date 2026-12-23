/**
 * Founder session on this device (reusable LEGO piece).
 *
 * - The device holds an ECDSA P-256 key pair created with WebCrypto; the
 *   PRIVATE key is non-extractable and never leaves the browser (IndexedDB).
 * - Login = Janus' existing challenge/response (`/api/auth/challenge` →
 *   sign → `/api/auth/verify`). Janus stores only the PUBLIC key.
 * - The session token lives in sessionStorage (cleared when the app closes).
 * - Requires a secure context (HTTPS or localhost), as WebCrypto does.
 *
 * Importing has no side effects; pure helpers are testable in Node.
 */

const DB_NAME = 'janus-founder';
const STORE = 'keys';
const KEY_ID = 'device-p256';
const TOKEN_KEY = 'janus.founder.session';
// Salida manual: si el Founder cierra la sesión a propósito, la entrada automática espera a que vuelva a tocar «Identificarme».
const SIGNED_OUT_KEY = 'janus.founder.signed-out';
export function autoEntryAllowed() { try { return sessionStorage.getItem(SIGNED_OUT_KEY) !== '1'; } catch { return true; } }
let authGeneration = 0;

export function base64url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function spkiToPem(spkiBytes) {
  let binary = '';
  for (const byte of spkiBytes) binary += String.fromCharCode(byte);
  const body = btoa(binary).match(/.{1,64}/g).join('\n');
  return `-----BEGIN PUBLIC KEY-----\n${body}\n-----END PUBLIC KEY-----\n`;
}

/** Pure: human message for a failed login, in Spanish. */
export function explainAuthError(status, message = '') {
  if (status === 426) return 'Por seguridad, el inicio de sesión solo funciona por HTTPS de confianza o en el mismo equipo de Janus.';
  if (/credential_unavailable|unavailable/i.test(message)) return 'Esta llave aún no está registrada en Janus. Configura la llave pública de este dispositivo y reinicia Janus.';
  if (/signature/i.test(message)) return 'La firma de este dispositivo no coincide con la llave registrada del Founder.';
  return message || `No se pudo iniciar sesión (HTTP ${status}).`;
}

/** Pure: qué impidió entrar. 'off' = Janus no responde; 'unregistered' y 'mismatch' = la llave; 'other' = el resto. */
export function authFailure(error) {
  const message = String(error?.message || '');
  if (error?.name === 'TypeError' && /fetch|network|load failed/i.test(message)) return 'off';
  if (/no está registrada/i.test(message)) return 'unregistered';
  if (/no coincide con la llave/i.test(message)) return 'mismatch';
  return 'other';
}

/** true si el Core contesta. La página puede estar a la vista desde la copia guardada con Janus apagado. */
export async function coreAnswers(request = fetch) {
  try { return (await request('/health', { cache: 'no-store', signal: AbortSignal.timeout(4000) })).ok; } catch { return false; }
}

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function idb(mode, run) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = run(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error || request.error);
    });
  } finally {
    db.close();
  }
}

export async function loadDeviceKey() {
  try { return (await idb('readonly', (store) => store.get(KEY_ID))) ?? null; } catch { return null; }
}

export async function createDeviceKey() {
  if (!globalThis.isSecureContext || !crypto?.subtle) throw new Error('Este navegador necesita HTTPS para crear la llave segura del dispositivo.');
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  // Multiple open tabs can both start linking before either one displays its key.
  // Only the first transaction may create the device identity.
  try {
    await idb('readwrite', store => store.add(pair, KEY_ID));
    return pair;
  } catch (error) {
    if (error?.name !== 'ConstraintError') throw error;
    const existing = await idb('readonly', store => store.get(KEY_ID));
    if (!existing) throw error;
    return existing;
  }
}

export async function devicePublicKeyPem(pair) {
  return spkiToPem(new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey)));
}

export function sessionToken() {
  try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; }
}

export function authHeaders() {
  const token = sessionToken();
  return token ? { authorization: `Bearer ${token}` } : {};
}

export async function verifyIssuedSession(session, principalId, request = fetch) {
  if (!session || !/^janus_auth_[A-Za-z0-9_-]{43}$/.test(session.token || '') || session.principal?.id !== principalId) {
    throw new Error('El Core no devolvió una sesión válida.');
  }
  const response = await request('/api/auth/session', {
    method: 'GET', cache: 'no-store', headers: { authorization: `Bearer ${session.token}` },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.ok !== true || body.principal?.id !== principalId || body.principal?.role !== session.principal.role) {
    throw new Error(explainAuthError(response.status, body.error || 'El Core no confirmó la sesión. Vuelve a entrar.'));
  }
  return session;
}

export async function signIn(pair, principalId = 'founder') {
  const generation = ++authGeneration;
  const challengeResponse = await fetch('/api/auth/challenge', {
    method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ principalId }),
  });
  const challengeBody = await challengeResponse.json().catch(() => ({}));
  if (!challengeResponse.ok) throw new Error(explainAuthError(challengeResponse.status, challengeBody.error ?? challengeBody.code));
  const { challenge } = challengeBody;
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, new TextEncoder().encode(challenge.signingPayload)));
  const verifyResponse = await fetch('/api/auth/verify', {
    method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ challengeId: challenge.id, principalId, signature: base64url(signature) }),
  });
  const verifyBody = await verifyResponse.json().catch(() => ({}));
  if (!verifyResponse.ok) throw new Error(explainAuthError(verifyResponse.status, verifyBody.error ?? verifyBody.code));
  const session = await verifyIssuedSession(verifyBody.session, principalId);
  if (generation !== authGeneration) throw new Error('Inicio de sesión cancelado.');
  try { sessionStorage.removeItem(SIGNED_OUT_KEY); } catch { /* storage unavailable */ }
  try { sessionStorage.setItem(TOKEN_KEY, session.token); } catch { throw new Error('El navegador no permite guardar la sesión. Habilita el almacenamiento para este sitio y vuelve a entrar.'); }
  return session;
}

export function forgetSession(expected) {
  if (!expected || sessionToken() !== expected) return;
  try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* storage unavailable */ }
}

export async function signOut() {
  ++authGeneration;
  const headers = authHeaders();
  forgetSession(sessionToken());
  try { sessionStorage.setItem(SIGNED_OUT_KEY, '1'); } catch { /* storage unavailable */ }
  if (headers.authorization) await fetch('/api/auth/logout', { method: 'POST', headers }).catch(() => {});
}
