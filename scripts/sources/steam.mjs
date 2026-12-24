// Inside the games Matt plays most on Steam (his library, 2026-12-18): every page of the game wiki's category, all Bar
// Down; the head is hand-tiered in prompts.ts.
import { flat, get } from "../lib.mjs";
import { both, cats, unique } from "./inside.mjs";

const CIV = "https://civilization.fandom.com", SNAP = "https://marvelsnap.fandom.com", BLOONS = "https://bloons.fandom.com";
const ROR = "https://riskofrain2.wiki.gg", STS = "https://slaythespire.wiki.gg", BG3 = "https://bg3.wiki/w";
const HK = "https://humankind.fandom.com", HD = "https://helldivers.wiki.gg", BH = "https://brawlhalla.wiki.gg";
/** The category's own page, translations ("Commando/fr") and non-Latin titles. */
const JUNK = /^(Civilizations|Natural wonder|Locations|Heroes|Survivors|Stratagems|Cards|Relics|Legends|Cultures|Items|Equipment|Career Rank|Equipment Traits|Relics List|Cards List)$|\/|[^\u0000-\u024F’'“”–—…]/;
const drop = (extra) => new RegExp(`${JUNK.source}${extra ? `|^(${extra})$` : ""}`);
/** Alias map for every name listed that a table names. */
const pick = (map) => (names) => Object.fromEntries(Object.entries(map).flatMap(([n, as]) => (names.includes(n) ? as.map((a) => [a, n]) : [])));

const CIVS = { American: ["America", "USA", "United States", "Americans"], Arabian: ["Arabia", "Arabs"], Assyrian: ["Assyria"], Austrian: ["Austria"], Aztec: ["Aztecs"], Babylonian: ["Babylon"], Brazilian: ["Brazil"], Byzantine: ["Byzantium", "Byzantines"], Carthaginian: ["Carthage"], Celtic: ["Celts"], Chinese: ["China"], Danish: ["Denmark", "Danes"], Dutch: ["Netherlands", "Holland"], Egyptian: ["Egypt"], English: ["England"], Ethiopian: ["Ethiopia"], French: ["France"], German: ["Germany"], Greek: ["Greece"], Hunnic: ["Huns", "The Huns"], Incan: ["Inca", "Incas"], Indian: ["India"], Indonesian: ["Indonesia"], Japanese: ["Japan"], Korean: ["Korea"], Mayan: ["Maya", "Mayans"], Mongolian: ["Mongolia", "Mongols"], Moroccan: ["Morocco"], Ottoman: ["Ottomans", "Ottoman Empire", "Turkey"], Persian: ["Persia"], Polish: ["Poland"], Polynesian: ["Polynesia"], Portuguese: ["Portugal"], Roman: ["Rome", "Romans"], Russian: ["Russia"], Siamese: ["Siam", "Thailand"], Songhai: [], Spanish: ["Spain"], Swedish: ["Sweden"], Venetian: ["Venice"], Zulu: ["Zulus"] };
const LEADERS = { Washington: ["George Washington"], Napoleon: ["Napoleon Bonaparte"], Elizabeth: ["Elizabeth I", "Queen Elizabeth"], Catherine: ["Catherine the Great", "Catherine II"], Montezuma: ["Montezuma I"], "Genghis Khan": ["Genghis"], Gandhi: ["Mahatma Gandhi"], Bismarck: ["Otto von Bismarck"], Alexander: ["Alexander the Great"], "Ramesses II": ["Ramesses", "Ramses", "Ramses II"], "Nebuchadnezzar II": ["Nebuchadnezzar"], "Darius I": ["Darius"], Suleiman: ["Suleiman the Magnificent"], "Harald Bluetooth": ["Harald"], "Gustavus Adolphus": ["Gustav Adolf", "Gustavus"], Isabella: ["Isabella I"], "Augustus Caesar": ["Augustus", "Caesar"], Sejong: ["Sejong the Great"], Attila: ["Attila the Hun"], William: ["William of Orange"], "Pedro II": ["Pedro"], "Oda Nobunaga": ["Nobunaga"], Pacal: ["Pacal the Great"], Askia: ["Askia Muhammad"], "Casimir III": ["Casimir", "Casimir the Great"], "Maria I": ["Maria"], Kamehameha: ["Kamehameha I"], Shaka: ["Shaka Zulu"] };
/** Helldivers model codes go: "A/MG-43 Machine Gun Sentry" is said "Machine Gun Sentry". */
/** both(), minus names the filter drops. */
const without = (re, list) => async () => {
  const r = await list(), kept = r.tiers["deep-cut"].filter((n) => !re.test(n));
  return { ...r, tiers: { "deep-cut": kept }, aliases: Object.fromEntries(Object.entries(r.aliases ?? {}).filter(([, n]) => kept.includes(n))) };
};
/** snap.fan's card or location grid (the Snap wiki is missing Thor, Wong…), plus the wiki's own pages. */
const snapFan = (what, attr, wikiCats) => async () => {
  const html = await get(`https://snap.fan/${what}/`, { text: true });
  const fan = [...html.matchAll(new RegExp(`data-${attr}-name="([^"]+)"`, "g"))].map((m) => m[1].replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&"));
  if (fan.length < 50) throw new Error(`snap.fan ${what}: only ${fan.length}`);
  const wiki = (await cats(SNAP, wikiCats, { drop: JUNK })()).tiers["deep-cut"];
  return { source: `snap.fan/${what}/ (${fan.length}) + marvelsnap.fandom.com: ${wikiCats.map((c) => `Category:${c}`).join(" + ")}`, tiers: flat("deep-cut", unique([...fan, ...wiki])) };
};
/** Short forms are the normal names here ("Sub", "Spain", "Pedro", "Vera"): the common-word guard steps aside. */
const nick = (list) => async () => ({ ...(await list()), shortForms: "nicknames" });
/** Minus aliases the filter drops ("Dart Monkey Paragon" made "Dart Monkey" an upgrade). */
const noAlias = (re, list) => async () => { const r = await list(); return { ...r, aliases: Object.fromEntries(Object.entries(r.aliases ?? {}).filter(([a]) => !re.test(a))) }; };
const uncode = (n) => n.replace(/^(?=\S*\d)[A-Z0-9][\w/.-]*\s+(?=[A-Z])/, "");

export default {
  CIV5_CIVS: nick(cats(CIV, ["Civilizations (Civ5)"], { drop: JUNK, aliases: pick(CIVS) })),
  CIV5_LEADERS: nick(cats(CIV, ["Leaders (Civ5)"], { drop: JUNK, aliases: pick(LEADERS) })),
  CIV5_WONDERS: cats(CIV, ["Wonders (Civ5)"], { drop: JUNK }),
  SNAP_CARDS: snapFan("cards", "card", ["Cards", "Card"]),
  SNAP_LOCATIONS: snapFan("locations", "location", ["Locations"]),
  // Powers (Pontoon, Tech Bot…), a hero and an upgrade sit in the wiki's Towers category too.
  BTD6_TOWERS: nick(without(drop("Banana Farmer|Cave Monkey|Dungeon Statue|Pontoon|Portable Lake|Portrait|Tech Bot|Geraldo|Ice Tower|Primary Monkeys|Military Monkeys|Magic Monkeys|Support Monkeys|Monkey Academy"), both(BLOONS, "Towers", "Bloons TD 6", { also: /\(BTD6\)$/ }))),
  BTD6_HEROES: nick(without(JUNK, both(BLOONS, "Heroes", "Bloons TD 6", { also: /\(BTD6\)$/ }))),
  BTD6_UPGRADES: noAlias(/\b(Monkey|Shooter|Factory|Gunner|Pilot|Farm|Village)\s+Paragon$/i, cats(BLOONS, ["BTD6 Upgrades"], { drop: JUNK })),
  ROR2_ITEMS: cats(ROR, ["Items", "Equipment"], { drop: JUNK }),
  ROR2_SURVIVORS: nick(cats(ROR, ["Survivors"], { drop: JUNK })),
  STS_RELICS: cats(STS, ["Relics (StS1)", "Relics (StS2)"], { drop: JUNK }),
  STS_CARDS: cats(STS, ["Cards (StS1)", "Cards (StS2)"], { drop: JUNK }),
  BG3_COMPANIONS: nick(cats(BG3, ["Companions"], { drop: JUNK })),
  HUMANKIND_CULTURES: cats(HK, ["Cultures"], { drop: new RegExp(`${JUNK.source}|^(Culture|Legacy Trait|Independent People)$`, JUNK.flags) }),
  HD2_STRATAGEMS: cats(HD, ["Stratagems"], { drop: /^(Stratagems|Equipment Traits)$|^April Fools/, fix: uncode }), // codes have slashes: no JUNK
  BRAWLHALLA_LEGENDS: nick(cats(BH, ["Legends"], { drop: JUNK })),
};
