/** Build authored ES modules with a common content version to prevent mixed cached assets. */
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=dirname(dirname(fileURLToPath(import.meta.url)));
const output=join(root,'portable-workbench');
mkdirSync(output,{recursive:true});
const files=new Map();
for(const name of ['index.html','portable.mjs','portable.css','model-notes.mjs','context.mjs'])files.set(name,readFileSync(join(root,'showcase','portable-src',name),'utf8'));
for(const name of ['market.mjs','strategy.mjs','execution.mjs','research-engine.mjs','analytics.mjs','experiment-config.mjs','research-communication.mjs'])files.set(name,readFileSync(join(root,'src','content','dashboard',name),'utf8'));
const preview=readFileSync(join(root,'docs','screenshots','social-preview.jpg'));
const digest=createHash('sha256');
for(const [name,source] of files)digest.update(name).update(source);
digest.update('social-preview.jpg').update(preview);
const version=digest.digest('hex').slice(0,12);
for(const [name,source] of files){
 const text=name.endsWith('.mjs')?source.replace(/(from ['"]\.\/[^'"]+\.mjs)(['"])/g,'$1?v='+version+'$2'):name==='index.html'?source.replace(/(portable\.(?:mjs|css))(")/g,'$1?v='+version+'$2'):source;
 writeFileSync(join(output,name),text);
}
writeFileSync(join(output,'social-preview.jpg'),preview);
console.log('Built portable-workbench/ (content version '+version+', dependency-free, local HTTP).');
