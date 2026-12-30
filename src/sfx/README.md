# Lijillion's sounds

One moment, one sound. After an answer you hear two at most, one after the other, and the points chiming into the score.

Drop a recording in this folder (`src/sfx/`), named exactly as below, as `.m4a` (`.mp3` and `.wav` work too). No code to change: without a file, the game makes the sound itself.
Silence at the start and end is skipped (not for `start.m4a`, which plays whole) and the volume is evened out. When a new moment starts (the match, the next question, the result), whatever is still sounding fades out. For a second take, add a number: `hit-2.m4a`. The game picks one at random.

## Music

| File | When it plays | Length |
| --- | --- | --- |
| `menu.m4a` | the main menu, looping, until a match starts | 1-2 min, ending where it begins |

James's song was taken out on purpose for now (Dec 29: it "sounds tacky"), and the game's own ambient tune plays on the menus instead. The song is in commit c97cbaa: `git checkout c97cbaa -- src/sfx/menu.m4a` brings it back, with no other change.

## A match

| File | When it plays | Length |
| --- | --- | --- |
| `arriving.m4a` | Queue Up: plays first, then `queue.m4a` right after it | any |
| `queue.m4a` | the match starts: the rope attaches (after `arriving.m4a`, if it's there) | 0.5-1 s |
| `start.m4a` | each question after the first: plays whole, from its first moment to its last, and only its own next play cuts it off; the question's music waits for it | any |
| `tick.m4a` | each of the last 5 seconds (in Nerf This!, every second of your turn) | under 0.4 s |
| `buzzer.m4a` | time's up | 0.5-1 s |
| `victory.m4a` | the match ends on 151 points or more | 1-2 s |
| `defeat.m4a` | the match ends below 151 | 1-2 s |

## An answer

| File | When it plays | Length |
| --- | --- | --- |
| `nope.m4a` | a wrong guess | 0.2-0.4 s |
| `hit.m4a` | Body Shot, Boop or Final Blow | 0.1-0.3 s |
| `ding.m4a` | Headshot | 0.3-0.6 s |
| `wipe.m4a` | Team Wipe | 0.5-1.5 s |
| `gong.m4a` | Play of the Game | 1-3 s |

## What can follow it (one of these at most)

| File | When it plays | Length |
| --- | --- | --- |
| `say-capture.m4a` | when you reach a new zone | under 1.5 s |
| `say-gong.m4a` | the announcer, after the Play of the Game gong (the only one with no stand-in: without the file, nothing) | under 1.5 s |

Any other hit has nothing after its own sound but the points. The rappel walk up the wall was taken out on purpose (James, Dec 30: "remove rappel sound effect"). His recording, `src/sfx/rappel.m4a`, is in commit a6be1a8: `git checkout a6be1a8 -- src/sfx/rappel.m4a` brings the file back, but it plays again only with the code put back too.

## The points

On every answer that scores, each soul chimes as it lands in the score, a touch higher than the last. **These chimes are what James means by "the points scoring sounds"** (Dec 30: shown a clip of them, "Yes yes want!"). Keep them, with the hit marker, the ringing ding, the four-step wipe and the gong with its fanfare, unless he says otherwise. They were taken out by mistake once (Dec 30, 09:44 to the next update), for the older blip and crowd from before the new look: don't do that again.

| File | When it plays | Length |
| --- | --- | --- |
| `souls.m4a` | each soul landing in the score: one short note, played once per soul and a little higher each time (without the file, the game's own chime) | under 0.3 s |

## Small ones

| File | When it plays | Length |
| --- | --- | --- |
| `ui.m4a` | any button | under 0.1 s |
| `key.m4a` | each letter typed | under 0.05 s |
| `whiff.m4a` | Nerf This! only: your own wrong or repeated guess | 0.3 s |
| `boom.m4a` | Nerf This! only: the mech blows up | 1-2 s |

Any other name plays nowhere: `rappel`, `smash`, `slip`, `fire`, `overtime`, `capture` and every other `say-` line were taken out on purpose, because it was too much at once.

Your own recordings only: nothing taken out of a game.
