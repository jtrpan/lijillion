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
npm run data                              # rebuild src/data/rosters.ts (~5 min, polite to Wikipedia, cached for a day)
node scripts/build-data.mjs NHL_TEAMS     # dry run of one list: prints the tiers, writes nothing
```

**Where the answers come from.** Wherever a complete list exists, it comes from a real source, not memory. Those lists live in [`src/data/rosters.ts`](src/data/rosters.ts), and each prompt marks them `closed: true`, so a wrong answer is a clear **Miss** instead of a mystery 10 points:

- **Riot's Data Dragon** (v16.23.1): every League champion, and every item with 's in its name.
- **Wikipedia:** every Senator since 1992, every Blue Jay ever, every aespa song, Overwatch heroes, Ottawa neighbourhoods, ~650 programming languages, the AI glossary, culinary herbs and spices, and the most-followed Twitch channels. It also supplied the BABYMONSTER discography, Red Bull drivers, TFT sets, Worlds winners and K-pop rosters.
- **Other sources:** open5e.com (D&D spells and monsters from the free official rules), deadlock.wiki (Deadlock heroes), Liquipedia (StarCraft II units), Destinypedia (raids, exotic weapons), the League wiki (yordles) and the Hearthstone wiki (Battlegrounds minion types, expansions).

A big list plugs into a prompt with `alsoValid: SENATORS_PLAYERS`. Every name in it scores its generated tier, unless you've hand-tiered it in `answers`, which always wins. When a new champion or hero comes out, re-run `npm run data`.

Big categories use big databases instead: Leaguepedia (every pro by team and role, ranked by games played), the NHL and MLB stats APIs (every Senator and Blue Jay, by games played), Jolpica (every F1 circuit), Wikidata (2,600 streamers, 3,000 swimmers).

**No in-game cosmetics** (skins and the like). Matt doesn't care about them.

How matching works:

- Case, accents, spaces, punctuation and a leading "The" are ignored, and small typos are forgiven (1 for 4–6 letters, 2 for 7–11, 3 for longer).
- Answers of 3 letters or fewer must be exact, and so must anything with a number in it, so "Set 3" never turns into "Set 13".
- Names that come only from a big list get one fewer typo, so random words don't land on obscure entries.
- Add `aliases` for nicknames and surnames, e.g. `"Checo"` or `"Verstappen"`.
- Off-list answers are a **Miss**, like in Krillion: the lists are meant to be complete (thousands of answers where needed). Part of a listed name counts if it's at least half of it ("Bronze Dragon" → "Adult Bronze Dragon").
- A `tier: "miss"` answer is a known-wrong **trap** (e.g. Salt → "Salt is a rock, Matt"). Give it a `note`.

To change a fun fact or a roast, edit the text in the same file. The generic roast lines live in `ROASTS` near the top.

### ⚠️ Before you gift it: the 4 placeholders

There are 4 prompts marked `placeholder: true // TODO: James to fill in`: Alex's bans, Matt's dishes, kitchen disasters and gifts. They're playable with made-up example answers. Swap in the real inside jokes, then delete the `placeholder: true` line. `npm test` lists any that are still left.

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
