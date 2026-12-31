# Your drawings

Drop a picture in here and it's in the game. No code to change.

**Every picture:** PNG, square, 64 x 64 or 128 x 128 px pixel art, transparent background, **facing right**. All the frames of one picture are the same size. The game scales it up crisp and flips it when it has to face left.

| File | What it is |
| --- | --- |
| `climb-attacker.png` | The Siege attacker on the rope. Until it's here, the rope hangs empty |
| `cheer-attacker.png` | The attacker after a Headshot or better |
| `slip-attacker.png` | The attacker losing their grip, after a whiff |
| `fly-NAME.png` | A flyer: crosses the sky behind the tower now and then (shown at 128 px), and in a squad on a Team Wipe (128 and 64 px). NAME is anything you like, `fly-juno.png` is the first |

- **More frames:** `-2`, `-3`, `-4` at the end, up to four in all: `climb-attacker.png`, `climb-attacker-2.png`. They loop, about six a second.
- **No cheer or slip yet?** The game uses the `climb-` picture instead, so one drawing is enough to start.
- **The rope** is drawn by the game, straight down the middle (between columns 32 and 33) and behind the attacker. Put the hands there. The glass is on the right, so the feet go that way.
- Keep the attacker in the same spot in every frame, or they will jump about.

`plain/` holds stand-in flyers. They go away as soon as there is one `fly-` picture of yours.

Your own drawings only: nothing copied out of a game (the site is public).
