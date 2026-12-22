// Gör appen körbar utan nät: allt cachas vid installation, nätet först när det finns.
const CACHE = 'svarvtranaren-v11';
const FILER = ['./', './index.html', './style.css', './manifest.json', './ikon-192.png', './ikon-512.png',
  './js/data.js', './js/cycles.js', './js/sim.js', './js/app.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILER))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request)));
});
