const finite = value => typeof value==='number' && Number.isFinite(value);
const average = values => values.length ? values.reduce((a,b)=>a+b,0)/values.length : null;
// Center around an observed value first: a constant vector has exactly zero residuals.
const centered = values => {
  const offsets=values.map(value=>value-values[0]);
  const mean=average(offsets);
  return offsets.map(value=>value-mean);
};
export const stdev = values => {
  if(values.length<2)return null;
  return Math.sqrt(centered(values).reduce((s,v)=>s+v**2,0)/(values.length-1));
};
const elapsed = (first,last) => (Date.parse(last)-Date.parse(first))/86400000;

export function alignedSeries(rows, models, start, end, aligned=true) {
  const byModel = Object.fromEntries(models.map(id=>[id,rows.filter(r=>r.model===id).sort((a,b)=>a.date.localeCompare(b.date))]));
  const datesByModel = models.map(id=>new Set(byModel[id].filter(r=>r.date>=start && r.date<=end).map(r=>r.date)));
  const dates = Array.from(new Set(datesByModel.flatMap(d=>[...d]))).filter(date=>!aligned || datesByModel.every(d=>d.has(date))).sort();
  const selectedDates = new Set(dates);
  const incompleteCalendar = aligned && dates.length>0 && datesByModel.some(d=>[...d].some(date=>date>dates[0]&&date<dates.at(-1)&&!selectedDates.has(date)));
  const series = {}, bases = {};
  for (const id of models) {
    const source=byModel[id];
    const selected=source.filter(r=>selectedDates.has(r.date));
    if (!selected.length) { series[id]=[]; continue; }
    const prior=source.filter(r=>r.date<selected[0].date).at(-1);
    const base=prior?.equity ?? selected[0].initial_equity;
    const benchmarkBase=prior?.benchmark ?? selected[0].benchmark/(1+selected[0].benchmark_return);
    let peak=base, benchmarkPeak=benchmarkBase;
    bases[id]={equity:base,benchmark:benchmarkBase,date:prior?.date ?? selected[0].initial_date ?? selected[0].date};
    series[id]=selected.map(row=>{
      peak=Math.max(peak,row.equity); benchmarkPeak=Math.max(benchmarkPeak,row.benchmark);
      return {...row,incompleteCalendar,index:100*row.equity/base,benchmarkIndex:100*row.benchmark/benchmarkBase,drawdown:incompleteCalendar?null:row.equity/peak-1,benchmarkDrawdown:incompleteCalendar?null:row.benchmark/benchmarkPeak-1};
    });
  }
  return {dates,series,bases,incompleteCalendar};
}

export function portfolioStats(rows, base, baseDate) {
  const unavailable={totalReturn:null,cagr:null,maxDrawdown:null,drawdownDuration:null,trackingError:null,beta:null,correlation:null,volatility:null,sharpe:null,sortino:null,calmar:null,exposure:null,days:rows.length};
  if (!rows.length || !finite(base) || base<=0) return unavailable;
  const returns=rows.map(r=>r.daily_return);
  const end=rows.at(-1), years=elapsed(baseDate ?? rows[0].date,end.date)/365.25;
  const totalReturn=finite(end.equity)&&end.equity>=0?end.equity/base-1:null;
  const cagr=totalReturn!==null&&years>0 ? (end.equity/base)**(1/years)-1 : null;
  if(rows.some(r=>r.incompleteCalendar))return {...unavailable,totalReturn,cagr};
  let peak=base, maxDrawdown=0,duration=0,drawdownDuration=0;
  if(rows.every(r=>finite(r.equity)&&r.equity>=0)){
    for (const row of rows) {peak=Math.max(peak,row.equity); maxDrawdown=Math.min(maxDrawdown,row.equity/peak-1);duration=row.equity<peak?duration+1:0;drawdownDuration=Math.max(drawdownDuration,duration);}
  }else{maxDrawdown=null;drawdownDuration=null;}
  const complete=returns.every(finite), mean=complete?average(returns):null, deviation=complete?stdev(returns):null, volatility=deviation!==null ? deviation*Math.sqrt(252) : null;
  const downside=complete?Math.sqrt(average(returns.map(r=>Math.min(0,r)**2))):null;
  const paired=complete&&rows.every(r=>finite(r.benchmark_return));
  const relative=paired?rows.map(r=>r.daily_return-r.benchmark_return):[],tracking=stdev(relative);
  const relationship=paired?returnRelationship(returns,rows.map(r=>r.benchmark_return)):{beta:null,correlation:null};
  return {totalReturn,cagr,maxDrawdown,drawdownDuration,trackingError:tracking===null?null:tracking*Math.sqrt(252),...relationship,volatility,sharpe:volatility>0?mean*252/volatility:null,
    sortino:downside>0?mean*Math.sqrt(252)/downside:null,calmar:finite(cagr)&&maxDrawdown<0?cagr/Math.abs(maxDrawdown):null,
    exposure:rows.every(r=>finite(r.exposure))?average(rows.map(r=>r.exposure)):null,days:rows.length};
}

export function annualReturns(rows, base, field='equity') {
  if (!rows.length) return [];
  const years=[...new Set(rows.map(row=>row.date.slice(0,4)))];
  let previous=base;
  return years.map(year=>{
    const period=rows.filter(row=>row.date.startsWith(year));
    const ending=period.at(-1)[field];
    const value=finite(previous)&&previous>0&&finite(ending)&&ending>=0?ending/previous-1:null;
    previous=ending;
    return {year,value,start:period[0].date,end:period.at(-1).date,days:period.length};
  });
}

export function scopedTrades(trades, models, start, end) {
  return trades.filter(row=>models.includes(row.model)&&row.exit_date>=start&&row.exit_date<=end);
}

export function tradeStats(rows) {
  const values=rows.map(r=>r.net_return).filter(finite), winners=values.filter(v=>v>0).sort((a,b)=>b-a), losses=values.filter(v=>v<0);
  const positive=winners.reduce((a,b)=>a+b,0), negative=-losses.reduce((a,b)=>a+b,0);
  return {count:values.length,expectancy:average(values),profitFactor:negative>0?positive/negative:null,
    winRate:values.length?winners.length/values.length:null,concentration:positive>0?winners.slice(0,Math.max(1,Math.ceil(winners.length*.1))).reduce((a,b)=>a+b,0)/positive:null};
}

export function costSensitivity(trades, extra) {
  const gross=trades.map(t=>t.gross_return).filter(finite);
  return [...new Set([0,5,10,15,25,40,Number(extra)])].sort((a,b)=>a-b).map(bps=>({
    bps,expectancy:average(gross.map(value=>(1+value)*(1-(5+bps)/10000)/(1+(5+bps)/10000)-1))
  }));
}

export function groupMeans(rows,key,metric) {
  const groups=new Map();
  for (const row of rows) {const label=row[key]; if(!groups.has(label))groups.set(label,[]); if(finite(row[metric]))groups.get(label).push(row[metric]);}
  return [...groups].map(([label,values])=>({label,value:average(values),count:values.length}));
}

export function correlation(rows,x,y) {
  const values=rows.filter(r=>finite(r[x])&&finite(r[y]));
  return returnRelationship(values.map(r=>r[x]),values.map(r=>r[y])).correlation;
}

export function returnRelationship(x,y){
  if(x.length<2||x.length!==y.length||!x.every(finite)||!y.every(finite))return {beta:null,correlation:null};
  const a=centered(x),b=centered(y);
  const cross=a.reduce((s,v,i)=>s+v*b[i],0),sx=a.reduce((s,v)=>s+v**2,0),sy=b.reduce((s,v)=>s+v**2,0);
  return {beta:sy>0?cross/sy:null,correlation:sx>0&&sy>0?Math.max(-1,Math.min(1,cross/Math.sqrt(sx*sy))):null};
}

export function riskScenario({capital,slots,allocation,entries,shock,cost}) {
  const target=capital*allocation/100;
  const positions=Math.min(slots,entries,target>0?Math.floor(capital/target+1e-9):0);
  const invested=positions*target;
  const pnl=invested*(shock/100-2*cost/10000);
  return {positions,invested,exposure:capital>0?invested/capital:0,pnl,remainingCash:capital-invested,ending:capital+pnl};
}

/** Apply a common instantaneous price shock at the most heavily invested paired session. */
export function portfolioShock(result,shock){
  const a=result.a.equity,b=result.b.equity;
  if(!a.length||a.length!==b.length||!Number.isFinite(shock))throw new Error('A common evaluation window and finite shock are required.');
  const combined=i=>a[i].invested/a[i].equity+b[i].invested/b[i].equity;
  let index=0;
  for(let i=0;i<a.length;i++){
    if(a[i].date!==b[i].date)throw new Error('Portfolio shock requires aligned account dates.');
    if(combined(i)>combined(index))index=i;
  }
  const measure=row=>({ending:row.equity+row.invested*shock,change:row.invested*shock/row.equity,exposure:row.invested/row.equity});
  return {date:a[index].date,a:measure(a[index]),b:measure(b[index])};
}

export const pct = value => finite(value)?`${(value*100).toFixed(2)}%`:'—';
export const num = value => finite(value)?value.toFixed(2):'—';
export const integer = value => finite(value)?value.toLocaleString('en-US'):'—';
export const money = value => finite(value)?value.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}):'—';
