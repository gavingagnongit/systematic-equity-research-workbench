import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runComparison,defaultConfig,experimentStats} from '../src/content/dashboard/research-engine.mjs';
import {DEFAULT_MARKET,restoredDraft,validatedInputs} from '../src/content/dashboard/experiment-config.mjs';
import * as research from '../src/content/dashboard/research-communication.mjs';

test('every guided experiment loads a valid reproducible configuration with a defined research question',()=>{
 assert.equal(research.GUIDED_EXPERIMENTS.length,7);
 for(const guide of research.GUIDED_EXPERIMENTS){
  assert.ok(guide.question);
  const doc=research.guidedConfiguration(guide.id);
  const inputs=validatedInputs(restoredDraft(doc));
  assert.equal(inputs.marketConfig.seed,DEFAULT_MARKET.seed);
  assert.equal(doc.classification,'synthetic');
  if(guide.id==='cost'){assert.equal(inputs.a.strategy,inputs.b.strategy);assert.ok(inputs.b.slippageBps>inputs.a.slippageBps);}
 }
 assert.throws(()=>research.guidedConfiguration('unknown'),/unknown/i);
});
test('all executable models start with cash on one common eligible session',()=>{
 const suite=research.runAllModels(DEFAULT_MARKET);
 assert.equal(suite.models.length,7);
 assert.deepEqual(suite.models.map(m=>m.strategy),['V1','V2','V2a','V3','Hybrid','V6','V7']);
 assert.ok(suite.models.every(m=>m.start===suite.start&&m.end===suite.end&&m.sessions===suite.sessions));
 assert.ok(suite.models.every(m=>Number.isFinite(m.totalReturn)));
 const pair=runComparison(DEFAULT_MARKET,defaultConfig('V2'),defaultConfig('V3'));
 assert.ok(Math.abs(suite.models.find(m=>m.strategy==='V2').totalReturn-experimentStats(pair.a).totalReturn)<1e-12);
 assert.ok(Math.abs(suite.models.find(m=>m.strategy==='V3').totalReturn-experimentStats(pair.b).totalReturn)<1e-12);
});
test('scenario comparisons explicitly use separate market observations and corresponding indexes',()=>{
 const x=research.runScenarioComparison(DEFAULT_MARKET,defaultConfig('V1'),'mixed','stress');
 assert.equal(x.commonMarket,false);
 assert.deepEqual(x.runs.map(r=>r.scenario),['mixed','stress']);
 assert.notEqual(x.runs[0].smiReturn,x.runs[1].smiReturn);
 assert.equal(x.runs[0].start,x.runs[1].start);
 assert.throws(()=>research.runScenarioComparison(DEFAULT_MARKET,defaultConfig('V1'),'mixed','mixed'),/different/i);
});
test('findings reconcile all reported deltas and trailing inactive sessions with execution evidence',()=>{
 const r=runComparison(DEFAULT_MARKET,defaultConfig('V1'),defaultConfig('V2')),f=research.experimentFindings(r);
 const a=experimentStats(r.a),b=experimentStats(r.b);
 assert.equal(f.deltas.totalReturn,b.totalReturn-a.totalReturn);
 assert.equal(f.deltas.cost,b.cost-a.cost);
 assert.equal(f.deltas.exposure,b.exposure-a.exposure);
 assert.equal(f.deltas.trades,b.trade.count-a.trade.count);
 assert.equal(f.trailing.a.sessions,128);
 assert.equal(f.trailing.a.riskOff,128);
 assert.equal(f.trailing.a.horizonBlocked,0);
 assert.equal(f.identicalWealth,true);
 assert.ok(f.messages.some(m=>m.text.includes('128')&&m.text.includes('risk-off')));
 const trend=research.experimentFindings(runComparison({...DEFAULT_MARKET,scenario:'trend'},defaultConfig('V1'),defaultConfig('V2')));
 assert.equal(trend.trailing.a.sessions,4);
 assert.equal(trend.trailing.a.horizonBlocked,6);
});
test('unavailable ratios remain null in the findings',()=>{
 const r=runComparison(DEFAULT_MARKET,defaultConfig('V1'),defaultConfig('V2'));
 for(const run of [r.a,r.b]){run.equity=run.equity.map(x=>({...x,daily_return:0,equity:run.config.capital}));run.trades=[];}
 assert.equal(research.experimentFindings(r).deltas.sharpe,null);
});
test('all guided configurations execute using their declared models and shared assumptions',()=>{
 for(const guide of research.GUIDED_EXPERIMENTS){
  const cfg=research.guidedConfiguration(guide.id),r=runComparison(cfg.marketConfig,cfg.a,cfg.b);
  assert.deepEqual([r.a.config.strategy,r.b.config.strategy],guide.pair);
  assert.equal(r.a.equity[0].date,r.b.equity[0].date);
  assert.ok(Number.isFinite(experimentStats(r.a).totalReturn)&&Number.isFinite(experimentStats(r.b).totalReturn));
  assert.equal(r.marketConfig.seed,DEFAULT_MARKET.seed);
 }
});
test('all nine historical model notes have methodology and non-executable gates lack launch actions',async()=>{
 const {MODEL_RESEARCH}=await import('../showcase/portable-src/model-notes.mjs');
 assert.equal(Object.keys(MODEL_RESEARCH).length,9);
 const ids=new Set(research.GUIDED_EXPERIMENTS.map(g=>g.id));
 for(const [model,note] of Object.entries(MODEL_RESEARCH)){
  for(const key of ['objective','method','change','intuition','evidence','limitations','source'])assert.ok(note[key],model+' missing '+key);
  if(['V4','V5'].includes(model))assert.equal(note.guide,undefined);
  else assert.ok(ids.has(note.guide),model+' launch guide missing');
 }
});
