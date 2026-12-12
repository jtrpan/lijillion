# Audit: the game as it was (commit 71edc15, 2026-12-09)

This is the baseline the rebuild is measured against. The old code is checked out at that commit and run with the same
`scripts/eval.mjs` as the new code.

## Stack and data flow
- Static Vite + React 19 + TypeScript + Tailwind v4 site. No backend; games, streaks and stats live in localStorage. A
  network-first service worker (`public/sw.js`) gives offline play after the first visit.
- **Prompts:** `src/data/prompts.ts`, hand-written: 206 prompts (203 playable, 3 placeholders), with tiers, aliases, notes
  and fun facts. Also the daily schedule (`DAILY_DIVES`, plus seeded no-repeat cycles in `src/lib/daily.ts`, at most 2
  prompts per theme and 3 for games), roast lines and the intro message.
- **Generated lists:** `src/data/rosters.ts` (49 lists, written by `scripts/build-data.mjs` from the NHL/MLB APIs,
  Jolpica, Leaguepedia, Wikidata, Riot Data Dragon, Open5e and Wikipedia). Rarity came from Wikipedia page views (top 25%
  Wrister, next 35% Snipe, the rest Bar Down) or each source's own counts. Prompts spread a list into `alsoValid`.
  Everything was bundled into the main JS file: **311 KB gzipped**, every answer in plain text.
- **Scoring:** 7 tiers. Miss 0 (Off the Post), Plankton 10 (Empty Netter), Too Clever 15 (Spin-o-rama), Schooler 30
  (Wrister), Rare 60 (Snipe), Deep Cut 85 (Bar Down), One in a Krillion 100 (The Michigan). 7 prompts × 100 = 700 max.
  Anything not on the list is a Miss.
- **Theme:** "Hockey Night". Tiers are goal types, the mascot is a puck, a Michigan sets off the goal light and horn.
  Prompts lean on Matt's interests: the Senators, LoL esports, Black Ops, Halo Reach, Pokémon, K-pop, F1, swimming, food,
  Ottawa, and the friend group's D&D campaign and Discord lore.

## How answers were validated (old `src/lib/scoring.ts`)
1. `key()`: NFD accents off, lower case, `&` → and, every non `a-z0-9` character → space, a leading "the/a/an" dropped,
   spaces removed.
2. Exact key against every hand answer, alias, list name and list short form.
3. Otherwise, the **closest** candidate within an edit-distance budget of 1 typo at 4–6 letters, 2 at 7–11 and 3 at 12+
   (one less for generated entries). Nothing checked the first letter, a unique winner, or whether the input was a real
   word.
4. Otherwise, a part of a listed name that's at least half of it, with no check that the part was a common word.
5. Any input with a digit skipped typo matching completely.

## What was wrong
**Garbage scored.** Typing the 287 James-list inputs (Ludwig's "James", "Earl", common first names, common words) into
all 203 prompts gave **620 accepted answers**. The 2,000 most common English words gave **2,219** more. **198 of 203
prompts** accepted at least one. Most landed on the top tiers: 268 of the 620 were Bar Down, 10 were Michigans.

| input | old result |
|---|---|
| Karen | Garen (LoL champion), Karen Moe (swimmer, Bar Down) |
| Kevin | Kelvin (Deadlock), Kevin Cash (Jays), Kevin Amend (streamer, Bar Down) |
| James | James Alone (streamer, Bar Down), jameschamp (Discord emote, Bar Down) |
| Earl | Pearl (Valorant map) |
| Wayne | Vayne (LoL champion) |
| Sara | Sana (Japanese idol) |
| shark | Spark (aespa song, Snipe) |
| dream | Lucid Dream (aespa song, Bar Down) |
| winter | 2020 Twitter hack |

Worst prompts: famous-swimmer (142 accidental hits), twitch-streamer (103), jays-player (72), dnd-spell (63),
sens-player (62), ai-term (57), hockey-slang (56), lol-champion (51), hockey-penalty (51).

**Real answers missed.** These were James's reports: "Bronze Dragon" (D&D), "Jodi" (OfflineTV), "Kkura" (LE SSERAFIM's
Sakura), "Sochi" (F1). The golden sets measure how common this is; see the table below.

**Lists were noisy.** SWIMMERS held George S. Patton and Bud Spencer (Olympians in other sports), with 2,400 surname
aliases. AI_TERMS held "R programming language" and "Occam's razor". LINUX_DISTROS held Android and ChromeOS.
OTTAWA_NEIGHBOURHOODS held Ottawa itself, Gatineau and the airport. PASTA_SHAPES and KITCHEN_UTENSILS ranked oddities
(Caccavelle, "Browning tray") as top answers. NHL_TEAMS ranked Utah Mammoth above the Boston Bruins (page views). Many
generated short forms were common words or first names that pointed at obscure people: "Paul" → Nick Paul, "house" →
TJ House, "apple" → Zach Apple, "six" → André Six.

**Spoilers:** every answer was in plain text in the main bundle.

## Measured: old vs new
Golden sets: `src/data/golden.json` (hand-written for every prompt: answers a fan would give, including obscure ones,
aliases and small typos, plus wrong answers a player might try). Rates are over all cases. Run on 2026-12-12 with
`node scripts/eval.mjs` and `node scripts/eval.mjs --root <71edc15 checkout>`.

| metric | old (71edc15) | new (6c50ffc) |
|---|---:|---:|
| Prompts measured (playable) | 203 | 421 |
| Golden cases (accept / reject) | 2,081 / 1,136 | 3,262 / 1,703 |
| False-reject rate (real answers marked wrong) | 3.9% (82) | 0% |
| False-accept rate (wrong answers scored) | 2.0% (23) | 0% |
| James-list inputs that scored by accident | 620 | 0 |
| Common words that scored by accident | 2,219 | 0 |
| Judge latency p50 / p95 / max | 0.024 / 0.18 / 7.6 ms | 0.003 / 0.003 / 3.5 ms |
| First judge() on a prompt (builds its index) p95 / max | n/a | 12 / 161 ms (NHL_PLAYERS, MOVIES) |
| Main bundle, gzipped | 311 KB | 241 KB (424 prompts' hand answers) |
| Answer lists | in the main bundle | 219 lazy chunks, 1.8 MB gzipped in all |

**Read the "new" column with care: it is not a held-out score.** The golden cases were written by the same person (Claude)
who built the lists, and any case that failed was looked at before merging: the list or matcher was fixed when it was
wrong, the case was fixed when the case was wrong. Honest numbers from that process, for the 115 prompts added on
2026-12-12 (769 accept + 360 reject cases, written before the first run):
- First-run golden failures: 7. Two were real ("Murloc" scored as the legendary Murloc Holmes; "Aliens" stemmed to
  Ridley Scott's "Alien"), five were wrong cases (The Hobbit *is* Peter Jackson's; Brady Tkachuk *is* a Panther now).
- Before the golden cases, hand probes (`try.mjs`, ~600 inputs) found about 2% false rejects, all fixed before merge:
  short names the lists lacked ("Sylvanas", "Ned", "R2", "Avril", "Ontario" for Lake Ontario, "Deathly Hallows").
- So expect real play to find misses at roughly that 1-2% rate, mostly short forms. Fix them as hand aliases in prompts.ts.

The service worker precaches every list chunk, so the first visit downloads ~2 MB more than the page needs. Fine on
Wi-Fi; if it matters on mobile data, precache lazily.

Per-prompt failures of the old engine (the failure catalogue) are in `docs/audit-catalogue.md`.

## Held-out test (2026-12-12)
The golden set was written while fixing things, so its 0/0 flatters the engine. For an honest number, 1,116 fresh
cases (920 accept, 196 reject) were written for 50 random prompts *without looking at their lists*, then judged.
- 35 failures. 22 were the tester's own mistakes, settled by the sources (Leaguepedia: no Flash Wolves MSI final;
  SmashWiki: no Celebi in Ultimate's Poké Balls; HearthstoneJSON: Titus Rivendare and Nadina have no tribe; Worlds
  Finals MVPs only exist since 2016...).
- 7 debatable, left as they are: Egypt counts for Asia (transcontinental), HTML and Android are deliberate Spin-o-ramas,
  "Vince" alone isn't Vince Carter, "Gyarados X" fuzzes to Gyarados.
- 6 real, all fixed: "Kalecgos"/"Razorgore" (Battlegrounds minions now get their short names), hockey-slang accepted
  penalties (23 traps), "Columbia", "Mcdonald".
Real error rate ≈ 0.5% (6 of ~1,094 valid cases), ≤ 1.2% counting the debatable ones.
