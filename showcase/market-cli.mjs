/** Portable Node entry point. `node showcase/market-cli.mjs --help` */
import {parseArgs} from 'node:util';
import {readFileSync,writeFileSync} from 'node:fs';
import {generateMarket,buildFactors,defaultConfig,simulate,candidateDiagnostics,runComparison,experimentExport,ENGINE_VERSION} from '../src/content/dashboard/research-engine.mjs';

import {restoredDraft,validatedInputs} from '../src/content/dashboard/experiment-config.mjs';

const {values}=parseArgs({options:{seed:{type:'string',default:'86117'},sessions:{type:'string',default:'1305'},symbols:{type:'string',default:'96'},scenario:{type:'string',default:'mixed'},generator:{type:'string',default:'multifactor-v2'},mode:{type:'string',default:'research'},config:{type:'string'},output:{type:'string'},help:{type:'boolean'}}});
if(values.help){console.log('Modes: research (default portfolio and candidate inputs), market (OHLCV), experiment (two configurations via --config). Options: --seed --sessions --symbols --scenario --generator --output. All outputs are synthetic.');process.exit(0);}
const config={seed:Number(values.seed),sessions:Number(values.sessions),symbolCount:Number(values.symbols),scenario:values.scenario,generator:values.generator};
let output;
if(values.mode==='experiment'){
  const saved=JSON.parse(readFileSync(values.config,'utf8'));
  const inputs=validatedInputs(restoredDraft(saved));
  output=experimentExport(runComparison(inputs.marketConfig,inputs.a,inputs.b));
}else{
  const market=generateMarket(config);
  if(values.mode==='market')output={classification:'synthetic',engineVersion:ENGINE_VERSION,...market};
  else if(values.mode==='research'){
    const factors=buildFactors(market),runs=['V1','V2'].map(model=>simulate(market,factors,defaultConfig(model)));
    output={classification:'synthetic',engineVersion:ENGINE_VERSION,marketConfig:market.config,runs,candidates:candidateDiagnostics(market,factors)};
  }else throw new Error('Unknown mode.');
}
const json=JSON.stringify(output);
if(values.output)writeFileSync(values.output,json,{flag:'wx'});else process.stdout.write(json);
