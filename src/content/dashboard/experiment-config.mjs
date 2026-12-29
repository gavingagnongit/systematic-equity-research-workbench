/** Shared input/configuration contract for browser and portable workbench. */
import {defaultConfig,validateConfig,validateMarketConfig,ENGINE_VERSION} from './research-engine.mjs';

export const DEFAULT_MARKET={seed:86117,scenario:'mixed',sessions:1305,symbolCount:96,driftScale:1,volatilityScale:1,correlationScale:1,startSession:0,generator:'multifactor-v2'};
export const formConfig=config=>({...config,allocation:config.allocation*100,weights:config.weights.map(v=>v*100)});
export const defaults=()=>({market:{...DEFAULT_MARKET},a:formConfig(defaultConfig('V1')),b:formConfig(defaultConfig('V2'))});
const parseNumber=value=>value===''?NaN:Number(value);
function engineConfig(form){
  return validateConfig({...form,...Object.fromEntries(['capital','slots','maxEntries','hold','slippageBps','commissionBps'].map(key=>[key,parseNumber(form[key])])),allocation:parseNumber(form.allocation)/100,weights:form.weights.map(v=>parseNumber(v)/100)});
}
export function validatedInputs(draft){
  const marketConfig=validateMarketConfig({...draft.market,...Object.fromEntries(['seed','sessions','symbolCount','driftScale','volatilityScale','correlationScale','startSession'].map(key=>[key,parseNumber(draft.market[key]??DEFAULT_MARKET[key])]))});
  return {marketConfig,a:engineConfig(draft.a),b:engineConfig(draft.b)};
}
export const configDocument=draft=>({classification:'synthetic',schemaVersion:1,engineVersion:ENGINE_VERSION,...validatedInputs(draft)});
export function restoredDraft(saved){
  if(saved?.classification!=='synthetic'||saved.schemaVersion!==1)throw new Error('Choose a synthetic experiment configuration (schema 1).');
  if(!saved.marketConfig||!saved.a||!saved.b||[saved.marketConfig,saved.a,saved.b].some(value=>typeof value!=='object'||Array.isArray(value)))throw new Error('Configuration must contain marketConfig and both account configurations.');
  return {market:validateMarketConfig({...saved.marketConfig,generator:saved.marketConfig.generator??'legacy'}),a:formConfig(validateConfig(saved.a)),b:formConfig(validateConfig(saved.b))};
}
export function inputFingerprint(draft){try{return JSON.stringify(validatedInputs(draft));}catch{return null;}}

export function completedExperimentState(draft,completed,running){
  if(running)return {current:false,message:'Executing paired portfolios…'};
  if(!completed)return {current:false,message:'No completed experiment. Run to calculate.'};
  const current=inputFingerprint(draft)===completed;
  return {current,message:current?'Experiment complete':'Inputs changed. Showing previous completed experiment; run to recalculate.'};
}

export function scenarioFingerprint(draft,first,second){
  try{
    const {marketConfig,a}=validatedInputs(draft);
    return JSON.stringify({first:validateMarketConfig({...marketConfig,scenario:first}),second:validateMarketConfig({...marketConfig,scenario:second}),a});
  }catch{return null;}
}
