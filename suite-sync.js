/* Suite Retomar — transporte protegido 1.2.0.
 * Compatibilidade: novas conexões usam um Gist cifrado separado. Os Gists
 * antigos mantêm nome e conteúdo até uma migração explícita e verificada.
 * Nunca remove Gists legados e nunca envia tokens no corpo de uma requisição. */
(function(root){
'use strict';
const FORMAT='retomar-suite-gist-encrypted-v1',ITERATIONS=310000, MAX=8*1024*1024;
const enc=new TextEncoder();
const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)};
const unb64=s=>{if(typeof s!=='string'||s.length>MAX*2||s.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(s))throw Error('Envelope criptografado inválido.');return Uint8Array.from(atob(s),c=>c.charCodeAt(0))};
const stable=value=>Array.isArray(value)?'['+value.map(stable).join(',')+']':value&&typeof value==='object'?'{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+stable(value[k])).join(',')+'}':JSON.stringify(value);
const same=(a,b)=>stable(a)===stable(b);
async function key(secret,salt,it){
 if(typeof secret!=='string'||secret.length<12||secret.length>1024)throw Error('Use o mesmo token do GitHub nos dois aparelhos.');
 if(!root.crypto?.subtle)throw Error('A criptografia requer HTTPS e um navegador atualizado.');
 const k=await crypto.subtle.importKey('raw',enc.encode(secret),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:it},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function seal(payload,secret,appId){
 const bytes=enc.encode(JSON.stringify(payload));if(bytes.length>MAX)throw Error('A cópia excede o limite de 8 MB. Exporte um backup local.');
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const k=await key(secret,salt,ITERATIONS),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(FORMAT+':'+appId)},k,bytes);
 return JSON.stringify({format:FORMAT,appId,algorithm:'AES-GCM-256',kdf:'PBKDF2-SHA256',iterations:ITERATIONS,salt:b64(salt),iv:b64(iv),ciphertext:b64(new Uint8Array(cipher))});
}
async function unseal(text,secret,appId){
 if(typeof text!=='string'||text.length>MAX*2)throw Error('A cópia protegida excede o limite de leitura.');
 const e=JSON.parse(text);if(!e||e.format!==FORMAT||e.appId!==appId||e.algorithm!=='AES-GCM-256'||e.kdf!=='PBKDF2-SHA256'||e.iterations!==ITERATIONS)throw Error('Formato protegido incompatível com este aplicativo.');
 const salt=unb64(e.salt),iv=unb64(e.iv),cipher=unb64(e.ciphertext);
 if(salt.length!==16||iv.length!==12||cipher.length<16||cipher.length>MAX+16)throw Error('Envelope criptografado inválido.');
 let plain;try{const k=await key(secret,salt,e.iterations);plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:enc.encode(FORMAT+':'+appId)},k,cipher)}catch(e){throw Error('Não foi possível abrir a cópia protegida. Confira a chave ou token original. Nenhum dado foi substituído.')}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plain));
}
function createProtectedTransport({legacyFile,raw,getToken,getSecret=getToken,validate=()=>true,fetchRaw=(url)=>fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'})}){
 const protectedFile=legacyFile.replace(/\.json$/,'.enc.json'),views=new Map(),revisions=new Map();
 const isProtected=g=>!!g?.files?.[protectedFile];
 function remember(g,token){if(g?.id)views.set(g.id,{protected:isProtected(g),token})}
 function check(payload){if(!payload||!validate(payload))throw Error('A cópia na nuvem está incompleta ou incompatível. Nenhum dado foi substituído.');return payload}
 async function readFile(f){if(!f)throw Error('O arquivo de sincronização não existe.');let text=f.content;if(f.truncated){const u=new URL(f.raw_url);if(u.protocol!=='https:'||u.hostname!=='gist.githubusercontent.com')throw Error('Endereço da cópia completa inválido.');let r=await fetchRaw(u.href);if(!r.ok)throw Error('Não foi possível ler a cópia completa.');text=await r.text()}if(typeof text!=='string'||text.length>MAX*2)throw Error('Cópia incompleta ou grande demais.');return text}
 async function decode(g,token){if(isProtected(g)){if(g.files[legacyFile])throw Error('Há duas cópias no mesmo Gist. Nenhum dado foi substituído.');return check(await unseal(await readFile(g.files[protectedFile]),token,legacyFile))}
  return check(JSON.parse(await readFile(g?.files?.[legacyFile])));
 }
 function virtual(g,payload){if(!isProtected(g))return g;
  const f=g.files[protectedFile];return {...g,files:{...g.files,[legacyFile]:{filename:legacyFile,content:payload===undefined?undefined:JSON.stringify(payload),truncated:false,raw_url:f.raw_url}}}
 }
 function fingerprint(g){const f=g?.files?.[isProtected(g)?protectedFile:legacyFile];return JSON.stringify([g?.updated_at,g?.history?.[0]?.version,f?.raw_url,f?.content,f?.size,f?.truncated]);}
 async function request(path,opts={}){
  const token=getToken(),secret=getSecret()||token,method=String(opts.method||'GET').toUpperCase(),id=/^\/gists\/([^/?]+)$/.exec(path)?.[1];
  const ensureConnection=()=>{if(getToken()!==token||(getSecret()||token)!==secret)throw Error('A conexão mudou durante a conferência. Nenhum dado local foi substituído.');};
  if(method==='GET'){
   const g=await raw(path,opts,token);ensureConnection();
   if(Array.isArray(g)){g.forEach(x=>remember(x,token));return [...g.filter(isProtected),...g.filter(x=>!isProtected(x))].map(x=>virtual(x))}
   if(id&&g){const payload=await decode(g,secret);ensureConnection();remember(g,token);revisions.set(id,{token,fingerprint:fingerprint(g)});if(isProtected(g))return virtual(g,payload);if(g.files?.[legacyFile]?.truncated)return {...g,files:{...g.files,[legacyFile]:{...g.files[legacyFile],content:JSON.stringify(payload),truncated:false}}};}
   return g;
  }
  const body=typeof opts.body==='string'?JSON.parse(opts.body):opts.body;
  if(!body?.files?.[legacyFile]||!['POST','PATCH'].includes(method))return raw(path,opts,token);
  if(!token)throw Error('Conexão encerrada. Nenhum dado foi enviado.');
  const payload=check(JSON.parse(body.files[legacyFile].content));
  if(method==='POST'&&secret!==token)throw Error('Nenhuma cópia protegida localizada para esta chave. Nenhuma cópia foi criada.');
  let protect=method==='POST',before=null;
  if(method==='PATCH'){
   before=await raw(path,{},token);const recorded=revisions.get(id);
   if(recorded&&recorded.token===token&&recorded.fingerprint!==fingerprint(before))throw Error('A nuvem mudou durante o envio. Confira a versão antes de sincronizar.');
   await decode(before,secret);protect=isProtected(before);
  }
  const output={...body,files:{...body.files}};
  if(protect){delete output.files[legacyFile];output.files[protectedFile]={content:await seal(payload,secret,legacyFile)}}
  if(getToken()!==token||(getSecret()||token)!==secret)throw Error('A conexão mudou. Nenhum dado foi enviado.');
  if(before){const fresh=await raw(path,{},token);if(fingerprint(fresh)!==fingerprint(before))throw Error('A nuvem mudou durante o preparo. Nenhum dado foi enviado.');}
  if(getToken()!==token||(getSecret()||token)!==secret)throw Error('A conexão mudou. Nenhum dado foi enviado.');
  const result=await raw(path,{...opts,body:output},token),verifyId=result?.id||id;
  ensureConnection();if(!verifyId)throw Error('Não foi possível confirmar a cópia.');
  const verified=await raw('/gists/'+encodeURIComponent(verifyId),{},token),received=await decode(verified,secret);
  ensureConnection();if(!same(payload,received))throw Error('A cópia relida não corresponde ao envio. Os dados locais foram preservados.');
  remember(verified,token);revisions.set(verifyId,{token,fingerprint:fingerprint(verified)});
  return virtual(verified,received);
 }
 async function findExisting(readList=(path,token)=>raw(path,{},token)){
  const token=getToken(),secret=getSecret()||token, protectedIds=new Set(),legacyIds=new Set();
  if(!token)throw Error('Conecte antes de localizar uma cópia.');
  for(let page=1;page<=100;page++){
   if(getToken()!==token||(getSecret()||token)!==secret)throw Error('A conexão mudou durante a busca.');
   const list=await readList('/gists?per_page=100&page='+page,token);
   if(!Array.isArray(list))throw Error('Não foi possível verificar todos os backups. Nenhuma cópia foi criada.');
   for(const g of list){if(!g?.id)continue;if(isProtected(g))protectedIds.add(g.id);else if(g.files?.[legacyFile])legacyIds.add(g.id);}
   if(list.length<100)break;
   if(page===100)throw Error('Não foi possível verificar todos os backups. Nenhuma cópia foi criada.');
  }
  if(getToken()!==token||(getSecret()||token)!==secret)throw Error('A conexão mudou durante a busca.');
  const ids=protectedIds.size?protectedIds:legacyIds;
  if(ids.size>1)throw Error('Há mais de uma cópia deste aplicativo. Confira os Gists e use um backup local antes de reconectar. Nenhuma cópia foi alterada.');
  return ids.values().next().value||'';
 }
 async function migrate(id,expected,guard=()=>true){
  const token=getToken(),secret=getSecret()||token;if(!token||!id)throw Error('Conecte e sincronize antes de proteger a cópia.');
  const g=await raw('/gists/'+encodeURIComponent(id),{},token),payload=await decode(g,secret);
  if(payload.updatedAt!==expected||getToken()!==token||(getSecret()||token)!==secret||!guard())throw Error('Há mudanças pendentes. Sincronize e confira antes de migrar.');
  if(isProtected(g)){remember(g,token);return {id:g.id,already:true}}
  // Procura cópia já protegida sem duplicar ou sobrescrever versões divergentes.
  const found=[];for(let page=1;page<=100;page++){
   const list=await raw('/gists?per_page=100&page='+page,{},token);if(!Array.isArray(list))throw Error('Não foi possível verificar os Gists existentes.');
   found.push(...list.filter(isProtected));if(list.length<100)break;if(page===100)throw Error('Não foi possível verificar todas as cópias.');
  }
  if(found.length>1)throw Error('Há mais de uma cópia protegida. Confira os backups antes de escolher.');
  if(found.length){const current=await raw('/gists/'+encodeURIComponent(found[0].id),{},token);const remote=await decode(current,secret);
   if(!same(payload,remote))throw Error('Existe uma cópia protegida diferente. Exporte os dados locais e reconecte para conferir, sem substituir nenhuma cópia.');
   if(getToken()!==token||(getSecret()||token)!==secret||!guard())throw Error('O aparelho mudou durante a migração. Nenhuma conexão foi substituída.');remember(current,token);return {id:current.id,already:true};
  }
  if(getToken()!==token||(getSecret()||token)!==secret||!guard())throw Error('O aparelho mudou durante a migração.');
  const fresh=await raw('/gists/'+encodeURIComponent(id),{},token);if(fingerprint(fresh)!==fingerprint(g))throw Error('A versão antiga mudou durante a migração. Tente novamente.');
  const created=await request('/gists',{method:'POST',body:{public:false,description:(g.description||legacyFile)+' — cópia protegida',files:{[legacyFile]:{content:JSON.stringify(payload)}}}});
  if(getToken()!==token||(getSecret()||token)!==secret||!guard())throw Error('A cópia protegida foi criada e preservada, mas a conexão local mudou. Reconecte para conferi-la.');
  return {id:created.id,already:false};
 }
 return {request,migrate,findExisting,protectedFile,isProtectedId:id=>views.get(id)?.protected===true};
}

/* Three-way reconciliation uses only a previously verified common snapshot.
 * No common ancestor => no automatic replacement. Existing backup formats and
 * tokens are unchanged. Unidentified arrays are atomic (never merged by index). */
const objectValue=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const copyValue=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
const snapshotContent=x=>Object.fromEntries(Object.entries(x).filter(([k])=>k!=='updatedAt'));
const sameSnapshot=(a,b)=>!!a&&!!b&&same(snapshotContent(a),snapshotContent(b));
function rememberBase(storage,key,id,payload){
 if(!id||!payload||typeof payload.updatedAt!=='string'||!payload.updatedAt)return false;
 try{const raw=JSON.stringify({id,payload});storage.setItem(key,raw);return storage.getItem(key)===raw}catch{return false}
}
function readBase(storage,key,id,at){
 try{const value=JSON.parse(storage.getItem(key)||'null');return value?.id===id&&value.payload?.updatedAt===at?value.payload:null}catch{return null}
}
function mergeSnapshots(base,local,remote){
 if(![base,local,remote].every(objectValue))throw Error('Não existe uma referência comum para combinar dados.');
 const b=snapshotContent(base),l=snapshotContent(local),r=snapshotContent(remote);
 // A migração de um backup antigo não é uma exclusão de campos conhecida.
 if(!same(Object.keys(b).sort(),Object.keys(l).sort())||!same(Object.keys(b).sort(),Object.keys(r).sort()))throw Error('As estruturas dos backups diferem. Confira as versões antes de combinar.');
 const lt=Date.parse(local.updatedAt)||0,rt=Date.parse(remote.updatedAt)||0;
 const preferLocal=lt>rt||(lt===rt&&stable(l)>=stable(r));
 const preferred=(a,c)=>preferLocal?a:c;
 const safeKey=k=>!['__proto__','prototype','constructor'].includes(k);
 const ids=(arrays,key)=>arrays.every(a=>a.every(x=>objectValue(x)&&typeof x[key]==='string'&&x[key]&&safeKey(x[key]))&&new Set(a.map(x=>x[key])).size===a.length);
 function walk(a,x,y,path){
  if(same(x,y))return copyValue(x);
  if(same(a,x))return copyValue(y);
  if(same(a,y))return copyValue(x);
  // Explicit removal of an existing record/field wins over a concurrent edit.
  // A fresh restoration after observing the deletion is a normal addition.
  if(a!==undefined&&(x===undefined||y===undefined))return undefined;
  if(x===undefined||y===undefined)return copyValue(x===undefined?y:x);
  if(Array.isArray(x)&&Array.isArray(y)&&(a===undefined||Array.isArray(a))){
   const old=a||[],key=['id','i'].find(k=>ids([old,x,y],k));
   if(!key)throw Error('Uma lista sem identificadores foi alterada em ambos os aparelhos. Nenhum dado foi substituído.');
   const maps=[old,x,y].map(z=>new Map(z.map(v=>[v[key],v])));
   const order=[...new Set([...preferred(x,y),...preferred(y,x)].map(v=>v[key]))];
   return order.flatMap(id=>{const v=walk(maps[0].get(id),maps[1].get(id),maps[2].get(id),path.concat(id));return v===undefined?[]:[v]});
  }
  if(objectValue(x)&&objectValue(y)&&(a===undefined||objectValue(a))){
   const old=a||{},result={};
   const keys=new Set([...Object.keys(old),...Object.keys(x),...Object.keys(y)]);
   if([...keys].some(k=>!safeKey(k)))throw Error('Campo de backup inválido.');
   // These groups contain coupled values; select one consistent group rather
   // than composing impossible page counts, schedules or question statistics.
   const groups=[['pages','pagesRead','status'],['schedule','days','startTime','endTime'],['start','end'],['f','a']];
   for(const group of groups){
    if(!group.every(k=>keys.has(k)))continue;
    const pick=z=>Object.fromEntries(group.filter(k=>Object.hasOwn(z,k)).map(k=>[k,z[k]]));
    const [av,xv,yv]=[old,x,y].map(pick);
    const selected=same(xv,yv)?xv:same(av,xv)?yv:same(av,yv)?xv:preferred(xv,yv);
    Object.assign(result,copyValue(selected));group.forEach(k=>keys.delete(k));
   }
   for(const k of [...keys].sort()){const v=walk(old[k],x[k],y[k],path.concat(k));if(v!==undefined)result[k]=v}
   return result;
  }
  return copyValue(preferred(x,y));
 }
 // Archiving a complete semester is an intentional multi-collection operation.
 if(Array.isArray(b.subjects)&&Array.isArray(b.arquivos)){
  const archived=z=>z.arquivos?.length>b.arquivos.length&&z.subjects?.length<b.subjects.length;
  const changed=z=>!same(z.subjects,b.subjects)||!same(z.texts,b.texts)||!same(z.tcc,b.tcc);
  if(archived(l)&&changed(r)||archived(r)&&changed(l))throw Error('Um semestre foi arquivado enquanto o conteúdo ativo mudou. Confira as duas versões.');
 }
 const result=walk(b,l,r,[]);
 if(Array.isArray(result.subjects)&&Array.isArray(result.texts)){
  const subjects=new Set(result.subjects.map(s=>s.id));
  if(result.texts.some(t=>!subjects.has(t.subjectId)))throw Error('Há textos vinculados a uma matéria removida em outro aparelho. Nenhum dado foi substituído.');
 }
 result.updatedAt=sameSnapshot(result,remote)?remote.updatedAt:new Date(Math.max(Date.now(),lt+1,rt+1)).toISOString();
 return result;
}

root.RetomarSuite=Object.assign(root.RetomarSuite||{},{createProtectedTransport,sealBackup:seal,unsealBackup:unseal,rememberBase,readBase,mergeSnapshots,sameSnapshot});
})(globalThis);
