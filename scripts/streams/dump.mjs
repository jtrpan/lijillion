// What the music lists need to know from MusicBrainz's database: when songs came out, how many tracks an album has, what's new this year, who started when.
//   sh scripts/streams/dump.sh <folder> && node scripts/streams/dump.mjs <folder>
// It reads kworb's songs and mb-artists/wd-artists (musicbrainz.mjs), and writes
//   dates           "artist|title" → the first day it was out, for every song with 10 million streams
//   leads           who made the songs that kworb only has under a guest: "Gas Pedal" is Sage the Gemini's
//   mb-early/-late  who had something out before 2021, and who only since
//   mb-2026         the albums and EPs of 2026; o: it was out before, and is only new on MusicBrainz
//   mb-long/-short  the albums with an edition of more than 20 tracks, or of fewer than 6
import { closeSync, openSync, readFileSync, readSync } from "node:fs";
import path from "node:path";
import { artists, load, save, slices } from "./common.mjs";
import { album, named, titleKey, tracksOf } from "./titles.mjs";

const DUMP = process.argv[2], started = Date.now(), log = (...x) => console.log(`${Math.round((Date.now() - started) / 1000)}s`, ...x);
const text = (s) => (s === "\\N" ? "" : s.includes("\\") ? s.replace(/\\(.)/g, (_, c) => ({ t: "\t", n: "\n", r: "\r" })[c] ?? c) : s);
/** Every row of a table. The files are bigger than a string can be, so they come in pieces. */
function each(table, row) {
  const f = openSync(path.join(DUMP, table), "r"), buf = Buffer.alloc(1 << 25);
  let kept = 0, n = 0;
  for (;;) {
    const got = readSync(f, buf, kept, buf.length - kept, null), end = kept + got, cut = got ? buf.lastIndexOf(10, end - 1) : end;
    if (!end) break;
    if (cut < 0) throw new Error(`${table}: a line of ${end} bytes`);
    for (const l of buf.toString("utf8", 0, cut).split("\n")) if (l) n++, row(l.split("\t"));
    kept = Math.max(0, end - cut - 1);
    buf.copy(buf, 0, cut + 1, end);
    if (!got) break;
  }
  closeSync(f);
  log(table, n);
}
/** A number for each id, in one block of memory. It grows with the highest id. */
const numbers = (Type = Int32Array) => {
  let a = new Type(1 << 20);
  return { get: (i) => a[i] ?? 0, set(i, x) { if (i >= a.length) { const b = new Type(Math.max(i + 1, a.length * 2)); b.set(a); a = b; } a[i] = x; } };
};
/** 2010-05-?? sorts after 2010-05-31: a day nobody knows is no reason to be first. */
const day = (y, m, d) => (y === "\\N" ? 0 : +y * 10000 + (m === "\\N" ? 99 : +m) * 100 + (d === "\\N" ? 99 : +d));
const written = (n) => { const y = Math.trunc(n / 10000), m = Math.trunc(n / 100) % 100, d = n % 100, two = (x) => String(x).padStart(2, "0"); return m === 99 ? `${y}` : d === 99 ? `${y}-${two(m)}` : `${y}-${two(m)}-${two(d)}`; };
const YEAR = 2026, VARIOUS = 1; // the year that the prompt asks for (album-2026)

// ── Our artists ──────────────────────────────────────────────────────────────
const mb = JSON.parse(load("mb-artists.json.gz")), { wd } = JSON.parse(load("wd-artists.json.gz")), all = artists();
const byGid = new Map(); // MusicBrainz's id → their short Spotify ids
for (const a of all) for (const m of mb[a.id]?.m ?? []) byGid.set(m, [...(byGid.get(m) ?? []), a.id.slice(0, 8)]);
const lost = new Map(all.filter((a) => !mb[a.id]).map((a) => [a.name.toLowerCase(), a.id.slice(0, 8)])), sameName = new Map();
const who = new Map(), gid = new Map(); // row in the database → those Spotify ids
each("artist", ([id, g, name]) => {
  if (byGid.has(g)) who.set(+id, byGid.get(g)), gid.set(+id, g);
  else if (lost.has(text(name).toLowerCase())) sameName.set(text(name).toLowerCase(), [...(sameName.get(text(name).toLowerCase()) ?? []), +id]);
});
for (const [name, ids] of sameName) if (ids.length === 1) who.set(ids[0], [lost.get(name)]); // no Spotify address there, and nobody else has the name
log(who.size, "of", all.length, "artists,", [...sameName.values()].filter((x) => x.length === 1).length, "of them by name only");

// Soundtracks count whoever made them, because nobody knows who made them.
const kinds = new Map(), kindsOf = new Map(), scores = new Set();
each("release_group_secondary_type", ([id, name]) => kinds.set(id, text(name)));
each("release_group_secondary_type_join", ([g, kind]) => { const l = kindsOf.get(+g), k = kinds.get(kind); if (l) l.push(k); else kindsOf.set(+g, [k]); });
each("release_group", ([id, , c, type]) => { if ((type === "1" || type === "3") && kindsOf.get(+id)?.includes("Soundtrack")) scores.add(+c); });

const credits = new Map(), ours = new Set(); // artist credit → [artist, the name on the record, what joins it to the next]; the ones with one of our artists
{
  const mine = new Set(scores);
  each("artist_credit_name", ([c, , a]) => { if (who.has(+a) || +a === VARIOUS) mine.add(+c), ours.add(+c); });
  each("artist_credit_name", ([c, at, a, name, join]) => { if (mine.has(+c)) { const l = credits.get(+c); if (l) l[+at] = [+a, text(name), text(join)]; else { const l = []; l[+at] = [+a, text(name), text(join)]; credits.set(+c, l); } } });
}
const by = (c) => credits.get(c).filter(Boolean).map(([a, name, join]) => [who.get(a)?.[0] ?? "", name, join]);

// ── Albums ───────────────────────────────────────────────────────────────────
const groups = new Map();
each("release_group", ([id, name, c, type]) => { const s = kindsOf.get(+id); if (ours.has(+c) || (scores.has(+c) && s?.includes("Soundtrack"))) groups.set(+id, { t: text(name), c: +c, type: +type || 0, first: 0, ...(s && { s }) }); });
const groupOf = numbers(), official = numbers(Uint8Array), dated = numbers(), tracks = numbers(), titled = new Map();
each("release", ([id, name, , g, status]) => {
  groupOf.set(+id, +g);
  official.set(+id, status === "1" ? 1 : status === "\\N" ? 2 : 0); // 2: nobody said
  const x = groups.get(+g);
  if (x && (x.type === 1 || x.type === 3) && status === "1" && text(name) !== x.t) titled.set(+id, text(name));
});
const out = (r, y, m, d) => { const n = day(y, m, d); if (n && (!dated.get(+r) || n < dated.get(+r))) dated.set(+r, n); };
each("release_country", ([r, y, m, d]) => out(r, y, m, d));
each("release_unknown_country", ([r, y, m, d]) => out(r, y, m, d));
const videos = new Set(), files = new Set(), releaseOf = numbers(), digital = numbers(Uint8Array);
each("medium_format", ([id, name]) => { if (/DVD|Blu-ray|VHS|VCD|LaserDisc|VHD|Betamax|UMD/i.test(name) && !/audio/i.test(name)) videos.add(id); if (name === "Digital Media") files.add(id); }); // the concert film that comes with it isn't tracks
each("medium", ([id, r, format, n]) => { releaseOf.set(+id, +r); if (!videos.has(format)) tracks.set(+r, tracks.get(+r) + +n); if (files.has(format)) digital.set(+r, 1); });
const editions = new Map(); // group → its official editions
each("release", ([id, , , g]) => {
  const x = groups.get(+g), n = dated.get(+id);
  if (!x) return;
  if (n && official.get(+id) && (!x.first || n < x.first)) x.first = n;
  if (official.get(+id) === 1 && tracks.get(+id) && (x.type === 1 || x.type === 3)) { const l = editions.get(+g), e = [tracks.get(+id), titled.get(+id) ?? "", n ? String(Math.trunc(n / 10000)) : "", digital.get(+id)]; if (l) l.push(e); else editions.set(+g, [e]); }
});
const variousOnly = (x) => credits.get(x.c)[0]?.[0] === VARIOUS, soundtrack = (x) => x.s?.includes("Soundtrack");

{ // Those of 2026. "4 Your Eyez Only" came out again in 2026, as something of its own: it's from 2016. A band's second album called after the band is new, though.
  const older = new Map(), key = (x) => credits.get(x.c).filter(Boolean).map(([a]) => `${a}|${titleKey(album(x.t))}`), LP = (x) => x.type === 1 || x.type === 3;
  for (const x of groups.values()) if (LP(x) && x.first && x.first < YEAR * 10000) for (const k of key(x)) if (!older.has(k) || x.first < older.get(k)) older.set(k, x.first);
  const l = [...groups.values()].filter((x) => LP(x) && Math.trunc(x.first / 10000) === YEAR && (!variousOnly(x) || soundtrack(x))).map((x) => {
    const again = key(x).map((k) => older.get(k)).filter(Boolean).sort()[0];
    return { t: x.t, d: written(x.first), p: x.type === 3 ? "EP" : "Album", ...(x.s && { s: x.s }), a: by(x.c), ...(again && { o: written(again) }) };
  });
  save(`mb-${YEAR}.json.gz`, l);
  log(YEAR, l.length, "albums,", l.filter((x) => x.o).length, "of them out before");
}
for (const [name, fits] of [["long", (n) => n > 20 && n <= 400], ["short", (n) => n < 6]]) {
  const l = {};
  for (const [g, r] of editions) {
    const x = groups.get(g), fit = r.filter(([n]) => fits(n)), streamed = r.filter((e) => e[3] && !e[1]);
    if (!fit.length || (!ours.has(x.c) && r.length < 2) || ((variousOnly(x) || !ours.has(x.c)) && !(name === "long" && (soundtrack(x) || /\bnow that.?s what i call/i.test(x.t))))) continue;
    l[g] = { t: x.t, p: x.type === 3 ? "EP" : "Album", ...(x.s && { s: x.s }), a: by(x.c), r: fit.map((e) => e.slice(0, 3)), n: r.length, ...(streamed.length && { m: streamed.filter(([n]) => fits(n)).length / streamed.length }), d: x.first ? String(Math.trunc(x.first / 10000)) : undefined };
  }
  save(`mb-${name}.json.gz`, l);
  log(name, Object.keys(l).length, "albums");
}

const first = new Map(); // artist → the first thing they put out
{ // Who had something out before 2021? Wikidata has ROSÉ working since 2016, with BLACKPINK: whoever isn't a band counts from the first thing of their own.
  const early = {}, late = {};
  for (const x of groups.values()) if (x.first) for (const [a] of credits.get(x.c).filter(Boolean)) if (gid.has(a) && (!first.has(a) || x.first < first.get(a).first)) first.set(a, x);
  const own = new Map([...first].map(([a, x]) => [gid.get(a), [written(x.first), x.t]]));
  for (const [id, o] of Object.entries(mb)) {
    const year = [...(wd[id]?.w ?? []), ...(o.t === "Group" ? [o.b?.slice(0, 4), ...(wd[id]?.f ?? [])] : [])].filter((y) => y >= "1900" && y < "2021").sort()[0];
    for (const m of o.m) {
      const f = own.get(m), alone = o.t !== "Group" && year >= "2005" && f?.[0] >= "2021";
      if (f && (f[0] < "2021" || !year || alone)) (f[0] < "2021" ? early : late)[m] = f;
      else if (year) early[m] = [year];
    }
  }
  save("mb-early.json.gz", early);
  save("mb-late.json.gz", late);
  log(Object.keys(early).length, "before 2021,", Object.keys(late).length, "since");
}

// ── Songs ────────────────────────────────────────────────────────────────────
// "artist|title" for somebody's own song, "artist|title*" where they're the guest: Doechii was on somebody else's ANXIETY two years before her own.
const wanted = new Set(slices("songs").filter(([, , , n]) => +n >= 1e7).map(([a, , , , title]) => `${a}|${titleKey(named(title).name)}`)), artistsWanted = new Set([...wanted].map((x) => x.split("|")[0]));
const FEAT = /\b(feat|ft|featuring|with)\b/i, hits = [], hitOf = numbers(); // the recordings of those songs: [its keys, credit, the day of every record it's on]
const keysOf = (c, t) => {
  const l = credits.get(c).filter(Boolean), cut = l.findIndex(([, , join]) => FEAT.test(join)), ks = [...new Set([titleKey(named(t).name), titleKey(t)])];
  return l.flatMap(([a], i) => (who.get(a) ?? []).filter((x) => artistsWanted.has(x)).flatMap((x) => ks.map((k) => `${x}|${k}`).filter((k) => wanted.has(k)).map((k) => (cut >= 0 && i > cut ? `${k}*` : k))));
};
each("recording", ([id, name, c, comment, video]) => {
  if (video === "t" || !ours.has(+c) || /\blive\b/i.test(comment)) return;
  const keys = keysOf(+c, text(name));
  if (keys.length) hits.push([keys, +c, []]), hitOf.set(+id, hits.length);
});
log(hits.length, "recordings of", wanted.size, "songs");
each("track", ([r, m]) => {
  const h = hits[hitOf.get(+r) - 1];
  if (!h) return;
  const release = releaseOf.get(+m), n = official.get(release) && dated.get(release);
  if (n) h[2].push(n);
});
const dates = {}, records = new Map();
for (const [keys, , on] of hits) for (const k of keys) { const l = records.get(k); if (l) for (const n of on) l.push(n); else records.set(k, [...on]); }
const singles = {}, doubts = {}, began = new Map();
for (const [a, x] of first) for (const id of who.get(a) ?? []) if (!(began.get(id) < x.first)) began.set(id, x.first);
for (const x of groups.values()) if (x.type === 2 && x.first && ours.has(x.c)) for (const k of keysOf(x.c, x.t)) if (!singles[k] || x.first < singles[k]) singles[k] = x.first;
for (const [k, on] of records) if (on.length) {
  on.sort((a, b) => a - b);
  dates[k] = on[0];
  const change = (n) => { doubts[k] = `${written(on[0])} → ${written(n)}`; dates[k] = n; }, until = (n) => on.filter((x) => x < n).length;
  // Frank Ocean's "Pink Matter" isn't from 2000, eleven years before his first record: a day like that needs more than a few records behind it.
  const start = began.get(k.split("|")[0]), wrong = until(start);
  if (wrong && wrong < on.length && wrong <= on.length / 4) change(on[wrong]);
  // "Ordinary" is from February 2025, but one of its 40 records has the day of an older one: the day the single came out settles it.
  for (const [year, odds] of [[20100000, 20], [20250000, 5]]) { const early = until(year); if (dates[k] < year && singles[k] > year && on.length - early >= odds * early) change(singles[k]); }
}
save("dates.json.gz", Object.fromEntries(Object.entries(dates).map(([k, n]) => [k, written(n)])));
log(Object.keys(dates).length, "songs with a date;", Object.keys(doubts).length, "by their single:", Object.entries(doubts).slice(0, 40).map((x) => x.join(" ")).join(", "));

const orphans = new Set([...tracksOf().values()].flat().filter((t) => !t.lead.size).flatMap((t) => [...t.feat].map((a) => `${a}|${t.k}`))), votes = {};
for (const [keys, c] of hits) for (const k of new Set(keys.map((x) => x.replace("*", "")))) if (orphans.has(k)) {
  const credit = credits.get(c).filter(Boolean), cut = credit.findIndex(([, , join]) => FEAT.test(join)), l = cut < 0 ? credit : credit.slice(0, cut + 1);
  const v = (votes[k] ??= {}), x = `${l.map(([, name, join], j) => name + (j < l.length - 1 ? join : "")).join("")}\t${credit.length < 2 ? 1 : ""}`;
  v[x] = (v[x] ?? 0) + 1;
}
save("leads.json.gz", Object.fromEntries(Object.entries(votes).map(([k, v]) => { const [main, alone] = Object.entries(v).sort((a, b) => b[1] - a[1])[0][0].split("\t"); return [k, alone ? [main, 1] : [main]]; })));
log(Object.keys(votes).length, "of", orphans.size, "guest songs with whoever made them");
console.log("MusicBrainz as of", readFileSync(path.join(DUMP, "day"), "utf8").trim());
