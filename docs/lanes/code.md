# Code review before launch (23 Dec 2026)

Reviewed `origin/main..HEAD` for the app, service worker, matcher and editor.

## Fixed
| Bug | Where | What happened |
|---|---|---|
| A second copy of the game started mid-match | `vite.config.ts` (`veilAnswers`) | Every answer list imported the main bundle by its hashed name. After a deploy, a list from the other build started that build's whole app on top: back to the start screen, round lost. Lists now stand alone in `assets/answers/`; the build fails if one imports anything. |
| Friends got different matches | `daily.ts` | The deal repeated prompts within 60 days and `freshDive()` swapped them per player. The deal now does the 60-day rest itself, pins included. |
| `freshDive()` changed the shared deal | `daily.ts` | It wrote its swaps into `diveFor()`'s cache. |
| Changed lists stayed old offline | `sw.js`, `vite.config.ts` | Same file name, so never fetched again. `asset-manifest.json` now has a version per list. |
| Opening another file of the site replaced the offline page | `sw.js` | Any navigation was saved as the game page. |
| Free-for-All "Play again" showed the next Plays of the Game | `FreeForAll.tsx` | The new deck was set while the final screen was still up. A failed load now also says so there. |
| Sound could stay silent on iPhone | `sound.ts` | The audio context was never resumed. A tap now wakes it. |
| "Super Constructor" missed | `match.ts` | `"constructor" in {}` is true. |
| Index kept without the common words | `match.ts` | If that file came late, short forms stayed lost. It is rebuilt now. |
| Switched-off Sports / Music packs came back on | `daily.ts` | They were renamed; the old names are mapped. |
| Header under the notch in landscape | `App.tsx` | Safe-area padding. |

## Daily match over a year (from 25 Dec 2026)
| | before | after |
|---|---|---|
| Repeats within 60 days in the deal | 1,265 | 0 |
| Days a player who skips days gets a different match | 345 | 0 |
| Rounds a match, tier 1 / 2 / 3 / misc (as played) | 1.20 / 1.79 / 2.26 / 1.75 | 1.20 / 1.75 / 2.12 / 1.93 |
| F1 rounds per two weeks | 0 to 10 | 2 or 3 |
| Rounds that change when one prompt is added (of 2,555) | 1,351 | 167 |

Tier 1 can't go above about 1.2 rounds a match without repeats: it has 73 prompts. More of them is the only way up.

## Not tested
No real iPhone. See: keyboard after "Next round" (focus moves inside a view transition, so iOS may want a tap), song previews
(started without a tap, so iOS may block them, and it ignores `volume`), the notch, a home-screen install.
