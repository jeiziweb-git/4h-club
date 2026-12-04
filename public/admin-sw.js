// Online-first, zero-cache service worker scoped strictly to /admin.
// Never caches /admin HTML, /api responses, auth cookies, member records,
// Digital IDs, Supabase responses, or private documents/photos.

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      if ("caches" in self) {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
      await self.clients.claim();
    })()
  );
});

// Intentionally pass all requests straight through to the network
// without calling event.respondWith or writing to CacheStorage.
self.addEventListener("fetch", () => {});
