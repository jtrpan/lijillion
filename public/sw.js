// Service worker: fresh when online, cached when offline (or when the connection hangs), and never half of a new build.
const CACHE = "lijillion-v1"; // "mattillion-*" are caches from the old address
const here = (f) => new URL(f, self.registration.scope).href;
// Where the built files are. Normally beside the page; jtrpan.ca/lijillion/ is a page of its own that runs the files under /mattillion/,
// so its sw.js is two lines: self.GAME = "/mattillion/"; importScripts("/mattillion/sw.js");
const GAME = new URL(self.GAME ?? "./", self.registration.scope).href, MANIFEST = new URL("asset-manifest.json", GAME).href;
const ANY = { ignoreVary: true }; // a script asked for by the page and by this worker is the same file, whatever "Vary: Origin" says
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const HASHED = /\/assets\/[^/]+-[\w-]{8}\.\w+$/; // the content is in the name: a cached copy is never stale

/** A real copy of the file: a host's "not found" page must never be stored as a script. */
const good = (res, url) => res.ok && !(url.includes("/assets/") && /text\/html/.test(res.headers.get("content-type")));

async function save(cache, url, v) {
  const res = await fetch(url, v ? { cache: "no-cache" } : {});
  if (!good(res, url)) throw new Error(`${res.status} ${url}`);
  await cache.put(url, v ? new Response(await res.blob(), { headers: { "content-type": res.headers.get("content-type"), "x-v": v } }) : res);
}

/** Store the page, but only once every script it needs is stored: going offline mid-update keeps the old build whole. */
async function saveShell(html) {
  const cache = await caches.open(CACHE);
  const manifest = await chunks();
  const need = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => here(m[1])).concat(manifest.map(([u]) => u).filter((u) => !u.includes("/answers/")));
  for (const url of new Set(need)) if (!(HASHED.test(url) && (await cache.match(url, ANY)))) await save(cache, url);
  if (GAME !== here("./")) {
    if (!manifest.length) throw new Error("no asset-manifest.json"); // that page finds its scripts through it
    await save(cache, MANIFEST);
  }
  await cache.put(here("./"), new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } }));
  // Scripts of older builds stay for a while (a tab opened before a deploy still wants them), then go, oldest first.
  const old = (await cache.keys()).map((r) => r.url).filter((u) => HASHED.test(u) && !need.includes(u));
  await Promise.all(old.slice(0, -8).map((u) => cache.delete(u)));
}

/** Every built script as [url, version], from the build's own list. Only answer lists have a version: their names never change. */
async function chunks() {
  const manifest = await fetch(MANIFEST, { cache: "no-cache" }).then((r) => r.json()).catch(() => ({}));
  return [...new Map(Object.values(manifest).flatMap((f) => [[f.file, f.v], ...[...(f.css ?? []), ...(f.assets ?? [])].map((x) => [x])]))].map(([f, v]) => [new URL(f, GAME).href, v]);
}

/** The answer lists this phone doesn't have yet or has from an older build, two at a time so they never crowd out a game. Stops when offline; the next visit goes on. */
let saving;
async function saveLists() {
  const cache = await caches.open(CACHE);
  const all = await chunks(), names = new Set(all.map(([u]) => u));
  if (!all.length) return;
  for (const r of await cache.keys()) if (r.url.includes("/assets/answers/") && !names.has(r.url)) await cache.delete(r);
  const worker = async () => {
    for (let x; (x = all.pop()); ) {
      const [url, v] = x, had = await cache.match(url, ANY);
      if (!had || (v && had.headers.get("x-v") !== v)) await save(cache, url, v).catch(() => undefined);
    }
  };
  await Promise.all([worker(), worker()]);
}

self.addEventListener("install", (e) =>
  e.waitUntil(fetch(here("./"), { cache: "reload" }).then((r) => (r.ok ? r.text() : Promise.reject(r.status))).then(saveShell).then(() => self.skipWaiting())),
);

self.addEventListener("activate", (e) =>
  // Other sites live on this origin: only this game's old caches go.
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => /^(mattillion|lijillion)-/.test(k) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())),
);

// The page asks for the lists once it has settled (main.tsx), not while the first match is loading.
self.addEventListener("message", (e) => {
  if (e.data === "lists") e.waitUntil((saving ??= saveLists().finally(() => (saving = undefined))));
});

self.addEventListener("fetch", (e) => {
  const { request } = e, page = request.mode === "navigate" && /\/(index\.html)?$/.test(new URL(request.url).pathname); // not the manifest or an icon opened by itself
  if (request.method !== "GET" || ![self.registration.scope, GAME].some((u) => request.url.startsWith(u))) return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(page ? here("./") : request, ANY);
      if (cached && HASHED.test(request.url)) return cached;
      const net = fetch(request).then((res) => {
        if (page && res.ok) e.waitUntil(res.clone().text().then(saveShell).catch(() => undefined));
        else if (request.url === MANIFEST && res.ok) return res; // saveShell stores it, once the scripts it names are stored
        else if (good(res, request.url)) e.waitUntil(cache.put(request, res.clone()));
        else if (cached && !res.ok && res.type !== "opaqueredirect") return cached;
        return res;
      });
      e.waitUntil(net.catch(() => undefined)); // a slow answer still gets saved after the cached copy was served
      if (!cached) return net;
      return Promise.race([net, wait(4000).then(() => cached)]).catch(() => cached);
    })(),
  );
});
