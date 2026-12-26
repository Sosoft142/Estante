// Execute: node tests/regression.cjs
// Casos isolados: simula armazenamento e rede, nunca usa credenciais ou Gists reais.
const fs=require('node:fs');
const path=require('node:path');
const suiteSource=fs.readFileSync(path.join(__dirname,'..','suite-ui.js'),'utf8')+'\n'+fs.readFileSync(path.join(__dirname,'..','suite-sync.js'),'utf8');

async function runTests(html){
  const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const instrument=script.replace(/\(function\(\)\{/, 'return (function(){').replace(/  montarPWA\(\);[\s\S]*?\}\)\(\);\s*$/, "\n  return {\n    normalize,migrarAcervo,readPct,progressValue,computeList,rowHtml,load,loadUI,persist,persistirAgora,checarLoja,listaValida,listaPayload,validarRemoto,marcarRemoto,\n    payload,backupPayload,adotarPayload,aplicarBackup,aplicarPrefs,CFG,agendarEnvio,enviar,trazer,sincronizarAoAbrir,lerSincronizado,gravarSincronizado,gravarToken,gravarGistId,guardarRecuperacao,commitProg,saveModal,cancelarConfig,\n    setBooks(v){books=v;},getBooks(){return books;},setQuery(v){query=v;},setUpdated(v){dataUpdatedAt=v;},getUpdated(){return dataUpdatedAt;},\n    setPrefs(v){aplicarPrefs(v);},setTheme(v){dark=v;},setConfig(v){cfgMem=v;},setConfigOriginal(v){cfgOriginal=v;},\n    setSyncMocks(down,up){baixarRemoto=down;enviarRemoto=up;},state(){return {sincEstado,sincDetalhe,sincOcupado,envioPendente,abriuVazio,conflitoLocal,armazenamentoInvalido,salvamentoFalhou,rawLocal,dark};},\n    setUIStubs(){refreshAuthorOptions=function(){};refletirControles=function(){};renderHero=function(){};renderTable=function(){};clearFilters=function(){query='';fAuthor='';fStatus=[];fCats=[];};aplicarAcento=function(){};aplicarOcultos=function(){};fecharConfig=function(){};downloadCSV=function(p,n){downloads.push({p:JSON.parse(JSON.stringify(p)),n});};},\n    setEditId(v){editProgId=v;},setHero(el){hero=el;},renderHeroForTest(){renderHero();return hero.innerHTML;}\n  };\n\n})();");
  const results=[];function assert(v,msg){if(!v)throw Error(msg||'assertion failed');}
  function equal(a,b){assert(JSON.stringify(a)===JSON.stringify(b),JSON.stringify(a)+' != '+JSON.stringify(b));}
  function fixture(initial={}){
    const map=new Map(Object.entries(initial)), alerts=[], downloads=[], timers=[], fields={};
    const localStorage={getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)};
    const document={getElementById:k=>fields[k]||null};
    const suite=new Function('globalThis','localStorage','document',suiteSource+'\nreturn globalThis.RetomarSuite;')({},localStorage,undefined);
    const ctx=new Function('localStorage','document','alert','confirm','setTimeout','clearTimeout','downloads','RetomarSuite',instrument);
    const a=ctx(localStorage,document,x=>alerts.push(x),()=>true,(fn,ms)=>{timers.push({fn,ms});return timers.length;},id=>{if(timers[id-1])timers[id-1].cancelled=true;},downloads,suite);
    a.setUIStubs();
    return {a,map,alerts,downloads,timers,fields,suite,localStorage};
  }
  const k='minha-estante:v2', old='minha-estante:v1', b=(x={})=>({id:'livro-1',title:'Introdução à Sociologia',author:'José',pages:100,pagesRead:20,status:'lendo',...x});
  const raw=(books,updatedAt='2026-12-01T00:00:00.000Z')=>JSON.stringify({v:3,books,updatedAt});
  async function test(name,fn){try{await fn();results.push({name,ok:true});}catch(e){results.push({name,ok:false,error:String(e)});}}
  await test('Gravação silenciosamente recusada não é confirmada',()=>{const {a,localStorage}=fixture();a.load();a.setBooks([a.normalize(b())]);localStorage.setItem=()=>{};equal(a.persist(),false);equal(a.state().salvamentoFalhou,true);});
  await test('Busca ignora acentos e caixa',()=>{let {a}=fixture();a.setBooks([a.normalize(b())]);a.setQuery('INTRODUCAO');equal(a.computeList().length,1);a.setQuery('jose');equal(a.computeList().length,1);});
  await test('Páginas negativas, fora do limite e não finitas',()=>{let {a}=fixture();equal(a.normalize(b({pagesRead:-8})).pagesRead,0);equal(a.normalize(b({pagesRead:130})).pagesRead,100);equal(a.normalize(b({pages:'Infinity'})).pages,null);equal(a.normalize(b({pages:10.4})).pages,null);});
  await test('IDs duplicados e atributos importados seguros',()=>{let {a}=fixture();let d=a.migrarAcervo([b(),b({title:'Outra edição'}),b({id:'x" onclick="bad'})]);equal(new Set(d.map(x=>x.id)).size,3);assert(!a.rowHtml(d[2]).includes('onclick="bad'));equal(a.normalize(b({status:'constructor'})).status,'nao_lido');});
  await test('Importação incompleta não altera acervo',()=>{let {a}=fixture();a.setBooks([b()]);assert(!a.adotarPayload([b(),null]));assert(!a.adotarPayload([{title:' '} ]));equal(a.getBooks().length,1);});
  await test('Acervo atual vazio não ressuscita legado',()=>{let {a}=fixture({[k]:raw([]),[old]:JSON.stringify([b()])});a.load();equal(a.getBooks().length,0);assert(!a.state().abriuVazio);});
  await test('Legado válido migra sem perder páginas',()=>{let {a,map}=fixture({[old]:JSON.stringify([b()])});a.load();equal(a.getBooks()[0].pagesRead,20);assert(JSON.parse(map.get(k)).books.length===1);});
  await test('Acervo local ilegível preservado',()=>{let {a,map}=fixture({[k]:'{erro'});a.load();assert(!a.persist());equal(map.get(k),'{erro');assert(a.state().armazenamentoInvalido);});
  await test('Aba desatualizada não sobrescreve outra',()=>{let {a,map}=fixture({[k]:raw([b()])});a.load();map.set(k,raw([b({title:'Novo em outra aba'})],'nova'));a.setBooks([b({title:'antigo'})]);assert(!a.persist());equal(JSON.parse(map.get(k)).books[0].title,'Novo em outra aba');assert(a.state().conflitoLocal);});
  await test('Backup inclui preferências e tema, não token',()=>{let {a,suite}=fixture();suite.createRecoveryKey('minha-estante').set('chave-original-ficticia');a.setBooks([b()]);a.setPrefs({q:'josé',cfg:{acento:'oliva',oculto:{estante:true}}});a.setTheme(true);a.gravarToken('token-ficticio');let p=a.backupPayload();equal(p.prefs.cfg.acento,'oliva');equal(p.prefs.dark,true);assert(!JSON.stringify(p).includes('token-ficticio'));assert(!JSON.stringify(p).includes('chave-original-ficticia'));assert(!('dark' in a.payload().prefs));});
  await test('Backup antigo e novo compatíveis',()=>{let {a}=fixture();assert(a.adotarPayload([b()]));assert(a.adotarPayload({books:[b()]}));assert(a.adotarPayload({v:2,d:[b()],prefs:{cfg:{acento:'oliva'}}}));equal(a.CFG().acento,'oliva');});
  await test('Personalização temporária não entra no backup e Esc reverte',()=>{let {a}=fixture();a.setConfigOriginal({acento:'vinho',oculto:{}});a.setConfig({acento:'oliva',oculto:{chips:true}});equal(a.payload().prefs.cfg.acento,'vinho');a.cancelarConfig();equal(a.CFG().acento,'vinho');equal(a.CFG().oculto,{});});
  await test('Remoto malformado é rejeitado',()=>{let {a}=fixture();let threw=false;try{a.validarRemoto({d:[b(),null]});}catch(e){threw=true;}assert(threw);});
  await test('Edição no envio gera nova tentativa',async()=>{const {a,timers}=fixture({[k]:raw([b()])});a.load();a.gravarToken('falso');a.gravarGistId('gist');a.gravarSincronizado(a.getUpdated());const base=a.getUpdated();let release, sent; a.setSyncMocks(()=>Promise.resolve({updatedAt:base,d:[b()]}),p=>{sent=p;return new Promise(r=>release=r);});a.setBooks([b({title:'Primeiro'})]);a.setUpdated('2026-12-02T00:00:00.000Z');a.persist();let promise=a.enviar(true);for(let i=0;i<12&&!release;i++)await Promise.resolve();assert(release);a.setBooks([b({title:'Segundo'})]);a.setUpdated('2026-12-03T00:00:00.000Z');a.persist();a.agendarEnvio();release({});await promise;equal(sent.d[0].title,'Primeiro');equal(a.lerSincronizado(),sent.updatedAt);equal(a.state().sincEstado,'pendente');assert(timers.some(x=>x.ms===2500&&!x.cancelled));});
  await test('Conflito remoto bloqueia envio',async()=>{let {a}=fixture({[k]:raw([b()])});a.load();a.gravarToken('falso');a.gravarGistId('gist');a.gravarSincronizado(a.getUpdated());let sends=0;a.setSyncMocks(()=>Promise.resolve({updatedAt:'versao-diferente',d:[b()]}),()=>{sends++;return Promise.resolve({});});await a.enviar(true);equal(sends,0);equal(a.state().sincEstado,'conflito');});
  await test('Último livro removido pode sincronizar acervo vazio conhecido',async()=>{let {a}=fixture({[k]:raw([])});a.load();a.gravarToken('falso');a.gravarGistId('gist');let base='base';a.gravarSincronizado(base);let sent;a.setSyncMocks(()=>Promise.resolve({updatedAt:base,d:[b()]}),p=>{sent=p;return Promise.resolve({});});await a.enviar(true);assert(sent);equal(sent.d.length,0);});
  await test('Dispositivo novo vazio não apaga a nuvem',async()=>{let {a}=fixture();a.load();a.gravarToken('falso');a.gravarGistId('gist');let sends=0;a.setSyncMocks(()=>Promise.resolve({updatedAt:'base',d:[b()]}),()=>{sends++;return Promise.resolve({});});await a.enviar(true,true);equal(sends,0);equal(a.state().sincEstado,'conflito');});
  await test('Primeira abertura recebe Gist existente',async()=>{let {a,map}=fixture();a.load();a.gravarToken('falso');a.gravarGistId('gist');a.setSyncMocks(()=>Promise.resolve({updatedAt:'2026-12-01T00:00:00.000Z',d:[b()]}),()=>Promise.reject(Error('não deveria enviar')));await a.sincronizarAoAbrir();equal(a.getBooks().length,1);equal(JSON.parse(map.get(k)).books[0].title,b().title);equal(a.state().sincEstado,'ok');});
  await test('Progresso rápido reduz status Lido se necessário',()=>{let {a}=fixture({[k]:raw([b({status:'lido',pagesRead:100})])});a.load();a.setEditId('livro-1');a.commitProg({value:'50',getAttribute:()=> 'livro-1'});equal(a.getBooks()[0].pagesRead,50);equal(a.getBooks()[0].status,'parcial');});
  await test('Restaurar arquivo novo recupera tema e preferências',()=>{let {a,map,downloads}=fixture({[k]:raw([b()])});a.load();assert(a.aplicarBackup({v:2,d:[b({title:'Restaurado'})],prefs:{dark:true,cfg:{acento:'indigo',oculto:{chips:true}}}}));equal(a.getBooks()[0].title,'Restaurado');equal(a.CFG().acento,'indigo');equal(a.state().dark,true);assert(downloads.length===1);assert(JSON.parse(map.get('minha-estante:recuperacao')).d.length===1);});
  await test('Restaurar arquivo inválido não cria backup nem substitui',()=>{let {a,map,downloads}=fixture({[k]:raw([b()])});a.load();const before=map.get(k);assert(!a.aplicarBackup([b(),false]));equal(map.get(k),before);equal(downloads.length,0);});
  await test('Versão futura não é sobrescrita',()=>{let {a}=fixture();assert(!a.adotarPayload({v:99,d:[b()]}));});
  await test('Receber manualmente com dados locais pendentes cria conflito',async()=>{let {a}=fixture({[k]:raw([b()])});a.load();a.gravarToken('falso');a.gravarGistId('gist');a.gravarSincronizado('base');a.setSyncMocks(()=>Promise.resolve({updatedAt:'remoto',d:[b({title:'Remoto'})]}),()=>Promise.reject(Error('envio inesperado')));await a.trazer(null,false);equal(a.state().sincEstado,'conflito');equal(a.getBooks()[0].title,b().title);});
  await test('Snapshot sincronizado não é modificado por edição posterior',()=>{let {a}=fixture();a.setBooks([b()]);a.setPrefs({cfg:{acento:'vinho',oculto:{chips:true}}});let p=a.payload();a.getBooks()[0].title='Mudado';a.setConfig({acento:'oliva',oculto:{}});equal(p.d[0].title,b().title);equal(p.prefs.cfg.acento,'vinho');});
  await test('Progresso lido normaliza 100% e preserva inteiro',()=>{let {a}=fixture();const livro=a.normalize(b({status:'lido',pagesRead:12}));equal(livro.pagesRead,100);equal(a.readPct(livro.pages,livro.pagesRead),100);});
  const csv=require('../book-import.js');
  function preview(text,books){
    const entries=csv.parse(text);
    csv.classify(entries,books);
    return entries;
  }
  await test('CSV parcial reconhece o ID, mesmo com correção de título e autoria',()=>{
    const [row]=preview('ID da estante;Título;Autoria;Ano original;Notas\nlivro-1;Sociologia;Ana;1998;', [b({notes:'Pessoal'})]);
    equal(row.target.id,'livro-1');
    equal(csv.patch(row),{year:1998});
    row.changes.find(c=>c.field==='author').selected=true;
    equal(csv.patch(row),{author:'Ana',year:1998});
  });
  await test('CSV reconhece título e autoria únicos e compara ISBN-10 com ISBN-13',()=>{
    const [row]=preview('Título;Autoria;ISBN\nIntroducao a Sociologia;Jose;0306406152',[b()]);
    equal(csv.patch(row),{isbn:'9780306406157'});
    const [same]=preview('ISBN;Gênero\n0306406152;Ensaio',[b(csv.patch(row))]);
    equal(same.target.id,'livro-1');
    equal(csv.patch(same),{genre:'Ensaio'});
  });
  await test('CSV separa outra edição e bloqueia correspondências ambíguas',()=>{
    const first=b({isbn:'9780306406157'}),second=b({id:'livro-2',isbn:'9788545702870'});
    const [edition]=preview('Título;Autor;ISBN\nIntrodução à Sociologia;José;9788545702870',[first]);
    assert(edition.similar && !edition.target && !edition.blocked);
    const rows=preview('ID da estante;Título;Autoria;ISBN\nlivro-1;A;B;9788545702870\n;Introdução à Sociologia;José;', [first,second]);
    assert(rows.every(r=>r.blocked && !r.target));
  });
  await test('CSV só atualiza o mesmo livro uma vez por lote e respeita o progresso',()=>{
    const rows=preview('Título;Autor;ISBN;Páginas;Gênero\nIntrodução à Sociologia;José;;10;Ensaio\nOutro;Ana;0306406152;200;Manual',[b({isbn:'9780306406157'})]);
    assert(rows[1].blocked);
    rows[0].changes.forEach(c=>c.selected=true);
    equal(csv.patch(rows[0]),{genre:'Ensaio'});
    const [done]=preview('ISBN;Páginas\n0306406152;120',[b({isbn:'9780306406157',status:'lido',pagesRead:100})]);
    assert(done.blocked);
  });
  return results;
}

runTests(fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8')).then(results=>{for(const r of results) console.log((r.ok?'PASS':'FAIL')+' '+r.name+(r.error?' — '+r.error:''));const failures=results.filter(r=>!r.ok);console.log(results.length-failures.length+'/'+results.length+' testes passaram.');if(failures.length)process.exitCode=1;},e=>{console.error(e);process.exitCode=1;});
