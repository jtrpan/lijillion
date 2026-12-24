# Lane `january` (2026-12-23): the matches of Jan 8-21

The 93 prompts `diveFor()` deals in the third and fourth weeks (Friend Group, Our Campaign and repeats from the first fortnight left out), split over
four agents. Same method as `fortnight.md`. No prompt was added, removed or moved: the calendar is the same.

## Accuracy
Batch 1 was written from prompt, hint and rules only. "Real" = we decided to accept it. Batch 2 (loose wording) came after reading the answers, and
was counted differently by each part, so it has no total. Fixed cases are golden now, so re-running them proves nothing.

| Part | batch 1 accept | wrongly missed |
|---|---:|---:|
| 1 | 1809 | ~52 (2.9%) |
| 2 | 1479 | 40 (2.7%) |
| 3 | 1410 | 47 (3.3%) |
| 4 | 1667 | 48 (2.9%) |
| **all** | **6365** | **~187 (2.9%)** |

## Fixed
- **Battlegrounds: minions with every type** (Amalgadon, Nightmare Amalgam... 15 pool minions + Timewarped ones) were misses on all ten type prompts.
- **Matching:** other names of a list's `exact` entries were silently dropped (8,300 on Marvel, 3,700 on DC). They count now, typed in full only.
- Rebuilt lists: COCKTAILS 1075 → 2204 names and short forms, League items with an S 55 → 149, mana items 17 → 38, force spells 97 → 123,
  cantrips 147 → 170, horned champions 65 → 75, Destiny vendors 201 → 210. No real name was lost.
- Hand answers from sources: 44 esports orgs, 36 hacks, 35 reindeer, F1 cost-cap penalties, Black Ops snipers, Marvel heroes.
- Wrong hits, now traps or removed: Glass Cannon (doesn't slow), "Spa GP" as Spain, Shield / Wall of Force (no force damage), "Halsin" as Helsik.

## Watch out
- `hearthstone.mjs` needs the macOS word list at /usr/share/dict/words. Without it English words became card names, silently; now it stops.
  Off a Mac, FreeBSD's `share/dict/web2` is the same list (it reproduces the committed lists).
- Don't run `second.mjs COCKTAILS` while Wikipedia/Wikidata answer 429: it would drop 54 names. The Mr. Boston and TheCocktailDB names were merged by a one-off script.

## Left / doubts
- FAMOUS_HACKS still accepts junk such as "By May" and "City of St"; Bitfinex and Coincheck miss. Not rebuilt: Wikipedia was refusing.
- ow-real-name accepts a bare first name ("Lena"). owl-defiant-player: the 2023 names still miss (Liquipedia refused).
- pokemon-holds: Sandygast and Palossand miss. f1-name-sponsor: Alfa Romeo is a trap, arguably wrongly. f1-grand-prix: "Silverstone" is a trap, "Red Bull Ring" counts.
- lol-mana-item now counts mana regen, and dnd-cantrip counts third-edition ones: scope calls.
- castle-part: "Toilet" pays the full Play of the Game. valorant-agent: Joules is a scrapped agent and the hint doesn't say those count.
- Many nicknames and short forms are from memory; most existing fun facts of these prompts were not re-checked.
