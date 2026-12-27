# Answer matching: design

Code: `src/lib/match.ts` (normalisation, index, matching), `src/lib/scoring.ts` (`judge()`: tiers, caps, retry),
`src/lib/lists*.ts` (generated lists), `src/lib/validate.ts` (bank rules, James test, golden checks).
Tests: `src/lib/game.test.ts` (CI gate: `npm test`, also run by `npm run build`). Adversarial scan: `scripts/eval.mjs`.

## Goals, in priority order
1. **A real answer is never marked wrong.** Lists are complete, aliases cover what fans type, small typos pass.
2. **Garbage never scores.** Typing a common name or word ("James", "Karen", "house") must not be autocorrected into
   an obscure answer: Krillion's "James method" exploit.
3. **When unsure, ask, don't guess.** A risky correction gets "Check your spelling!" (once per prompt, clock running).
4. Fast on a mid-range phone; small downloads.

## Client-side, on purpose
Matching runs in the browser. There is no server: the game is a static site, so it works offline, costs nothing to
host, and keeps Matt's games in localStorage. The cost is that answers ship to the device. Mitigations:
- Each generated list is its own lazily-loaded chunk, fetched only when a game deals that prompt.
- Production builds **veil** the prompt bank and every list (rot13 letters, rot5 digits; `src/lib/veil.ts`,
  `vite.config.ts`). It stops accidental spoilers (devtools, a glance at the bundle), not a determined reader. Hashing
  the keys would hide them better but would make typo matching, partial names and the recap's answer reveal
  impossible, so it isn't worth it for a gift between friends. Gzip compresses veiled text as well as plain text.

## Normalisation (`norm`, `key`): the same for answers, aliases and input
1. Unicode NFKD, combining marks removed (é → e), lower case; æ œ ø ł ß đ ð þ ı ħ spelled out.
2. `&` → "and", `+` → "plus", `#` → "sharp" ("C#" = "C sharp").
3. Apostrophes and dots join letters ("Kai'Sa" = "Kaisa", "A.J." = "AJ"); every other non-letter/digit is a space.
4. A leading "the", "a" or "an" is dropped when more words follow ("The Weeknd" = "Weeknd", but "A" stays "a").
5. Number words become digits ("twenty one" = "21", "first" = "1st"), and a number word glued to its neighbour is the
   same name (`spelt`: "Dark Zero" = "DarkZero", "zerohour" = "Zero Hour"); Roman numerals II–XX after another word
   become digits ("Jarvan IV" = "Jarvan 4"). A lone numeral stays a word ("Malcolm X", "Xi").
6. `key` = normalised words without spaces ("Spiderman" = "Spider-Man" = "spider man").
7. English plurals fold word by word (apples, cherries, boxes) when the folded form points at exactly one answer.
   A plural typed for a singular answer counts on every prompt ("Posters" = Poster). A singular typed for a plural
   answer counts only on `nouns: true` prompts and team-nickname lists ("Burger" = Burgers, "Rocket" = Rockets):
   for names it would accept "Edward" for Edwards and "yellow" for the player YellowS.

## The index (built once per prompt, cached; built behind the loading screen)
- **Hand answers** (`prompts.ts`): text and `aliases`. They always win: a list entry with the same key is skipped.
- **Generated list** (`alsoValid: "NAME"` → `src/data/lists/NAME.json`): every name in every tier.
- **Hand short forms for list entries** (`listAliases`), then **generated short forms** (`aliases` in the list file).
- Generated short forms are filtered twice:
  - at build time (`byQuantile` in `scripts/lib.mjs`): an alias shared by two entries, equal to another entry's name,
    shorter than 3 letters, or only digits is dropped;
  - at match time: a short form that's a common word ("Paul", "House", "Six") only points at a famous entry
    (Wrister or better), unless the list says `shortForms: "nicknames"` (team nicknames such as "Stars", "Wild").
- **Collisions** between hand answers/aliases fail `npm test` with the two names.

## Matching order (first hit wins)
1. **Exact** key (answer, alias, list name, short form).
2. **Plural** (folded form, unique answer only).
3. **Typo** (`fuzzy`), all of these at once:
   - Damerau-Levenshtein (adjacent swaps are one edit) with a budget by the answer's length: **0 edits up to
     4 letters, 1 for 5–8, 2 for 9+**.
   - Same first letter (people almost never get the first letter wrong; this alone blocks Karen → Garen).
   - Same digits ("Set 13" never becomes "Set 12").
   - Multi-word names compare word by word, each word within its own budget, so a shared word can't carry the rest
     ("James Ford" is not "James Bond").
   - A missing or extra space costs at most one more letter.
   - The input is not a common English word or first name (`src/data/common.json`: wordfreq Zipf ≥ 3.5, 14,840 words,
     plus the James list). A real word typed on purpose is never "corrected" into another.
   - One odd word (`oddWord`): when every other word is exactly right and one of those has 5+ letters, the last word may
     have one typo even in 3 or 4 letters ("Alec Manoah" = Alek Manoah), or two if it's a 6+ letter word with the right
     letters in the wrong order ("Effiel Tower"). Never two of any other kind: that turned Darryl Sittler into Darryl Sutter.
     Real NHL players one letter apart (`REAL`: Justin Faulk and Justin Falk, the Sestitos, the Maloneys) are never fixed into
     each other.
   - **Unique winner**: two different answers equally close = ambiguous (→ "Check your spelling!").
4. **Part of a name** (`partial`): the input is a run of whole words inside a longer answer and at least half its
   length ("Bronze Dragon" → "Adult Bronze Dragon", "Brannstrom" → "Erik Brannstrom"). A single word must be 5+
   letters, not a common word, and point at exactly one answer; the words left over may not contain digits.

Extra words that change nothing are dropped before giving up (`lead` and `GAME`): a title in front of a character ("Uncle
Iroh"), a word for looks or age in front of an everyday thing on `nouns` prompts ("antique mirror", "fake plant"; never a
colour or a food word), and "game" behind a game when the prompt asks for one ("Twister game", not on the 225k-game list).

No phonetic matching: the first-letter rule plus the unique-winner rule already settle the cases a Soundex/Metaphone
tie-breaker would, and phonetic codes are what make Karen ≈ Garen. Add one only if the golden set shows real
phonetic misspellings failing.

## Scoring a corrected answer (`judge`)
- ~~A typo or partial match can't score above **Rare (Snipe, 60)**, unless it's one letter off a name of 9+ letters
  (a clear slip on a long name: "Heimerdinher").~~ Removed 2026-12-18 (James: "typo fixes do not alter the score"):
  a fixed typo or partial match scores the answer's full tier.
- During a round, a correction that would be capped, or an ambiguous one, returns **"Check your spelling!"** instead
  of scoring. Matt gets one retry per prompt while the clock keeps running; at the buzzer, the capped result counts.
- After every answer the reveal shows the tier, the points, and "counted as <canonical name>" when the input was
  corrected. The recap reveals the Michigan and every answer by tier.

## The James test (CI gate)
`src/data/james.json`: 287 inputs (Ludwig's "James", "Earl", "Merle", "Sonos", ~200 common first names, ~80 common
words). `npm test` types every one into every prompt. A hit only passes if it's an exact listed name or alias
("Jordan" really is a country), or a short form of a famous entry. Typo, partial-name, or obscure-short-form hits
fail the build. A second check fails if more than 150 exact hits pile up (lists swallowing ordinary words).
`scripts/eval.mjs` runs the same scan with the 2,000 most common English words too, and compares two checkouts.

## Performance (Node on a laptop; a mid-range phone is roughly 5–10× slower)
- Judging (464,261 calls): p50 0.002 ms, p95 0.002 ms, max 2 ms. `npm test` fails if any prompt averages more
  than 2 ms per answer.
- Index build (first call per prompt): p50 0.09 ms, p95 0.9 ms, but the biggest lists take their time: 1.3 s for video-game (225,000 names), 0.5 s for
  tv-show. So `indexing()` is a generator, and the browser runs it in 6 ms slices (`slices.ts`), with the next rounds built while one is played. `index()`
  runs the same steps in one go (tests, scripts).
- Downloads (gzipped, 2026-12-27): 0.2 MB to the start screen; then only the categories and lists a game deals (a category is 25 KB on average, the
  biggest 130 KB). The service worker saves the rest in the background for offline play (about 9 MB).

## Measured against the old engine (commit 71edc15)
Adversarial scan (`scripts/eval.mjs`, 287 James inputs + 2,000 common words × 203 playable prompts):

| | old engine | new engine |
|---|---:|---:|
| James-list inputs that scored by accident | 620 | 0 |
| Common words that scored by accident | 2,219 | 0 |
| Judge latency p95 | 0.19 ms | 0.002 ms |

Golden-set false-reject and false-accept rates were in `docs/AUDIT.md` (removed; see git history).

## Exact-only names (`exact` in a list file, Dec 2026)
Some real names are too many or too word-like to typo-match: every IMDb series down to 20 votes, every page on the
Marvel and DC wikis, a show called "House". They sit in the list file's `exact` array and count only when typed exactly
(case, accents and punctuation still forgiven): Bar Down, or a Wrister when the name is a common word or first name.
A hand answer or an ordinary list entry always wins over an exact-only one.

### Subtitles (2026-12-18)
A name "A: B" (or "A – B") also answers to "A" and "B". "A" (the bare title) only for a famous entry (Snipe or better)
or a series (two or more "A: …" entries; the most popular gets it), and a one-word common title only for a famous one:
"Captain Toad", "WarioWare", "Avatar" count; "Breaking Bad" ≠ "Breaking Bad: Original Minisodes". "B" needs two or more
words and isn't an edition phrase ("New Horizons", "Treasure Tracker"; not "Definitive Edition"). Generated short forms
never take a key a real name or hand alias already has. A final lone "V" after a word reads as 5 ("GTA V" = "GTA 5").

### Titles and wiki redirects (2026-12-18)
A leading title drops when the rest isn't a common word ("Sir Roland" = "Roland", "Lady Sif" = "Sif"; "Stone" ≠ Dr. Stone).
"Doctor/Dr", "Mister/Mr", "Saint/St" are one word. Lists built from wiki categories (`cats`/`both` in inside.mjs) take every
redirect into those pages as an alias (`redirectsInto` in lib.mjs): old names ("Superstorm"), short forms ("EDZ"),
misspellings and real names. Small game lists where short forms are normal ("Sub", "Spain") set `shortForms: "nicknames"`.
Fan-wiki character casts (`wiki()` in wikis.mjs) take the wiki's redirects too, minus descriptions ("Zuko's mother",
"Unnamed fire Avatar": you need to know the name) and common dictionary words ("Pirate" for Patchy the Pirate; WordNet via
`words.py dictionary`). Their lists set `shortForms: "names"`: a unique first name that is also a common word counts
as a Wrister ("Val" = Val Johnson), so typing "Gary" on a 2,400-character cast can't pay a Bar Down.
Wikidata casts (`wd()` with `shortForms: "names"`): when two characters share a first name, it goes to the one with 10×
the sitelinks ("Sansa" = Sansa Stark, not the book-only Sansa Hunter); otherwise it's ambiguous and dropped.

### Bare titles and split words (2026-12-23)
A bare title that is one everyday word ("Order" = The Order: 1886, "Cities" = Cities: Skylines) counts, at a Final Blow at most.
One word typed as two ("Watch Tower") follows the same part-of-a-name rules as the whole word, so it can also get "Which one?".
