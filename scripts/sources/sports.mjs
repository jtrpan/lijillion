// Sports answer lists from the leagues' own data: NHL records API (records.nhl.com: trophies, draft, franchises),
// NHL stats API (api.nhle.com), MLB Stats API (statsapi.mlb.com). Ranked by how often / how recently, best known first.
import { get } from "../lib.mjs";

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
/** Every row of an NHL stats report (all pages), sorted by `stat` desc, while keep(row) holds. */
async function stats(kind, { aggregate = true, stat, filter = "gameTypeId=2", keep }) {
  const out = [];
  for (let start = 0; ; start += 100) {
    const sort = encodeURIComponent(JSON.stringify([{ property: stat, direction: "DESC" }, { property: "playerId", direction: "ASC" }]));
    const d = (await get(`${STATS}/${kind}/summary?isAggregate=${aggregate}&isGame=false&start=${start}&limit=100&sort=${sort}&cayenneExp=${encodeURIComponent(filter)}`)).data;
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
  const rows = await stats("skater", { aggregate: false, stat, filter: `gameTypeId=2 and ${stat}>=${min}${filter}`, keep: () => true });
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

export default {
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
