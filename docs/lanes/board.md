# Lane `board` (2026-12-22)

21 prompts, all pass `check.mjs` with golden cases. Lists: `scripts/sources/board.mjs` (needs `pdftotext`, poppler, for the rulebooks).
Every list is all Bar Down; the heads are hand-picked (no usable popularity data), so James should look at the tiers.

| id | list (names) | first source | second source |
|---|---|---|---|
| root-faction | ROOT_FACTIONS 53 (13 factions, 8 bots, 32 hirelings) | Leder Card Library (publisher) | root.fandom.com |
| root-card | ROOT_CARDS 84 (base, Exiles, Squires, frog cards) | Leder Card Library | none found |
| root-character | ROOT_CHARACTERS 25 | Leder Card Library | Law of Root Oct 2025 |
| root-piece | ROOT_PIECES 51 | Law of Root, component lists | faction pages on root.fandom.com |
| catan-card | CATAN_CARDS 67 | catan.com rulebooks 2020 + 2025 | catan.fandom.com |
| catan-build | CATAN_BUILDS 36 | catan.com rulebooks | catan.fandom.com |
| catan-edition | CATAN_EDITIONS 114 | catan.com ludography | Wikipedia product list, catan.fandom.com |
| plateup-appliance | PLATEUP_APPLIANCES 120 | official wiki, Appliances | its Upgrade Tree (same site) |
| plateup-side | PLATEUP_SIDES 40 | official wiki, Cards | release notes 1.6 (same site) |
| sts-enemy / sts-potion / sts-event | 61 / 42 / 52 | slaythespire.wiki.gg | slay-the-spire.fandom.com |
| ror2-monster / ror2-stage | 77 / 47 | riskofrain2.wiki.gg | riskofrain2.fandom.com |
| hd2-planet / hd2-weapon / hd2-enemy | 282 / 148 / 98 | helldivers.wiki.gg | helldivers.fandom.com; game tables on GitHub (planets, weapons) |
| civ5-unit / civ5-city-state / civ5-natural-wonder | 176 / 99 / 27 | civilization.fandom.com | none |
| humankind-wonder | HUMANKIND_WONDERS 69 | humankind.fandom.com | none |

Coverage: about 900 answers typed from memory through `judge`; real misses were fixed in the source (short forms, "Fire" = Fire Potion).
What still misses is wrong or too vague ("bug", "plane", "Tbilisi", "Petra").

## Dropped
- PlateUp! ingredients: the wiki has not caught up with the August and December 2026 updates, so real ones would miss.
- Root hirelings as their own prompt (too niche): they count on root-faction. RoR2 equipment is already on ror2-item.
- Slay the Spire 2 enemies, potions and events are left out on purpose; the prompts say "the first Slay the Spire".
- Brawlhalla weapons: too few. Marvel Snap and Baldur's Gate 3: not this lane.

## Doubts
- Two aliases have no page behind them: "Palace" (older victory point card, counts as Victory Point) and "High Council"
  (level 5 politics, counts as High Assembly). "Church" is read off a picture in the 2020 rulebook. Many obvious short forms
  ("Cats", "Nob", "Creek", "Stove") are hand-written too.
- plateup-appliance: "Shoddy Hob" comes from the release notes only. The 1.4 notes mention a new appliance for a Christmas
  setting that the wiki never names, so one real answer may be missing.
- hd2-weapon overlaps hd2-stratagem on support weapons. A nickname that fits several guns goes to the one with that plain name.
- civ5-unit, civ5-city-state and civ5-natural-wonder include the official scenarios (the hints or rules say so).
