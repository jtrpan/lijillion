// "Inside the game" lists: one game's things cut by a property (a race, a region, a weapon class, a campaign).
import { readFileSync } from "node:fs";
import { byQuantile, category, flat, get, isCommonWord, key, noParen, redirectsInto, redirectsOf, wikitext } from "../lib.mjs";
import { NICKNAMES, proPicks } from "./riot.mjs";
import { pokeRows, species } from "./pokemon.mjs";

const SC = "https://starcraft.fandom.com", COD = "https://callofduty.fandom.com", DESTINY = "https://www.destinypedia.com";
const DL = "https://deadlock.wiki", MC = "https://minecraft.wiki", FR = "https://forgottenrealms.fandom.com";
/** One of each name ("Chill Touch" and "Chill touch" are the same answer). */
const unique = (names) => [...new Map(names.map((n) => [key(n), n]).reverse()).values()].reverse();
/** Page titles linked in Destinypedia navbox templates (catches items missing Category:Exotic weapons/armor, like Trespasser & The Sixth Coyote). */
const DP_EXPANSION = /^(Category:|Template:|Destiny|Rise of Iron|The Taken King|The Dark Below|House of Wolves|Curse of Osiris|Warmind|Forsaken|Shadowkeep|Beyond Light|The Witch Queen|Lightfall|The Final Shape|The Edge of Fate|Renegades|Season |Episode:|Reclamation|Monument|30th|\(\(|.*\(Adept\))/;
async function dpTemplateTitles(templates) {
  const out = [];
  for (const t of templates) {
    const w = await wikitext(t, DESTINY).catch(() => "");
    for (const m of w.matchAll(/\[\[([^\]|#]+)(?:\|[^\]]+)?\]\]/g)) {
      const target = m[1].trim();
      if (!DP_EXPANSION.test(target)) out.push(target);
    }
  }
  return [...new Set(out)];
}
const dpExoticWeapons = () => dpTemplateTitles(["Template:Exotic weapons/D1", "Template:Exotic weapons/D2"]);
const dpExoticArmor = () => dpTemplateTitles(["D1", "D2"].flatMap((g) => ["helmets", "gauntlets", "chests", "boots", "class"].map((s) => `Template:Exotic armor/${g}/${s}`)));
/**
 * Every page of one or more wiki categories, all Bar Down (the head is hand-tiered in prompts.ts).
 * `more`: looser categories where a title that's a normal English word ("Bus", "Garden") is left out.
 */
const cats = (host, names, { more = [], drop, fix = (n) => n, aliases } = {}) => async () => {
  const titles = [];
  const pages = async (list) => (await Promise.all(list.map((c) => category(c, host)))).flat().map((p) => p.title)
    .filter((t) => !/\/(Walkthrough|Alternate Universe)$/.test(t) && !/^(List of|Template)/.test(t) && titles.push(t)).map(noParen);
  const out = unique([...(await pages(names)), ...(await pages(more)).filter((n) => !isCommonWord(n))].filter((n) => !drop?.test(n)).map(fix));
  if (!out.length) throw new Error(`Empty: ${names}`);
  const redirects = await wikiAliases(host, [...names, ...more], out, { drop, fix, titles });
  return { source: `${host.slice(8)}: ${[...names, ...more].map((c) => `Category:${c}`).join(" + ")} (+ redirects to them as aliases)`, tiers: flat("deep-cut", out), aliases: { ...redirects, ...(aliases && aliases(out, titles.map(noParen))) } };
};
/** The wiki's redirects into those categories, as aliases of names we kept: not another name, a translation, or junk. */
async function wikiAliases(host, cats_, out, { drop, fix = (n) => n, titles = [] } = {}) {
  const keep = new Map(out.map((n) => [key(n), n]));
  const al = {};
  // Redirects filed in the category, and every redirect to one of its pages (MIDA → MIDA Multi-Tool).
  const all = [...(await Promise.all(cats_.map((c) => redirectsInto(c, host).catch(() => [])))).flat(), ...await redirectsOf(titles, host).catch(() => [])];
  for (const [from, to] of all) {
      const name = keep.get(key(fix(noParen(to)))), short = noParen(from);
      if (!name || keep.has(key(short)) || key(short).length < 2 || /\/|[^\u0000-\u024F’'“”–—…]/.test(short) || drop?.test(short) || /\b(unnamed|unknown|parents?|mother|father|mom|dad|daughter|wife|husband|brother|sister|uncle|aunt|(boy|girl)?friend)\b|['’]s$/i.test(short)) continue; // a description, not a name
      al[short] = name;
    }
  return al;
}
/** Pages in both categories (exotic weapons that are hand cannons). */
const both = (host, a, b, { also } = {}) => async () => {
  const inB = new Set((await category(b, host)).map((p) => p.title));
  const pages = (await category(a, host)).filter((p) => inB.has(p.title) || also?.test(p.title)), out = [...new Set(pages.map((p) => p.name))];
  return { source: `${host.slice(8)}: pages in both Category:${a} and Category:${b}${also ? ` (or titled ${also})` : ""} (+ redirects to them as aliases)`,
    tiers: flat("deep-cut", out), aliases: await wikiAliases(host, [a], out, { titles: pages.map((p) => p.title) }) };
};

// Pre-release Siege roles that were cut before launch. (Striker and Sentry, the Recruit remasters, are real operators.)
const CUT = /^(Assaulter|Breacher|Pointman|Protector|Trapper)$/;
const UNIVERSE = "https://universe-meeps.leagueoflegends.com/v1/en_us/champion-browse/index.json";
/** League champions by Riot's own Universe data, best known to pro-play fans first. Norra (Universe only) isn't playable. */
const champs = (what, keep) => async () => {
  const n = await proPicks();
  const names = (await get(UNIVERSE)).champions.filter((c) => c.name !== "Norra" && keep(c)).map((c) => c.name.replace(/’/g, "'"))
    .sort((a, b) => (n.get(b) ?? 0) - (n.get(a) ?? 0));
  return { source: `Riot Universe champion index (universe.leagueoflegends.com): ${names.length} champions ${what}`,
    method: "Ranked by pro picks since 2019 (Leaguepedia).", tiers: { schooler: names },
    aliases: Object.fromEntries(Object.entries({ ...NICKNAMES, Nunu: "Nunu & Willump", Willump: "Nunu & Willump", Malz: "Malzahar", Fiddle: "Fiddlesticks", Heimer: "Heimerdinger" }).filter(([a, c]) => a !== c && names.includes(c))), shortForms: "nicknames" };
};
const region = (label, ...slugs) => champs(`from ${label}`, (c) => slugs.includes(c["associated-faction-slug"]));
const items = (label, tags) => async () => {
  const [v] = await get("https://ddragon.leagueoflegends.com/api/versions.json");
  const all = Object.values((await get(`https://ddragon.leagueoflegends.com/cdn/${v}/data/en_US/item.json`)).data);
  const names = all.filter((i) => i.maps?.["11"] && i.gold?.purchasable && i.tags.some((t) => tags.includes(t))).map((i) => i.name);
  return { source: `Riot Data Dragon v${v}: Summoner's Rift items tagged ${tags.join(" or ")} (${label})`, tiers: flat("deep-cut", [...new Set(names)]) };
};
const owRole = (role) => async () => {
  const heroes = (await get("https://overfast-api.tekrop.fr/heroes")).filter((h) => h.role === role).map((h) => h.name), have = new Set(heroes.map(key));
  // The Overwatch Wiki's redirects: real names (Lena Oxton), old names, short forms; not skins or abilities.
  const aliases = Object.fromEntries((await redirectsOf(heroes, "https://overwatch.fandom.com"))
    .filter(([from]) => !have.has(key(from)) && !/\/|skin|sniper|unnamed|fan the hammer|bonebreaker|space ranger/i.test(from)));
  // + infobox real names already on OVERWATCH_HEROES (Elizabeth Caledonia Ashe, Fika Lindholm, Tamuka Yeukai…).
  const main = JSON.parse(readFileSync(new URL("../../src/data/lists/OVERWATCH_HEROES.json", import.meta.url), "utf8")).aliases ?? {};
  for (const [a, to] of Object.entries(main)) if (have.has(key(to)) && !have.has(key(a)) && !aliases[a]) aliases[a] = to;
  return { source: `OverFast API (Blizzard's hero pages): role = ${role}; Overwatch Wiki redirects + OVERWATCH_HEROES aliases`, tiers: flat("deep-cut", heroes), aliases };
};
const spells = (label, keep, ...frCats) => async () => {
  const v1 = (await get("https://api.open5e.com/v1/spells/?document__slug=wotc-srd&limit=500")).results.map((s) => ({ ...s, level: s.level_int }));
  const v2 = (await get("https://api.open5e.com/v2/spells/?document__key=srd-2024&limit=500")).results;
  const fr = (await Promise.all(frCats.map((c) => category(c, FR)))).flat().map((p) => p.name).filter((n) => !frCats.includes(n));
  return { source: `D&D 5e SRD, 2014 and 2024 (open5e.com): ${label} + ${FR.slice(8)}: ${frCats.map((c) => `Category:${c}`).join(" + ")}`,
    tiers: flat("deep-cut", unique([...[...v1, ...v2].filter(keep).map((s) => s.name), ...fr])) };
};
/** A race's units in any StarCraft: both multiplayers and the StarCraft II campaigns. */
// + the campaign heroes you control (Zagara, Dehaka, Talandar, Tychus Findlay: "campaign units too"), with their first
// names and surnames ("Tychus", "Raynor"); rooms, transports and nameless stand-ins left out.
const units = (race) => async () => {
  const r = await cats(SC, [`StarCraft II ${race} units`, `StarCraft ${race} units`, `StarCraft II ${race} campaign units`],
    { more: [`StarCraft II ${race} NPC units`], drop: /\b(cocoon|egg)$/i, fix: (n) => n.replace("AH/G-24 ", "").replace("Quantradyne APOD-33 ", "") })();
  const h = await cats(SC, [`StarCraft II ${race} heroes`, `StarCraft ${race} heroes`],
    { drop: /Room$|transport$|^(Gary|Base Commander|Santa Claus|Civilian|Pilot|Mercenary recruiter|Commander|Sergeant|Escort|Escort Leader|Shadow Pirate|Space Pirate|Stone|Martin|Unclean One|Meat Eater|Screamer|Devours Children|Devouring One|Shield of Aiur|Praetor armor|.* Hero)$/i })();
  const people = h.tiers["deep-cut"].filter((n) => /^[A-Z][a-z]+ [A-Z][a-z]+$/.test(n) && !/^(Infested|Kimeran|War|Wise) /.test(n));
  const names = unique([...r.tiers["deep-cut"], ...h.tiers["deep-cut"]]), taken = new Set(names.map(key)); // a unit's own name is never a hero's alias
  const aliases = Object.fromEntries(Object.entries({ ...lastNames(people), ...firstNames(people), ...h.aliases }).filter(([a]) => !taken.has(key(a))));
  return { ...r, source: `${r.source} + ${h.source}`, tiers: flat("deep-cut", names), aliases: { ...aliases, ...r.aliases } };
};
/** The first name of everyone with a surname, unless two share it or it's a normal word. */
const firstNames = (names) => Object.fromEntries(names.filter((n) => !/['’]s\b/.test(n)).map((n) => [n.split(" ")[0], n]).filter(([f, n], _, all) =>
  f !== n && !/^(Lady|Madam)$/.test(f) && !isCommonWord(f) && !names.includes(f) && all.filter(([g]) => g === f).length === 1));
/** The surname of everyone with one, same rules ("Raynor", "Findlay"). */
const lastNames = (names) => Object.fromEntries(names.filter((n) => /^[A-Z][a-z]+ [A-Z][a-z]+$/.test(n)).map((n) => [n.split(" ")[1], n]).filter(([f, n], _, all) =>
  !isCommonWord(f) && !names.includes(f) && all.filter(([g]) => g === f).length === 1));
const POKE = "https://pokemon.fandom.com";

export { SC, COD, DESTINY, MC, FR, cats, both, wikiAliases, champs, dpExoticArmor, dpExoticWeapons, region, items, owRole, unique };
export default {
  SC2_PROTOSS: units("Protoss"),
  SC2_TERRAN: units("Terran"),
  SC2_ZERG: units("Zerg"),
  SC_PLANETS: cats(SC, ["Planets"], { more: ["Moons"], drop: /^(Planets?|Dark planet|Distant, shadowed world)$/, aliases: (l) => ({ ...(l.includes("Planet Christmas") && { Christmas: "Planet Christmas" }) }) }),
  SC2_WOL_MISSIONS: cats(SC, ["Wings of Liberty missions"], { drop: /missions$/ }),
  LEAGUE_NOXUS: region("Noxus", "noxus"),
  LEAGUE_DEMACIA: region("Demacia", "demacia"),
  LEAGUE_IONIA: region("Ionia", "ionia"),
  LEAGUE_FRELJORD: region("the Freljord", "freljord"),
  LEAGUE_PILTOVER_ZAUN: region("Piltover or Zaun", "piltover", "zaun"),
  LEAGUE_SHADOW_ISLES: region("the Shadow Isles", "shadow-isles"),
  async LEAGUE_SINCE_2020() { // the wiki's release years: Riot Universe dates a reworked champion by the rework (Udyr) and loses Sett
    const years = Array.from({ length: new Date().getFullYear() - 2019 }, (_, i) => `${2020 + i} release`);
    const names = new Set((await Promise.all(years.map((y) => category(y, "https://wiki.leagueoflegends.com/en-us")))).flat().map((p) => key(p.name)));
    const r = await champs("released in 2020 or later", (c) => names.has(key(c.name)))();
    return { ...r, source: `League of Legends Wiki: Category:2020 release to ${years.at(-1)}` };
  },
  LEAGUE_LIFESTEAL: items("lifesteal or omnivamp", ["LifeSteal", "SpellVamp"]),
  LEAGUE_CRIT: items("critical strike", ["CriticalStrike"]),
  OVERWATCH_TANKS: owRole("tank"),
  OVERWATCH_SUPPORTS: owRole("support"),
  DESTINY_DESTINATIONS: cats(DESTINY, ["Destinations", "Planets", "Moons", "Realms"], { more: ["Locations", "Cities"], drop: /^(Destination|Location|Planet|Shooting Range)s?$/ }),
  DESTINY_STRIKES: cats(DESTINY, ["Strikes"], { drop: /^Strikes?$/ }),
  DESTINY_EXOTIC_HAND_CANNONS: both(DESTINY, "Exotic weapons", "Hand Cannons"),
  async DESTINY_EXOTIC_ARMOR() {
    const r = await cats(DESTINY, ["Exotic armor"], { drop: /^Exotic|Shell$|^Trichromatica$/ })();
    const extra = (await dpExoticArmor()).map(noParen).filter((n) => !/^Exotic|Shell$|^Trichromatica$/.test(n));
    const names = unique([...r.tiers["deep-cut"], ...extra]);
    return { ...r, source: `${r.source} + Template:Exotic armor/D1 & D2`, tiers: flat("deep-cut", names) };
  },
  DEADLOCK_WEAPON_ITEMS: cats(DL, ["Weapon Items"], { drop: /Items$/ }),
  DEADLOCK_VITALITY_ITEMS: cats(DL, ["Vitality Items"], { drop: /Items$/ }),
  DEADLOCK_SPIRIT_ITEMS: cats(DL, ["Spirit Items"], { drop: /Items$/ }),
  BO1_MISSIONS: cats(COD, ["Call of Duty: Black Ops Single Player Levels"]),
  BO2_MISSIONS: cats(COD, ["Call of Duty: Black Ops II Single Player Levels"]),
  BO2_ASSAULT_RIFLES: cats(COD, ["Call of Duty: Black Ops II Assault Rifles"]),
  REACH_MISSIONS: async () => ({ source: "halopedia.org: Halo: Reach article, the numbered campaign level list",
    tiers: flat("deep-cut", [...(await wikitext("Halo: Reach", "https://www.halopedia.org")).matchAll(/^#\[\[Reach:([^|\]]+)\|/gm)].map((m) => m[1])) }),
  SIEGE_ATTACKERS: cats("https://rainbowsix.fandom.com", ["Attacker"], { drop: CUT }),
  SIEGE_DEFENDERS: cats("https://rainbowsix.fandom.com", ["Defender"], { drop: CUT }),
  ARCANE_CHARACTERS: cats("https://arcane.fandom.com", ["Characters"], { drop: /^(Minor Characters|Species|Crystal|Shimmer|Piltover Police Department|Characters)$/, aliases: firstNames }),
  MINECRAFT_BIOMES: cats(MC, ["Overworld biomes", "Nether biomes", "End biomes"], { drop: /^Biomes?$/ }),
  MINECRAFT_NETHER_MOBS: cats(MC, ["Nether mobs"]),
  MINECRAFT_ENCHANTMENTS: cats(MC, ["Enchantments"], { drop: /^(Enchant|Potatofication)/ }),
  MINECRAFT_FOOD: cats(MC, ["Food"], { drop: /^(Food|3D|Cheese|Pizza|Hash Browns|Hot potato|Potato Fruit|Poisonous Potato .+|.*Golden Poisonous Potato)$/ }),
  // Third edition's 0-level spells are cantrips too, filed by class on the wiki (Create or Destroy Water is a level 1 spell since 5e).
  DND_CANTRIPS: async () => {
    const r = await spells("level 0", (s) => s.level === 0, "Cantrips", ...["wizard", "sorcerer", "bard", "cleric", "druid"].map((c) => `0th-level ${c} spells (3e)`))();
    return { ...r, tiers: flat("deep-cut", r.tiers["deep-cut"].filter((n) => !/^Create or destroy water$/i.test(n))) };
  },
  // + the Inner/Outer Planes categories (Frostfell, the Para-Elemental Plane of Ice, wasn't under Planes of existence),
  // and "Plane of Ice" for each para-elemental plane the wiki names that way.
  DND_PLANES: async () => {
    const r = await cats(FR, ["Planes of existence", "Inner Planes", "Outer Planes"])();
    for (const [a, to] of Object.entries(r.aliases)) { const m = a.match(/^Para-?elemental Plane of (\w+)$/i); if (m) r.aliases[`Plane of ${m[1]}`] ??= to; }
    // Eberron's own planes (Dal Quor, Xoriat, Mabar) aren't on the Realms wiki.
    const have = new Set(r.tiers["deep-cut"].map(key)), eb = (await category("Planes", "https://eberron.fandom.com")).map((p) => p.name).filter((n) => !/^(Cosmology|Manifest zone|Vale of the Inner Sun|Baator|Shadow Plane|Material Plane)$/.test(n) && !have.has(key(n)));
    r.tiers["deep-cut"].push(...eb);
    r.source += " + eberron.fandom.com: Category:Planes";
    return r;
  },
  POKEMON_GYM_LEADERS: cats(POKE, ["Gym Leaders"], { drop: /^(Gym Leaders?|Orange Islands)$/ }),
  async POKEMON_FIRE_MOVES() {
    const fire = (await pokeRows("types.csv")).find((t) => t.identifier === "fire").id;
    const names = new Map((await pokeRows("move_names.csv")).filter((r) => r.local_language_id === "9").map((r) => [r.move_id, r.name]));
    const entries = (await pokeRows("moves.csv")).filter((m) => m.type_id === fire && Number(m.id) < 10000 && names.has(m.id))
      .map((m) => ({ name: names.get(m.id), aliases: [], score: 10 - Number(m.generation_id) }));
    return { source: `PokéAPI database (moves.csv): ${entries.length} Fire-type moves`, tiers: flat("deep-cut", [...new Set(entries.map((e) => e.name))]) };
  },
  async POKEMON_HEALING_ITEMS() {
    // PokéAPI's healing, pp-recovery, revival and status-cures pockets + the berries that heal.
    const names = new Map((await pokeRows("item_names.csv")).filter((r) => r.local_language_id === "9").map((r) => [r.item_id, r.name]));
    const items = (await pokeRows("items.csv")).filter((i) => names.has(i.id)
      && (["3", "6", "27", "28", "29", "30"].includes(i.category_id) || ["leftovers", "black-sludge", "shell-bell"].includes(i.identifier)));
    return { source: `PokéAPI database (items.csv): ${items.length} items in the medicine, healing, PP, revival and status-cure categories`,
      tiers: flat("deep-cut", unique([...items.map((i) => names.get(i.id)), "Rage Candy Bar"])) }; // PokéAPI files it under key items (HeartGold/SoulSilver)
  },
  async POKEMON_STONE_EVOLUTIONS() {
    const stones = new Map((await pokeRows("items.csv")).filter((i) => /^(sun|moon|fire|thunder|water|leaf|shiny|dusk|dawn|ice)-stone$/.test(i.identifier)).map((i) => [i.id, i.identifier]));
    const ids = new Set((await pokeRows("pokemon_evolution.csv")).filter((r) => stones.has(r.trigger_item_id)).map((r) => Number(r.evolved_species_id)));
    const entries = (await species()).filter((s) => ids.has(s.id)).map((s) => ({ name: s.name, aliases: [], score: s.score }));
    return { source: `PokéAPI database (pokemon_evolution.csv): ${entries.length} species that evolve by one of the ${stones.size} evolution stones; familiarity = Wikidata sitelinks`,
      ...byQuantile(entries, { cuts: { plankton: 0, schooler: 0.15, rare: 0.45 } }) };
  },
};
