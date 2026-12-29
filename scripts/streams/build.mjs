#!/usr/bin/env node
// Turns what collect.mjs brought home into the answer lists of the music prompts (src/data/lists/).
//   node scripts/streams/build.mjs <data folder> [NAME ...]     only these lists; none = all of them
// The lists are rows instead of tiers (src/lib/lists.ts): the game shows the number next to the answer.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { shape } from "../../src/lib/lists.ts";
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

/** "Sunflower - Spider-Man: Into the Spider-Verse" is Sunflower: what comes after a dash is the film or the version. */
const named = (title) => {
  const s = song(title), head = s.name.match(/^(.{3,}?)\s+-\s+\S/)?.[1];
  return head && !/^(intro|interlude|outro|part|pt|act|no|op)\b/i.test(head) ? { name: head, aliases: [s.name, ...s.aliases] } : s;
};
const inTitle = (t) => [...t.matchAll(/[([](?:feat|ft|featuring|with)\.? ([^)\]]+)[)\]]/gi)].map((m) => m[1]);
/** Every track with 9 million streams or more. kworb files one track under another number on every artist's page, but with the same count. */
const tracks = once(() => {
  const found = new Map(); // title key → the tracks called that
  const all = rows("songs").map(([a, , flag, n, title]) => ({ a, flag, n: +n, title })).sort((x, y) => (x.flag > y.flag ? 1 : x.flag < y.flag ? -1 : 0) || y.n - x.n);
  for (const { a, flag, n, title } of all) {
    const s = named(title), k = titleKey(s.name);
    if (!k) continue;
    let t = found.get(k)?.find((x) => Math.abs(x.n - n) < n * 0.005);
    if (!t) { t = { title, s, k, n, lead: new Set(), feat: new Set() }; found.set(k, [...(found.get(k) ?? []), t]); }
    (flag === "*" ? t.feat : t.lead).add(a);
  }
  for (const l of found.values()) for (const t of l) for (const a of t.lead) t.feat.delete(a);
  return found;
});
const names = (l) => nameOf([...l].map((a) => byShort().get(a)).filter(Boolean).sort((a, b) => a.place - b.place).map((a) => a.name));
/** Whose track it is. When kworb doesn't follow them we only know who features on it. */
const maker = (t) => (t.lead.size ? names(t.lead) : `someone feat. ${names(t.feat)}`);
/** Every song: its versions (live, remix, remaster) fold into the most played one. */
const songs = once(() => {
  const out = [];
  for (const [k, l] of tracks()) {
    const here = [];
    for (const t of l.sort((a, b) => b.n - a.n)) {
      const who = [...(t.lead.size ? t.lead : t.feat)], same = here.find((x) => who.some((a) => x.who.has(a)));
      if (same) { same.versions.push(t); for (const a of who) same.who.add(a); }
      else here.push({ title: t.s.name, others: t.s.aliases, k, n: t.n, who: new Set(who), versions: [t] });
    }
    out.push(...here);
  }
  return out.sort((a, b) => b.n - a.n).map((x) => ({ ...x, by: maker(x.versions[0]) }));
});
/** Every song somebody features on. When that's only so on another version, it goes by that: "Blinding Lights (Remix)". */
const features = once(() => songs().flatMap((x) => {
  const guests = (t) => (t.feat.size ? names(t.feat) : inTitle(t.title).join(" & "));
  const t = x.versions.find((v) => guests(v));
  if (!t) return [];
  const main = t === x.versions[0], kind = t.title.match(/\b(remix|live|acoustic|version|edit)\b/i)?.[1];
  if (!main && !kind) return [];
  return [{ ...x, by: maker(t), n: t.n, title: main ? x.title : `${x.title} (${kind[0].toUpperCase()}${kind.slice(1).toLowerCase()})`, others: main ? x.others : [], k: main ? x.k : titleKey(`${x.title} ${kind}`), guest: guests(t) }];
}).sort((a, b) => b.n - a.n));
const EDITION = /\b(deluxe|edition|remaster(ed)?|expanded|anniversary|bonus|version|explicit|clean|mono|stereo|complete|extended|international|reissue|super|platinum|special|track by track|commentary|digital|standard|original|uk|us|japan(ese)?|vol(ume)?s?\.? 1 & 2|\d{4} mix|spatial audio|re-?release|repack(age)?|music from .*|ep)\b/i;
/** "Abbey Road (Remastered 2009)" is Abbey Road, but Red (Taylor's Version) isn't Red. */
const album = (t) => {
  let s = t;
  for (let was; was !== s; ) { was = s; s = s.replace(/\s*[([]([^()[\]]*)[)\]]\s*$/, (all, x) => (EDITION.test(x) && !/taylor/i.test(x) ? "" : all)).replace(/\s+[-–]\s+([^-–]+)$/, (all, x) => (EDITION.test(x) ? "" : all)).replace(/\s+(deluxe edition|deluxe|expanded edition|remastered|EP)$/i, "").trim() || was; }
  return s;
};
const HITS = /\b(tour|live|setlist|setlists?|hits|collections?|best|essentials?|favou?rites|singles|greatest|unplugged|playlist|years|remix(es)?|summer|mix)\b/i;
/** Every album with a million streams or more: editions fold into the most played one. It's whoever's page has the most of its streams on it, the others only guest. */
const albums = once(() => {
  const found = new Map(), all = new Map();
  for (const [a, id, flag, n, title] of rows("albums")) {
    const o = all.get(id) ?? { id, title, n: 0, on: new Map(), many: flag === "^" };
    o.on.set(a, +n);
    o.n = Math.max(o.n, +n);
    all.set(id, o);
  }
  for (const t of [...all.values()].sort((a, b) => b.n - a.n)) {
    const name = album(t.title), k = titleKey(name);
    if (!k) continue;
    t.lead = [...t.on].filter(([, n]) => n > t.n * 0.9).map(([a]) => a);
    const same = (found.get(k) ?? []).find((x) => t.lead.some((a) => x.who.has(a)));
    if (same) { same.editions.push(t); for (const a of t.lead) same.who.add(a); same.many &&= t.many; continue; }
    const others = [...new Set([name.split(/\s*(?::|\(|\[|\s[-–]\s)/)[0], name.match(/^([^()]+) \([^()]+\)$/)?.[1]])].filter((o) => o && o.length > 2 && o !== name);
    found.set(k, [...(found.get(k) ?? []), { title: name, others, k, n: t.n, who: new Set(t.lead), by: names(t.lead), many: t.many || HITS.test(name), editions: [t] }]);
  }
  // A collection ("The Singles") has the streams of every album it borrows from: it doesn't go before them.
  const fame = (x) => x.n * (x.many ? 0.35 : 1);
  return [...found.values()].flat().sort((a, b) => fame(b) - fame(a));
});
/** One line of a list. Another name for it doesn't count when the same artist has something that's really called that ("GUTS" next to "GUTS (spilled)"). */
const row = (x, n, extra = "", all) => [x.title, x.by, n, [...new Set(x.others ?? [])].filter((o) => titleKey(o) && titleKey(o) !== x.k && !all?.has(`${titleKey(o)}|${x.by}`)).join("|"), extra].join("\t").replace(/\t+$/, "");
const lines = (l, n, extra) => { const all = new Set(l.map((x) => `${x.k}|${x.by}`)); return l.map((x) => row(x, n(x), extra?.(x), all)); };
const KWORB = "kworb.net/spotify: the song and album pages of every artist with 500,000+ monthly listeners";
const when = (d) => new Date(d.length > 7 ? d : `${d}-01`).toLocaleDateString("en", { month: "long", ...(d.length > 7 && { day: "numeric" }), timeZone: "UTC" });

/** A list in order, cut into tiers like the rows are when the game loads them. */
const tiers = (l) => { const { schooler, rare } = shape(l.length); return { schooler: l.slice(0, schooler), rare: l.slice(schooler, schooler + rare), "deep-cut": l.slice(schooler + rare) }; };

const LISTS = {
  SONGS_250M() {
    const l = songs().filter((x) => x.n >= 250e6);
    return { source: KWORB, method: "Songs with 250 million Spotify streams or more, on one version. Most streamed first.", say: "{s} Spotify streams", works: lines(l, (x) => M(x.n)) };
  },
  SONGS_FEATURE() {
    const l = features().filter((x) => x.n >= 10e6);
    return { source: KWORB, method: "Songs with 10 million Spotify streams or more where kworb files somebody as a feature, or whose title says feat. or with. Most streamed first.", say: "feat. {x}, {s} Spotify streams", works: lines(l, (x) => M(x.n), (x) => x.guest) };
  },
  ALBUMS() {
    const l = albums();
    return { source: KWORB, method: "Albums and EPs with a million Spotify streams or more, all their songs together, in their most played edition. Most streamed first.", say: "{s} Spotify streams", works: lines(l, (x) => M(x.n)) };
  },
  ALBUMS_250M() {
    const l = albums().filter((x) => x.n >= 250e6);
    return { source: KWORB, method: "Albums and EPs with 250 million Spotify streams or more, all their songs together, in their most played edition. Most streamed first.", say: "{s} Spotify streams", works: lines(l, (x) => M(x.n)) };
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
      query: "top 200 = limit=200, category = genre=<id>", tiers: tiers(list), aliases: fair(list, others), shortForms: "nicknames", known: charted };
  },
};

for (const [name, make] of Object.entries(LISTS)) {
  if (only.length && !only.includes(name)) continue;
  const { source, method, query, ...rest } = make();
  writeFileSync(new URL(`${name}.json`, OUT), JSON.stringify({ name, source: `${source}${rest.works ? `: ${rest.works.length} answers` : ""}`, retrieved: today, method, ...(query && { query }), tiers: {}, ...rest }, null, 1) + "\n");
  console.log(name.padEnd(18), (rest.works ?? rest.artists ?? Object.values(rest.tiers).flat()).length, "answers,", Object.keys(rest.aliases ?? {}).length, "other names");
}
