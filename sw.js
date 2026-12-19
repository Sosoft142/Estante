// Minha Estante V0.25 — shell local e rede primeiro, sem interferir nos outros apps.
const CACHE='estante-v6';
const SCOPE=self.registration.scope;
const SHELL=new URL('index.html',SCOPE).href;

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE)
    .then(c=>c.addAll([new URL('./',SCOPE).href,SHELL]))
    .then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys
    .filter(k=>k.startsWith('estante-')&&k!==CACHE).map(k=>caches.delete(k))))
    .then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||!r.url.startsWith(SCOPE))return;
  e.respondWith((async()=>{
    try{
      const resp=await fetch(r);
      if(resp.ok){
        try{const cache=await caches.open(CACHE);await cache.put(r,resp.clone());}
        catch(_){/* A resposta de rede continua disponível. */}
      }
      if(resp.ok||r.mode!=='navigate')return resp;
      const cached=await caches.match(r)||await caches.match(SHELL);
      return cached||resp;
    }catch(_){
      const cached=await caches.match(r)||(r.mode==='navigate'?await caches.match(SHELL):null);
      return cached||new Response('Sem conexão e sem cópia local',{status:504,headers:{'Content-Type':'text/plain;charset=utf-8'}});
    }
  })());
});
