# Answer-engine rebuild: plan and progress

The mission (James, 2026-12-10): reverse-engineer how Krillion accepts answers, rebuild Mattillion's matcher and
data pipeline on that model, and rewrite the prompt bank (420+ prompts, fair and well-bounded). Checked items are done.

## Decisions (flagged in the final report)
- **Client-side validation stays.** No backend exists and the game must work offline; answer data is lazy-loaded per
  list and lightly obfuscated (rot13-style, so gzip still works) so a casual look in devtools doesn't spoil answers.
- **prompts.ts stays the single hand-edited source** (James's `npm run edit` editor writes it). Each prompt gains
  `rules` and `sources`; every generated list becomes its own JSON file (`src/data/lists/*.json`) with source, query,
  retrieval date and tier cut-offs. That covers "one source-of-truth file per prompt" without breaking the editor.
- **Friend-group prompts stay.** They're closed lists sourced from the group's own Discord export (James provided
  it), not invented facts. MATT_FACTS_NEEDED.md asks James for the rest.

## Phase 0: audit
- [ ] docs/AUDIT.md: stack, prompt storage, current validation, scoring, data shipping, the Matt theme
- [ ] Golden set v0 for all 206 prompts (3 agents) + mechanical variants + adversarial word lists
- [ ] Baseline run against commit 71edc15 (git worktree), failure catalogue recorded

## Phase 1: Krillion research (1 agent) → docs/KRILLION_RESEARCH.md
- [ ] Official pages, articles, developer statements; client bundle inspection; archive study; hand-scale probes

## Phase 2: matcher → docs/MATCHING_DESIGN.md
- [ ] Normalization (NFKD, casefold, punctuation, &/and, articles, number words, roman numerals, plurals)
- [ ] Alias layer with build-time collision checks
- [ ] Damerau-Levenshtein with length-scaled budget, per-token budgets, first-letter rule, uniqueness margin
- [ ] Tier cap on corrected answers; partial-name rule hardened (no common words)
- [ ] "Check your spelling" retry state in the UI
- [ ] James test (CI gate), latency test, lazy-loaded obfuscated lists

## Phase 3: data pipeline
- [ ] build-data split into scripts/lib.mjs + scripts/sources/*.mjs; one JSON file per list with provenance
- [ ] Familiarity: wordfreq (words), Wikidata sitelinks / Wikipedia pageviews (entities); per-list quantile tiers
- [ ] Validation: collisions, duplicates, empty tiers, too-small lists, James regressions

## Phase 4: prompts
- [ ] Kill/rewrite badly bounded prompts (golden agents flag them)
- [ ] 420+ prompts across tracks; Matt-flavoured framing; deterministic schedule
- [ ] docs/MATT_FACTS_NEEDED.md

## Phase 5: test, measure, ship
- [ ] Golden set per prompt in the test suite; before/after metrics; final report
