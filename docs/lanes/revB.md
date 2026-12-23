# Lane `revB` (2026-12-23): 189 older League, LoL Esports, TFT, Hearthstone, Battlegrounds, Black Ops, Destiny, StarCraft and Reach prompts

"Older" = not covered by review.md / review2.md (38 ids in these categories were skipped as done; 6 launch-week ones got a second pass in batch 5).

## Held-out accuracy
Cases were written from prompt, hint and rules only, saved and hashed before judging. A miss I did not fix = my case was wrong (looked up, by eye, or by the game's rules).

| Batch | accept cases | missed | real false rejects | reject cases | real false accepts |
|---|---:|---:|---:|---:|---:|
| 1-4: all 189 prompts, blind (`9d474d4f` `2fec81e2` `da79872e` `9a9a71e7`) | 5415 | 425 | **192 (3.7%)** | 1071 | 3 (Caps on two T1 prompts is one bug; Brann on two) |
| 5: 29 launch-week prompts, mostly short forms, written after the fixes (`2fc3938b`) | 559 | 36 | **29 (5.3%)** | 160 | 0 |

The real rate is an upper estimate: many "real" ones are nicknames I chose to accept. 817 more champion/minion cases were marked "?" (doubtful) before judging and are not counted.
All fixed cases are golden now (393 accept, 5 reject), so re-running these batches proves nothing. Short forms remain the weak spot.

## League looks and kits (18 judgement prompts)
Looked at all 173 default splash arts and grepped every ability text in Data Dragon 16.24. Added what a player could defend:
- hidden face: Olaf, Tryndamere, Jarvan IV, Sejuani, Rammus, Ziggs · beard: Akshan, Rengar · sword: Shaco, Rengar · staff: Nasus · axe: Hecarim · tail: Quinn (Valor) · horns: Irelia
- white hair: Rell, Zilean, Gangplank · red: Heimerdinger, Neeko, Ornn, Lillia · blue: Evelynn, Akali, Zoe · animal: Bel'Veth, Vex, Soraka · not human: Lissandra, Camille
- from the ability text: stun Briar, Taliyah, Tristana, Vi · knock-up Darius · pull Aurelion Sol, Gnar, Tahm Kench · summon Hecarim, Rell
- Nothing was removed. Left out on purpose: Teemo (blowgun) on lol-gun, Zoe/Lillia sleep on lol-stun, Kayn's face, Leona's face.
- Champion nicknames added for every League prompt (LB, Morde, Renek, Cho, Sera, Malz, Rhaast...). About 150 famous champions that paid 85 (Blitzcrank for pull, Teemo for invisible...) moved to
  Final Blow / Headshot: my judgement, not data. lol-champion untouched.
- Lucian, Senna, Fizz, Tahm Kench and Aurelion Sol stay misses on region prompts (Riot's map says no region), but now the note says why.

## Holes fixed at the source
| List | Was wrong |
|---|---|
| HSBG battlecry, taunt, divine shield, windfury, rally, spellcraft, choose one | cards with the word but no mechanic tag in the file: Bloodsail Cannoneer, Holy Mecherel, Yo-Ho-Ogre, Shoal Commander, Seabreaker Goliath, +6 |
| HSBG_SELL | "sells for 3 Gold" minions (Freedealing Gambler, +3) |
| HSBG_HEROES | removed heroes Nefarian, Bartendotron, Giantfin, Tirion; surnames (Gallywix, Deryl, Toki) |
| HS_LEGENDARIES / classic | surnames were missing (Finley, Antonidas...): +345 short forms |

By hand in prompts.ts, each checked on its wiki or Leaguepedia, except M80 (known org, no page opened): the 5 Strike Force missions (bo2-mission), Infinite Warfare's candy perks (zombies-perk), Outbreak and its regions (bo-zombies-map),
Storm PSR, strike bosses as names for their strike, Gatekeepers, The Derelict, Impaler den, Scarab, Ulnar, Hoit and Rekkles (T1 support), M80, OverActive Media, Riot's tabletop games.
False accepts, now traps: Monk (hearthstone-class), Caps (T1: one Red Bull show match), Brann (deathrattle, taunt).

## Facts
36 fun facts and sourced notes re-opened, out of about 190 (items in Data Dragon, Destinypedia, Call of Duty Wiki, Halopedia, StarCraft Wiki, press for the Worlds video): all hold. The rest were not re-opened; CLAUDE.md says
every public fact was checked on 2026-12-18. The Guardian "1.21 GW" and Infested turkey pages were not found under the names I tried.

## Doubts
- hsbg short forms depend on /usr/share/dict/words (macOS). I built with Debian's `wamerican`; a rebuild on a Mac may drop or add a few one-word short forms.
- worlds-pentakill and faker-worlds-champ were not re-checked beyond their Leaguepedia list: 31 names I guessed are misses there (Uzi, Ruler, Faker's Vladimir...).
- worlds-winner accepts "Gen.G" as Samsung Galaxy (hand alias, kept).
- Typos in names of four letters or fewer ("Jihn", "Brom") miss by design of the matcher.
- Dull or thin: bo2-lmg, bo2-sniper, bo2-shotgun (6-7 answers), destiny-exotic-sidearm (9), hsbg-stealth (13 minions nobody remembers), lol-vastaya (11).
- commonWordFailures 3 (video-game), as before.
