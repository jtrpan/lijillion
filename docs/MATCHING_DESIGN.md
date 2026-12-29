# Answer matching: design

Code: `src/lib/match.ts` (normalisation, index, matching), `src/lib/scoring.ts` (`judge()`: tiers, messages, what goes back in the box),
`src/lib/lists*.ts` (generated lists), `src/lib/validate.ts` (bank rules, James test, golden checks).
Tests: `src/lib/game.test.ts` (CI gate: `npm test`, also run by `npm run build`). Adversarial scan: `scripts/eval.mjs`.

## Goals, in priority order
1. **A real answer is never marked wrong.** Lists are complete, aliases cover what fans type, small typos pass.
2. **Garbage never scores.** Typing a common name or word ("James", "Karen", "house") must not be autocorrected into
   an obscure answer: Krillion's "James method" exploit.
3. **Show, don't guess.** A corrected answer goes in the answer box, and only a second Enter sends it (James, 2026-12-29). See "Autocorrect".
4. **How an answer was typed never changes its points.** James, 2026-12-18 and again on 2026-12-29: "We are NOT changing the number of points
   awarded for getting autocorrected!!!!!! I've said this before!!!" An answer counts in full or not at all. A test fails if a cut comes back.
5. Fast on a mid-range phone; small downloads.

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
   for names it would accept "Edward" for Edwards and "yellow" for the player YellowS. On `names` prompts nothing folds ("bonos" isn't two
   Bonos), apart from well-known titles.

## The index (built once per prompt, cached; built behind the loading screen)
- **Hand answers** (`prompts.ts`): text and `aliases`. They always win: a list entry with the same key is skipped.
- **Generated list** (`alsoValid: "NAME"` → `src/data/lists/NAME.json`): every name in every tier.
- **Hand short forms for list entries** (`listAliases`), then **generated short forms** (`aliases` in the list file).
- Generated short forms are filtered twice:
  - at build time (`byQuantile` in `scripts/lib.mjs`): an alias shared by two entries, equal to another entry's name,
    shorter than 3 letters, or only digits is dropped;
  - at match time: a short form that's a common word ("Paul", "House", "Six") only points at a famous entry (Final Blow or better), unless
    the list says that short forms are normal there (`shortForms`: "Stars", "Wild", the plane called "Betty"). It pays what the answer pays.
    On prompts that ask for names, the rules under "Names" decide instead.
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
   - Up to 6 letters, a wrong letter has to be one that somebody who means the word could type: next to the right one on the keyboard, a vowel
     for a vowel, or one that sounds alike. In a short everyday word only the keyboard counts. This stops "bonos" from being Bonds, Bones or
     Botos (`honest`). A letter too many, too few or swapped always passes.
   - **The nearest spelling wins; as near to several, the lowest-scoring answer** (James, 2026-12-29: "it SHOULD autocorrect by lowest scoring
     answer first"). It used to be the first in the alphabet.
4. **Part of a name** (`partial`): the input is a run of whole words inside a longer answer and at least half its
   length ("Bronze Dragon" → "Adult Bronze Dragon", "Brannstrom" → "Erik Brannstrom"). A single word must be 5+
   letters, not a common word, and point at exactly one answer; the words left over may not contain digits.

Extra words that change nothing are dropped before giving up (`lead` and `GAME`): a title in front of a character ("Uncle
Iroh"), a word for looks or age in front of an everyday thing on `nouns` prompts ("antique mirror", "fake plant"; never a
colour or a food word), and "game" behind a game when the prompt asks for one ("Twister game", not on the 225k-game list).

No phonetic matching: the first-letter rule plus the unique-winner rule already settle the cases a Soundex/Metaphone
tie-breaker would, and phonetic codes are what make Karen ≈ Garen. Add one only if the golden set shows real
phonetic misspellings failing.

## Autocorrect (2026-12-29)
James: "instead of immediately accepting the input, apply autocorrect to the text field itself and then have them click enter a second time. That
way, the user can verify if the autocorrect successfully autocorrected to what they want beforehand."
- `judge()` says what a typed text comes to; `fixed` is what goes in the box first. Whoever plays shows it (`tipFor()`), scores nothing, and the
  second Enter sends what's in the box by then. `fixed` typed out always reads as that very answer, with nothing left to fix (tested).
- It fixes the spelling. On prompts about people and characters the box gets the full name ("Ovechkni" → Alex Ovechkin), because what was typed
  points at one person already. It never adds a name that anybody could have guessed: "Smiht" becomes "Smith", which then needs a first name.
- It costs nothing but time: no whiff, no life, no end of a streak. The same misspelling typed again in solo means that wasn't it, and it's
  judged as it is (that's how a Twitch channel one letter off a famous one gets its live check).
- At the buzzer in solo an answer that was typed in time counts, misspelled or not. A name that still needed its first name doesn't.
- **Nerf This!**: the player's own browser does all this before anything is sent (`Session.aim`), so the mech moves on the second Enter and nobody
  waits for a trip to the host. A browser that hasn't got the answers yet says so (`raw`), and the host sends the fixed text back. Tabs from
  before 29 Dec 2026 can't ask, so the host takes a misspelled answer from them right away.
- After every answer the reveal shows the tier, the points, and "counted as <canonical name>" when that isn't what was typed.

## Names (2026-12-29)
Prompts whose answers are names say so: `names: "people"`, `"cast"` (characters), `"titles"` (shows, games, channels) or `"drivers"` (F1). James's rule for a last name:

> if it's a "common"/"easily guessed"/"generic" last name - we dont give it. It requires the first and last name. Doug Smith. Mike Smith. You should
> not be able to get free points or a free answer in Nerf This simply by guessing random last names like Smith, Cane, Bishop, etc. However, unique
> last names like "Ohtani" or "Ovechkin" [...] can be given with the last name guess only.

| typed | what happens |
|---|---|
| "Ovechkin": one person here has it | counts, at full points |
| "Tkachuk": several do | the lowest-scoring of them goes in the box (on equal points the best known), with the first name selected: Enter takes him, typing "Brady" over it makes that Brady Tkachuk. In Nerf This! a bare last name works once per question, also one that a single person has. After that: "Matthew Tkachuk's been said. Know another one?", and it takes the full name. The words are the same whether or not there is another one: the second Tkachuk is for whoever knows that he exists. For the same reason the box never says "there are more" |
| "Smith", "James", "Bishop": anybody would guess it | "“Smith” is too common on its own. First and last name, please." The same words whether or not the list has one. It takes the full name |
| "Mike", "Brady", "Kevin": a first name | the same, also right after "Smith" or "Tkachuk" |

James's summary (2026-12-29): "UNIQUE last names can be autocorrected to have a first name filled out for you, but can be used only once - and common last names
will never have a first name autocorrected for you, but can be used multiple times", with a different first name each time.

First names (2026-12-29): "this applies to first names too. You cant just spam Mike, Doug, Brady, Nathan, Kevin, Kyle, etc. and get autocorrected into last names.
These first names are way too common."

- **Too easy to guess** (`isGeneric`, `src/data/generic.json`, made by `scripts/generic.mjs`): one of the 500 commonest last names in the US or a
  common first name (US Census 1990), a first name that 12 or more players on our lists have, or an everyday English word (WordNet, plus the
  small words, days, peoples and famous places it leaves out or writes with a capital: "You", "Friday", "German", "York"). So Matthews, Curry, Brady
  and Price need their first name; Crosby, Kane and Ohtani don't. `KNOWN` in the script holds the exceptions.
- **The rarer first names** (`isFirstName`: the rest of the census, and any that two players share, like "Braden" or "Antti") ask for the full name
  too, unless somebody here has it as a last name or goes by it, written by hand ("Kobe", "Teemu", "Sid"). One of a kind ("LeBron", "Giannis",
  "Dikembe") counts alone. A nickname from Wikipedia's lists that's just another first name is dropped, in the source step and here: they have
  "Doug" for Wayne Gretzky, "Kevin" for Jyrki Jokipakka and "Gary" for Carey Price.
- **People**: a hand-written alias that's only a generic first or last name doesn't count either. Nicknames that are everyday words do ("Rocket").
  Somebody whose whole name is one word (Drake, a band called Rush) counts by it. "Alex" and "Alexander" Ovechkin are one person.
- **Characters**: somebody people really know by one word counts: every hand-written answer and alias ("Mike" on Stranger Things), the famous head of
  the list, on a ranked list codenames in its best-known twentieth ("Bishop", "Blade" on Marvel), and the words in the prompt's `alone`
  ("Todd" on The Simpsons). The other Garys and Bobs need their full name.
- **Titles**: a one-word everyday title counts for the games and shows people know, not for the 200,000 others.
- **Drivers** go by the last name, so any of those is enough ("Hamilton", "Hunt"). A common first name isn't ("Max", "Lewis", "Kevin"); "Lando" and
  "Kimi" are. A last name that's a common first name counts for the known ones ("Russell"), not for a Team Wipe nobody meant (Jimmy Bryan).
- **No `names`**: the group and campaign prompts, where James himself can be the answer, and gamer tags.
- A new list of people needs `names: "people"`. Then look at `alone` and the hand aliases, and add golden cases: `accept`, `reject`, and `ask` for a
  real name that isn't enough on its own.

## Songs, albums and artists (2026-12-29)
Matt asked for them ("a song with over 250 million streams"), James for a tool that can verify an answer. No list by hand can, so:

**The numbers** come from kworb.net (streams and monthly listeners: every artist with 500,000+ of them, their songs and albums) and MusicBrainz and
Wikidata (release dates and track counts from MusicBrainz's whole database, gender, country), collected once a month by `.github/workflows/music.yml` (`scripts/streams/`). Spotify's own
data tool is out: its rules forbid trivia games. The list files hold rows, not tiers (`works`, `artists` in `src/lib/lists.ts`), so the result can show
the number. `shape()` cuts them into tiers when they load, the more streams the fewer points: these lists run to thousands of hits that everybody knows,
so Final Blows go down to 1.7·n^0.56 and Headshots to 8·n^0.6 or a third of the list (2,000 at most).

**Podcasts** are an ordinary list: the top 200 of Apple's charts in Canada, the US, the UK and Australia, overall and in 19 categories. Nobody publishes
how many listeners a podcast has, so the prompt says "popular" and no number.

**A title** (`src/lib/works.ts`):
| typed | what happens |
|---|---|
| "Blinding Lights" | counts as its most streamed song, and the result says whose and how often it was played |
| "Hello by Adele", "Adele - Hello", "Hello, Adele", "hello adele" | that song. Part of the artist's name is enough ("Kendrick"), one of them if it took two, or a guest: "Uptown Funk by Bruno Mars" is Mark Ronson's |
| "Hello" | two artists have one and they pay differently: "Hello by Adele" goes in the box, like a last name that several people have. Enter takes it |
| "Home", "I Love You", "Daniel" | one word, or a few that are under ten letters together, all of them everyday words or a first name (`easy`): it counts alone when it's one of the 1,000 best-known titles there (2,500 for a few words; `famous` in the list file sets it lower where people know fewer, like this year's albums), otherwise "“Home” could be anybody's. Whose is it?", with "Home by " in the box. The same words whether or not the list has one, so nobody finds out by trying |
| "Frozen soundtrack", "The Lion King by Disney" | the soundtrack, because who knows who made it? |
| "Skyrim", "CHROMAKOPIA", "CHOOM" | what people call "The Elder Scrolls V: Skyrim", "CHROMAKOPIA +" and "춤 (CHOOM)": `calls()` in `scripts/streams/titles.mjs` |
| "Blindng Lights" | the spelling goes in the box first, as everywhere. With the artist next to it a typo is fixed in any title, on its own only in the 12,000 best known |
| "Beautiful Things" on a prompt for 2025 | everybody means Benson Boone's, which is from 2024: it asks whose, and "by Megan Moroney" counts (`notTheirs()` in build.mjs: three times the streams of the one that's on the list) |
| "Gurenge", "A Cruel Angel's Thesis" | titles that are in another alphabet on Spotify, the way people type them: `SPELT` in nicknames.mjs |
| "Hello by Drake", "Adele" | a miss that says so: "“Hello” is on the list, but not by Drake", "Adele is who made it. What's it called?" |

Versions fold into their song (live, remix, remaster, "feat."), and editions into their album, as long as the number is about all of them.

**The live check** (`src/lib/musicbrainz.ts`): no list holds every album, so on four prompts a miss with an artist next to it is looked up on MusicBrainz
from the player's browser. Never a bare title: every everyday word is an album somewhere. It pays a Team Wipe, or says why not ("has 12 tracks").
When MusicBrainz is busy or the phone is offline it says that, and the miss stands. Streams can't be checked live: nobody who has them lets a page ask.

**Artists** are one file (`SPOTIFY_ARTISTS`), and a prompt picks its part of it: `alsoValid: "SPOTIFY_ARTISTS#female"` (`VIEWS` in lists.ts). Everybody else in
the file gets a reason: "Drake is a man", "aespa already had music out in 2020". In that file, `who` is F, M, N (non-binary), GF or GM (a group of women, or of men: Wikidata has the members), GX (both) or G (a group whose members nobody lists).

**A band called Rush.** One in fifteen everyday words is some artist's whole name, and one in ten first names. So an everyday word or a first name counts alone
only for artists with 20 million monthly listeners ("Queen", "Drake", "Adele") and podcasts at the top of the charts ("Serial"). The others need one word
more, and the box asks for it: "“Rush” is too common on its own. A band, a singer, a rapper? Add that." Then "Rush band" counts, and so do "The Who" and "T.I.",
because nobody types those by accident. "Lisa from BLACKPINK" is Lisa. A first name is never a typo of anything: "Adriana" isn't Ariana Grande.
Measured on 29 Dec 2026 with 14,840 everyday words and 3,386 names on all sixteen prompts: about 1 in 100 score, at most.

**Nicknames** ("Gaga", "TTPD", "Country Roads") are in `scripts/streams/nicknames.mjs`, by hand, and count alone, everyday word or not. When a small act has the
same name ("Bruno"), the star is meant if he has ten times the listeners.

**Answers in prompts.ts** are written "Title by Artist" and find their row by title and any one of its artists. `npm test` fails when one isn't on the list,
because then it isn't true: a new month's numbers can do that.

## The James test (CI gate)
`src/data/james.json`: 287 inputs (Ludwig's "James", "Earl", "Merle", "Sonos", ~200 common first names, ~80 common
words). `npm test` types every one into every prompt. A hit only passes if it's an exact listed name or alias
("Jordan" really is a country), a short form of a famous entry, or the name of a thing on a list where short forms are normal ("Betty" is a
bomber). Typo, partial-name, or obscure-short-form hits fail the build. The test after it types all 1,400 generic names into every prompt that
asks for a person: none may score. A second check fails if more than 150 exact hits pile up (lists swallowing ordinary words).
`scripts/eval.mjs` runs the same scan with the 2,000 most common English words too, and compares two checkouts.

## Performance (Node on a laptop; a mid-range phone is roughly 5–10× slower)
- Judging (464,261 calls): p50 0.002 ms, p95 0.002 ms, max 2 ms. `npm test` fails if any prompt averages more
  than 2 ms per answer.
- Index build (first call per prompt): p50 0.09 ms, p95 0.9 ms, but the biggest lists take their time: 1.3 s for video-game (225,000 names), 0.5 s for
  tv-show. So `indexing()` is a generator, and the browser runs it in 6 ms slices (`slices.ts`), with the next rounds built while one is played. `index()`
  runs the same steps in one go (tests, scripts).
- Downloads (gzipped, 2026-12-27): 0.2 MB to the start screen; then only the categories and lists a game deals (a category is 25 KB on average, the
  biggest 130 KB). The service worker saves the rest in the background for offline play (about 8 MB), all but the lists
  of songs, albums and artists (another 8 MB): those come when their prompt is dealt, today's match as soon as the game is open.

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
only for the ones people know (see "Names"), so typing "Gary" on a 2,400-character cast can't pay a Team Wipe.
Wikidata casts (`wd()` with `shortForms: "names"`): when two characters share a first name, it goes to the one with 10×
the sitelinks ("Sansa" = Sansa Stark, not the book-only Sansa Hunter); otherwise it's ambiguous and dropped.

### Bare titles and split words (2026-12-23)
A bare title that is one everyday word ("Order" = The Order: 1886, "Cities" = Cities: Skylines) counts for a well-known entry, and pays what the
whole title pays (since 2026-12-29; it used to pay a Final Blow at most).
One word typed as two ("Watch Tower") follows the same part-of-a-name rules as the whole word, so it can also get "Which one?".
