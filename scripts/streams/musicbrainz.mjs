// MusicBrainz (and Wikidata) on what kworb found: who the artists are, when they started, when songs came out, how many tracks an album has.
//   node scripts/streams/musicbrainz.mjs <step>     in this order; the last four need kworb's slices as well
//     artists   man, woman or group, and from which country           → mb-artists
//     wikidata  the same, for the gaps                                → wd-artists
//     debuts    the first thing they put out, before 2021 or since    → mb-early, mb-late
//     old       which songs were out before 2010                      → dates-old
//     new       which songs are from 2025 and 2026                    → dates-new, dates-new-but-older
//     albums    track counts, by the album's address on Spotify       → mb-albums
//     titles    this year's albums, and track counts by title for the albums MusicBrainz has no address of   → mb-2026, mb-albums-by-title
import { existsSync, readdirSync } from "node:fs";
import { artists, chunks, DATA, get, load, MB, save, search, stats } from "./common.mjs";
import { album, named, titleKey } from "./titles.mjs";

const step = process.argv[2], known = () => JSON.parse(load("mb-artists.json.gz"));
const slices = (what) => readdirSync(DATA).filter((f) => new RegExp(`^${what}-\\d+\\.tsv\\.gz$`).test(f)).flatMap((f) => load(f).split("\n").filter(Boolean).map((l) => l.split("\t")));
const STEPS = {
  async artists() {
    const all = artists(), out = {}; // spotify id → { m: mbid, n, t: type, g: gender, c: country, area, x: disambiguation, al: aliases, b: begin }
    const SP = "https://open.spotify.com/artist/";
    for (const [i, c] of chunks(all, 100).entries()) {
      const d = await get(`${MB}url?fmt=json&inc=artist-rels&${c.map((a) => `resource=${encodeURIComponent(SP + a.id)}`).join("&")}`);
      for (const u of d?.urls ?? (d?.resource ? [d] : [])) {
        const who = u.relations?.filter((r) => r.artist).map((r) => r.artist) ?? [];
        if (who.length) out[u.resource.slice(SP.length)] = { m: who.map((w) => w.id), n: who[0].name, t: who[0].type, c: who[0].country };
      }
      if (i % 25 === 0) console.log("urls", i, Object.keys(out).length, stats());
    }
    console.log("on MusicBrainz:", Object.keys(out).length, "of", all.length);
    const byMb = new Map();
    for (const [s, o] of Object.entries(out)) for (const m of o.m) byMb.set(m, [...(byMb.get(m) ?? []), s]);
    for (const [i, c] of chunks([...byMb.keys()], 100).entries()) {
      const d = await search("artist", `arid:(${c.join(" OR ")})`);
      for (const a of d.artists) for (const s of byMb.get(a.id) ?? []) {
        const o = out[s];
        if (o.m[0] !== a.id) continue;
        Object.assign(o, { n: a.name, t: a.type, g: a.gender, c: a.country ?? o.c, area: a.area && [a.area.name, a.area.type], from: a["begin-area"]?.name, x: a.disambiguation, b: a["life-span"]?.begin,
          al: (a.aliases ?? []).filter((x) => !x["end-date"] || x.type !== "Legal name").map((x) => [x.name, x.type ?? "", x.locale ?? ""]) });
      }
      if (i % 25 === 0) console.log("artists", i, stats());
    }
    save("mb-artists.json.gz", out);
    console.log("done", stats());
  },
  /** Wikidata, by the same Spotify address: it fills MusicBrainz's gaps, and knows who has died or split up. */
  async wikidata() {
    const wd = {}, q = (u) => u?.value?.replace("http://www.wikidata.org/entity/", ""), ask = (query) => get(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query.replace(/\s+/g, " "))}`, 2000);
    for (const [i, c] of chunks(artists(), 120).entries()) {
      const d = await ask(`SELECT ?s ?i ?g ?t ?c ?o ?w ?f ?d ?x ?b WHERE { VALUES ?s { ${c.map((a) => `"${a.id}"`).join(" ")} } ?i wdt:P1902 ?s. OPTIONAL { ?i wdt:P21 ?g } OPTIONAL { ?i wdt:P31 ?t } OPTIONAL { ?i wdt:P27 ?c }
        OPTIONAL { ?i wdt:P495 ?o } OPTIONAL { ?i wdt:P2031 ?w } OPTIONAL { ?i wdt:P571 ?f } OPTIONAL { ?i wdt:P570 ?d } OPTIONAL { ?i wdt:P576 ?x } OPTIONAL { ?i wdt:P19/wdt:P17 ?b } }`);
      for (const b of d.results.bindings) {
        const o = (wd[b.s.value] ??= { i: q(b.i), g: [], t: [], c: [], o: [], w: [], f: [], e: [], b: [] }), year = (x) => x?.value?.slice(0, 4);
        for (const [k, v] of [["g", q(b.g)], ["t", q(b.t)], ["c", q(b.c)], ["o", q(b.o)], ["w", year(b.w)], ["f", year(b.f)], ["e", year(b.d)], ["e", year(b.x)], ["b", q(b.b)]]) if (v && !o[k].includes(v)) o[k].push(v);
      }
      if (i % 25 === 0) console.log("wikidata", i, Object.keys(wd).length, stats());
    }
    const names = {}, qs = [...new Set(Object.values(wd).flatMap((o) => [...o.c, ...o.o, ...o.b, ...o.g, ...o.t]))].filter((x) => /^Q\d+$/.test(x));
    for (const c of chunks(qs, 200)) for (const b of (await ask(`SELECT ?i ?l ?iso WHERE { VALUES ?i { ${c.map((x) => `wd:${x}`).join(" ")} } ?i rdfs:label ?l. FILTER(LANG(?l) IN ("en","mul")) OPTIONAL { ?i wdt:P297 ?iso } }`)).results.bindings) names[q(b.i)] = [b.l.value, b.iso?.value];
    save("wd-artists.json.gz", { wd, names });
    console.log("on Wikidata:", Object.keys(wd).length, stats());
  },
  async debuts() {
    const mb = known();
    // Had music out before 2021? Asked 60 artists at a time; whoever turns up is out, and the rest are asked again until nobody does.
    const have = existsSync(new URL("mb-early.json.gz", DATA)), early = have ? JSON.parse(load("mb-early.json.gz")) : {}; // mbid → [date, title]
    let round = 0;
    if (!have) for (const c of chunks([...new Set(Object.values(mb).flatMap((o) => o.m))], 60)) {
      let left = new Set(c);
      while (left.size) {
        const d = await search("release-group", `firstreleasedate:[* TO 2020-12-31] AND arid:(${[...left].join(" OR ")})`);
        let found = 0;
        for (const g of d["release-groups"]) for (const a of g["artist-credit"] ?? []) {
          const m = a.artist.id, when = g["first-release-date"];
          if (!when || !c.includes(m)) continue;
          if (!early[m] || when < early[m][0]) early[m] = [when, g.title];
          if (left.delete(m)) found++;
        }
        if (!found) break;
      }
      if (++round % 25 === 0) console.log("before 2021", round, Object.keys(early).length, stats());
    }
    save("mb-early.json.gz", early);
    console.log("had music out before 2021:", Object.keys(early).length, stats());

    const late = {};
    const want = [...new Set(Object.values(mb).flatMap((o) => o.m))].filter((m) => !early[m]);
    console.log(want.length, "without anything before 2021");
    for (const [i, c] of chunks(want, 60).entries()) for (let left = c; left.length; ) {
      const d = await search("release-group", `firstreleasedate:[2021-01-01 TO 2027-12-31] AND arid:(${left.join(" OR ")})`);
      for (const g of d["release-groups"]) for (const a of g["artist-credit"] ?? []) { const m = a.artist.id, when = g["first-release-date"]; if (c.includes(m) && when && (!late[m] || when < late[m][0])) late[m] = [when, g.title]; }
      const next = left.filter((m) => !late[m]);
      if (next.length === left.length) break;
      left = next;
      if (i % 20 === 0) console.log(i, Object.keys(late).length, stats());
    }
    save("mb-late.json.gz", late);
    console.log("first heard of since 2021:", Object.keys(late).length, stats());
  },
  old: () => songs("old"),
  new: () => songs("new"),
  albums: () => albums("albums"),
  titles: () => albums("titles"),
};

/** When the songs with 10 million streams or more came out. */
async function songs(span) {
  const who = artists(), byShort = new Map(who.map((a) => [a.id.slice(0, 8), a])), mb = known();
  const mine = new Map(); // artist short id → Map(title key → raw title)
  const seen = new Set();
  for (const [a, track, flag, n, title] of slices("songs")) {
    if (+n < 1e7 || flag === "*" || seen.has(track)) continue;
    seen.add(track);
    const s = named(title), t = s.name;
    if (!mine.has(a)) mine.set(a, new Map());
    mine.get(a).set(titleKey(t), t);
  }
  console.log(mine.size, "artists,", [...mine.values()].reduce((n, m) => n + m.size, 0), "titles");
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
          const date = r["first-release-date"], k = titleKey(named(r.title).name), raw = titleKey(r.title);
          if (!date || r.video) continue;
          for (const [a, ts] of left) for (const [tk] of ts) if (tk === k || tk === raw) {
            const names = (r["artist-credit"] ?? []).flatMap((x) => [x.artist.id, titleKey(x.name), titleKey(x.artist.name)]);
            if (!(mb[a.id]?.m ?? [titleKey(a.name)]).some((m) => names.includes(m))) continue;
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
  const all = [...mine].map(([a, t]) => [byShort.get(a), t]).filter(([a]) => a), unmapped = all.filter(([a]) => !mb[a.id]);
  if (span === "old") {
    const early = await active(all.map(([a]) => a), "[* TO 2009-12-31]");
    console.log("out before 2010:", early.size, "and not on MusicBrainz:", unmapped.length, stats());
    await dates(all.filter(([a]) => early.has(a) || !mb[a.id]), "[* TO 2009-12-31]", "old");
  } else {
    const late = await active(all.map(([a]) => a), "[2025-01-01 TO 2026-12-31]");
    console.log("out since 2025:", late.size, stats());
    const fresh = await dates(all.filter(([a]) => late.has(a) || !mb[a.id]), "[2025-01-01 TO 2026-12-31]", "new");
    const again = new Map();
    for (const id of Object.keys(fresh)) { const [s, tk] = id.split("|"), a = byShort.get(s); if (!again.has(a)) again.set(a, new Map()); again.get(a).set(tk, mine.get(s).get(tk)); }
    await dates([...again], "[* TO 2024-12-31]", "new-but-older");
  }
  console.log("done", stats());
}

/** Track counts, kinds and dates of the albums. */
async function albums(what) {
  const short = (t) => titleKey(album(t));
  const mb = known(), byShort = new Map(artists().map((a) => [a.id.slice(0, 8), a])), all = new Map();
  for (const [a, id, flag, n, title] of slices("albums")) {
    const o = all.get(id);
    if (o) { if (!o.a.includes(a)) o.a.push(a); } else all.set(id, { a: [a], n: +n, t: title, f: flag });
  }
  console.log(all.size, "albums");
  const SP = "https://open.spotify.com/album/", rel = new Map(), out = {}; // album id → { d: date, k: tracks, p: type, s: secondary types, g: release group }
  if (what === "albums") {
    for (const [i, c] of chunks([...all.keys()], 100).entries()) {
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
    for (const [id, o] of all) if (!have[id]) { const a = byShort.get(o.a[0]); if (a && mb[a.id]) { if (!want.has(a)) want.set(a, new Map()); want.get(a).set(short(o.t), o.t); } }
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
}

if (!STEPS[step]) throw new Error(`one of: ${Object.keys(STEPS).join(", ")}`);
await STEPS[step]();
