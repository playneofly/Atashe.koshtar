// Self-cleaning pass-through service worker:
// Clears any old stale Workbox precaches and unregisters itself so deploys never leave users on mismatched chunks.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      } catch {
        // ignore cache cleanup errors
      }
      try {
        await self.clients.claim();
        await self.registration.unregister();
      } catch {
        // ignore unregister errors
      }
    })(),
  );
});
