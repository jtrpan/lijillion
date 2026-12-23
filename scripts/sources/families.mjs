// The other halves of "inside the game": every class, school, gun type, region and recipe, not just one of each.
import { readFileSync } from "node:fs";
import { category, flat, get, key, noParen, wikiRedirects, wikitext } from "../lib.mjs";
import { COD, DESTINY, FR, MC, SC, both, cats, items, owRole, region, champs, dpExoticArmor, dpExoticWeapons, unique } from "./inside.mjs";
import { pokeRows } from "./pokemon.mjs";

const LOL = "https://wiki.leagueoflegends.com/en-us", APEX = "https://apexlegends.fandom.com", SMASH = "https://www.ssbwiki.com";
const BULBA = "https://bulbapedia.bulbagarden.net/w";
const field = (w, k) => w.match(new RegExp(`\\|\\s*${k}\\s*=\\s*(.*)`))?.[1] ?? "";
const list = (source, names, aliases) => {
  const out = unique(names);
  if (out.length < 5) throw new Error(`Only ${out.length}: ${source}`);
  return { source, tiers: flat("deep-cut", out), ...(aliases && { aliases: Object.fromEntries(Object.entries(aliases).filter(([, n]) => out.includes(n))) }) };
};

// League: champions whose kit does something (the League wiki's own ability categories), ranked like the region lists.
const kit = (what, ...catNames) => async () => {
  const names = new Set((await Promise.all(catNames.map((c) => category(c, LOL)))).flat().map((p) => key(p.name === "Nunu" ? "Nunu & Willump" : p.name)));
  const r = await champs(what, (c) => names.has(key(c.name)))();
  return { ...r, source: `League of Legends Wiki: ${catNames.map((c) => `Category:${c}`).join(" + ")}` };
};

// League: looks, weapons and species. Tagged from every champion's default splash art (Data Dragon) and kit.
const LOOKS = JSON.parse(readFileSync(`${import.meta.dirname}/league-looks.json`, "utf8"));
const look = (tag, what) => async () => {
  const names = new Set(LOOKS[tag].map(key)), r = await champs(what, (c) => names.has(key(c.name)))(), n = Object.values(r.tiers).flat().length;
  if (n !== names.size) throw new Error(`${tag}: ${names.size} tagged, ${n} champions`);
  return { ...r, source: `Riot Data Dragon default splash art and champion kits: champions ${what} (scripts/sources/league-looks.json)` };
};
/** A list plus the champions tagged by hand (Nami's bubble is a stun, the wiki files it elsewhere). */
const plus = (make, tag) => async () => {
  const r = await make(), names = new Set([...Object.values(r.tiers).flat(), ...LOOKS[tag]].map(key));
  return { ...(await champs("", (c) => names.has(key(c.name)))()), source: `${r.source} + scripts/sources/league-looks.json` };
};
/** The species line of every champion's lore page on the League wiki. */
const species = (what, keep) => async () => {
  const names = (await get("https://universe-meeps.leagueoflegends.com/v1/en_us/champion-browse/index.json")).champions.map((c) => c.name.replace(/’/g, "'")).filter((n) => n !== "Norra"), yes = new Set();
  for (const n of names) {
    const w = await wikitext(`Universe:${n === "Nunu & Willump" ? "Nunu" : n}`, LOL), s = (w.match(/\n\|\s*species\s*=([\s\S]*?)(?=\n\||\n\}\})/)?.[1] ?? "").replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, "");
    if (keep(s, n)) yes.add(key(n));
  }
  return { ...(await champs(what, (c) => yes.has(key(c.name)))()), source: `League of Legends Wiki: the species on every champion's lore page (${what})` };
};

/** What players call the items. */
const ITEM_NICKS = { Zhonyas: "Zhonya's Hourglass", Zhonya: "Zhonya's Hourglass", Codex: "Fiendish Codex", Warhammer: "Caulfield's Warhammer", Navori: "Navori Flickerblade", FoN: "Force of Nature", Kaenic: "Kaenic Rookern", Rookern: "Kaenic Rookern",
  Locket: "Locket of the Iron Solari", Mikaels: "Mikael's Blessing", Zekes: "Zeke's Convergence", Maw: "Maw of Malmortius", Steraks: "Sterak's Gage", Triforce: "Trinity Force", Shojin: "Spear of Shojin", Bloodmail: "Overlord's Bloodmail",
  Alternator: "Hextech Alternator", Protobelt: "Hextech Rocketbelt", Catalyst: "Catalyst of Aeons", Stoneplate: "Gargoyle Stoneplate", Youmuus: "Youmuu's Ghostblade", Serpents: "Serpent's Fang", Cyclosword: "Voltaic Cyclosword", Hexplate: "Experimental Hexplate" };
/** Summoner's Rift shop items whose stat block has the stat (Riot's tags miss some and add joke items), or whose text matches `text`. */
const stat = (label, re, text = /$^/) => async () => {
  const [v] = await get("https://ddragon.leagueoflegends.com/api/versions.json");
  const all = Object.values((await get(`https://ddragon.leagueoflegends.com/cdn/${v}/data/en_US/item.json`)).data);
  return list(`Riot Data Dragon v${v}: Summoner's Rift shop items with ${label} in their stats`,
    all.filter((i) => i.maps?.["11"] && i.gold?.purchasable && (text.test(i.description.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ")) || re.test((i.description.match(/<stats>([\s\S]*?)<\/stats>/)?.[1] ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ")))).map((i) => i.name), ITEM_NICKS);
};

// Valorant agents by role, from the game files.
/** The aliases a main list already has (real names, short forms), for the members of a role list. Build the main list first. */
const aliasesOf = (main, r) => { const have = new Set(Object.values(r.tiers).flat()), a = JSON.parse(readFileSync(new URL(`../../src/data/lists/${main}.json`, import.meta.url), "utf8")).aliases ?? {};
  return { ...r, source: `${r.source}; aliases from ${main}`, aliases: Object.fromEntries(Object.entries(a).filter(([, to]) => have.has(to))) }; };
const agents = (role) => async () => aliasesOf("VALORANT_AGENTS", list(`valorant-api.com agents: role = ${role}`,
  (await get("https://valorant-api.com/v1/agents?isPlayableCharacter=true")).data.filter((a) => a.role.displayName === role).map((a) => a.displayName)));
const guns = (...c) => cats(COD, c, { fix: (n) => n.replace(/\/Black Ops.*/, "") });
const apex = (cat, k, re) => async () => {
  const pages = (await category(cat, APEX)).filter((p) => !/\//.test(p.title));
  const out = [];
  for (const p of pages) if (re.test(field(await wikitext(p.title, APEX), k))) out.push(p.name);
  const r = list(`apexlegends.fandom.com: Category:${cat}, infobox ${k}`, out);
  return cat === "Legends" ? aliasesOf("APEX_LEGENDS", r) : r;
};
/** Exotic armor by the class that wears it (Destinypedia infobox). Some pieces exist for two classes. */
const exoticArmor = (cls) => async () => {
  const seen = new Set(), pages = [];
  for (const p of await category("Exotic armor", DESTINY)) if (!seen.has(p.title)) { seen.add(p.title); pages.push({ title: p.title, name: p.name }); }
  for (const t of await dpExoticArmor()) if (!seen.has(t)) { seen.add(t); pages.push({ title: t, name: noParen(t) }); }
  const out = [];
  for (const p of pages) {
    if (/Shell$|^Exotic|^Trichromatica$/.test(p.name)) continue;
    const w = await wikitext(p.title, DESTINY), c = field(w, "class");
    if ((/Hunter|Titan|Warlock/.test(c) ? c : w.match(/\b(Hunter|Titan|Warlock)\b/)?.[0] ?? "").includes(cls)) out.push(p.name);
  }
  return aliasesOf("DESTINY_EXOTIC_ARMOR", list(`destinypedia.com: Category:Exotic armor + Template:Exotic armor/D1 & D2 worn by ${cls}s`, out));
};
const exotic = (...types) => async () => {
  const tpl = new Set((await dpExoticWeapons()).map((t) => key(noParen(t))));
  const out = [];
  for (const t of types) {
    const inCat = await category(t, DESTINY);
    const inExo = (await both(DESTINY, "Exotic weapons", t)()).tiers["deep-cut"];
    out.push(...inExo.map((n) => n.replace(/^\(\((.*)~\)\)$/, "$1")));
    for (const p of inCat) if (tpl.has(key(p.name))) out.push(p.name);
  }
  return aliasesOf("DESTINY_EXOTICS", list(`destinypedia.com: pages in Category:Exotic weapons (or Template:Exotic weapons/D1 & D2) and ${types.map((t) => `Category:${t}`).join(" or ")}`, out));
};
const buildings = (race) => cats(SC, [`StarCraft II ${race} buildings`, `StarCraft ${race} buildings`], { drop: /^(Augustgrad gates)$/ });

// D&D: the free rules plus every 5e book's spell table, plus the Forgotten Realms wiki (older editions).
const WIKIDOT = "https://dnd5e.wikidot.com";
export const spellTable = async (page) => [...(await (await fetch(`${WIKIDOT}/${page}`, { headers: { "User-Agent": "trivia-list-builder/1.0 (personal static quiz game)" } })).text())
  .matchAll(/<td><a href="\/spell:[^"]+">([^<]+)<\/a><\/td>\s*<td><em>([A-Za-z]+)/g)].map((m) => ({ name: noParen(m[1].replace(/&#8217;|’/g, "'").replace(/&amp;/g, "&")), school: m[2] }));
const school = (s) => async () => {
  const srd = (await get("https://api.open5e.com/v1/spells/?document__slug=wotc-srd&limit=500")).results.filter((x) => x.school.toLowerCase() === s.toLowerCase()).map((x) => x.name);
  const all = (await spellTable("spells")).filter((x) => x.school.toLowerCase() === s.toLowerCase()).map((x) => x.name);
  if (all.length < 10) throw new Error(`dnd5e.wikidot.com layout changed: ${s}`);
  const fr = (await category(`${s} spells`, FR)).map((p) => p.name);
  return list(`D&D 5e spell tables (dnd5e.wikidot.com, open5e.com) + ${FR.slice(8)}: Category:${s} spells`, [...all, ...srd, ...fr]);
};
const classSpells = (c) => async () => {
  const all = (await spellTable(`spells:${c}`)).map((x) => x.name);
  if (all.length < 10) throw new Error(`dnd5e.wikidot.com layout changed: ${c}`);
  const srd = (await get("https://api.open5e.com/v1/spells/?document__slug=wotc-srd&limit=500")).results.filter((x) => (x.dnd_class ?? "").toLowerCase().split(", ").includes(c)).map((x) => x.name);
  return list(`D&D 5e: the ${c} spell list (dnd5e.wikidot.com, open5e.com)`, [...all, ...srd]);
};
/** Spells whose 5e text deals this damage (dnd-damage.json: names only, from all 574 spell pages of dnd5e.wikidot.com; force also from the 541 of dnd2024.wikidot.com), the 2024 free rules, and the wiki's category for older editions. */
const DAMAGE = JSON.parse(readFileSync(new URL("./dnd-damage.json", import.meta.url), "utf8"));
const damage = (type, ...frCats) => async () => {
  const v2 = (await get("https://api.open5e.com/v2/spells/?document__key=srd-2024&limit=500")).results;
  const fr = (await Promise.all(frCats.map((c) => category(c, FR)))).flat().map((p) => p.name);
  return list(`D&D 5e spells that deal ${type} damage (dnd5e.wikidot.com${type === "force" ? " and dnd2024.wikidot.com" : ""} spell pages, SRD 2024 on open5e.com)${frCats.length ? ` + ${FR.slice(8)}: ${frCats.map((c) => `Category:${c}`).join(" + ")}` : ""}`,
    [...DAMAGE[type], ...v2.filter((s) => new RegExp(`\\dd\\d+ (extra )?${type} damage`, "i").test(s.desc)).map((s) => s.name), ...fr]);
};
/** Wikipedia's list of every 5e monster book, by creature type ("Description=Type: Undead. ..."). */
let wpMonsters;
const wp5e = async (type) => {
  wpMonsters ??= [...(await wikitext("List of Dungeons & Dragons 5th edition monsters")).matchAll(/\|Name=([^\n]+)\n[\s\S]*?\|Description=([^\n]*)/g)]
    .map((m) => ({ name: noParen(m[1].replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, "").replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1").replace(/\{\{[^}]*\}\}|'{2,3}/g, "").trim()), type: m[2].match(/^\s*Types?: *([^.<]+)/)?.[1] ?? "" }));
  if (wpMonsters.length < 700) throw new Error(`Wikipedia's 5e monsters: ${wpMonsters.length}`);
  return wpMonsters.filter((m) => new RegExp(`\\b${type}s?\\b`, "i").test(m.type)).map((m) => m.name.replace(/^(Dragon|Giant), (\w+)$/, "$2 $1").replace(/, (Giant|Dragon)$/, " $1"));
};
/** `people`: wiki categories of individuals (liches, storm giants): their names count typed in full only. */
const monsters = (srdType, frCats, people = []) => async () => {
  const d = (await get("https://api.open5e.com/v1/monsters/?document__slug=wotc-srd&limit=500")).results;
  const d24 = (await get("https://api.open5e.com/v2/creatures/?limit=1000&document__key=srd-2024")).results.filter((m) => m.type.key === srdType).map((m) => m.name);
  const frPages = (await Promise.all(frCats.map((c) => category(c, FR)))).flat().filter((p) => !/^List of/.test(p.name));
  const fr = frPages.map((p) => p.name);
  const single = new Set([...d.map((m) => m.name), ...d24, ...fr].map(key));
  const one = (n) => [n.replace(/ies$/, "y"), n.replace(/s$/, "")].some((x) => x !== n && single.has(key(x))); // "Skeletons" when Skeleton is there
  const wp = (await wp5e(srdType)).filter((n) => !one(n) && n.length < 40 && !/^(Variant|Aspects?|Dragons?|Demons?|Devils?|Giants?|Yugoloths?)$/.test(n));
  const redirs = await wikiRedirects([...new Set(frPages.map((p) => p.title))], FR);
  const out = unique([...d.filter((m) => new RegExp(srdType, "i").test(m.type + " " + (m.subtype ?? ""))).map((m) => m.name), ...d24, ...wp, ...fr]);
  const have = new Set(out.map(key));
  const aliases = {};
  for (const [a, to] of Object.entries(redirs)) {
    if (have.has(key(a))) continue;
    const target = out.find((n) => key(n) === key(to));
    if (target) { aliases[a] = target; have.add(key(a)); }
  }
  const exact = unique((await Promise.all(people.map((c) => category(c, FR)))).flat().map((p) => p.name)).filter((n) => !have.has(key(n)));
  return { source: `D&D 5e SRD monsters of type ${srdType}, 2014 and 2024 (open5e.com) + Wikipedia: List of Dungeons & Dragons 5th edition monsters (type ${srdType}) + ${FR.slice(8)}: ${[...frCats, ...people].map((c) => `Category:${c}`).join(" + ")} (+ redirects)`, tiers: flat("deep-cut", out), ...(exact.length && { exact }), ...(Object.keys(aliases).length && { aliases }) };
};

/** Bulbapedia's own league tables: {{gldr|...|ldr=Brock|...}} under "===Indigo League===". */
const leaders = (league) => async () => {
  const w = await wikitext("Gym Leader", BULBA), at = w.indexOf(`===${league} League===`), rest = w.slice(at + 10);
  const part = rest.slice(0, rest.search(/\n===?[^=]/));
  const names = [...part.matchAll(/ldr\d?=([^|}\n]+)/g), ...part.matchAll(/\[\[File:VS(\w+)\.png\]\]<br>/g)].flatMap((m) => m[1].replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1").replace(/<[^>]*>/g, "").split(/\s*\/\s*/)).map((n) => noParen(n.trim())).filter(Boolean);
  return list(`bulbapedia.bulbagarden.net: Gym Leader, ${league} League table`, names);
};
const POKEWIKI = "https://pokemon.fandom.com";

/** Smash fighters by the game's series (the SmashWiki universe categories ∩ the fighters of every game). */
const ROSTERS = ["Characters (SSBU)", "Characters (SSB4)", "Characters (SSBB)", "Characters (SSBM)", "Characters (SSB)"];
const NOT_FIGHTER = /^(Aegis|Dharkon|Galeem|Fighter|Master Hand|Crazy Hand|Giga Bowser|Fighting .*|.*Wire Frames?|NONE|Sandbag|Sheilda|Duon|Galleom|Tabuu|Porky|Petey Piranha|Rayquaza|Meta Ridley|Metal Mario|Samus\/.*|Giant .*|Mii Fighter|Master .*|Mega .* X|Marx|Dracula|Rathalos|Ganon)$/;
const smash = (what, keep) => async () => {
  const out = [];
  const pages = (await Promise.all(ROSTERS.map((c) => category(c, SMASH).catch(() => [])))).flatMap((l, i) => l.map((p) => ({ ...p, roster: i })));
  for (const n of new Set(pages.map((p) => p.name))) if (!NOT_FIGHTER.test(n) && await keep(n, pages.filter((p) => p.name === n))) out.push(n);
  return list(`ssbwiki.com: playable fighters ${what}`, out);
};
const inSeries = (...series) => {
  const sets = Promise.all(series.map(async (s) => new Set((await category(`${s} universe`, SMASH)).map((p) => p.name))));
  return async (n) => (await sets).some((s) => s.has(n));
};

/** TFT items built with one component, in any set: the recipes in the game files of one patch per set. Emblems are left out. */
const PATCHES = ["9.14", "10.1", "10.13", "11.1", "11.15", "12.1", "12.12", "13.1", "14.1", "latest"];
const tft = (component) => async () => {
  const names = [];
  for (const v of PATCHES) {
    const all = (await get(`https://raw.communitydragon.org/${v}/cdragon/tft/en_us.json`)).items, name = new Map(all.flatMap((i) => [[i.apiName, i.name], [i.id, i.name]]));
    for (const i of all) {
      const parts = (i.composition?.length ? i.composition : i.from ?? []).map((c) => name.get(c));
      if (parts.length === 2 && parts.includes(component) && !parts.some((p) => p === "Spatula" || p === "Frying Pan") && !/Emblem$|^tft_item|^Shadow |@/i.test(i.name) && !/Merc_|Shadow|Radiant|Corrupted/.test(i.apiName ?? "")) names.push(i.name);
    }
  }
  return list(`CommunityDragon TFT data, patches ${PATCHES[0]} to ${PATCHES.at(-1)}: items made with ${component}`, names);
};

export default {
  LEAGUE_SHURIMA: region("Shurima", "shurima"),
  LEAGUE_TARGON: region("Targon", "mount-targon"),
  LEAGUE_BILGEWATER: region("Bilgewater", "bilgewater"),
  LEAGUE_IXTAL: region("Ixtal", "ixtal"),
  LEAGUE_VOID: region("the Void", "void"),
  LEAGUE_BANDLE_CITY: region("Bandle City", "bandle-city"),
  LEAGUE_NO_REGION: region("no region (Runeterra)", "unaffiliated"),
  LEAGUE_STUN: plus(kit("who can stun", "Stun champion"), "stun"),
  LEAGUE_KNOCKUP: plus(kit("who can knock you up", "Knockup champion", "Knockback champion"), "knockup"),
  LEAGUE_PULL: plus(kit("who can pull you", "Pull champion"), "pull"),
  LEAGUE_STEALTH: kit("who can go invisible", "Stealth champion"),
  LEAGUE_PETS: plus(kit("with a pet or a summon", "Pet champion"), "summon"),
  LEAGUE_WINGS: look("wings", "with wings"),
  LEAGUE_TAIL: look("tail", "with a tail"),
  LEAGUE_HORNS: look("horns", "with horns"),
  LEAGUE_HIDDEN_FACE: look("hidden", "with a covered face"),
  LEAGUE_BEARD: look("beard", "with a beard or mustache"),
  LEAGUE_GUN: look("gun", "with a gun"),
  LEAGUE_SWORD: look("sword", "with a sword or blades"),
  LEAGUE_STAFF: look("staff", "with a spear or staff"),
  LEAGUE_AXE: look("axe", "with an axe, hammer or club"),
  LEAGUE_WHITE_HAIR: look("whitehair", "with white, gray or silver hair"),
  LEAGUE_RED_HAIR: look("redhair", "with red, orange or pink hair"),
  LEAGUE_BLUE_HAIR: look("bluehair", "with blue or purple hair"),
  LEAGUE_ANIMAL: look("animal", "who look like an animal"),
  LEAGUE_NOT_HUMAN: plus(species("who aren't (just) human", (s) => s.replace(/Human( \((Aphelios|Alune|Iceborn|Aspect Host Candidate)\))?|\{\{[^}]*\}\}|[[\]|;*\s:]|Universe|Iceborn/g, "").replace(/<[^>]*>/g, "").length > 2), "nothuman"),
  LEAGUE_VASTAYA: species("who are vastaya, or part vastaya", (s, n) => /Vastaya|Vesani|Lhotlan|Kiilash|Oovi|Marai|Shimon|Bryni/i.test(s)),
  LEAGUE_AP_ITEMS: stat("ability power", /\d Ability Power/),
  LEAGUE_AD_ITEMS: stat("attack damage", /\d Attack Damage/),
  LEAGUE_ARMOR_ITEMS: stat("armor", /\d Armor(?! Pen)/),
  LEAGUE_MR_ITEMS: stat("magic resist", /\d Magic Resist/),
  LEAGUE_MANA_ITEMS: stat("mana or mana regen", /\d Mana|Mana Regen/, /Restores? \d+ Mana|grants Mana/),
  LEAGUE_HEALTH_ITEMS: stat("health", /\d Health/),
  LEAGUE_ATTACK_SPEED_ITEMS: stat("attack speed", /% Attack Speed/),
  LEAGUE_HASTE_ITEMS: stat("ability haste", /\d Ability Haste/),
  LEAGUE_BOOTS: items("boots", ["Boots"]),
  OVERWATCH_DAMAGE: owRole("damage"),
  VALORANT_DUELISTS: agents("Duelist"),
  VALORANT_CONTROLLERS: agents("Controller"),
  VALORANT_SENTINELS: agents("Sentinel"),
  VALORANT_INITIATORS: agents("Initiator"),
  BO1_ASSAULT_RIFLES: guns("Call of Duty: Black Ops Assault Rifles"),
  BO1_SMGS: guns("Call of Duty: Black Ops Submachine Guns"),
  BO1_LMGS: guns("Call of Duty: Black Ops Light Machine Guns"),
  BO1_SNIPERS: guns("Call of Duty: Black Ops Sniper Rifles"),
  BO1_SHOTGUNS: guns("Call of Duty: Black Ops Shotguns"),
  BO1_PISTOLS: guns("Call of Duty: Black Ops Handguns"),
  BO2_SMGS: guns("Call of Duty: Black Ops II Submachine Guns"),
  BO2_LMGS: guns("Call of Duty: Black Ops II Light Machine Guns"),
  BO2_SNIPERS: guns("Call of Duty: Black Ops II Sniper Rifles"),
  BO2_SHOTGUNS: guns("Call of Duty: Black Ops II Shotguns"),
  BO2_PISTOLS: guns("Call of Duty: Black Ops II Handguns"),
  BO2_ATTACHMENTS: guns("Call of Duty: Black Ops II Attachments"),
  BO1_ATTACHMENTS: guns("Call of Duty: Black Ops Attachments"),
  APEX_LIGHT_GUNS: apex("Weapons", "ammoType", /Light/i),
  APEX_HEAVY_GUNS: apex("Weapons", "ammoType", /Heavy/i),
  APEX_ENERGY_GUNS: apex("Weapons", "ammoType", /Energy/i),
  APEX_SKIRMISHERS: apex("Legends", "class", /Skirmisher/),
  APEX_ASSAULT: apex("Legends", "class", /Assault/),
  APEX_SUPPORTS: apex("Legends", "class", /Support/),
  APEX_RECON: apex("Legends", "class", /Recon/),
  DESTINY_HUNTER_EXOTICS: exoticArmor("Hunter"),
  DESTINY_TITAN_EXOTICS: exoticArmor("Titan"),
  DESTINY_WARLOCK_EXOTICS: exoticArmor("Warlock"),
  DESTINY_EXOTIC_AUTO_RIFLES: exotic("Auto Rifles"),
  DESTINY_EXOTIC_PULSE_RIFLES: exotic("Pulse Rifles"),
  DESTINY_EXOTIC_SCOUT_RIFLES: exotic("Scout Rifles"),
  DESTINY_EXOTIC_SMGS: exotic("Submachine Guns"),
  DESTINY_EXOTIC_SIDEARMS: exotic("Sidearms"),
  DESTINY_EXOTIC_BOWS: exotic("Combat Bows"),
  DESTINY_EXOTIC_SHOTGUNS: exotic("Shotguns"),
  DESTINY_EXOTIC_SNIPERS: exotic("Sniper Rifles"),
  DESTINY_EXOTIC_FUSION_RIFLES: exotic("Fusion Rifles", "Linear Fusion Rifles"),
  DESTINY_EXOTIC_TRACE_RIFLES: exotic("Trace Rifles"),
  DESTINY_EXOTIC_GRENADE_LAUNCHERS: exotic("Grenade Launchers"),
  DESTINY_EXOTIC_ROCKET_LAUNCHERS: exotic("Rocket Launchers"),
  DESTINY_EXOTIC_MACHINE_GUNS: exotic("Machine Guns"),
  DESTINY_EXOTIC_SWORDS: exotic("Swords"),
  DESTINY_CRUCIBLE_MAPS: cats(DESTINY, ["Crucible maps"]),
  SC2_HOTS_MISSIONS: cats(SC, ["Heart of the Swarm missions"], { drop: /missions$|evolution$/ }),
  SC2_LOTV_MISSIONS: cats(SC, ["Legacy of the Void missions"], { drop: /missions$/ }),
  SC_TERRAN_BUILDINGS: buildings("Terran"),
  SC_PROTOSS_BUILDINGS: buildings("Protoss"),
  SC_ZERG_BUILDINGS: buildings("Zerg"),
  SC2_COMMANDERS: cats(SC, ["Co-op Commanders"]),
  MINECRAFT_HOSTILE_MOBS: cats(MC, ["Hostile mobs"], { drop: /Potat|Poton|Portatol|Toxifin|Redstone Bug|Caring|Shazboots|slippery|Sticky|Pink Wither|Traitor|Lunar Base|Colosseum|Hash Well|Obsidian Wall|Elder Guardian Ghost|Sulfur Cube Ghost/, more: ["Neutral mobs"] }),
  MINECRAFT_FRIENDLY_MOBS: cats(MC, ["Passive mobs", "Neutral mobs"], { drop: /Potat|Poton|Portatol|Toxifin|Redstone Bug|Caring|Shazboots|slippery|Sticky|Pink Wither|Traitor|Lunar Base|Colosseum|Hash Well|Obsidian Wall|Elder Guardian Ghost|Sulfur Cube Ghost|^(Camera|Agent|NPC)$/ }),
  MINECRAFT_UNDEAD_MOBS: cats(MC, ["Undead mobs"], { drop: /Potat|Poton|Portatol|Toxifin|Redstone Bug|Caring|Shazboots|slippery|Sticky|Pink Wither|Traitor|Lunar Base|Colosseum|Hash Well|Obsidian Wall|Elder Guardian Ghost|Sulfur Cube Ghost|^Undead$/ }),
  MINECRAFT_WATER_MOBS: cats(MC, ["Aquatic mobs"], { drop: /Potat|Poton|Portatol|Toxifin|Redstone Bug|Caring|Shazboots|slippery|Sticky|Pink Wither|Traitor|Lunar Base|Colosseum|Hash Well|Obsidian Wall|Elder Guardian Ghost|Sulfur Cube Ghost|^(Aquatic|Fish)$/ }),
  MINECRAFT_STRUCTURES: cats(MC, ["Generated structures"], { drop: /Potat|Poton|Portatol|Toxifin|Redstone Bug|Caring|Shazboots|slippery|Sticky|Pink Wither|Traitor|Lunar Base|Colosseum|Hash Well|Obsidian Wall|Elder Guardian Ghost|Sulfur Cube Ghost|^(Structure|Jigsaw structure)$/ }),
  MINECRAFT_ORES: cats(MC, ["Ore"], { drop: /Potat|Poton|Portatol|Toxifin|Redstone Bug|Caring|Shazboots|slippery|Sticky|Pink Wither|Traitor|Lunar Base|Colosseum|Hash Well|Obsidian Wall|Elder Guardian Ghost|Sulfur Cube Ghost|^Ore$|^Ore[ /]|^Block of|^Resin/ }),
  MINECRAFT_EFFECTS: cats(MC, ["Effects"], { drop: /Potat|Poton|Portatol|Toxifin|Redstone Bug|Caring|Shazboots|slippery|Sticky|Pink Wither|Traitor|Lunar Base|Colosseum|Hash Well|Obsidian Wall|Elder Guardian Ghost|Sulfur Cube Ghost|^(Effect|Potion|Big|Small|Sharing)$/ }),
  MINECRAFT_POTIONS: cats(MC, ["Potions"], { drop: /Potat|Poton|Portatol|Toxifin|Redstone Bug|Caring|Shazboots|slippery|Sticky|Pink Wither|Traitor|Lunar Base|Colosseum|Hash Well|Obsidian Wall|Elder Guardian Ghost|Sulfur Cube Ghost|^Potion$/, aliases: (l) => Object.fromEntries(l.map((n) => [n.replace(/^Potion of (the )?/, ""), n]).filter(([a, n]) => a !== n).flatMap(([a, n]) => [[a, n], [`${a} Potion`, n]])) }),
  MINECRAFT_VILLAGER_JOBS: cats(MC, ["Villager professions"], { drop: /Potat|Poton|Portatol|Toxifin|Redstone Bug|Caring|Shazboots|slippery|Sticky|Pink Wither|Traitor|Lunar Base|Colosseum|Hash Well|Obsidian Wall|Elder Guardian Ghost|Sulfur Cube Ghost/ }),
  ...Object.fromEntries(["Abjuration", "Conjuration", "Divination", "Enchantment", "Evocation", "Illusion", "Necromancy", "Transmutation"].map((s) => [`DND_${s.toUpperCase()}_SPELLS`, school(s)])),
  ...Object.fromEntries(["bard", "cleric", "druid", "paladin", "ranger", "sorcerer", "warlock", "wizard", "artificer"].map((c) => [`DND_${c.toUpperCase()}_SPELLS`, classSpells(c)])),
  DND_FIRE_SPELLS: damage("fire", "Fire spells", "Flame spells"),
  DND_COLD_SPELLS: damage("cold", "Cold spells"),
  DND_LIGHTNING_SPELLS: damage("lightning", "Lightning spells", "Electricity spells"),
  DND_ACID_SPELLS: damage("acid", "Acid spells"),
  ...Object.fromEntries(["poison", "necrotic", "radiant", "thunder", "psychic", "force"].map((t) => [`DND_${t.toUpperCase()}_SPELLS`, damage(t, `${t[0].toUpperCase()}${t.slice(1)} spells`)])),
  DND_HEALING_SPELLS: async () => {
    const all = [...(await get("https://api.open5e.com/v1/spells/?document__slug=wotc-srd&limit=500")).results, ...(await get("https://api.open5e.com/v2/spells/?document__key=srd-2024&limit=500")).results];
    return list(`D&D 5e SRD (open5e.com): spells that give back hit points + ${FR.slice(8)}: Category:Healing spells`,
      [...DAMAGE.healing, ...all.filter((s) => /regains?[^.]{0,60}hit points?|restores?[^.]{0,40}hit points?/i.test(s.desc)).map((s) => s.name), ...(await category("Healing spells", FR)).map((p) => p.name)]);
  },
  DND_DRAGONS: monsters("dragon", ["Dragons", "Dragons (5e)", "Dragons (5.5)", "True dragons", "Dracoliches", "Greatwyrms", "Red dragons", "Blue dragons", "Green dragons", "Black dragons", "White dragons", "Gold dragons", "Silver dragons", "Bronze dragons", "Brass dragons", "Copper dragons", "Platinum dragons", "Dragons (3e)", "Dragons (4e)", "Drakes", "Chromatic dragons", "Metallic dragons", "Gem dragons", "Amethyst dragons", "Crystal dragons", "Emerald dragons", "Ruby dragons", "Sapphire dragons", "Topaz dragons", "Deep dragons", "Drow-dragons", "Faerie dragons", "Fang dragons", "Ferrous dragons", "Howling dragons", "Lesser dragons", "Lung dragons", "Maztican dragons", "Planar dragons", "Proto-dragons", "Shadow dragons", "Song dragons", "Steel dragons", "Dragon turtles", "Great wyrms"]),
  DND_UNDEAD: monsters("undead", ["Undead", "Undead (5e)", "Undead (5.5)", "Undead (3e)", "Undead (4e)"], ["Liches", "Vampires", "Death knights"]),
  DND_FIENDS: monsters("fiend", ["Fiends", "Fiends (5e)", "Fiends (5.5)", "Demons", "Devils", "Archfiends", "Demon lords", "Archdevils", "Lords of the Nine", "Yugoloths"]),
  DND_GIANTS: monsters("giant", ["Giants", "Giants (5e)", "True giants", "Giant-kin", "Giants (3e)", "Giants (4e)"], ["Hill giants", "Stone giants", "Frost giants", "Fire giants", "Cloud giants", "Storm giants"]),
  ...Object.fromEntries(Object.entries({ KANTO: "Indigo", JOHTO: "Johto", HOENN: "Hoenn", SINNOH: "Sinnoh", UNOVA: "Unova", KALOS: "Kalos", GALAR: "Galar", PALDEA: "Paldea" }).map(([r, l]) => [`POKEMON_${r}_LEADERS`, leaders(l)])),
  POKEMON_ELITE_FOUR: cats(POKEWIKI, ["Elite Fours"], { drop: /^(Elite Four|Geeta|Hapu)$/ }),
  POKEMON_CHAMPIONS: cats(POKEWIKI, ["Pokémon Champions"], { drop: /^Pokémon Champion$/ }),
  SMASH_MARIO: smash("from Mario, Donkey Kong, Yoshi and Wario games", inSeries("Mario", "Donkey Kong", "Yoshi", "Wario")),
  SMASH_POKEMON: smash("from Pokémon", inSeries("Pokémon")),
  SMASH_ZELDA: smash("from The Legend of Zelda", inSeries("The Legend of Zelda")),
  SMASH_FIRE_EMBLEM: smash("from Fire Emblem", inSeries("Fire Emblem")),
  SMASH_THIRD_PARTY: smash("from companies that aren't Nintendo", async (n) => new Set((await category("Third-party characters", SMASH)).map((p) => p.name)).has(n)),
  SMASH_64: smash("in Super Smash Bros. 64", async (_, l) => l.some((p) => p.roster === 4)),
  SMASH_MELEE: smash("in Super Smash Bros. Melee", async (_, l) => l.some((p) => p.roster === 3)),
  ...Object.fromEntries(Object.entries({ SWORD: "B.F. Sword", BOW: "Recurve Bow", ROD: "Needlessly Large Rod", TEAR: "Tear of the Goddess", VEST: "Chain Vest", CLOAK: "Negatron Cloak", BELT: "Giant's Belt", GLOVES: "Sparring Gloves" }).map(([k, c]) => [`TFT_${k}_ITEMS`, tft(c)])),
};
