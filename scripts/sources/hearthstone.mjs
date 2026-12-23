// Hearthstone Battlegrounds from HearthstoneJSON (api.hearthstonejson.com: every card, from the game files). One request.
// Minions: everything that has been in the Battlegrounds pool (it has a tavern tier), ranked by how much players have
// seen it: months in the pool (bg-pool-months.json, from every month's game build: node scripts/bg-pool-history.mjs)
// × how often it's played today relative to its tribe (Firestone's public play counts; a retired minion counts as
// average). Tokens and Timewarped cards that were never in the pool go last. Krillion's tier sizes cut the order.
// Heroes: in order of release (card id), so the 2019 originals are the most familiar.
import { existsSync, readFileSync } from "node:fs";
import { get, isCommonWord, key } from "../lib.mjs";

const URL = "https://api.hearthstonejson.com/v1/latest/enUS/cards.json";
const SOURCE = "HearthstoneJSON (api.hearthstonejson.com/v1/latest/enUS/cards.json)";
const PLAYS = "https://static.zerotoheroes.com/api/bgs/card-stats/mmr-100/all-time/overview-from-hourly.gz.json"; // Firestone, all ranks
// Today's file has lost some old minions (Red Whelp) and old keywords: every past version (node scripts/bg-retired.mjs).
const PAST = Object.entries(JSON.parse(readFileSync(`${import.meta.dirname}/bg-retired.json`, "utf8"))).map(([name, c]) => ({ name, ...c, text: c.text.join(" "), texts: c.text }));
const MONTHS = JSON.parse(readFileSync(`${import.meta.dirname}/bg-pool-months.json`, "utf8"));

/**
 * "Sylvanas Windrunner" → Sylvanas, "Kel'Thuzad, the Inevitable" → Kel'Thuzad. Any card with that name is a right answer,
 * so a shared short name goes to the oldest card (names come oldest first). Common words ("King", "Old") never.
 */
const DICT = new Set(existsSync("/usr/share/dict/words") ? readFileSync("/usr/share/dict/words", "utf8").split("\n").filter((w) => w === w.toLowerCase()) : []);
// Warcraft places, races and unit words the dictionary may not have: not one minion's name.
const GENERIC = new Set("hearthstone stormwind outland golem reaver defiler tauren worgen darkmoon tidehunter lich devourer".split(" "));
function shortNames(names, firstWord = true, pool = names) {
  if (!DICT.size) throw new Error("no /usr/share/dict/words: English words would become card names. Install a word list (FreeBSD's web2 is the macOS one)");
  const full = new Set(names.map(key)), out = {}, poolKeys = new Set(pool.map(key));
  // A word only one Battlegrounds minion has is that minion's name: "Tethys" = Fleet Admiral Tethys, "Blanchy", "Ur'zul".
  // "Timewarped Peggy" = Peggy.
  // Only made-up words: an English word ("Defiant", "Parrot", "Gambler") isn't a name. Dictionary: macOS /usr/share/dict/words.
  const words = (n) => n.replace(/^Timewarped /, "").split(/[ ,]+/).filter((w) => /^[A-Z]/.test(w) && w.length > 3 && !isCommonWord(w) && !GENERIC.has(w.toLowerCase()) && !w.toLowerCase().split(/[-']/).every((p) => p.length < 2 || DICT.has(p)));
  // Shared only by cards on this list ("Eliza", "Peggy": two Pirates each): the first, most played, owns it.
  const count = new Map(), mine = new Set(names);
  for (const n of new Set(pool)) if (!mine.has(n)) for (const w of words(n)) count.set(key(w), 2);
  for (const n of names) for (const w of new Set(words(n))) count.set(key(w), count.get(key(w)) === 2 ? 2 : 1);
  for (const n of names) for (const a of [n.split(/,| the /)[0], firstWord && n.split(" ")[0], n.startsWith("Timewarped ") && !poolKeys.has(key(n.slice(11))) && n.slice(11), // "Alleycat" is the normal card
    ...words(n).filter((w) => count.get(key(w)) === 1)].filter(Boolean))
    if (a.length > 2 && !/ (of|in|on|to|at|for|from|with)$/i.test(a) && !full.has(key(a)) && !isCommonWord(a) && !Object.keys(out).some((k) => key(k) === key(a))) out[a] = n;
  return out;
}

/** Amalgadon and friends have every type, so they count as Dragons, Demons...: pool minions and their Timewarped versions, not hero tokens. */
const isAll = (c) => (c.races ?? []).includes("ALL");
const tribe = (race, label, keep = (c) => (c.races ?? []).includes(race) || (isAll(c) && (c.isBattlegroundsPoolMinion || PAST.includes(c) || /^Timewarped /.test(c.name)))) => async () => {
  const all = await get(URL), byId = new Map(all.map((c) => [c.id, c]));
  const cards = [...all.filter((c) => c.type === "MINION" && c.techLevel && !c.battlegroundsNormalDbfId), ...PAST].filter(keep);
  const plays = new Map();
  for (const s of (await get(PLAYS)).cardStats) { const c = byId.get(s.cardId); if (c) plays.set(c.name, (plays.get(c.name) ?? 0) + s.totalPlayed); }
  const inPool = new Set(cards.filter((c) => c.isBattlegroundsPoolMinion).map((c) => c.name));
  const every = new Set(race ? cards.filter(isAll).map((c) => c.name) : []); // all types: rarest picks, listed last
  const names = [...new Set(cards.map((c) => c.name))].filter((n) => !/\[/.test(n) && (inPool.has(n) || every.has(n) || !isCommonWord(n))); // "[BGTEMPLATE]", old "Snake" tokens
  const played = [...inPool].map((n) => plays.get(n) ?? 0).sort((a, b) => a - b), median = played[played.length >> 1] || 1;
  // A minion added last month is still seen every game: count it as at least as old as the tribe's typical retired minion.
  const gone = names.filter((n) => !inPool.has(n) && MONTHS.months[n]).map((n) => MONTHS.months[n]).sort((a, b) => a - b), typical = gone[gone.length >> 1] || 12;
  const score = (n) => inPool.has(n) ? Math.max(MONTHS.months[n] ?? 0, typical) * (plays.get(n) ?? 0) / median : MONTHS.months[n] ?? 0;
  const order = names.sort((a, b) => every.has(a) - every.has(b) || score(b) - score(a) || a.localeCompare(b));
  return { source: `${SOURCE}: ${names.length} ${label} that have been Battlegrounds minions; ${MONTHS.source}; Firestone play counts (all ranks)`,
    method: "Months in the pool × today's play rate (Firestone) relative to the tribe's median (a new minion counts as old as the tribe's typical retired one); retired minions: months in the pool; never in the pool (tokens, Timewarped) last.",
    tiers: { schooler: order }, aliases: shortNames(order, false, [...all.filter((c) => c.type === "MINION" && c.techLevel).map((c) => c.name), ...PAST.map((c) => c.name)]) }; // "Kalecgos, Arcane Aspect" → Kalecgos (not first words: "Timewarped")
};

const plain = (t) => (t ?? "").replace(/<[^>]*>|\[x\]/g, "").replace(/\s+/g, " ").trim();
// A few cards lack the mechanic in the file and only have the words: "Battlecry : Give your other Pirates..." (Bloodsail Cannoneer).
const WORDS = { BATTLECRY: /^Battlecry ?:/, TAUNT: /^Taunt\b/, DIVINE_SHIELD: /^Divine Shield\b/, WINDFURY: /^Windfury\b/, BACON_RALLY: /^Rally ?:/, BACON_SPELLCRAFT_ID: /^Spellcraft ?:/, CHOOSE_ONE: /^(Spellcraft: )?Choose One\b/ };
const withKeyword = (label, ...mechanics) => tribe(null, label, (c) => mechanics.some((m) => c.mechanics?.includes(m) || (c.texts ?? [c.text]).some((t) => WORDS[m]?.test(plain(t)))));
/** Keywords HearthstoneJSON has no mechanic for: the words on the card. */
const withText = (label, re) => tribe(null, label, (c) => re.test((c.text ?? "").replace(/<[^>]*>|\[x\]/g, "").replace(/\s+/g, " ")));

export default {
  HSBG_DEATHRATTLES: withKeyword("Deathrattle minions", "DEATHRATTLE"),
  HSBG_DIVINE_SHIELDS: withKeyword("Divine Shield minions", "DIVINE_SHIELD"),
  HSBG_BATTLECRIES: withKeyword("Battlecry minions", "BATTLECRY"),
  HSBG_TAUNTS: withKeyword("Taunt minions", "TAUNT"),
  HSBG_REBORN: withKeyword("Reborn minions", "REBORN"),
  HSBG_WINDFURY: withKeyword("Windfury minions", "WINDFURY", "MEGA_WINDFURY"),
  HSBG_VENOMOUS: withKeyword("Venomous or Poisonous minions", "VENOMOUS", "POISONOUS"),
  HSBG_AVENGE: withKeyword("Avenge minions", "AVENGE"),
  HSBG_RALLY: withKeyword("Rally minions", "BACON_RALLY"),
  HSBG_START_OF_COMBAT: withText("Start of Combat minions", /Start of Combat:/),
  HSBG_SPELLCRAFT: withKeyword("Spellcraft minions", "BACON_SPELLCRAFT_ID"),
  HSBG_MAGNETIC: withKeyword("Magnetic minions", "MAGNETIC"),
  HSBG_STEALTH: withKeyword("Stealth minions", "STEALTH"),
  HSBG_CHOOSE_ONE: withKeyword("Choose One minions", "CHOOSE_ONE"),
  HSBG_END_OF_TURN: withText("minions that do something at the end of your turn", /at the end of (your|every) turn/i),
  HSBG_SELL: withText("minions that do something when you sell them", /when you sell (this|me)|this minion sells for|^sells for/i),
  HSBG_BLOOD_GEMS: withText("minions about Blood Gems", /Blood Gem/),
  HSBG_REFRESH: withText("minions about refreshing the tavern", /refresh/i),
  async HS_CLASSES() {
    const cards = await get(URL);
    const ids = [...new Set(cards.flatMap((c) => [...(c.classes ?? []), ...(c.playerClass ? [c.playerClass] : [])]))]
      .filter((id) => id !== "NEUTRAL");
    const pretty = { DEATHKNIGHT: "Death Knight", DEMONHUNTER: "Demon Hunter", DRUID: "Druid", HUNTER: "Hunter", MAGE: "Mage",
      PALADIN: "Paladin", PRIEST: "Priest", ROGUE: "Rogue", SHAMAN: "Shaman", WARLOCK: "Warlock", WARRIOR: "Warrior" };
    const names = ids.map((id) => pretty[id]).filter(Boolean).sort((a, b) => a.localeCompare(b));
    return { source: `${SOURCE}: distinct player classes in the complete card dataset (${names.length}, Neutral excluded)`,
      method: "Canonical class names are derived from card class metadata; Neutral is not a playable class.", tiers: { "deep-cut": names } };
  },
  async HS_CLASSIC_LEGENDARIES() {
    const cards = (await get(URL)).filter((c) => c.set === "VANILLA" && c.rarity === "LEGENDARY" && c.type === "MINION")
      .sort((a, b) => a.dbfId - b.dbfId);
    const names = [...new Set(cards.map((c) => c.name))];
    return { source: `${SOURCE}: all ${names.length} legendary minions in set VANILLA`,
      method: "Complete original VANILLA set legendary minions, in card release order.",
      tiers: { schooler: names }, aliases: shortNames(names) };
  },
  async HSBG_MINION_TYPES() {
    const cards = await get(URL);
    const races = new Set();
    for (const c of cards) if (c.type === "MINION" && c.techLevel && (c.isBattlegroundsPoolMinion || MONTHS.months[c.name]))
      for (const race of c.races ?? []) races.add(race);
    const label = { ABERRATION: "Aberration", ALL: "All", BEAST: "Beast", DEMON: "Demon", DRAGON: "Dragon",
      ELEMENTAL: "Elemental", MECHANICAL: "Mech", MURLOC: "Murloc", NAGA: "Naga", PIRATE: "Pirate",
      QUILBOAR: "Quilboar", UNDEAD: "Undead" };
    const names = [...races].map((r) => label[r]).filter(Boolean).sort((a, b) => a.localeCompare(b));
    const plural = { Aberration: "Aberrations", Beast: "Beasts", Demon: "Demons", Dragon: "Dragons", Elemental: "Elementals",
      Mech: "Mechs", Murloc: "Murlocs", Naga: "Nagas", Pirate: "Pirates", Quilboar: "Quilboars" };
    const aliases = Object.fromEntries(Object.entries(plural).filter(([name]) => names.includes(name)).map(([name, form]) => [form, name]));
    return { source: `${SOURCE}: Battlegrounds minion race fields across every current and historical pool card (${MONTHS.source})`,
      method: "Distinct HearthstoneJSON minion race names from current Battlegrounds pool minions and every historical Battlegrounds pool card.",
      tiers: { "deep-cut": names }, aliases };
  },
  async HSBG_HEROES() {
    const heroes = (await get(URL)).filter((c) => c.battlegroundsHero && c.type === "HERO").sort((a, b) => a.dbfId - b.dbfId);
    const names = [...new Set(heroes.map((c) => c.name))];
    const cut = (f) => Math.round(names.length * f);
    // Heroes from the first months that lost their battlegroundsHero flag when they left (hearthstone.wiki.gg: Battlegrounds/Patch changes).
    const gone = ["Nefarian", "Bartendotron", "Giantfin", "Tirion Fordring"].filter((n) => !names.includes(n));
    return { source: `${SOURCE}: ${names.length} Battlegrounds heroes + ${gone.length} removed ones (hearthstone.wiki.gg)`, method: "Release order (card id): first 30% → Wrister, to 65% → Snipe, newest → Bar Down.",
      tiers: { schooler: names.slice(0, cut(0.3)), rare: names.slice(cut(0.3), cut(0.65)), "deep-cut": [...names.slice(cut(0.65)), ...gone] }, aliases: shortNames([...names, ...gone]) };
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
