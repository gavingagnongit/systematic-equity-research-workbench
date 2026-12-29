import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultConfig,runComparison,generateMarket,experimentStats,rollingRisk} from '../src/content/dashboard/research-engine.mjs';
import {selectSignals} from '../src/content/dashboard/strategy.mjs';
import {portfolioStats} from '../src/content/dashboard/analytics.mjs';
import {defaults,configDocument,restoredDraft} from '../src/content/dashboard/experiment-config.mjs';

test('V6 priority, frozen horizons and V7 filtering after priority assignment',()=>{
 const base={eligible:true,regime:'Risk-on',breadth:.7};
 const a={...base,symbol:'A',momentum:.85,pullback:.7,reversal:.3,volume:.7};
 const b={...base,symbol:'B',momentum:.5,pullback:.3,reversal:.3,volume:.5};
 const c={...base,symbol:'C',momentum:.5,pullback:.3,reversal:.3,volume:.7};
 const list=selectSignals([b,c,a],{...defaultConfig('V6'),maxEntries:3});
 assert.deepEqual(list.map(r=>[r.symbol,r.setup,r.hold]),[['A','A',2],['C','C',3],['B','B',3]]);
 assert.deepEqual(selectSignals([b,c,a],defaultConfig('V7')).map(r=>r.symbol),['C']);
});
test('setup strategies execute frozen horizon and reconcile ending cash',()=>{
 const cfg={seed:19,scenario:'mixed',sessions:520,symbolCount:48};
 const comparison=runComparison(cfg,defaultConfig('V6'),defaultConfig('V7'));
 for(const result of [comparison.a,comparison.b]){
  assert.ok(result.trades.length>0);
  assert.ok(result.trades.every(t=>t.hold===(t.setup==='A'?2:3)));
  assert.ok(Math.abs(result.equity.at(-1).equity-result.config.capital-result.trades.reduce((s,t)=>s+t.pnl,0))<1e-6);
 }
 assert.ok(comparison.b.trades.every(t=>t.setup==='C'));
});
test('market scales and start session survive roundtrip, shift observations and align execution',()=>{
 const draft=defaults(); Object.assign(draft.market,{driftScale:1.5,volatilityScale:1.3,correlationScale:.4,startSession:50});
 const saved=configDocument(draft);
 assert.equal(restoredDraft(saved).market.startSession,50);
 const {marketConfig,a,b}=saved;
 const m=generateMarket(marketConfig);
 assert.notDeepEqual(m.benchmark,generateMarket({...marketConfig,driftScale:1}).benchmark);
 const result=runComparison(marketConfig,a,b);
 assert.equal(result.a.equity.length,marketConfig.sessions-50);
 assert.equal(result.a.equity[0].date,result.b.equity[0].date);
 assert.equal(result.a.equity[0].date,m.dates[250]);
});
test('drawdown duration, tracking error and beta from independent arithmetic',()=>{
 const rows=[{date:'2020-01-02',equity:110,daily_return:.1,benchmark_return:.05},{date:'2020-01-03',equity:99,daily_return:-.1,benchmark_return:-.05},{date:'2020-01-06',equity:110,daily_return:1/9,benchmark_return:1/18}];
 const stats=portfolioStats(rows,100,'2020-01-01');
 assert.equal(stats.drawdownDuration,1);
 const d=rows.map(r=>r.daily_return-r.benchmark_return),mean=d.reduce((s,v)=>s+v,0)/3;
 assert.ok(Math.abs(stats.trackingError-Math.sqrt(d.reduce((s,v)=>s+(v-mean)**2,0)/2*252))<1e-10);
 assert.ok(Math.abs(stats.beta-2)<1e-10);
 assert.ok(Number.isFinite(rollingRisk(rows,3)[2].volatility));
});
test('walk-forward weights are fitted only on completed prior-year labels; comparison starts after training',()=>{
 const market={seed:19,scenario:'mixed',sessions:780,symbolCount:48};
 const result=runComparison(market,defaultConfig('V1'),defaultConfig('V3'));
 assert.ok(result.a.equity[0].date.startsWith('2022'));
 assert.deepEqual(result.a.equity.map(r=>r.date),result.b.equity.map(r=>r.date));
 assert.ok(result.b.trades.length>0);
 assert.ok(result.walkForwardWeights.every(r=>r.trainEnd<r.year&&Math.abs(r.weights.reduce((s,v)=>s+Math.abs(v),0)-1)<1e-8));
});
