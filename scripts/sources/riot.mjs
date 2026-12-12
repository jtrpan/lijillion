// League champions (Riot Data Dragon), ranked by how often pros picked them since 2019 (Leaguepedia ScoreboardPlayers):
// what a LoL esports fan has actually seen. build-data then cuts that order to Krillion's tier sizes. The famous head
// (Teemo is popular but rarely picked by pros) is hand-tiered in each prompt, which always wins.
import { get } from "../lib.mjs";
import { cargo } from "./esports.mjs";

let PICKS;
const picks = async () => (PICKS ??= new Map((await cargo({ tables: "ScoreboardPlayers", fields: "Champion, COUNT(*)=N",
  where: 'DateTime_UTC >= "2019-01-01"', group_by: "Champion", order_by: "COUNT(*) DESC" })).map((r) => [r.Champion, Number(r.N)])));

const ranked = (tag) => async () => {
  const [v] = await get("https://ddragon.leagueoflegends.com/api/versions.json");
  const champs = Object.values((await get(`https://ddragon.leagueoflegends.com/cdn/${v}/data/en_US/champion.json`)).data).filter((c) => !tag || c.tags.includes(tag));
  const n = await picks();
  const names = champs.map((c) => c.name).sort((a, b) => (n.get(b) ?? 0) - (n.get(a) ?? 0));
  return { source: `Riot Data Dragon v${v}: ${champs.length} champions${tag ? ` tagged ${tag} (first or second tag)` : ""}`,
    method: "Ranked by pro picks since 2019 (Leaguepedia ScoreboardPlayers, COUNT per champion).", tiers: { schooler: names }, aliases: {} };
};

export default {
  LEAGUE_CHAMPIONS: ranked(),
  LEAGUE_ASSASSINS: ranked("Assassin"),
  LEAGUE_MARKSMEN: ranked("Marksman"),
  LEAGUE_TANKS: ranked("Tank"),
  LEAGUE_SUPPORTS: ranked("Support"),
  LEAGUE_MAGES: ranked("Mage"),
  LEAGUE_FIGHTERS: ranked("Fighter"),
};
