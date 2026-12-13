// Valorant game data from the valorant-api.com API mirror. Hand answers tier the famous head.
import { get } from "../lib.mjs";

const ROOT = "https://valorant-api.com/v1";
const playableAgents = async () => (await get(`${ROOT}/agents?isPlayableCharacter=true`)).data
  .filter((a) => a.isPlayableCharacter && a.displayName);
const simple = (source, names) => ({ source, method: "Complete names from the game data endpoint; existing hand answers tier the famous head.",
  tiers: { "deep-cut": [...new Set(names)].sort((a, b) => a.localeCompare(b)) } });

export default {
  async VALORANT_AGENTS() {
    const agents = await playableAgents();
    return simple(`${ROOT}/agents?isPlayableCharacter=true: ${agents.length} playable agents`, agents.map((a) => a.displayName));
  },
  async VALORANT_MAPS() {
    const excluded = new Set(["Range", "The Range", "Basic Training", "Skirmish"]);
    const maps = (await get(`${ROOT}/maps`)).data.filter((m) => m.displayName && !excluded.has(m.displayName));
    return simple(`${ROOT}/maps: all named maps except Range, Basic Training, and Skirmish`, maps.map((m) => m.displayName));
  },
  async VALORANT_GUNS() {
    const weapons = (await get(`${ROOT}/weapons`)).data.filter((w) => w.displayName && w.weaponStats);
    return simple(`${ROOT}/weapons: buyable firearms (weaponStats present; melee excluded)`, weapons.map((w) => w.displayName));
  },
  async VALORANT_ULTIMATES() {
    const agents = await playableAgents();
    const names = agents.flatMap((a) => (a.abilities ?? []).filter((x) => x.slot === "Ultimate" && x.displayName).map((x) => x.displayName));
    return simple(`${ROOT}/agents?isPlayableCharacter=true: every playable agent's Ultimate ability`, names);
  },
};
