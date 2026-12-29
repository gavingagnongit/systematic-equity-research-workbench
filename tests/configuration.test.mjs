import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaults, configDocument, restoredDraft, inputFingerprint} from '../src/content/dashboard/experiment-config.mjs';

test('saved configuration roundtrip and number input strings retain a stable experiment identity',()=>{
 const draft=defaults();draft.market.seed='24680';draft.b.hold='10';draft.b.weights=['50','20','20','10'];
 const saved=configDocument(draft);
 const restored=restoredDraft(saved);
 assert.equal(inputFingerprint(draft),inputFingerprint(restored));
 assert.equal(saved.b.hold,10);assert.deepEqual(saved.b.weights,[.5,.2,.2,.1]);
 assert.equal(saved.classification,'synthetic');
});
test('invalid or historical configuration cannot be loaded or mistaken for a completed result',()=>{
 const draft=defaults();draft.a.capital='';assert.equal(inputFingerprint(draft),null);
 assert.throws(()=>restoredDraft({classification:'historical',schemaVersion:1}),/synthetic/);
});
