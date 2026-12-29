import {test} from 'node:test';
import assert from 'node:assert/strict';
import {portfolioStats, alignedSeries, annualReturns, tradeStats, groupMeans, correlation, riskScenario, scopedTrades, costSensitivity} from '../src/content/dashboard/analytics.mjs';

const close = (actual, expected, tolerance=1e-9) => assert.ok(Math.abs(actual-expected)<tolerance, `${actual} != ${expected}`);
const row = (model,date,equity,daily_return,benchmark=equity) => ({model,date,equity,daily_return,benchmark,benchmark_return:daily_return,initial_equity:100,exposure:.25});
const data = [row('A','2021-12-30',100,0),row('A','2021-12-31',110,.1),row('A','2022-01-03',99,-.1),row('B','2021-12-31',100,0),row('B','2022-01-03',110,.1)];

test('aligned period intersects actual sessions and rebases to each prior closing value',()=>{
 const result=alignedSeries(data,['A','B'],'2021-12-30','2022-01-03',true);
 assert.deepEqual(result.dates,['2021-12-31','2022-01-03']);
 close(result.series.A[0].index,110);
 close(result.series.B[0].index,100);
 close(result.series.A[1].index,99);
 const empty=alignedSeries(data,['A','B'],'2021-12-30','2021-12-30',true);
 assert.equal(empty.dates.length,0);
});
test('missing internal common session prevents misleading daily risk measures',()=>{
 const uneven=[row('A','2022-01-03',100,0),row('A','2022-01-04',110,.1),row('A','2022-01-05',99,-.1),row('B','2022-01-03',100,0),row('B','2022-01-05',110,.1)];
 const result=alignedSeries(uneven,['A','B'],'2022-01-03','2022-01-05',true);
 assert.equal(result.incompleteCalendar,true);
 assert.equal(portfolioStats(result.series.A,100).volatility,null);
 assert.equal(portfolioStats(result.series.A,100).maxDrawdown,null);
 close(portfolioStats(result.series.A,100).totalReturn,-.01);
});
test('cost and horizon charts preserve numeric X values and stable cost arithmetic',()=>{
 const trade={gross_return:.1};
 const rows=costSensitivity([trade],7);
 assert.ok(rows.every(r=>typeof r.bps==='number'));
 close(rows.find(r=>r.bps===7).expectancy,1.1*(1-.0012)/(1+.0012)-1);
 assert.equal(costSensitivity([],7).find(r=>r.bps===7).expectancy,null);
});
test('portfolio metrics use initial base with peak and sample deviation',()=>{
 const result=portfolioStats(data.slice(0,3),100);
 close(result.totalReturn,-.01); close(result.maxDrawdown,-.1); close(result.volatility,Math.sqrt(.01*252)); close(result.sharpe,0); close(result.exposure,.25);
 assert.equal(portfolioStats([],100).totalReturn,null);
});
test('annual returns compound with prior close and partial-year boundaries',()=>{
 const annual=annualReturns(data.slice(0,3),100);
 close(annual[0].value,.1); close(annual[1].value,-.1);
});
test('trade measures preserve missing denominators and use closed trades by exit date',()=>{
 const trades=[{net_return:.1,exit_date:'2022-01-03',model:'A'},{net_return:-.05,exit_date:'2022-01-04',model:'A'},{net_return:0,exit_date:'2022-01-04',model:'A'}];
 const result=tradeStats(trades); close(result.expectancy,.05/3); close(result.profitFactor,2); close(result.winRate,1/3);
 assert.equal(tradeStats([trades[0]]).profitFactor,null);
 assert.equal(scopedTrades(trades,['A'],'2022-01-04','2022-01-04').length,2);
});
test('group mean and correlation retain actual denominators',()=>{
 const rows=[{key:'x',value:1,y:2},{key:'x',value:3,y:6},{key:'z',value:null,y:9}];
 const grouped=groupMeans(rows,'key','value'); close(grouped[0].value,2); assert.equal(grouped[0].count,2); assert.equal(grouped[1].value,null); close(correlation(rows,'value','y'),1);
});
test('risk scenario respects capacity, cash and roundtrip costs',()=>{
 const result=riskScenario({capital:100000,slots:10,allocation:20,entries:8,shock:-10,cost:5});
 assert.equal(result.positions,5); close(result.exposure,1); close(result.pnl,-10100); close(result.remainingCash,0);
});

