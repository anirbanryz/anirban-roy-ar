// Network first. Only this site's static files are kept for offline use.
const CACHE="ar-v1";
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==CACHE).map(n=>caches.delete(n))))));
self.addEventListener("fetch",e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=="GET"||u.origin!==location.origin||u.pathname.startsWith("/api/")||e.request.headers.has("range")||/\.(mp4|webm|pdf)$/i.test(u.pathname)) return;
  e.respondWith(fetch(e.request).then(r=>{ if(r.ok){ const copy=r.clone(); caches.open(CACHE).then(c=>c.put(e.request,copy)); } return r; }).catch(()=>caches.match(e.request)));
});
