// Network-first service worker: always fresh when online, cached copy when offline.
const CACHE = "mattillion-v3";

self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      // Precache the page plus the hashed bundles it references, so the very first visit works offline next time.
      const html = await (await fetch("./", { cache: "reload" })).text();
      const assets = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => m[1]);
      const cache = await caches.open(CACHE);
      await cache.addAll(["./", ...assets]);
      // Every answer list too (lazy chunks), so an offline game never marks a real answer wrong for want of its list.
      const manifest = await fetch("./asset-manifest.json").then((r) => (r.ok ? r.json() : {}), () => ({}));
      const chunks = new Set(Object.values(manifest).flatMap((f) => [f.file, ...(f.css ?? [])]));
      await Promise.all([...chunks].map((f) => cache.add("./" + f).catch(() => undefined)));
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
      // Offline: the cached copy. Only a page load falls back to the app shell; a script must never get HTML instead.
      .catch(async () => (await caches.match(e.request)) ?? (e.request.mode === "navigate" ? await caches.match("./") : Response.error())),
  );
});
