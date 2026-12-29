/** Reproduce the selected synthetic presentation exhibits using engine 2.1.0. */
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {runComparison,experimentStats,ENGINE_VERSION} from '../src/content/dashboard/research-engine.mjs';

const read=name=>JSON.parse(fs.readFileSync(new URL(name,import.meta.url),'utf8'));
const audit=read('./audit-engine.json');
const marketAudit=read('./audit-market.json');
assert.equal(audit.engineVersion,ENGINE_VERSION);
const studies={};
for(const item of audit.guided){
 const {marketConfig,a,b}=item.config;
 const compared=runComparison(marketConfig,a,b);
 const summaries=[compared.a,compared.b].map(run=>experimentStats(run));
 for(let i=0;i<2;i++)assert.ok(Math.abs(summaries[i].totalReturn-item.summary[i].totalReturn)<1e-12);
 const dates=compared.a.equity.map(r=>r.date);
 const accounts=[compared.a,compared.b].map((run,i)=>({strategy:run.config.strategy,config:run.config,summary:summaries[i],wealth:run.equity.map(row=>row.equity/run.config.capital*100),exposure:run.equity.map(row=>row.exposure)}));
 studies[item.id]={config:item.config,start:dates[0],end:dates.at(-1),sessions:dates.length,dates,accounts,smi:compared.a.equity.map(row=>row.benchmark/compared.a.config.capital*100),findings:item.findings};
}
const config=read('../examples/product-redesign-stress-config.json');
const stress=runComparison(config.marketConfig,config.a,config.b);
const stressSummary=[stress.a,stress.b].map(run=>({strategy:run.config.strategy,...experimentStats(run)}));
assert.equal(stressSummary[0].trade.count,816);
assert.ok(Math.abs(stressSummary[0].totalReturn+0.3746433680034419)<1e-12);
console.log(JSON.stringify({classification:'synthetic',engineVersion:ENGINE_VERSION,studies,allModels:audit.allModels,scenarioStudy:audit.scenarioStudy,stress:{config,start:stress.a.equity[0].date,end:stress.a.equity.at(-1).date,sessions:stress.a.equity.length,summary:stressSummary},verification:audit.combined,marketVerification:{configurations:marketAudit.rows.length,design:marketAudit.predetermined,riskOff:marketAudit.riskOff}},null,2));
