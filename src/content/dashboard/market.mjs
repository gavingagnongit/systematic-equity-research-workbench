/** Independent synthetic OHLCV market; no provider inputs or historical calibration. */
export const WARMUP = 200;
export const MARKET_SCENARIOS = ['mixed', 'trend', 'stress', 'range','rotation','execution'];
export const SCENARIO_OPTIONS=[['mixed','Balanced cycle'],['trend','Favorable trend'],['range','Choppy / sideways'],['stress','Severe drawdown'],['rotation','Sector rotation'],['execution','Execution stress']];

export function randomStream(seed) {
  let state = seed >>> 0;
  const uniform = () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ state >>> 15, 1 | state);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const normal = () => Math.sqrt(-2 * Math.log(Math.max(uniform(), 1e-12))) * Math.cos(2 * Math.PI * uniform());
  return {uniform, normal};
}

function calendar(sessions) {
  const first = new Date('2020-01-01T00:00:00Z');
  const dates = [];
  let day = new Date(first);
  while (dates.length < WARMUP) {
    day.setUTCDate(day.getUTCDate() - 1);
    if (day.getUTCDay() !== 0 && day.getUTCDay() !== 6) dates.unshift(day.toISOString().slice(0, 10));
  }
  day = new Date(first);
  while (dates.length < WARMUP + sessions) {
    if (day.getUTCDay() !== 0 && day.getUTCDay() !== 6) dates.push(day.toISOString().slice(0, 10));
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return dates;
}

function environment(scenario, index) {
  const phase = Math.floor(index / 65) % 4;
  if (scenario === 'trend') return {drift: .0008, marketVol: .009, idioVol: .014, loading: .7};
  if (scenario === 'stress') return {drift: phase === 1 || phase === 2 ? -.0013 : .0003, marketVol: .025, idioVol: .021, loading: .95};
  if (scenario === 'range') return {drift: Math.sin(index / 16) * .0006, marketVol: .006, idioVol: .018, loading: .4};
  return [
    {drift: .0007, marketVol: .010, idioVol: .018, loading: .65},
    {drift: -.0009, marketVol: .019, idioVol: .022, loading: .85},
    {drift: .0001, marketVol: .007, idioVol: .016, loading: .45},
    {drift: .0005, marketVol: .013, idioVol: .018, loading: .65},
  ][phase];
}

export function validateMarketConfig({seed, scenario, sessions, symbolCount,driftScale=1,volatilityScale=1,correlationScale=1,startSession=0,generator='multifactor-v2'}) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) throw new Error('Seed must be an integer from 0 to 4,294,967,295.');
  if (!MARKET_SCENARIOS.includes(scenario)) throw new Error('Choose a supported market scenario.');
  if(!['legacy','multifactor-v2'].includes(generator)||generator==='legacy'&&!MARKET_SCENARIOS.slice(0,4).includes(scenario))throw new Error('Unsupported generator / scenario combination. Choose the multi-factor generator.');
  if (!Number.isInteger(sessions) || sessions < 260 || sessions > 1400) throw new Error('Choose 260–1,400 evaluation sessions.');
  if (!Number.isInteger(symbolCount) || symbolCount < 12 || symbolCount > 120) throw new Error('Choose 12–120 synthetic equities.');
  for(const [name,value,min,max] of [['driftScale',driftScale,-2,3],['volatilityScale',volatilityScale,.25,3],['correlationScale',correlationScale,0,2]]){
    if(!Number.isFinite(value)||value<min||value>max)throw new Error(`${name} must be between ${min} and ${max}.`);
  }
  if(!Number.isInteger(startSession)||startSession<0||startSession>=sessions-20)throw new Error('Start offset must leave at least 21 sessions.');
  return {seed, scenario, sessions, symbolCount,driftScale,volatilityScale,correlationScale,startSession,generator};
}

export function generateMarket(input) {
  const config = validateMarketConfig(input);
  return config.generator==='legacy'?generateLegacy(config):generateMultifactor(config);
}

function generateLegacy(config) {
  const rng = randomStream(config.seed);
  const dates = calendar(config.sessions);
  const symbols = Array.from({length: config.symbolCount}, (_, i) => `SYN${String(i+1).padStart(3,'0')}`);
  const bars = Object.fromEntries(symbols.map(symbol => [symbol, []]));
  const initial = Object.fromEntries(symbols.map(symbol => [symbol, 25 + rng.uniform()*85]));
  const baseVolume = Object.fromEntries(symbols.map(symbol => [symbol, 200000 + rng.uniform()*1400000]));
  const beta = Object.fromEntries(symbols.map(symbol => [symbol, .65 + rng.uniform()*.7]));
  const benchmark = [];
  let marketClose = 100;
  for (let i = 0; i < dates.length; i++) {
    const e = environment(config.scenario, i);
    const shock = e.marketVol * config.volatilityScale * rng.normal();
    const drift=e.drift*config.driftScale;
    marketClose *= Math.exp(drift + shock);
    benchmark.push(marketClose);
    for (const symbol of symbols) {
      const previous = bars[symbol].at(-1)?.close ?? initial[symbol];
      const daily = drift + beta[symbol] * e.loading * config.correlationScale * shock + e.idioVol * config.volatilityScale * rng.normal();
      const open = previous * Math.exp(.22 * shock + .005 * rng.normal());
      const close = previous * Math.exp(daily);
      const high = Math.max(open,close) * Math.exp(.004 + .005*Math.abs(rng.normal()));
      const low = Math.min(open,close) * Math.exp(-.004 - .005*Math.abs(rng.normal()));
      const volume = Math.max(1, Math.round(baseVolume[symbol] * Math.exp(.40*rng.normal() + 4*Math.abs(daily))));
      bars[symbol].push({open, high, low, close, volume});
    }
  }
  return {config, dates, start: WARMUP, symbols, bars, benchmark};
}

// Regime parameters are scenario assumptions, specified independently of strategy rules.
const STATES={
  Bull:{drift:.00065,vol:.009,loading:.7,sector:.006},
  Bear:{drift:-.00075,vol:.014,loading:.95,sector:.008},
  Sideways:{drift:0,vol:.008,loading:.4,sector:.009},
  Rotation:{drift:.00015,vol:.009,loading:.45,sector:.013},
  Recovery:{drift:.00085,vol:.013,loading:.8,sector:.008},
  Crisis:{drift:-.002,vol:.023,loading:1.05,sector:.012},
  Liquidity:{drift:-.00035,vol:.017,loading:.9,sector:.011},
};
const CYCLES={mixed:['Bull','Rotation','Sideways','Bear','Recovery','Bull'],trend:['Bull','Rotation','Bull','Recovery','Sideways'],range:['Sideways','Rotation','Sideways','Bear','Recovery'],stress:['Bull','Crisis','Bear','Recovery','Sideways'],rotation:['Rotation','Sideways','Rotation','Bull','Bear','Recovery'],execution:['Liquidity','Rotation','Crisis','Recovery','Liquidity','Sideways']};
const SECTORS=['Technology','Industrial','Financial','Consumer','Healthcare','Energy'];
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

function generateMultifactor(config){
  const rng=randomStream(config.seed),dates=calendar(config.sessions),symbols=Array.from({length:config.symbolCount},(_,i)=>`SYN${String(i+1).padStart(3,'0')}`);
  const sectors=Object.fromEntries(symbols.map((symbol,i)=>[symbol,SECTORS[i%SECTORS.length]]));
  const bars=Object.fromEntries(symbols.map(symbol=>[symbol,[]]));
  const stocks=Object.fromEntries(symbols.map(symbol=>[symbol,{price:8+112*rng.uniform(),baseVolume:Math.exp(Math.log(45000)+rng.uniform()*Math.log(45)),beta:.55+1.05*rng.uniform(),idio:.01+.015*rng.uniform(),sectorBeta:.6+.65*rng.uniform(),trend:.0008*rng.normal(),offset:0,liquidity:0,vol:1}]));
  const sectorTrend=SECTORS.map(()=>.0005*rng.normal()),sectorOffset=SECTORS.map(()=>0);
  const benchmark=[],regimes=[],marketVolatility=[];
  let marketLog=0,marketCluster=1,phase=0,remaining=0,rotationLeader=0;
  const cycle=CYCLES[config.scenario];
  for(let i=0;i<dates.length;i++){
    if(remaining===0){remaining=45+Math.floor(rng.uniform()*51);rotationLeader=Math.floor(rng.uniform()*SECTORS.length);phase++;}
    const regime=cycle[(phase-1)%cycle.length],state=STATES[regime];remaining--;regimes.push(regime);
    const marketInnovation=rng.normal();
    marketCluster=clamp(.94*marketCluster+.06*marketInnovation**2,.45,2.8);
    const marketShock=state.vol*Math.sqrt(marketCluster)*config.volatilityScale*marketInnovation;
    const drift=state.drift*config.driftScale;
    marketLog+=drift+marketShock;benchmark.push(100*Math.exp(marketLog));marketVolatility.push(state.vol*Math.sqrt(marketCluster)*config.volatilityScale);
    const sectorReturns=SECTORS.map((_,j)=>{
      const rotation=regime==='Rotation'?(j===rotationLeader?.0009:j===(rotationLeader+3)%SECTORS.length?-.0007:0):0;
      sectorTrend[j]=.965*sectorTrend[j]+.035*rotation+.00019*rng.normal();
      const old=sectorOffset[j];sectorOffset[j]=.91*old+.35*state.sector*config.volatilityScale*rng.normal();
      return sectorTrend[j]+.9*state.sector*config.volatilityScale*rng.normal()+sectorOffset[j]-old;
    });
    for(const symbol of symbols){
      const stock=stocks[symbol],sector=SECTORS.indexOf(sectors[symbol]),sectorMove=sectorReturns[sector];
      const previous=bars[symbol].at(-1)?.close??stock.price;
      stock.trend=.978*stock.trend+.00022*rng.normal();
      const innovation=rng.normal();stock.vol=clamp(.92*stock.vol+.08*innovation**2,.38,3.5);
      const oldOffset=stock.offset;
      const idioScale=stock.idio*Math.sqrt(stock.vol)*config.volatilityScale;
      stock.offset=.76*oldOffset+.35*idioScale*rng.normal();
      const permanent=.9*idioScale*innovation;
      const news=rng.uniform()<.018?(regime==='Liquidity'? .045:.028)*rng.normal():0;
      const shared=stock.beta*state.loading*config.correlationScale*marketShock+stock.sectorBeta*sectorMove;
      const overnight=clamp(.28*shared+(.004+.12*stock.idio)*config.volatilityScale*rng.normal()+news,-.7,.7);
      const daily=clamp(drift+shared+stock.trend+permanent+stock.offset-oldOffset+news,-.9,.9);
      const open=previous*Math.exp(overnight),close=previous*Math.exp(daily);
      const range=(stock.idio*.22+state.vol*.18)*config.volatilityScale*Math.sqrt(stock.vol);
      const high=Math.max(open,close)*Math.exp(range*(.35+Math.abs(rng.normal())));
      const low=Math.min(open,close)*Math.exp(-range*(.35+Math.abs(rng.normal())));
      stock.liquidity=.88*stock.liquidity+.12*rng.normal();
      const liquidityEvent=rng.uniform()<(regime==='Liquidity'?.16:.06)?(rng.uniform()<.3?-1.4:1.3):0;
      const volume=Math.max(1,Math.round(stock.baseVolume*Math.exp(clamp(stock.liquidity+.48*rng.normal()+6*Math.abs(daily)+liquidityEvent,-4,4))));
      bars[symbol].push({open,high,low,close,volume});
    }
  }
  return {config,dates,start:WARMUP,symbols,bars,benchmark,sectors,regimes,marketVolatility};
}
