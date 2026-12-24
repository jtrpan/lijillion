# Lane `review` (2026-12-23): the 109 new prompts, checked by someone who hadn't seen them

## Held-out accuracy
Batch 1 was written from prompt, hint and rules only, before opening any answer list, and not edited after (sha256 `cdf013c5…2962b4`).
All judged with the in-game retry on. "Mine" = the case itself was wrong: looked up on the wiki or in the game files, except about 20 plainly wrong ones settled by eye.

| | cases | missed / scored | my mistakes | real errors | rate |
|---|---:|---:|---:|---:|---:|
| Batch 1 accept (~12 each) | 1303 | 85 | 78 (+2 "Which one?" retries, fine) | **5 false rejects** | **0.4%** of 1,225 valid |
| Batch 1 reject (4 each) | 436 | 10 | 9 | **1 false accept** | **0.2%** of 427 valid |
| Batch 2: short forms and slang, 79 prompts | 2025 | 193 | 68 | **125 false rejects** | **6.4%** of 1,957 valid |

Batch 2 was written to break things (nicknames, one-word forms, typos) after I had read the hand answers, so it isn't blind; a few of the 68 are arguable. 120 more
entries I had marked "hmm" (doubtful) are left out of it. Full names are nearly perfect; **short forms were the weak spot**. The fixes were
made from these cases, so re-running them proves nothing: a new number needs new cases.

| Batch 1 real error | Settled by | Fix |
|---|---|---|
| ow-talon: Max | Overwatch Wiki, Storm Rising/Quotes ("find Max") | alias |
| ow-achievement: Halt State | the wiki's June 2018 patch and July 2020 page | source: +5 removed ones (Halt State, Overclocked, Whoa There!, Charge!, Air Strike) |
| deadlock-ability: Bola | two bolas in the game's files; no "Which one?" for 4 letters | = Petrifying Bola |
| mhw-monster: Bagel Goose | common nickname; "Bagel" already counted | alias |
| apex-kings-canyon: Watch Tower | the wiki has a North and a South one | alias |
| destiny-enemy scored "Ghost" | Destinypedia files your own Ghost under Enemies | trap |

Batch 2, kinds of miss: one-word forms (Delta, Meadow, Coral, Taj, Scav), initials (TWQ, FTTC, ALH, GP), unit for weapon (Crossbow, Xbow, Sub),
operator + gadget (Thatcher EMP, Pulse Scanner), first names (Ajay, Kairi, Ryad), British "Sulphur Pools". Fixed at the source for Siege
gadgets and Siege/Apex real names, by `listAliases` for the rest. Left as misses: "hero + ult", "optic", "phone", "Gale's cat".

## Fun facts: all 109 opened at their source. 104 hold as written; 5 reworded
| Prompt | Problem |
|---|---|
| ow-launch-hero | read as if she had two ultimates in September 2016; the source dates that only as "until June 2018" |
| deadlock-target | "a plant pot" isn't said; the file only files it under plants |
| siege-fast | at 18 he was drafted into naval special forces; Frogman School came after |
| root-piece | "when they win a fight": the Law says after certain battles, not only wins |
| plateup-side | "orders every single thing on your menu": the notes say course after course |

Two **rules named the Play of the Game** and were cut: mhw-tool ("the hood"), apex-season ("plus the preseason").
Two notes were wrong or unsourced: Skull Town fell into a river, not the sea; "the wiki says boop was a community word first".
Of the ordinary notes only about 40 factual ones were checked, not all.

## Tiers, hints, tone
- Big Overwatch, Deadlock, Smite and Siege lists had only 8 Headshots, so Recall, Wraith Form or Warp Stone paid 85. About 130 well-known names moved to
  Headshot, inside the usual tier sizes except the 1600/3200/6400 prompts (now 11-12). My judgement, not data.
- One note said "Team Wipe" on a Headshot answer (Trophy Collector). Aliases that paid 100 for a plain word are gone: Whale, Rocket, Plant Pot.
- Weak Plays of the Game (left): Symmetra, Glass Cannon, Maximilien. Nothing hurtful; a joke about Mauga being stupid was replaced. No cosmetics prompts.
- bg3-npc is close to the "no main story characters" rule (it is every character, even ones only mentioned, like Drizzt). The owner should decide.

## commonWordFailures: 4 (not from these 109)
video-game: order → The Order: 1886, human → Human: Fall Flat, cities → Cities: Skylines. tv-reality: physical → Physical: 100. All are the real bare
titles, but they pay 60 for an ordinary word. Suggested in match.ts, subtitle step: when the bare title is one common word, add it at Final Blow
(`{ ...e.a, tier: "schooler", points: 30 }`) as casts already do. Not changed here. Adding them as `listAliases` would only hide the count.

## Open doubts
- Deadlock's shop files hold about 70 Christmas items ("upgrade_candy_cane_hook") with a price and a few matches, but no readable names yet: they miss on the
  price prompts. Rebuild the DEADLOCK_*_ITEMS lists if Valve names them, or say "no Christmas items" in the rules.
- "Which one?" needs 5 letters, and "Watch Tower" (spaced) got a plain miss where "Watchtower" got the question. A matcher point for the lead.
- Merged on a trial copy: 18/18 tests, golden 0/0, tsc clean. prompts.ts and golden.json are untouched on this branch.
