# Commits what a job wrote in ci-temp/data to this branch.
set -e
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git add ci-temp/data
git diff --cached --quiet && exit 0
git commit -qm "Temporary: $1"
for i in 1 2 3 4 5 6; do git pull -q --rebase origin claude/matt-music-prompts-u5j44o && git push -q origin HEAD:claude/matt-music-prompts-u5j44o && exit 0; sleep $((i * 7)); done
exit 1
