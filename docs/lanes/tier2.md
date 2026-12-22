# Lane tier2: Siege, Apex, Destiny 2

23 prompts, all pass `check.mjs` with golden cases. All lists are unranked (`headByHand: true`): the heads are hand-picked guesses.

| prompt | list | names | sources |
|---|---|---:|---|
| siege-gadget | SIEGE_GADGETS | 84 | Rainbow Six Wiki loadouts + Liquipedia gadget cards |
| siege-gun | SIEGE_GUNS | 120 | wiki navbox + weapon category + every loadout |
| siege-real-name | SIEGE_REAL_NAMES | 76 | infoboxes + Liquipedia spellings |
| siege-unit | SIEGE_UNITS | 81 | factions navbox + organization field of every operator |
| siege-fast | SIEGE_FAST | 20 | infobox speed, union with Liquipedia |
| siege-woman | SIEGE_WOMEN | 32 | Category:Females ∩ operators |
| siege-new-operator | SIEGE_SINCE_2020 | 26 | roster by year + Liquipedia release dates |
| siege-secondary-gadget | SIEGE_SECONDARY_GADGETS | 22 | navbox Gadgets row + category |
| apex-ultimate / apex-tactical | APEX_ULTIMATES / APEX_TACTICALS | 33 / 31 | every Legend page, Mobile pages, List of removed abilities |
| apex-real-name | APEX_REAL_NAMES | 28 | realName infobox |
| apex-kings-canyon / apex-worlds-edge | APEX_KINGS_CANYON / APEX_WORLDS_EDGE | 76 / 42 | navbox + the map page's location tables |
| apex-season | APEX_SEASONS | 32 | seasons navbox |
| apex-item | APEX_ITEMS | 71 | two item navboxes + Category:Items |
| destiny-perk | DESTINY_PERKS | 963 | Bungie's public manifest (all perk columns) |
| destiny-aspect / destiny-fragment | DESTINY_ASPECTS / DESTINY_FRAGMENTS | 60 / 99 | Bungie manifest |
| destiny-raid-weapon | DESTINY_RAID_WEAPONS | 101 | Bungie Collections sources + 4 exotics from Destinypedia |
| destiny-lost-sector | DESTINY_LOST_SECTORS | 56 | Destinypedia + Bungie activities |
| destiny-enemy | DESTINY_ENEMIES | 3014 | Destinypedia Category:Enemies + boss navboxes |
| destiny-release | DESTINY_RELEASES | 48 | Destinypedia + Bungie seasons |
| destiny-vendor | DESTINY_VENDORS | 91 | Destinypedia + Bungie vendors |

**Coverage check:** about 900 remembered answers, nicknames included, typed through the judge. Real misses were fixed: at the source where
it was the source's gap (World's Edge/Kings Canyon small spots, short gun names, "Oryx"/"Nokris"), otherwise as aliases on hand answers.
What still misses is generic or wrong ("shield", "scope", "sticky bomb") or first names alone ("Timur").
Single-source lists (no second wiki compared): Siege guns, units, women, shared gadgets; all Apex lists; Destiny perks, aspects, fragments, raid weapons, enemies.

**Dropped:** Apex passives (few people can name them), one list for all Apex maps (overlaps the two map prompts), Siege map rooms (no complete source),
Destiny raid encounters (names aren't official), Destiny 1 raid weapons (no loot lists on Destinypedia; the hint says Destiny 2).

**Check by eye:** `GADGET_WORDS` in tier2.mjs (player words like "Bandit battery") and the aliases on hand answers are Claude's, not from a page.
siege-fast goes stale when Ubisoft changes speeds (Liquipedia still has Jäger and Ela as 2-speed; the wiki's patch notes back Jäger's change).
Apex Season 31 (Nov 2026) reworked Crypto; the wiki still shows his old ability names. siege-fast (20) and siege-secondary-gadget (22) are the smallest lists.
siege-gadget, apex-ultimate and apex-tactical have a trap answer that holds every operator's or legend's name, so a bare "Kapkan" can't score by partial match.
