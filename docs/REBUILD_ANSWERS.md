# Rebuild every answer list from real data

James's rule (2026-12-13): **no prompt may accept only answers Claude typed from memory.** Every prompt's accepted answers
come from a fetched, complete source: official API, purpose-built database, the game's fan wiki categories, Liquipedia,
league stats APIs. Hand answers in prompts.ts only tier the famous head, add aliases/nicknames, notes and fun facts.

## Method (per prompt)
1. Find the complete source (fan wiki category via its MediaWiki API, official API, Liquipedia/Leaguepedia, NHL/MLB/Jolpica APIs).
2. Write a source in `scripts/sources/<topic>.mjs` (see `cod.mjs`: `category(cat, host)` from scripts/lib.mjs, return
   `{ source, method, tiers: { "deep-cut": names }, aliases }`). Build it: `node scripts/build-data.mjs --write NAME`.
3. In prompts.ts set `alsoValid: "NAME"` and `headByHand: true` (unless the source has real popularity data); widen
   `hint`/`rules` if the prompt text allows more than they said. Keep the hand answers (they tier the head).
4. Add every form, variant, nickname and alias a fan would type (aliases in the source or `listAliases`).
5. `npm test`. A golden 'should reject' that the source now accepts was wrong: move it to accept. Then commit + push.

Done: Pokémon type/gen lists (all forms), video games (Steam + Wikidata), K-pop idols, Call of Duty (cod.mjs), Discord bots.

## Still hand-only (154 prompts)

### Apex Legends
- [ ] `apex-legend` (28 answers): Name an Apex Legends legend
- [ ] `apex-map` (34 answers): Name an Apex Legends map
- [ ] `apex-gun` (31 answers): Name an Apex Legends gun

### Asian Food
- [ ] `dim-sum` (36 answers): Name a dim sum dish
- [ ] `vietnamese-food` (30 answers): Name a Vietnamese dish or drink
- [ ] `thai-food` (41 answers): Name a Thai dish or drink

### BABYMONSTER
- [ ] `babymonster-member` (6 answers): Name a BABYMONSTER member who isn't Asa
- [ ] `babymonster-song` (26 answers): Name a BABYMONSTER song

### Battlegrounds
- [ ] `hsbg-minion-type` (11 answers): Name a minion type in Hearthstone Battlegrounds

### Blizzard
- [ ] `blizzard-game` (43 answers): Name a Blizzard game

### Blue Jays
- [ ] `jays-playoff-foe` (13 answers): Name a team the Jays played in the playoffs
- [ ] `jays-30-homers` (27 answers): Name a Blue Jay who hit 30 home runs in a season

### Caedrel
- [ ] `caedrel-team` (15 answers): Name a team Caedrel played for

### Christmas
- [ ] `santa-reindeer` (19 answers): Name one of Santa's reindeer

### Cooking
- [ ] `egg-cook` (44 answers): Name a way to cook an egg

### Cybersecurity
- [ ] `famous-hack` (84 answers): Name a famous hack or cyberattack
- [ ] `cyberattack-type` (84 answers): Name a type of cyberattack

### D&D
- [ ] `dnd-class` (14 answers): Name a D&D class
- [ ] `dnd-sea-monster` (23 answers): Name a D&D monster that lives in water
- [ ] `dnd-condition` (15 answers): Name a D&D condition
- [ ] `dnd-damage-type` (13 answers): Name a D&D damage type

### Decor
- [ ] `wall-decor` (54 answers): Name something people hang on a wall

### Destiny 2
- [ ] `destiny-raid` (16 answers): Name a Destiny raid
- [ ] `destiny-super` (27 answers): Name a Destiny 2 Super
- [ ] `destiny-subclass` (24 answers): Name a Destiny subclass
- [ ] `destiny-raid-boss` (42 answers): Name a Destiny raid boss
- [ ] `destiny-dungeon` (11 answers): Name a Destiny 2 dungeon

### F1
- [ ] `f1-flag` (13 answers): Name a flag in F1
- [ ] `f1-tyre` (12 answers): Name an F1 tyre
- [ ] `f1-pole` (15 answers): Name an F1 driver who took pole since 2019
- [ ] `f1-grand-prix` (37 answers): Name an F1 Grand Prix since 2019
- [ ] `f1-driver-country` (21 answers): Name a country an F1 driver is from
- [ ] `f1-team-principal` (28 answers): Name an F1 team principal since 2019

### Food
- [ ] `wendys-menu` (38 answers): Name something Wendy's sells (or sold)
- [ ] `burger-chain` (37 answers): Name a burger chain
- [ ] `bbq-meat` (26 answers): Name a BBQ meat or cut
- [ ] `frosty-flavour` (17 answers): Name a Frosty flavour
- [ ] `canadian-food` (43 answers): Name a Canadian food
- [ ] `pizza-topping` (50 answers): Name a pizza topping

### Games
- [ ] `poker-hand` (11 answers): Name a poker hand
- [ ] `cod-game` (28 answers): Name a Call of Duty game
- [ ] `zelda-game` (28 answers): Name a Legend of Zelda game
- [ ] `gta-game` (17 answers): Name a Grand Theft Auto game
- [ ] `halo-game` (17 answers): Name a Halo game
- [ ] `assassins-creed-game` (25 answers): Name an Assassin's Creed game
- [ ] `elder-scrolls-game` (13 answers): Name an Elder Scrolls game
- [ ] `game-rank` (28 answers): Name a ranked tier in a game the boys play

### Halo Reach
- [ ] `reach-weapon` (28 answers): Name a Halo Reach weapon
- [ ] `reach-map` (35 answers): Name a Halo Reach map
- [ ] `reach-vehicle` (18 answers): Name a vehicle you can drive in Halo Reach

### Hearthstone
- [ ] `hearthstone-class` (11 answers): Name a Hearthstone class
- [ ] `hs-classic-legendary` (36 answers): Name a legendary from Hearthstone's Classic set

### K-pop
- [ ] `katseye-meovv-member` (11 answers): Name a KATSEYE or MEOVV member
- [ ] `yg-artist` (66 answers): Name a YG Entertainment artist
- [ ] `twice-single` (53 answers): Name a TWICE single

### League of Legends
- [ ] `lol-yordle` (15 answers): Name a yordle champion in League
- [ ] `lol-region` (18 answers): Name a region of Runeterra
- [ ] `lol-summoner-spell` (22 answers): Name a League summoner spell
- [ ] `lol-keystone` (21 answers): Name a keystone rune in League
- [ ] `lol-epic-monster` (12 answers): Name an epic monster on Summoner's Rift
- [ ] `lol-no-mana` (28 answers): Name a League champion who doesn't use mana
- [ ] `lol-game-mode` (40 answers): Name a League of Legends game mode
- [ ] `worlds-anthem` (13 answers): Name a League Worlds anthem
- [ ] `lol-champ-two-part-name` (19 answers): Name a League champion with a space or an apostrophe in their name

### LoL Esports
- [ ] `worlds-winner` (11 answers): Name a team that won League Worlds
- [ ] `esports-org` (115 answers): Name an esports organization
- [ ] `worlds-finals-mvp` (13 answers): Name a Worlds Finals MVP
- [ ] `worlds-multi-champ` (11 answers): Name a player who won Worlds 2+ times
- [ ] `beat-t1-worlds` (23 answers): Name a team that beat T1 in a Worlds game
- [ ] `worlds-final-city` (13 answers): Name a city that hosted a Worlds final
- [ ] `worlds-final-loser` (14 answers): Name a team that LOST a Worlds final
- [ ] `faker-worlds-champ` (37 answers): Name a champion Faker played at Worlds
- [ ] `worlds-pentakill` (19 answers): Name a player who got a pentakill at Worlds
- [ ] `msi-finalist` (12 answers): Name a team that played in an MSI final

### MLB
- [ ] `world-series-mvp` (70 answers): Name a World Series MVP
- [ ] `cy-young` (90 answers): Name a Cy Young winner

### Mario Kart
- [ ] `mkwii-track` (32 answers): Name a Mario Kart Wii track
- [ ] `mk-item` (54 answers): Name a Mario Kart item
- [ ] `mk8-driver` (49 answers): Name a Mario Kart 8 Deluxe driver
- [ ] `mk-cup` (27 answers): Name a Mario Kart cup

### NBA
- [ ] `nba-mvp` (37 answers): Name an NBA MVP
- [ ] `nba-finals-mvp` (37 answers): Name an NBA Finals MVP
- [ ] `canadian-nba` (72 answers): Name a Canadian who played in the NBA

### NFL
- [ ] `super-bowl-mvp` (50 answers): Name a Super Bowl MVP

### NHL
- [ ] `nhl-award` (29 answers): Name an NHL trophy or award
- [ ] `hockey-penalty` (50 answers): Name a hockey penalty
- [ ] `nhl-mascot` (50 answers): Name an NHL mascot
- [ ] `hockey-gear` (30 answers): Name a piece of hockey gear
- [ ] `nhl-gone-team` (20 answers): Name an NHL team that's gone
- [ ] `ice-throw` (14 answers): Name something hockey fans throw on the ice
- [ ] `stanley-cup-winner` (36 answers): Name a team that has won the Stanley Cup
- [ ] `nhl-gm` (32 answers): Name a current NHL general manager
- [ ] `calder-winner` (93 answers): Name a Calder Trophy winner
- [ ] `norris-winner` (34 answers): Name a Norris Trophy winner
- [ ] `nhl-500-goals` (50 answers): Name an NHL player with 500 career goals
- [ ] `vezina-winner` (60 answers): Name a Vezina Trophy winner
- [ ] `first-overall-pick` (64 answers): Name a #1 overall NHL draft pick
- [ ] `goalie-goal` (19 answers): Name an NHL goalie who scored a goal
- [ ] `nhl-1000-points` (104 answers): Name an NHL player with 1,000 career points
- [ ] `nhl-arena` (85 answers): Name an NHL arena
- [ ] `presidents-trophy` (19 answers): Name a team that won the Presidents' Trophy
- [ ] `conn-smythe` (54 answers): Name a Conn Smythe Trophy winner
- [ ] `hart-winner` (63 answers): Name a Hart Trophy winner
- [ ] `ea-nhl-cover` (89 answers): Name a player on an EA NHL game cover
- [ ] `nhl-moved-team` (12 answers): Name an NHL team that moved to a new city
- [ ] `nhl-50-goals` (102 answers): Name an NHL player who scored 50 goals in a season

### Ottawa
- [ ] `ottawa-landmark` (58 answers): Name an Ottawa landmark or attraction
- [ ] `o-train-station` (41 answers): Name an O-Train station
- [ ] `beavertails-flavour` (14 answers): Name a BeaverTails flavour
- [ ] `ottawa-sports-team` (36 answers): Name an Ottawa sports team, ever

### Overwatch
- [ ] `ow-control-map` (11 answers): Name an Overwatch Control map
- [ ] `ow-game-mode` (12 answers): Name an Overwatch game mode
- [ ] `ow-ultimate` (62 answers): Name an Overwatch ultimate
- [ ] `owl-team` (22 answers): Name an Overwatch League team
- [ ] `ow-hero-country` (27 answers): Name a country an Overwatch hero is from
- [ ] `ow-real-name` (50 answers): Name an Overwatch hero's real name

### PlateUp!
- [ ] `plateup-dish` (14 answers): Name a main dish in PlateUp!

### Pokémon
- [ ] `pokemon-type` (21 answers): Name a Pokémon type
- [ ] `pokemon-starter` (31 answers): Name a starter Pokémon
- [ ] `ash-kanto-pokemon` (14 answers): Name a Pokémon Ash owned in Kanto
- [ ] `pokemon-region` (34 answers): Name a Pokémon region
- [ ] `pokemon-professor` (58 answers): Name a Pokémon professor
- [ ] `pokemon-game` (39 answers): Name a main-series Pokémon game

### Rainbow Six Siege
- [ ] `siege-map` (31 answers): Name a Rainbow Six Siege map
- [ ] `siege-season` (44 answers): Name a Rainbow Six Siege season
- [ ] `siege-op-country` (43 answers): Name a country a Siege operator is from

### Riot
- [ ] `riot-game` (12 answers): Name a game made or published by Riot Games

### Senators
- [ ] `sens-captain` (11 answers): Name a Senators captain
- [ ] `sens-coach-gm` (22 answers): Name a Senators head coach or GM
- [ ] `sens-nickname` (12 answers): Name a Sens nickname from our chat
- [ ] `sens-playoff-foe` (13 answers): Name a team the Sens played in the playoffs
- [ ] `sens-first-rounder` (39 answers): Name a Senators first-round draft pick
- [ ] `sens-30-goals` (13 answers): Name a Senator who scored 30 goals in a season
- [ ] `sens-birth-country` (20 answers): Name a country a Senator was born in

### Smash Bros
- [ ] `smash-fighter` (90 answers): Name a Smash Ultimate fighter
- [ ] `smash-item` (87 answers): Name a Smash Ultimate item
- [ ] `smash-assist-trophy` (59 answers): Name a Smash Ultimate Assist Trophy
- [ ] `smash-pokeball` (55 answers): Name a Pokémon that pops out of a Poké Ball in Smash Ultimate

### Sports
- [ ] `team-colour` (16 answers): Name a pro team with a colour in its name
- [ ] `team-no-s` (11 answers): Name a team whose name doesn't end in S

### StarCraft II
- [ ] `sc2-unit` (66 answers): Name a StarCraft II multiplayer unit

### Streamers
- [ ] `offlinetv-member` (20 answers): Name an OfflineTV member, ever

### Swimming
- [ ] `swim-event` (19 answers): Name an Olympic swimming event
- [ ] `swim-stroke` (31 answers): Name a swimming stroke

### TFT
- [ ] `tft-set` (26 answers): Name a Teamfight Tactics set
- [ ] `tft-bf-sword-item` (11 answers): Name a TFT item made with a B.F. Sword

### TV
- [ ] `office-character` (47 answers): Name a character from The Office (US)
- [ ] `friends-character` (52 answers): Name a character from Friends
- [ ] `spongebob-character` (33 answers): Name a SpongeBob SquarePants character

### Valorant
- [ ] `valorant-agent` (33 answers): Name a Valorant agent
- [ ] `valorant-map` (18 answers): Name a Valorant map
- [ ] `valorant-gun` (20 answers): Name a Valorant gun
- [ ] `valorant-ult` (30 answers): Name a Valorant agent's ultimate
- [ ] `valorant-agent-country` (22 answers): Name a country a Valorant agent is from
