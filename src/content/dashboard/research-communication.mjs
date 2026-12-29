/** Reproducible study presets and evidence-based descriptions. No historical returns. */
import {DEFAULT_MARKET} from './experiment-config.mjs';
import {defaultConfig,validateConfig} from './strategy.mjs';
import {runPortfolioSuite,experimentStats,ENGINE_VERSION} from './research-engine.mjs';
import {pct,num,integer,money} from './analytics.mjs';

export const GUIDED_EXPERIMENTS=[
 {id:'interaction',title:'Baseline vs factor interaction',pair:['V1','V2'],question:'Does penalizing simultaneous extreme momentum and pullback ranks change selection and simulated portfolio outcomes?'},
 {id:'nonlinear',title:'Linear vs nonlinear scoring',pair:['V1','V2a'],question:'How does folding the highest factor ranks affect selection compared with a linear rank score?'},
 {id:'adaptive',title:'Fixed vs adaptive weighting',pair:['V2','V3'],question:'How do fixed interaction-adjusted scores compare with annual weights fitted exclusively on prior labels?'},
 {id:'regime',title:'Regime-dependent selection',pair:['V3','Hybrid'],question:'What changes when risk-on sessions use frozen V2 and neutral sessions use adaptive V3?'},
 {id:'setups',title:'Broad vs restrictive setup selection',pair:['V6','V7'],question:'How does retaining only the already-assigned C setup affect activity, utilization and risk?'},
 {id:'cost',title:'Transaction cost sensitivity',pair:['V1','V1'],question:'How do 5 versus 50 basis points of slippage per side affect the same strategy on identical observations?'},
 {id:'scenario',title:'Market environment sensitivity',pair:['V1','V1'],question:'How does identical V1 configuration behave in the balanced and severe-drawdown environments? These are separately generated markets.'}
];
export const MODEL_CLASSES={V1:'Executable',V2a:'Exploratory execution',V2:'Executable',V3:'Executable walk-forward',Hybrid:'Executable regime hybrid',V6:'Retrospective setup execution',V7:'Retrospective setup execution'};
export function guidedConfiguration(id){
 const guide=GUIDED_EXPERIMENTS.find(g=>g.id===id);
 if(!guide)throw new Error('Unknown guided experiment.');
 const [a,b]=guide.pair.map(defaultConfig);
 return {classification:'synthetic',schemaVersion:1,engineVersion:ENGINE_VERSION,marketConfig:{...DEFAULT_MARKET},a,b:id==='cost'?{...b,slippageBps:50}:b};
}
function summarize(run){
 const stats=experimentStats(run);
 return {strategy:run.config.strategy,classification:MODEL_CLASSES[run.config.strategy],start:run.equity[0].date,end:run.equity.at(-1).date,sessions:run.equity.length,initialCapital:run.config.capital,hold:run.config.hold,...stats,smiReturn:stats.benchmarkReturn};
}

export function runAllModels(marketConfig){
 const strategyOrder=['V1','V2','V2a','V3','Hybrid','V6','V7'];
 const suite=runPortfolioSuite(marketConfig,strategyOrder.map(defaultConfig));
 const models=suite.runs.map(summarize),first=models[0];
 return {classification:'synthetic',engineVersion:ENGINE_VERSION,commonMarket:true,marketConfig:suite.marketConfig,start:first.start,end:first.end,sessions:first.sessions,models,assumptions:'Recovered default configuration: $1m, 10 slots, 2 new entries/day, 10% position allocation, 5 bps slippage per side and no commission. Model-specific holding periods and eligibility retained.'};
}

export function runScenarioComparison(marketConfig,strategyConfig,scenarioA,scenarioB){
 if(scenarioA===scenarioB)throw new Error('Choose two different market scenarios.');
 const config=validateConfig(strategyConfig);
 const runs=[scenarioA,scenarioB].map(scenario=>{
  const suite=runPortfolioSuite({...marketConfig,scenario},[config]);
  return {...summarize(suite.runs[0]),marketConfig:suite.marketConfig,scenario};
 });
 return {classification:'synthetic',engineVersion:ENGINE_VERSION,commonMarket:false,strategyConfig:config,runs};
}

function trailingActivity(run,daily){
 const last=run.orders.findLastIndex(row=>row.filled>0),tail=run.orders.slice(last+1),screens=daily.slice(last+1);
 return {lastEntry:run.orders[last]?.date??null,sessions:tail.length,riskOff:screens.filter(r=>r.regime==='Risk-off').length,noCandidates:screens.filter(r=>!r.candidates).length,allowedCandidates:screens.reduce((s,r)=>s+r.candidates-r.regimeBlocked,0),selected:tail.reduce((s,r)=>s+r.selected.length,0),...Object.fromEntries(['activeBlocked','horizonBlocked','capacityBlocked','cashBlocked'].map(k=>[k,tail.reduce((s,r)=>s+r[k],0)])),endingPositions:run.equity.at(-1).positions};
}
const difference=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)?b-a:null;
function deltaText(value,format,units=''){
 if(value===null)return 'difference unavailable';
 if(Math.abs(value)<1e-12)return 'equal';
 return 'B minus A '+(value>0?'+':'')+format(value)+units;
}
const pp=v=>num(v*100)+' pp';
export function experimentFindings(result){
 const a=experimentStats(result.a),b=experimentStats(result.b),d=result.diagnostics;
 const deltas=Object.fromEntries(['totalReturn','sharpe','sortino','maxDrawdown','exposure','cost'].map(key=>[key,difference(a[key],b[key])]));
 deltas.trades=difference(a.trade.count,b.trade.count);
 const identicalWealth=result.a.equity.every((row,i)=>Math.abs(row.equity/result.a.config.capital-result.b.equity[i].equity/result.b.config.capital)<1e-12);
 const trailing={a:trailingActivity(result.a,d.daily),b:trailingActivity(result.b,d.daily)};
 const messages=[
  {label:'Returns',text:`A ${pct(a.totalReturn)}, B ${pct(b.totalReturn)} (${deltaText(deltas.totalReturn,pp)}). The common SMI returned ${pct(a.benchmarkReturn)}.`},
  {label:'Risk',text:`Sharpe A ${num(a.sharpe)}, B ${num(b.sharpe)} (${deltaText(deltas.sharpe,num)}). Sortino A ${num(a.sortino)}, B ${num(b.sortino)}. Maximum drawdown A ${pct(a.maxDrawdown)}, B ${pct(b.maxDrawdown)} (${deltaText(deltas.maxDrawdown,pp)}; closer to zero means a shallower loss).`},
  {label:'Activity and capital',text:`A ${integer(a.trade.count)} and B ${integer(b.trade.count)} closed trades; mean invested shares of NAV ${pct(a.exposure)} and ${pct(b.exposure)} (${deltaText(deltas.exposure,pp)}). A had ${integer(d.a.noSignalDays)} no-signal and ${integer(d.a.noEntryDays)} no-fill sessions; B had ${integer(d.b.noSignalDays)} and ${integer(d.b.noEntryDays)} respectively. Cash remains uninvested when fewer orders qualify or execution constraints prevent fills.`},
  {label:'Screening and constraints',text:`${integer(d.noCandidateDays)} of ${integer(d.sessions)} sessions yielded no base candidates. ${integer(d.daily.filter(row=>row.regime==='Risk-off').length)} risk-off signal sessions excluded ${integer(d.regimeBlocked)} candidate observations. A/B slot blocks ${integer(d.a.capacityBlocked)}/${integer(d.b.capacityBlocked)}, active-symbol blocks ${integer(d.a.activeBlocked)}/${integer(d.b.activeBlocked)}. See order diagnostics for all constraints.`},
  {label:'Signal overlap',text:(identicalWealth?'Normalized wealth paths are identical. ':'')+`${integer(d.identicalOrderedDays)} of ${integer(d.activeSelectionDays)} active selection days had identical ordered picks; symbol-set overlap ${pct(d.selectionOverlap)}. ${integer(d.sameTradeSelections)} common symbol-and-signal-date entries, ${integer(d.onlyATrades)} A-only, ${integer(d.onlyBTrades)} B-only. Matching selections can still differ in timing, sizing or costs.`},
  {label:'Execution costs',text:`Slippage plus commission modeled per side: A ${num(result.a.config.slippageBps+result.a.config.commissionBps)} bps, B ${num(result.b.config.slippageBps+result.b.config.commissionBps)} bps. Aggregate modeled costs A ${money(a.cost)}, B ${money(b.cost)} (${deltaText(deltas.cost,money)}). Totals also depend on trade frequency and notional.`}
 ];
 for(const [side,t] of Object.entries(trailing)){
  messages.push({label:`Experiment ${side.toUpperCase()} end of window`,text:`${t.lastEntry?'Last entry '+t.lastEntry+'.':'No entries in the evaluation window.'} ${integer(t.sessions)} trailing sessions without fills (${integer(t.riskOff)} risk-off, ${integer(t.noCandidates)} without base candidates; counts may overlap). ${integer(t.selected)} selected orders, ${integer(t.horizonBlocked)} terminal-horizon blocks, ${integer(t.endingPositions)} ending positions. New orders requiring exits outside the window are rejected.`});
 }
 return {deltas,identicalWealth,trailing,messages};
}
