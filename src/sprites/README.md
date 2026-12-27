# Your drawings

Drop a picture in here and it's in the game. No code to change.

**Every picture:** PNG, 64 x 64 px pixel art, transparent background, **facing right**. The game scales it up crisp and flips it when it has to face left.

| File | What it is |
| --- | --- |
| `fly-NAME.png` | A flyer: crosses the sky behind the tower now and then, and in a squad on a Team Wipe |
| `climb-NAME.png` | On the rope. **This one makes the hero pickable** in Hero select |
| `cheer-NAME.png` | On the rope, after a Headshot or better |
| `slip-NAME.png` | Losing their grip, after a whiff |
| `face-NAME.png` | The portrait in Hero select |

- **NAME** is what the game shows: `climb-soldier-76.png` is "Soldier 76". Use the same NAME for all of a hero's pictures.
- **More frames:** `-2`, `-3`, `-4` at the end, up to four in all: `fly-pharah.png`, `fly-pharah-2.png`. They loop, about six a second.
- **Missing a pose?** The game uses the `climb-` picture instead, so one drawing is enough to start.
- **The rope** is drawn by the game, straight down the middle (between columns 32 and 33) and behind the hero. Put the hands there. The glass is on the right, so the feet go that way.
- Keep the hero in the same spot in every frame, or they will jump about.

`plain/` holds the stand-ins. The plain flyers disappear as soon as there is one `fly-` picture of yours. The plain climbers stay pickable after your heroes; delete the `plain` folder when you don't want them any more.

Your own drawings only: nothing copied out of a game (the site is public).
