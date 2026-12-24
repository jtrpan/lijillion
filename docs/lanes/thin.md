# Lane: thin tier-3 games (22 prompts)

Lists: `scripts/sources/thin.mjs`. Past Hearthstone card files: `scripts/hs-history.mjs` → `scripts/sources/hs-history.json`.
Heads are hand-tiered (a guess, no player data); everything else is `deep-cut`.

| prompt | list (count) | sources |
|---|---|---|
| reach-medal | REACH_MEDALS (114) | Halopedia medal tables + halo.fandom.com category |
| reach-rank | REACH_RANKS (50) | Halopedia rank table. ONE site only |
| reach-enemy | REACH_ENEMIES (39) | Halopedia featurelist + ranks category (pages listing Reach). ONE site only |
| reach-skull | REACH_SKULLS (13) | Halopedia skull table. ONE site only |
| reach-gametype | REACH_GAMETYPES (120) | Halopedia categories + 30 playlist and gametype pages. ONE site only |
| mk-game | MK_GAMES (16) | Super Mario Wiki. ONE site only (all Mario Kart rows) |
| mk8-track | MK8D_TRACKS (104) | base game, Booster Course Pass and battle tables |
| mk64-track | MK64_TRACKS (20) | race + battle tables |
| mkds-track | MKDS_TRACKS (38) | Nitro, Retro, battle tables |
| mkworld-track | MKWORLD_TRACKS (50) | Grand Prix, sub-courses, battle |
| mkworld-driver | MKWORLD_DRIVERS (50) | default + unlockable galleries |
| mkwii-vehicle | MKWII_VEHICLES (36) | vehicles table (US + EU names) |
| mk-battle-course | MK_BATTLE_COURSES (52) | series course page, battle section |
| hs-keyword | HS_KEYWORDS (105) | Hearthstone Wiki page + category, checked against the bold words on every card |
| hs-weapon / hs-secret / hs-spell | 202 / 70+4 exact / 1,807+71 exact | HearthstoneJSON + 65 past card files (hsdata) |
| hs-zero-mana | HS_FREE_CARDS (70+5 exact) | same; also cards that once cost 0 |
| hs-charge | HS_CHARGE (48) | same; also minions that once had Charge (Patches) |
| valorant-ability | VALORANT_ABILITIES (102) | valorant-api.com + VALORANT Wiki (removed ones) |
| valorant-duelist-ability | VALORANT_DUELIST_ABILITIES (42) | valorant-api.com. ONE site only |
| valorant-mode | VALORANT_MODES (20) | VALORANT Wiki + valorant-api.com |

Coverage check: ~1,250 answers typed from memory through `judge()`; real misses were fixed at the source.
A trial merge into prompts.ts + golden.json passed `npm test` (18/18) and `tsc`, then was reverted.

## Dropped
- **Valorant map callouts**: the API has Riot's labels only, so what players say (Heaven, Hookah, Showers) would miss.
- **Valorant episodes/acts, guns by price**: numbers or tiny sets.
- **Reach armor abilities** (7) and **Firefight maps** (10, already in reach-map): too small. **Noble Team**: main characters.
- **Reach Forge objects**: names like "Block, 1x1, Flat" are not typeable.
- **Hearthstone tribes / hero powers**: hsbg-* covers tribes; boss hero powers have no clean cut-off.
- **Gigantic, Catan**: left as they are.

## Doubts
- reach-gametype: Halopedia's playlist pages are patchy (community and late-2011 variants). The hint limits it to official modes.
- reach-skull has only 13 answers.
- hs-zero-mana / hs-charge: history is a sample (every 5th build since launch), so a short-lived change could be missed.
- Player nicknames ("Sage wall", "FWA", "Satchel", "Win Axe") are typed by hand, not sourced. Bare "flash", "smoke", "molly"
  are misses on valorant-ability: several agents have one.
- mk-game: a bare "Mario Kart" matched Double Dash through the subtitle rule, so it is a hand miss ("Which one?").
- reach-rank's fun fact is Halopedia's guess about a developer's remark, and says so.
- hs-spell: "Rally", "Charge" and other everyday words count only when typed exactly.
