// One slice of kworb: every artist with 500k+ monthly listeners, their songs (9M+ streams) and albums (1M+).
//   node ci-temp/kworb.mjs list            → ci-temp/data/artists.tsv
//   node ci-temp/kworb.mjs <slice> <of>    → ci-temp/data/songs-<slice>.tsv.gz, albums-<slice>.tsv.gz
// Two requests a second for each slice, and two slices at a time: kworb is one person's free site.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
const DATA = new URL("./data/", import.meta.url), K = "https://kworb.net/spotify/";
mkdirSync(DATA, { recursive: true });
const UA = "LijillionListBuilder/1.0 (+https://github.com/jtrpan/lijillion; monthly, a private trivia game)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let next = 0;
async function page(url) {
  for (let i = 0; i < 5; i++) {
    const wait = next - Date.now();
    next = Math.max(Date.now(), next) + 500;
    if (wait > 0) await sleep(wait);
    const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20000) }).catch(() => undefined);
    if (r?.ok) return r.text();
    if (r?.status === 404) return "";
    console.log(`retry ${i + 1} ${r?.status ?? "network"} ${url}`);
    await sleep(5000 * (i + 1));
  }
  throw new Error(`gave up on ${url}`);
}
const text = (s) => s.replace(/&#0?39;|&#x27;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const n = (s) => Number(s.replace(/,/g, "")) || 0;
if (process.argv[2] === "list") {
  const rows = [], seen = new Set();
  for (let i = 1; ; i++) {
    const h = await page(`${K}listeners${i > 1 ? i : ""}.html`);
    if (!h) break;
    for (const m of h.matchAll(/<a href="artist\/([A-Za-z0-9]{22})_songs\.html">(.*?)<\/a><\/div><\/td><td>([\d,]+)<\/td><td>[^<]*<\/td><td[^>]*>([\d,]*)</g))
      if (!seen.has(m[1])) seen.add(m[1]), rows.push([m[1], text(m[2]), n(m[3]), n(m[4])].join("\t"));
  }
  if (rows.length < 20000) throw new Error(`only ${rows.length} artists`);
  writeFileSync(new URL("artists.tsv", DATA), rows.join("\n") + "\n");
  console.log(rows.length, "artists");
} else {
  const top = process.argv[2] === "top", [slice, of] = top ? ["top", 1] : process.argv.slice(2).map(Number);
  const ids = readFileSync(new URL("artists.tsv", DATA), "utf8").trim().split("\n").map((l) => l.split("\t")[0]).filter((_, i) => (top ? i < +process.argv[3] : i % of === slice));
  const songs = [], albums = [], lost = [];
  let done = 0, at = 0;
  const work = async () => {
    for (; at < ids.length; ) {
      const id = ids[at++];
      for (const what of ["songs", "albums"]) {
        const h = await page(`${K}artist/${id}_${what}.html`).catch(() => (lost.push(`${id} ${what}`), ""));
        for (const m of h.matchAll(/<div>([*^]?) ?<a href="https:\/\/open\.spotify\.com\/(?:track|album)\/([A-Za-z0-9]{22})"[^>]*>(.*?)<\/a><\/div><\/td><td>([\d,]+)</g)) {
          const v = n(m[4]);
          if (what === "songs" ? v >= 9e6 : v >= 1e6) (what === "songs" ? songs : albums).push([id.slice(0, 8), what === "songs" ? m[2].slice(0, 8) : m[2], m[1], v, text(m[3])].join("\t"));
        }
      }
      if (++done % 200 === 0) console.log(done, "of", ids.length, songs.length, "songs", albums.length, "albums");
    }
  };
  await Promise.all([work(), work(), work()]);
  writeFileSync(new URL(`songs-${slice}.tsv.gz`, DATA), gzipSync(songs.join("\n"), { level: 9 }));
  writeFileSync(new URL(`albums-${slice}.tsv.gz`, DATA), gzipSync(albums.join("\n"), { level: 9 }));
  console.log("done", done, "artists,", songs.length, "songs,", albums.length, "albums, lost:", lost.join(", ") || "none");
}
