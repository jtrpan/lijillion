// Overwatch esports, more LoL Esports, StarCraft II esports and TFT lists.
// Overwatch: Wikipedia's 20 "List of <team> players" pages, the 2022 Overwatch League Stats Lab rows (published by the
// league, kept in a public GitHub repo) and the Overwatch Wiki. NOT Liquipedia: it blocks fast clients and says automated
// ones must stop. LoL: Leaguepedia Cargo. StarCraft II: Wikipedia + StarCraft Wiki. TFT: CommunityDragon's per-patch files.
import { byQuantile, category, clean, get, isCommonWord, key, noParen, redirectsInto, wikitext } from "../lib.mjs";
import { cargo, chunks, people } from "./esports.mjs";

const OW = "https://overwatch.fandom.com", SC = "https://starcraft.fandom.com";
/** Wikitext without refs and comments. */
const page = async (title, host) => (await wikitext(title, host)).replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->/g, "");
/** Names + aliases (first owner wins) as one unranked tier: the heads are hand answers (headByHand). */
function plain(entries, extra = {}) {
  const names = new Map(entries.map((e) => [key(e.name), e.name]));
  const aliases = {}, owners = new Map();
  for (const e of entries) for (const a of new Set(e.aliases ?? [])) {
    const k = key(a);
    if (k.length < 2 || names.has(k)) continue;
    const o = owners.get(k);
    if (!o) owners.set(k, { a, to: e.name });
    else if (key(o.to) !== key(e.name)) o.shared = true;
  }
  for (const { a, to, shared } of owners.values()) if (!shared) aliases[a] = to;
  return { tiers: { "deep-cut": [...names.values()] }, aliases, ...extra };
}

// ── Overwatch League players ─────────────────────────────────────────────────
/** Every row of the 20 team lists: { handle, real: [names], country, years: Set, team }. */
async function owlRows() {
  const out = [];
  for (const { title } of await category("Lists of Overwatch League players")) {
    const team = title.replace(/^List of | players$/g, "").replace(/ \(esports\)$/, "");
    const w = await page(title);
    for (const row of w.slice(w.indexOf("{|"), w.indexOf("\n|}")).split(/\n\|-/).slice(1)) {
      const cells = row.split(/\n\|/).slice(1).map((c) => c.trim());
      if (cells.length < 5) continue;
      const handle = clean(cells[0].replace(/\{\{\w+\|([^|}]+)\}\}/g, "$1").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")).replace(/\s*\(.*\)$/, "");
      const s = cells[1].match(/\{\{sortname\|([^|}]*)\|([^|}]*)/i);
      const real = s ? [`${s[1].trim()} ${s[2].trim()}`, `${s[2].trim()} ${s[1].trim()}`] : [clean(cells[1].replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1"))];
      const country = cells[3].match(/\{\{\s*flag\w*\|([^|}]*)/i)?.[1].trim() ?? "";
      const years = new Set();
      for (const [, a, dash, b] of cells[4].matchAll(/(20\d\d)(?:\s*(–|-|&ndash;)\s*(20\d\d|present))?/g))
        for (let y = +a; y <= (dash ? (b === "present" ? 2022 : +b) : +a); y++) years.add(y);
      if (handle) out.push({ handle, real: real.filter((r) => /\s/.test(r)), country, years, team });
    }
  }
  return out;
}
const LAB = "https://raw.githubusercontent.com/RyanLuong1/Parsing-Overwatch-League-Player-Stats-2022/HEAD/";
const LAB_FILES = ["kickoff-clash/total-played-time/kickoff-clash-qualifiers", "kickoff-clash/total-played-time/kickoff-clash-tournament",
  "midseason-madness/total-played-time/midseason-madness-qualifiers", "midseason-madness/total-played-time/midseason-madness-tournament",
  "summer-showdown/total-played-time/summer-showdown-qualifiers", "summer-showdown/total-played-time/summer-showdown-tournament",
  "countdown-cup/total-played-time/countdown-cup-qualifiers", "grand-finals/total-played-time/grand-finals"];
/** 2022 players from the league's own Stats Lab files. The repo wrote 2023's new names over two teams. */
async function lab2022() {
  const seen = new Set(), out = [];
  for (const f of LAB_FILES) for (const line of (await get(`${LAB}${f}-players-total-played-time.csv`, { text: true })).split("\n").slice(1)) {
    const [handle, t] = line.split(",");
    const team = { "Seoul Infernal": "Philadelphia Fusion", "Vegas Eternal": "Paris Eternal" }[t] ?? t;
    if (!team || seen.has(handle + team)) continue;
    seen.add(handle + team);
    out.push({ handle, real: [], country: "", years: new Set([2022]), team });
  }
  return out;
}
const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", 9: "g" };
const unleet = (s) => (/[a-z]/i.test(s) && /[0134579]/.test(s) ? [s.replace(/[0134579]/g, (d) => LEET[d]), s.replace(/1/g, "l").replace(/[034579]/g, (d) => LEET[d])] : []);
/** Rows → one entry per handle. */
function byHandle(rows) {
  const m = new Map();
  for (const r of rows) {
    const e = m.get(key(r.handle)) ?? m.set(key(r.handle), { name: r.handle, aliases: [] }).get(key(r.handle));
    e.aliases.push(...r.real, ...unleet(r.handle));
  }
  return [...m.values()];
}
/** 2023's award winners and Role Stars (Kim "Donghak" Min-sung (Atlanta Reign)), the only 2023 rows for most teams. */
async function awards2023() {
  const w = await page("2023 Overwatch League season");
  return [...w.slice(w.indexOf("==Awards=="), w.indexOf("== Notable")).matchAll(/([A-Z][\w-]+) "([^"\n]+)" ([A-Z][\w-]+)[^\n]*?<small>\(([^)]+)\)/g)]
    .map(([, last, handle, first, team]) => ({ handle, real: [`${last} ${first}`, `${first} ${last}`], country: "", years: new Set([2023]), team }))
    .filter((r) => !/Gunba/i.test(r.handle)); // Coach of the Year
}
const allOwl = async () => [...(await owlRows()), ...(await lab2022()), ...(await awards2023())];
const OWL_SRC = "Wikipedia's 20 'List of <team> players' pages (everyone rostered, played or not) + the league's 2022 Stats Lab player rows (github.com/RyanLuong1/Parsing-Overwatch-League-Player-Stats-2022) + 2023's award winners (Wikipedia, 2023 Overwatch League season)";
const owlTeam = (team) => async () => {
  const e = byHandle((await allOwl()).filter((r) => r.team === team));
  return { source: `${OWL_SRC}, ${team} only`, method: `${e.length} handles; real names and letter-for-digit spellings are aliases. 2023 rosters are only partly covered.`, ...plain(e) };
};
const CHAMPIONS = { 2018: "London Spitfire", 2019: "San Francisco Shock", 2020: "San Francisco Shock", 2021: "Shanghai Dragons", 2022: "Dallas Fuel", 2023: "Florida Mayhem" };

// ── TFT (CommunityDragon keeps every patch's data file) ───────────────────────
const PATCHES = { 1: ["9.21"], 2: ["10.4"], 3: ["10.8", "10.19"], 4: ["10.19", "11.4"], 5: ["11.9", "11.18"], 6: ["11.23", "12.5"], 7: ["12.15", "12.21"],
  8: ["12.23", "13.7"], 9: ["13.13", "13.19"], 10: ["13.23"], 11: ["14.8"], 12: ["14.15"], 13: ["14.23", "15.8"], 14: ["15.8"], 15: ["15.16"], 16: ["15.24", "16.3"], 17: ["16.8", "latest"], 18: ["latest"] };
/** [set number, that set's normal-mode data, the whole file] for every set and mid-set. */
async function tftSets() {
  const out = [];
  for (const [n, patches] of Object.entries(PATCHES)) for (const p of patches) {
    const d = await get(`https://raw.communitydragon.org/${p}/cdragon/tft/en_us.json`);
    const normal = (d.setData ?? []).filter((s) => s.number === +n && /^TFT_?Set\d+(_Stage2|_Act2|_Evolved)?$/.test(s.mutator));
    for (const s of normal.length ? normal : [d.sets[n]]) out.push([+n, s, d]);
  }
  return out;
}
const TFT_SRC = `CommunityDragon's copy of the game's TFT data file (tft/en_us.json) for ${Object.values(PATCHES).flat().filter((x, i, l) => l.indexOf(x) === i).length} patches, 9.21 to today, covering Sets 1-18 and the mid-sets`;
const roman = (s) => s.replace(/\s+(I{1,3}|\++)$/, "").trim();

export default {
  async OWL_PLAYERS() {
    const e = byHandle(await allOwl());
    return { source: OWL_SRC, method: `${e.length} handles; real names and letter-for-digit spellings are aliases. Complete for 2018-2022; 2023 only where a page has it.`, ...plain(e) };
  },
  OWL_FUEL: owlTeam("Dallas Fuel"),
  OWL_SHOCK: owlTeam("San Francisco Shock"),
  OWL_DEFIANT: owlTeam("Toronto Defiant"),
  async OWL_CHAMPIONS() {
    const e = byHandle((await allOwl()).filter((r) => [...r.years].some((y) => CHAMPIONS[y] === r.team)));
    return { source: `${OWL_SRC}; champions by season from Wikipedia's Overwatch League page`, method: `${e.length} players rostered by the title team in the year it won: ${Object.entries(CHAMPIONS).map(([y, t]) => `${y} ${t}`).join(", ")}.`, ...plain(e) };
  },
  async OW_WORLD_CUP_COUNTRIES() {
    const w = await page("Overwatch World Cup", OW);
    const rows = [...w.matchAll(/\{\{OWWCPlacementRow\|([^|}]+)\|([^\n]*)/g)].filter(([, , r]) => /20\d\d=\s*(?!-)[^\s|}]/.test(r));
    // The wiki's table stops at 2023. Wikipedia's 2026 page flags every team by code; only Pakistan was new that year.
    const wp = await page("2026 Overwatch World Cup");
    const known = "KOR KSA FRA CAN COL PUR BRA ARG USA CHI MEX SWE DNK DEN AUT FIN GER GBR NOR POR ESP POL IRL IRE JAP JPN HKG AUS THA PHI IND CHN".split(" ");
    const fresh = [...new Set([...wp.matchAll(/\{\{flag\w*\|([A-Z]{3})\b/gi)].map((m) => m[1]))].filter((c) => /^[A-Z]{3}$/.test(c) && !known.includes(c));
    if (fresh.join() !== "PAK") throw new Error(`2026 Overwatch World Cup has new codes: ${fresh}`);
    const names = [...rows.map(([, n]) => n.trim()), "Pakistan"];
    return { source: `Overwatch Wiki, Overwatch World Cup: participation table 2016-2023 (${rows.length} countries, qualifiers included) + Wikipedia, 2026 Overwatch World Cup (adds Pakistan)`, ...plain(names.map((name) => ({ name }))) };
  },
  async OWCS_TEAMS() {
    const w = await page("Overwatch Champions Series", OW);
    const names = [...w.slice(w.indexOf("== Results overview")).matchAll(/^\|\s*([^|{}\-+\n][^|{}\n]*?)\s*$/gm)].map((m) => m[1].replace(/\s*\((KR|EMEA|NA|CN|JP|PAC)\)$/, "").replace(/^Crazy Raccoons$/, "Crazy Raccoon"));
    const wp = await page("Overwatch Champions Series", undefined);
    const partners = [...wp.slice(wp.indexOf("|+OWCS partnered teams"), wp.indexOf("== World Finals")).matchAll(/\n\|-\n\|\s*([^\n]+)/g)]
      .map((m) => noParen(clean(m[1].replace(/\{\{ill\|([^|}]*)[^}]*\}\}/g, "$1").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")))).filter(Boolean);
    return { source: `Overwatch Wiki, Overwatch Champions Series: top 4 of every 2024 and 2025 stage and major; Wikipedia: partner teams (${partners.length})`, ...plain([...new Set([...names, ...partners])].filter((n) => key(n)).map((name) => ({ name }))) };
  },
  async LOL_LEAGUES() {
    const rows = await cargo({ tables: "Leagues", fields: "League,League_Short,Level,IsOfficial" });
    const count = new Map((await cargo({ tables: "Tournaments", fields: "League,COUNT(*)=N", group_by: "League" })).map((r) => [r.League, +r.N]));
    const e = rows.filter((r) => r.League !== "Riot Games").map((r) => ({ name: r.League, aliases: [r["League Short"]], score: count.get(r.League) ?? 0 }));
    const have = new Set(e.map((x) => key(x.name)));
    // Some small events are filed under their organiser ("AMD", "ASUS"): keep only names that say they're a competition.
    const EVENT = /league|liga|ligue|cup|copa|coupe|championship|campeonato|series|masters|circuit|tour|games|invitational|challenge|nations|cl[ae]sh|arena|open|qualifier|festival|playoffs|rivals|queue|changers|conference|showdown|trophy|brawl|gamergy|champions|red bull|all-?stars?|go4|lega |legends|divisi|trials|proving|scouting|factions|crown|gamers assembly|regional|showmatch|summit|gauntlet|\b(esl|mlg|ogn|lan|lol)\b/i;
    for (const [raw] of count) { const n = raw.replace(/^=+/, "").trim(); if (EVENT.test(n) && !have.has(key(n)) && have.add(key(n))) e.push({ name: n, aliases: [] }); }
    // Split names people use on their own, filed under a bigger league: LCK Cup, LEC Versus, LCS Lock-In, IEM Katowice.
    const add = (n, aliases = []) => { if (!have.has(key(n)) && have.add(key(n))) e.push({ name: n, aliases }); };
    for (const { Name } of await cargo({ tables: "Tournaments", fields: "Name", where: 'League IN ("Intel Extreme Masters","LoL Champions Korea","LoL EMEA Championship","League of Legends Championship Series")' })) {
      const city = Name.match(/^IEM (?:Season )?\d+ (?!.*Qualifier)(.+?)(?: Amateur)?$/)?.[1], part = Name.match(/^(LCK|LEC|LCS) (?:\d{4} )?(Cup|Versus|Lock[- ]In|Mid-Season Showdown|Championship)\b/);
      if (city) add(`IEM ${city}`, [`Intel Extreme Masters ${city}`]);
      if (part) add(`${part[1]} ${part[2].replace("Lock In", "Lock-In")}`);
    }
    return { source: `Leaguepedia Cargo: all ${rows.length} rows of Leagues (with their initials) + every other Tournaments.League named like a competition + named parts of the LCK, LEC, LCS and IEM (LCK Cup, IEM Katowice)`, ...plain(e) };
  },
  LOL_LCS_TEAMS: () => leagueTeams("LCS (NA LCS, LCS and LTA North)", ["North America League Championship Series", "League of Legends Championship Series", "League of Legends Championship of The Americas North"]),
  LOL_LEC_TEAMS: () => leagueTeams("LEC and EU LCS", ["Europe League Championship Series", "LoL EMEA Championship"]),
  async LOL_WORLDS_TEAMS() {
    const games = new Map();
    for (const g of await worldsGames()) for (const t of [g.Team1, g.Team2]) games.set(t, (games.get(t) ?? 0) + 1);
    return { source: `Leaguepedia Cargo ScoreboardGames: every team with a game at Worlds, Play-Ins included, 2011-2026`, ...(await teams(games)) };
  },
  async LOL_WORLDS_FINAL_PICKS() {
    const n = new Map();
    const finals = await worldsFinals();
    for (const f of finals) for (const g of f) for (const c of `${g.Team1Picks},${g.Team2Picks}`.split(",")) if (c.trim()) n.set(c.trim(), (n.get(c.trim()) ?? 0) + 1);
    return { source: `Leaguepedia Cargo ScoreboardGames: the picks of all ${finals.flat().length} games of the ${finals.length} Worlds finals, 2011-2026`,
      ...byQuantile([...n].map(([name, score]) => ({ name, score })), { cuts: { plankton: 0, schooler: 0.1, rare: 0.35 } }) };
  },
  async LOL_WORLDS_CHAMPION_PLAYERS() {
    const finals = await worldsFinals(), score = new Map();
    for (const f of finals) {
      const z = f.at(-1), team = z.Winner === "1" ? z.Team1 : z.Team2, base = z.OverviewPage.replace(/\/.*/, "");
      const where = `Team='${team}' AND OverviewPage IN ('${base}','${base}/Main Event','${base}/Play-In')`;
      for (const r of await cargo({ tables: "ScoreboardPlayers", fields: "Link,COUNT(*)=N", group_by: "Link", where })) score.set(r.Link, (score.get(r.Link) ?? 0) + +r.N);
    }
    return { source: `Leaguepedia Cargo: players of the winning team at all ${finals.length} Worlds, 2011-2026 (ScoreboardPlayers: anyone with at least one game at that event)`,
      ...byQuantile(await people(score), { cuts: { plankton: 0, schooler: 0.15, rare: 0.45 }, shortForms: "nicknames" }) };
  },
  async SC2_FINALISTS() {
    const gsl = await page("Global StarCraft II League"), es = await page("StarCraft II in esports");
    const e = new Map();
    const add = (text) => {
      for (const [, before, nick, after] of text.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").matchAll(/([^\s|">]+(?: [^\s|">]+)?) "([^"\n]+)" ([^<(|\n{]+)/g)) {
        const x = e.get(key(nick)) ?? e.set(key(nick), { name: nick, aliases: [] }).get(key(nick));
        x.aliases.push(`${before.trim()} ${after.trim()}`, `${after.trim()} ${before.trim()}`);
      }
    };
    add(gsl.slice(gsl.indexOf("===Code S and other"), gsl.indexOf("===Pre-Season")));
    add(es.slice(es.indexOf("==List of StarCraft II World Champions"), es.indexOf("==International competition")));
    return { source: "Wikipedia: Global StarCraft II League (every major GSL final) and StarCraft II in esports (every world final)", ...plain([...e.values()], { shortForms: "nicknames" }) };
  },
  async SC2_MAPS() {
    const w = await page("Ladder seasons/StarCraft II", SC);
    const pool = [...w.slice(w.indexOf("==Map Pools")).matchAll(/^[:*]*\*[^\n]*$/gm)].flatMap((l) => [...l[0].matchAll(/\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]/g)].map((m) => noParen(m[2] ?? m[1])));
    const missions = new Set((await category("StarCraft II missions", SC).catch(() => [])).map((m) => key(m.name)));
    const cat = (await category("StarCraft II maps", SC)).map((m) => m.name);
    const names = [...new Map([...pool, ...cat].map((n) => [key(n), n.replace(/^'+|'+$/g, "").trim()])).values()].filter((n) => n && !missions.has(key(n)) && !/^(List|File|Category|Ladder|Map)\b/i.test(n));
    const red = await redirectsInto("StarCraft II maps", SC);
    const e = names.map((name) => ({ name, aliases: [name.replace(/\s+(LE|SE|TE|CE)$/, ""), `${name.replace(/\s+(LE|SE|TE|CE)$/, "")} LE`, ...red.filter(([, to]) => key(noParen(to)) === key(name)).map(([a]) => noParen(a))] }));
    return { source: `StarCraft Wiki: map pools of every ladder season (${new Set(pool.map(key)).size}) + Category:StarCraft II maps (${cat.length})`, ...plain(e) };
  },
  async TFT_TRAITS() {
    const e = new Map();
    for (const [n, s] of await tftSets()) {
      // Set 15's file also lists ~140 power-ups as traits, so there a champion must have it. Elsewhere all count (Exalted,
      // Reunion: traits a champion only gets in play).
      const used = new Set(s.champions.flatMap((c) => c.traits ?? [])), cast = new Set(s.champions.map((c) => c.name));
      for (const t of s.traits) if (t.name && !/^Choose |[a-z]\/[A-Z]/.test(t.name) && !(n === 13 && cast.has(t.name)) && (n !== 15 || used.has(t.name) || used.has(t.apiName))) (e.get(key(t.name)) ?? e.set(key(t.name), { name: t.name.trim(), sets: new Set() }).get(key(t.name))).sets.add(n);
    }
    return { source: TFT_SRC, method: `Every trait in each set's file (${e.size} names); Set 15's power-ups are left out.`, ...plain([...e.values()]) };
  },
  async TFT_FIVE_COSTS() {
    const e = new Map();
    for (const [, s] of await tftSets()) for (const c of s.champions) if (c.cost === 5 && c.name && c.traits?.length) e.set(key(noParen(c.name)), { name: noParen(c.name) });
    return { source: TFT_SRC, method: "Champions with cost 5 and at least one trait, any set.", ...plain([...e.values()]) };
  },
  async TFT_AUGMENTS() {
    const e = new Map();
    for (const [n, s, d] of await tftSets()) {
      if (n < 6) continue;
      const ids = s.augments ? new Set(s.augments) : null;
      for (const i of d.items) {
        if (!i.name || /[@{}<>]|^TFT|_/.test(i.name) || !(ids ? ids.has(i.apiName) : new RegExp(`^TFT${n}_Augment`).test(i.apiName ?? ""))) continue;
        const name = roman(i.name).replace(/^Trait: /, "");
        const x = e.get(key(name)) ?? e.set(key(name), { name, aliases: [] }).get(key(name));
        if (i.name.trim() !== name) x.aliases.push(i.name.trim());
      }
    }
    const all = [...e.values()], common = all.filter((x) => isCommonWord(x.name));
    return { source: `${TFT_SRC} (augments start in Set 6)`, method: "Augment names with tier marks (I, II, III, +) dropped. Everyday words count typed exactly.",
      ...plain(all.filter((x) => !common.includes(x))), exact: common.map((x) => x.name) };
  },
};

// ── Leaguepedia helpers ───────────────────────────────────────────────────────
const PLAIN = (s) => noParen(s).replace(/\.(NA|EU|CIS|Vietnam|LAN|A)$/, "");
/** Team names → entries with every redirect and short name Leaguepedia knows, ranked by games. */
async function teams(games) {
  const names = [...games.keys()], alt = new Map();
  const quote = (l) => l.map((x) => `"${x.replace(/"/g, "")}"`).join(",");
  for (const c of chunks(names, 40)) {
    const canon = new Map();
    for (const r of await cargo({ tables: "TeamRedirects", fields: "AllName,_pageName=P", where: `AllName IN (${quote(c)})` })) canon.set(r.AllName, r.P);
    const pages = [...new Set(c.map((t) => canon.get(t) ?? t))], reds = new Map();
    for (const r of await cargo({ tables: "TeamRedirects", fields: "AllName,_pageName=P", where: `_pageName IN (${quote(pages)})` })) reds.set(r.P, [...(reds.get(r.P) ?? []), r.AllName]);
    for (const r of await cargo({ tables: "Teams", fields: "Name,OverviewPage,Short", where: `OverviewPage IN (${quote(pages)})` })) reds.set(r.OverviewPage, [...(reds.get(r.OverviewPage) ?? []), r.Short, r.Name]);
    for (const t of c) alt.set(t, (reds.get(canon.get(t) ?? t) ?? []).filter(Boolean).map(PLAIN));
  }
  const merged = new Map();
  for (const [t, score] of games) {
    const name = PLAIN(t), x = merged.get(key(name)) ?? merged.set(key(name), { name, aliases: [], score: 0 }).get(key(name));
    x.score += score;
    x.aliases.push(...(alt.get(t) ?? []));
  }
  const list = [...merged.values()], out = byQuantile(list, { cuts: { plankton: 0, schooler: 0.12, rare: 0.4 }, shortForms: "nicknames" });
  // byQuantile drops two-letter aliases, but C9, G2, T1 and KT are what people type. Most games first.
  const taken = new Set([...merged.keys(), ...Object.keys(out.aliases).map(key)]);
  for (const e of list.sort((a, b) => b.score - a.score)) for (const a of e.aliases) if (key(a).length === 2 && !taken.has(key(a)) && taken.add(key(a))) out.aliases[a] = e.name;
  return out;
}
async function leagueTeams(label, leagues) {
  const games = new Map();
  for (const side of ["Team1", "Team2"])
    for (const r of await cargo({ tables: "ScoreboardGames,Tournaments", join_on: "ScoreboardGames.OverviewPage=Tournaments.OverviewPage", fields: `ScoreboardGames.${side}=T,Tournaments.Name=E,COUNT(*)=N`,
      group_by: `ScoreboardGames.${side},Tournaments.Name`, where: `Tournaments.League IN (${leagues.map((l) => `"${l}"`).join(",")}) AND Tournaments.TournamentLevel="Primary"` }))
      if (!/promotion|qualifier|expansion/i.test(r.E)) games.set(r.T, (games.get(r.T) ?? 0) + +r.N);
  return { source: `Leaguepedia Cargo ScoreboardGames: every team with a game in the ${label}, by games played (promotion and qualifier events left out)`, ...(await teams(games)) };
}
let WG;
const worldsGames = async () => (WG ??= (await cargo({ tables: "ScoreboardGames", fields: "OverviewPage,DateTime_UTC,GameId,Team1,Team2,Team1Picks,Team2Picks,Winner",
  where: 'OverviewPage LIKE "%Season World Championship%" OR OverviewPage LIKE "Season _ World Championship%"' }))
  .filter((g) => /^(Season \d|20\d\d Season) World Championship(\/(Main Event|Play-In))?$/.test(g.OverviewPage)));
/** The games of each Worlds final: the event's last series (same GameId but for the game number). */
async function worldsFinals() {
  const by = Map.groupBy((await worldsGames()).filter((g) => !g.OverviewPage.endsWith("/Play-In")), (g) => g.OverviewPage);
  return [...by.values()].map((l) => {
    l.sort((a, b) => (a["DateTime UTC"] < b["DateTime UTC"] ? -1 : 1));
    const series = (g) => g.GameId.replace(/_\d+$/, "");
    return l.filter((g) => series(g) === series(l.at(-1)));
  });
}
