// Hearthstone Battlegrounds from HearthstoneJSON (api.hearthstonejson.com: every card, from the game files). One request.
// Minions: everything that has been in the Battlegrounds pool (it has a tavern tier). Familiarity: in today's pool at
// tier 1-3 → Wrister (you see them every game), today's pool at tier 4-7 → Snipe, removed minions → Bar Down
// (minus one-word common-word names like the "Snake" token, so a random word can't score).
// Heroes: in order of release (card id), so the 2019 originals are the most familiar.
import { get, isCommonWord, key } from "../lib.mjs";

const URL = "https://api.hearthstonejson.com/v1/latest/enUS/cards.json";
const SOURCE = "HearthstoneJSON (api.hearthstonejson.com/v1/latest/enUS/cards.json)";

/**
 * "Sylvanas Windrunner" → Sylvanas, "Kel'Thuzad, the Inevitable" → Kel'Thuzad. Any card with that name is a right answer,
 * so a shared short name goes to the oldest card (names come oldest first). Common words ("King", "Old") never.
 */
function shortNames(names, firstWord = true) {
  const full = new Set(names.map(key)), out = {};
  for (const n of names) for (const a of [n.split(/,| the /)[0], firstWord && n.split(" ")[0]].filter(Boolean))
    if (a.length > 2 && !/ (of|in|on|to|at|for|from|with)$/i.test(a) && !full.has(key(a)) && !isCommonWord(a) && !Object.keys(out).some((k) => key(k) === key(a))) out[a] = n;
  return out;
}

const tribe = (race, label) => async () => {
  const cards = (await get(URL)).filter((c) => c.type === "MINION" && c.techLevel && !c.battlegroundsNormalDbfId && (c.races ?? []).includes(race));
  const best = new Map(); // one entry per name: today's pool beats old versions
  for (const c of cards) {
    if (/\[/.test(c.name)) continue; // "[BGTEMPLATE] VFX Dummy"
    if (!c.isBattlegroundsPoolMinion && isCommonWord(c.name)) continue; // old tokens: "Snake", "Crab", "Beetle"
    const tier = c.isBattlegroundsPoolMinion ? (c.techLevel <= 3 ? "schooler" : "rare") : "deep-cut";
    const rank = ["schooler", "rare", "deep-cut"].indexOf(tier) * 10 + (c.techLevel ?? 9); // low tavern tiers are seen most
    if (!best.has(c.name) || rank < best.get(c.name)[1]) best.set(c.name, [tier, rank]);
  }
  const tiers = { schooler: [], rare: [], "deep-cut": [] };
  for (const [name, [t]] of [...best].sort((a, b) => a[1][1] - b[1][1])) tiers[t].push(name);
  return { source: `${SOURCE}: ${best.size} ${label} that have been Battlegrounds minions`,
    method: "Today's pool, tavern tier 1-3 → Wrister, 4-7 → Snipe; removed from the pool → Bar Down.", tiers,
    aliases: shortNames([...best.keys()], false) }; // "Kalecgos, Arcane Aspect" → Kalecgos (not first words: "Timewarped")
};

export default {
  async HSBG_HEROES() {
    const heroes = (await get(URL)).filter((c) => c.battlegroundsHero && c.type === "HERO").sort((a, b) => a.dbfId - b.dbfId);
    const names = [...new Set(heroes.map((c) => c.name))];
    const cut = (f) => Math.round(names.length * f);
    return { source: `${SOURCE}: ${names.length} Battlegrounds heroes`, method: "Release order (card id): first 30% → Wrister, to 65% → Snipe, newest → Bar Down.",
      tiers: { schooler: names.slice(0, cut(0.3)), rare: names.slice(cut(0.3), cut(0.65)), "deep-cut": names.slice(cut(0.65)) }, aliases: shortNames(names) };
  },
  async HS_LEGENDARIES() {
    // Collectible legendary minions, oldest first: Classic/Legacy → Wrister, then release order (first half → Snipe).
    const cards = (await get(URL)).filter((c) => c.collectible && c.rarity === "LEGENDARY" && c.type === "MINION").sort((a, b) => a.dbfId - b.dbfId);
    const classic = new Set(cards.filter((c) => ["EXPERT1", "LEGACY", "VANILLA", "CORE"].includes(c.set) && c.dbfId < 3000).map((c) => c.name));
    const rest = [...new Set(cards.map((c) => c.name))].filter((n) => !classic.has(n));
    const half = Math.round(rest.length / 2);
    return { source: `${SOURCE}: ${classic.size + rest.length} collectible legendary minions`,
      method: "Classic/Legacy set → Wrister; the rest by release order (card id): older half → Snipe, newer → Bar Down.",
      tiers: { schooler: [...classic], rare: rest.slice(0, half), "deep-cut": rest.slice(half) },
      aliases: shortNames([...classic, ...rest]) };
  },
  HSBG_BEASTS: tribe("BEAST", "Beasts"),
  HSBG_DEMONS: tribe("DEMON", "Demons"),
  HSBG_MECHS: tribe("MECHANICAL", "Mechs"),
  HSBG_MURLOCS: tribe("MURLOC", "Murlocs"),
  HSBG_PIRATES: tribe("PIRATE", "Pirates"),
  HSBG_UNDEAD: tribe("UNDEAD", "Undead"),
  HSBG_ELEMENTALS: tribe("ELEMENTAL", "Elementals"),
  HSBG_DRAGONS: tribe("DRAGON", "Dragons"),
  HSBG_NAGAS: tribe("NAGA", "Naga"),
  HSBG_QUILBOAR: tribe("QUILBOAR", "Quilboar"),
};
