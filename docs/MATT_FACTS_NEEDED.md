# What only James can supply

The rule for this game is that nothing about Matt or the group gets made up. Everything below is either missing or
unconfirmed, so it's either hidden from games (placeholders) or left out. Details and leads are in the untracked
`FRIEND_FINDS.md` (kept out of git on purpose).

## 1. Three prompts that need real answers from James
These were placeholders with made-up answers. They're **not in the bank any more** (checked 2026-12-22: no such ids in `prompts.ts`), so
nothing invented can reach a player. To bring one back, send:

| id | prompt | what's needed |
|---|---|---|
| `placeholder-dish` | Name a dish Matt has tried to cook | 6+ real dishes, ordered from "everyone would say it" to "only you remember"; the rarest one plus the true story behind it. Any that went wrong. |
| `placeholder-disaster` | Name a Matt kitchen disaster | 6+ real incidents, each in 1-3 typeable words ("burnt rice"), with other ways people would say it; the best story for the Play of the Game. |
| `placeholder-gift` | Name a gift Matt has given someone in the group | 6+ real gifts, who got each one, roughly when, and whether that person is fine with it being in the game. |

If there aren't 6 real ones, drop the prompt.

Every prompt needs at least 6 answers in at least 4 tiers, plus one Michigan answer with a true fun fact. Edit with
`npm run edit`, or send the answers and Claude will write them in.

## 2. Answers to confirm before they're used
- The game-show decks lost their strikethrough (which marked wrong answers) when they were read as text, so only
  answers the slides state outright were used. A few ambiguous ones are listed under "Check before using" in
  `FRIEND_FINDS.md`.
- Handle questions from the Discord read: who "Matthais" / "Feedersen" is (not Matt, per a 2017 list), who "[name]"
  is, and whether "Spiky_Dude" is David and "easternwhitepine" is Brandon.

## 3. Matt-specific lists that would make great prompts (only if you want them)
Each would be a small closed list that only you can fill in. Skip any you'd rather keep out of the game.
- The swim events Matt swam competitively, and his best one (a "Name Matt's best event" Michigan).
- Golf courses Matt has played around Ottawa.
- His go-to Ottawa restaurants (Asian food, burgers, BBQ).
- His mains: League champions, Valorant agents, Overwatch heroes, Apex legends. `FRIEND_FINDS.md` has some
  evidence from the chats, which you could confirm.
- Group trips and what happened on them. There are leads, but they need your stories.

## 4. Reviews only you can do (not Matt: spoilers)
- The top ~50 entries of each new generated list (films, animals, foods, players...): do the tiers feel right?
  Overrides go in `prompts.ts` as hand answers, and hand answers always win.
- The new prompts' Michigan picks and fun facts. Every fun fact was checked against a source, listed in each
  prompt's `sources`, but you know what Matt would find funny.

## Assumptions made without asking (say if any are wrong)
- Matt's interests, as you described them: Sens, swimming (club swimmer), golf (plays, doesn't follow the pros),
  food (Asian food, burgers, BBQ, Wendy's Frosty), LoL esports and Caedrel, Pokémon, Black Ops 1 & 2, Halo Reach,
  Smash, Mario Kart, K-pop, D&D, F1 from 2019 on.
- He's weak at English, so prompts are short and simple, with no book prompts.
- The edgy group-chat answers stay as they are.
