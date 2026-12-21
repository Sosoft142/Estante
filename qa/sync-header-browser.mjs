import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,stat,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('.');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{
 try{const url=new URL(req.url,'http://localhost');let p=resolve(root,'.'+decodeURIComponent(url.pathname));
 if(p!==root&&!p.startsWith(root+sep))throw Error('outside root');if((await stat(p)).isDirectory())p=resolve(p,'index.html');
 res.setHeader('Content-Type',mime[extname(p)]||'application/octet-stream');res.end(await readFile(p));}
 catch{res.statusCode=404;res.end('Not found');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
try{
 for(const width of [1440,768,360,320]){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'no-preference',serviceWorkers:'block'});
  await context.route('**/*',route=>route.request().url().startsWith(origin)||route.request().url().startsWith('data:')?route.continue():route.abort());
  const page=await context.newPage();page.on('dialog',d=>d.dismiss());
  await page.goto(origin,{waitUntil:'domcontentloaded'});
  const cloud=page.locator('.retomar-sync-trigger'),gear=page.locator('.retomar-settings-trigger');
  await cloud.waitFor({state:'visible'});await gear.waitFor({state:'visible'});
  await page.waitForFunction(()=>document.querySelector('.retomar-sync-trigger')?.getAttribute('aria-label')?.includes('Abrir sincronização.'));
  const before=await cloud.evaluate(e=>({state:e.dataset.syncState,aria:e.getAttribute('aria-busy'),box:e.getBoundingClientRect().toJSON(),color:getComputedStyle(e).color,svg:e.querySelector('svg').getBoundingClientRect().toJSON(),d:e.querySelector('path').getAttribute('d'),text:e.textContent.trim()}));
  const gearBox=await gear.boundingBox();
  assert.equal(before.state,'local');assert.equal(before.aria,'false');
  assert.equal(before.d,"M7 18h10a4 4 0 0 0 .3-8A5.5 5.5 0 0 0 6.6 9a4.5 4.5 0 0 0 .4 9Z");
  assert.equal(before.text,'');assert.equal(before.color,'rgb(122, 116, 125)');
  assert.equal(before.box.width,width<=350?40:44);assert.equal(before.box.height,44);
  assert.equal(before.svg.width,width<=650?21:24);assert.equal(before.svg.height,before.svg.width);
  assert.ok(gearBox.x>=before.box.right-.5,'engrenagem deve ficar à direita da nuvem');
  assert.ok(Math.abs(gearBox.y-before.box.y)<1,'nuvem e engrenagem devem estar alinhadas');
  assert.ok(gearBox.x+gearBox.width<=width+1,'controle fora da tela');
  const shortcuts=page.locator('nav.app-shortcuts:visible a');
  assert.equal(await shortcuts.count(),4,'quatro atalhos');
  for(const a of await shortcuts.all()){const b=await a.boundingBox();assert.equal(b.width,44);assert.equal(b.height,44);const i=await a.locator('img').boundingBox();assert.equal(i.width,32);assert.equal(i.height,32);}
  // Testa somente o CSS do componente; dados e rede real nunca são usados.
  for(const [state,color] of [['pending','rgb(122, 116, 125)'],['syncing','rgb(0, 155, 89)'],['confirmed','rgb(0, 155, 89)'],['error','rgb(176, 72, 82)']]){
   const style=await cloud.evaluate((e,state)=>{e.dataset.syncState=state;const svg=e.querySelector('svg');return {color:getComputedStyle(e).color,animation:getComputedStyle(svg).animationName,filter:getComputedStyle(svg).filter};},state);
   assert.equal(style.color,color);
   assert.equal(style.animation,state==='syncing'?'retomar-cloud-glow':'none');
   if(state==='confirmed')assert.ok(style.filter.includes('drop-shadow'));
  }
  await cloud.evaluate(e=>e.dataset.syncState='local');
  await mkdir('qa/sync-header-output',{recursive:true});
  await page.screenshot({path:'qa/sync-header-output/header-'+width+'.png',fullPage:false});
  await cloud.click();
  const dialog=page.locator("#sincoverlay");
  await dialog.waitFor({state:'visible'});
  await dialog.locator('.suite-sync-status').waitFor({state:'visible'});
  assert.ok(await dialog.getByText(/sincroniza|token|github/i).count()>0,'painel errado');
  await mkdir('qa/sync-header-output',{recursive:true});
  await page.screenshot({path:'qa/sync-header-output/'+width+'.png',fullPage:false});
  console.log('PASS: '+width+'px, ícone, cor, dimensão, posição e painel');
  await page.goBack();await dialog.waitFor({state:'hidden'});
  await gear.click();await page.locator('.suite-settings').waitFor({state:'visible'});
  await page.goBack();await page.locator('.suite-settings').waitFor({state:'hidden'});
  await context.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
