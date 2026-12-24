// The original sources (teams, rosters, LoL, F1, countries, ...). Add new ones in a new file in this folder.
import { LABEL, byGames, onlyOne, wikiNicks, redirectsOf, wikiRedirects, isCommonWord, CACHE, CITY2, F1_YEARS, GENERIC, HEADERS, LINK, WP, aliasMap, api, between, bullets, category, clean, coreName, firstCells, firstLinks, flat, get, key, lastWords, link, named, noParen, pageviews, people, ranked, sleep, sparql, surname, tiered, wikidata, wikitext, withAliases } from "../lib.mjs";
import { castOf } from "./wikis.mjs";
import { spellTable } from "./families.mjs";
import { cats, DESTINY, dpExoticWeapons } from "./inside.mjs";

/** A league's teams, all Bar Down (the prompts rank them by hand). Nicknames ("Leafs", "Stars", "Wild") are what people
 * type, so the common-word guard is off; an earlier name (and its nickname) counts as today's team. */
function teams(source, names, moved = []) {
  const nick = (n) => (CITY2.test(n) ? n.replace(CITY2, "") : n.split(" ").slice(1).join(" "));
  const old = Object.fromEntries(moved.flatMap(([o, n]) => [[o, n], [nick(o), n]]).filter(([o]) => o && !names.includes(o)));
  return { source, shortForms: "nicknames", tiers: flat("deep-cut", names), aliases: { ...old, ...aliasMap(withAliases(named(names), lastWords)) } };
}

/** Every player in an NHL franchise's history (NHL stats API franchise id), by games played for it. */
const franchise = (id, label) => async () => {
  const all = await nhl(`franchiseId=${id} and gameTypeId=2`);
  const r = byGames(all, 300, 82);
  await hockeyNicks(all.map((p) => p.name), r.aliases);
  return [`NHL stats API: all ${all.length} ${label} players, by games played for the team (300+ = Wrister, a season+ = Snipe) + Wikipedia's List of ice hockey nicknames`, r];
};
// NHL's own stats API: every skater and/or goalie matching a cayenne filter, by regular-season games played.
async function nhl(filter, kinds = ["skater", "goalie"], report = "summary") { // report "bios" has birthCity
  const out = [];
  for (const kind of kinds)
    for (let start = 0; ; start += 100) { // the API returns at most 100 rows a page
      const d = await get(`https://api.nhle.com/stats/rest/en/${kind}/${report}?isAggregate=true&isGame=false&start=${start}&limit=100&` +
        `sort=${encodeURIComponent('[{"property":"gamesPlayed","direction":"DESC"},{"property":"playerId","direction":"ASC"}]')}` + // playerId: ties otherwise repeat/skip across pages
        `&cayenneExp=${encodeURIComponent(`${filter} and seasonId<=20262027 and seasonId>=19171918`)}`); // since Dec 2026 a season range is required, fields in alphabetical order
      out.push(...d.data.map((x) => ({ name: x[`${kind}FullName`], gp: x.gamesPlayed, id: String(x.playerId), birthCountryCode: x.birthCountryCode, birthCity: x.birthCity, birthState: x.birthStateProvinceCode })));
      if (d.data.length < 100) break;
    }
  return out.sort((a, b) => b.gp - a.gp);
}

/** League-wide lists, best known first: Wikidata sitelinks (via the NHL.com player ID, P3522) × log(games). Games alone
 *  made Glen Wesley a Wrister and Bobby Orr, Mike Bossy and Auston Matthews Bar Down; sitelinks alone favour Europeans
 *  with a few NHL games (many-language Wikipedias). */
/** Wikipedia's List of ice hockey nicknames: [nickname, player] pairs ("Jumbo Joe", "The Russian Rocket", "Johnny Hockey").
 *  A nickname counts on a list where exactly one player has it (onlyOne): "Razor" is Raycroft among goalies. */
let NICKS;
async function hockeyNicks(names, aliases) {
  if (!NICKS) {
    NICKS = [];
    for (const row of (await wikitext("List of ice hockey nicknames", WP)).split(/\n\|-/)) {
      const m = row.match(/^\s*\|'*\[\[([^\]|]+)(?:\|([^\]]+))?\]\]'*\s*\n\|[^\n]*\n\|([^\n]*)/);
      if (!m) continue;
      const whos = new Set([m[1], m[2] ?? m[1]].map((w) => w.replace(/\s*\(.*\)$/, ""))); // [[Gump Worsley|Lorne Worsley]]
      for (const n of m[3].replace(/<ref[\s\S]*$|\[\[(?:[^|\]]*\|)?([^\]]*)\]\]|''+/g, "$1").split(/,|;|\bor\b/).map((x) => x.replace(/^["“]|["”]$/g, "").trim()))
        // "The Swedish Bobby Orr" names someone else ("Bobby Orr" would score Karlsson)
        if (n.length > 1 && n.length < 30 && !/^(The )?[A-Z][a-z]+(ian|ish|ese|an|ch|ic) [A-Z][a-z]+ [A-Z][a-z'-]+$/.test(n)) for (const w of whos) NICKS.push([n, w]);
    }
  }
  return onlyOne(NICKS, names, aliases);
}

async function byFame(all) {
  const links = new Map((await sparql("SELECT ?id ?n WHERE { ?p wdt:P3522 ?id; wikibase:sitelinks ?n. }")).map((r) => [r.id, +r.n]));
  const order = all.map((p) => ({ ...p, n: (links.get(p.id) ?? 0) * Math.log10(p.gp + 10) })).sort((a, b) => b.n - a.n || b.gp - a.gp);
  const names = [...new Set(order.map((p) => p.name))]; // two players can share a name: the better-known one counts
  // A surname two players share ("Orr", "Messier", "Hughes") goes to the better-known one: either is a right answer.
  const aliases = aliasMap(withAliases(order, surname)), full = new Set(names.map(key));
  for (const n of names) { const [sn] = surname(n); if (sn && sn !== n && !full.has(key(sn)) && !Object.hasOwn(aliases, sn)) aliases[sn] = n; }
  return { schooler: names, aliases: await hockeyNicks(names, aliases), shortForms: "surnames" }; // krillionShape cuts this to Krillion's sizes
}

/** Every song on an artist's Deezer albums, EPs and singles, most played first (Deezer rank). Versions fold into one
 *  song: (feat. …), (Remix), - Live, Japanese/English versions, sped up. skip: titles that aren't theirs (covers). */
const deezerSongs = (me, label, skip) => async () => {
  const albums = [];
  for (let u = `https://api.deezer.com/artist/${me}/albums?limit=100`; u; ) { const d = await get(u); albums.push(...d.data); u = d.next; }
  const best = new Map(); // song → its most-played version
  for (const a of albums)
    for (const t of (await get(`https://api.deezer.com/album/${a.id}/tracks?limit=100`)).data) {
      if (t.artist.id !== me) continue;
      const name = clean(t.title.replace(/\s*[([].*$/, "").replace(/\s+-\s+.*$/, "").replace(/\s*-\s*(JP|Japanese|English|Korean|KR|EN)( ver(sion|\.)?)?$/i, "").replace(/ (acoustic|sped up|slowed down|inst\.?|instrumental)$/i, ""));
      if (!/\w/.test(name) || skip?.test(name)) continue;
      if ((best.get(name.toLowerCase())?.rank ?? -1) < t.rank) best.set(name.toLowerCase(), { name, rank: t.rank });
    }
  const songs = [...best.values()].sort((x, y) => y.rank - x.rank).map((x) => x.name);
  return [`Deezer API: every song on ${label}'s ${albums.length} albums, EPs and singles, most played first (Deezer rank)`, { schooler: songs }];
};

/** Official entrant names per season ("Rich Energy Haas F1 Team", "Scuderia AlphaTauri Honda") → Jolpica's team name. */
async function f1Entrants(years, teams) {
  const link = (x) => x.replace(/\[\[([^|\]]+\|)?([^\]]+)\]\]/g, "$2"), cell = (l) => l.replace(/^[|!]\s*/, "").replace(/^[^|[{]*=[^|[{]*\|/, "");
  // Wikipedia's constructor label → Jolpica's name where they differ
  const SAME = { "alfa romeo racing": "Alfa Romeo", "red bull racing": "Red Bull", "scuderia toro rosso": "Toro Rosso", "aston martin aramco": "Aston Martin",
    "kick sauber": "Sauber", "racing bulls": "RB F1 Team", rb: "RB F1 Team", haas: "Haas F1 Team", alpine: "Alpine F1 Team", cadillac: "Cadillac F1 Team" };
  const out = new Map();
  for (const y of years) {
    const w = (await wikitext(`${y} Formula One World Championship`, "https://en.wikipedia.org/w").catch(() => ""))
      .replace(/<!--[\s\S]*?-->/g, "").replace(/<ref[^>]*\/>/g, "").replace(/<ref[\s\S]*?<\/ref>/g, "");
    const t = w.slice(w.search(/rowspan="?2"?\s*\|\s*Entrant/));
    for (const row of t.slice(0, t.indexOf("\n|}")).split("\n|-").slice(1)) {
      const lines = row.trim().split("\n").filter((l) => /^[|!]/.test(l)), ent = cell(lines[0] ?? ""), con = cell(lines[1] ?? "");
      const m = con.match(/\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/), label = (m?.[2] ?? m?.[1] ?? "").trim();
      const team = SAME[label.toLowerCase()] ?? teams.find((n) => key(n) === key(label));
      if (!team) continue;
      const quoted = [...ent.matchAll(/as "([^"]+)"/g)].map((q) => link(q[1])); // efn: "entered rounds 1-14 as ..."
      const main = link(ent.replace(/\{\{efn[\s\S]*$/, "").replace(/\{\{nowrap\|/, "").replace(/\{\{[^}]*\}\}/g, "")).replace(/\}\}$/, "").replace(/^nowrap\|/, "").trim();
      for (const n of [main, ...quoted, label, `${label} F1`, `${label} F1 Team`]) for (const v of [n, n.replace(/ (Honda|Renault|Ferrari|Mercedes|TAG Heuer)$/, ""), n.replace(/ (F1|Formula 1|Formula One) Team$/, "")])
        if (v && key(v) !== key(team)) out.set(v, team);
    }
  }
  return out;
}

export default {
  async LEAGUE_ITEMS_WITH_S() {
    const [v] = await get("https://ddragon.leagueoflegends.com/api/versions.json");
    const d = await get(`https://ddragon.leagueoflegends.com/cdn/${v}/data/en_US/item.json`);
    const names = Object.values(d.data).filter((i) => i.maps?.["11"] && i.gold?.purchasable && /'s\b/.test(i.name)).map((i) => i.name);
    // Removed items, Ornn upgrades, Arena and Twisted Treeline items count too: every item the League wiki has ever listed.
    const LW = "https://wiki.leagueoflegends.com/en-us";
    for (const page of ["Module:ItemData/data", "Module:ItemData/data/removed"])
      for (const [, n] of (await wikitext(page, LW)).matchAll(/^(?: {4}|\t)\["([^"\n]+)"\]\s*=\s*\{/gm)) if (/'s\b/i.test(n)) names.push(n.replace(/ \((?:Quick Charge|\d+)\)$/, ""));
    return [`Riot Data Dragon v${v} (Summoner's Rift) + League wiki item data, current and removed: items with 's`, flat("deep-cut", [...new Set(names)])];
  },
  async DEADLOCK_HEROES() {
    const DL = "https://deadlock.wiki";
    const heroes = (await category("Heroes", DL)).map((h) => h.title).filter((t) => !t.startsWith("Heroes"));
    // Heroes that were playable in Hero Labs and then shelved (Fathom, Trapper...): real heroes someone may have played.
    const labs = [];
    for (const { title } of await category("Unused Heroes", DL)) if (/previously available in the (\[\[)?Hero Labs/i.test(await wikitext(title, DL).catch(() => ""))) labs.push(title);
    // The wiki's redirects are mostly ability names and jokes: the codenames worth having are hand aliases in prompts.ts.
    return [`${DL.slice(8)}: Category:Heroes + Unused Heroes once in Hero Labs`, flat("deep-cut", [...heroes, ...labs])];
  },
  async OTTAWA_BORN_NHL() {
    const towns = ["Ottawa", "Nepean", "Kanata", "Orleans", "Orléans", "Gloucester", "Vanier", "Cumberland", "Manotick", "Stittsville", "Carp", "Osgoode", "Barrhaven", "Navan", "Greely", "Metcalfe"];
    // The API stopped filtering bios by birthCity (Dec 2026): fetch every bio, filter here.
    const all = (await nhl("gameTypeId=2", ["skater", "goalie"], "bios")).filter((p) => p.birthState === "ON" && towns.includes(p.birthCity));
    return [`NHL stats API (bios): all ${all.length} NHL players born in today's City of Ottawa (Ottawa + the towns amalgamated in 2001), by fame`, await byFame(all)];
  },
  async SIEGE_OPERATORS() {
    const host = "https://rainbowsix.fandom.com";
    const skip = /^(Assaulter|Breacher|Pointman|Protector|Sentry \(Recruit\)|Striker \(Recruit\))$/; // role pages, not operators
    const ops = [...(await category("Attacker", host)), ...(await category("Defender", host))].map((o) => o.title).filter((t) => !skip.test(noParen(t)) && !skip.test(t));
    return ["Rainbow Six wiki (rainbowsix.fandom.com) Category:Attacker + Category:Defender, and the redirects into them", { ...flat("deep-cut", [...new Set(ops.map(noParen))]), aliases: await wikiRedirects(ops, host) }];
  },
  TATE_MCRAE_SONGS: deezerSongs(13817211, "Tate McRae", /^(heather|hostage)$/i), // covers of Conan Gray and Billie Eilish
  BABYMONSTER_SONGS: deezerSongs(244386532, "BABYMONSTER"),
  TWICE_SONGS: deezerSongs(161553, "TWICE"),
  async CHESS_OPENINGS() {
    // Lichess's own openings database: "Italian Game: Two Knights Defense, Fried Liver Attack" → every named part counts.
    const names = new Set();
    for (const f of "abcde") {
      const rows = (await get(`https://raw.githubusercontent.com/lichess-org/chess-openings/master/${f}.tsv`, { text: true })).trim().split("\n").slice(1);
      for (const r of rows)
        for (const part of r.split("\t")[1].split(/[:,]/).map((x) => x.trim()))
          if (part && !/^(Main Line|Accepted|Declined|with |Line \d|\w+ Line$)/.test(part)) names.add(part);
    }
    // People say "Sicilian", "Najdorf", "Fried Liver": the name without its last word, when that's unique and not a common word
    // (common ones like French, Dragon, London are hand aliases on chess-opening).
    const short = (n) => [n.replace(/ (Defense|Opening|Game|Gambit|Attack|Variation|System|Countergambit|Counterattack)$/, "")]
      .filter((x) => x !== n && !isCommonWord(x) && !/^\d+$/.test(x));
    const all = withAliases([...names].map((name) => ({ name })), short);
    return ["Lichess chess-openings database (github.com/lichess-org/chess-openings), every family and named variation", { ...flat("deep-cut", [...names]), aliases: aliasMap(all) }];
  },
  AESPA_SONGS: deezerSongs(113547672, "aespa"),

  async SENATORS_PLAYERS() {
    const all = await nhl("franchiseId=30 and gameTypeId=2");
    const unique = new Set(all.map((player) => player.name)).size;
    return [`NHL stats API: ${unique} unique Senators player names from ${all.length} regular-season skater/goalie records, by games played (300+ = Wrister, a season+ = Snipe) + Wikipedia's List of ice hockey nicknames`, await (async (r) => (await hockeyNicks(all.map((p) => p.name), r.aliases), r))(byGames(all, 300, 82))];
  },
  async SENATORS_GOALIES() {
    const all = await nhl("franchiseId=30 and gameTypeId=2", ["goalie"]);
    const unique = new Set(all.map((player) => player.name)).size;
    return [`NHL stats API: ${unique} unique Senators goalie names from ${all.length} regular-season goalie records, by games played (150+ = Wrister, a half season+ = Snipe)`, byGames(all, 150, 41)];
  },
  async SENATORS_BIRTH_COUNTRIES() {
    const players = await nhl("franchiseId=30 and gameTypeId=2", ["skater", "goalie"], "bios");
    const countries = await sparql(`SELECT ?code ?label WHERE {
      ?country wdt:P298 ?code; rdfs:label ?label.
      FILTER(LANG(?label) = "en")
    }`);
    const names = new Map(countries.map(({ code, label }) => [code, label]));
    const codes = [...new Set(players.map((player) => player.birthCountryCode).filter(Boolean))];
    const found = codes.map((code) => {
      const name = names.get(code);
      if (!name) throw new Error(`Wikidata has no English label for NHL birth-country code ${code}`);
      return name;
    });
    return {
      source: `NHL Stats API player bios (${players.length} Senators skaters and goalies, regular season, franchiseId=30) + Wikidata English labels by ISO alpha-3 code (P298)`,
      tiers: flat("deep-cut", found),
    };
  },
  async LEAFS_PLAYERS() {
    const all = await nhl("franchiseId=5 and gameTypeId=2");
    return [`NHL stats API: all ${all.length} Maple Leafs players, by games played for Toronto (300+ = Wrister, a season+ = Snipe) + Wikipedia's List of ice hockey nicknames`, await (async (r) => (await hockeyNicks(all.map((p) => p.name), r.aliases), r))(byGames(all, 300, 82))];
  },
  CANADIENS_PLAYERS: franchise(1, "Canadiens"),
  OILERS_PLAYERS: franchise(25, "Oilers"),
  CANUCKS_PLAYERS: franchise(20, "Canucks"),
  FLAMES_PLAYERS: franchise(21, "Flames (Atlanta and Calgary)"),
  BRUINS_PLAYERS: franchise(6, "Bruins"),
  PENGUINS_PLAYERS: franchise(17, "Penguins"),
  RANGERS_PLAYERS: franchise(10, "Rangers"),
  BLACKHAWKS_PLAYERS: franchise(11, "Blackhawks"),
  RED_WINGS_PLAYERS: franchise(12, "Red Wings"),
  JETS_PLAYERS: franchise(35, "Jets (Atlanta Thrashers and today's Winnipeg Jets)"),
  CAPITALS_PLAYERS: franchise(24, "Capitals"),
  FLYERS_PLAYERS: franchise(16, "Flyers"),
  AVALANCHE_PLAYERS: franchise(27, "Avalanche (Quebec Nordiques and Colorado)"),
  LIGHTNING_PLAYERS: franchise(31, "Lightning"),
  GOLDEN_KNIGHTS_PLAYERS: franchise(38, "Golden Knights"),
  SABRES_PLAYERS: franchise(19, "Sabres"),
  KINGS_PLAYERS: franchise(14, "Kings"),
  ISLANDERS_PLAYERS: franchise(22, "Islanders"),
  DEVILS_PLAYERS: franchise(23, "Devils (Kansas City Scouts, Colorado Rockies, New Jersey)"),
  HURRICANES_PLAYERS: franchise(26, "Hurricanes (Hartford Whalers and Carolina)"),
  STARS_PLAYERS: franchise(15, "Stars (Minnesota North Stars and Dallas)"),
  BLUES_PLAYERS: franchise(18, "Blues"),
  PANTHERS_PLAYERS: franchise(33, "Panthers"),
  SHARKS_PLAYERS: franchise(29, "Sharks"),
  DUCKS_PLAYERS: franchise(32, "Ducks (Mighty Ducks of Anaheim and Anaheim)"),
  PREDATORS_PLAYERS: franchise(34, "Predators"),
  WILD_PLAYERS: franchise(37, "Wild"),
  KRAKEN_PLAYERS: franchise(39, "Kraken"),
  async NHL_GOALIES() {
    const all = await nhl("gameTypeId=2", ["goalie"]);
    return [`NHL stats API: all ${all.length} NHL goalies, best known first (Wikidata sitelinks × log games)`, await byFame(all)];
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
    const r = byGames(all, 500, 100);
    onlyOne(await wikiNicks("List of baseball nicknames"), all.map((p) => p.name), r.aliases); // "Doc" = Halladay, "Joey Bats"
    return [`MLB Stats API: all ${all.length} Blue Jays, by games played for Toronto + Wikipedia's List of baseball nicknames`, r];
  },

  async PROGRAMMING_LANGUAGES() {
    const wiki = bullets(await wikitext("List of programming languages"))
      .filter((l) => !/^(Lists?|Comparison|History) of/.test(l.name));
    const wd = await wikidata("?item wdt:P31/wdt:P279* wd:Q9143.", { min: 1 });
    // Keep meaningful punctuation distinct: J/J#, Q/Q#, F/F*, and Charm/Charm++ are separate languages.
    const languageKey = (name) => key(name.replace(/#/g, " sharp ").replace(/\+/g, " plus ").replace(/\*/g, " star "));
    const byName = new Map();
    for (const e of [...wd.entries, ...wiki.map((e) => ({ ...e, score: 0, aliases: [] }))]) {
      const k = languageKey(e.name);
      if (!k) continue;
      const old = byName.get(k);
      if (!old || e.score > old.score) byName.set(k, { name: e.name, score: e.score ?? 0, aliases: [...(old?.aliases ?? []), ...(e.aliases ?? [])] });
      else old.aliases.push(...(e.aliases ?? []));
    }
    const entries = [...byName.values()].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    const nameKeys = new Set(entries.map((e) => languageKey(e.name)));
    // Wikidata's historical alt-labels can be unrelated collisions (JSON was attached to ABC's item).
    const rejectAliases = new Set(["json"]);
    const aliasOwners = new Map();
    for (const e of entries) for (const a of new Set(e.aliases.map((s) => s.trim()).filter(Boolean))) {
      const k = languageKey(a);
      if (!k || nameKeys.has(k) || rejectAliases.has(k)) continue;
      aliasOwners.set(k, (aliasOwners.get(k) ?? 0) + 1);
    }
    const aliases = {};
    for (const e of entries) for (const a of new Set(e.aliases.map((s) => s.trim()).filter(Boolean)))
      if (aliasOwners.get(languageKey(a)) === 1 && !nameKeys.has(languageKey(a)) && !rejectAliases.has(languageKey(a))) aliases[a] = e.name;
    return { source: `Wikidata: all programming-language instances/subclasses (${wd.entries.length}) + Wikipedia's fetched List of programming languages (${wiki.length})`,
      method: "Wikidata sitelinks rank all available language entities; the complete fetched Wikipedia list adds language names Wikidata omits.",
      tiers: { schooler: entries.map((e) => e.name) }, aliases };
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
  async OVERWATCH_MAPS() {
    const api = (await get("https://overfast-api.tekrop.fr/maps")).map((m) => m.name.replace("’", "'"));
    const wiki = (await category("Maps", "https://overwatch.fandom.com")).map((m) => m.title) // + story missions and old arena maps
      .filter((t) => !/^(Maps|List of maps)/.test(t) && t !== "Watchpoint: Grimsvötn" && !t.startsWith("Wuxing University")); // same maps OverFast names differently
    return ["OverFast API /maps + Overwatch Wiki Category:Maps (story missions, old arena maps)", flat("deep-cut", [...api, ...wiki])];
  },
  async OVERWATCH_HEROES() {
    // The game's own wiki. Ranking comes from the hand tiers (overwatch-hero is headByHand).
    const heroes = (await category("Heroes", "https://overwatch.fandom.com")).map((h) => h.title).filter((t) => t !== "Heroes");
    // The wiki's redirects: real names (Lena Oxton), old names (McCree), short forms (Cass, Kiri); not skins or abilities.
    const have = new Set(heroes.map(key)), aliases = {};
    for (const [from, to] of await redirectsOf(heroes, "https://overwatch.fandom.com"))
      if (!have.has(key(from)) && !/\/|skin|sniper|unnamed|fan the hammer|bonebreaker|space ranger/i.test(from)) aliases[from] = to;
    // Infobox real names the redirects miss (Elizabeth Caledonia Ashe, Juno Teo Minh, Findlay Docherty)
    for (const h of heroes) {
      const real = (await wikitext(h, "https://overwatch.fandom.com")).match(/\|\s*realname\s*=\s*([^\n<(|]+)/)?.[1]?.replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1").trim();
      if (real && real.length > 2 && !/unknown|classified|none/i.test(real) && !have.has(key(real))) aliases[real] ??= h;
    }
    return ["Overwatch Wiki (overwatch.fandom.com): Category:Heroes, the redirects into them, infobox real names", { ...flat("deep-cut", heroes), aliases }];
  },
  async OVERWATCH_ULTIMATES() {
    const heroes = (await category("Heroes", "https://overwatch.fandom.com")).map((h) => h.title).filter((t) => t !== "Heroes");
    const abilities = [];
    for (let i = 0; i < heroes.length; i += 5) {
      const batches = await Promise.all(heroes.slice(i, i + 5).map(async (hero) => {
        const page = await wikitext(hero, "https://overwatch.fandom.com");
        return [...page.matchAll(/\{\{Ability[ _]details\b([\s\S]*?)^\}\}/gim)]
          .map((m) => m[1])
          .filter((body) => /\|\s*ability_type\s*=\s*Ultimate/i.test(body))
          .map((body) => body.match(/\|\s*ability_name\s*=\s*([^\n|]+)/i)?.[1]?.trim().replace(/\s*\(old\)$/i, ""))
          .filter(Boolean);
      }));
      abilities.push(...batches.flat());
    }
    return [`Overwatch Wiki Category:Heroes and every hero page's Ultimate Ability records (${new Set(abilities).size} distinct current and historical names)`, flat("deep-cut", [...new Set(abilities)])];
  },
  async OVERWATCH_LEAGUE_TEAMS() {
    const teams = (await category("Overwatch League Teams", "https://overwatch.fandom.com")).map((t) => t.title);
    const pages = await Promise.all(teams.map(async (team) => [team, await wikitext(team, "https://overwatch.fandom.com")]));
    const former = pages.flatMap(([team, text]) => {
      const name = text.match(/\(formerly\s+([^)]*)\)/i)?.[1]?.trim();
      return name ? [name] : [];
    });
    return [`Overwatch Wiki Category:Overwatch League Teams plus former franchise names from team pages (${new Set([...teams, ...former]).size} names)`, flat("deep-cut", [...new Set([...teams, ...former])])];
  },
  async OVERWATCH_HERO_COUNTRIES() {
    const heroes = (await category("Heroes", "https://overwatch.fandom.com")).map((h) => h.title).filter((t) => t !== "Heroes");
    const display = new Intl.DisplayNames(["en"], { type: "region" });
    const counts = new Map();
    for (let i = 0; i < heroes.length; i += 5) {
      const pages = await Promise.all(heroes.slice(i, i + 5).map((hero) => wikitext(hero, "https://overwatch.fandom.com")));
      for (const page of pages) {
        const nationality = page.match(/^\|\s*nationality\s*=\s*([^\n]*)/mi)?.[1] ?? "";
        const flags = [...nationality.matchAll(/\{\{flag\|([^}|]+)\}\}/gi)].map((m) => m[1].trim());
        for (const flag of flags) {
          if (/^(?:nb)$/i.test(flag)) continue; // Numbani is a fictional city, not a country.
          const country = /^(?:en|scotland)$/i.test(flag) ? "United Kingdom" :
            /^japan$/i.test(flag) ? "Japan" : /^[a-z]{2}$/i.test(flag) ? display.of(flag.toUpperCase()) : null;
          if (country && country !== flag.toUpperCase()) counts.set(country, (counts.get(country) ?? 0) + 1);
        }
      }
    }
    const entries = [...counts].map(([name, score]) => ({ name, score }));
    return { source: `Overwatch Wiki Category:Heroes, each hero page's nationality infobox (${entries.length} countries)`,
      method: "Fetched the complete hero category and extracted country flag codes from each nationality field. Fictional Numbani and heroes without nationalities are excluded; England and Scotland are normalized to the United Kingdom.",
      tiers: flat("deep-cut", entries.map((e) => e.name)) };
  },
  async OVERWATCH_REAL_NAMES() {
    const heroes = (await category("Heroes", "https://overwatch.fandom.com")).map((h) => h.title).filter((t) => t !== "Heroes");
    const names = new Set();
    const aliases = {};
    for (let i = 0; i < heroes.length; i += 5) {
      const pages = await Promise.all(heroes.slice(i, i + 5).map((hero) => wikitext(hero, "https://overwatch.fandom.com")));
      for (const page of pages) {
        const raw = page.match(/^\|\s*realname[ \t]*=[ \t]*([^\n]*)/mi)?.[1]?.split(/<br\s*\/?\s*>/i)[0]?.trim();
        if (!raw) continue;
        const maiden = raw.match(/\bn(?:é|e)e\s+([^)<]+)/i)?.[1]?.trim();
        let name = raw.replace(/<ref\b[^>]*\/\s*>/gi, "").replace(/<ref[\s\S]*?<\/ref>/gi, "").replace(/\([^)]*\)/g, "").trim();
        name = name.replace(/\s+/g, " ").replace(/[;,]+$/, "").trim();
        if (!name || /^\|/.test(name)) continue;
        names.add(name);
        if (maiden) {
          const first = name.split(/\s+/)[0];
          const alias = `${first} ${maiden}`;
          if (alias !== name) aliases[alias] = name;
        }
        const nick = raw.match(/"([^"]+)"/);
        if (nick) {
          const parts = name.split(/\s+/);
          const alias = `${nick[1]} ${parts.at(-1)}`;
          if (alias !== name) aliases[alias] = name;
        }
      }
    }
    return { source: `Overwatch Wiki Category:Heroes and each hero page's realname infobox (${names.size} names)`,
      method: "Fetched the full hero category, extracted each non-empty realname infobox value, and removed explanatory aliases in parentheses and reference markup. Bastion, Orisa, Ramattra, Shion, and Hudson have no listed real name.",
      tiers: flat("deep-cut", [...names]), aliases };
  },
  async TFT_SETS() {
    const raw = await wikitext("Template:Teamfight Tactics/Sets", "https://wiki.leagueoflegends.com/en-us");
    const linked = [...raw.matchAll(/\[\[(TFT:[^\]|]+)\|([^\]]+)\]\]/g)]
      .filter((m) => m[1] !== "TFT:Set" && !m[1].startsWith("TFT:List of champions"))
      .map((m) => clean(m[2]));
    const early = [...raw.matchAll(/\{\{tip\|TFT (Beta Set|Rise of the Elements)\|([^}]+)\}\}/g)].map((m) => clean(m[2]));
    const names = [...new Set([...linked, ...early].filter((n) => n && n !== "list"))];
    return [`League of Legends Wiki Template:Teamfight Tactics/Sets: all set and expansion entries (${names.length} names)`, flat("deep-cut", names)];
  },
  async TWITCH_STREAMERS() {
    // People say "Jeef", "Rdu", "Day9", not jeefhs / rdulive / day9tv: a login without its channel suffix counts too.
    const handle = (h) => h.replace(/^(its|the)(?=[a-z]{3})/, "").replace(/(?<=[a-z][a-z0-9]{2})(_*(hs|tv|ttv|live|lol|gaming|official)|_+|\d+)$/, ""); // one suffix: day9tv → day9
    // Everyone (people + VTubers) with a Twitch channel on Wikidata, most familiar first; the handle is an alias.
    const t = await wikitext("List of most-followed Twitch channels");
    const top = [...t.matchAll(/\[https:\/\/www\.twitch\.tv\/\S+ ([^\]]+)\]/g)].map((m) => ({ name: m[1] })).filter((e) => !["Riot Games", "ESLCS", "Fortnite"].includes(e.name));
    const rows = await sparql(`SELECT ?p ?l ?h (MAX(?s) AS ?n) WHERE { ?p wdt:P5797 ?h; wikibase:sitelinks ?s. ${LABEL}
      # streamer-ish occupations only (pro gamer, YouTuber, Twitch/online streamer, content creator, vlogger, influencer,
      # Internet celebrity, Minecraft YouTuber), or a VTuber/fictional streamer: not every politician with a channel
      { ?p wdt:P106 ?o. VALUES ?o { wd:Q4379701 wd:Q17125263 wd:Q50279140 wd:Q57414145 wd:Q109459317 wd:Q4110598 wd:Q2906862 wd:Q2045208 wd:Q120122399 } }
      UNION { ?p wdt:P31 wd:Q15632617 } } GROUP BY ?p ?l ?h ORDER BY DESC(?n)`);
    const byItem = new Map();
    for (const r of rows) byItem.set(r.p, { name: noParen(r.l), aliases: [...(byItem.get(r.p)?.aliases ?? []), ...(/^\d+$/.test(r.h) ? [] : [r.h, handle(r.h.toLowerCase())])] }); // numeric ids aren't handles
    // TwitchTracker's follower ranking (robots.txt allows it): the top 20,000 channels, so streamers without a Wikipedia page
    // (Battlegrounds, Overwatch, League streamers) count too. Channels only TwitchTracker knows
    // count typed exactly (display name or login), so a typo can't land on some random channel. Cloudflare 520s: retried.
    const tt = [];
    // Both rankings: all-time followers, and hours watched in the last 30 days (active mid-size streamers: Battlegrounds, League).
    for (const ranking of ["most-followers", "hours-watched"]) for (let page = 1; page <= 200; page++) { // each ends at page 200
      let html = "";
      for (let tries = 0; tries < 4 && !html.includes('target="_blank"'); tries++)
        html = await get(`https://twitchtracker.com/channels/${ranking}?page=${page}${tries ? `&r=${tries}` : ""}`, { text: true }).catch(() => "");
      if (!html.includes('target="_blank"')) throw new Error(`TwitchTracker ${ranking} page ${page} wouldn't load`);
      for (const m of html.matchAll(/href="\/([a-z0-9_]+)" target="_blank">([^<]*)</g)) { // empty text (name in a nested tag): the login
        const name = /^[\x20-\x7e]+$/.test(m[2].trim()) ? m[2].trim() : m[1];
        if (m[1].startsWith("twitch")) continue; // Twitch's own channels: "Twitch" isn't a streamer (golden set)
        tt.push({ name, aliases: [...new Set([m[1], handle(m[1])])].filter((a) => a !== name.toLowerCase()) });
      }
    }
    const head = ranked([...top, ...byItem.values()], { schooler: top.length, rare: 400 });
    const { aliases, ...tiers } = head;
    const known = new Set([...Object.values(tiers).flat(), ...Object.keys(aliases)].map(key));
    const exact = [...new Set(tt.flatMap((e) => [e.name, ...e.aliases]).filter((n) => !known.has(key(n))))];
    return { source: `Wikipedia most-followed Twitch channels + Wikidata streamers/YouTubers/pro gamers with a Twitch channel (by sitelinks) + TwitchTracker's top 20,000 channels by followers and by hours watched (last 30 days), ${exact.length} exact names`,
      tiers, aliases, exact };
  },
  // ── sports ──
  // Today's teams only: old NHL names (Whalers, Nordiques, Coyotes) are their own prompt, and nhl-team's golden set
  // rejects them. MLB keeps every earlier name of a franchise as today's team (Expos → Nationals, Indians → Guardians).
  async NHL_TEAMS() {
    const st = (await get("https://api-web.nhle.com/v1/standings/now")).standings, names = st.map((t) => t.teamName.default);
    const r = teams("NHL API (api-web.nhle.com/v1/standings/now): the 32 current teams + their NHL abbreviations (NYR, TBL)", names);
    for (const t of st) r.aliases[t.teamAbbrev.default] = t.teamName.default; // "Car", "Sea" are words, but no other team is
    return r;
  },
  async MLB_TEAMS() {
    const cur = (await get("https://statsapi.mlb.com/api/v1/teams?sportId=1")).teams;
    const hist = (await get(`https://statsapi.mlb.com/api/v1/teams/history?teamIds=${cur.map((t) => t.id).join(",")}`)).teams;
    const now = new Map(cur.map((t) => [t.id, t.name]));
    return teams("MLB Stats API: the 30 current teams (v1/teams?sportId=1) + every earlier name of each (v1/teams/history)",
      cur.map((t) => t.name), hist.filter((t) => t.name !== now.get(t.id)).map((t) => [t.name, now.get(t.id)]));
  },
  async NBA_TEAMS() {
    const url = "https://raw.githubusercontent.com/swar/nba_api/master/src/nba_api/stats/library/data.py";
    const data = await get(url, { text: true });
    const start = data.indexOf("teams = [");
    const end = data.indexOf("wnba_teams = [", start);
    if (start < 0 || end < 0) throw new Error("nba_api team index block is missing");
    const names = [...data.slice(start, end).matchAll(/^\s*\[\s*\d+,\s*"[^"]+",\s*"[^"]+",\s*\d+,\s*"[^"]+",\s*"([^"]+)",/gm)]
      .map((match) => match[1]);
    if (names.length !== 30 || new Set(names).size !== 30)
      throw new Error(`nba_api team index should contain 30 unique NBA teams, found ${names.length}`);
    const history = [
      ["Oklahoma City Thunder", ["Seattle SuperSonics"]],
      ["Memphis Grizzlies", ["Vancouver Grizzlies"]],
      ["Brooklyn Nets", ["New Jersey Nets"]],
      ["Washington Wizards", ["Washington Bullets"]],
      ["Charlotte Hornets", ["Charlotte Bobcats"]],
      ["New Orleans Pelicans", ["New Orleans Hornets"]],
      ["Sacramento Kings", ["Kansas City Kings"]],
      ["Los Angeles Clippers", ["Buffalo Braves", "San Diego Clippers"]],
      ["Los Angeles Lakers", ["Minneapolis Lakers"]],
    ];
    for (const [team, formerNames] of history) {
      if (!names.includes(team)) throw new Error(`nba_api team index is missing ${team}`);
      const article = await wikitext(team);
      for (const former of formerNames)
        if (!article.toLocaleLowerCase().includes(former.toLocaleLowerCase()))
          throw new Error(`${team} no longer verifies former team name ${former}`);
    }
    const huskies = await wikitext("Toronto Huskies");
    if (!/Basketball Association of America/i.test(huskies))
      throw new Error("Toronto Huskies article no longer verifies its BAA history");
    const moved = history.flatMap(([team, formerNames]) => formerNames.map((former) => [former, team]));
    return teams(`nba_api static team index (30 current teams) + fetched Wikipedia histories and Toronto Huskies BAA team`, [...names, "Toronto Huskies"], moved);
  },
  async NFL_TEAMS() {
    const url = "https://site.api.espn.com/apis/site/v2/sports/football/nfl/teams?limit=100";
    const directory = await get(url);
    const names = directory.sports?.[0]?.leagues?.[0]?.teams?.map((row) => row.team.displayName);
    if (!names || names.length !== 32 || new Set(names).size !== 32)
      throw new Error(`ESPN NFL directory should contain 32 unique current teams, found ${names?.length ?? 0}`);
    const history = [
      ["Washington Commanders", ["Washington Redskins", "Washington Football Team"], "Washington Commanders"],
      ["Los Angeles Rams", ["St. Louis Rams"], "Los Angeles Rams"],
      ["Las Vegas Raiders", ["Oakland Raiders", "Los Angeles Raiders"], "Las Vegas Raiders"],
      ["Los Angeles Chargers", ["San Diego Chargers"], "Los Angeles Chargers"],
      ["Indianapolis Colts", ["Baltimore Colts"], "Indianapolis Colts"],
      ["Tennessee Titans", ["Houston Oilers"], "Tennessee Titans"],
      ["Arizona Cardinals", ["St. Louis Cardinals", "Phoenix Cardinals"], "Arizona Cardinals"],
      ["New England Patriots", ["Boston Patriots"], "New England Patriots"],
    ];
    for (const [team, formerNames, page] of history) {
      if (!names.includes(team)) throw new Error(`ESPN NFL directory is missing ${team}`);
      const article = await wikitext(page);
      for (const former of formerNames)
        if (!article.toLocaleLowerCase().includes(former.toLocaleLowerCase()))
          throw new Error(`${page} no longer verifies former team name ${former}`);
    }
    const moved = history.flatMap(([team, formerNames]) => formerNames.map((former) => [former, team]));
    return teams(`ESPN NFL teams API (32 current franchises) + fetched Wikipedia histories for prior franchise names`, names, moved);
  },
  // F1 from 2019 on only (Matt knows the Drive to Survive era). Jolpica = the Ergast F1 database. Tiers come from the data.
  async F1_DRIVERS() {
    const seasons = new Map();
    // Season standings list only drivers who started a race (the /drivers endpoint adds practice-only drivers).
    for (const y of F1_YEARS()) for (const { Driver: d } of (await get(`https://api.jolpi.ca/ergast/f1/${y}/driverStandings/?limit=100`)).MRData.StandingsTable.StandingsLists[0]?.DriverStandings ?? []) {
      const name = `${d.givenName} ${d.familyName}`;
      seasons.set(name, (seasons.get(name) ?? 0) + 1);
    }
    const tiers = { schooler: [], rare: [], "deep-cut": [] };
    for (const [name, n] of [...seasons].sort((a, b) => b[1] - a[1])) tiers[n >= 5 ? "schooler" : n >= 2 ? "rare" : "deep-cut"].push(name);
    // Fans name drivers by surname, common word or not ("Russell", "Pérez", "Lawson").
    return { source: `Jolpica F1 API: every driver who raced since ${F1_YEARS()[0]}, by seasons (5+ = Wrister, 2-4 = Snipe, 1 = Bar Down)`, tiers,
      aliases: aliasMap(withAliases([...seasons.keys()].map((name) => ({ name })), surname)), shortForms: "nicknames" };
  },
  async NHL_SAME_INITIALS() {
    const ini = (s) => s.normalize("NFD")[0].toLowerCase(); // last name = everything after the first word ("Martin St. Louis" is M/S)
    const same = (await nhl("gameTypeId=2")).filter((p) => { const i = p.name.indexOf(" "); return i > 0 && ini(p.name) === ini(p.name.slice(i + 1)); });
    return [`NHL stats API: all ${same.length} NHL players ever whose first and last names start with the same letter, best known first`, await byFame(same)];
  },
  async NHL_PLAYERS() {
    const all = await nhl("gameTypeId=2");
    return [`NHL stats API: all ${all.length} NHL players ever (skaters + goalies), best known first (Wikidata sitelinks × log games)`, await byFame(all)];
  },
  async F1_GP_WINNERS() {
    const wins = new Map();
    for (const y of F1_YEARS()) for (const r of (await get(`https://api.jolpi.ca/ergast/f1/${y}/results/1/?limit=100`)).MRData.RaceTable.Races) {
      const d = r.Results[0].Driver, name = `${d.givenName} ${d.familyName}`;
      wins.set(name, (wins.get(name) ?? 0) + 1);
    }
    const tiers = { schooler: [], rare: [], "deep-cut": [] };
    for (const [name, n] of [...wins].sort((a, b) => b[1] - a[1])) tiers[n >= 10 ? "schooler" : n >= 3 ? "rare" : "deep-cut"].push(name);
    return { source: `Jolpica F1 API: every Grand Prix winner since ${F1_YEARS()[0]}, by wins`, tiers, aliases: aliasMap(withAliases([...wins.keys()].map((name) => ({ name })), surname)), shortForms: "nicknames" };
  },
  async F1_CONSTRUCTORS() {
    const seasons = new Map(), years = F1_YEARS();
    for (const y of years) for (const c of (await get(`https://api.jolpi.ca/ergast/f1/${y}/constructors/?limit=100`)).MRData.ConstructorTable.Constructors)
      seasons.set(c.name, [...(seasons.get(c.name) ?? []), y]);
    const last = Math.max(...[...seasons.values()].flat());
    const tiers = { schooler: [], rare: [] }; // still racing = Wrister; an old name (Toro Rosso, Racing Point) = Snipe
    for (const [name, ys] of [...seasons].sort((a, b) => b[1].length - a[1].length)) tiers[ys.includes(last) ? "schooler" : "rare"].push(name);
    const aliases = {};
    for (const name of seasons.keys()) for (const al of coreName(name)) if (al !== name && al.length * 2 >= name.length) aliases[al] = name; // not "Point"
    for (const [entrant, team] of await f1Entrants(years, [...seasons.keys()])) if (!seasons.has(entrant)) aliases[entrant] = team;
    return [`Jolpica F1 API: every F1 team since ${years[0]}; entrant names (Oracle Red Bull Racing...) from each season's Wikipedia entries table`, { ...tiers, aliases }];
  },
  async F1_CIRCUITS() {
    // City/area names ("Sochi", "Monza") are aliases. Tier by how many races the track held since 2019.
    const races = new Map(), info = new Map();
    for (const y of F1_YEARS()) for (const r of (await get(`https://api.jolpi.ca/ergast/f1/${y}/races/?limit=100`)).MRData.RaceTable.Races) {
      races.set(r.Circuit.circuitName, (races.get(r.Circuit.circuitName) ?? 0) + 1); info.set(r.Circuit.circuitName, r.Circuit);
    }
    const tiers = { schooler: [], rare: [], "deep-cut": [] }, aliases = {};
    for (const [name, n] of [...races].sort((a, b) => b[1] - a[1])) {
      tiers[n >= 6 ? "schooler" : n >= 2 ? "rare" : "deep-cut"].push(name);
      // City names count ("Melbourne", "Monza"); a stripped core name that's just a common word ("Albert") doesn't.
      for (const al of [info.get(name).Location.locality, ...coreName(name).filter((c) => !isCommonWord(c))]) if (al && al !== name) aliases[al] = name;
    }
    // Wikipedia's redirects to each track's page, only those naming a track ("Autodromo Nazionale Monza", "Losail", "A1-Ring"),
    // not corners ("Maggots Becketts"), races or the Nordschleife.
    const wiki = new Map([...info].map(([name, c]) => [decodeURIComponent(c.url.split("/wiki/")[1] ?? "").replace(/_/g, " "), name]));
    for (const [from, to] of Object.entries(await wikiRedirects([...wiki.keys()], "https://en.wikipedia.org/w", /corner|straight|chicane|courbe|grand prix|nordsch|karting|green hell|strecke/i)))
      if (/circuit|ring|park|autodrom|otodrom|race ?track|losail|interlagos/i.test(from) && wiki.has(to) && !aliases[from]) aliases[from] = wiki.get(to);
    // "City names work too" (the hint): Budapest, Istanbul, Madrid must get past the common-word guard.
    return { source: `Jolpica F1 API: every circuit raced since ${F1_YEARS()[0]}, by races held`, tiers, aliases, shortForms: "nicknames" };
  },
  // ── geography & Canada ──
  // Country lists hardly ever change, so they live here (restcountries' free API was retired in 2026). Popularity still comes from Wikipedia.
  ...Object.fromEntries(Object.entries({
    AFRICA: "Algeria,Angola,Benin,Botswana,Burkina Faso,Burundi,Cameroon,Cape Verde,Central African Republic,Chad,Comoros,Republic of the Congo,Democratic Republic of the Congo=DR Congo,Djibouti,Egypt,Equatorial Guinea,Eritrea,Eswatini,Ethiopia,Gabon,The Gambia=Gambia,Ghana,Guinea,Guinea-Bissau,Ivory Coast,Kenya,Lesotho,Liberia,Libya,Madagascar,Malawi,Mali,Mauritania,Mauritius,Morocco,Mozambique,Namibia,Niger,Nigeria,Rwanda,São Tomé and Príncipe,Senegal,Seychelles,Sierra Leone,Somalia,South Africa,South Sudan,Sudan,Tanzania,Togo,Tunisia,Uganda,Zambia,Zimbabwe",
    ASIA: "Afghanistan,Armenia,Azerbaijan,Bahrain,Bangladesh,Bhutan,Brunei,Cambodia,China,Cyprus,Georgia (country)=Georgia,India,Indonesia,Iran,Iraq,Israel,Japan,Jordan,Kazakhstan,Kuwait,Kyrgyzstan,Laos,Lebanon,Malaysia,Maldives,Mongolia,Myanmar,Nepal,North Korea,Oman,Pakistan,Philippines,Qatar,Russia,Saudi Arabia,Singapore,South Korea,Sri Lanka,Syria,Tajikistan,Thailand,Timor-Leste,Turkey,Turkmenistan,United Arab Emirates,Uzbekistan,Vietnam,Yemen,Egypt",
    EUROPE: "Albania,Andorra,Austria,Belarus,Belgium,Bosnia and Herzegovina,Bulgaria,Croatia,Cyprus,Czech Republic=Czechia,Denmark,Estonia,Finland,France,Germany,Greece,Hungary,Iceland,Republic of Ireland=Ireland,Italy,Latvia,Liechtenstein,Lithuania,Luxembourg,Malta,Moldova,Monaco,Montenegro,Netherlands,North Macedonia,Norway,Poland,Portugal,Romania,Russia,San Marino,Serbia,Slovakia,Slovenia,Spain,Sweden,Switzerland,Ukraine,United Kingdom,Turkey,Georgia (country)=Georgia,Armenia,Azerbaijan,Kazakhstan,England,Scotland,Wales,Northern Ireland",
    SOUTH_AMERICA: "Argentina,Bolivia,Brazil,Chile,Colombia,Ecuador,Guyana,Paraguay,Peru,Suriname,Uruguay,Venezuela",
  }).map(([continent, csv]) => [`COUNTRIES_${continent}`, async () => {
    const ALT = { Czechia: ["Czech Republic"], "Ivory Coast": ["Côte d'Ivoire"], "DR Congo": ["Democratic Republic of the Congo", "Congo-Kinshasa", "DRC"], "Central African Republic": ["CAR"],
      "Republic of the Congo": ["Congo", "Congo-Brazzaville"], Eswatini: ["Swaziland"], Myanmar: ["Burma"], "Timor-Leste": ["East Timor"], "Cape Verde": ["Cabo Verde"],
      "North Macedonia": ["Macedonia"], "United Kingdom": ["UK", "Great Britain", "Britain"], "United Arab Emirates": ["UAE"], Turkey: ["Türkiye"],
      "South Korea": ["Korea"], Netherlands: ["Holland"], Gambia: ["The Gambia"], "São Tomé and Príncipe": ["Sao Tome and Principe", "São Tomé"] };
    const list = csv.split(",").map((x) => { const [title, name = title] = x.split("="); return { title, name, aliases: ALT[name] ?? [] }; });
    const { aliases, ...tiers } = await tiered(list); // "Chad", "Jordan", "Georgia": common words that must still count
    return { source: `${continent.replace("_", " ").toLowerCase()}: UN members (+ transcontinental), ranked by Wikipedia views`, tiers, aliases, shortForms: "nicknames" };
  }])),
  async CANADA_PROVINCES() {
    return ["the 13 provinces & territories, ranked by Wikipedia views", await tiered(named(["Ontario", "Quebec", "British Columbia", "Alberta", "Manitoba", "Saskatchewan",
      "Nova Scotia", "New Brunswick", "Newfoundland and Labrador", "Prince Edward Island", "Yukon", "Northwest Territories", "Nunavut"]))];
  },
  async CANADA_PMS() {
    const pms = (await wikitext("List of prime ministers of Canada")).split("\n").filter((l) => /^\|\s*name\s*=/.test(l)).map(link).filter(Boolean);
    const { aliases, ...tiers } = await tiered(withAliases(pms, surname)); // "Pearson", "Clark", "Turner": surnames are how PMs are named
    return { source: "Wikipedia: List of prime ministers of Canada", tiers, aliases, shortForms: "nicknames" };
  },
  // ── tech, games, food ──
  async LINUX_DISTROS() {
    // DistroWatch's Linux-only search, every status, sorted by its page-hit ranking (purpose-built popularity).
    // Its names are short ("Mint", "Arch"): the "X Linux" / "Linux X" forms people type are aliases.
    const h = await get("https://distrowatch.com/search.php?ostype=Linux&category=All&origin=All&basedon=All&notbasedon=None&desktop=All&architecture=All&package=All&rolling=All&isosize=All&netinstall=All&language=All&defaultinit=All&status=All", { text: true });
    const names = [...h.matchAll(/<b>\d+\. <a href="[^"]+">([^<]+)<\/a>/g)].map((m) => clean(m[1]));
    const short = (n) => n.replace(/ (GNU[/+])?Linux$| (OS|Project|Lx)$/, ""); // "Garuda Linux", "AlmaLinux OS", "Nobara Project" → the name people say
    const entries = names.map((name) => ({ name, aliases: [short(name), ...(/linux/i.test(name) ? [] : [`${name} Linux`, `Linux ${name}`])].filter((a) => a !== name) }));
    return [`DistroWatch: all ${names.length} Linux distributions (search.php, every status), by its page-hit ranking`, ranked(entries, { schooler: 40, rare: 150 })];
  },
  async PASTA_SHAPES() {
    const rows = (await wikitext("List of pasta")).split("\n").filter((l) => /^!\s*scope="row"/.test(l)).map(link).filter(Boolean);
    return ["Wikipedia: List of pasta", await tiered(rows)];
  },
  // ── batch 3 ──
  // The SRD is only the free part of 5e (no Hex, Absorb Elements, Kenku, Tiamat): the Forgotten Realms Wiki's spell and
  // creature categories cover every edition and book. All Bar Down; the famous head is hand-tiered.
  async DND_SPELLS() {
    const d = await get("https://api.open5e.com/v1/spells/?document__slug=wotc-srd&limit=500");
    const d24 = await get("https://api.open5e.com/v2/spells/?document__key=srd-2024&limit=500");
    const fr = await castOf(["https://forgottenrealms.fandom.com", ["Spells", "Cantrips"]])();
    const all = (await spellTable("spells")).map((x) => x.name); // every 5e book: Tasha's Mind Whip, Spirit Shroud, Tsunami
    if (all.length < 300) throw new Error("dnd5e.wikidot.com layout changed");
    const names = [...new Map([...d.results.map((s) => s.name), ...d24.results.map((s) => s.name), ...all, ...fr.entries.map((e) => e.name)].map((n) => [key(n), n])).values()];
    const have = new Set(names.map(key)), aliases = {};
    for (const e of fr.entries) for (const a of e.aliases ?? []) if (!have.has(key(a))) { aliases[a] = e.name; have.add(key(a)); }
    return [`D&D 5e SRD (2014 + 2024) via open5e.com + dnd5e.wikidot.com spell table (every 5e book) + ${fr.source} (+ redirects)`, { ...flat("deep-cut", names), ...(Object.keys(aliases).length && { aliases }) }];
  },
  async DND_MONSTERS() {
    const d = await get("https://api.open5e.com/v1/monsters/?document__slug=wotc-srd&limit=500");
    const fr = await castOf(["https://forgottenrealms.fandom.com", ["Creatures"], { depth: 1 }])();
    // Wikipedia's per-edition monster lists ({{D&D creature list}} Name + Variants): Juiblex, Graz'zt, Kobold Dragonshield.
    const wp = [];
    const tidy = (s) => s.replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1").replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>|\{\{[^}]*\}\}|''+/g, "").replace(/\s*\([^)]*\)/g, "").replace(/^--+\s*/, "").trim();
    const flip = (n) => n.includes(", ") ? n.split(", ").reverse().join(" ") : n; // "Unicorn, Black" → "Black Unicorn"
    for (const p of ["List of Dungeons & Dragons monsters (1974–76)", "List of Dungeons & Dragons monsters (1977–94)", "List of Advanced Dungeons & Dragons 1st edition monsters",
      "List of Dungeons & Dragons 3rd edition monsters", "List of Dungeons & Dragons 3.5 edition monsters", "List of Dungeons & Dragons 4th edition monsters", "List of Dungeons & Dragons 5th edition monsters"]) {
      const w = await wikitext(p, "https://en.wikipedia.org/w");
      for (const m of w.matchAll(/\|Name=([^\n]*)(?:\n\|PageNumber=[^\n]*)?(?:\n\|OtherAppearances=[^\n]*)?(?:\n\|Variants=([^\n]*))?/g)) {
        const name = tidy(m[1]), vars = (m[2] ?? "").split(/,|;/).map(tidy);
        if (name && !/[()–]|^(the|a|an|type [ivx]+) /i.test(name) && !(m[1].trim().startsWith("--") && isCommonWord(name))) wp.push(flip(name));
        for (const v of vars) if (v.length > 2 && v.length < 40 && /^[A-Z]/.test(v) && !isCommonWord(v) && !/[()–]|^(Described|See|Various|None)\b/.test(v)) wp.push(v);
      }
    }
    if (wp.length < 3000) throw new Error("Wikipedia D&D monster lists changed");
    const names = [...new Map([...d.results.map((m) => m.name), ...fr.entries.map((e) => e.name), ...wp].map((n) => [key(n), n])).values()];
    const have = new Set(names.map(key)), aliases = {};
    for (const e of fr.entries) for (const a of e.aliases ?? []) if (!have.has(key(a))) { aliases[a] = e.name; have.add(key(a)); }
    return [`D&D 5e SRD via open5e.com + ${fr.source} (+ redirects) + Wikipedia's List of D&D monsters pages (1974-76, 1977-94, AD&D 1e, 3e, 3.5e, 4e, 5e)`, { ...flat("deep-cut", names), ...(Object.keys(aliases).length && { aliases }) }];
  },
  // Destinypedia's redirects are aliases on every Destiny list (MIDA → MIDA Multi-Tool, VoG → Vault of Glass).
  // Raid-lair titles are shortened to the playable encounter name.
  DESTINY_RAIDS: cats(DESTINY, ["Raids", "Raid Lairs"], { fix: (n) => n.replace(/^Leviathan, /, "") }),
  DESTINY_SUBCLASSES: cats(DESTINY, ["Subclasses"], { drop: /^Subclass$/ }),
  async DESTINY_RAID_BOSSES() {
    const names = [];
    for (const [page, groups] of [["Template:Bosses/D1", [4]], ["Template:Bosses/D2", [4, 5]]]) {
      const t = await wikitext(page, "https://www.destinypedia.com");
      for (const group of groups) {
        const line = new RegExp(`^\\|group${group}\\s*=`, "m").exec(t);
        if (!line) continue;
        const end = t.indexOf("\n|group", line.index + line[0].length);
        const block = t.slice(line.index, end < 0 ? t.length : end);
        const list = block.match(new RegExp(`^\\|list${group}\\s*=([\\s\\S]*?)(?=\\n\\|group|$)`, "m"))?.[1] ?? "";
        for (const raw of list.matchAll(/\[\[([^\]]+)\]\]/g)) {
          const parsed = link(`[[${raw[1]}]]`);
          if (parsed?.name) names.push(parsed.name);
        }
      }
    }
    return { source: "Destinypedia Templates:Bosses/D1 and Bosses/D2, Raid and Raid Lair groups (all listed raid encounters)", tiers: flat("deep-cut", [...new Set(names)]) };
  },
  DESTINY_DUNGEONS: cats(DESTINY, ["Dungeons"]),
  async DESTINY_EXOTICS() {
    const r = await cats(DESTINY, ["Exotic weapons"], { drop: /\(\(|Adept|Timelost|Harrowed/ })();
    const extra = (await dpExoticWeapons()).map(noParen).filter((n) => !/\(\(|Adept|Timelost|Harrowed/.test(n));
    // + each infobox's othernames (Red Death: "Red Death Reformed", its Final Shape return)
    const names = [...new Map([...r.tiers["deep-cut"], ...extra].map((n) => [key(n), n])).values()];
    const have = new Set([...names, ...Object.keys(r.aliases)].map(key));
    for (const n of names) {
      const o = (await wikitext(n, DESTINY).catch(() => "")).match(/^\|\s*othernames\s*=(.*)$/m)?.[1] ?? "";
      for (const x of o.split(/<br\s*\/?>|,|;/)) {
        const a = clean(x).replace(/\{\{[^}]*\}\}/g, "").replace(/'{2,}/g, "").trim();
        if (a.length > 2 && !have.has(key(a)) && !/[{}[\]=|]/.test(a)) { r.aliases[a] = n; have.add(key(a)); }
      }
    }
    // Abaddon: standard spelling of Bungie's D1 "Abbadon" typo (edit distance 2).
    if (names.includes("Abbadon") && !have.has(key("Abaddon"))) r.aliases["Abaddon"] = "Abbadon";
    // norm("One Thousand Voices") is "1 1000 voices", so "1000 Voices" misses without this alias.
    if (names.includes("One Thousand Voices") && !have.has(key("1000 Voices"))) {
      r.aliases["1000 Voices"] = "One Thousand Voices";
      r.aliases["Thousand Voices"] = "One Thousand Voices";
    }
    return { ...r, source: `${r.source} + Template:Exotic weapons/D1 & D2 + infobox othernames`, tiers: flat("rare", names) };
  },
  async HEARTHSTONE_SETS() {
    const e = await category("Expansions", "https://hearthstone.wiki.gg");
    const historical = await wikitext("List of Hearthstone expansions");
    const excluded = /^(Background|Basic, Classic, Reward, Hall of Fame, and Core|Core(?: \d{4})?|References|External links)$/i;
    const names = [...new Set([...e.map((x) => x.name), ...[...historical.matchAll(/^={3}\s*(.*?)\s*={3}\s*$/gm)].map((m) => clean(m[1]))]
      .filter((n) => n !== "Expansion" && !excluded.test(n)))];
    // Players use the place: "Mean Streets of Gadgetzan" → Gadgetzan, "Showdown in the Badlands" → Badlands.
    const aliases = Object.fromEntries(names.map((n) => [n.replace(/^.* (of|in|to|at) (the )?/, ""), n]).filter(([a, n]) => a !== n));
    return { source: "hearthstone.wiki.gg Category:Expansions + Wikipedia List of Hearthstone expansions (historical adventure headings)", tiers: flat("rare", names), aliases };
  },
  async JAPANESE_DISHES() {
    const NOT_JAPANESE = new Set(["Pan", "Ice cream", "Pizza", "Monosodium glutamate"]);
    const d = firstLinks(await wikitext("List of Japanese dishes")).filter((x) => /^[A-ZŌÚÉ]/.test(x.name) && !/^(List|Japanese|Rice|Category)/.test(x.name) && !NOT_JAPANESE.has(x.name));
    return ["Wikipedia: List of Japanese dishes", await tiered(d)];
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
    // Wikidata: every Canadian municipality or city with 5,000+ people (not regions/counties), biggest first.
    // Fredericton, Whitehorse and Iqaluit are filed only as "city" / "territorial capital", not as municipalities.
    const rows = await sparql(`SELECT ?l (MAX(?pop) AS ?p) WHERE { ?c wdt:P17 wd:Q16; wdt:P1082 ?pop.
      { ?c wdt:P31/wdt:P279* wd:Q15284 } UNION { ?c wdt:P31 wd:Q515 } UNION { ?c wdt:P31 wd:Q21507383 } ?c
      rdfs:label ?l. FILTER(LANG(?l) = "en" && ?pop >= 5000) } GROUP BY ?l ORDER BY DESC(?p)`);
    const names = rows.map((r) => r.l.replace(/^(City|Town|Township|Municipality|Village) of /, "").replace(/,.*$/, ""))
      .filter((n) => !/Regional|District|County|Region|United Counties|Division/.test(n));
    return [`Wikidata: ${names.length} Canadian municipalities and cities with 5,000+ people, biggest first`, ranked(names.map((name) => ({ name })), { schooler: 25, rare: 100 })];
  },
  // ponytail: Wikipedia food tables (burgers, dim sum, Thai, Vietnamese) parse too noisily; those stay hand lists.
  async HOCKEY_TERMS() {
    const t = await wikitext("Glossary of ice hockey terms");
    const names = [...t.matchAll(/\{\{term\|(?:1=)?(.+?)\}\}/g)]
      .map((m) => noParen(m[1].split("|content=")[0].replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, "$1").replace(/[\[\]]/g, "")).trim());
    // + Wiktionary's ice hockey category (barn, biscuit, black ace...), minus penalty names: the prompt says "Not penalties".
    const pen = /^(boarding|butt[- ]?end|charging|check(ing)? from behind|clipping|cross[- ]?check|elbowing|high[- ]?stick|hooking|interference|kneeing|roughing|slashing|spearing|tripping|holding|delay of game|too many men|diving|embellishment|instigator|misconduct|minor penalty|major penalty|match penalty)/i;
    const wikt = (await category("en:Ice hockey", "https://en.wiktionary.org/w")).map((x) => x.title).filter((n) => !pen.test(n));
    return ["Wikipedia: Glossary of ice hockey terms + Wiktionary Category:en:Ice hockey (penalty names left out)", flat("schooler", [...new Set([...names, ...wikt])])];
  },


};
