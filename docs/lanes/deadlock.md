# Lane report: deadlock (19 prompts, all pass check.mjs with golden cases)

Category: `Deadlock` (already in CATEGORY_TIERS/PACKS).

## Sources
- Deadlock API (`https://api.deadlock-api.com/v1/assets/...`): Valve's own files per client version. The old host `assets.deadlock-api.com` is
  unreachable from here (502), the same data now lives on the api host. 31 past client versions (Aug 2024 on) give old names and removed items.
- `analytics/item-stats`, `analytics/hero-stats`: buys/picks in the last 30 days, for the order of the item and hero prompts.
- Deadlock's English text file (SteamDatabase/GameTracking-Deadlock on GitHub): map places, units, Haunts.
- Second source: Liquipedia's patch notes and hero pages. deadlock.wiki (403) was not touched; its item short forms come from the three
  DEADLOCK_*_ITEMS lists already in the repo. deadlock.fandom.com is a different game (1996 strategy game).

| prompt | list | answers |
|---|---|---|
| deadlock-ability | DEADLOCK_ABILITIES | 205 |
| deadlock-ultimate | DEADLOCK_ULTIMATES | 51 |
| deadlock-stop-ability | DEADLOCK_STOP_ABILITIES | 70 |
| deadlock-move-ability | DEADLOCK_MOVE_ABILITIES | 65 |
| deadlock-800/1600/3200/6400-item | DEADLOCK_800..6400_ITEMS | 23 / 43 / 46 / 44 |
| deadlock-legendary-item | DEADLOCK_LEGENDARY_ITEMS | 23 |
| deadlock-active-item | DEADLOCK_ACTIVE_ITEMS | 50 |
| deadlock-fire-rate-item | DEADLOCK_FIRE_RATE_ITEMS | 24 |
| deadlock-heal-item | DEADLOCK_HEAL_ITEMS | 59 |
| deadlock-speed-item | DEADLOCK_SPEED_ITEMS | 44 |
| deadlock-control-item | DEADLOCK_CONTROL_ITEMS | 31 |
| deadlock-old-item | DEADLOCK_OLD_ITEM_NAMES | 31 |
| deadlock-woman | DEADLOCK_WOMEN | 19 |
| deadlock-new-hero | DEADLOCK_NEW_HEROES | 27 |
| deadlock-target | DEADLOCK_TARGETS | 22 + 5 by hand |
| deadlock-place | DEADLOCK_PLACES | 58 + 2 by hand |

## Checks
- Every item, ability and hero name linked in 141 Liquipedia patch pages was compared with the lists. It found Fathom's Hero Labs abilities,
  Royal Flush, Blood Bomb, Life Swap and Hook Dagger (all added). What was left is typos, plurals and non-abilities.
- About 545 answers typed from memory through the judge (12 of the 19 prompts); real misses were fixed as aliases.

## For the lead to look at
- STOP and MOVE ability lists are a hand selection from today's in-game ability texts (the build fails if one is renamed). Close calls count.
- Heads of the ability, old-item, target, place, woman, new-hero, active, heal, speed, control and legendary prompts are hand picks. The four
  price prompts are ordered by real buys.
- Nicknames in listAliases (Black Hole, Dome, Jetpack, BKB-style...) are common speech, not sourced.
- Calico counts as a woman: the files say "male" (leftover default), her lore says "she".
- Six legendary items are in the files but not in the current draft (Ancient Shield, Timeless Emblem...); they count.
- Places from before the September 2026 map rework come from patch notes, so an unofficial callout can still miss.
- Prices, actives and stats are as of December 2026: a patch can change them (`node scripts/build-data.mjs --write DEADLOCK_...`).

## Dropped
Hero guns (names nobody knows), hero classes / gun types (5-13 answers each), ranks (game-rank covers them), imbue items (about 12), melee items, unreleased heroes.
