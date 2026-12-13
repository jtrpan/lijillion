# Rebuild log

One section per tool/session: what was rebuilt (prompt ids, sources) and anything that could not be sourced.

## Codex lane — 2026-12-13

- **AI — `ai-term` / `AI_TERMS`:** Refetched the full “Glossary of artificial intelligence” wikitext through the existing source in `scripts/sources/core.mjs` and rebuilt the generated list (471 source names across 15 schooler, 53 rare, and 403 deep-cut entries; aliases are empty). 25 representative AI/ML terms were judged against the live prompt and accepted. `npm test` passes (17/17).
- **Coverage caveat:** Wikipedia’s glossary includes adjacent general-computing terms, organizations, and concepts (for example TSMC, OpenAI, and Occam’s razor); no dedicated complete AI/ML terminology database is configured in this checkout. The current list is sourced and broad, but those borderline entries need review against a more purpose-built complete source if one is identified.
- **Battlegrounds — `hsbg-hero`, `hsbg-beast`, `hsbg-demon`, `hsbg-mech`, `hsbg-murloc`, `hsbg-pirate`, `hsbg-undead`, `hsbg-elemental`, `hsbg-dragon`, `hsbg-quilboar`:** Rebuilt all ten existing generated lists from HearthstoneJSON’s card database; minion pools use the project’s historical pool months and Firestone play data where available. Their counts remain unchanged at 125, 164, 118, 152, 108, 114, 151, 110, 111, and 94. Checked 20 list entries through live judging and ran `npm test` (17/17).
- **Not completed in this topic:** `hsbg-minion-type` remains hand-only. HearthstoneJSON’s current card race metadata is not a verified complete historical list of Battlegrounds tribe/type names (the prompt includes “Aberration”), so I did not generate or guess a replacement list.
