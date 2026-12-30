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

test('portable build exposes a complete social preview and copies the approved image',()=>{
 const base=new URL('../portable-workbench/',import.meta.url);
 const html=readFileSync(new URL('index.html',base),'utf8');
 const description=html.match(/<meta name="description" content="([^"]+)">/);
 assert.ok(description&&description[1].length>=100);
 assert.ok(html.includes('<meta property="og:title" content="Systematic Equity Research Workbench">'));
 assert.ok(html.includes('<meta property="og:description" content="'+description[1]+'">'));
 assert.ok(html.includes('<meta property="og:image" content="https://gavingagnongit.github.io/systematic-equity-research-workbench/social-preview.jpg">'));
 assert.ok(html.includes('<meta property="og:image:width" content="1200">'));
 assert.ok(html.includes('<meta property="og:image:height" content="627">'));
 assert.deepEqual(readFileSync(new URL('social-preview.jpg',base)),readFileSync(new URL('../docs/screenshots/social-preview.jpg',import.meta.url)));
});
