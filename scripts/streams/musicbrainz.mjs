// Who the artists on kworb.net are, by their Spotify address. The songs and albums come from MusicBrainz's whole database (dump.mjs).
//   node scripts/streams/musicbrainz.mjs <step>
//     artists   man, woman or group, and from which country, on MusicBrainz   → mb-artists
//     wikidata  the same on Wikidata, for the gaps                            → wd-artists
import { artists, chunks, get, MB, save, search, stats } from "./common.mjs";

const step = process.argv[2];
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
};

if (!STEPS[step]) throw new Error(`one of: ${Object.keys(STEPS).join(", ")}`);
await STEPS[step]();
