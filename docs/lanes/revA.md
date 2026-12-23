# Lane `revA` (2026-12-23): Pokémon (124), Games (28), all Mario Kart and Smash Bros

175 prompts reviewed. Cases were written from prompt + hint only (`2d051ec5…`), before I opened any answers, then judged.

## Measured
| Blind batch A (one per prompt) | cases | real errors | rate |
|---|---:|---:|---:|
| Accept: Pokémon "looks" and colours (44 prompts) | 2541 | **144 false rejects** | **5.7%** |
| Accept: other Pokémon | 3958 | **40** | **1.0%** |
| Accept: Games, Mario Kart, Smash | 2431 | **104** (mostly short forms) | **4.3%** |
| Reject, all | 1143 | **11 false accepts** | **1.0%** |

173 more accept misses and 24 reject hits were left as they are: nearly all my own wrong cases (Zael isn't an Ultimate trophy, Gulpin is green), a few typos two letters off.
"Real" = I decided to accept it, so on the looks prompts the rate is partly taste. Another 1,677 cases were marked "unsure" beforehand and are not in the rates.
Batch B (`53d661b8…`, 564 accept / 206 reject on the looks and launch prompts) was written **after** reading the tags, so it is not held out:
8 misses (none on a looks prompt), 1 false accept, which led to the scan below. All fixed cases are golden (the golden set grew by about 1,400 lines).

## Pokémon looks (`pokemon-looks.json`, checked against Bulbapedia's Biology text for all 1,025 species + artwork sheets for ~150)
- 464 tags added, 21 removed. Rule used: in if the Biology text or the artwork supports it, or the hint invites it ("Big teeth that stick out": Bidoof).
- Missing before: Zubat, Lapras, Alomomola, Tatsugiri (no limbs); Hydreigon, Pangoro, Lechonk (black); Meowth, Aerodactyl (arms); Onix (horn); Sableye, Zacian,
  Zamazenta (carries something); Magikarp's whiskers; Glastrier (farm horse); Charmander on "salamanders count".
- Removed: Blastoise from brown, Kabuto from black, Wailmer and Aipom from yellow, Unown from blue, and so on.
- Form names now count everywhere ("Wash Rotom", "Origin Giratina", "Bloodmoon Ursaluna", "Gmax X", "Rapidash Galar"), plus Nidoran male/female, "Evee", "Zard".
  On size prompts only forms that really are that size.

## Two systematic false accepts, both fixed with traps
- **A real Pokémon read as a typo of another**: "Slaking" on Gen 1 paid as Seaking, "Electrode" on Gen 3 as Electrike, "Cursola", "Porygon", "Azurill"... I typed every species into
  every Pokémon prompt and every move into every move prompt: 86 pairs, now 0.
- **Regional forms of the wrong type**: "Alolan Ninetales" on Fire, "Galarian Articuno" on Ice, "Hisuian Zoroark" on Dark: 38 traps with the real type. "Mega Charizard X" now counts on Dragon.
- The engine cause is general (`match.ts` cannot know a word is a real name from outside the list). A per-category "known elsewhere" list would fix it for every game; not done, `src/lib` is off limits here.

## Launch-week prompts
- pokemon-healing-item: +16 (Remedies, Berry, Enigma Berry, flutes, Mental Herb, Jubilife Muffin, Canari Bread...) from Bulbapedia's HP / PP / status item categories; Pokéblock is now a trap.
- pokemon-dark, -ice, -no-limbs, -color-black: hand tiers. The list ranks by fame alone, so Gyarados (only its Mega is Dark) paid less than Hydreigon. My judgement, not data.
- minecraft-water-mob: Sea Turtle, Clownfish, Puffer. smash-fighter: YL, Tink, MK, Koopaling names, M2. smash-zelda-fighter: Tink, TL, YL.
- smash-assist-trophy (59) and smash-pokeball (55) match SmashWiki's Ultimate columns exactly.

## Facts
- Pokémon: ~65 fun facts of the looks, colour, size and evolution prompts checked against Bulbapedia: all supported. Minecraft: 13 checked on minecraft.wiki; Smash: 6 on SmashWiki. None needed rewording.
- **Not checked**: fun facts of the move-type, gym-leader, Elite Four, board/video-game, Zelda/GTA/Halo/CoD/AC/Elder Scrolls and Mario Kart prompts; friend quotes in notes.
- The type prompts' `rules` said regional forms and Megas don't count; the lists count them. Rules reworded to match.

## Pipeline
Wikidata answers 403 here. `RANK=saved node scripts/build-data.mjs --write POKEMON_...` reuses the species order saved in POKEMON.json (its Wikidata ranking of 2026-12-18).
104 Pokémon lists rebuilt that way: no name lost and no tier moved on the lists I didn't edit.

## Left / doubts
- minecraft-food accepts Milk (golden already said so) although the hint says it must heal hunger. Pizza counts because official DLC has it.
- pokemon-four-legs accepts Pikachu and Raichu: Bulbapedia calls Pikachu a quadruped.
- pokemon-gym-leader accepts James and Jessie (Bulbapedia's category). pokemon-champion accepts Hop and Bede for the same reason.
- "Fire", "Thunder", "Freezer" score on pokemon-legendary: they are the real Japanese names of Moltres, Zapdos and Articuno.
- chess-opening misses "Cow Opening" (not in Lichess's list); game-console misses Stadia.
- Repetitive: 17 types, 18 move types, 11 colours and 8 single-region gym leader prompts read alike. Thin: smash-zelda-fighter (6 answers), pokemon-eeveelution (8), eight-leader regions.
