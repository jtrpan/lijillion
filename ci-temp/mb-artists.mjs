// Who the artists are: gender, group or person, country, and whether they had music out before 2021.
import { artists, chunks, get, MB, save, search, stats } from "./mb.mjs";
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
// Wikidata, by the same Spotify address.
const wd = {}, q = (u) => u?.value?.replace("http://www.wikidata.org/entity/", "");
for (const [i, c] of chunks(all, 300).entries()) {
  const d = await get("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(`SELECT ?s ?i ?g ?t ?c ?o ?w ?f WHERE { VALUES ?s { ${c.map((a) => `"${a.id}"`).join(" ")} } ?i wdt:P1902 ?s.
    OPTIONAL { ?i wdt:P21 ?g } OPTIONAL { ?i wdt:P31 ?t } OPTIONAL { ?i wdt:P27 ?c } OPTIONAL { ?i wdt:P495 ?o } OPTIONAL { ?i wdt:P2031 ?w } OPTIONAL { ?i wdt:P571 ?f } }`), 2000);
  for (const b of d.results.bindings) {
    const o = (wd[b.s.value] ??= { i: q(b.i), g: [], t: [], c: [], o: [], w: [], f: [] });
    for (const [k, v] of [["g", q(b.g)], ["t", q(b.t)], ["c", q(b.c)], ["o", q(b.o)], ["w", b.w?.value?.slice(0, 4)], ["f", b.f?.value?.slice(0, 4)]]) if (v && !o[k].includes(v)) o[k].push(v);
  }
  if (i % 20 === 0) console.log("wikidata", i, Object.keys(wd).length, stats());
}
const names = {}, qs = [...new Set(Object.values(wd).flatMap((o) => [...o.c, ...o.o, ...o.g, ...o.t]))];
for (const c of chunks(qs, 300)) {
  const d = await get("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(`SELECT ?i ?l ?iso WHERE { VALUES ?i { ${c.map((x) => "wd:" + x).join(" ")} } ?i rdfs:label ?l. FILTER(LANG(?l) IN ("en","mul")) OPTIONAL { ?i wdt:P297 ?iso } }`), 2000);
  for (const b of d.results.bindings) names[q(b.i)] = [b.l.value, b.iso?.value];
}
save("wd-artists.json.gz", { wd, names });
console.log("on Wikidata:", Object.keys(wd).length, "either:", new Set([...Object.keys(wd), ...Object.keys(out)]).size, stats());
// Had music out before 2021? Asked 60 artists at a time; whoever turns up is out, and the rest are asked again until nobody does.
const early = {}; // mbid → [date, title]
let round = 0;
for (const c of chunks([...byMb.keys()], 60)) {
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
