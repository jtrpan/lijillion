# Failure catalogue: the old engine (commit 71edc15)

Generated from `node scripts/eval.mjs --root <71edc15 checkout> --out old.json` on 2026-12-12, with today's golden sets
(the 203 prompts that existed then). Every case listed here passes on the new engine.

## Golden cases the old engine got wrong

| prompt | real answers marked wrong | wrong answers that scored |
|---|---|---|
| ai-term | CNN, SVM, tokenization, epoch, learning rate, latent space | TSMC → TSMC (schooler), Machine → Turing machine (schooler) |
| wall-decor | Whiteboard, Corkboard, Plaque, Certificate, Antlers, Dreamcatcher, Crucifix, Photograph | - |
| twitch-streamer | xQcOW, Jerma, Tyler Steinkamp, Fanum | Kick → Nmplol (rare), James → James Alone (deep-cut) |
| sc2-unit | Ling, Hydra, Muta, DT | Medic → Medivac (schooler), Reaver → Reaper (schooler) |
| nhl-team | Preds, LA Kings, Columbus, Mighty Ducks, VGK | New York → New York Rangers (rare) |
| famous-hack | Change Healthcare, Home Depot breach, DNC hack, MyDoom, CryptoLocker | - |
| destiny-subclass | Solar, Strand Titan, stasis, Void Warlock | Voidstalker → Voidwalker (plankton) |
| c9-player | Zachary Scuderi, Robert Huang, Philippe Laflamme, CoreJJ, WildTurtle | - |
| egg-cook | Steamed, Tea egg, Air fried, Poaching | - |
| lol-summoner-spell | Enhanced Recall, chilling smite, unleashed teleport, Primal Smite | - |
| aespa-song | Good Stuff, Tornado, Ketchup and Lemonade | - |
| lol-champion | Jarvan 4 | Jarvan III → Jarvan IV (schooler), Jett → Sett (schooler) |
| overwatch-hero | Lena Oxton, Angela Ziegler, Hana Song | - |
| los-ratones-member | Simon Hofverberg, Andrei Pascu, Jakob Mebdi | - |
| tft-bf-sword-item | Guardian Angel, Zeke's Herald, Sword of the Divine | - |
| japanese-idol | Ryo, Juri | - |
| lol-item-s | Frost Queen's Claim, Zeke's Herald | - |
| plateup-dish | Pies, Fish | - |
| programming-language | - | TempleOS → TempleOS (rare), Visual → Visual LISP (deep-cut) |
| spice-herb | Cayenne | Old Spice → Allspice (rare) |
| katseye-meovv-member | Lara Rajagopalan, Ella Gross | - |
| hsbg-minion-type | Aberration, Aberrations | - |
| reach-vehicle | - | Gungoose → Mongoose (schooler), Shade → Spade (one-in-a-krillion) |
| reach-enemy | Elite Zealot, Brute Chieftain | - |
| babymonster-member | Shin Haram | - |
| red-bull-driver | - | Jos Verstappen → Max Verstappen (plankton) |
| sens-player | Hamburglar | - |
| tft-set | - | Set 1.5 → K.O. Coliseum (schooler) |
| wheel-of-fun | Ice cold bucket of water | - |
| alex-catchphrase | - | We will be waiting → We will be watching (schooler) |
| discord-emote | - | Champ → joshChamp (rare) |
| lol-epic-monster | - | Ice Drake → Infernal Drake (schooler) |
| ow-control-map | Talantis | - |
| apex-map | The Core | - |
| apex-gun | - | Shotgun → Mastiff Shotgun (schooler) |
| siege-map | Stadium Bravo | - |
| bo-zombies-map | Green Run | - |
| wonder-weapon | - | Staff → Staff of Ice (schooler) |
| reach-weapon | - | Spike Grenade → Plasma Grenade (schooler) |

## James-list inputs that scored by accident: 620

Ludwig's "James method": common names and words typed into every prompt. Worst prompts:

famous-swimmer (106), twitch-streamer (56), jays-player (42), sens-player (37), canadian-city (14), smash-fighter (14), ottawa-neighbourhood (11), lol-champion (10), smash-item (10), dnd-spell (9), dnd-monster (9), yg-artist (9), katseye-meovv-member (8), nhl-mascot (8), canada-pm (7)

First 60:

- babymonster-song: monster → Monsters (deep-cut)
- aespa-song: dream → Lucid Dream (deep-cut)
- aespa-song: shark → Spark (rare)
- japanese-idol: Sara → Sana (schooler)
- lol-champion: Wayne → Vayne (schooler)
- lol-champion: Ralph → Malphite (schooler)
- lol-champion: Karen → Garen (plankton)
- lol-champion: Carolyn → Caitlyn (schooler)
- lol-champion: Joyce → Jayce (schooler)
- lol-champion: Evelyn → Evelynn (schooler)
- lol-champion: Vern → Ivern (deep-cut)
- lol-champion: garden → Garen (plankton)
- lol-champion: river → Riven (schooler)
- lol-champion: master → Master Yi (plankton)
- deadlock-hero: Steven → Seven (plankton)
- deadlock-hero: Kevin → Kelvin (schooler)
- deadlock-hero: garden → Warden (schooler)
- deadlock-hero: rocket → Pocket (schooler)
- famous-hack: Sharon → Shamoon (rare)
- famous-hack: Madison → Ashley Madison (schooler)
- famous-hack: winter → 2020 Twitter hack (rare)
- programming-language: Mark → MARK-IV (deep-cut)
- programming-language: Julie → Julia (rare)
- programming-language: Alice → Alice ML (deep-cut)
- programming-language: little → Little b (deep-cut)
- ai-term: Lori → LoRA (deep-cut)
- ai-term: world → world model (schooler)
- ai-term: forest → random forest (schooler)
- egg-cook: Shirley → Shirred (deep-cut)
- egg-cook: friend → Fried (plankton)
- spice-herb: Alexander → Alexanders (deep-cut)
- spice-herb: Adam → Tena adam (deep-cut)
- spice-herb: Myrtle → Lemon myrtle (rare)
- spice-herb: plant → Curry plant (rare)
- wall-decor: planet → Hanging plant (rare)
- red-bull-driver: Alexander → Alex Albon (rare)
- sens-player: Michael → Michael Amadio (rare)
- sens-player: William → William Eklund (deep-cut)
- sens-player: David → David Hale (deep-cut)
- sens-player: Thomas → Thomas Chabot (schooler)
- sens-player: Christopher → Christopher DiDomenico (deep-cut)
- sens-player: Daniel → Daniel Taylor (deep-cut)
- sens-player: Matthew → Matthew Peca (deep-cut)
- sens-player: Anthony → Anthony Duclair (rare)
- sens-player: Mark → Mark Lamb (rare)
- sens-player: Andrew → Andrew McBain (rare)
- sens-player: Joshua → Joshua Brown (deep-cut)
- sens-player: Brian → Brian Lee (rare)
- sens-player: Jason → Jason York (schooler)
- sens-player: Nicholas → Nicholas Shore (deep-cut)
- sens-player: Jonathan → Jonathan Cheechoo (deep-cut)
- sens-player: Stephen → Stephen Leach (deep-cut)
- sens-player: Justin → Justin Falk (deep-cut)
- sens-player: Scott → Scott Gomez (deep-cut)
- sens-player: Samuel → Samuel Blais (deep-cut)
- sens-player: Alexander → Alexander Nikulin (deep-cut)
- sens-player: Patrick → Patrick Eaves (rare)
- sens-player: Dennis → Dennis Vial (rare)
- sens-player: Tyler → Tyler Ennis (rare)
- sens-player: Nathan → Nathan Lawson (deep-cut)

## Common English words that scored by accident: 2,219

The 2,000 most common English words typed into every prompt. Worst prompts:

ai-term (54), dnd-spell (54), hockey-slang (53), hockey-penalty (49), twitch-streamer (47), hockey-gear (46), alex-tavern-menu (43), lol-champion (41), mk-item (39), programming-language (37), famous-swimmer (36), smash-item (36), spice-herb (31), jays-player (30), ottawa-neighbourhood (29)

First 60:

- babymonster-song: that → Like That (rare)
- babymonster-song: will → Wild (deep-cut)
- babymonster-song: like → I Like It (deep-cut)
- babymonster-song: however → Forever (schooler)
- babymonster-song: maybe → Love, Maybe (deep-cut)
- babymonster-song: soon → Moon (deep-cut)
- babymonster-song: former → Forever (schooler)
- babymonster-song: drop → Drip (plankton)
- babymonster-song: trip → Drip (plankton)
- babymonster-song: serve → Deserve (rare)
- babymonster-song: wind → Wild (deep-cut)
- babymonster-song: click → Clik Clak (schooler)
- babymonster-song: host → Ghost (rare)
- aespa-song: over → Over you (deep-cut)
- aespa-song: long → Long Chat (deep-cut)
- aespa-song: better → Better Things (rare)
- aespa-song: things → Better Things (rare)
- aespa-song: however → Forever (rare)
- aespa-song: trying → Die Trying (deep-cut)
- aespa-song: black → Black Mamba (too-clever)
- aespa-song: level → Next Level (plankton)
- aespa-song: girl → Girls (schooler)
- aespa-song: plan → My Plan (deep-cut)
- aespa-song: former → Forever (rare)
- aespa-song: energy → Aenergy (deep-cut)
- aespa-song: beautiful → Beautiful Christmas (deep-cut)
- aespa-song: park → Spark (rare)
- aespa-song: kill → Kill It (deep-cut)
- aespa-song: dark → Dark Arts (deep-cut)
- aespa-song: christmas → Beautiful Christmas (deep-cut)
- aespa-song: dream → Lucid Dream (deep-cut)
- aespa-song: rich → Rich Man (schooler)
- aespa-song: count → Count On Me (deep-cut)
- aespa-song: arts → Dark Arts (deep-cut)
- aespa-song: homes → Hot Mess (rare)
- japanese-idol: mind → Mina (schooler)
- japanese-idol: mom → Momo (schooler)
- japanese-idol: mine → Mina (schooler)
- japanese-idol: san → Sana (schooler)
- lol-yordle: longer → Heimerdinger (schooler)
- lol-yordle: led → Kled (one-in-a-krillion)
- lol-item-s: dead → Dead Man's Plate (rare)
- lol-item-s: workers → Berserker's Greaves (schooler)
- lol-item-s: approach → Winter's Approach (rare)
- lol-item-s: basis → Bami's Cinder (deep-cut)
- lol-champion: one → Yone (schooler)
- lol-champion: more → Morgana (schooler)
- lol-champion: she → Ashe (plankton)
- lol-champion: well → Rell (deep-cut)
- lol-champion: name → Nami (schooler)
- lol-champion: real → Rell (deep-cut)
- lol-champion: set → Sett (schooler)
- lol-champion: done → Yone (schooler)
- lol-champion: bad → Bard (too-clever)
- lol-champion: hard → Bard (too-clever)
- lol-champion: tell → Rell (deep-cut)
- lol-champion: given → Riven (schooler)
- lol-champion: air → Azir (deep-cut)
- lol-champion: wait → Caitlyn (schooler)
- lol-champion: son → Sona (schooler)
