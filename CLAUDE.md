# Mattillion: notes for Claude

A Krillion-style daily trivia game ("name the rarest valid answer") that James (the user) is building as a
Christmas 2026 gift for the whole friend group: James/Aurelin, Berke/Ren, Braedan/Phillipa, Sanad/Spaceius, Matt/Garrick, Alex (DM), Josh, Paolo, Jamie.
**It is NOT a Matt game any more** (James, 2026-12-25): never single Matt or Garrick out in new wording, spread prompts and notes over everybody. Static Vite + React + TS + Tailwind app; no backend, saves in localStorage only. Guesses go to James's Google Form (src/lib/guesslog.ts, his call, 2026-12-25).
Player-facing docs: README.md. The rules for writing prompts are in Claude's memory, and summarised below.

## Commands
```bash
npm run dev            # dev server (--host, so it's reachable from a phone)
npm run edit           # prompt editor (editor.html): click-edit prompts/answers, saves into prompts.ts + runs tests
npm test               # bank rules, James test, golden set, speed (node --test, Node ≥ 22.18 for native TS)
npm run build          # test → tsc --noEmit → vite build. Must stay green.
node scripts/rank.mjs [ids] [--write]            # points by a real number where there is one (docs/RANKING.md); without --write it only shows
npm run data           # rebuild every src/data/lists/<NAME>.json (NHL/MLB/Jolpica/Leaguepedia/Wikidata/Riot/...; cached 24h)
node scripts/build-data.mjs NHL_TEAMS            # dry-run one list: prints tiers, writes nothing
node scripts/build-data.mjs --write NHL_TEAMS    # rebuild + write just that list; --list shows every source
node scripts/check.mjs draft.ts golden.json      # check draft prompts (same rules as npm test); --replace for rewrites
node scripts/merge.mjs draft.ts                  # merge checked drafts into prompts.ts (the editor's writer)
node scripts/eval.mjs [--root <old checkout>]    # FRR/FAR on the golden set, James + 2,000-word scan, latency
MUSIC_DATA=<folder> node scripts/streams/build.mjs   # the music lists, from what scripts/streams/{kworb,musicbrainz,podcasts,dump}.mjs collected (music.yml, monthly)
node scripts/generic.mjs <wordnet dict> <names>  # rebuild src/data/generic.json (last names and words too easy to guess; the script says where both come from)
.venv/bin/python scripts/words.py zipf apple     # wordfreq/WordNet helper (setup: python3 -m venv .venv && .venv/bin/pip install -r scripts/requirements.txt)
```

## Where things live
- `src/data/prompts.ts`: THE file James edits: hand-written prompts, answers, fun facts, INTRO_MESSAGE, LAUNCH_DATE (2026-12-25), DAILY_DIVES, ROASTS.
- `src/data/lists/<NAME>.json`: GENERATED answer lists (one per list, with source, date, method, query, URLs). Never
  hand-edit; override tiers in prompts.ts (hand answers always win). Sources: `scripts/sources/*.mjs`, helpers `scripts/lib.mjs`.
- `src/data/golden.json` (per prompt: must `accept`, must `reject`, must `ask` for the rest of the name), `james.json` (James test), `common.json` (never-autocorrect words),
  `generic.json` (names and words too easy to guess to count alone as somebody's name).
- `src/lib/match.ts`: normalisation, per-prompt index, typo/partial matching + guardrails. Design: `docs/MATCHING_DESIGN.md`.
- `src/lib/works.ts`: songs and albums ("Hello" = "Hello by Adele"); `src/lib/musicbrainz.ts`: the live check on four of them. Lists with a number per answer
  (`works`, `artists`) and `SPOTIFY_ARTISTS#female` are explained in docs/MATCHING_DESIGN.md, "Songs, albums and artists".
- `src/lib/scoring.ts`: judge() (what a guess comes to, and what goes back in the box first), tiers, ranks, share text.
- `src/lib/validate.ts`: bank rules shared by the tests and scripts/check.mjs. `src/lib/lists*.ts`: list registry + loaders.
- `src/lib/daily.ts`: date keys, dive selection, localStorage records, streaks.
- Nerf This! (online): `src/lib/party.ts` rules on one Room object, `session.ts` hosting/joining/taking over, `net.ts` relays + WebRTC, `components/Party.tsx`.
- `src/lib/game.test.ts`: the build gate. `scripts/qa.mjs`: the browser checks; `.github/workflows/browsers.yml` runs them in Chrome's, Firefox's and Safari's
  engines on every pull request (`node scripts/qa.mjs --browser firefox|webkit`; WebKit on Linux isn't an iPhone: keyboard, sound and home screen still need one).
  WebKit's Linux build crashes now and then when a card shakes (a null pointer in its own ThreadedCompositor; `dmesg` shows it), so the checks switch the shake off there.
- **How a build is split** (`answers()` in vite.config.ts, 2026-12-27): dev reads prompts.ts whole; a build cuts it into `assets/bank-<hash>.js` (questions, settings and every
  answer file's version, no answers) and `assets/answers/<category>.txt`, next to the lists' `<NAME>.json.js`. So changing an answer changes one small file and
  the bank, never the game's own file. `src/lib/files-built.ts` reads them (`files.ts` in dev), `lists-browser.ts` decides when: `prepare(p)` before a round, `prepareRest()`
  behind it. **In a build `p.answers` is undefined until its category is loaded**: check `hasAnswers(p)`, or `await loadAnswers([p])`.
- **Nothing may freeze the screen**: indexes are built and files read in 6 ms slices (`slices.ts`). In `indexing()` (match.ts) every loop over a whole list needs a `yield`.
  `scripts/qa.mjs --only heavy --heavy` measures it on a browser slowed down four times.
- `docs/`: AUDIT (old engine), MATCHING_DESIGN, KRILLION_RESEARCH, MATT_FACTS_NEEDED, PLAN.
- `public/sw.js`: small service worker: the page comes from the network first, files with a version in their name or address from the cache; saves everything
  for offline play after the first visit, and later only what changed (`asset-manifest.json`). Not the songs, albums and artists (8 MB, as much as all the other lists together;
  `late` in vite.config.ts): a phone gets one when its prompt is dealt and keeps it. `heavy()` in lists-browser.ts says which prompts still wait for one: Practice and Nerf This! never
  open with one, and take another prompt when it isn't there in 6 s. `src/lib/pack.ts` packs the biggest (ALBUMS 3.9 → 2.6 MB); it needs them in `inOrder()`, which streams/build.mjs does.

## Rules for prompt content
- **Never reveal the Play of the Game (one-in-a-krillion) right after a round** (James, 2026-12-17): only in the recap (Nerf This!:
  on the final screen), unless the player scored it. Hints and notes must not name it either.
- Players: the group, mostly from Ottawa. Short, simple prompts; no book trivia; easy geography is fine. **No in-game cosmetics** (skins etc).
- **A group or campaign prompt must need the group or the campaign** (James, 2026-12-29): "What the fuck is name a color from our DnD campaign hello?!?!? A colour are u joking?!??!" and "Cut those too
  easy where u can basically guess anything", but then: "No no no keep those that are funny and also those for which even tho any guess basically counts knowing a niche answer is worth a lot".
  Claude's reading, not his words: a prompt goes only if most everyday guesses score AND it's neither funny nor pays a lot more for a niche answer. The test, before adding one: write down twelve words a
  stranger would try, before looking at the answers. If nine or more score, it needs the group's own quotes and jokes, or plain guesses worth 30 at most and the answers that take knowing the
  campaign worth far more (campaign-weapon, campaign-reading). No colours, numbers, body parts or any other small set where the usual words all count. Cut, do not add them back: campaign-colour,
  campaign-number, campaign-body-part, campaign-clothes, campaign-sound, campaign-animal, campaign-liquid, james-ow-hero, braedan-nhl-team, music-genre-vote,
  halifax-cook-off, fight-tier-list (James, 2026-12-31, on halifax-cook-off: "This qualifies as a terrible question because you can just guess any name from our group and it counts.") and campaign-party (James, 2026-12-31: "“Name a member of our D&D party” is too eazy"). A group prompt where one of the boys' names
  scores on its own needs more than the name: trivia-2024-scenario takes what happened in a scenario, not whose it was.
- Every prompt: ≥6 valid answers, ≥4 tiers, exactly one `one-in-a-krillion` with a `funFact`. The test enforces this.
- **Facts must be verified** (Wikipedia/official wikis) before writing them. Trim any claim you can't confirm.
- **How it was typed never changes the points** (James, 2026-12-18, again 2026-12-29): "We are NOT changing the number of points awarded for getting autocorrected!!!!!! I've said this
  before!!!" No cap, no cut, for a typo, a short form or a last name: an answer counts in full or it doesn't count. A test fails if a cut comes back. **Never add one.**
- **Autocorrect goes in the answer box, a second Enter sends it** (James, 2026-12-29): "apply autocorrect to the text field itself and then have them click enter a second time". As near to
  several: "it SHOULD autocorrect by lowest scoring answer first". It fixes spelling and never gives away a name anybody could have guessed.
- **Last names** (James, 2026-12-29): "if it's a "common"/"easily guessed"/"generic" last name - we dont give it. It requires the first and last name. Doug Smith. Mike Smith. You should not be
  able to get free points or a free answer in Nerf This simply by guessing random last names like Smith, Cane, Bishop, etc." Unique ones ("Ohtani", "Ovechkin") count alone. Shared ones
  ("Tkachuk"): the lowest-scoring one goes in the box. A new prompt about people gets `names: "people"`, characters `"cast"`, shows, games and channels `"titles"`, F1 drivers `"drivers"` (any
  last name is enough there): docs/MATCHING_DESIGN.md, "Names". Group and campaign prompts have no `names`.
- **First names** (James, 2026-12-29): "this applies to first names too. You cant just spam Mike, Doug, Brady, Nathan, Kevin, Kyle, etc. and get autocorrected into last names. These first names are
  way too common." For a real person a common first name alone never counts, also not right after "Smith" or a used "Tkachuk": it takes the full name. One of a kind ("LeBron", "Kobe") and real
  nicknames ("Sid", "Doc") do. Wikipedia's nickname lists had "Doug" for Gretzky and "Kevin" for Jokipakka ("How tf did Kevin become Jyrki"): `onlyOne()` in scripts/lib.mjs drops those.
  A character counts by the one name that everybody calls them ("Mike" on Stranger Things), at full points; somebody from a copied wiki list doesn't.
- **In Nerf This! a bare last name works once per question** (James, 2026-12-29): unique last names "can be used only once - and common last names will never have a first name autocorrected for you,
  but can be used multiple times". After that it says "Matthew Tkachuk's been said. Know another one?", whether or not there is one: "that also requires you to know that there is another Tkachuck".
- **A star who just joined a team is no deep cut** (James, 2026-12-29, on Brady Tkachuk at 85 in Florida): team lists go by games played for that team, so give stars who move a hand answer: Final Blow
  (30) for the ones everybody knows, Headshot (60) for good regulars. Old-timers with a short stop (Orr in Chicago, Sundin in Vancouver) stay deep cuts.
- **One person, one entry**: a second source that spells somebody differently puts him on the list twice, with other points. Pairs go in `SAME` in scripts/lib.mjs.
- **Judging is Krillion-style: anything not on the list is a Miss, on every prompt** (`closed` no longer changes scoring).
  So every list must be COMPLETE: thousands of answers for big categories, plus aliases (real names, nicknames, handles).
  Part of a listed name counts if it's ≥ half of it ("Bronze Dragon" → "Adult Bronze Dragon"), never just a number away.
- **Sources: purpose-built databases first, Wikipedia last** (James's rule). NHL stats API (Sens, by games played), MLB
  Stats API (Jays), Jolpica (F1), Leaguepedia Cargo (LoL esports: teams, roles, games played), PokéAPI CSVs,
  HearthstoneJSON, IMDb datasets + Wikidata (films/TV, `scripts/sources/screen.mjs`), Wikidata SPARQL for everything else
  (`general.mjs`: sitelinks = familiarity), Riot Data Dragon, Open5e. Leaguepedia/MediaWiki rate-limit with HTTP 200
  + {error}: build-data retries and never caches those.
- Rarity (Krillion's method, reverse-engineered: it ranks by IMDb votes / Goodreads / Linguabase familiarity, then
  calibrates with player data). We use games played / IMDb votes / Wikidata sitelinks (Wikipedia page views are 429'd).
  The data never assigns Plankton; Plankton answers are hand-picked in prompts.ts.
- **Points from real numbers** (`node scripts/rank.mjs`, 2026-12-29): best is how many people can name an answer (JetPunk's "type them all" quizzes, `scripts/ranks/recall.mjs`), then
  pick rates, times bought, copies sold (`scripts/ranks/*.json`). `scripts/ranks/plan.mjs` says which number ranks which prompt and which answers a person pinned, with the reason. `docs/RANKING.md`
  lists every prompt and why the others are judged. It keeps each prompt's number of answers per tier and its 100-point answer. Start from the prompts.ts before the ranking: a second `--write`
  moves hand answers another step. Sporcle's robots.txt shuts out AI readers: don't use it. JetPunk: one page at a time.
- **Krillion's tier sizes** (docs/KRILLION_RESEARCH.md): ~3 plankton, 0-2 too-clever, then schooler ≈ 3.1·n^0.26 and
  rare ≈ 1.7·n^0.56 (5 and 8 when n ≤ 50), the rest deep-cut. build-data cuts every list to this (`krillionShape`).
  Where a list's own order is poor (sitelinks for common nouns, ID order, recent page hits) the prompt sets
  `headByHand: true`: the list only says what counts and every tier above is a hand answer.
  On top of that (James, 2026-12-24: no 786-name dump where 721 names pay a Team Wipe), `wipeFrom()` in match.ts: lists over
  60 names pay Team Wipes only past the better-known half, and unranked ones pay Headshots at most.
  lol-champion's tiers and the friend-group prompts are James's: don't re-tier them.

## Gotchas
- Tests run TS natively in Node: import with `.ts` extensions, erasable syntax only (no enums/namespaces).
- Never return a value from a React effect: newer Chrome's `window.scrollTo` returns a Promise, which crashed the app once.
- Wikipedia rate-limits (HTTP 429). build-data waits ~1 s per request and caches. Use `prop=pageviews` with `pvipcontinue`.
- **macOS blocks this folder for the `claude` process** (it lives in iCloud-synced ~/Documents). Ghostty has Full Disk
  Access but `claude` is checked as its own app; access breaks after Homebrew updates claude-code. Symptom: "Operation
  not permitted" listing the project root / scripts/, while files stamped with com.apple.macl (e.g. src/) still work.
  Fix: give the claude binary Full Disk Access, or move the project out of ~/Documents (e.g. ~/Developer).

- **Fan wikis:** their MediaWiki APIs work from scripts (`api(host, …)` in lib.mjs; fandom hosts are bare, Wikipedia
  and Wiktionary need `/w`), but web-fetch agents get 402/403 from fandom, Bulbapedia and UESP. `scripts/sources/wikis.mjs`
  builds full casts from wiki categories. Don't spoof browser headers to get past a bot block.
- **Wikidata coverage:** check every class list with 30+ answers everyone knows before trusting it. Found so far:
  Pomeranian is a "dog variety", Carcassonne a "tabletop game", the Hudson a subclass of river, Dutch not a "modern
  language", lakes needed < 35 sitelinks for Lake Simcoe. People lists rank by sitelinks among those whose description
  says the role first (`role:` in general.mjs), else George VI is a top tennis player.
- **Wikidata:** many people now have only a `mul` label (Kevin Durant): `wikidata()`/`LABEL` in lib.mjs fall back to it.
  GROUP_CONCAT queries time out: fetch flat rows and group in JS. Deep class trees need `P31/P279*`; consoles are classes.
  Classes are patchy for some things (US cities miss LA; islands miss Hawaii; Canadian TV misses Letterkenny): run
  `has.ts`-style coverage checks with 20+ answers you know before trusting a list.
- **`shortForms: "nicknames"` must come from the source**, not just the JSON: several lists were migrated with it and
  a rebuild silently dropped it (team and continent lists did; fixed). Set it where short forms are the normal name
  (teams, F1 drivers, PMs, circuits by city); elsewhere famous common-word short forms go in prompts.ts listAliases.
- **norm() turns number words into digits** ("Iz*One" → "iz 1"), drops apostrophes/dots and a leading "the/a/an".
- **NHL stats API:** page with a secondary sort on playerId (ties repeat/skip players otherwise). It files the old
  Winnipeg Jets (1979-96) under today's Jets (franchise 35). Rosters are live: Brady Tkachuk is a Panther in 2026-27.
- **WordNet + word frequency can't rank common nouns** ("date", "jack" come out as top fruits). Noun prompts (fruit,
  bird, weapon) need word-association data (SWOW); none exist yet.
- The James test counts only words a *generated list* accepts (hand aliases are deliberate). Cap in game.test.ts:
  check new hits are real surnames/titles before raising it.

## Progress log
- **2026-12-01**: Game built and verified end to end: daily/unlimited/archive/Puffer Party, recap, share text,
  sounds, offline SW. Bank grew to 61 prompts (7 are `placeholder: true` friend-group prompts that James must fill in).
  Data pipeline added (`npm run data`, 28 generated lists).
- **2026-12-02**: Batch 3 applied: 73 prompts (12 new: cyberattack types, D&D spells/monsters, Destiny exotics,
  Hearthstone sets, Runeterra regions, Japanese/Korean food, kitchen tools, US states, Canadian cities, esports orgs),
  aliases-as-links ("Bruins" counts as Boston Bruins), no-repeat daily cycles with a theme mix. Data regenerated
  (37 lists), build green (10 tests). Git initialised; pushed to `https://github.com/jtrpan/mattillion.git` (private).
- **2026-12-07**: Friend-group batch: 79 prompts. Real prompts from the D&D vault + the group's game-show decks
  (campaign-party (cut 2026-12-31), garrick-spell, campaign-npc, campaign-running-joke, group-games, game-night-round, wheel-of-fun);
  the Garrick and "James's elf" placeholders were replaced (James's character Aurelin is a female half-elf).
  Research notes: untracked FRIEND_FINDS.md. Discord history export is being added to James's Trissin bot (t!export).
  Later the same day: Discord exported (Lijiang Tower = main group server, DMON = James+Matt). Added
  raid-late-excuse (replaced placeholder-late), matt-dm-item, matt-catchphrase. 82 prompts. Leads: FRIEND_FINDS.md §D.
- **2026-12-08**: Full Lijiang Tower read finished (Gemini did 12 chunks; 24 Claude subagents did the rest). 1,049
  finds merged in ~/Documents/Personal/Projects/Lijillion/lore/ALL_FINDS.txt; count.py there counts mentions in the raw export.
  Batch 4: 87 prompts (was 80; the "82" above was a miscount) (alex-catchphrase, discord-emote, fantasy-baseball-team, matt-main, matt-roast, group-restaurant,
  group-copypasta, + raid-late-excuse excuses). Unbuilt leads + questions: FRIEND_FINDS.md §E. DMON (James+Matt
  server, 200k msgs) is still unread. 
- **2026-12-09**: HOCKEY NIGHT retheme (James asked for a new concept Matt loves; he's getting Sens jerseys). Tiers
  are goal types on screen (Empty Netter / Spin-o-rama / Wrister / Snipe / Bar Down / The Michigan / Off the Post) but
  keep their old ids in code and data. Arena background + puck mascot (Puck.tsx), ShotTracker replaces the depth gauge,
  Celebrate (confetti, hats on the ice for 351+, goal light + horn for a Michigan), Puffer Party → Shootout, ranks
  Healthy Scratch → One in a Matthew, "Dive #N" → "Game #N". Tier words inside notes were rewritten to match.
  Added: Trophy Case (Stats.tsx, careerStats in daily.ts), manifest + puck icons (installable), prompt editor
  (`npm run edit`). Batch 5 prompts: sens-captain, sens-coach-gm, nhl-award, hockey-penalty, hockey-slang (Wikipedia),
  apex-legend (Apex wiki), f1-nickname (chat). Then yg-artist, t1-player (Liquipedia; Rekkles = Michigan),
  valorant-agent, lck-team, and alex-banned (real, from chat; replaced its placeholder). 98 prompts.
  Placeholders are now kept out of every game (PLAYABLE in daily.ts) so made-up "facts" never reach Matt.
  Headless screenshots: Chrome over CDP (no extension needed). DMON: only aggregate counts used; it is private
  and is not to be mined further without James.
- **2026-12-10 → 12-12**: Rebuilt the answer engine (match.ts: same-first-letter typos, unique winner, common-word
  guards, "Which one?" for ambiguous partials, correction cap at Snipe; old engine had 3.9% false rejects, 2.0% false
  accepts, 620 James-test accidents; new: 0/0/0 on the golden set, which isn't held-out: see docs/AUDIT.md in git history). Lists
  moved to one lazy-loaded JSON each with provenance. Bank 98 → 424 prompts (421 playable, 259 with golden cases):
  34 NHL franchises, films by studio/director/franchise, TV, Pokémon, Hearthstone, geography, characters, closed lists.
  Drafts were written with scratch generators (gen*.py) and merged with scripts/merge.mjs after check.mjs.
- **2026-12-12 (later)**: James: "don't use Wikipedia if it isn't reliable; reverse-engineer Krillion". Done:
  retry after a miss (Krillion's rule), Krillion tier sizes on every list (`krillionShape`) and hand-ranked heads,
  `headByHand` on 31 prompts whose list order was poor. Purpose-built sources replaced Wikipedia for NHL/MLB teams
  (league APIs), Overwatch (its wiki), Linux (DistroWatch), casts (fan wikis), LoL champion picks (Leaguepedia), NFL QBs
  (+ nflverse). Coverage passes with ~2,500 answers everyone knows found real misses in ~40 lists (Pomeranian, Dutch,
  Lake Simcoe, the Hudson, Carcassonne, Fredericton, Blue Rodeo, Network, Pokémon, Survivor, unagi, garam masala,
  blender, bender, celly, tilly): queries widened, the rest hand answers. Raptors games-played parse fixed. 424
  prompts, 8,525 hand answers, 226 lists; golden set 0/0, James test 0 failures (list-hit cap 200).
- **2026-12-12 (night)**: coverage passes 4-6 (~4,000 known answers over ~200 prompts) and fixes at the source:
  `nick()` in match.ts ("Alex Albon", "Ollie Bearman": short first names), NHL players ranked by fame (sitelinks ×
  log games), full casts from fan wikis (`castOf` in wikis.mjs: GoT/LotR/HP), League nicknames (riot.mjs NICKS),
  LCK_TEAMS from Leaguepedia, "X and the Y" film subtitles, D&D spells/monsters from every edition (Forgotten Realms
  Wiki on top of the SRD), team lists via `teams()` in core.mjs (nicknames on, MLB's old names from its team-history API,
  NBA/NFL moves by hand; nhl-team stays today's 32 with an old-teams trap), HSBG hero short names, distro/browser
  suffixes stripped, HS sets by place name. An alias scan (every generated alias judged on its own prompt) found the
  common-word guard eating famous short forms (Matthews, Harden, Zelda, CoD, Swiss): fixed with hand listAliases, not
  by loosening the guard (Snipe-level let "Ryan" = Bobby Ryan through on team rosters).
- **2026-12-12 (late)**: James: host on GitHub Pages, repo public, push everything. Live at https://jtrpan.ca/mattillion/
  (`.github/workflows/pages.yml`: every push to main deploys; CI only runs `vite build`). Private notes
  (FRIEND_FINDS/FRIEND_PROMPTS/PROMPT_BANK) are gitignored. Launch week checked with a faked clock (Sneak Peek → Game #1
  at midnight, streaks, archive, offline): fine; fixed one real bug: adding prompts reshuffled every future dive, so
  `freshDive()` now skips anything played in the last 60 days. Held-out accuracy test (docs/AUDIT.md, in git history): ~0.5% real
  errors, fixed (Battlegrounds short names, penalty traps on hockey-slang). Editor shows each prompt's generated list
  heads (click to override). 9 new group prompts (Paolo/Josh nicknames, energy drinks, where bad players get sent,
  fight tier list, Halifax moments, every D&D character, Discord names, 2025 bingo card): 433 prompts (430 playable).
- **2026-12-13**: James keeps the repo public (decided; don't re-ask). 6 group prompts from the Discord export and
  the D&D vault: discord-channel, discord-bot, campaign-place/-creature/-item/-faction (vault Locations/Creatures/Items/
  Factions; Correspondence/, James's private roleplay, was left out: ask him before using it). Daily dives now deal the friend-group and
  campaign prompts first (`GROUP` in daily.ts), spread so Matt never goes two days without one (tested). Christmas Day
  ends on merry-christmas. Michigans are unique across the bank (6 duplicates swapped: Alomomola, Furfrou, Ball Fetch,
  Flin Flon, Briar, Mata). 439 prompts (436 playable, 50 group/campaign). Checked and skipped for thin data: group trips,
  2023 fantasy football, Pokétwo catches, Sens players Matt mentions (his Sens talk is in DMON), incidents, server names.
- **2026-12-13 (later)**: 15 more prompts (454, 451 playable): berke-roast (group);
  sens-goalie, sens-first-rounder, nhl-gm (Matt's Zito take), stanley-cup-winner, ice-throw (Hamburglar burgers),
  siege-operator (Sens is an operator), destiny-raid-boss, ow-map, williams-driver, tate-mcrae-song, joker-actor,
  chess-opening (Lichess DB; Matt's one posted game = Alekhine). New sources: SENATORS_GOALIES, SIEGE_OPERATORS,
  TATE_MCRAE_SONGS (Deezer: rank = plays; MusicBrainz 503s without a contact UA), OVERWATCH_MAPS, CHESS_OPENINGS.
  Skipped: a generic superpower prompt (the Superpower Wiki names are formal, "Fire Manipulation", so "fire" or
  "laser eyes" would miss); NHL mascots already existed: grep the ids in prompts.ts for a topic before drafting.
- **2026-12-13 (night)**: 14 more (468, 465 playable), each with a Matt/group hook from ALL_FINDS "|MATT]" lines:
  super-bowl-mvp, nba-mvp, olympic-hockey-gold, calder-/norris-/vezina-winner (NHL records API award-details),
  nhl-500-goals (stats API), ottawa-born-nhl (new OTTAWA_BORN_NHL: `nhl()` now takes a report, "bios" filters by
  birthCity), hockey-movie, lol-game-mode (Riot queues.json), siege-season, marathon-shell, ow-ultimate, destiny-dungeon.
  Matt's own quotes added as notes (Stützle OT, Norris PP, Jansen, Brandon Miller, Siakam, NewJeans, TFT). tft-set,
  sens-nickname and the Sens playoff prompt already existed: read the full prompt list (grep "^    prompt: ") first.
- **2026-12-13 (late night)**: 10 more (478) + ~50 quote notes. first-overall-pick (records API draft), worlds-anthem,
  owl-team, goalie-goal, nhl-1000-points (stats API, dated "as of December 2026": Panarin/Karlsson are close), nhl-arena
  (Wikipedia arena list + Wikidata names: old sponsor names are aliases), f1-pole, f1-sprint-winner (Jolpica),
  presidents-trophy, conn-smythe. Notes: a scan of Matt's and the boys' chat lines against existing answers
  (scratchpad mattscan.ts) gave "You, 2023: ..." / "Alex, 2023: ..." notes on ~50 answers (skip skin/cosmetic lines).
  its-over already existed: grep ids AND prompt texts for the topic word before drafting.
- **2026-12-13 (small hours)**: 12 more (490). marathon-faction, world-series-mvp / cy-young (MLB Stats API awards
  WSMVP, ALCY/NLCY/MLBCY), nba-finals-mvp, hart-winner (records API trophyId 8), ea-nhl-cover (Wikipedia series table,
  regional covers in, "citation needed" store covers out), team-colour + team-no-s (puzzles checked against all 124
  NHL/NBA/MLB/NFL team lists: "Predators" hides "red", the Cardinals are named for the colour), never-won-cup (as of
  the 2026 Final), f1-grand-prix (Jolpica race names: in 2026 the Bahrain GP ran at Sepang because of the Iran war and
  Spain moved to Madrid), hockey-insider (group: tweet links in the export counted by X handle, a good group source),
  sens-30-goals (stats API, franchiseId 30). Skipped: 2023 fantasy football standings (only in an image).
- **2026-12-13 (dawn)**: 10 more (500). ow-hero-country / siege-op-country / valorant-agent-country (wiki infobox
  nationality/birthplace/origin; Valorant's live in Template:Agent Infobox Shortcut), f1-driver-country (Jolpica
  standings, not /drivers: that one lists practice-only drivers), sens-birth-country (stats API bios), nhl-moved-team,
  jays-30-homers (MLB Stats API teamId 141), nhl-50-goals, ow-real-name (hero names alone are misses), game-rank
  (28 tiers across six games; Deadlock's are Initiate..Eternus, not the old Alchemist/Arcanist). match.ts: NOT_PLURAL
  stops the name "Frances" folding into France (it was 7 of the James test's 200 list hits; the cap counts every
  non-exact match, hand answers included).
- **2026-12-13 (evening)**: James: every prompt's answers must come from FETCHED data, complete, with all forms and
  aliases ("if you can think of one real answer it rejects, the prompt is broken"). Bank cut to 380 (no geography,
  nature, movies, cars, tennis, golf, airlines; K-pop is girls only). The rebuild is split into lanes
  (docs/REBUILD_ANSWERS.md, AGENTS.md, GEMINI.md: now only in git history), worked by other AI tools in their own git worktrees:
  ../Mattillion-codex (codex/answers), -gemini, -cursor, -copilot. They never push main; Claude reviews and merges
  (first merge done: codex 17 commits + gemini 2). Claude did: NHL trophies/stats/draft (records + stats APIs, new
  scripts/sources/sports.mjs), MLB awards (MLB Stats API), Deezer songs helper (TWICE widened to every song, BABYMONSTER,
  aespa), K-pop soloists (Wikidata) and girl groups (dbkpop+Wikipedia+Wikidata), Ottawa places (Wikidata, Gatineau stays
  a trap), NBA players (nba_api static index), hockey slang (+Wiktionary), cut-offs removed (swimmers, Marvel, DC).
  match.ts: lists over 10k names match their Bar Down tail exactly (speed test). Status after the second merge
  (codex 0287bb4 + copilot 4137874): 188/380 ticked; codex lane 30 left, open lane 10 left (no complete public source),
  gemini lane 101 (Codex top-down after its own lane, Copilot bottom-up; Gemini CLI personal login is dead),
  friend-group 51 (Claude only, private data; later, when usage allows).
  Claude's helper scripts: ~/Documents/Personal/Projects/Lijillion/tools (ship.sh = test-gated commit+push).
- **2026-12-17**: Third merge (codex 331328a + copilot 8172010), reviewed and fixed (docs/REBUILD_LOG.md in git history, last section): then 12 leftovers from wiki categories: 304/380
  ticked. Codex and Copilot are out of quota until January, so the 25 public leftovers are Claude's too. After removing a
  sitelink cutoff, always list the answers that got RARER in a replay, not only the ones that became a miss.
- **Still open**: no placeholder prompts are left; the cooking premise may be wrong (barely any Matt cooking in the chat). Answers must be short and nameable: matching is exact-ish, so long phrases rarely score.
- **Next (agreed 2026-12-02)**: rank answers per prompt type, since there will never be enough players to calibrate:
  common nouns (fruit, weapon) → Small World of Words association counts for the most common answers + subtitle
  word frequency for the rest; films → IMDb vote counts; famous people → Pantheon / Wikidata language-edition count;
  companies → views + language-edition count. Huge lists (film, person, company, weapon) are lazy-loaded per prompt,
  sorted by popularity, with tier taken from position. No AI "simulated players" (they'd all give the same answers).
  Page views alone fail for common nouns (Durian 570k views beats Orange 484k). James reviews the top ~50 of each
  new list himself (not Matt: spoilers); fixes go in as prompts.ts overrides.
  Films are done (IMDb votes). Fruit is not: page views are 429'd and word frequency failed (see Gotchas).
  Also waiting on James's answers to friend-group questions (late excuses, Alex's bans, Matt's dishes/disasters,
  Garrick, James's elf, Matt's gifts, group members, campaign NPCs, shared games/mains, Ottawa hangouts, running jokes).
- **2026-12-17 (later)**: "Inside the game" batch, James's idea: 43 prompts with a modifier (a Protoss unit, a champion from
  Noxus, an Overwatch tank, a WEAPON item in Deadlock, a Pokémon item that HEALS, a mission from the Wings of Liberty
  campaign). Bank 380 → 423. Sources: `scripts/sources/inside.mjs` (+ HSBG_DEATHRATTLES / HSBG_DIVINE_SHIELDS in hearthstone.mjs).
  James's rule: **no "main story character" prompts**; "from the X campaign / world / planet / region" is fine.
- **2026-12-17 (night)**: James: "there is no worse feeling than having an actual rare, niche answer and then you don't
  accept it". Every objective prompt is now checked against a SECOND independent source (friend-group and campaign
  prompts are James's to review himself). `scripts/second.mjs` (config `SECOND`, output `scripts/sources/second.json`,
  merged by `addSecond` in lib.mjs on every build) adds every real name the second source has and we lacked: fan-wiki
  character categories (Simpsons +4,980, SpongeBob +781, Friends' Gary/Doug/Joanna), Marvel/DC wikis (+43,690/+17,234),
  IMDb series under the vote floor, Wikipedia categories, MITRE ATT&CK, MusicBrainz songs, Wikipedia roster categories.
  `scripts/sources/wide.mjs` builds the wide food/esports/hack/menu lists now attached to their prompts.
  New tier `exact` in list files: names that only count typed exactly (Bar Down; a common word or first name Wrister),
  so huge or name-like lists can't catch typos. The James test now caps only hits worth more than a Wrister.
  Second pass on League looks (fixed: Lux isn't red-haired; 15 champions added). Fixed: "A. J. Burnett" lost its "A"
  as an article. Commits 13bea90, 36568ec.
- **2026-12-18**: Every public fun fact checked against its source (scratch `facts.mjs`: names and numbers must be on the
  page). 51 rewritten to say only what Leaguepedia (Cargo), Riot lore bios (universe-meeps), Data Dragon, CommunityDragon
  TFT, HearthstoneJSON, Bulbapedia, open5e/wikidot and Wikipedia say (e.g. Odjick is "the Algonquin Assassin", Mata was
  tournament MVP, Kingfish/Hawes and "gone within months" Battlegrounds claims dropped). Rule: a fun fact states nothing
  its source doesn't. Second sources added: Leaguepedia RosterChanges (subs, trainees), K-pop wiki idols/girl groups,
  Wikipedia rosters (NHL/NBA/Jays/Raptors), Nintendo games, Ottawa neighbourhoods, cheeses and board games.
- **2026-12-18 (later)**: James's ideas: category packs (`PACKS` in daily.ts, toggles on the start screen, saved per device;
  Practice and Shootout only, the daily game stays the full mix), "That should count" share button on a miss, and flash:
  goal calls (SNIPE!/BAR DOWN!/THE MICHIGAN!), screen shake, puck shot, count-up points, jumbotron prompt, red edges and
  a tick in the last 5 s, crowd camera flashes, title sheen, button glint. Sounds (all synthesized in sound.ts): crossbar
  ping for Bar Down, crowd roar, the organ's "Charge!" after the Michigan horn, buzzer on time-out. Music: a prompt's
  `music` field plays a 30 s Apple preview after the shot (src/lib/music.ts, iTunes Search API, CORS-open; Apple asks for
  the link back the card shows): the song Matt named, or the artist he named ("{answer}"). Full-screen effects go through
  `Overlay` (a portal): a transformed parent traps position:fixed.
- **2026-12-18 (evening)**: Background themes under the question (`themeFor` in music.ts: by prompt id, else category;
  40 tracks, all checked on Apple; Blizzard and Nintendo music isn't there). A theme is skipped when its title or artist
  would score on that prompt (no free answers: The Avengers, Halo were caught). The organ "Charge!" is the puck drop on
  every question. Logo exits mid-game on a second tap (daily: that shot is a miss, like a reload). Homepage: Bungee font
  (OFL, src/assets), letters drop in, career ticker, December/January snow, pulsing Drop the Puck. Shot clock is one CSS
  animation. Unreproduced report: red edges + time-out buzzer on the question after a last-5-seconds answer.
- **2026-12-18 (night)**: James: **typo fixes never change the score** (the Snipe cap on corrections, CORRECTION_CAP, was
  Claude's invention and is gone; only "Which one?" for a typo that fits two answers remains). Matching: a leading title
  is dropped when the rest is a whole name ("Princess Azula", "Uncle Iroh", "Fire Lord Ozai"; TITLE in match.ts). Fan-wiki
  character lists add each character's unique first name and surname as aliases ("Astrid" = Astrid Levinson; castNames
  in wikis.mjs, character/family categories only). Twitch: TwitchTracker's top 20,000 by followers and hours watched
  (exact only, login suffixes dropped: jeefhs → Jeef) + a LIVE check on a miss (`live: "twitch"`, IVR API, 500+
  followers, has streamed, not banned) because no list has every channel. Packs: all off now greys out Practice and
  Shootout (no silent fallback). James plays on the dev server: every file Claude saves hot-reloads it to the start
  screen while the old question's audio keeps going. That is not an app bug; tell him, don't chase it.
- **2026-12-18 (late night)**: Krillion study (headless, cookies rejected) → our version. Recap: count-up score, shot chart
  (the net from the front, a puck per shot by tier, tier column right of the post), share, a box score whose rows open
  inline with a search that judges ANY answer (real judge + Twitch live check), tier chips with counts and the full list
  (Michigan pinned with its fun fact), then the standings. Smoothness: every screen change goes through `smooth()` in
  ui.tsx (View Transitions + flushSync); `vt-header`/`vt-hud` hold still, `vt-main` slides+crossfades; never fade a
  whole screen in from opacity 0 (that was the "black screen"). A game waits only for the current shot's list.
- **2026-12-18 (small hours)**: James: **no prompts naming famous swimmers** (famous-swimmer, its SWIMMERS list and source removed), but
  swimming/pool/lifeguard prompts are wanted (Matt was a National Lifeguard for years). Added swim-bag, pool-thing,
  lifeguard-gear, lifesaving-award (Lifesaving Society's own program pages; no robots.txt), first-aid-kit. Hand tiers
  are Claude's guess: James (a swimmer) reviews them. Anything swim- or pool-related counts (bikini, towel). James
  doesn't want group prompts with ≤6 real answers. `views()` (12-month page reads) moved into lib.mjs.
- **2026-12-18 (small hours, later)**: James gave Matt's Steam library to design prompts INSIDE those games (not a "name a
  game from his library" prompt: Matt plays on many other launchers and consoles; that prompt was made and removed). 16 prompts,
  `scripts/sources/steam.mjs`: Civ V civs/leaders/wonders, Marvel Snap cards/locations (snap.fan + wiki: the Snap wiki
  misses Thor/Wong; marvelsnapzone.com blocks AI bots, don't use it), BTD6 towers/heroes/upgrades, RoR2 items/survivors,
  Slay the Spire relics/cards, BG3 companions, Humankind cultures, Helldivers 2 stratagems (model codes stripped),
  Brawlhalla legends. headByHand: the heads are Claude's picks, all checked to exist in the list. New categories are in
  the games theme + "Other games" pack. Not done: Avorion, Total War: Warhammer II, Monster Hunter, Borderlands, XCOM 2.
- **2026-12-18 (James away, alias pass)**: lists built from wiki categories take the wiki's own redirects as aliases (old names,
  short forms, misspellings, real names: `redirectsInto`/`redirectsOf` in lib.mjs), minus descriptions ("Zuko's mother") and
  common dictionary words. Leading titles drop ("Sir Roland"), Dr = Doctor. Casts: a common first name is a Wrister
  (`shortForms: "names"`). Coverage passes over ~4,000 known answers (steam, inside-game, swim, League, Overwatch, Pokémon,
  D&D, HSBG, characters) → verified fixes: BTD6/Civ/Snap/RoR2/HD2 short forms, StS token cards, Corvus, Odin, Kerrigan,
  Avernus, Milk Bucket, Kiri, Jesse McCree, Deadlock's old Skill Rating badges (Alchemist/Arcanist/Archon), every Olympic
  swimming event since 1896 + the 2028 50s, every style on Wikipedia's List of swimming styles (lifeguard tows), Lifesaving
  Society awards from its sitemap (Assistant Instructor, Rescue Award of Merit...). Checked and left as misses: Riot's
  "unaffiliated" champions on region prompts, HSBG minions that only grant Divine Shield, RLSS UK's Distinction.
  Later: Wikidata casts (GoT, Simpsons) get `names` too; a shared first name goes to the far more famous owner ("Sansa"
  = Sansa Stark, not Sansa Hunter: 10× the sitelinks), common dictionary words never ("Pie" for Hot Pie). GoT now has
  every book character (An API of Ice and Fire; the hint says show or books; awoiaf.westeros.org is behind a Cloudflare
  bot check, not used). HP/LotR/Star Wars lists are unused by any prompt.
- **2026-12-19 (James away, alias pass 2)**: more coverage passes, fixes at the source. `wikiRedirects()` in lib.mjs (a wiki's
  redirects into a list's pages, minus descriptions/junk; `{ fragments: true }` keeps section redirects). Real names now count
  on Overwatch/Apex/Valorant/Siege lists and their role lists (Apex: infobox realName). Deadlock: Hero Labs heroes (Fathom,
  Trapper, Wrecker) + codenames. Pokémon: every PokéAPI form name (Primal Groudon, Origin Giratina, "Giratina Origin"); on type
  prompts only forms of that type; Gigantamax forms on pokemon-giant typed in full only (list `exact` names skip title drop).
  F1: entrant names per season (Oracle Red Bull Racing...) and track redirects. CoD: Zombies wonder weapons are guns on
  bo1/bo2-gun (golden rejects from before the hints widened flipped), wiki redirects on every CoD list, PaP names on
  wonder-weapon. MKWii battle courses count. Reach model codes. Sens chat nicknames on sens-player. merge.mjs/editor bug fixed:
  rewriting a multi-line header field (listAliases) left its old lines. Tried and reverted: folding every list name whose
  short form is a hand answer into that answer (Neil Brady → Brady Tkachuk, Robot Krabs → Mr. Krabs); did it by hand for
  50 verified pairs instead.
- **2026-12-19 (James away, alias pass 3)**: redirects everywhere. `second.mjs` now stores each second source's wiki redirects
  to the names it adds (`aliases` in second.json, merged by addSecond/build-data; the list's own aliases win). `wide()` lists
  (food, esports, hacks, burger chains, gear) take Wikipedia's redirects to their category pages (Perogies → Pierogi, Micky
  Ds, Wannacry). `cats()`/`both()` in inside.mjs take every redirect to their pages, not only redirects filed in the
  category. Destiny lists moved onto `cats()` (+ exotic infobox `othernames`). Cocktails + Wikipedia non-alcoholic mixed
  drinks and IBA cocktails; pizza toppings + Salumi and hot sauces; breads + every national bread category and flatbread
  dishes; Canadian food + provincial cuisines (retailers/people dropped); D&D planes + para-elemental names; SC units +
  campaign heroes (with first/last names); K-pop groups + Wikipedia redirects that are spellings of the name (`spelling()`
  in kpop.mjs: redirects to group pages are mostly songs and members); NHL team abbreviations from the NHL API (NYR, TOR).
  Checked and left: Fatebringer (Legendary), TFT "Galaxy"/"Fate" short forms and Gjally (no source), Cats/Buds/Oil/B's
  (not on Wikipedia), Hearthstone hero names on hearthstone-class, Grim Reaper/Death Machine on bo1-killstreak.
- **2026-12-20**: James renamed the game **Lijiang Tower** (logo, tab, manifest, share text, top rank "Lijiang Legend",
  tagline "Merry Christmas, boys.", since Dec 28 James's "Happy New Year! China 2027 awaits" (two lines on a phone); URL path and localStorage keys stay `mattillion`). New intro text is James's.
  Cut korean-food / thai-food / vietnamese-food (James: no Matt hook); japanese-food stays. **Every prompt needs a group hook**
  (since 2026-12-22: anyone in the group, not just Matt) before effort goes into it. `wide()` can walk a category tree (`trees:`). D&D spells + dnd5e.wikidot table;
  D&D monsters + Wikipedia's per-edition monster lists. HSBG: a made-up word only one minion has is its name (Tethys, Blanchy).
  NHL: shared surnames go to the best-known player (byFame) / most games (byGames: it gave them to the fewest), Wikipedia's
  List of ice hockey nicknames on every NHL player list, `shortForms: "surnames"` (everyday-word surname = Wrister, no stems).
  **NHL stats API changed**: needs `seasonId<=… and seasonId>=…`, clauses in alphabetical order, no stat thresholds and no
  bios birthCity filter (both done client-side now).
  Later: Jays/Raptors on byGames + `wikiNicks()`/`onlyOne()` in lib.mjs (Wikipedia baseball/basketball nickname lists; a
  nickname counts where one player on the list has it); hockey nicknames the same way. League: champion full names from the
  League wiki's Module:ChampionData into riot.mjs NICKS (James: "nobody types full names", kept since harmless; Vander now
  counts as Warwick). Overwatch: infobox realname aliases. Pokémon: Nidoran/Bulba redirects. **Packs** (James): Games,
  Sports, K-pop, Music, D&D, TV & movies, Streamers, Friend group (campaign prompts live here), Everything else (food too).
  Music and Streamers have 2 prompts each: asked James whether to fold them back or add prompts (no answer yet).
  **Next**: D&D classes/conditions/damage types, Destiny, then other prompts; remaining Steam games (Avorion, TW:WH2,
  Monster Hunter, Borderlands, XCOM 2); paused MLB/NBA/NFL batch (untracked us-sports.mjs, don't stage).
- **2026-12-22**: Antigravity worked on branch `antigravity/answers` (commit 23b6f55 "Antigravity mid work", pushed): Destiny
  exotics from Destinypedia navbox templates, D&D classes (any edition) / monster types / 2024 SRD spells + FR redirects,
  Overwatch roles, golden cases. npm test was 17/17 on it. **Next session: review that branch, merge into main, then keep
  fixing prompts** (D&D conditions/damage types, Destiny, the rest). James works on `main` in this folder; agents should use
  their own worktree (`git worktree add ../Mattillion-antigravity antigravity/answers`).
- **2026-12-22 (later)**: Reviewed and merged `antigravity/answers` into main (595eceb): 17/17 tests, tsc clean. Note
  Antigravity also committed the paused `scripts/sources/us-sports.mjs` (+ MLB/NBA/NFL/Super Bowl lists) and
  `anime.mjs`; no prompt uses the sports lists yet, so they're inert until that batch resumes. **Next**: D&D
  conditions, Destiny, the rest; Music/Streamers pack question still open.
- **2026-12-22 (evening)**: **Lijiang Tower retheme** (James): the hockey theme is gone from main and kept on branch
  `hockey-night`. Tiers on screen (ids unchanged): miss Whiff 💨 · plankton Body Shot 🔫 · too-clever Boop 🌀 · schooler
  Final Blow ⚔️ · rare Headshot 🎯 · deep-cut Team Wipe 💥 · one-in-a-krillion **Play of the Game** 🎆. Ranks Bronze /
  Gold / Diamond / Top 500 / Lijiang Legend. No mascot (James): the logo is an original pagoda tower (`Tower` in
  src/components/Lijiang.tsx, which also has the night `Backdrop` skyline and `RoundTracker`; Arena.tsx and Puck.tsx are
  gone). Shootout → Free-for-All (FreeForAll.tsx), Trophy Case → Career Profile, Game #N → Match #N, Drop the Puck → Queue
  Up. Fireworks + rising sky lanterns (Celebrate), recap tower chart (lanterns hung by tier), sounds hit/whiff/ding/gong
  + a pentatonic round-start run. Icons redrawn (tower). Every tier tag in notes/rules was swapped by script (679 fields);
  ROASTS rewritten. hockey-slang's six "stealing off the scoreboard" traps (Michigan, Spin-o-rama, Bar down, Empty netter,
  Sniper, Wrister) are no longer on the scoreboard: re-tiered to schooler (rare for Michigan, Spin-o-rama), James to check.
  Internal names kept: tier ids, `michigans` in careerStats/localStorage, CSS tokens `font-arena`/`sens`/`ice`, `party` view.
  Headless walk-through: CDP over Node's built-in WebSocket (no puppeteer), Emulation.setDeviceMetricsOverride for phone size.
- **2026-12-22 (night)**: **Group-wide** (James): the game is for everybody now, not just Matt. Daily match = weighted
  random by game tier (`CATEGORY_TIERS` + `TIER_SHARE` in prompts.ts; `pickCategories` in daily.ts). James's ranking since
  2026-12-27: tier 1 Overwatch, Deadlock, Siege, F1, Friend Group, Our Campaign · tier 2 Destiny 2, League (+esports), Apex,
  Marathon · tier 3 Halo, Mario Kart, Smash (they grew up on those), Valorant, Pokémon, CoD, Hearthstone/BG, Smite, D&D,
  Root/Catan, TFT, Civ V · tier 4 (rarely played: three of the group or fewer) Monster Hunter, BG3, StarCraft II, For Honor,
  Counter-Strike, World of Tanks, War Thunder, Guild Wars, about 1 match in 14 between them · everything else misc (Matt's stuff stays). 7 different games per match (`gameOf` folds LoL+esports, HS+BG, NHL+Sens, D&D+campaign...); each category
  rotates its prompts (a pass's first third never repeats the last pass's end); the 60-day swap prefers the same category,
  else a weighted pick. Cycles/THEME/GROUP-first dealing are gone. Over a year: ~2.2 tier-1 rounds a match, but Deadlock
  has 4 prompts, OW 11, F1 10: **tier 1 needs dozens more prompts each** (then tier-3 games with none yet: Gigantic,
  Smite, MH, BG3 1, Root, Catan; then new interests: military history, metal/rock, country, Islam, memes, more K-pop;
  every D&D PC, not just Garrick). Interests per person: memory group-focus.md. Notes that said "You" (= Matt) now say
  "Matt" (34). Landscape/short screens: `short:` variant (max-height 500px) compacts the round screen.
  Renamed **Lijillion** (James picked it over Bastillion/Squadillion/Aegillion); the setting stays Lijiang Tower, and
  "Lijiang Tower" in prompts.ts sources/hints is the Discord server. Repo, URL path and localStorage keys stay `mattillion`.
- **Standing rule, which games get prompts** (James, 2026-12-27): a game being mentioned in the group's chat does not mean the
  group plays it. Never add prompts for a game that isn't in the bank without asking James first. Fortnite, Tarkov, PUBG,
  Battlefield, Roblox and Marvel Snap are out and don't come back. Monster Hunter, Baldur's Gate 3, StarCraft II, For Honor,
  Counter-Strike, World of Tanks, War Thunder and Guild Wars stay at three prompts each at most.
- **2026-12-27**: **Niche answers count** (James: "the MOST frustrating thing as a player is inputting a really really good niche answer
  that isnt accepted"). All 218 public prompts with hand-written lists read against real sources; most were complete sets, 60 of the ones that stayed were topped up
  (+996 answers, +2,483 nicknames), and racing-game got a list (RACING_GAMES 1,476: names read off
  published lists by hand, no script rebuilds it). The group's own rejected guesses count (Alec Manoah, Reeves, Ashe, AK74...). Three
  fresh sets of answers from pages nobody had tuned for: misses 278 → 70 of 563, 211 → 85 of 352, 263 → 115 of 421 on the first try (games since cut included), then
  the real ones were added. New matching rules in docs/MATCHING_DESIGN.md. His limit: an answer nobody could ever type isn't worth
  adding (Troy Baker as the voice of Siris).
- **2026-12-27**: roblox-game is cut (James: "None of us play roblox"). Do not add it back.
- **2026-12-27**: **Rarely played games stay small** (James: "Only keep For Honor and CS. But this level of 'rarely played' (<=3 group
  member players) should be small. Monster Hunter, BG3, Starcraft, For Honor, World of Tanks, War Thunder, Guild Wars, etc"). All 19
  Fortnite, Tarkov, PUBG and Battlefield prompts are cut: do not add them back. For Honor and Counter-Strike keep three easy prompts
  each, in categories of their own. New: World of Tanks (2), War Thunder (2), Guild Wars (3). At most three prompts per tier-4 game,
  none that only a regular could answer. No prompts about games the group does not play.
- **2026-12-27**: The two Marvel Snap prompts are cut, with their lists. Slay the Spire, Risk of Rain 2, Brawlhalla and poker stay
  (James: "leave brawlhalla and slay the spire", "leave ror2 and poker").
- **2026-12-27**: **Faster** (James: "Optimizations, smoothness, lag, support for different browsers"). First visit 1.35 MB → 0.2 MB, an update of five prompts 1.45 MB → 0.17 MB, longest
  freeze on the biggest list 6.9 s → 0.15 s (browser slowed down 4×), same verdicts as before on 1.7 million answers. Oldest browsers it's checked in: Safari 15.4's engine, Chrome 107,
  Firefox 105; anything older gets a message instead of an empty page. Animate `transform` and `opacity` only: an animated box-shadow halved Safari's frame rate.
- **2026-12-27**: **Nerf This! without the wait** (James: "reports from friends that Nerf This is still laggy"). The mech used to wait for a trip to the host and back on every screen. Now every
  browser shows an answer on its way by the same rules (`foresee()` in session.ts) and the host's copy replaces it. The host keeps an answer that comes before its turn (`early`), takes guesses in the
  order they were made (`after`), and waits up to 5 s for one sent before its holder's fuse was out (`done`). Older versions know none of these fields: a match must work with old and new mixed, so
  **new fields only, never a changed one**. Only the holder's typing is sent, and what the clock moves (`Cord`, `useSecs`) redraws itself, never the whole match. `src/lib/session.test.ts` plays the real code over a bad line.
- **2026-12-27**: Three mahjong prompts in Board Games (James: "you can add mahjong"): a tile, a winning hand, a word from the table.
  Hong Kong, Chinese, Japanese, American and Singaporean play all count, by their English, Chinese and Japanese names. The pack
  "Hearthstone & Battlegrounds" is called "Hearthstone" now (James) and still covers both; `OLD_PACKS` carries the old name over.
- **2026-12-23** (integration branch `claude/keen-davinci-xpd6ji`, PR #1, not on main yet): content lanes merged (reports with sources,
  dropped ideas and doubts in `docs/lanes/*.md`, now only in git history). Tier 1 is no longer thin (Overwatch 40, F1 27, Deadlock 23). New: `diveFor()` itself never deals a
  prompt twice in 60 days, pinned days included; answer lists are self-contained files in `assets/answers/` (importing the main bundle
  started a second copy of the game mid-match). Prompts are for the whole group: write "Matt", not "you". Held back with
  `placeholder: true` for James: paolo-nickname, josh-nickname, bingo-2025, quran-surah (combat tier names next to surahs).
  Later: matches of Jan 8-21 tested again (`docs/lanes/january.md`, in git history): ~3% of blind answers were wrongly missed, fixed. All-type Battlegrounds minions count on
  type prompts. match.ts: aliases of a list's `exact` names count, typed in full only. `hearthstone.mjs` needs /usr/share/dict/words (it stops without it).
- **2026-12-27**: New look. Every point climbs Lijiang Tower (`Climb.tsx`; transforms and opacity only, so it stays near 60 fps on a phone).
  James wants more Overwatch and Deadlock: **the HUD is Overwatch** (slanted `.btn`/`.panel`, system condensed italic `font-arena`, kill feed, On Fire,
  Overtime, `.potg` intro, Victory/Defeat at 151, `won()`/`onFire()` in scoring.ts), the world was Deadlock (noir city, ziplines, the eye at the top) until Dec 29: **now the world is Lijiang Tower again** (see that entry).
  Bungee (`font-sign`) is only the logo. All art and sounds are original. James's recordings go in `src/sfx/` (names in its README), what to
  draw and record is in `docs/DRAW_AND_RECORD.md`.
  Round three: James's pixel art goes in `src/sprites/` (README there; `readSprites()` in lib/sprites.ts sorts it by file name, `Hero.tsx` shows it).
  **One climber, always the same: a Siege attacker James draws himself** (`climb-`/`cheer-`/`slip-attacker.png`); until then the rope hangs empty.
  No hero select, no rope colours, no stand-in climber: he scrapped them. **Never draw a game's characters.** `sprites/plain/` = stand-in flyers.
  `Breach.tsx` = the boards
  over a result (force by tier), `.drone` = static behind a new question, `Flyers` in Climb.tsx (one at a time, five on a Team Wipe).
- **2026-12-28**: New look live (PR 15). Then James: "NOBODY is scoring all 7 krillions": the tower's zones follow what players really score (18 full matches, 20 to 340, median 255): Garden 80, Control Center 180, The Summit 300, top of the climb 450 (Lijiang Legend). `src/lib/climb.ts` holds the zones, `height()` (each zone still lands on its own part of the drawing) and `barAt()`; the camera, the rope and the bar all use it.
- **2026-12-28**: **f1-nickname filled** (James: "is missing SO MANY answers which should have been accepted"): 68 → 287 names, driver by driver from 1950 to 2026, each read on a page in
  its `sources` (or a driver's own Wikipedia page in five languages). A nickname with no page behind it stayed out (Pastor Disaster, Gorgeous George, Verstoppen). Real names that would have scored
  through a pun one letter away (Bottas → Bottass, Trulli → Trulli Train) are `miss` answers. Also topped up: merry-christmas (43 more languages), music-genre-vote (subgenres as aliases), dnd-time-spell.
- **2026-12-29**: **Last names and autocorrect** (James: "absolutely terrible feature REMOVE THAT", on "a last name on its own pays less"). That cut was Claude's (Dec 20), like the typo cap before
  it. The rules above replace it. "Smith" paid on 51 of 935 prompts, "James" on 24, "bonos" on 25; now 2 (a D&D class, a Catan card), 10 (the group's and campaign's own, where James is the
  answer) and 3 (bongos). "Mike" went from 10 prompts to 3, "Doug" from 14 to 1, "Kevin" from 19 to 4, all characters. NBA and NFL last names count now (653 NBA and 276 NFL ones whiffed). Of the 36,000 last names on people prompts, 73% count alone, 7% fill in a first name and 20% need one.
  20 stars who moved in 2025-26 repriced, 172 double entries merged (Jakob Pöltl paid 85, Jakob Poeltl 60). Shows keep the characters everybody knows by one name (`alone`). Real-name prompts (Overwatch, Siege, Apex,
  Valorant) need both names when one is common.
- **2026-12-29**: **Matt's music prompts** (16 of 17; music-genre existed). The numbers are real or the prompt doesn't claim one: streams and monthly listeners from kworb.net (every artist
  with 500,000+), years and track counts from MusicBrainz's whole database (`scripts/streams/dump.sh`, an hour's download), podcasts from Apple's charts because nobody publishes podcast
  listeners. Spotify's own data tool forbids trivia games: don't use it. The monthly job never goes live by itself: it waits on the branch music-numbers. A bare title means the song everybody
  knows by it: "Beautiful Things" is Benson Boone's, so on the 2025 prompt it asks whose. Names people use, odd dates and wrong credits are fixed by hand in `scripts/streams/nicknames.mjs`.
- **2026-12-29**: James: "what the fuck happened to Lijiang tower??". **The world is Lijiang again, never the Deadlock city**: `Climb.tsx` draws a pagoda tower (16 tiers with upturned eaves and
  a lantern at each tip, glass floors for the control center, a crown with a gold finial and the red lantern), tiled rooftops, small pagodas and three ranges of mountains under a moon,
  in red, gold and plum. No stepped art deco towers, no ziplines, no eye. On the menus the tower's crown stands over the title (`.climb-wide`: scale 0.5, not the whole tower at 0.222).
  The Overwatch HUD stays; the Deadlock part is only the souls flying into the score. His attacker (`src/sprites/climb-attacker.png`, 128 px, as he sent it) climbs a 3 px rope with a soft glow behind him.
  **Sounds: one moment, one sound** (James: "so overstimulating"): `src/sfx/README.md` is the whole list; `cues()`/`answer()` in sound.ts play an answer's sound and at most one more
  (rappel, or say-capture on a new zone, or say-gong after the gong). Gone: boards, wind, soul chimes, crowd, fire, overtime, slip, every other say- line. `menu.m4a` loops on the menus when it's there.
- **2026-12-29**: James's own recordings are in (his "Live!", menu "My own version"): queue, start (cut to its first second, faded), rappel, say-capture, say-gong, victory, defeat, menu. A new moment
  (queue, start, victory, defeat) fades out whatever is still sounding. The menu song loads only once the sound is on, short sounds first, and the menu swaps the stand-in tune for it when it lands;
  it loops from its first note the moment its fade-out ends (`songEnd()` in sound.ts). sw.js leaves it out of the first-visit download (`SONG`). qa.mjs "his sounds" checks all of it.
  Later that day his song came out again (James: "Nvm remove menu music for now it sounds tacky", then "No no not fully quiet!! The ambient music we had before was good"): menu.m4a is gone,
  the game's own ambient tune (`ambience()`) plays on the menus, and the song is in commit c97cbaa (`git checkout c97cbaa -- src/sfx/menu.m4a`). The menus are never silent.
- **2026-12-30**: **Points from real numbers, live** (James: "fetch and pull EVERYTHING onto Live!!"): 124 prompts, 1,224 answers, ranked by `scripts/rank.mjs` (docs/RANKING.md). The end-of-match ranks stay: 450, 390 and 360
  were all scored on Dec 29 and 30. **His friends' reported answers count on his word** ("7 is wrong. Rest all count add em"), so a check against sources must not take them out: Clash (lol-league), Speak with Dead
  (dnd-warlock-spell, the Undead patron), Kiriko's fox (ow-animal), unemployed (matt-roast), Sven as The Concoction and Jägermeister (trivia-2024-food), Miss Shelly (deadlock-woman, the one woman there who isn't playable),
  paying for Elira's grave (raidriar-moment; keep its note that short), "yo" (matt-catchphrase, no count). Number 7, Dead Man's Plate on lol-ad-item, stays a miss. All in golden.json.
- **2026-12-30**: **Every public answer checked** (James: "Triple check verification of all answers with data & stats? Notes on every answer?"): PRs 32 to 46, 2,416 right answers and about 700 short forms added, a note on every answer, nothing
  lost, no points moved. About 95% rest on two sources or an official record; the rest (slang, jokes, local names) on one page. Two kinds of miss that kept coming back, look for both when adding a prompt: a noun the question already says
  ("Ultra" on a Poké Ball prompt, "Brown" on dragons: drop the shared first or last word of every answer and see what whiffs), and a whole class the lists never had (sim racing teams and the NBA 2K League on esports-org).
  Still a miss on purpose: Phil Kessel on ea-nhl-cover is right (EA's own Toronto sleeve for NHL 13) but sits on golden.json's reject list until James says otherwise.
- **2026-12-30**: **Nerf This! survives a short break** (a two-player match that day stopped on question one; the log leaves out lost lives and the end of a match, so it may just have ended). A phone that
  sleeps or changes networks can come back with a dead connection that never says so. It took 12 s of silence to notice, longer than a host may be away (8 s, then 4 to come back), so a 3 s break could end a
  match. `relay()` in net.ts now makes a second connection beside the first after 3.5 s of silence, and at once after a sleep or when the phone is online again. A question whose files don't arrive in 6 s makes way for one that's here
  (`bring()` in session.ts). Rules and fuses are as they were. Tested in session.test.ts (sockets that die without a word) and "bomb cut off" in qa.mjs.
- **2026-12-30**: **The points the numbers questioned** (James: "Yes to all four", on a list of 33 lines): ten prompts got a new Play of the Game, because more than two thirds of players could name most of the old ones (Rat King, Jetpack
  Cat, Reyna), and 35 other answers moved one step. The before and after is in docs/RANKING.md. A 100-point answer that lots of people know is a bug: check it against `scripts/ranks/recall.mjs` before giving out a 100.
