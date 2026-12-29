/** Source-derived signal equations, isolated from execution and portfolio accounting. */
export const STRATEGIES = ['V1','V2','V2a','V3','Hybrid','V6','V7'];
export const isSetup=strategy=>['V6','V7'].includes(strategy);
export const isWalkForward=strategy=>['V3','Hybrid'].includes(strategy);
export const hasFrozenWeights=strategy=>isSetup(strategy)||isWalkForward(strategy);
export const STRATEGY_OPTIONS=[['V1','V1 frozen rank score'],['V2','V2 MP90 interaction'],['V2a','V2a exploratory folding'],['V3','V3 walk-forward'],['Hybrid','V3 hybrid regime routing'],['V6','V6 prioritized setups'],['V7','V7 isolated C setup']];
export const FACTORS = ['momentum','pullback','reversal','volume'];
export const HORIZONS = [1,2,3,5,10,20];
const FROZEN_WEIGHTS = [.45,.20,.20,.15];

export function defaultConfig(strategy='V1') {
  return validateConfig({strategy,capital:1000000,slots:10,maxEntries:2,allocation:.1,hold:isSetup(strategy)?3:5,slippageBps:5,commissionBps:0,weights:[...FROZEN_WEIGHTS]});
}

export function validateConfig(config) {
  if (!STRATEGIES.includes(config.strategy)) throw new Error('Unsupported strategy. Choose an executable strategy.');
  const bounded = (key,min,max,integer=false) => {
    const value=config[key];
    if (!Number.isFinite(value) || value<min || value>max || (integer&&!Number.isInteger(value))) throw new Error(`Invalid ${key}: expected ${min}–${max}${integer?' (integer)':''}.`);
    return value;
  };
  const {weights}=config;
  if (!Array.isArray(weights) || weights.length!==4 || weights.some(v=>!Number.isFinite(v)||v<0||v>1) || Math.abs(weights.reduce((s,v)=>s+v,0)-1)>1e-8) throw new Error('Factor weights must be four nonnegative numbers summing to 100%.');
  if(hasFrozenWeights(config.strategy)&&weights.some((v,i)=>Math.abs(v-FROZEN_WEIGHTS[i])>1e-8))throw new Error('Selected model uses source-defined or fitted weights. Restore strategy defaults.');
  if(isSetup(config.strategy)&&config.hold!==3)throw new Error('Setup holding periods are frozen. Restore strategy defaults.');
  return {strategy:config.strategy,capital:bounded('capital',1,1e9),slots:bounded('slots',1,50,true),maxEntries:bounded('maxEntries',1,20,true),allocation:bounded('allocation',.001,1),hold:bounded('hold',1,60,true),slippageBps:bounded('slippageBps',0,500),commissionBps:bounded('commissionBps',0,500),weights:[...weights]};
}

export function rankScores(row, config) {
  const values=FACTORS.map(f=>row[f]);
  if (config.strategy==='V2a') for(let i=0;i<values.length;i++) values[i]-=2*Math.max(0,values[i]-.85);
  const score=values.reduce((sum,v,i)=>sum+v*config.weights[i],0);
  return score-(config.strategy==='V2'&&row.momentum>=.90&&row.pullback>=.90?.075:0);
}

export function percentileRanks(values) {
  const ordered=values.map((value,index)=>({value,index})).sort((a,b)=>a.value-b.value);
  const result=new Array(values.length);
  for(let i=0;i<ordered.length;){
    let j=i+1;while(j<ordered.length&&ordered[j].value===ordered[i].value)j++;
    const rank=(i+1+j)/2/ordered.length;
    for(let k=i;k<j;k++)result[ordered[k].index]=rank;
    i=j;
  }
  return result;
}

function prefix(values){const sum=[0];for(const value of values)sum.push(sum.at(-1)+value);return sum;}
const meanWindow=(sum,i,size)=>(sum[i+1]-sum[i+1-size])/size;
const positiveFinite=value=>Number.isFinite(value)&&value>0;

export function buildFactors(market) {
  const bySymbol=Object.fromEntries(market.symbols.map(symbol=>{
    const bars=market.bars[symbol];
    if(!bars||bars.length!==market.dates.length)throw new Error(`Incomplete bar calendar for ${symbol}.`);
    const closes=Array.from(bars,b=>positiveFinite(b?.close)?b.close:0);
    const volumes=Array.from(bars,b=>positiveFinite(b?.volume)?b.volume:0);
    return [symbol,{bars,close:prefix(closes),volume:prefix(volumes),dollars:prefix(closes.map((close,i)=>close*volumes[i])),validClose:prefix(closes.map(v=>+(v>0))),positive:prefix(volumes.map(v=>+(v>0)))}];
  }));
  const days=market.dates.map(()=>[]);
  const quality=market.dates.map(()=>null);
  for(let i=199;i<market.dates.length;i++){
    const rows=[];
    const diagnostics={observations:market.symbols.length,tradable:0,candidates:0,regimeBlocked:0,penaltyActivations:0,regime:null,rejected:{price:0,adv:0,priceHistory:0,volumeHistory:0,momentum:0,pullback:0,reversal:0,relativeVolume:0}};
    quality[i]=diagnostics;
    for(const symbol of market.symbols){
      const history=bySymbol[symbol],bars=history.bars,close=bars[i]?.close;
      const adv=meanWindow(history.dollars,i,200);
      const validHistory=meanWindow(history.validClose,i,200)===1;
      if(!positiveFinite(close)||close<=5)diagnostics.rejected.price++;
      if(adv<2500000)diagnostics.rejected.adv++;
      if(!validHistory)diagnostics.rejected.priceHistory++;
      if(meanWindow(history.positive,i,200)!==1)diagnostics.rejected.volumeHistory++;
      if(!validHistory||close<=5||adv<2500000||meanWindow(history.positive,i,200)!==1)continue;
      diagnostics.tradable++;
      const momentum63=close/bars[i-63].close-1,return5=close/bars[i-5].close-1,return1=close/bars[i-1].close-1;
      const volumeRatio=bars[i].volume/meanWindow(history.volume,i,20),sma100=meanWindow(history.close,i,100);
      if(momentum63<=0)diagnostics.rejected.momentum++;
      if(return5>=0)diagnostics.rejected.pullback++;
      if(return1<=0)diagnostics.rejected.reversal++;
      if(volumeRatio<1.2)diagnostics.rejected.relativeVolume++;
      rows.push({symbol,momentum63,return5,return1,volumeRatio,sma100,adv,aboveSma:close>sma100,
                  eligible:momentum63>0&&return5<0&&return1>0&&volumeRatio>=1.2});
    }
    if(!rows.length)continue;
    const breadth=rows.filter(row=>row.aboveSma).length/rows.length;
    const regime=breadth>=.55?'Risk-on':breadth<=.45?'Risk-off':'Neutral';
    diagnostics.regime=regime;
    const measures=['momentum63','return5','return1','volumeRatio'];
    const ranks=measures.map((field,index)=>percentileRanks(rows.map(row=>index===1?-row[field]:row[field])));
    days[i]=rows.map((row,index)=>({...row,breadth,regime,...Object.fromEntries(FACTORS.map((f,j)=>[f,ranks[j][index]]))}));
    const candidates=days[i].filter(r=>r.eligible);
    diagnostics.candidates=candidates.length;
    diagnostics.regimeBlocked=regime==='Risk-off'?candidates.length:0;
    diagnostics.penaltyActivations=candidates.filter(r=>r.momentum>=.9&&r.pullback>=.9).length;
  }
  days.quality=quality;
  return days;
}

export function rankSignals(rows,config,walkWeights){
  const eligible=rows.filter(row=>row.eligible&&['Risk-on','Neutral'].includes(row.regime));
  let scored;
  if(isSetup(config.strategy)){
    const assigned=eligible.flatMap(row=>{
      const {momentum:m,pullback:p,reversal:r,volume:v}=row;
      const setup=m>=.8&&p>=.6&&p<.8?'A':r>=.2&&r<.4&&v>=.6&&v<.8?'C':m>=.4&&m<.6&&r>=.2&&r<.4?'B':null;
      if(!setup)return [];
      return [{...row,setup,hold:setup==='A'?2:3,legacyScore:rankScores(row,config)}];
    }).sort((a,b)=>a.legacyScore-b.legacyScore||a.symbol.localeCompare(b.symbol));
    // Original daily rank(method='first') uses the symbol-ordered panel; apply before V7 restricts to C.
    scored=assigned.map(({legacyScore,...row},i)=>({...row,score:{A:3,C:2,B:1}[row.setup]+.001*(i+1)/assigned.length})).filter(row=>config.strategy!=='V7'||row.setup==='C');
  }else if(isWalkForward(config.strategy)){
    if(!walkWeights)return [];
    scored=eligible.map(row=>({...row,score:config.strategy==='Hybrid'&&row.regime==='Risk-on'?rankScores(row,{...config,strategy:'V2'}):FACTORS.reduce((sum,f,i)=>sum+row[f]*walkWeights[i],0)}));
  }else scored=eligible.map(row=>({...row,score:rankScores(row,config)}));
  return scored
    .sort((a,b)=>b.score-a.score||a.symbol.localeCompare(b.symbol));
}
export const selectSignals=(rows,config,walkWeights)=>rankSignals(rows,config,walkWeights).slice(0,config.maxEntries);

export function candidateDiagnostics(market,factors,horizons=HORIZONS){
  const output=[];
  // Only complete forward horizons. Labels never feed portfolio selection.
  for(let i=market.start;i+Math.max(...horizons)<market.dates.length;i++){
    for(const row of factors[i].filter(r=>r.eligible)){
      const bars=market.bars[row.symbol],close=bars[i]?.close;
      if(!positiveFinite(close)||horizons.some(h=>!positiveFinite(bars[i+h]?.close)))continue;
      output.push({date:market.dates[i],sample:row.symbol,regime:row.regime,breadth:row.breadth,target_5:market.dates[i+5],
        ...Object.fromEntries(FACTORS.map(f=>[f,row[f]])),...Object.fromEntries(horizons.map(h=>[`fwd_${h}`,bars[i+h].close/close-1]))});
    }
  }
  return output;
}
