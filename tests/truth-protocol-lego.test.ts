import test from 'node:test';
import assert from 'node:assert/strict';
import * as truth from '../packages/modules/truth-protocol/src/index.js';
import { auditClaim } from '../packages/orchestrator/src/research-verification.js';
import { verifyCitedAnswer } from '../packages/orchestrator/src/cited-answer.js';
import { validateCitationLedger } from '../packages/core/src/citation-ledger.js';
import { verifyCitedAnswer as mounted } from '../packages/adapters/src/truth-protocol-adapter.js';
test('JANUS uses the same canonical LEGO exports',()=>{assert.equal(auditClaim,truth.auditClaim);assert.equal(verifyCitedAnswer,mounted);const input={question:'q',text:'Sin fuentes disponibles.',sources:[]};assert.deepEqual(mounted({...input,now:new Date(0)}),truth.verifyCitedAnswer({...input,now:new Date(0)},validateCitationLedger));});
const issuedAt='2026-12-13T10:00:00Z',now='2026-12-13T10:01:00Z';
const operationId='op-1',targetId='target-1',receiptId='receipt-1';
const context={operationId,targetId,issuedAt,now};
const receipt={operationId,targetId,receiptId,observedAt:'2026-12-13T10:00:10Z',outcome:'succeeded' as const};
const readback={operationId,targetId,receiptId,observedAt:'2026-12-13T10:00:20Z',matchesExpected:true};
test('receipt alone never certifies completion',()=>{assert.equal(truth.auditActionEvidence(context).canClaimCompletion,false);assert.equal(truth.auditActionEvidence({...context,receipt}).state,'EJECUTADO SIN VERIFICAR');});
test('matching receipt and subsequent readback verify only the scoped operation',()=>{assert.equal(truth.auditActionEvidence({...context,receipt,readback}).canClaimCompletion,true);for(const wrong of [{...readback,targetId:'other'},{...readback,receiptId:'other'},{...readback,operationId:'other'},{...readback,observedAt:issuedAt},{...readback,observedAt:'2027-01-01'}])assert.equal(truth.auditActionEvidence({...context,receipt,readback:wrong}).canClaimCompletion,false);});
test('failure, mismatch, missing receipt and invalid dates cannot be certified',()=>{assert.equal(truth.auditActionEvidence({...context,receipt:{...receipt,outcome:'failed'},readback}).state,'DESCARTADO');assert.equal(truth.auditActionEvidence({...context,receipt,readback:{...readback,matchesExpected:false}}).state,'DESCARTADO');assert.equal(truth.auditActionEvidence({...context,receipt:{...receipt,receiptId:''},readback}).canClaimCompletion,false);assert.equal(truth.auditActionEvidence({...context,now:'bad',receipt,readback}).canClaimCompletion,false);});
test('missing downloaded body cannot verify a claim',()=>{const result=truth.auditClaim({id:'c',text:'claim',evidence:[{url:'https://nih.gov/a',quote:'claim'}]},[{url:'https://nih.gov/a',fetched:{ok:true}}]);assert.notEqual(result.verdict,'VERIFICADO');});

test('invalid numbered source mapping is rejected even in standalone use',()=>{const sources=truth.numberSources([{url:'https://nih.gov/a',text:'test evidence'}]);const source=sources[0]!;const answer=truth.verifyCitedAnswer({question:'q',text:'This is a test assertion [1].',sources:[{...source,n:2}]});assert.equal(answer.verdict,'RECHAZADO');});
