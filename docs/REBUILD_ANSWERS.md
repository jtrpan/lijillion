# Rebuild and verify EVERY prompt's answers from real data

James's rule (2026-12-13): **no prompt may accept only answers typed from memory.** Every prompt's accepted answers come
from a fetched, complete source: official API, purpose-built database, the game's fan wiki categories (MediaWiki API),
Liquipedia / Leaguepedia, league stats APIs. Hand answers in prompts.ts only tier the famous head and add aliases,
nicknames, notes and fun facts. **If you can think of one real answer the prompt rejects, the prompt is broken.**

## Method, per prompt
1. Read the prompt text, hint and rules. Decide the complete set of valid answers the *prompt text* allows (if the hint
   is narrower than the prompt, widen the hint; e.g. "Name a Zombies perk" = every Perk-a-Cola in every game).
2. Find the complete source. Fan wikis: `category(cat, host)` / `api(host, params)` in scripts/lib.mjs (fandom hosts are
   bare, e.g. https://callofduty.fandom.com; wiki.gg and others need their api.php path). Purpose-built APIs first,
   Wikipedia last. MediaWiki rate-limits with HTTP 200 + {error}: build-data retries.
3. Write a source in `scripts/sources/<topic>.mjs` (copy `scripts/sources/cod.mjs`). Return
   `{ source, method, tiers: { "deep-cut": names }, aliases: { short: full } }`; if the source has real popularity data
   (play counts, games played, votes), return `tiers: { schooler: namesBestFirst }` instead and skip headByHand.
4. Build it: `node scripts/build-data.mjs --write NAME` (dry run without --write).
5. In src/data/prompts.ts set `alsoValid: "NAME"` and `headByHand: true` on the prompt, add the source to `sources`.
   Keep the existing hand answers (they tier the head). Every prompt keeps exactly one `one-in-a-krillion` with a funFact.
6. Aliases: every form, variant, nickname, abbreviation and old name a fan would type (Pokémon forms, "K9" for Attack
   Dogs, "TF" for Twisted Fate). Put them in the source's `aliases` or the prompt's `listAliases`.
7. For prompts that ALREADY have a list (LIST below): check it's complete. Remove any cutoff ("20+ sitelinks",
   "top N", default forms only), then test 20+ answers you know with `node scripts/check.mjs`-style judging.
8. `npm test` must pass. A golden.json "should reject" that the source now accepts was wrong: move it to accept.
9. Commit per topic (`git commit`), push YOUR branch only. Log what you did and anything you could not source in
   `docs/REBUILD_LOG.md` (append a section with your tool name).

## Lanes
- **codex**: Riot and Blizzard games, esports, streamers, TV, music, tech.
- **gemini**: Pokémon, Nintendo, shooters, other games, D&D, food, myths, history, Christmas.
- **open**: sports (NHL, Senators, F1, NBA, NFL, MLB, Jays), K-pop, Ottawa, Marvel/DC... Any tool (Cursor, Copilot, a second
  Codex) can take it: claim a whole ### topic by committing a tick on its first item, so two tools don't do the same one.
  `[x]` items are done (Claude checked them against an API or rebuilt them); do the `[ ]` ones.
- **claude**: Friend Group / Our Campaign prompts only (they need the private Discord export: Claude only).

Legend: HAND = answers typed by hand, rebuild from a source. LIST = has a generated list, verify it's complete.

## Lane: codex (99 prompts)

### AI
- [x] `ai-term` (LIST AI_TERMS, 506 answers): Name an AI or machine learning term

### Battlegrounds
- [x] `hsbg-minion-type` (LIST HSBG_MINION_TYPES + hand tiers): Name a minion type in Hearthstone Battlegrounds
- [x] `hsbg-hero` (LIST HSBG_HEROES, 125 answers): Name a Battlegrounds hero
- [x] `hsbg-beast` (LIST HSBG_BEASTS, 164 answers): Name a Beast in Battlegrounds
- [x] `hsbg-demon` (LIST HSBG_DEMONS, 118 answers): Name a Demon in Battlegrounds
- [x] `hsbg-mech` (LIST HSBG_MECHS, 152 answers): Name a Mech in Battlegrounds
- [x] `hsbg-murloc` (LIST HSBG_MURLOCS, 108 answers): Name a Murloc in Battlegrounds
- [x] `hsbg-pirate` (LIST HSBG_PIRATES, 114 answers): Name a Pirate in Battlegrounds
- [x] `hsbg-undead` (LIST HSBG_UNDEAD, 151 answers): Name an Undead minion in Battlegrounds
- [x] `hsbg-elemental` (LIST HSBG_ELEMENTALS, 110 answers): Name an Elemental minion in Battlegrounds
- [x] `hsbg-dragon` (LIST HSBG_DRAGONS, 111 answers): Name a Dragon minion in Battlegrounds
- [x] `hsbg-quilboar` (LIST HSBG_QUILBOAR, 94 answers): Name a Quilboar minion in Battlegrounds

### Blizzard
- [x] `blizzard-game` (HAND, 43 answers): Name a Blizzard game

### Caedrel
- [x] `caedrel-team` (LIST CAEDREL_TEAMS, plus hand-ranked answers): Name a team Caedrel played for

### Code
- [x] `programming-language` (LIST PROGRAMMING_LANGUAGES, 1761 answers): Name a programming language
- [x] `linux-distro` (LIST LINUX_DISTROS, 1247 answers): Name a Linux distribution

### Cybersecurity
- [ ] `famous-hack` (HAND, 84 answers): Name a famous hack or cyberattack
- [x] `cyberattack-type` (LIST CAPEC_ATTACK_TYPES + hand tiers): Name a type of cyberattack

### Hearthstone
- [x] `hearthstone-class` (LIST HS_CLASSES + hand tiers): Name a Hearthstone class
- [x] `hearthstone-set` (LIST HEARTHSTONE_SETS + hand tiers, 42 sourced names): Name a Hearthstone expansion or adventure
- [x] `hs-classic-legendary` (LIST HS_CLASSIC_LEGENDARIES + hand tiers): Name a legendary from Hearthstone's Classic set
- [x] `hs-legendary` (LIST HS_LEGENDARIES, 884 answers): Name a Hearthstone legendary minion

### League of Legends
- [x] `lol-yordle` (HAND, 15 answers): Name a yordle champion in League
- [x] `lol-item-s` (LIST LEAGUE_ITEMS_WITH_S, 75 answers): Name a League item with 's in its name
- [x] `lol-champion` (LIST LEAGUE_CHAMPIONS, 173 answers): Name a League of Legends champion
- [x] `lol-region` (HAND, 18 answers): Name a region of Runeterra
- [x] `lol-summoner-spell` (LIST LEAGUE_SUMMONER_SPELLS + hand tiers): Name a League summoner spell
- [x] `lol-keystone` (LIST LEAGUE_KEYSTONES + hand tiers): Name a keystone rune in League
- [x] `lol-epic-monster` (LIST LEAGUE_EPIC_MONSTERS + hand tiers): Name an epic monster on Summoner's Rift
- [x] `lol-assassin` (LIST LEAGUE_ASSASSINS, 46 answers): Name a League assassin
- [x] `lol-marksman` (LIST LEAGUE_MARKSMEN, 33 answers): Name a League marksman (ADC)
- [x] `lol-tank` (LIST LEAGUE_TANKS, 46 answers): Name a League tank
- [x] `lol-support` (LIST LEAGUE_SUPPORTS, 43 answers): Name a League support champion
- [x] `lol-mage` (LIST LEAGUE_MAGES, 75 answers): Name a League mage
- [x] `lol-fighter` (LIST LEAGUE_FIGHTERS, 60 answers): Name a League fighter (bruiser)
- [x] `lol-no-mana` (LIST LEAGUE_NO_MANA + hand tiers): Name a League champion who doesn't use mana
- [x] `lol-game-mode` (LIST LEAGUE_GAME_MODES + hand tiers): Name a League of Legends game mode
- [x] `worlds-anthem` (LIST LEAGUE_WORLDS_ANTHEMS + hand tiers): Name a League Worlds anthem
- [x] `lol-champ-two-part-name` (LIST LEAGUE_TWO_PART_NAME + hand tiers): Name a League champion with a space or an apostrophe in their name

### LoL Esports
- [x] `worlds-winner` (LIST LEAGUE_WORLDS_WINNERS + hand tiers): Name a team that won League Worlds
- [ ] `esports-org` (HAND, 115 answers): Name an esports organization
- [x] `t1-player` (LIST T1_PLAYERS, 69 answers): Name a T1 League player, ever
- [x] `lck-team` (LIST LCK_TEAMS, 98 answers): Name an LCK team, any era
- [x] `t1-top` (LIST T1_TOP, 14 answers): Name a T1 top laner, ever
- [x] `t1-jungle` (LIST T1_JUNGLE, 17 answers): Name a T1 jungler, ever
- [x] `t1-support` (LIST T1_SUPPORT, 12 answers): Name a T1 support, ever
- [x] `tsm-player` (LIST TSM_PLAYERS, 58 answers): Name a TSM League player, ever
- [x] `g2-player` (LIST G2_PLAYERS, 59 answers): Name a G2 League player, ever
- [x] `fnatic-player` (LIST FNATIC_PLAYERS, 72 answers): Name a Fnatic League player, ever
- [x] `geng-player` (LIST GENG_PLAYERS, 75 answers): Name a Gen.G League player, ever
- [x] `worlds-finals-mvp` (LIST LEAGUE_WORLDS_FINALS_MVP + hand tiers): Name a Worlds Finals MVP
- [ ] `worlds-multi-champ` (HAND, 11 answers): Name a player who won Worlds 2+ times
- [x] `beat-t1-worlds` (LIST LEAGUE_TEAMS_BEATING_T1_WORLDS + hand tiers): Name a team that beat T1 in a Worlds game
- [x] `worlds-final-city` (LIST LEAGUE_WORLDS_FINAL_CITIES + hand tiers): Name a city that hosted a Worlds final
- [x] `worlds-final-loser` (LIST LEAGUE_WORLDS_FINAL_LOSERS + hand tiers): Name a team that LOST a Worlds final
- [x] `faker-worlds-champ` (LIST LEAGUE_FAKER_WORLDS_CHAMPIONS + hand tiers): Name a champion Faker played at Worlds
- [x] `worlds-pentakill` (LIST LEAGUE_WORLDS_PENTAKILL_PLAYERS + hand tiers): Name a player who got a pentakill at Worlds
- [x] `msi-finalist` (LIST LEAGUE_MSI_FINALISTS + hand tiers): Name a team that played in an MSI final
- [x] `c9-player` (LIST C9_PLAYERS, 54 answers): Name a Cloud9 League player, ever

### Music
- [ ] `canadian-musician` (LIST CANADIAN_MUSICIANS, 1768 answers): Name a Canadian singer or band
- [x] `tate-mcrae-song` (LIST TATE_MCRAE_SONGS, 76 answers): Name a Tate McRae song

### Overwatch
- [x] `overwatch-hero` (LIST OVERWATCH_HEROES, 55 answers): Name an Overwatch hero
- [ ] `ow-control-map` (HAND, 11 answers): Name an Overwatch Control map
- [x] `ow-game-mode` (HAND, 12 answers): Name an Overwatch game mode
- [x] `ow-map` (LIST OVERWATCH_MAPS, 66 answers): Name an Overwatch map
- [x] `ow-ultimate` (LIST OVERWATCH_ULTIMATES + hand tiers): Name an Overwatch ultimate
- [x] `owl-team` (LIST OVERWATCH_LEAGUE_TEAMS + hand tiers): Name an Overwatch League team
- [x] `ow-hero-country` (LIST OVERWATCH_HERO_COUNTRIES + hand tiers): Name a country an Overwatch hero is from
- [x] `ow-real-name` (LIST OVERWATCH_REAL_NAMES + hand tiers): Name an Overwatch hero's real name

### Riot
- [x] `riot-game` (LIST RIOT_GAMES + hand tiers, 12 hand answers): Name a game made or published by Riot Games

### StarCraft II
- [x] `sc2-unit` (LIST SC2_UNITS + hand tiers, 66 answers): Name a StarCraft II multiplayer unit

### Streamers
- [ ] `twitch-streamer` (LIST TWITCH_STREAMERS, 2729 answers): Name a Twitch streamer
- [ ] `offlinetv-member` (HAND, 20 answers): Name an OfflineTV member, ever

### TFT
- [x] `tft-set` (LIST TFT_SETS + hand tiers): Name a Teamfight Tactics set
- [ ] `tft-bf-sword-item` (HAND, 11 answers): Name a TFT item made with a B.F. Sword

### TV
- [x] `tv-show` (LIST TV_SHOWS, 2996 answers): Name a TV show
- [x] `tv-cartoon` (LIST TV_CARTOONS, 827 answers): Name a cartoon or anime series
- [x] `tv-reality` (LIST TV_REALITY, 441 answers): Name a reality TV show
- [x] `tv-comedy` (LIST TV_COMEDY, 2196 answers): Name a comedy TV show
- [x] `tv-anime` (LIST TV_ANIME, 601 answers): Name an anime
- [x] `tv-netflix` (LIST TV_NETFLIX, 734 answers): Name a Netflix original series
- [x] `tv-hbo` (LIST TV_HBO, 166 answers): Name an HBO show
- [x] `office-character` (HAND, 47 answers): Name a character from The Office (US)
- [x] `friends-character` (HAND, 52 answers): Name a character from Friends
- [x] `spongebob-character` (HAND, 33 answers): Name a SpongeBob SquarePants character
- [x] `simpsons-character` (LIST SIMPSONS_CHARACTERS, 214 answers): Name a Simpsons character
- [x] `got-character` (LIST GOT_CHARACTERS, 894 answers): Name a Game of Thrones character
- [x] `breaking-bad-character` (LIST BREAKING_BAD_CHARACTERS, 197 answers): Name a Breaking Bad character
- [x] `stranger-things-character` (LIST STRANGER_THINGS_CHARACTERS, 217 answers): Name a Stranger Things character
- [x] `avatar-character` (LIST AVATAR_CHARACTERS, 230 answers): Name an Avatar: The Last Airbender character
- [x] `south-park-character` (LIST SOUTH_PARK_CHARACTERS, 2139 answers): Name a South Park character
- [x] `family-guy-character` (LIST FAMILY_GUY_CHARACTERS, 896 answers): Name a Family Guy character

### Tech
- [x] `web-browser` (LIST WEB_BROWSERS, all Wikidata class matches): Name a web browser
- [x] `social-app` (LIST SOCIAL_APPS, all Wikidata class matches): Name a social media app

### Valorant
- [x] `valorant-agent` (LIST VALORANT_AGENTS + hand tiers): Name a Valorant agent
- [x] `valorant-map` (LIST VALORANT_MAPS + hand tiers): Name a Valorant map
- [x] `valorant-gun` (LIST VALORANT_GUNS + hand tiers): Name a Valorant gun
- [x] `valorant-ult` (LIST VALORANT_ULTIMATES + hand tiers): Name a Valorant agent's ultimate
- [x] `valorant-agent-country` (LIST VALORANT_AGENT_COUNTRIES + hand tiers): Name a country a Valorant agent is from

## Lane: gemini (117 prompts)

### Apex Legends
- [x] `apex-legend` (LIST APEX_LEGENDS, 30 answers): Name an Apex Legends legend
- [x] `apex-map` (LIST APEX_MAPS, 35 answers): Name an Apex Legends map
- [x] `apex-gun` (LIST APEX_GUNS, 32 answers): Name an Apex Legends gun

### Asian Food
- [x] `dim-sum` (LIST DIM_SUM, 62): Name a dim sum dish
- [x] `vietnamese-food` (LIST VIETNAMESE_DISHES, 184): Name a Vietnamese dish or drink
- [x] `thai-food` (LIST THAI_DISHES, 332): Name a Thai dish or drink

### Black Ops
- [x] `bo1-gun` (LIST BO1_GUNS, 66 answers): Name a gun from Black Ops 1
- [x] `bo2-gun` (LIST BO2_GUNS, 70 answers): Name a Black Ops 2 gun
- [x] `bo1-perk` (LIST BO1_PERKS, 15 answers): Name a Black Ops 1 perk
- [x] `bo1-killstreak` (LIST BO1_KILLSTREAKS, 15 answers): Name a Black Ops 1 killstreak
- [x] `bo2-scorestreak` (LIST BO2_SCORESTREAKS, 22 answers): Name a Black Ops 2 scorestreak
- [x] `bo1-map` (LIST BO1_MAPS, 26 answers): Name a Black Ops 1 map
- [x] `bo2-map` (LIST BO2_MAPS, 31 answers): Name a Black Ops 2 map
- [x] `bo-zombies-map` (LIST BO_ZOMBIES_MAPS, 61 answers): Name a Black Ops Zombies map
- [x] `zombies-perk` (LIST ZOMBIES_PERKS, 33 answers): Name a Zombies perk
- [x] `wonder-weapon` (LIST WONDER_WEAPONS, 95 answers): Name a Zombies Wonder Weapon

### Christmas
- [x] `santa-reindeer` (HAND, 19 answers): Name one of Santa's reindeer

### Cooking
- [x] `egg-cook` (HAND, 44 answers): Name a way to cook an egg
- [x] `spice-herb` (LIST SPICES_AND_HERBS, 240 answers): Name a spice or herb
- [x] `pasta-shape` (LIST PASTA_SHAPES, 182 answers): Name a type of pasta
- [x] `japanese-food` (LIST JAPANESE_DISHES, 238 answers): Name a Japanese food or drink
- [x] `korean-food` (LIST KOREAN_DISHES, 153 answers): Name a Korean food or drink
- [x] `kitchen-tool` (LIST KITCHEN_UTENSILS, 192 answers): Name a kitchen tool or utensil

### D&D
- [x] `dnd-spell` (LIST DND_SPELLS, 3790 answers): Name a D&D spell
- [x] `dnd-monster` (LIST DND_MONSTERS, 3287 answers): Name a D&D monster
- [x] `dnd-class` (HAND, 14 answers): Name a D&D class
- [x] `dnd-sea-monster` (HAND, 23 answers): Name a D&D monster that lives in water
- [x] `dnd-condition` (HAND, 15 answers): Name a D&D condition
- [x] `dnd-damage-type` (HAND, 13 answers): Name a D&D damage type

### Deadlock
- [x] `deadlock-hero` (LIST DEADLOCK_HEROES, 44 answers): Name a Deadlock hero

### Decor
- [x] `wall-decor` (HAND, 54 answers): Name something people hang on a wall

### Destiny 2
- [x] `destiny-raid` (HAND, 16 answers): Name a Destiny raid
- [x] `destiny-exotic` (LIST DESTINY_EXOTICS, 166 answers): Name a Destiny exotic weapon
- [x] `destiny-super` (HAND, 27 answers): Name a Destiny 2 Super
- [x] `destiny-subclass` (HAND, 24 answers): Name a Destiny subclass
- [x] `destiny-raid-boss` (HAND, 42 answers): Name a Destiny raid boss
- [x] `destiny-dungeon` (HAND, 11 answers): Name a Destiny 2 dungeon

### Food
- [ ] `wendys-menu` (HAND, 38 answers): Name something Wendy's sells (or sold)
- [ ] `burger-chain` (HAND, 37 answers): Name a burger chain
- [ ] `bbq-meat` (HAND, 26 answers): Name a BBQ meat or cut
- [ ] `frosty-flavour` (HAND, 17 answers): Name a Frosty flavour
- [x] `cheese` (LIST CHEESES, 1,218 answers): Name a cheese
- [x] `cocktail` (LIST COCKTAILS, 608 answers): Name a cocktail
- [x] `bread` (LIST BREADS, 1,012 answers): Name a type of bread
- [ ] `canadian-food` (HAND, 43 answers): Name a Canadian food
- [ ] `pizza-topping` (HAND, 50 answers): Name a pizza topping

### Games
- [x] `poker-hand` (HAND, 11 answers): Name a poker hand
- [x] `board-game` (LIST BOARD_GAMES, 3,148 answers): Name a board game
- [x] `game-console` (LIST CONSOLES, 836 answers): Name a video game console
- [x] `nintendo-game` (LIST NINTENDO_GAMES, 1,026 answers): Name a Nintendo game
- [x] `valve-game` (LIST VALVE_GAMES, 54 answers): Name a Valve game
- [x] `video-game` (LIST VIDEO_GAMES, 225,640 answers): Name a video game
- [x] `cod-game` (HAND, 28 answers): Name a Call of Duty game
- [x] `zelda-game` (HAND, 28 answers): Name a Legend of Zelda game
- [x] `gta-game` (HAND, 17 answers): Name a Grand Theft Auto game
- [x] `minecraft-mob` (LIST MINECRAFT_MOBS, 138 answers): Name a Minecraft mob
- [x] `halo-game` (LIST HALO_GAMES, 21 answers): Name a released Halo video game
- [x] `assassins-creed-game` (LIST ASSASSINS_CREED_GAMES, 34 answers): Name an Assassin's Creed video game
- [x] `elder-scrolls-game` (LIST ELDER_SCROLLS_GAMES, 22 answers): Name an Elder Scrolls video game
- [x] `chess-opening` (LIST CHESS_OPENINGS, 2137 answers): Name a chess opening
- [ ] `game-rank` (HAND, 28 answers): Name a ranked tier in a game the boys play

### Halo Reach
- [x] `reach-weapon` (LIST REACH_WEAPONS, 46 answers): Name a Halo Reach weapon
- [x] `reach-map` (LIST REACH_MAPS, 35 answers): Name a Halo Reach map
- [x] `reach-vehicle` (LIST REACH_VEHICLES, 30 answers): Name a vehicle you can drive in Halo Reach

### Mario Kart
- [x] `mkwii-track` (LIST MKWII_TRACKS, 32 answers): Name a Mario Kart Wii track
- [x] `mk-item` (LIST MK_ITEMS, 54 answers): Name a Mario Kart item
- [x] `mk8-driver` (LIST MK8D_DRIVERS, 50 answers): Name a Mario Kart 8 Deluxe driver
- [x] `mk-cup` (LIST MK_CUPS, 27 answers): Name a Mario Kart cup

### Myths
- [x] `greek-god` (LIST GREEK_GODS, 915 answers): Name a Greek god or goddess
- [x] `norse-god` (LIST NORSE_GODS, 76 answers): Name a Norse god or goddess

### PlateUp!
- [x] `plateup-dish` (HAND, 15 answers): Name a main dish in PlateUp!

### Pokémon
- [x] `pokemon-type` (HAND, 21 answers): Name a Pokémon type
- [x] `pokemon-starter` (HAND, 31 answers): Name a starter Pokémon
- [x] `pokemon-legendary` (LIST POKEMON_LEGENDARY, 94 answers): Name a Legendary Pokémon
- [x] `ash-kanto-pokemon` (HAND, 14 answers): Name a Pokémon Ash owned in Kanto
- [x] `pokemon-region` (HAND, 34 answers): Name a Pokémon region
- [x] `pokemon-any` (LIST POKEMON, 1024 answers): Name a Pokémon
- [x] `pokemon-gen1` (LIST POKEMON_GEN1, 150 answers): Name one of the first 151 Pokémon
- [x] `pokemon-fire` (LIST POKEMON_FIRE, 87 answers): Name a Fire-type Pokémon
- [x] `pokemon-water` (LIST POKEMON_WATER, 159 answers): Name a Water-type Pokémon
- [x] `pokemon-grass` (LIST POKEMON_GRASS, 130 answers): Name a Grass-type Pokémon
- [x] `pokemon-electric` (LIST POKEMON_ELECTRIC, 73 answers): Name an Electric-type Pokémon
- [x] `pokemon-psychic` (LIST POKEMON_PSYCHIC, 109 answers): Name a Psychic-type Pokémon
- [x] `pokemon-ghost` (LIST POKEMON_GHOST, 74 answers): Name a Ghost-type Pokémon
- [x] `pokemon-dragon` (LIST POKEMON_DRAGON, 76 answers): Name a Dragon-type Pokémon
- [x] `pokemon-bug` (LIST POKEMON_BUG, 92 answers): Name a Bug-type Pokémon
- [x] `pokemon-fairy` (LIST POKEMON_FAIRY, 70 answers): Name a Fairy-type Pokémon
- [x] `pokemon-steel` (LIST POKEMON_STEEL, 79 answers): Name a Steel-type Pokémon
- [x] `pokemon-ice` (LIST POKEMON_ICE, 58 answers): Name an Ice-type Pokémon
- [x] `pokemon-rock` (LIST POKEMON_ROCK, 78 answers): Name a Rock-type Pokémon
- [x] `pokemon-ground` (LIST POKEMON_GROUND, 77 answers): Name a Ground-type Pokémon
- [x] `pokemon-fighting` (LIST POKEMON_FIGHTING, 84 answers): Name a Fighting-type Pokémon
- [x] `pokemon-poison` (LIST POKEMON_POISON, 86 answers): Name a Poison-type Pokémon
- [x] `pokemon-dark` (LIST POKEMON_DARK, 82 answers): Name a Dark-type Pokémon
- [x] `pokemon-normal` (LIST POKEMON_NORMAL, 133 answers): Name a Normal-type Pokémon
- [x] `pokemon-flying` (LIST POKEMON_FLYING, 113 answers): Name a Flying-type Pokémon
- [x] `pokemon-gen2` (LIST POKEMON_GEN2, 100 answers): Name a Gen 2 Pokémon
- [x] `pokemon-gen3` (LIST POKEMON_GEN3, 135 answers): Name a Gen 3 Pokémon
- [x] `pokemon-gen4` (LIST POKEMON_GEN4, 107 answers): Name a Gen 4 Pokémon
- [x] `pokemon-move` (LIST POKEMON_MOVES, 902 answers): Name a Pokémon move
- [x] `pokemon-ability` (LIST POKEMON_ABILITIES, 314 answers): Name a Pokémon ability
- [x] `poke-ball` (LIST POKE_BALLS, 37 answers): Name a type of Poké Ball
- [x] `pokemon-professor` (HAND, 58 answers): Name a Pokémon professor
- [x] `pokemon-gen5` (LIST POKEMON_GEN5, 156 answers): Name a Gen 5 Pokémon
- [x] `pokemon-gen6` (LIST POKEMON_GEN6, 72 answers): Name a Gen 6 Pokémon
- [x] `pokemon-gen7` (LIST POKEMON_GEN7, 88 answers): Name a Gen 7 Pokémon
- [x] `pokemon-gen8` (LIST POKEMON_GEN8, 96 answers): Name a Gen 8 Pokémon
- [x] `pokemon-gen9` (LIST POKEMON_GEN9, 120 answers): Name a Gen 9 Pokémon
- [x] `pokemon-game` (HAND, 41 answers): Name a main-series Pokémon game

### Rainbow Six Siege
- [x] `siege-map` (HAND, 31 answers): Name a Rainbow Six Siege map
- [x] `siege-operator` (LIST SIEGE_OPERATORS, 79 answers): Name a Rainbow Six Siege operator
- [x] `siege-season` (HAND, 44 answers): Name a Rainbow Six Siege season
- [x] `siege-op-country` (HAND, 43 answers): Name a country a Siege operator is from

### Smash Bros
- [x] `smash-fighter` (HAND, 90 answers): Name a Smash Ultimate fighter
- [x] `smash-item` (HAND, 87 answers): Name a Smash Ultimate item
- [x] `smash-assist-trophy` (HAND, 59 answers): Name a Smash Ultimate Assist Trophy
- [x] `smash-pokeball` (HAND, 55 answers): Name a Pokémon that pops out of a Poké Ball in Smash Ultimate

## Lane: open (74 still to do)

### BABYMONSTER
- [x] `babymonster-member` (HAND, 6 answers): Name a BABYMONSTER member who isn't Asa
- [x] `babymonster-song` (HAND, 26 answers): Name a BABYMONSTER song

### Blue Jays
- [x] `jays-player` (LIST BLUE_JAYS_PLAYERS, 1004 answers): Name a Toronto Blue Jays player (any era)
- [x] `jays-playoff-foe` (HAND, 13 answers): Name a team the Jays played in the playoffs
- [x] `jays-30-homers` (HAND, 27 answers): Name a Blue Jay who hit 30 home runs in a season

### Canada
- [x] `canada-pm` (LIST CANADA_PMS, 24 answers): Name a Canadian prime minister

### F1
- [x] `f1-winner` (LIST F1_GP_WINNERS, 14 answers): Name an F1 driver who won a race since 2019
- [x] `f1-team` (LIST F1_CONSTRUCTORS, 17 answers): Name an F1 team since 2019
- [x] `f1-circuit` (LIST F1_CIRCUITS, 33 answers): Name a track F1 has raced on since 2019
- [x] `f1-flag` (HAND, 13 answers): Name a flag in F1
- [x] `f1-tyre` (HAND, 19 answers): Name an F1 tyre
- [x] `f1-driver` (LIST F1_DRIVERS, 42 answers): Name an F1 driver since 2019
- [x] `f1-pole` (HAND, 15 answers): Name an F1 driver who took pole since 2019
- [x] `f1-grand-prix` (HAND, 37 answers): Name an F1 Grand Prix since 2019
- [x] `f1-driver-country` (HAND, 21 answers): Name a country an F1 driver is from
- [ ] `f1-team-principal` (HAND, 28 answers): Name an F1 team principal since 2019

### K-pop
- [x] `japanese-idol` (LIST KPOP_JAPANESE, 62 answers): Name a Japanese K-pop girl idol
- [x] `katseye-meovv-member` (HAND, 11 answers): Name a KATSEYE or MEOVV member
- [x] `kpop-girl-group` (LIST KPOP_GIRL_GROUPS, 248 answers): Name a K-pop girl group
- [ ] `yg-artist` (HAND, 66 answers): Name a YG Entertainment artist
- [x] `twice-single` (HAND, 53 answers): Name a TWICE single
- [x] `kpop-idol` (LIST KPOP_IDOLS, 816 answers): Name a K-pop girl group member

### MLB
- [x] `mlb-team` (LIST MLB_TEAMS, 30 answers): Name an MLB team
- [x] `world-series-mvp` (HAND, 70 answers): Name a World Series MVP
- [x] `cy-young` (HAND, 90 answers): Name a Cy Young winner

### NBA
- [x] `nba-team` (LIST NBA_TEAMS, 31 answers): Name an NBA team
- [x] `nba-player` (LIST NBA_PLAYERS, 4223 answers): Name an NBA player, ever
- [x] `raptors-player` (LIST RAPTORS_PLAYERS, 308 answers): Name a Toronto Raptors player, ever
- [x] `nba-mvp` (HAND, 37 answers): Name an NBA MVP
- [x] `nba-finals-mvp` (HAND, 37 answers): Name an NBA Finals MVP
- [x] `canadian-nba` (HAND, 72 answers): Name a Canadian who played in the NBA

### NFL
- [x] `nfl-team` (LIST NFL_TEAMS, 32 answers): Name an NFL team
- [x] `nfl-qb` (LIST NFL_QUARTERBACKS, 1424 answers): Name an NFL quarterback, ever
- [x] `super-bowl-mvp` (HAND, 50 answers): Name a Super Bowl MVP

### NHL
- [x] `nhl-team` (LIST NHL_TEAMS, 32 answers): Name an NHL team
- [x] `nhl-award` (HAND, 29 answers): Name an NHL trophy or award
- [x] `hockey-penalty` (LIST HOCKEY_PENALTIES, 113 answers): Name a hockey penalty
- [x] `hockey-slang` (LIST HOCKEY_TERMS, 239 answers): Name a piece of hockey slang
- [ ] `nhl-mascot` (HAND, 50 answers): Name an NHL mascot
- [ ] `hockey-gear` (HAND, 30 answers): Name a piece of hockey gear
- [x] `nhl-gone-team` (HAND, 20 answers): Name an NHL team that's gone
- [x] `leafs-player` (LIST LEAFS_PLAYERS, 1110 answers): Name a Toronto Maple Leafs player, ever
- [x] `nhl-goalie` (LIST NHL_GOALIES, 902 answers): Name an NHL goalie, ever
- [x] `nhl-player-ever` (LIST NHL_PLAYERS, 8773 answers): Name an NHL player, ever
- [x] `canadiens-player` (LIST CANADIENS_PLAYERS, 952 answers): Name a Montreal Canadiens player, ever
- [x] `oilers-player` (LIST OILERS_PLAYERS, 650 answers): Name an Edmonton Oilers player, ever
- [x] `canucks-player` (LIST CANUCKS_PLAYERS, 721 answers): Name a Vancouver Canucks player, ever
- [x] `flames-player` (LIST FLAMES_PLAYERS, 691 answers): Name a Calgary Flames player, ever
- [x] `bruins-player` (LIST BRUINS_PLAYERS, 1097 answers): Name a Boston Bruins player, ever
- [x] `penguins-player` (LIST PENGUINS_PLAYERS, 825 answers): Name a Pittsburgh Penguins player, ever
- [x] `rangers-player` (LIST RANGERS_PLAYERS, 1162 answers): Name a New York Rangers player, ever
- [x] `blackhawks-player` (LIST BLACKHAWKS_PLAYERS, 1051 answers): Name a Chicago Blackhawks player, ever
- [x] `red-wings-player` (LIST RED_WINGS_PLAYERS, 1028 answers): Name a Detroit Red Wings player, ever
- [x] `jets-player` (LIST JETS_PLAYERS, 600 answers): Name a Winnipeg Jets player, ever
- [x] `capitals-player` (LIST CAPITALS_PLAYERS, 628 answers): Name a Washington Capitals player, ever
- [x] `flyers-player` (LIST FLYERS_PLAYERS, 719 answers): Name a Philadelphia Flyers player, ever
- [x] `avalanche-player` (LIST AVALANCHE_PLAYERS, 657 answers): Name a Colorado Avalanche or Quebec Nordiques player
- [x] `lightning-player` (LIST LIGHTNING_PLAYERS, 486 answers): Name a Tampa Bay Lightning player, ever
- [x] `golden-knights-player` (LIST GOLDEN_KNIGHTS_PLAYERS, 123 answers): Name a Vegas Golden Knights player, ever
- [x] `sabres-player` (LIST SABRES_PLAYERS, 596 answers): Name a Buffalo Sabres player, ever
- [x] `kings-player` (LIST KINGS_PLAYERS, 729 answers): Name a Los Angeles Kings player, ever
- [x] `islanders-player` (LIST ISLANDERS_PLAYERS, 622 answers): Name a New York Islanders player, ever
- [x] `devils-player` (LIST DEVILS_PLAYERS, 661 answers): Name a New Jersey Devils player, ever
- [x] `hurricanes-player` (LIST HURRICANES_PLAYERS, 608 answers): Name a Carolina Hurricanes or Hartford Whalers player
- [x] `stars-player` (LIST STARS_PLAYERS, 732 answers): Name a Dallas Stars or Minnesota North Stars player
- [x] `blues-player` (LIST BLUES_PLAYERS, 744 answers): Name a St. Louis Blues player, ever
- [x] `panthers-player` (LIST PANTHERS_PLAYERS, 492 answers): Name a Florida Panthers player, ever
- [x] `sharks-player` (LIST SHARKS_PLAYERS, 475 answers): Name a San Jose Sharks player, ever
- [x] `ducks-player` (LIST DUCKS_PLAYERS, 485 answers): Name an Anaheim Ducks player, ever
- [x] `predators-player` (LIST PREDATORS_PLAYERS, 385 answers): Name a Nashville Predators player, ever
- [x] `wild-player` (LIST WILD_PLAYERS, 347 answers): Name a Minnesota Wild player, ever
- [x] `kraken-player` (LIST KRAKEN_PLAYERS, 83 answers): Name a Seattle Kraken player, ever
- [ ] `ice-throw` (HAND, 14 answers): Name something hockey fans throw on the ice
- [x] `stanley-cup-winner` (HAND, 36 answers): Name a team that has won the Stanley Cup
- [x] `nhl-gm` (HAND, 32 answers): Name a current NHL general manager
- [x] `ottawa-born-nhl` (LIST OTTAWA_BORN_NHL, 194 answers): Name an NHL player born in Ottawa
- [x] `calder-winner` (HAND, 93 answers): Name a Calder Trophy winner
- [x] `norris-winner` (HAND, 34 answers): Name a Norris Trophy winner
- [x] `nhl-500-goals` (HAND, 50 answers): Name an NHL player with 500 career goals
- [x] `vezina-winner` (HAND, 60 answers): Name a Vezina Trophy winner
- [x] `first-overall-pick` (HAND, 64 answers): Name a #1 overall NHL draft pick
- [x] `goalie-goal` (HAND, 19 answers): Name an NHL goalie who scored a goal
- [x] `nhl-1000-points` (HAND, 104 answers): Name an NHL player with 1,000 career points
- [x] `nhl-arena` (LIST NHL_ARENAS, 85 answers): Name an NHL arena
- [x] `presidents-trophy` (HAND, 19 answers): Name a team that won the Presidents' Trophy
- [x] `conn-smythe` (HAND, 54 answers): Name a Conn Smythe Trophy winner
- [x] `hart-winner` (HAND, 63 answers): Name a Hart Trophy winner
- [ ] `ea-nhl-cover` (HAND, 89 answers): Name a player on an EA NHL game cover
- [x] `nhl-moved-team` (HAND, 12 answers): Name an NHL team that moved to a new city
- [x] `nhl-50-goals` (HAND, 102 answers): Name an NHL player who scored 50 goals in a season
- [x] `nhl-same-initials` (LIST NHL_SAME_INITIALS, 540 answers): Name an NHL player whose first and last names start with the same letter

### Ottawa
- [x] `ottawa-neighbourhood` (LIST OTTAWA_NEIGHBOURHOODS, 336 answers): Name an Ottawa neighbourhood
- [x] `ottawa-landmark` (HAND, 58 answers): Name an Ottawa landmark or attraction
- [x] `o-train-station` (LIST OTTAWA_O_TRAIN_STATIONS, 41 answers): Name an O-Train station
- [ ] `beavertails-flavour` (HAND, 14 answers): Name a BeaverTails flavour
- [ ] `ottawa-sports-team` (HAND, 36 answers): Name an Ottawa sports team, ever

### Senators
- [x] `sens-player` (LIST SENATORS_PLAYERS, 484 answers): Name an Ottawa Senators player (1992 to now)
- [x] `sens-captain` (LIST SENATORS_CAPTAINS, 11 names): Name a Senators captain
- [x] `sens-coach-gm` (LIST SENATORS_COACHES_AND_GMS, 22 names): Name a Senators head coach or GM
- [ ] `sens-nickname` (HAND, 12 answers): Name a Sens nickname from our chat
- [x] `sens-playoff-foe` (LIST SENATORS_PLAYOFF_OPPONENTS, 13 names): Name a team the Sens played in the playoffs
- [x] `sens-goalie` (LIST SENATORS_GOALIES, 53 answers): Name a Senators goalie, ever
- [x] `sens-first-rounder` (HAND, 39 answers): Name a Senators first-round draft pick
- [x] `sens-30-goals` (HAND, 13 answers): Name a Senator who scored 30 goals in a season
- [x] `sens-birth-country` (LIST SENATORS_BIRTH_COUNTRIES, 20 countries): Name a country a Senator was born in

### Sports
- [x] `team-colour` (LIST PRO_TEAM_COLOURS, 16 answers): Name a pro team with a colour in its name
- [x] `team-no-s` (LIST PRO_TEAMS_WITHOUT_S, 11 answers): Name a team whose name doesn't end in S

### Superheroes
- [x] `marvel-character` (LIST MARVEL_CHARACTERS, 550 answers): Name a Marvel character
- [x] `dc-character` (LIST DC_CHARACTERS, 368 answers): Name a DC character

### Swimming
- [x] `swim-event` (LIST SWIM_EVENTS, 37 answers): Name an Olympic swimming event
- [x] `famous-swimmer` (LIST SWIMMERS, 7774 answers): Name a competitive swimmer
- [ ] `swim-stroke` (HAND, 31 answers): Name a swimming stroke

### aespa
- [x] `aespa-song` (LIST AESPA_SONGS, 91 answers): Name an aespa song

## Lane: claude (private: Friend Group / Our Campaign)

### Friend Group
- [ ] `group-games` (HAND, 12 answers): Name a game the group has played together
- [ ] `game-night-round` (HAND, 9 answers): Name a round from our game show nights
- [ ] `wheel-of-fun` (HAND, 7 answers): Name a Wheel of Fun punishment
- [ ] `raid-late-excuse` (HAND, 19 answers): Name an excuse for being late to raid night
- [ ] `matt-catchphrase` (HAND, 13 answers): Name something you always type on Discord
- [ ] `alex-catchphrase` (HAND, 20 answers): Name something Alex always says
- [ ] `discord-emote` (HAND, 40 answers): Name an emote from our Discord
- [ ] `fantasy-baseball-team` (HAND, 8 answers): Name a team from our 2023 fantasy baseball league
- [ ] `matt-main` (HAND, 18 answers): Name a character the boys caught you maining
- [ ] `matt-roast` (HAND, 14 answers): Name something the boys roast you for
- [ ] `group-restaurant` (HAND, 31 answers): Name a restaurant from our Discord
- [ ] `group-copypasta` (HAND, 8 answers): Name a copypasta from our Discord
- [ ] `f1-nickname` (HAND, 8 answers): Name a nickname the boys gave an F1 driver
- [ ] `alex-banned` (HAND, 12 answers): Name something Alex has banned
- [ ] `its-over` (HAND, 11 answers): It's ___over! Name one of the boys' doom words
- [ ] `hockey-roast-name` (HAND, 12 answers): Name a hockey guy the boys gave a roast name
- [ ] `dead-game` (HAND, 10 answers): Name a game the boys called a "dead game"
- [ ] `big-smoke-order` (HAND, 7 answers): Name something in Big Smoke's order
- [ ] `drinking-game` (HAND, 16 answers): Name a rule from the boys' drinking games
- [ ] `apex-club` (HAND, 11 answers): Name an Apex club name the boys pitched
- [ ] `alex-cat-name` (HAND, 12 answers): Alex got a cat. Name a name the boys pitched for her
- [ ] `merry-christmas` (HAND, 10 answers): How do the boys say Merry Christmas?
- [ ] `alex-title` (HAND, 7 answers): Name a title Alex gave himself
- [ ] `paolo-nickname` (HAND, 7 answers): Name a nickname for Paolo
- [ ] `josh-nickname` (HAND, 8 answers): Name something the boys call Josh
- [ ] `group-energy-drink` (HAND, 10 answers): Name an energy drink from our Discord
- [ ] `send-him-away` (HAND, 10 answers): Where do the boys send a bad player?
- [ ] `fight-tier-list` (HAND, 11 answers): Alex ranked the boys by who'd win a fight. Name someone on his list
- [ ] `halifax-moment` (HAND, 31 answers): Name a moment from the Halifax trip
- [ ] `discord-name` (HAND, 29 answers): Name a Discord name from Lijiang Tower
- [ ] `bingo-2025` (HAND, 25 answers): Name a square on the boys' 2025 bingo card
- [ ] `discord-channel` (HAND, 24 answers): Name a channel in our Discord
- [ ] `discord-bot` (HAND, 21 answers): Name a bot from our Discord
- [ ] `berke-roast` (HAND, 11 answers): Name something the boys roast Berke for
- [ ] `hockey-insider` (HAND, 14 answers): Name a hockey reporter the boys quote in the chat

### Our Campaign
- [ ] `dnd-time-spell` (HAND, 12 answers): Name a D&D spell that messes with time
- [ ] `infinity-blade` (HAND, 17 answers): Name something from the Infinity Blade games
- [ ] `campaign-party` (HAND, 6 answers): Name a member of our D&D party
- [ ] `garrick-spell` (HAND, 6 answers): Name a spell Garrick has cast
- [ ] `campaign-npc` (HAND, 31 answers): Name an NPC from our D&D campaign
- [ ] `campaign-running-joke` (HAND, 9 answers): Name a running joke from our D&D campaign
- [ ] `matt-dm-item` (HAND, 23 answers): Name a magic item from Matt's D&D campaign
- [ ] `matt-meme-shop` (HAND, 17 answers): Name an item from your Halloween D&D shop
- [ ] `alex-tavern-menu` (HAND, 40 answers): Name something on the menu at Alex's D&D tavern
- [ ] `campaign-character-any` (HAND, 20 answers): Name a D&D character from any of our campaigns
- [ ] `campaign-place` (HAND, 19 answers): Name a place from our D&D campaign
- [ ] `campaign-creature` (HAND, 17 answers): Name a monster from our D&D campaign
- [ ] `campaign-item` (HAND, 14 answers): Name an item from our D&D campaign
- [ ] `campaign-faction` (HAND, 9 answers): Name a faction from our D&D campaign
