// kworb.net: every artist with 500,000+ monthly listeners on Spotify, their songs (9 million streams or more) and albums (1 million or more).
//   node scripts/streams/kworb.mjs list            → artists.tsv
//   node scripts/streams/kworb.mjs years           → years.tsv.gz: its lists of the most streamed songs of each year or decade
//   node scripts/streams/kworb.mjs <slice> <of>    → songs-<slice>.tsv.gz, albums-<slice>.tsv.gz
// Two requests a second for each slice, and two slices at a time: kworb is one person's free site. Its robots.txt lets everybody in, and its
// FAQ says "feel free to use the data".
import { writeFileSync } from "node:fs";
import { artists, DATA, save, sleep, UA } from "./common.mjs";
const K = "https://kworb.net/spotify/";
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
} else if (process.argv[2] === "years") {
  const now = new Date().getFullYear(), rows = [];
  for (const y of [1950, 1960, 1970, 1980, 1990, 2000, 2005, ...Array.from({ length: now - 2009 }, (_, i) => 2010 + i)]) {
    const h = await page(`${K}songs_${y}.html`), l = [...h.matchAll(/<td class="text"><div>(.*?)<\/div><\/td><td>([\d,]+)</g)].map((m) => [y, n(m[2]), text(m[1]).replace(/<[^>]*>/g, "")].join("\t"));
    console.log(y, l.length);
    rows.push(...l);
  }
  save("years.tsv.gz", rows.join("\n"));
} else {
  const [slice, of] = process.argv.slice(2).map(Number), ids = artists().filter((_, i) => i % of === slice).map((a) => a.id);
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
  save(`songs-${slice}.tsv.gz`, songs.join("\n"));
  save(`albums-${slice}.tsv.gz`, albums.join("\n"));
  if (lost.length > 50) throw new Error("kworb let too many of them down: run it again");
  console.log("done", done, "artists,", songs.length, "songs,", albums.length, "albums, lost:", lost.join(", ") || "none");
}
