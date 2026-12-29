#!/usr/bin/env node
// Turns what collect.mjs brought home into the answer lists of the music prompts (src/data/lists/).
//   node scripts/streams/build.mjs <data folder> [NAME ...]     only these lists; none = all of them
// The lists are rows instead of tiers (src/lib/lists.ts): the game shows the number next to the answer.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { song } from "../sources/music.mjs";

const [dir, ...only] = process.argv.slice(2);
if (!dir) throw new Error("which folder has the data?");
export const DATA = pathToFileURL(resolve(dir) + "/");
const OUT = new URL("../../src/data/lists/", import.meta.url);
export const key = (s) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/&/g, "and").replace(/[^\p{L}\p{N}]/gu, "").replace(/^the(?=.{3})/, "");
export const raw = (f) => readFileSync(new URL(f, DATA));
export const json = (f) => JSON.parse(raw(f));
const packed = (f) => gunzipSync(raw(f)).toString();
/** Facts a job may not have brought home yet: none, then. */
const facts = (f) => (existsSync(new URL(f, DATA)) ? JSON.parse(packed(f)) : {});
const rows = (what) => readdirSync(DATA).filter((f) => f.startsWith(what + "-") && f.endsWith(".tsv.gz")).flatMap((f) => packed(f).split("\n").filter(Boolean).map((l) => l.split("\t")));
const today = new Date().toISOString().slice(0, 10);

/** Other names, if nobody else goes by them: a name of its own always wins, and one that two of them share is nobody's. */
export function fair(names, others) {
  const own = new Set(names.map(key)), whose = new Map();
  for (const [other, name] of others) { const k = key(other); if (k.length > 1 && !own.has(k)) whose.set(k, whose.has(k) && whose.get(k)[1] !== name ? [other, null] : [whose.get(k)?.[0] ?? other, name]); }
  return Object.fromEntries([...whose.values()].filter(([, n]) => n));
}

// ── what kworb says ──────────────────────────────────────────────────────────
const once = (make) => { let x; return () => (x ??= make()); };
/** Every artist with 500,000+ monthly listeners, the most listened to first. */
const artists = once(() => raw("artists.tsv").toString().trim().split("\n").map((l, i) => { const [id, name, now] = l.split("\t"); return { id, short: id.slice(0, 8), name, listeners: +now, place: i }; }));
const byShort = once(() => new Map(artists().map((a) => [a.short, a])));
const nameOf = (l) => (l.length < 2 ? l[0] : l.length > 3 ? `${l.slice(0, 3).join(", ")} & others` : `${l.slice(0, -1).join(", ")} & ${l.at(-1)}`);
const M = (n) => String(n >= 1e8 ? Math.round(n / 1e6) : Number((n / 1e6).toFixed(1)));
const titleKey = (s) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/&/g, "and").replace(/[^\p{L}\p{N}]/gu, "");

/** Every song with 9 million streams or more: versions of a song fold into the most played one. */
const songs = once(() => {
  const tracks = new Map();
  for (const [a, track, flag, n, title] of rows("songs")) {
    const t = tracks.get(track) ?? { title, n: +n, lead: new Set(), feat: new Set() };
    (flag === "*" ? t.feat : t.lead).add(a);
    tracks.set(track, t);
  }
  const found = new Map(); // title key → the songs called that
  for (const t of [...tracks.values()].sort((a, b) => b.n - a.n)) {
    const s = song(t.title), k = titleKey(s.name);
    if (!k) continue;
    const lead = [...(t.lead.size ? t.lead : t.feat)], same = (found.get(k) ?? []).find((x) => lead.some((a) => x.lead.includes(a)));
    const guests = [...t.title.matchAll(/[([](?:feat|ft|featuring|with)\.? ([^)\]]+)[)\]]/gi)].map((m) => m[1]);
    if (same) { same.lead.push(...lead.filter((a) => !same.lead.includes(a))); for (const g of t.feat) same.feat.add(g); same.guests.push(...guests); continue; }
    if (!found.has(k)) found.set(k, []);
    found.get(k).push({ title: s.name, others: s.aliases, k, n: t.n, lead, own: t.lead.size > 0, feat: new Set(t.lead.size ? t.feat : []), guests });
  }
  return [...found.values()].flat().sort((a, b) => b.n - a.n).map((x) => ({ ...x, by: nameOf(x.lead.map((a) => byShort().get(a)).sort((a, b) => a.place - b.place).slice(0, 4).map((a) => a.name)) }));
});
const EDITION = /\b(deluxe|edition|remaster(ed)?|expanded|anniversary|bonus|version|explicit|clean|mono|stereo|complete|extended|international|reissue|super|platinum|special|track by track|commentary|digital|standard|original|uk|us|japan(ese)?|vol(ume)?s?\.? 1 & 2|\d{4} mix|spatial audio|re-?release|repack(age)?|music from .*|ep)\b/i;
/** "Abbey Road (Remastered 2009)" is Abbey Road, but Red (Taylor's Version) isn't Red. */
const album = (t) => {
  let s = t;
  for (let was; was !== s; ) { was = s; s = s.replace(/\s*[([]([^()[\]]*)[)\]]\s*$/, (all, x) => (EDITION.test(x) && !/taylor/i.test(x) ? "" : all)).replace(/\s+[-–]\s+([^-–]+)$/, (all, x) => (EDITION.test(x) ? "" : all)).replace(/\s+(deluxe edition|deluxe|expanded edition|remastered|EP)$/i, "").trim() || was; }
  return s;
};
/** Every album with a million streams or more: editions fold into the most played one. */
const albums = once(() => {
  const found = new Map();
  const all = new Map();
  for (const [a, id, flag, n, title] of rows("albums")) { const o = all.get(id); if (o) o.lead.add(a); else all.set(id, { id, title, n: +n, lead: new Set([a]), many: flag === "^" }); }
  for (const t of [...all.values()].sort((a, b) => b.n - a.n)) {
    const name = album(t.title), k = titleKey(name), lead = [...t.lead], same = (found.get(k) ?? []).find((x) => lead.some((a) => x.lead.includes(a)));
    if (!k) continue;
    if (same) { same.editions.push(t); same.lead.push(...lead.filter((a) => !same.lead.includes(a))); continue; }
    if (!found.has(k)) found.set(k, []);
    found.get(k).push({ title: name, k, n: t.n, lead, editions: [t] });
  }
  return [...found.values()].flat().sort((a, b) => b.n - a.n).map((x) => ({ ...x, by: nameOf(x.lead.map((a) => byShort().get(a)).sort((a, b) => a.place - b.place).slice(0, 4).map((a) => a.name)) }));
});
const row = (x, n, extra = "") => [x.title, x.by, n, (x.others ?? []).filter((o) => titleKey(o) && titleKey(o) !== x.k).join("|"), extra].join("\t").replace(/\t+$/, "");
const KWORB = "kworb.net/spotify: the song and album pages of every artist with 500,000+ monthly listeners";
const when = (d) => new Date(d.length > 7 ? d : `${d}-01`).toLocaleDateString("en", { month: "long", ...(d.length > 7 && { day: "numeric" }), timeZone: "UTC" });

const LISTS = {
  SONGS_250M() {
    const l = songs().filter((x) => x.n >= 250e6);
    return { source: KWORB, method: "Songs with 250 million Spotify streams or more, on one version. Most streamed first.", say: "{s} Spotify streams", works: l.map((x) => row(x, M(x.n))) };
  },
  SONGS_FEATURE() {
    const l = songs().filter((x) => x.n >= 10e6 && (x.feat.size || x.guests.length));
    const guest = (x) => { const named = [...x.feat].map((a) => byShort().get(a)?.name).filter(Boolean); return (named.length ? named : x.guests).slice(0, 2).join(" & "); };
    return { source: KWORB, method: "Songs with 10 million Spotify streams or more where kworb files somebody as a feature, or whose title says feat. or with. Most streamed first.", say: "feat. {x}, {s} Spotify streams", works: l.map((x) => row(x, M(x.n), guest(x))) };
  },
  ALBUMS() {
    const l = albums();
    return { source: KWORB, method: "Albums and EPs with a million Spotify streams or more, all their songs together, in their most played edition. Most streamed first.", say: "{s} Spotify streams", works: l.map((x) => row(x, M(x.n))) };
  },
  ALBUMS_250M() {
    const l = albums().filter((x) => x.n >= 250e6);
    return { source: KWORB, method: "Albums and EPs with 250 million Spotify streams or more, all their songs together, in their most played edition. Most streamed first.", say: "{s} Spotify streams", works: l.map((x) => row(x, M(x.n))) };
  },
  /** Every podcast in the top 200 of Canada, the US, the UK or Australia, overall or in its category. Best place first, the overall charts of Canada and the US ahead. */
  PODCASTS() {
    const all = Object.values(json("podcasts.json")), place = ([c, g, n]) => n + (c === "ca" || c === "us" ? 0 : 150) + (g ? 400 : 0);
    const best = new Map();
    for (const p of all) {
      const name = p.n.replace(/\s+/g, " ").trim(), at = Math.min(...p.at.map(place)) + Math.max(0, 20 - p.at.length) * 5; // on more charts: better known
      if (!best.has(key(name)) || at < best.get(key(name)).at) best.set(key(name), { name, at });
    }
    const list = [...best.values()].sort((a, b) => a.at - b.at || a.name.localeCompare(b.name)).map((x) => x.name), others = [];
    const cut = (s) => s.replace(/\s*(?:\b(?:with|w\/|hosted by|from NPR|by)\s.*|[|(\[].*|\s[-–—]\s.*|:\s.*)$/i, "").trim();
    const plain = (s) => s.replace(/^the\s+/i, "").replace(/\s+(?:the\s+)?(?:podcast|show|pod|radio)$/i, "").replace(/\s+podcast$/i, "").trim();
    for (const n of list) for (const a of new Set([cut(n), plain(n), plain(cut(n)), cut(n).replace(/\s+podcast$/i, "")])) if (a.length > 2 && a !== n && !/^(the|a|an|my|this|with|on|in|of|and)$/i.test(a)) others.push([a, n]);
    const charted = Object.values(json("podcasts.json")).filter((p) => p.at.some(([c, g]) => !g && (c === "ca" || c === "us"))).length;
    return { source: `Apple Podcasts charts (itunes.apple.com/<country>/rss/toppodcasts): the top 200 of Canada, the US, the UK and Australia, overall and in 19 categories: ${list.length} podcasts`,
      method: "Best place first: the overall charts of Canada and the US, then the UK's and Australia's, then the categories. Nobody publishes how many listeners a podcast has.",
      query: "top 200 = limit=200, category = genre=<id>", tiers: shape(list), aliases: fair(list, others), shortForms: "nicknames", known: charted };
  },
};

/** Krillion's tier sizes (krillionShape in scripts/lib.mjs), for a list that's in order already. */
export function shape(l) {
  const n = l.length, a = n <= 50 ? 5 : Math.round(3.1 * n ** 0.26), b = n <= 50 ? 8 : Math.round(1.7 * n ** 0.56);
  return { schooler: l.slice(0, a), rare: l.slice(a, a + b), "deep-cut": l.slice(a + b) };
}

for (const [name, make] of Object.entries(LISTS)) {
  if (only.length && !only.includes(name)) continue;
  const { source, method, query, ...rest } = make();
  writeFileSync(new URL(`${name}.json`, OUT), JSON.stringify({ name, source: `${source}${rest.works ? `: ${rest.works.length} answers` : ""}`, retrieved: today, method, ...(query && { query }), tiers: {}, ...rest }, null, 1) + "\n");
  console.log(name.padEnd(18), (rest.works ?? rest.artists ?? Object.values(rest.tiers).flat()).length, "answers,", Object.keys(rest.aliases ?? {}).length, "other names");
}
