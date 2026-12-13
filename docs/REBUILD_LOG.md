# Rebuild log

One section per tool/session: what was rebuilt (prompt ids, sources) and anything that could not be sourced.

## Codex lane — 2026-12-13

- **AI — `ai-term` / `AI_TERMS`:** Refetched the full “Glossary of artificial intelligence” wikitext through the existing source in `scripts/sources/core.mjs` and rebuilt the generated list (471 source names across 15 schooler, 53 rare, and 403 deep-cut entries; aliases are empty). 25 representative AI/ML terms were judged against the live prompt and accepted. `npm test` passes (17/17).
- **Coverage caveat:** Wikipedia’s glossary includes adjacent general-computing terms, organizations, and concepts (for example TSMC, OpenAI, and Occam’s razor); no dedicated complete AI/ML terminology database is configured in this checkout. The current list is sourced and broad, but those borderline entries need review against a more purpose-built complete source if one is identified.
