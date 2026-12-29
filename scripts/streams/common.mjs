// What the music collectors share: the folder everything goes in, and polite fetching. One request a second is MusicBrainz's rule.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync, gunzipSync } from "node:zlib";
/** music-data/ here, or whatever MUSIC_DATA says. Not in the repository: .github/workflows/music.yml passes it from job to job. */
export const DATA = pathToFileURL(path.resolve(process.env.MUSIC_DATA ?? "music-data") + "/");
mkdirSync(DATA, { recursive: true });
export const UA = "LijillionListBuilder/1.0 (+https://github.com/jtrpan/lijillion)";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let last = 0, asked = 0, busy = 0;
export async function get(url, gap = 1100) {
  for (let i = 0; i < 40; i++) {
    await sleep(Math.max(0, last + gap - Date.now()));
    last = Date.now(); asked++;
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(60000) }).catch((e) => ({ status: String(e.name) }));
    if (r.ok) { const j = await r.json().catch(() => undefined); if (j && !j.error) return j; }
    if (r.status === 404) return undefined;
    if (r.status === 400 || r.status === 414) throw new Error(`${r.status} ${(await r.text()).slice(0, 300)} ${url.slice(0, 200)}`);
    busy++;
    await sleep(i < 8 ? 600 : Math.min(30000, 3000 * (i - 6))); // "busy" is mostly somebody else on the same address: ask again at the same pace, then slow down
  }
  throw new Error(`gave up on ${url.slice(0, 300)}`);
}
export const stats = () => `${asked} asked, ${busy} busy`;
export const MB = "https://musicbrainz.org/ws/2/";
export const search = (what, query, offset = 0, limit = 100) => get(`${MB}${what}?fmt=json&limit=${limit}&offset=${offset}&query=${encodeURIComponent(query)}`);
export const save = (name, x) => writeFileSync(new URL(name, DATA), gzipSync(typeof x === "string" ? x : JSON.stringify(x), { level: 9 }));
export const load = (name) => gunzipSync(readFileSync(new URL(name, DATA))).toString();
export const chunks = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, (i + 1) * n));
export const artists = () => readFileSync(new URL("artists.tsv", DATA), "utf8").trim().split("\n").map((l) => { const [id, name, now, peak] = l.split("\t"); return { id, name, now: +now, peak: +peak }; });
/** What kworb.mjs brought home, one row per line: "songs" or "albums". */
export const slices = (what) => readdirSync(DATA).filter((f) => new RegExp(`^${what}-\\w+\\.tsv\\.gz$`).test(f)).flatMap((f) => load(f).split("\n").filter(Boolean).map((l) => l.split("\t")));
