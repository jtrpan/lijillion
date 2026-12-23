# Lane: dndrules (D&D that isn't spells)

Drafts are in the lead's scratchpad (`lanes/dndrules`): draft.ts (14 new), replace.ts (9 fixes) and their golden files. Lists: `scripts/sources/dnd.mjs`.
Main sources: dnd5e.wikidot.com (2014 rules) and dnd2024.wikidot.com (2024 rules, updated this month), names only; open5e.com (SRD 5.1 and 5.2); Forgotten Realms Wiki (FR).

| prompt | list (names) | sources |
|---|---|---|
| dnd-subclass | DND_SUBCLASSES (253 + 1,120 short forms) | both Wikidots, SRD, Tal'Dorei |
| dnd-feat | DND_FEATS (374) | both Wikidots, SRD |
| dnd-race | DND_RACES (290) | both Wikidots, SRD, FR, Eberron Wiki |
| dnd-skill | DND_SKILLS (18) | SRD (open5e) |
| dnd-background | DND_BACKGROUNDS (162) | both Wikidots, SRD |
| dnd-weapon | DND_WEAPONS (~1,200) | both Wikidots, SRD, FR |
| dnd-armor | DND_ARMOUR (~600) | both Wikidots, FR |
| dnd-magic-item | DND_MAGIC_ITEMS (~5,000) | both Wikidots, SRD, FR |
| dnd-language | DND_LANGUAGES (~300) | SRD, Wikidot, FR, Eberron and Dragonlance wikis |
| dnd-god | DND_GODS (~810) | Wikipedia (2 lists), SRD pantheons, FR, Critical Role and Eberron wikis |
| dnd-adventure | DND_ADVENTURES (~1,150) | Wikipedia (2 lists + category), FR |
| dnd-class-feature | DND_CLASS_FEATURES (~1,600) | headings of every class and subclass page on both Wikidots |
| dnd-action | hand answers (closed set) | SRD 5.1 / 5.2; DMG options from a Nerdarchy article |
| dnd-familiar | DND_FAMILIARS (43) | FR's Find familiar page, SRD Beasts of CR 0 |

## Existing prompts checked
- **dnd-condition, dnd-damage-type**: complete (15 and 13, same in both rules; open5e agrees). The gap was word forms: "poison", "stun", "charm",
  "invisibility", "blunt", "stab" were misses. Aliases and trap notes (Bloodied, Concentration, Magic, Holy) added.
- **dnd-class**: its hint says subclasses count, but Order of Scribes, Echo Knight, Twilight Cleric... were misses. The list now takes DND_SUBCLASSES in.
  "Demon Hunter" was a golden reject; it's now a real 2024-rules Ranger subclass, so replace-golden.json accepts it.
- **dnd-plane**: + Eberron's 13 planes; "fire", "mirror plane" aliases. **dnd-dragon**: + 3e/4e/drake categories, gem short forms, Sardior, Cyan Bloodbane, Skie.
- **dnd-undead**: + 3e/4e categories, every lich, vampire and death knight on FR (exact only), Lord Soth. **dnd-giant**: + named giants (exact only), Dire Troll.
- **dnd-fiend**: was nearly complete; + SRD 5.2, Haarlep. Bare "Dragon", "Giant", "Demon", "Undead" paid 85 and are now misses with a note.
- **dnd-sea-monster**: + rivers, lakes, fish, SRD swim speeds. Removed on purpose: "Fish", "Panfish", "Snowy owlbear". Nothing else was removed or made rarer.

## Dropped
- Weapon properties/masteries, tools, campaign settings: fine sets, but dull or too close to other prompts. Invocations, maneuvers, metamagic sit in dnd-class-feature.

## Doubts
- Tiers are judgement, not data. No D&D popularity numbers were fetched.
- "Death House" and "The Tortle Package" are misses on dnd-adventure (no source page confirmed them as separate adventures).
- "Scroll of <spell>" is a miss on dnd-magic-item ("Spell Scroll" counts).
- Older-edition feats and skills (Cleave, Spot) are out: hints say 5e.
- "Jellyfish" (sea-monster), "Gallows speaker" (undead) and other monsters found only in non-Realms 5e books are still misses: no typed public list has them.
