# Rename audit and plan: Mattillion → Lijillion

The product already says **Lijillion** everywhere a player looks. The GitHub repo, the live URL (`/mattillion/`), the local folders and
the saved-data keys still say `mattillion`. This page lists every reference, what kind it is, and a migration James can run
later. **Nothing outside this repo has been renamed. Don't do it before the 25th: it buys nothing and puts Matt's link at risk.**

## 1. Inventory (every tracked file, checked with `git grep -i mattillion`, 2026-12-22)

| Where | What | Kind | Action |
|---|---|---|---|
| `src/lib/daily.ts` `STORE = "mattillion:dives"` | every saved match, streak, career profile | saved-data key | **keep** |
| `src/lib/daily.ts` `PACK_STORE = "mattillion:off-packs"` | category-pack toggles | saved-data key | **keep** |
| `src/lib/sound.ts` `STORE = "mattillion:sound"` | sound on/off | saved-data key | **keep** |
| `public/sw.js` `CACHE = "mattillion-v3"` | offline cache name | saved-data key | **keep** (a new name re-downloads ~7.5 MB of lists for nothing) |
| `src/data/prompts.ts`, ottawa-landmark, "Mer Bleue" note: "Very Mattillion." | a joke in a note | player-visible | **James decides** (it's his joke; "Very Matt." also works) |
| `package.json`, `package-lock.json` `name` | npm package name, never published | internal | left alone as asked; safe to change with the repo rename |
| `README.md`, `CLAUDE.md`: `https://jtrpan.ca/mattillion/`, `github.com/jtrpan/mattillion.git` | live link, remote | deployment / URL | change only in step 4 below |
| `.github/workflows/pages.yml` | no name in it; Pages takes the path from the repo name | deployment / URL | nothing to change |
| `scripts/lib.mjs` `.cache/mattillion-data/` | data-pipeline cache folder | internal | keep (renaming only empties a cache) |
| `AGENTS.md`, `CLAUDE.md` `../Mattillion-<agent>`, `Mattillion-lore`, `Mattillion-tools` | local folders | internal | change in step 5 |
| `docs/KRILLION_RESEARCH.md`, `docs/PLAN.md`, `CLAUDE.md` log | history | internal | keep: it was called that then |
| `editor.html` title, `vite.config.ts` plugin name, `AGENTS.md` intro, `README.md` "How rarity works" | dev-only wording | safe cosmetic | **done on this branch** |

Already Lijillion: page title, meta description, web-app manifest (`name`, `short_name`), iOS home-screen title, logo, ticker, share text,
the "That should count" share text. All asset paths are relative (`base: "./"`, `start_url: "./"`, `scope: "./"`), so the same
build runs under any path without a change.

## 2. What a repo rename does to the link

- `jtrpan.ca` is the custom domain of the `jtrpan.github.io` repo, and each project site is served at `jtrpan.ca/<repo name>/`. Renaming the repo
  moves the game to `jtrpan.ca/lijillion/`, and **`jtrpan.ca/mattillion/` becomes a 404**: GitHub redirects repo pages and git remotes
  after a rename, but not Pages sites.
- Saved games belong to the *origin* (`https://jtrpan.ca`), not the path, so `/lijillion/` opened **in the same browser** sees the same saves.
- **Installed on a home screen it's riskier.** The installed app is tied to `/mattillion/` (its scope), and on iOS it keeps its own storage,
  separate from Safari's. A redirect to `/lijillion/` leaves that scope, so iOS may show it in an in-app browser that does not
  see the installed app's saves. (Known iOS design, not testable from here: try it on a real iPhone first.)
- So the safe plan is to **keep serving the real game at the old path**, not to redirect it.

## 3. Before starting (any day after launch week)
1. Commit or stash in every worktree (`git worktree list` shows them all); push every branch.
2. Tag the state to roll back to: `git tag pre-rename && git push origin pre-rename`.
3. On an iPhone with the game installed, note the streak and the career profile numbers.

## 4. GitHub and the URL
1. GitHub → repo Settings → rename `mattillion` to `lijillion`. The Pages workflow redeploys on the next push (or run it by hand from Actions).
   Check `https://jtrpan.ca/lijillion/`.
2. Straight after, bring the old link back as a **mirror** (the same game, not a redirect). In the `jtrpan.github.io` repo, add a folder
   `mattillion/` holding the output of `npm run build` (the contents of `dist/`). With no project site of that name any more, the user
   site serves it at `jtrpan.ca/mattillion/`. The gap is a few minutes; pick a time nobody is playing.
   - The mirror must be updated with every release: copy `dist/` again, or let a workflow in `jtrpan.github.io` build
     `jtrpan/lijillion` and commit the result.
   - Don't create a new repo called `mattillion` unless every clone has the new remote: it would cut off GitHub's redirect for the old one.
3. Later, if the old path should become a redirect after all: only for browser tabs. In `mattillion/index.html`, first line of the head:
   ```html
   <script>
     var app = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
     if (!app) location.replace("../lijillion/" + location.search + location.hash);
   </script>
   ```
   Installed apps carry on in place with their own saves. Keep `sw.js` at the old path for as long as anyone has it installed.
4. Update `README.md`'s live link, and `CLAUDE.md`.

## 5. Local folders and worktrees (macOS)
Names below come from CLAUDE.md; **`git worktree list` is the truth** (the `content/*` worktrees aren't listed anywhere in the repo).
```bash
cd ~/Documents/Personal/Projects/Mattillion            # wherever the main checkout is
git remote set-url origin https://github.com/jtrpan/lijillion.git   # worktrees share it; run once
git worktree list                                       # write this down

# Linked worktrees first, with git's own command (keeps the links right):
for w in codex gemini cursor copilot antigravity; do
  [ -d "../Mattillion-$w" ] && git worktree move "../Mattillion-$w" "../Lijillion-$w"
done                                                    # same for each Mattillion-* folder that `git worktree list` shows

# Then the main folder. Git can't move the main worktree itself, so move it and repair the links:
cd .. && mv Mattillion Lijillion && cd Lijillion
git worktree repair ../Lijillion-*                      # rewrites the .git pointers in every linked worktree
git worktree list && git -C ../Lijillion-codex status   # must print no errors
git worktree prune --dry-run                            # must list nothing you still want
```
Also tied to the old folder path:
- Claude Code keeps its memory per folder path (`~/.claude/projects/<path with dashes>/`): copy the old folder's `memory/` to the new name, or the
  next session starts without it.
- macOS "Full Disk Access" and the iCloud note in CLAUDE.md; any hard-coded path in `Mattillion-tools/ship.sh` and shell aliases.
- The untracked private notes (`FRIEND_FINDS.md`, `FRIEND_PROMPTS.md`, `PROMPT_BANK.md`) move with the folder; don't re-clone instead of moving.
- `package.json` / `package-lock.json` name: `npm pkg set name=lijillion && npm install --package-lock-only`.

## 6. Saved data: leave the keys alone
Players never see the keys, and both paths share them. If they ever must change, read the new key first, fall back to the old one, and **never
delete the old one** (the mirror at the old path may still run an older build):
`localStorage.getItem("lijillion:dives") ?? localStorage.getItem("mattillion:dives")`, with a test for: only old, only new, both.

## 7. Check afterwards
Old link in a browser tab · old installed app online and in flight mode · new link · streak and career numbers unchanged on each · share text · a match
with a big list (`video-game`) · `git push` from the main folder and one worktree.

## 8. Rollback
- **URL or repo:** rename the repo back to `mattillion` (delete the `mattillion/` folder from `jtrpan.github.io` first, since a project site
  and a folder can't share the path), re-run the Pages workflow. Saves are untouched: the origin never changed.
- **Folders:** `git worktree move` them back, `mv` the main folder back, `git worktree repair ../Mattillion-*`, `git remote set-url` to the old name.
- **Code:** `git revert` the rename commit; `pre-rename` marks the last good state.
