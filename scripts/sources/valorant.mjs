// Valorant game data from the valorant-api.com API mirror. Hand answers tier the famous head.
import { get, wikiRedirects, wikitext } from "../lib.mjs";

const ROOT = "https://valorant-api.com/v1";
const playableAgents = async () => (await get(`${ROOT}/agents?isPlayableCharacter=true`)).data
  .filter((a) => a.isPlayableCharacter && a.displayName);
const simple = (source, names) => ({ source, method: "Complete names from the game data endpoint; existing hand answers tier the famous head.",
  tiers: { "deep-cut": [...new Set(names)].sort((a, b) => a.localeCompare(b)) } });

export default {
  async VALORANT_AGENTS() {
    const agents = await playableAgents(), names = agents.map((a) => a.displayName);
    // Real names and short forms: the Valorant Wiki's redirects (Sabine Callas → Viper, Sunwoo Han → Jett).
    return { ...simple(`${ROOT}/agents?isPlayableCharacter=true: ${agents.length} playable agents + valorant.fandom.com redirects`, names), aliases: await wikiRedirects(names, "https://valorant.fandom.com") };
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
  async VALORANT_AGENT_COUNTRIES() {
    const raw = await wikitext("Template:Agent Infobox Shortcut", "https://valorant.fandom.com");
    const display = new Intl.DisplayNames(["en"], { type: "region" });
    const countries = new Set();
    for (const match of raw.matchAll(/^\|origin\s*=\s*([^\n]*)/gmi)) {
      for (const flag of match[1].matchAll(/\{\{fi\|([^}|]+)\}\}/gi)) {
        const code = flag[1].trim().toUpperCase();
        const country = code === "SCO" || code === "ENG" ? "United Kingdom" : display.of(code);
        if (country && country !== code) countries.add(country);
      }
    }
    return { source: `VALORANT Wiki Template:Agent Infobox Shortcut: all flagged agent origins (${countries.size} countries)`,
      method: "Fetched the shared agent infobox shortcut, extracted every origin country flag, normalized England and Scotland flags to the United Kingdom, and excluded origins without country flags such as alternate Earths.",
      tiers: { "deep-cut": [...countries].sort((a, b) => a.localeCompare(b)) } };
  },
};
