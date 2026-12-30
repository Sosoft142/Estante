import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const scope='https://example.test/Estante/';
function fixture({offline=true}={}){
 const entries=new Map(),handlers={},deleted=[],requests=[];
 const key=r=>new URL(typeof r==='string'?r:r.url,scope).href;
 const cache={addAll:async rs=>{for(const r of rs){requests.push(r);entries.set(key(r),new Response('cached:'+key(r))) }},match:async r=>entries.get(key(r)),put:async(r,s)=>entries.set(key(r),s)};
 vm.runInNewContext(readFileSync('sw.js','utf8'),{URL,Request,Response,Promise,caches:{open:async()=>cache,keys:async()=>['estante:'+scope+':old','other-app:cache'],delete:async k=>deleted.push(k)},self:{registration:{scope},addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting:async()=>{},clients:{claim:async()=>{}}},fetch:async()=>{if(offline)throw Error('offline');return new Response('network')}});
 async function lifecycle(name){let pending;handlers[name]({waitUntil:p=>pending=p});await pending;}
 async function get(path,mode='cors',method='GET',authorized=false){let pending;handlers.fetch({waitUntil(){},request:{url:new URL(path,scope).href,mode,method,headers:{has:k=>authorized&&k==='authorization'}},respondWith:p=>pending=p});return pending?await pending:undefined;}
 return {requests,deleted,lifecycle,get};
}
test('instalação busca o shell atual e limpeza não remove caches dos demais apps',async()=>{
 const f=fixture();await f.lifecycle('install');assert.ok(f.requests.length>=4);
 assert.ok(f.requests.every(r=>r.cache==='reload'&&r.url.startsWith(scope)));
 await f.lifecycle('activate');assert.deepEqual(f.deleted,['estante:'+scope+':old']);
});
test('offline abre a navegação e módulos conhecidos, sem devolver HTML para um módulo inexistente',async()=>{
 const f=fixture();await f.lifecycle('install');
 assert.match(await (await f.get('?from=offline','navigate')).text(),/index\.html$/);
 assert.match(await (await f.get('suite-sync.js')).text(),/suite-sync\.js$/);
 assert.equal(await f.get('missing.js'),undefined);
 assert.equal(await f.get('suite-ui.js?random=1'),undefined);
 assert.equal(await f.get('https://example.test/other-app/'),undefined);
 assert.equal(await f.get('suite-sync.js','cors','GET',true),undefined);
 assert.equal(await f.get('suite-sync.js','cors','POST'),undefined);
});
