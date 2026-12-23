# Unfinished source scripts from the first 2026-12-22 run

That run hit a usage limit before these lanes finished, so nobody has reviewed them. They're here to be picked up, not shipped: nothing imports
this folder, and it should be deleted before the PR merges.

| file | lists | how far it got |
|---|---|---|
| `f1.mjs` | 18: podiums, champions, one-win drivers, rookies, teammates of Alonso / Hülkenberg / Hamilton + Verstappen, Ferrari / McLaren / Williams drivers, host countries, corners... | written; only F1_CORNERS had been built |
| `interests.mjs` | 14: WWII / WWI / Napoleonic battles, operations, tanks, planes, battleships, surahs, Islamic months, Muslim-majority countries, scholars, rage comics | written; no list built yet |
| `music.mjs` | 20: songs of four rock/metal bands, two country artists and seven K-pop girl groups, metal and rock bands, country artists, K-pop soloists and group members | every list had been built once |
| `liquipedia.mjs` | 15: Overwatch League players, World Cup nations, OWCS teams, casters, StarCraft II / Valorant / Siege pros | every list had been built once |

To use one: move it to `scripts/sources/`, run `node scripts/build-data.mjs NAME` (dry run) and check the names, then `--write`. No prompts, golden
cases or fun facts exist for any of them. `scripts/build-data.mjs` stops if two files define the same list name.
