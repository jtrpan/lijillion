// MusicBrainz (and Wikidata) on what kworb found: who the artists are, when they started, when songs came out, how many tracks an album has.
//   node scripts/streams/musicbrainz.mjs <step>     in this order; old and new need kworb's slices as well
//     artists   man, woman or group, and from which country           → mb-artists
//     wikidata  the same, for the gaps                                → wd-artists
//     debuts    the first thing they put out, before 2021 or since    → mb-early, mb-late
//     solos     who only started alone after 2020                     → the same two
//     leads     who made the songs that kworb only has under a guest  → leads
//     old       which songs were out before 2010                      → dates-old
//     new       which songs are from 2025 and 2026                    → dates-new, dates-new-but-older
//     albums    this year's                                           → mb-2026
//     reissues  which of those are older                              → mb-2026 again
//     tracks    those with a lot of tracks, or only a few             → mb-long, mb-short
import { existsSync, readdirSync } from "node:fs";
import { artists, chunks, DATA, get, load, MB, save, search, slices, stats } from "./common.mjs";
import { album, named, titleKey, tracksOf, yearsOf } from "./titles.mjs";

const step = process.argv[2], known = () => JSON.parse(load("mb-artists.json.gz"));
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
    // Who's in the groups: all women, all men, or both?
    const groups = artists().filter((a) => wd[a.id] && !wd[a.id].t.includes("Q5"));
    for (const c of chunks(groups, 100)) for (const b of (await ask(`SELECT DISTINCT ?s ?g WHERE { VALUES ?s { ${c.map((a) => `"${a.id}"`).join(" ")} } ?i wdt:P1902 ?s. { ?i wdt:P527 ?m } UNION { ?m wdt:P463 ?i } ?m wdt:P21 ?g }`)).results.bindings) (wd[b.s.value].m ??= []).push(q(b.g));
    const names = {}, qs = [...new Set(Object.values(wd).flatMap((o) => [...o.c, ...o.o, ...o.b, ...o.g, ...o.t]))].filter((x) => /^Q\d+$/.test(x));
    for (const c of chunks(qs, 200)) for (const b of (await ask(`SELECT ?i ?l ?iso WHERE { VALUES ?i { ${c.map((x) => `wd:${x}`).join(" ")} } ?i rdfs:label ?l. FILTER(LANG(?l) IN ("en","mul")) OPTIONAL { ?i wdt:P297 ?iso } }`)).results.bindings) names[q(b.i)] = [b.l.value, b.iso?.value];
    save("wd-artists.json.gz", { wd, names });
    console.log("on Wikidata:", Object.keys(wd).length, stats());
  },
  /** Who had something out before 2021, and who only since? Most of them turn up in a year or two, so those are asked about first. */
  async debuts() {
    const mb = known(), { wd } = JSON.parse(load("wd-artists.json.gz")), early = {}, late = {};
    for (const [id, o] of Object.entries(mb)) { // Wikidata knows when they started, or the band is older than that
      const year = [...(wd[id]?.w ?? []), ...(o.t === "Group" ? [o.b?.slice(0, 4), ...(wd[id]?.f ?? [])] : [])].filter((y) => y >= "1900" && y < "2021").sort()[0];
      if (year) for (const m of o.m) early[m] = [year];
    }
    console.log("known already:", Object.keys(early).length);
    const everybody = [...new Set(Object.values(mb).flatMap((o) => o.m))];
    for (const [span, into] of [["[2019-01-01 TO 2020-12-31]", early], ["[2015-01-01 TO 2018-12-31]", early], ["[2000-01-01 TO 2014-12-31]", early], ["[* TO 1999-12-31]", early], ["[2021-01-01 TO 2022-12-31]", late], ["[2023-01-01 TO 2027-12-31]", late]]) {
      await turnUp(everybody.filter((m) => !early[m] && !late[m]), "release-group", `firstreleasedate:${span}`, (g, m) => { const d = g["first-release-date"]; if (d && (!into[m]?.[1] || d < into[m][0])) into[m] = [d, g.title]; });
      console.log(span, Object.keys(early).length, "before 2021,", Object.keys(late).length, "since", stats());
      save("mb-early.json.gz", early);
      save("mb-late.json.gz", late);
    }
  },
  /** Wikidata has ROSÉ working since 2016, with BLACKPINK. Whoever started alone after 2020 counts from there: MusicBrainz has nothing of their own from before. */
  async solos() {
    const mb = known(), early = JSON.parse(load("mb-early.json.gz")), late = JSON.parse(load("mb-late.json.gz")), before = {}, since = {};
    const who = [...new Set(Object.values(mb).filter((o) => o.t !== "Group").flatMap((o) => o.m))].filter((m) => early[m] && !early[m][1] && early[m][0] >= "2005");
    const into = (l) => (g, m) => { const d = g["first-release-date"]; if (d && (!l[m] || d < l[m][0])) l[m] = [d, g.title]; };
    await turnUp(who, "release-group", "firstreleasedate:[2021-01-01 TO 2027-12-31]", into(since));
    await turnUp(who.filter((m) => since[m]), "release-group", "firstreleasedate:[* TO 2020-12-31]", into(before));
    for (const m of who) if (before[m]) early[m] = before[m]; else if (since[m]) delete early[m], (late[m] = since[m]);
    console.log(who.length, "asked,", Object.keys(since).filter((m) => !before[m]).length, "started alone after 2020", stats());
    save("mb-early.json.gz", early);
    save("mb-late.json.gz", late);
  },
  /** Songs that kworb only has on a guest's page, because whoever made them has fewer than 500,000 listeners: "Gas Pedal" is Sage the Gemini's. */
  async leads() {
    const mb = known(), id = new Map(artists().map((a) => [a.id.slice(0, 8), a.id])), q = (s) => `"${s.replace(/["\\]/g, " ").replace(/\s+/g, " ").trim()}"`, votes = {};
    const l = [...tracksOf().values()].flat().filter((t) => !t.lead.size && t.n >= 1e7).sort((a, b) => b.n - a.n).map((t) => ({ t, who: [...t.feat].map((a) => [a, mb[id.get(a)]?.m ?? []]).filter(([, m]) => m.length) })).filter((x) => x.who.length);
    console.log(l.length, "songs");
    for (const [i, c] of chunks(l, 25).entries()) {
      const d = await search("recording", c.map(({ t, who }) => `(arid:(${who.flatMap(([, m]) => m).join(" OR ")}) AND recording:${q(t.s.name)})`).join(" OR "));
      for (const r of d.recordings) {
        const credit = r["artist-credit"] ?? [], cut = credit.findIndex((x) => /\b(feat|ft|featuring|with)\b/i.test(x.joinphrase ?? "")), main = (cut < 0 ? credit : credit.slice(0, cut + 1)).map((x, j, all) => x.name + (j < all.length - 1 ? x.joinphrase ?? "" : "")).join("");
        for (const { t, who } of c) if (titleKey(named(r.title).name) === t.k) for (const [a, m] of who) if (credit.some((x) => m.includes(x.artist.id))) { const v = (votes[`${a}|${t.k}`] ??= {}), k = `${main}\t${credit.length < 2 ? 1 : ""}`; v[k] = (v[k] ?? 0) + 1; }
      }
      if (i % 40 === 0) console.log("leads", i, Object.keys(votes).length, stats());
    }
    save("leads.json.gz", Object.fromEntries(Object.entries(votes).map(([k, v]) => { const [main, alone] = Object.entries(v).sort((a, b) => b[1] - a[1])[0][0].split("\t"); return [k, alone ? [main, 1] : [main]]; })));
  },
  old: () => songs("old"),
  new: () => songs("new"),
  albums: () => albums("2026"),
  tracks: () => albums("tracks"),
  /** "4 Your Eyez Only" came out again in 2026, as something of its own on MusicBrainz. It's from 2016: o marks those. */
  async reissues() {
    const mb = known(), all = JSON.parse(load("mb-2026.json.gz")), id = new Map(artists().map((a) => [a.id.slice(0, 8), a.id])), q = (s) => `"${s.replace(/["\\]/g, " ").replace(/\s+/g, " ").trim()}"`;
    const l = all.map((g) => ({ g, m: g.a.flatMap(([a]) => mb[id.get(a)]?.m ?? []).slice(0, 2), name: album(g.t) })).filter((x) => x.m.length && titleKey(x.name));
    for (const c of chunks(l, 40)) for (let left = c; left.length; ) {
      const d = await search("release-group", `firstreleasedate:[* TO 2025-12-31] AND (${left.map((x) => `(arid:(${x.m.join(" OR ")}) AND releasegroup:${q(x.name)})`).join(" OR ")})`), was = left.length;
      for (const r of d["release-groups"]) for (const x of left) if (titleKey(album(r.title)) === titleKey(x.name) && (r["artist-credit"] ?? []).some((a) => x.m.includes(a.artist.id))) x.g.o = r["first-release-date"];
      left = left.filter((x) => !x.g.o);
      if (d.count <= 100 || left.length === was) break;
    }
    save("mb-2026.json.gz", all);
    console.log("out before:", all.filter((g) => g.o).length, "of", all.length, stats());
  },
};

/** Asks about 60 artists at a time; whoever turns up is done, and the rest are asked again, until nobody does. */
async function turnUp(who, what, query, found) {
  for (const c of chunks(who, 60)) for (let left = c; left.length; ) {
    const d = await search(what, `${query} AND arid:(${left.join(" OR ")})`), got = new Set();
    for (const x of d[`${what}s`]) for (const a of x["artist-credit"] ?? []) if (left.includes(a.artist.id)) got.add(a.artist.id), found(x, a.artist.id);
    left = d.count <= 100 || !got.size ? [] : left.filter((m) => !got.has(m));
  }
}

/** When the songs with 10 million streams or more came out: before 2010, or since 2025. Those that kworb files under another year aren't new. */
async function songs(which) {
  const who = artists(), byShort = new Map(who.map((a) => [a.id.slice(0, 8), a])), mb = known(), year = yearsOf(load("years.tsv.gz").split("\n").map((l) => l.split("\t")));
  const mine = new Map(), done = new Set(); // artist short id → Map(title key → [title, streams]); the ones that are certainly not new
  const rows = slices("songs").filter(([, , flag, n]) => +n >= 1e7 && flag !== "*").sort((x, y) => y[3] - x[3]);
  // What needs no asking: kworb files it under a year already, whoever made it was gone by then, or it's from before 2010.
  const { wd } = JSON.parse(load("wd-artists.json.gz")), over = (a) => [...(wd[byShort.get(a)?.id]?.e ?? [])].filter((y) => y >= "1900").sort()[0];
  const dated = which === "new" && existsSync(new URL("dates-old.json.gz", DATA)) ? JSON.parse(load("dates-old.json.gz")) : {};
  for (const [a, , , n, title] of rows) {
    const id = `${a}|${titleKey(named(title).name)}`, y = year(title, +n);
    if (which === "new" ? y < 2025 || over(a) < "2024" || dated[id] : y < 2010 || over(a) < "2010") done.add(id);
  }
  for (const [a, , , n, title] of rows) {
    const t = named(title).name, k = titleKey(t);
    if (!k || done.has(`${a}|${k}`) || !byShort.has(a)) continue;
    if (!mine.has(a)) mine.set(a, new Map());
    if (!mine.get(a).has(k)) mine.get(a).set(k, [t, +n]);
  }
  const count = (l) => l.reduce((n, [, m]) => n + m.size, 0), all = [...mine].map(([a, t]) => [byShort.get(a), t]);
  console.log(all.length, "artists,", count(all), "titles");
  const q = (s) => `"${s.replace(/["\\]/g, " ").replace(/\s+/g, " ").trim()}"`;
  const whose = (a) => { const m = mb[a.id]?.m; return m ? `arid:(${m.join(" OR ")})` : `artist:${q(a.name)}`; };
  /** Only the artists who put something out then. */
  const active = async (...spans) => {
    const yes = new Set();
    for (const span of spans) await turnUp([...new Set(all.flatMap(([a]) => mb[a.id]?.m ?? []))].filter((m) => !yes.has(m)), "release-group", `firstreleasedate:${span}`, (_, m) => yes.add(m));
    const l = all.filter(([a]) => (mb[a.id]?.m ?? []).some((m) => yes.has(m)));
    console.log(spans.at(-1), l.length, "artists with", count(l), "titles", stats());
    return l;
  };
  /** The first date in this span for each title of each artist: { "short|titlekey": date }. The most streamed go first, so a job that runs out of time has the best ones. */
  const dates = async (want, span, what) => {
    const out = {}, jobs = [], titles = want.flatMap(([a, ts]) => chunks([...ts].map(([k, [t, n]]) => [k, t, n]), 12).map((c) => [a, c])).sort((x, y) => y[1][0][2] - x[1][0][2]), LOAD = 80;
    for (const x of titles) { const j = jobs.at(-1); if (!j || j.size + x[1].length > LOAD) jobs.push({ size: x[1].length, l: [x] }); else j.l.push(x), (j.size += x[1].length); }
    for (const [i, { l }] of jobs.entries()) {
      for (let left = l, round = 0; left.length && round < 8; round++) {
        const d = await search("recording", `firstreleasedate:${span} AND NOT comment:live AND video:false AND (${left.map(([a, ts]) => `(${whose(a)} AND recording:(${ts.map(([, t]) => q(t)).join(" OR ")}))`).join(" OR ")})`);
        let found = 0;
        for (const r of d.recordings ?? []) {
          const date = r["first-release-date"], ks = [titleKey(named(r.title).name), titleKey(r.title)];
          if (!date) continue;
          const by = (r["artist-credit"] ?? []).flatMap((x) => [x.artist.id, titleKey(x.name), titleKey(x.artist.name)]);
          for (const [a, ts] of left) for (const [k] of ts) if (ks.includes(k) && (mb[a.id]?.m ?? [titleKey(a.name)]).some((m) => by.includes(m))) {
            const id = `${a.id.slice(0, 8)}|${k}`;
            if (!out[id]) found++;
            if (!out[id] || date < out[id]) out[id] = date;
          }
        }
        if (!found || d.count <= 100) break;
        left = left.map(([a, ts]) => [a, ts.filter(([k]) => !out[`${a.id.slice(0, 8)}|${k}`])]).filter(([, ts]) => ts.length);
      }
      if (i % 50 === 0) console.log(what, i, "of", jobs.length, Object.keys(out).length, "dated", stats());
      if (i % 100 === 99) save(`dates-${what}.json.gz`, out);
    }
    save(`dates-${what}.json.gz`, out);
    return out;
  };
  if (which === "old") {
    const early = JSON.parse(load("mb-early.json.gz")), l = all.filter(([a]) => (mb[a.id]?.m ?? []).some((m) => early[m]?.[0] < "2010"));
    console.log("who started before 2010:", l.length, "artists with", count(l), "titles");
    return dates(l, "[* TO 2009-12-31]", "old");
  }
  const fresh = await dates(await active("[2025-01-01 TO 2027-12-31]"), "[2025-01-01 TO 2027-12-31]", "new"), again = new Map();
  for (const id of Object.keys(fresh)) { const [a, k] = id.split("|"); if (!again.has(a)) again.set(a, new Map()); again.get(a).set(k, mine.get(a).get(k)); }
  await dates([...again].map(([a, t]) => [byShort.get(a), t]), "[* TO 2024-12-31]", "new-but-older"); // an old song on a new record
}

/** Their albums and EPs with more than 20 tracks, with fewer than 6, and from 2026. */
async function albums(step) {
  // The track counts of artists with a million listeners. Anybody else's album gets looked up while the player waits (src/lib/musicbrainz.ts).
  const mb = known(), of = new Map(Object.entries(mb).flatMap(([id, o]) => o.m.map((m) => [m, id.slice(0, 8)]))), big = new Set(artists().filter((a) => a.now >= 1e6).map((a) => a.id.slice(0, 8)));
  let everybody = [...of.keys()];
  const by = (x) => (x["artist-credit"] ?? []).map((a) => [of.get(a.artist.id) ?? "", a.name, a.joinphrase ?? ""]);
  /** Every answer to a question about many artists. MusicBrainz shows the first 500 of one answer, so a longer one is asked again about half of them, and composers with thousands of records stop there. */
  const all = async (what, query, each) => {
    const ask = async (c) => {
      const about = `${query} AND arid:(${c.join(" OR ")})`, d = await search(what, about);
      if (d.count > 500 && c.length > 1) return void (await ask(c.slice(0, c.length >> 1)), await ask(c.slice(c.length >> 1)));
      d[`${what}s`].forEach(each);
      for (let at = 100; at < Math.min(d.count, 500); at += 100) (await search(what, about, at))[`${what}s`].forEach(each);
    };
    for (const [i, c] of chunks(everybody, 60).entries()) {
      await ask(c);
      if (i % 20 === 0) console.log(query.slice(0, 40), i, stats());
    }
  };
  /** Soundtracks ("Grand Theft Auto VI: The Album") and Now That's What I Call Music are by "Various Artists", who aren't anybody on Spotify. */
  const various = async (what, query, each) => {
    for (let at = 0, count = 1; at < Math.min(count, what === "release" ? 500 : 3000); at += 100) {
      const d = await search(what, `${query} AND arid:89ad4ac3-39f7-470e-963a-56509c546377`, at);
      count = d.count;
      d[`${what}s`].forEach(each);
    }
    console.log("various artists:", query.slice(0, 60), stats());
  };
  const y26 = [], thisYear = (g) => y26.push({ t: g.title, d: g["first-release-date"], p: g["primary-type"], s: g["secondary-types"], a: by(g) });
  if (step === "2026") {
    await all("release-group", "firstreleasedate:[2026-01-01 TO 2026-12-31] AND primarytype:(album OR ep)", thisYear);
    await various("release-group", "firstreleasedate:[2026-01-01 TO 2026-12-31] AND primarytype:(album OR ep) AND secondarytype:soundtrack", thisYear);
    save("mb-2026.json.gz", y26);
    return console.log("2026:", y26.length, stats());
  }
  everybody = everybody.filter((m) => big.has(of.get(m)));
  for (const [name, tracks] of [["long", "[21 TO 400]"], ["short", "[1 TO 5]"]]) {
    const groups = {}; // release group → { t: title, p: type, a: artists, r: its editions of that length: [tracks, title, date], n: how many editions it has in all, d: first date }
    const add = (r) => {
      const g = r["release-group"], o = (groups[g.id] ??= { t: g.title, p: g["primary-type"], s: g["secondary-types"], a: by(r), r: [] });
      o.r.push([r["track-count"], r.title === g.title ? "" : r.title, r.date?.slice(0, 4) ?? ""]);
    };
    await all("release", `tracks:${tracks} AND status:official AND primarytype:(album OR ep)`, add);
    if (name === "long") for (const which of ['release:"now thats what i call"', 'release:"now that\'s what i call"', "secondarytype:soundtrack"]) await various("release", `${which} AND tracks:${tracks} AND status:official AND primarytype:album`, add);
    save(`mb-${name}.json.gz`, groups);
    console.log(name, Object.keys(groups).length, stats());
    for (const c of chunks(Object.keys(groups), 100)) for (const g of (await search("release-group", `rgid:(${c.join(" OR ")})`))["release-groups"]) Object.assign(groups[g.id] ?? {}, { n: g.count, d: g["first-release-date"]?.slice(0, 4) });
    save(`mb-${name}.json.gz`, groups);
    console.log(name, "with their editions", stats());
  }
}

if (!STEPS[step]) throw new Error(`one of: ${Object.keys(STEPS).join(", ")}`);
await STEPS[step]();
