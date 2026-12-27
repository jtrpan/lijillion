# Krillion research: how it accepts answers and assigns rarity

Research date: 2026-12-10 (Krillion Daily Dive #148). Written for the Mattillion answer-engine rebuild (docs/PLAN.md Phase 1, now only in git history).
Everything here is either cited (URL) or marked **inference**. No Krillion answer lists or prompts were copied into Mattillion:
this doc gives aggregate statistics, at most ~5 example answers per studied prompt, and refers to prompts by short topic labels.

Method in one paragraph: official pages (FAQ, privacy, robots.txt) and their Wayback history; ~20 news/blog sources; a read of
the live Next.js client bundles (fetched once, prettified, grepped); 8 day pages from the fan archive KrillionGuide (56 prompts,
37 with complete tier lists) analysed against `wordfreq`; one Daily Dive played in a fresh headless Chrome profile with 10 extra
probe answers (17 submissions total, ≥ 3 s apart). Finishing that dive unlocked the official per-round answer sheets and the live
"how many players chose this" counts, which give complete data for today's 7 prompts (97,713 accepted answers, ~14.2 M picks).

---

## 1. Summary (what matters for our engine)

1. **Wrong answers don't end the round.** Rejected guesses show a short message and you can try again; only the first
   *accepted* answer locks in, and the 25 s timer is the only limit. "One answer" means one accepted answer.
2. **Matching is server-side and has three outcomes:** accept, "correction" (a preview the player must confirm by submitting
   again; a setting skips the preview), or reject. A `checkSpelling` reject variant exists in the client ("Check your spelling.").
3. **What counts as an exact match** (accepted with no preview): case, accents (`Sao Paulo` → São Paulo) and a leading "the"
   (`the charades` → Charades). **Alias hits and typos come back as previews:** `Coke` → Coca-Cola, `smartwatches` →
   Smartwatch, `Pepsu` → Pepsi, `Biolgoy` → Biology, `Sacramenot` → Sacramento.
4. **Typo tolerance looks like Damerau/OSA distance with a length budget** (0 edits up to 4 letters, 1 for mid-length words,
   2 for long ones). Fuzzy matching **seems to run against canonical names only now**: two inputs that were 1 edit from an
   *alias* were rejected (the Ludwig word `Sonos`, and `Bubble`). There's **no first-word matching** (`Bubble` ≠ Bubble tea).
   (Inference from 10 probes.)
5. **Lists are huge and complete-ish.** Today's 7 lists held 598 to 43,815 answers (97,713 in total). Aliases are concentrated on
   popular answers: Plankton answers average ~190 aliases (max 580), Deep Cuts ~0.5. Many of the aliases look like real player
   typos, so they were probably harvested from submission logs (inference).
6. **Tiers are not quantiles.** In absolute numbers the top tiers barely grow with list size: Plankton ≈ 5 answers (range 1–14),
   Schooler ≈ 10–50, Rare ≈ 1.7·n^0.56 (≈ 80 at n = 1,000), and Deep Cut is everything else (92–99 % of big lists). One
   Krillion per prompt (sometimes 2, rarely 0). Too Clever is used rarely: 0–2 answers, on a minority of prompts.
7. **Rarity is set in advance from familiarity data plus LLM and manual passes** (FAQ). The answer-sheet code can sort by
   "Linguabase familiarity", "IMDb votes" and "Goodreads ratings". Tiers **did not follow live picks**: on 3 of 7 prompts
   today the single most-picked answer was a Schooler or Rare (one Rare took 15 % of all picks).
8. **Player data *is* used, just not as live frequency.** Practice-dive answers are logged "to tune how answers are scored",
   a "calibration" mode (name as many as you can in 60 s) "helps us balance the game", one answer sheet exposed real player
   counts, and the results screen re-grades old results if tiers change.
9. **Krillion players don't act like naive answerers.** Plankton got only 8–30 % of picks and Rare 30–42 %. The median score
   today was ~300/700 (~45 per prompt) and the top 1 % were above ~525. Using player picks as rarity would punish the
   "clever" middle, and Too Clever exists to do that on purpose.
10. **For Mattillion:** keep client-side lists, but copy the three-outcome flow, the retry-after-reject rule, exact-normalisation
    vs preview split, OSA with a length budget on canonical names only, no fuzzy-to-alias, a fixed-size head (hand-picked
    Plankton/Schooler) instead of per-list quantiles, one editorial Krillion with a fun fact, and Too Clever only where a real
    trap exists.

---

## 2. Claims table (James's beliefs)

| # | Belief | Status | Evidence |
|---|---|---|---|
| 1 | Daily Dive: 7 prompts, same for everyone | **Confirmed** | Client how-to: "7 prompts a day. same for everyone." ([krillion.io](https://krillion.io/), bundle); `/api/today` returned 7 prompts `p1`–`p7` (probe, §9). |
| 2 | Prompt shown ~3 s, then 25 s to answer | **Confirmed** | Client constants `PREVIEW_MS 3e3`, `ANSWER_MS 25e3` (§3 snippet); UI pill "the clock starts in N". |
| 3 | You type ONE answer per prompt | **Partly contradicted** | One *accepted* answer per prompt, but rejected answers can be retried until time runs out. The client only ends the round on a reject when the timer has expired (§6 snippet); in the probe, rounds took 2–4 submissions. [parv](https://parv.bearblog.dev/krillion/) agrees: wrong guesses only cost time. |
| 4 | One attempt per day | **Confirmed** | "one dive per day. no second chances." (client how-to). Archive / unlimited / packs are separate (mostly paid) modes ([MobileSyrup](https://mobilesyrup.com/2026/11/30/trivia-game-krillion-dive-deep-rare-answers), [Beebom](https://beebom.com/puzzle/krillion/)). |
| 5 | Tiers: Plankton 10, Too Clever 15, Schooler 30, Rare 60, Deep Cut 85, One in a Krillion 100 | **Confirmed** | Client `TIERS` object (§5 snippet). |
| 6 | Depth = points × 10 m, max 700 pts / 7,000 m | **Confirmed** | "every point sinks you 10 metres. 700 is the trench." (client); `MAX_DAY_SCORE 700`. |
| 7 | Too Clever is an accepted 15-point answer, not a rejection | **Confirmed** | Tier in `TIERS` with `score: 15`; it shows up in answer sheets ([KrillionGuide](https://krillionguide.com/en/too-clever)). |
| 8 | What triggers Too Clever: technically-correct cheese? overly literal? the go-to "obscure" pick? | **Confirmed: the go-to obscure pick** (the other two are partial) | FAQ: "The go-to “obscure” pick that isn’t actually that obscure." ([FAQ](https://krillion.io/faq)). Client blurb: "A famously “obscure” pick. Everyone reaches for it." It is a hand-assigned label: in the examples, cheeky literal answers and "actually…" facts get it (a human as a desert mammal, a tomato as a fruit with a core, the game's own name as a big number), alongside pub-quiz favourites. §5. |
| 9 | Lists are curated per prompt from dictionaries, encyclopedias, reference works and topic datasets, then merged, cleaned and reviewed | **Confirmed** (the "reviewed" part is only implied) | FAQ: "By aggregating datasets (dictionaries, wiki pages, encyclopedias, whatever sources the question calls for)", then merging and cleaning. The FAQ mentions a "manual pass" only for rarity. |
| 10 | Some days have 30k+ accepted answers | **Confirmed** | Today's cities-ending-in-O list: 43,815 answers; fizzy drinks: 21,380 (official answer sheets, §4). |
| 11 | A correct answer can be rejected if its source wasn't included | **Confirmed** | FAQ: "Sometimes I miss a source, which is usually why a fair answer is missing." |
| 12 | Rarity is NOT live player-submission frequency | **Confirmed** | FAQ (familiarity DB, or LLM + manual). Live data: the top pick on 3 of 7 prompts was a Schooler or Rare and kept its tier at 2.2 M players (§5). |
| 13 | Rarity comes from familiarity data (IMDb votes / Goodreads / Linguabase) or LLM + manual judgment | **Confirmed** | FAQ: "a familiarity database of how often a word or name actually turns up", or "a combination of LLM assistance and a manual pass". Client answer-sheet sort options: "Linguabase familiarity", "IMDb votes", "Goodreads ratings" (§5 snippet). |
| 14 | One in a Krillion is partly an editorial pick | **Confirmed** | FAQ: "the gem is also picked for fun factor"; "The gem should be something at least a few of you actually get." Client blurb: "The designated gem." |
| 15 | Player data is never used to recalibrate | **Contradicted** (it's used, just not as live frequency) | Privacy: practice-dive answers are recorded "so we can tune how answers are scored" ([privacy](https://krillion.io/privacy), present since 2026-09-10 per [Wayback](https://web.archive.org/web/20260911022934/https://krillion.io/privacy)). Client: "calibration" experiment ("Your test rounds help us balance the game."), an "Oct 24 player counts" sort, and results re-graded against current tiers (§5). |
| 16 | Answers can have ~10 alias spellings | **Partly** | [Dexerto](https://www.dexerto.com/twitch/krillion-creator-considers-scrapping-autocorrect-as-ludwig-gets-best-score-blindfolded-3431914/) says "up to 10". Today's sheets: Plankton answers average ~190 aliases (max 580), Rare ~15, Deep Cut ~0.5 (77 % have none); 110,074 aliases in total (§4). |
| 17 | Autocorrect snaps near-misses onto valid answers | **Confirmed** | FAQ autocorrect entry; probes `Pepsu`, `Moxxie`, `Sacramenot`, `Biolgoy` were all corrected (§9). |
| 18 | It was exploitable: the "James method" | **Confirmed** (for Nov 2026) | Krillion's Instagram said "James" was typed 1,275,309 times in two days and told players to stop ([Dexerto](https://www.dexerto.com/twitch/krillion-creator-considers-scrapping-autocorrect-as-ludwig-gets-best-score-blindfolded-3431914/)); a Reddit example turned "James" into a church denomination ([CWRU Observer](https://observer.case.edu/beyond-the-krillion-points/)). |
| 19 | Ludwig scored 5 Deep Cuts + 2 Rares blindfolded with "James", "Earl", "Merle", "Sonos" | **Confirmed** | Dexerto: mostly "Sonos"/"Bonos", plus "James", "Earl", "Marl", "Merle"; 5 Deep Cuts + 2 Rares, better than 99 %. [GameRant](https://gamerant.com/krillion-flaw-ludwig-clues/): final score 545 (= 5×85 + 2×60); "sonos" became a sailing dinghy. |
| 20 | Creator: autocorrect "getting way out of hand"; might drop it for 5–10-letter Deep Cuts and show "check your spelling" | **Confirmed as reported**; partly implemented (inference) | Deleted Instagram story quoted by Dexerto (2026-11-28): "getting way out of hand", "not really working". The live client now handles a `checkSpelling` response that shows "Check your spelling." None of my probes triggered it; see §7 for when it appeared. |

---

## 3. Official rules and UX

Sources: client bundle on 2026-12-10 (deployment `dpl_8cCVsZBDDP9UjpvHyC78xYk2fH33`), [FAQ](https://krillion.io/faq), [privacy](https://krillion.io/privacy), and the probe playthrough.

- **Day boundary:** midnight America/New_York (`resetsAt` 05:00Z). Day 1 = 2026-07-16 (`EPOCH_DATE`), so 2026-12-10 is dive #148.
- **Flow:** intro → "BEGIN DESCENT" → for each of 7 rounds: a 3 s preview ("descending · the clock starts in N"), then 25 s to answer.
  The answer box is limited to 256 characters (`MAX_ANSWER_LENGTH`) and has autocorrect, autocapitalise and spellcheck turned off.
- **After a guess:**
  - *accepted*: the answer is locked, a tier animation plays (the krill "plunges"), then "DESCEND ▼" / "SURFACE ▲".
  - *correction*: a panel shows `“input” → “Canonical”` and "submit again to confirm · or edit". The box is pre-filled with
    the correction; pressing Enter confirms, editing declines. If the timer runs out with text in the box, that text is sent
    with the preview off, which means the correction is accepted automatically.
  - *rejected*: `"input": no echo. try again` (or the server's `rejectionReason` + " Try again."), or **"Check your spelling."**
    when the server sets `checkSpelling`. The round goes on.
  - *network trouble*: "signal lost. resend" (5 s client timeout).
- **Settings:** "Answer corrections" (default on): "Preview corrected answers before scoring. Off accepts them immediately."
  "Clear rejected entries" (default off) empties the box after a failed attempt.
- **Results screen:** per round, your answer, its tier and points, and "N other players chose this" (live counts since
  2026-10-01, refreshed every 45 s). Tapping a round opens "every answer": the full official answer sheet, searchable (including
  aliases), with tier filter chips that show counts, the Krillion's one-line fun fact ("quip"), and extra sort keys when a list
  has external data. Also shown: "better than X % of divers" with a 20-bin score histogram, a 1–5 rating box, a question
  suggestion box, a share grid (one emoji per tier, black square for a miss) and dive-log verdicts:
  0–150 Plankton, 151–250 Schooler, 251–350 Rare, 351–449 Deep cut, 450+ One in a krillion (`SCORE_BANDS`).
- **Score receipts:** every `/api/submit` reply, rejections included, carries a signed receipt (game, round, player id, run id,
  score). `/api/today/complete` sends all 7 receipts, so the server can verify the total (anti-cheat).

```js
// 1e07--kul9knr.js (prettified)
e.s(["MAX_ANSWER_LENGTH", 0, 256])
e.s(["ANSWER_MS", 0, 25e3, "PREVIEW_MS", 0, 3e3], 198890);
// 2-r-8bqdhqvlv.js — the in-game "how to play" list
"7 prompts a day. same for everyone." / "25 seconds to name one thing." /
"rare answers score big. obvious ones float." / "the pick that feels clever? the school thought of it too." /
"every point sinks you 10 metres. 700 is the trench." / "one dive per day. no second chances."
```

---

## 4. Answer lists and curation

**Official statements** ([FAQ](https://krillion.io/faq); this wording has been unchanged since at least 2026-09-11, per
[Wayback](https://web.archive.org/web/20260911022728/https://krillion.io/faq)):
- Curation: aggregate datasets "(dictionaries, wiki pages, encyclopedias, whatever sources the question calls for)", then merge
  and clean them into one answer set.
- Missing answers happen because a source was missed ("Because I didn’t find it, sorry.").
- The FAQ also says current work is focused on "perfecting answer set curation and rarity selection".
- One developer, "kp" (a 23-year-old American CS graduate, per the FAQ), working alone. The press describes AI-assisted building
  ([Daily Nebraskan column](https://www.dailynebraskan.com/culture/column-daily-claude-the-rise-of-vibe-coded-online-games/article_24cacaae-c233-414a-a7a3-c82c4ea202ef.html), via [Wikipedia](https://en.wikipedia.org/wiki/Krillion)).

**Prompt wording keeps lists finite.** Archived prompts often carry bounds such as a minimum IMDb vote count, "currently on
a team", "present-day", "at least 10 teams", or "phrases over 2 words don't count" ([KrillionGuide archive](https://krillionguide.com/en/archive)).
Those bounds are what make a complete list possible.

**Sizes (official answer sheets, 2026-12-10):**

| Prompt (topic label) | Answers | Plankton | Too Clever | Schooler | Rare | Deep Cut | Krillion | Answers with ≥1 alias | Aliases |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Fizzy drinks | 21,380 | 7 | 0 | 50 | 545 | 20,777 | 1 | 34 % | 24,052 |
| Cities ending in O | 43,815 | 5 | 0 | 24 | 220 | 43,565 | 1 | 7 % | 5,388 |
| Wearable electronics | 917 | 4 | 0 | 13 | 148 | 751 | 1 | 94 % | 14,613 |
| East Asian food/drink | 15,865 | 6 | 0 | 83 | 678 | 15,097 | 1 | 43 % | 24,353 |
| Things you wash your body with | 598 | 6 | 0 | 28 | 125 | 438 | 1 | 89 % | 10,589 |
| Fields of science | 10,769 | 5 | 0 | 38 | 385 | 10,340 | 1 | 38 % | 20,120 |
| Games needing no equipment | 4,371 | 6 | 0 | 32 | 219 | 4,113 | 1 | 36 % | 10,959 |

In the archive sample (37 complete lists, Aug to early Nov), list sizes ran from 10 to 2,504 (median 114). The Dec 1 archive
page is cut off at 150 rarest answers per prompt, so it can't show recent list sizes; the official sheets above can.

**Aliases (today, 110,074 in total):**

| Tier | Mean aliases per answer | Share with ≥1 alias | Max |
|---|---:|---:|---:|
| Plankton | 190.5 | 100 % | 580 |
| Schooler | 72.7 | 100 % | 440 |
| Rare | 15.1 | 94 % | 327 |
| Deep Cut | 0.5 | 23 % | 103 |
| Krillion | 17.7 | 86 % | 42 |

By kind (my classification, after normalising): 59 % are other names (synonyms, brands, translations, nicknames, plus
multi-typo forms), 23 % are substrings or extensions (a missing word, an extra space, a stray character), 15 % are close typos
(OSA ≤ len/4), and 3.5 % are identical after normalisation. A few examples for one Plankton answer, water: `h20`, `wter`,
`tap water`, `holy water`, a bottled-water brand. One Krillion answer had 13 aliases that are all misspellings of a single
foreign word. **Inference:** aliases grow with how often an answer gets typed, and the misspellings look like real
submissions. That fits the logged practice-dive answers and a pipeline that mines rejected or corrected inputs, then maps them
by hand or with an LLM. The size of Krillion's alias effort follows player traffic. One person (Matt) won't produce that
traffic, so Mattillion has to generate its variants instead.

**Every answer record** in the sheet has `answer, displayAnswer, aliases, tier, score, quip`. Optional external fields are
`imdb {id, votes, status, asOf, rank}`, `goodreads {id, count, book, asOf, shared}`, `familiarity {status, rank}` and
`octoberPlayers {count, book}` (client code, §5). Today only the Krillion answer had a `quip`. No `displayAnswer` overrides
were used.

---

## 5. Rarity and tiers

```js
// 2a9cp0mc6pe_q.js (prettified, trimmed) — the tier table
plankton:  { name: "Plankton",          score: 10,  blurb: "The answer everyone blurts out." },
tooclever: { name: "Too Clever",        score: 15,  blurb: "A famously “obscure” pick. Everyone reaches for it." },
schooler:  { name: "Schooler",          score: 30,  blurb: "Solid — swims with the school." },
rare:      { name: "Rare",              score: 60,  blurb: "Genuinely uncommon. Nice pull." },
deepcut:   { name: "Deep Cut",          score: 85,  blurb: "True obscurity. Few go this deep." },
krillion:  { name: "One in a Krillion", score: 100, blurb: "The designated gem. Trench floor." },
```

**Familiarity data.** FAQ: some prompts are scored mechanically against "a familiarity database of how often a word or name
actually turns up"; others get "a combination of LLM assistance and a manual pass". The answer-sheet component confirms which
datasets were used for at least some lists:

```js
// 2-r-8bqdhqvlv.js (prettified, trimmed) — sort options on the per-round answer sheet
_ && option("october-high",    "Oct 24 player counts · high to low"),
T && option("goodreads-high",  "Goodreads ratings · high to low"),
C && option("imdb-high",       "IMDb votes · high to low"),
R && option("familiarity-high","Linguabase familiarity · high to low"),
// legend: "Players whose first accepted answer in the Oct 24 book round was the displayed title."
// IMDb statuses: matched | reviewed | ambiguous | "format review" | "no rating data" | not matched
```

The IMDb status values ("ambiguous", "format review") point to a semi-automatic title-matching pipeline with a review queue.

**Player data.** Not used as live frequency, but used:
- [Privacy](https://krillion.io/privacy): every answer is checked on the server, and guest daily answers are "checked and discarded";
  practice-dive answers "are recorded" "so we can tune how answers are scored". This has been in the policy since 2026-09-10.
- Client experiment `calibration` (POST `/api/calibration`; a sibling `answer-count`) shows a beta invite on the results screen:
  "Name as many answers as you can in 60 seconds." / "Your test rounds help us balance the game." This is free recall, so it's
  not distorted by strategy. It's the right data for calibrating "blurt" familiarity (**inference**).
- One list exposed "Oct 24 player counts" next to Goodreads ratings: a public comparison of real picks against the external data.
- The results screen fetches the current answers for your prompts (`getDailyResultSummary`) and **re-grades your stored result**
  if the tier or score changed, so tiers can be edited after the fact.

**Live evidence that tiers don't follow picks (2026-12-10, ~2.2 M finished dives by 12:00 UTC):**

| Prompt | Spearman(points, picks), all answers | Same, excluding Deep Cut | Share of picks: Plankton / Schooler / Rare / Deep Cut / Krillion | Most-picked answer (tier, share) |
|---|---:|---:|---|---|
| Fizzy drinks | −0.31 | −0.34 | 8 / 14 / 41 / 35 / 0.4 % | a Scottish soda (Rare, 2.6 %) |
| Cities ending in O | −0.15 | −0.44 | 12 / 20 / 30 / 31 / 0.7 % | Oslo (Schooler, 7.3 %) |
| Wearable electronics | −0.56 | −0.40 | 9 / 42 / 43 / 5 / 0.5 % | Pacemaker (Rare, 15.3 %) |
| East Asian food/drink | −0.39 | −0.46 | 15 / 39 / 32 / 14 / 0.6 % | Noodles (Schooler, 4.0 %) |
| Wash your body with | −0.70 | −0.42 | 14 / 39 / 41 / 7 / 0.4 % | Loofah (Schooler, 9.6 %) |
| Fields of science | −0.32 | −0.45 | 8 / 31 / 42 / 19 / 0.7 % | Astronomy (Schooler, 2.6 %) |
| Games, no equipment | −0.42 | −0.48 | 30 / 30 / 30 / 9 / 0.7 % | Tag (Plankton, 8.5 %) |

Reading: tier order and pick counts agree only loosely. Players steer away from obvious answers, so the bulk of picks lands
on Schooler and Rare. If Krillion re-tiered from live picks, Pacemaker would be Plankton or Too Clever; it stayed Rare.

**Too Clever.** Official: the go-to "obscure" pick that isn't ([FAQ](https://krillion.io/faq)); how-to: "the pick that feels
clever? the school thought of it too." It's assigned per answer in advance; nothing in the client computes it.
How often it's used:
- Archive sample: on 8 of 37 complete lists (7 of them in a single dive in August), 1–2 answers each.
- Today: on none of the 7 prompts.
- [KrillionGuide](https://krillionguide.com/en/too-clever) counts 363 Too Clever answers across 132 dives, at least one in 41
  dives (31 %).

Examples from the archive:
- famous-trick facts: a tomato as a fruit with a core, a peanut as a legume
- cheeky literal answers: a human as a desert mammal, the electric chair as a chair, foosball as a sport with a goalkeeper,
  "krillion" as a word for a huge number
- pub-quiz or internet favourites: fly agaric, Bay of Fundy and Bay of Pigs, zero-point energy, the bindle

So Too Clever covers both "technically-correct cheese" and "go-to obscure", in both cases when a crowd is expected to reach
for it.

**One in a Krillion.** Usually 1 per prompt (archive: 29 prompts with 1, 7 with 2, 1 with 0; today 7 × 1); the client blurb
calls it "The designated gem". It's picked for "fun factor" so that "at least a few of you actually get" it ([FAQ](https://krillion.io/faq)).
In practice it's gettable: today each Krillion drew 9,000–14,500 picks (0.4–0.7 % of players), while the median Deep Cut drew 0.
Archive examples: fried butter, the Beatles' stand-in drummer Jimmie Nicol, Hooters Air, and surprising-but-true geography
answers (Greece for "has territories", the UK for "has a desert climate"). Only the Krillion gets a `quip`, a one-line fun fact.

**Rare / Deep Cut / Krillion with zero picks.** The median Deep Cut had 0 picks on every list larger than 1,000 answers. Deep Cut
is effectively "valid but nobody plays it".

**Score distribution today** (`/api/today/complete`: sample 2,209,124; 20 bins, read as 35-point bins over 0–700, **inference**):
cumulative 5 % below 175, 34 % below 280, 50 % below 315, 77 % below 385, 89 % below 420, 97 % below 490, 99.6 % below 560.
So the median diver lands at about 300 (≈ 45 per prompt), and the official verdict bands put most players in "Rare" (251–350)
or "Deep cut" (351–449).

---

## 6. Matching pipeline (inferred)

**Client vs server.** All validation is server-side. Privacy policy: "Every answer you type is sent to our server to be checked".
The client bundle has no distance or phonetic code (grep for levenshtein, soundex, metaphone, normalize, NFD, trie, bloom,
n-gram: nothing relevant) and no answer data. Answer sheets are delivered only after a finished dive, through a Next.js server
action (`renderDailyAnswerRound(date, promptId, answer, "web")`) as an RSC payload of 0.24–5.5 MB.

**Endpoints** (same-origin, read from the bundle; robots.txt disallows `/api/`, so I never called them myself; the
playthrough's own page made the calls):

| Endpoint | Shape |
|---|---|
| `GET /api/today` | `{date, dayNumber, resetsAt, prompts:[{id:"p1", text}]}`: all 7 prompt texts at load |
| `POST /api/submit` | body `{date, promptId, answer, previewCorrection, playerId, runId}` → `{accepted, answer?, displayAnswer?, tier?, score?, quip?, correction?, checkSpelling?, rejectionReason?, receipt}`; HTTP 403 → blocked state |
| `POST /api/today/complete` | `{date, playerId, score, record, runId, receipts[7]}` → `{sample, betterThan, dist[20]}` |
| `GET /api/answer-popularity?date=` | `{date, asOf, prompts:{p1:{"Answer": count, …}}}` (canonical answers only) |
| server actions | `getDailyResultSummary(date, [{promptId, answer}])` (current tier per answer, used for re-grading); `renderDailyAnswerRound` (full sheet) |
| `/api/calibration`, `/api/answer-count`, `/api/suggest`, `/api/feedback`, `/api/announcements/*`, `/api/party/*`, `/api/unlimited`, `/api/packs/*` | experiments, suggestions, ratings, multiplayer, paid modes |

**Client handling of the reply** (the whole retry and correction protocol is in these lines):

```js
// 2hykqrz-ulsm3.js (prettified, trimmed); n = forced by timer expiry, e = time is up
body: JSON.stringify({ date, promptId: ei.id, answer: t,
  previewCorrection: !n && shouldPreviewAnswerCorrections(), playerId, runId })
if (l.correction) { setInput(l.correction); setCorrection({ from: t, to: l.correction }); return }
if (l.accepted && l.tier) lockIn({ answer: l.answer ?? t, displayAnswer: l.displayAnswer, tier: l.tier, ... })
else n || e ? lockIn(miss(ei, t, l.receipt, l.rejectionReason))
            : l.checkSpelling ? showReject("Check your spelling.")
            : showReject(l.rejectionReason ? `${l.rejectionReason} Try again.` : `"${t}": no echo. try again`)
```

**Inferred server pipeline** (from the probes in §9, the answer sheets and [parv](https://parv.bearblog.dev/krillion/)):

1. **Normalise:** case, diacritics, a leading "the", punctuation and spacing. Evidence: `Sao Paulo` and `the charades` were
   accepted directly; aliases such as `saopaulo` and `wash cloth` exist only as spacing variants. parv adds trailing-s folding.
   Here `smartwatches` (-es) came back as a *correction*, because the sheet lists "smart watches" as an alias.
2. **Exact canonical match:** accept with that answer's tier.
3. **Exact alias match:** a **correction preview** to the canonical name (`Coke` → Coca-Cola), or an immediate accept if
   previews are off or time ran out.
4. **Fuzzy match:** a correction preview. All four corrected probes are within **1 OSA edit** of a canonical name:
   - `Pepsu` (5 letters, substitution)
   - `Moxxie` (6, insertion)
   - `Biolgoy` (7, adjacent swap: 1 OSA edit but 2 Levenshtein edits)
   - `Sacramenot` (10, swap)

   The `Biolgoy` result suggests a swap counts as one edit, against parv's earlier finding (Nov 27) that it counts as two.
   Short inputs get no budget: `Sopa` (4 letters, a swap of Soap) was rejected, which matches parv's "no typos up to 4
   letters". parv's budget: 1 edit for 5–7 letters, 2 for 8+. **Fuzzy seems not to apply to aliases any more:**
   - `Sonos` was 1 substitution from the alias "solos" (a smart-glasses brand) and was rejected.
   - `Bubble` was 1 deletion from the alias "bubble t" and was rejected.

   Under the old behaviour described in the FAQ (a fuzzy hit on "sea donkey", an alias, turns "sea monkey" into a fish), both
   would have been corrected. **Inference from 2 counter-examples.**
5. **No first-word matching:** `Bubble` was not mapped to Bubble tea. parv's first-word model fitted the old archive; it
   doesn't hold now, or was alias-driven.
6. **`checkSpelling`:** an alternative reject that keeps the round open. Its trigger wasn't observed. The creator's stated plan
   was 5–10-letter Deep Cut targets (§7), and none of my fuzzy probes pointed at a Deep Cut (Pepsi P, Moxie R, Sacramento S,
   Biology P), so the trigger stays **Unverified**.
7. **Reject:** `{accepted:false, receipt}`, shown as "no echo".

Phonetic matching: there's no evidence of it. The probes don't need it, and every correction above fits plain edit distance
(**Unverified**). Data structures: not visible from the client. With up to 44k answers plus aliases per prompt, a
first-letter or length bucketed scan or a BK-tree would be fast enough (**inference**).

---

## 7. The "James method" and the developer's response

- **What it was:** type a common name (James, Steve, Bob) or a nonsense word into every prompt. Autocorrect matched it to an
  alias, or to a person or character whose first name it was, and often landed a Deep Cut.
  Sources: [Cornell Daily Sun](https://www.cornellsun.com/article/2026/12/krillion-has-consumed-my-life-and-i-don-t-mind)
  (2026-12-03), [CWRU Observer](https://observer.case.edu/beyond-the-krillion-points/) (2026-12-04, Reddit example "James" →
  a church denomination), [kottke.org](https://kottke.org/26/12/0050093-this-game) (Andy Baio: almost any short string
  autocompletes to a rare answer).
- **Scale:** Krillion's official Instagram said "James" was typed 1,275,309 times in two days, adding "You guys gotta chill
  with the James method." ([Dexerto](https://www.dexerto.com/twitch/krillion-creator-considers-scrapping-autocorrect-as-ludwig-gets-best-score-blindfolded-3431914/), 2026-11-28).
- **Ludwig (around 2026-11-27/28):** played blindfolded, after a TikTok where someone scored 595 typing variations of
  "Bonos"/"Sonos". He typed Sonos, Bonos, James, Earl, Marl and Merle and got 5 Deep Cuts + 2 Rares, which is 545 points and
  better than 99 %. One example: "sonos" turned into a sailing dinghy. He called it his best-ever score.
  Sources: [Dexerto](https://www.dexerto.com/twitch/krillion-creator-considers-scrapping-autocorrect-as-ludwig-gets-best-score-blindfolded-3431914/), [GameRant](https://gamerant.com/krillion-flaw-ludwig-clues/), [Wisevoter](https://wisevoter.com/world/2026/11/28/ludwig-krillion-autocorrect-flaw-blindfolded).
- **Why it worked** ([FAQ](https://krillion.io/faq), autocorrect entry added between 2026-09-11 and 2026-10-13 per Wayback):
  thousands of answers with aliases, and "Autocorrect checks those aliases too", so "being a letter or two off one of them" can
  turn your guess into something you weren't expecting. Example: "sea monkey" → alias "sea donkey" → Threebanded Sheephead.
  The cost to the maker is easy to see. With 44k answers plus aliases and a 1–2 edit budget, almost any 5–8-letter string is
  near something. [parv](https://parv.bearblog.dev/krillion/) (2026-11-27) optimised probe words over 818 archived prompts:
  a 6-probe sequence averaged 44–49 points per prompt under the first-word model, but only 8 per prompt live.
- **Developer response** (Instagram story quoted by Dexerto, since deleted): autocorrect is "getting way out of hand"; the
  system is "not really working"; considering dropping autocorrect for some longer (5–10 letter) Deep Cut answers and showing a
  "check your spelling" hint instead. The Cornell Sun (2026-12-03) says the method was "recently fixed" (no date); the CWRU
  Observer says the creator "has begun making changes".
- **Current state (2026-12-10, probes):**
  - The live client has the `checkSpelling` → "Check your spelling." path.
  - `James` (no city in the list within 1 edit) and `Sonos` (1 edit from a smart-glasses *alias*) were both plain rejects.
  - Corrections still happen for honest typos of canonical names.

  **Inference:** the fix narrowed fuzzy matching (canonical names only, or alias fuzziness removed) and added a spelling-hint
  reject. Whether `checkSpelling` appeared before or after Nov 28: see the addendum at the end of §9.

---

## 8. Archive study

**Source:** [KrillionGuide](https://krillionguide.com/en/archive), a fan site. Its terms allow personal, non-commercial use, and its
about page says content is "compiled from the official game and community trackers". robots.txt allows everything except
`/pagefind/`. I fetched 8 day pages (Aug 20, Sep 1, Sep 15, Oct 1, Oct 15, Oct 25, Nov 5, Dec 1), at least 2 s apart: 56
prompts. From about late October on, KrillionGuide shows only the 150 rarest answers per prompt (1 Krillion + 149 Deep Cuts,
alphabetical), so **37 prompts have complete tier lists**. Two lists stop at exactly 1,500 Deep Cuts, which is probably a site
cap, so their sizes are lower bounds. The other archive I tried (thewordfinder.com) sits behind a Cloudflare challenge
(HTTP 403), so I didn't use it. 16 archive-site requests in total.

**Per-prompt table (complete lists; topic labels, with examples limited to Too Clever and Krillion answers):**

| Date | Topic | n | P | TC | S | R | DC | K | ρ(points, zipf) | Examples |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 08-20 | Road signs | 96 | 4 | 1 | 21 | 27 | 41 | 2 | −0.29 | TC traffic light |
| 08-20 | Mushrooms | 54 | 2 | 1 | 5 | 12 | 32 | 2 | +0.07 | TC fly agaric |
| 08-20 | Sauces | 116 | 5 | 2 | 22 | 42 | 44 | 1 | −0.45 | TC sriracha, hollandaise |
| 08-20 | Gulfs/bays | 158 | 3 | 2 | 6 | 34 | 112 | 1 | −0.41 | TC Bay of Fundy, Bay of Pigs |
| 08-20 | Energy types | 41 | 2 | 1 | 9 | 14 | 14 | 1 | −0.26 | TC zero-point energy |
| 08-20 | A football league's clubs | 51 | 5 | 2 | 14 | 16 | 13 | 1 | −0.34 | TC two famous ex-members |
| 08-20 | Bags | 79 | 2 | 2 | 8 | 24 | 41 | 2 | −0.02 | TC bindle, fanny pack |
| 09-01 | Oceania countries | 18 | 2 | 0 | 3 | 6 | 6 | 1 | −0.53 | K Micronesia |
| 09-01 | Animals starting with B | 2,504 | 6 | 0 | 27 | 69 | 2,401 | 1 | −0.22 | |
| 09-01 | Deep-fried foods | 584 | 4 | 0 | 17 | 48 | 514 | 1 | −0.27 | K fried butter |
| 09-01 | A toy franchise's characters | 1,032 | 3 | 0 | 12 | 61 | 955 | 1 | −0.00 | |
| 09-01 | Members of a band | 10 | 2 | 0 | 2 | 1 | 4 | 1 | −0.35 | K the stand-in drummer |
| 09-01 | Countries with territories | 35 | 3 | 0 | 6 | 8 | 17 | 1 | −0.72 | K Greece |
| 09-01 | US airlines, past or present | 2,170 | 4 | 0 | 7 | 13 | 2,145 | 1 | −0.07 | K Hooters Air |
| 09-15 | Things to drink out of | 148 | 8 | 0 | 27 | 52 | 60 | 1 | −0.61 | |
| 09-15 | Fruits with a core | 31 | 3 | 1 | 2 | 12 | 12 | 1 | −0.58 | TC tomato |
| 09-15 | Leafy greens | 169 | 4 | 0 | 18 | 43 | 103 | 1 | −0.31 | |
| 09-15 | One director's films | 23 | 4 | 0 | 7 | 3 | 8 | 1 | +0.20 | K a short film |
| 09-15 | First-aid kit items | 104 | 4 | 0 | 17 | 54 | 28 | 1 | −0.10 | |
| 09-15 | Diets | 289 | 10 | 0 | 32 | 95 | 151 | 1 | −0.10 | |
| 09-15 | Flags with an animal | 26 | 1 | 0 | 4 | 16 | 4 | 1 | −0.23 | |
| 10-01 | Social-app features | 478 | 10 | 0 | 31 | 89 | 346 | 2 | −0.19 | |
| 10-01 | Asian sauces | 608 | 5 | 0 | 24 | 116 | 462 | 1 | −0.41 | |
| 10-01 | Music festivals | ≥1,647 | 4 | 0 | 11 | 131 | ≥1,500 | 1 | −0.20 | |
| 10-01 | Nationalities ending -ian | 114 | 7 | 0 | 29 | 30 | 47 | 1 | −0.88 | |
| 10-01 | Yellow fruit/veg | 400 | 6 | 0 | 15 | 38 | 340 | 1 | −0.41 | |
| 10-01 | Video-call apps | 748 | 7 | 0 | 9 | 45 | 686 | 1 | −0.25 | |
| 10-01 | Animals with a colour in the name | ≥2,144 | 14 | 0 | 64 | 565 | ≥1,500 | 1 | −0.31 | |
| 10-15 | Astronomical objects | 719 | 8 | 0 | 5 | 43 | 661 | 2 | −0.16 | |
| 10-15 | Pro leagues (≥10 teams) | 1,317 | 5 | 0 | 6 | 58 | 1,246 | 2 | −0.16 | |
| 10-15 | Animals over a tonne | 99 | 6 | 0 | 16 | 29 | 46 | 2 | −0.59 | |
| 10-15 | One actor's films | 55 | 5 | 0 | 10 | 17 | 22 | 1 | −0.07 | |
| 10-15 | Big southern-hemisphere cities | 107 | 7 | 0 | 9 | 40 | 50 | 1 | −0.77 | |
| 10-15 | Photo-editing apps | 1,277 | 2 | 0 | 8 | 44 | 1,222 | 1 | −0.11 | |
| 10-15 | Countries starting with two consonants | 27 | 7 | 0 | 11 | 7 | 2 | 0 | −0.86 | |
| 10-25 | Countries with desert climate | 67 | 5 | 0 | 19 | 30 | 12 | 1 | −0.46 | K the United Kingdom |
| 11-05 | Countries with ≥4 land borders | 84 | 7 | 0 | 17 | 49 | 10 | 1 | −0.63 | |

**Frequency analysis** (`wordfreq.zipf_frequency(answer, "en")`, parentheticals stripped; venv in the scratchpad):

| Tier | Archive median zipf (n) | Today median zipf (n) |
|---|---:|---:|
| Plankton | 4.00 (186) | 4.04 (39) |
| Too Clever | 3.30 (12) | — |
| Schooler | 3.58 (550) | 3.54 (268) |
| Rare | 3.18 (1,981) | 3.11 (2,320) |
| Deep Cut | 2.37 (14,857; 30 % unknown to wordfreq) | 0.00 (95,081; most unknown) |
| Krillion | 1.77 (43) | 2.72 (7) |

- Medians fall in tier order. Too Clever sits between Plankton and Rare, as the "famous obscure" definition predicts.
- But word frequency is a **weak predictor per prompt**: median Spearman ρ(points, zipf) is −0.29 in the archive (range −0.88
  to +0.20) and −0.19 today. It's strong only for single-word proper nouns (nationalities, countries, cities) and near zero for
  titles, brands and characters.
- If you sort a list by zipf and hand out the same tier counts, the tiers match 61 % overall, but only 19 % of the non-Deep-Cut
  head lands in the right tier. So the head (what people blurt) isn't corpus frequency. It's prototypicality, which comes from
  the familiarity DB plus manual passes.
- Word frequency also barely predicts what players pick: median ρ(zipf, picks) today is +0.22.

**Inferred cut-offs: absolute head sizes, not quantiles.** Fitted over 44 complete lists (37 archive + 7 today) with n = list size:

| Tier | Fit | n=30 | n=100 | n=1,000 | n=10,000 | n=40,000 | Observed range |
|---|---|---:|---:|---:|---:|---:|---|
| Plankton | 2.5 · n^0.10 | 4 | 4 | 5 | 7 | 8 | 1–14 (median 5) |
| Schooler | 3.1 · n^0.26 | 7 | 10 | 18 | 33 | 47 | 2–83 (median 14) |
| Rare | 1.7 · n^0.56 | 12 | 23 | 83 | 303 | 661 | 1–678 (median 43) |
| Deep Cut | the rest | | | | | | 7 %–99.4 % of the list |

Head share by list size:
- under 50 answers: 61 %
- 50–150: 58 %
- 150–600: 27 %
- 600–3,000: 8 %
- over 3,000: 4 %

Plankton and Schooler counts barely depend on list size (ρ ≈ 0.4); Rare grows with it (ρ = 0.8). That's what happens if tiers
are absolute familiarity thresholds, like "would ≥ X % of people say this?", rather than percentiles of the list
(**inference**). It matches the game's stated inspiration, *Pointless* ([Euronews](https://www.euronews.com/2026/12/05/krillion-whos-playing-the-online-trivia-game-thats-blowing-up-the-internet)).

---

## 9. Empirical probe

**Rules check first.**
- robots.txt: `Allow: /`, `Disallow: /api/`.
- Terms of Service: none exist (`/terms`, `/tos`, `/legal` all return 404); only a privacy page, which mentions rate limiting
  "stopping scripted abuse".
- My decisions:
  - fetched only pages and static bundles with curl; **never called `/api/` directly**
  - played **one** Daily Dive, at human scale, in a **fresh, empty headless Chrome profile** in the scratchpad (no account,
    no sign-in, no UA spoofing: it identified as HeadlessChrome)
  - blocked third-party ads and analytics (Mediavine, Google Analytics) so no fake impressions were created, and blocked the
    `calibration`/`answer-count` experiment calls so I wasn't counted in their balancing data
  - 17 submissions = 7 locked-in answers + 10 extra probes, each ≥ 3 s after the previous reply
  - the finished dive was recorded by the site like any other (1 of 2.2 M)
  - Chrome was shut down afterwards
- Practice dive not used (its answers are logged for tuning).

**Results, Dive #148 (2026-12-10):**

| # | Prompt (topic) | Input | What it tests | Server reply | UI | Nearest entry in the official sheet |
|---:|---|---|---|---|---|---|
| 1 | Fizzy drinks | `Pepsu` | 1 substitution, 5 letters | correction → **Pepsi** | "“Pepsu” → “Pepsi” · submit again to confirm" | Pepsi (Plankton), OSA 1 |
| 2 | Fizzy drinks | `Moxxie` | 1 insertion, 6 letters | correction → **Moxie** | preview | Moxie (Rare), OSA 1; no `checkSpelling` |
| 3 | Fizzy drinks | `Coke` | alias | correction → **Coca-Cola** | preview | exact alias of Coca-Cola |
| 4 | Fizzy drinks | `Coca-Cola` | confirm | accepted, **Plankton 10** | locked | |
| 5 | Cities ending in O | `James` | James method | **rejected** (no `checkSpelling`) | "no echo. try again" | nothing within 1 edit; nearest are OSA-2 Deep Cuts |
| 6 | Cities ending in O | `Sacramenot` | adjacent swap, 10 letters | correction → **Sacramento** | preview | OSA 1 / Levenshtein 2 |
| 7 | Cities ending in O | `Sao Paulo` | missing accent | accepted directly, **São Paulo, Schooler 30** | locked | normalisation-exact |
| 8 | Wearable electronics | `Sonos` | Ludwig's word | **rejected** | "no echo" | 1 edit from the alias "solos" (Smart glasses), so fuzzy-to-alias appears off |
| 9 | Wearable electronics | `smartwatches` | plural (-es) | correction → **Smartwatch** | preview | the alias "smart watches" (exact after normalising) |
| 10 | Wearable electronics | `Smartwatch` | confirm | accepted, **Plankton 10** | locked | |
| 11 | East Asian food/drink | `Bubble` | first word of a multi-word answer | **rejected** | "no echo" | 1 edit from the alias "bubble t", so no first-word or alias fuzzy |
| 12 | East Asian food/drink | `ramen` | lowercase exact | accepted, **Ramen, Plankton 10** | locked | |
| 13 | Wash your body with | `Sopa` | swap, 4 letters | **rejected** | "no echo" | Soap OSA 1; aliases "sope", "sop" 1 edit; consistent with no typos at ≤ 4 letters |
| 14 | Wash your body with | `Washcloth` | exact | accepted, **Schooler 30** | locked | |
| 15 | Fields of science | `Biolgoy` | adjacent swap, 7 letters | correction → **Biology** | preview | OSA 1 / Levenshtein 2, so a swap counts as one edit |
| 16 | Fields of science | `Biology` | confirm | accepted, **Plankton 10** | locked | |
| 17 | Games, no equipment | `the charades` | leading "the" | accepted directly, **Charades, Plankton 10** | locked | normalisation-exact |

Not tested (budget spent): trailing-`s` plural, space removal, number words, phonetic misspellings, a typo aimed at a 5–10-letter
Deep Cut (the reported `checkSpelling` trigger), the James method on a people prompt. Final score 110: "better than 1 %".

**Addendum: when did `checkSpelling` appear?** Status: Unverified. Comparing Wayback copies of the client from before and
after 2026-11-28 would date it; see the note at the end of the file.

---

## 10. Recommendations for Mattillion's matcher and tiering

The numbers below come from the evidence above. Where Mattillion already does something, it's noted (src/lib/match.ts, scoring.ts).

**Round flow**
1. **Let a rejected answer be retried until the clock runs out** (Krillion: "no echo. try again"; only the first accepted answer
   locks in). Do this for every miss, not only "check your spelling". With "anything not on the list is a Miss", this keeps
   gaps in the list from ending Matt's round. The Miss tier then just means "time ran out".
2. **Three outcomes:** accept / confirm-preview / reject. For a phone and a 25 s clock, show corrections inline
   ("Coke → Coca-Cola, tap DIVE again") as Krillion does by default, and auto-accept the preview when time runs out (Krillion
   does too). A setting to accept immediately is optional.
3. Keep a **"Check your spelling" reject state** (Mattillion has `retryOutcome`). Use it when a typo would land a Deep Cut or
   Krillion, or when two answers tie. That's exactly the hole the James method used.

**Normalisation (exact, no preview):** case, NFKD accent stripping, a leading "the/a/an", punctuation and spacing, `&` → "and".
Krillion treats `Sao Paulo` and `the charades` as exact. Plurals: Krillion handles -es through an alias preview, and Mattillion's
`stem` on `nouns` prompts is fine as an exact rule for common nouns. Never let plural folding reach proper names.

**Fuzzy rules**
- Use **OSA / Damerau distance** (a swap is one edit; `Biolgoy` → Biology was accepted).
- Budget by input length: **0 for ≤ 4 letters, 1 for 5–8, 2 for ≥ 9**. This matches the probes and Mattillion's current `budget()`.
- Run fuzzy **against canonical names and generated typo-variants only, never against synonym, brand or nickname aliases**.
  Krillion's sea-donkey and Sonos/solos problems both came from fuzzy-matching aliases.
- Add a build-time check: flag any alias within 2 edits of another answer's key.
- **No first-word or partial matches for common words** (`Bubble` ≠ Bubble tea). Mattillion's "≥ half the name, never a common
  word" rule is stricter than first-word matching. Keep it, and keep the James test as a CI gate.

**Aliases.** Krillion's alias effort follows traffic: about 190 per Plankton answer, about 0 per Deep Cut. Without players,
Mattillion should:
- generate typo variants automatically (fuzzy covers those)
- hand-write real synonyms and nicknames for the head (Plankton, Schooler, and Rare where needed)
- for Matt's interests, take aliases from the source data (team nicknames, player handles, IGN/real names), as already planned

**Tiering**
- **Don't use per-list quantile tiers** (PLAN Phase 3 says "per-list quantile tiers"). Krillion's head is close to a fixed
  size: Plankton ≈ 4–7, Schooler ≈ 3·n^0.26 (≈ 10 at n = 100, ≈ 18 at 1,000), Rare ≈ 1.7·n^0.56 (≈ 23 at 100, ≈ 80 at 1,000,
  ≈ 300 at 10,000), and Deep Cut is the rest.
- For **small closed lists** (≤ 50), use about 2 / 5 / 8 / rest, as in the archive: Deep Cut is only about a third there.
- **Pick Plankton and Schooler by hand** (what Matt would blurt). Frequency data ranks the head badly (only 19 % of head answers
  land in the right tier by zipf). Use familiarity data (pageviews, sitelinks, IMDb votes, Goodreads ratings, wordfreq) only to
  split Rare from Deep Cut in the tail. Krillion uses the same kinds of data: Linguabase, IMDb votes, Goodreads ratings.
- **Exactly one Krillion**, picked by hand. It should be gettable by Matt, satisfying, and come with a fun fact
  (Krillion: 0.4–0.7 % of players land it; only it gets a quip). This matches Mattillion's `funFact` rule.
- **Too Clever: 0–2 answers per prompt, only on prompts with an obvious trap.** That means the famous "actually…" answer, the
  cheeky literal answer, or the pub-quiz favourite Matt would reach for to look clever. Krillion uses it on roughly a third of
  dives at most. Don't force one onto every prompt (the current test rule of ≥ 4 tiers is fine; Too Clever shouldn't be required).
- **Never calibrate from strategic picks.** Krillion's own data shows players crowding onto Schooler and Rare answers
  (one Rare took 15 % of picks). If Mattillion ever logs Matt's answers, treat them as Too-Clever candidates, not frequency.

**Scoring expectations.** Krillion's median diver scores about 300/700 (with unlimited retries per round and strategic play);
1 % reach 525+. Mattillion's rank bands (151/251/351/450) are the same as Krillion's verdict bands, so for a typical player the
middle bands are right. With retries added (point 1), expect Matt's scores to go up.

**Data shipping.** Krillion keeps lists on the server and shows them only after you play. Mattillion has no backend, so the
PLAN's lazy-loaded, lightly obfuscated per-list JSON is the right equivalent. A post-game "every answer" sheet with tier counts,
like Krillion's, is a cheap, popular feature.

---

## 11. Sources (accessed 2026-12-10 unless noted)

**Official (krillion.io)**
- https://krillion.io/faq (current), plus Wayback copies [2026-09-11](https://web.archive.org/web/20260911022728/https://krillion.io/faq), [2026-10-13](https://web.archive.org/web/20261013174009/https://krillion.io/faq), [2026-11-19](https://web.archive.org/web/20261119231751/https://krillion.io/faq)
- https://krillion.io/privacy (effective 2026-09-23), plus Wayback [2026-09-11](https://web.archive.org/web/20260911022934/https://krillion.io/privacy) and [2026-11-22](https://web.archive.org/web/20261122175305/https://krillion.io/privacy)
- https://krillion.io/robots.txt, https://krillion.io/sitemap.xml, https://krillion.io/ ; /terms, /tos and /legal return 404
- Client bundles `https://krillion.io/_next/static/chunks/*.js?dpl=dpl_8cCVsZBDDP9UjpvHyC78xYk2fH33` (17 files; key ones:
  `2a9cp0mc6pe_q.js` tiers, `2hykqrz-ulsm3.js` dive and submit, `2-r-8bqdhqvlv.js` results and answer sheet, `1e07--kul9knr.js` timers and correction UI, `3ytidp08pbk-m.js` and `2g35dqef9gd62.js` settings)
- One Daily Dive playthrough (#148), fresh headless Chrome profile: `/api/today`, `/api/submit`, `/api/today/complete`, `/api/answer-popularity`, and the two server actions as called by the page itself

**Third-party reverse engineering and archives**
- parv bhadra, "Reverse-engineering Krillion's Autocorrect", 2026-11-27: https://parv.bearblog.dev/krillion/
- KrillionGuide: https://krillionguide.com/en/archive ; day pages `https://krillionguide.com/en/answers/2026-{08-20,09-01,09-15,10-01,10-15,10-25,11-05,12-01}` ; https://krillionguide.com/en/too-clever ; /en/about ; /en/terms ; /robots.txt ; /sitemap.xml
- thewordfinder.com Krillion answers (Cloudflare 403, not used): https://www.thewordfinder.com/misc-solvers/krillion-answers/

**News and articles**
- Dexerto (Callum Doyle, 2026-11-28): https://www.dexerto.com/twitch/krillion-creator-considers-scrapping-autocorrect-as-ludwig-gets-best-score-blindfolded-3431914/ ; Dexerto posts on X (seen in search, not opened): https://x.com/Dexerto/status/2126775637964689526 , https://x.com/Dexerto/status/2126775638342164969
- GameRant (Michael Brandon Ingram, 2026-11-28): https://gamerant.com/krillion-flaw-ludwig-clues/
- Wisevoter (2026-11-28): https://wisevoter.com/world/2026/11/28/ludwig-krillion-autocorrect-flaw-blindfolded
- The Cornell Daily Sun (Jane Locke, 2026-12-03): https://www.cornellsun.com/article/2026/12/krillion-has-consumed-my-life-and-i-don-t-mind
- The Observer, CWRU (Owen Lee, 2026-12-04): https://observer.case.edu/beyond-the-krillion-points/
- The Queen's Journal (Claudine Koroshegyi, 2026-12-04): http://www.queensjournal.ca/somethings-fishy-about-krillion/
- Euronews (Ilaria Federico, 2026-12-05): https://www.euronews.com/2026/12/05/krillion-whos-playing-the-online-trivia-game-thats-blowing-up-the-internet
- MobileSyrup (Jonathan Lamont, 2026-11-30): https://mobilesyrup.com/2026/11/30/trivia-game-krillion-dive-deep-rare-answers
- Storyboard18 (Deepthi Rao, 2026-12-06): https://www.storyboard18.com/trending/25-seconds-seven-questions-and-a-very-forgiving-autocorrect-why-krillion-has-me-hooked-116136.htm
- Teen Vogue via Yahoo (Grace Kelleher, 2026-12-09): https://ca.style.yahoo.com/krillion-gen-z-favorite-trivia-140000360.html
- Beebom guide: https://beebom.com/puzzle/krillion/
- kottke.org (December 2026): https://kottke.org/26/12/0050093-this-game
- Wikipedia, "Krillion": https://en.wikipedia.org/wiki/Krillion
- Fast Company (Michael Grothaus, 2026-11-24), **not readable** (HTTP 403); cited only through Euronews and Teen Vogue: https://www.fastcompany.com/91647974/krillion-is-hooking-gen-z-and-gen-alpha-heres-what-you-need-to-know-about-the-viral-word-game
- The Guardian (2026-12-08) and The Observer (2026-11-29), **not readable** by the fetch tool; listed in Wikipedia's references only.

**Tools:** Python `wordfreq` (zipf_frequency), `scipy.stats.spearmanr`, `jsbeautifier`. Analysis scripts and raw captures are in
the session scratchpad (not committed; they contain Krillion's lists and must not enter the repo).
