// Network-first service worker: always fresh when online, cached copy when offline.
const CACHE = "mattillion-v1";

self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      // Precache the page plus the hashed bundles it references, so the very first visit works offline next time.
      const html = await (await fetch("./", { cache: "reload" })).text();
      const assets = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => m[1]);
      await (await caches.open(CACHE)).addAll(["./", ...assets]);
      await self.skipWaiting();
    })(),
  ),
);

self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(async () => (await caches.match(e.request)) ?? (await caches.match("./"))),
  );
});
