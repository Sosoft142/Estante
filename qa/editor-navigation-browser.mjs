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
  const page=await context.newPage(),errors=[],dialogs=[];let accept=false;
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{dialogs.push(d.message());return accept?d.accept():d.dismiss();});
  await page.goto(origin,{waitUntil:'domcontentloaded'});
  await mkdir('qa/sync-header-output',{recursive:true});
  const capture=async()=>page.screenshot({path:'qa/sync-header-output/editor-'+width+'.png'});
  const invalid=async selector=>{
   const field=page.locator(selector);await page.waitForFunction(s=>document.querySelector(s)?.getAttribute('aria-invalid')==='true',selector);
   const info=await field.evaluate(el=>({messages:(el.getAttribute('aria-describedby')||'').split(/\s+/).map(id=>document.getElementById(id)).filter(x=>x?.classList.contains('suite-field-error')&&!x.hidden).map(x=>x.textContent),focused:document.activeElement===el}));
   assert(info.messages.length===1&&info.messages[0].length>0,JSON.stringify(info));assert.equal(info.focused,true);await geometry(page,selector);
  };
  const clean=async selector=>assert.equal(await page.locator(selector).getAttribute('aria-invalid'),null);
  if(name==='estante'){
   await page.locator('#add').click();await page.locator('#overlay [data-save]').click();await invalid('#m_title');await capture();assert.equal(dialogs.length,0);
   await page.locator('#m_title').fill('Livro fictício');await clean('#m_title');
   await page.locator('#m_pages').fill('2.5');await page.locator('#overlay [data-save]').click();await invalid('#m_pages');assert.equal(dialogs.length,0);
   await page.locator('#m_pages').fill('20');await clean('#m_pages');
   await page.locator('#overlay [data-cancel]').click();assert.equal(dialogs.length,1);assert.equal(await page.locator('#m_title').inputValue(),'Livro fictício');
   accept=true;await page.locator('#overlay [data-x]').click();await page.locator('#overlay').waitFor({state:'detached'});accept=false;
   await page.locator('#vswitch [data-v="lista"]').focus();await page.keyboard.press('ArrowRight');assert.equal(await page.locator('#vswitch [data-v="autor"]').getAttribute('aria-pressed'),'true');await page.keyboard.press('Home');assert.equal(await page.locator('#vswitch [data-v="lista"]').getAttribute('aria-pressed'),'true');
  }else if(name==='leituras'){
   await page.locator('#add').click();await page.locator('#overlay [data-save]').click();await invalid('#m_name');await capture();assert.equal(dialogs.length,0);
   await page.locator('#m_name').fill('Leitura fictícia');await clean('#m_name');
   await page.locator('#overlay [data-cancel]').click();assert.equal(dialogs.length,1);assert.equal(await page.locator('#m_name').inputValue(),'Leitura fictícia');
   await page.keyboard.press('Escape');assert.equal(dialogs.length,2);assert.equal(await page.locator('#m_name').inputValue(),'Leitura fictícia');
   await page.waitForFunction(()=>!!history.state?.__retomarSuiteOverlay);
   await Promise.all([page.waitForEvent('dialog'),page.evaluate(()=>history.back())]);await page.waitForFunction(()=>!!history.state?.__retomarSuiteOverlay);
   assert.equal(dialogs.length,3,'Voltar deve perguntar uma única vez');assert.equal(await page.locator('#m_name').inputValue(),'Leitura fictícia');
   accept=true;await page.locator('#overlay [data-x]').click();await page.locator('#overlay').waitFor({state:'detached'});accept=false;
   await page.locator('#add').click();await page.locator('#overlay [data-kind="aval"]').click();await page.locator('#overlay [data-cancel]').click();assert.equal(dialogs.length,5,'alteração apenas na seleção também deve ser protegida');assert.equal(await page.locator('#overlay [data-kind="aval"]').getAttribute('aria-checked'),'true');
   accept=true;await page.locator('#overlay [data-cancel]').click();await page.locator('#overlay').waitFor({state:'detached'});accept=false;
   const before=dialogs.length;await page.locator('#add').click();await page.locator('#overlay [data-cancel]').click();await page.locator('#overlay').waitFor({state:'detached'});assert.equal(dialogs.length,before,'editor intacto não deve perguntar');
   await page.locator('#vswitch [data-v="subject"]').focus();await page.keyboard.press('ArrowRight');assert.equal(await page.locator('#vswitch [data-v="week"]').getAttribute('aria-pressed'),'true');await page.keyboard.press('Home');assert.equal(await page.locator('#vswitch [data-v="subject"]').getAttribute('aria-pressed'),'true');
  }else if(name==='concursos'){
   await page.locator('.list-heading button[onclick="edNovo()"]').click();await page.locator('#modal-root [onclick="edSalvar()"]').click();await invalid('[data-suite-title]');await capture();assert.equal(dialogs.length,0);
   await page.locator('[data-suite-title]').fill('Concurso fictício');await clean('[data-suite-title]');
   assert.equal(await page.locator('[data-suite-title]').evaluate(el=>RetomarSuite.gestureBlocked(el,document.body)),true);
   await page.locator('#modal-root .modal-f [onclick="edFechar()"]').click();assert.equal(dialogs.length,1);assert.equal(await page.locator('[data-suite-title]').inputValue(),'Concurso fictício');
   accept=true;await page.locator('#modal-root .modal-f [onclick="edFechar()"]').click();await page.locator('#modal-root .modal').waitFor({state:'detached'});accept=false;
  }else{
   await page.locator('[data-action="go"][data-view="measure"]:visible').first().click();await visible(page,'#quickValue');
   await page.locator('#quickValue').fill('');await page.locator('#quickForm button[type="submit"]').click();await invalid('#quickValue');await capture();assert.equal(dialogs.length,0);
   await page.locator('#quickValue').fill('76');await clean('#quickValue');assert.ok((await page.locator('#quickValue').getAttribute('aria-describedby')).includes('quickLastMeasurement'));
   assert.equal(await page.locator('#quickValue').evaluate(el=>RetomarSuite.gestureBlocked(el,document.body)),true);
   await page.locator('#quickForm button[type="submit"]').click();await page.waitForFunction(()=>Object.values(JSON.parse(localStorage.getItem('silhueta.app.v1')).metricEntries).some(e=>e.value===76&&!e.deleted));
  }
  // Compartilhado: um ancestral que rola horizontalmente não pode iniciar um gesto de aba.
  assert.equal(await page.evaluate(()=>{const host=document.createElement('div'),child=document.createElement('div');host.style.cssText='width:80px;height:5px;overflow-x:auto';child.style.width='180px';child.style.height='5px';host.append(child);document.body.append(host);const blocked=RetomarSuite.gestureBlocked(child,document.body);host.remove();return blocked}),true);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'rolagem lateral');
  assert.deepEqual(errors,[]);console.log('PASS formulários e navegação '+name+' '+width+' px');await context.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
