// LoL esports team rosters (Leaguepedia Cargo), with old handles, leet-free spellings and real names as aliases.
// Every list: a familiarity score per entry, then byQuantile(). Hand answers in prompts.ts still win.
import { byQuantile, get, isCommonWord, key, noParen, wikitext, wikidata } from "../lib.mjs";

// ── Leaguepedia (lol.fandom.com) Cargo ─────────────────────────────────────────
const LP = "https://lol.fandom.com/api.php?";
/** Every row of a Cargo query (pages of 500). get() retries Leaguepedia's HTTP-200 {error} rate limits. */
export async function cargo(p) {
  const out = [];
  for (let offset = 0; ; offset += 500) {
    const d = await get(LP + new URLSearchParams({ action: "cargoquery", format: "json", limit: "500", offset: String(offset), ...p }));
    const rows = d.cargoquery.map((r) => r.title);
    out.push(...rows);
    if (rows.length < 500) return out;
  }
}
const q = (s) => `'${s.replace(/'/g, "\\'")}'`;
const inList = (field, xs) => `${field} IN (${xs.map(q).join(",")})`;
export const chunks = (xs, n) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

/** "H0R0" → "HORO", "Incarnati0n" → "Incarnation": fans type letters for leetspeak digits. */
const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t" };
const unleet = (s) => (/[a-z]/i.test(s) && /[013457]/.test(s) ? s.replace(/[013457]/g, (d) => LEET[d]) : null);

/**
 * Resolve Leaguepedia player links (which may be old names / redirects) to one entry per person:
 * name = current handle (Players.ID), aliases = every other handle they played under, the leet-free spelling and
 * their real name ("Lee Sang-hyeok"). `score` adds up per link.
 */
export async function people(scores) {
  const links = [...scores.keys()];
  const canon = new Map();
  for (const c of chunks(links, 60)) {
    for (const r of await cargo({ tables: "PlayerRedirects=PR", fields: "PR.AllName,PR.OverviewPage", where: inList("PR.AllName", c) }))
      canon.set(r.AllName, r.OverviewPage);
  }
  const pages = new Map(); // OverviewPage → { score }
  for (const [l, s] of scores) {
    const pg = canon.get(l) ?? l;
    pages.set(pg, (pages.get(pg) ?? 0) + s);
  }
  const info = new Map();
  const alts = new Map();
  for (const c of chunks([...pages.keys()], 60)) {
    for (const r of await cargo({ tables: "Players=P", fields: "P.OverviewPage,P.ID,P.Name", where: inList("P.OverviewPage", c) })) info.set(r.OverviewPage, r);
    for (const r of await cargo({ tables: "PlayerRedirects=PR", fields: "PR.OverviewPage,PR.ID", where: inList("PR.OverviewPage", c) }))
      alts.set(r.OverviewPage, [...(alts.get(r.OverviewPage) ?? []), r.ID]);
  }
  return [...pages].map(([pg, score]) => {
    const p = info.get(pg);
    const name = noParen(p?.ID || pg);
    const handles = [...new Set([...(alts.get(pg) ?? []).map(noParen), name])];
    const aliases = [...handles, ...handles.map(unleet), p?.Name && /\s/.test(p.Name.trim()) ? p.Name.trim() : null].filter((a) => a && key(a) !== key(name));
    return { name, aliases: [...new Set(aliases)], score, page: pg };
  });
}

/** Everyone who played for these teams: scoreboard games (+1 per roster listing, so 2012-13 players without scoreboards count). */
async function roster(teams, { role, extraWhere = "" } = {}) {
  const scores = new Map();
  const add = (l, n) => l && scores.set(l, (scores.get(l) ?? 0) + n);
  const sp = await cargo({ tables: "ScoreboardPlayers=SP", fields: "SP.Link,COUNT(*)=N", group_by: "SP.Link",
    where: inList("SP.Team", teams) + (role ? ` AND SP.Role=${q(role)}` : "") + extraWhere });
  for (const r of sp) add(r.Link, Number(r.N));
  const tp = await cargo({ tables: "TournamentPlayers=TP", fields: "TP.Link,TP.Role,TP.OverviewPage", where: inList("TP.Team", teams) });
  const PLAYER = /^(Top|Jungle|Mid|Bot|Support)$/;
  for (const r of tp) if (role ? r.Role === role : PLAYER.test(r.Role)) add(r.Link, 1);
  return people(scores);
}

const TEAMS = {
  T1: ["T1", "SK Telecom T1", "SK Telecom T1 1", "SK Telecom T1 2", "SK Telecom T1 K", "SK Telecom T1 S"],
  GENG: ["Gen.G", "KSV eSports", "KSV", "Samsung Galaxy", "Samsung Blue", "Samsung White", "Samsung Ozone"],
  TSM: ["TSM", "Team SoloMid"],
  G2: ["G2 Esports", "Gamers2"],
  FNATIC: ["Fnatic"],
  C9: ["Cloud9"],
};
const rosterList = (teams, role, cuts) => async () => {
  const entries = await roster(teams, { role });
  return { source: `Leaguepedia Cargo: ScoreboardPlayers (games) + TournamentPlayers (rosters) for ${teams.join(" / ")}${role ? `, role ${role}` : ""}; ` +
    "PlayerRedirects + Players for old handles and real names. Score = games played (+1 per tournament roster).", ...byQuantile(entries, { cuts: { plankton: 0, ...cuts } }) };
};

/** Every team that played an LCK (or OGN Champions, its old name) game, by games played. Invited foreign teams from the
 *  early OGN seasons are left out. Leaguepedia names its sub-rosters ("SK Telecom T1 K"): those stay, as real names. */
async function lckTeams() {
  const games = new Map();
  for (const side of ["Team1", "Team2"])
    for (const r of await cargo({ tables: "ScoreboardGames", fields: `${side}=T, COUNT(*)=N`, group_by: side,
      where: 'OverviewPage LIKE "LCK/%" OR OverviewPage LIKE "Champions/%"' }))
      games.set(noParen(r.T), (games.get(noParen(r.T)) ?? 0) + Number(r.N));
  const FOREIGN = /^(Counter Logic Gaming|CLG|Fnatic|Dignitas|Team WE|ahq|Alienware|Team Hunters)/;
  const entries = [...games].filter(([t]) => !FOREIGN.test(t)).map(([name, score]) => ({ name, score, aliases: [] }));
  return { source: `Leaguepedia Cargo (ScoreboardGames): ${entries.length} teams that played LCK or OGN Champions games, by games`,
    ...byQuantile(entries, { cuts: { plankton: 0, schooler: 0.1, rare: 0.35 } }) };
}

export default {
  async LEAGUE_WORLDS_FINALS_MVP() {
    const raw = await wikitext("World Championship", "https://lol.fandom.com");
    const overview = raw.match(/== Overview ==([\s\S]*?)(?=\n== )/)?.[1] ?? "";
    const names = [...overview.matchAll(/\{\{player\|[^|}]*\|([^|}]+)\}\}/g)]
      .map((m) => m[1].replace(/\s+\([^)]*\)$/, "").trim()).filter((n) => n && !/^not officially/i.test(n));
    return { source: `Leaguepedia World Championship Overview: all Finals MVP cells through the latest played Worlds (${names.length} awards)`,
      method: "Fetched the complete Leaguepedia World Championship overview table and extracted only player templates in the Finals MVP column; unassigned and future blank rows are omitted.",
      tiers: { "deep-cut": [...new Set(names)] } };
  },
  async LEAGUE_WORLDS_FINAL_CITIES() {
    const raw = await wikitext("World Championship", "https://lol.fandom.com");
    const overview = raw.match(/== Overview ==([\s\S]*?)(?=\n== )/)?.[1] ?? "";
    const rows = overview.split(/\n\|-\n/).slice(2);
    const cities = rows.flatMap((row) => {
      const cells = [...row.matchAll(/^\|\s*(.*)$/gm)].map((m) => m[1]);
      const year = row.match(/(?:19|20)\d{2}/)?.[0];
      const venue = cells[1]?.replace(/<br\s*\/?\s*>/gi, " ").replace(/\{\{flag\|[^}]+\}\}/g, "");
      const city = venue?.match(/,\s*([^,|]+)\s*$/)?.[1]?.trim();
      return year && Number(year) <= 2026 && city ? [city] : [];
    });
    const aliases = { Brooklyn: "New York" };
    return { source: `Leaguepedia World Championship Overview: final venues from 2011 through 2026 (${new Set(cities).size} cities)`,
      method: "Fetched the complete overview table, selected the Finals Venue cell for every event through 2026, and extracted the city following the venue name; Brooklyn is an alias for New York.",
      tiers: { "deep-cut": [...new Set(cities.filter((c) => c !== "Brooklyn"))] }, aliases };
  },
  async LEAGUE_WORLDS_WINNERS() {
    const rows = await cargo({ tables: "TournamentResults", fields: "Team,Place_Number,OverviewPage",
      where: 'Place_Number=1 AND OverviewPage LIKE "%World Championship%"', order_by: "OverviewPage ASC" });
    const events = rows.filter((r) => /^(?:Season \d+ World Championship|\d{4} Season World Championship)$/.test(r.OverviewPage));
    const rawNames = [...new Set(events.map((r) => r.Team))];
    const quoted = rawNames.map((name) => `'${name.replace(/'/g, "\\'")}'`).join(",");
    const teamRows = await cargo({ tables: "Teams", fields: "Name,RenamedTo", where: `Name IN (${quoted})` });
    const renamed = new Map(teamRows.filter((t) => t.RenamedTo).map((t) => [t.Name, t.RenamedTo]));
    const sourceNames = new Set(rawNames);
    const names = rawNames.filter((n) => !(renamed.has(n) && sourceNames.has(renamed.get(n))));
    const aliases = Object.fromEntries(rawNames.filter((n) => renamed.has(n) && sourceNames.has(renamed.get(n))).map((n) => [n, renamed.get(n)]));
    return { source: `Leaguepedia Cargo TournamentResults: champions from all ${events.length} World Championship main events; Teams.RenamedTo resolves ${Object.keys(aliases).length} name change(s)`,
      method: "Fetched all first-place TournamentResults attached to World Championship pages, then excluded qualifiers, regional finals, play-ins, and main-event subpages by their source page titles.",
      tiers: { "deep-cut": names.sort() }, aliases };
  },
  async LEAGUE_WORLDS_FINAL_LOSERS() {
    const rows = await cargo({ tables: "TournamentResults", fields: "Team,Place_Number,OverviewPage",
      where: 'Place_Number=2 AND OverviewPage LIKE "%World Championship%"', order_by: "OverviewPage ASC" });
    const finals = rows.filter((r) => /^(?:Season \d+ World Championship|\d{4} Season World Championship)$/.test(r.OverviewPage));
    const raw = [...new Set(finals.map((r) => r.Team))];
    const teams = await cargo({ tables: "Teams", fields: "Name,RenamedTo", where: inList("Name", raw) });
    const renamed = new Map(teams.filter((t) => t.RenamedTo).map((t) => [t.Name, t.RenamedTo]));
    const names = raw.filter((n) => !(renamed.has(n) && raw.includes(renamed.get(n))));
    const aliases = Object.fromEntries(raw.filter((n) => renamed.has(n) && raw.includes(renamed.get(n))).map((n) => [n, renamed.get(n)]));
    return { source: `Leaguepedia Cargo TournamentResults: runner-up teams from all ${finals.length} World Championship finals`,
      method: "Fetched all Place_Number=2 results on the 2011–2026 main World Championship overview pages; team renames are resolved when the successor is also a finalist.",
      tiers: { "deep-cut": names.sort() }, aliases };
  },
  async LEAGUE_FAKER_WORLDS_CHAMPIONS() {
    const rows = await cargo({ tables: "ScoreboardPlayers", fields: "Champion,OverviewPage,COUNT(*)=N",
      where: 'Link="Faker" AND OverviewPage LIKE "%World Championship%"', group_by: "Champion,OverviewPage" });
    const games = new Map();
    for (const r of rows) {
      const year = r.OverviewPage.match(/\b(20\d{2}) Season World Championship\b/)?.[1] ??
        (r.OverviewPage.startsWith("Season 3 World Championship") ? "2013" : null);
      if (!year || Number(year) > 2026 || !r.Champion) continue;
      games.set(r.Champion, (games.get(r.Champion) ?? 0) + Number(r.N));
    }
    const entries = [...games].map(([name, score]) => ({ name, score }));
    return { source: `Leaguepedia Cargo ScoreboardPlayers: Faker's champions in Worlds games (2013–2026; ${entries.length} champions)`,
      method: "Fetched Faker's ScoreboardPlayers rows from World Championship pages, grouped by champion and event page, then included 2013–2026 event years only; ranked by Worlds games played.",
      ...byQuantile(entries, { cuts: { plankton: 0, schooler: 0.1, rare: 0.35 } }) };
  },
  async LEAGUE_WORLDS_PENTAKILL_PLAYERS() {
    const rows = await cargo({ tables: "Pentakills", fields: "Link,OverviewPage",
      where: 'OverviewPage LIKE "%World Championship%"' });
    const worlds = rows.filter((r) => /^(?:Season \d+ World Championship|\d{4} Season World Championship)(?:\/|$)/.test(r.OverviewPage));
    const scores = new Map();
    for (const r of worlds) scores.set(r.Link, (scores.get(r.Link) ?? 0) + 1);
    const entries = await people(scores);
    return { source: `Leaguepedia Cargo Pentakills: ${worlds.length} recorded pentakills at Worlds, by ${entries.length} player names`,
      method: "Fetched the Pentakills Cargo table and kept entries whose OverviewPage is a World Championship event (including play-ins and main event), excluding IEM and other tournaments with 'World Championship' in their name. Player redirects and real names were resolved through Leaguepedia.",
      ...byQuantile(entries, { cuts: { plankton: 0, schooler: 0.1, rare: 0.35 } }) };
  },
  async LEAGUE_MSI_FINALISTS() {
    const rows = await cargo({ tables: "TournamentResults", fields: "Team,Place_Number,OverviewPage",
      where: '(Place_Number=1 OR Place_Number=2) AND OverviewPage LIKE "%Mid-Season Invitational%"', order_by: "OverviewPage ASC" });
    const finals = rows.filter((r) => /^20(?:1[5-9]|2[0-6]) Mid-Season Invitational$/.test(r.OverviewPage));
    const scores = new Map();
    for (const r of finals) scores.set(r.Team, (scores.get(r.Team) ?? 0) + 1);
    const entries = [...scores].map(([name, score]) => ({ name, score }));
    return { source: `Leaguepedia Cargo TournamentResults: finalists (places 1 and 2) from ${new Set(finals.map((r) => r.OverviewPage)).size} MSI finals, 2015–2026`,
      method: "Fetched TournamentResults for Mid-Season Invitational overview pages and retained only the 2015–2026 finals with Place_Number 1 or 2; teams are ranked by final appearances.",
      ...byQuantile(entries, { cuts: { plankton: 0, schooler: 0.15, rare: 0.4 } }) };
  },
  async LEAGUE_TEAMS_BEATING_T1_WORLDS() {
    const rows = await cargo({ tables: "ScoreboardGames", fields: "LossTeam,OverviewPage",
      where: 'OverviewPage LIKE "%World Championship%" AND LossTeam IN (\'T1\',\'SK Telecom T1\')' });
    const raw = [...new Set(rows.map((r) => r.LossTeam))];
    const quoted = raw.map(q).join(",");
    const games = await cargo({ tables: "ScoreboardGames", fields: "WinTeam,COUNT(*)=N",
      where: `OverviewPage LIKE "%World Championship%" AND LossTeam IN (${quoted})`, group_by: "WinTeam" });
    const entries = games.map((r) => ({ name: r.WinTeam, score: Number(r.N) }));
    return { source: `Leaguepedia Cargo ScoreboardGames: all World Championship games where T1/SK Telecom T1 was the losing team (${entries.length} opponents)`,
      method: "Queried every scoreboard game whose OverviewPage is a World Championship event and whose LossTeam is T1 or its former name SK Telecom T1; opponents are the corresponding WinTeam values, ranked by games won.",
      ...byQuantile(entries, { cuts: { plankton: 0, schooler: 0.1, rare: 0.35 } }) };
  },
  async CAEDREL_TEAMS() {
    // Leaguepedia's player game and tournament roster records, keyed to Caedrel's player link.
    const scores = new Map();
    for (const [table, weight] of [["ScoreboardPlayers", 1], ["TournamentPlayers", 1]]) {
      const rows = await cargo({ tables: table, fields: "Team, COUNT(*)=N", where: 'Link="Caedrel"', group_by: "Team" });
      for (const r of rows) scores.set(r.Team, (scores.get(r.Team) ?? 0) + Number(r.N) * weight);
    }
    const entries = [...scores].map(([name, score]) => ({ name, score }));
    return { source: `Leaguepedia Cargo: ${entries.length} teams from Caedrel's ScoreboardPlayers and TournamentPlayers records`,
      ...byQuantile(entries, { cuts: { plankton: 0, schooler: 0.2, rare: 0.55 } }) };
  },
  LCK_TEAMS: lckTeams,
  T1_TOP: rosterList(TEAMS.T1, "Top", { schooler: 0.3, rare: 0.6 }),
  T1_JUNGLE: rosterList(TEAMS.T1, "Jungle", { schooler: 0.3, rare: 0.6 }),
  T1_MID: rosterList(TEAMS.T1, "Mid", { schooler: 0.3, rare: 0.6 }),
  T1_BOT: rosterList(TEAMS.T1, "Bot", { schooler: 0.3, rare: 0.6 }),
  T1_SUPPORT: rosterList(TEAMS.T1, "Support", { schooler: 0.3, rare: 0.6 }),
  T1_PLAYERS: rosterList(TEAMS.T1, null, { schooler: 0.25, rare: 0.55 }),
  TSM_PLAYERS: rosterList(TEAMS.TSM, null, { schooler: 0.2, rare: 0.55 }),
  G2_PLAYERS: rosterList(TEAMS.G2, null, { schooler: 0.2, rare: 0.55 }),
  FNATIC_PLAYERS: rosterList(TEAMS.FNATIC, null, { schooler: 0.2, rare: 0.55 }),
  GENG_PLAYERS: rosterList(TEAMS.GENG, null, { schooler: 0.2, rare: 0.55 }),
  C9_PLAYERS: rosterList(TEAMS.C9, null, { schooler: 0.2, rare: 0.55 }),
};

