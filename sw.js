const CACHE = 'sorteio-vagas-v1';
const ARQUIVOS = ['./index.html', './app.js', './admin.js', './sorteio.js', './firebase-config.js', './manifest.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ARQUIVOS)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  // Firebase/EmailJS/CDN sempre direto da rede; app shell tenta cache primeiro
  if (e.request.url.includes(self.location.origin)) {
    e.respondWith(caches.match(e.request).then(res => res || fetch(e.request)));
  }
});
