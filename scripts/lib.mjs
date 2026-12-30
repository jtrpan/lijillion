// Shared helpers for the data pipeline (scripts/build-data.mjs + scripts/sources/*.mjs).
// Every request goes through get(): polite (≈1 request/second), retried, cached for a day in node_modules/.cache.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";

const CACHE = new URL("../node_modules/.cache/mattillion-data/", import.meta.url);
const HEADERS = { "User-Agent": "trivia-list-builder/1.0 (personal static quiz game)" };
const WP = "https://en.wikipedia.org/w";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** GET JSON with retries, plus a 1-day disk cache so re-runs don't hammer Wikipedia. */
/** Every URL a source fetched (reset per source by build-data.mjs), recorded in its list file as provenance. */
const fetched = [];
/** Fetch JSON (or text, for CSV files) politely: ~1 request/second, retries, a 1-day disk cache. */
async function get(url, { text = false } = {}) {
  fetched.push(url);
  mkdirSync(CACHE, { recursive: true });
  const file = new URL(createHash("sha1").update(url).digest("hex") + ".json", CACHE);
  if (existsSync(file) && Date.now() - statSync(file).mtimeMs < 864e5) {
    const cached = JSON.parse(readFileSync(file, "utf8"));
    return text ? cached.text : cached;
  }
  for (let attempt = 1; attempt <= 6; attempt++) {
    await sleep(1000); // Wikipedia rate-limits fast clients; ~1 request/second is polite
    const r = await fetch(url, { headers: HEADERS }).catch(() => null);
    if (text && r?.ok) {
      const body = await r.text();
      writeFileSync(file, JSON.stringify({ text: body }));
      return body;
    }
    const json = r?.ok ? await r.json().catch(() => null) : null;
    if (json && !json.error) {
      writeFileSync(file, JSON.stringify(json));
      return json;
    }
    if (r?.status === 404 || json?.error?.code === "missingtitle") throw new Error(`Not there: ${url}`); // a retry can't help
    // MediaWiki answers rate limits with HTTP 200 + {error}: retry those too, and never cache them
    const wait = Number(r?.headers.get("retry-after")) * 1000 || 4000 * attempt; // be polite on 429s
    console.warn(`  retry ${attempt} (${json?.error?.code ?? r?.status ?? "network"}) in ${wait / 1000}s`);
    await sleep(wait);
  }
  throw new Error(`Gave up on ${url}`);
}
const api = (host, params) => get(`${host}/api.php?` + new URLSearchParams({ format: "json", formatversion: "2", ...params }));
const wikitext = async (page, host = WP) => (await api(host, { action: "parse", prop: "wikitext", redirects: "1", page })).parse.wikitext;

// ── wikitext helpers ─────────────────────────────────────────────────────────
const clean = (s) => s.replace(/\{\{[^}]*\}\}|'''|''|<[^>]+>|[†‡*]|&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const noParen = (s) => s.replace(/\s*\([^)]*\)\s*$/, "").trim();
const LINK = /\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]/;
const link = (s) => {
  const m = s?.match(LINK);
  return m ? { title: m[1].trim(), name: noParen(clean(m[2] ?? m[1])) } : null;
};
const firstLinks = (t) => t.split("\n").filter((l) => /^[*|!]/.test(l) && !/^\*\*/.test(l)).map((l) => link(l.replace(/\[\[(File|Image):[^\]]*\]\]/gi, ""))).filter(Boolean);
const firstCells = (t) => t.split(/\n\|-/).map((row) => link(row.split("\n").find((l) => /^[|!]/.test(l) && LINK.test(l) && !/\[\[(File|Image):/i.test(l)))).filter(Boolean);
const bullets = (text) => text.split("\n").filter((l) => /^\*[^*]/.test(l)).map(link).filter(Boolean);
const between = (text, from, to) => {
  const i = Math.max(0, text.indexOf(from));
  const j = to ? text.indexOf(to, i + 1) : -1;
  return text.slice(i, j < 0 ? undefined : j);
};
const named = (names) => names.map((n) => ({ title: n, name: n }));

async function category(cat, host = WP) {
  const out = [];
  let cont = {};
  for (;;) {
    const d = await api(host, { action: "query", list: "categorymembers", cmtitle: `Category:${cat}`, cmlimit: "500", cmnamespace: "0", ...cont });
    out.push(...d.query.categorymembers.map((m) => ({ title: m.title, name: noParen(m.title) })));
    if (!d.continue) return out;
    cont = { cmcontinue: d.continue.cmcontinue };
  }
}

/** Redirects to the pages of a category: a wiki's own short forms, old names and nicknames ("Superstorm" → "Monarch of
 *  Storms", "Obyn" → "Obyn Greenfoot"). Returns [redirect title, page title] pairs. */
async function redirectsInto(cat, host = WP) {
  const out = [];
  let cont = {};
  for (;;) {
    const d = await api(host, { action: "query", generator: "categorymembers", gcmtitle: `Category:${cat}`, gcmlimit: "500", gcmnamespace: "0", prop: "redirects", rdprop: "title|fragment", rdlimit: "max", rdnamespace: "0", ...cont });
    for (const pg of d.query?.pages ?? []) for (const r of pg.redirects ?? []) if (!r.fragment) out.push([r.title, pg.title]); // "#Ability" redirects aren't names
    if (!d.continue) return out;
    cont = Object.fromEntries(Object.entries(d.continue).filter(([k]) => k !== "continue"));
  }
}

/** Redirects to these page titles, 50 per request: [redirect title, page title] pairs (section redirects left out where
 *  the wiki records them). */
async function redirectsOf(titles, host = WP, { fragments = false } = {}) {
  const out = [];
  for (let i = 0; i < titles.length; i += 50) {
    let cont = {};
    for (;;) {
      const d = await api(host, { action: "query", titles: titles.slice(i, i + 50).join("|"), prop: "redirects", rdprop: "title|fragment", rdlimit: "max", rdnamespace: "0", ...cont });
      for (const pg of d.query?.pages ?? []) for (const r of pg.redirects ?? []) if (fragments || !r.fragment) out.push([r.title, pg.title]);
      if (!d.continue) break;
      cont = Object.fromEntries(Object.entries(d.continue).filter(([k]) => k !== "continue"));
    }
  }
  return out;
}

// ── popularity ───────────────────────────────────────────────────────────────
const PV = (t) => `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${encodeURIComponent(t.replace(/ /g, "_"))}/monthly/2025120100/2026113000`;
/** 12 months of English Wikipedia page reads for one article (Dec 2025–Nov 2026; 0 if it has none). The REST API, not
 *  prop=pageviews, which 429s. */
const views = async (title) => (await get(PV(title)).catch(() => ({ items: [] }))).items.reduce((s, i) => s + i.views, 0);
/** Wikipedia page views (last 60 days) per title, following redirects. Missing page = -1. */
async function pageviews(titles) {
  const out = new Map();
  const unique = [...new Set(titles)];
  for (let i = 0; i < unique.length; i += 50) {
    const batch = unique.slice(i, i + 50);
    const hop = new Map();
    const views = new Map();
    let cont = {};
    for (;;) {
      // The API only fills in views for part of each batch per call; keep following `continue` until done.
      const d = await api(WP, { action: "query", prop: "pageviews", pvipdays: "60", redirects: "1", titles: batch.join("|"), ...cont });
      for (const r of [...(d.query.normalized ?? []), ...(d.query.redirects ?? [])]) hop.set(r.from, r.to);
      for (const p of d.query.pages) {
        if (p.missing) views.set(p.title, -1);
        else if (p.pageviews) views.set(p.title, Object.values(p.pageviews).reduce((a, b) => a + (b ?? 0), 0));
      }
      if (!d.continue) break;
      cont = { continue: d.continue.continue, pvipcontinue: d.continue.pvipcontinue };
    }
    for (const t of batch) {
      let k = t;
      for (let n = 0; n < 4 && hop.has(k); n++) k = hop.get(k);
      out.set(t, { views: views.get(k) ?? -1, page: k });
    }
  }
  return out;
}

const key = (s) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
/**
 * Rank by views → tiers. Views measure general fame, not "first thing people say" (a hockey player with a
 * famous spouse gets huge views), so the data never hands out Plankton: the obvious answers are hand-picked
 * in prompts.ts. `floor: "rare"` is for big rosters where anyone not hand-tiered is genuinely obscure.
 */
async function tiered(entries, { floor = "schooler" } = {}) {
  const seen = new Set();
  const list = entries.filter((e) => e.name && !seen.has(key(e.name)) && seen.add(key(e.name)));
  const pv = await pageviews(list.map((e) => e.title));
  // A variant that only redirects to a sibling's page (Spaghettini → Spaghetti) doesn't inherit its fame.
  const names = new Set(list.map((e) => key(e.name)));
  const views = new Map(list.map((e) => {
    const { views: v, page } = pv.get(e.title);
    const borrowed = key(noParen(page)) !== key(e.name) && names.has(key(noParen(page)));
    return [e.title, borrowed ? -1 : v];
  }));
  list.sort((a, b) => views.get(b.title) - views.get(a.title));
  const n = list.length;
  const s = floor === "rare" ? 0 : Math.round(n * 0.25);
  const r = s + Math.round(n * (floor === "rare" ? 0.4 : 0.35));
  const tiers = floor === "rare" ? { rare: [], "deep-cut": [] } : { schooler: [], rare: [], "deep-cut": [] };
  const used = new Set(list.map((e) => key(e.name)));
  const aliases = {};
  list.forEach((e, i) => {
    tiers[i < s ? "schooler" : i < r ? "rare" : "deep-cut"].push(e.name);
    for (const a of e.aliases ?? []) if (!used.has(key(a)) && used.add(key(a))) aliases[a] = e.name; // short form → full answer
  });
  if (Object.keys(aliases).length) tiers.aliases = aliases;
  return tiers;
}

/** Wikidata SPARQL rows as plain {var: value} objects. */
const sparql = async (q) =>
  (await get("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q))).results.bindings
    .map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));

/**
 * Huge open categories (thousands of answers, Krillion-style): entries already sorted most-familiar first,
 * familiarity = number of Wikipedia language editions (Wikidata sitelinks). Tier by position, not percentage:
 * the top few dozen are well known, the long tail is genuinely obscure. Hand answers in prompts.ts still win.
 */
function ranked(entries, { schooler = 40, rare = 300 } = {}) {
  const tiers = { schooler: [], rare: [], "deep-cut": [] };
  const used = new Set();
  const aliases = {};
  let i = 0;
  for (const e of entries) {
    if (!e.name || used.has(key(e.name))) continue;
    used.add(key(e.name));
    tiers[i < schooler ? "schooler" : i < schooler + rare ? "rare" : "deep-cut"].push(e.name);
    i++;
    for (const a of e.aliases ?? []) if (a && key(a) && !used.has(key(a)) && used.add(key(a))) aliases[a] = e.name;
  }
  tiers.aliases = aliases;
  return tiers;
}

/** ?p's English label as ?l, or its "mul" (all-languages) label: many people only have that now (Kevin Durant). */
const LABEL = `OPTIONAL { ?p rdfs:label ?own. FILTER(LANG(?own) = "en") } OPTIONAL { ?p rdfs:label ?mul. FILTER(LANG(?mul) = "mul") }
    BIND(COALESCE(?own, ?mul) AS ?l) FILTER(BOUND(?l))`;
/** People with an occupation (Wikidata QID), most sitelinks first, with unique surnames as aliases. */
async function people(occupation, limit, minLinks = 2) {
  const rows = await sparql(`SELECT ?p ?l (MAX(?s) AS ?n) WHERE { ?p wdt:P106 wd:${occupation}; wdt:P31 wd:Q5; wikibase:sitelinks ?s.
    FILTER(?s >= ${minLinks}) ${LABEL} } GROUP BY ?p ?l ORDER BY DESC(?n) LIMIT ${limit}`);
  return withAliases(rows.map((r) => ({ name: noParen(r.l) })), surname);
}


/** Short forms people actually type ("Bruins", "Hamilton", "Monza"), kept only when unique within the list. */
function withAliases(list, shorten) {
  const count = new Map();
  const cands = list.map((e) => [...new Set(shorten(e.name).map((a) => a.trim()).filter((a) => a.length > 2 && key(a) !== key(e.name)))]);
  for (const k of [...list.map((e) => key(e.name)), ...cands.flat().map(key)]) count.set(k, (count.get(k) ?? 0) + 1);
  return list.map((e, i) => ({ ...e, aliases: cands[i].filter((a) => count.get(key(a)) === 1) }));
}
// "Toronto Maple Leafs" → Maple Leafs, Leafs. Two-word cities are stripped whole so we never invent "Bay Rays".
const CITY2 = /^(Los Angeles|San Francisco|Las Vegas|New York|Kansas City|New Orleans|New England|New Jersey|St\. Louis|San Jose|San Antonio|San Diego|Golden State|Oklahoma City|Green Bay|Tampa Bay|Salt Lake)\s+/;
const lastWords = (n) => {
  const rest = CITY2.test(n) ? n.replace(CITY2, "") : n.split(" ").slice(1).join(" ");
  const w = rest.split(" ");
  return [rest, ...(w.length > 1 ? [w.at(-1)] : [])];
};
const surname = (n) => [n.replace(/,?\s+(Jr\.?|Sr\.?|II|III|IV)$/, "").split(" ").at(-1)];
const GENERIC = /\b(Circuit|Circuito|International|Internacional|Internazionale|Nazionale|Autodromo|Autódromo|Autodrome|Street|Racing|Course|Speedway|Raceway|Motor|Park|Grand Prix|Strip|de|di|del|do|of|the)\b/g;
const coreName = (n) => [n.replace(GENERIC, "").replace(/\s+/g, " ").trim()];
const F1_YEARS = () => Array.from({ length: new Date().getFullYear() - 2018 }, (_, i) => 2019 + i);
const aliasMap = (entries) => Object.fromEntries(entries.flatMap((e) => e.aliases.map((al) => [al, e.name])));
const flat = (tier, names) => ({ [tier]: [...new Set(names.filter(Boolean))] });


/** Players { name, gp } → tiers by games played (Wrister / Snipe thresholds), unique surnames as aliases. */
/** A Wikipedia list of nicknames (baseball, basketball): [nickname, player] pairs, from `* [[Player]]: "'''Nick'''"` lines, table rows
 *  (| [[Player]] || years || "Nick"), and rows listing everyone with one nickname ([[Doc (nickname)|Doc]] ... [[Roy Halladay]]). */
export async function wikiNicks(page) {
  const w = await wikitext(page, "https://en.wikipedia.org/w"), out = [];
  for (const line of w.split("\n")) {
    const bare = line.replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, "");
    const links = [...bare.matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)].map((m) => [m[1], (m[2] ?? m[1]).replace(/\s*\(.*\)$/, "")]);
    const quoted = [...bare.matchAll(/"(?:''')?([^"]+?)(?:''')?"/g)].map((m) => m[1].replace(/'''/g, "").trim()).filter((q) => q.length > 1 && q.length < 30);
    if (quoted.length && links.length) for (const q of quoted) for (const who of new Set([links[0][1], links[0][0].replace(/\s*\(.*\)$/, "")])) out.push([q, who]); // [[OG Anunoby|Ogugua Anunoby]]
    else if (links[0]?.[0].includes("(nickname)")) for (const [, who] of links.slice(1)) out.push([links[0][1], who]);
  }
  return out;
}
let FIRST;
/** "Doug", "Kevin", "Darryl": a common name, all of it (src/data/generic.json). */
const isFirstName = (n) => {
  const g = (FIRST ??= ((x) => new Set(`${x.names} ${x.lasts} ${x.firsts}`.split(" ")))(JSON.parse(readFileSync(new URL("../src/data/generic.json", import.meta.url), "utf8"))));
  return !/[ -]/.test(n) && g.has(key(n));
};
/** Nicknames exactly one player on this list has. Not the ones that are just another first name: Wikipedia has "Doug" for Wayne Gretzky and
 *  "Kevin" for Jyrki Jokipakka, so anybody who tried a few names scored (James, 2026-12-29). A real one ("Sid") goes in prompts.ts by hand. */
export function onlyOne(pairs, names, aliases) {
  const have = new Map(names.map((n) => [key(n), n])), by = new Map();
  for (const [nick, who] of pairs) if (have.has(key(who))) by.set(nick, new Set([...(by.get(nick) ?? []), have.get(key(who))]));
  for (const [nick, s] of by) {
    const [who] = s;
    const first = isFirstName(nick), full = `${nick} ${surname(who)[0]}`; // "Robbie Alomar"
    if (first && isFirstName(surname(who)[0] ?? "")) continue; // "Gary Price"
    if (!first && s.size === 1 && !have.has(key(nick)) && !Object.hasOwn(aliases, nick)) aliases[nick] = who;
    if (/^[A-Z][a-z]+$/.test(nick) && s.size === 1 && !have.has(key(full))) aliases[full] ??= who;
  }
  return aliases;
}

function byGames(all, wrister, snipe) {
  const tiers = { schooler: [], rare: [], "deep-cut": [] };
  const seen = new Set(); // two players can share a name: the one with more games sets the tier
  for (const p of all) if (!seen.has(p.name) && seen.add(p.name)) tiers[p.gp >= wrister ? "schooler" : p.gp >= snipe ? "rare" : "deep-cut"].push(p.name);
  const aliases = {};
  for (const e of withAliases(all, surname)) for (const al of e.aliases) aliases[al] ??= e.name;
  const full = new Set(all.map((p) => key(p.name))); // a shared surname goes to the one with the most games
  for (const p of all) { const [sn] = surname(p.name); if (sn && sn.length > 2 && !full.has(key(sn))) aliases[sn] ??= p.name; }
  // Every surname here is a real player's: "Smith" or "Price" counts too, as a Wrister (shortForms "surnames" in match.ts).
  return { ...tiers, aliases, shortForms: "surnames" };
}

// ── generic list builders (use these for new lists) ──────────────────────────
// Each returns entries { name, aliases: [], score } where a higher score = more familiar. Then call byQuantile().
import { execFileSync } from "node:child_process";
const PY = new URL("../.venv/bin/python", import.meta.url).pathname;
const WORDS = new URL("./words.py", import.meta.url).pathname;
/** wordfreq / WordNet via scripts/words.py (setup: python3 -m venv .venv && .venv/bin/pip install -r scripts/requirements.txt). */
const py = (...args) => JSON.parse(execFileSync(PY, [WORDS, ...args], { maxBuffer: 1 << 28 }).toString());
/** A wiki's redirects into these pages as aliases: real names, old names, short forms. Not descriptions ("Zuko's
 *  mother"), subpages or `junk` (skins, abilities). { alias: page name without "(Operator)" }. */
async function wikiRedirects(titles, host, junk = /$^/, opts) {
  const have = new Set(titles.map((t) => key(noParen(t)))), out = {};
  for (const [from, to] of await redirectsOf(titles, host, opts).catch(() => [])) {
    const s = noParen(from);
    if (!have.has(key(s)) && key(s).length > 1 && !/\/|['’]s\b|\b(unnamed|unknown)\b/i.test(s) && !junk.test(s)) out[s] = noParen(to);
  }
  return out;
}
/** The words a dictionary has ("Pirate", "Tentacles"), as opposed to names only ("Kenny", "Krabs"). */
const dictionary = (words) => new Set(words.length ? py("dictionary", ...new Set(words)) : []);
/** Zipf word frequency (0–8) for each name: Krillion-style familiarity for common words. */
const zipf = (names) => (names.length ? py("zipf", ...names) : {});

/**
 * Every word under WordNet synsets, one entry per synset (its most common lemma; synonyms become aliases),
 * scored by word frequency. wordnet(["edible_fruit.n.01"], { exclude: ["edible_nut.n.01"], depth: 3 })
 */
function wordnet(roots, { exclude = [], depth } = {}) {
  const rows = py("wordnet", ...roots, ...(depth ? ["--depth", String(depth)] : []), ...(exclude.length ? ["-x", ...exclude] : []));
  const merged = new Map(); // the same word under two senses → one entry
  for (const r of rows) {
    const k = key(r.name);
    const cur = merged.get(k);
    if (cur) cur.aliases.push(...r.aliases), (cur.score = Math.max(cur.score, r.zipf));
    else merged.set(k, { name: r.name, aliases: [...r.aliases], score: r.zipf, synset: r.synset });
  }
  return [...merged.values()];
}

/**
 * Wikidata items matching a SPARQL pattern on ?item, with English label, aliases (skos:altLabel in `aliasLangs`)
 * and familiarity = sitelinks (how many Wikipedias/Wikimedia sites cover it). Returns { entries, query }.
 * Set `complete` to include items with no sitelinks, ranked at zero.
 *   wikidata("?item wdt:P31 wd:Q5; wdt:P106 wd:Q10843402.", { min: 3, limit: 3000 })
 */
async function wikidata(where, { aliasLangs = ["en"], min = 1, complete = false, label = "en" } = {}) {
  // Flat rows (one per alias), grouped here: GROUP_CONCAT + a sub-select times out on today's query service.
  // Many people now have only a "mul" (all-languages) label, e.g. Kevin Durant: fall back to it.
  // Also the English description ("Canadian singer": what the item is known for) and the English Wikipedia title (patrolled,
  // so it survives label vandalism like "agsjnKzyw," on a tennis player).
  const familiarity = complete
    ? "OPTIONAL { ?item wikibase:sitelinks ?links. } BIND(COALESCE(?links, 0) AS ?n)"
    : `?item wikibase:sitelinks ?n. FILTER(?n >= ${min})`;
  const query = `SELECT ?item ?l ?n ?alt ?d ?t WHERE {
  ${where}
  ${familiarity}
  OPTIONAL { ?item rdfs:label ?own. FILTER(LANG(?own) = "${label}") }
  OPTIONAL { ?item rdfs:label ?mul. FILTER(LANG(?mul) = "mul") }
  BIND(COALESCE(?own, ?mul) AS ?l) FILTER(BOUND(?l))
  OPTIONAL { ?item schema:description ?d. FILTER(LANG(?d) = "en") }
  OPTIONAL { ?art schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?t }
  OPTIONAL { ?item skos:altLabel ?alt. FILTER(LANG(?alt) IN (${[...aliasLangs, "mul"].map((x) => `"${x}"`).join(", ")})) }
}`;
  const byItem = new Map();
  for (const r of await sparql(query)) {
    const e = byItem.get(r.item) ?? byItem.set(r.item, { name: noParen(r.l), aliases: [], score: Number(r.n), qid: r.item.split("/").pop(), desc: r.d ?? "", title: r.t ? noParen(r.t) : "" }).get(r.item);
    if (r.alt && !e.aliases.includes(noParen(r.alt))) e.aliases.push(noParen(r.alt));
  }
  return { entries: [...byItem.values()].sort((a, b) => b.score - a.score), query };
}

let COMMON;
/** True for very common English words/first names (src/data/common.json), the ones the matcher never autocorrects. */
const isCommonWord = (s) => (COMMON ??= new Set(JSON.parse(readFileSync(new URL("../src/data/common.json", import.meta.url), "utf8")).words.split(" "))).has(key(s));

const DEFAULT_CUTS = { plankton: 0.02, schooler: 0.15, rare: 0.45 };
/**
 * Familiarity → tiers by position (Krillion-style): top 2% Plankton (at most 12), to 15% Wrister, to 45% Snipe,
 * the rest Bar Down. `cuts` overrides any boundary; `plankton: 0` leaves Plankton to the hand-picked answers.
 * Aliases: kept only if unique (no two entries share one, none equals another entry's name), at least 3 letters,
 * not just a number, and, unless `shortForms: "nicknames"`, not a common word unless the entry is Wrister or better.
 * Returns a list-file object: { tiers, aliases, method } (spread it into the source's result).
 */
function byQuantile(entries, { cuts = {}, maxPlankton = 12, shortForms } = {}) {
  const c = { ...DEFAULT_CUTS, ...cuts };
  const seen = new Set();
  const list = entries.filter((e) => e.name && key(e.name) && !seen.has(key(e.name)) && seen.add(key(e.name))).sort((a, b) => b.score - a.score);
  const n = list.length;
  const p = Math.min(maxPlankton, Math.round(n * c.plankton));
  const bounds = { plankton: p, schooler: Math.max(p, Math.round(n * c.schooler)), rare: Math.max(p, Math.round(n * c.rare)) };
  const tiers = { plankton: [], schooler: [], rare: [], "deep-cut": [] };
  const tierOf = new Map();
  list.forEach((e, i) => {
    const t = i < bounds.plankton ? "plankton" : i < bounds.schooler ? "schooler" : i < bounds.rare ? "rare" : "deep-cut";
    tiers[t].push(e.name);
    tierOf.set(key(e.name), t);
  });
  for (const t of Object.keys(tiers)) if (!tiers[t].length) delete tiers[t];
  const owners = new Map();
  for (const e of list) for (const a of new Set(e.aliases ?? [])) {
    const k = key(a);
    if (!k || k === key(e.name) || seen.has(k)) continue;
    // null = shared, never used. In a cast (`names`) the far more famous one wins: "Sansa" is Sansa Stark (31 sitelinks),
    // not Sansa Hunter (0). `list` is sorted by score, so the first owner is the most famous.
    const o = owners.get(k), famous = shortForms === "names" && o && o.e.score > 0 && e.score * 10 <= o.e.score;
    owners.set(k, !owners.has(k) ? { a, e } : o?.e === e || famous ? o : null); // one entry spelling it twice isn't sharing
  }
  const aliases = {};
  // `names` keeps a common name ("Barney": the matcher decides whether that's enough, docs/MATCHING_DESIGN.md, "Names") but not a common word ("Pie" for Hot Pie).
  const words = shortForms === "names" ? dictionary([...owners].filter(([k, o]) => o && isCommonWord(k)).map(([, o]) => o.a)) : new Set();
  for (const [k, o] of owners) {
    if (!o || k.length < 3 || /^\d+$/.test(k) || o.a.length > 60) continue;
    const famous = ["plankton", "schooler"].includes(tierOf.get(key(o.e.name)));
    if (shortForms !== "nicknames" && isCommonWord(k) && !famous && (shortForms !== "names" || words.has(o.a))) continue;
    aliases[o.a] = o.e.name;
  }
  const at = (i) => list[Math.min(i, n - 1)]?.score;
  const method = `Ranked by familiarity score, then cut by position: Plankton = top ${p} (${(c.plankton * 100).toFixed(0)}%, max ${maxPlankton}), ` +
    `Wrister to ${(c.schooler * 100).toFixed(0)}%, Snipe to ${(c.rare * 100).toFixed(0)}%, Bar Down after. ` +
    `Score at the cuts: ${at(bounds.plankton)} / ${at(bounds.schooler)} / ${at(bounds.rare)}.`;
  return { tiers, aliases, method, ...(shortForms ? { shortForms } : {}) };
}

/**
 * Names a second, independent source has and ours didn't (scripts/sources/second.json, written by scripts/second.mjs).
 * A name that's also an everyday word or first name ("Gary" on Friends) counts, but only as a Wrister: right, not a brag.
 */
export function addSecond(name, tiers, more = [], second = JSON.parse(readFileSync(new URL("./sources/second.json", import.meta.url), "utf8"))) {
  const { names = [], exact, aliases = {} } = second[name] ?? {};
  const have = new Set(Object.values(tiers).flat().map(key));
  const fresh = (l) => l.filter((n) => key(n) && !have.has(key(n)) && have.add(key(n)));
  // Everyday words and first names only ever count typed exactly, so they can't catch typos of something else.
  const loose = exact ? [] : fresh(names.filter((n) => !isCommonWord(n))), tail = fresh([...more, ...names]);
  if (loose.length) (tiers["deep-cut"] ??= []).push(...loose);
  return oneSpelling({ tiers, ...(tail.length && { exact: tail }), aliases }, name);
}

/** One man under two names, as two sources spell him: he was on a list twice, and the spelling decided what he paid. Not on this list: brothers,
 *  fathers and sons, and people who only sound alike (Andre and Andrew Miller, Gordie Roberts and Gordon Roberts of the Wanderers). */
const SAME = `Adrian Plavsic, Adrien Plavsic; Alexei Kovalev, Alex Kovalev; Alexandre Kharitonov, Alexander Kharitonov; Aurèle Joliat, Aurel Joliat; Dave Ellett, David Ellett;
  Dave Logan, David Logan; Dave Shand, David Shand; Dave Steckel, David Steckel; Dmitri Afanasenkov, Dimitri Afanasenkov; Dmitri Kvartalnov, Dimitri Kvartalnov;
  Dmitri Tertyshny, Dimitri Tertyshny; Dmitry Yushkevich, Dmitri Yushkevich; Fern Flaman, Fernie Flaman; George Boucher, Georges Boucher; Gigi Datome, Luigi Datome;
  Glen Brydson, Glenn Brydson; Gord Davidson, Gordon Davidson; Gord Mark, Gordon Mark; Helmut Balderis, Helmuts Balderis; Herbert Vasiljevs, Herberts Vasiļjevs;
  Jack Hamilton, Jackie Hamilton; Jack Schmidt, Jackie Schmidt; Jakob Poeltl, Jakob Pöltl; Jimmy Herbert, Jimmy Herberts; John McCreedy, Johnny McCreedy; John Quilty, Johnny Quilty;
  Josh Brown, Joshua Brown; Josh Ho-Sang, Joshua Ho-Sang; Louis Berlinguette, Louis Berlinquette; Maxim Tsyplakov, Maksim Tsyplakov; Mike McDougal, Mike McDougall;
  Mikkel Boedker, Mikkel Bødker; Mirco Mueller, Mirco Müller; Nikolai Zherdev, Nikolay Zherdev; Olaf Kolzig, Olie Kolzig, Olaf Kölzig; Pavel Torgaev, Pavel Torgayev;
  Pavel Vorobiev, Pavel Vorobyev; Peter Mahovlich, Pete Mahovlich; Pete Maravich, Peter Maravich; Peter Skudra, Pēteris Skudra; Sandis Ozolinsh, Sandis Ozoliņš;
  Sergei Gusev, Sergey Gusev; Steve Kariya, Steven Kariya; Steve Oleksy, Steven Oleksy; Steve Reinprecht, Steven Reinprecht; Sven Baertschi, Sven Bärtschi;
  Viacheslav Butsayev, Vyacheslav Butsayev; Viktor Khryapa, Victor Khryapa; Vinny Prospal, Václav Prospal; Vitaly Vishnevski, Vitaly Vishnevskiy; Walt Buswell, Walter Buswell;
  Wilf Starr, Wilfie Starr`.split(";").map((g) => g.split(",").map((n) => n.trim()));

/** Lists where "Goblins" is just "Goblin" and "Owen's Defence" is "Owen Defense": typing it the other way paid 60 instead of 10.
 *  Not for every list: Afrobeats isn't afrobeat, and The Friend isn't Friends. */
const ONE_THING = new Set(["DND_MONSTERS", "CHESS_OPENINGS"]);
const usual = (n) => key(n.replace(/['’]s\b/g, "").replace(/defence/gi, "defense"));
const singulars = (k) => [[/s$/, ""], [/es$/, ""], [/ies$/, "y"], [/ves$/, "f"], [/men$/, "man"]].filter(([re]) => re.test(k)).map(([re, to]) => k.replace(re, to));

/** The better-ranked name stays on the list and the other one becomes another way to write it. */
export function oneSpelling({ tiers, exact, aliases }, name) {
  const all = new Set([...Object.values(tiers).flat(), ...(exact ?? [])]), gone = new Map();
  if (ONE_THING.has(name)) {
    const first = new Map();
    for (const n of all) if (first.has(usual(n))) gone.set(n, first.get(usual(n))); else first.set(usual(n), n);
    for (const [k, n] of first) { const one = singulars(k).find((x) => x.length > 2 && first.has(x)); if (one) gone.set(n, first.get(one)); }
    for (const [n, to] of gone) if (gone.has(to)) gone.set(n, gone.get(to));
  }
  for (const g of SAME) {
    const [stays, ...rest] = [...all].filter((n) => g.includes(n));
    for (const n of rest) gone.set(n, stays);
  }
  if (!gone.size) return { tiers, ...(exact && { exact }), aliases };
  const left = (l) => l.filter((n) => !gone.has(n)), rare = exact && left(exact);
  return {
    tiers: Object.fromEntries(Object.entries(tiers).map(([t, l]) => [t, left(l)])),
    ...(rare?.length && { exact: rare }),
    aliases: { ...Object.fromEntries(Object.entries(aliases).map(([a, n]) => [a, gone.get(n) ?? n])), ...Object.fromEntries(gone) },
  };
}

export { dictionary, redirectsInto, redirectsOf, wikiRedirects, views, LABEL, byGames, isCommonWord, fetched, byQuantile, wikidata, wordnet, zipf, CACHE, CITY2, F1_YEARS, GENERIC, HEADERS, LINK, WP, aliasMap, api, between, bullets, category, clean, coreName, firstCells, firstLinks, flat, get, key, lastWords, link, named, noParen, pageviews, people, ranked, sleep, sparql, surname, tiered, wikitext, withAliases };

/**
 * Krillion's tier sizes, fitted on 37 of its archive prompts (docs/KRILLION_RESEARCH.md §8): the head barely grows with
 * the list. Wrister ≈ 3.1·n^0.26 (10 at n=100, 18 at 1,000), Snipe ≈ 1.7·n^0.56 (23 at 100, 83 at 1,000), Bar Down is the
 * rest (92-99 % of big lists). Plankton stays hand-picked in prompts.ts. Tiers come in rank order, so this only moves the
 * boundaries down: the tail of an oversized Wrister tier becomes the top of Snipe, and so on. It never promotes.
 */
export function krillionShape(tiers) {
  const n = Object.values(tiers).reduce((a, l) => a + l.length, 0);
  // Small lists (≤ 50) run about 5 Wristers and 8 Snipes in Krillion's archive; the power law fits the bigger ones.
  const out = { ...tiers }, cap = n <= 50 ? { schooler: 5, rare: 8 } : { schooler: Math.round(3.1 * n ** 0.26), rare: Math.round(1.7 * n ** 0.56) };
  for (const [t, next] of [["schooler", "rare"], ["rare", "deep-cut"]]) {
    const l = out[t] ?? [];
    if (l.length <= cap[t]) continue;
    // An A-Z tier has no ranking to cut by, so none of it earns the bigger points: it all moves down, and the famous
    // head comes from the hand tiers in prompts.ts.
    const keep = alphabetical(l) ? 0 : cap[t];
    out[t] = l.slice(0, keep);
    out[next] = [...l.slice(keep), ...(out[next] ?? [])];
  }
  return out;
}
// ponytail: "mostly A-Z" heuristic; a source that ranks should just return its tiers best-first.
const alphabetical = (l) => l.length > 5 && l.slice(1).filter((x, i) => l[i].toLowerCase() <= x.toLowerCase()).length / (l.length - 1) > 0.9;
export const SHAPE_NOTE = "Then cut to Krillion's tier sizes: at most 3.1·n^0.26 Wristers and 1.7·n^0.56 Snipes (5 and 8 for lists of 50 or fewer), the rest Bar Down; an unranked (A-Z) tier that's too big goes down whole (docs/KRILLION_RESEARCH.md).";
