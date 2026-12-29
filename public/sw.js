// Service worker: fresh when online, cached when offline (or when the connection hangs), and never half of a new build.
const CACHE = "lijillion-v1"; // "mattillion-*" are caches from the old address
const here = (f) => new URL(f, self.registration.scope).href;
const ANY = { ignoreVary: true }; // a script asked for by the page and by this worker is the same file, whatever "Vary: Origin" says
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const HASHED = /\/assets\/[^/]+-[\w-]{8}\.\w+$/; // the content is in the name: a cached copy is never stale
const SONG = /\/assets\/menu-[\w-]{8}\.(m4a|mp3|wav)$/; // the menu song, over a megabyte

/** The answer files keep their names from build to build; their first line says which version they are ("//1a2b3c"). */
const answers = (url) => url.includes("/assets/answers/");

/** A real copy of the file: a host's "not found" page must never be stored as a script. */
const good = (res, url) => res.ok && !(url.includes("/assets/") && /text\/html/.test(res.headers.get("content-type")));

/** Stores an answer file under its plain name, with its version beside it. */
async function keep(cache, url, res) {
  const body = await res.blob(), v = (await body.slice(0, 20).text()).match(/^\/\/(\w+)\n/)?.[1];
  await cache.put(url.split("?")[0], new Response(body, { headers: { "content-type": res.headers.get("content-type"), "x-v": v ?? "" } }));
  return v;
}

async function save(cache, url, v) {
  const get = async (init) => {
    const res = await fetch(v ? `${url}?v=${v}` : url, init);
    if (!good(res, url)) throw new Error(`${res.status} ${url}`);
    return res;
  };
  if (!v) return cache.put(url, await get());
  if ((await keep(cache, url, await get())) !== v && (await keep(cache, url, await get({ cache: "reload" }))) !== v) throw new Error(`an old copy of ${url}`);
}

/** Saves those of these [url, version] pairs that aren't here yet or have changed, `n` at a time. False when one failed: the next visit goes on. */
async function saveAll(cache, files, n) {
  const left = [...files];
  let ok = true;
  await Promise.all(Array.from({ length: n }, async () => {
    for (let x; (x = left.pop()); ) {
      const [url, v] = x, had = await cache.match(url, ANY);
      if (!had || had.headers.get("x-v") !== v) await save(cache, url, v).catch(() => (ok = false));
    }
  }));
  return ok;
}

/** Store the page, but only once everything it needs is stored, every prompt's answers included: going offline mid-update keeps the old build whole. */
async function saveShell(html) {
  const cache = await caches.open(CACHE);
  const manifest = await chunks();
  if (!manifest.length) throw new Error("no asset-manifest.json");
  const need = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => here(m[1])).concat(manifest.map(([u]) => u).filter((u) => !u.includes("/answers/")));
  // The menu song loads once somebody turns the sound on, and is kept then: never on a first visit.
  for (const url of new Set(need)) if (!SONG.test(url) && !(HASHED.test(url) && (await cache.match(url, ANY)))) await save(cache, url);
  if (!(await saveAll(cache, manifest.filter(([u]) => u.endsWith(".txt")), 4))) throw new Error("not every prompt's answers"); // the lists follow later
  await cache.put(here("./"), new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } }));
  // Scripts of older builds stay for a while (a tab opened before a deploy still wants them), then go, oldest first.
  const old = (await cache.keys()).map((r) => r.url).filter((u) => HASHED.test(u) && !need.includes(u));
  await Promise.all(old.slice(0, -8).map((u) => cache.delete(u)));
}

/** Every built file as [url, version], from the build's own list. Only the answer files that are saved ahead have a version: their names never change. */
async function chunks() {
  const manifest = await fetch(here("asset-manifest.json"), { cache: "no-cache" }).then((r) => r.json()).catch(() => ({}));
  return [...new Map(Object.values(manifest).flatMap((f) => [[f.file, f.v], ...[...(f.css ?? []), ...(f.assets ?? [])].map((x) => [x])]))].map(([f, v]) => [here(f), v]);
}

/** The answer lists this phone doesn't have yet or has from an older build, two at a time so they never crowd out a game. Nothing to look at when no file has changed since they were all saved. */
let saving;
async function saveLists() {
  const cache = await caches.open(CACHE);
  // The songs and albums come without a version: too big to fetch before somebody plays them, but kept from then on (the fetch handler below).
  const every = await chunks(), all = every.filter(([, v]) => v), names = new Set(every.map(([u]) => u)), DONE = here("lists-saved"), now = JSON.stringify(all);
  if (!all.length || (await (await cache.match(DONE))?.text()) === now) return;
  for (const r of await cache.keys()) if (answers(r.url) && !names.has(r.url)) await cache.delete(r);
  if (await saveAll(cache, all, 2)) await cache.put(DONE, new Response(now));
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
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const list = answers(request.url), cached = await cache.match(page ? here("./") : request, { ...ANY, ignoreSearch: list });
      if (cached && (HASHED.test(request.url) || (list && cached.headers.get("x-v") === new URL(request.url).searchParams.get("v")))) return cached; // exactly the one the page wants
      const net = fetch(request).then((res) => {
        if (page && res.ok) e.waitUntil(res.clone().text().then(saveShell).catch(() => undefined));
        else if (good(res, request.url)) e.waitUntil(list ? keep(cache, request.url, res.clone()) : cache.put(request, res.clone()));
        else if (cached && !res.ok && res.type !== "opaqueredirect") return cached;
        return res;
      });
      e.waitUntil(net.catch(() => undefined)); // a slow answer still gets saved after the cached copy was served
      if (!cached) return net;
      return Promise.race([net, wait(4000).then(() => cached)]).catch(() => cached);
    })(),
  );
});
