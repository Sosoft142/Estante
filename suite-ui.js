/* Suite Retomar — interface 1.6.0 */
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
/* Contrato de teclado e foco inspirado no gerenciamento do Retomar.
   Não cria entradas no histórico nem fecha formulários por conta própria. */
function visibleControl(el){
 if(!el?.isConnected||el.matches(':disabled')||el.closest('[hidden],[inert],[aria-hidden="true"]')||!el.getClientRects().length)return false;
 if(['hidden','collapse'].includes(getComputedStyle(el).visibility))return false;
 // Um <details> recolhido continua tendo caixa em alguns navegadores.
 for(let d=el.closest('details:not([open])');d;d=d.parentElement?.closest('details:not([open])')){
  const summary=Array.from(d.children).find(x=>x.tagName==='SUMMARY');
  if(!summary?.contains(el))return false;
 }
 return true;
}
function tabStops(dialog){
 if(!dialog)return [];
 const items=[...dialog.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex],[contenteditable="true"]')].filter(el=>el.tabIndex>=0&&el.type!=='hidden'&&visibleControl(el));
 return items.filter(el=>{
  if(el.type!=='radio'||!el.name)return true;
  const group=items.filter(x=>x.type==='radio'&&x.name===el.name&&x.form===el.form);
  return el===(group.find(x=>x.checked)||group[0]);
 }).sort((a,b)=>(a.tabIndex||Infinity)-(b.tabIndex||Infinity)||0);
}
function trapDialogTab(event,dialog){
 if(event.key!=='Tab'||event.defaultPrevented||!dialog)return false;
 const items=tabStops(dialog),first=items[0],last=items.at(-1),active=document.activeElement;
 if(!first){event.preventDefault();return true;}
 if(!items.includes(active)||event.shiftKey&&active===first||!event.shiftKey&&active===last){
  event.preventDefault();(event.shiftKey?last:first).focus();return true;
 }
 return false;
}
let dialogSequence=0;
function labelDialog(dialog){
 if(!dialog||dialog.getAttribute('aria-label')||dialog.getAttribute('aria-labelledby'))return;
 const heading=dialog.querySelector('.modal-head h2,.modal-h h3,.sync-header h2,h2,h3');
 if(!heading)return;
 if(!heading.id)heading.id='suite-dialog-title-'+(++dialogSequence);
 dialog.setAttribute('aria-labelledby',heading.id);
}
function restoreUIFocus(previous,root=document){
 if(!previous)return false;
 let target=visibleControl(previous)?previous:null;
 if(!target&&previous.id){const candidate=root.getElementById(previous.id);if(visibleControl(candidate))target=candidate;}
 if(!target&&(previous.dataset?.action||previous.dataset?.act)){
  const keys=['action','act','id','field','page','view','metric','direction','section'];
  target=[...root.querySelectorAll('[data-action],[data-act]')].find(el=>visibleControl(el)&&keys.every(k=>el.dataset[k]===previous.dataset[k]));
 }
 if(!target)return false;
 target.focus({preventScroll:true});return true;
}
// O rascunho de segredo não é transferido para o histórico, data-* ou HTML.
function hasCredentialDraft(root){
 return !!root&&[...root.querySelectorAll('input[type="password"]:not([disabled])')].some(el=>!el.closest('[hidden],[inert]')&&el.value.trim());
}
function confirmCredentialDiscard(root){return !hasCredentialDraft(root)||confirm('Descartar o token ou a chave ainda não utilizados?');}
root.RetomarSuite=Object.assign(root.RetomarSuite||{},{createInstallPanel,recoveryField,createRecoveryKey,tabStops,trapDialogTab,labelDialog,restoreUIFocus,hasCredentialDraft,confirmCredentialDiscard});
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
   const credentialDraft=root.RetomarSuite.hasCredentialDraft(o);
   if(dirty&&!isBook&&!autoSaved&&!credentialDraft&&!root.RetomarSuite.tracksFormDraft(o)&&!confirm('Descartar as alterações não salvas?')){history.pushState({...history.state,[key]:session},'');fromBack=false;return}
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

/* Contagem e normalização para pesquisas locais; nunca alteram o conjunto salvo. */
(function(root){
 function normalizeSearch(value){return String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim()}
 function resultCount(shown,total,singular,plural){return shown+' de '+total+' '+(total===1?singular:plural)}
 function setResultCount(element,text){if(element&&element.textContent!==text)element.textContent=text}
 root.RetomarSuite=Object.assign(root.RetomarSuite||{},{normalizeSearch,resultCount,setResultCount});
})(globalThis);

/* Compatibilidade com os editores locais: erros associados ao próprio campo,
   rascunhos somente em memória e navegação sem interceptar o sistema. */
(function(root){
 const drafts=new WeakMap(),fieldErrors=new WeakMap(),navigationAnimations=new WeakMap();
 let fieldErrorSequence=0;
 function snapshotForm(scope){
  return JSON.stringify([...scope.querySelectorAll('input:not([type=file],[type=password]),select,textarea,[role="radio"][aria-checked],button[aria-pressed]')].map(el=>{
   if(el.matches('input,select,textarea')){
    const value=el.type==='checkbox'||el.type==='radio'?el.checked:el.multiple?[...el.selectedOptions].map(x=>x.value):el.value;
    return [el.id||el.name||el.type,value];
   }
   return [el.getAttribute('data-color')??el.getAttribute('data-kind')??el.getAttribute('data-modo')??el.getAttribute('data-dia')??el.textContent.trim(),el.getAttribute('aria-checked')??el.getAttribute('aria-pressed')];
  }));
 }
 function trackFormDraft(scope){if(scope)drafts.set(scope,snapshotForm(scope))}
 function tracksFormDraft(scope){return !!scope&&drafts.has(scope)}
 function hasFormDraft(scope){return tracksFormDraft(scope)&&drafts.get(scope)!==snapshotForm(scope)}
 function confirmFormDiscard(scope){return !hasFormDraft(scope)||confirm('Descartar as alterações não salvas?')}
 function clearFieldError(field){
  const record=fieldErrors.get(field);if(!record)return;
  field.removeAttribute('aria-invalid');field.classList.remove('invalid');
  if(record.created)record.hint.remove();else{record.hint.hidden=true;record.hint.style.display='none';}
  if(record.addedDescription){
   const ids=(field.getAttribute('aria-describedby')||'').split(/\s+/).filter(x=>x&&x!==record.hint.id);
   if(ids.length)field.setAttribute('aria-describedby',ids.join(' '));else field.removeAttribute('aria-describedby');
  }
  fieldErrors.delete(field);field.removeEventListener('input',clearOnEdit);field.removeEventListener('change',clearOnEdit);
 }
 function clearOnEdit(event){clearFieldError(event.currentTarget)}
 function setFieldError(field,message,{hintId,focus=true}={}){
  if(!field)return false;
  const old=fieldErrors.get(field);
  if(old){old.hint.textContent=message;if(focus)field.focus();return false;}
  const parent=field.closest('.field,.fld')||field.parentElement;
  if(!parent)return false;
  let hint=hintId&&document.getElementById(hintId),created=!hint;
  if(!hint){hint=document.createElement('span');hint.id='suite-field-error-'+(++fieldErrorSequence);parent.appendChild(hint);}
  hint.classList.add('suite-field-error');hint.setAttribute('role','alert');hint.textContent=message;
  hint.hidden=false;hint.style.display='';field.setAttribute('aria-invalid','true');field.classList.add('invalid');
  const ids=(field.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean),addedDescription=!ids.includes(hint.id);
  if(addedDescription)field.setAttribute('aria-describedby',[...ids,hint.id].join(' '));
  fieldErrors.set(field,{hint,created,addedDescription});
  field.addEventListener('input',clearOnEdit);field.addEventListener('change',clearOnEdit);
  if(focus)field.focus();return false;
 }
 function nativeFieldMessage(field){
  const v=field.validity;
  if(v.valueMissing)return 'Preencha este campo.';
  if(v.badInput)return 'Informe um valor válido.';
  if(v.rangeUnderflow)return 'Informe um valor igual ou maior que '+field.min+'.';
  if(v.rangeOverflow)return 'Informe um valor igual ou menor que '+field.max+'.';
  if(v.stepMismatch)return 'Informe um valor compatível com o intervalo permitido.';
  if(v.typeMismatch)return 'Confira o formato deste campo.';
  return field.validationMessage||'Confira este campo.';
 }
 function handleNativeInvalid(event){const field=event.target;if(field.matches?.('input,select,textarea')&&field.closest('.field,.fld'))setFieldError(field,nativeFieldMessage(field),{focus:false})}
 function isSubmitShortcut(event){
  return event.key==='Enter'&&!event.isComposing&&event.keyCode!==229&&event.target?.matches?.('input:not([type=checkbox],[type=radio],[type=file],[type=color],[type=range],[type=button],[type=submit],[type=reset],[type=date],[type=time],[type=datetime-local],[type=month],[type=week],[list])');
 }
 function bindDirectionalGroup(group,selector){
  if(!group)return;
  group.addEventListener('keydown',event=>{
   if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)||event.altKey||event.ctrlKey||event.metaKey)return;
   const items=[...group.querySelectorAll(selector)].filter(root.RetomarSuite.visibleControl||((x)=>!x.hidden&&x.getClientRects().length&&!x.disabled));
   const index=items.indexOf(event.target);if(index<0||items.length<2)return;
   const next=event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowRight'?1:-1)+items.length)%items.length;
   event.preventDefault();items[next].focus({preventScroll:true});items[next].click();
  });
 }
 function gestureBlocked(target,surface){
  if(!target?.closest)return true;
  if(target.closest('input,textarea,select,label,[contenteditable]:not([contenteditable="false"]),[role=slider],[data-no-swipe],.pnav,.cmp-matrix,.table-wrap,canvas'))return true;
  if((root.getSelection?.()?.toString()||'').trim())return true;
  for(let el=target;el&&el!==surface;el=el.parentElement){
   if(el.scrollWidth>el.clientWidth+1&&/^(auto|scroll|overlay)$/.test(getComputedStyle(el).overflowX))return true;
  }
  return false;
 }
 function animateView(element){
  if(!element||typeof element.animate!=='function'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  navigationAnimations.get(element)?.cancel();
  const animation=element.animate([{opacity:.84,transform:'translateY(3px)'},{opacity:1,transform:'translateY(0)'}],{duration:150,easing:'ease-out'});
  navigationAnimations.set(element,animation);animation.finished.catch(()=>{}).then(()=>{if(navigationAnimations.get(element)===animation)navigationAnimations.delete(element)});
 }
 root.RetomarSuite=Object.assign(root.RetomarSuite||{},{trackFormDraft,tracksFormDraft,hasFormDraft,confirmFormDiscard,setFieldError,clearFieldError,handleNativeInvalid,isSubmitShortcut,bindDirectionalGroup,gestureBlocked,animateView});
})(globalThis);

/* Categorias nativas e resumo visual: apenas apresentação, nenhum acesso aos dados. */
(function(root){
 const s=root.RetomarSuite, glyphs={
  appearance:'<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18c1.5 0 2-1 1.5-2.1-.7-1.5.3-2.9 2-2.9H17a4 4 0 0 0 4-4"/><path d="M7 11h.01M10 7h.01M15 7h.01M18 11h.01"/>',
  preferences:'<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="8" cy="7" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="10" cy="17" r="2"/>',
  sync:'<path d="M7 18h10a4 4 0 0 0 .3-8A5.5 5.5 0 0 0 6.6 9a4.5 4.5 0 0 0 .4 9Z"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 2.8c-.8.5-1 1-1 2.2M12 17h.01"/>'
 };
 const safe=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function category(key,title,body,glyph='preferences',open=false){
  return '<details class="suite-category" data-suite-category="'+safe(key)+'"'+(open?' open':'')+'><summary><span class="suite-category-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+(glyphs[glyph]||glyphs.preferences)+'</svg></span><span>'+safe(title)+'</span></summary><div class="suite-category-body">'+body+'</div></details>';
 }
 function wrapSettingsGroups(root,expanded=new Set()){
  for(const section of root.querySelectorAll('section[data-suite-group]')){
   if(section.querySelector(':scope > .suite-category'))continue;
   const heading=section.querySelector('h2,h3');if(!heading)continue;
   const key=section.dataset.suiteGroup, holder=document.createElement('div');
   holder.innerHTML=category(key,heading.textContent,'',section.dataset.suiteGlyph||key,expanded.has(key));
   const details=holder.firstElementChild,body=details.querySelector('.suite-category-body');details.id='suite-category-'+key;
   if(heading.id)details.querySelector('summary>span:last-child').id=heading.id;
   heading.remove();
   while(section.firstChild)body.append(section.firstChild);
   section.append(details);
  }
 }
 function syncSummary(date=''){
  return '<div class="suite-settings-sync" role="status" aria-live="polite"><span class="suite-status-dot" aria-hidden="true"></span><div><strong data-suite-sync-label>Não conectado</strong><small data-suite-sync-date>'+safe(date||'Nenhuma sincronização confirmada neste aparelho.')+'</small></div></div>';
 }
 function updateSettingsSync(){
  const trigger=document.querySelector('.retomar-sync-trigger'),state=trigger?.dataset.syncState||'local';
  const labels={local:'Não conectado',pending:'Envio pendente',syncing:'Sincronizando',confirmed:'Sincronizado',error:'Sincronização não confirmada'};
  for(const el of document.querySelectorAll('.suite-settings-sync')){
   if(el.dataset.syncState!==state)el.dataset.syncState=state;
   const label=el.querySelector('[data-suite-sync-label]'),text=labels[state]||labels.pending;
   if(label.textContent!==text)label.textContent=text;
  }
 }
 const start=()=>{let queued=false;const schedule=()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;updateSettingsSync()})};new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-sync-state']});schedule()};
 if(typeof document!=='undefined'&&document&&typeof MutationObserver!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else if(document.body)start();}
 Object.assign(s,{settingsCategory:category,wrapSettingsGroups,settingsSyncSummary:syncSummary,updateSettingsSync});
})(globalThis);
