# Lane: interests (military history, Islam, memes)

Lists: `scripts/sources/interests.mjs`. Wikidata's query service blocks this machine and Wikipedia's API mostly answers 429, so the military lists come
from **DBpedia** (English Wikipedia's categories, redirects and language counts as a database) and are checked against the **Military Wiki**
(military-history.fandom.com: its own copies of the list pages and categories). Familiarity = how many languages have a page.

| prompt | list (count) | sources |
|---|---|---|
| military-rank | MILITARY_RANKS (192) | Military Wiki: rank tables and categories (Canada, US, UK). ONE site only |
| castle-part | CASTLE_PARTS (197) | Castles on the Web glossary, DBpedia and Military Wiki categories, two castle layout pages |
| tank-model | TANKS (539) | DBpedia + Military Wiki category trees |
| ww2-plane | WW2_PLANES (1,169) | Military Wiki list + DBpedia + Allied reporting names |
| fighter-jet | JET_FIGHTERS (275) | DBpedia. ONE source only |
| battleship-name | BATTLESHIPS (289) | DBpedia + Military Wiki; 8 more by hand, each with a page on the Military Wiki (Potemkin, the Kongō class...) |
| ww2-gun | WW2_GUNS (430) | Military Wiki list + DBpedia; 8 more by hand, each with a page there |
| islamic-month | ISLAMIC_MONTHS (12) | aladhan.com's calendar API + Wikipedia redirects for spellings |
| golden-age-scholar | GOLDEN_AGE_SCHOLARS (371) | Wikipedia's lists of scientists + DBpedia categories |
| quran-surah (HELD BACK) | SURAHS (114) | Quran.com API = AlQuran.cloud API |

The lane's agent was cut off by a usage limit; the lead finished it. Check: 680 answers typed from memory, real misses fixed.

## Held back for James
- **quran-surah** is complete and passes every check, but the game answers with "Headshot", "Body Shot" and fireworks, next to names of
  chapters of the Quran. James decides; to turn it on, delete its `placeholder: true` line.

## Dropped
- **WWII, WWI and Napoleonic battles, WWII operations**: "part of the war" in DBpedia also returns prison camps, people, books and bombed
  cities. The code is still in `interests.mjs`, not exported. The answers would need a real filter first.
- **Memes**: no complete public list that can be read (Know Your Meme blocks bots). **Prophets**: not built.

## Doubts
- TANKS was built before the last filters went into `interests.mjs` (DBpedia then answered 502) and still needs
  `node scripts/build-data.mjs --write TANKS`. A few oddities only show in the recap's full list ("Steam tank").
- WW2_GUNS, JET_FIGHTERS and GOLDEN_AGE_SCHOLARS were rebuilt later on 2026-12-23. Every old name and alias was replayed: grenades, a
  mortar and junk ("sword", "Forces", "AN") now miss; F-117, Tornado and F-111 were gained; real names the source's aliases lost (Colt New
  Service Revolver, Mosin-Nagant M91, Beretta 38...) are hand `listAliases`. "Lancer" alone stays a miss on jets (the B-1 is a bomber).
- Tiers: number of Wikipedia languages, heads by hand.
- golden-age-scholar misses Yaqut al-Hamawi and Mariam al-Asturlabi: probably real, but no source answered to confirm them.
