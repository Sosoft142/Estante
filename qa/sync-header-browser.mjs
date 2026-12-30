import {testImport} from './book-import.mjs';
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
const browser=await chromium.launch({...(process.env.CHROME_EXECUTABLE?{executablePath:process.env.CHROME_EXECUTABLE}:{channel:'chrome'}),headless:true,args:['--no-sandbox']});
try{
 for(const width of [1440,768,360,320]){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'no-preference',serviceWorkers:'block'});
  await context.route('**/*',route=>route.request().url().startsWith(origin)||route.request().url().startsWith('data:')?route.continue():route.abort());
  const page=await context.newPage();const dialogs=[];page.on('dialog',d=>{dialogs.push(d.message());return d.dismiss();});
  await page.goto(origin,{waitUntil:'domcontentloaded'});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'página com rolagem lateral');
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
  assert.deepEqual(await shortcuts.evaluateAll(links=>links.map(a=>new URL(a.href).pathname)),["/Retomar/","/leituras/","/concursos/"]);
  await shortcuts.evaluateAll(links=>Promise.all(links.map(a=>a.querySelector('img').decode())));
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
  await page.waitForFunction(()=>{const d=document.querySelector('.suite-sync[role="dialog"]');return d?.contains(document.activeElement)&&document.activeElement.tagName!=='INPUT';});
  const accessibleName=await page.locator('.suite-sync[role="dialog"]').evaluate(e=>e.getAttribute('aria-label')||document.getElementById(e.getAttribute('aria-labelledby'))?.textContent);
  assert.ok(accessibleName&&/sincroniza/i.test(accessibleName),'diálogo sem nome acessível');

  const recovery=dialog.locator('.suite-recovery').filter({hasText:'Recuperar com outro token'});
  assert.equal(await recovery.count(),1);
  assert.equal(await recovery.evaluate(e=>e.open),false);
  const recoverySummary=recovery.locator('summary'),original=recovery.locator('input[type=password]');
  const dialogElement=page.locator('.suite-sync[role="dialog"]');
  assert.ok(await recoverySummary.evaluate(e=>RetomarSuite.tabStops(e.closest('[role="dialog"]')).includes(e)),'resumo deve receber Tab');
  assert.equal(await original.evaluate(e=>RetomarSuite.tabStops(e.closest('[role="dialog"]')).includes(e)),false,'campo recolhido não deve receber foco');
  await recoverySummary.focus();await page.keyboard.press('Enter');
  await original.waitFor({state:'visible'});
  await page.keyboard.press('Tab');
  assert.ok(await original.evaluate(e=>document.activeElement===e),'Tab deve alcançar a chave ao abrir detalhes');
  await recoverySummary.focus();await page.keyboard.press('Enter');
  assert.equal(await recovery.evaluate(e=>e.open),false);
  // Real Tab and reverse Tab must stay inside the open dialog.
  await dialogElement.evaluate(e=>RetomarSuite.tabStops(e).at(-1).focus());
  await page.keyboard.press('Tab');
  assert.ok(await dialogElement.evaluate(e=>document.activeElement===RetomarSuite.tabStops(e)[0]),'Tab saiu da janela');
  await page.keyboard.press('Shift+Tab');
  assert.ok(await dialogElement.evaluate(e=>document.activeElement===RetomarSuite.tabStops(e).at(-1)),'Shift+Tab saiu da janela');
  if(width===768){
   await recoverySummary.click();await original.fill('fixture-unsent-original-key');await recoverySummary.click();
   const beforeDialogs=dialogs.length;
   await page.keyboard.press('Escape');
   await page.waitForFunction(()=>!!document.querySelector('.suite-sync[role="dialog"]')?.getClientRects().length);
   assert.equal(dialogs.length,beforeDialogs+1,'Escape precisa confirmar descarte da chave');
   assert.equal(await original.inputValue(),'fixture-unsent-original-key');
   const backPrompt=page.waitForEvent('dialog');
   await page.evaluate(()=>history.back());await backPrompt;
   await page.waitForFunction(()=>history.state&&!!document.querySelector('.suite-sync[role="dialog"]')?.getClientRects().length);
   await page.waitForTimeout(100);
   assert.equal(dialogs.length,beforeDialogs+2,'Voltar precisa confirmar descarte da chave');
   assert.equal(await original.inputValue(),'fixture-unsent-original-key');
   assert.ok(!(await page.evaluate(()=>JSON.stringify(history.state))).includes('fixture-unsent-original-key'));
   await recoverySummary.click();await original.fill('');await recoverySummary.click();
   dialogs.length=beforeDialogs;
  }
  console.log('PASS: '+width+'px, nome acessível e navegação por teclado');

  assert.ok(await dialog.getByText(/sincroniza|token|github/i).count()>0,'painel errado');
  // Etapa 2: geometria/foco no painel real, sem inserir credenciais nem alterar dados.
  const panel=dialog.locator('.modal,.sync-dialog').first();
  const actual=await panel.evaluate(e=>({radius:getComputedStyle(e).borderTopLeftRadius,box:e.getBoundingClientRect().toJSON()}));
  assert.equal(actual.radius,'20px');
  assert.ok(actual.box.left>=-1&&actual.box.right<=width+1,'Janela fora da tela');
  const heading=panel.locator('.modal-head h2,.modal-h h3,.sync-header h2').first();
  assert.equal(await heading.evaluate(e=>getComputedStyle(e).fontSize),'20px');
  const token=panel.locator('input[type=password]').first();
  await token.waitFor({state:'visible'});
  await token.focus();
  const geometry=await token.evaluate(e=>({radius:getComputedStyle(e).borderRadius,height:e.getBoundingClientRect().height,shadow:getComputedStyle(e).boxShadow,right:e.getBoundingClientRect().right}));
  assert.equal(geometry.radius,'12px');
  assert.ok(geometry.height>=45.5&&geometry.right<=width+1);
  assert.notEqual(geometry.shadow,'none','campo precisa feedback visual de foco');
  const close=panel.locator('.modal-head .icon-btn,.modal-h .icon-btn,.sync-close').first();
  assert.ok((await close.boundingBox()).height>=43.5,'área de toque insuficiente');
  await token.blur();

  await mkdir('qa/sync-header-output',{recursive:true});
  await page.screenshot({path:'qa/sync-header-output/'+width+'.png',fullPage:false});
  console.log('PASS: '+width+'px, ícone, cor, dimensão, posição e painel');
  await page.goBack();await dialog.waitFor({state:'hidden'});
  assert.ok(await cloud.evaluate(e=>document.activeElement===e),'foco não voltou ao controle de sincronização');
  await gear.click();await page.locator('.suite-settings').waitFor({state:'visible'});
  const install=page.locator('.pwa-install-action:visible');
  if(await install.count()){
   const shape=await install.evaluate(e=>({radius:getComputedStyle(e).borderRadius,min:getComputedStyle(e).minHeight}));
   assert.equal(shape.radius,'9px');assert.equal(shape.min,'44px');
  }

  // Etapa 3: aparência na janela/página real, sem modificar configurações.
  await page.locator('.suite-category[data-suite-category="appearance"] > summary').click();
  const syncCategory=page.locator('.suite-category[data-suite-category="sync"]');await syncCategory.locator(':scope > summary').click();assert.ok(await syncCategory.locator('[data-suite-sync-label]').isVisible());assert.ok(await syncCategory.locator('#cfgExp').isVisible());assert.ok(await syncCategory.locator('#cfgRestore').isVisible());assert.ok(await page.locator('.suite-version').isVisible());
  const importCategory=page.locator('.suite-category[data-suite-category="import"]');await importCategory.locator(':scope > summary').click();assert.ok(await importCategory.locator('#cfgCSV').isVisible());assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const appearance=page.locator('.suite-appearance');
  await appearance.waitFor({state:'visible'});
  assert.equal(await appearance.evaluate(e=>getComputedStyle(e).borderTopLeftRadius),'16px');
  const choices=appearance.locator('.cfg-cor');
  assert.ok(await choices.count()>0,'controles de aparência ausentes');
  for(const choice of await choices.all()){
   const b=await choice.boundingBox();
   assert.ok(b&&b.x>=-1&&b.x+b.width<=width+1,'opção de aparência fora da tela');
   assert.ok(b.height>=43.5,'opção de aparência pequena demais');
  }
  await appearance.scrollIntoViewIfNeeded();
  await page.screenshot({path:'qa/sync-header-output/appearance-'+width+'.png',animations:'disabled'});
  console.log('PASS: '+width+'px, grupo de aparência e opções');

  await page.goBack();await page.locator('.suite-settings').waitFor({state:'hidden'});
  await page.locator('#add').click();
  const editor=page.locator('#overlay .modal');
  await editor.waitFor({state:'visible'});
  await editor.locator('#m_title').fill('Livro fictício de teste da interface');
  const save=editor.locator('[data-save]');
  assert.ok((await save.boundingBox()).height>=(width<=650?47.5:45.5));
  await page.screenshot({path:'qa/sync-header-output/editor-'+width+'.png'});
  await save.click();await editor.waitFor({state:'hidden'});
  const row=page.locator('tr').filter({hasText:'Livro fictício de teste da interface'}).first();
  await row.locator('.pill').click();
  const menu=row.locator('.menu');
  await menu.waitFor({state:'visible'});
  const item=menu.locator('.menu-item').first();
  assert.ok((await item.boundingBox()).height>=43.5);
  const bounds=await menu.boundingBox();
  assert.ok(bounds.x>=-1&&bounds.x+bounds.width<=width+1);
  await item.click();
  await menu.waitFor({state:'hidden'});
  assert.equal(await page.locator('.shelf').evaluate(e=>getComputedStyle(e).overflowY),'visible');
  if(width<=900)assert.equal(await row.evaluate(e=>getComputedStyle(e).borderTopLeftRadius),'13px');
  else assert.equal(await page.locator('.table-wrap').evaluate(e=>getComputedStyle(e).borderTopLeftRadius),'16px');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'catálogo com rolagem lateral');
  await page.screenshot({path:'qa/sync-header-output/catalog-'+width+'.png',animations:'disabled'});

  // O novo aviso não usa alert e não interpreta texto como HTML.
  await page.evaluate(()=>RetomarSuite.notify('Teste <texto>'));
  const notification=page.locator('#suite-notification');
  await notification.waitFor({state:'visible'});
  assert.equal(await notification.textContent(),'Teste <texto>');
  const style=await notification.evaluate(e=>({background:getComputedStyle(e).backgroundColor,border:getComputedStyle(e).borderRadius,box:e.getBoundingClientRect().toJSON()}));
  assert.equal(style.background,'rgba(26, 48, 62, 0.95)');
  assert.equal(style.border,'13px');
  assert.ok(style.box.left>=0&&style.box.right<=width+1);
  await notification.screenshot({path:'qa/sync-header-output/notification-'+width+'.png'});
  if(width===768){
   await page.locator('#tema').click();
   await gear.click();await page.locator('.suite-settings').waitFor({state:'visible'});
   await page.locator('.suite-category[data-suite-category="appearance"] > summary').click();
   await page.screenshot({path:'qa/sync-header-output/dark-settings.png',animations:'disabled'});
   await page.goBack();await page.locator('.suite-settings').waitFor({state:'hidden'});
   await context.route('https://api.github.com/**',route=>route.fulfill({status:401,contentType:'application/json',body:'{"message":"fixture expired"}'}));
   await cloud.click();await dialog.waitFor({state:'visible'});
   await dialog.locator('#sinctoken').fill('fixture-expired-token-not-real');
   await dialog.locator('#sincsalvar').click();
   await page.waitForFunction(()=>document.querySelector('.retomar-sync-trigger')?.dataset.syncState==='error');
   assert.equal(await cloud.getAttribute('aria-busy'),'false');
   await dialog.locator('.suite-sync-status[data-sync-state=error]').waitFor({state:'visible'});
   console.log('PASS: erro real de autenticação simulado, estado sincronizado com cabeçalho');
  }
  await context.close();
 }
 await testImport(browser,origin);
}finally{await browser.close();await new Promise(r=>server.close(r));}

// A revisão de listas usa dados independentes, sem rede e sem credenciais.
await import('./list-browser.mjs');

// Formulários, navegação acessível e rascunhos usam outro navegador isolado.
await import('./editor-navigation-browser.mjs');

await import('./field-sync-browser.mjs');
