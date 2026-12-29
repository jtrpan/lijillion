# What to draw and record

Your own work only: nothing taken out of a game (the site is public).

## Record (drop into `src/sfx/`, any order; the README there has every name)
Voice Memos files work as they are. Silence is skipped and volume evened out. Extra takes: `say-wipe-2.m4a`, `say-wipe-3.m4a`.

Since Dec 29 the game uses only the names in `src/sfx/README.md`: one sound per moment, two at most after an answer. Of the voice lines, only these two play:

| # | File | What to record | Length |
| --- | --- | --- | --- |
| 1 | `say-gong` | "Play of the game!", big announcer voice | under 1.5 s |
| 2 | `say-capture` | "Point captured!", calm announcer | under 1.2 s |
| 3 | `ding` | a spoon on a glass or a small pot | 0.3-0.6 s |
| 4 | `gong` | a big pot lid, left to ring | 1-3 s |
| 5 | `nope` | a dull knock or "bonk"; it plays a lot, so keep it soft | 0.2-0.4 s |
| 6 | `wipe` | four fast hits, the last one the biggest | 0.5-1.5 s |
| 7 | `rappel` | boots on a wall, a step or two; it plays after most answers, so keep it quiet | about 1 s |

Leave `key`, `ui` and `tick` alone: they play constantly.

## Draw (drop into `src/sprites/`; the README there has the file names)

64 x 64 px pixel art, transparent, facing right. They show up with no code change.

| # | What | File |
| --- | --- | --- |
| 1 | The Siege attacker on the rope: hands on the middle line, feet to the right | `climb-attacker.png` |
| 2 | The attacker cheering, and slipping | `cheer-attacker.png`, `slip-attacker.png` |
| 3 | Two or three heroes who can fly | `fly-NAME.png` |
| 4 | A second climbing and flying frame | `climb-attacker-2.png`, `fly-NAME-2.png` |

No need to draw backgrounds, answer icons or the logo.
