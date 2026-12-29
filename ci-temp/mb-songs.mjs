// When the songs with 10M+ streams came out: before 2010, or in 2025 and 2026.   node ci-temp/mb-songs.mjs
import { artists, chunks, load, save, search, stats, DATA } from "./mb.mjs";
import { readdirSync } from "node:fs";
import { song } from "../scripts/sources/music.mjs";
const key = (s) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/&/g, "and").replace(/[^\p{L}\p{N}]/gu, "");
const who = artists(), byShort = new Map(who.map((a) => [a.id.slice(0, 8), a])), mb = JSON.parse(load("mb-artists.json.gz"));
const songs = new Map(); // artist short id → Map(title key → raw title)
const seen = new Set();
for (const f of readdirSync(DATA).filter((f) => /^songs-\d+\.tsv\.gz$/.test(f))) for (const l of load(f).split("\n")) {
  const [a, track, flag, n, title] = l.split("\t");
  if (+n < 1e7 || flag === "*" || seen.has(track)) continue;
  seen.add(track);
  const s = song(title), t = s.name;
  if (!songs.has(a)) songs.set(a, new Map());
  songs.get(a).set(key(t), t);
}
console.log(songs.size, "artists,", [...songs.values()].reduce((n, m) => n + m.size, 0), "titles");
const q = (s) => `"${s.replace(/["\\]/g, " ").replace(/\s+/g, " ").trim()}"`;
const whose = (a) => { const m = mb[a.id]?.m; return m ? `arid:(${m.join(" OR ")})` : `artist:${q(a.name)}`; };
/** Which of these artists have a recording in this span? Whoever turns up is out, until nobody does. */
async function active(list, span) {
  const yes = new Set(), of = new Map(list.filter((a) => mb[a.id]).flatMap((a) => mb[a.id].m.map((m) => [m, a])));
  for (const c of chunks([...of.keys()], 60)) for (let left = c; left.length; ) {
    const d = await search("release-group", `firstreleasedate:${span} AND arid:(${left.join(" OR ")})`);
    const got = new Set(d["release-groups"].flatMap((g) => (g["artist-credit"] ?? []).map((x) => x.artist.id)));
    for (const m of left) if (got.has(m)) yes.add(of.get(m));
    const next = left.filter((m) => !got.has(m));
    if (next.length === left.length) break;
    left = next;
  }
  return yes;
}
/** The first date in this span for each title of each artist: { "short|titlekey": date }. Titles that turn up are done, the rest are asked again. */
async function dates(want, span, what) {
  const out = {}, jobs = [];
  let cur = [], n = 0;
  for (const [a, titles] of want) for (const c of chunks([...titles], 14)) {
    if (n && n + c.length > 14) jobs.push(cur), (cur = []), (n = 0);
    cur.push([a, c]); n += c.length;
  }
  if (cur.length) jobs.push(cur);
  for (const [i, job] of jobs.entries()) {
    for (let left = job, round = 0; left.length && round < 6; round++) {
      const d = await search("recording", `firstreleasedate:${span} AND (${left.map(([a, ts]) => `(${whose(a)} AND recording:(${ts.map(([, t]) => q(t)).join(" OR ")}))`).join(" OR ")})`);
      let found = 0;
      for (const r of d.recordings ?? []) {
        const date = r["first-release-date"], k = key(song(r.title).name), raw = key(r.title);
        if (!date || r.video) continue;
        for (const [a, ts] of left) for (const [tk] of ts) if (tk === k || tk === raw) {
          const names = (r["artist-credit"] ?? []).flatMap((x) => [x.artist.id, key(x.name), key(x.artist.name)]);
          if (!(mb[a.id]?.m ?? [key(a.name)]).some((m) => names.includes(m))) continue;
          const id = `${a.id.slice(0, 8)}|${tk}`;
          if (!out[id]) found++;
          if (!out[id] || date < out[id]) out[id] = date;
        }
      }
      if (!found || (d.count ?? 0) <= 100) break;
      left = left.map(([a, ts]) => [a, ts.filter(([tk]) => !out[`${a.id.slice(0, 8)}|${tk}`])]).filter(([, ts]) => ts.length);
    }
    if (i % 100 === 0) console.log(what, i, "of", jobs.length, Object.keys(out).length, "dated", stats());
    if (i % 400 === 399) save(`dates-${what}.json.gz`, out);
  }
  save(`dates-${what}.json.gz`, out);
  return out;
}
const all = [...songs].map(([a, t]) => [byShort.get(a), t]).filter(([a]) => a), unmapped = all.filter(([a]) => !mb[a.id]);
if (process.argv[2] === "old") {
  const early = await active(all.map(([a]) => a), "[* TO 2009-12-31]");
  console.log("out before 2010:", early.size, "and not on MusicBrainz:", unmapped.length, stats());
  await dates(all.filter(([a]) => early.has(a) || !mb[a.id]), "[* TO 2009-12-31]", "old");
} else {
  const late = await active(all.map(([a]) => a), "[2025-01-01 TO 2026-12-31]");
  console.log("out since 2025:", late.size, stats());
  const fresh = await dates(all.filter(([a]) => late.has(a) || !mb[a.id]), "[2025-01-01 TO 2026-12-31]", "new");
  const again = new Map();
  for (const id of Object.keys(fresh)) { const [s, tk] = id.split("|"), a = byShort.get(s); if (!again.has(a)) again.set(a, new Map()); again.get(a).set(tk, songs.get(s).get(tk)); }
  await dates([...again], "[* TO 2024-12-31]", "new-but-older");
}
console.log("done", stats());
