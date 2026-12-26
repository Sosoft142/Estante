import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Script } from 'node:vm';
import { spawnSync } from 'node:child_process';
const html=readFileSync('index.html','utf8');
let count=0;
for(const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
 const attrs=match[1],src=/\bsrc=["']([^"']+)["']/.exec(attrs)?.[1];
 if(src){
  if(src.startsWith('./')&&!existsSync(resolve(src.split(/[?#]/)[0])))throw Error('Script local ausente: '+src);
 }else{new Script(match[2],{filename:'index.html #script '+(++count)});}
}
for(const file of readdirSync('.').filter(n=>/\.js$/.test(n))){
 const result=spawnSync(process.execPath,['--check',file],{stdio:'inherit'});
 if(result.status!==0)process.exit(result.status||1);
}
for(const args of [['--test','qa/protected-sync.test.mjs','qa/offline.test.mjs','qa/field-sync.test.mjs'],...[["tests/regression.cjs"]],['qa/sync-header-browser.mjs']]){
 const result=spawnSync(process.execPath,args,{stdio:'inherit'});
 if(result.status!==0)process.exit(result.status||1);
}
console.log('Verificação completa aprovada.');
