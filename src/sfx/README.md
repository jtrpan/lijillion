# Your own sound effects

Drop a recording in here (`.m4a`, `.mp3` or `.wav`), named after the sound it replaces. No code to change: without a file, the game makes the sound itself.
Silence at the start and end is skipped and the volume is evened out. More takes: `hit-2.m4a`, `hit-3.m4a`; one is picked at random.

| File | When it plays | Best length |
| --- | --- | --- |
| `ui` | any button | under 0.1 s |
| `key` | each letter typed | under 0.05 s |
| `queue` | going into a match | 0.5-1 s |
| `start` | a round starts | 0.5-1 s |
| `nope` | a wrong guess | 0.2-0.4 s |
| `hit` | Body Shot, Boop, Final Blow | 0.1-0.3 s |
| `ding` | Headshot | 0.3-0.6 s |
| `wipe` | Team Wipe | 0.5-1.5 s |
| `gong` | Play of the Game | 1-3 s |
| `capture` | reaching a new part of the tower (starts about 1.4 s after the answer) | 0.5-1.5 s |
| `tick` | each of the last 5 seconds | under 0.4 s |
| `buzzer` | time's up | 0.5-1 s |
| `rappel` | a hit: the zip up the rope (starts 0.3 s after the answer) | about 1 s |
| `souls` | a soul landing in the score: a soft chime, played 2 to 14 times in a quick run, each a little higher | under 0.3 s |
| `smash` | the boards over the result break (on top of the hit's own sound) | 0.3-0.8 s |
| `slip` | a whiff: the climber slips on the rope | 0.4-0.7 s |
| `overtime` | five seconds left | 0.3-0.6 s |
| `fire` | two Headshots or better in a row (keep the first half second quiet) | 1-1.5 s |
| `victory` / `defeat` | the end of a match (151 points or more wins) | 1-2 s |
| `whiff` | a round that ends on a wrong answer | 0.3 s |
| `boom` | Nerf This!: the mech blows up | 1-2 s |

A voice line on top of the sound: put `say-` in front (`say-ding.m4a` = "Headshot!", `say-wipe.m4a` = "Team wipe!", `say-gong.m4a` = "Play of the game!").
Your own recordings only: nothing taken out of a game.
