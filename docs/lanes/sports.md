# Lane: sports (18 prompts)

Lists: `scripts/sources/sports2.mjs` (replaces `us-sports.mjs`, deleted). Every prompt sets `headByHand`: the tiers are a guess, no player data.

| prompt | list (count) | source | second source |
|---|---|---|---|
| jays-all-star | JAYS_ALL_STARS (67) | MLB Stats API awards | none |
| jays-opening-day | JAYS_OPENING_DAY (29) | MLB box scores, first game each year | Wikipedia list: same 29 |
| jays-manager | JAYS_MANAGERS (15) | MLB coaches + Wikipedia (adds Tenace) | the two agree otherwise |
| jays-first-rounder | JAYS_FIRST_ROUNDERS (80) | MLB draft | Wikipedia list (78): lacks Weeks and Musgrove; the draft has both |
| jays-92-93 | JAYS_1992_93 (59) | MLB season stats | none |
| jays-2015-16 | JAYS_2015_16 (75) | MLB season stats | none |
| jays-playoff-homer | JAYS_PLAYOFF_HOMERS (37) | MLB postseason stats | none |
| sens-70-points | SENS_70_POINTS (12) | NHL stats API | none |
| sens-defenceman | SENS_DEFENCEMEN (140) | NHL stats API (listed position) | none |
| sens-2017-run | SENS_2017_RUN (26) | NHL stats API | none |
| sens-playoff-goal | SENS_PLAYOFF_GOALS (89) | NHL stats API | none |
| sens-100-pim | SENS_100_PIM (27) | NHL stats API | none |
| mlb-mvp | MLB_MVP (163) | MLB awards + Wikipedia (1911-14, 1922-29) | Wikipedia's multiple winners all present |
| mlb-500-homers | MLB_500_HR (28) | MLB career leaders | Wikipedia: same 28 |
| home-run-derby | MLB_HR_DERBY (37) | MLB awards | Wikipedia: 36 of 37 parsed (Soto not picked up) |
| raptors-2019 | RAPTORS_2019 (22) | Wikipedia season page (stats + playoffs) | trades table only |
| nba-dunk-contest | NBA_DUNK_CONTEST (34) | Wikipedia table | none. ONE source |
| super-bowl-winner | SUPER_BOWL_WINNERS (23 names, 20 teams) | Wikipedia table | nflverse results, 1999 on: agree |

## The 11 unused lists
- **MLB_3000_HITS was wrong**: 100 catchers (Yogi Berra, Buster Posey...). The API call had no `statGroup`, so it read a fielding table. Deleted.
- **MLB_MVP** started in 1931, so Babe Ruth (1923) and Ty Cobb (1911) were misses. Fixed: 18 early winners added.
- **NFL_FIRST_PICK** had a wiki page title in it ("List of second overall NFL draft picks"). Deleted.
- Deleted as not worth a prompt (no group hook): MLB_ROOKIE_OF_YEAR, NBA_ROOKIE_OF_YEAR, NFL_MVP. NBA_CHAMPIONS: nearly the same answers as nba-team.
- Kept and rebuilt without the page-view ranking (Wikimedia and Wikidata answer 429 here): MLB_500_HR, MLB_HR_DERBY, MLB_MVP, NBA_DUNK_CONTEST, SUPER_BOWL_WINNERS.

## Checks
- 1,003 answers a fan might type and 210 wrong ones: 0 failures after fixes. NOT blind: written after seeing the lists. First run: 6 real misses
  in about 1,000 (NY Giants, NY Jets, SF 49ers, Baltimore, Fred, Khawi), all fixed. Three misspellings with a wrong first letter
  (carlsson, fanuef, kachuk) stay misses: the matcher's first-letter rule.
- Every list name and alias judged on its own prompt (5,192 inputs): no real answer misses.
- Each Play of the Game fact was read in its source (Wikipedia page or league API). Counts in notes come from the APIs.
- `npm test` 23/23, `tsc` clean.

## Doubts
- Everyday-word surnames alone ("Key", "Bell", "White") pay a Final Blow even when the full name pays more: the existing `surnames` rule,
  same as the older roster prompts. `validAnswers()` then lists those players twice (jays-all-star: 85 rows for 67 players).
- jays-first-rounder counts supplemental first-round picks (Syndergaard, Paxton, Musgrove), and the hint says so.
- raptors-2019: ESPN's season roster endpoint returns today's team, so it couldn't be used as a check.
- Two throwaway notes are common knowledge, not looked up: Kawhi's four bounces and Blake Griffin's car.
- jays-100-rbi was skipped: nearly the same names as jays-30-homers.
