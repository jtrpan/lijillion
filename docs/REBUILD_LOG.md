# Rebuild log

One section per tool/session: what was rebuilt (prompt ids, sources) and anything that could not be sourced.

## Codex lane — 2026-12-13

- **AI — `ai-term` / `AI_TERMS`:** Refetched the full “Glossary of artificial intelligence” wikitext through the existing source in `scripts/sources/core.mjs` and rebuilt the generated list (471 source names across 15 schooler, 53 rare, and 403 deep-cut entries; aliases are empty). 25 representative AI/ML terms were judged against the live prompt and accepted. `npm test` passes (17/17).
- **Coverage caveat:** Wikipedia’s glossary includes adjacent general-computing terms, organizations, and concepts (for example TSMC, OpenAI, and Occam’s razor); no dedicated complete AI/ML terminology database is configured in this checkout. The current list is sourced and broad, but those borderline entries need review against a more purpose-built complete source if one is identified.
- **Battlegrounds — `hsbg-hero`, `hsbg-beast`, `hsbg-demon`, `hsbg-mech`, `hsbg-murloc`, `hsbg-pirate`, `hsbg-undead`, `hsbg-elemental`, `hsbg-dragon`, `hsbg-quilboar`:** Rebuilt all ten existing generated lists from HearthstoneJSON’s card database; minion pools use the project’s historical pool months and Firestone play data where available. Their counts remain unchanged at 125, 164, 118, 152, 108, 114, 151, 110, 111, and 94. Checked 20 list entries through live judging and ran `npm test` (17/17).
- **Not completed in this topic:** `hsbg-minion-type` remains hand-only. HearthstoneJSON’s current card race metadata is not a verified complete historical list of Battlegrounds tribe/type names (the prompt includes “Aberration”), so I did not generate or guess a replacement list.
- **Code — `linux-distro` / `LINUX_DISTROS`:** Refetched DistroWatch’s full Linux-only results across every status, ranked by the site’s page-hit data. Rebuilt 1,245 entries with 1,908 source-derived aliases and judged 20 representative distributions (20/20 accepted); `npm test` passes (17/17).
- **Not completed in this topic:** `programming-language` / `PROGRAMMING_LANGUAGES` was refetched from Wikipedia’s “List of programming languages” (647 entries; 20/20 common languages accepted), but that article is not a guaranteed exhaustive registry for the unrestricted prompt “Name a programming language.” No complete purpose-built registry is configured, so I left the checklist open rather than claim completeness.
- **Caedrel — `caedrel-team` / `CAEDREL_TEAMS`:** Added a Leaguepedia Cargo source combining every ScoreboardPlayers and TournamentPlayers team row for the Caedrel player link. The fetched source contains 17 distinct teams, including roster-only teams not in the prior hand list. All 17 generated entries were judged through the prompt; `npm test` passes (17/17).
- **League of Legends — `lol-item-s`, `lol-champion`, `lol-assassin`, `lol-marksman`, `lol-tank`, `lol-support`, `lol-mage`, `lol-fighter`:** Refetched the eight existing generated lists from Riot Data Dragon / Leaguepedia sources. The role lists use Riot's current champion role tags and the champion list includes 173 names with source-derived nicknames. Rebuilt 8 lists; judged 160 list entries through their corresponding prompts; `npm test` passes (17/17).

## Gemini lane (Antigravity)

### Apex Legends
- `apex-legend` (`APEX_LEGENDS`, 30 answers): Rebuilt from `apexlegends.wiki.gg` (`Template:Nav-Legends` + `Template:Nav-MobileLegends`); added Axle (Season 29), Fade, and Rhapsody (Mobile), keeping Forge as hand `one-in-a-krillion`.
- `apex-map` (`APEX_MAPS`, 35 answers): Rebuilt from `apexlegends.wiki.gg` (`Category:Maps` + `Template:Nav mobileMaps`); added Pythas Block 0 and Marketplace (`Market`), keeping Winter Express as hand `one-in-a-krillion`.
- `apex-gun` (`APEX_GUNS`, 32 answers): Rebuilt from `apexlegends.wiki.gg` (`Weapon` + `Template:Nav-Weapons`); includes all 31 class weapons plus EPG-1 Launcher (`EPG`, `EPG-1`) and `Devo` alias.
