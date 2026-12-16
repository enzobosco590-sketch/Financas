// Abre mesmo sem internet. Mude a versão a cada atualização.
const V='agenda-v2';
const FILES=['./','index.html','app.js','config.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('agenda-')&&k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  // só cuida dos arquivos do app; chamadas ao banco passam direto
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope)||e.request.headers.has('authorization'))return;
  e.respondWith(fetch(new Request(e.request.url,{cache:'no-cache'})).then(r=>{if(r.ok){const c=r.clone();caches.open(V).then(x=>x.put(e.request,c))}return r})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('index.html'))));
});
