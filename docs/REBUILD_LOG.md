# Rebuild log

One section per tool/session: what was rebuilt (prompt ids, sources) and anything that could not be sourced.


## Gemini (gemini/answers)
- **Apex Legends** (`apex-legend`, `apex-map`, `apex-gun`): rebuilt in `scripts/sources/apex.mjs` from `apexlegends.wiki.gg` (`Category:Legends`, `Category:Maps`, `Category:Weapons`). Added Axle, Fade, Rhapsody, Pythas Block 0, EPG-1 Launcher (`EPG-1`, `EPG`).
- **Asian Food** (`dim-sum`, `vietnamese-food`, `thai-food`): rebuilt in `scripts/sources/food.mjs` from Wikipedia's `List of dim sum dishes` (62), `List of Vietnamese dishes` (184), and `List of Thai dishes` (332), parsing wikitables cleanly for both local and English names/aliases, with `headByHand: true`.
