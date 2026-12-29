import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultConfig, generateMarket, buildFactors, rankScores, simulate, runComparison, candidateDiagnostics, validateConfig, rollingRisk, blockBootstrap, experimentExport, experimentStats, rankInformationCoefficients, breakEvenCost} from '../src/content/dashboard/research-engine.mjs';

const near=(actual,expected,tolerance=1e-8)=>assert.ok(Math.abs(actual-expected)<tolerance,`${actual} != ${expected}`);
const signal=(symbol, ranks)=>({symbol,momentum:ranks[0],pullback:ranks[1],reversal:ranks[2],volume:ranks[3],eligible:true,regime:'Risk-on',breadth:.75});
const bar=(open,close)=>({open,close,high:Math.max(open,close)+1,low:Math.min(open,close)-1,volume:1000000});
const microMarket={dates:['2020-01-01','2020-01-02','2020-01-03','2020-01-06'],start:1,symbols:['A','B'],bars:{A:[bar(90,91),bar(100,104),bar(105,110),bar(112,113)],B:[bar(100,100),bar(100,99),bar(99,100),bar(100,100)]},benchmark:[100,101,102,103]};
const factors=[ [signal('A',[1,1,.5,.5]),signal('B',[.9,.89,1,1])], [signal('A',[1,1,1,1])], [signal('B',[1,1,1,1])], [] ];

test('V1 and V2 implement frozen rank score and interaction penalty',()=>{
 const s=signal('A',[.95,.92,.6,.8]);
 near(rankScores(s,defaultConfig('V1')),.45*.95+.20*.92+.20*.6+.15*.8);
 near(rankScores(s,defaultConfig('V2')),rankScores(s,defaultConfig('V1'))-.075);
 near(rankScores(signal('B',[.95,.89,.6,.8]),defaultConfig('V2')),rankScores(signal('B',[.95,.89,.6,.8]),defaultConfig('V1')));
});
test('signal close enters next open, exits after entry-inclusive hold, and deducts both fill costs',()=>{
 const cfg={...defaultConfig('V1'),capital:10000,slots:1,maxEntries:1,allocation:1,hold:2,slippageBps:10,commissionBps:5};
 const chosen=[[signal('A',[1,1,1,1])],[],[],[]];
 const result=simulate(microMarket,chosen,cfg);
 assert.equal(result.trades[0].signal_date,'2020-01-01');assert.equal(result.trades[0].entry_date,'2020-01-02');assert.equal(result.trades[0].exit_date,'2020-01-03');
 const shares=10000/(100*1.0015),proceeds=shares*110*.9985;
 near(result.trades[0].shares,shares);near(result.trades[0].exit_proceeds,proceeds);near(result.equity.at(-1).equity,proceeds);
 near(result.equity[0].equity,shares*104);near(result.equity[0].cash,0);
});
test('entry capacity is checked at open and active symbols are excluded without backfill',()=>{
 const cfg={...defaultConfig('V1'),capital:10000,slots:1,maxEntries:1,allocation:1,hold:2};
 const result=simulate(microMarket,factors,cfg);
 assert.equal(result.trades.length,1);assert.ok(result.equity.every(r=>r.positions<=1&&r.cash>=-1e-8));
 assert.equal(result.equity.at(-1).positions,0);
});
test('market generator preserves OHLCV, common calendar, deterministic seed and scenario sensitivity',()=>{
 const cfg={seed:19,scenario:'mixed',sessions:260,symbolCount:24};
 const a=generateMarket(cfg),b=generateMarket(cfg),c=generateMarket({...cfg,scenario:'stress'});
 assert.deepEqual(a,b);assert.notDeepEqual(a.benchmark,c.benchmark);
 assert.equal(a.dates.length,460);assert.equal(a.symbols.length,24);
 for(const symbol of a.symbols)for(const r of a.bars[symbol])assert.ok(r.low<=Math.min(r.open,r.close)&&r.high>=Math.max(r.open,r.close)&&r.low>0&&r.volume>0);
});
test('features are backward-only, actual close returns and percentile ranks',()=>{
 const market=generateMarket({seed:21,scenario:'mixed',sessions:260,symbolCount:24});
 const a=buildFactors(market),i=230,s=market.symbols[0],original=a[i].find(r=>r.symbol===s);
 assert.ok(original);near(original.momentum63,market.bars[s][i].close/market.bars[s][i-63].close-1);
 const changed=structuredClone(market);changed.bars[s][i+1].close*=10;
 assert.deepEqual(buildFactors(changed)[i],a[i]);
 const diagnostic=candidateDiagnostics(market,a);
 const r=diagnostic.find(d=>d.date===market.dates[i]&&d.sample===s);
 if(r)near(r.fwd_5,market.bars[s][i+5].close/market.bars[s][i].close-1);
});
test('controlled experiments share observations and are sensitive to costs and capital',()=>{
 const marketConfig={seed:19,scenario:'mixed',sessions:260,symbolCount:48};
 const a=defaultConfig('V1'),b={...a,capital:2*a.capital,slippageBps:30};
 const comparison=runComparison(marketConfig,a,b);
 assert.ok(comparison.a.trades.length>0);assert.deepEqual(comparison.a.equity.map(r=>r.date),comparison.b.equity.map(r=>r.date));
 near(comparison.a.equity[0].benchmark/a.capital,comparison.b.equity[0].benchmark/b.capital);
 assert.ok(comparison.b.equity.at(-1).equity/b.capital < comparison.a.equity.at(-1).equity/a.capital);
 assert.deepEqual(runComparison(marketConfig,a,b),comparison);
 for(const result of [comparison.a,comparison.b]){
  const close=result.equity.at(-1).equity,base=result.config.capital;
  near(close,base+result.trades.reduce((sum,t)=>sum+t.pnl,0),.001);
  near(close,base*result.equity.reduce((acc,r)=>acc*(1+r.daily_return),1),.001);
  assert.ok(result.equity.every(r=>r.cash>=-1e-7&&r.exposure>=0&&r.exposure<=1&&r.positions<=result.config.slots));
 }
});
test('configuration refuses invalid sizing, unknown models and unnormalized weights',()=>{
 assert.throws(()=>validateConfig({...defaultConfig('V1'),capital:0}),/capital/i);
 assert.throws(()=>validateConfig({...defaultConfig('V1'),strategy:'V4'}),/strategy/i);
 assert.throws(()=>validateConfig({...defaultConfig('V1'),weights:[1,1,1,1]}),/weights/i);
});
test('rolling correlation and beta have independent closed-form answers; bootstrap reproducible',()=>{
 const rows=[{date:'a',daily_return:.02,benchmark_return:.01},{date:'b',daily_return:-.02,benchmark_return:-.01},{date:'c',daily_return:.04,benchmark_return:.02}];
 const risk=rollingRisk(rows,3);assert.equal(risk[0].beta,null);near(risk[2].beta,2);near(risk[2].correlation,1);
 const result=blockBootstrap([.01,-.02,.03,.01],7,2,20);
 assert.deepEqual(result,blockBootstrap([.01,-.02,.03,.01],7,2,20));assert.equal(result.length,20);
 assert.ok(result.every(r=>Number.isFinite(r.endingReturn)));
});
test('synthetic export carries configuration, explicit classification and displayed results',()=>{
 const compared=runComparison({seed:19,scenario:'mixed',sessions:260,symbolCount:24},defaultConfig('V1'),defaultConfig('V2'));
 const exported=experimentExport(compared);
 assert.equal(exported.classification,'synthetic');assert.deepEqual(exported.experiments[0].config,compared.a.config);
 assert.equal(exported.experiments[0].equity.at(-1).equity,compared.a.equity.at(-1).equity);
 assert.equal(exported.experiments[1].trades.length,compared.b.trades.length);
});
test('initial capital date preserves the prior close in CAGR elapsed time',()=>{
 const result=simulate(microMarket,[[signal('A',[1,1,1,1])],[],[],[]],{...defaultConfig('V1'),capital:10000,slots:1,maxEntries:1,allocation:1,hold:2,slippageBps:0});
 assert.equal(result.equity[0].initial_date,'2020-01-01');
 const stats=experimentStats(result);near(stats.cagr,(1.1)**(365.25/5)-1,.000001);
});
test('factor rank IC uses equal daily rank correlation and excludes small cross sections',()=>{
 const rows=Array.from({length:5},(_,i)=>({date:'2021-01-04',momentum:i/5,fwd_5:i}));
 rows.push(...Array.from({length:4},(_,i)=>({date:'2021-01-05',momentum:i/5,fwd_5:-i})));
 const [value]=rankInformationCoefficients(rows,['momentum'],5);near(value.value,1);assert.equal(value.days,1);
 near(breakEvenCost([{gross_return:.02}]),10000*.02/2.02);assert.equal(breakEvenCost([{gross_return:-.01}]),null);
});
