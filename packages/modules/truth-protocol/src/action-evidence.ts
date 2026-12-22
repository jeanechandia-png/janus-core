/** Evidence supplied by the trusted host, not by model text. No I/O or authorization. */
export interface ActionReceipt {
  operationId: string;
  targetId: string;
  receiptId: string;
  observedAt: string;
  outcome: 'succeeded' | 'failed';
}
export interface ActionReadback {
  operationId: string;
  targetId: string;
  receiptId: string;
  observedAt: string;
  matchesExpected: boolean;
}
export type ActionEvidenceState = 'POR CONFIRMAR' | 'EJECUTADO SIN VERIFICAR' | 'VERIFICADO' | 'DESCARTADO';
const nonempty = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const timestamp = (v: unknown): number => typeof v === 'string' ? Date.parse(v) : NaN;
export function auditActionEvidence(input: { operationId: string; targetId: string; issuedAt: string; now: string; receipt?: ActionReceipt; readback?: ActionReadback }): { state: ActionEvidenceState; canClaimCompletion: boolean; reason: string } {
  const result = (state: ActionEvidenceState, reason: string) => ({ state, canClaimCompletion: state === 'VERIFICADO', reason });
  const start = timestamp(input.issuedAt), now = timestamp(input.now), r = input.receipt;
  if (!nonempty(input.operationId) || !nonempty(input.targetId) || !Number.isFinite(start) || !Number.isFinite(now) || start > now) return result('POR CONFIRMAR', 'invalid operation context');
  if (!r || r.operationId !== input.operationId || r.targetId !== input.targetId || !nonempty(r.receiptId) || !(timestamp(r.observedAt) >= start && timestamp(r.observedAt) <= now)) return result('POR CONFIRMAR', 'missing or mismatched receipt');
  if (r.outcome === 'failed') return result('DESCARTADO', 'provider reported failure');
  if (r.outcome !== 'succeeded') return result('POR CONFIRMAR', 'unknown receipt outcome');
  const b = input.readback;
  if (!b || b.operationId !== input.operationId || b.targetId !== input.targetId || b.receiptId !== r.receiptId || !(timestamp(b.observedAt) >= timestamp(r.observedAt) && timestamp(b.observedAt) <= now)) return result('EJECUTADO SIN VERIFICAR', 'readback absent, stale or mismatched');
  if (b.matchesExpected !== true) return result('DESCARTADO', 'readback does not match expected state');
  return result('VERIFICADO', 'receipt and readback agree');
}
