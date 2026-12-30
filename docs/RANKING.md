# Which number ranks which prompt

Every prompt but the friend group's and the campaign's (their points are James's own), as of December 29, 2026: 762 of them.

| | Prompts |
|---|---|
| A number says who is in which tier, new: `node scripts/rank.mjs` | 132 (124 changed, 1224 answers) |
| A number ranked them already (games played, streams, votes, language editions), hand answers on top | 138 |
| Judged by hand, because no number says how well the answers are known | 492 |

## How a number is used
- **First choice: how many people can name it.** JetPunk publishes for its "type them all" quizzes how many players got each answer (`scripts/ranks/recall.mjs`). That is what a prompt asks. Quizzes that give each answer away with a clue of its own don't count.
- **Otherwise** pick rates, times bought, copies sold, page reads (`scripts/ranks/*.json`), or the middle of two numbers.
- A prompt keeps as many answers per tier as it had. A hand-written answer moves one step at most. Two answers that the tries can't tell apart don't swap. The script never moves the 100-point answer (James moved ten of them on December 30, below).
- `scripts/ranks/plan.mjs` says which number ranks which prompt, and names every answer that a person put somewhere else, with the reason.
- Class and school spells keep the hand's order (Hex is a warlock's first spell, whatever is more famous); only the 60 spells that everybody takes come down.

## Not used
- **Sporcle** has the most quizzes of this kind, and its robots.txt shuts out AI readers, Claude's by name. Nothing here comes from there.
- Where a quiz lists its answers by number, or people type whole families, the order is theirs and not fame: Smash, Mario Kart 8, and a few answers pinned in plan.mjs (Mewtwo, Creeper).

## The 100-point answers the numbers questioned
James on the list of 33 that came out of the answer check, December 30, 2026: "Yes to all four" (the points list was one of the four). In ten prompts a Play of the Game that lots of people can name made way for one that few can. The old one pays what its place in the count says:

| Prompt | Was 100 | Pays now | 100 now |
|---|---|---|---|
| deadlock-brawler | Rat King | 10 | Mo & Krill |
| deadlock-marksman | Deadman Danny | 10 | Holliday |
| deadlock-assassin | Apollo | 15 | Mirage |
| ow-new-hero | Jetpack Cat | 10 | Venture |
| ow-tank | Domina | 30 | Mauga |
| ow-low-health | Jetpack Cat | 15 | Freja |
| valorant-launch-agent | Reyna | 10 | Sova |
| dnd-spell | Feather Fall | 60 | Conjure Minor Elementals |
| f1-podium-no-win | Tiago Monteiro | 60 | Roy Salvadori |
| pokemon-game | Pokémon Green | 60 | Pokémon Ultra Sun |

The other 23 lines moved 35 answers one more step (Nunu & Willump 60 to 30 on lol-champ-two-part-name, Overkill 60 to 85 on wonder-weapon). Four Blue Jays from the 80s (Tony Fernández, George Bell, Lloyd Moseby, Jesse Barfield) stay at 85: the games say otherwise, but that was long before this group watched. Close calls stay where they are.

## Every category

### Deadlock (tier 1): 29
- New, by quiz: deadlock-heroes, deadlock-heroes-late-2026 and deadlock-heroes: deadlock-hero (20), deadlock-woman (13), deadlock-new-hero (13), deadlock-brawler (4), deadlock-marksman (2), deadlock-assassin (2), deadlock-mystic (6), deadlock-healer (0), deadlock-first-hero (10)
- New, by deadlock-items: deadlock-weapon-item (19), deadlock-vitality-item (39), deadlock-spirit-item (20), deadlock-active-item (20)
- By hand: deadlock-ability, deadlock-ultimate, deadlock-stop-ability, deadlock-move-ability, deadlock-800-item, deadlock-1600-item, deadlock-3200-item, deadlock-6400-item, deadlock-legendary-item, deadlock-fire-rate-item, deadlock-heal-item, deadlock-speed-item, deadlock-control-item, deadlock-old-item, deadlock-target, deadlock-place
- Judged: heal, speed and control items (times bought says nothing about a side effect), abilities and places (no number). The five price prompts were in the order of times bought already.

### Overwatch (tier 1): 64
- New, by quiz: ow-heroes, ow-heroes-2026: overwatch-hero (12), ow-tank (2), ow-support (4), ow-damage (8), ow-new-hero (10), ow-launch-hero (10), ow-armor-hero (0), ow-late-hero (6), ow-low-health (0)
- New, by quiz: ow-maps-all, ow-maps, ow-maps-2026: ow-control-map (2), ow-map (16), ow-payload-map (10)
- By a number already: ow-achievement
- By hand: ow-game-mode, ow-ultimate, owl-team, ow-hero-country, ow-real-name, ow-ability, ow-tank-ability, ow-damage-ability, ow-support-ability, ow-heal, ow-cc, ow-mobility, ow-perk, ow-weapon, ow-over-40, ow-barrier, ow-map-country, ow-control-point, ow-talon, ow-member, ow-robot, ow-short, ow-event, owl-player, owl-fuel-player, owl-shock-player, owl-defiant-player, owl-champion-player, ow-world-cup-country, owcs-team, ow-ult-line, ow-no-headshot, ow-no-reload, ow-breakable, ow-shield-hero, ow-animal, ow-hitscan, ow-young-hero, ow-invincible, ow-rank, ow-team-ult, ow-npc, ow-comic, ow-subrole, ow-flanker, ow-specialist, ow-stalwart, ow-tactician, ow-survivor, ow-voice-actor, ow-null-sector
- Judged: anything about a property (over 40, hitscan, has a barrier), abilities, ultimates, lines, real names, maps by country, esports. Fame says that Reinhardt is well known, not that somebody thinks of his barrier.

### F1 (tier 1): 27
- New, by quiz: every F1 driver and f1-drivers: f1-winner (0), f1-driver (11), f1-pole (4), f1-champion (4), f1-rookie (2), f1-red-bull-driver (0), f1-junior-team-driver (6), f1-ferrari-driver (10), f1-alonso-team-mate (4), f1-canadian-gp-winner (6), f1-winner-no-title (8), f1-podium-no-win (20)
- New, by quiz: f1-teams: f1-team (2), f1-defunct-team (23)
- New, by quiz: f1-circuits: f1-circuit (8), f1-old-track (16)
- New, by quiz: f1-grands-prix: f1-grand-prix (5)
- By hand: f1-flag, f1-tyre, f1-driver-country, f1-team-principal, f1-engine, f1-host-country, f1-car, f1-name-sponsor, f1-penalty, f1-family
- Judged: host countries (161,760 people in that quiz guess big countries, so Singapore and Baku would pay more than South Africa), flags, tyres, engines, car names, sponsors, penalties, team principals, families. Races hosted and page reads both gave silly orders. The team list stays in the order of races started.

### Rainbow Six Siege (tier 1): 41
- New, by quiz: siege-maps: siege-map (8)
- New, by quiz: siege-operators, siege-operators-2021: siege-operator (17), siege-attacker (4), siege-defender (8), siege-woman (4), siege-new-operator (12), siege-launch-operator (10), siege-early-dlc-operator (4), siege-mid-dlc-operator (10)
- New, by quiz: siege-guns: siege-gun (24), siege-shotgun (6), siege-assault-rifle (8), siege-smg (6), siege-pistol (4), siege-big-gun (6)
- New, by quiz: siege-secondary-gadgets: siege-secondary-gadget (6)
- By hand: siege-season, siege-op-country, siege-gadget, siege-real-name, siege-unit, siege-fast, siege-slow, siege-bomb-room, siege-rank, siege-camera-operator, siege-event, siege-wall-breaker, siege-map-country, siege-si-finalist, siege-trap-operator, siege-site-clubhouse, siege-site-oregon, siege-site-house, siege-site-bank, siege-site-consulate, siege-site-kafe, siege-site-border, siege-site-chalet, siege-site-villa, siege-site-coastline
- Judged: speed, cameras, traps, walls, gadgets, units, bomb rooms, events, ranks, countries, real names. Ubisoft's public pick rates are pro play only and put Caveira at 0% and Rook at 2%, so they rank nothing.

### League of Legends (tier 2): 44
- New, by lol-champions: lol-assassin (8)
- New, by quiz: lol-champions and lol-champions: lol-marksman (16), lol-support (22), lol-mage (34), lol-fighter (24), lol-since-2020 (12)
- New, by quiz: lol-champions: lol-champ-two-part-name (10)
- By a number already: lol-champion, lol-tank, lol-noxus, lol-demacia, lol-ionia, lol-freljord, lol-piltover-zaun, lol-shadow-isles, lol-shurima, lol-targon, lol-bilgewater, lol-void, lol-not-human, lol-stun, lol-knockup
- By hand: lol-yordle, lol-item-s, riot-game, lol-region, lol-summoner-spell, lol-keystone, lol-epic-monster, lol-no-mana, lol-game-mode, worlds-anthem, lol-lifesteal-item, lol-crit-item, arcane-character, lol-ap-item, lol-ad-item, lol-armor-item, lol-mr-item, lol-mana-item, lol-health-item, lol-attack-speed-item, lol-haste-item, lol-boots
- Judged: items (buy counts miss the small parts, and half the old ones are gone from the shop), runes, spells, monsters, modes. Regions, "isn't human", stuns and knock-ups keep their order by pro picks: you'd say Teemo or Annie there, not the champion with the most games. lol-champion is James's own.

### LoL Esports (tier 2): 8
- By a number already: t1-player, worlds-team
- By hand: worlds-winner, esports-org, worlds-final-city, faker-worlds-champ, caedrel-team, lol-league
- Judged: winners, cities, casters, org names. Player and team lists go by games played.

### Destiny 2 (tier 2): 51
- By hand: destiny-raid, destiny-exotic, destiny-super, destiny-subclass, destiny-raid-boss, destiny-dungeon, destiny-location, destiny-strike, destiny-exotic-hand-cannon, destiny-exotic-armor, destiny-hunter-exotic, destiny-titan-exotic, destiny-warlock-exotic, destiny-exotic-auto-rifle, destiny-exotic-pulse-rifle, destiny-exotic-scout-rifle, destiny-exotic-smg, destiny-exotic-sidearm, destiny-exotic-bow, destiny-exotic-shotgun, destiny-exotic-sniper, destiny-exotic-fusion-rifle, destiny-exotic-trace-rifle, destiny-exotic-grenade-launcher, destiny-exotic-rocket-launcher, destiny-exotic-machine-gun, destiny-exotic-sword, destiny-crucible-map, destiny-perk, destiny-aspect, destiny-fragment, destiny-raid-weapon, destiny-lost-sector, destiny-enemy, destiny-release, destiny-vendor, destiny-raid-encounter, destiny-endgame-exotic, destiny-dungeon-boss, destiny-title, destiny-grenade, destiny-melee, destiny-keyword, destiny-event, destiny-weapon-type, destiny-stat, destiny-class-ability, destiny-exotic-mission, destiny-activity, destiny-villain, destiny-currency
- Judged, all 51: Bungie and light.gg publish no count per item that covers Destiny 1 and what was taken out of the game. The quizzes there are have 268 tries or stop in 2017.

### Apex Legends (tier 2): 27
- New, by quiz: apex-legends, apex-legends-by-class: apex-legend (10), apex-skirmisher (2), apex-assault (0), apex-support (0), apex-recon (2), apex-early-legend (2)
- New, by quiz: apex-guns, apex-guns-by-class: apex-gun (6)
- By hand: apex-map, apex-light-gun, apex-heavy-gun, apex-energy-gun, apex-ultimate, apex-tactical, apex-real-name, apex-kings-canyon, apex-worlds-edge, apex-season, apex-item, apex-passive, apex-olympus, apex-storm-point, apex-hop-up, apex-town-takeover, apex-creature, apex-close-gun, apex-far-gun, apex-mode
- Judged: maps, abilities, items, hop-ups, creatures, seasons. No number for any of them.

### Marathon (tier 2): 16
- By hand: marathon-runner, marathon-gun, marathon-ability, marathon-enemy, marathon-place, marathon-faction, marathon-consumable, marathon-equipment, marathon-boss, marathon-status, marathon-light-gun, marathon-volt-gun, marathon-heavy-gun, marathon-unique-gun, marathon-rarity, marathon-ammo
- Judged, all 16: the game is new and nobody publishes numbers.

### TFT (tier 3): 15
- By hand: tft-set, tft-bf-sword-item, tft-trait, tft-component, tft-item, tft-tear-item, tft-rod-item, tft-bow-item, tft-belt-item, tft-glove-item, tft-artifact, tft-cloak-item, tft-vest-item, tft-five-cost, tft-four-cost
- Judged: sets, traits and items change three times a year, and a number would be about one set.

### Battlegrounds (tier 3): 15
- By a number already: hsbg-hero, hsbg-beast, hsbg-demon, hsbg-mech, hsbg-murloc, hsbg-pirate, hsbg-undead, hsbg-elemental, hsbg-dragon, hsbg-quilboar, hsbg-deathrattle, hsbg-divine-shield, hsbg-battlecry, hsbg-naga
- By hand: hsbg-minion-type
- Ranked already: months in the pool times today's play rate.

### Hearthstone (tier 3): 10
- By a number already: hs-legendary
- By hand: hearthstone-class, hearthstone-set, hs-classic-legendary, hs-keyword, hs-weapon, hs-secret, hs-zero-mana, hs-charge, hs-spell
- Judged: classes, keywords, weapons, secrets and spells. Play rates change every patch and cover this month's sets.

### D&D (tier 3): 54
- New, by quiz: dnd-spells: dnd-spell (24), dnd-cantrip (16)
- New, by quiz: dnd-classes: dnd-class (2)
- New, by dnd-spells: dnd-abjuration-spell (4), dnd-conjuration-spell (9), dnd-enchantment-spell (3), dnd-evocation-spell (3), dnd-necromancy-spell (4), dnd-transmutation-spell (5), dnd-bard-spell (13), dnd-cleric-spell (13), dnd-druid-spell (17), dnd-paladin-spell (6), dnd-ranger-spell (7), dnd-sorcerer-spell (32), dnd-warlock-spell (16), dnd-wizard-spell (15), dnd-artificer-spell (3)
- By hand: dnd-monster, dnd-sea-monster, dnd-condition, dnd-damage-type, dnd-fire-spell, dnd-plane, dnd-divination-spell, dnd-illusion-spell, dnd-cold-damage-spell, dnd-lightning-damage-spell, dnd-acid-damage-spell, dnd-poison-damage-spell, dnd-necrotic-damage-spell, dnd-radiant-damage-spell, dnd-thunder-damage-spell, dnd-psychic-damage-spell, dnd-force-damage-spell, dnd-healing-spell, dnd-dragon, dnd-undead, dnd-fiend, dnd-giant, dnd-subclass, dnd-feat, dnd-race, dnd-skill, dnd-background, dnd-weapon, dnd-armor, dnd-magic-item, dnd-language, dnd-god, dnd-adventure, dnd-class-feature, dnd-action, dnd-familiar
- Judged: damage types, healing, divination and illusion (fame says nothing about the property), races (the quiz gives the first letter away), feats, skills, gods, items, monsters by kind. D&D Beyond shows its class and race numbers as pictures only.

### Valorant (tier 3): 20
- New, by quiz: valorant-agents: valorant-agent (8), valorant-duelist (0), valorant-controller (2), valorant-sentinel (2), valorant-initiator (2), valorant-woman (2), valorant-launch-agent (4)
- By hand: valorant-map, valorant-gun, valorant-ult, valorant-agent-country, valorant-ability, valorant-duelist-ability, valorant-mode, valorant-real-name, valorant-radiant, valorant-map-country, valorant-rank, valorant-flash-agent, valorant-smoke-agent
- Judged: guns (two quizzes, 11,600 tries: everything lands within a few percent, so the hand's order stands), maps (the quiz has the first seven only), abilities, ranks, modes, countries, real names.

### Black Ops (tier 3): 7
- New, by quiz: bo1-guns: bo1-gun (16)
- New, by quiz: bo2-guns: bo2-gun (14)
- New, by quiz: bo1-maps: bo1-map (4)
- New, by quiz: bo2-maps: bo2-map (4)
- New, by quiz: zombies-maps: bo-zombies-map (4)
- New, by quiz: wonder-weapons: wonder-weapon (20)
- By hand: zombies-perk
- Judged: perks, because the one quiz gives a clue per perk.

### Halo Reach (tier 3): 2
- By hand: reach-weapon, reach-map
- Judged: no number.

### Smash Bros (tier 3): 3
- By hand: smash-fighter, smash-item, smash-zelda-fighter
- Judged: the quiz lists the fighters by number, so people fill it in from the top (Dark Samus ahead of Cloud and Snake). Online usage put K. Rool ahead of Marth.

### Mario Kart (tier 3): 3
- By hand: mkwii-track, mk-item, mk8-driver
- Judged: people type whole families there (Baby Luigi ahead of Donkey Kong). The Wii track quiz has 184 tries.

### Pokémon (tier 3): 11
- New, by quiz: pokemon-legendaries: pokemon-legendary (18)
- New, by quiz: pokemon-gen1: pokemon-gen1 (28)
- New, by quiz: poke-balls: poke-ball (9)
- New, by quiz: pokemon-games and pokemon-sales: pokemon-game (12)
- By a number already: pokemon-any, pokemon-dark, pokemon-eeveelution
- By hand: pokemon-type, pokemon-starter, ash-kanto-pokemon, pokemon-healing-item
- Judged: types, starters, the anime, items. Dark types: 1,206 tries by people who know nearly all of them, too close together.

### Civilization V (tier 3): 11
- New, by quiz: civ5-civs: civ5-civ (13)
- New, by quiz: civ5-wonders: civ5-wonder (11)
- By hand: civ5-leader, civ5-unit, civ5-city-state, civ5-natural-wonder, civ5-luxury, civ5-resource, civ5-religion, civ5-policy, civ5-era
- Judged: leaders (the quiz asks for the civ), units, city-states, policies and the small sets.

### Smite (tier 3): 14
- New, by quiz: smite-gods: smite-god (6), smite-greek-god (8), smite-norse-god (2), smite-egyptian-god (2)
- By hand: smite-mage, smite-item, smite-ultimate, smite-jungler, smite-support, smite-carry, smite-solo, smite-global-ult, smite-roman-god, smite-chinese-god
- Judged: roles, items, ultimates, Roman and Chinese gods. Pick rates put Cernunnos first and Zeus near the bottom.

### Board Games (tier 3): 11
- By hand: root-faction, root-card, root-character, root-piece, catan-card, catan-build, catan-edition, mahjong-tile, mahjong-hand, mahjong-word, root-vagabond
- Judged: no number for Root, Catan or mahjong pieces.

### StarCraft II (tier 4): 3
- By hand: sc2-unit, sc-protoss-unit, sc-terran-unit
- Judged: the one quiz has 43 tries.

### Baldur's Gate 3 (tier 4): 3
- By hand: bg3-companion, bg3-npc, bg3-location
- Judged: no number.

### Monster Hunter (tier 4): 3
- By hand: mhw-monster, mhw-elder-dragon, mhr-monster
- Judged: no number.

### For Honor (tier 4): 3
- By hand: for-honor-hero, for-honor-mode, for-honor-knight
- Judged: no number.

### Counter-Strike (tier 4): 3
- By hand: csgo-map, csgo-gun, csgo-grenade
- Judged: kills per gun (blitz.gg) agree with the hand's order at the top and leave out half of the guns.

### World of Tanks (tier 4): 2
- By hand: wot-nation, wot-map
- Judged: no number.

### War Thunder (tier 4): 2
- By hand: wt-leak, wt-country
- Judged: no number.

### Guild Wars (tier 4): 3
- By hand: gw-profession, gw2-race, gw2-mount
- Judged: no number.

### K-pop: 15
- By a number already: aespa-song, blackpink-song, blackpink-solo-song, ive-song, idle-song, newjeans-song, le-sserafim-song
- By hand: babymonster-member, babymonster-song, japanese-idol, katseye-meovv-member, kpop-girl-group, yg-artist, twice-single, kpop-idol
- Songs go by plays on Deezer. Members and groups: judged.

### Games: 38
- New, by quiz: minecraft-mobs: minecraft-mob (20)
- New, by assassins-creed-sales: assassins-creed-game (2)
- New, by quiz: btd6-towers-and-heroes: btd6-tower (15), btd6-hero (2)
- By a number already: game-console, nintendo-game, valve-game, video-game, racing-game
- By hand: plateup-dish, twitch-streamer, blizzard-game, offlinetv-member, poker-hand, board-game, cod-game, zelda-game, gta-game, halo-game, elder-scrolls-game, chess-opening, game-rank, minecraft-nether-mob, minecraft-food, minecraft-hostile-mob, minecraft-structure, btd6-upgrade, humankind-culture, brawlhalla-legend, gigantic-hero, gigantic-ability, gigantic-creature, plateup-appliance, plateup-side, humankind-wonder, jackbox-game, friendslop-game, party-game
- Series (GTA, Zelda, Halo, Elder Scrolls, Call of Duty) agree with copies sold where there is a count, so they stay; Blizzard, Minecraft food and structures, party games and the rest are judged: no number.

### Tech: 7
- By a number already: social-app
- By hand: famous-hack, programming-language, ai-term, linux-distro, cyberattack-type, web-browser
- Judged. Programming languages: the 2025 Stack Overflow survey counts what people use at work and puts Bash ahead of Java.

### Food: 17
- By a number already: cheese, cocktail
- By hand: egg-cook, spice-herb, pasta-shape, japanese-food, kitchen-tool, wendys-menu, burger-chain, bbq-meat, dim-sum, frosty-flavour, bread, canadian-food, pizza-topping, zero-sugar-drink, alcohol-type
- Judged: page reads and word counts both fail for everyday words (durian ahead of orange). Cheeses and cocktails go by language editions.

### General Knowledge: 5
- New, by quiz: reindeer: santa-reindeer (2)
- By a number already: greek-god, norse-god
- By hand: wall-decor, brainrot-meme
- Judged, or by language editions (gods).

### Senators: 14
- By a number already: sens-player, sens-goalie
- By hand: sens-captain, sens-coach-gm, sens-nickname, sens-playoff-foe, sens-first-rounder, sens-30-goals, sens-birth-country, sens-70-points, sens-defenceman, sens-2017-run, sens-playoff-goal, sens-100-pim
- By games played, or judged where the set is small.

### Blue Jays: 6
- By a number already: jays-player
- By hand: jays-playoff-foe, jays-30-homers, jays-all-star, jays-92-93, jays-2015-16
- By games played, or judged where the set is small.

### NHL: 57
- New, by quiz: calder: calder-winner (6)
- New, by quiz: norris: norris-winner (4)
- New, by quiz: nhl-top-goal-scorers: nhl-500-goals (14)
- New, by quiz: vezina: vezina-winner (2)
- New, by quiz: nhl-first-overall: first-overall-pick (16)
- New, by quiz: nhl-1000-points: nhl-1000-points (2)
- New, by quiz: conn-smythe: conn-smythe (16)
- New, by quiz: hart: hart-winner (6)
- New, by quiz: nhl-50-goals: nhl-50-goals (8)
- By a number already: leafs-player, nhl-goalie, nhl-player-ever, canadiens-player, oilers-player, canucks-player, flames-player, bruins-player, penguins-player, rangers-player, blackhawks-player, red-wings-player, jets-player, capitals-player, flyers-player, avalanche-player, lightning-player, golden-knights-player, sabres-player, kings-player, islanders-player, devils-player, hurricanes-player, stars-player, blues-player, panthers-player, sharks-player, ducks-player, predators-player, wild-player, kraken-player, ottawa-born-nhl, nhl-same-initials
- By hand: nhl-team, nhl-award, hockey-penalty, hockey-slang, nhl-mascot, hockey-gear, nhl-gone-team, ice-throw, stanley-cup-winner, nhl-gm, goalie-goal, nhl-arena, presidents-trophy, ea-nhl-cover, nhl-moved-team
- Rosters go by games played for the team. Awards, first picks and the scoring clubs go by a quiz now; winners from after a quiz was made keep the hand's points. Judged: team names (the big quiz has 672,000 tries, mostly Americans, and ticks two teams for one nickname: Jets, Panthers, Rangers, Kings), arenas, mascots, penalties, gear, slang and coaches.

### NBA: 8
- New, by quiz: nba-mvps: nba-mvp (4)
- New, by quiz: nba-finals-mvps: nba-finals-mvp (10)
- By a number already: nba-player, raptors-player
- By hand: nba-team, canadian-nba, raptors-2019, nba-dunk-contest
- Players by fame and games, MVPs and Finals MVPs by a quiz. Team names: judged, see NHL.

### Sports: 6
- New, by quiz: super-bowl-mvps: super-bowl-mvp (8)
- By a number already: nfl-qb
- By hand: nfl-team, team-colour, team-no-s, super-bowl-winner
- Super Bowl MVPs by a quiz. Judged: team names, see NHL, and Super Bowl winners, because that quiz goes year by year.

### MLB: 4
- New, by quiz: cy-young: cy-young (12)
- New, by quiz: mlb-mvps: mlb-mvp (30)
- By hand: mlb-team, mlb-500-homers
- MVPs and Cy Young winners by a quiz. Judged: team names, see NHL, and the 500 homer club, whose quiz couldn't be read.

### Ottawa & Canada: 6
- By a number already: canada-pm
- By hand: ottawa-neighbourhood, ottawa-landmark, o-train-station, beavertails-flavour, ottawa-sports-team
- Judged. Prime ministers: the quiz ticks both Trudeaus and three Mackenzies at once, so the list keeps its order.

### Swimming: 7
- By hand: swim-event, swim-stroke, swim-bag, pool-thing, lifeguard-gear, lifesaving-award, first-aid-kit
- Judged: no number.

### TV & Movies: 19
- By a number already: tv-show, tv-cartoon, tv-reality, marvel-character, dc-character, tv-comedy, tv-anime, tv-netflix, tv-hbo, simpsons-character, got-character
- By hand: office-character, friends-character, spongebob-character, breaking-bad-character, stranger-things-character, avatar-character, south-park-character, family-guy-character
- Shows go by votes on IMDb, big casts by language editions on Wikipedia. Small casts: judged, because the quizzes give each character away with a clue.

### Music: 32
- By a number already: canadian-musician, tate-mcrae-song, metallica-song, linkin-park-song, acdc-song, queen-song, nickelback-song, rock-hall-of-fame, johnny-cash-song, morgan-wallen-song, luke-combs-song, shania-twain-song, country-hall-of-fame, song-250m, song-pre-2010, song-2025-2026, song-with-a-feature, artist-5m-listeners, female-artist-500k, male-artist-500k, artist-not-from-us, artist-not-from-korea, artist-since-2021, podcast, album-1m-streams, album-250m-streams, album-2026, album-over-20-tracks, album-under-6-tracks
- By hand: guitar-hero-song, musical-instrument, music-genre
- Ranked already: Spotify streams (kworb), monthly listeners, Deezer plays.

### Risk of Rain 2: 3
- By hand: ror2-item, ror2-survivor, ror2-monster
- Judged: no number.

### Slay the Spire: 3
- By hand: sts-relic, sts-card, sts-enemy
- Judged: public pick rates are one streamer's 200 runs, or the second game.

### Helldivers 2: 3
- By hand: hd2-stratagem, hd2-weapon, hd2-enemy
- Judged: the one public count is 840 hours of one player's missions, in ranges.

### Military History: 7
- By a number already: tank-model, ww2-plane, fighter-jet, battleship-name, ww2-gun
- By hand: military-rank, castle-part
- Ranked already: by language editions on Wikipedia.

## Sources
All read on December 29, 2026.

| Name | Tries | Page |
|---|---|---|
| ow-heroes | 10,530 | https://www.jetpunk.com/user-quizzes/185123/overwatch-characters/stats |
| ow-heroes-2026 | 510 | https://www.jetpunk.com/user-quizzes/1249007/overwatch-all-heroes-reign-of-talon/stats |
| ow-maps | 2,127 | https://www.jetpunk.com/user-quizzes/192485/overwatch-maps/stats |
| ow-maps-2026 | 332 | https://www.jetpunk.com/user-quizzes/1516756/overwatch-2-maps/stats |
| ow-maps-all | 649 | https://www.jetpunk.com/user-quizzes/320831/overwatch-maps-quiz/stats |
| siege-operators | 629 | https://www.jetpunk.com/user-quizzes/1366252/all-rainbow-six-siege-operators/stats |
| siege-operators-2021 | 1,134 | https://www.jetpunk.com/user-quizzes/122012/rainbow-six-siege-all-operators/stats |
| siege-maps | 1,812 | https://www.jetpunk.com/user-quizzes/1264107/rainbow-six-siege-maps-quiz/stats |
| deadlock-heroes | 519 | https://www.jetpunk.com/user-quizzes/1538617/deadlock-characters/stats |
| deadlock-heroes-late-2026 | 350 | https://www.jetpunk.com/user-quizzes/1977424/deadlock-characters/stats |
| f1-circuits | 2,044 | https://www.jetpunk.com/user-quizzes/1331170/all-f1-circuits/stats |
| lol-champions | 11,005 | https://www.jetpunk.com/user-quizzes/69003/league-of-legends-champions/stats |
| valorant-agents | 10,058 | https://www.jetpunk.com/user-quizzes/1543411/all-valorant-agents-2022/stats |
| apex-guns | 680 | https://www.jetpunk.com/user-quizzes/1607823/apex-legends-all-guns/stats |
| f1-drivers | 2,676 | https://www.jetpunk.com/user-quizzes/1296835/every-formula-1-driver-ever/stats |
| f1-teams | 2,190 | https://www.jetpunk.com/user-quizzes/26424/formula-1-teams/stats |
| f1-grands-prix | 9,649 | https://www.jetpunk.com/quizzes/all-formula-one-grand-prix-ever/stats |
| siege-secondary-gadgets | 879 | https://www.jetpunk.com/user-quizzes/1366252/every-gadget-on-tom-clancys-rainow-six-siege/stats |
| siege-guns | 748 | https://www.jetpunk.com/user-quizzes/301249/rainbow-six-siege-all-weapons/stats |
| apex-guns-by-class | 4,990 | https://www.jetpunk.com/user-quizzes/1469254/apex-legends-weapons/stats |
| apex-legends | 346 | https://www.jetpunk.com/user-quizzes/1926520/apex-legends-legends/stats |
| apex-legends-by-class | 424 | https://www.jetpunk.com/user-quizzes/2293430/apex-legends-name-the-legends/stats |
| dnd-spells | 1,049 | https://www.jetpunk.com/user-quizzes/1360815/dungeons-and-dragons-spellbook/stats |
| dnd-classes | 995 | https://www.jetpunk.com/user-quizzes/240351/dungeons-and-dragons-main-classes/stats |
| smite-gods | 306 | https://www.jetpunk.com/user-quizzes/25301/smite-gods/stats |
| pokemon-gen1 | 822,392 | https://www.jetpunk.com/quizzes/original-pokemon-quiz/stats |
| poke-balls | 7,328 | https://www.jetpunk.com/user-quizzes/51792/poke-balls/stats |
| pokemon-games | 15,473 | https://www.jetpunk.com/user-quizzes/30777/main-series-pokemon-games/stats |
| bo2-maps | 1,717 | https://www.jetpunk.com/user-quizzes/33007/all-call-of-duty-black-ops-2-maps/stats |
| zombies-maps | 1,129 | https://www.jetpunk.com/user-quizzes/165677/call-of-duty-zombies-maps-waw-to-bo3/stats |
| wonder-weapons | 314 | https://www.jetpunk.com/user-quizzes/1261221/call-of-duty-zombies-wonder-weapons-quiz/stats |
| bo1-guns | 957 | https://www.jetpunk.com/user-quizzes/26190/weapons-in-call-of-duty-black-ops/stats |
| bo2-guns | 672 | https://www.jetpunk.com/user-quizzes/73610/bo2-weapons/stats |
| btd6-towers-and-heroes | 926 | https://www.jetpunk.com/user-quizzes/1432633/bloons-td-6-towers-and-heroes-yeeticusxliii-oofcreeper45/stats |
| civ5-civs | 1,918 | https://www.jetpunk.com/user-quizzes/25294/sid-meiers-civilization-v/stats |
| minecraft-mobs | 37,366 | https://www.jetpunk.com/user-quizzes/222931/minecraft-mobs/stats |
| bo1-maps | 2,014 | https://www.jetpunk.com/user-quizzes/24372/cod-black-ops-maps/stats |
| pokemon-legendaries | 8,892 | https://www.jetpunk.com/user-quizzes/186010/all-tapus-ultra-beasts-legendary-pokemon-and-mythical-pokemon/stats |
| civ5-wonders | 699 | https://www.jetpunk.com/user-quizzes/137522/civilization-v-wonders/stats |
| nhl-1000-points | 303 | https://www.jetpunk.com/user-quizzes/1331360/nhl-players-with-1000-points/stats |
| nhl-top-goal-scorers | 8,555 | https://www.jetpunk.com/user-quizzes/21075/top-50-all-time-NHL-goal-scorers/stats |
| nhl-first-overall | 6,447 | https://www.jetpunk.com/user-quizzes/21075/nhl-first-overall-draft-picks/stats |
| conn-smythe | 1,597 | https://www.jetpunk.com/user-quizzes/130/nhl-conn-smythe-trophy-winners/stats |
| vezina | 6,163 | https://www.jetpunk.com/quizzes/nhl-top-goalies-quiz/stats |
| norris | 987 | https://www.jetpunk.com/user-quizzes/35160/norris-trophy-winners-for-top-nhl-defensive-player/stats |
| nhl-50-goals | 3,083 | https://www.jetpunk.com/user-quizzes/122538/nhl-50-goal-scorers/stats |
| calder | 130 | https://www.jetpunk.com/user-quizzes/213511/calder-trophy-winners/stats |
| hart | 309 | https://www.jetpunk.com/user-quizzes/239371/hart-memorial-trophy-nhl-mvp-of-the-season/stats |
| super-bowl-mvps | 10,473 | https://www.jetpunk.com/user-quizzes/23909/super-bowl-mvps-quiz/stats |
| nba-finals-mvps | 21,072 | https://www.jetpunk.com/user-quizzes/10788/nba-finals-mvp/stats |
| cy-young | 1,850 | https://www.jetpunk.com/quizzes/name-cy-young-winners/stats |
| mlb-mvps | 3,150 | https://www.jetpunk.com/quizzes/name-baseball-mvps/stats |
| nba-mvps | 246,936 | https://www.jetpunk.com/quizzes/name-nba-mvps/stats |
| reindeer | 208,220 | https://www.jetpunk.com/quizzes/name-santas-reindeer/stats |
| assassins-creed-sales | | https://vgsales.fandom.com/wiki/Assassin%27s_Creed |
| deadlock-heroes | | https://deadlocklabs.gg/heroes/ (normal mode, all ranks, page of 2026-12-29) |
| deadlock-items | | https://deadlocklabs.gg/items/ (all ranks, page of 2026-12-29) |
| dnd-spells | | https://5e-spellbook.app/spells?sort=popularity ; https://5e-spellbook.app/blog/the-most-popular-spells-in-2024-5e |
| f1-drivers | | https://pageviews.wmcloud.org/massviews (every page linked from List of Formula One drivers; the 180 most read) |
| lol-champions | | https://www.leagueofgraphs.com/champions/tier-list ; https://huggingface.co/spaces/scalable-ml-final-project/lol_champion_pick_predictor (util/data/meta_stats.csv) |
| pokemon-sales | | https://bulbapedia.bulbagarden.net/wiki/List_of_games_by_sales_figures |
