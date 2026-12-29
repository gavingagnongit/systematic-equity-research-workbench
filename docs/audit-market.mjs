/** Independent synthetic-market audit. Run from project root: node docs/audit-market.mjs > docs/audit-market.json */
import {createHash} from 'node:crypto';
import {generateMarket,MARKET_SCENARIOS} from '../src/content/dashboard/market.mjs';
import {defaultConfig,buildFactors} from '../src/content/dashboard/strategy.mjs';
import {simulate} from '../src/content/dashboard/execution.mjs';

const seeds=[101,202,303],sizes=[24,48,96],sessions=1305;
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
const sd=a=>{const m=mean(a);return Math.sqrt(mean(a.map(v=>(v-m)**2)));};
const q=(a,p)=>[...a].sort((a,b)=>a-b)[Math.floor((a.length-1)*p)];
const corr=(a,b)=>{
  let sx=0,sy=0,sxx=0,syy=0,sxy=0;
  for(let i=0;i<a.length;i++){const x=a[i],y=b[i];sx+=x;sy+=y;sxx+=x*x;syy+=y*y;sxy+=x*y;}
  const n=a.length;
  return (sxy-sx*sy/n)/Math.sqrt((sxx-sx*sx/n)*(syy-sy*sy/n));
};
const logChange=(v,i)=>Math.log(v[i]/v[i-1]);
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function pathDigest(m,n=m.dates.length){
  return hash({
    dates:m.dates.slice(0,n),benchmark:m.benchmark.slice(0,n),regimes:m.regimes?.slice(0,n),
    marketVolatility:m.marketVolatility?.slice(0,n),sectors:m.sectors,
    bars:m.symbols.map(s=>m.bars[s].slice(0,n))
  });
}
function drawdown(wealth){
  let peak=wealth[0],min=0;
  for(const x of wealth){peak=Math.max(peak,x);min=Math.min(min,x/peak-1);}
  return min;
}
function independentlyScreen(m,i){
  const tradable=[];let candidates=0;
  for(const s of m.symbols){
    const b=m.bars[s],c=b[i].close;
    const trailing=b.slice(i-199,i+1);
    const adv=mean(trailing.map(r=>r.close*r.volume));
    if(c<=5||adv<2500000||trailing.some(r=>r.volume<=0))continue;
    const above=c>mean(b.slice(i-99,i+1).map(r=>r.close));
    const rv=b[i].volume/mean(b.slice(i-19,i+1).map(r=>r.volume));
    const candidate=c>b[i-63].close&&c<b[i-5].close&&c>b[i-1].close&&rv>=1.2;
    tradable.push({s,above,candidate});
    candidates+=Number(candidate);
  }
  const breadth=tradable.length?mean(tradable.map(r=>Number(r.above))):null;
  const regime=breadth===null?null:breadth>=.55?'Risk-on':breadth<=.45?'Risk-off':'Neutral';
  return {breadth,regime,candidates,tradable:tradable.length,eligible:tradable.filter(r=>r.candidate).map(r=>r.s)};
}
function inspect(config){
  const m=generateMarket(config),start=m.start;
  const digest=pathDigest(m);
  const repeated=pathDigest(generateMarket(config))===digest;
  const extended=pathDigest(generateMarket({...config,sessions:config.sessions+1}),m.dates.length)===digest;
  const shifted=pathDigest(generateMarket({...config,startSession:30}))===digest;
  const dateGood=m.dates.every((d,i)=>i===0||d>m.dates[i-1])&&m.dates.every(d=>![0,6].includes(new Date(d+'T00:00:00Z').getUTCDay()));
  const N=m.dates.length;
  let invalid=0,pointCount=0,gapTail=0;
  const returns=[],gaps=[],volumeRatios=[],dollarVolume=[],price=[],stockVol=[],returnLag=[],squareLag=[],kurtosis=[],tailRates=[];
  const returnBySector=Object.fromEntries([...new Set(Object.values(m.sectors))].map(s=>[s,[]]));
  for(const s of m.symbols){
    const b=m.bars[s],ret=[];
    let sumVolume=0;
    for(let i=0;i<b.length;i++){
      const {open,high,low,close,volume}=b[i];pointCount++;
      if(![open,high,low,close,volume].every(Number.isFinite)||Math.min(open,high,low,close)<=0||
        low>Math.min(open,close)||high<Math.max(open,close)||volume<=0||!Number.isInteger(volume))invalid++;
      sumVolume+=volume;if(i>=20)sumVolume-=b[i-20].volume;
      if(i<start)continue;
      ret.push(Math.log(close/b[i-1].close));
      const gap=Math.abs(Math.log(open/b[i-1].close));gaps.push(gap);gapTail+=Number(gap>.03);
      volumeRatios.push(volume/(sumVolume/20));
      dollarVolume.push(close*volume);price.push(close);
    }
    returns.push(ret);returnBySector[m.sectors[s]].push(ret);
    const vol=sd(ret),avg=mean(ret);stockVol.push(vol*Math.sqrt(252));
    returnLag.push(corr(ret.slice(0,-1),ret.slice(1)));
    squareLag.push(corr(ret.slice(0,-1).map(v=>v*v),ret.slice(1).map(v=>v*v)));
    kurtosis.push(mean(ret.map(v=>((v-avg)/vol)**4))-3);
    tailRates.push(mean(ret.map(v=>Number(Math.abs(v-avg)>3*vol))));
  }
  const same=[],different=[],indexCorr=[],residual=[];
  const idx=m.benchmark.slice(start).map((_,i)=>logChange(m.benchmark,start+i));
  const equalWeight=idx.map((_,j)=>mean(returns.map(ret=>Math.expm1(ret[j]))));
  for(let i=0;i<returns.length;i++){
    indexCorr.push(corr(returns[i],idx));
    const others=returnBySector[m.sectors[m.symbols[i]]];
    residual.push(returns[i].map((v,j)=>v-mean(others.map(ret=>ret[j]))));
    for(let j=i+1;j<returns.length;j++)(m.sectors[m.symbols[i]]===m.sectors[m.symbols[j]]?same:different).push(corr(returns[i],returns[j]));
  }
  const longResidual=[],previousBlock=[],nextBlock=[];
  for(const r of residual){
    const blocks=[];
    for(let i=0;i+63<=r.length;i+=63)blocks.push(r.slice(i,i+63).reduce((a,b)=>a+b,0));
    longResidual.push(...blocks);
    previousBlock.push(...blocks.slice(0,-1));
    nextBlock.push(...blocks.slice(1));
  }
  const sectorDispersion=idx.map((_,j)=>sd(Object.values(returnBySector).map(series=>mean(series.map(ret=>ret[j])))));
  const rotationDispersion=sectorDispersion.filter((_,j)=>m.regimes[start+j]==='Rotation');
  const otherDispersion=sectorDispersion.filter((_,j)=>m.regimes[start+j]!=='Rotation');
  const regimeCounts={},runLengths=[];
  let previous=null,runL=0;
  for(const regime of m.regimes){
    if(previous!==regime){if(runL) runLengths.push({regime:previous,length:runL});previous=regime;runL=0;}
    runL++;
  }
  runLengths.push({regime:previous,length:runL});
  for(const regime of m.regimes.slice(start))regimeCounts[regime]=(regimeCounts[regime]??0)+1;
  const factors=buildFactors(m);
  const run=simulate(m,factors,defaultConfig('V1'));
  const daily=factors.quality.slice(start-1,-1),sum=k=>daily.reduce((a,r)=>a+(r?.[k]??0),0);
  const engineRegimes={};
  for(const r of daily){const k=r?.regime??'missing';engineRegimes[k]=(engineRegimes[k]??0)+1;}
  const maxWithin=Math.max(...Object.values(returnBySector).map(s=>s.length));
  return {config,grain:{bars:pointCount,expected:N*config.symbolCount,dates:N,uniqueDates:new Set(m.dates).size,uniqueSymbols:new Set(m.symbols).size,validCalendar:dateGood,invalidOHLCV:invalid,complete:m.symbols.every(s=>m.bars[s].length===N)&&m.benchmark.length===N&&m.regimes.length===N&&m.marketVolatility.length===N&&m.benchmark.every(x=>Number.isFinite(x)&&x>0)&&m.marketVolatility.every(x=>Number.isFinite(x)&&x>0),symbolSectorCoverage:Object.keys(m.sectors).length,largestSector:maxWithin},
    invariance:{repeated,extended,shifted,digest},indexReturn:m.benchmark.at(-1)/m.benchmark[start-1]-1,equalWeightDailyRebalancedReturn:equalWeight.reduce((v,r)=>v*(1+r),1)-1,indexVsEqualWeightCorrelation:corr(idx.map(Math.expm1),equalWeight),indexVol:sd(idx)*Math.sqrt(252),indexDrawdown:drawdown(m.benchmark.slice(start-1)),
    stockVolMedian:q(stockVol,.5),indexMeanStockCorrelation:mean(indexCorr),sameSectorCorrelation:mean(same),crossSectorCorrelation:mean(different),
    indexSquaredLag1:corr(idx.slice(0,-1).map(v=>v*v),idx.slice(1).map(v=>v*v)),stockSquaredLag1Median:q(squareLag,.5),stockReturnLag1Median:q(returnLag,.5),stockExcessKurtosisMedian:q(kurtosis,.5),stockPctBeyond3SdMedian:q(tailRates,.5),
    sectorResidual63DispersionRatio:sd(longResidual)/(sd(residual.flat())*Math.sqrt(63)),
    sectorResidual63BlockLag1:corr(previousBlock,nextBlock),
    sectorDailyReturnDispersion:mean(sectorDispersion),rotationDailyDispersionRatio:rotationDispersion.length&&otherDispersion.length?mean(rotationDispersion)/mean(otherDispersion):null,
    absOvernightGapP95:q(gaps,.95),absOvernightGapAbove3Pct:gapTail/gaps.length,priceP05:q(price,.05),priceP95:q(price,.95),dailyDollarVolumeP05:q(dollarVolume,.05),dailyDollarVolumeMedian:q(dollarVolume,.5),dailyDollarVolumeP95:q(dollarVolume,.95),rvolP05:q(volumeRatios,.05),rvolP50:q(volumeRatios,.5),rvolP95:q(volumeRatios,.95),rvolAbove1p2:mean(volumeRatios.map(v=>Number(v>=1.2))),
    latents:{regimeCounts,runLengths,transitions:runLengths.length-1},screen:{engineRegimes,observations:sum('observations'),tradable:sum('tradable'),candidates:sum('candidates'),regimeBlocked:sum('regimeBlocked'),noCandidateDays:daily.filter(r=>!r?.candidates).length,selectedDays:run.orders.filter(r=>r.selected.length>0).length,entryDays:run.orders.filter(r=>r.filled>0).length,filled:run.trades.length,meanExposure:mean(run.equity.map(r=>r.exposure))}};
}
function verifyRiskOff(){
  const config={seed:86117,scenario:'mixed',sessions:1305,symbolCount:96};
  const m=generateMarket(config),f=buildFactors(m),run=simulate(m,f,defaultConfig('V1'));
  let last=-1;
  run.orders.forEach((r,i)=>{if(r.filled)last=i;});
  const reference=run.orders.map((r,i)=>{
    const independent=independentlyScreen(m,m.start+i-1);
    const d=f.quality[m.start+i-1];
    return {date:r.date,signalDate:r.signalDate,...independent,engineMatches:independent.regime===d.regime&&independent.candidates===d.candidates&&independent.tradable===d.tradable,ranked:r.ranked.length,selected:r.selected.length,filled:r.filled,horizonBlocked:r.horizonBlocked,latent:m.regimes[m.start+i-1]};
  });
  const tail=reference.slice(last+1);
  return {config,lastEntry:reference[last],sessions:tail.length,riskOff:tail.filter(r=>r.regime==='Risk-off').length,zeroCandidates:tail.filter(r=>!r.candidates).length,candidates:tail.reduce((s,r)=>s+r.candidates,0),selected:tail.reduce((s,r)=>s+r.selected,0),horizonBlocked:tail.reduce((s,r)=>s+r.horizonBlocked,0),referenceMismatches:reference.filter(r=>!r.engineMatches).length,breadthMin:Math.min(...tail.map(r=>r.breadth)),breadthMax:Math.max(...tail.map(r=>r.breadth)),latentCounts:Object.fromEntries([...new Set(tail.map(r=>r.latent))].map(k=>[k,tail.filter(r=>r.latent===k).length])),firstBlocked:tail[0],lastBlocked:tail.at(-1)};
}
const rows=[];
for(const scenario of MARKET_SCENARIOS)for(const seed of seeds)for(const symbolCount of sizes){
  rows.push(inspect({scenario,seed,symbolCount,sessions}));
}
const grouped=Object.fromEntries(MARKET_SCENARIOS.map(scenario=>{
  const rs=rows.filter(r=>r.config.scenario===scenario);
  const stats=v=>({min:Math.min(...v),median:q(v,.5),max:Math.max(...v)});
  const fields=['indexReturn','equalWeightDailyRebalancedReturn','indexVsEqualWeightCorrelation','indexVol','indexDrawdown','stockVolMedian','indexMeanStockCorrelation','sameSectorCorrelation','crossSectorCorrelation','indexSquaredLag1','stockSquaredLag1Median','stockReturnLag1Median','stockExcessKurtosisMedian','stockPctBeyond3SdMedian','sectorResidual63DispersionRatio','sectorResidual63BlockLag1','sectorDailyReturnDispersion','absOvernightGapP95','absOvernightGapAbove3Pct','priceP05','priceP95','dailyDollarVolumeP05','dailyDollarVolumeMedian','dailyDollarVolumeP95','rvolP05','rvolP50','rvolP95','rvolAbove1p2'];
  const screens=['tradable','candidates','regimeBlocked','noCandidateDays','selectedDays','entryDays','filled','meanExposure'];
  return [scenario,{...Object.fromEntries(fields.map(k=>[k,stats(rs.map(r=>r[k]))])),...Object.fromEntries(screens.map(k=>[k,stats(rs.map(r=>r.screen[k]))])),rotationDailyDispersionRatio:rs.some(r=>r.rotationDailyDispersionRatio===null)?null:stats(rs.map(r=>r.rotationDailyDispersionRatio))}];
}));
const small=generateMarket({seed:101,scenario:'mixed',symbolCount:24,sessions}),large=generateMarket({seed:101,scenario:'mixed',symbolCount:48,sessions});
const pairedScenarioChecks=Object.fromEntries(MARKET_SCENARIOS.filter(s=>s!=='mixed').map(s=>{
  const selected=rows.filter(r=>r.config.scenario===s);
  const paired=selected.map(r=>[r,rows.find(b=>b.config.scenario==='mixed'&&b.config.seed===r.config.seed&&b.config.symbolCount===r.config.symbolCount)]);
  return [s,Object.fromEntries(['indexReturn','indexVol','indexDrawdown','absOvernightGapP95','rvolP95'].map(k=>[k,paired.filter(([a,b])=>a[k]>b[k]).length]))];
}));
console.log(JSON.stringify({classification:'synthetic',predetermined:{seeds,sizes,sessions,scenarios:MARKET_SCENARIOS},rows,grouped,pairedScenarioChecks,universeExtension:{sameBenchmark:hash(small.benchmark)===hash(large.benchmark),sameSYN001:hash(small.bars.SYN001)===hash(large.bars.SYN001),sameFirstBenchmark:small.benchmark[0]===large.benchmark[0]},riskOff:verifyRiskOff()},null,2));
