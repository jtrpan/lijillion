// League champions by Riot's own class tags (Data Dragon). Familiarity = the hand tiers of "Name a League champion"
// in prompts.ts (James's picks: Plankton/Wrister there → Wrister here, unlisted → Snipe, Bar Down/Michigan → Bar Down).
import { PROMPTS } from "../../src/data/prompts.ts";
import { get } from "../lib.mjs";

const HAND = new Map(PROMPTS.find((p) => p.id === "lol-champion").answers.map((a) => [a.text, a.tier]));
const TIER = { plankton: "schooler", "too-clever": "schooler", schooler: "schooler", rare: "rare", "deep-cut": "deep-cut", "one-in-a-krillion": "deep-cut" };

const byTag = (tag) => async () => {
  const [v] = await get("https://ddragon.leagueoflegends.com/api/versions.json");
  const champs = Object.values((await get(`https://ddragon.leagueoflegends.com/cdn/${v}/data/en_US/champion.json`)).data).filter((c) => c.tags.includes(tag));
  const tiers = { schooler: [], rare: [], "deep-cut": [] };
  for (const c of champs) tiers[TIER[HAND.get(c.name) ?? "rare"]].push(c.name);
  return { source: `Riot Data Dragon v${v}: ${champs.length} champions tagged ${tag} (first or second tag)`,
    method: "Tiers from the hand tiers of lol-champion in prompts.ts (unlisted champions are Snipes).", tiers, aliases: {} };
};

export default {
  LEAGUE_ASSASSINS: byTag("Assassin"),
  LEAGUE_MARKSMEN: byTag("Marksman"),
  LEAGUE_TANKS: byTag("Tank"),
  LEAGUE_SUPPORTS: byTag("Support"),
  LEAGUE_MAGES: byTag("Mage"),
  LEAGUE_FIGHTERS: byTag("Fighter"),
};
