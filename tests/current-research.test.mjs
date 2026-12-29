import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runComparison,defaultConfig} from '../src/content/dashboard/research-engine.mjs';
test('current-run factor research is tied to common evaluation period and reports complete label counts',()=>{
 const r=runComparison({seed:19,scenario:'mixed',sessions:520,symbolCount:48},defaultConfig('V1'),defaultConfig('V2'));
 assert.ok(r.factorResearch.candidateCount>0);
 assert.ok(r.factorResearch.horizons.every(row=>row.count===r.factorResearch.candidateCount));
 assert.ok(r.factorResearch.quintiles.every(f=>f.bins.reduce((sum,b)=>sum+b.count,0)===r.factorResearch.candidateCount));
 assert.equal(r.factorResearch.start,r.a.equity[0].date);
 assert.equal(r.factorResearch.end,r.a.equity.at(-1).date);
});
test('portfolio stress applies to common date of greatest combined invested exposure, even when ending cash is flat',async()=>{
 const {portfolioShock}=await import('../src/content/dashboard/analytics.mjs');
 const result={a:{equity:[{date:'2024-01-01',equity:100,invested:20},{date:'2024-01-02',equity:105,invested:80},{date:'2024-01-03',equity:110,invested:0}]},b:{equity:[{date:'2024-01-01',equity:100,invested:50},{date:'2024-01-02',equity:100,invested:60},{date:'2024-01-03',equity:108,invested:0}]}};
 const shocked=portfolioShock(result,-.25);
 assert.equal(shocked.date,'2024-01-02');assert.equal(shocked.a.ending,85);assert.equal(shocked.b.ending,85);assert.ok(Math.abs(shocked.a.change+20/105)<1e-12);
});
