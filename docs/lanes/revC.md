# Lane `revC` (2026-12-23): sports, food, TV, swimming, Ottawa, tech (136 prompts)

Every prompt in the lane's categories except those `review2` had touched (ai-term, nfl-team, nba-mvp, norse-god, social-app, dc-character,
cyberattack-type) and sens-nickname (group chat). ottawa-landmark was done again because it is dealt on Christmas Day.

## Accuracy
Batch 1 was written from prompt, hint and rules only and hashed before judging (`ddba8642…`, 136 prompts, 50-60 answers each). Batches 2-4 were
written after I had seen the hand answers, so they aren't blind. "Before" = the bank as I found it, "after" = the same cases now (they were used to make the
fixes, so "after" proves nothing). A case left missing is either my mistake or a doubt I left.

| Batch | accept cases | missed before | after | reject cases | scored before | after |
|---|---:|---:|---:|---:|---:|---:|
| 1 blind | 7937 | 906 (11.4%) | 199 | 597 | 21 | 18 |
| 2 everyday nouns + launch prompts (`d9a32d81…`) | 2715 | 942 (35%) | 110 | 159 | 3 | 1 |
| 3 fresh nouns, after fixing 1 and 2 (`1be2d3e2…`) | 691 | 90 when first judged (13%) | 21 | 63 | 0 | 0 |
| 4 rosters, casts, arenas, after fixing 1-3 (`b021e21a…`) | 619 | 72 when first judged (12%) | 19 | 68 | 5 | 3 |

- Blind real error rate: about 700 of 7,740 fair cases = **9% false rejects**, and that counts everything I chose to accept. Nearly all are short forms, nicknames and
  everyday things; full names of players and characters almost never missed.
- Batches 3 and 4 are the honest guide to what is left: **a loose answer still misses about 1 time in 10 to 20** on the everyday-noun prompts.
- False accepts: 3 real ones in batch 1 (Tacos = Koikeya, "Water polo" = a stroke, The Godfather on tv-show), then Watermelon (bbq), Burrito (Canadian food), Mickey Mouse =
  Mick E. Moose, Pikachu on Marvel. All are traps now. The 18 left in batch 1 are true answers (Kratos is a Greek god, Jordan Spence was born in Australia, the Olympiques...).

## Fixed
- **Holes on Matt-facing prompts**: "Life jacket" missed on pool-thing AND lifeguard-gear; "Rocket Richard" on nhl-500-goals; Kawhi, KD, Wilt, Dirk, Zion, Kyrie on nba-player;
  Miami, LA Lakers, GSW (nba-team); Cleveland (mlb-team); Dak, Tua, Baker (nfl-qb); SNL, HIMYM, DBZ, JJK, TMNT (TV); Parm, Goat, Marble (cheese); Mozilla.
- pool-thing 129 → 194 answers, plus about 25-50 new entries or many short forms on kitchen-tool, wall-decor, swim-bag, lifeguard-gear, first-aid-kit, hockey-gear, bread, pizza-topping, egg-cook.
- In all: 124 prompts changed, +925 hand answers, +4,000 short forms. Of those, about 1,000 are nicknames, first names and star surnames over the ~60 roster, trophy and TV prompts (`listAliases`). When a surname fits two players it goes to the better-known one.
- NHL API: all 883 rows of players and goalies who have played this season, by team, were judged on their team prompt. 4 had joined since the lists were built: Blankenburg (Penguins), Sogaard
  (Lightning), Polin (Sabres), Carter George (Kings). Added by hand; **rebuild the NHL lists before launch if you can**.
- Tiers: several hundred well-known answers moved down, mostly from Team Wipe (Gretzky as a Ranger, Swayman, Bedard, Fleury in Minnesota...). My judgement, not data.
- golden.json: +1,635 accept, +528 reject cases.

## Facts
- Checked now: 500 goals (API: exactly the 50 players listed), Rhéaume (preseason only, now a trap with a note), Lifesaving Fitness and BOAT (the Society's own pages), fans throwing popcorn,
  wristbands and underwear (news reports). Reworded: nba-finals-mvp (Hall of Fame claim could go stale; now "never an All-Star") and world-series-mvp ("one of six" → "a handful"; sources say five or six).
- The other ~115 fun facts were read, not re-opened: CLAUDE.md says they were checked on Dec 18. nhl-gm could not be checked (no reachable source newer than the list).

## Decisions I reversed: please look
- **bbq-meat: Steak, Burgers and Hot dogs were Whiffs** ("low and slow"). They now score as Final Blows. "Steak" was a golden reject case; I changed it.
- Hand answers on the noun prompts are common sense, not sourced (toilet, beach ball, wedgie...). Same for nicknames.

## Flags
- Dull or thin: beavertails-flavour, frosty-flavour (17 answers), sens-coach-gm, team-no-s, nhl-gm (goes stale with the next firing). Close pairs: canadian-food / beavertails-flavour,
  swim-bag / pool-thing / lifeguard-gear / first-aid-kit, nhl-gone-team / nhl-moved-team.
- "Sox" on mlb-team is a plain Miss (a test demands it). "Which one?" needs 5 letters, so it never shows for 4-letter names shared by two players.
- James test: 260-odd list hits against a cap of ~262. Another lane with one more common-word hit will fail the build; it was 1 under the cap before I started.
- ice-throw: towels, coins, flowers, eggs stay misses, I found no report of them.
- Not rebuilt: any list. No file outside prompts.ts, golden.json and this report changed.
