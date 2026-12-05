// 네트워크 우선, 끊기면 저장해 둔 화면과 읽었던 장을 보여 줍니다.
const CACHE = 'dailybible-v1';
const SHELL = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'js/app.js', 'js/auth.js', 'js/books.js', 'js/config.js', 'js/i18n.js', 'icons/icon-192.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  const ours = url.origin === location.origin && url.pathname.startsWith(new URL('./', location).pathname);
  if (e.request.method !== 'GET' || !(ours || url.origin === 'https://api.getbible.net')) return;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return res;
  }).catch(async () => (await caches.match(e.request)) || Response.error()));
});
