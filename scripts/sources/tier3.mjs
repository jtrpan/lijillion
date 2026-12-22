// Tier-3 games the group played: Gigantic, Smite (1 and 2), Monster Hunter World + Iceborne, Monster Hunter Rise +
// Sunbreak, Baldur's Gate 3. Everything is Bar Down here (deep-cut); the heads are hand-tiered in prompts.ts.
import { api, category, dictionary, flat, isCommonWord, key, noParen, wikitext, withAliases } from "../lib.mjs";
import { cats, unique, wikiAliases } from "./inside.mjs";

const GIG = "https://gigantic.wiki.gg", GIG0 = "https://gigantic.fandom.com";
const S1 = "https://smite.fandom.com", S2 = "https://wiki.smite2.com";
const MH = "https://monsterhunter.fandom.com", BG3 = "https://bg3.wiki/w";
const nick = (list) => async () => ({ ...(await list()), shortForms: "nicknames" }); // short forms are the normal names

/** Wikitext of many pages, 50 per request: Map(title → text). */
async function texts(titles, host) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    let cont = {};
    do {
      const d = await api(host, { action: "query", prop: "revisions", rvprop: "content", rvslots: "main", redirects: "1", titles: titles.slice(i, i + 50).join("|"), ...cont });
      for (const p of d.query.pages ?? []) { const t = p.revisions?.[0]?.slots?.main?.content; if (t) out.set(p.title, t); }
      cont = d.continue;
    } while (cont);
  }
  return out;
}
/** Two wikis' lists as one: names from both, aliases of the first win. */
const merge = (...lists) => async () => {
  const rs = [];
  for (const l of lists) rs.push(await l());
  const tiers = flat("deep-cut", unique(rs.flatMap((r) => r.tiers["deep-cut"]))), have = new Map(tiers["deep-cut"].map((n) => [key(n), n]));
  const aliases = {};
  for (const r of rs) for (const [a, n] of Object.entries(r.aliases ?? {})) if (!have.has(key(a))) aliases[a] ??= have.get(key(n));
  return { source: rs.map((r) => r.source).join(" + "), tiers, aliases };
};
/** The list with some names folded into others ({ from: to }): the old name becomes an alias. */
const fold = (map, list) => async () => {
  const r = await list(), aliases = Object.fromEntries(Object.entries(r.aliases).map(([a, n]) => [a, map[n] ?? n]));
  for (const [from, to] of Object.entries(map)) if (r.tiers["deep-cut"].includes(from)) aliases[from] = to;
  return { ...r, tiers: flat("deep-cut", r.tiers["deep-cut"].filter((n) => !map[n])), aliases };
};
/** Minus aliases the filter drops: a wiki's search redirects that aren't names ("Coronation" → Gortash). */
const noAlias = (re, list) => async () => { const r = await list(); return { ...r, aliases: Object.fromEntries(Object.entries(r.aliases ?? {}).filter(([a]) => !re.test(a))) }; };
/** Everyday words ("Boots", "Counter", "Rage") only count typed exactly, as a Wrister. */
const commonExact = (list) => async () => { const r = await list(), l = r.tiers["deep-cut"]; return { ...r, tiers: flat("deep-cut", l.filter((n) => !isCommonWord(n))), exact: l.filter(isCommonWord) }; };
const plain = (s) => s.replace(/\{\{[^{}]*\}\}|<[^>]*>|'''?/g, "").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

// ── Gigantic ─────────────────────────────────────────────────────────────────
const gigHeroes = merge(cats(GIG, ["Heroes"], { drop: /Heroes$|^Tyto The Swift$/ }), cats(GIG0, ["Heroes"], { drop: /Heroes$/ }));
/** Every attack, skill, focus and upgrade on the hero pages of the 2024 (Rampage Edition) wiki, plus the 2017 wiki's. */
async function gigAbilities() {
  const heroes = (await gigHeroes()).tiers["deep-cut"];
  const names = [];
  for (const [, t] of await texts(heroes, GIG)) for (const m of t.matchAll(/\{\{(?:skill|upgrade) infobox section([\s\S]*?)\|\s*body/g)) {
    const n = m[1].match(/\|\s*name\s*=(.*)/)?.[1];
    if (n) names.push(plain(n));
  }
  for (const [, t] of await texts(heroes.map((h) => `${h}/Hero`), GIG0)) for (const m of t.matchAll(/\{\{Skill table[\s\S]*?\|\s*name\s*=(.*)/gi)) names.push(plain(m[1]));
  return names.filter(Boolean);
}

// ── Smite ────────────────────────────────────────────────────────────────────
/** Same god, two spellings between the games. */
const SAME = { "Hua Mulan": "Mulan" };
const NOT_GOD = /^God \d+$|^Retro |Transformations$|^(Argus|Greg|Swift)$/; // codenames, skins, Hera's pet
const gods = (c1, c2) => nick(noAlias(NOT_GOD, fold(SAME, c2 ? merge(cats(S1, [c1]), cats(S2, [c2])) : cats(S1, [c1]))));
/** Ultimates, both games: the Smite wiki's ability boxes in the Ultimate slot. "Decay (Restoration)" is two names. */
async function ultimates() {
  const names = [], push = (n) => { const m = plain(n).match(/^(.*?)\s*\((.*)\)$/); names.push(...(m ? [m[1], m[2]] : [plain(n)])); };
  const g1 = (await category("SMITE gods", S1)).map((p) => p.title), g2 = (await category("SMITE 2 gods", S2)).map((p) => p.title);
  for (const [, t] of await texts(g1, S1)) for (const m of t.matchAll(/\|\s*abilityname\s*=(.*)\n(?:\|(?!\s*abilityname).*\n)*?\|\s*abilityslot\s*=\s*(.*)/g)) if (/ultimate/i.test(m[2])) push(m[1]);
  for (const [, t] of await texts(g2, S2)) for (const m of t.matchAll(/\|\s*slot\s*=\s*Ultimate.*\n\|\s*name\s*=(.*)/gi)) push(m[1]);
  return unique(names.filter(Boolean));
}
const ITEM_JUNK = /^(Relic|Items?|Curios?|Reveal|Active items|Mask|Training Grounds)$|\//;
const items = async () => {
  const c1 = ["Tier 1 items", "Tier 2 items", "Tier 3 items", "Starter items", "Active items", "Consumable items", "Glyph items", "Evolving items", "Offensive items", "Defensive items", "Utility items", "Relics", "Removed relics", "Removed Active items", "Removed Consumable items", "Removed Passive items"];
  const c2 = ["Tier 1 items", "Tier 2 items", "Tier 3 items", "Starter items", "Active items", "Passive items", "Consumable items", "Evolving items", "God Specific items", "Curios", "Relics", "Removed items"];
  const fix = (n) => n.replace(/^\([MP]\)\s*/, "").replace(/’/g, "'");
  return merge(cats(S1, c1, { drop: ITEM_JUNK, fix }), cats(S2, c2, { drop: ITEM_JUNK, fix }))();
};

// ── Monster Hunter ───────────────────────────────────────────────────────────
const linksIn = (t) => [...t.matchAll(/\[\[([^\]|#:]+)(?:\|([^\]]*))?\]\]/g)].map((m) => m[1].trim());
const section = (t, re) => { const i = t.search(re); if (i < 0) throw new Error(`no section ${re}`); return t.slice(i); };
/** Monsters on a game's monster page: the "Large Monsters" half (By Size), up to the next == heading. */
async function large(page) {
  const t = section(await wikitext(page, MH), /={3,}\s*'''\s*Large Monsters/), end = t.slice(5).search(/\n==[^=]/);
  return unique(linksIn(end < 0 ? t : t.slice(0, end + 5)).map(plain));
}
/** Fan names no wiki redirect has are hand aliases in prompts.ts. */
const monsterList = async (names, source) => ({ source: `monsterhunter.fandom.com: ${source}`, tiers: flat("deep-cut", names.map(noParen)),
  aliases: await wikiAliases(MH, [], names, { titles: names, drop: /armor|weapon|video|theme|draft/i }), shortForms: "nicknames" });
/** First table cell of each row: "Shepherd Hare<br />ヨリミチウサギ" → Shepherd Hare. */
const tableNames = (t) => [...t.matchAll(/^\|\s*(?:width="?\d+"?\s*\|)?\s*(?:\[\[)?([A-Z][^|<\]\n]*?)(?:\|[^\]]*)?(?:\]\])?\s*<br ?\/?>\s*(?:<[^>]*>)*\s*[^\u0000-\u024F]/gm)].map((m) => plain(m[1]));

const locations = async (page) => {
  const t = await wikitext(page, MH), titles = [...t.matchAll(/\|\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)].map((m) => m[1]);
  const names = unique(titles.map(noParen));
  return { source: `monsterhunter.fandom.com: ${page}`, tiers: flat("deep-cut", names), aliases: await wikiAliases(MH, [], names, { titles }) };
};

// ── Baldur's Gate 3 ──────────────────────────────────────────────────────────
const SUBS = ["Blighted Village", "Ebonlake Grotto", "Dread Hollow", "Myconid Colony", "Torchstalk Gulch", "Dank Crypt", "Refectory", "Enclave Library", "Heapside Prison", "Heapside Strand", "Toll House", "Riverside Teahouse",
  "Druid Sanctuary", "Roadside Cliffs", "Nautiloid Wreck", "Harper Outpost", "Self-Same Trial", "Soft-Step Trial", "Faith-Leap Trial", "Silent Library", "Verge of Shadows", "Chamber of Courage", "Chamber of Insight",
  "Chamber of Justice", "Chamber of Strategy", "Hope's Prison", "Boudoir", "Mortuary", "Watch Citadel", "Upper City Sewers", "High Hall Courtyard", "Water Queen's Cellar", "Angleiron's Cellar", "Ironhand Hideout",
  "Open Hand Temple Cellar", "Sanguine Laboratory", "House of Healing Morgue", "Reithwin Graveyard", "Wyrm's Lookout", "Manslaughter Chasm", "Hatchery", "Inquisitor's Chamber", "Captain's Quarters", "Makeshift Prison",
  "Secluded Chamber", "Acrid Workshop", "Ancient Abode", "Arabella's Cave", "Petrified Battlefield", "Lava Lake", "Elminster Vault", "Karsus Vault", "Oskar's Atelier", "Rivington Well"];
/** Redirects from people, objects and quests, not names of the place. */
const NOT_PLACE = /^(Continent|Githyanki patrol|Plaques in .*|Forge hammer|Investigate .*|House with flowers|Petrified debtor|Statue of .*|Silverhand|Djinni lamp|Astral Prism|Passageway|Bank|Chult|M kurwin|Asmodeus|Mammon|Dispater|Fierna|Belial|Levistus|Glasya|Baalzebul|Flesh-Wrought Door|Colony|Rainforest|Peartree)$/i;
const plus = (extra, list) => async () => {
  const r = await list(), names = unique([...r.tiers["deep-cut"], ...extra]), have = new Set(names.map(key));
  return { ...r, source: `${r.source} + sections of those pages (Dank Crypt, Ebonlake Grotto…)`, tiers: flat("deep-cut", names), aliases: Object.fromEntries(Object.entries(r.aliases).filter(([a]) => !have.has(key(a)))) };
};
const NOT_NPC = /^(Flaming Fist Sergeant|Coronation|Bg3 ansur|Wyrm|Titan|Changeling|Voice from the Deep Hole|Underduke|The Underduke|NF|Keen)$|pack$/i;

export default {
  GIGANTIC_HEROES: nick(gigHeroes),
  GIGANTIC_ABILITIES: commonExact(async () => ({ source: "gigantic.wiki.gg + gigantic.fandom.com: every skill and upgrade box on the hero pages", tiers: flat("deep-cut", unique(await gigAbilities())) })),
  GIGANTIC_CREATURES: nick(cats(GIG, ["Creatures", "Guardians"], { drop: /^(Unreleased )?(Creatures|Guardians)$/ })),

  SMITE_GODS: gods("SMITE gods", "SMITE 2 gods"),
  SMITE_GREEK: gods("Greek gods", "Greek gods"),
  SMITE_NORSE: gods("Norse gods", "Norse gods"),
  SMITE_MAGES: gods("Mage gods"),
  SMITE_ITEMS: commonExact(noAlias(/^(Med|Curse|Wrath|Phantom|Portal \(Active|\([MP]\).*)$| Upgrade$/, items)),
  SMITE_ULTIMATES: async () => ({ source: "smite.fandom.com + wiki.smite2.com: the Ultimate slot on every god page", tiers: flat("deep-cut", await ultimates()) }),

  MHW_LARGE: async () => monsterList(await large("MHWI: Monsters"), "MHWI: Monsters, Large Monsters"),
  async MHW_ELDER_DRAGONS() {
    const all = await large("MHWI: Monsters"), t = await texts(all, MH);
    return monsterList(all.filter((n) => /Monster Type\s*=\s*.{0,8}Elder Dragon/i.test(t.get(n) ?? "")), "large monsters on MHWI: Monsters whose infobox type is Elder Dragon");
  },
  async MHW_ENDEMIC() {
    const names = unique([...tableNames(await wikitext("MHWI: Endemic Life List", MH)), ...linksIn(await wikitext("MHW: Endemic Life List", MH)).filter((n) => !/Ancient Forest|Category|^Mosswine$|Final Fantasy|^MHWI/.test(n))]).filter((n) => n !== "Petricanths"); // it counts "Petricanth(s)" once
    return { source: "monsterhunter.fandom.com: MHWI: Endemic Life List + MHW: Endemic Life List", tiers: flat("deep-cut", names) };
  },
  async MHW_TOOLS() {
    const t = await wikitext("MHWI: Specialized Tools", MH);
    return { source: "monsterhunter.fandom.com: MHWI: Specialized Tools", tiers: flat("deep-cut", [...t.matchAll(/([A-Z][\w']+ (?:Mantle|Hood|Booster))\s*\n\|/g)].map((m) => m[1].replace("Assasin", "Assassin"))) };
  },
  MHW_LOCALES: () => locations("MHWI: Locations"),

  MHR_LARGE: async () => monsterList(await large("MHRS: Monsters"), "MHRS: Monsters, Large Monsters"),
  async MHR_NEW() {
    // Fifth-generation monsters on the Rise/Sunbreak roster that aren't on the World/Iceborne one, minus Frontier's own.
    const all = (await category("MHRS Monsters", MH)).map((p) => p.title).filter((n) => !/Monsters/.test(n)), t = await texts(all, MH);
    const world = new Set((await category("MHWI Monsters", MH)).map((p) => p.title)), lead = (n) => t.get(n).replace(/^[\s\S]*?\n\}\}/, "").split("==")[0];
    return monsterList(all.filter((n) => !world.has(n) && (/Generation\s*=\s*\[\[Fifth/.test(t.get(n)) || /introduced in\W+Monster Hunter Rise/.test(lead(n))) && !/introduced in\W+Monster Hunter (Frontier|\d)/.test(lead(n))),
      "Category:MHRS Monsters whose infobox says Fifth generation, minus World/Iceborne's roster and Frontier's monsters");
  },
  async MHR_ENDEMIC() {
    const names = [];
    for (const p of ["MHRS: Endemic Life List", "MHRise: Endemic Life List"]) names.push(...tableNames(await wikitext(p, MH)));
    return { source: "monsterhunter.fandom.com: MHRS: Endemic Life List + MHRise: Endemic Life List", tiers: flat("deep-cut", unique(names)) };
  },
  MHR_LOCALES: () => locations("MHRS: Locations"),

  async BG3_NPCS() {
    // Everyone on the wiki (2,000+), party members out. Creature types ("Owlbear") stay: people fight them by that name.
    const party = new Set((await category("Companions", BG3)).map((p) => p.title));
    const pages = [...new Set([...(await category("Characters", BG3)), ...(await category("Creatures", BG3)), ...(await category("Bosses", BG3)), ...(await category("Traders", BG3)), ...(await category("Gods", BG3)), ...(await category("Mentioned characters", BG3))].map((p) => p.title))]
      .filter((t) => !party.has(t) && !/\/|^Dead |^(Characters?|Creatures?|Gods|Traders?|Bosses|NPCs?|Companions?|Hirelings?|Credits)$|^List of|^Dialogue|Banter|^Playable/i.test(t));
    const names = unique([...pages.map(noParen), "The Absolute", "Narrator"]), partyKeys = new Set([...party].map((t) => key(noParen(t))));
    const kept = names.filter((n) => !partyKeys.has(key(n)));
    const short = withAliases(kept.map((name) => ({ name })), (n) => { const w = n.split(" "); return w.length === 2 && /^[A-Z][^ ]+ [A-Z]/.test(n) ? w : []; }), words = dictionary(short.flatMap((e) => e.aliases));
    const aliases = Object.fromEntries(short.flatMap((e) => e.aliases.filter((a) => !(words.has(a) && isCommonWord(a)) && !partyKeys.has(key(a))).map((a) => [a, e.name])));
    const redirects = Object.fromEntries(Object.entries(await wikiAliases(BG3, [], kept, { titles: pages, drop: NOT_NPC })).filter(([a]) => !partyKeys.has(key(a))));
    return { source: "bg3.wiki: Category:Characters + Creatures + Bosses + Traders + Gods + Mentioned characters, minus Category:Companions (+ redirects, unique first names and surnames as aliases)",
      tiers: flat("deep-cut", kept.filter((n) => !isCommonWord(n))), exact: kept.filter(isCommonWord), aliases: { ...aliases, ...redirects }, shortForms: "names" };
  },
  // SUBS: places with their own section (and a redirect to it) or a "Location" link, but no page of their own.
  BG3_LOCATIONS: noAlias(NOT_PLACE, plus(SUBS, cats(BG3, ["Locations", "Regions", "Mentioned locations"], { drop: /^(Region|Locations|Goblin Celebration|Tiefling Refugee Celebration|Mapping of the Heart|Brain Mapping Puzzle)$/ }))),
  BG3_LEGENDARIES: noAlias(/hero of baldur/i, cats(BG3, ["Legendary items"])),
  BG3_ILLITHID: cats(BG3, ["Illithid Powers"], { drop: /^Illithid powers$/ }),
  BG3_TRADERS: nick(noAlias(/pack$|^(Diabolist|Rennald|The hag)$/i, cats(BG3, ["Traders"], { drop: /^Traders$/ }))),
  BG3_SUBCLASSES: nick(cats(BG3, ["Subclasses"], { drop: /^Subclasses$/ })),
};
