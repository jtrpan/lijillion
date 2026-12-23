# Lane esports report (2026-12-23)

18 prompts, all pass `scripts/check.mjs` with 18 golden entries. Lists: `scripts/sources/owesports.mjs` (`people` and `chunks` in
esports.mjs are now exported). About 1,800 answers typed from memory went through the judge; real misses were fixed.

| Prompt | List (names) | Sources |
|---|---|---|
| owl-player | OWL_PLAYERS (446) | Wikipedia's 20 team player lists + the league's 2022 Stats Lab rows (GitHub mirror) + 2023 award winners |
| owl-fuel-player / owl-shock-player / owl-defiant-player | OWL_FUEL (35) / OWL_SHOCK (28) / OWL_DEFIANT (36) | same, one team |
| owl-champion-player | OWL_CHAMPIONS (55) | same, title team in its title year |
| ow-world-cup-country | OW_WORLD_CUP_COUNTRIES (64) | Overwatch Wiki table 2016-2023 + Wikipedia 2026 (adds Pakistan) |
| owcs-team | OWCS_TEAMS (70) | Overwatch Wiki top 4s 2024-2025 + Wikipedia partner teams |
| lol-league | LOL_LEAGUES (971) | Leaguepedia Leagues + Tournaments |
| lcs-team / lec-team / worlds-team | LOL_LCS_TEAMS (38) / LOL_LEC_TEAMS (41) / LOL_WORLDS_TEAMS (141) | Leaguepedia scoreboards, by games |
| worlds-final-champ | LOL_WORLDS_FINAL_PICKS (136) | Leaguepedia, picks of all 16 finals |
| worlds-champion-player | LOL_WORLDS_CHAMPION_PLAYERS (67) | Leaguepedia, at least one game for the winning team at that Worlds |
| sc2-finalist | SC2_FINALISTS (54) | Wikipedia: GSL finals + world finals |
| sc2-map | SC2_MAPS (408) | StarCraft Wiki: ladder pools + map category |
| tft-trait / tft-five-cost / tft-augment | TFT_TRAITS (~410) / TFT_FIVE_COSTS (131) / TFT_AUGMENTS (~1,520) | CommunityDragon data file, 25 patches, Sets 1-18 |

## Dropped
- **Anything from Liquipedia.** It blocked this IP during the lane: a bulk download and single queries ran at the same time, faster than
  its one request per 2 s. The block page tells automated clients to stop and raise it with the user, so it was not used again and no
  list depends on it. Someone has to decide whether to ask for access; do not solve the CAPTCHA with an agent.
- **SC2 pro player (everyone)**: Liquipedia blocked, Aligulac's robots.txt bars AI crawlers. sc2-finalist is the closed version.
- **Overwatch casters**, OWL award winners, TFT items beyond the existing prompts, LPL teams, Team Liquid roster: no complete source, or overlap.

## Doubts
- **OWL 2023 is incomplete** (Wikipedia stopped updating most lists in 2021-22), so hints say "2018 to 2022". 2022 has everyone who played
  a map, but a 2022 bench player could be missing. A 2023-only player (Sugarfree, Vega, Infekted) is a miss.
- owcs-team is top 4 only: a team that never placed (Rad, Quick) is a miss, and 2026 stage results are not in it, only partners.
- sc2-map: the wiki's ladder pools stop at 2023; GSL-only maps (Bel'Shir Beach, Crevasse) and most arcade maps are misses.
- Season 1 Worlds final: Leaguepedia has two games for it, both used.
- One source only: LoL (Leaguepedia), TFT (CommunityDragon), sc2-map. Heads marked by hand are Claude's picks, not data.
- Common short forms in `listAliases` ("ROX", "Frost", "Antiga", "MKP", "Coolmatt69", "TIME") are typed by hand, not sourced.
