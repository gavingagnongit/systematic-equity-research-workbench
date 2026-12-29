import {test} from 'node:test';
import assert from 'node:assert/strict';
import {portfolioStats, correlation, annualReturns} from '../src/content/dashboard/analytics.mjs';
import {rankInformationCoefficients, rollingRisk, pairedBootstrap, simulate, defaultConfig, fitWalkForward, buildFactors, generateMarket} from '../src/content/dashboard/research-engine.mjs';
import {rankSignals} from '../src/content/dashboard/strategy.mjs';
import * as configuration from '../src/content/dashboard/experiment-config.mjs';
const {restoredDraft,defaults,configDocument,inputFingerprint}=configuration;

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-10,`${actual} != ${expected}`);
const flatRows=[.1,.1,.1].map((daily_return,i)=>({date:`2022-01-0${i+3}`,daily_return,benchmark_return:.1,equity:100*1.1**(i+1),exposure:1}));

test('constant nonzero returns and constant factor ranks have undefined correlations and risk ratios',()=>{
 const stats=portfolioStats(flatRows,100,'2022-01-02');
 assert.equal(stats.volatility,0);assert.equal(stats.sharpe,null);assert.equal(stats.beta,null);assert.equal(stats.correlation,null);
 const risk=rollingRisk(flatRows,3).at(-1);assert.equal(risk.volatility,0);assert.equal(risk.sharpe,null);assert.equal(risk.beta,null);
 assert.equal(correlation(flatRows,'daily_return','benchmark_return'),null);
 const rank=rankInformationCoefficients(Array.from({length:7},()=>({date:'2022-01-03',momentum:1,fwd_5:1})),['momentum'])[0];
 assert.deepEqual(rank,{factor:'momentum',value:null,days:0});
});

test('cash-only beta is zero even though correlation and Sharpe are undefined',()=>{
 const rows=flatRows.map((row,i)=>({...row,equity:100,daily_return:0,benchmark_return:[.02,-.01,.03][i]}));
 const stats=portfolioStats(rows,100);assert.equal(stats.beta,0);assert.equal(stats.correlation,null);assert.equal(stats.sharpe,null);
 near(stats.trackingError,Math.sqrt(252*(.0004333333333333333)));
});

test('missing marked equity or daily returns cannot manufacture risk metrics or period returns',()=>{
 const rows=[{...flatRows[0],equity:110},{...flatRows[1],equity:null,daily_return:null},{...flatRows[2],equity:99,daily_return:-.1}];
 const stats=portfolioStats(rows,100);near(stats.totalReturn,-.01);assert.equal(stats.maxDrawdown,null);assert.equal(stats.drawdownDuration,null);assert.equal(stats.volatility,null);assert.equal(stats.sharpe,null);assert.equal(stats.beta,null);
 const endMissing=[...rows.slice(0,2),{...rows[2],equity:null}];
 assert.equal(portfolioStats(endMissing,100).totalReturn,null);assert.equal(annualReturns(endMissing,100)[0].value,null);
});

test('paired bootstrap refuses mismatched dates or missing paired returns',()=>{
 const comparison={marketConfig:{seed:1},a:{equity:flatRows},b:{equity:flatRows.map(r=>({...r}))}};
 const mismatch={...comparison,b:{equity:flatRows.map((r,i)=>({...r,date:i===1?'2022-02-04':r.date}))}};
 assert.throws(()=>pairedBootstrap(mismatch,2,10),/align|date/i);
 const missing={...comparison,b:{equity:flatRows.map((r,i)=>({...r,daily_return:i===1?null:.1}))}};
 assert.throws(()=>pairedBootstrap(missing,2,10),/return|complete/i);
 const valid=pairedBootstrap(comparison,2,10);assert.equal(valid.a.length,10);near(valid.difference.median,0);
});

test('same-open duplicate symbol cannot spend cash twice or overwrite a position',()=>{
 const dates=['2022-01-03','2022-01-04','2022-01-05'];
 const market={dates,start:1,symbols:['A'],bars:{A:dates.map(()=>({open:10,close:10}))},benchmark:[100,100,100]};
 const signal={symbol:'A',eligible:true,regime:'Risk-on',momentum:1,pullback:1,reversal:1,volume:1};
 const result=simulate(market,[[signal,signal],[],[]],{...defaultConfig('V1'),capital:100,allocation:.5,slots:2,maxEntries:2,hold:1,slippageBps:0});
 assert.equal(result.orders[0].filled,1);assert.equal(result.orders[0].activeBlocked,1);assert.equal(result.trades.length,1);near(result.equity.at(-1).equity,100);
});

test('malformed import has an actionable schema error instead of a JavaScript exception',()=>{
 assert.throws(()=>restoredDraft(null),/configuration/i);
 assert.throws(()=>restoredDraft({classification:'synthetic',schemaVersion:1}),/configuration/i);
 const valid=configDocument(defaults());assert.throws(()=>restoredDraft({...valid,a:null}),/configuration/i);
});

test('walk-forward fitting uses completed five-session labels including the source cutoff day',()=>{
 const dates=[];for(let day=new Date('2020-01-01Z');day<=new Date('2022-02-01Z');day.setUTCDate(day.getUTCDate()+1))if(![0,6].includes(day.getUTCDay()))dates.push(day.toISOString().slice(0,10));
 const symbols=['A','B','C','D','E'],bars=Object.fromEntries(symbols.map(s=>[s,dates.map(()=>({close:100}))])),factors=dates.map(()=>[]);
 for(const date of ['2020-06-01','2021-12-21','2021-12-22']){
  const index=dates.indexOf(date);
  factors[index]=symbols.map((symbol,i)=>({symbol,eligible:true,regime:'Risk-off',momentum:(i+1)/5,pullback:(5-i)/5,reversal:(i+1)/5,volume:(i+1)/5}));
  symbols.forEach((s,i)=>{bars[s][index+5].close=100+i;});
 }
 const market={dates,start:0,symbols,bars};const length=dates.indexOf('2022-01-05')+1;
 const truncated={...market,dates:dates.slice(0,length),bars:Object.fromEntries(symbols.map(s=>[s,bars[s].slice(0,length)]))};
 const first=fitWalkForward(truncated,factors.slice(0,length))[0];
 assert.equal(first?.candidates,15);first.weights.forEach((v,i)=>near(v,[.25,-.25,.25,.25][i]));
 assert.deepEqual(first,fitWalkForward(market,factors)[0]);
});

test('setup ties use source-style ascending first rank across assigned setups before C restriction',()=>{
 const signal=(symbol,momentum,pullback,reversal,volume)=>({symbol,eligible:true,regime:'Risk-on',momentum,pullback,reversal,volume});
 const rows=[signal('A',.5,.5,.3,.7),signal('Z',.5,.5,.3,.7),signal('B',.9,.7,.3,.7)];
 const broad=rankSignals(rows,defaultConfig('V6'));const narrow=rankSignals(rows,defaultConfig('V7'));
 assert.deepEqual(broad.map(row=>[row.symbol,row.setup,row.hold]),[['B','A',2],['Z','C',3],['A','C',3]]);
 assert.deepEqual(narrow.map(row=>[row.symbol,row.score]),broad.filter(row=>row.setup==='C').map(row=>[row.symbol,row.score]));
 near(broad[1].score,2+.001*2/3);
});

test('incomplete price history is excluded then recovers after a complete 200-session window',()=>{
 const dates=Array.from({length:410},(_,i)=>String(i)),bars={A:dates.map(()=>({close:100,volume:100000})),B:dates.map(()=>({close:100,volume:100000}))};
 bars.A[100].close=NaN;
 const features=buildFactors({dates,symbols:['A','B'],bars});
 assert.deepEqual(features[199].map(r=>r.symbol),['B']);
 assert.deepEqual(features[299].map(r=>r.symbol),['B']);
 assert.deepEqual(features[300].map(r=>r.symbol),['A','B']);
 assert.ok(features[300].every(r=>Number.isFinite(r.adv)&&Number.isFinite(r.sma100)));
});

test('completed result status cannot become current when a different draft is saved or imported',()=>{
 const draft=defaults(),completed=inputFingerprint(draft);
 assert.equal(configuration.completedExperimentState(draft,completed,false).current,true);
 draft.market.seed='202';
 const stale=configuration.completedExperimentState(draft,completed,false);
 assert.equal(stale.current,false);assert.match(stale.message,/previous completed/i);
 assert.equal(configuration.completedExperimentState(draft,completed,true).current,false);
 draft.market.seed='';assert.equal(configuration.completedExperimentState(draft,completed,false).current,false);
});

test('scenario fingerprint includes both market choices and A settings, independently of account B',()=>{
 const draft=defaults(),first=configuration.scenarioFingerprint(draft,'mixed','stress');
 draft.b.capital='90000';assert.equal(configuration.scenarioFingerprint(draft,'mixed','stress'),first);
 assert.notEqual(configuration.scenarioFingerprint(draft,'trend','stress'),first);
 draft.a.slippageBps='25';assert.notEqual(configuration.scenarioFingerprint(draft,'mixed','stress'),first);
});

test('missing execution mark is rejected, rather than converted into a zero-price exit',()=>{
 const dates=['2022-01-03','2022-01-04','2022-01-05'];
 const market={dates,start:1,symbols:['A'],bars:{A:[{open:10,close:10},{open:10,close:10},{open:10,close:null}]},benchmark:[100,100,100]};
 const signal={symbol:'A',eligible:true,regime:'Risk-on',momentum:1,pullback:1,reversal:1,volume:1};
 assert.throws(()=>simulate(market,[[signal],[],[]],{...defaultConfig('V1'),hold:2}),/price|mark/i);
});

test('five-session stressed ledger agrees with an independent rational-arithmetic example',()=>{
 const dates=['2022-01-03','2022-01-04','2022-01-05','2022-01-06','2022-01-07','2022-01-10'];
 const bars={A:[[100,100],[100,120],[100,110],[100,100],[100,100],[100,100]],B:[[50,50],[50,45],[50,60],[50,50],[50,50],[50,50]],C:[[80,80],[80,80],[80,80],[80,40],[40,32],[40,40]],D:[[100,100],[100,100],[100,100],[100,100],[100,200],[200,120]]};
 const market={dates,start:1,symbols:Object.keys(bars),bars:Object.fromEntries(Object.entries(bars).map(([s,values])=>[s,values.map(([open,close])=>({open,close}))])),benchmark:Array(dates.length).fill(100)};
 const signal=symbol=>({symbol,eligible:true,regime:'Risk-on',momentum:1,pullback:1,reversal:1,volume:1});
 // A/B consume all cash on day 1; C enters day 3, D on day 4 with remaining capital.
 const factors=[['A','B'],['A','C'],['C'],['D'],['A'],[]].map(names=>names.map(signal));
 const result=simulate(market,factors,{...defaultConfig('V1'),capital:1000,slots:2,maxEntries:2,allocation:.8,hold:2,slippageBps:500,commissionBps:500});
 const expected=[10500/11,10350/11,64170/121,71208/121,52164/121];
 result.equity.forEach((row,i)=>near(row.equity,expected[i]));
 near(result.trades.reduce((s,t)=>s+t.pnl,0),52164/121-1000);
 near(result.equity[0].concentration,25/49);near(result.equity[0].largest_weight,4/7);
 assert.equal(result.equity.at(-1).positions,0);
});

test('independent hand-calculated return, drawdown, relative risk and compounding references',()=>{
 const rows=[['2021-12-31',110,.1,.02],['2022-01-03',88,-.2,-.03],['2022-01-04',99,.125,.05]].map(([date,equity,daily_return,benchmark_return])=>({date,equity,daily_return,benchmark_return,exposure:.5}));
 const s=portfolioStats(rows,100,'2021-12-30');
 near(s.totalReturn,-.01);near(s.cagr,Math.pow(.99,365.25/5)-1);near(s.maxDrawdown,-.2);assert.equal(s.drawdownDuration,2);
 near(s.volatility,Math.sqrt(252*(.1**2+.2**2+.125**2-3*(.025/3)**2)/2));
 near(s.beta,4.260204081632653);near(s.correlation,.9520036407122583);near(s.exposure,.5);
 const annual=annualReturns(rows,100);near(annual[0].value,.1);near(annual[1].value,-.1);
 const paired={marketConfig:{seed:1},a:{equity:rows.slice(0,2)},b:{equity:rows.slice(0,2).map((r,i)=>({...r,daily_return:i?-.1:.2}))}};
 const boot=pairedBootstrap(paired,2,20);
 for(const r of boot.a){near(r.endingReturn,-.12);near(r.maxDrawdown,-.2);}
 for(const r of boot.b){near(r.endingReturn,.08);near(r.maxDrawdown,-.1);}
 near(boot.difference.median,.2);near(boot.difference.positive,1);
});

test('future shocks cannot alter past features, training or decisions for any executable strategy',()=>{
 const market=generateMarket({seed:86117,scenario:'mixed',sessions:1050,symbolCount:48});
 const cutoff='2023-01-02',index=market.dates.indexOf(cutoff),changed=structuredClone(market);
 for(const symbol of changed.symbols)for(let i=index;i<changed.dates.length;i++){
  const row=changed.bars[symbol][i];for(const field of ['open','high','low','close'])row[field]*=i%2?2:.5;row.volume*=4;
 }
 const factors=buildFactors(market),newFactors=buildFactors(changed);
 assert.deepEqual(newFactors.slice(0,index),factors.slice(0,index));
 const originalWeights=fitWalkForward(market,factors),updatedWeights=fitWalkForward(changed,newFactors);
 assert.deepEqual(updatedWeights.filter(r=>r.year<=2023),originalWeights.filter(r=>r.year<=2023));
 const weights=Object.fromEntries(originalWeights.map(row=>[row.year,row.weights])),newWeights=Object.fromEntries(updatedWeights.map(row=>[row.year,row.weights]));
 const start=market.dates.indexOf('2022-01-04');
 for(const model of ['V1','V2','V2a','V3','Hybrid','V6','V7']){
  const a=simulate({...market,start},factors,defaultConfig(model),weights),b=simulate({...changed,start},newFactors,defaultConfig(model),newWeights);
  for(const key of ['equity','orders'])assert.deepEqual(a[key].filter(row=>row.date<cutoff),b[key].filter(row=>row.date<cutoff),model+' '+key);
  assert.deepEqual(a.trades.filter(row=>row.exit_date<cutoff),b.trades.filter(row=>row.exit_date<cutoff),model+' trades');
 }
});
