import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_AUTHORITY_POLICY, deviceFaceConfirmationAction, evaluateAuthority } from '../packages/core/src/authority.js';

const founder = { id: 'founder', role: 'founder_director' as const, active: true };
const now = new Date().toISOString();
const base = { id: 'i1', principalId: 'founder', source: 'authenticated_human' as const, authenticated: true, requestedAt: now };

test('solo lo delicado pide Face ID del aparato al aprobar', () => {
  assert.equal(deviceFaceConfirmationAction('finance.payment.send'), 'confirm.finance.payment.send');
  assert.equal(deviceFaceConfirmationAction('home.lock.open'), 'confirm.home.lock.open');
  assert.equal(deviceFaceConfirmationAction('supabase-write.sql.execute'), 'confirm.supabase-write.sql.execute');
  assert.equal(deviceFaceConfirmationAction('runway.video.create'), 'confirm.runway.video.create');
  assert.equal(deviceFaceConfirmationAction('google-workspace-write.calendar.event.create'), undefined);
  assert.equal(deviceFaceConfirmationAction('hostinger-release.site.deploy'), undefined);
  assert.equal(deviceFaceConfirmationAction(undefined), undefined);
});

test('una confirmación delicada sin prueba se rechaza y con la llave del aparato se acepta', () => {
  const action = 'confirm.finance.payment.send';
  const without = evaluateAuthority(founder, { ...base, instruction: action }, action);
  assert.equal(without.allowed, false);
  const attestation = {
    principalId: 'founder', action, method: 'webauthn-uv' as const, keyId: 'cred-1',
    proofHash: 'a'.repeat(64), verifiedAt: now, expiresAt: new Date(Date.now() + 60_000).toISOString(),
  };
  const withFace = evaluateAuthority(founder, { ...base, instruction: action, biometricAttestation: attestation }, action);
  assert.equal(withFace.allowed, true, withFace.reason);
});

test('las tres acciones raíz siguen fuera de la llave del aparato', () => {
  for (const root of ['rotate_root_keys', 'disable_audit', 'transfer_authority']) {
    const attestation = {
      principalId: 'founder', action: root, method: 'webauthn-uv' as const, keyId: 'cred-1',
      proofHash: 'b'.repeat(64), verifiedAt: now, expiresAt: new Date(Date.now() + 60_000).toISOString(),
    };
    const decision = evaluateAuthority(founder, { ...base, instruction: root, biometricAttestation: attestation }, root, DEFAULT_AUTHORITY_POLICY);
    assert.equal(decision.allowed, false, root);
  }
});
