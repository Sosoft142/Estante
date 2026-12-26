import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
import {runInThisContext} from 'node:vm';
import {readFileSync} from 'node:fs';
const appName='Estante', root=resolve('.'), stamp='2026-12-26T12:00:00.000Z', token='fixture-token-1234567', id='abcde12345';
const cfg={
 leituras:{storage:'tracker-leituras:v1',baseKey:'tracker-leituras:sync:base-v1',file:'tracker-leituras.json',base:{versao:1,updatedAt:stamp,cfg:{},subjects:[{id:'s',name:'Matéria fictícia'}],texts:[{id:'t',subjectId:'s',name:'Original',notes:'',priority:'normal'}],tcc:{},arquivos:[]},record:p=>p.texts[0],title:'name',notes:'notes',connection:{'tracker-leituras:sync':JSON.stringify({token,gist:id,at:stamp,when:stamp})},disk:p=>p},
 Estante:{storage:'minha-estante:v2',baseKey:'minha-estante:sincronizado:base-v1',file:'minha-estante.json',base:{v:2,updatedAt:stamp,prefs:{},d:[{id:'b',title:'Original',notes:'',status:'nao_lido'}]},record:p=>p.d[0],title:'title',notes:'notes',connection:{'minha-estante:token':token,'minha-estante:gist':id,'minha-estante:sincronizado':stamp},disk:p=>({v:3,updatedAt:p.updatedAt,books:p.d})},
 concursos:{storage:'ocdf-prep',baseKey:'ocdf:sync:base-v1',file:'organizador-concursos.json',base:{v:2,updatedAt:stamp,t:{},qzl:[],cy:{},fc:{},ui:{},d:{concursos:[{id:'c',titulo:'Original',cargo:'Analista',notas:'',inscrita:false}],materias:[]}},record:p=>p.d.concursos[0],title:'titulo',notes:'notas',connection:{'ocdf:sync':JSON.stringify({token,gist:id,at:stamp,when:stamp})},disk:p=>({...p,at:p.updatedAt})}
}[appName];
runInThisContext(readFileSync(appName==='concursos'?'dist/suite-sync.js':'suite-sync.js','utf8'));
const {sealBackup,unsealBackup}=globalThis.RetomarSuite;
const protectedFile=cfg.file.replace(/\.json$/,'.enc.json');
let blob=await sealBackup(cfg.base,token,cfg.file),version=0,remote=structuredClone(cfg.base);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{try{let p=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(p!==root&&!p.startsWith(root+sep))throw Error();if((await stat(p)).isDirectory())p=resolve(p,'index.html');res.setHeader('Content-Type',mime[extname(p)]||'application/octet-stream');res.end(await readFile(p));}catch{res.statusCode=404;res.end('Not found');}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{channel:'chrome'}),headless:true,args:['--no-sandbox']});
const contexts=[];
async function device(local,width){
 const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});contexts.push(context);
 await context.route('**/*',async route=>{
  const req=route.request(),url=req.url();if(url.startsWith(origin)||url.startsWith('data:'))return route.continue();
  if(!url.startsWith('https://api.github.com/gists/'))return route.abort();
  const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,PATCH,OPTIONS','access-control-allow-headers':'*'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(req.method()==='PATCH'){const p=req.postDataJSON();assert.ok(p.files[protectedFile]);blob=p.files[protectedFile].content;remote=await unsealBackup(blob,token,cfg.file);version++;}
  return route.fulfill({status:200,contentType:'application/json',headers,body:JSON.stringify({id,public:false,updated_at:String(version),history:[{version:String(version)}],files:{[protectedFile]:{content:blob}}})});
 });
 await context.addInitScript(seeds=>{for(const [k,v] of Object.entries(seeds))if(localStorage.getItem(k)===null)localStorage.setItem(k,v);},{[cfg.storage]:JSON.stringify(cfg.disk(local)),[cfg.baseKey]:JSON.stringify({id,payload:cfg.base}),...cfg.connection});
 const page=await context.newPage();page.on('dialog',d=>d.dismiss());page.on('pageerror',e=>console.error('Page error:',e.message));
 await page.goto(origin,{waitUntil:'domcontentloaded'});
 return page;
}
async function confirmed(page){await page.waitForFunction(()=>document.querySelector('.retomar-sync-trigger')?.dataset.syncState==='confirmed',{},{timeout:25000});}
try{
 const a=structuredClone(cfg.base),b=structuredClone(cfg.base);a.updatedAt='2026-12-26T12:01:00.000Z';b.updatedAt='2026-12-26T12:02:00.000Z';cfg.record(a)[cfg.title]='Título PC';cfg.record(b)[cfg.notes]='Nota S24';
 const pc=await device(a,1440);await confirmed(pc);assert.equal(cfg.record(remote)[cfg.title],'Título PC');
 const mobile=await device(b,360);await confirmed(mobile);assert.equal(cfg.record(remote)[cfg.title],'Título PC');assert.equal(cfg.record(remote)[cfg.notes],'Nota S24');
 await pc.reload({waitUntil:'domcontentloaded'});await confirmed(pc);
 for(const page of [pc,mobile]){const raw=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),cfg.storage);const data=appName==='Estante'?{d:raw.books}:raw;assert.equal(cfg.record(data)[cfg.title],'Título PC');assert.equal(cfg.record(data)[cfg.notes],'Nota S24');}
 console.log('PASS: two isolated browser replicas, actual encrypted Gist transport, independent edits, both local stores confirmed');
}finally{for(const context of contexts)await context.close();await browser.close();await new Promise(r=>server.close(r));}
