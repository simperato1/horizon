// Caches the whole app for offline use. Raise VERSION whenever you change any file.
// User data is in IndexedDB and is never touched by an update.
const VERSION = 'horizon-v35';
const FILES = ['./', './index.html', './styles.css', './app.js', './logic.js', './recap.js', './db.js', './art.js', './plan.js', './theme.js', './holidays.js', './lake-boat.png', './couple-boat.png', './couple-boat-night.png', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png', './icon-180.png?v=30', './icon-192.png?v=30', './icon-512.png?v=30', './outfit-latin-300-normal.woff2', './outfit-latin-400-normal.woff2', './outfit-latin-600-normal.woff2'];
// Activate only when every file of the new release is safely cached. Existing
// open Home Screen/Safari windows no longer leave the new release waiting.
self.addEventListener('install', (e) => e.waitUntil(
  caches.open(VERSION)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting())
));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('horizon-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async (c) => (await c.match(e.request, { ignoreSearch: true })) || fetch(e.request).catch(() => e.request.mode === 'navigate' ? c.match('./index.html') : Response.error())));
});
