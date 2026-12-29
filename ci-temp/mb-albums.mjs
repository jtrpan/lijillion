// Track counts, kinds and years of the albums on kworb, by their Spotify address first and by artist and title for the rest.
import { artists, chunks, get, load, MB, save, search, stats, DATA } from "./mb.mjs";
import { readdirSync } from "node:fs";
const key = (s) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/&/g, "and").replace(/[^\p{L}\p{N}]/gu, "");
const short = (t) => key(t.replace(/\s*[([][^()[\]]*[)\]]\s*$/g, "").replace(/\s+-\s+(?:.*(?:edition|version|remaster(?:ed)?|deluxe|ep))$/i, "")) || key(t);
const mb = JSON.parse(load("mb-artists.json.gz")), byShort = new Map(artists().map((a) => [a.id.slice(0, 8), a])), albums = new Map();
for (const f of readdirSync(DATA).filter((f) => /^albums-\d+\.tsv\.gz$/.test(f))) for (const l of load(f).split("\n")) {
  const [a, id, flag, n, title] = l.split("\t");
  const o = albums.get(id);
  if (o) { if (!o.a.includes(a)) o.a.push(a); } else albums.set(id, { a: [a], n: +n, t: title, f: flag });
}
console.log(albums.size, "albums");
const SP = "https://open.spotify.com/album/", rel = new Map(), out = {}; // album id → { d: date, k: tracks, p: type, s: secondary types, g: release group }
if (process.argv[2] === "ids") {
  for (const [i, c] of chunks([...albums.keys()], 100).entries()) {
    const d = await get(`${MB}url?fmt=json&inc=release-rels&${c.map((x) => `resource=${encodeURIComponent(SP + x)}`).join("&")}`);
    for (const u of d?.urls ?? (d?.resource ? [d] : [])) for (const r of u.relations ?? []) if (r.release && !rel.has(r.release.id)) rel.set(r.release.id, u.resource.slice(SP.length));
    if (i % 100 === 0) console.log("addresses", i, rel.size, stats());
  }
  for (const [i, c] of chunks([...rel.keys()], 100).entries()) {
    const d = await search("release", `reid:(${c.join(" OR ")})`);
    for (const r of d.releases) { const g = r["release-group"] ?? {}; out[rel.get(r.id)] = { d: r.date, k: r["track-count"], p: g["primary-type"], s: g["secondary-types"], g: g.id }; }
    if (i % 100 === 0) console.log("releases", i, Object.keys(out).length, stats());
  }
  save("mb-albums.json.gz", out);
  const groups = [...new Set(Object.values(out).map((o) => o.g).filter(Boolean))], first = {};
  for (const c of chunks(groups, 100)) for (const g of (await search("release-group", `rgid:(${c.join(" OR ")})`))["release-groups"]) first[g.id] = g["first-release-date"];
  save("mb-groups.json.gz", first);
} else {
  // 2026: every album and EP of our artists that MusicBrainz has.
  const of = new Map(Object.entries(mb).flatMap(([s, o]) => o.m.map((m) => [m, s]))), y26 = [];
  for (const [i, c] of chunks([...of.keys()], 60).entries()) {
    for (let at = 0; ; at += 100) {
      const d = await search("release-group", `firstreleasedate:[2026-01-01 TO 2026-12-31] AND primarytype:(album OR ep) AND arid:(${c.join(" OR ")})`, at);
      for (const g of d["release-groups"]) y26.push({ t: g.title, d: g["first-release-date"], p: g["primary-type"], s: g["secondary-types"], a: (g["artist-credit"] ?? []).map((x) => [of.get(x.artist.id) ?? "", x.name, x.joinphrase ?? ""]) });
      if (at + 100 >= d.count) break;
    }
    if (i % 50 === 0) console.log("2026", i, y26.length, stats());
  }
  save("mb-2026.json.gz", y26);
  // The rest by title: albums whose address MusicBrainz doesn't have.
  const have = JSON.parse(load("mb-albums.json.gz")), want = new Map();
  for (const [id, o] of albums) if (!have[id]) { const a = byShort.get(o.a[0]); if (a && mb[a.id]) { if (!want.has(a)) want.set(a, new Map()); want.get(a).set(short(o.t), o.t); } }
  const jobs = []; let cur = [], n = 0;
  for (const [a, ts] of want) for (const c of chunks([...ts], 12)) { if (n && n + c.length > 12) jobs.push(cur), (cur = []), (n = 0); cur.push([a, c]); n += c.length; }
  if (cur.length) jobs.push(cur);
  const q = (s) => `"${s.replace(/\s*[([].*$/, "").replace(/["\\]/g, " ").trim() || s.replace(/["\\]/g, " ")}"`, by = {};
  for (const [i, job] of jobs.entries()) {
    for (let at = 0; at < 300; at += 100) {
      const d = await search("release", `status:official AND primarytype:(album OR ep) AND (${job.map(([a, ts]) => `(arid:(${mb[a.id].m.join(" OR ")}) AND release:(${ts.map(([, t]) => q(t)).join(" OR ")}))`).join(" OR ")})`, at);
      for (const r of d.releases) for (const [a, ts] of job) if ((r["artist-credit"] ?? []).some((x) => mb[a.id].m.includes(x.artist.id))) for (const [tk] of ts) if (short(r.title) === tk) (by[`${a.id.slice(0, 8)}|${tk}`] ??= []).push([r["track-count"], r.date ?? "", r["release-group"]?.["primary-type"], r.title]);
      if (at + 100 >= d.count) break;
    }
    if (i % 200 === 0) console.log("titles", i, "of", jobs.length, Object.keys(by).length, stats());
    if (i % 800 === 799) save("mb-albums-by-title.json.gz", by);
  }
  save("mb-albums-by-title.json.gz", by);
}
console.log("done", stats());
