# Lane: metal & rock, country, K-pop, music (20 prompts)

Lists: `scripts/sources/music.mjs`. Songs rank by Deezer plays (`rank`), halls of fame by Deezer fans; the top answers are hand-tiered.
Versions (live, remix, demo, Japanese ver.) fold into one song. Covers count when the act released them.

| prompt | list (count) | sources |
|---|---|---|
| metallica-song | METALLICA_SONGS (212) | Deezer API (69 Metallica albums, EPs and singles)  + Classic Rock History's A to Z list (172 titles) + metallica.fandom.com (Songs) |
| linkin-park-song | LINKIN_PARK_SONGS (216) | Deezer API (69 Linkin Park albums, EPs and singles)  + Classic Rock History's A to Z list (174 titles) + linkinpark.fandom.com (Linkin Park songs, Linkin Park Underground Songs, Linkin Park singles, Hybrid Theory Songs, From Zero songs) |
| acdc-song | ACDC_SONGS (195) | Deezer API (27 AC/DC albums, EPs and singles)  + Classic Rock History's A to Z list (192 titles) + acdc.fandom.com (Songs) |
| queen-song | QUEEN_SONGS (248) | Deezer API (96 Queen albums, EPs and singles)  + Classic Rock History's A to Z list (197 titles) + queen.fandom.com (Queen songs) |
| nickelback-song | NICKELBACK_SONGS (143) | Deezer API (35 Nickelback albums, EPs and singles)  + Classic Rock History's A to Z list (131 titles) + nickelback.fandom.com (Songs) |
| guitar-hero-song | GUITAR_HERO_SONGS (1569 + 171 exact) | guitarhero.fandom.com: the setlist page of every Guitar Hero and Band Hero game + Downloadable Content |
| rock-hall-of-fame | ROCK_HALL (425) | rockhall.com: every class page and inductee page, 1986 to 2026 |
| johnny-cash-song | JOHNNY_CASH_SONGS (1227 + 32 exact) | Deezer API (167 Johnny Cash albums, EPs and singles)  + Classic Rock History's A to Z list (2390 titles) |
| morgan-wallen-song | MORGAN_WALLEN_SONGS (155) | Deezer API (47 Morgan Wallen albums, EPs and singles)  + Classic Rock History's A to Z list (149 titles) |
| luke-combs-song | LUKE_COMBS_SONGS (130) | Deezer API (43 Luke Combs albums, EPs and singles)  + Classic Rock History's A to Z list (105 titles) |
| shania-twain-song | SHANIA_TWAIN_SONGS (158) | Deezer API (60 Shania Twain albums, EPs and singles)  + Classic Rock History's A to Z list (126 titles) + shania-twain.fandom.com (Songs) |
| country-hall-of-fame | COUNTRY_HALL (161) | countrymusichalloffame.org, every member |
| blackpink-song | BLACKPINK_SONGS (148) | Deezer API (78 BLACKPINK and its members albums, EPs and singles)  + blackpink.fandom.com (Songs) |
| blackpink-solo-song | BLACKPINK_SOLO_SONGS (102) | Deezer API (57 JENNIE, LISA, ROSÉ and JISOO albums, EPs and singles)  + blackpink.fandom.com (Solo songs, Jennie songs, Lisa songs, Rosé songs, Jisoo songs, Songs featuring BLACK PINK members, Songs featuring Jennie, Songs featuring Lisa, Songs featuring Rosé, Songs featuring Jisoo) |
| ive-song | IVE_SONGS (80) | Deezer API (43 IVE albums, EPs and singles)  + ive.fandom.com (Songs) |
| idle-song | I_DLE_SONGS (205) | Deezer API (91 i-dle and its members albums, EPs and singles)  + g-idle.fandom.com (Songs) |
| newjeans-song | NEWJEANS_SONGS (34) | Deezer API (13 NewJeans albums, EPs and singles)  + newjeans.fandom.com (Songs) |
| le-sserafim-song | LE_SSERAFIM_SONGS (59) | Deezer API (61 LE SSERAFIM albums, EPs and singles)  + lesserafim.fandom.com (Songs) |
| musical-instrument | MUSICAL_INSTRUMENTS (1063) | musicbrainz.org/instruments |
| music-genre | MUSIC_GENRES (2478) | MusicBrainz genre list (2233) + the genre pages of music-genre, rock and metal.fandom.com (208) + Apple Music's genre tree |

Coverage check: ~2,300 answers typed from memory through `judge()`; real misses were fixed at the source.
Deezer and the second source agree almost everywhere: the second one added 0 to 30 songs per act.

## Dropped
- **Name a metal / rock band, name a country singer**: MusicBrainz serves 500 results per search (31,000 metal-tagged bands), Wikidata
  answered 403 and Wikipedia 429 all day, and the fan wikis hold about 850 bands. No complete source, so two closed lists replaced
  them: the Rock & Roll Hall of Fame and the Country Music Hall of Fame.
- **MusicBrainz recordings as a second song source**: mostly 503. Fan wikis and Classic Rock History's A to Z lists do the job.
- **Every Noise at Once** (6,000 genres): its robots.txt disallows us.
- The handed-over music.mjs draft: only its fan-wiki hosts and Deezer ids were reused (its Wikipedia and Wikidata parts can't run here).
- System of a Down, ITZY, Red Velvet songs: easy to add with `songs()`, left out to avoid too many "name a song" prompts.

## Doubts
- **newjeans-song** has only about 35 answers, and a few come from the fan wiki alone (demos, OSTs).
- **idle-song / blackpink-song** count members' solo songs. Deezer's Minnie page may mix in another singer.
- **Members of a band** are misses on rock-hall-of-fame (the hint says so): "Iggy Pop" is not "The Stooges".
- Hand answers without their own source: Pirate Metal, Mumble Rap (genres); Sleigh Bells, Tenor Drum, Hand Drum, Beatbox, Cigar Box
  Guitar, Orchestra (instruments); Red (Morgan Wallen with HARDY).
- **James test**: the bank was at 246 of 250 allowed list hits before this lane. It adds 7 hits and raises the cap by 6.
