# Lane tier3 report (2026-12-22)

24 prompts, all pass `scripts/check.mjs` with 24 golden entries. Lists: `scripts/sources/tier3.mjs`. All `headByHand` (no wiki has a
usable popularity order; heads are Claude's picks, everything else is Team Wipe).

| Prompt | List (names) | Source, second source |
|---|---|---|
| gigantic-hero | GIGANTIC_HEROES (25) | gigantic.wiki.gg (2024) + gigantic.fandom.com (2017): differ only by Kajir and Roland, added in Rampage Edition |
| gigantic-ability | GIGANTIC_ABILITIES (865 + common words exact) | skill and upgrade boxes on the 25 hero pages of gigantic.wiki.gg (the Fandom hero pages gave nothing extra to check against) |
| gigantic-creature | GIGANTIC_CREATURES (17) | both Gigantic wikis list the same 15 creatures; guardians from gigantic.wiki.gg |
| smite-god | SMITE_GODS (134) | smite.fandom.com (130) + wiki.smite2.com (98) |
| smite-greek-god / smite-norse-god | SMITE_GREEK (25) / SMITE_NORSE (16) | pantheon categories of both wikis |
| smite-mage | SMITE_MAGES (38) | smite.fandom.com class category (Smite 2 has no classes) |
| smite-item | SMITE_ITEMS (691 + common words exact) | every item category of both wikis, removed items included |
| smite-ultimate | SMITE_ULTIMATES (151) | the Ultimate slot on all god pages of both wikis; no god without one |
| mhw-monster | MHW_LARGE (71) | monsterhunter.fandom.com; mhw-db.com has none we lack (it stops partway through Iceborne) |
| mhw-elder-dragon | MHW_ELDER_DRAGONS (18) | infobox type; mhw-db.com has none we lack |
| mhw-endemic-life | MHW_ENDEMIC (98) | the wiki's World and Iceborne lists merged. ONE site only |
| mhw-tool | MHW_TOOLS (20) | the wiki's Specialized Tools page. ONE site only |
| mhw-locale | MHW_LOCALES (20) | the wiki's Locations page; mhw-db.com locations all present |
| mhr-monster | MHR_LARGE (78) | the wiki; the MHRice game-data site has exactly the same 78 |
| mhr-new-monster | MHR_NEW (42) | infobox Fifth generation, minus World/Iceborne's roster and Frontier monsters |
| mhr-endemic-life | MHR_ENDEMIC (60) | the wiki's Rise and Sunbreak lists merged. ONE site only |
| mhr-locale | MHR_LOCALES (15) | the wiki's Locations pages. ONE site only |
| bg3-npc | BG3_NPCS (~2,100 + common first names exact) | bg3.wiki categories. ONE site only |
| bg3-location | BG3_LOCATIONS (231) | bg3.wiki categories + named sections (list `SUBS`). ONE site only |
| bg3-legendary / bg3-illithid-power / bg3-trader / bg3-subclass | 28 / 36 / 96 / 57 | bg3.wiki categories. ONE site only |

Coverage check: ~1,100 answers typed from memory through the judge; the misses that were real answers were fixed. Left as misses on
purpose: vague ones ("Dragon", "Training Area") and wrong ones (Icewind Dale, Oath of Conquest).

## Dropped
- **bg3-boss**: bg3.wiki itself says "boss" is subjective and its list lacks Haarlep, Dolor and others. bg3-npc (everyone) replaces it.
- **Rise Switch Skills**: the wiki's page leaves out the default silkbind moves (Serene Pose, Power Sheathe), so real answers would miss.
- **Gigantic maps**: 6 real maps, too small. Smite hunters/assassins/game modes and BG3 conditions/spells: not built (overlap or messy lists).

## For the lead
- fextralife.com is a blocked source (robots.txt forbids scraping): not used. Liquipedia's Smite wiki has no god category; Wikidata was 429.
- Short forms in `listAliases` ("Bagel", "Pickle", "Nerg", "Jorm") are community nicknames typed by hand, not sourced.
- wiki.smite2.com is a fan wiki with some spam pages; only its god and item categories are read.
