import { aliasMap, clean, flat, get, lastWords, named, surname, withAliases, wikitext } from "../lib.mjs";

function section(text, title) {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.replace(/^=+|=+$/g, "").trim() === title);
  if (start < 0) throw new Error(`Wikipedia page has no ${title} section`);
  const level = lines[start].match(/^=+/)[0].length;
  const end = lines.findIndex((line, i) => i > start && /^={2,}/.test(line) && line.match(/^=+/)[0].length <= level);
  return lines.slice(start + 1, end < 0 ? lines.length : end).join("\n");
}

function links(text) {
  return [...text.matchAll(/\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]/g)]
    .map(([, target, label]) => clean(label ?? target))
    .filter(Boolean);
}

function tableNames(text, title) {
  const table = section(text, title).match(/\{\|[\s\S]*?\n\|\}/)?.[0];
  if (!table) throw new Error(`Wikipedia ${title} section has no table`);
  const rows = table.split(/\r?\n\|-\r?\n/);
  const names = [];
  for (const row of rows) {
    const cells = row.replace(/^\|-\r?\n/, "").split(/\r?\n(?=[|!])/);
    const first = cells[0]?.trim() ?? "";
    if (!/^(?:\|\s*(?:align=center\|)?\s*(?:\d+|—)|!\s*scope="row"\s*\|\s*\d+)/.test(first)) continue;
    const cell = cells[1]?.replace(/^[|!]/, "").trim();
    if (!cell) continue;
    const name = links(cell)[0] ?? clean(cell.replace(/\{\{[^}]*\}\}/g, ""));
    if (name) names.push(name);
  }
  return [...new Set(names)];
}

function peopleList(names, source) {
  return {
    source,
    tiers: flat("deep-cut", names),
    aliases: aliasMap(withAliases(named(names), surname)),
  };
}

export default {
  async SENATORS_CAPTAINS() {
    const page = await wikitext("Ottawa Senators");
    const captainSection = section(page, "Team captains");
    const names = [...new Set(captainSection.split("\n").filter((line) => /^\*\s/.test(line)).flatMap(links))];
    if (!names.length) throw new Error("Wikipedia Team captains section contained no captains");
    return peopleList(names, "Wikipedia Ottawa Senators article, Team captains section (modern franchise, 1992 to present; includes co-captains)");
  },

  async SENATORS_COACHES_AND_GMS() {
    const coachesPage = await wikitext("List of Ottawa Senators head coaches");
    const managersPage = await wikitext("List of Ottawa Senators general managers");
    const names = [...new Set([
      ...tableNames(coachesPage, "Head coaches"),
      ...tableNames(managersPage, "General managers"),
    ])];
    if (!names.length) throw new Error("Wikipedia Senators coach and GM tables contained no names");
    return peopleList(names, "Wikipedia lists of Ottawa Senators head coaches and general managers (modern franchise, 1992 to present; interim coaches included)");
  },

  async SENATORS_PLAYOFF_OPPONENTS() {
    const names = new Set();
    const latestSeason = new Date().getUTCFullYear();
    for (let year = 1992; year <= latestSeason; year++) {
      if (year === 2004) continue; // the NHL cancelled the 2004-05 season; no schedule exists
      const season = `${year}${year + 1}`;
      const schedule = await get(`https://api-web.nhle.com/v1/club-schedule-season/OTT/${season}`);
      for (const game of schedule.games.filter((game) => game.gameType === 3)) {
        const opponent = game.homeTeam.abbrev === "OTT" ? game.awayTeam : game.homeTeam;
        names.add(`${opponent.placeName.default} ${opponent.commonName.default}`);
      }
    }
    if (!names.size) throw new Error("NHL schedules contained no Senators playoff opponents");
    const list = [...names];
    return {
      source: `NHL.com schedule API: every Ottawa playoff game (gameType=3), seasons 1992-93 through ${latestSeason}-${latestSeason + 1}; the cancelled 2004-05 season has no schedule`,
      tiers: flat("deep-cut", list),
      aliases: aliasMap(withAliases(named(list), lastWords)),
      shortForms: "nicknames",
    };
  },
};
