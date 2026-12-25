# Instructions for AI coding agents (Codex, Gemini, Claude, Cursor, Copilot...)

Lijillion (repo name: mattillion) is a Krillion-style daily trivia game ("name the rarest valid answer") built as a Christmas 2026 gift for
the whole friend group (James, Matt, Alex, Berke, Braedan, Josh, Paolo, Sanad, Jamie: never just Matt). Read `CLAUDE.md` for the project (commands, file layout, matching rules, gotchas). Your job right now:

**Rebuild and verify every prompt's accepted answers from real, fetched data. Follow `docs/REBUILD_ANSWERS.md`
exactly, and only the prompts in your lane** (the person who started you names it: codex, gemini or open).

Hard rules:
- **Claims live on everyone's branches.** Before starting each topic: `git fetch origin && git merge origin/main`, then
  list topics others have claimed or done: `for b in codex gemini cursor copilot; do git show origin/$b/answers:docs/REBUILD_ANSWERS.md; done | grep '^- \[x\]'`.
  Skip those. Claim a topic by ticking its first item, commit and `git push origin HEAD` right away.
  When your lane is done, continue with the next lane that still has `[ ]` items (never Friend Group / Our Campaign).
- Never build an answer list from your own memory. Fetch the complete source. If no complete source exists, log it in
  `docs/REBUILD_LOG.md` instead of guessing.
- Work only in this checkout and on its branch. Commit often; `git push origin HEAD` pushes your branch. Never push to
  or merge into `main` (Claude reviews and merges).
- Don't touch `Friend Group` or `Our Campaign` prompts, and never read anything outside this repo except public web
  sources: not `~/Documents/Personal/Journal`, not `trissin_bot/exports`, not `Mattillion-lore`, not other repos.
- Don't print or commit secrets (tokens, keys, .env).
- Don't edit `src/lib/*` or the test thresholds to make a test pass. If matching itself is wrong, log it.
- `npm test` must pass before every commit. Generated lists (`src/data/lists/*.json`) are only written by
  `node scripts/build-data.mjs --write NAME`, never by hand.
- No category with fewer than 4 prompts (James, 2026-12-25): use a category that already exists, like `Games` or `General Knowledge`.
- No Islam prompts: James deleted them (2026-12-25). Don't add them back.
- No in-game cosmetics prompts (skins etc). 
