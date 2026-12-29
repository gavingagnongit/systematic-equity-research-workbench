import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultConfig,runComparison,experimentExport,pairedBootstrap,fitWalkForward,generateMarket,buildFactors} from '../src/content/dashboard/research-engine.mjs';
import {defaults,configDocument,restoredDraft} from '../src/content/dashboard/experiment-config.mjs';
test('paired bootstrap identical experiments have exactly zero differences',()=>{
 const a=defaultConfig('V1'),r=runComparison({seed:19,scenario:'mixed',sessions:260,symbolCount:24},a,a);
 const sample=pairedBootstrap(r,21,100);
 assert.deepEqual(sample.a,sample.b);assert.deepEqual(sample.difference,{p05:0,median:0,p95:0,positive:0});
});
test('post-training prices cannot change the first walk-forward weights',()=>{
 const m=generateMarket({seed:19,scenario:'trend',sessions:780,symbolCount:48});
 const first=fitWalkForward(m,buildFactors(m))[0];
 const changed=structuredClone(m);
 for(let i=0;i<m.dates.length;i++)if(m.dates[i]>='2022-01-01')for(const s of m.symbols){changed.bars[s][i].close*=1.1;}
 assert.deepEqual(fitWalkForward(changed,buildFactors(changed))[0],first);
});
test('extremes and imported configurations validate without exposing invalid state',()=>{
 const draft=defaults();draft.market.volatilityScale=3;draft.market.correlationScale=0;draft.a.slots=1;draft.a.allocation=100;draft.a.hold=60;draft.a.capital=1;draft.a.slippageBps=500;draft.a.commissionBps=500;
 const {marketConfig,a,b}=configDocument(draft),r=runComparison(marketConfig,a,b);
 assert.ok(r.a.equity.every(row=>Number.isFinite(row.equity)&&row.cash>=-1e-7&&row.positions<=1));
 assert.equal(experimentExport(r).classification,'synthetic');
 const cfg=configDocument(draft);cfg.a.strategy='V7';assert.throws(()=>restoredDraft(cfg),/holding periods/i);
});
