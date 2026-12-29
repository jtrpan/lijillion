// What the music sources really send: a few pages each, politely.
import { mkdirSync, writeFileSync } from "node:fs";
const OUT = new URL("./out/", import.meta.url);
mkdirSync(OUT, { recursive: true });
const UA = "LijillionListBuilder/1.0 ( https://github.com/jtrpan/lijillion )";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
async function get(name, url, { keep = 0, head = {} } = {}) {
  await sleep(1100);
  const t = Date.now();
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, ...head } });
    const body = await r.text();
    log.push({ name, url, status: r.status, ms: Date.now() - t, bytes: body.length, cors: r.headers.get("access-control-allow-origin"), type: r.headers.get("content-type"), server: r.headers.get("server"), modified: r.headers.get("last-modified"), rows: (body.match(/<tr/g) ?? []).length });
    if (keep) writeFileSync(new URL(name, OUT), keep === true ? body : body.slice(0, keep) + "\n…\n" + body.slice(-3000));
    return body;
  } catch (e) { log.push({ name, url, error: String(e) }); return ""; }
}
const K = "https://kworb.net/spotify/";
for (const n of ["", 2, 3, 11, 12]) await get(`listeners${n}.html`, `${K}listeners${n}.html`, { keep: 6000 });
await get("artists.html", `${K}artists.html`, { keep: 4000 });
for (const id of ["6YVMFz59CuY7ngCxTxjpxE", "3WrFJ7ztbogyGnTHbHJFl2", "6w60ExNMjs0gd4ioh7GMRI", "06HL4z0CvFAxyc27GXpf02"]) for (const x of ["songs", "albums"]) await get(`${id}_${x}.html`, `${K}artist/${id}_${x}.html`, { keep: x === "songs" ? 9000 : true });
for (const y of [2026, 2025, 2005, 1950]) await get(`songs_${y}.html`, `${K}songs_${y}.html`, { keep: 3000 });
const MB = "https://musicbrainz.org/ws/2/", O = { Origin: "https://jtrpan.ca" };
const sp = (id) => `resource=${encodeURIComponent("https://open.spotify.com/artist/" + id)}`;
await get("mb-url.json", `${MB}url?fmt=json&inc=artist-rels&${["6YVMFz59CuY7ngCxTxjpxE", "3WrFJ7ztbogyGnTHbHJFl2", "6w60ExNMjs0gd4ioh7GMRI", "06HL4z0CvFAxyc27GXpf02", "7rbogZhjRh7OvlNYjeyy8U"].map(sp).join("&")}`, { keep: true, head: O });
await get("mb-artist.json", `${MB}artist?fmt=json&limit=5&query=${encodeURIComponent('artist:"IU" AND country:KR')}`, { keep: true, head: O });
await get("mb-release.json", `${MB}release?fmt=json&limit=5&query=${encodeURIComponent('release:"Speak Now" AND status:official AND tracks:[21 TO *]')}`, { keep: true, head: O });
await get("mb-rg2026.json", `${MB}release-group?fmt=json&limit=5&query=${encodeURIComponent("firstreleasedate:2026 AND primarytype:album")}`, { keep: true, head: O });
await get("mb-rg2026-official.json", `${MB}release-group?fmt=json&limit=2&query=${encodeURIComponent("firstreleasedate:2026 AND primarytype:album AND status:official")}`, { keep: true, head: O });
await get("mb-rec.json", `${MB}recording?fmt=json&limit=5&query=${encodeURIComponent('recording:"Take On Me" AND artist:"a-ha" AND firstreleasedate:[* TO 2009]')}`, { keep: true, head: O });
await get("mb-feat.json", `${MB}recording?fmt=json&limit=3&query=${encodeURIComponent('recording:"Old Town Road" AND artist:"feat"')}`, { keep: true, head: O });
for (const c of ["ca", "us"]) for (const n of [100, 200]) await get(`apple-${c}-${n}.json`, `https://rss.marketingtools.apple.com/api/v2/${c}/podcasts/top/${n}/podcasts.json`, { keep: 1500, head: O });
await get("apple-old-ca.json", "https://itunes.apple.com/ca/rss/toppodcasts/limit=200/json", { keep: 1500, head: O });
await get("itunes-album.json", "https://itunes.apple.com/search?entity=album&limit=5&country=CA&term=speak+now+taylor", { keep: 3000, head: O });
await get("wd.json", `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent('SELECT ?s ?g ?c ?t WHERE { VALUES ?s {"6YVMFz59CuY7ngCxTxjpxE" "3WrFJ7ztbogyGnTHbHJFl2" "06HL4z0CvFAxyc27GXpf02"} ?i wdt:P1902 ?s. OPTIONAL{?i wdt:P21 ?g} OPTIONAL{?i wdt:P495 ?c} OPTIONAL{?i wdt:P31 ?t} }')}`, { keep: 3000, head: O });
await get("wd-count.json", `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent("SELECT (COUNT(*) AS ?n) WHERE { ?i wdt:P1902 ?s }")}`, { keep: true });
writeFileSync(new URL("log.json", OUT), JSON.stringify(log, null, 1));
console.log(JSON.stringify(log, null, 1));
