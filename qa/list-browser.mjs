import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat,mkdir} from 'node:fs/promises';
import {resolve,extname,sep,basename} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('.'),name=basename(root).toLowerCase(),stamp='2026-12-01T12:00:00.000Z';
const data={
 estante:['minha-estante:v2',{updatedAt:stamp,books:[
  {id:'b-a',title:'Árvore Azul',author:'Ana',category:'Ficção',status:'nao_lido'},
  {id:'b-b',title:'História Social',author:'Bia',category:'Não ficção',status:'lido'},
  {id:'b-c',title:'Outro livro',author:'Ana',category:'Ficção',status:'lido'}]}],
 leituras:['tracker-leituras:v1',{updatedAt:stamp,subjects:[{id:'subj-a',name:'Matéria fictícia'}],texts:[
  {id:'t-a',subjectId:'subj-a',name:'Árvore Azul',author:'Ana',tags:['Teoria'],status:'nao_lido'},
  {id:'t-b',subjectId:'subj-a',name:'História Social',author:'Bia',tags:['Método'],status:'lido'},
  {id:'t-c',subjectId:'subj-a',name:'Outro texto',author:'Ana',tags:['Teoria'],status:'lido'}]}],
 concursos:['ocdf-prep',{updatedAt:stamp,t:{},qzl:[],cy:{},fc:{},ui:{},d:{concursos:[
  {id:'a',titulo:'Órgão Azul',cargo:'Analista',inscrita:false},
  {id:'b',titulo:'Tribunal Verde',cargo:'Técnico',inscrita:true}],materias:[]}}],
 silhuetta:['silhueta.app.v1',{version:7,meta:{updatedAt:stamp,historyMigratedV23:true},profile:{},macros:{},measurements:{},preferences:{},nutritionLogs:{},metricEntries:{
  'm_a':{metric:'weight',value:75,date:'2026-12-01',updatedAt:stamp},
  'm_b':{metric:'waist',value:80,date:'2026-12-01',updatedAt:stamp}}}]
}[name];
assert(data,'unknown app '+name);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost');let p=resolve(root,'.'+decodeURIComponent(url.pathname));
 if(p!==root&&!p.startsWith(root+sep))throw Error('outside root');if((await stat(p)).isDirectory())p=resolve(p,'index.html');
 res.setHeader('Content-Type',types[extname(p)]||'application/octet-stream');res.end(await readFile(p));
}catch{res.statusCode=404;res.end('Not found');}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{channel:'chrome'}),headless:true,args:['--no-sandbox']});
const visible=async(p,s)=>p.locator(s).waitFor({state:'visible'});
const count=async(p,s,expected)=>{await p.waitForFunction(({s,expected})=>document.querySelector(s)?.textContent.trim()===expected,{s,expected});};
const safeFocus=async(p,id)=>assert.equal(await p.evaluate(()=>document.activeElement.id),id);
const geometry=async(p,s)=>{const b=await p.locator(s).boundingBox();assert(b&&b.height>=43.5&&b.x>=-1&&b.x+b.width<=(await p.viewportSize()).width+1,JSON.stringify({s,b}));};
try{
 for(const width of [320,360,768,1440]){
  const context=await browser.newContext({viewport:{width,height:900},isMobile:width<600,hasTouch:width<600,serviceWorkers:'block',locale:'pt-BR',reducedMotion:'reduce'});
  await context.route('**/*',r=>r.request().url().startsWith(origin)||r.request().url().startsWith('data:')?r.continue():r.abort());
  await context.addInitScript(([key,value])=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(value));},data);
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.dismiss());
  await page.goto(origin,{waitUntil:'domcontentloaded'});
  await mkdir('qa/sync-header-output',{recursive:true});
  if(name==='estante'){
   await visible(page,'#q');await geometry(page,'.suite-list-search');
   await page.locator('#fauthor').selectOption('Ana');
   await count(page,'#filtercount','2 de 3 livros');
   await page.locator('#q').fill('arvore');await count(page,'#filtercount','1 de 3 livros');
   await page.locator('#clearx').click();await count(page,'#filtercount','2 de 3 livros');assert.equal(await page.locator('#fauthor').inputValue(),'Ana');await safeFocus(page,'q');
   await page.locator('#q').fill('inexistente');await count(page,'#filtercount','0 de 3 livros');await visible(page,'[data-act="clearall"]');
   await page.screenshot({path:'qa/sync-header-output/list-filter-'+width+'.png'});
   await page.locator('[data-act="clearall"]').click();assert.equal(await page.locator('#fauthor').inputValue(),'');assert.equal(await page.locator('#q').inputValue(),'');await safeFocus(page,'fauthor');assert.equal(await page.locator('#activefilters').isVisible(),false);
  }else if(name==='leituras'){
   await visible(page,'#q');await geometry(page,'.suite-list-search');
   await page.locator('[data-act="tagf"][data-t="Teoria"]').click();
   await count(page,'#reading-filter-count','2 de 3 itens');
   await page.locator('#pend').click();await count(page,'#reading-filter-count','1 de 3 itens');
   await page.locator('#q').fill('arvore');await count(page,'#reading-filter-count','1 de 3 itens');
   await page.locator('#q').fill('inexistente');await count(page,'#reading-filter-count','0 de 3 itens');
   await page.locator('#clearx').click();await count(page,'#reading-filter-count','1 de 3 itens');assert.equal(await page.locator('[data-t="Teoria"][data-act="tagf"]').getAttribute('aria-pressed'),'true');assert.equal(await page.locator('#pend').getAttribute('aria-pressed'),'true');await safeFocus(page,'q');
   await page.locator('#q').fill('inexistente');await count(page,'#reading-filter-count','0 de 3 itens');
   await page.screenshot({path:'qa/sync-header-output/list-filter-'+width+'.png'});
   await page.locator('[data-act="clearsearch"]').click();assert.equal(await page.locator('#pend').getAttribute('aria-pressed'),'false');assert.equal(await page.locator('#q').inputValue(),'');assert.equal(await page.locator('[data-act="tagf"][data-t="Teoria"]').getAttribute('aria-pressed'),'false');await safeFocus(page,'pend');
   await page.locator('#q').fill('arvore');await count(page,'#reading-filter-count','1 de 3 itens');
   await page.locator('#reading-clear-filters').click();assert.equal(await page.locator('#reading-filter-summary').isVisible(),false);
  }else if(name==='concursos'){
   await visible(page,'#contest-search');await geometry(page,'.suite-list-search');
   await page.locator('#contest-filter').selectOption('registered');await count(page,'#contest-count','1 de 2 concursos');
   await page.locator('#contest-search').fill('orgao');await count(page,'#contest-count','0 de 2 concursos');
   await page.locator('#contest-clear-search').click();await count(page,'#contest-count','1 de 2 concursos');assert.equal(await page.locator('#contest-filter').inputValue(),'registered');await safeFocus(page,'contest-search');
   await page.locator('#contest-search').fill('inexistente');await count(page,'#contest-count','0 de 2 concursos');
   await page.screenshot({path:'qa/sync-header-output/list-filter-'+width+'.png'});
   await page.locator('#cc-list [data-contest-action="clearFilters"]').click();assert.equal(await page.locator('#contest-filter').inputValue(),'all');assert.equal(await page.locator('#contest-search').inputValue(),'');await safeFocus(page,'contest-filter');assert.equal(await page.locator('#cc-list article').count(),2);
   await page.locator('#contest-search').fill('orgao');await count(page,'#contest-count','1 de 2 concursos');
   await page.locator('#contest-summary [data-contest-action="clearFilters"]').click();assert.equal(await page.locator('#contest-summary').isVisible(),false);
  }else{
   const go=page.locator('[data-action="go"][data-view="measure"]:visible').first();
   await go.click();await page.locator('#measureHistoryTab').click();await visible(page,'#historyFilter');await geometry(page,'#historyFilter');
   await page.locator('#historyFilter').selectOption('bodyFat');assert.equal(await page.locator('.history-item:visible').count(),0);
   await visible(page,'[data-action="clearHistoryFilter"]');
   await page.screenshot({path:'qa/sync-header-output/list-filter-'+width+'.png'});
   await page.locator('[data-action="clearHistoryFilter"]').click();assert.equal(await page.locator('#historyFilter').inputValue(),'all');assert.equal(await page.locator('.history-item:visible').count(),2);await safeFocus(page,'historyFilter');
   await page.locator('#historyFilter').selectOption('weight');assert.equal(await page.locator('.history-item:visible').count(),1);
   await page.locator('[data-action="clearHistoryFilter"]').click();assert.equal(await page.locator('.history-item:visible').count(),2);
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'rolagem lateral');
  assert.deepEqual(errors,[]);console.log('PASS listas e filtros '+name+' '+width+' px');await context.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
