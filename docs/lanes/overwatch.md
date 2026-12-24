# Lane: overwatch (22 prompts, all pass check.mjs)

| id | list (answers) | source |
|---|---|---|
| ow-ability | OW_ABILITIES (269) | Overwatch Wiki: ability records on all 55 hero pages, removed ones too + OverFast (Blizzard hero pages) |
| ow-tank-/damage-/support-ability | OW_TANK_ (94) / OW_DAMAGE_ (139) / OW_SUPPORT_ABILITIES (96) | same, by OverFast role |
| ow-heal | OW_HEALS (126) | records with a heal value + wiki Healing tables + 18 read by hand from their description |
| ow-cc | OW_CONTROL (122) | wiki Status effect tables + keyword tags + 23 by description |
| ow-mobility | OW_MOVES (158) | wiki Movement tables + self-knockback + tags + 22 by description |
| ow-perk | OW_PERKS (328) | perk records, removed ones too + OverFast |
| ow-weapon | OW_WEAPONS (77) | weapon records + wiki Weapon table (no ultimates except Dragonblade) |
| ow-new-hero / ow-launch-hero | OW_NEW_HEROES (23) / OW_LAUNCH_HEROES (21) | wiki release table |
| ow-over-40 | OW_40_PLUS (15) | OverFast ages, same as the wiki's age table |
| ow-barrier | OW_BARRIER_HEROES (12) | wiki Barrier page + barrier/bubble tags |
| ow-map-country | OW_MAP_COUNTRIES (31) | OverFast /maps + location flag on every wiki map page |
| ow-payload-map | OW_PAYLOAD_MAPS (19) | OverFast /maps: escort, hybrid, payload-race |
| ow-control-point | OW_CONTROL_POINTS (20) | the 7 Control map pages (Downtown is on two maps) |
| ow-achievement | OW_ACHIEVEMENTS (192) | Steam's list (164, ranked by share of players) + wiki |
| ow-talon / ow-member | OW_TALON (44) / OW_MEMBERS (72) | wiki category + group page + hero infobox affiliations |
| ow-robot | OW_ROBOTS (105) | wiki omnic/robot categories, Omnics + Null Sector pages, 9 loose pages |
| ow-short | OW_SHORTS (34) | wiki Cinematic page + Category:Animation + Wikipedia (Trace & Bake, Cookiewatch) |
| ow-event | OW_EVENTS (85) | wiki event categories + event navbox |

## Second-source checks
- Abilities, perks, weapons: 583 names on Liquipedia's hero pages; the only 10 not in ours are its typos and variants ("Micro Missles", "Shield Projector").
- Steam's 164 achievements and the wiki's 192 agree; the one difference is "Adaption" (wiki typo for Adaptation).
- Talon, members, robots: scanned infobox + first line of all ~1,980 wiki pages. Talon and members lacked nothing but Snowball (added); 9 robots added.
- ~400 typed answers tried (slang, short forms, typos). Slang comes from the wiki's Common Terms page, plus hand listAliases.
- Events, map stages, barrier heroes and the heal/cc/mobility groupings rest on the one wiki (OverFast only confirms the names).

## For review
- Every head is a guess (headByHand), except ow-achievement's Wrister/Snipe tiers, which are Steam's order. ow-perk's head is the weakest.
- Ability prompts carry one "A hero's name" trap with all hero names as aliases: otherwise "Winston" is half of the short form "Winston leap" and scores.
- ow-heal: Sound Barrier and Rally are traps (overhealth). ow-map-country accepts Antarctica and Gibraltar.
- ow-weapon shares names with ow-ability; the three role prompts split it. Drop ow-ability if that's too much overlap.
- 55 heroes as of 22 Dec 2026: rebuild all OW_ lists when a hero or season lands (ages, roles and perks change).

## Dropped
Stadium items/powers (obscure), PvE enemies (Junkenstein bosses make it hard to complete; folded into ow-robot), slang (no complete set), comics (books), voice actors, origin stories (just hero names), hitscan heroes.
