import {defaultConfig,runComparison,experimentStats,experimentExport,rollingRisk,comparisonColors,comparisonMetrics,pairedBootstrap,comparisonDiagnostics,ENGINE_VERSION} from './research-engine.mjs';
import {formConfig,configDocument,restoredDraft,inputFingerprint,validatedInputs,completedExperimentState,scenarioFingerprint} from './experiment-config.mjs';
import {pct,num,money,integer,annualReturns,portfolioShock} from './analytics.mjs';
import {SCENARIO_OPTIONS} from './market.mjs';
import {timeline} from './context.mjs';
import {MODEL_RESEARCH} from './model-notes.mjs';
import {GUIDED_EXPERIMENTS,guidedConfiguration,runAllModels,runScenarioComparison,experimentFindings} from './research-communication.mjs';
import {STRATEGY_OPTIONS,isSetup,hasFrozenWeights} from './strategy.mjs';

const $=id=>document.getElementById(id);
const key='portable-quant-synthetic-config-v1';
const initialDraft=()=>restoredDraft(guidedConfiguration('adaptive'));
let draft=initialDraft(),result=null,last=null,currentPage='overview',running=false,activeGuide=null,pendingScenario=false,suite=null,suiteKey=null,scenarioStudy=null,scenarioKey=null,scenarioMessage='',downloadUrl=null;
const LIGHT_COLORS={V1:'#087e94',V2:'#b37414',V2a:'#9c467e',V3:'#21865c',Hybrid:'#bf5748',V6:'#7657bd',V7:'#758716',Benchmark:'#708392',Difference:'#9c467e'};
const displayColors=()=>({A:LIGHT_COLORS[result.a.config.strategy],B:result.a.config.strategy===result.b.config.strategy?(result.a.config.strategy==='V2'?'#087e94':'#b37414'):LIGHT_COLORS[result.b.config.strategy],Benchmark:LIGHT_COLORS.Benchmark,Difference:LIGHT_COLORS.Difference});
function syncResultState(){
 const state=completedExperimentState(draft,last,running);
 $('run-state').textContent=state.message;$('run-state').classList.toggle('error',!state.current&&!running);
 $('export-results').disabled=!state.current;$('export-bootstrap').disabled=!state.current;
 $('export-all').disabled=!state.current||!suite;
}
function syncScenarioState(){
 if(!scenarioStudy)return;
 const current=scenarioKey===scenarioFingerprint(draft,$('scenario-first').value,$('scenario-second').value);
 $('scenario-status').textContent=current?scenarioMessage:'Inputs changed. Previous study shown below. Run the scenario study to update.';
 $('export-scenarios').disabled=!current;
}
function setStatus(message,error=false){$('status').textContent=message;$('status').classList.toggle('error',error);syncResultState();syncScenarioState();}
function numeric(label,value,update,min,max,step=1){const wrapper=document.createElement('label'),input=document.createElement('input');wrapper.textContent=label;input.type='number';input.min=min;input.max=max;input.step=step;input.value=value;input.setAttribute('aria-label',label);input.addEventListener('input',()=>{update(input.value);dirty();});wrapper.append(input);return wrapper;}
function select(label,value,choices,update){const wrapper=document.createElement('label'),input=document.createElement('select');wrapper.textContent=label;input.setAttribute('aria-label',label);for(const [id,name] of choices){const option=document.createElement('option');option.value=id;option.textContent=name;input.append(option);}input.value=value;input.addEventListener('change',()=>{update(input.value);dirty();});wrapper.append(input);return wrapper;}
function dirty(){if(activeGuide){activeGuide=null;$('guided-context').hidden=true;}if(inputFingerprint(draft)!==last)setStatus('Inputs changed. Run to recalculate.');else setStatus('Inputs match the completed experiment.');}
function configure(){
 const m=draft.market,u=(k,v)=>m[k]=v;
 $('market').replaceChildren(select('Market scenario',m.scenario,SCENARIO_OPTIONS,v=>u('scenario',v)),select('Generator version',m.generator,[['multifactor-v2','Multi-factor v2'],['legacy','Legacy v1']],v=>u('generator',v)),numeric('Seed',m.seed,v=>u('seed',v),0,4294967295),numeric('Evaluation sessions',m.sessions,v=>u('sessions',v),260,1400),numeric('Synthetic equities',m.symbolCount,v=>u('symbolCount',v),12,120),numeric('Drift multiplier',m.driftScale,v=>u('driftScale',v),-2,3,.1),numeric('Volatility multiplier',m.volatilityScale,v=>u('volatilityScale',v),.25,3,.05),numeric('Common shock loading',m.correlationScale,v=>u('correlationScale',v),0,2,.1),numeric('Start offset (sessions)',m.startSession,v=>u('startSession',v),0,m.sessions-21));
 $('strategies').replaceChildren(...['a','b'].map(side=>{const f=draft[side],label=side.toUpperCase(),details=document.createElement('details'),summary=document.createElement('summary'),fields=document.createElement('div');details.open=false;summary.textContent=`Experiment ${label} | ${f.strategy}`;fields.className='fields';
 const set=(k,v)=>f[k]=v;
 fields.append(select(`${label} strategy`,f.strategy,STRATEGY_OPTIONS,v=>{set('strategy',v);const d=formConfig(defaultConfig(v));f.hold=d.hold;f.weights=d.weights;configure();document.querySelectorAll('#strategies>details')[side==='a'?0:1].open=true;}),...[
 ['capital','Initial capital ($)',1,1e9,1],['allocation','Position allocation (%)',.1,100,.1],['slots','Concurrent slots',1,50,1],['maxEntries','New entries/day',1,20,1],['hold','Hold sessions',1,60,1],['slippageBps','Slippage per side (bps)',0,500,1],['commissionBps','Commission per side (bps)',0,500,1]
 ].map(([k,n,min,max,step])=>{const control=numeric(`${label} ${n}`,f[k],v=>set(k,v),min,max,step);control.querySelector('input').disabled=k==='hold'&&isSetup(f.strategy);return control;}));
 const weights=document.createElement('details'),ws=document.createElement('summary'),wf=document.createElement('div');weights.className='weight-group';ws.textContent='Factor weights (%)';wf.className='fields';['Momentum','Pullback','Reversal','Volume'].forEach((n,i)=>wf.append(numeric(`${label} ${n}`,f.weights[i],v=>f.weights[i]=v,0,100)));weights.append(ws,wf);if(!hasFrozenWeights(f.strategy))fields.append(weights);else {const note=document.createElement('p');note.className='note';note.textContent=isSetup(f.strategy)?'Frozen setup horizons and legacy tie-break score.':'Annual signed IC weights; hybrid uses frozen V2 in risk-on.';fields.append(note);}details.append(summary,fields);return details;}));
}
const metricNames={'Benchmark return':'SMI return','Return difference vs benchmark':'Return difference vs SMI','Benchmark beta':'SMI beta','Benchmark correlation':'SMI correlation','Profit factor':'Return-based profit factor'};
const metricHelp={'Total return':'Cumulative change in marked NAV relative to initial cash.','CAGR':'Annualized compound growth over elapsed calendar time.','Maximum drawdown':'Largest peak-to-trough loss in account equity.','Annual volatility':'Sample daily standard deviation × square root of 252.','Sharpe':'Annualized mean return divided by annualized volatility, zero hurdle.','Sortino':'Annualized mean return divided by downside deviation, zero hurdle.','Mean exposure':'Average daily invested value divided by account NAV.','Closed trades':'Number of filled entries that exited within the evaluation window.','Trade expectancy':'Equal-weight average net percentage return per closed trade.','Return-based profit factor':'Sum of positive trade percentage returns divided by absolute sum of negative percentage returns.','SMI return':'Return of the independently generated common market factor index.','Return difference vs SMI':'Portfolio total return minus SMI return, in percentage points.','Execution cost ($)':'Sum of modeled per-side slippage and commissions in dollars.'};
function table(id,rows){const body=$(id).querySelector('tbody');body.replaceChildren(...rows.map(row=>{const tr=document.createElement('tr');row.forEach((v,i)=>{const cell=document.createElement(i===0?'th':'td');const label=i===0&&metricNames[v]?metricNames[v]:v;cell.textContent=label;if(i===0){cell.scope='row';if(metricHelp[label]){cell.title=metricHelp[label];cell.classList.add('metric-help');}}else if(String(v).startsWith('-'))cell.className='negative';tr.append(cell);});return tr;}));}
function chart(id,series,dates,format=num,reference=null){
 const colors=displayColors();series=series.filter(s=>s.key==='Difference'||$('show-'+s.key).checked);
 const values=series.flatMap(s=>s.values.filter(Number.isFinite));if(!values.length){$(id).textContent='No measurable observations.';return;}
 let low=Math.min(...values,...(reference===null?[]:[reference])),high=Math.max(...values,...(reference===null?[]:[reference]));if(low===high){const pad=format===pct?.01:1;low-=pad;high+=pad;}const padding=(high-low)*.07;low-=padding;high+=padding;
 const w=Math.max(280,$(id).clientWidth||720),h=w<500?220:280,left=55,right=14,top=12,bottom=35,x=i=>left+i/Math.max(1,dates.length-1)*(w-left-right),y=v=>top+(high-v)/(high-low)*(h-top-bottom);
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox',`0 0 ${w} ${h}`);svg.setAttribute('role','img');svg.setAttribute('aria-label',`${id} synthetic experiment chart`);
 function element(type,attrs,text){const e=document.createElementNS(ns,type);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!=null)e.textContent=text;svg.append(e);return e;}
 for(let i=0;i<=4;i++){const v=low+(high-low)*i/4,yy=y(v);element('line',{x1:left,x2:w-right,y1:yy,y2:yy,stroke:'#d8e1e7','stroke-width':.65});element('text',{x:left-7,y:yy+4,'text-anchor':'end'},format(v));}
 const ticks=w<500?2:4;for(let i=0;i<=ticks;i++){const j=Math.round((dates.length-1)*i/ticks);element('text',{x:x(j),y:h-12,'text-anchor':i===0?'start':i===ticks?'end':'middle'},dates[j].slice(0,7));}
 if(reference!==null)element('line',{x1:left,x2:w-right,y1:y(reference),y2:y(reference),stroke:'#9babb7','stroke-dasharray':'2 4','stroke-width':1});
 series.forEach((s,n)=>{let path='',connected=false;s.values.forEach((v,i)=>{if(Number.isFinite(v)){path+=`${connected?'L':'M'}${x(i).toFixed(2)},${y(v).toFixed(2)} `;connected=true;}else connected=false;});element('path',{d:path,fill:'none',stroke:colors[s.key],'stroke-width':2,'stroke-dasharray':s.key==='Benchmark'?'3 4':s.key==='B'?'8 4':''});});
 const legend=document.createElement('div');legend.className='legend';series.forEach((s,n)=>{const label=document.createElement('span'),i=document.createElement('i');i.style.borderTop='3px '+(s.key==='A'||s.key==='Difference'?'solid':'dashed')+' '+colors[s.key];const end=s.values.findLast(Number.isFinite);label.append(i,s.name+' '+(end===undefined?'—':format(end)));legend.append(label);});$(id).replaceChildren(svg,legend);
}
let boot=null;
function bootstrap(){if(!result)return;const max=result.a.equity.length;for(const option of $('block').options)option.disabled=Number(option.value)>max;if(Number($('block').value)>max)$('block').value='10';boot=pairedBootstrap(result,Number($('block').value),Number($('reps').value));table('bootstrap',boot.rows);const d=boot.difference;$('bootstrap-difference').textContent='B − A return P05 / P50 / P95: '+pct(d.p05)+' / '+pct(d.median)+' / '+pct(d.p95)+'. Positive difference: '+pct(d.positive);}
const primaryNames=new Set(['Total return','CAGR','Maximum drawdown','Annual volatility','Sharpe','Sortino','Mean exposure','Closed trades','Trade expectancy','Profit factor','Return difference vs benchmark','Benchmark return']);
function setHeaders(id,extra=false){const head=$(id).querySelectorAll('thead th');if(head.length>=3){head[1].textContent='A | '+result.a.config.strategy;head[2].textContent='B | '+result.b.config.strategy;head[1].style.color=displayColors().A;head[2].style.color=displayColors().B;}}
function statsStrip(id){
 const a=experimentStats(result.a),b=experimentStats(result.b),items=[[result.a.config.strategy+' return',pct(a.totalReturn),'CAGR '+pct(a.cagr),displayColors().A],[result.b.config.strategy+' return',pct(b.totalReturn),'CAGR '+pct(b.cagr),displayColors().B],['SMI return',pct(a.benchmarkReturn),'Generated market factor',displayColors().Benchmark],['Max drawdown A / B',pct(a.maxDrawdown)+' / '+pct(b.maxDrawdown),'Peak-to-trough loss','#1a3043']];
 $(id).replaceChildren(...items.map(([label,value,detail,color])=>{const el=document.createElement('div');el.className='stat';const name=document.createElement('span'),val=document.createElement('strong'),sub=document.createElement('small');name.textContent=label;val.textContent=value;val.style.color=color;sub.textContent=detail;el.append(name,val,sub);return el;}));
}
function groupedBars(id,series,labels,format,selection=true){
 const container=$(id),colors=displayColors(),visible=series.filter(s=>!selection||$('show-'+s.key).checked);
 const values=visible.flatMap(s=>s.values.filter(Number.isFinite)),low=Math.min(0,...values),high=Math.max(0,...values);
 if(!values.length){container.textContent='Select a series to display.';return;}
 const width=Math.max(300,container.clientWidth||650),height=230,left=56,top=14,bottom=32,right=8;
 const span=high-low||1,y=v=>top+(high-v)/span*(height-top-bottom),ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox',`0 0 ${width} ${height}`);svg.setAttribute('role','img');svg.setAttribute('aria-label',id+' simulated comparison');
 function add(type,attrs,txt){const e=document.createElementNS(ns,type);for(const [k,v]of Object.entries(attrs))e.setAttribute(k,v);if(txt!==undefined)e.textContent=txt;svg.append(e);return e;}
 for(let i=0;i<=4;i++){const value=low+span*i/4;if(!Number.isFinite(value))continue;const yy=y(value);add('line',{x1:left,x2:width-right,y1:yy,y2:yy,stroke:'#d8e1e7'});add('text',{x:left-6,y:yy+4,'text-anchor':'end'},format(value));}
 add('line',{x1:left,x2:width-right,y1:y(0),y2:y(0),stroke:'#738897','stroke-width':1});
 const group=(width-left-right)/labels.length,bar=Math.max(1,Math.min(24,group*.72/visible.length));
 labels.forEach((label,i)=>{
  const x=left+group*(i+.5);
  if(labels.length<=8||i%Math.ceil(labels.length/8)===0)add('text',{x,y:height-10,'text-anchor':'middle'},label);
  visible.forEach((s,j)=>{const v=s.values[i];if(!Number.isFinite(v))return;const mark=add('rect',{x:x+(j-visible.length/2)*bar,y:Math.min(y(v),y(0)),width:Math.max(1,bar-1),height:Math.max(1,Math.abs(y(v)-y(0))),fill:colors[s.key],opacity:s.key==='Benchmark'?.75:1});const title=document.createElementNS(ns,'title');title.textContent=s.name+' '+label+': '+format(v);mark.append(title);});
 });
 const legend=document.createElement('div');legend.className='legend';for(const s of visible){const label=document.createElement('span'),mark=document.createElement('i');mark.style.borderTop='4px solid '+colors[s.key];label.append(mark,s.name);legend.append(label);}container.replaceChildren(svg,legend);
}
function signalView(){
 const d=result.diagnostics,ratio=(v,n)=>n?pct(v/n):'—';
 const identical=result.a.equity.every((row,i)=>Math.abs(row.equity/result.a.config.capital-result.b.equity[i].equity/result.b.config.capital)<1e-12);
 const statement=(identical?'Normalized wealth paths are identical. ':'')+`${integer(d.identicalOrderedDays)} of ${integer(d.activeSelectionDays)} active selection days had the same ordered picks; selected-symbol overlap ${pct(d.selectionOverlap)}. ${integer(d.sameTradeSelections)} common entry signals; ${integer(d.onlyATrades)} A-only and ${integer(d.onlyBTrades)} B-only filled trades.`;
 for(const id of ['overview-similarity','comparison-similarity','lab-similarity'])$(id).textContent=statement;
 const findings=experimentFindings(result);for(const id of ['comparison-findings','lab-findings'])$(id).replaceChildren(...findings.messages.map(m=>{const row=document.createElement('div'),term=document.createElement('dt'),detail=document.createElement('dd');row.className='finding';term.textContent=m.label;detail.textContent=m.text;row.append(term,detail);return row;}));
 table('similarity',[['Active selection days',integer(d.activeSelectionDays)],['Identical ordered picks',integer(d.identicalOrderedDays)],['Differing ordered picks',integer(d.differentOrderedDays)],['Ranked list differs',integer(d.rankChangeDays)],['Selected-symbol overlap',pct(d.selectionOverlap)],['V2 penalty-eligible candidates (all regimes)',integer(d.penaltyActivations)],['Identical filled symbol / signal-date selections',integer(d.sameTradeSelections)],['A-only fills',integer(d.onlyATrades)],['B-only fills',integer(d.onlyBTrades)]]);
 const measures=[['Selected orders','selected'],['Active position blocks','activeBlocked'],['Terminal horizon blocks','horizonBlocked'],['Capacity blocks','capacityBlocked'],['Cash blocks','cashBlocked'],['Filled trades','filled'],['No new signals (sessions)','noSignalDays'],['No fills (sessions)','noEntryDays']];
 table('order-diagnostics',[...measures.map(([name,k])=>[name,integer(d.a[k]),integer(d.b[k])]),['Mean capital utilization',pct(d.a.meanExposure),pct(d.b.meanExposure)]]);
 table('filters',Object.entries(d.rejected).map(([name,value])=>[({adv:'Average dollar volume',priceHistory:'Complete price history',volumeHistory:'Positive volume history',relativeVolume:'Relative volume',price:'Minimum price',momentum:'63-session momentum',pullback:'5-session pullback',reversal:'1-session reversal'})[name],integer(value),ratio(value,['adv','price','priceHistory','volumeHistory'].includes(name)?d.observations:d.tradable)]));
 $('funnel').replaceChildren(...[['Stock-session observations',d.observations],['Tradable',d.tradable],['Base candidates',d.candidates],['Allowed regime',d.candidates-d.regimeBlocked]].map(([label,value])=>{const row=document.createElement('div'),name=document.createElement('span'),track=document.createElement('div'),bar=document.createElement('span'),count=document.createElement('b');row.className='funnel-row';name.textContent=label;track.className='funnel-track';bar.style.width=(100*value/d.observations)+'%';track.append(bar);count.textContent=integer(value);row.append(name,track,count);return row;}));
}
function stress(){if(!result)return;const shock=Number($('shock').value)/100;const scenario=portfolioShock(result,shock),accounts=[['a',result.a],['b',result.b]].map(([side,r])=>r.config.strategy+' '+money(scenario[side].ending)+' ('+pct(scenario[side].change)+', exposure '+pct(scenario[side].exposure)+')');$('stress-result').textContent='Common high-exposure snapshot '+scenario.date+' | shock '+pct(shock)+': '+accounts.join(' | ');}
function render(){
 const a=result.a,b=result.b,dates=a.equity.map(r=>r.date);
 const modelLabel=config=>{const defaults=defaultConfig(config.strategy);return config.strategy+(config.hold!==defaults.hold||config.weights.some((value,i)=>Math.abs(value-defaults.weights[i])>1e-8)?' (experimental variant)':'');};
 $('comparison').textContent=modelLabel(a.config)+' vs '+modelLabel(b.config);$('market-info').textContent=(SCENARIO_OPTIONS.find(s=>s[0]===result.marketConfig.scenario)?.[1]??result.marketConfig.scenario)+' | '+result.marketConfig.generator+' | seed '+result.marketConfig.seed+' | '+dates.length+' sessions | '+result.marketConfig.symbolCount+' equities | '+dates[0]+' to '+dates.at(-1);
 const pair=(map)=>[a,b].map((r,i)=>({key:['A','B'][i],name:['A','B'][i]+' | '+r.config.strategy,values:r.equity.map(row=>map(row,r.config))}));
 const wealth=pair((r,c)=>r.equity/c.capital*100),series=[...wealth,{key:'Benchmark',name:'SMI',values:a.equity.map(r=>r.benchmark/a.config.capital*100)}];
 for(const id of ['wealth','overview-wealth','lab-wealth'])chart(id,series,dates,num,100);
 for(const id of ['difference','overview-difference','lab-difference']){$(id+'-panel').hidden=!$('show-difference').checked;if($('show-difference').checked)chart(id,[{key:'Difference',name:'B minus A',values:wealth[0].values.map((v,i)=>(wealth[1].values[i]-v)/100)}],dates,pct,0);}
 const draw=[a,b].map((r,i)=>{let peak=r.config.capital;return {key:['A','B'][i],name:['A','B'][i]+' | '+r.config.strategy,values:r.equity.map(row=>{peak=Math.max(peak,row.equity);return row.equity/peak-1;})};});chart('drawdown',draw,dates,pct,0);
 const risks=[a,b].map(r=>rollingRisk(r.equity));
 for(const [field,format] of [['beta',num],['sharpe',num],['volatility',pct],['correlation',num]])chart(field,[a,b].map((r,i)=>({key:['A','B'][i],name:['A','B'][i]+' | '+r.config.strategy,values:risks[i].map(row=>row[field])})),dates,format,0);
 chart('exposure',pair(r=>r.exposure),dates,pct,0);chart('concentration',pair(r=>r.largest_weight),dates,pct,0);
 const yearSeries=[a,b].map((r,i)=>({key:['A','B'][i],name:r.config.strategy,rows:annualReturns(r.equity,r.config.capital)}));yearSeries.push({key:'Benchmark',name:'SMI',rows:annualReturns(a.equity,a.config.capital,'benchmark')});
 const years=yearSeries[0].rows.map(r=>r.year),yearBars=yearSeries.map(s=>({...s,values:years.map(y=>s.rows.find(r=>r.year===y)?.value??null)}));for(const id of ['annual-chart','overview-annual'])groupedBars(id,yearBars,years,pct);
 const months=[...new Set(dates.map(d=>d.slice(0,7)))];groupedBars('activity',[a,b].map((r,i)=>({key:['A','B'][i],name:r.config.strategy,values:months.map(month=>r.trades.filter(t=>t.entry_date.startsWith(month)).length)})),months,integer);
 const metrics=comparisonMetrics(result);for(const id of ['metrics','overview-metrics','metrics-advanced','annual','regimes','trades','costs','order-diagnostics'])setHeaders(id);
 $('label-A').textContent='A | '+a.config.strategy;$('label-B').textContent='B | '+b.config.strategy;
 table('metrics',metrics.filter(row=>primaryNames.has(row[0])));table('overview-metrics',metrics.filter(row=>['Total return','CAGR','Maximum drawdown','Sharpe','Mean exposure','Closed trades','Trade expectancy','Profit factor'].includes(row[0])));table('metrics-advanced',metrics);
 const diagnostics=comparisonDiagnostics(result);for(const name of ['annual','regimes','trades','costs'])table(name,diagnostics[name]);
 for(const id of ['overview-kpis','lab-kpis'])statsStrip(id);signalView();stress();
 const f=result.factorResearch;$('factor-context').textContent=integer(f.candidateCount)+' candidate observations in the common evaluation period, with all forward horizons available. Equal-weighted theoretical close-to-close labels; overlapping outcomes are dependent. Quintiles are fixed percentile bands [0, .20), [.20, .40), etc., so candidate counts need not balance. Daily regime attribution uses same-day closing breadth and is retrospective.';
 table('horizons',f.horizons.map(r=>[r.horizon,pct(r.mean),integer(r.count)]));table('quintiles',f.quintiles.map(r=>[r.factor,...r.bins.map(b=>pct(b.mean)+' (n='+b.count+')')]));table('rank-ic',f.rankIC.map(r=>[r.factor,num(r.value),integer(r.days)]));
 table('ledger',[a,b].flatMap((r,i)=>r.trades.slice(-20).reverse().map(t=>[['A','B'][i]+' | '+r.config.strategy,t.symbol,t.entry_date,t.exit_date,pct(t.net_return),money(t.pnl)])));
 $('weights-panel').hidden=!result.walkForwardWeights?.length;
 table('fitted-weights',(result.walkForwardWeights||[]).map(r=>[r.year,r.trainStart+'–'+r.trainEnd,...r.weights.map(pct)]));bootstrap();configureQuick();
}
function showSuite(force=false){
 if(!result)return;
 const market=result.marketConfig,fingerprint=JSON.stringify(market);
 if(!force&&fingerprint===suiteKey)return;
 suiteKey=fingerprint;suite=null;table('all-model-table',[]);$('export-all').disabled=true;
 $('suite-context').textContent='Executing all seven eligible models on the completed market…';
 $('run-all').disabled=true;
 setTimeout(()=>{
  try{
   if(suiteKey!==fingerprint)return;
   suite=runAllModels(market);
   $('suite-context').textContent=`Common dates ${suite.start} to ${suite.end} | ${integer(suite.sessions)} sessions | seed ${suite.marketConfig.seed}. SMI return ${pct(suite.models[0].smiReturn)}. ${suite.assumptions}`;
   table('all-model-table',suite.models.map(m=>[m.strategy,m.classification,pct(m.totalReturn),pct(m.cagr),num(m.sharpe),pct(m.maxDrawdown),pct(m.exposure),integer(m.trade.count)]));syncResultState();
  }catch(e){$('suite-context').textContent='All-model study unavailable: '+e.message;}
  finally{if(suiteKey===fingerprint)$('run-all').disabled=false;}
 },0);
}
function runScenarios(){
 scenarioStudy=null;scenarioKey=null;table('scenario-table',[]);$('export-scenarios').disabled=true;
 try{
  const {marketConfig,a}=validatedInputs(draft),first=$('scenario-first').value,second=$('scenario-second').value;
  $('scenario-status').textContent='Executing two separate markets…';
  scenarioStudy=runScenarioComparison(marketConfig,a,first,second);
  table('scenario-table',scenarioStudy.runs.map(r=>[SCENARIO_OPTIONS.find(s=>s[0]===r.scenario)?.[1]??r.scenario,r.start+' to '+r.end,pct(r.totalReturn),pct(r.smiReturn),num(r.sharpe),pct(r.maxDrawdown),integer(r.trade.count),pct(r.exposure)]));
  scenarioKey=scenarioFingerprint(draft,first,second);
  scenarioMessage=`Completed separate scenario study | ${scenarioStudy.strategyConfig.strategy} | generator ${marketConfig.generator} | seed ${marketConfig.seed} | slippage ${scenarioStudy.strategyConfig.slippageBps} bps per side. Each row uses its own market trajectory; dates are reported separately.`;
  syncScenarioState();
 }catch(e){$('scenario-status').textContent=e.message;$('export-scenarios').disabled=!scenarioStudy;}
}
function loadGuided(id){
 const guide=GUIDED_EXPERIMENTS.find(g=>g.id===id);
 if(!guide)return;
 draft=restoredDraft(guidedConfiguration(id));activeGuide=guide;pendingScenario=id==='scenario';
 if(pendingScenario){$('scenario-first').value='mixed';$('scenario-second').value='stress';$('scenario-panel').open=true;}
 configure();configureQuick();navigate('lab');$('guided-context').hidden=false;$('guided-context').textContent=guide.title+': '+guide.question;scheduleRun();
}
function guideHelp(id){navigate('guide',false);const section=$(id);if(section){section.scrollIntoView({block:'start'});section.focus({preventScroll:true});}else window.scrollTo(0,0);}
function guidedList(){
 for(const id of ['overview-guides','guide-experiment-list'])$(id).replaceChildren(...GUIDED_EXPERIMENTS.map(g=>{const row=document.createElement('div'),title=document.createElement('h3'),question=document.createElement('p'),button=document.createElement('button');row.className='guided-row';title.textContent=g.title;question.textContent=g.question;button.className='guide-load';button.type='button';button.dataset.guide=g.id;button.textContent=g.id==='scenario'?'Load scenario study':g.id==='cost'?'Load 5 vs 50 bps':'Load '+g.pair.join(' vs ');row.append(title,question,button);return row;}));
}
function configureQuick(){
 const choices=STRATEGY_OPTIONS,update=(side,strategy)=>{if(activeGuide){activeGuide=null;$('guided-context').hidden=true;}draft[side]={...formConfig(defaultConfig(strategy)),capital:draft[side].capital};configure();scheduleRun();};
 const go=select('Comparison scenario',draft.market.scenario,SCENARIO_OPTIONS,v=>{activeGuide=null;$('guided-context').hidden=true;draft.market.scenario=v;configure();scheduleRun();});
 $('quick-controls').replaceChildren(select('Model A',draft.a.strategy,choices,v=>update('a',v)),select('Model B',draft.b.strategy,choices,v=>update('b',v)),go);
}
function run(){
 try{const inputs=validatedInputs(draft),next=runComparison(inputs.marketConfig,inputs.a,inputs.b);result=next;last=inputFingerprint(draft);render();running=false;setStatus('Experiment complete');if(currentPage==='comparison')showSuite();if(pendingScenario){pendingScenario=false;runScenarios();}}
 catch(e){running=false;pendingScenario=false;setStatus(e.message,true);}finally{document.querySelector('.run-button').disabled=false;}
}
function scheduleRun(){
 if(running)return;running=true;document.querySelector('.run-button').disabled=true;setStatus('Executing paired portfolios…');setTimeout(run,0);
}
function navigate(page,scroll=true){
 if(!['overview','comparison','evolution','lab','methodology','guide'].includes(page))page='overview';
 currentPage=page;document.querySelectorAll('[data-page]').forEach(el=>el.hidden=el.dataset.page!==page);document.querySelectorAll('.navigation button').forEach(el=>el.setAttribute('aria-current',el.dataset.nav===page?'page':'false'));
 $('visibility').hidden=!['overview','comparison','lab'].includes(page);$('run-context').hidden=!['overview','comparison','lab'].includes(page);
 if(location.hash!=='#'+page)history.replaceState(null,'','#'+page);
 if(result){render();if(page==='comparison')showSuite();}if(scroll)window.scrollTo({top:0,behavior:'instant'});
}
function modelTimeline(){
 const status={'V1':'Executable','V2':'Executable','V2a':'Exploratory execution','V3':'Executable walk-forward','V3 hybrid':'Executable regime hybrid','V4':'Theoretical gate','V5':'Theoretical research','V6':'Retrospective setup execution','V7':'Retrospective setup execution'};
 $('timeline').replaceChildren(...timeline.map(row=>{
  const note=MODEL_RESEARCH[row.version],item=document.createElement('section');item.className='timeline-row';
  const version=document.createElement('div');version.className='timeline-version';version.textContent=row.version;
  const heading=document.createElement('div'),title=document.createElement('h2'),period=document.createElement('p'),state=document.createElement('span');title.textContent=row.title;period.textContent='Historical research: '+row.period;state.className='status';state.textContent=status[row.version]??row.result_class;heading.append(title,period,state);
  const body=document.createElement('div'),objective=document.createElement('p');objective.textContent=note.objective;body.append(objective);
  const description=document.createElement('details'),summary=document.createElement('summary'),list=document.createElement('dl');description.className='model-description';summary.textContent='Research details';description.append(summary,list);
  for(const [label,value]of [['Method and factors',note.method],['Changes from related models',note.change],['Financial intuition',note.intuition],['Evidence and what it demonstrates',note.evidence],['Limitations',note.limitations],['Reviewed source code',note.source]]){const term=document.createElement('dt'),detail=document.createElement('dd');term.textContent=label;detail.textContent=value;list.append(term,detail);}
  body.append(description);if(note.guide){const launch=document.createElement('button');launch.type='button';launch.className='text-action';launch.dataset.guide=note.guide;launch.textContent='Load model experiment';body.append(launch);}
  item.append(version,heading,body);return item;
 }));
}
function download(name,value){if(downloadUrl)URL.revokeObjectURL(downloadUrl);const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'});downloadUrl=URL.createObjectURL(blob);const link=document.createElement('a');link.id='download-again';link.href=downloadUrl;link.download=name;link.textContent='Download '+name;const status=$('download-status');status.hidden=false;status.replaceChildren(document.createTextNode('JSON prepared ('+integer(blob.size)+' bytes). File reflects the inputs or result at export time. '),link);link.click();}
function attempt(action){try{action();}catch(e){setStatus(e.message,true);}}
for(const id of ['scenario-first','scenario-second'])$(id).addEventListener('change',syncScenarioState);
$('form').addEventListener('submit',e=>{e.preventDefault();scheduleRun();});$('reset').addEventListener('click',()=>{draft=initialDraft();activeGuide=null;$('guided-context').hidden=true;configure();configureQuick();dirty();});$('save').addEventListener('click',()=>attempt(()=>{localStorage.setItem(key,JSON.stringify(configDocument(draft)));setStatus('Configuration saved in this browser.');}));$('load').addEventListener('click',()=>attempt(()=>{const saved=localStorage.getItem(key);if(!saved)throw new Error('No saved configuration.');draft=restoredDraft(JSON.parse(saved));configure();configureQuick();dirty();}));$('export-config').addEventListener('click',()=>attempt(()=>download('synthetic-experiment-config.json',configDocument(draft))));$('export-results').addEventListener('click',()=>{if(result)download('synthetic-experiment-results.json',experimentExport(result));});$('import').addEventListener('change',async e=>{try{if(e.target.files[0]){draft=restoredDraft(JSON.parse(await e.target.files[0].text()));configure();configureQuick();dirty();}}catch(err){setStatus(err.message,true);}finally{e.target.value='';}});$('block').addEventListener('change',bootstrap);$('reps').addEventListener('change',bootstrap);$('export-bootstrap').addEventListener('click',()=>{if(boot)download('synthetic-bootstrap-results.json',{...boot,marketConfig:result.marketConfig,aConfig:result.a.config,bConfig:result.b.config});});for(const key of ['A','B','Benchmark','difference'])$('show-'+key).addEventListener('change',()=>{if(result)render();});document.addEventListener('click',e=>{const button=e.target.closest('button');if(!button)return;if(button.dataset.nav)navigate(button.dataset.nav);else if(button.dataset.guide)loadGuided(button.dataset.guide);else if(button.dataset.help)guideHelp(button.dataset.help);});$('run-all').addEventListener('click',()=>showSuite(true));$('export-all').addEventListener('click',()=>{if(suite)download('synthetic-all-model-study.json',suite);});$('run-scenarios').addEventListener('click',runScenarios);$('export-scenarios').addEventListener('click',()=>{if(scenarioStudy)download('synthetic-scenario-study.json',scenarioStudy);});for(const id of ['scenario-first','scenario-second'])for(const [value,name]of SCENARIO_OPTIONS){const o=document.createElement('option');o.value=value;o.textContent=name;$(id).append(o);}$('scenario-first').value='mixed';$('scenario-second').value='stress';guidedList();window.addEventListener('hashchange',()=>navigate(location.hash.slice(1),false));document.querySelectorAll('.advanced').forEach(details=>details.addEventListener('toggle',()=>{if(details.open&&result)render();}));$('shock').addEventListener('input',stress);$('engine-version').textContent=ENGINE_VERSION;modelTimeline();configure();navigate(location.hash.slice(1)||'overview',false);scheduleRun();$('launch-help').hidden=true;let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(result)render();},120);});
