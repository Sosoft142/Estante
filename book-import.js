// Conversão local. Só lookup acessa a rede, sempre por ISBN normalizado.
(function (root) {
  'use strict';
  const key = value => String(value ?? '').trim().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  function isbn(value) {
    let s = String(value ?? '').trim().replace(/^isbn(?:-?1[03])?\s*:?\s*/i, '')
      .replace(/[-\s\u2010-\u2015]/g, '').toUpperCase();
    if (/^\d{9}[\dX]$/.test(s)) {
      if ([...s].reduce((n,c,i)=> n+(c==='X'?10:+c)*(10-i),0)%11) return '';
      s='978'+s.slice(0,9);
    } else if (!/^97[89]\d{10}$/.test(s)) return '';
    const base=s.slice(0,12);
    const check=(10-[...base].reduce((n,c,i)=>n+c*(i%2?3:1),0)%10)%10;
    return s.length===12 || +s[12]===check ? base+check : '';
  }
  const aliases = {
    id:'ID da estante',
    title:'título|titulo do livro|nome do livro|livro|title|nome', subtitle:'subtítulo|subtitle',
    author:'autor|autores|autoria|author|authors|autor a|autor es',
    isbn:'isbn|isbn13|isbn 13|ean|código de barras', isbn10:'isbn10|isbn 10',
    addedAt:'data e hora de adição|adicionado em|data de adição|addedat|date added',
    year:'ano|ano da primeira publicação|ano 1ª publicação|ano original|primeira publicação|year|original publication year',
    edition:'edição|edition|número da edição|edição que você tem', publisher:'editora|editora ou selo|publisher|selo',
    editionYear:'ano da edição|ano de edição|ano de publicação|ano da publicacao|publication year|year published',
    pages:'páginas|páginas totais|total de páginas|número de páginas|n de paginas|pages|number of pages',
    pagesRead:'páginas lidas|pages read|pagesread', status:'status|situação|estado de leitura|exclusive shelf',
    category:'categoria|category', genre:'gênero|genre|categoria sugerida',
    notes:'notas|observações|anotações|notes|obs', translation:'tradução|tradutor|translator',
    collection:'coleção ou volume|coleção|série', binding:'acabamento|encadernação|formato',
    language:'idioma|language', source:'fonte|source'
  };
  // O CSV da estante tem uma linha por livro. Datas ISO preservam milissegundos
  // e fuso. As preferências ficam na primeira linha, sem credenciais.
  const schema=[
    ['title','Título'],['author','Autoria'],['isbn','ISBN-13'],['year','Ano original'],
    ['edition','Edição que você tem'],['category','Categoria'],['genre','Gênero'],
    ['status','Status'],['pages','Páginas'],['pagesRead','Páginas lidas'],
    ['addedAt','Data e hora de adição'],['notes','Notas'],['id','ID da estante'],
    ['prefs','Preferências da estante']
  ];
  function encodePrefs(p={}){
    const fields=new URLSearchParams();
    for(const k of ['q','a','sk','sd','gr','dark']) if(p[k]!=null)fields.set(k,p[k]);
    for(const k of ['st','ct']) for(const v of p[k]||[]) fields.append(k,v);
    if(p.cfg?.acento)fields.set('acento',p.cfg.acento);
    for(const [name,hidden] of Object.entries(p.cfg?.oculto||{})) if(hidden) fields.append('oculto',name);
    return fields.toString();
  }
  function readPrefs(value){
    if(!value)return undefined;
    const f=new URLSearchParams(value);
    return {q:f.get('q')||'',a:f.get('a')||'',sk:f.get('sk'),sd:f.get('sd'),
      st:f.getAll('st'),ct:f.getAll('ct'),dark:f.get('dark')==='true',gr:f.get('gr')==='true',
      cfg:{acento:f.get('acento'),oculto:Object.fromEntries(f.getAll('oculto').map(k=>[k,true]))}};
  }
  function formatDate(iso){
    if(!iso)return '';
    const date=new Date(iso);
    const zone=-date.getTimezoneOffset(),abs=Math.abs(zone);
    const pad=n=>String(n).padStart(2,'0');
    return new Date(+date+zone*60000).toISOString().slice(0,-1)+(zone>=0?'+':'-')+pad(Math.floor(abs/60))+':'+pad(abs%60);
  }
  function line(values){
    return values.map(v=>{
      let s=String(v??'');
      if(/^(?:'|\s*[=+@\-]|[\t\r\n])/.test(s)) s="'"+s;
      return '"'+s.replace(/"/g,'""')+'"';
    }).join(';')+'\r\n';
  }
  function serialize(books,prefs){
    const settings=encodePrefs(prefs);
    return '\uFEFF'+line(schema.map(c=>c[1]))+(books.length?books:[{}]).map((book,i)=>
      line(schema.map(([k])=>k==='prefs'?(i?'':settings):k==='addedAt'?formatDate(book[k]):book[k]))).join('');
  }
  function timestamp(s){
    if(!s)return null;
    if(!/^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)?$/.test(s))return null;
    const ms=Date.parse(s);
    return Number.isFinite(ms)?new Date(ms).toISOString():null;
  }
  const columns = new Map();
  for(const [name,names] of Object.entries(aliases)) for (const alias of names.split('|')) columns.set(key(alias),name);
  function parse(text,restore=false) {
    text=text.replace(/^\uFEFF/,'').trimStart();
    const sep=text.match(/^sep=([;,\t])\r?\n/i);
    if(sep) text=text.slice(sep[0].length);
    const header=text.split(/[\r\n]/,1)[0].replace(/"(?:[^"]|"")*"/g,'');
    const delimiter=sep ? sep[1] : [',',';','\t'].sort((a,b)=>header.split(b).length-header.split(a).length)[0];
    const rows=[];
    let row=[], cell='', quoted=false, ended=false;
    for(let i=0;i<=text.length;i++){
      const c=text[i]??'\n';
      if(quoted){
        if(c!=='"') cell+=c;
        else if(text[i+1]==='"'){cell+='"';i++;}
        else {quoted=false;ended=true;}
      } else if(c===delimiter || c==='\n' || c==='\r'){
        row.push(cell);cell='';ended=false;
        if(c!==delimiter){
          if(row.some(c=>c.trim())) rows.push(row);
          if(!restore && rows.length>5001) throw Error('Divida a lista em arquivos com até 5.000 livros.');
          row=[];
          if(c==='\r' && text[i+1]==='\n') i++;
        }
      } else if(ended && !/\s/.test(c)) throw Error('Separador inválido após as aspas. Confira o arquivo.');
      else if(c==='"' && !cell.trim() && !ended){quoted=true;cell='';}
      else cell+=c;
    }
    if(quoted) throw Error('Há aspas sem fechamento no CSV.');
    const headers=rows.shift()||[];
    const native=headers.length===schema.length && schema.every((c,i)=>c[1]===headers[i]);
    if(restore && !native) throw Error('Selecione o CSV completo exportado pela estante. Para adicionar livros, use Importar CSV.');
    const fields=native?schema.map(c=>c[0]):headers.map(h=>columns.get(key(h)));
    if(native && rows.length===1 && rows[0].length===fields.length && rows[0].slice(0,-1).every(v=>!v)){
      if(!restore)throw Error('Esse backup não contém livros.');
      return {d:[],prefs:readPrefs(rows[0].at(-1))};
    }
    if(!fields.some(f=>['title','isbn','isbn10'].includes(f))) throw Error('O CSV precisa de uma coluna Título ou ISBN na primeira linha.');
    if(!rows.length) throw Error('O arquivo contém apenas o cabeçalho.');
    const entries=rows.map((cells,index)=>{
      if(native) cells=cells.map(c=>c.replace(/^'/,''));
      else cells=cells.map(c=>c.trim());
      const r={};
      fields.forEach((f,i)=>{ if(f && cells[i]) r[f]=r[f]? r[f]+'\n'+cells[i] : cells[i]; });
      const raw=r.isbn || r.isbn10 || '';
      const book={title:[r.title,r.subtitle].filter(Boolean).join(': '),author:r.author||'',isbn:isbn(raw),
        genre:r.genre||'',category:r.category||'',status:'nao_lido'};
      const result={book,line:index+2,error:'',raw};
      if(r.id){
        if(/^[A-Za-z0-9_.:-]{1,160}$/.test(r.id))book.id=r.id;
        else result.error='ID da estante inválido';
      }
      if(native){
        book.addedAt=timestamp(r.addedAt);
        if(!book.id || !r.title?.trim() || cells.length!==fields.length) result.error='Registro incompleto';
      }
      if(r.addedAt){
        book.addedAt=timestamp(r.addedAt);
        if(!book.addedAt) result.error='Data de adição inválida';
      }
      if(cells.length>fields.length) result.error='Mais colunas do que no cabeçalho';
      if(raw && !book.isbn) result.error='ISBN inválido';
      if(!r.title) book.title='';
      if(!r.title && !raw) result.error='Sem título ou ISBN';
      for(const f of ['pages','pagesRead','year']){
        if(!r[f]) continue;
        if(!(f==='year'?/^-?\d+$/:/^\d+$/).test(r[f]) || !Number.isSafeInteger(+r[f])) result.error=f==='year'?'Ano inválido':'Paginação inválida';
        else book[f]=+r[f];
      }
      if(book.pagesRead>book.pages) result.error='Progresso acima do total';
      const state=key(r.status);
      if(['lido','read','concluido','finalizado'].includes(state)) book.status='lido';
      else if(['lendo','em leitura','currently reading','reading'].includes(state)) book.status='lendo';
      else if(['parcial','parcialmente lido'].includes(state)) book.status='parcial';
      else if(!native && book.pagesRead) book.status=book.pagesRead===book.pages?'lido':'parcial';
      if(native){
        if(!['nao_lido','lendo','parcial','lido'].includes(r.status))result.error='Status inválido';
        else book.status=r.status;
        book.edition=r.edition||'';
        book.notes=r.notes||'';
        return result;
      }
      const edition=/^\d+$/.test(r.edition) ? r.edition+'ª ed.' : r.edition;
      book.edition=[r.publisher,edition,r.editionYear].filter(Boolean).join(', ');
      const notes=[r.notes];
      for(const [f,label] of Object.entries({translation:'Tradução',collection:'Coleção ou volume',binding:'Acabamento',language:'Idioma',source:'Fonte'})){
        if(r[f]) notes.push(label+': '+r[f]);
      }
      book.notes=notes.filter(Boolean).join('\n');
      return result;
    });
    if(!restore)return entries;
    const invalid=entries.find(item=>item.error);
    if(invalid) throw Error('Confira a linha '+invalid.line+'. '+invalid.error+'.');
    const d=entries.map(item=>item.book);
    if(new Set(d.map(b=>b.id)).size!==d.length)throw Error('O backup contém identificadores repetidos.');
    return {d,prefs:readPrefs(rows.find(r=>r.at(-1))?.at(-1))};
  }

  const fields = {
    title:'Título', author:'Autoria', isbn:'ISBN', year:'Ano original',
    edition:'Editora e edição', category:'Categoria', genre:'Gênero', pages:'Páginas',
    notes:'Notas', addedAt:'Data de adição'
  };
  const empty = v=>v==null || (typeof v==='string' && !v.trim());
  function differences(local,incoming){
    const changes=[];
    // Estado de leitura e páginas lidas sempre pertencem à estante.
    for(const [field,label] of Object.entries(fields)){
      const from=local[field], to=incoming[field];
      if(empty(to) || from===to || (field==='pages' && to===0))continue;
      if(field==='addedAt' && Date.parse(from)===Date.parse(to))continue;
      const conflict=!empty(from) && !(field==='pages' && from===0);
      const personal=field==='notes' || field==='addedAt';
      // normalize() limitaria o progresso ou alteraria as páginas lidas de um livro concluído.
      const locked=field==='pages' && (local.pagesRead>to || (local.status==='lido' && local.pagesRead>0));
      changes.push({field,label,from,to,conflict,personal,locked,selected:!conflict && !locked});
    }
    return changes;
  }
  function patch(item){
    return Object.fromEntries(item.changes.filter(c=>!c.locked && c.selected).map(c=>[c.field,c.to]));
  }
  // Índices do acervo ficam separados das reservas feitas nesta prévia.
  function classify(entries,books){
    const ids=new Map(), codes=new Map(), titles=new Map(), pairs=new Map();
    const usedIds=new Set(),usedCodes=new Set(),targets=new Set(),newPairs=new Map();
    const pair=b=>key(b.title)+'|'+key(b.author);
    function index(map,k,b){
      if(k)map.set(k,map.has(k)?null:b); // null sinaliza mais de um candidato
    }
    for(const b of books){
      index(ids,b.id,b);index(codes,isbn(b.isbn),b);
      index(titles,key(b.title),b);
      if(key(b.author))index(pairs,pair(b),b);
    }
    for(const item of entries){
      const b=item.book, code=b.isbn, title=key(b.title), identity=pair(b);
      const byId=b.id?ids.get(b.id):undefined, byISBN=code?codes.get(code):undefined;
      Object.assign(item,{blocked:item.error||'',similar:false,needsTitle:false,target:null,changes:[],match:''});
      if(item.blocked)continue;
      if(usedIds.has(b.id) || usedCodes.has(code)){
        item.blocked='Repetido no CSV';continue;
      }
      if(byId && byISBN && byId!==byISBN){
        item.blocked='O ID e o ISBN apontam para livros diferentes. Confira o arquivo.';continue;
      }
      if(byId===null || byISBN===null){
        item.blocked='Mais de um cadastro com este identificador. Confira a estante.';continue;
      }
      let local=byId||byISBN;
      if(local)item.match=byId?'ID da estante':'ISBN';
      // Sem identificadores comuns, exigir título completo e autoria únicos.
      // Outro ISBN pode representar uma edição legítima da mesma obra.
      if(!local && title){
        const candidate=pairs.get(identity);
        if(candidate && !(code && candidate.isbn)){
          local=candidate;item.match='Título e autoria';
        }else if(candidate===null && !code){
          item.blocked='Há várias edições. Informe o ISBN ou o ID da estante.';continue;
        }else if(titles.has(title)){
          const other=titles.get(title);
          item.similar=!other || !key(b.author) || !key(other.author) || !!candidate;
        }
      }
      if(local){
        if(targets.has(local.id)){item.blocked='Outro registro do CSV já corresponde a este livro';continue;}
        item.target=local;
        item.changes=differences(local,b);
        if(!item.changes.length)item.blocked='Sem alterações';
        else if(item.changes.every(c=>c.locked))item.blocked='Progresso protegido';
        if(!item.blocked)targets.add(local.id);
      }else if(!b.title){
        item.needsTitle=true;item.blocked='Falta identificar o livro';continue;
      }else{
        if(newPairs.has(identity) && (!code || !newPairs.get(identity))){
          item.blocked='Título e autoria repetidos no CSV';continue;
        }
        if(newPairs.has(identity))item.similar=true;
        newPairs.set(identity,code);
      }
      if(!item.blocked){
        if(b.id)usedIds.add(b.id);
        if(code)usedCodes.add(code);
      }
    }
  }

  function details(title,subtitle,authors,publisher,date,pages){
    if(typeof title!=='string' || !title.trim()) return null;
    const list=Array.isArray(authors)?authors:[authors];
    return {title:[title,subtitle].filter(Boolean).join(': '),
      author:list.map(a=>typeof a==='string'?a:a?.name).filter(Boolean).join(', '),
      edition:[publisher,String(date||'').match(/\b\d{4}\b/)?.[0]].filter(Boolean).join(', '),
      pages:Number.isSafeInteger(+pages) && +pages>0 ? +pages : null};
  }
  const providers=[
    ['BrasilAPI',id=>'https://brasilapi.com.br/api/isbn/v1/'+id,(data,id)=>
      isbn(data.isbn)===id && details(data.title,data.subtitle,data.authors,data.publisher,data.year,data.page_count)],
    ['Google Livros',id=>'https://www.googleapis.com/books/v1/volumes?q=isbn:'+id,(data,id)=>{
      const v=data.items?.map(i=>i.volumeInfo).find(v=>v?.industryIdentifiers?.some(a=>isbn(a.identifier)===id));
      return v && details(v.title,v.subtitle,v.authors,v.publisher,v.publishedDate,v.pageCount);
    }],
    ['Open Library',id=>'https://openlibrary.org/api/books?bibkeys=ISBN:'+id+'&format=json&jscmd=data',(data,id)=>{
      const v=data['ISBN:'+id];
      return v && details(v.title,v.subtitle,v.authors,v.publishers?.[0]?.name,v.publish_date,v.number_of_pages);
    }]
  ];
  async function lookup(code,signal){
    const id=isbn(code);
    if(!id) throw Error('Confira os 10 ou 13 dígitos do ISBN.');
    if(root.navigator?.onLine===false) throw Error('Sem conexão. Você pode preencher os dados manualmente.');
    let responded=false;
    for(const [name,url,read] of providers){
      if(signal.aborted) break;
      const ctrl=new AbortController(), abort=()=>ctrl.abort();
      signal.addEventListener('abort',abort,{once:true});
      const timer=setTimeout(abort,9000);
      try{
        const response=await fetch(url(id),{signal:ctrl.signal,credentials:'omit',referrerPolicy:'no-referrer'});
        if(response.status===404) responded=true;
        if(!response.ok) continue;
        const book=read(await response.json(),id);
        responded=true;
        if(book) return {book,name};
      }catch{/* O catálogo seguinte pode responder mesmo se este estiver fora do ar. */}
      finally{clearTimeout(timer);signal.removeEventListener('abort',abort);}
    }
    throw Error(responded?'ISBN não encontrado. Confira o código ou preencha manualmente.':'Não foi possível consultar os catálogos. Tente novamente ou preencha manualmente.');
  }
  const api={isbn,parse,classify,patch,lookup,serialize,line};
  if(typeof module!=='undefined') module.exports=api;
  else root.BookImport=api;
})(globalThis);
