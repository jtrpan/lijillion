#!/usr/bin/env node
// Turns what kworb.mjs, musicbrainz.mjs and podcasts.mjs brought home into the answer lists of the music prompts (src/data/lists/).
//   node scripts/streams/build.mjs [NAME ...]     only these lists; none = all of them
// The lists are rows instead of tiers (src/lib/lists.ts): the game shows the number next to the answer.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { isFirstName, isGeneric, shape } from "../../src/lib/lists.ts";
import "../../src/lib/lists-node.ts";
import { inOrder } from "../../src/lib/pack.ts";
import { DATA, load } from "./common.mjs";
import * as NICK from "./nicknames.mjs";
import { album, calls, isScore, named, titleKey, tracksOf, yearsOf } from "./titles.mjs";

const only = process.argv.slice(2);
const OUT = new URL("../../src/data/lists/", import.meta.url);
const key = (s) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/&/g, "and").replace(/[^\p{L}\p{N}]/gu, "").replace(/^the(?=.{3})/, "");
const raw = (f) => readFileSync(new URL(f, DATA));
const json = (f) => JSON.parse(raw(f));
/** Facts a job may not have brought home yet: none, then. */
const facts = (f) => (existsSync(new URL(f, DATA)) ? JSON.parse(load(f)) : {});
const rows = (what) => readdirSync(DATA).filter((f) => f.startsWith(what + "-") && f.endsWith(".tsv.gz")).flatMap((f) => load(f).split("\n").filter(Boolean).map((l) => l.split("\t")));
const today = new Date().toISOString().slice(0, 10);

/** Other names, if nobody else goes by them: a name of its own always wins, and one that two of them share is nobody's. */
function fair(names, others) {
  const own = new Set(names.map(key)), whose = new Map();
  for (const [other, name] of others) { const k = key(other); if (k.length > 1 && !own.has(k)) whose.set(k, whose.has(k) && whose.get(k)[1] !== name ? [other, null] : [whose.get(k)?.[0] ?? other, name]); }
  return Object.fromEntries([...whose.values()].filter(([, n]) => n));
}

/** The nicknames whose owner is on this list. */
const here = (nicknames, names) => { const all = new Set(names); return Object.fromEntries(Object.entries(nicknames).filter(([, n]) => all.has(n))); };

// ── what kworb says ──────────────────────────────────────────────────────────
const once = (make) => { let x; return () => (x ??= make()); };
/** Every artist with 500,000+ monthly listeners, the most listened to first. */
const artists = once(() => raw("artists.tsv").toString().trim().split("\n").map((l, i) => { const [id, name, now] = l.split("\t"); return { id, short: id.slice(0, 8), name, listeners: +now, place: i }; }));
const byShort = once(() => new Map(artists().map((a) => [a.short, a])));
const nameOf = (l) => (l.length < 2 ? l[0] : l.length > 3 ? `${l.slice(0, 3).join(", ")} & others` : `${l.slice(0, -1).join(", ")} & ${l.at(-1)}`);
const M = (n) => String(n >= 1e8 ? Math.round(n / 1e6) : Number((n / 1e6).toFixed(1)));


const inTitle = (t) => [...t.matchAll(/[([](?:feat|ft|featuring|with)\.? ([^)\]]+)[)\]]/gi)].map((m) => m[1]);
const tracks = once(tracksOf);
/** Who made the songs that kworb only has on a guest's page (dump.mjs, leads): [name, nobody else on it]. */
const leads = once(() => facts("leads.json.gz")), leadOf = (t) => (t.lead.size ? undefined : [...t.feat].map((a) => leads()[`${a}|${t.k}`]).find(Boolean));
/** Their names, best known first. Not "Macklemore & Ryan Lewis" and Macklemore and Ryan Lewis. */
const each = (l) => { const all = [...new Map([...l].map((a) => byShort().get(a)).filter(Boolean).sort((a, b) => a.place - b.place).map((a) => [key(a.name), a.name])).values()]; return all.filter((n) => !all.some((m) => m !== n && m.split(/ & |, /).some((x) => key(x) === key(n)))); };
const names = (l) => nameOf(each(l));
/** Whose track it is, and who else is on it. When kworb doesn't follow whoever made it, we only know the guests. "We Found Love (feat. Rihanna)" is on Rihanna's page like one of her own: there the title says who's the guest. */
const cast = (t) => {
  if (t.cast) return t.cast;
  const said = inTitle(t.title).flatMap((x) => x.split(/\s*(?:,|&| and | x )\s*/i)).filter(Boolean), guest = new Set(said.map(key)), lead = each(t.lead), mine = lead.filter((n) => (NICK.MAKERS[t.s.name] ? NICK.MAKERS[t.s.name] === n : !guest.has(key(n)))), from = leadOf(t);
  const by = lead.length ? nameOf(mine.length ? mine : lead) : from?.[0] ?? `someone feat. ${names(t.feat)}`, taken = new Set([by, ...(lead.length || from ? by.split(/ & |, /) : [])].map(key));
  const all = new Map([...lead.filter((n) => mine.length && !mine.includes(n)), ...(from?.[1] ? [] : each(t.feat)), ...said].map((n) => [key(n), n]));
  return (t.cast = { by, guests: [...all].filter(([k, n]) => k && !taken.has(k) && !n.split(/ & |, /).some((x) => taken.has(key(x)))).map(([, n]) => n) });
};
const maker = (t) => cast(t).by;
const spelt = new Map();
for (const [name, full] of Object.entries(NICK.SPELT)) spelt.set(full, [...(spelt.get(full) ?? []), name]);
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
  return out.sort((a, b) => b.n - a.n).map((x) => ({ ...x, by: maker(x.versions[0]), guests: [...new Set(x.versions.slice(0, 4).flatMap((t) => cast(t).guests))] })).map((x) => { const more = [x.title.split(/ [([]/)[0], ...(spelt.get(`${x.title} by ${x.by}`) ?? [])].filter((o) => o !== x.title && !x.others.includes(o)); return more.length ? { ...x, others: [...x.others, ...more] } : x; }); // "Waka Waka (This Time for Africa) [The Official ...]" is Waka Waka
});
/** Every song somebody features on. When that's only so on another version, it goes by that: "Blinding Lights (Remix)". */
const features = once(() => songs().flatMap((x) => {
  const guests = (t) => (cast(t).guests.length ? nameOf(cast(t).guests) : "");
  const t = x.versions.find((v) => guests(v));
  if (!t) return [];
  const main = t === x.versions[0], kind = t.title.match(/\b(remix|live|acoustic|version|edit)\b/i)?.[1];
  if (!main && !kind) return [];
  return [{ ...x, by: maker(t), n: t.n, title: main ? x.title : `${x.title} (${kind[0].toUpperCase()}${kind.slice(1).toLowerCase()})`, others: main ? x.others : [], k: main ? x.k : titleKey(`${x.title} ${kind}`), guest: guests(t), guests: cast(t).guests }];
}).sort((a, b) => b.n - a.n));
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
    const same = (found.get(k) ?? []).find((x) => t.lead.some((a) => x.who.has(a)) || (x.various && NICK.VARIOUS.has(name)));
    if (same) { same.editions.push(t); same.score ||= isScore(t.title); for (const o of calls(t.title)) if (!same.others.includes(o) && titleKey(o) !== k) same.others.push(o); for (const a of t.lead) same.who.add(a); same.many &&= t.many || HITS.test(name); continue; }
    const various = NICK.VARIOUS.has(name), others = calls(t.title).filter((o) => !t.lead.some((a) => key(byShort().get(a)?.name ?? "") === key(o))); // "Michael Jackson: The Remix Suite" isn't called "Michael Jackson"
    found.set(k, [...(found.get(k) ?? []), { title: name, others, k, various, score: isScore(t.title), n: t.n, who: new Set(various ? t.on.keys() : t.lead), by: various ? "Various Artists" : names(t.lead), many: t.many || HITS.test(name), editions: [t] }]);
  }
  // A collection ("The Singles") has the streams of every album it borrows from: it doesn't go before them.
  const fame = (x) => x.n * (x.many ? 0.35 : 1);
  return [...found.values()].flat().sort((a, b) => fame(b) - fame(a));
});
const streamed = () => albums().map((x) => ({ ...x, collection: x.many }));
/** One line of a list. Another name for it doesn't count when the same artist has something that's really called that ("GUTS" next to "GUTS (spilled)"). */
const row = (x, n, extra = "", all) => [x.title, x.by, n, [...new Set(x.others ?? [])].filter((o) => titleKey(o) && titleKey(o) !== x.k && !all?.has(`${titleKey(o)}|${x.by}`)).join("|"), extra, `${x.score ? "s" : ""}${x.asks ? "?" : ""}${x.collection ? "c" : ""}`, x.guests?.length ? (nameOf(x.guests) === extra ? "=" : x.guests.slice(0, 8).join("|")) : ""].join("\t").replace(/\t+$/, "");
const lines = (l, n, extra) => { const all = new Set(l.map((x) => `${x.k}|${x.by}`)); return l.map((x) => row(x, n(x), extra?.(x), all)); };
const kworbYear = once(() => yearsOf(load("years.tsv.gz").split("\n").map((l) => l.split("\t"))));
const KWORB = "kworb.net/spotify: the song and album pages of every artist with 500,000+ monthly listeners";
const when = (d) => new Date(d.length > 7 ? d : `${d}-01`).toLocaleDateString("en", { month: "long", ...(d.length > 7 && { day: "numeric" }), timeZone: "UTC" });

/** A list in order, cut into tiers like the rows are when the game loads them. */
const tiers = (l) => { const { schooler, rare } = shape(l.length); return { schooler: l.slice(0, schooler), rare: l.slice(schooler, schooler + rare), "deep-cut": l.slice(schooler + rare) }; };

// ── who they are (MusicBrainz first, Wikidata where it's silent) ─────────────
const WOMAN = /^(female|Q6581072|Q1052281)$/, MAN = /^(male|Q6581097|Q2449503)$/, NEITHER = /^(non-binary|other|Q48270|Q1097630|Q505371|Q18116794)$/;
const people = once(() => {
  const mb = facts("mb-artists.json.gz"), { wd = {}, names: label = {} } = facts("wd-artists.json.gz"), early = facts("mb-early.json.gz"), late = facts("mb-late.json.gz");
  return new Map(artists().map(({ id }) => {
    // MusicBrainz files some addresses under two people of one name (The Neighbourhood from Birmingham and the one from California): then Wikidata knows better.
    const w0 = wd[id], two = mb[id]?.m?.length > 1 && w0 && (w0.t.length > 0 || w0.g.length > 0), m = (two ? { m: [], al: mb[id].al } : mb[id]) ?? {}, w = { g: [], t: [], c: [], o: [], w: [], f: [], b: [], ...wd[id] }, kinds = w.t.map((t) => label[t]?.[0] ?? "").join(", ");
    const group = m.t ? m.t === "Group" || m.t === "Orchestra" || m.t === "Choir" : w.t.length > 0 && !w.t.includes("Q5") && !w.g.length;
    const all = [m.g, ...w.g].filter((x) => x && x !== "not applicable"), g = all.filter((x) => WOMAN.test(x) || MAN.test(x)).concat(all); // Miley Cyrus: a woman says one, non-binary the other
    // A group counts as women or men when everybody in it is one, or when it's called a girl group or a boy band.
    const every = (is) => w.m?.length > 0 && w.m.every((x) => is.test(x));
    const who = group ? (/girl (group|band)|all-female|female (band|group)/i.test(kinds) || every(WOMAN) ? "GF" : /boy ?band|boy group|all-male/i.test(kinds) || every(MAN) ? "GM" : w.m?.length ? "GX" : "G") : g.length ? (WOMAN.test(g[0]) ? "F" : MAN.test(g[0]) ? "M" : NEITHER.test(g[0]) ? "N" : "") : "";
    // Everywhere they're from: LISA is from Thailand and makes music in South Korea. A birthplace alone isn't enough (Zach Bryan was born in Japan), and a second passport isn't either.
    const iso = (l) => l.map((x) => label[x]?.[1]).filter(Boolean), mbs = /^[A-W][A-Z]$|^[YZ][A-Z]$/.test(m.c ?? "") ? [m.c] : [], passports = iso(w.c), home = [...mbs, ...iso(w.b).filter((x) => passports.includes(x))];
    const land = [...new Set(home.length ? home : group ? [...iso(w.o), ...passports] : passports.includes("US") ? ["US"] : [...passports, ...iso(w.b)].slice(0, 1))].join(" ");
    const before = (m.m ?? []).map((x) => early[x]?.[0]).filter(Boolean).sort()[0], after = (m.m ?? []).map((x) => late[x]?.[0]).filter(Boolean).sort()[0];
    const years = [...w.w, ...(group ? w.f : [])].filter((y) => y >= "1900").sort();
    const since = before ? before.slice(0, 4) : after ? after.slice(0, 4) : years[0] ?? "";
    // Names in our letters first, and of the other alphabets only a few: most of these artists have dozens.
    const spelt = [...new Set((m.al ?? []).map((x) => x[0]))].filter((x) => !/\bfeat\b/i.test(x)), ours = spelt.filter((x) => /^[\p{Script=Latin}\p{N}\p{P}\p{Z}\p{S}]+$/u.test(x)), names = [...ours.slice(0, 9), ...spelt.filter((x) => /[\p{Script=Hangul}\p{Script=Katakana}\p{Script=Han}]/u.test(x)).slice(0, 3)];
    return [id, { who, land, since, others: names }];
  }));
});

const byTitle = once(() => new Map(albums().toReversed().map((x) => [x.k, x]))); // the most played one of that name
/** Who made an album on MusicBrainz: the ones we know, and their names. Whoever is on a soundtrack by "Various Artists" helps to find its streams. */
function makers(g, title) {
  const who = g.a.map(([id]) => id && byShort().get(id)).filter(Boolean);
  if (who.length) return { who, by: nameOf(g.a.map(([id, name]) => byShort().get(id)?.name ?? name)) };
  if (g.a[0]?.[1] !== "Various Artists" && !g.s?.includes("Soundtrack")) return;
  const x = byTitle().get(titleKey(album(title)));
  return { who: x ? [...x.who].map((a) => byShort().get(a)) : [], by: nameOf(g.a.map(([, name]) => name)) };
}

/** Every album's streams, by artist and title. */
const plays = once(() => new Map(albums().flatMap((x) => [...x.who].map((a) => [`${a}|${x.k}`, x]))));
/** The albums MusicBrainz has with so many tracks. When only a special edition is that long, that one counts, by its full name ("Abbey Road (Super Deluxe Edition)"). */
function byTracks(file) {
  const out = new Map();
  for (const g of Object.values(facts(file))) {
    const made = makers(g, g.t);
    if (!made) continue;
    const { who, by } = made, usual = g.r.length >= 0.4 * g.n || g.m >= 0.5, count = (l) => { const n = new Map(); for (const [k] of l) n.set(k, (n.get(k) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0][0]; };
    const editions = usual ? [[album(g.t), g.r]] : [...new Set(g.r.map((r) => r[1]).filter((t) => t && titleKey(t) !== titleKey(g.t) && (titleKey(t) !== titleKey(album(t)) || titleKey(t) !== titleKey(album(g.t)))))].map((t) => [t, g.r.filter((r) => r[1] === t)]);
    for (const [title, l] of editions) {
      const k = titleKey(title), id = `${k}|${by}`, x = who.map((a) => plays().get(`${a.short}|${titleKey(album(title))}`)).find(Boolean);
      if (k && !out.has(id)) out.set(id, { title, others: usual ? calls(title) : /deluxe/i.test(title) ? [`${album(g.t)} Deluxe`, `${album(g.t)} Deluxe Edition`] : [], score: isScore(title) || !!g.s?.includes("Soundtrack"), k, by, n: x?.n ?? 0, place: Math.min(99999, ...who.map((a) => a.place)), count: count(l) });
    }
  }
  return lines(notTheirs([...out.values()].sort((a, b) => b.n - a.n || a.place - b.place), albums()), (x) => String(x.count));
}

/** The first day a song was out: everybody whose song it is had it by then, so it's the latest of their first days (one of them can have another song called that). */
const days = once(() => facts("dates.json.gz"));
const outIn = (x) => {
  const own = `${x.title} by ${x.by}`, { lead, feat } = x.versions[0], day = (a, guest) => (guest ? days()[`${a}|${x.k}*`] ?? days()[`${a}|${x.k}`] : days()[`${a}|${x.k}`] ?? days()[`${a}|${x.k}*`]);
  const last = (l, guest) => [...l].map((a) => day(a, guest)).filter((d) => d >= "1900").sort().at(-1);
  return NICK.YEARS[own] ?? last(lead) ?? last(feat, true);
};
/** The year kworb files it under: its own, not that of another song by one of its guests. */
const kworbs = (x) => { const [main] = x.versions, own = main.lead.size ? main.lead : main.feat; return x.versions.filter((t) => [...t.lead, ...(main.lead.size ? [] : t.feat)].some((a) => own.has(a))).map((t) => kworbYear()(t.title, t.n, [...t.lead, ...t.feat].map((a) => byShort().get(a)?.name ?? ""))).filter(Boolean).sort()[0]; };
/** "Beautiful Things" is Benson Boone's, from 2024. On a list of songs from 2025 it doesn't count for whoever else has one: they'd have to say whose they mean. */
const notTheirs = (l, everything) => {
  const top = new Map(), here = new Set(l.map((x) => `${x.k}|${x.by}`));
  for (const x of everything) if (!(top.get(x.k)?.n >= x.n)) top.set(x.k, x);
  return l.map((x) => { const t = top.get(x.k); return t && t.n > 3 * x.n && !here.has(`${x.k}|${t.by}`) ? { ...x, asks: true } : x; });
};

const LISTS = {
  /** Everybody, once: the prompts pick who counts (VIEWS in src/lib/lists.ts), and can say why the others don't. */
  SPOTIFY_ARTISTS() {
    const who = people(), all = artists();
    // Other names only for the ones people know: what MusicBrainz has for the rest is long and nobody types it.
    const others = fair(all.map((a) => a.name), all.slice(0, 8000).flatMap((a) => who.get(a.id).others.filter((o) => o.length < 40 && (o.length > 2 || /[^\p{ASCII}]/u.test(o)) && key(o) !== key(a.name)).map((o) => [o, a.name])));
    // "Dad" for John Lennon and "Jeffery" for Young Thug are in there too: an everyday word has to be part of the name.
    for (const [o, n] of Object.entries(others)) if ((isGeneric(key(o)) || isFirstName(key(o)) || o.length < 3) && !n.split(/[\s-]+/).some((x) => key(x) === key(o))) delete others[o];
    const of = new Map(), nicked = new Set(Object.keys(NICK.ARTISTS).map(key));
    for (const [o, n] of Object.entries(others)) if (!nicked.has(key(o))) of.set(n, [...(of.get(n) ?? []), o]);
    const seen = new Set();
    return { source: "kworb.net/spotify/listeners.html: every artist with 500,000+ monthly listeners on Spotify; who they are from MusicBrainz and Wikidata", method: `Most listened to first. ${all.length} artists.`, nicknames: here(NICK.ARTISTS, all.map((a) => a.name)),
      artists: all.map((a) => { const w = who.get(a.id), first = !seen.has(a.name), fact = (first && NICK.FACTS[a.name]) || []; seen.add(a.name); return [a.name, Math.round(a.listeners / 1000), fact[0] || w.who, fact[2] || w.land, fact[1] || w.since, first ? (of.get(a.name) ?? []).slice(0, 12).join("|") : ""].join("\t").replace(/\t+$/, ""); }) };
  },
  SONGS_250M() {
    const l = songs().filter((x) => x.n >= 250e6);
    return { source: KWORB, method: "Songs with 250 million Spotify streams or more, on one version. Most streamed first.", say: "{s} Spotify streams", works: lines(l, (x) => M(x.n)) };
  },
  SONGS_FEATURE() {
    const l = features().filter((x) => x.n >= 10e6);
    return { source: KWORB, method: "Songs with 10 million Spotify streams or more where kworb files somebody as a feature, or whose title says feat. or with. Most streamed first.", say: "feat. {x}, {s} Spotify streams", works: lines(notTheirs(l, songs()), (x) => M(x.n), (x) => x.guest) };
  },
  SONGS_PRE_2010() {
    const DECADE = { 2005: "2005-2009", 2000: "2000-2004", 1990: "the 90s", 1980: "the 80s", 1970: "the 70s", 1960: "the 60s", 1950: "the 50s" };
    const year = (x) => { const y = outIn(x)?.slice(0, 4); return y && y < "2010" ? y : DECADE[kworbs(x)]; };
    const l = songs().filter((x) => x.n >= 10e6).map((x) => ({ ...x, year: year(x) })).filter((x) => x.year);
    return { source: `${KWORB}; the years from MusicBrainz, and from kworb.net's lists of the most streamed songs by year`, method: "Songs with 10 million Spotify streams or more that MusicBrainz has a recording of from before 2010, or that kworb files there. Most streamed first.", say: "{x}, {s} Spotify streams", works: lines(notTheirs(l, songs()), (x) => M(x.n), (x) => x.year) };
  },
  SONGS_2025_2026() {
    const l = songs().filter((x) => x.n >= 10e6).map((x) => ({ ...x, year: outIn(x)?.slice(0, 4) })).filter((x) => (x.year === "2025" || x.year === "2026") && !(kworbs(x) < 2025));
    return { famous: 500, source: `${KWORB}; the years from MusicBrainz`, method: "Songs with 10 million Spotify streams or more whose first recording on MusicBrainz is from 2025 or 2026. Most streamed first.", say: "{x}, {s} Spotify streams", works: lines(notTheirs(l, songs()), (x) => M(x.n), (x) => x.year) };
  },
  ALBUMS_LONG() {
    return { famous: 500, source: `${KWORB}; the track counts from MusicBrainz`, method: "Albums and EPs with more than 20 tracks in most of their official editions. A longer special edition counts by its full name. Most streamed first.", say: "{n} tracks", works: byTracks("mb-long.json.gz") };
  },
  ALBUMS_SHORT() {
    return { famous: 500, source: `${KWORB}; the track counts from MusicBrainz`, method: "Albums and EPs with fewer than 6 tracks in most of their official editions; what MusicBrainz calls a single doesn't count. Most streamed first.", say: "{n} tracks", works: byTracks("mb-short.json.gz") };
  },
  ALBUMS_2026() {
    const seen = new Set(), l = [];
    for (const g of Object.values(facts("mb-2026.json.gz"))) {
      const { who, by } = makers(g, g.t) ?? {}, k = titleKey(album(g.t));
      const itself = titleKey(by ?? "") === k; // Weezer called another one Weezer
      if (!who || !k || (g.o && !itself) || seen.has(`${k}|${by}`) || (g.d.length > 4 && g.d > today)) continue;
      seen.add(`${k}|${by}`);
      const old = g.s?.some((x) => /Compilation|Live|Remix|DJ-mix|Demo/.test(x)) || /\b(greatest hits|best of|anthology|the collection|essentials?|karaoke|instrumentals?)\b/i.test(g.t); // the songs on it have been streamed for years
      const x = old || (g.o && itself) ? undefined : who.map((a) => plays().get(`${a.short}|${k}`)).find(Boolean);
      l.push({ old, title: album(g.t), others: calls(g.t), score: isScore(g.t) || !!g.s?.includes("Soundtrack"), k, by, n: x?.n ?? 0, place: Math.min(99999, ...who.map((a) => a.place)), when: g.d.length > 4 ? when(g.d) : "2026" });
    }
    l.sort((a, b) => !!a.old - !!b.old || b.n - a.n || a.place - b.place);
    return { famous: 300, source: "MusicBrainz: every album and EP first released in 2026 by an artist with 500,000+ monthly listeners; the streams from kworb.net", method: "Most streamed first, then by how well known the artist is; live albums and collections of older songs last.", say: "out {x}[, {s} Spotify streams]", works: lines(notTheirs(l, albums()), (x) => (x.n ? M(x.n) : ""), (x) => x.when) };
  },
  ALBUMS() {
    return { source: KWORB, method: "Albums and EPs with a million Spotify streams or more, all their songs together, in their most played edition. Most streamed first, collections after the albums they borrow from.", say: "{s} Spotify streams", works: lines(streamed(), (x) => M(x.n)) };
  },
  /** A file of its own: it's a tenth of the other one. */
  ALBUMS_250M() {
    return { source: KWORB, method: "The same with 250 million streams or more.", say: "{s} Spotify streams", works: lines(streamed().filter((x) => x.n >= 250e6), (x) => M(x.n)) };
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
    return { source: `Apple Podcasts charts (itunes.apple.com/<country>/rss/toppodcasts): the top 200 of Canada, the US, the UK and Australia, overall and in 19 categories: ${list.length} podcasts`,
      method: "Best place first: the overall charts of Canada and the US, then the UK's and Australia's, then the categories. Nobody publishes how many listeners a podcast has.",
      query: "top 200 = limit=200, category = genre=<id>", tiers: tiers(list), aliases: fair(list, others), nicknames: here(NICK.PODCASTS, list), shortForms: "nicknames" };
  },
};

for (const [name, make] of Object.entries(LISTS)) {
  if (only.length && !only.includes(name)) continue;
  const { source, method, query, ...rest } = make();
  if (rest.works) { // the nicknames of the ones that are on it
    if (/^(SONGS_\w+|ALBUMS(_250M)?)$/.test(name)) rest.works = inOrder(rest.works); // so that it ships packed
    const on = new Set(rest.works.map((r) => r.split("\t")).flatMap(([t, by]) => [by, ...by.split(/ & |, /)].map((b) => `${key(t)}|${key(b)}`)));
    rest.nicknames = Object.fromEntries(Object.entries(name.startsWith("SONGS") ? NICK.SONGS : NICK.ALBUMS).filter(([, full]) => { const i = full.lastIndexOf(" by "); return on.has(`${key(full.slice(0, i))}|${key(full.slice(i + 4))}`); }));
  }
  writeFileSync(new URL(`${name}.json`, OUT), JSON.stringify({ name, source: `${source}${rest.works ? `: ${rest.works.length} answers` : ""}`, retrieved: today, method, ...(query && { query }), tiers: {}, ...rest }, null, 1) + "\n");
  console.log(name.padEnd(18), (rest.works ?? rest.artists ?? Object.values(rest.tiers).flat()).length, "answers,", Object.keys(rest.aliases ?? {}).length, "other names");
}
