# 🏮 Lijillion

It's Krillion for the whole group, set on a night in Lijiang Tower: every day you get one match of 7 prompts (rounds) with 25 seconds each, and you're trying to name the *rarest* valid answer. Obvious answers are Body Shots. Obscure ones are Team Wipes, and the rarest answer on each prompt is the **Play of the Game** (gong and fireworks included). The old hockey-night theme lives on the `hockey-night` branch.

There's no backend and no accounts. Guesses go to James's private Google Sheet through a Google Form (`src/lib/guesslog.ts`; the start screen says so). Progress lives in `localStorage`, it installs to the home screen like an app, and after the first visit it works offline too.

> **Stack:** Vite + React + TypeScript + Tailwind. It's a static single-page game with no server, so there was no reason to use Next.js.

**Plays (tiers):** 💨 Whiff 0 (wrong) · 🔫 Body Shot 10 · 🌀 Boop 15 (clever, but everyone tries it) · ⚔️ Final Blow 30 · 🎯 Headshot 60 · 💥 Team Wipe 85 · 🎆 Play of the Game 100. In the code they keep their old ocean ids (`plankton`, `too-clever`, `schooler`, `rare`, `deep-cut`, `one-in-a-krillion`), so saved games and the prompt file didn't have to change.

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
      note: "Montreal. The Canadian answer. Boop." },   // optional custom roast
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

Lijillion does the same with whatever each source knows about how famous an answer is: games played, IMDb votes, song plays, or how many Wikipedias have a page on it. `npm run data` ranks each list by that and cuts it to Krillion's own tier sizes: about 5 to 30 Final Blows (`schooler`), 8 to a few hundred Headshots (`rare`), and everything else a Team Wipe (`deep-cut`). In a list of more than 60 names, Team Wipes only start past the better-known half, and a list its source doesn't rank (a wiki's A-Z category) pays Headshots at most (`wipeFrom` in `match.ts`). Body Shots (`plankton`), Boops (`too-clever`) and the Play of the Game are always picked by hand. Where a source has no useful order, the prompt says `headByHand: true` and every tier above Team Wipe is picked by hand.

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
- **F1:** also [f1db](https://github.com/f1db/f1db) (CC BY 4.0), every race since 1950, cross-checked with Jolpica.
- **Games:** Riot Data Dragon (League), PokéAPI's database (every Pokémon, move, ability and ball), HearthstoneJSON
  (every card), open5e.com (D&D), Liquipedia, Destinypedia, deadlock.wiki.
- **Movies and TV:** IMDb's free datasets (votes = how well known) joined to Wikidata (genre, studio, director, network).
- **Everything else:** Wikidata (countries, capitals, breeds, characters, musicians, athletes, rivers...), ranked by how
  many Wikipedias have a page on it. Wikipedia only where nothing better exists.
- **Closed lists** (Bond films, coins, wonders, moon phases...) are hand-written in `prompts.ts`.

A list plugs into a prompt with `alsoValid: "SENATORS_PLAYERS"`. Every name in it scores its generated tier, unless you've
hand-tiered it in `answers`, which always wins. When a new player or champion shows up, re-run `npm run data`.

**No in-game cosmetics** (skins and the like). Nobody cares about them.

How matching works (details: [`docs/MATCHING_DESIGN.md`](docs/MATCHING_DESIGN.md)):

- Case, accents, spaces, punctuation and a leading "The" are ignored. Plurals count ("Creepers" → Creeper).
- Small typos are fixed in the answer box, and a second Enter sends the fixed one: nothing scores before that. Same first letter, and the
  typed word isn't a real word or a common name: typing "Karen" never turns into Garen. A corrected answer always scores its full tier.
- On prompts that ask for people (`names: "people"`) a last name counts alone if only one person there has it ("Ovechkin"). If several do
  ("Tkachuk"), the lowest-scoring one goes in the box and the player can change the first name. One that anybody could guess ("Smith",
  "Bishop") needs the first name too, and a common first name ("Mike") never counts alone for a real person. How it was typed never changes the points.
- Off-list answers are a **Miss**, like in Krillion: the lists are meant to be complete. Part of a listed name counts if
  it's at least half of it ("Bronze Dragon" → "Adult Bronze Dragon"). If a part fits two answers, the game asks
  "Which one?".
- Add `aliases` for nicknames and short names, e.g. `"Checo"` or `"Verstappen"`.
- A `tier: "miss"` answer is a known-wrong **trap** (e.g. Salt → "Salt is a rock, buddy"). Give it a `note`.

To change a fun fact or a roast, edit the text in the same file. The generic roast lines live in `ROASTS` near the top.

### Placeholders and prompts held back

A prompt marked `placeholder: true` stays out of every game. `npm test` lists any there are.
The ones marked now are real prompts, held back for James to check. Delete the `placeholder: true` line to turn one on.

---

## Control the daily schedule

Near the top of `prompts.ts`:

- **`LAUNCH_DATE`** (default `"2026-12-25"`) is the day **Game #1** goes live. Days before it show up as "Sneak Peek".
- **`DAILY_DIVES`** holds hand-picked games by date. Each entry is 7 prompt ids:
  ```ts
  export const DAILY_DIVES = {
    "2026-12-25": ["babymonster-member", "plateup-dish", "f1-driver", "dnd-class", "ottawa-landmark", "lol-yordle", "japanese-idol"],
    "2026-12-26": [ /* …7 ids… */ ],
  };
  ```
- Any date **not** listed gets a seeded match: each round draws a game tier by `TIER_SHARE`, then a category from that tier (`CATEGORY_TIERS`), so the group's main games come up most. A match never has two rounds from the same game, and each category works through all its prompts before one comes back.
- **`INTRO_MESSAGE`** is the note from James on the start screen.

Adding a prompt automatically puts it into the random rotation. Nothing is dealt twice within 60 days, so a small category waits its
turn. A new prompt changes a few of the future matches (about 1 round in 15); matches already played keep their own prompts.

---

## Deploy

**Live at https://jtrpan.ca/lijillion/** (GitHub Pages). Every push to `main` rebuilds and publishes it
(`.github/workflows/pages.yml`, about a minute). Run `npm run build` before pushing: CI only builds, the tests gate locally.
A pull request also plays the built game in Chrome, Firefox and Safari's engine (`.github/workflows/browsers.yml`).

On his iPhone: open the link, then **Share → Add to Home Screen**. It opens like an app (tower icon and all) and works offline after the first load.

---

## What's where

```
src/data/prompts.ts        ← the ONLY file to edit: prompts, fun facts, intro message, dates, roasts
src/data/rosters.ts        GENERATED big tiered lists (npm run data); override tiers in prompts.ts
scripts/streams/           the music prompts' numbers: Spotify streams and listeners (kworb.net), dates and track counts (MusicBrainz), Apple's podcast
                           charts. .github/workflows/music.yml runs it once a month and leaves the result in a pull request
scripts/build-data.mjs     the data pipeline: Wikipedia, Riot Data Dragon, deadlock.wiki, restcountries
src/lib/scoring.ts         fuzzy matching, tiers (plays), ranks, share text
src/lib/daily.ts           date-seeded game picking, saved results, streaks, career-profile stats
src/lib/game.test.ts       prompt-bank validator + scoring tests (npm test)
src/lib/session.test.ts    Nerf This! over a bad line (npm test)
src/lib/sound.ts           synthesized hit / whiff / headshot ding / gong sounds (off by default)
src/components/            StartScreen, GameScreen, Feedback, Recap, Lijiang (tower, night skyline, round tracker), Party (Nerf This!), Stats…
editor.html + scripts/prompt-editor.mjs   the dev-only prompt editor (npm run edit)
public/sw.js               tiny offline cache (+ manifest and icons for Add to Home Screen)
```

## Modes

- **Daily Match**: one per day. You can't replay it the same day, and refreshing mid-prompt counts as a Miss, so a reload isn't a pause button. Half-finished games resume where you left off. The Archive lists every past game, and unplayed ones can still be played.
- **Practice**: 7 random prompts, replayable forever. It never touches the daily streak.
- **Nerf This!**: online, 2 to 16 players, with the rules of Krillion's Puffer Party. One player hosts, the rest join by link or four-letter code. D.Va's mech is about to self-destruct: name an answer to boost it to the next player before its fuse (a random 20-30 s, at least 8 s for whoever gets it) runs out. After an explosion the next player gets the same prompt. A new one comes when two players have lost a life on it, when it is back at the one who did, or after 20 right answers (four times round a big table, or 70% of the answers a short list has; with no wrong guess or repeat at all it goes on until the first one), with 5 s to read it before the fuse is lit. Wrong answers and repeats only cost time. 2 lives, an extra one per 600 points, last one alive wins. The host picks the categories in the lobby. The host's browser runs the match; if it disappears, the next player's takes over. No server: messages go through two free public relays, scrambled with the room code, plus a direct link to the host when the network allows it (`src/lib/net.ts`). Nobody waits for the host, though: an answer goes to everyone at once, each browser works out the next move by the same rules, and the host's word replaces that when it arrives (`foresee` in `src/lib/session.ts`).
- **Career Profile**: lifetime stats from daily matches: matches, average, best, streaks, every round by play, and every Play of the Game you've found.

Deliberately not built: public lobbies, leaderboards, accounts, any backend.
