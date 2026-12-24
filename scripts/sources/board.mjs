// Board games the group plays (Root, Catan) and more lists for games that had one or two prompts (PlateUp!, Slay the
// Spire, Risk of Rain 2, Helldivers 2, Civ V, Humankind). All Bar Down: the heads are hand-tiered in the prompts.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { CACHE, HEADERS, api, category, fetched, flat, get, key, noParen, redirectsOf, sleep, wikitext } from "../lib.mjs";
import { cats, unique } from "./inside.mjs";

const LEDER = "https://ledercards.netlify.app/cards.json", LAW = "https://cdn.shopify.com/s/files/1/0106/0162/7706/files/Root_Base_Law_Oct_2025.pdf";
const CAT = "https://www.catan.com/sites/default/files", CATWIKI = "https://catan.fandom.com", ROOT = "https://root.fandom.com";
const PLATE = "https://wiki.plateupgame.com", STS = "https://slaythespire.wiki.gg", STS2 = "https://slay-the-spire.fandom.com";
const ROR = "https://riskofrain2.wiki.gg", ROR2 = "https://riskofrain2.fandom.com", HD = "https://helldivers.wiki.gg", HD2 = "https://helldivers.fandom.com";
const HDJSON = "https://raw.githubusercontent.com/helldivers-2/json/master", CIV = "https://civilization.fandom.com", HK = "https://humankind.fandom.com";

/** A rulebook PDF as text (pdftotext), cached a day like get(). */
async function pdf(url) {
  fetched.push(url);
  mkdirSync(CACHE, { recursive: true });
  const file = new URL(createHash("sha1").update(url).digest("hex") + ".pdf", CACHE).pathname;
  if (!existsSync(file) || Date.now() - statSync(file).mtimeMs > 864e5) {
    await sleep(1000);
    const r = await fetch(url, { headers: HEADERS });
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  }
  return execFileSync("pdftotext", [file, "-"], { maxBuffer: 1 << 28 }).toString();
}
/** Names typed here from a rulebook: every one must really be printed in it (a plural or line break is fine). */
function printed(names, ...texts) {
  const all = key(texts.join(" ")), bad = names.filter((n) => !all.includes(key(n)));
  if (bad.length) throw new Error(`Not in the rulebook: ${bad.join(", ")}`);
  return names;
}
const html = async (url) => (await get(url, { text: true })).replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/&nbsp;/g, " ").replace(/&#0?39;|&#x27;|’/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const strip = (s) => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
/** { alias: name } from { name: [aliases] }; a name the list doesn't have is a mistake. */
const also = (names, map) => Object.fromEntries(Object.entries(map).flatMap(([n, as]) => {
  if (!names.includes(n)) throw new Error(`alias for a missing name: ${n}`);
  return as.map((a) => [a, n]);
}));
/** One list: names + aliases, minus aliases that are themselves a name. */
const list = (source, names, aliases = {}, more = {}) => {
  const out = unique(names), have = new Set(out.map(key));
  return { source, tiers: flat("deep-cut", out), aliases: Object.fromEntries(Object.entries(aliases).filter(([a, n]) => !have.has(key(a)) && out.includes(n))), ...more };
};
const NICK = { shortForms: "nicknames" };
/** A wiki category's pages (cats() from inside.mjs) plus a second wiki's, plus hand aliases. */
const merged = (host, names, { second, drop, fix, map = {}, add = [], note = "", also: re } = {}) => async () => {
  const a = await cats(host, names, { drop, fix })();
  const b = second ? (await Promise.all(second.slice(1).map((c) => category(c, second[0])))).flat().map((p) => p.name).filter((n) => !drop?.test(n) && !re?.test(n)).map(fix ?? ((n) => n)) : [];
  const all = unique([...a.tiers["deep-cut"], ...b, ...add]);
  return list(`${a.source}${second ? ` + ${second[0].slice(8)}: ${second.slice(1).join(", ")}` : ""}${note}`, all, { ...a.aliases, ...also(all, map) }, NICK);
};

/** The word every name ends with is optional ("Fire" = Fire Potion). */
const optional = (re, build) => async () => { const l = await build(), names = Object.values(l.tiers).flat(); return { ...l, aliases: { ...Object.fromEntries(names.filter((n) => re.test(n)).map((n) => [n.replace(re, ""), n])), ...l.aliases } }; };

// ── Root ─────────────────────────────────────────────────────────────────────
const leder = async () => (await get(LEDER)).filter((c) => c.game === "root");
const FACTIONS = {
  "Marquise de Cat": ["Marquise", "Cats", "Cat", "The Cats", "Marquisate", "Marquise du Cat"], "Eyrie Dynasties": ["Eyrie", "Birds", "Bird", "Eerie", "The Eyrie", "Eyrie Dynasty"],
  "Woodland Alliance": ["Alliance", "Woodland", "WA", "The Alliance"], Vagabond: ["Raccoon", "Racoon", "The Raccoon", "Vagabonds"],
  "Lizard Cult": ["Lizards", "Lizard", "Cult", "Cultists"], "Riverfolk Company": ["Riverfolk", "Otters", "Otter", "River Folk"],
  "Underground Duchy": ["Duchy", "Moles", "Mole", "Grand Duchy", "Great Underground Duchy"], "Corvid Conspiracy": ["Corvids", "Corvid", "Crows", "Crow", "Ravens"],
  "Lord of the Hundreds": ["Hundreds", "Rats", "Rat", "Lord of Hundreds", "Warlord", "The Hundreds"], "Keepers in Iron": ["Keepers", "Badgers", "Badger", "Keeper in Iron"],
  "Lilypad Diaspora": ["Diaspora", "Frogs", "Frog", "Lilypad"], "Twilight Council": ["Council", "Bats", "Bat"], "Knaves of the Deepwood": ["Knaves", "Skunks", "Skunk", "Knaves of Deepwood"],
};
const BOTS = {
  "Mechanical Marquise": ["Mechanical Marquise 2.0", "Mechanical Marquis"], "Electric Eyrie": [], "Automated Alliance": [], Vagabot: [],
  "Logical Lizards": [], "Riverfolk Robots": [], "Drillbit Duchy": [], "Cogwheel Corvids": [],
};
const PIECES = {
  Sawmill: ["Saw mill"], Workshop: [], Recruiter: [], Roost: [], Base: ["Alliance Base"], Garden: [], Market: [], Citadel: [], Waystation: [], Stronghold: [],
  Wood: ["Wood Token", "Log"], Keep: ["The Keep"], Sympathy: ["Sympathy Token"], "Trade Post": [], Tunnel: [], Plot: ["Plot Token"],
  Bomb: ["Bomb Plot"], Snare: ["Snare Plot"], Extortion: ["Extortion Plot"], Raid: ["Raid Plot"], Relic: [], Figure: ["Figure Relic"], Tablet: ["Tablet Relic"], Jewelry: ["Jewelry Relic", "Jewellery"],
  Mob: ["Mob Token"], Enclave: [], Assembly: [], Acclaim: [], Ruins: ["Ruin"], Foothold: [], Vault: [], Farm: [], Lilypad: ["Lily pad"],
  Boots: ["Boot"], Swords: ["Sword"], Bags: ["Bag", "Sack"], Hammers: ["Hammer"], Tea: ["Root Tea", "Teapot"], Coins: ["Coin", "Money"], Crossbows: ["Crossbow"], Torch: ["Torches"], Club: [],
  Ferry: [], Tower: [], "Elder Treetop": ["Treetop"], "Black Market": [], "Legendary Forge": ["Forge"], "Lost City": [], Foxburrow: [], Mousehold: [], Rabbittown: ["Rabbit Town"],
};

// ── Catan ────────────────────────────────────────────────────────────────────
const RULES = {
  base25: `${CAT}/2025-03/CN3081%20CATAN%E2%80%93The%20Game%20Rulebook%20secure%20%281%29.pdf`, base20: `${CAT}/2021-06/catan_base_rules_2020_200707.pdf`,
  ck25: `${CAT}/2025-03/CN3087%20CATAN%E2%80%93Cities%26Knights_%20Rulebook.pdf`, ck20: `${CAT}/2021-06/catan_c_k_2020_rule_book_200708.pdf`,
  tb25: `${CAT}/2025-04/CN3089%20CATAN%20%E2%80%93%20T%26B%20Rulebook.pdf`, tb20: `${CAT}/2021-06/catan-t_b_2020_rule_book_200820.pdf`,
  ep25: `${CAT}/2025-04/CN3085%20CATAN%20%E2%80%93%20E%26P%20Rulebook.pdf`, sea25: `${CAT}/2025-03/CN3083%20CATAN%E2%80%93Seafarers%20Rulebook%202025%20secured%20reduced.pdf`,
};
const rules = async (...books) => (await Promise.all(books.map((b) => pdf(RULES[b])))).join("\n");
/** Every Catan product: written out from catan.com's ludography and Wikipedia's list, and checked against both on each build. */
const PERIODS = ["2021-today", "2016-2020", "2011-2015", "2006-2010", "2001-2005", "1996-2000", "1991-1995"];
const EDITIONS = {
  Catan: ["Settlers of Catan", "The Settlers of Catan", "Settlers", "Base Game", "Catan Base Game", "CATAN 6th Edition", "Sixth Edition"], Seafarers: ["Seafarers of Catan"], "Cities & Knights": ["C&K", "Cities and Knights of Catan", "City and Knights"],
  "Traders & Barbarians": ["T&B", "Traders", "Traders and Barbarians of Catan"], "Explorers & Pirates": ["E&P", "Explorers and Pirates of Catan"], "5-6 Player Extension": ["5-6 Player", "5-6 Players", "5 to 6 Player Extension", "Six Player Extension", "5-6 Player Expansion"],
  Junior: ["Catan Junior", "Settlers of Catan Junior", "Kids Catan"], Starfarers: ["Space Catan", "Starfarers of Catan", "Catan Starfarers"], "Starfarers Duel": [], "New Encounters": ["Starfarers New Encounters"], "Starship Catan": ["Starship"], "Dawn of Humankind": ["Catan Dawn of Humankind"],
  "New Energies": ["Catan New Energies"], "On the Road": ["Catan On the Road"], "Soccer Fever": ["Catan Soccer Fever"], "Hawai'i": ["Hawaii", "Catan Hawaii"], "The Helpers": ["Helpers of Catan", "Helpers"], "Treasures, Dragons & Adventurers": ["Treasures Dragons and Adventurers"],
  "3D Edition": ["Catan 3D", "3D", "3D Catan"], "25th Anniversary Edition": ["Anniversary Edition", "25th Anniversary"], "15th Anniversary Edition": [], "Easter Bunny": [], "#WeStayHome": ["We Stay Home"], "Chocolate Edition": ["Chocolate Catan"], "Family Edition": ["Catan Family Edition"], "Gallery Edition": [],
  "Legend of the Conquerors": [], "Legend of the Sea Robbers": ["Sea Robbers"], "Rise of the Inkas": ["Rise of the Incas", "Catan Inkas", "Inkas", "Inca", "Incas"], "Crop Trust": [], "A Game of Thrones Catan": ["Game of Thrones", "Game of Thrones Catan", "Brotherhood of the Watch", "Catan Game of Thrones", "GoT Catan"],
  "Star Trek Catan": ["Star Trek", "Catan Star Trek"], "Federation Space": ["Star Trek Catan Federation Space"], Traveler: ["Traveller", "Catan Traveler", "Travel Catan", "Travel Edition"], "Portable Edition": [], "ZIP Edition": ["Zip"], "Simply Catan": [], "Rickshaw Run Edition": ["Rickshaw Run"],
  Frenemies: ["Frenemies of Catan", "Catan Frenemies"], "Oil Springs": ["Catan Oil Springs"], "Merchants of Europe": [], "Ancient Egypt": ["Ancient Egypt Catan", "Egypt"], "Settlers of America": ["Trails to Rails", "Catan America", "America"], "Struggle for Rome": ["Rome"], "Settlers of the Stone Age": ["Stone Age"],
  "Struggle for Catan": [], "Rivals for Catan": ["The Rivals for Catan", "Rivals"], "Age of Darkness": ["Era of Darkness"], "Age of Enlightenment": ["Era of Enlightenment"], "Catan Card Game": ["Card Game"], "Catan Dice Game": ["Dice Game"], "Dice Game Plus": [], "Catan Event Cards": ["Event Cards"], "Logic Puzzle": ["Catan Logic Puzzle"],
  "Paper & Pencil": [], "The Great River": ["Great River"], Atlantis: ["Atlantis: Scenarios & Variants"], "Kids of Catan": ["The Kids of Catan"], "The Settlers of Canaan": ["Settlers of Canaan", "Canaan"], "The Settlers of Zarahemla": ["Settlers of Zarahemla", "Zarahemla"], Candamir: ["Candamir: The First Settlers", "The First Settlers"], Elasund: ["Elasund: The First City", "The First City"],
  "Settlers of Nuremberg": ["Nuremberg", "Die Siedler von Nürnberg"], "Water of Life": ["Das Wasser des Lebens"], "Historical Scenarios": ["Historical Scenarios I", "Historical Scenarios II", "Catan Historical Scenarios", "Alexander and Cheops", "Troy and the Great Wall"], "The Game Book": ["Das Buch zum Spielen", "The Play Book"], "Rockman.EXE Catan": ["Rockman Catan", "Mega Man Catan"], "Geographic Discipline Model": [],
  Germany: ["Catan Germany", "Catan Geographies Germany"], "New York": ["New York Edition", "Catan New York"], "New England": ["New England Edition"], Hispania: ["Hispania Edition"], Mallorca: ["Mallorca Edition"], "Penn-Jersey": ["Penn-Jersey Edition"], Thuringia: ["Thuringia Edition"], Austria: ["Austria Edition"], Bavaria: ["Bavaria Edition"], Delmarva: ["Delmarva Edition"],
  "North Rhine-Westphalia": ["North Rhine-Westphalia Edition"], "Indiana & Ohio": ["Indiana & Ohio Edition", "Indiana", "Ohio"], Hesse: ["Hesse Edition", "The Settlers of Hesse"], "Baden-Württemberg": [], Luxembourg: [], Vienna: ["Wien Catan", "Vienna Meets Catan"], "Saggsen Gaden": [], Korsika: ["Corsica"], "Madagascar Catan Junior": ["Madagascar"],
  "Catan Universe": ["Universe"], "Catan VR": ["VR"], "Console Edition": ["Catan Console Edition"], "Catan Classic": [], "Creators Edition": [], "Board Game Arena": [], "World Explorers": ["Catan World Explorers"], "Catan Stories": [], "Escape Room": ["Catan Escape Room"], PlayCatan: ["Catan Online World"], "The First Island": ["Die erste Insel"],
  "Barbarian Attack": [], "Fishermen of Catan": ["The Fishermen of Catan", "Fishermen"], "Rivers of Catan": ["The Rivers of Catan", "Rivers"], "The Caravans": ["Caravans"], "Catan for Two": ["2-player variant", "Catan for 2"], Harbormaster: ["Harbourmaster"], "The Friendly Robber": ["Friendly Robber"], "The Colonies": [], "The Diamonds": [], "The Great Canal": ["Great Canal"], "The Great Caravan": [], "The Specialists": [], "The Western Raiders": [], "The World Wonders": [],
  "Amazon Luna": ["Catan on Amazon Luna"], "Arcade Edition": ["Apple Arcade", "Catan Arcade Edition"],
};
const APPLIANCES = { Conveyor: ["Conveyor Belt", "Belt"], "Dish Washer": ["Dishwasher"], Hob: ["Stove"], Plates: ["Plate", "Plate Stack"], "Auto Plater": ["Autoplater"], "Rotating Grabber": ["Grabber - Rotating"], "Fancy Cloth Table": ["Table - Fancy Cloth", "Fancy Table"], "Simple Cloth Table": ["Table - Simple Cloth", "Cloth Table", "Simple Table"],
  "Stone Table": ["Table - Stone"], "Sharing Cauldron": ["Table - Sharing Cauldron"], "Heated Buffet": ["Buffet - Heated"], "Platter Buffet": ["Buffet - Platter"], "Robot Mop": ["Mop Robot"], "Robot Buffer": ["Buffer Robot"], Wellies: ["Rain Boots", "Wellington Boots"], Trainers: ["Shoes", "Running Shoes"], "Blueprint Cabinet": ["Cabinet"], "Clipboard Stand": ["Clipboard"],
  Bin: ["Garbage", "Trash", "Trash Can", "Garbage Can"], "Sharp Knife": ["Knife"], "Upgrade Kit": ["Upgradekit"], "Lasagne Tray": ["Lasagna Tray"], Woks: ["Wok"], "Specials Menu": ["Specials"], "Dining Table": ["Table"], "Research Desk": ["Desk"], "Coffee Machine": ["Coffee Maker"], Counter: ["Countertop"], "Kitchen Floor Protector": ["Floor Protector"], Dumbwaiter: ["Dumb Waiter"], "Ice Dispenser": ["Ice Machine"], "Candle Box": ["Candle", "Candles"], "Pot Stack": ["Pots", "Pot"], "Flower Pot": ["Flowers"] };
const SIDES = { "Tomato Soup": ["Soup"], Chips: ["Fries", "French Fries"], "Corn on the Cob": ["Corn"], "Mashed Potato": ["Mash", "Mashed Potatoes"], "Roast Potato": ["Roast Potatoes"], "Apple Pies": ["Apple Pie"], "Pumpkin Pies": ["Pumpkin Pie"], "Cherry Pies": ["Cherry Pie"], "Mandarin Starter": ["Mandarin", "Mandarin Orange", "Orange"], "Pumpkin Seed": ["Pumpkin Seeds"], "Christmas Crackers": ["Crackers", "Christmas Cracker"],
  "Broccoli Cheese Soup": ["Broccoli Soup"], "Cheese Board": ["Cheese", "Cheeseboard"], "Yorkshire Puddings": ["Yorkshire Pudding", "Yorkies"], "Brussels Sprouts": ["Brussel Sprouts", "Sprouts"], "Sticky Toffee Pudding": ["Toffee Pudding"], "Strawberry Trifle": ["Trifle"], "Poached Pear": ["Poached Pears", "Pear"], "Roast Parsnips": ["Parsnips", "Parsnip"], "Black Coffee": ["Coffee"], Cakes: ["Cake"], Doughnut: ["Donut", "Donuts"], Brownies: ["Brownie"], Sundaes: ["Sundae"], "Iced Coffee": ["Ice Coffee"] };
const ENEMIES = { "Gremlin Nob": ["Nob"], "Corrupt Heart": ["Heart", "The Heart"], "The Champ": ["Champion"], "Bronze Automaton": ["Automaton"], "Mad Gremlin": ["Gremlin", "Gremlins"], "Gremlin Wizard": ["Wizard Gremlin", "Wizard"], "Acid Slime": ["Slime", "Slimes", "Large Slime"], "Red Louse": ["Louse", "Louses", "Lice"], "Blue Slaver": ["Slaver", "Slavers"], Looter: ["Thief"],
  Sentry: ["Sentries"], "Shelled Parasite": ["Parasite", "Avocado"], "Awakened One": ["The Awakened One", "Awakened"], Byrd: ["Bird", "Birds"], "Spheric Guardian": ["Sphere"], "Book of Stabbing": ["Book", "Stabby Book"], "Donu": ["Donu and Deca", "Donut"], "Spire Shield": ["Shield"], "Spire Spear": ["Spear"], Mystic: ["Healer"], Taskmaster: ["Slave Driver"], Cultist: ["Cawcaw", "Ca Caw"], Lagavulin: ["Laga"], Pointy: ["Masked Bandits", "Bandits"] };
export { also, html, leder, list, merged, NICK, PERIODS, pdf, printed, rules, strip };

export default {
  ROOT_FACTIONS: async () => {
    const cards = await leder(), hire = cards.filter((c) => c.tags?.includes("Hirelings")).map((c) => c.name);
    const setup = key(cards.filter((c) => /ADSET|Advanced Setup/i.test(c.name)).map((c) => c.name).join(" ")).replaceAll("lizardscult", "lizardcult");
    const gone = Object.keys(FACTIONS).filter((f) => !setup.includes(key(f)));
    if (gone.length || hire.length < 30) throw new Error(`Root factions: ${gone} / ${hire.length} hirelings`);
    printed(Object.keys(BOTS), await wikitext("The Clockwork Expansion", ROOT), await wikitext("The Clockwork Expansion 2", ROOT));
    const names = [...Object.keys(FACTIONS), ...Object.keys(BOTS), ...hire];
    return list("Leder Card Library (cards.ledergames.com): every faction setup and hireling card + root.fandom.com: the two Clockwork Expansions' bots", names, also(names, { ...FACTIONS, ...BOTS, "Bandit Gangs": ["Bandit Gang"], "Corvid Spies": ["Spies"], "Forest Patrol": ["Patrol"], "Riverfolk Flotilla": ["Flotilla"], "Warm Sun Prophets": ["Prophets"], "Lizard Envoys": ["Envoys"], "Vault Keepers": ["Vault Keeper"], "The Exile": ["Exiles"] }), NICK);
  },
  ROOT_CARDS: async () => {
    const names = unique((await leder()).filter((c) => c.tags?.some((t) => /(Standard|Exiles & Partisans|Squires & Disciples) Deck/.test(t)) || c.tags?.includes("Frog") && !/Dominance|Ambush/.test(c.name)).map((c) => c.name.replace(/!$/, "")));
    const al = { Ambush: ["Bird Ambush", "Fox Ambush", "Mouse Ambush", "Rabbit Ambush", "Frog Ambush"], Dominance: ["Bird Dominance", "Fox Dominance", "Mouse Dominance", "Rabbit Dominance", "Frog Dominance", "Dominance Card"],
      "Favor of the Mice": ["Favour of the Mice", "Mouse Favor"], "Favor of the Foxes": ["Favour of the Foxes", "Fox Favor", "Favor of the Fox"], "Favor of the Rabbits": ["Favour of the Rabbits", "Bunny Favor", "Rabbit Favor", "Favor of the Bunnies"],
      "Better Burrow Bank": ["BBB", "Burrow Bank"], "Stand and Deliver": ["Stand & Deliver"], "Mouse-in-a-sack": ["Mouse in a Sack"], "Gently Used Knapsack": ["Knapsack"], "Root Tea": ["Tea"], "Travel Gear": ["Boots"], "Foxfolk Steel": ["Fox Steel"],
      "Eyrie Emigre": ["Emigre"], "League of Adventurous Mice": ["Adventurous Mice"], "Arms Trader": ["Arms Dealer"] };
    return list("Leder Card Library (cards.ledergames.com), the publisher's own: the base deck, Exiles & Partisans, Squires & Disciples and Homeland's frog cards", names, also(names, al), NICK);
  },
  ROOT_CHARACTERS: async () => {
    const cards = await leder(), has = (t) => cards.filter((c) => c.tags?.includes(t)).map((c) => c.name);
    const vagabonds = [...has("Vagabond"), ...has("Captain")].map((n) => n.replace(/^(Vagabond|Knave Captain) /, "")).filter((n) => /^[A-Z][a-z]+$/.test(n));
    const names = unique([...vagabonds, ...cards.filter((c) => c.product === "rootbasegame" && c.tags?.includes("Eyrie")).map((c) => c.name), ...has("Moles")]);
    printed(names, await pdf(LAW));
    if (names.length !== 25) throw new Error(`Root characters: ${names.length} (12 Vagabonds + 4 leaders + 9 ministers expected)`);
    return list("Leder Card Library (cards.ledergames.com): 12 Vagabonds, 4 Eyrie leaders, 9 Duchy ministers; checked against the Law of Root (Oct 2025), Appendix V", names, also(names, { "Duchess of Mud": ["Duchess"], "Baron of Dirt": ["Baron"], "Earl of Stone": ["Earl"], Jailor: ["Jailer"] }), NICK);
  },
  ROOT_PIECES: async () => {
    const names = Object.keys(PIECES);
    printed(names.filter((n) => n !== "Assembly" && n !== "Elder Treetop" && n !== "Black Market" && n !== "Legendary Forge" && n !== "Lost City" && n !== "Plot"), await pdf(LAW));
    printed(["Elder Treetop", "Black Market", "Legendary Forge", "Lost City", "Ferry", "Tower"], (await leder()).filter((c) => c.tags?.includes("Landmarks")).map((c) => c.name).join(" "));
    return list("The Law of Root (Leder Games, Oct 2025), Appendix C: every building, token and item in each box; landmarks from the Leder Card Library", names, also(names, PIECES), NICK);
  },

  CATAN_CARDS: async () => {
    const [b, ck, tb, sea] = [await rules("base25", "base20"), await rules("ck25", "ck20"), await rules("tb25", "tb20"), await rules("sea25")];
    const wiki = await wikitext("Victory Point card", CATWIKI);
    const RES = { Lumber: ["Wood", "Timber"], Brick: ["Clay", "Bricks"], Wool: ["Sheep"], Grain: ["Wheat", "Hay"], Ore: ["Stone", "Rock"] };
    const COM = { Paper: [], Cloth: [], Coin: ["Coins", "Gold"] };
    const DEV = { Knight: ["Soldier", "Knight Card"], "Road Building": ["Road Builder", "Road Building Card"], "Year of Plenty": ["YOP"], Monopoly: [] };
    const VP = { "Victory Point": ["VP", "Victory Point Card", "VP Card", "Palace"], Chapel: [], Library: [], Market: [], "Great Hall": [], University: [] };
    const SPECIAL = { "Longest Road": ["Longest Route", "Longest Trade Route"], "Largest Army": [], "Defender of Catan": ["Defender"], Harbormaster: ["Harbourmaster", "Harbor Master"] };
    // The 2025 edition renamed 13 of the progress cards: new name → old name, the same card.
    const PROG = { Alchemy: ["Alchemist"], Crane: [], Engineering: ["Engineer"], Invention: ["Inventor"], Irrigation: [], Medicine: [], Mining: [], Printing: ["Printer"], Smithing: ["Smith"],
      Taxation: ["Bishop"], Constitution: [], Treason: ["Deserter"], Diplomacy: ["Diplomat"], Intrigue: [], Sabotage: ["Saboteur"], Espionage: ["Spy"], Encouragement: ["Warlord"], Wedding: [],
      "Commercial Harbor": ["Commercial Harbour"], "Guild Dues": ["Master Merchant"], Merchant: [], "Merchant Fleet": [], "Resource Monopoly": [], "Trade Monopoly": [] };
    const TB = ["Knighthood", "Swift Knight", "Capture", "Swift Journey", "Black Knight", "Toolmaking", "Glassmaking", "Quarry"];
    const EVENT = { "Robber Attacks": ["Robber Attack"], Epidemic: [], Earthquake: [], "Good Neighbors": ["Good Neighbours", "Good Neighbor"], "Neighborly Assistance": ["Neighbourly Assistance", "Helpful Neighbor", "Helpful Neighbour"],
      Tournament: [], "Trade Advantage": [], "Calm Seas": ["Calm Sea"], "Robber Flees": [], Conflict: [], "Plentiful Year": [], "New Year": [], "Catan Prospers": ["A Beautiful Day"] };
    printed([...Object.keys(RES), "Knight", "Road Building", "Year of Plenty", "Monopoly", "Longest Road", "Largest Army", "Library", "University"], b);
    printed([...Object.keys(COM), ...Object.keys(PROG), ...Object.values(PROG).flat().filter((x) => !/Harbour|Miner/.test(x)), "Defender of Catan"], ck);
    printed([...TB, ...Object.keys(EVENT), "Harbormaster"], tb, await wikitext("Development card", CATWIKI));
    printed(["Chapel", "Library", "Market", "Great Hall", "University"], wiki);
    void sea;
    const all = { ...RES, ...COM, ...DEV, ...VP, ...SPECIAL, ...PROG, ...EVENT, ...Object.fromEntries(TB.map((n) => [n, []])) };
    const names = Object.keys(all);
    return list("Official CATAN rulebooks (catan.com): CATAN, Cities & Knights and Traders & Barbarians, 2020 and 2025 editions; victory point card names from catan.fandom.com", names, also(names, all), NICK);
  },
  CATAN_EDITIONS: async () => {
    const pages = await Promise.all([...PERIODS.map((p) => `ludography/${p}`), "digital-games", "catan-stand-alones-variants"].map((p) => html(`https://www.catan.com/explore-catan/${p}`)));
    const wiki = await Promise.all([wikitext("List of Catan products"), wikitext("Catan"), ...["Official scenarios", "Official variants", "Catan Geographies"].map(async (c) => (await category(c, CATWIKI)).map((p) => p.title).join(" "))]);
    const names = Object.keys(EDITIONS), text = [...pages.map(strip), ...wiki].join(" ").replaceAll("&nbsp;", " ").replace(/<[^>]+>/g, " ");
    // Combined titles ("Vienna Meets Catan & …", "Extension for 5-6 Players", "ZIP! Edition") are all covered by key().
    printed(names.filter((n) => n !== "5-6 Player Extension" && n !== "Arcade Edition"), text); // catan.com spells the last one "Arcade Editioin"
    return list("catan.com: the official ludography (every title by year), digital games and stand-alones + Wikipedia: List of Catan products + catan.fandom.com: Official scenarios, Official variants, Catan Geographies", names, { ...Object.fromEntries(names.filter((n) => !/catan/i.test(n)).map((n) => [`Catan ${n.replace(/^The /, "")}`, n])), ...also(names, EDITIONS) }, NICK);
  },
  CATAN_BUILDS: async () => {
    const t = await rules("base25", "ck25", "ck20", "tb25", "ep25", "sea25");
    const all = {
      Road: ["Roads"], Settlement: ["Settlements"], City: ["Cities"], "Development Card": ["Dev Card", "Development", "Devo"], Ship: ["Ships", "Boat"], "City Wall": ["Wall", "Walls", "City Walls"],
      Knight: ["Knights"], "Basic Knight": [], "Strong Knight": [], "Mighty Knight": [], Metropolis: [], "City Improvement": ["Improvement", "City Improvements"],
      Market: [], "Trading House": [], "Merchant Guild": ["Merchants Guild"], Bank: [], "Great Exchange": [], "Town Hall": [], Church: [], Courthouse: [], Fortress: [], Cathedral: [], Embassy: [], "High Assembly": ["High Council"],
      Abbey: [], School: [], Library: [], Aqueduct: [], Theater: ["Theatre"], University: [], Bridge: ["Bridges"], Wonder: ["Wonder of Catan", "World Wonder"], "Harbor Settlement": ["Harbour Settlement", "Harbor", "Harbour", "Port"], Settler: ["Settlers"], Crew: [], Wagon: ["Wagons"],
    };
    printed(Object.keys(all).filter((n) => n !== "Church"), t);
    // Church is on the 2020 rulebook's Illustration L (a picture, so not in its text).
    const names = Object.keys(all);
    return list("Official CATAN rulebooks (catan.com): CATAN, Seafarers, Cities & Knights (2020 and 2025), Traders & Barbarians, Explorers & Pirates", names, also(names, all), NICK);
  },

  // ── PlateUp! ───────────────────────────────────────────────────────────────
  PLATEUP_APPLIANCES: async () => {
    const page = await html(`${PLATE}/appliances`), tree = await html(`${PLATE}/appliances/UpgradeTree`);
    const names = [page.slice(0, page.indexOf("Appliance Debuffs")), page.slice(page.indexOf("Limited Time Event Appliances")), tree].flatMap((t) => [...t.matchAll(/<a[^>]*href="\/appliances\/(?!UpgradeTree)[^"#]+"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => strip(m[1]))).filter((n) => /^["A-Z]/.test(n) && n.length < 40);
    const out = unique(names.map((n) => n.replace(/^"Specials" Menu$/, "Specials Menu").replace(/^Table - (Simple|Fancy) Cloth$/, "$1 Cloth Table").replace(/^Table - (Stone)$/, "$1 Table").replace(/^Table - Sharing Cauldron$/, "Sharing Cauldron").replace(/^Grabber - Rotating$/, "Rotating Grabber").replace(/^Buffet - (\w+)$/, "$1 Buffet")));
    return list("Official PlateUp! Wiki (wiki.plateupgame.com): Appliances page + Upgrade Tree", [...out, "Shoddy Hob"], also(out, APPLIANCES), NICK);
  },
  PLATEUP_SIDES: async () => {
    const page = await html(`${PLATE}/Cards`), notes = strip(await html(`${PLATE}/releasenotes/1_6`));
    const from = page.indexOf('id="starters-sides-and-desserts"'), part = page.slice(from, page.indexOf('id="customer-cards"'));
    const rows = [...part.matchAll(/<tr[^>]*>\s*<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => strip(m[1]));
    const fresh = printed(["Parsnip Soup", "Brussels Sprouts", "Roast Parsnips", "Yorkshire Puddings", "Poached Pear", "Sticky Toffee Pudding", "Strawberry Trifle"], notes);
    const base = printed(["Black Coffee", "Iced Coffee", "Latte", "Tea", "Affogato", "Cakes", "Sponge Cake", "Cupcake", "Doughnut", "Brownies", "Cookies", "Sundaes"], strip(page), strip(await html(`${PLATE}/ingredients`)));
    if (rows.length < 20) throw new Error(`PlateUp sides: ${rows.length}`);
    return list("Official PlateUp! Wiki (wiki.plateupgame.com): Cards page (Starters, Sides, Desserts, dessert base recipes) + release notes 1.6 (December 2026)", [...rows, ...fresh, ...base], also([...rows, ...fresh, ...base], SIDES), NICK);
  },
  // ── Slay the Spire (the first game) ────────────────────────────────────────
  STS_ENEMIES: async () => {
    // Shared pages ("Gremlins", "Slimes") hold one infobox per enemy: the infobox names are the list.
    const names = [], pages = await category("Enemies (StS1)", STS);
    for (const p of pages) for (const m of (await wikitext(p.title, STS)).matchAll(/\{\{Enemy Infobox[\s\S]*?\|\s*Name\s*=\s*([^\n|]+)/g)) names.push(noParen(m[1].trim()));
    const second = (await Promise.all(["Monster", "Elite", "Boss Monster"].map((c) => category(c, STS2)))).flat().map((p) => p.name).filter((n) => !/^(Monsters|Elites|Bosses|Gremlins|Slimes|Louses|Louse|Slavers|Shapes|Thieves|Centurion & Mystic|Donu (and|&) Deca|Spire Shield (and|&) Spire Spear|Act \d|Minions?)$/.test(n));
    const out = unique([...names, ...second]);
    return { ...list("slaythespire.wiki.gg: every enemy infobox on the pages of Category:Enemies (StS1) + slay-the-spire.fandom.com: Monster, Elite, Boss Monster", out, also(out, ENEMIES), NICK) };
  },
  // "Fire" is a Fire Potion: the word potion is optional.
  STS_POTIONS: optional(/ Potion$/, merged(STS, ["Potions (StS1)"], { drop: /^Potions( List)?$/, map: { "Fairy in a Bottle": ["Fairy", "Fairy Potion"], "Ghost in a Jar": ["Ghost"], "Snecko Oil": ["Snecko"], "Gambler's Brew": ["Gamblers"], "Entropic Brew": ["Entropic"], "Bottled Miracle": ["Miracle"], "Smoke Bomb": ["Smoke"], "Regen Potion": ["Regeneration Potion"], "Potion of Capacity": ["Capacity Potion"], "Blood Potion": ["Blood"] } })),
  STS_EVENTS: merged(STS, ["Events"], { second: [STS2, "Event"], drop: /^Events( List)?$/, map: { "The Ssssserpent": ["The Serpent", "Serpent", "Snake"], "Hypnotizing Colored Mushrooms": ["Mushrooms", "Mushroom", "Hypnotizing Mushrooms"], "Council of Ghosts": ["Ghosts", "The Ghosts"], Vampires: ["Vampire", "The Vampires"], "Wheel of Change": ["The Wheel", "Wheel"], "World of Goop": ["Goop", "Goop Puddle"], "The Cleric": ["Cleric"], "The Colosseum": ["Colosseum"], "The Joust": ["Joust"], "The Nest": ["Nest"], "Designer In-Spire": ["Designer", "The Designer"], "Match and Keep": ["Matching Game", "Memory Game"], "Tomb of Lord Red Mask": ["Red Mask"], "The Divine Fountain": ["Fountain"], "The Woman in Blue": ["Woman in Blue"], "A Note For Yourself": ["Note to Yourself", "Note to Self"], "The Moai Head": ["Moai"], "Hypnotizing Colored Mushrooms": ["Mushrooms"], Neow: ["The Whale"], "Mysterious Sphere": ["Sphere"], "Bonfire Spirits": ["Bonfire Elementals"] } }),
  // ── Risk of Rain 2 ─────────────────────────────────────────────────────────
  ROR2_MONSTERS: merged(ROR, ["Monsters", "Bosses"], { second: [ROR2, "Monsters", "Bosses"], drop: /^(Monsters|Enemy|Enemies|Bazaar.*|SPEX|Computational Exchange|Artifact.*|Empathy Cores|Queen's Gland|Newly Hatched Zoea|Defense Nucleus|Halcyon Seed|Fanatic Summons.*|Solus Mine|Beetle Guard \(Ally\)|Alpha Construct \(Ally\)|Lunar Chimera)$/, add: ["Lunar Exploder", "Lunar Golem", "Lunar Wisp"],
    map: { "Lunar Exploder": ["Lunar Chimera"], "Lesser Wisp": ["Wisp"], "Mini Mushrum": ["Mushrum", "Mushroom"], "Alloy Vulture": ["Vulture"], "Stone Golem": ["Golem"], "Stone Titan": ["Titan"], "Blind Pest": ["Pest"], "Blind Vermin": ["Vermin", "Rat"], "Brass Contraption": ["Bell", "Brass Bell"], "Hermit Crab": ["Crab"], "Bighorn Bison": ["Bison"], "Clay Dunestrider": ["Dunestrider"], "Wandering Vagrant": ["Vagrant"], "Void Reaver": ["Reaver"], "Solus Probe": ["Probe"], "Clay Templar": ["Templar"], "Overloading Worm": ["Electric Worm"] } }),
  ROR2_STAGES: merged(ROR, ["Environments"], { second: [ROR2, "Environments"], drop: /^(Environments?|Levels|Maps?|Stages?|Biomes?|Locations|.*\(Simulacrum\)+)$/,
    map: { "Abandoned Aqueduct": ["Aqueduct"], "Rallypoint Delta": ["Rallypoint"], "Bazaar Between Time": ["Newt Shop"], "Void Locus": ["Locus"], "The Simulacrum": ["Simulacrum"], "Distant Roost": ["Roost"], "Titanic Plains": ["Plains"], "A Moment, Fractured": ["Moment Fractured"], "A Moment, Whole": ["Moment Whole"], "Commencement": ["The Moon"] } }),
  // ── Helldivers 2 ───────────────────────────────────────────────────────────
  HD2_PLANETS: async () => {
    const json = Object.values(await get(`${HDJSON}/planets/planets.json`)).map((p) => p.name), fan = (await category("Planets", HD2)).map((p) => p.name);
    const wiki = (await category("Planets", HD)).map((p) => p.name), aka = await redirectsOf((await category("Planets", HD)).map((p) => p.title), HD);
    const title = (n) => n.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (c) => c.toUpperCase());
    const bad = /^(Environmental Conditions|Planets and Sectors.*|Second Galactic War Mechanics|Planets|Undisclosed Location|.* - Void|.*unused.*)$/i;
    const names = unique([...wiki, ...fan, ...json.map(title)].filter((n) => !bad.test(n)));
    const al = Object.fromEntries(aka.filter(([a]) => !/\/|planet|sector|weather|galactic|condition/i.test(a)).map(([a, n]) => [noParen(a), noParen(n)]));
    // "Fori" → Fori Prime, "Klen Dahth" → Klen Dahth II: the name without its suffix, where only one planet has it.
    const bare = names.map((n) => [n.replace(/[\s-]+(Prime|Secundus|Bay|Port|[IVX]+c?|\d+)$/, ""), n]).filter(([a, n]) => a !== n && a.length > 3 && names.filter((x) => key(x).startsWith(key(a))).length === 1);
    Object.assign(al, Object.fromEntries(bare), also(names, { "Malevelon Creek": ["The Creek", "Creek", "Mal Creek", "Malevelon"], Cyberstan: ["Cyborg Homeworld"] }));
    return list("helldivers.wiki.gg: Category:Planets + helldivers.fandom.com: Category:Planets + the game's planet table (github.com/helldivers-2/json)", names, al, NICK);
  },
  HD2_WEAPONS: async () => {
    const GENERIC = /^(SMG|Shotgun|Assault Rifle|Pistol)$/, aliases = {}, names = [], codes = new Map();
    const pages = (await Promise.all(["Primary Weapons", "Secondary Weapons", "Throwables", "Support Weapons"].map((c) => category(c, HD)))).flat().map((p) => p.title).filter((t) => / /.test(t));
    const json = (await Promise.all(["primary", "secondary", "grenades"].map((f) => get(`${HDJSON}/items/weapons/${f}.json`)))).flatMap((o) => Object.values(o).map((w) => w.name));
    for (const t of [...pages, ...json.filter((n) => !/^G-123/.test(n))]) {
      const m = t.match(/^(\S+) (.+)$/), coded = /^[\w/.-]*\d[\w/.-]*$/.test(m[1]) || /^(B\/MD|M6C\/SOCOM)$/.test(m[1]), short = coded && !GENERIC.test(m[2]) ? m[2] : t;
      names.push(short);
      if (short !== t) aliases[t] = short;
      if (coded) codes.set(m[1], codes.has(m[1]) && codes.get(m[1]) !== short ? null : short);
    }
    for (const [c, n] of codes) if (n && !/^\d/.test(c)) aliases[c] = n;
    for (const n of unique((await category("Throwables", HD)).map((p) => p.title.replace(/^\S+ /, "")))) if (!/Grenade|Mine|Knife|Dynamite|Caltrops/.test(n)) aliases[`${n} Grenade`] = n;
    for (const [a, to] of await redirectsOf(pages, HD)) { const n = to.replace(/^\S+ /, ""), s = names.includes(n) ? n : to; if (!/\/|^[^\w]/.test(a)) aliases[noParen(a)] ??= s; }
    const out = unique(names);
    Object.assign(aliases, { SMG: "StA-11 SMG", "Assault Rifle": "StA-52 Assault Rifle", Shotgun: "M90A Shotgun", Airburst: "Airburst Rocket Launcher" });
    return list("helldivers.wiki.gg: Primary Weapons + Secondary Weapons + Throwables + Support Weapons (model codes are aliases) + the game's weapon tables (github.com/helldivers-2/json)", out, aliases, NICK);
  },
  HD2_ENEMIES: merged(HD, ["Enemies"], { second: [HD2, "Enemies (Helldivers 2)"],
    drop: /^(Automatons?|Bots?|Enemy|Enemies.*|Enem(y|ies) Classes|Class|Factions|Hostiles?|Illuminates?|The Illuminate|Terminids?|Terminid Horde|Bugs?|Squids?|Federation.*|The Federation.*|Super Earth.*|.*Strain|.*Corps|.*Brigade|.*Squadron|Cyborg Legion|Cyborgs|The Great Host|Mindless Masses|Vote Snatchers|Appropriators|Invasion Fleet|Heavy SEAF Presence|SEAF.*|Helldiver.*|Civilian|Commando:.*|Destroy .*|Terminate .*|Ground All-Terrain.*|GATER|Automaton Mining Excavator|Automaton Legion|All .*|IC|JB|Rupture|Noxious|Spore burst|Botnet|Illuminate Appropriators|Strider|Hulk \(disambiguation\)|Behemoth|Bile (Spewer|Spitter|Warrior)|Spore Charger|Command Bunker Turret)$/i,
    map: { "Charger Behemoth": ["Behemoth"], "Caustic Spewer": ["Bile Spewer", "Spewer"], "Caustic Spitter": ["Bile Spitter", "Spitter"], "Caustic Warrior": ["Bile Warrior"], "Caustic Charger": ["Spore Charger"], "Bunker Turret": ["Command Bunker Turret", "Cannon Turret", "Turret"], "Scout Strider": ["Chicken Walker", "AT-ST"], Tank: ["Bot Tank"], Dropship: ["Drop ship"], Voteless: ["Zombie", "Zombies"], Harvester: ["Tripod"], Berserker: ["Chainsaw Guy"] } }),
  // ── Civilization V ─────────────────────────────────────────────────────────
  CIV5_UNITS: async () => {
    // Wonder- and scenario-only sub-pages ("Frigate (Civ5)/American Civil War") are the same names again.
    const r = await cats(CIV, ["Units (Civ5)", "Units (Gods & Kings) (Civ5)", "Units (Brave New World) (Civ5)", "Unique units (Civ5)", "Great People (Civ5)", "Civilian units (Civ5)", "Air units (Civ5)", "Archery units (Civ5)", "Armored units (Civ5)", "Gunpowder units (Civ5)", "Melee units (Civ5)", "Mounted units (Civ5)", "Naval Melee units (Civ5)", "Naval Ranged units (Civ5)", "Siege units (Civ5)", "American Civil War (Civ5)/Units", "Empires of the Smoky Skies (Civ5)/Units", "Fall of Rome (Civ5)/Units", "Scramble for Africa (Civ5)/Units"],
      { drop: /^(List of|Unique unit|Units?$|Great (People|Person)$|.* unit$|.*units$|Civilian|Treasure$)|\//i, fix: (n) => noParen(n).replace(/^SS /, "SS ") })();
    const names = r.tiers["deep-cut"];
    return { ...r, aliases: { ...r.aliases, ...also(names, { "Atomic Bomb": ["Nuke", "A-Bomb"], "Anti-Aircraft Gun": ["AA Gun"], "Chu-Ko-Nu": ["Chu Ko Nu"], "XCOM Squad": ["XCOM"], B17: ["B-17", "Flying Fortress"], "Jaguar": ["Jaguar Knight"], "Keshik": ["Keshiks"], "Mechanized Infantry": ["Mech Infantry"], "SS Engine": ["Spaceship Engine"], "Naresuan's Elephant": ["Siamese Elephant"], "Longswordsman": ["Longsword"], "Mohawk Warrior": ["Mohawk"], "Maori Warrior": ["Maori"], "Musketman": ["Musket"] }) }, ...NICK };
  },
  CIV5_CITY_STATES: async () => {
    const r = await cats(CIV, ["City-states (Civ5)", "Wonders of the Ancient World (Civ5)/City-states", "Into the Renaissance (Civ5)/City-states", "Rise of the Mongols (Civ5)/City-states"], { drop: /^City-states?$|\//, fix: noParen })();
    return { ...r, aliases: { ...r.aliases, ...also(r.tiers["deep-cut"], { "Quebec City": ["Quebec"], "Vatican City": ["Vatican", "The Vatican"], "Rio de Janeiro": ["Rio"], "Panama City": ["Panama"], "M'banza-Kongo": ["Kongo"], "Cape Town": ["Capetown"], Prague: ["Praha"] }) }, ...NICK };
  },
  CIV5_NATURAL_WONDERS: async () => {
    const r = await cats(CIV, ["Natural wonders (Civ5)", "Conquest of the New World (Civ5)/Natural wonders", "Wonders of the Ancient World (Civ5)/Natural wonders"], { drop: /^(List of.*|Natural wonders?)$|\// })();
    return { ...r, aliases: { ...r.aliases, ...also(r.tiers["deep-cut"], { "Cerro de Potosi": ["Potosi"], "Mt. Everest": ["Everest"], "Mt. Sinai": ["Sinai"], "Mt. Kailash": ["Kailash"], "Sri Pada": ["Adam's Peak"], Uluru: ["Ayers Rock"], "Lake Victoria": ["Victoria"], "Lake Titicaca": ["Titicaca"], "Rock of Gibraltar": ["Gibraltar"], "King Solomon's Mines": ["Solomon's Mines"], "The Barringer Crater": ["Meteor Crater", "Crater"], "Mount Olympus": ["Olympus", "Mt Olympus"], "Mount Ararat": ["Ararat", "Mt Ararat"], "The Great Barrier Reef": ["Barrier Reef"] }) }, ...NICK };
  },
  // ── Humankind ──────────────────────────────────────────────────────────────
  HUMANKIND_WONDERS: merged(HK, ["Cultural Wonders", "Natural Wonders"], { drop: /^(Natural|Cultural) Wonders?$/,
    map: { "Pyramid of Giza": ["Pyramids", "Great Pyramid", "Great Pyramid of Giza", "Pyramids of Giza", "Giza"], "Saint Basil's Cathedral": ["St Basils", "Saint Basils"], "Santa Maria del Fiore": ["Florence Cathedral", "Duomo"], "Hanging Gardens of Babylon": ["Hanging Gardens"], "Lighthouse of Alexandria": ["Great Lighthouse", "Lighthouse"], "Great Mosque of Djenné": ["Djenne", "Great Mosque", "Mosque of Djenne"], "Colossus of Rhodes": ["Colossus"], "Palace of Versailles": ["Versailles"], "Notre Dame": ["Notre-Dame de Paris"], "Citadel of Alamut": ["Alamut"], "Topkapi Palace": ["Topkapi"], "The Pentagon": ["Pentagon"], "Mausoleum at Halicarnassus": ["Mausoleum of Halicarnassus", "Mausoleum"], "Mount Everest": ["Everest", "Mt Everest"], "Mount Kilimanjaro": ["Kilimanjaro", "Mt Kilimanjaro"], "Mount Vesuvius": ["Vesuvius", "Mt Vesuvius"], "Mount Roraima": ["Roraima"], "Salto Ángel": ["Angel Falls"], "Uluṟu": ["Ayers Rock"], Vinicunca: ["Rainbow Mountain"], Yellowstone: ["Yellowstone Park"], "Whakaari Volcano": ["White Island", "Whakaari"], "Brussels Town Hall": ["Brussels"], "Maracanã Stadium": ["Maracana"], "Bungle Bungle Range": ["Bungle Bungles"], "Great Barrier Reef": ["Barrier Reef"], "Perito Moreno Glacier": ["Perito Moreno"], "Salar de Uyuni": ["Uyuni Salt Flats", "Uyuni"], "Atacama Desert": ["Atacama"], "Great Blue Hole": ["Blue Hole"], "Statue of Zeus": ["Statue of Zeus at Olympia"], "Hạ Long Bay": ["Halong Bay"], "Christ the Redeemer": ["Rio Jesus"], "Church of Our Lady Mary of Zion": ["Church of Our Lady"] } }),
};
