/** JANUS mount: the LEGO owns the factual audit; Core retains its generic citation primitive. */
import { validateCitationLedger } from '../../core/src/citation-ledger.js';
import { verifyCitedAnswer as verify } from '../../modules/truth-protocol/src/cited-answer.js';
export * from '../../modules/truth-protocol/src/research-verification.js';
export * from '../../modules/truth-protocol/src/cited-answer.js';
export { auditActionEvidence } from '../../modules/truth-protocol/src/action-evidence.js';
export function verifyCitedAnswer(input: Parameters<typeof verify>[0]): ReturnType<typeof verify> {
  return verify(input, validateCitationLedger);
}
