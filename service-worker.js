/* Bump VERSION whenever any app-shell file changes. Keep old caches until the
   user accepts the waiting update. Never cache cloud, recipe, or grocery data. */
const VERSION='1.0.3';
const CACHE=`harvest-shell-${VERSION}`;
const SHELL=['./','./index.html','./app.js','./core.mjs','./recipes.mjs','./sync.mjs','./config.mjs','./styles.css','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./icons/icon-maskable-512.png','./icons/apple-touch-icon.png'];
const urls=SHELL.map(path=>new URL(path,self.registration.scope).href);
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})))));});
self.addEventListener('activate',event=>{event.waitUntil((async()=>{
  const keys=await caches.keys();await Promise.all(keys.filter(key=>key.startsWith('harvest-shell-')&&key!==CACHE).map(key=>caches.delete(key)));
  await self.clients.claim();
})());});
self.addEventListener('message',event=>{if(event.data?.type==='ACTIVATE_UPDATE')self.skipWaiting();});
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);if(url.origin!==self.location.origin)return;
  if(event.request.mode==='navigate'&&url.pathname.startsWith(new URL(self.registration.scope).pathname)){
    event.respondWith(caches.open(CACHE).then(cache=>cache.match(new URL('./index.html',self.registration.scope).href)).then(cached=>cached||fetch(event.request)));return;
  }
  url.search='';url.hash='';if(!urls.includes(url.href))return;
  event.respondWith(caches.open(CACHE).then(cache=>cache.match(url.href)).then(cached=>cached||fetch(event.request)));
});
