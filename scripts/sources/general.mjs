// General-knowledge and sports lists from Wikidata. Familiarity = sitelinks (how many language Wikipedias cover it).
import { byGames, byQuantile, onlyOne, wikiNicks, category, get, isCommonWord, key, noParen, surname, wikidata, wikiRedirects, wikitext } from "../lib.mjs";
const WP = "https://en.wikipedia.org/w";
import { castOf } from "./wikis.mjs";

const SRC = "Wikidata (query.wikidata.org)";
/** One Wikidata list: `where` binds ?item; use `complete` to retain zero-sitelink items; `cuts` as in byQuantile. */
/** Every game on Steam: github.com/jsnli/steamappidlist (daily dump of Steam's IStoreService/GetAppList, games only). */
/** Every character in the books: An API of Ice and Fire (anapioficeandfire.com), with the books' own epithets as aliases
 *  ("Moon Boy", "Strong Belwas"; unnamed ones go by their epithet). */
const iceAndFire = async () => {
  const entries = [];
  for (let page = 1; ; page++) {
    const d = await get(`https://anapioficeandfire.com/api/characters?page=${page}&pageSize=50`);
    for (const c of d) { const al = c.aliases.filter(Boolean), name = c.name || al.shift(); if (name) entries.push({ name, aliases: al, score: 0, epithet: !c.name }); }
    if (d.length < 50) return { entries, source: "An API of Ice and Fire (anapioficeandfire.com): every character in the books" };
  }
};
/** Several `more` sources for one wd() list. */
const moreOf = (...fs) => async () => { const r = await Promise.all(fs.map((f) => f())); return { entries: r.flatMap((x) => x.entries), source: r.map((x) => x.source).join(" + ") }; };

// Every NBA player: the NBA stats API's player index, as shipped in the nba_api project (swar/nba_api static data).
async function nbaPlayers() {
  const py = await get("https://raw.githubusercontent.com/swar/nba_api/master/src/nba_api/stats/library/data.py", { text: true });
  const block = py.slice(py.indexOf("players = ["), py.indexOf("wnba_players = ["));
  const names = [...block.matchAll(/^\s*\[\d+, "(?:[^"\\]|\\.)*", "(?:[^"\\]|\\.)*", "((?:[^"\\]|\\.)+)", (?:True|False)\]/gm)].map((m) => m[1]);
  return { entries: [...new Set(names)].map((name) => ({ name, aliases: [], score: 0, desc: "" })) };
}
async function steamGames() {
  const apps = await get("https://raw.githubusercontent.com/jsnli/steamappidlist/master/data/games_appid.json");
  const junk = /\b(playtest|dedicated server|test server|soundtrack|benchmark|sdk)\b|\bdemo\s*\)?$/i;
  const names = [...new Set(apps.map((a) => a.name.replace(/[™®©]/g, "").replace(/\s+/g, " ").trim()).filter((n) => n && key(n) && key(n) !== "undefined" && !junk.test(n)))];
  return { source: "Steam IStoreService app list (github.com/jsnli/steamappidlist): games only", entries: names.map((name) => ({ name, aliases: [], score: 0, desc: "" })) };
}

function foldDuplicates(entries) {
  const owner = new Map();
  for (const e of entries) for (const a of e.aliases) if (!(owner.get(key(a))?.score >= e.score)) owner.set(key(a), e);
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i], f = owner.get(key(e.name));
    if (!f || f === e || e.score > 5 || f.score < 5 * Math.max(e.score, 1)) continue;
    f.aliases.push(...e.aliases);
    entries.splice(i, 1);
  }
}
/** Wikidata items filed under a food or game class that aren't one (museum pieces, overview articles, companies). */
const JUNK = /^(Cookbook|Category|Template|List of)\b|^Louis XVI|^Eucharist|basket S\.|papyrus|^parbaking$|bread crumbs|official cocktail type|cocktail variations|iced tea variations|Cheese Company|^Cheese in |^cheese horses$|^Chessboard and|console generations|hardware clone/i;
const isJunk = (e) => JUNK.test(e.name);
const wd = (what, where, { min = 1, complete = false, cuts = { plankton: 0 }, aliasLangs = ["en"], shortForms, strip, people, first, role, plainWords = !people, more, drop } = {}) => async () => {
  const { entries, query } = await wikidata(where, { min, complete, aliasLangs });
  // `more`: entries from a second source for what Wikidata lacks; score 0 puts them in Bar Down, and Wikidata's copy wins.
  if (drop) for (let i = entries.length - 1; i >= 0; i--) if (drop(entries[i])) entries.splice(i, 1);
  const extra = more ? await more() : null;
  if (extra) for (const e of extra.entries) entries.push(e); // not push(...): 200k Steam games overflow the stack
  // People: the English Wikipedia title is the name (labels get vandalised), the label stays as an alias.
  if (people) for (const e of entries) if (e.title && e.title !== e.name) { e.aliases.push(e.name); e.name = e.title; }
  // Sitelinks measure fame, not fame FOR THIS: George VI played Wimbledon, Keanu Reeves plays bass. Anyone whose
  // description doesn't say the role ("Italian footballer") still counts, but drops to the bottom of the ranking.
  // Only the first thing they're known for counts: "Italian actor and swimmer" isn't a swimmer first.
  if (role) for (const e of entries) if (!role.test(e.desc.split(/,| and | who /)[0])) e.score = 0;
  // "Persian cat" → also "Persian"
  if (strip) for (const e of entries) for (const n of [e.name, ...e.aliases]) if (strip.test(n)) e.aliases.push(n.replace(strip, ""));
  // Wikidata has obscure duplicates named after a famous item's nickname ("SNES", "PS1", "Family Computer" next to the
  // real ones). The duplicate would take the nickname and make it Bar Down: fold it into the famous item.
  if (!people) foldDuplicates(entries);
  // Wikidata alt labels that are ordinary words ("Billy" for Muggsy Bogues, "A'dam" → "Adam", "Mount Austin" → "Austin")
  // are junk for people and places. Names stay: "Daniel" the mountain is a real one.
  if (plainWords === false) for (const e of entries) e.aliases = e.aliases.filter((a) => !isCommonWord(key(a)));
  // (not for an epithet: "The Last Dragon" isn't anyone's surname Dragon)
  if (people) for (const e of entries) if (!e.epithet) e.aliases.push(...surname(e.name)); // shared surnames are dropped by byQuantile
  // "Homer Simpson" → Homer, unless the first word is a title (`first` matches it): "Mr. Burns", "Chief Wiggum"
  if (first) for (const e of entries) { const [w, ...rest] = e.name.split(" "); if (rest.length && !e.epithet && !first.test(w)) e.aliases.push(w); }
  const how = role ? `, ranked by sitelinks among those whose description says ${role} (the rest are Bar Down)` : ", ranked by sitelinks";
  return { source: `${SRC}: ${entries.length - (extra?.entries.length ?? 0)} ${what}${how}${extra ? ` + ${extra.source}` : ""}`, query, ...byQuantile(entries, { cuts, shortForms }) };
};
/** Every QB in nflverse's player file (github.com/nflverse/nflverse-data, players release) with an NFL season. */
async function nflverseQBs() {
  const NFLVERSE = "https://github.com/nflverse/nflverse-data/releases/download/players/players.csv";
  const [head, ...lines] = (await get(NFLVERSE, { text: true })).trim().split("\n");
  const cells = (l) => [...l.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)].map((m) => m[1].replace(/^"|"$/g, "")); // quoted URLs hold commas
  const h = cells(head), col = (n) => h.indexOf(n);
  const qbs = lines.map(cells).filter((c) => c[col("position")] === "QB" && c[col("last_season")]).map((c) => c[col("display_name")]);
  return { source: `nflverse players.csv (${NFLVERSE.replace("https://", "")}): ${qbs.length} QBs with an NFL season`,
    entries: qbs.map((name) => ({ name, aliases: [], score: 0, desc: "American football quarterback" })) };
}
// "Current" = no end date on the statement.
const now = () => "FILTER NOT EXISTS { ?st pq:P582 [] }";
const SOVEREIGN = "?country wdt:P31 wd:Q3624078. FILTER NOT EXISTS { ?country wdt:P576 [] }";

export default {
  WORLD_CAPITALS: wd("capitals of sovereign states", `${SOVEREIGN} ?country p:P36 ?st. ?st ps:P36 ?item. ${now()}`, { cuts: { plankton: 0, schooler: 0.25, rare: 0.6 }, plainWords: false }),
  WORLD_COUNTRIES: wd("sovereign states", `?item wdt:P31 wd:Q3624078. FILTER NOT EXISTS { ?item wdt:P576 [] }`, { cuts: { plankton: 0, schooler: 0.25, rare: 0.6 }, shortForms: "nicknames" }),
  // Pomeranian is filed as a "dog variety".
  DOG_BREEDS: wd("dog breeds (Q39367) and dog varieties (Q15852455)", "{ ?item wdt:P31 wd:Q39367 } UNION { ?item wdt:P31 wd:Q15852455 } UNION { ?item wdt:P279 wd:Q39367 }", { min: 3, strip: / dog$/i }),
  CAT_BREEDS: wd("cat breeds (Q43577)", "?item wdt:P31 wd:Q43577.", { min: 2, strip: / cat$/i }),
  US_STATE_CAPITALS: wd("capitals of US states", "?state wdt:P31 wd:Q35657; p:P36 ?st. ?st ps:P36 ?item. FILTER NOT EXISTS { ?st pq:P582 [] }",
    { cuts: { plankton: 0, schooler: 0.3, rare: 0.7 }, plainWords: false, strip: /,.*$/ }),
  DINOSAURS: wd("dinosaur genera (rank genus, extinct, under Dinosauria Q430)",
    "?item wdt:P31 wd:Q23038290; wdt:P105 wd:Q34740; wdt:P171+ wd:Q430.", { min: 15, cuts: { plankton: 0, schooler: 0.06, rare: 0.25 } }),
  // Lute and erhu are instances of "musical instrument", lyre is 4 subclass levels down.
  INSTRUMENTS: wd("musical instruments (type of musical instrument Q110295396, instance of Q34379, or subclass of it up to 4 levels) with 8+ sitelinks",
    "{ ?item wdt:P31 wd:Q110295396 } UNION { ?item wdt:P31 wd:Q34379 } UNION { ?item wdt:P279/wdt:P279?/wdt:P279?/wdt:P279? wd:Q34379 }", { min: 8, cuts: { plankton: 0, schooler: 0.12, rare: 0.4 } }),
  // American football and snooker aren't direct instances of "sport": take one class level more, and sports disciplines.
  SPORTS: wd("sports (instances of sport Q349 or a subclass of it, type of sport Q31629, sports discipline Q2312410, subclasses of sport) with 10+ sitelinks",
    "{ ?item wdt:P31/wdt:P279? wd:Q349 } UNION { ?item wdt:P31 wd:Q31629 } UNION { ?item wdt:P31 wd:Q2312410 } UNION { ?item wdt:P279 wd:Q349 }",
    { min: 10, cuts: { plankton: 0, schooler: 0.15, rare: 0.45 } }),
  // Carcassonne, Dixit and Hive are filed as "tabletop game", Shogi as "chess variant", Reversi as "game on cell board".
  BOARD_GAMES: wd("board games (instances of board game Q131436, tabletop game Q3244175, abstract strategy game Q573573, chess variant Q299191 or game on cell board Q18703581)",
    "?item wdt:P31 ?c. VALUES ?c { wd:Q131436 wd:Q3244175 wd:Q573573 wd:Q299191 wd:Q18703581 }", { min: 1, drop: isJunk, cuts: { plankton: 0, schooler: 0.15, rare: 0.45 } }),
  CONSOLES: wd("video game consoles (instance or subclass of home Q17589470 / handheld Q941818 console, or console model Q56682555/Q115187350, or plain video game console Q8076: Ouya, Atari Jaguar)",
    "?item wdt:P31|wdt:P279 ?c. VALUES ?c { wd:Q17589470 wd:Q941818 wd:Q56682555 wd:Q115187350 wd:Q8076 }", { min: 1, cuts: { plankton: 0, schooler: 0.15, rare: 0.45 }, drop: (e) => e.name === "Atari" || isJunk(e) }),
  GREEK_GODS: wd("all labeled Greek deity class members (Q22989102 and subclasses; no sitelink cutoff)", "?item wdt:P31/wdt:P279* wd:Q22989102.", { complete: true, cuts: { plankton: 0, schooler: 0.15, rare: 0.45 } }),
  NORSE_GODS: wd("all labeled Norse deity class members plus Norse gods identified in the broader mythical-character class (no sitelink cutoff)",
    "{ ?item wdt:P31/wdt:P279* wd:Q16513881 } UNION { ?item wdt:P31 wd:Q170358 } UNION { ?item wdt:P31/wdt:P279* wd:Q16513904; schema:description ?desc. FILTER(LANG(?desc) = \"en\" && REGEX(LCASE(STR(?desc)), \"norse .*(god|goddess|godess|deity)\")) }",
    { complete: true, cuts: { plankton: 0, schooler: 0.2, rare: 0.5 } }),
  WEB_BROWSERS: wd("web browsers (Q6368 and subclasses), all Wikidata sitelink counts", "?item wdt:P31/wdt:P279* wd:Q6368.", { min: 1, cuts: { plankton: 0, schooler: 0.12, rare: 0.4 }, strip: / browser$/i }),
  SOCIAL_APPS: wd("social networking services (Q3220391), social media (Q202833), and instant messaging clients (Q2462003), all Wikidata sitelink counts", "{ ?item wdt:P31 wd:Q3220391 } UNION { ?item wdt:P31 wd:Q202833 } UNION { ?item wdt:P31 wd:Q2462003 }", { min: 1, cuts: { plankton: 0, schooler: 0.12, rare: 0.4 } }),
  // The Hudson, Ohio and Fraser are filed under subclasses of river (2,047 → 4,603 with them).
  RIVERS: wd("rivers (Q4022 and subclasses) with 10+ sitelinks", "?item wdt:P31/wdt:P279* wd:Q4022.", { min: 10, cuts: { plankton: 0, schooler: 0.15, rare: 0.45 }, plainWords: false }),
  MOUNTAINS: wd("mountains (Q8502) with 15+ sitelinks", "?item wdt:P31 wd:Q8502.", { min: 15, cuts: { plankton: 0, schooler: 0.15, rare: 0.45 }, plainWords: false, strip: /^Mount /}),
  VOLCANOES: wd("volcanoes (Q8072 and subclasses, any depth) with 10+ sitelinks", "?item wdt:P31/wdt:P279* wd:Q8072.", { min: 10, cuts: { plankton: 0, schooler: 0.15, rare: 0.45 }, plainWords: false, strip: /^Mount /}),
  CHEESES: wd("all labeled cheeses (subclass or instance of cheese Q10943, any depth)", "{ ?item wdt:P279+ wd:Q10943 } UNION { ?item wdt:P31/wdt:P279* wd:Q10943 }",
    { min: 1, drop: isJunk, cuts: { plankton: 0, schooler: 0.12, rare: 0.4 }, strip: / (cheese|PDO|PGI)$/i }),
  // "Any mixed drink" (the hint): + Wikipedia's non-alcoholic mixed drinks (Shirley Temple, Roy Rogers, Arnold Palmer; not
  // smoothies, brands or "Mocktail" itself) and IBA cocktails, with Wikipedia's redirects to them, section redirects too
  // (Frozen margarita, Long Beach Iced Tea, Dirty Shirley). Category:Mixed drinks was too wide (Ayahuasca, Lean, Shot).
  COCKTAILS: async () => {
    const r = await wd("all labeled cocktails (instance or subclass of cocktail Q134768, any depth)", "{ ?item wdt:P279+ wd:Q134768 } UNION { ?item wdt:P31/wdt:P279* wd:Q134768 }",
      { min: 1, drop: isJunk, cuts: { plankton: 0, schooler: 0.12, rare: 0.4 } })();
    const names = new Map(Object.values(r.tiers).flat().map((n) => [key(n), n]));
    const wp = (await Promise.all(["Non-alcoholic mixed drinks", "IBA official cocktails"].map((c) => category(c, WP)))).flat().map((p) => p.title)
      .filter((t) => !/^(List|Glossary|Outline) of|^(Smoothie|Seedlip|Mocktail|Red bean ice|IBA Tiki)$/.test(t));
    for (const t of wp) if (!names.has(key(noParen(t)))) { (r.tiers["deep-cut"] ??= []).push(noParen(t)); names.set(key(noParen(t)), noParen(t)); }
    for (const [a, t] of Object.entries(await wikiRedirects(wp, WP, /^(Mixed drink|Cocktails?|Hibiscus|Bradford|Dean Lyder|Moose can|Emergency protocol \d+)$|glass$|mug$|^List of|variations$| mix$/i, { fragments: true })))
      if (names.has(key(t)) && !names.has(key(a)) && !r.aliases[a]) r.aliases[a] = names.get(key(t));
    return { ...r, source: `${r.source} + Wikipedia: Category:Non-alcoholic mixed drinks, IBA official cocktails, and redirects to them` };
  },
  BREADS: wd("all labeled breads (instance or subclass of bread Q7802, any depth)", "{ ?item wdt:P279+ wd:Q7802 } UNION { ?item wdt:P31/wdt:P279* wd:Q7802 }",
    { min: 1, drop: isJunk, cuts: { plankton: 0, schooler: 0.12, rare: 0.4 }, strip: / bread$/i }),
  NINTENDO_GAMES: wd("video games published by Nintendo (Q8093)", "?item wdt:P31 wd:Q7889; wdt:P123 wd:Q8093.", { min: 1, cuts: { plankton: 0, schooler: 0.12, rare: 0.4 } }),
  GTA_GAMES: wd("released Grand Theft Auto games, add-ons and collections (part of the series)", '?item wdt:P179/wdt:P179? ?s. ?s rdfs:label "Grand Theft Auto"@en.',
    { complete: true, drop: (e) => e.score === 0 || /cancel|minigame|preview special|website/i.test(e.desc) }),
  VALVE_GAMES: wd("video games developed or published by Valve (Q193559)", "?item wdt:P31 wd:Q7889. { ?item wdt:P178 wd:Q193559 } UNION { ?item wdt:P123 wd:Q193559 }", { min: 1, cuts: { plankton: 0, schooler: 0.3, rare: 0.65 } }),
  // Everything Wikidata places in Ottawa (or a place inside it) that a person could visit: buildings, museums, parks,
  // monuments, venues, bridges, streets, neighbourhoods... ranked by sitelinks.
  OTTAWA_PLACES: wd("places in Ottawa (located in Q1930 or inside it), not people or events (Gatineau is a trap in the prompt)",
    "?item wdt:P131+ wd:Q1930. FILTER NOT EXISTS { ?item wdt:P31 wd:Q5 } FILTER NOT EXISTS { ?item wdt:P585 [] } FILTER NOT EXISTS { ?item wdt:P580 []; wdt:P582 [] }",
    { min: 1, cuts: { plankton: 0, schooler: 0.02, rare: 0.1 } }),
  // Every game (James): Wikidata's video games for fame and the console/mobile/old ones, plus every game on Steam (a daily
  // mirror of Steam's own IStoreService app list, games only, adult games included) at Bar Down.
  VIDEO_GAMES: wd("video games (Q7889) + every Steam game", "?item wdt:P31 wd:Q7889.", { min: 1, cuts: { plankton: 0, schooler: 0.004, rare: 0.03 }, more: steamGames }),
  // Dutch is a "modern natural language", Latin a "dead language", Klingon a "constructed language": take them all.
  LANGUAGES: wd("languages (modern, natural, constructed, dead, ancient, historical, macro-, sign or plain language classes) with 30+ sitelinks",
    "?item wdt:P31 ?c. VALUES ?c { wd:Q1288568 wd:Q33742 wd:Q138638548 wd:Q33215 wd:Q45762 wd:Q436240 wd:Q2315359 wd:Q152559 wd:Q34770 wd:Q34228 }", { min: 30, cuts: { plankton: 0, schooler: 0.15, rare: 0.45 }, strip: / language$/i }),
  AIRLINES: wd("airlines (Q46970) with 12+ sitelinks", "?item wdt:P31 wd:Q46970.", { min: 12, cuts: { plankton: 0, schooler: 0.12, rare: 0.4 }, strip: / (Airlines|Airways|Air Lines)$/ }),
  US_CITIES: wd("US cities (Q1093829) with 60+ sitelinks", "?item wdt:P31 wd:Q1093829.", { min: 60, cuts: { plankton: 0, schooler: 0.12, rare: 0.4 }, plainWords: false, strip: /,.*$/ }),
  ISLANDS: wd("islands (Q23442) with 50+ sitelinks", "?item wdt:P31 wd:Q23442.", { min: 50, cuts: { plankton: 0, schooler: 0.12, rare: 0.4 }, plainWords: false }),
  // Lake Simcoe, Lake Nipissing and Lake Tahoe have fewer than 35 sitelinks; reservoirs (Lake Mead) are a subclass.
  LAKES: wd("lakes (Q23397 and subclasses) with 6+ sitelinks", "?item wdt:P31/wdt:P279* wd:Q23397.", { min: 6, cuts: { plankton: 0, schooler: 0.12, rare: 0.4 }, plainWords: false, strip: /^Lake /}),
  DESERTS: wd("deserts (Q8514 and subclasses) with 6+ sitelinks", "?item wdt:P31/wdt:P279* wd:Q8514.", { min: 6, cuts: { plankton: 0, schooler: 0.15, rare: 0.45 }, plainWords: false, strip: / Desert$/ }),
  TENNIS_PLAYERS: wd("tennis players (occupation Q10833314) with 25+ sitelinks", "?item wdt:P106 wd:Q10833314; wdt:P31 wd:Q5.", { min: 25, cuts: { plankton: 0, schooler: 0.08, rare: 0.3 }, people: true, role: /tennis/i }),
  SIMPSONS_CHARACTERS: wd("characters from The Simpsons (P1441 Q886)", "?item wdt:P1441 wd:Q886; wdt:P31/wdt:P279* wd:Q95074.", { cuts: { plankton: 0, schooler: 0.1, rare: 0.35 }, people: true, shortForms: "names", first: /\.$|^(Principal|Chief|Mayor|Groundskeeper|Sideshow|Captain|Professor|Reverend|Superintendent|Rabbi|Lunchlady|Squeaky-Voiced|Bleeding|Radioactive|Crazy|Rich|Baby|Comic|Fat|Disco|Yes)$/ }),
  GOT_CHARACTERS: wd("characters from Game of Thrones / A Song of Ice and Fire (P1441)", "{ ?item wdt:P1441 wd:Q23572 } UNION { ?item wdt:P1441 wd:Q45875 } ?item wdt:P31/wdt:P279* wd:Q95074.", { cuts: { plankton: 0, schooler: 0.1, rare: 0.35 }, people: true, shortForms: "names", first: /\.$|^(Lord|Lady|Ser|King|Queen|Prince|Princess|Maester|Grand|High|Captain|Professor|Uncle|Aunt|Mr|Mrs|Madam|Mad|Old|Young|Little|Big|The|Darth|General|Admiral|Count|Master|Emperor|Supreme|Commander)$/, more: moreOf(castOf(["https://gameofthrones.fandom.com", ["Individuals from Game of Thrones"], { depth: 2 }]), iceAndFire) }),
  STAR_WARS_CHARACTERS: wd("Star Wars characters (P8345 Q462) with 3+ sitelinks", "?item wdt:P8345 wd:Q462; wdt:P31/wdt:P279* wd:Q95074.", { min: 3, cuts: { plankton: 0, schooler: 0.06, rare: 0.25 }, people: true, shortForms: "names", first: /\.$|^(Lord|Lady|Ser|King|Queen|Prince|Princess|Maester|Grand|High|Captain|Professor|Uncle|Aunt|Mr|Mrs|Madam|Mad|Old|Young|Little|Big|The|Darth|General|Admiral|Count|Master|Emperor|Supreme|Commander)$/ }),
  LOTR_CHARACTERS: wd("characters from The Lord of the Rings (P1441 Q15228)", "?item wdt:P1441 wd:Q15228; wdt:P31/wdt:P279* wd:Q95074.", { cuts: { plankton: 0, schooler: 0.12, rare: 0.4 }, people: true, shortForms: "names", first: /\.$|^(Lord|Lady|Ser|King|Queen|Prince|Princess|Maester|Grand|High|Captain|Professor|Uncle|Aunt|Mr|Mrs|Madam|Mad|Old|Young|Little|Big|The|Darth|General|Admiral|Count|Master|Emperor|Supreme|Commander)$/, more: castOf(["https://tolkiengateway.net/w", ["Characters in The Lord of the Rings"]], ["https://lotr.fandom.com", ["The Lord of the Rings characters", "The Fellowship of the Ring (film) characters", "The Two Towers (film) characters", "The Return of the King (film) characters", "Characters created for Peter Jackson's trilogy"]]) }),
  HP_CHARACTERS: wd("characters from Harry Potter (P1441 Q8337)", "?item wdt:P1441 wd:Q8337; wdt:P31/wdt:P279* wd:Q95074.", { cuts: { plankton: 0, schooler: 0.1, rare: 0.35 }, people: true, shortForms: "names", first: /\.$|^(Lord|Lady|Ser|King|Queen|Prince|Princess|Maester|Grand|High|Captain|Professor|Uncle|Aunt|Mr|Mrs|Madam|Mad|Old|Young|Little|Big|The|Darth|General|Admiral|Count|Master|Emperor|Supreme|Commander)$/, more: castOf(["https://harrypotter.fandom.com", ["Wizards", "House-elves", "Goblins", "Squibs", "Ghosts", "Centaurs", "Giants", "Half-giants", "Werewolves", "Acromantulas", "Owls"]]) }),
  CARD_GAMES: wd("card games (Q142714) with 5+ sitelinks", "?item wdt:P31 wd:Q142714.", { min: 5, cuts: { plankton: 0, schooler: 0.12, rare: 0.4 } }),
  // 15+ sitelinks lost Blue Rodeo, Hedley, April Wine and Great Big Sea: 5+ keeps them (425 → 1,763).
  CANADIAN_MUSICIANS: wd("Canadian singers, rappers, players and DJs (P27 Q16) and bands (P495 Q16) with 5+ sitelinks",
    "{ ?item wdt:P31 wd:Q5; wdt:P27 wd:Q16; wdt:P106 ?job. VALUES ?job { wd:Q177220 wd:Q639669 wd:Q488205 wd:Q2252262 wd:Q855091 wd:Q183945 wd:Q386854 wd:Q584301 wd:Q130857 wd:Q486748 } } UNION { ?item wdt:P31/wdt:P279* wd:Q215380; wdt:P495 wd:Q16 }", { min: 5, cuts: { plankton: 0, schooler: 0.08, rare: 0.3 }, people: true, role: /sing|music|rapper|band|song|DJ|guitar|drum|bass|pian|compos|producer|group|duo|fiddl|recording artist/i }),
  COUNTRIES_NORTH_AMERICA: wd("UN members in North America (P30 Q49: incl. Central America and the Caribbean)", "?item wdt:P463 wd:Q1065; wdt:P30 wd:Q49.", { cuts: { plankton: 0, schooler: 0.2, rare: 0.5 }, shortForms: "nicknames" }),
  COUNTRIES_OCEANIA: wd("UN members in Oceania (P30 Q538 or Q3960)", "?item wdt:P463 wd:Q1065. { ?item wdt:P30 wd:Q538 } UNION { ?item wdt:P30 wd:Q3960 }", { cuts: { plankton: 0, schooler: 0.2, rare: 0.5 }, shortForms: "nicknames" }),
  BOXERS: wd("boxers (occupation Q11338576) with 12+ sitelinks", "?item wdt:P106 wd:Q11338576; wdt:P31 wd:Q5.", { min: 12, cuts: { plankton: 0, schooler: 0.1, rare: 0.35 }, people: true, role: /box/i }),
  CONSTELLATIONS: wd("constellations (Q8928)", "?item wdt:P31 wd:Q8928.", { cuts: { plankton: 0, schooler: 0.15, rare: 0.5 } }),
  CAR_BRANDS: wd("car brands and makers (car brand Q10429667 / automobile manufacturer Q786820)",
    "{ ?item wdt:P31 wd:Q10429667 } UNION { ?item wdt:P31 wd:Q786820 }",
    { min: 10, cuts: { plankton: 0, schooler: 0.06, rare: 0.25 }, strip: / (AG|Motor Company|Motor Corporation|Motors|Automobiles|Group|Auto|Cars)$/ }),
  MARVEL_CHARACTERS: wd("Marvel characters (fictional characters from narrative universe Earth-616, Q2246088)",
    "?item wdt:P1080 wd:Q2246088; wdt:P31 ?k. ?k wdt:P279* wd:Q95074.", { min: 1 }),
  DC_CHARACTERS: wd("DC characters (fictional characters from the DC Universe, Q1152150)", "?item wdt:P1080 wd:Q1152150; wdt:P31 ?k. ?k wdt:P279* wd:Q95074.", { min: 1 }),
  NBA_PLAYERS: wd("people who played for an NBA team + every player in the NBA stats API's player index (via nba_api)", "?team wdt:P118 wd:Q155223; wdt:P31 wd:Q13393265. ?item wdt:P54 ?team; wdt:P31 wd:Q5.", { min: 1, cuts: { plankton: 0, schooler: 0.05, rare: 0.25 }, people: true, role: /basketball/i, more: nbaPlayers }),
  async RAPTORS_PLAYERS() {
    // Wikipedia's all-time roster table has games played for Toronto (Wikidata's team links miss ~80 Raptors; stats.nba.com blocks scripts).
    const t = await wikitext("List of Toronto Raptors players");
    // Row: {{sortname|First|Last}} || pos || from || yrs || years || G || ...
    const all = t.split("\n").filter((l) => l.includes("{{sortname|")).map((l) => {
      const [, first, last] = l.match(/\{\{sortname\|([^|}]+)\|([^|}]+)/);
      return { name: `${first} ${last}`.trim(), gp: Number(l.replace(/\{\{sortname[^}]*\}\}/, "").split("||")[5].replace(/[^\d]/g, "")) }; // "{{sortname|Ron|Harper Jr.||Harper, Ron Jr.}}" has its own ||
    }).sort((a, b) => b.gp - a.gp);
    const r = byGames(all, 300, 82);
    onlyOne(await wikiNicks("List of nicknames in basketball"), all.map((p) => p.name), r.aliases); // "Spicy P", "OG", "Vinsanity"
    return [`Wikipedia: List of Toronto Raptors players (all ${all.length}, by games played for Toronto: 300+ = Wrister, a season+ = Snipe) + Wikipedia's List of nicknames in basketball`, r];
  },
  // Wikidata lacks the NFL team claims of most QBs since ~2020 (Herbert, Stroud, Caleb Williams): nflverse has them.
  NFL_QUARTERBACKS: wd("NFL quarterbacks (position Q622747, played for an NFL team)",
    "?team wdt:P118 wd:Q1215884. ?item wdt:P54 ?team; wdt:P413 wd:Q622747; wdt:P31 wd:Q5.", { min: 2, cuts: { plankton: 0, schooler: 0.06, rare: 0.3 }, people: true, role: /quarterback|football/i, more: nflverseQBs }),
};
