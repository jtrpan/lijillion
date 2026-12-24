# Lane `review2` (2026-12-23): thin + esports + dndrules (54 prompts), then launch week (80 more)

Launch week = `diveFor()` for 2026-12-25 to 2027-01-07 on this branch, without Friend Group / Our Campaign. **Adding prompts re-deals every day after
Dec 25**, so after the content lanes merge some of these 80 move out and others move in.

## Held-out accuracy
Each batch was written and hashed before it was judged; "wrong case" = my case was wrong (looked up, or plainly wrong by eye).

| Batch | cases | real errors | rate |
|---|---:|---:|---:|
| 1: 54 new prompts, full names (`fa46b706…`), accept | 1829 (9 wrong cases) | **2 false rejects** | **0.1%** |
| 1: same, reject | 216 (3 wrong) | **4 false accepts** | **1.9%** |
| 1: 80 launch-week prompts (`7782e721…`), accept | 2650 (82 wrong) | **24 false rejects** | **0.9%** |
| 1: same, reject | 322 (10 wrong) | **3 false accepts** | **1.0%** |
| 2: short forms, slang, typos, 54 new (`b92bcc8b…`) | 2761 (112 wrong) | **272** | **10%** |
| 2: same, launch week (`1e9948d9…`) | 3004 (147 wrong or left) | **538** | **19%** |
| 3: fresh short forms after the fixes, 32 of the 54 (`d94a271e…`) | 797 (44 wrong) | **126** | **17%** |

Batch 1 was blind for the answers in prompts.ts and the lists (I had read the lane docs, which name a few nicknames). Batches 2 and 3 were written to break things, after
reading the 54 prompts' hand answers; the launch-week half of batch 2 was written from the hints only. "Real" there means "I decided to accept it", so those rates are upper estimates.
**Batch 3 shows the short-form gap is not closed**: full names are safe, a hard enough nickname still misses about one time in six. All fixed cases are now golden (989 accept, 13 reject), so re-running these batches proves nothing.

## Holes fixed at the source
| List | Was missing |
|---|---|
| AI_TERMS (+553) | softmax, linear regression, tokenizer, ground truth... Google's ML glossary added as a source |
| SOCIAL_APPS (+354) | OnlyFans, Hinge, Periscope, Omegle, Vimeo, Imgur, DeviantArt, 4chan... five more Wikipedia categories + big sites by hand; adult sites left out |
| DND_WEAPONS (+319) | the wiki files polearms and more only by damage type: bardiche, spetum, bec de corbin |
| DND_CLASS_FEATURES (+76, -9) | everything in bold italics: Abjure Enemy and other Channel Divinities, Arcane Shots; "Darkvision" and oath tenets removed |
| DND_ADVENTURES (+39) | adventures inside Radiant Citadel, Golden Vault, Saltmarsh, Dragon Delves (+6 by hand) |
| DND_GODS / _FAMILIARS / _BACKGROUNDS | Theros gods / fox, hare, pig, seal (CR 0) / 5 Wildemount ones |
| DND_MAGIC_ITEMS | "invisibility potion" order for every "X of Y" (2,000 aliases) |
| LOL_LEAGUES (+90) | LCK Cup, LEC Versus, IEM Katowice, Forge of Champions, Red Bull events |
| BO2_GUNS, WONDER_WEAPONS | the four staffs, Mauser, MG08, Remington New Model Army |
| VALORANT_* | "Jett Updraft" style names + ~45 player names |
| SC2_MAPS / HUMANKIND_CULTURES | "X LE" / junk pages ("Culture", "Legacy Trait") that paid 85 removed |

About 900 short forms went in as `listAliases`/`aliases`, typed by hand (not sourced). On Christmas Day's match these were misses: "Coffee", "Cake", "Pie" (PlateUp), "Lewis", "Danny Ric",
"Seb" (F1), "Pally", "Barb" (D&D), "Rideau Locks".

False accepts, now traps: Polymorph (hs-secret), Dragon (familiar), Premier League, Antivirus, WannaCry, Password manager (cyberattack-type).

## Facts, tiers, wording
- All 54 fun facts opened at their source: 52 hold; 2 reworded (Halo Chess: not every white piece is Noble Team; Conkdor: there is a second way to unlock it since 1.3.0).
  Esports notes with results or placings were checked too; other notes were only read.
- No hint or note of these prompts names the Play of the Game. Three **rules** did and were cut: owl-team, ow-ultimate, destiny-dungeon.
- About 190 well-known answers that paid Team Wipe moved down (Vettel, Ricciardo, Piastri, Machine learning, Ray Gun, Telegram, Shazam, Bahrain GP, Vikings...). My judgement, not data.
- Seven notes said the wrong play name for their tier (Red Bull Ring, Zandvoort, Cassidy, Wrecking Ball, Spirit Guardians, Carlton, Asmongold).

## Left / doubts
- valorant-ult: "Jett ult", "Sage ult" stay misses (hint: "the ult's name, not the agent"), but the duelist, Overwatch, Apex and Deadlock prompts accept "<hero> ult". Pick one rule.
- dc-character accepts Homelander (85): the DC wiki lists him.
- dnd-language misses Kraul, Kruthik, Tlincalli, Ice Toad, Olman, dnd-adventure misses Krenko's Way: real, but I found no open source.
- sc2-map stops at 2023 (hint says so): Post-Youth, El Dorado, Amphion are misses.
- deadlock.wiki answers 403, so it was not used. Friend-group prompts on Dec 25-Jan 7 were not looked at.
- commonWordFailures 3 (video-game: order, human, cities), as before.
