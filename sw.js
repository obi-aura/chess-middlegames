const C='cm-VERSION', DATA='cm-data-2';
const PAGE=['./','index.html','app.js','chess.js','manifest.json'], BIG=['stockfish.js','stockfish.wasm','book.bin','positions.txt'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(PAGE.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('cm-')&&n!=C&&n!=DATA).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const saved=()=>caches.match(e.request,{ignoreSearch:true}),big=BIG.some(f=>new URL(e.request.url).pathname.endsWith('/'+f));
  e.respondWith(big?saved().then(r=>r||fetch(e.request)):fetch(e.request,{cache:'no-cache'}).then(r=>r.ok?r:saved()).catch(saved));});
