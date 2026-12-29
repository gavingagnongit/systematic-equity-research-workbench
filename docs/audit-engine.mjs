/** Independent synthetic ledger reconciliation and post-remediation experiment evidence.
 * Run from project root: node docs/audit-engine.mjs > docs/audit-engine.json
 */
import assert from 'node:assert/strict';
import {generateMarket,buildFactors,simulate,defaultConfig,runComparison,runPortfolioSuite,experimentStats,ENGINE_VERSION} from '../src/content/dashboard/research-engine.mjs';
import {GUIDED_EXPERIMENTS,guidedConfiguration,runAllModels,runScenarioComparison,experimentFindings} from '../src/content/dashboard/research-communication.mjs';
import {DEFAULT_MARKET} from '../src/content/dashboard/experiment-config.mjs';
import {MARKET_SCENARIOS} from '../src/content/dashboard/market.mjs';

const models=['V1','V2','V2a','V3','Hybrid','V6','V7'];
const counts={runs:0,marks:0,trades:0};
const residual={cash:0,nav:0,shares:0,pnl:0,cost:0,compound:0,exposure:0,largestWeight:0,concentration:0};
function check(key,actual,expected,tolerance=1e-6){
 const error=Math.abs(actual-expected);residual[key]=Math.max(residual[key],error);
 assert.ok(error<=tolerance,`${key}: ${actual} versus ${expected}`);
}
function reconcile(market,run){
 counts.runs++;counts.marks+=run.equity.length;counts.trades+=run.trades.length;
 const {config,trades,equity,orders}=run,fee=(config.slippageBps+config.commissionBps)/10000;
 const indexed=new Map(market.dates.map((date,i)=>[date,i]));
 const entries=new Map(),exits=new Map();
 for(const trade of trades){
  for(const [book,date] of [[entries,trade.entry_date],[exits,trade.exit_date]]){
   if(!book.has(date))book.set(date,[]);book.get(date).push(trade);
  }
  const i=indexed.get(trade.entry_date),j=indexed.get(trade.exit_date);
  assert.equal(i,indexed.get(trade.signal_date)+1);assert.equal(j-i+1,trade.hold);
  const open=market.bars[trade.symbol][i].open,close=market.bars[trade.symbol][j].close;
  const shares=trade.entry_notional/(open*(1+fee)),proceeds=shares*close*(1-fee);
  check('shares',trade.shares,shares);check('pnl',trade.pnl,proceeds-trade.entry_notional);
  check('cost',trade.cost_dollars,shares*fee*(open+close));
 }
 let cash=config.capital,previous=config.capital,compounded=config.capital,totalPnl=0;
 const held=new Map();
 for(let k=0;k<equity.length;k++){
  const row=equity[k],date=row.date,i=indexed.get(date),order=orders[k];
  const marks=(field)=>[...held].map(([s,p])=>p.shares*market.bars[s][i][field]);
  const openNav=cash+marks('open').reduce((a,b)=>a+b,0);
  const fills=(entries.get(date)??[]).sort((a,b)=>Number(a.trade_id.split('-').at(-1))-Number(b.trade_id.split('-').at(-1)));
  assert.equal(fills.length,order.filled);assert.equal(order.selected.length,order.filled+order.activeBlocked+order.capacityBlocked+order.horizonBlocked+order.cashBlocked);
  for(let j=0;j<fills.length;j++){
   const t=fills[j];assert.ok(!held.has(t.symbol));
   const target=Math.min(openNav*config.allocation,cash/(fills.length+order.cashBlocked-j));
   const shares=target/(market.bars[t.symbol][i].open*(1+fee));
   check('cash',t.entry_notional,target);check('shares',t.shares,shares);
   cash-=target;held.set(t.symbol,{shares,target});
  }
  assert.equal(row.intraday_positions,held.size);assert.ok(held.size<=config.slots);
  for(const t of exits.get(date)??[]){
   const active=held.get(t.symbol);assert.ok(active);
   const proceeds=active.shares*market.bars[t.symbol][i].close*(1-fee);
   cash+=proceeds;totalPnl+=proceeds-active.target;held.delete(t.symbol);
  }
  const values=marks('close'),invested=values.reduce((a,b)=>a+b,0),nav=cash+invested;
  assert.ok(cash>=-1e-7);assert.equal(row.positions,held.size);
  check('cash',row.cash,cash);check('nav',row.equity,nav);check('exposure',row.exposure,invested/nav,1e-9);
  check('largestWeight',row.largest_weight,Math.max(0,...values)/nav,1e-9);
  check('concentration',row.concentration,invested?values.reduce((sum,v)=>sum+(v/invested)**2,0):0,1e-9);
  assert.ok(Math.abs(row.daily_return-(nav/previous-1))<1e-9);
  previous=nav;compounded*=1+row.daily_return;
 }
 assert.equal(held.size,0);check('compound',compounded,previous);check('pnl',config.capital+totalPnl,previous);
}

// Predetermined grid. Same model rules under cash pressure and 30/1000 bps costs.
for(const scenario of MARKET_SCENARIOS)for(const seed of [7,2026]){
 const small=seed===7,market=generateMarket({seed,scenario,sessions:260,symbolCount:small?24:48}),factors=buildFactors(market);
 for(const model of models.filter(m=>!['V3','Hybrid'].includes(m)))reconcile(market,simulate(market,factors,{...defaultConfig(model),capital:small?10000:1000000,allocation:.6,slots:3,maxEntries:3,slippageBps:small?30:500,commissionBps:small?0:500}));
}
const ordinary={counts:{...counts},maximumAbsoluteResidual:{...residual}};
for(const config of [DEFAULT_MARKET,{...DEFAULT_MARKET,scenario:'trend',seed:2026,sessions:1040,symbolCount:72}]){
 const market=generateMarket(config),suite=runPortfolioSuite(config,models.map(defaultConfig));
 for(const run of suite.runs)reconcile(market,run);
 assert.ok(suite.runs.every(run=>run.equity[0].date===suite.runs[0].equity[0].date&&run.equity.at(-1).date===suite.runs[0].equity.at(-1).date));
}
const guided=GUIDED_EXPERIMENTS.map(guide=>{
 const config=guidedConfiguration(guide.id),comparison=runComparison(config.marketConfig,config.a,config.b);
 return {id:guide.id,config,summary:[comparison.a,comparison.b].map(run=>({strategy:run.config.strategy,...experimentStats(run)})),findings:experimentFindings(comparison)};
});
console.log(JSON.stringify({classification:'synthetic',engineVersion:ENGINE_VERSION,audit:'Independent cash, shares and marks reconstructed from synthetic OHLC and fills. No historical data.',ordinary,combined:{counts,maximumAbsoluteResidual:residual},guided,allModels:runAllModels(DEFAULT_MARKET),scenarioStudy:runScenarioComparison(DEFAULT_MARKET,defaultConfig('V1'),'mixed','stress')},null,2));
