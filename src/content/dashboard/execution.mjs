/** Long-only next-open / fixed-horizon close accounting on a complete synthetic market. */
import {rankSignals,validateConfig} from './strategy.mjs';

export function simulate(market,factors,input,weightsByYear={}) {
  const config=validateConfig(input);
  const {dates,bars,benchmark,start}=market;
  const model=config.strategy, cost=(config.slippageBps+config.commissionBps)/10000;
  const benchmarkBase=benchmark[start-1]??benchmark[start];
  const positivePrice=(value,description)=>{
    if(!Number.isFinite(value)||value<=0)throw new Error(`Missing or invalid price for ${description}.`);
    return value;
  };
  positivePrice(benchmarkBase,'opening SMI');
  const price=(symbol,index,field)=>positivePrice(bars[symbol]?.[index]?.[field],`${symbol} ${field} on ${dates[index]}`);
  let cash=config.capital,previous=config.capital,priorBenchmark=config.capital,serial=0;
  const positions=new Map(),equity=[],trades=[],orders=[];
  for(let i=start;i<dates.length;i++){
    const date=dates[i];
    const openValue=[...positions.values()].reduce((sum,p)=>sum+p.shares*price(p.symbol,i,'open'),0);
    const openEquity=cash+openValue;
    // Top-N ranking is on the prior close; duplicates and capacity are skipped without backfill.
    const ranked=i>0?rankSignals(factors[i-1]??[],config,weightsByYear[dates[i-1].slice(0,4)]):[];
    const selected=ranked.slice(0,config.maxEntries);
    const seen=new Set(positions.keys());
    const available=selected.filter(signal=>{
      if(seen.has(signal.symbol))return false;
      seen.add(signal.symbol);return true;
    });
    const activeBlocked=selected.length-available.length;
    const complete=available.filter(signal=>i+(signal.hold??config.hold)<=dates.length);
    const accepted=complete.slice(0,Math.max(0,config.slots-positions.size));
    const order={date,signalDate:dates[i-1]??null,ranked:ranked.map(r=>r.symbol),selected:selected.map(r=>r.symbol),activeBlocked,horizonBlocked:available.length-complete.length,capacityBlocked:complete.length-accepted.length,cashBlocked:0,filled:0};
    for(let j=0;j<accepted.length;j++){
      const signal=accepted[j],rawEntry=price(signal.symbol,i,'open');
      const allocation=Math.min(openEquity*config.allocation,cash/(accepted.length-j));
      if(allocation<=1e-9){order.cashBlocked++;continue;}
      const entryFill=rawEntry*(1+cost),shares=allocation/entryFill;
      cash-=allocation;
      order.filled++;
      positions.set(signal.symbol,{symbol:signal.symbol,trade_id:`${model}-${++serial}`,signal_date:dates[i-1],entry_date:date,
        exitIndex:i+(signal.hold??config.hold)-1,hold:signal.hold??config.hold,setup:signal.setup??null,entry_notional:allocation,raw_entry:rawEntry,entry_fill:entryFill,shares,score:signal.score,
        regime:signal.regime,breadth:signal.breadth});
    }
    orders.push(order);
    const intraday_positions=positions.size;
    for(const position of [...positions.values()]){
      if(position.exitIndex!==i)continue;
      const rawExit=price(position.symbol,i,'close'),exitFill=rawExit*(1-cost),proceeds=position.shares*exitFill;
      cash+=proceeds;
      const {exitIndex,...details}=position;
      trades.push({model,...details,exit_date:date,raw_exit:rawExit,exit_fill:exitFill,exit_proceeds:proceeds,
        gross_return:rawExit/position.raw_entry-1,net_return:proceeds/position.entry_notional-1,pnl:proceeds-position.entry_notional,
        cost_dollars:position.shares*(position.entry_fill-position.raw_entry+rawExit-exitFill),cost_bps:config.slippageBps+config.commissionBps});
      positions.delete(position.symbol);
    }
    const values=[...positions.values()].map(p=>p.shares*price(p.symbol,i,'close'));
    const invested=values.reduce((a,b)=>a+b,0),net=cash+invested;
    const marketValue=config.capital*positivePrice(benchmark[i],`SMI close on ${date}`)/benchmarkBase;
    const regime=factors[i]?.[0]?.regime??null,breadth=factors[i]?.[0]?.breadth??null;
    equity.push({model,date,equity:net,cash,invested,positions:positions.size,intraday_positions,exposure:invested/net,
      concentration:invested>0?values.reduce((s,v)=>s+(v/invested)**2,0):0,largest_weight:Math.max(0,...values)/net,
      daily_return:net/previous-1,benchmark:marketValue,benchmark_return:marketValue/priorBenchmark-1,
      initial_equity:config.capital,initial_date:dates[start-1]??dates[start],regime,breadth});
    previous=net;priorBenchmark=marketValue;
  }
  return {config,equity,trades,orders};
}
