import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('portable build binds HTML and the module graph to one content version',()=>{
 const base=new URL('../portable-workbench/',import.meta.url),read=name=>readFileSync(new URL(name,base),'utf8');
 const version=read('index.html').match(/portable\.mjs\?v=([a-f0-9]{12})/);
 assert.ok(version,'module entry must have a content fingerprint');
 assert.ok(read('index.html').includes('portable.css?v='+version[1]));
 for(const name of ['portable.mjs','research-engine.mjs','strategy.mjs','execution.mjs','experiment-config.mjs']){
  const references=[...read(name).matchAll(/from ['"]\.\/[^'"]+\.mjs([^'"]*)['"]/g)];
  assert.ok(references.every(ref=>ref[1]==='?v='+version[1]),name+' imports must be versioned together');
 }
});
