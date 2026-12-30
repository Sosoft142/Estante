/* estante — shell offline da Suite Retomar. */
const SCOPE=new URL(self.registration.scope),PREFIX='estante:' + SCOPE.href + ':';
const CACHE=PREFIX+'0.41',INDEX=new URL('./index.html',SCOPE).href;
const ASSETS=["./index.html","./suite-ui.css","./suite-ui.js","./suite-sync.js","./book-import.js?v=0.36"];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(p=>new Request(new URL(p,SCOPE).href,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>(k.startsWith(PREFIX)||k.startsWith('estante-v') )&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
const bundled=new Set(ASSETS.map(path=>new URL(path,SCOPE).href));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==SCOPE.origin||!u.pathname.startsWith(SCOPE.pathname)||r.headers?.has('authorization'))return;
 const page=r.mode==='navigate',key=page?INDEX:r;
 if(!page&&!bundled.has(u.href))return;
 e.respondWith((async()=>{const c=await caches.open(CACHE);try{const res=await fetch(r,{cache:'no-cache'});if(res.ok){e.waitUntil(c.put(key,res.clone()).catch(()=>{}));return res}return (await c.match(key))||res;}catch{return (await c.match(key))||Response.error()}})());
});
