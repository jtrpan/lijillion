// Blue Jays, Senators, MLB, Raptors, dunk contest and Super Bowl lists (Dec 2026). MLB Stats API and NHL stats API first;
// Wikipedia only where no league API has the data (dunk contest, Super Bowl, one Raptors season). Every prompt using
// these sets headByHand, so the order here (by the stat itself, or most wins then most recent) only sorts the list.
import { byGames, get, onlyOne, wikiNicks, wikitext } from "../lib.mjs";
import { stats } from "./sports.mjs";

const MLB = "https://statsapi.mlb.com/api/v1";
const JAYS = 141, YEAR = new Date().getFullYear();
const JR = /,?\s+(Jr\.?|Sr\.?|II|III)$/;

/** Rows [{ name, n }] (the same name is summed) → a list file: most first, surnames and the nicknames only one of them has. */
async function people(rows, source, method, nicks = "List of baseball nicknames") {
  const m = new Map();
  for (const { name, n = 1 } of rows) if (name) m.set(name, (m.get(name) ?? 0) + n);
  const all = [...m].map(([name, gp]) => ({ name, gp })).sort((a, b) => b.gp - a.gp);
  if (all.length < 6) throw new Error(`only ${all.length} names from ${source}`);
  const { aliases, shortForms } = byGames(all, 0, 0), names = all.map((p) => p.name);
  for (const n of names) if (JR.test(n) && !m.has(n.replace(JR, ""))) aliases[n.replace(JR, "")] ??= n; // "Vladimir Guerrero" unless his dad is on it
  if (nicks) onlyOne((await wikiNicks(nicks)).map(([n, who]) => [n.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/,$/, ""), who]), names, aliases);
  return { source: source.replace("#", all.length), method, tiers: { schooler: names }, aliases, shortForms };
}
/** Season stat lines for Jays teams: [{ name, year, stat }]. type R = regular season, P = playoffs. */
async function jays(groups, years, type = "R") {
  const out = [];
  for (const year of years) for (const group of groups) {
    const d = await get(`${MLB}/stats?stats=season&group=${group}&season=${year}&teamId=${JAYS}&playerPool=ALL&limit=500&gameType=${type}`);
    for (const x of d.stats[0]?.splits ?? []) out.push({ name: x.player.fullName, year, stat: x.stat });
  }
  return out;
}
// Draft round codes: C, C-1 (1991-2004) and C-A (2007-12) are the supplemental first round; C-B, 2C, 4C are later ones.
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const roster = (years) => async () => people((await jays(["hitting", "pitching"], years)).map((r) => ({ name: r.name, n: r.stat.gamesPlayed })),
  `MLB Stats API (season hitting + pitching stats, teamId 141): all # Blue Jays who played in ${years.join(" or ")}`, "Every player with a regular-season game for Toronto those years, most games first.");
const award = (ids, label, team) => async () => {
  let rows = [];
  for (const id of ids) rows.push(...(await get(`${MLB}/awards/${id}/recipients?sportId=1`)).awards);
  rows = rows.filter((r) => r.player && (!team || r.team?.id === team)).sort((a, b) => b.season - a.season);
  return people(rows.map((r) => ({ name: r.player.nameFirstLast })), `MLB Stats API (awards/{${ids.join(",")}}/recipients): every ${label}, ${rows.length} awards, # people`, `Every ${label}, most first, then most recent.`);
};
const sens = (type, min, stat, label, opts = {}) => async () => {
  const rows = (await stats("skater", { aggregate: opts.aggregate ?? false, stat, filter: `gameTypeId=${type} and franchiseId=30`, keep: (r) => r[stat] >= min }))
    .filter((r) => (!opts.season || r.seasonId === opts.season) && (!opts.pos || r.positionCode === opts.pos));
  return { rows: rows.map((r) => ({ name: r.skaterFullName, n: opts.count ? 1 : r[stat] })), source: `NHL stats API (skater summary, franchiseId 30): all # ${label}` };
};
const sensList = (...a) => async () => { const { rows, source } = await sens(...a)(); return people(rows, source, `Every one of the ${a[3]}, most first.`, "List of ice hockey nicknames"); };

const tableRows = (w, from) => w.slice(w.indexOf(from)).split(/\n\|-/).slice(1);

export default {
  JAYS_ALL_STARS: award(["ALAS"], "Blue Jays All-Star", JAYS),
  JAYS_1992_93: roster([1992, 1993]),
  JAYS_2015_16: roster([2015, 2016]),
  async JAYS_PLAYOFF_HOMERS() {
    const rows = (await jays(["hitting"], range(1985, YEAR), "P")).filter((r) => r.stat.homeRuns > 0);
    return people(rows.map((r) => ({ name: r.name, n: r.stat.homeRuns })), "MLB Stats API (postseason hitting stats, teamId 141, 1985 on): all # Blue Jays with a playoff home run", "Every Blue Jay with a postseason home run for Toronto, most first.");
  },
  async JAYS_MANAGERS() {
    const rows = [];
    for (const y of range(1977, YEAR)) for (const c of (await get(`${MLB}/teams/${JAYS}/coaches?season=${y}`)).roster ?? [])
      if (/^(Interim )?Manager$/.test(c.job)) rows.push({ name: c.person.fullName });
    const w = await wikitext("List of Toronto Blue Jays managers"); // adds the acting ones (1991)
    const have = new Set(rows.map((r) => r.name));
    for (const m of w.matchAll(/\{\{sortname\|([^|}]+)\|([^|}\n]+)/gi)) if (!have.has(`${m[1]} ${m[2]}`)) rows.push({ name: `${m[1]} ${m[2]}` });
    return people(rows, "MLB Stats API (teams/141/coaches, 1977 on) + Wikipedia: List of Toronto Blue Jays managers: all #", "Every manager, interim ones included, most seasons first.");
  },
  async JAYS_OPENING_DAY() {
    const rows = [];
    for (const y of range(1977, YEAR)) {
      const g = (await get(`${MLB}/schedule?sportId=1&teamId=${JAYS}&season=${y}&gameType=R&startDate=${y}-03-01&endDate=${y}-07-31`)).dates[0].games[0];
      const box = await get(`${MLB}/game/${g.gamePk}/boxscore`), t = box.teams[box.teams.home.team.id === JAYS ? "home" : "away"];
      rows.push({ name: t.players[`ID${t.pitchers[0]}`].person.fullName });
    }
    return people(rows, "MLB Stats API (first game's box score each season, 1977 on): all # Blue Jays Opening Day starters", "The first pitcher in Toronto's first box score every season, most starts first.");
  },
  async JAYS_FIRST_ROUNDERS() {
    const rows = [];
    for (const y of range(1977, YEAR)) for (const r of (await get(`${MLB}/draft/${y}?teamId=${JAYS}`)).drafts.rounds)
      for (const p of r.picks) if (/^(1|C|C-1|C-A)$/.test(p.pickRound) && p.person?.fullName) rows.push({ name: p.person.fullName });
    return people(rows.reverse(), "MLB Stats API (draft/<year>?teamId=141, 1977 on): all # first-round and supplemental first-round picks, signed or not", "Every first-round or supplemental first-round pick, most recent first.");
  },
  SENS_70_POINTS: sensList(2, 70, "points", "Senators with a 70-point season", { count: true }),
  SENS_100_PIM: sensList(2, 100, "penaltyMinutes", "Senators with 100 penalty minutes in a season", { count: true }),
  SENS_PLAYOFF_GOALS: sensList(3, 1, "goals", "Senators with a playoff goal"),
  SENS_DEFENCEMEN: sensList(2, 0, "gamesPlayed", "defencemen who played for the Senators", { pos: "D" }),
  async SENS_2017_RUN() {
    const { rows } = await sens(3, 0, "gamesPlayed", "", { season: 20162017 })();
    const g = (await stats("goalie", { aggregate: false, stat: "gamesPlayed", filter: "gameTypeId=3 and franchiseId=30", keep: () => true })).filter((r) => r.seasonId === 20162017);
    rows.push(...g.map((r) => ({ name: r.goalieFullName, n: r.gamesPlayed })));
    return people(rows, "NHL stats API (skater + goalie summary, 2016-17 playoffs, franchiseId 30): all # Senators who played", "Everyone who played for Ottawa in the 2017 playoffs, most games first.", "List of ice hockey nicknames");
  },
  async MLB_MVP() { // the API starts in 1931; Wikipedia's tables add the Chalmers (1911-14) and League Awards (1922-29)
    const r = await award(["ALMVP", "NLMVP"], "AL or NL MVP")(), w = await wikitext("Major League Baseball Most Valuable Player Award");
    const old = w.slice(w.indexOf("==Chalmers Award ("), w.indexOf("==BBWAA Most Valuable Player (")).split("\n").filter((l) => /^!\s*scope="row"/.test(l))
      .map((l) => l.match(/\{\{sort\|[^|]+\|\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/)?.[1]).filter(Boolean);
    if (old.length < 20) throw new Error(`only ${old.length} early MVPs`);
    const all = await people([...r.tiers.schooler.map((name) => ({ name })), ...old.filter((n) => !r.tiers.schooler.includes(n)).map((name) => ({ name, n: 0 }))], `${r.source}; Wikipedia: Major League Baseball Most Valuable Player Award, for the 1911-14 and 1922-29 awards (${new Set(old).size} people)`, r.method);
    return all;
  },
  MLB_HR_DERBY: award(["HRDERBYWIN"], "Home Run Derby winner"),
  async MLB_500_HR() {
    const d = await get(`${MLB}/stats/leaders?leaderCategories=homeRuns&statType=career&statGroup=hitting&limit=100&sportId=1`); // no statGroup → homers allowed, etc.
    const rows = d.leagueLeaders.find((l) => l.statGroup === "hitting").leaders.filter((l) => +l.value >= 500);
    return people(rows.map((l) => ({ name: l.person.fullName, n: +l.value })), "MLB Stats API (stats/leaders, hitting, homeRuns, career): all # players with 500+", "Every player with 500 or more career home runs, most first.");
  },
  async RAPTORS_2019() {
    const w = await wikitext("2018–19 Toronto Raptors season"), rows = [];
    const s = w.slice(w.indexOf("Player statistics=="));
    for (const m of s.slice(0, s.indexOf("==Transactions==")).matchAll(/\{\{sortname\|([^|}]+)\|([^|}\n]+)/gi)) rows.push({ name: `${m[1]} ${m[2]}` });
    return people(rows, "Wikipedia: 2018–19 Toronto Raptors season, player statistics tables (regular season + playoffs): all # players", "Everyone who played for Toronto in 2018-19, playoffs or not.", "List of nicknames in basketball");
  },
  async NBA_DUNK_CONTEST() {
    const rows = [];
    for (const r of tableRows(await wikitext("NBA Slam Dunk Contest"), '{| class="wikitable sortable mw-datatable')) {
      const m = r.match(/\{\{flag icon\|[^}]+\}\}\s*\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/);
      if (m) rows.push({ name: (m[2] ?? m[1]).replace(/\s*\([^)]*\)$/, "") });
    }
    return people(rows.reverse(), `Wikipedia: NBA Slam Dunk Contest, winners table (${rows.length} contests, # people)`, "Every NBA Slam Dunk Contest winner, most wins first, then most recent.", "List of nicknames in basketball");
  },
  async SUPER_BOWL_WINNERS() {
    const names = tableRows(await wikitext("List of Super Bowl champions"), '{| class="wikitable sortable sticky-header"').filter((r) => /'''\d+'''/.test(r))
      .map((r) => r.match(/\{\{Sort\|[^|]+\|\[\[\d{4} [^|\]]+ season\|([^\]]+)\]\]/)?.[1]).filter(Boolean); // the first team listed won
    const m = new Map();
    names.forEach((n, i) => m.set(n, { n: (m.get(n)?.n ?? 0) + 1, last: i }));
    return { source: `Wikipedia: List of Super Bowl champions (${names.length} games, ${m.size} teams, as named when they won)`, method: "Every winner, as named that season, most titles first, then most recent.",
      tiers: { schooler: [...m].sort((a, b) => b[1].n - a[1].n || b[1].last - a[1].last).map(([n]) => n) }, shortForms: "nicknames" };
  },
};
