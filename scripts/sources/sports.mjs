// Sports answer lists from the leagues' own data: NHL records API (records.nhl.com: trophies, draft, franchises),
// NHL stats API (api.nhle.com), MLB Stats API (statsapi.mlb.com). Ranked by how often / how recently, best known first.
import { get, wikitext } from "../lib.mjs";

const REC = "https://records.nhl.com/site/api";
const rank = (rows) => { // rows: [{ name, year }] → names, most wins first, then most recent
  const m = new Map();
  for (const { name, year } of rows) { const e = m.get(name) ?? { n: 0, last: 0 }; e.n++; e.last = Math.max(e.last, year); m.set(name, e); }
  return [...m].sort((a, b) => b[1].n - a[1].n || b[1].last - a[1].last).map(([n]) => n);
};

/** Every winner of an NHL trophy (records API award-details, status WINNER). team: the trophy goes to a team. */
const trophy = (id, label, { team = false } = {}) => async () => {
  const d = (await get(`${REC}/award-details?cayenneExp=trophyId=${id}&include=team.fullName`)).data.filter((r) => r.status === "WINNER");
  const rows = d.map((r) => ({ name: team ? r.team?.fullName : r.fullName, year: Math.floor(r.seasonId / 10000) })).filter((r) => r.name);
  const names = rank(rows);
  return { source: `NHL records API (records.nhl.com/site/api/award-details, trophyId ${id}): every ${label} winner, ${rows.length} awards`,
    method: `Every ${label} winner. Ranked by number of wins, then most recent.`, tiers: { schooler: names } };
};

const STATS = "https://api.nhle.com/stats/rest/en";
const COMMON_COLOURS = new Set(["red", "blue", "black", "white", "green", "brown", "gold", "cardinal"]);
// Since Dec 2026 the stats API wants a season range and its clauses in alphabetical order ("CANONICAL_ORDER").
const canonical = (f) => [...f.split(" and "), "seasonId<=20262027", "seasonId>=19171918"].sort().join(" and ");
/** Every row of an NHL stats report (all pages), sorted by `stat` desc, while keep(row) holds. */
export async function stats(kind, { aggregate = true, stat, filter = "gameTypeId=2", keep }) {
  const out = [];
  for (let start = 0; ; start += 100) {
    const sort = encodeURIComponent(JSON.stringify([{ property: stat, direction: "DESC" }, { property: "playerId", direction: "ASC" }]));
    const d = (await get(`${STATS}/${kind}/summary?isAggregate=${aggregate}&isGame=false&start=${start}&limit=100&sort=${sort}&cayenneExp=${encodeURIComponent(canonical(filter))}`)).data;
    const ok = d.filter(keep);
    out.push(...ok);
    if (d.length < 100 || ok.length < d.length) return out;
  }
}
const career = (stat, min, label) => async () => {
  const rows = await stats("skater", { stat, keep: (r) => r[stat] >= min });
  return { source: `NHL stats API (api.nhle.com skater summary, career regular season): all ${rows.length} players with ${label}`,
    method: `Every player with ${label}, most first.`, tiers: { schooler: rows.map((r) => r.skaterFullName) } };
};
const seasons = (stat, min, label, filter = "") => async () => {
  const rows = await stats("skater", { aggregate: false, stat, filter: `gameTypeId=2${filter}`, keep: (r) => r[stat] >= min }); // most first: stops below min
  const names = rank(rows.map((r) => ({ name: r.skaterFullName, year: Math.floor(r.seasonId / 10000) })));
  return { source: `NHL stats API (api.nhle.com skater summary by season): ${rows.length} ${label} seasons by ${names.length} players`,
    method: `Every player with a ${label} season, most such seasons first.`, tiers: { schooler: names } };
};
const draft = (filter, label) => async () => {
  const d = (await get(`${REC}/draft?cayenneExp=${encodeURIComponent(filter)}&sort=draftYear`)).data;
  const names = rank(d.map((r) => ({ name: r.playerName, year: r.draftYear })));
  return { source: `NHL records API (records.nhl.com/site/api/draft): every ${label}, ${d.length} picks`, method: `Every ${label}, most recent first.`, tiers: { schooler: names } };
};

/** Every recipient of MLB Stats API awards (several ids for one award, e.g. ALCY + NLCY). */
const mlbAward = (ids, label) => async () => {
  const rows = [];
  for (const id of ids) rows.push(...(await get(`https://statsapi.mlb.com/api/v1/awards/${id}/recipients?sportId=1`)).awards);
  const names = rank(rows.map((r) => ({ name: r.player?.nameFirstLast, year: +r.season })).filter((r) => r.name));
  return { source: `MLB Stats API (statsapi.mlb.com/api/v1/awards/{${ids.join(",")}}/recipients): every ${label}, ${rows.length} awards`,
    method: `Every ${label}, most wins first, then most recent.`, tiers: { schooler: names } };
};

async function currentProTeams({ includeCfl = true } = {}) {
  const nhl = (await get("https://api-web.nhle.com/v1/standings/now")).standings.map((t) => t.teamName.default);
  const mlb = (await get("https://statsapi.mlb.com/api/v1/teams?sportId=1")).teams.map((t) => t.name);
  const espn = async (sport, league) => {
    const data = await get(`https://site.api.espn.com/apis/site/v2/sports/${sport}/${league}/teams?limit=1000`);
    return data.sports.flatMap((s) => s.leagues.flatMap((l) => l.teams.map(({ team }) => team.displayName)));
  };
  const nba = await espn("basketball", "nba");
  const nfl = await espn("football", "nfl");
  const cfl = includeCfl ? await espn("football", "cfl") : undefined;
  const counts = [nhl.length, nba.length, mlb.length, nfl.length, ...(cfl ? [cfl.length] : [])];
  const expected = includeCfl ? "32,30,30,32,9" : "32,30,30,32";
  if (counts.join(",") !== expected) throw new Error(`Unexpected NHL/NBA/MLB/NFL${includeCfl ? "/CFL" : ""} team counts: ${counts.join("/")}`);
  const leagues = { NHL: nhl, NBA: nba, MLB: mlb, NFL: nfl, ...(cfl ? { CFL: cfl } : {}) };
  return {
    leagues,
    names: [...new Set(Object.values(leagues).flat())],
    source: `NHL API standings; MLB Stats API current teams; ESPN team APIs for NBA and NFL${cfl ? " and CFL" : ""}`,
    method: `All current team names from league APIs (NHL ${nhl.length}, NBA ${nba.length}, MLB ${mlb.length}, NFL ${nfl.length}${cfl ? `, CFL ${cfl.length}` : ""}).`,
  };
}

function isColorWord(word, colors) {
  const lower = word.toLowerCase();
  const singular = lower.endsWith("s") ? lower.slice(0, -1) : lower;
  if (colors.has(lower) || colors.has(singular) || (lower.endsWith("en") && colors.has(lower.slice(0, -2)))) return true;
  if ([...colors].some((color) => color.length >= 5 && lower.startsWith(color))) return true;
  return [...colors].some((color) => singular.startsWith(color) && colors.has(singular.slice(color.length)));
}

export default {
  async PRO_TEAM_COLOURS() {
    const { names, source, method } = await currentProTeams();
    const page = await wikitext("List of colors (alphabetical)");
    const fetchedColors = new Set([...page.matchAll(/\|\s*2=\[\[([^|\]]+)(?:\|([^\]]+))?\]\]/g)]
      .map((m) => (m[2] ?? m[1].split("#").at(-1)).replace(/<[^>]*>/g, "").trim())
      .filter((name) => /^[A-Za-z]+$/.test(name))
      .map((name) => name.toLowerCase()));
    if ([...COMMON_COLOURS].some((color) => !fetchedColors.has(color))) {
      throw new Error("The fetched color-name source no longer contains the prompt's common color words");
    }
    const teams = names.filter((name) => name.split(/\s+/).some((word) => isColorWord(word, COMMON_COLOURS)));
    if (teams.length !== 16) throw new Error(`Expected 16 current pro teams with color words, found ${teams.length}: ${teams.join(" | ")}`);
    return {
      source: `${source}; Wikipedia: List of colors (alphabetical)`,
      method: `${method} Filtered by the prompt's common color words, verified against the fetched color list.`,
      tiers: { "deep-cut": teams },
    };
  },
  async PRO_TEAMS_WITHOUT_S() {
    const { names, source, method } = await currentProTeams({ includeCfl: false });
    const teams = names.filter((name) => !/s$/i.test(name));
    if (teams.length !== 11) throw new Error(`Expected 11 current NHL/NBA/MLB teams whose names do not end in S, found ${teams.length}: ${teams.join(" | ")}`);
    return {
      source,
      method: `${method} Filtered team names that do not end in S.`,
      tiers: { "deep-cut": teams },
    };
  },
  async SWIM_EVENTS() {
    const page = await wikitext("Swimming at the 2024 Summer Olympics");
    const linkedEvents = [...page.matchAll(/\[\[Swimming at the 2024 Summer Olympics\s*[–-]\s*((?:Men's|Women's|Mixed)[^\]|]+)(?:\|[^\]]*)?\]\]/g)]
      .map((m) => m[1].trim());
    const poolEvents = [...new Set(linkedEvents.map((name) => name.replace(/(\d)-metre/g, "$1 metre")))];
    const marathonDistance = page.match(/Marathon swimming\]\] consisted of two events: the men's and women's (\d+) kilometer races/)?.[1];
    if (poolEvents.length !== 35 || !marathonDistance) {
      throw new Error(`Expected 35 pool events and a two-race marathon event, found ${poolEvents.length} pool names`);
    }
    const names = [
      ...poolEvents,
      `Men's ${marathonDistance} kilometre marathon swimming`,
      `Women's ${marathonDistance} kilometre marathon swimming`,
    ];
    if (names.length !== 37) throw new Error(`Expected all 37 Paris 2024 swimming events, found ${names.length}`);
    const aliases = {};
    for (const name of names) {
      for (const alias of [
        name.replace(/\bmetre\b/g, "m").replaceAll(" × ", "x"),
        name.replace(/\bkilometre\b/g, "km").replace(/\bmetre\b/g, "m").replaceAll(" × ", "x"),
        name.replace(/\bmetre\b/g, "").replaceAll(" × ", "x").replace(/\bfreestyle\b/g, "free").replace(/\s+/g, " ").trim(),
      ]) if (alias !== name && !aliases[alias]) aliases[alias] = name;
    }
    return {
      source: "Wikipedia: Swimming at the 2024 Summer Olympics, all linked event pages; pool schedule cited to World Aquatics and marathon schedule cited to the IOC",
      method: "All 35 pool events and both marathon swims, from the Paris 2024 event page.",
      tiers: { "deep-cut": names },
      aliases,
    };
  },
  MLB_WS_MVP: mlbAward(["WSMVP"], "World Series MVP"),
  MLB_CY_YOUNG: mlbAward(["MLBCY", "ALCY", "NLCY"], "Cy Young winner"),
  NHL_500_GOALS: career("goals", 500, "500+ career goals"),
  NHL_1000_POINTS: career("points", 1000, "1,000+ career points"),
  NHL_50_GOALS: seasons("goals", 50, "50-goal"),
  SENS_30_GOALS: seasons("goals", 30, "30-goal Senators", " and franchiseId=30"),
  NHL_FIRST_OVERALL: draft("overallPickNumber=1", "#1 overall pick"),
  async NHL_GOALIE_GOALS() {
    const rows = [];
    for (const g of [2, 3]) rows.push(...await stats("goalie", { stat: "goals", filter: `gameTypeId=${g}`, keep: (r) => r.goals > 0 }));
    const names = [...new Set(rows.map((r) => r.goalieFullName))];
    return { source: `NHL stats API (api.nhle.com goalie summary, regular season + playoffs): ${names.length} goalies credited with a goal`,
      method: "Every goalie credited with a goal, regular season or playoffs.", tiers: { "deep-cut": names } };
  },
  NHL_CALDER: trophy(4, "Calder Trophy"),
  NHL_HART: trophy(8, "Hart Trophy"),
  NHL_NORRIS: trophy(11, "Norris Trophy"),
  NHL_VEZINA: trophy(18, "Vezina Trophy"),
  NHL_CONN_SMYTHE: trophy(7, "Conn Smythe Trophy"),
  NHL_PRESIDENTS: trophy(14, "Presidents' Trophy", { team: true }),
  NHL_STANLEY_CUP: trophy(1, "Stanley Cup", { team: true }),
};
