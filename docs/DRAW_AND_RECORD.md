# What to draw and record

Your own work only: nothing taken out of a game (the site is public).

## Record (drop into `src/sfx/`, any order; the README there has every name)
Voice Memos files work as they are. Silence is skipped and volume evened out. Extra takes: `say-wipe-2.m4a`, `say-wipe-3.m4a`.

| # | File | What to record | Length |
| --- | --- | --- | --- |
| 1 | `say-gong` | "Play of the game!", big announcer voice | under 1.5 s |
| 2 | `say-wipe` | "Team wipe!", shouted | under 1.2 s |
| 3 | `say-ding` | "Headshot!", short and dry | under 0.8 s |
| 4 | `say-capture` | "Point captured!", calm announcer | under 1.2 s |
| 5 | `say-queue` | "Let's climb!" | under 1 s |
| 6 | `say-buzzer` | "Too slow!" | under 1 s |
| 7 | `say-victory`, `say-defeat` | "Victory!" and "Defeat.", the biggest announcer voice you have | under 1.5 s |
| 8 | `say-fire` | "You're on fire!" | under 1.2 s |
| 9 | `say-overtime` | "Overtime!" | under 0.8 s |
| 10 | `ding` | a spoon on a glass or a small pot | 0.3-0.6 s |
| 11 | `gong` | a big pot lid, left to ring | 1-3 s |
| 12 | `nope` | a dull knock or "bonk"; it plays a lot, so keep it soft | 0.2-0.4 s |
| 13 | `wipe` | four fast hits, the last one the biggest | 0.5-1.5 s |

Leave `key`, `ui` and `tick` alone: they play constantly.

## Draw (drop into `src/sprites/`; the README there has the file names)

64 x 64 px pixel art, transparent, facing right. They show up with no code change.

| # | What | File |
| --- | --- | --- |
| 1 | One hero on the rope: hands on the middle line, feet to the right | `climb-NAME.png` |
| 2 | The same hero cheering, slipping, and a portrait | `cheer-`, `slip-`, `face-NAME.png` |
| 3 | Two or three heroes who can fly | `fly-NAME.png` |
| 4 | A second climbing and flying frame | `climb-NAME-2.png`, `fly-NAME-2.png` |
| 5 | A hero for everybody in the group | as in 1 |

No need to draw backgrounds, answer icons or the logo.
