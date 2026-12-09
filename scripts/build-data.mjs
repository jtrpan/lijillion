#!/usr/bin/env node
// `npm run data` rebuilds src/data/rosters.ts from public databases (needs internet, ~3 minutes).
//
// How rarity works (same idea as Krillion, which ranks movie answers by IMDb votes, books by Goodreads
// ratings and words by Linguabase familiarity): every answer is looked up on Wikipedia, and its page
// views over the last 60 days decide its tier. Most-viewed = Plankton, least-viewed = Deep Cut.
// Hand-written answers in prompts.ts always override these tiers.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";

const OUT = new URL("../src/data/rosters.ts", import.meta.url);
const CACHE = new URL("../node_modules/.cache/mattillion-data/", import.meta.url);
const HEADERS = { "User-Agent": "MattillionGiftGame/1.0 (personal project)" };
const WP = "https://en.wikipedia.org/w";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** GET JSON with retries, plus a 1-day disk cache so re-runs don't hammer Wikipedia. */
async function get(url) {
  mkdirSync(CACHE, { recursive: true });
  const file = new URL(createHash("sha1").update(url).digest("hex") + ".json", CACHE);
  if (existsSync(file) && Date.now() - statSync(file).mtimeMs < 864e5) return JSON.parse(readFileSync(file, "utf8"));
  for (let attempt = 1; attempt <= 6; attempt++) {
    await sleep(1000); // Wikipedia rate-limits fast clients; ~1 request/second is polite
    const r = await fetch(url, { headers: HEADERS }).catch(() => null);
    const json = r?.ok ? await r.json().catch(() => null) : null;
    if (json && !json.error) {
      writeFileSync(file, JSON.stringify(json));
      return json;
    }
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

// ── popularity ───────────────────────────────────────────────────────────────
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

/** People with an occupation (Wikidata QID), most sitelinks first, with unique surnames as aliases. */
async function people(occupation, limit, minLinks = 2) {
  const rows = await sparql(`SELECT ?p ?l (MAX(?s) AS ?n) WHERE { ?p wdt:P106 wd:${occupation}; wdt:P31 wd:Q5; wikibase:sitelinks ?s;
    rdfs:label ?l. FILTER(LANG(?l) = "en" && ?s >= ${minLinks}) } GROUP BY ?p ?l ORDER BY DESC(?n) LIMIT ${limit}`);
  return withAliases(rows.map((r) => ({ name: noParen(r.l) })), surname);
}

/**
 * Leaguepedia (lol.fandom.com, the LoL esports wiki's database): everyone who played pro games for these teams
 * (in this role), most games first. Games played = familiarity: Faker's 1,000+ at mid vs a 3-game sub.
 */
async function lolPlayers(teams, role) {
  const where = `SP.Team IN (${teams.map((t) => `'${t}'`).join(",")})` + (role ? ` AND SP.Role='${role}'` : "");
  const d = await get("https://lol.fandom.com/api.php?" + new URLSearchParams({
    action: "cargoquery", format: "json", tables: "ScoreboardPlayers=SP", fields: "SP.Link,COUNT(*)=N",
    where, group_by: "SP.Link", order_by: "N DESC", limit: "500",
  }));
  const rows = d.cargoquery.map((r) => ({ name: noParen(r.title.Link), games: Number(r.title.N) }));
  const top = rows[0]?.games ?? 1;
  const tiers = { schooler: [], rare: [], "deep-cut": [] };
  for (const r of rows) tiers[r.games >= top * 0.25 ? "schooler" : r.games >= top * 0.04 ? "rare" : "deep-cut"].push(r.name);
  return tiers;
}
const T1 = ["T1", "SK Telecom T1", "SK Telecom T1 K", "SK Telecom T1 S", "SK Telecom T1 2", "SK Telecom T1 1"];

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

// ── sources ──────────────────────────────────────────────────────────────────
const SOURCES = {
  async LEAGUE_CHAMPIONS() {
    const [v] = await get("https://ddragon.leagueoflegends.com/api/versions.json");
    const d = await get(`https://ddragon.leagueoflegends.com/cdn/${v}/data/en_US/champion.json`);
    return [`Riot Data Dragon v${v}`, flat("rare", Object.values(d.data).map((c) => c.name))];
  },
  async LEAGUE_ITEMS_WITH_S() {
    const [v] = await get("https://ddragon.leagueoflegends.com/api/versions.json");
    const d = await get(`https://ddragon.leagueoflegends.com/cdn/${v}/data/en_US/item.json`);
    const names = Object.values(d.data).filter((i) => i.maps?.["11"] && i.gold?.purchasable && /'s\b/.test(i.name)).map((i) => i.name);
    return [`Riot Data Dragon v${v}, Summoner's Rift items with 's`, flat("deep-cut", names)];
  },
  async DEADLOCK_HEROES() {
    const heroes = await category("Heroes", "https://deadlock.wiki");
    return ["deadlock.wiki Category:Heroes", flat("deep-cut", heroes.map((h) => h.title).filter((t) => !t.startsWith("Heroes")))];
  },
  async AESPA_SONGS() {
    const t = await wikitext("List of songs recorded by Aespa");
    const songs = t.split("\n").filter((l) => l.startsWith("!") && l.includes('scope="row"'))
      .map((l) => l.split("|").slice(1).join("|").match(/"(.+?)"/)?.[1]).filter(Boolean)
      .map((s) => clean(s.replace(/\[\[(?:[^\]|]+\|)?([^\]]+)\]\]/g, "$1")));
    return ["Wikipedia: List of songs recorded by Aespa", flat("deep-cut", songs)];
  },
  async SENATORS_PLAYERS() {
    // NHL's own stats API: every skater + goalie who played a regular-season game for the Sens, by games played.
    const q = async (kind, name) => {
      const out = [];
      for (let start = 0; ; start += 100) { // the API returns at most 100 rows a page
        const d = await get(`https://api.nhle.com/stats/rest/en/${kind}/summary?isAggregate=true&isGame=false&start=${start}&limit=100&` +
          `sort=${encodeURIComponent('[{"property":"gamesPlayed","direction":"DESC"}]')}&cayenneExp=${encodeURIComponent("franchiseId=30 and gameTypeId=2")}`);
        out.push(...d.data.map((x) => ({ name: x[name], gp: x.gamesPlayed })));
        if (d.data.length < 100) return out;
      }
    };
    const all = [...(await q("skater", "skaterFullName")), ...(await q("goalie", "goalieFullName"))].sort((a, b) => b.gp - a.gp);
    const tiers = { schooler: [], rare: [], "deep-cut": [] };
    for (const p of all) tiers[p.gp >= 300 ? "schooler" : p.gp >= 82 ? "rare" : "deep-cut"].push(p.name); // 82 = one full season
    const aliases = {};
    for (const e of withAliases(all, surname)) for (const al of e.aliases) aliases[al] = e.name;
    return [`NHL stats API: all ${all.length} Senators players, by games played (300+ = Wrister, a season+ = Snipe)`, { ...tiers, aliases }];
  },
  async BLUE_JAYS_PLAYERS() {
    // MLB's own Stats API: every Blue Jay (1977 to now), by games played for Toronto (hitting + pitching, summed per season).
    const gp = new Map();
    for (let y = 1977; y <= new Date().getFullYear(); y++)
      for (const group of ["hitting", "pitching"]) {
        const d = await get(`https://statsapi.mlb.com/api/v1/stats?stats=season&group=${group}&season=${y}&teamId=141&playerPool=ALL&limit=500`);
        for (const x of d.stats[0]?.splits ?? []) gp.set(x.player.fullName, (gp.get(x.player.fullName) ?? 0) + x.stat.gamesPlayed);
      }
    const all = [...gp].map(([name, g]) => ({ name, gp: g })).sort((a, b) => b.gp - a.gp);
    const tiers = { schooler: [], rare: [], "deep-cut": [] };
    for (const p of all) tiers[p.gp >= 500 ? "schooler" : p.gp >= 100 ? "rare" : "deep-cut"].push(p.name);
    const aliases = {};
    for (const e of withAliases(all, surname)) for (const al of e.aliases) aliases[al] = e.name;
    return [`MLB Stats API: all ${all.length} Blue Jays, by games played for Toronto`, { ...tiers, aliases }];
  },

  async PROGRAMMING_LANGUAGES() {
    const langs = bullets(await wikitext("List of programming languages")).filter((l) => !/^(Lists?|Comparison|History) of/.test(l.name));
    return ["Wikipedia: List of programming languages", await tiered(langs, { floor: "rare" })];
  },
  async AI_TERMS() {
    const out = [];
    for (const [, raw] of (await wikitext("Glossary of artificial intelligence")).matchAll(/\{\{term\s*\|(?:term=|1=)?([^}]+)\}\}/g)) {
      const l = link(raw);
      if (!l || l.name.startsWith("Association for")) continue;
      out.push(l);
      const abbr = raw.split("]]").pop().match(/\(([^)]{2,8})\)/)?.[1];
      if (abbr) out.push({ title: l.title, name: abbr.trim() });
    }
    return ["Wikipedia: Glossary of artificial intelligence", await tiered(out)];
  },
  async SPICES_AND_HERBS() {
    const t = await wikitext("List of culinary herbs and spices");
    const out = [];
    for (const line of between(t, "==A==", "==See also").split("\n").filter((l) => /^\*[^*]/.test(l))) {
      const head = line.slice(1).split(/ \(| —| - /)[0];
      const title = link(head)?.title;
      for (const part of clean(head.replace(/\[\[(?:[^\]|]+\|)?([^\]]+)\]\]/g, "$1")).split(/\s*\/\s*|,\s*/)) {
        const name = part.replace(/[[\]]/g, "").trim();
        if (name.length > 2 && name.length < 30 && name[0] === name[0].toUpperCase()) out.push({ title: title ?? name, name });
      }
    }
    return ["Wikipedia: List of culinary herbs and spices", await tiered(out)];
  },
  async OVERWATCH_HEROES() {
    const nav = between(await wikitext("Template:Overwatch"), "group2 = [[Characters", "group3 = Maps");
    const fromNav = bullets(nav);
    const article = between(await wikitext("Characters of the Overwatch franchise"), "==Characters==", "==Notes==");
    let role = "";
    const fromArticle = [];
    for (const l of article.split("\n")) {
      const m = l.match(/^(={3,5})\s*(.+?)\s*={3,5}\s*$/);
      if (!m) continue;
      if (m[1].length === 3) role = m[2];
      else if (/hero/i.test(role)) fromArticle.push({ title: `${m[2]} (Overwatch)`, name: m[2] });
    }
    return ["Wikipedia: Characters of the Overwatch franchise + its navbox", await tiered([...fromNav, ...fromArticle])];
  },
  async TWITCH_STREAMERS() {
    // Everyone (people + VTubers) with a Twitch channel on Wikidata, most familiar first; the handle is an alias.
    const t = await wikitext("List of most-followed Twitch channels");
    const top = [...t.matchAll(/\[https:\/\/www\.twitch\.tv\/\S+ ([^\]]+)\]/g)].map((m) => ({ name: m[1] })).filter((e) => !["Riot Games", "ESLCS", "Fortnite"].includes(e.name));
    const rows = await sparql(`SELECT ?p ?l ?h (MAX(?s) AS ?n) WHERE { ?p wdt:P5797 ?h; wikibase:sitelinks ?s; rdfs:label ?l. FILTER(LANG(?l) = "en")
      # streamer-ish occupations only (pro gamer, YouTuber, Twitch/online streamer, content creator, vlogger, influencer,
      # Internet celebrity, Minecraft YouTuber), or a VTuber/fictional streamer: not every politician with a channel
      { ?p wdt:P106 ?o. VALUES ?o { wd:Q4379701 wd:Q17125263 wd:Q50279140 wd:Q57414145 wd:Q109459317 wd:Q4110598 wd:Q2906862 wd:Q2045208 wd:Q120122399 } }
      UNION { ?p wdt:P31 wd:Q15632617 } } GROUP BY ?p ?l ?h ORDER BY DESC(?n)`);
    const byItem = new Map();
    for (const r of rows) byItem.set(r.p, { name: noParen(r.l), aliases: [...(byItem.get(r.p)?.aliases ?? []), ...(/^\d+$/.test(r.h) ? [] : [r.h])] }); // numeric ids aren't handles
    return ["Wikipedia most-followed Twitch channels + Wikidata streamers/YouTubers/pro gamers with a Twitch channel, by sitelinks", ranked([...top, ...byItem.values()], { schooler: top.length, rare: 400 })];
  },
  async SWIMMERS() {
    return ["Wikidata: swimmers (occupation Q10843402), top 3000 by sitelinks", ranked(await people("Q10843402", 3000, 3))];
  },
  // ── LoL esports (Leaguepedia) ──
  ...Object.fromEntries(["Top", "Jungle", "Mid", "Bot", "Support"].map((role) => [`T1_${role.toUpperCase()}`,
    async () => [`Leaguepedia: every ${role} player in T1/SKT pro games, by games played`, await lolPlayers(T1, role)]])),
  async TSM_PLAYERS() { return ["Leaguepedia: everyone who played a pro game for TSM, by games", await lolPlayers(["TSM", "Team SoloMid"])]; },
  async GENG_PLAYERS() { return ["Leaguepedia: Gen.G and its Samsung/KSV names, by games", await lolPlayers(["Gen.G", "Samsung Galaxy", "Samsung White", "Samsung Blue", "Samsung Ozone", "KSV eSports", "KSV"])]; },
  async FNATIC_PLAYERS() { return ["Leaguepedia: everyone who played a pro game for Fnatic, by games", await lolPlayers(["Fnatic"])]; },
  async C9_PLAYERS() { return ["Leaguepedia: everyone who played a pro game for Cloud9, by games", await lolPlayers(["Cloud9"])]; },
  async G2_PLAYERS() { return ["Leaguepedia: everyone who played a pro game for G2 (and Gamers2), by games", await lolPlayers(["G2 Esports", "Gamers2"])]; },
  async OTTAWA_NEIGHBOURHOODS() {
    const t = await wikitext("List of neighbourhoods in Ottawa");
    const list = bullets(between(t, "==Old City of Ottawa==", "==See also")).map((e) => ({ ...e, name: e.name.replace(/,\s*Ontario$/, "") }));
    return ["Wikipedia: List of neighbourhoods in Ottawa", await tiered(list)];
  },
  // ── sports ──
  async NHL_TEAMS() {
    return ["Wikipedia: Category:National Hockey League teams", await tiered(withAliases((await category("National Hockey League teams")).filter((t) => t.title !== "Arizona Coyotes"), lastWords))];
  },
  async MLB_TEAMS() {
    return ["Wikipedia: Category:Major League Baseball teams", await tiered(withAliases(await category("Major League Baseball teams"), lastWords))];
  },
  async NBA_TEAMS() {
    return ["the 30 NBA teams, ranked by Wikipedia views", await tiered(withAliases(named(["Atlanta Hawks", "Boston Celtics", "Brooklyn Nets", "Charlotte Hornets", "Chicago Bulls",
      "Cleveland Cavaliers", "Dallas Mavericks", "Denver Nuggets", "Detroit Pistons", "Golden State Warriors", "Houston Rockets", "Indiana Pacers", "Los Angeles Clippers",
      "Los Angeles Lakers", "Memphis Grizzlies", "Miami Heat", "Milwaukee Bucks", "Minnesota Timberwolves", "New Orleans Pelicans", "New York Knicks", "Oklahoma City Thunder",
      "Orlando Magic", "Philadelphia 76ers", "Phoenix Suns", "Portland Trail Blazers", "Sacramento Kings", "San Antonio Spurs", "Toronto Raptors", "Utah Jazz", "Washington Wizards"]), lastWords))];
  },
  async NFL_TEAMS() {
    return ["the 32 NFL teams, ranked by Wikipedia views", await tiered(withAliases(named(["Arizona Cardinals", "Atlanta Falcons", "Baltimore Ravens", "Buffalo Bills", "Carolina Panthers",
      "Chicago Bears", "Cincinnati Bengals", "Cleveland Browns", "Dallas Cowboys", "Denver Broncos", "Detroit Lions", "Green Bay Packers", "Houston Texans", "Indianapolis Colts",
      "Jacksonville Jaguars", "Kansas City Chiefs", "Las Vegas Raiders", "Los Angeles Chargers", "Los Angeles Rams", "Miami Dolphins", "Minnesota Vikings", "New England Patriots",
      "New Orleans Saints", "New York Giants", "New York Jets", "Philadelphia Eagles", "Pittsburgh Steelers", "San Francisco 49ers", "Seattle Seahawks", "Tampa Bay Buccaneers",
      "Tennessee Titans", "Washington Commanders"]), lastWords))];
  },
  // F1 from 2019 on only (Matt knows the Drive to Survive era). Jolpica = the Ergast F1 database. Tiers come from the data.
  async F1_GP_WINNERS() {
    const wins = new Map();
    for (const y of F1_YEARS()) for (const r of (await get(`https://api.jolpi.ca/ergast/f1/${y}/results/1/?limit=100`)).MRData.RaceTable.Races) {
      const d = r.Results[0].Driver, name = `${d.givenName} ${d.familyName}`;
      wins.set(name, (wins.get(name) ?? 0) + 1);
    }
    const tiers = { schooler: [], rare: [], "deep-cut": [] };
    for (const [name, n] of wins) tiers[n >= 10 ? "schooler" : n >= 3 ? "rare" : "deep-cut"].push(name);
    return [`Jolpica F1 API: every Grand Prix winner since ${F1_YEARS()[0]}, by wins`, { ...tiers, aliases: aliasMap(withAliases([...wins.keys()].map((name) => ({ name })), surname)) }];
  },
  async F1_CONSTRUCTORS() {
    const seasons = new Map(), years = F1_YEARS();
    for (const y of years) for (const c of (await get(`https://api.jolpi.ca/ergast/f1/${y}/constructors/?limit=100`)).MRData.ConstructorTable.Constructors)
      seasons.set(c.name, [...(seasons.get(c.name) ?? []), y]);
    const last = Math.max(...[...seasons.values()].flat());
    const tiers = { schooler: [], rare: [] }; // still racing = Wrister; an old name (Toro Rosso, Racing Point) = Snipe
    for (const [name, ys] of seasons) tiers[ys.includes(last) ? "schooler" : "rare"].push(name);
    const aliases = {};
    for (const name of seasons.keys()) for (const al of coreName(name)) if (al !== name && al.length * 2 >= name.length) aliases[al] = name; // not "Point"
    return [`Jolpica F1 API: every F1 team since ${years[0]}`, { ...tiers, aliases }];
  },
  async F1_CIRCUITS() {
    // City/area names ("Sochi", "Monza") are aliases. Tier by how many races the track held since 2019.
    const races = new Map(), info = new Map();
    for (const y of F1_YEARS()) for (const r of (await get(`https://api.jolpi.ca/ergast/f1/${y}/races/?limit=100`)).MRData.RaceTable.Races) {
      races.set(r.Circuit.circuitName, (races.get(r.Circuit.circuitName) ?? 0) + 1); info.set(r.Circuit.circuitName, r.Circuit);
    }
    const tiers = { schooler: [], rare: [], "deep-cut": [] }, aliases = {};
    for (const [name, n] of races) {
      tiers[n >= 6 ? "schooler" : n >= 2 ? "rare" : "deep-cut"].push(name);
      for (const al of [info.get(name).Location.locality, ...coreName(name)]) if (al && al !== name) aliases[al] = name;
    }
    return [`Jolpica F1 API: every circuit raced since ${F1_YEARS()[0]}, by races held`, { ...tiers, aliases }];
  },
  // ── geography & Canada ──
  // Country lists hardly ever change, so they live here (restcountries' free API was retired in 2026). Popularity still comes from Wikipedia.
  ...Object.fromEntries(Object.entries({
    AFRICA: "Algeria,Angola,Benin,Botswana,Burkina Faso,Burundi,Cameroon,Cape Verde,Central African Republic,Chad,Comoros,Republic of the Congo,Democratic Republic of the Congo=DR Congo,Djibouti,Egypt,Equatorial Guinea,Eritrea,Eswatini,Ethiopia,Gabon,The Gambia=Gambia,Ghana,Guinea,Guinea-Bissau,Ivory Coast,Kenya,Lesotho,Liberia,Libya,Madagascar,Malawi,Mali,Mauritania,Mauritius,Morocco,Mozambique,Namibia,Niger,Nigeria,Rwanda,São Tomé and Príncipe,Senegal,Seychelles,Sierra Leone,Somalia,South Africa,South Sudan,Sudan,Tanzania,Togo,Tunisia,Uganda,Zambia,Zimbabwe",
    ASIA: "Afghanistan,Armenia,Azerbaijan,Bahrain,Bangladesh,Bhutan,Brunei,Cambodia,China,Cyprus,Georgia (country)=Georgia,India,Indonesia,Iran,Iraq,Israel,Japan,Jordan,Kazakhstan,Kuwait,Kyrgyzstan,Laos,Lebanon,Malaysia,Maldives,Mongolia,Myanmar,Nepal,North Korea,Oman,Pakistan,Philippines,Qatar,Russia,Saudi Arabia,Singapore,South Korea,Sri Lanka,Syria,Tajikistan,Thailand,Timor-Leste,Turkey,Turkmenistan,United Arab Emirates,Uzbekistan,Vietnam,Yemen,Egypt",
    EUROPE: "Albania,Andorra,Austria,Belarus,Belgium,Bosnia and Herzegovina,Bulgaria,Croatia,Cyprus,Czech Republic=Czechia,Denmark,Estonia,Finland,France,Germany,Greece,Hungary,Iceland,Republic of Ireland=Ireland,Italy,Latvia,Liechtenstein,Lithuania,Luxembourg,Malta,Moldova,Monaco,Montenegro,Netherlands,North Macedonia,Norway,Poland,Portugal,Romania,Russia,San Marino,Serbia,Slovakia,Slovenia,Spain,Sweden,Switzerland,Ukraine,United Kingdom,Turkey,Georgia (country)=Georgia,Armenia,Azerbaijan,Kazakhstan,England,Scotland,Wales,Northern Ireland",
    SOUTH_AMERICA: "Argentina,Bolivia,Brazil,Chile,Colombia,Ecuador,Guyana,Paraguay,Peru,Suriname,Uruguay,Venezuela",
  }).map(([continent, csv]) => [`COUNTRIES_${continent}`, async () => {
    const ALT = { Czechia: ["Czech Republic"], "Ivory Coast": ["Côte d'Ivoire"], "DR Congo": ["Democratic Republic of the Congo", "Congo-Kinshasa"],
      "Republic of the Congo": ["Congo", "Congo-Brazzaville"], Eswatini: ["Swaziland"], Myanmar: ["Burma"], "Timor-Leste": ["East Timor"], "Cape Verde": ["Cabo Verde"],
      "North Macedonia": ["Macedonia"], "United Kingdom": ["UK", "Great Britain", "Britain"], "United Arab Emirates": ["UAE"], Turkey: ["Türkiye"],
      "South Korea": ["Korea"], Netherlands: ["Holland"], Gambia: ["The Gambia"], "São Tomé and Príncipe": ["Sao Tome and Principe", "São Tomé"] };
    const list = csv.split(",").map((x) => { const [title, name = title] = x.split("="); return { title, name, aliases: ALT[name] ?? [] }; });
    return [`${continent.replace("_", " ").toLowerCase()}: UN members (+ transcontinental), ranked by Wikipedia views`, await tiered(list)];
  }])),
  async CANADA_PROVINCES() {
    return ["the 13 provinces & territories, ranked by Wikipedia views", await tiered(named(["Ontario", "Quebec", "British Columbia", "Alberta", "Manitoba", "Saskatchewan",
      "Nova Scotia", "New Brunswick", "Newfoundland and Labrador", "Prince Edward Island", "Yukon", "Northwest Territories", "Nunavut"]))];
  },
  async CANADA_PMS() {
    const pms = (await wikitext("List of prime ministers of Canada")).split("\n").filter((l) => /^\|\s*name\s*=/.test(l)).map(link).filter(Boolean);
    return ["Wikipedia: List of prime ministers of Canada", await tiered(withAliases(pms, surname))];
  },
  // ── tech, games, food ──
  async LINUX_DISTROS() {
    const d = (await category("Linux distributions")).filter((x) => !/^(Comparison|List) of|^Linux distribution$/.test(x.title));
    return ["Wikipedia: Category:Linux distributions", await tiered(d)];
  },
  async KPOP_GIRL_GROUPS() {
    return ["Wikipedia: Category:South Korean girl groups", await tiered((await category("South Korean girl groups")).filter((g) => !g.title.startsWith("List of")))];
  },
  async PASTA_SHAPES() {
    const rows = (await wikitext("List of pasta")).split("\n").filter((l) => /^!\s*scope="row"/.test(l)).map(link).filter(Boolean);
    return ["Wikipedia: List of pasta", await tiered(rows)];
  },
  // ── batch 3 ──
  async DND_SPELLS() {
    const d = await get("https://api.open5e.com/v1/spells/?document__slug=wotc-srd&limit=500");
    return ["D&D 5e SRD (the free official rules) via open5e.com", flat("rare", d.results.map((s) => s.name))];
  },
  async DND_MONSTERS() {
    const d = await get("https://api.open5e.com/v1/monsters/?document__slug=wotc-srd&limit=500");
    return ["D&D 5e SRD (the free official rules) via open5e.com", flat("rare", d.results.map((m) => m.name))];
  },
  async DESTINY_EXOTICS() {
    const w = await category("Exotic weapons", "https://www.destinypedia.com");
    return ["Destinypedia Category:Exotic weapons", flat("rare", w.map((x) => x.name).filter((n) => !/\(\(|Adept|Timelost|Harrowed/.test(n)))];
  },
  async HEARTHSTONE_SETS() {
    const e = await category("Expansions", "https://hearthstone.wiki.gg");
    return ["hearthstone.wiki.gg Category:Expansions", flat("rare", e.map((x) => x.name).filter((n) => n !== "Expansion"))];
  },
  async JAPANESE_DISHES() {
    const NOT_JAPANESE = new Set(["Pan", "Ice cream", "Pizza", "Monosodium glutamate"]);
    const d = firstLinks(await wikitext("List of Japanese dishes")).filter((x) => /^[A-ZŌÚÉ]/.test(x.name) && !/^(List|Japanese|Rice|Category)/.test(x.name) && !NOT_JAPANESE.has(x.name));
    return ["Wikipedia: List of Japanese dishes", await tiered(d)];
  },
  async KOREAN_DISHES() {
    const d = firstLinks(await wikitext("List of Korean dishes")).filter((x) => /^[A-Z]/.test(x.name) && !/^(List|Korean|Category)/.test(x.name));
    return ["Wikipedia: List of Korean dishes", await tiered(d)];
  },
  async KITCHEN_UTENSILS() {
    const rows = firstCells(await wikitext("List of food preparation utensils")).filter((u) => /^[A-Z]/.test(u.name) && !/px|alt=/.test(u.name));
    return ["Wikipedia: List of food preparation utensils", await tiered(rows)];
  },
  async US_STATES() {
    const csv = "Alabama,Alaska,Arizona,Arkansas,California,Colorado,Connecticut,Delaware,Florida,Georgia (U.S. state)=Georgia,Hawaii,Idaho,Illinois,Indiana,Iowa,Kansas,Kentucky,Louisiana,Maine,Maryland,Massachusetts,Michigan,Minnesota,Mississippi,Missouri,Montana,Nebraska,Nevada,New Hampshire,New Jersey,New Mexico,New York (state)=New York,North Carolina,North Dakota,Ohio,Oklahoma,Oregon,Pennsylvania,Rhode Island,South Carolina,South Dakota,Tennessee,Texas,Utah,Vermont,Virginia,Washington (state)=Washington,West Virginia,Wisconsin,Wyoming";
    return ["the 50 US states, ranked by Wikipedia views", await tiered(csv.split(",").map((x) => { const [title, name = title] = x.split("="); return { title, name }; }))];
  },
  async CANADIAN_CITIES() {
    // Wikidata: every Canadian municipality with 5,000+ people (not regions/counties), biggest first.
    const rows = await sparql(`SELECT ?l (MAX(?pop) AS ?p) WHERE { ?c wdt:P17 wd:Q16; wdt:P31/wdt:P279* wd:Q15284; wdt:P1082 ?pop;
      rdfs:label ?l. FILTER(LANG(?l) = "en" && ?pop >= 5000) } GROUP BY ?l ORDER BY DESC(?p)`);
    const names = rows.map((r) => r.l.replace(/^(City|Town|Township|Municipality|Village) of /, "").replace(/,.*$/, ""))
      .filter((n) => !/Regional|District|County|Region|United Counties|Division/.test(n));
    return [`Wikidata: ${names.length} Canadian municipalities with 5,000+ people, biggest first`, ranked(names.map((name) => ({ name })), { schooler: 25, rare: 100 })];
  },
  // ponytail: Wikipedia food tables (burgers, dim sum, Thai, Vietnamese) parse too noisily; those stay hand lists.
  async HOCKEY_TERMS() {
    const t = await wikitext("Glossary of ice hockey terms");
    const names = [...t.matchAll(/\{\{term\|(?:1=)?(.+?)\}\}/g)]
      .map((m) => noParen(m[1].split("|content=")[0].replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, "$1").replace(/[\[\]]/g, "")).trim());
    return ["Wikipedia: Glossary of ice hockey terms", flat("schooler", names)];
  },


};

// ── main ─────────────────────────────────────────────────────────────────────
// `node scripts/build-data.mjs NHL_TEAMS PASTA_SHAPES` = dry run of just those (prints, writes nothing).
const only = process.argv.slice(2);
let out = `// GENERATED by \`npm run data\` on ${new Date().toISOString().slice(0, 10)}. Don't edit by hand: hand-tier answers in prompts.ts instead (they always win).\n`;
out += `// Tiers come from Wikipedia page views (last 60 days): most-viewed = Plankton, least = Deep Cut.\nimport type { Tiered } from "./prompts.ts";\n\n`;
for (const [name, fn] of Object.entries(SOURCES)) {
  if (only.length && !only.includes(name)) continue;
  process.stdout.write(`${name}… `);
  const [source, tiers] = await fn();
  const counts = Object.entries(tiers).map(([t, l]) => `${t} ${l.length ?? Object.keys(l).length}`).join(", ");
  console.log(counts);
  if (only.length) for (const [t, l] of Object.entries(tiers)) console.log(`   ${t}: ${(Array.isArray(l) ? l : Object.entries(l).map((x) => x.join("→"))).slice(0, 14).join(" · ")}`);
  out += `/** ${source} · ${counts} */\nexport const ${name}: Tiered = ${JSON.stringify(tiers)};\n\n`;
}
if (only.length) process.exit(0);
writeFileSync(OUT, out);
console.log(`wrote ${OUT.pathname}`);
