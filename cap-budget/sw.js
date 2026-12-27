// Réseau d'abord, cache en secours. Les appels Supabase ne sont jamais mis en cache.
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);
if(e.request.method!=='GET'||(u.origin!==location.origin&&u.host!=='cdn.jsdelivr.net'))return;
e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open('cap1').then(k=>k.put(e.request,c));return r}).catch(()=>caches.match(e.request)))});
