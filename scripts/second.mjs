#!/usr/bin/env node
// Second-source pass (James, 2026-12-17: "there is no worse feeling in the world than having an actual rare, niche answer and then
// you don't accept it"). Each list is compared with a whole wiki category it wasn't built from; every real name it was missing goes in
// scripts/sources/second.json, and build-data.mjs adds those on every rebuild.
//   node scripts/second.mjs            fetch all and rewrite second.json + the lists
//   node scripts/second.mjs LIST ...   just these
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { addSecond, category, get, isCommonWord, key, noParen, wikiRedirects } from "./lib.mjs";

const W = "https://en.wikipedia.org/w", f = (h) => `https://${h}.fandom.com`;
const BP = "https://bulbapedia.bulbagarden.net/w", MC = "https://minecraft.wiki", FR = f("forgottenrealms"), SC = f("starcraft"), LOL = f("leagueoflegends"), LW = "https://wiki.leagueoflegends.com/en-us";
/** Never an answer: wiki housekeeping pages, "X's mother". */
const JUNK = /^(List|Category|Template|User|Unnamed|Unknown|Minor|Gallery|Cast|Transcript)\b|'s? (mother|father|sister|brother|wife|husband|son|daughter|cousin|friend|parents|grandfather|grandmother)$|^(Outline|History|Comparison|Glossary|Timeline|Usage share) (of|in) |\/|^[\w ]+:(?! )|\b(family|employees|characters|crew|clients)$/i;
const TYPES = "Fire Water Grass Electric Psychic Ghost Dragon Bug Fairy Steel Ice Rock Ground Fighting Poison Dark Normal Flying".split(" ");
const TEAMS = { AVALANCHE: ["Colorado Avalanche", "Quebec Nordiques"], BLACKHAWKS: ["Chicago Blackhawks"], BLUES: ["St. Louis Blues"], BRUINS: ["Boston Bruins"], CANADIENS: ["Montreal Canadiens"], CANUCKS: ["Vancouver Canucks"], CAPITALS: ["Washington Capitals"],
  DEVILS: ["New Jersey Devils", "Colorado Rockies (NHL)", "Kansas City Scouts"], DUCKS: ["Anaheim Ducks", "Mighty Ducks of Anaheim"], FLAMES: ["Calgary Flames", "Atlanta Flames"], FLYERS: ["Philadelphia Flyers"], GOLDEN_KNIGHTS: ["Vegas Golden Knights"], HURRICANES: ["Carolina Hurricanes", "Hartford Whalers"],
  ISLANDERS: ["New York Islanders"], JETS: ["Winnipeg Jets", "Atlanta Thrashers"], KINGS: ["Los Angeles Kings"], KRAKEN: ["Seattle Kraken"], LEAFS: ["Toronto Maple Leafs"], LIGHTNING: ["Tampa Bay Lightning"], OILERS: ["Edmonton Oilers"], PANTHERS: ["Florida Panthers"], PENGUINS: ["Pittsburgh Penguins"],
  PREDATORS: ["Nashville Predators"], RANGERS: ["New York Rangers"], RED_WINGS: ["Detroit Red Wings"], SABRES: ["Buffalo Sabres"], SENATORS: ["Ottawa Senators"], SHARKS: ["San Jose Sharks"], STARS: ["Dallas Stars", "Minnesota North Stars"], WILD: ["Minnesota Wild"], BLUE_JAYS: ["Toronto Blue Jays"], RAPTORS: ["Toronto Raptors"] };
/** Google's machine learning glossary: every headword, "(AUC)"-style initials on their own too. Everyday words ("host", "label") are left out. */
async function googleGlossary() {
  const t = await get("https://developers.google.com/machine-learning/glossary?hl=en", { text: true });
  const heads = [...t.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => m[1].replace(/<[^>]+>/g, "").replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim());
  const names = heads.flatMap((h) => { const m = h.match(/^(.+?) \(([A-Z][\w-]{1,7})\)$/); return m ? [m[1], m[2]] : [h.replace(/ \(.*\)$/, "")]; });
  if (names.length < 500) throw new Error(`Google glossary: ${names.length}`);
  return names.filter((n) => n.length > 1 && !isCommonWord(n));
}
googleGlossary.from = "developers.google.com/machine-learning/glossary";
/** Board Game Arena's whole catalogue, by its own tags: no card, dice, trick-taking or roll & write games (no board), no prototypes, no everyday words. */
async function boardGameArena() {
  const h = await get("https://en.boardgamearena.com/gamelist", { text: true });
  const l = JSON.parse(h.match(/"game_list":(\[.*?\]),"game_tags"/s)[1]);
  const names = l.filter((g) => g.tags.length && !g.tags.some(([t]) => [22, 200, 201, 220, 223].includes(t))).map((g) => g.display_name_en).filter((n) => !isCommonWord(n)); // "Mango" and "Winter" are real, but anybody could guess them
  if (names.length < 300) throw new Error(`Board Game Arena: ${names.length}`);
  return names;
}
boardGameArena.from = "en.boardgamearena.com/gamelist";
/** LIST: [[host, categories], ..., drop?] ; a plain array of strings is names read off a page (say where in the comment). */
export // Bar books Wikipedia has no pages for (Rum Punch, Bahama Mama, Screaming Orgasm): TheCocktailDB (alcoholic drinks only) and Mr. Boston's guide.
const barBooks = Object.assign(async () => {
  const csv = async (file) => (await get(`https://raw.githubusercontent.com/rfordatascience/tidytuesday/master/data/2020/2020-05-26/${file}`, { text: true })).split("\n").slice(1)
    .map((l) => [...l.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1] ?? m[2]).replace(/""/g, '"')));
  const db = (await csv("cocktails.csv")).filter((r) => /^(alcoholic|optional alcohol)$/i.test(r[4]) && !/Homemade Liqueur|Cocoa|Soft Drink/.test(r[5])).map((r) => r[1]);
  // "Gin Cocktail" and "Duke Cocktail" keep the last word (gin alone is no cocktail); plain drinks and the guides' typos go.
  const plain = /^(lemonade|pink lemonade|chocolate milk|champagne|applejack|tequila( straight)?|absinthe|calvados|dubonnet|plain vermouth|virgin|gaugin|cherry (rum|wine)|clamato|cappuccino|cream soda|limeade|port wine|sloe gin|(rye|irish|scotch) whisk(e?y)|.* on the rocks|.*(highballl|coooler|cocktai|sunries|blosson)|hawaiin|seaboabd|cuba libra|tennesee mud|(gluehwein|glogg))$/i;
  const james = new Set(JSON.parse(readFileSync(new URL("../src/data/james.json", import.meta.url), "utf8")).words.map(key));
  const live = [];
  for (const c of "abcdefghijklmnopqrstuvwxyz123456789") for (const d of (await get(`https://www.thecocktaildb.com/api/json/v1/1/search.php?f=${c}`)).drinks ?? [])
    if (/^(alcoholic|optional alcohol)$/i.test(d.strAlcoholic) && !/Homemade Liqueur|Cocoa|Soft Drink/.test(d.strCategory)) live.push(d.strDrink);
  return [...new Set([...db, ...live, ...(await csv("boston_cocktails.csv")).map((r) => r[0])])].filter((n) => n && !/[_*,]/.test(n))
    .map((n) => n.replace(/ \(.*\)$| - .*$/, "").replace(/ (#|No\. ?)?\d$/, "").trim())
    .map((n) => { const s = n.replace(/ Cocktail$/i, ""); return isCommonWord(s) || plain.test(s) ? n : s; })
    .filter((n) => !plain.test(n) && !james.has(key(n)));
}, { from: "TheCocktailDB (alcoholic drinks) and Mr. Boston Bartender's Guide, TidyTuesday 2020-05-26 + thecocktaildb.com's API" });

const SECOND = {
  OFFICE_CHARACTERS: [[f("theoffice"), ["Characters"]], /^(Chris Finch|Dawn Tinsley|Gareth Keenan|Keith Bishop|Garbage|Background .*|Dunder Mifflin .*)$/],
  FRIENDS_CHARACTERS: [[f("friends"), ["Characters", "Friends Characters"]]],
  SIMPSONS_CHARACTERS: [[f("simpsons"), ["Characters", "Recurring characters", "Tapped Out characters", "One-time characters"]], /in The Simpsons$|Griffin$/],
  SPONGEBOB_CHARACTERS: [[f("spongebob"), ["Characters"]], /incidentals?$/i],
  SOUTH_PARK_CHARACTERS: [[f("southpark"), ["Characters"]]],
  FAMILY_GUY_CHARACTERS: [[f("familyguy"), ["Major Characters", "Bit Characters", "Griffin Family", "Pewterschmidt Family", "Quagmire Family", "Quahog 5 News", "Spooner Street Neighbors", "Enemy characters", "Animals", "Fictional Characters"]]], // Category:Characters is subcategories only (celebrities left out)
  GOT_CHARACTERS: [[f("gameofthrones"), ["Individuals appearing in Game of Thrones", "Individuals mentioned in Game of Thrones"]]],
  BREAKING_BAD_CHARACTERS: [[f("breakingbad"), ["Breaking Bad Characters"]]],
  STRANGER_THINGS_CHARACTERS: [[f("strangerthings"), ["Characters"]]],
  AVATAR_CHARACTERS: [[f("avatar"), ["Avatar: The Last Airbender characters"]], /^(Dealer|Warden|Fat)$/],
  ARCANE_CHARACTERS: [[f("arcane"), ["Characters"]], /^(Shimmer|Species|Crystal|Piltover Police Department)$/],
  ...Object.fromEntries(TYPES.map((t) => [`POKEMON_${t.toUpperCase()}`, [[BP, [`${t}-type Pokémon`]], [f("pokemon"), [`${t}-type Pokémon`]], /^(Umbreon and Espeon|Team Charm|Howard's Ditto|Shadow|Primal|Ms\.|Ukulele)/]])),
  ...Object.fromEntries("Red Blue Yellow Green Pink Purple Brown White Black Gray".split(" ").map((c) => [`POKEMON_LOOK_COLOR_${c.toUpperCase()}`, [[BP, [`${c}-colored Pokémon`]]]])),
  POKEMON: [[BP, ["Pokémon"]], /^Pokémon$/],
  POKEMON_STARTERS: [[BP, ["First partner Pokémon"]], /partner Pokémon$/i],
  POKEMON_MOVES: [[BP, ["Moves"]], [f("pokemon"), ["Moves"]], / (move|Move|Smash)$|^Move/],
  ...Object.fromEntries(TYPES.map((t) => [`POKEMON_${t.toUpperCase()}_MOVES`, [[BP, [`${t}-type moves`]], / (move|Impact)$/]])),
  POKEMON_ABILITIES: [["", ["Cacophony"]]],
  POKE_BALLS: [[BP, ["Poké Balls"]], [f("pokemon"), ["Poké Balls"]], /^(History|Item ball|Poké Ball$)/],
  POKEMON_REGIONS: [[BP, ["Regions"]], /^(Region|Pokémon world|Frontier|Southern Islands Collection|Ranger Union|Hyperspace Lumiose)$/],
  POKEMON_GYM_LEADERS: [[BP, ["Gym Leaders"]], /^(Gym Leader|Sensational Sisters)$/],
  POKEMON_CHAMPIONS: [[BP, ["Champions"]], /^(Pokémon )?Champions?$/],
  POKEMON_ELITE_FOUR: [[BP, ["Elite Four Trainers"]], /^(The )?Elite Four$/],
  // Berries and drinks heal too. Vitamins, feathers, candies and ability items don't.
  POKEMON_HEALING_ITEMS: [[f("pokemon"), ["Medical Items"]], /^(HP Up|Iron|Protein|Carbos|Calcium|Zinc|Berry|Medicine)$|Candy|PP (Up|Max)|Ability/],
  POKEMON_TYPES: [["", ["Bird", "Shadow", "???"]]],
  LEAGUE_SUMMONER_SPELLS: [[LW, ["Removed summoner spells", "Summoner spells"]], /^Summoner spells?$/],
  LEAGUE_GAME_MODES: [[LOL, ["League of Legends game modes", "Temporary game modes"]], [LW, ["League of Legends game modes"]], /^(Featured|Rotating) game mode$/i],
  LEAGUE_LIFESTEAL: [[LW, ["Life steal items"]], [LOL, ["Life steal items"]]],
  LEAGUE_CRIT: [[LW, ["Critical strike items"]], [LOL, ["Critical strike items"]]],
  HS_CLASSES: [["https://hearthstone.wiki.gg", ["Classes"]], /^Class$/],
  OVERWATCH_MAPS: [[f("overwatch"), ["Maps"]], /^Maps$/],
  OVERWATCH_GAME_MODES: [[f("overwatch"), ["Game Modes"]], /^(Game Modes|Event Missions)$/],
  VALORANT_GUNS: [[f("valorant"), ["Weapons"]], /^Weapon/],
  APEX_GUNS: [[f("apexlegends"), ["Weapons in Apex Legends"]], /^(Weapon|Fully Kitted Weapon|Supply Drop Weapon|Grenade)$/],
  SIEGE_OPERATORS: [[f("rainbowsix"), ["Attacker", "Defender"]], /^(Assaulter|Breacher|Pointman|Protector|Trapper)$/],
  SC2_PROTOSS: [[SC, ["Protoss robot classes", "Protoss starship classes", "StarCraft Tabletop Miniatures Game Protoss units"]]],
  SC2_TERRAN: [[SC, ["StarCraft II Terran NPC units", "Terran infantry classes", "Terran starship classes", "Terran robot and AI classes"]], /^(Bus|Train|Civilian)$/],
  SC2_ZERG: [[SC, ["StarCraft II Zerg campaign units", "StarCraft II Zerg NPC units", "StarCraft Tabletop Miniatures Game Zerg units", "Swarm zerg breeds"]], /( cocoon| egg| nest| colony| den| pit| mound| tumor| chamber|launcher|spire)$|^(Hatchery|Hive|Lair|Probe|Spawning pool|Extractor|Constriction|Dark swarm|Bile swarm|Cocoon|Chrysalis)$/i],
  SC_PROTOSS_BUILDINGS: [["", ["Khaydarin Monolith", "Monolith", "Phase Cannon"]]],
  SC_ZERG_BUILDINGS: [["", ["Bile Launcher"]]],
  SC_TERRAN_BUILDINGS: [["", ["Drakken Laser", "Hive Mind Emulator", "Merc Compound", "Mercenary Compound", "Perdition Turret", "Psi Disrupter", "Tech Reactor", "Devastation Turret", "Radar Tower", "Starbase"]]],
  DND_PLANES: [[FR, ["Great Wheel planes", "World Tree planes", "World Axis planes", "Outer Planes"]], /^(Inner|Lower|Upper|Transitive|Neutral|Fiendish|Celestial|Hidden) (Planes|Realm)$|^Planar prison$|^Tomb Tapper Tomb$/i],
  ZELDA_GAMES: [["https://zeldawiki.wiki/w", ["2D Games", "3D Games", "Spin-Offs"]], /^(Mario Kart|Nintendo Land|SoulCalibur|NES Remix|Scribblenauts|Ultimate NES|Vermin|Zelda$)/],
  // April Fools' updates are real Minecraft too.
  MINECRAFT_FOOD: [[MC, ["Food"]], /^(Food|3D|Hot potato)$/],
  NORSE_GODS: [[W, ["Norse gods", "Norse goddesses", "Æsir", "Vanir"]]],
  GREEK_GODS: [[W, ["Greek gods", "Greek goddesses"]]],
  CONSOLES: [[W, ["Home video game consoles", "Handheld game consoles", "Dedicated consoles", "Microconsoles"]], /^(Home|Handheld) (video )?game console|best-selling/],
  WEB_BROWSERS: [[W, ["Web browsers"]], /^(Web browser|Comparison|Intelligence Quotient|Metabrowsing|Usage share|About URI|Activate|Address bar|AI browser|Associative|Bookmark|Browser |Byte serving|Cobrowsing|Internet filter|Cross-browser|History of)|brows(ing|er (engine|extension|wars))$/i],
  SOCIAL_APPS: [[W, ["Social networking services", "Instant messaging clients", "Defunct social networking services", "Mobile social software", "Online dating applications", "Image-sharing websites", "Microblogging services"]],
    // The big sites Wikipedia files elsewhere (Category:Video hosting, Live streaming services, Imageboards, Blog hosting services, Online chat).
    ["", ["Vimeo", "Rumble", "Kick", "Periscope", "4chan", "8chan", "Substack", "Bilibili", "Douyin", "OnlyFans", "Patreon", "Omegle", "Chatroulette", "Digg", "StumbleUpon", "TeamSpeak", "Ventrilo", "Zoom", "Musical.ly", "Wattpad", "Formspring", "Sarahah", "Meerkat", "Weverse"]],
    /Protocol$|^(Privacy concerns|Activity stream|Social networking|Comparison|Issues|Online health|Mobile social|Web 2\.0|Lifecasting|Semantically|XHTML|WebID)|^(OnPage Corporation|Message Exchange Bus|Windows Camera|Windows Photo Gallery|Wikitravel|Wikimedia Commons|WikiFeet|Rentboy\.com|Mobile social network|Dating app|Online dating.*|Image hosting service|Image sharing|Medical image sharing|Jeremy Renner Official|Amina . .*|Camp Mobile|Grindr Unwrapped|SkaDate.*|Google Photos|JAlbum|JJJJound|.*photography.*)$|hentai|booru|E621|FabSwingers|FetLife|Squirt|Fur Affinity|Comparison/i],
  PASTA_SHAPES: [[W, ["Types of pasta"]]],
  LINUX_DISTROS: [[W, ["Linux distributions"]], /^(Comparison|Linux distribution)/],
  PROGRAMMING_LANGUAGES: [[W, ["Programming languages"]], /^(Programming language|.*(journals|development tools))$/],
  // + every "X breads" category under Category:Breads by country and Category:Breads (Breadstick is only under Italian breads)
  BREADS: [[W, ["Breads", "Flatbreads", "Sourdough breads", "Sweet breads", "Quick breads", "Yeast breads", "Buns", "Easter bread", "Breads of the Czech Republic", "Flatbread dishes",
    ..."Albanian|Algerian|American|Argentine|Armenian|Australian|Austrian|Azerbaijani|Belgian|Brazilian|British|Chilean|Chinese|Egyptian|Emirati|Finnish|French|French Polynesian|German|Greek|Hungarian|Icelandic|Indian|Indonesian|Iranian|Irish|Israeli|Italian|Jamaican|Japanese|Korean|Malaysian|Mexican|Moroccan|New Zealand|Norwegian|Pakistani|Philippine|Polish|Portuguese|Romanian|Serbian|South African|South Asian|South Korean|Spanish|Sri Lankan|Swedish|Swiss|Taiwanese|Turkish|Ukrainian|Yemeni|African|Arab|Caribbean|Jewish|Latin American|Southeast Asian".split("|").map((c) => `${c} breads`)]], /knife|machine|trough|plate$|price|process|alveograph|yeast|token|sauce$|^Bread in|^(Bread|Loaf|Alphitomancy|Breadcrumbs)$|^(Proofing|Staling|Pre-ferment|Sponge and dough|Straight dough|Khrushchev dough|Toast rack|Cinnamon Roll Day|Abingdon bun throwing|Bolludagur|Nordic bread culture|Persian|Pas Yisroel|Evangeline Maid|Gyoza|Migas|Açorda|Gyros|Pizza|Kottu|Wrap|Matzah pizza|Matzo lasagna|Goat roti|Beirute)$|^(Indian|Mexican) breads$|sourdough starter|Sourdough Library|^(Trencherman|Trencher-knives|Olive salad|Golden Table|Table of Showbread|Churro wagon|Pullman pan|Everlasting|Pandan|Toscano|Carioca|Dipping sticks?)$/i],
  COCKTAILS: [[W, "gin|vodka|light rum|rum|whisky|tequila|brandy|liqueur|wine|beer|vermouth|absinthe|bitters|coffee liqueur|fruit liqueur|lemon juice|eggs|cola".split("|").map((x) => `Cocktails with ${x}`)], barBooks],
  CHESS_OPENINGS: [[W, ["Chess openings"]], /^(Chess opening|Closed Game|Encyclopaedia)/],
  AI_TERMS: [[W, ["Machine learning", "Artificial intelligence", "Deep learning", "Large language models", "Generative AI", "Artificial neural networks"]], googleGlossary, /^(Outline|2025–|The 2028)|journals|shortage/],
  HOCKEY_TERMS: [[W, ["Ice hockey terminology"]], /^Glossary/],
  TV_HBO: [[W, ["HBO original programming"]]],
  TV_NETFLIX: [[W, ["Netflix original programming"]]],
  TV_CARTOONS: [[W, ["1960s", "1970s", "1980s", "1990s", "2000s", "2010s", "2020s"].flatMap((d) => [`${d} American animated television series`, `${d} Canadian animated television series`, `${d} British animated television series`])]],
  TV_REALITY: [[W, ["1990s", "2000s", "2010s", "2020s"].flatMap((d) => [`${d} American reality television series`, `${d} Canadian reality television series`, `${d} British reality television series`])]],
  TV_COMEDY: [[W, ["1970s", "1980s", "1990s", "2000s", "2010s", "2020s"].flatMap((d) => [`${d} American sitcoms`, `${d} British sitcoms`, `${d} Canadian sitcoms`, `${d} American comedy-drama television series`])]],
  TV_ANIME: [[W, ["Anime series based on manga", "Anime series based on light novels", "Anime series based on video games", "Anime with original screenplays"]]],
  CANADIAN_MUSICIANS: [[W, ["21st-century Canadian women singers", "20th-century Canadian women singers", "21st-century Canadian male singers", "20th-century Canadian male singers", "21st-century Canadian rappers", "Canadian pop singers", "Canadian indie rock groups", "Canadian alternative rock groups", "Canadian punk rock groups", "Canadian hip-hop groups", "Canadian pop music groups", "Canadian electronic music groups"]]],
  TWITCH_STREAMERS: [[W, ["Twitch (service) streamers"]]],
  KPOP_GIRL_GROUPS: [[W, ["South Korean girl groups"]], [f("kpop"), ["Female groups", "Female duos"]]],
  KPOP_IDOLS: [[f("kpop"), ["Female singers", "Female rappers", "Female soloists"]], /^(List|Template)/],
  // Every character page on the two big comics wikis: too many to typo-match, so these count when typed exactly.
  // Each wiki also has the other side's stars (crossover comics): not those.
  MARVEL_CHARACTERS: [[f("marvel"), ["Characters"]], /^(Wonder Woman|Batman|Superman|Aquaman|Green Lantern|Joker|The Joker|Robin|Harley Quinn|Catwoman|Supergirl|Lex Luthor|Clark Kent|Bruce Wayne|Cyborg|Martian Manhunter|Nightwing|Batgirl)$/, "exact"],
  DC_CHARACTERS: [[f("dc"), ["Characters"]], /^(Spider-Man|Iron Man|Captain America|Hulk|Thor|Wolverine|Deadpool|Black Widow|Thanos|Doctor Strange|Black Panther|Hawkeye|Ant-Man|Daredevil|Peter Parker|Tony Stark|Steve Rogers|Magneto|Venom)$/, "exact"],
  // MITRE's other official catalogue ("Golden Ticket", "Kerberoasting") + Wikipedia's names for the same attacks.
  CAPEC_ATTACK_TYPES: [[W, ["Types of cyberattacks", "Types of malware", "Cryptographic attacks", "Denial-of-service attacks", "Social engineering (security)", "Computer security exploits", "Web security exploits"]], /^(JavaScript|Hardware|Databases|Domains?|Software|Server|Client|Python|Visual Basic|Lua|Gardening|Threat|Kiss|Keychain|Cron|At|Launchd|Cloud .*Account|.*Accounts?|Systemd Timers)$/,
    async () => (await get("https://raw.githubusercontent.com/mitre/cti/master/enterprise-attack/enterprise-attack.json")).objects.filter((o) => o.type === "attack-pattern" && !o.revoked && !o.x_mitre_deprecated && !o.kill_chain_phases.every((k) => /reconnaissance|resource-development/.test(k.phase_name))).map((o) => o.name)],
  // Rosters: Wikipedia's player categories (other spellings: "Eddie Giacomin", "Olaf Kölzig").
  ...Object.fromEntries(Object.entries(TEAMS).map(([l, cats]) => [`${l}_PLAYERS`, [[W, cats.map((c) => `${c} players`)], /^List of|roster$/]])),
  NHL_PLAYERS: [[W, Object.entries(TEAMS).filter(([l]) => !/^(BLUE_JAYS|RAPTORS)$/.test(l)).flatMap(([, c]) => c.map((x) => `${x} players`)).concat(["Minnesota North Stars players", "Montreal Maroons players", "New York Americans players", "Ottawa Senators (original) players", "Hamilton Tigers (ice hockey) players", "Pittsburgh Pirates (NHL) players", "California Golden Seals players", "Cleveland Barons (NHL) players", "Toronto St. Pats players", "Toronto Arenas players", "Montreal Wanderers players", "St. Louis Eagles players", "Philadelphia Quakers (NHL) players", "Quebec Bulldogs players"])], /^List of|roster$/],
  NBA_PLAYERS: [[W, "Atlanta Hawks|Boston Celtics|Brooklyn Nets|New Jersey Nets|Charlotte Hornets|Charlotte Bobcats|Chicago Bulls|Cleveland Cavaliers|Dallas Mavericks|Denver Nuggets|Detroit Pistons|Golden State Warriors|San Francisco Warriors|Houston Rockets|Indiana Pacers|Los Angeles Clippers|Los Angeles Lakers|Memphis Grizzlies|Vancouver Grizzlies|Miami Heat|Milwaukee Bucks|Minnesota Timberwolves|New Orleans Pelicans|New Orleans Hornets|New York Knicks|Oklahoma City Thunder|Seattle SuperSonics|Orlando Magic|Philadelphia 76ers|Phoenix Suns|Portland Trail Blazers|Sacramento Kings|Kansas City Kings|San Antonio Spurs|Toronto Raptors|Utah Jazz|Washington Wizards|Washington Bullets".split("|").map((t) => `${t} players`)], /^List of|roster|statistics leaders$|^(Jays|Run TMC|Splash Brothers|Death Lineup|Big Three|Burnie|Twin Towers)$/],
  MK_ITEMS: [[f("mariokart"), ["Items"]], /^(Items?|Item Gallery|Avoiding Obstacles|Start Signal|Special Item|Prize Item|Shells)$/],
  MK_CUPS: [["", ["DK Cup", "Wario Cup", "Yoshi Cup", "Nitro Cup", "Reverse Cup"]]], // Mario Kart Racing Wiki, Category:Cups
  MINECRAFT_BIOMES: [[f("minecraft"), ["Biomes"]], /^(Biomes?|Shapes|Biome For .*)$/],
  NINTENDO_GAMES: [[W, ["Nintendo games"]], /^Lists? of/],
  WONDER_WEAPONS: [["", ["RAI K-84", "CRBR-S", "Silver Spoon"]]], // Nazi Zombies wiki, Category:Wonder Weapons
  OTTAWA_NEIGHBOURHOODS: [[W, ["Neighbourhoods in Ottawa"]], /^List/],
  // Leaguepedia Cargo RosterChanges (Dec 2026): rostered players, subs included, who never got a game on the scoreboard.
  T1_PLAYERS: [["", ["Closer", "Aiming", "Burdol", "Mask", "TaeHoon"]]], // + SK Telecom T1 trainees
  TSM_PLAYERS: [["", ["Altec", "Arcsecond", "BillyBoss", "Fenix", "MegaZero", "MrRalleZ", "Nightblue3", "Ninjaken", "Patoy", "Saintvicious", "Shoryu", "Shynon", "SPX", "Swifte", "Wingsofdeathx"]]],
  C9_PLAYERS: [["", ["Altec", "Hard", "Jukes", "Julien", "Kez", "LOD", "MegaZero", "MeyeA", "otter", "Selfie", "Shady", "Sheep", "Thinkcard", "Westrice", "Wiggily", "Winter", "Yusui"]]],
  FNATIC_PLAYERS: [["", ["avenuee", "beansu", "DoubleG", "Expect", "hyrqBot", "Kektz", "MrRalleZ", "Pandar", "Pandarlicious", "Sanchez", "Special", "WetDreaM", "Wickd", "Xyraz", "Zhergoth"]]],
  G2_PLAYERS: [["", ["Abaria", "BarneyD", "Fittle", "Haydal", "Kirei", "SozPurefect", "Hoang", "Jesse", "Relinquished", "Sacre", "Thebaus", "Thebausffs", "Tornell", "Unlimited", "Upset", "Visdom"]]],
  GENG_PLAYERS: [["", ["Huni", "Raven", "Asper", "Cloud", "Museong", "Sharvel", "Siwoo"]]],
  // Wikipedia categories, compared with the Wikidata lists these were built from (Dec 2026).
  CHEESES: [[W, ["Types of cheese", "Cheeses with protected designation of origin in the European Union", "Middle Eastern cheeses", ..."Albanian|American|Argentine|Armenian|Australian|Austrian|Belgian|Beninese|Bosnia and Herzegovina|Brazilian|British|Bulgarian|Canadian|Chilean|Chinese|Colombian|Croatian|Cypriot|Czech|Danish|Dutch|Egyptian|English|Finnish|French|German|Greek|Hungarian|Indian|Irish|Israeli|Italian|Macedonian|Mauritanian|Mexican|New Zealand|Nicaraguan|Norwegian|Pakistani|Palestinian|Philippine|Polish|Portuguese|Romanian|Russian|Scottish|Serbian|Slovak|Spanish|Swedish|Swiss|Syrian|Tibetan|Turkish|Ukrainian|Uruguayan|Venezuelan|Welsh".split("|").map((c) => `${c} cheeses`)]], /^(Cheese|Cheesemaking|Types of cheese|Caves of Faribault|Bega Group|Warrnambool Cheese and Butter|KäseStrasse Bregenzerwald|Canadian cheese|Dutch cheese markets|Caldo de queso|Queso flameado|Kapiti Fine Foods|Mainland|The Telling Room|Swiss cheeses and dairy products|Swiss cheese model|Swiss Cheese Union|Turkish cheese|Fried cheese|Wedginald|Nodicia de kesos|.* cheeses|.* in [A-Z].*|.*\b(Festival|Museum|Company|Creamery|Inc\.?|Ltd\.?)\b.*)$/],
  BOARD_GAMES: [[W, ["Traditional board games", "Race games", "Children's board games", "Party board games", "Word board games", "Railroad board games", "Board wargames", "Cooperative board games", "Deduction board games", "Connection games", "Tile-based board games", "Worker placement board games", "World conquest board games", "Economic simulation board games", "Fantasy board games", "Science fiction board games", "Horror board games", "Murder and mystery board games", "Adventure board games", "Abstract strategy games", "Chess variants", ...Array.from({ length: 177 }, (_, i) => `Board games introduced in ${1850 + i}`), ..."9th|10th|13th|14th|16th|17th|18th|19th|20th|21st".split("|").map((c) => `${c}-century board games`)]], boardGameArena, /^(Board game|.* (designer|publisher|company|championship|tournament|association|federation|society)s?\b.*|.* \((video game|film|TV series)\)|Go variants|Race game|Cross and circle game|Train game|Board wargame|Block wargame|Combat results table|Geomorphic mapboard|Microgame|Monster game|Solitaire board wargame|Tactical wargame|Zone of control|Cooperative board game|Deduction board game|Connection game|Tile-based game|Adventure board game|Abstract strategy game|Chess variant|Fairy chess|Bear games|M,n,k-game|Computer Olympiad|Move generation|Mathematics of sudoku|Solved game|Sudoku|Sudoku solving algorithms|Play money|Educational Toy Money|Handicap|Fairy-Max|ChessV|The Chess Variant Pages|Spot: The Video Game|Chessaria: The Tactical Adventure|ChessCraft|5D Chess with Multiverse Time Travel|Escape Velocity Nova|Gremlins, Inc\.|Words with Friends|Ouk chaktrang at the 2023 SEA Games|Baseball|Tennis|Chopsticks|Kitāb.*|Dunhuang Go Manual|U\.S\. Patent No\. 1|Cranium, Inc\.|.*(Card Game|Trading Card Game)|Fast chess|Who's on First\?|Doctor Who chess set|Tactics|Strategy I)$/i],
  // Read off MusicBrainz (every recording by the artist) and Wikipedia's song lists, Dec 2026: features, covers and extras Deezer files elsewhere.
  TWICE_SONGS: [["", ["F.I.L.A.", "Fall in Love Again", "I'm Gonna Be a Star", "Mamushi", "We Pray", "Headphone", "Headphone 써", "I'll Show You", "Greedy", "Wait", "녹아요", "Sleep Tight, Good Night"]]],
  AESPA_SONGS: [["", ["Get Goin'", "Rum Pum Pum Pum", "My Lemonade", "Dollhouse World", "Over You", "Good Day 2025", "Regret of the Times"]]],
  TATE_MCRAE_SONGS: [["", ["10:35", "You", "What I Want", "U Love U"]]], // features on Wikipedia's discography; MusicBrainz's covers left out
  BABYMONSTER_SONGS: [["", ["Christmas Without You"]]],
  MINECRAFT_ENCHANTMENTS: [[MC, ["Enchantments"]], /^Enchantment$/],
};
/** A second source that names our list's things with different categories than the prompt needs goes in by hand: [["", names]]. */

const OUT = new URL("./sources/second.json", import.meta.url);
const only = process.argv.slice(2);
const all = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};
for (const list of Object.keys(SECOND)) {
  if (only.length && !only.includes(list)) continue;
  const path = new URL(`../src/data/lists/${list}.json`, import.meta.url);
  if (!existsSync(path)) { console.log(`✗ no list ${list}`); continue; }
  const drop = SECOND[list].find((x) => x instanceof RegExp);
  const file = JSON.parse(readFileSync(path, "utf8"));
  const was = new Set(all[list]?.names ?? []);
  for (const t in file.tiers) file.tiers[t] = file.tiers[t].filter((n) => !was.has(n)); // re-run safe
  file.exact = file.exact?.filter((n) => !was.has(n));
  for (const a of Object.keys(all[list]?.aliases ?? {})) delete file.aliases?.[a];
  const have = new Set([...Object.values(file.tiers).flat(), ...Object.keys(file.aliases ?? {})].map(key));
  const names = [], from = [], hand = [], titles = {}; // host → [[name, page title]]
  for (const s of SECOND[list]) {
    if (typeof s === "function") { names.push(...await s()); from.push(s.from ?? "MITRE ATT&CK"); continue; }
    if (!Array.isArray(s)) continue;
    const [host, cats] = s;
    if (!host) { hand.push(...cats); names.push(...cats); from.push("read by hand (see scripts/second.mjs)"); continue; }
    for (const c of cats) {
      const l = await category(c, host).catch(() => []);
      if (!l.length) console.log(`  ✗ empty: ${list} ← ${host.slice(8)} Category:${c}`);
      else from.push(`${host.slice(8)} Category:${c}`);
      names.push(...l.map((p) => (/\//.test(p.title) ? "" : p.name)));
      (titles[host] ??= []).push(...l.map((p) => [noParen(p.name), p.title]));
    }
  }
  const add = [...new Set(names.map(noParen))].filter((n) => key(n) && (hand.includes(n) || !JUNK.test(n)) && !drop?.test(n) && !have.has(key(n)) && have.add(key(n)));
  const exact = SECOND[list].includes("exact");
  // The wiki's own redirects to the names we add (Grissini → Breadstick, Lahmajun → Lahmacun), minus words and names we have.
  const added = new Set(add), aliases = {};
  for (const [host, l] of Object.entries(titles)) {
    const ours = l.filter(([n]) => added.has(n)), byTitle = new Map(ours.map(([n, t]) => [key(noParen(t)), n]));
    for (const [a, to] of Object.entries(await wikiRedirects(ours.map(([, t]) => t), host).catch(() => ({}))))
      if (byTitle.has(key(to)) && !have.has(key(a)) && !isCommonWord(a) && !JUNK.test(a) && !drop?.test(a)) { aliases[a] = byTitle.get(key(to)); have.add(key(a)); }
  }
  if (add.length) all[list] = { source: from.join(" + "), ...(exact && { exact }), names: add, ...(Object.keys(aliases).length && { aliases }) };
  else delete all[list];
  writeFileSync(OUT, JSON.stringify(all, null, 1) + "\n");
  const sec = addSecond(list, file.tiers, file.exact, all);
  writeFileSync(path, JSON.stringify({ ...file, tiers: sec.tiers, ...(sec.exact && { exact: sec.exact }), aliases: { ...sec.aliases, ...file.aliases } }, null, 1) + "\n");
  console.log(`${list} +${add.length} (${Object.keys(aliases).length} aliases)${add.length ? ": " + add.slice(0, 40).join(" | ") : ""}`);
}
