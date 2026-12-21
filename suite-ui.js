/* Suite Retomar — interface 1.3.0 */
(function(root){
function createInstallPanel(headingTag){
  var pending=null, phase='waiting', epoch=0;
  var display=window.matchMedia ? window.matchMedia('(display-mode: standalone)') : null;
  var installed=function(){return !!((display&&display.matches)||navigator.standalone===true);};
  var download='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M12 7v7m-3-3 3 3 3-3m-4 6h2"/></svg>';
  function state(){
    if(installed())return {label:'Aplicativo instalado',status:'Você está usando o aplicativo instalado.',disabled:true};
    if(phase==='prompting')return {label:'Aguardando confirmação…',status:'Confirme ou cancele a instalação na janela do navegador.',disabled:true};
    if(pending)return {label:'Instalar aplicativo',status:'Instale para acessar diretamente pelo seu dispositivo.'};
    if(phase==='requested')return {label:'Como instalar',status:'Instalação solicitada. Aguarde o ícone aparecer na lista de aplicativos.'};
    if(phase==='dismissed')return {label:'Como instalar',status:'Instalação cancelada. Você pode consultar as instruções ou tentar novamente quando o navegador permitir.'};
    if(phase==='error')return {label:'Como instalar',status:'Não foi possível iniciar a instalação. Consulte as instruções ou tente novamente.'};
    return {label:'Como instalar',status:'Instale pelo menu do navegador. Consulte as instruções abaixo.'};
  }
  function guide(){
    var ua=navigator.userAgent||'', ios=/iPhone|iPad|iPod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    if(ios)return '<strong>iPhone ou iPad</strong><ol><li>Abra esta página no Safari.</li><li>Toque em Compartilhar.</li><li>Escolha Adicionar à Tela de Início e confirme.</li></ol>';
    if(/Android/i.test(ua))return '<strong>Android</strong><ol><li>Abra esta página no navegador do aparelho, como o Chrome.</li><li>No menu de três pontos, escolha Instalar app ou Adicionar à tela inicial.</li><li>Confirme a instalação.</li></ol>';
    return '<strong>Computador</strong><ol><li>Abra a página em um navegador compatível, como Chrome ou Edge.</li><li>Procure o ícone de instalação na barra de endereço ou a opção de instalar no menu do navegador.</li><li>Confirme a instalação.</li></ol>';
  }
  function html(){
    var s=state(), tag=headingTag==='h2'?'h2':'h3';
    return '<section id="pwa-install-panel" class="pwa-install" aria-labelledby="pwa-install-title"'+(installed()?' hidden':'')+'><'+tag+' id="pwa-install-title">Aplicativo</'+tag+'><p class="pwa-install-status" id="pwa-install-status" role="status" aria-live="polite">'+s.status+'</p><button type="button" class="pwa-install-action" data-pwa-install aria-describedby="pwa-install-status"'+(s.disabled?' disabled':'')+(!pending&&phase!=='prompting'?' aria-controls="pwa-install-guide" aria-expanded="false"':'')+'>'+download+'<span>'+s.label+'</span></button><div class="pwa-install-guide" id="pwa-install-guide" hidden>'+guide()+'<p>Se a opção não aparecer, abra o endereço fora do navegador interno de outro aplicativo. Os dados locais não são alterados por este botão.</p></div></section>';
  }
  function refresh(){
    var panel=document.getElementById('pwa-install-panel');if(!panel)return;
    var s=state(),b=panel.querySelector('[data-pwa-install]'),g=panel.querySelector('.pwa-install-guide');
    panel.hidden=installed();panel.querySelector('.pwa-install-status').textContent=s.status;
    b.disabled=!!s.disabled;b.querySelector('span').textContent=s.label;
    if(pending||phase==='prompting'){g.hidden=true;b.removeAttribute('aria-expanded');b.removeAttribute('aria-controls');}
    else{b.setAttribute('aria-controls','pwa-install-guide');b.setAttribute('aria-expanded',String(!g.hidden));}
  }
  async function activate(button){
    if(installed()||phase==='prompting')return;
    if(!pending){var g=button.closest('.pwa-install').querySelector('.pwa-install-guide');g.hidden=!g.hidden;button.setAttribute('aria-expanded',String(!g.hidden));return;}
    var request=pending, mark=epoch;pending=null;phase='prompting';refresh();
    try{await request.prompt();var choice=await request.userChoice;if(mark===epoch&&phase==='prompting')phase=choice&&choice.outcome==='accepted'?'requested':'dismissed';}
    catch(error){if(mark===epoch&&phase==='prompting')phase='error';}
    refresh();
  }
  window.addEventListener('beforeinstallprompt',function(event){event.preventDefault();if(installed())return;epoch++;pending=event;phase='ready';refresh();});
  window.addEventListener('appinstalled',function(){epoch++;pending=null;phase='requested';refresh();});
  if(display){if(display.addEventListener)display.addEventListener('change',refresh);else if(display.addListener)display.addListener(refresh);}
  document.addEventListener('click',function(event){var b=event.target.closest&&event.target.closest('[data-pwa-install]');if(b){event.preventDefault();activate(b);}},true);
  return {html:html,refresh:refresh};
}
function recoveryField(id){
 return '<details class="suite-recovery"><summary>Recuperar com outro token</summary><p>Se trocou o token do GitHub, informe acima o novo token e abaixo a chave original que protege a cópia (mesmo expirada). A chave não é enviada ao GitHub nem incluída no backup. Se perdeu a chave original, use uma cópia local.</p><div class="field"><label for="'+id+'">Chave original da cópia (opcional)</label><input id="'+id+'" type="password" autocomplete="off" autocapitalize="off" spellcheck="false"></div></details>';
}
function createRecoveryKey(namespace){
 const key=namespace+':suite-original-key';let memory='';
 function get(){if(memory)return memory;try{return localStorage.getItem(key)||''}catch{return ''}}
 function set(value,remember=true){memory=String(value||'').trim();try{if(memory&&remember)localStorage.setItem(key,memory);else localStorage.removeItem(key)}catch{}}
 return {get,set,clear:()=>set('')};
}
root.RetomarSuite=Object.assign(root.RetomarSuite||{},{createInstallPanel,recoveryField,createRecoveryKey});
})(globalThis);

/* Estado visual é sempre derivado do indicador real; não altera a sincronização. */
(function(root){
 const labels={local:'Não conectado',pending:'Envio pendente',syncing:'Sincronizando',confirmed:'Sincronizado',error:'Sincronização não confirmada'};
 const cloud='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18h10a4 4 0 0 0 .3-8A5.5 5.5 0 0 0 6.6 9a4.5 4.5 0 0 0 .4 9Z"/></svg>';
 function decorate(){
  const b=document.querySelector('.retomar-sync-trigger');if(!b)return;
  const state=b.dataset.syncState||'local';
  const dialogs=[...document.querySelectorAll('[role="dialog"],.modal')];
  for(const d of dialogs){
   if(!d.isConnected||d.closest('[hidden]'))continue;
   const title=d.querySelector('.modal-head h2,.modal-h h2,.sync-header h2,h2,h3');
   if(!title)continue;
   if(title.textContent.trim()==='Configurações')d.classList.add('suite-settings');
   if(!/^Sincroniza(?:ção|r)/i.test(title.textContent.trim()))continue;
   d.classList.add('suite-sync');
   let banner=d.querySelector('.suite-sync-status');
   if(!banner){
    banner=document.createElement('div');banner.className='suite-sync-status';banner.setAttribute('role','status');banner.setAttribute('aria-live','polite');
    banner.innerHTML=cloud+'<strong></strong>';
    const head=title.closest('.modal-head,.modal-h,.sync-header');
    if(head)head.after(banner);else (d.querySelector('.modal-b')||d).prepend(banner);
   }
   if(banner.dataset.syncState!==state)banner.dataset.syncState=state;
   const strong=banner.querySelector('strong');if(strong.textContent!==(labels[state]||labels.pending))strong.textContent=labels[state]||labels.pending;
   // Keep genuine details, but avoid announcing a second equivalent status.
   const detail=d.querySelector('.sync-state,.sinc-estado');
   if(detail){
    const clean=detail.textContent.trim();
    const duplicate=clean===strong.textContent||({local:['Sincronização desativada','Não conectado'],confirmed:['Sincronizado','Nuvem atualizada e verificada','Nuvem verificada neste aparelho'],pending:['Sincronização pendente','Envio pendente'],syncing:['Enviando…','Recebendo…','Sincronizando'],error:['Erro','Sincronização não confirmada']}[state]||[]).includes(clean);
    if(detail.hidden!==duplicate)detail.hidden=duplicate;
   }
   // O detalhe e as ações próprias não são substituídos; só o estado resumido é comum.
   const primary=d.querySelector('#sincsalvar,#syncMainButton,[data-syncon],[data-syncpush],button[onclick="syncConectar()"],button[onclick="syncEnviar(false)"]');
   if(primary)primary.classList.add('suite-sync-primary');
  }
 }
 function browserBack(){
  // Apenas nos apps sem coordenador próprio. A entrada guarda um marcador, nunca dados.
  if(!document.documentElement.hasAttribute('data-suite-back'))return;
  const key='__retomarSuiteOverlay',session=String(Date.now())+Math.random();let active=null,closing=false,fromBack=false,dirtyBase=null;
  const top=()=>[...document.querySelectorAll('.overlay')].filter(x=>x.isConnected&&!x.hidden).at(-1)||null;
  const values=o=>JSON.stringify([...o.querySelectorAll('input:not([type=password]),textarea,select')].map(x=>[x.type,x.type==='checkbox'||x.type==='radio'?x.checked:x.value]));
  if(history.state?.[key]){const next={...history.state};delete next[key];history.replaceState(next,'');}
  function push(o){history.pushState({...history.state,[key]:session},'');active=o;dirtyBase=values(o)}
  function reconcile(){
   const o=top();if(fromBack||closing)return;
   if(o&&active){if(o!==active){active=o;dirtyBase=values(o)}return}
   if(o&&!active){push(o);return}
   if(!o&&active){active=null;dirtyBase=null;if(history.state?.[key]===session){closing=true;history.back()}}
  }
  addEventListener('popstate',()=>{
   if(closing){closing=false;reconcile();return}
   const o=top();if(!o){active=null;return}
   if(history.state?.[key]===session)return;
   fromBack=true;
   const dirty=o===active&&dirtyBase!==values(o),isBook=o.id==='overlay'&&document.documentElement.dataset.suiteBack==='estante';
   // Estante já tem confirmação específica no fechamento de livro.
   const autoSaved=document.documentElement.dataset.suiteBack==='leituras'&&!!o.querySelector('.settings-dialog');
   if(dirty&&!isBook&&!autoSaved&&!confirm('Descartar as alterações não salvas?')){history.pushState({...history.state,[key]:session},'');fromBack=false;return}
   document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
   queueMicrotask(()=>{fromBack=false;const remain=top();if(remain){history.pushState({...history.state,[key]:session},'');active=remain}else{active=null;dirtyBase=null}});
  });
  new MutationObserver(reconcile).observe(document.body,{childList:true,subtree:true});
  reconcile();
 }
 function start(){let queued=false;const schedule=()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;decorate()})};new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true,attributes:true,characterData:true,attributeFilter:['data-sync-state','hidden']});decorate();browserBack()}
 if(typeof document==='undefined')return;
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(globalThis);

/* Mensagens breves sem ação. Confirmações destrutivas e erros persistentes
   continuam em seus fluxos próprios; não usar este aviso como confirmação de nuvem. */
(function(root){
 let timer=0;
 function notify(message){
  let region=document.getElementById('suite-notification');
  if(!region){
   region=document.createElement('div');region.id='suite-notification';
   region.className='suite-toast';region.setAttribute('role','status');
   region.setAttribute('aria-live','polite');region.setAttribute('aria-atomic','true');
   document.body.appendChild(region);
  }
  clearTimeout(timer);region.hidden=false;region.textContent=String(message);
  timer=setTimeout(()=>{region.hidden=true;region.textContent='';},6000);
 }
 root.RetomarSuite=Object.assign(root.RetomarSuite||{},{notify});
})(globalThis);
