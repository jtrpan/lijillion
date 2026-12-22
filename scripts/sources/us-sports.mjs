// Baseball, NBA and NFL lists (Dec 2026). MLB from the MLB Stats API; people ranked by how often their English Wikipedia
// page was read in the 12 months to Nov 2026 (Wikimedia pageviews REST API), found through Wikidata's MLB.com player ID
// (P3541) so a "Frank Thomas" can't pick up the wrong page. Then cut to Krillion's tier sizes by build-data.
import { byQuantile, get, noParen, sparql, surname, views, wikitext, withAliases } from "../lib.mjs"; // unique surnames are aliases ("Ohtani")


/** MLB person id → English Wikipedia title, via Wikidata P3541. */
async function mlbTitles(ids) {
  const out = new Map();
  for (let i = 0; i < ids.length; i += 150) {
    const rows = await sparql(`SELECT ?id ?a WHERE { VALUES ?id { ${ids.slice(i, i + 150).map((x) => `"${x}"`).join(" ")} } ?p wdt:P3541 ?id. ?a schema:about ?p; schema:isPartOf <https://en.wikipedia.org/> }`);
    for (const r of rows) out.set(r.id, decodeURIComponent(r.a.split("/wiki/")[1]).replace(/_/g, " "));
  }
  return out;
}
/** [{ id, name }] MLB people → tiers by page reads; anyone Wikidata can't place still counts (Bar Down). */
async function mlbPeople(people) {
  const uniq = [...new Map(people.map((p) => [String(p.id), p])).values()];
  const titles = await mlbTitles(uniq.map((p) => String(p.id)));
  const entries = [];
  for (const p of uniq) entries.push({ name: p.name, score: titles.has(String(p.id)) ? await views(titles.get(String(p.id))) : 0 });
  return { entries, placed: titles.size };
}
const award = (ids, label) => async () => {
  const rows = [];
  for (const id of ids) rows.push(...(await get(`https://statsapi.mlb.com/api/v1/awards/${id}/recipients?sportId=1`)).awards);
  const { entries, placed } = await mlbPeople(rows.filter((r) => r.player).map((r) => ({ id: r.player.id, name: r.player.nameFirstLast })));
  return { source: `MLB Stats API (statsapi.mlb.com/api/v1/awards/{${ids.join(",")}}/recipients): every ${label}, ${rows.length} awards, ${entries.length} people; Wikidata P3541 → English Wikipedia (${placed} placed); Wikimedia pageviews Dec 2025–Nov 2026`,
    method: `Every ${label}. Ranked by English Wikipedia page reads over the last 12 months (fame).`, ...byQuantile(withAliases(entries, surname)) };
};
const careerClub = (stat, min, label) => async () => {
  const d = await get(`https://statsapi.mlb.com/api/v1/stats/leaders?leaderCategories=${stat}&statType=career&limit=200&sportId=1`);
  const rows = d.leagueLeaders[0].leaders.filter((l) => +l.value >= min);
  const { entries, placed } = await mlbPeople(rows.map((l) => ({ id: l.person.id, name: l.person.fullName })));
  return { source: `MLB Stats API (statsapi.mlb.com/api/v1/stats/leaders, ${stat}, career): all ${rows.length} players with ${label}; Wikidata P3541 → English Wikipedia (${placed} placed); Wikimedia pageviews Dec 2025–Nov 2026`,
    method: `Every player with ${label}. Ranked by English Wikipedia page reads over the last 12 months (fame).`, ...byQuantile(withAliases(entries, surname)) };
};

// ── NBA and NFL: no open league API for awards, so Wikipedia's tables (people ranked by page reads, as above). ──
const rows = (w, from = '{| class="wikitable') => w.slice(w.indexOf(from)).split(/\n\|-/).slice(1);
/** The person in a table cell: {{sortname|First|Last|link}} or [[Link|Text]]. */
function person(cell) {
  let m = cell.match(/\{\{sortname\|([^|}]*)\|([^|}]*)(?:\|([^|}=]*))?/i);
  if (m) { const name = `${m[1]} ${m[2]}`.trim(); return { name, title: m[3]?.trim() || name }; }
  m = cell.match(/\[\[([^|\]#]+)(?:\|([^\]]+))?\]\]/);
  return m && { name: noParen(m[2] ?? m[1]).trim(), title: m[1].trim() };
}
async function wikiPeople(page, pick, label, from) {
  const found = rows(await wikitext(page), from).map(pick).filter(Boolean);
  const uniq = [...new Map(found.map((p) => [p.title, p])).values()];
  const entries = [];
  for (const p of uniq) entries.push({ name: p.name, score: await views(p.title) });
  return { source: `Wikipedia: ${page} (${found.length} winners, ${uniq.length} people); Wikimedia pageviews Dec 2025–Nov 2026`,
    method: `Every ${label}. Ranked by English Wikipedia page reads over the last 12 months (fame).`, ...byQuantile(withAliases(entries, surname)) };
}
const rowHeader = (r) => { const m = r.match(/\n!\s*scope="row"[^\n|]*\|([^\n]+)/); return m && person(m[1]); };
/** Teams, most titles first, then most recent (rows are oldest first). */
function teamTiers(names, page, label) {
  const m = new Map();
  names.forEach((n, i) => m.set(n, { n: (m.get(n)?.n ?? 0) + 1, last: i }));
  const order = [...m].sort((a, b) => b[1].n - a[1].n || b[1].last - a[1].last).map(([n]) => n);
  return { source: `Wikipedia: ${page} (${names.length} titles, ${order.length} teams, as named when they won)`, method: `Every ${label}, as named that season. Ranked by titles, then most recent.`, tiers: { schooler: order } };
}

export default {
  NBA_ROOKIE_OF_YEAR: () => wikiPeople("NBA Rookie of the Year Award", rowHeader, "NBA Rookie of the Year", '{| class="wikitable plainrowheaders sortable'),
  NBA_DUNK_CONTEST: () => wikiPeople("NBA Slam Dunk Contest", (r) => { const m = r.match(/\{\{flag icon\|[^}]+\}\}\s*(\[\[[^\]]+\]\])/); return m && person(m[1]); }, "Slam Dunk Contest winner", '{| class="wikitable sortable mw-datatable'),
  NFL_MVP: () => wikiPeople("AP NFL Most Valuable Player", rowHeader, "AP NFL MVP", '{| class="wikitable sortable plainrowheaders"'),
  NFL_FIRST_PICK: () => wikiPeople("List of first overall National Football League draft picks", (r) => { const c = r.split(/\n\|/)[2]; return c && person(c); }, "first overall NFL draft pick"),
  async NBA_CHAMPIONS() {
    const page = "List of NBA champions";
    // The winner is the bold team in each Finals row (the yellow highlight only marks some).
    const names = rows(await wikitext(page), '{| class="wikitable sortable sticky-header"').filter((r) => /\[\[\d{4} (BAA|NBA) Finals\||\{\{nbafy\|\d{4}\}\}/.test(r))
      .map((r) => r.match(/'''+\[\[[^|\]]+\|([^\]]+)\]\]/)?.[1]?.replace(/'/g, "").trim()).filter(Boolean);
    return teamTiers(names, page, "NBA (and BAA) champion");
  },
  async SUPER_BOWL_WINNERS() {
    const page = "List of Super Bowl champions";
    const names = rows(await wikitext(page), '{| class="wikitable sortable sticky-header"').filter((r) => /'''\d+'''/.test(r))
      .map((r) => r.match(/\{\{Sort\|[^|]+\|\[\[\d{4} [^|\]]+ season\|([^\]]+)\]\]/)?.[1]).filter(Boolean); // the first team listed won
    return teamTiers(names, page, "Super Bowl winner");
  },
  MLB_MVP: award(["ALMVP", "NLMVP"], "AL or NL MVP"),
  MLB_ROOKIE_OF_YEAR: award(["MLBROY", "ALROY", "NLROY"], "Rookie of the Year"),
  MLB_HR_DERBY: award(["HRDERBYWIN"], "Home Run Derby winner"),
  MLB_500_HR: careerClub("homeRuns", 500, "500+ career home runs"),
  MLB_3000_HITS: careerClub("hits", 3000, "3,000+ career hits"),
};
