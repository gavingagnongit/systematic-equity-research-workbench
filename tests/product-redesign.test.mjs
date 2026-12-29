import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateMarket,runComparison,defaultConfig} from '../src/content/dashboard/research-engine.mjs';
import {configDocument,restoredDraft,defaults} from '../src/content/dashboard/experiment-config.mjs';

const cfg={seed:86117,scenario:'mixed',sessions:780,symbolCount:48};
test('versioned market retains the previous generator and its exact return',()=>{
 const result=runComparison({...cfg,generator:'legacy'},defaultConfig('V1'),defaultConfig('V2'));
 assert.equal(result.marketConfig.generator,'legacy');
 assert.equal(result.a.trades.length,235);
 assert.ok(Math.abs(result.a.equity.at(-1).equity/1e6-1-(-0.02546499784934031))<1e-12);
 const old=configDocument(defaults()); delete old.marketConfig.generator;
 assert.equal(restoredDraft(old).market.generator,'legacy');
});
test('multi-factor market has persistent regimes, sector membership, liquidity variability and consistent bars',()=>{
 const market=generateMarket(cfg);
 assert.equal(market.config.generator,'multifactor-v2');
 assert.deepEqual(market,generateMarket(cfg));
 assert.ok(new Set(Object.values(market.sectors)).size>=5);
 assert.ok(new Set(market.regimes).size>=5);
 for(const symbol of market.symbols){
  const bars=market.bars[symbol]; assert.equal(bars.length,market.dates.length);
  assert.ok(bars.every(b=>b.low>0&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close)&&Number.isInteger(b.volume)&&b.volume>0));
  assert.ok(new Set(bars.map(b=>b.volume)).size>bars.length*.8);
 }
 assert.deepEqual(market.bars,generateMarket({...cfg,startSession:20}).bars);
 const extended=generateMarket({...cfg,sessions:1000});
 assert.deepEqual(market.benchmark,extended.benchmark.slice(0,market.benchmark.length));
 assert.deepEqual(market.bars[market.symbols[0]],extended.bars[market.symbols[0]].slice(0,market.dates.length));
});
test('scenario presets produce distinct market paths without model-dependent generation',()=>{
 const paths=['mixed','trend','stress','range','rotation','execution'].map(scenario=>generateMarket({...cfg,scenario}).benchmark);
 assert.equal(new Set(paths.map(x=>JSON.stringify(x))).size,6);
});
test('entry diagnostics reconcile selections and actual filled trades',()=>{
 const result=runComparison(cfg,defaultConfig('V1'),defaultConfig('V2'));
 for(const run of [result.a,result.b]){
  assert.equal(run.orders.length,run.equity.length);
  assert.equal(run.orders.reduce((sum,row)=>sum+row.filled,0),run.trades.length);
  assert.ok(run.orders.every(r=>r.selected.length===r.filled+r.activeBlocked+r.horizonBlocked+r.capacityBlocked+r.cashBlocked));
 }
 const d=result.diagnostics;
 assert.equal(d.sessions,780);
 assert.equal(d.observations,780*48);
 assert.ok(d.candidates>=d.penaltyActivations);
 assert.equal(d.activeSelectionDays,d.identicalOrderedDays+d.differentOrderedDays);
 assert.equal(d.sameTradeSelections+d.onlyATrades,result.a.trades.length);
 assert.equal(d.sameTradeSelections+d.onlyBTrades,result.b.trades.length);
});
test('sector-relative idiosyncratic shocks retain long-horizon dispersion',()=>{
 const market=generateMarket(cfg);
 const sd=values=>{const avg=values.reduce((s,v)=>s+v,0)/values.length;return Math.sqrt(values.reduce((s,v)=>s+(v-avg)**2,0)/values.length);};
 const residual=Array.from({length:cfg.sessions},(_,i)=>{
  const j=market.start+i,returns=market.symbols.map(s=>Math.log(market.bars[s][j].close/market.bars[s][j-1].close));
  return returns.map((v,k)=>{const peers=returns.filter((_,l)=>market.sectors[market.symbols[l]]===market.sectors[market.symbols[k]]);return v-peers.reduce((s,x)=>s+x,0)/peers.length;});
 });
 const blocks=Array.from({length:Math.floor(cfg.sessions/63)},(_,i)=>market.symbols.map((_,j)=>residual.slice(i*63,(i+1)*63).reduce((s,r)=>s+r[j],0))).flat();
 assert.ok(sd(blocks)/(sd(residual.flat())*Math.sqrt(63))>.75,'excessively transitory innovations suppress long-window dispersion');
});
