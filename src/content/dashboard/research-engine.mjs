import {generateMarket,randomStream,validateMarketConfig} from './market.mjs';
import {defaultConfig,buildFactors,rankScores,candidateDiagnostics,validateConfig,percentileRanks,isWalkForward,FACTORS,HORIZONS} from './strategy.mjs';
import {simulate} from './execution.mjs';
import {portfolioStats,tradeStats,correlation,returnRelationship,stdev,pct,num,money,integer,annualReturns,groupMeans} from './analytics.mjs';

export {generateMarket,defaultConfig,buildFactors,rankScores,candidateDiagnostics,validateConfig,simulate,validateMarketConfig};
export const ENGINE_VERSION='2.1.0';
const mean=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;

function prepareComparison(marketConfig,configs){
  const market=generateMarket(marketConfig),factors=buildFactors(market);
  const requiresTraining=configs.some(config=>isWalkForward(config.strategy));
  const walkForwardWeights=requiresTraining?fitWalkForward(market,factors):[];
  const weightsByYear=Object.fromEntries(walkForwardWeights.map(r=>[r.year,r.weights]));
  let start=market.start+market.config.startSession;
  if(requiresTraining){
    const first=market.dates.findIndex((date,i)=>i>=start&&weightsByYear[market.dates[i-1]?.slice(0,4)]);
    if(first<0||market.dates.length-first<21)throw new Error('Walk-forward needs two prior calendar years and at least 21 evaluation sessions with estimable weights. Increase sessions or universe.');
    start=first;
    if(market.dates.slice(start-1,-1).some(date=>!weightsByYear[date.slice(0,4)]))throw new Error('A score year has no stable estimable weights. Change synthetic market or evaluation period.');
  }
  market.start=start;
  return {market,factors,walkForwardWeights,weightsByYear};
}

export function runPortfolioSuite(marketConfig,configs){
  const {market,factors,weightsByYear}=prepareComparison(marketConfig,configs);
  return {marketConfig:market.config,runs:configs.map(config=>simulate(market,factors,config,weightsByYear))};
}

export function runComparison(marketConfig,a,b){
  const {market,factors,walkForwardWeights,weightsByYear}=prepareComparison(marketConfig,[a,b]);
  const runA=simulate(market,factors,a,weightsByYear),runB=simulate(market,factors,b,weightsByYear);
  return {classification:'synthetic',engineVersion:ENGINE_VERSION,marketConfig:market.config,
    walkForwardWeights,a:runA,b:runB,diagnostics:signalDiagnostics(market,factors,runA,runB),factorResearch:factorResearch(market,factors)};
}

function factorResearch(market,factors){
  const rows=candidateDiagnostics(market,factors);
  const horizons=HORIZONS.map(horizon=>({horizon,count:rows.length,mean:mean(rows.map(row=>row[`fwd_${horizon}`]))}));
  const quintiles=FACTORS.map(factor=>({factor,bins:Array.from({length:5},(_,i)=>{
    const sample=rows.filter(r=>Math.min(4,Math.floor(r[factor]*5))===i);
    return {quintile:i+1,count:sample.length,mean:mean(sample.map(r=>r.fwd_5))};
  })}));
  return {classification:'synthetic',start:market.dates[market.start],end:market.dates.at(-1),candidateCount:rows.length,horizons,quintiles,rankIC:rankInformationCoefficients(rows,FACTORS,5)};
}

export function signalDiagnostics(market,factors,a,b){
  const days=factors.quality.slice(market.start-1,market.dates.length-1);
  const total=(key)=>days.reduce((s,r)=>s+(r?.[key]??0),0);
  const rejected=Object.fromEntries(Object.keys(days.find(Boolean)?.rejected??{}).map(key=>[key,days.reduce((s,r)=>s+(r?.rejected[key]??0),0)]));
  let activeSelectionDays=0,identicalOrderedDays=0,differentOrderedDays=0,rankChangeDays=0,intersection=0,union=0;
  for(let i=0;i<a.orders.length;i++){
    const x=a.orders[i],y=b.orders[i];
    if(JSON.stringify(x.ranked)!==JSON.stringify(y.ranked))rankChangeDays++;
    if(!x.selected.length&&!y.selected.length)continue;
    activeSelectionDays++;
    if(JSON.stringify(x.selected)===JSON.stringify(y.selected))identicalOrderedDays++;else differentOrderedDays++;
    intersection+=x.selected.filter(s=>y.selected.includes(s)).length;
    union+=new Set([...x.selected,...y.selected]).size;
  }
  const key=t=>`${t.signal_date}|${t.symbol}`;
  const other=new Set(b.trades.map(key)),sameTradeSelections=a.trades.filter(t=>other.has(key(t))).length;
  const orders=run=>({noSignalDays:run.orders.filter(r=>!r.selected.length).length,noEntryDays:run.orders.filter(r=>!r.filled).length,selected:run.orders.reduce((s,r)=>s+r.selected.length,0),...Object.fromEntries(['filled','activeBlocked','horizonBlocked','capacityBlocked','cashBlocked'].map(key=>[key,run.orders.reduce((s,r)=>s+r[key],0)])),meanExposure:mean(run.equity.map(r=>r.exposure))});
  return {sessions:days.length,observations:total('observations'),tradable:total('tradable'),candidates:total('candidates'),regimeBlocked:total('regimeBlocked'),penaltyActivations:total('penaltyActivations'),noCandidateDays:days.filter(r=>!r?.candidates).length,rejected,activeSelectionDays,identicalOrderedDays,differentOrderedDays,rankChangeDays,selectionOverlap:union?intersection/union:null,sameTradeSelections,onlyATrades:a.trades.length-sameTradeSelections,onlyBTrades:b.trades.length-sameTradeSelections,a:orders(a),b:orders(b),daily:days.map((d,i)=>({date:a.orders[i].signalDate,...d}))};
}

// Source: diagnose_v3_walkforward_score.py. Every label is available before
// January 1 of its scoring year; candidate ranks are computed before labels.
export function fitWalkForward(market,factors){
  const candidates=candidateDiagnostics(market,factors,[5]),years=[...new Set(market.dates.slice(market.start).map(d=>+d.slice(0,4)))];
  return years.slice(2).flatMap(year=>{
    const cutoff=Date.parse(`${year}-01-01`)-10*86400000;
    const training=candidates.filter(r=>+r.date.slice(0,4)>=year-3&&Date.parse(r.date)<=cutoff&&r.target_5<`${year}-01-01`);
    const trainYears=[...new Set(training.map(r=>+r.date.slice(0,4)))];
    if(trainYears.length<2)return [];
    const annual=trainYears.map(y=>rankInformationCoefficients(training.filter(r=>r.date.startsWith(String(y))),FACTORS,5));
    const raw=FACTORS.map((_,i)=>{const values=annual.map(r=>r[i].value).filter(Number.isFinite);return values.length?mean(values)*Math.abs(mean(values.map(Math.sign))):0;});
    const gross=raw.reduce((s,v)=>s+Math.abs(v),0);
    return gross>1e-12?[{year,trainStart:trainYears[0],trainEnd:trainYears.at(-1),candidates:training.length,weights:raw.map(v=>v/gross)}]:[];
  });
}

export function rollingRisk(rows,window=63){
  if(!Number.isInteger(window)||window<2)throw new Error('Rolling risk requires at least two sessions.');
  return rows.map((row,index)=>{
    if(index+1<window)return {date:row.date,sharpe:null,beta:null,correlation:null};
    const sample=rows.slice(index-window+1,index+1);
    if(sample.some(r=>!Number.isFinite(r.daily_return)||!Number.isFinite(r.benchmark_return)||r.incompleteCalendar))return {date:row.date,sharpe:null,beta:null,correlation:null};
    const returns=sample.map(r=>r.daily_return),benchmark=sample.map(r=>r.benchmark_return);
    const vol=stdev(returns);
    return {date:row.date,volatility:vol*Math.sqrt(252),sharpe:vol>0?mean(returns)/vol*Math.sqrt(252):null,...returnRelationship(returns,benchmark)};
  });
}

export function blockBootstrap(returns,seed,blockLength=10,repetitions=250){
  if(!returns.length||returns.some(r=>!Number.isFinite(r)||r<=-1)||!Number.isInteger(blockLength)||blockLength<1||blockLength>returns.length||!Number.isInteger(repetitions)||repetitions<1||repetitions>2000)return [];
  const rng=randomStream(seed),result=[];
  for(let i=0;i<repetitions;i++){
    let equity=1,peak=1,drawdown=0,count=0;
    while(count<returns.length){
      const start=Math.floor(rng.uniform()*returns.length);
      for(let j=0;j<blockLength&&count<returns.length;j++,count++){
        equity*=1+returns[(start+j)%returns.length];peak=Math.max(peak,equity);drawdown=Math.min(drawdown,equity/peak-1);
      }
    }
    result.push({replicate:i+1,endingReturn:equity-1,maxDrawdown:drawdown});
  }
  return result;
}

export function rankInformationCoefficients(rows,factors,horizon=5){
  const groups=new Map();
  for(const row of rows){if(!groups.has(row.date))groups.set(row.date,[]);groups.get(row.date).push(row);}
  return factors.map(factor=>{
    const daily=[];
    for(const sample of groups.values()){
      const valid=sample.filter(r=>Number.isFinite(r[factor])&&Number.isFinite(r[`fwd_${horizon}`]));
      if(valid.length<5)continue;
      const x=percentileRanks(valid.map(r=>r[factor])),y=percentileRanks(valid.map(r=>r[`fwd_${horizon}`]));
      const value=correlation(x.map((rank,i)=>({x:rank,y:y[i]})),'x','y');
      if(value!==null)daily.push(value);
    }
    return {factor,value:mean(daily),days:daily.length};
  });
}

export function breakEvenCost(trades){
  const gross=mean(trades.map(t=>t.gross_return).filter(Number.isFinite));
  // Mean net return under uniform per-side cost c: (1 + mean gross)*(1-c)/(1+c)-1.
  return gross===null||gross<0?null:10000*gross/(2+gross);
}

export function experimentStats(result){
  const rows=result.equity,base=result.config.capital;
  const stats=portfolioStats(rows,base,rows[0]?.initial_date??rows[0]?.date);
  return {...stats,benchmarkReturn:rows.length?rows.at(-1).benchmark/base-1:null,
    trade:tradeStats(result.trades),cost:result.trades.reduce((s,t)=>s+t.cost_dollars,0),
    maxWeight:rows.length?Math.max(...rows.map(r=>r.largest_weight)):null,breakEvenBps:breakEvenCost(result.trades)};
}

export const MODEL_COLORS={V1:'#42bcd4',V2:'#f0b44d',V2a:'#e18bd1',V3:'#59ca9a',Hybrid:'#f1776d',V6:'#a68af7',V7:'#d6df68',Benchmark:'#a7b4c4',Difference:'#e18bd1'};
export function comparisonColors(result){
  return {A:MODEL_COLORS[result.a.config.strategy],B:result.a.config.strategy===result.b.config.strategy?(result.a.config.strategy==='V2'?'#42bcd4':'#f0b44d'):MODEL_COLORS[result.b.config.strategy],Benchmark:MODEL_COLORS.Benchmark,Difference:MODEL_COLORS.Difference};
}
export function comparisonMetrics(result){
  const a=experimentStats(result.a),b=experimentStats(result.b);
  const metric=(label,key,format)=>[label,format(a[key]),format(b[key])];
  const trade=(label,key,format)=>[label,format(a.trade[key]),format(b.trade[key])];
  return [metric('Total return','totalReturn',pct),metric('Benchmark return','benchmarkReturn',pct),['Return difference vs benchmark',pct(a.totalReturn-a.benchmarkReturn),pct(b.totalReturn-b.benchmarkReturn)],['Ending equity',money(result.a.equity.at(-1).equity),money(result.b.equity.at(-1).equity)],metric('CAGR','cagr',pct),metric('Maximum drawdown','maxDrawdown',pct),metric('Longest drawdown (sessions)','drawdownDuration',integer),metric('Annual volatility','volatility',pct),metric('Sharpe','sharpe',num),metric('Sortino','sortino',num),metric('Calmar','calmar',num),metric('Tracking error (annual)','trackingError',pct),metric('Benchmark beta','beta',num),metric('Benchmark correlation','correlation',num),metric('Mean exposure','exposure',pct),metric('Largest position weight','maxWeight',pct),trade('Closed trades','count',integer),trade('Win rate','winRate',pct),trade('Trade expectancy','expectancy',pct),trade('Profit factor','profitFactor',num),trade('Winner concentration (top 10%)','concentration',pct),metric('Execution cost ($)','cost',money),metric('Break-even cost / side (bps)','breakEvenBps',num)];
}
export function pairedBootstrap(result,block=10,repetitions=250){
  const seed=(result.marketConfig.seed+17)>>>0;
  const rowsA=result.a.equity,rowsB=result.b.equity;
  if(!rowsA.length||rowsA.length!==rowsB.length||rowsA.some((r,i)=>r.date!==rowsB[i].date))throw new Error('Paired bootstrap requires aligned account dates.');
  if([...rowsA,...rowsB].some(r=>r.incompleteCalendar||!Number.isFinite(r.daily_return)||r.daily_return<=-1))throw new Error('Paired bootstrap requires complete, finite returns greater than -100%.');
  const a=blockBootstrap(result.a.equity.map(r=>r.daily_return),seed,block,repetitions),b=blockBootstrap(result.b.equity.map(r=>r.daily_return),seed,block,repetitions);
  if(!a.length||!b.length)throw new Error('Choose a block length within the evaluation window and 1–2,000 repetitions.');
  const quantile=(values,q)=>values.length?[...values].sort((x,y)=>x-y)[Math.floor((values.length-1)*q)]:null;
  const rows=[['Ending return P05','endingReturn',.05],['Ending return P50','endingReturn',.5],['Ending return P95','endingReturn',.95],['Max drawdown P05','maxDrawdown',.05]].map(([label,field,q])=>[label,pct(quantile(a.map(r=>r[field]),q)),pct(quantile(b.map(r=>r[field]),q))]);
  const differences=b.map((row,i)=>row.endingReturn-a[i].endingReturn);
  return {classification:'synthetic',engineVersion:ENGINE_VERSION,seed,blockLength:block,repetitions,a,b,rows,difference:{p05:quantile(differences,.05),median:quantile(differences,.5),p95:quantile(differences,.95),positive:mean(differences.map(v=>+(v>0)))}};
}
export function comparisonDiagnostics(result){
  const runs=[result.a,result.b];
  const annual=runs.map(r=>annualReturns(r.equity,r.config.capital));
  const benchmark=annualReturns(result.a.equity,result.a.config.capital,'benchmark');
  const years=benchmark.map(row=>row.year);
  const regimes=runs.map(r=>groupMeans(r.equity.filter(row=>row.regime),'regime','daily_return'));
  const entries=runs.map(r=>groupMeans(r.trades.filter(row=>row.regime),'regime','net_return'));
  const gross=runs.map(r=>mean(r.trades.map(t=>t.gross_return).filter(Number.isFinite)));
  const rate=(groups,label)=>{const row=groups.find(r=>r.label===label);return row?`${pct(row.value)} · n=${row.count}`:'—';};
  return {annual:years.map(year=>[year,...annual.map(rows=>pct(rows.find(r=>r.year===year)?.value)),pct(benchmark.find(r=>r.year===year)?.value)]),
    regimes:['Risk-on','Neutral','Risk-off'].map(label=>[label,...regimes.map(rows=>rate(rows,label))]),
    trades:['Risk-on','Neutral','Risk-off'].map(label=>[label,...entries.map(rows=>rate(rows,label))]),
    costs:[0,5,10,25,50,100].map(bps=>[String(bps),...gross.map(v=>pct(v===null?null:(1+v)*(1-bps/10000)/(1+bps/10000)-1))])};
}

export function experimentExport(comparison){
  return {classification:'synthetic',disclosure:'Independently generated synthetic OHLCV; no historical profitability evidence.',schemaVersion:1,engineVersion:ENGINE_VERSION,
    marketConfig:comparison.marketConfig,walkForwardWeights:comparison.walkForwardWeights??[],diagnostics:comparison.diagnostics,factorResearch:comparison.factorResearch,experiments:[comparison.a,comparison.b].map((r,i)=>({label:i===0?'A':'B',config:r.config,summary:experimentStats(r),equity:r.equity,trades:r.trades,orders:r.orders}))};
}
