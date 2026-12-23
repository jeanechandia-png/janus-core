import { createHash } from 'node:crypto';

export type AuthorityRole = 'founder_director' | 'administrator' | 'operator' | 'agent' | 'external_data';
export type AuthoritySource = 'authenticated_human' | 'local_system' | 'tool' | 'model' | 'document' | 'web' | 'message';

export interface AuthorityPrincipal {
  id: string;
  role: AuthorityRole;
  displayName?: string;
  active: boolean;
}

export type AuthorityCredentialAlgorithm = 'ecdsa-p256-sha256';

export interface AuthorityPublicCredential {
  principal: AuthorityPrincipal;
  algorithm: AuthorityCredentialAlgorithm;
  publicKeyPem: string;
  createdAt: string;
  delegatedBy?: string;
  revokedAt?: string;
}

/** `platform-face`: puente nativo de Face ID (ADR-007). `webauthn-uv`: llave de acceso del navegador; solo vale para `passkeyActions`. */
export type AuthorityBiometricMethod = 'platform-face' | 'webauthn-uv';

export interface AuthorityBiometricAttestation {
  principalId: string;
  action: string;
  method: AuthorityBiometricMethod;
  verifiedAt: string;
  expiresAt: string;
  keyId: string;
  proofHash: string;
}

export interface AuthorityInstruction {
  id: string;
  principalId: string;
  source: AuthoritySource;
  authenticated: boolean;
  instruction: string;
  requestedAt: string;
  biometricAttestation?: AuthorityBiometricAttestation;
}

export interface AuthorityDecision {
  allowed: boolean;
  requiresConfirmation: boolean;
  requiresBiometric: boolean;
  reason: string;
  auditHash: string;
}

export interface AuthorityPolicy {
  founderPrincipalId: string;
  requireAuthentication: boolean;
  confirmationActions: string[];
  founderOnlyActions?: string[];
  biometricActions?: string[];
  biometricFreshnessMs?: number;
  /** Acciones biométricas que TAMBIÉN aceptan la llave de acceso del navegador. Todo lo demás exige `platform-face`. */
  passkeyActions?: string[];
}

export const DEFAULT_AUTHORITY_POLICY: AuthorityPolicy = {
  founderPrincipalId: 'founder',
  requireAuthentication: true,
  confirmationActions: ['delete_all', 'rotate_root_keys', 'disable_audit', 'transfer_authority'],
  founderOnlyActions: [
    'knowledge.change.apply',
    'knowledge.snapshot.publish',
    'founder.private.*',
    'security.biometric.*',
    'security.authority.*',
    'security.secrets.*',
    'finance.credentials.*',
    'finance.export_unredacted',
    'delete_all',
    'rotate_root_keys',
    'disable_audit',
    'transfer_authority',
  ],
  biometricActions: [
    'knowledge.change.apply',
    'knowledge.snapshot.publish',
    'founder.private.*',
    'security.biometric.*',
    'security.authority.*',
    'security.secrets.*',
    'finance.credentials.*',
    'finance.export_unredacted',
    'delete_all',
    'rotate_root_keys',
    'disable_audit',
    'transfer_authority',
    'confirm.*',
  ],
  biometricFreshnessMs: 2 * 60_000,
  // Decisión del Founder (23-12-2026): en la tablet y el móvil no existe el puente nativo, así que el Face ID/huella del
  // propio aparato (llave de acceso con verificación del usuario) confirma las acciones delicadas. Solo las tres raíces
  // (rotar llaves raíz, desactivar auditoría, transferir autoridad) siguen exigiendo el puente nativo.
  passkeyActions: [
    'security.authority.*',
    'security.biometric.*',
    'security.secrets.*',
    'finance.*',
    'founder.private.*',
    'knowledge.change.apply',
    'knowledge.snapshot.publish',
    'delete_all',
    'confirm.*',
  ],
};

/**
 * Acciones delicadas que, al aprobarlas, piden además el Face ID del aparato (decisión del Founder, 23-12-2026):
 * pagar o gastar dinero/créditos, dar acceso a terceros, borrar o reescribir datos y abrir la puerta.
 * El resto de aprobaciones sigue siendo un toque normal con la sesión del Founder.
 */
export const DEVICE_FACE_OPERATIONS: readonly string[] = Object.freeze([
  'finance.*',
  'payment.*',
  'runway.*',
  'kling.*',
  'phone.call.place',
  'whatsapp.template.send',
  'sms.message.send',
  'security.*',
  'supabase-write.*',
  'integration.operation.write',
  'delete_all',
  'home.lock.*',
  'home.door.*',
]);

/** Nombre de la acción de autoridad que confirma con Face ID una aprobación delicada, o undefined si no lo es. */
export function deviceFaceConfirmationAction(operation: string | undefined): string | undefined {
  const normalized = operation?.trim();
  if (!normalized || !matchesActionPattern(normalized, DEVICE_FACE_OPERATIONS)) return undefined;
  return `confirm.${normalized}`;
}

export function actionRequiresFounderBiometric(
  action: string,
  policy: AuthorityPolicy = DEFAULT_AUTHORITY_POLICY,
): boolean {
  return matchesActionPattern(action, policy.biometricActions ?? []);
}

export function evaluateAuthority(
  principal: AuthorityPrincipal | undefined,
  request: AuthorityInstruction,
  action: string,
  policy: AuthorityPolicy = DEFAULT_AUTHORITY_POLICY,
): AuthorityDecision {
  let allowed = true;
  let requiresConfirmation = false;
  const requiresBiometric = actionRequiresFounderBiometric(action, policy);
  let reason = 'authorized';

  const founderOnly = requiresBiometric
    || matchesActionPattern(action, policy.founderOnlyActions ?? []);

  if (!principal || !principal.active || principal.id !== request.principalId) {
    allowed = false;
    reason = 'unknown_or_inactive_principal';
  } else if (policy.requireAuthentication && !request.authenticated) {
    allowed = false;
    reason = 'authentication_required';
  } else if (request.source !== 'authenticated_human' && request.source !== 'local_system') {
    allowed = false;
    reason = 'untrusted_source_cannot_issue_privileged_instruction';
  } else if (principal.role !== 'founder_director' && principal.role !== 'administrator') {
    allowed = false;
    reason = 'role_cannot_issue_privileged_instruction';
  } else if (
    founderOnly
    && (
      principal.id !== policy.founderPrincipalId
      || principal.role !== 'founder_director'
    )
  ) {
    allowed = false;
    reason = 'founder_required_for_action';
  } else if (requiresBiometric) {
    const biometric = validateBiometricAttestation(request, action, policy);
    if (!biometric.ok) {
      allowed = false;
      reason = biometric.reason;
    }
  }

  if (allowed && policy.confirmationActions.includes(action)) {
    if (
      principal?.id !== policy.founderPrincipalId
      || principal.role !== 'founder_director'
    ) {
      allowed = false;
      reason = 'founder_required_for_root_action';
    } else {
      requiresConfirmation = true;
      reason = 'founder_authorized_but_explicit_confirmation_required';
    }
  }

  return {
    allowed,
    requiresConfirmation,
    requiresBiometric,
    reason,
    auditHash: hashDecision({
      principal,
      request,
      action,
      allowed,
      requiresConfirmation,
      requiresBiometric,
      reason,
    }),
  };
}

export function isPrivilegedHumanAuthority(principal: AuthorityPrincipal | undefined): boolean {
  return Boolean(
    principal?.active &&
      (principal.role === 'founder_director' || principal.role === 'administrator'),
  );
}

function validateBiometricAttestation(
  request: AuthorityInstruction,
  action: string,
  policy: AuthorityPolicy,
): { ok: true } | { ok: false; reason: string } {
  const attestation = request.biometricAttestation;
  if (!attestation) return { ok: false, reason: 'founder_biometric_required' };
  if (
    attestation.principalId !== request.principalId
    || attestation.action !== action
    || !(
      attestation.method === 'platform-face'
      || (attestation.method === 'webauthn-uv' && matchesActionPattern(action, policy.passkeyActions ?? []))
    )
  ) {
    return { ok: false, reason: 'founder_biometric_scope_mismatch' };
  }
  if (!/^[a-f0-9]{64}$/i.test(attestation.proofHash)) {
    return { ok: false, reason: 'founder_biometric_attestation_invalid' };
  }
  if (!attestation.keyId.trim() || attestation.keyId.length > 160) {
    return { ok: false, reason: 'founder_biometric_attestation_invalid' };
  }

  const requestedAt = Date.parse(request.requestedAt);
  const verifiedAt = Date.parse(attestation.verifiedAt);
  const expiresAt = Date.parse(attestation.expiresAt);
  if (![requestedAt, verifiedAt, expiresAt].every(Number.isFinite)) {
    return { ok: false, reason: 'founder_biometric_attestation_invalid' };
  }

  const freshnessMs = positiveFreshness(policy.biometricFreshnessMs);
  if (
    verifiedAt > requestedAt + 5_000
    || requestedAt > expiresAt
    || expiresAt <= verifiedAt
    || expiresAt - verifiedAt > freshnessMs
  ) {
    return { ok: false, reason: 'founder_biometric_expired' };
  }
  return { ok: true };
}

export function matchesActionPattern(action: string, patterns: readonly string[]): boolean {
  const normalized = action.trim();
  if (!normalized) return false;
  return patterns.some((rawPattern) => {
    const pattern = rawPattern.trim();
    if (!pattern) return false;
    if (!pattern.endsWith('*')) return normalized === pattern;
    return normalized.startsWith(pattern.slice(0, -1));
  });
}

function positiveFreshness(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 2 * 60_000;
}

function hashDecision(value: unknown): string {
  return createHash('sha256').update(stableJson(value)).digest('hex');
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}
