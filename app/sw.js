// Keeps a full copy of the app on the device so it opens without internet.
// The two lines below are filled in by "npm run stamp".
const VERSION = 'dc9e883964b6';
const FILES = ["./","icons/icon-192.png","icons/icon-512.png","index.html","js/app.js","js/model.js","js/money.js","js/sample.js","js/store.js","js/sync-core.js","js/sync.js","js/time.js","js/ui.js","manifest.webmanifest","styles.css","views/bookings.js","views/budget.js","views/data.js","views/days.js","views/home.js","views/lists.js","views/overview.js","views/packing.js","views/sync.js"];

const cacheName = 'trip-board-' + VERSION;
self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(cacheName);
  await cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith('trip-board-') && key !== cacheName) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const hit = await cache.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true });
    return hit ?? fetch(e.request);
  })());
});
