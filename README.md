# 🏒 Mattillion

**One in a Matthew.** It's Krillion, but only for Matt, and it's hockey night in Ottawa: every day you get one game of 7 prompts (shots) with 25 seconds each, and you're trying to name the *rarest* valid answer. Obvious answers are Empty Netters. Obscure ones go bar down, and the rarest answer on each prompt scores **The Michigan** (goal horn included).

There's no backend, no accounts and no tracking. Progress lives in `localStorage`, it installs to the home screen like an app, and after the first visit it works offline too.

> **Stack:** Vite + React + TypeScript + Tailwind. It's a static single-page game with no server, so there was no reason to use Next.js.

**Goal types (tiers):** 🔔 Off the Post 0 (wrong) · 🥅 Empty Netter 10 · 🌀 Spin-o-rama 15 (clever, but everyone tries it) · 🏒 Wrister 30 · 🎯 Snipe 60 · 💥 Bar Down 85 · 🚨 The Michigan 100. In the code they keep their old ocean ids (`plankton`, `too-clever`, `schooler`, `rare`, `deep-cut`, `one-in-a-krillion`), so saved games and the prompt file didn't have to change.

---

## Run it

Needs **Node 22.18+** (the prompt checker runs TypeScript natively).

```bash
npm install
npm run dev            # http://localhost:5173, also on your Wi-Fi so you can test on a phone
npm run edit           # the prompt editor (see below)
npm test               # validate the prompt bank (same as: npm run validate-prompts)
npm run build          # validates prompts, type-checks, builds to dist/
npm run preview        # serve the production build
```

`npm run build` **fails** if any prompt breaks the rules, so a broken bank can never ship.

---

## Add or edit a prompt

**Easiest: `npm run edit`.** It opens a click-to-edit page (`editor.html`, dev only, this computer only) with every prompt: change the question, hint, tiers, answers, spellings and notes, add or delete prompts, then **Save** (⌘S). It writes straight into `prompts.ts`, keeps your comments, and runs the checks, telling you in plain English if something's off. Points follow the tier automatically.

Or by hand: the only file you touch is [`src/data/prompts.ts`](src/data/prompts.ts).** The full schema is documented at the top of that file. Add an object to the `PROMPTS` array:

```ts
{
  id: "f1-circuit",                       // unique, never reuse
  category: "F1",                         // the chip above the prompt
  prompt: "Name an F1 circuit",
  hint: "Any year, any country.",         // optional
  // closed: true,                        // only if the list is COMPLETE (then off-list = Miss)
  answers: [
    { text: "Monaco",   tier: "plankton",   points: 10 },
    { text: "Silverstone", tier: "plankton", points: 10 },
    { text: "Circuit Gilles Villeneuve", aliases: ["Montreal", "Gilles Villeneuve"], tier: "too-clever", points: 15,
      note: "Montreal. The Canadian answer. Spin-o-rama." },   // optional custom roast
    { text: "Suzuka",   tier: "schooler",   points: 30 },
    { text: "Interlagos", tier: "rare",     points: 60 },
    { text: "Mugello",  tier: "deep-cut",   points: 85 },
    { text: "Caesars Palace", tier: "one-in-a-krillion", points: 100,
      funFact: "F1 raced in a Las Vegas hotel car park in 1981 and 1982." },
  ],
},
```

**Rules** (enforced by `npm test`, which gives you a plain-English error):

| | |
|---|---|
| Answers | at least **6** valid answers |
| Tiers | at least **4** different tiers |
| Top answer | **exactly one** `one-in-a-krillion` answer, and it must have a `funFact` |
| Points | must match the tier: `miss` 0 · `plankton` 10 · `too-clever` 15 · `schooler` 30 · `rare` 60 · `deep-cut` 85 · `one-in-a-krillion` 100 |

**How rarity works.** Krillion's own site code shows its approach. Movie answers are ranked by IMDb votes, book answers by Goodreads ratings, and words by Linguabase familiarity. On top of that, test rounds ("name as many as you can in 60 seconds") and live player counts adjust the tiers. That's why the first player of the day still gets real tiers.

Mattillion does the same with **Wikipedia page views**. `npm run data` downloads each list, looks up every answer's views over the last 60 days, and ranks them:

| Rank | Tier |
|---|---|
| Top ~8% (at most 12) | Plankton (Empty Netter) |
| Next ~22% | Schooler (Wrister) |
| Next 30% | Rare (Snipe) |
| The rest | Deep Cut (Bar Down) |

It also adds the short forms people type: team nicknames ("Bruins"), driver surnames ("Hamilton") and circuit names ("Monza"), but only where they're unique within a list. Hand-written answers in `prompts.ts` always win.

```bash
npm run data                                      # rebuild every src/data/lists/<NAME>.json (cached for a day)
node scripts/build-data.mjs NHL_TEAMS             # dry run of one list: prints the tiers, writes nothing
node scripts/build-data.mjs --write NHL_TEAMS     # rebuild just that list
```

**Where the answers come from.** Every big category comes from a real database, not memory. Each list is one JSON file
in [`src/data/lists/`](src/data/lists/) that records its source, query, date and how tiers were picked, and the game
loads it only when that prompt comes up (so answers aren't sitting in the page). Sources, purpose-built first:

- **Sports:** the NHL stats API (every player for all 34 teams that have a prompt, every NHL player and goalie, ranked
  by games played), the MLB Stats API (Blue Jays), Jolpica (F1 drivers and circuits since 2019), Leaguepedia (LoL pros).
- **Games:** Riot Data Dragon (League), PokéAPI's database (every Pokémon, move, ability and ball), HearthstoneJSON
  (every card), open5e.com (D&D), Liquipedia, Destinypedia, deadlock.wiki.
- **Movies and TV:** IMDb's free datasets (votes = how well known) joined to Wikidata (genre, studio, director, network).
- **Everything else:** Wikidata (countries, capitals, breeds, characters, musicians, athletes, rivers...), ranked by how
  many Wikipedias have a page on it. Wikipedia only where nothing better exists.
- **Closed lists** (Bond films, coins, wonders, moon phases...) are hand-written in `prompts.ts`.

A list plugs into a prompt with `list: "SENATORS_PLAYERS"`. Every name in it scores its generated tier, unless you've
hand-tiered it in `answers`, which always wins. When a new player or champion shows up, re-run `npm run data`.

**No in-game cosmetics** (skins and the like). Matt doesn't care about them.

How matching works (details: [`docs/MATCHING_DESIGN.md`](docs/MATCHING_DESIGN.md)):

- Case, accents, spaces, punctuation and a leading "The" are ignored. Plurals count ("Creepers" → Creeper).
- Small typos are forgiven, but only when the fix is clear: same first letter, one best match, and the typed word isn't
  a real word or a common name. Typing "Karen" never turns into Garen. A corrected answer scores at most a Snipe, unless
  it's one letter off a long name.
- Off-list answers are a **Miss**, like in Krillion: the lists are meant to be complete. Part of a listed name counts if
  it's at least half of it ("Bronze Dragon" → "Adult Bronze Dragon"). If a part fits two answers, the game asks
  "Which one?".
- Add `aliases` for nicknames and short names, e.g. `"Checo"` or `"Verstappen"`.
- A `tier: "miss"` answer is a known-wrong **trap** (e.g. Salt → "Salt is a rock, Matt"). Give it a `note`.

To change a fun fact or a roast, edit the text in the same file. The generic roast lines live in `ROASTS` near the top.

### ⚠️ Before you gift it: the 3 placeholders

There are 3 prompts marked `placeholder: true`: Matt's dishes, kitchen disasters and gifts. They're kept out of every
game until you fill them in with the real answers and delete the `placeholder: true` line. `npm test` lists any that
are still left.

---

## Control the daily schedule

Near the top of `prompts.ts`:

- **`LAUNCH_DATE`** (default `"2026-12-25"`) is the day **Game #1** goes live. Days before it show up as "Sneak Peek".
- **`DAILY_DIVES`** holds hand-picked games by date. Each entry is 7 prompt ids:
  ```ts
  export const DAILY_DIVES = {
    "2026-12-25": ["babymonster-member", "plateup-dish", "red-bull-driver", "dnd-class", "ottawa-landmark", "lol-yordle", "japanese-idol"],
    "2026-12-26": [ /* …7 ids… */ ],
  };
  ```
- Any date **not** listed gets a game from the current *cycle*: the whole bank is shuffled (seeded) and dealt out 7 at a time, so no prompt repeats until nearly every prompt has had a turn. Each game mixes topics (max 2 sports or K-pop prompts, max 3 games).
- **`INTRO_MESSAGE`** is the note from James on the start screen.

Adding a prompt automatically puts it into the random rotation. Note that this reshuffles the random picks for future days. Games already played keep their own prompts.

---

## Deploy (static `dist/`, one command each)

The build uses relative paths, so the same `dist/` works anywhere, including a GitHub Pages sub-path.

| Host | Command |
|---|---|
| **Vercel** | `npx vercel --prod` (auto-detects Vite) |
| **Netlify** | `npm run build && npx netlify deploy --prod --dir dist` |
| **GitHub Pages** | `npm run build && npx gh-pages -d dist` (then set Pages to the `gh-pages` branch) |

On his iPhone: open the link, then **Share → Add to Home Screen**. It opens like an app (puck icon and all) and works offline after the first load.

---

## What's where

```
src/data/prompts.ts        ← the ONLY file to edit: prompts, fun facts, intro message, dates, roasts
src/data/rosters.ts        GENERATED big tiered lists (npm run data); override tiers in prompts.ts
scripts/build-data.mjs     the data pipeline: Wikipedia, Riot Data Dragon, deadlock.wiki, restcountries
src/lib/scoring.ts         fuzzy matching, tiers (goal types), ranks, share text
src/lib/daily.ts           date-seeded game picking, saved results, streaks, trophy-case stats
src/lib/game.test.ts       prompt-bank validator + scoring tests (npm test)
src/lib/sound.ts           synthesized puck / post / goal-horn sounds (off by default)
src/components/            StartScreen, GameScreen, Feedback, Recap, Arena (rink + shot tracker), Puck, Shootout, Stats…
editor.html + scripts/prompt-editor.mjs   the dev-only prompt editor (npm run edit)
public/sw.js               tiny offline cache (+ manifest and icons for Add to Home Screen)
```

## Modes

- **Daily Game**: one per day. You can't replay it the same day, and refreshing mid-prompt counts as a Miss, so a reload isn't a pause button. Half-finished games resume where you left off. The Archive lists every past game, and unplayed ones can still be played.
- **Unlimited**: practice with 7 random prompts, replayable forever. It never touches the daily streak.
- **Shootout**: pass-and-play for 2–6 people on one device. Everyone gets the same prompt and takes turns naming a new answer in 15 seconds. Repeat an answer, give a wrong one, or run out of time and the goalie makes the save. Points are kept across rounds.
- **Trophy Case**: lifetime stats from daily games: games, average, best, streaks, every shot by goal type, and every Michigan you've found.

Deliberately not built: online multiplayer, leaderboards, accounts, any backend.
