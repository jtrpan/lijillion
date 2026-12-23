# Lane: ui (browser QA of the production build, 2026-12-23)

`npx vite build && NODE_PATH="$(npm root -g)" node scripts/qa.mjs` (Playwright's Chromium, ~80 s, 95 checks; `--shots <dir>`, `--only <name>`,
`--heavy`). Sizes: 375x667, 393x852, 852x393, 1280x800. `scripts/qa-save.json` is a save written by the live version's own code (origin/main).

| Area | Result | Fixed |
|---|---|---|
| Start, daily match, recap, share, archive, Practice, Free-for-All, career, packs | ok | A pack with no prompts had a switch; "Start the match" showed nothing while loading; searching the 225k-game list in the recap re-normalised every name per letter |
| Dec 23 / 25 / midnight / 26 | ok | **Left open overnight, the start screen kept offering yesterday's finished match** until a restart |
| Keyboard only | ok | Escape does nothing: there are no dialogs |
| On-screen keyboard | ok (simulated) | The compact round now also turns on when the keyboard covers the page (iOS) and up to 520 px |
| Timer, background, reload, resume | ok | A reload while the prompt was still *loading* cost the round |
| Reduced motion | ok | Points and score still counted up |
| Contrast (AA) | ok | Placeholder (2.5:1), recap labels (2.9 to 4.3), off packs |
| Touch targets | ok | Logo, sound, packs, all on/off, "How to play". Tier chips in the recap look 36 px high, the tap area is 44 |
| Sound | off by default, no outside requests while off | **Muting didn't stop a song that was playing** |
| Install | manifest, icons, apple-touch-icon ok | |
| Offline and updates | ok, incl. update from the live build | See below |
| Answers in plain text in dist | none in the sample (1 in 5 hand answers, 1 in 60 against the lists) | |
| Old and broken saves | ok | `null` or `"x"` as a save crashed the app; so did a half-played match whose last prompt was cut |
| Storage blocked or full | ok, plays, doesn't remember | |

**Heavy lists** (video-game 225k names, tv-show 101k). They were parsed and indexed while a round's clock ran: at 4x CPU slowdown the longest
task was 15 s and 3 s in the clock showed 10. Now a round's index is built before its clock starts, behind "Loading into Lijiang…": longest task
in a round 0.3 s. The wait itself is still long (13.6 s and 7.5 s in that test, on a busy machine): that is `index()` in match.ts, not touched
here. In the first 120 daily matches only tv-show comes up, once (2027-03-20); Practice can deal either any time. Building the index before the
common-word list had loaded could also drop short forms for the session; that can't happen now.

**First load.** Unveiling the prompt bank is about 9x faster (84 → 9 ms in Node). The service worker used to download all lists (~7.5 MB) before
it counted as installed; now the page alone installs in seconds, and the lists follow 10 s after opening, two at a time, going on next visit.
At 150 KB/s and 4x CPU: start screen 4.2-4.6 s → 3.7-3.8 s, tapping Queue Up at once 1.4-1.9 s → 1.2 s (1-2 runs each). At 500 KB/s: no
clear difference.

**sw.js.** The new page is stored only once all its scripts are, so going offline halfway through an update opens the old build whole. A dead
connection falls back to the cached copy after 4 s (it hung before). Same cache name, so installed players keep what they have. Lists already on
a phone are refreshed when a match uses them, not on every deploy: offline, a list can be a version old.

## Not checked
- **Real iOS Safari or any real phone.** Only Chromium. In particular: iOS may not open the keyboard by itself on each round (it wants a tap), and
  the iOS keyboard test only fakes the visible height. In Safari on an iPhone SE (~290 px left above the keyboard) the answer box probably doesn't fit
  together with the timer; from the home screen there is more room.
- Real audio and Apple's API (faked), a real share sheet, Twitch live check, screen readers, Firefox.
- A tab left open for days offers the new match but runs the old build until it is reopened, so its seven can differ from everyone else's after a deploy.
