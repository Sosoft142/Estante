import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
await import('../suite-sync.js');
const {createProtectedTransport,sealBackup,unsealBackup}=globalThis.RetomarSuite;
const token='fixture-secret-token-only', file='fixture.json', encrypted='fixture.enc.json';
const payload=(updatedAt='a')=>({updatedAt,data:[{id:1,title:'conteúdo privado'}]});
function fixture(initial={}){
  const map=new Map(Object.entries(initial)),writes=[];let current=token,next=0,clock=0;
  async function raw(path,opts={},key){
    assert.equal(key,current);const method=opts.method||'GET';
    if(path.includes('?'))return [...map.values()].map(g=>({id:g.id,files:Object.fromEntries(Object.keys(g.files).map(k=>[k,{filename:k}]))}));
    let id=path.split('/').at(-1);
    if(method==='POST'){id='protected-'+(++next);const g={id,description:opts.body.description,updated_at:String(++clock),files:structuredClone(opts.body.files)};map.set(id,g);writes.push({method,id,body:opts.body});return structuredClone(g);}
    if(method==='PATCH'){const g=map.get(id);g.files={...g.files,...structuredClone(opts.body.files)};g.updated_at=String(++clock);writes.push({method,id,body:opts.body});return structuredClone(g);}
    if(!map.has(id))throw Error('404');return structuredClone(map.get(id));
  }
  const t=createProtectedTransport({legacyFile:file,raw,getToken:()=>current,validate:p=>Array.isArray(p.data)});
  return {t,map,writes,changeToken:()=>{current='other-device-token'}};
}
test('AES-GCM roundtrip; ciphertext has no plaintext and wrong token/app fail',async()=>{
 const p=payload(),a=await sealBackup(p,token,file),b=await sealBackup(p,token,file);
 assert.notEqual(a,b);assert.ok(!a.includes(p.data[0].title));assert.deepEqual(await unsealBackup(a,token,file),p);
 await assert.rejects(unsealBackup(a,'different-token-password',file));await assert.rejects(unsealBackup(a,token,'other.json'));
 const e=JSON.parse(a);e.ciphertext=e.ciphertext[0]==='A'?'B'+e.ciphertext.slice(1):'A'+e.ciphertext.slice(1);await assert.rejects(unsealBackup(JSON.stringify(e),token,file));
});
test('new connection writes only encrypted file, verifies after read, exposes virtual legacy snapshot',async()=>{
 const {t,map,writes}=fixture(),p=payload(),g=await t.request('/gists',{method:'POST',body:{public:false,files:{[file]:{content:JSON.stringify(p)}}}});
 assert.deepEqual(JSON.parse(g.files[file].content),p);assert.equal(map.get(g.id).files[file],undefined);assert.ok(map.get(g.id).files[encrypted]);assert.ok(!JSON.stringify(writes).includes(p.data[0].title));
 const read=await t.request('/gists/'+g.id);assert.deepEqual(JSON.parse(read.files[file].content),p);
 const sent=payload('b');await t.request('/gists/'+g.id,{method:'PATCH',body:{files:{[file]:{content:JSON.stringify(sent)}}}});
 assert.deepEqual(await unsealBackup(map.get(g.id).files[encrypted].content,token,file),sent);
});
test('migration preserves old backup and reuses an identical protected copy',async()=>{
 const p=payload(),old={id:'old',description:'old',updated_at:'0',files:{[file]:{content:JSON.stringify(p)}}};
 const {t,map,writes}=fixture({old:structuredClone(old)});
 await assert.rejects(t.migrate('old','wrong'));assert.equal(writes.length,0);
 const result=await t.migrate('old','a');assert.deepEqual(map.get('old'),old);assert.ok(map.get(result.id).files[encrypted]);assert.equal(writes.length,1);
 const second=await t.migrate('old','a');assert.equal(second.id,result.id);assert.equal(writes.length,1);
 const listing=await t.request('/gists?per_page=100');assert.equal(listing[0].id,result.id);
});
test('legacy remains compatible; a concurrent remote change blocks upload',async()=>{
 const p=payload(),old={id:'old',updated_at:'0',files:{[file]:{content:JSON.stringify(p)}}};
 const {t,map,writes}=fixture({old});
 await t.request('/gists/old');map.get('old').updated_at='concurrent';map.get('old').files[file].content=JSON.stringify(payload('remote'));
 await assert.rejects(t.request('/gists/old',{method:'PATCH',body:{files:{[file]:{content:JSON.stringify(payload('local'))}}}}),/mudou/);
 assert.equal(writes.length,0);assert.equal(JSON.parse(map.get('old').files[file].content).updatedAt,'remote');
 await t.request('/gists/old');await t.request('/gists/old',{method:'PATCH',body:{files:{[file]:{content:JSON.stringify(payload('local'))}}}});assert.ok(map.get('old').files[file]);assert.ok(!map.get('old').files[encrypted]);
});

test('discovers protected backup on a later page before selecting a legacy copy',async()=>{
 const legacy={id:'old',files:{[file]:{}}},protectedCopy={id:'protected',files:{[encrypted]:{}}};
 const fillers=Array.from({length:99},(_,i)=>({id:'other'+i,files:{}}));let pages=[];
 const t=createProtectedTransport({legacyFile:file,getToken:()=>token,raw:async(path,opts,auth)=>{
  assert.equal(auth,token);pages.push(path);return path.endsWith('page=1')?[legacy,...fillers]:[protectedCopy];
 }});
 assert.equal(await t.findExisting(),'protected');assert.equal(pages.length,2);
 const ambiguous=createProtectedTransport({legacyFile:file,getToken:()=>token,raw:async()=>[protectedCopy,{...protectedCopy,id:'another'}]});
 await assert.rejects(ambiguous.findExisting(),/mais de uma/);
 const incomplete=createProtectedTransport({legacyFile:file,getToken:()=>token,raw:async()=>null});
 await assert.rejects(incomplete.findExisting(),/todas|todos/);
});
test('renewed access token decrypts and verifies with the original key; wrong key cannot write',async()=>{
 const original=token,active='fixture-renewed-auth-token',p=payload(),id='existing';
 let secret=original,writes=0;
 const gist={id,updated_at:'a',files:{[encrypted]:{content:await sealBackup(p,original,file)}}};
 const t=createProtectedTransport({legacyFile:file,getToken:()=>active,getSecret:()=>secret,validate:p=>Array.isArray(p.data),raw:async(path,opts={},auth)=>{
  assert.equal(auth,active);
  if(opts.method==='PATCH'){writes++;gist.files=structuredClone(opts.body.files);gist.updated_at='b';}
  else if(opts.method==='POST')throw Error('must not create during recovery');
  return structuredClone(gist);
 }});
 const body={files:{[file]:{content:JSON.stringify(payload('b'))}}};
 assert.deepEqual(JSON.parse((await t.request('/gists/'+id)).files[file].content),p);
 secret='incorrect-original-key';
 await assert.rejects(t.request('/gists/'+id,{method:'PATCH',body}),/token original/);
 assert.equal(writes,0);
 secret=original;
 await assert.rejects(t.request('/gists',{method:'POST',body}),/Nenhuma cópia/);
 await t.request('/gists/'+id,{method:'PATCH',body});
 assert.equal(writes,1);assert.deepEqual(await unsealBackup(gist.files[encrypted].content,original,file),payload('b'));
});

test('a resposta atrasada de uma conexão antiga não é aceita',async()=>{
 let current=token,release;
 const wait=new Promise(r=>{release=r;});
 const t=createProtectedTransport({legacyFile:file,getToken:()=>current,validate:p=>Array.isArray(p.data),raw:async()=>{await wait;return {id:'old',files:{[file]:{content:JSON.stringify(payload())}}};}});
 const operation=t.request('/gists/old');
 current='renewed-token-12345';release();
 await assert.rejects(operation,/conexão mudou/);
});
test('leitura de backup legado inválido falha antes de permitir substituição',async()=>{
 const t=createProtectedTransport({legacyFile:file,getToken:()=>token,validate:p=>Array.isArray(p.data),raw:async()=>({id:'old',files:{[file]:{content:'{"bad":true}'}}})});
 await assert.rejects(t.request('/gists/old'),/incompleta ou incompatível/);
});
test('troca de chave durante busca de backups bloqueia a seleção atrasada',async()=>{
 let secret=token,release;
 const wait=new Promise(r=>{release=r;});
 const t=createProtectedTransport({legacyFile:file,getToken:()=>token,getSecret:()=>secret,raw:async()=>{await wait;return [{id:'old',files:{[file]:{}}}];}});
 const operation=t.findExisting();secret='different-key-12345';release();
 await assert.rejects(operation,/conexão mudou/);
});
