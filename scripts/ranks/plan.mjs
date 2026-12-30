// Which number ranks which prompt (scripts/rank.mjs). `by`: the file in this folder and how to read a row of it, or several of them.
// `keep`: answers that stay where they are, with the reason. `at`: one answer, the tier it gets, and why the number is silly for it. `sizes`: how many a tier holds. A prompt that isn't here is judged by hand: no public number says how well its answers are known.
/** How many people can name each one, in one or more JetPunk quizzes (recall.mjs): the number that asks what a prompt asks, so it goes first. */
const R = (...quizzes) => ["recall:" + quizzes.join("+"), (r) => r.odds];
const HERO = R("ow-heroes", "ow-heroes-2026"), OPS = R("siege-operators", "siege-operators-2021"), LOCK = R("deadlock-heroes", "deadlock-heroes-late-2026"), DRIVER = ["recall-drivers", (r) => r.odds], CHAMP = R("lol-champions");
const AGENT = R("valorant-agents"), LEGEND = R("apex-legends", "apex-legends-by-class"), MAPS = R("ow-maps-all", "ow-maps", "ow-maps-2026");
const DL = ["deadlock-heroes", (r) => r.matches], BUY = ["deadlock-items", (r) => r.bought];
const LOL = ["lol-champions", (r) => r.pick + r.pick2025];
const role = (a, b, part) => ["lol-champions", (r) => (r[a] ?? 0) + (b ? (r[b] ?? 0) / part : 0) + (r.pick + r.pick2025) / 100];
/** Spells that a class only gets through a subclass: knowing that is worth more than the spell's name. */
const only = (why, ...names) => Object.fromEntries(names.map((n) => [n, why]));
const SPELL = ["dnd-spells", (r, _, d) => 1 / Math.sqrt((r.place / 580) * (r.inLevel / d.levels[r.level]))];
const reads = (r) => r.reads, F1 = ["f1-drivers", reads];
export const PLAN = {
  "overwatch-hero": { by: HERO }, "ow-tank": { by: HERO }, "ow-support": { by: HERO, keep: { Sombra: "knowing that she counts is the point" } }, "ow-damage": { by: HERO }, "ow-new-hero": { by: HERO }, "ow-launch-hero": { by: HERO }, "ow-late-hero": { by: HERO },
  "ow-low-health": { by: HERO }, "ow-armor-hero": { by: HERO },

  "deadlock-hero": { by: [LOCK, DL] }, "deadlock-brawler": { by: [LOCK, DL] }, "deadlock-marksman": { by: [LOCK, DL] }, "deadlock-assassin": { by: [LOCK, DL] }, "deadlock-mystic": { by: [LOCK, DL] }, "deadlock-healer": { by: [LOCK, DL] }, "deadlock-first-hero": { by: [LOCK, DL] },
  "deadlock-woman": { by: [LOCK, DL], keep: { "Miss Shelly": "not a hero, so no quiz has her: knowing her is the point" } }, "deadlock-new-hero": { by: [LOCK, DL] },
  "deadlock-weapon-item": { by: BUY }, "deadlock-vitality-item": { by: BUY, sizes: { rare: 22 } }, "deadlock-spirit-item": { by: BUY }, "deadlock-active-item": { by: BUY },

  "f1-driver": { by: [DRIVER, F1], at: { "Arvid Lindblad": ["rare", "one season so far: read about because he is new"] } }, "f1-winner": { by: [DRIVER, F1] }, "f1-pole": { by: [DRIVER, F1] }, "f1-champion": { by: [DRIVER, F1], keep: { "Michael Schumacher": "seven titles, and as good as level with Verstappen" } }, "f1-rookie": { by: [DRIVER, F1] }, "f1-red-bull-driver": { by: [DRIVER, F1] }, "f1-junior-team-driver": { by: [DRIVER, F1] }, "f1-ferrari-driver": { by: [DRIVER, F1] },
  "f1-alonso-team-mate": { by: [DRIVER, F1], keep: { "Jacques Villeneuve": "three races in 2004: knowing that is the point" } }, "f1-canadian-gp-winner": { by: [DRIVER, F1] }, "f1-winner-no-title": { by: [DRIVER, F1] }, "f1-podium-no-win": { by: [DRIVER, F1] },

  // League: only prompts where a champion's fame decides. For "from Ionia", "a yordle" or "isn't human" or "can stun you" you'd say Teemo or Annie, not the champion with the most games.
  "lol-assassin": { by: LOL, keep: { Kassadin: "what the word stands for", Evelynn: "what the word stands for" } }, "lol-fighter": { by: [CHAMP, LOL], keep: { Nasus: "everybody has fed one", Tryndamere: "everybody has fed one" } },
  "lol-marksman": { by: [CHAMP, role("bot")] }, "lol-support": { by: [CHAMP, role("support")], at: { Amumu: ["rare", "everybody knows him, as a jungler"], Zilean: ["rare", "known by name, seldom played"], "Vel'Koz": ["rare", "a mage first"] } }, "lol-mage": { by: [CHAMP, role("mid", "support", 3)], at: { Ekko: ["rare", "everybody knows him, as an assassin"] } },
  "lol-champ-two-part-name": { by: CHAMP }, "lol-since-2020": { by: [CHAMP, LOL] },

  "apex-legend": { by: LEGEND }, "apex-skirmisher": { by: LEGEND }, "apex-assault": { by: LEGEND }, "apex-support": { by: LEGEND }, "apex-recon": { by: LEGEND }, "apex-early-legend": { by: LEGEND },

  "valorant-agent": { by: AGENT }, "valorant-duelist": { by: AGENT }, "valorant-controller": { by: AGENT }, "valorant-sentinel": { by: AGENT }, "valorant-initiator": { by: AGENT }, "valorant-woman": { by: AGENT }, "valorant-launch-agent": { by: AGENT },


  // D&D: what players pick, not what comes to mind, so the hand's order stands and only the everyday spells come down (`tail`, scripts/rank.mjs). Not for "does COLD damage"
  // or "that HEALS": Glyph of Warding is popular, but knowing that it can be cold is the point.
  "dnd-spell": { by: R("dnd-spells"), keep: { "Magic Missile": "level with Healing Word, and the one everybody has cast" } }, "dnd-abjuration-spell": { by: SPELL, tail: 60 }, "dnd-conjuration-spell": { by: SPELL, tail: 60 }, "dnd-enchantment-spell": { by: SPELL, tail: 60 }, "dnd-evocation-spell": { by: SPELL, tail: 60 }, "dnd-necromancy-spell": { by: SPELL, tail: 60 }, "dnd-transmutation-spell": { by: SPELL, tail: 60 }, "dnd-bard-spell": { by: SPELL, tail: 60 }, "dnd-cleric-spell": { by: SPELL, tail: 60, keep: only("only some domains get it", "Charm Person", "Disguise Self", "Mirror Image", "Dimension Door", "Polymorph", "Scorching Ray", "Faerie Fire", "Suggestion", "Thunderwave", "Shatter", "Speak with Animals", "Hold Monster") }, "dnd-druid-spell": { by: SPELL, tail: 60, keep: only("only some circles get it", "Misty Step", "Invisibility", "Mirror Image", "Greater Invisibility") }, "dnd-paladin-spell": { by: SPELL, tail: 60, keep: only("only some oaths get it", "Misty Step", "Hold Person", "Counterspell", "Hold Monster", "Dimension Door", "Speak with Animals") }, "dnd-ranger-spell": { by: SPELL, tail: 60 }, "dnd-sorcerer-spell": { by: SPELL, tail: 60 }, "dnd-warlock-spell": { by: SPELL, tail: 60, keep: only("only some patrons give it", "Faerie Fire", "Sleep", "Scorching Ray", "Command", "Blindness/Deafness", "Detect Thoughts", "Greater Invisibility", "Speak with Dead") }, "dnd-wizard-spell": { by: SPELL, tail: 60 }, "dnd-artificer-spell": { by: SPELL, tail: 60 },

  "siege-operator": { by: OPS }, "siege-attacker": { by: OPS }, "siege-defender": { by: OPS }, "siege-woman": { by: OPS }, "siege-new-operator": { by: OPS }, "siege-launch-operator": { by: OPS }, "siege-early-dlc-operator": { by: OPS }, "siege-mid-dlc-operator": { by: OPS },
  "siege-map": { by: R("siege-maps") }, "siege-secondary-gadget": { by: R("siege-secondary-gadgets") },
  "siege-gun": { by: R("siege-guns"), keep: { "Desert Eagle": "the quiz only takes D-50" } }, "siege-shotgun": { by: R("siege-guns") }, "siege-assault-rifle": { by: R("siege-guns") }, "siege-smg": { by: R("siege-guns"), keep: { MP5: "the quiz fills it in on the way to MP5K" } }, "siege-pistol": { by: R("siege-guns"), keep: { "Desert Eagle": "the quiz only takes D-50", M1911: "the quiz only takes 1911 TACOPS", PRB92: "everybody calls it the Luison" } }, "siege-big-gun": { by: R("siege-guns") },
  "ow-map": { by: MAPS, at: { "New Queen Street": ["schooler", "well known, but nobody's first answer"] } }, "ow-control-map": { by: MAPS }, "ow-payload-map": { by: MAPS },
  "f1-circuit": { by: R("f1-circuits"), keep: { Suzuka: "every fan's favourite: as good as level with Albert Park", "Circuit Gilles Villeneuve": "the home race: the players are from Ottawa" } }, "f1-old-track": { by: R("f1-circuits") }, "f1-team": { by: R("f1-teams") }, "f1-defunct-team": { by: R("f1-teams") }, "f1-grand-prix": { by: R("f1-grands-prix"), sizes: { rare: 15 }, keep: { "Canadian Grand Prix": "the players are from Ottawa", "Singapore Grand Prix": "on the calendar every year", "Azerbaijan Grand Prix": "on the calendar every year", "Miami Grand Prix": "on the calendar every year", "Las Vegas Grand Prix": "on the calendar every year", "Abu Dhabi Grand Prix": "the last race of every season" } },
  "apex-gun": { by: R("apex-guns", "apex-guns-by-class"), keep: { "VK-47 Flatline": "one of the two rifles everybody runs" } },

  "dnd-class": { by: R("dnd-classes"), keep: Object.fromEntries(["Fighter", "Rogue", "Bard", "Paladin"].map((c) => [c, "as good as level: 90 to 93 in 100 people name them"])) }, "dnd-cantrip": { by: R("dnd-spells") },

  "smite-god": { by: R("smite-gods"), keep: { Zeus: "a god's first name out", Thor: "a god's first name out", Loki: "a god's first name out" } }, "smite-greek-god": { by: R("smite-gods"), keep: { Zeus: "a god's first name out" } }, "smite-norse-god": { by: R("smite-gods") }, "smite-egyptian-god": { by: R("smite-gods") },
  "pokemon-gen1": { by: R("pokemon-gen1"), keep: { Mewtwo: "on every poster; people type the list by number, so the first lines come out ahead", Jigglypuff: "everybody knows it from the show", Meowth: "everybody knows it from the show" } }, "poke-ball": { by: R("poke-balls") }, "pokemon-game": { by: [R("pokemon-games"), ["pokemon-sales", (r) => r.sold / r.games]], sizes: { schooler: 8, rare: 12 } },
  "bo2-map": { by: R("bo2-maps") }, "bo-zombies-map": { by: R("zombies-maps"), keep: { Five: "the clue names the game, and this is the short one" } }, "wonder-weapon": { by: R("wonder-weapons"), keep: { "Monkey Bomb": "the quiz doesn't say that grenades count, our hint does" } }, "bo1-gun": { by: R("bo1-guns") }, "bo2-gun": { by: R("bo2-guns") },
  "civ5-civ": { by: R("civ5-civs") }, "assassins-creed-game": { by: ["assassins-creed-sales", (r) => r.sold], keep: { "Assassin's Creed": "the prompt says it", "Assassin's Creed II": "level with III in the count, and the one people know" } }, "btd6-tower": { by: R("btd6-towers-and-heroes") }, "btd6-hero": { by: R("btd6-towers-and-heroes") }, "minecraft-mob": { by: R("minecraft-mobs"), keep: { Creeper: "the face of the game" } },

  "bo1-map": { by: R("bo1-maps") }, "pokemon-legendary": { by: R("pokemon-legendaries") }, "civ5-wonder": { by: R("civ5-wonders") }, "nba-mvp": { by: R("nba-mvps") }, "santa-reindeer": { by: R("reindeer") },
  "nhl-1000-points": { by: R("nhl-1000-points") },
  "nhl-500-goals": { by: R("nhl-top-goal-scorers") },
  "first-overall-pick": { by: R("nhl-first-overall"), keep: { "Chris Phillips": "Ottawa's own, his whole career" } },
  "conn-smythe": { by: R("conn-smythe") },
  "vezina-winner": { by: R("vezina") },
  "norris-winner": { by: R("norris"), keep: { "Erik Karlsson": "won his first two in Ottawa, where the players are from" } },
  "nhl-50-goals": { by: R("nhl-50-goals"), keep: { "Dany Heatley": "both of his 50s were in Ottawa" } },
  "calder-winner": { by: R("calder") },
  "hart-winner": { by: R("hart") },
  "super-bowl-mvp": { by: R("super-bowl-mvps") },
  "nba-finals-mvp": { by: R("nba-finals-mvps"), keep: { "Kawhi Leonard": "Toronto's only one" } },
  "cy-young": { by: R("cy-young") },
  "mlb-mvp": { by: R("mlb-mvps") },
};
