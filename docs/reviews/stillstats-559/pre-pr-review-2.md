# Pre-PR review: stillstats#559 Draw the home feed at 376 x 211 and the Shorts tab at 208 x 311 (re-check)

**Branch:** `stillstats-559-thumbnail-tile-sizes-lane` vs `origin/main` (merge-base `9df971d9`, "Merge pull request #610 from nick-vogel/stillstats-608-short-screen-sheet")
**Reviewed at:** HEAD `c2f05343` ("stillstats#559 pre-PR review 1 remediation closure") + 0 files with uncommitted changes, 10 files total vs merge-base, +394 / −51
**Re-checked doc:** `docs/reviews/stillstats-559/pre-pr-review-1.md` (added at `a118a71d`, "stillstats#559 pre-PR review 1")
**Fix commits in scope:** 1 commit — `47847193` ("stillstats#559 pre-PR review 1 finding 1: Rejoin the split landscape size table"), 1 file changed (`docs/research/youtube-measured-sizes.md`), +5 / −5; matches `docs/reviews/stillstats-559/pre-pr-review-1.md`'s remediation closure table.
**Reviewed against:** `docs/reviews/stillstats-559/pre-pr-review-1.md` (Finding 1, remediation brief, and `Approach decisions`)
**Date:** 2026-12-21
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass (re-check)

## Prior-review closure

- **Fully fixed (1 of 1 in remediation scope):** Finding 1 (`Landscape measurement table is split in half by the 2026-12-17 supersession paragraph, leaving two rows as raw inline pipe text` — MEDIUM), fixed by `47847193`.
- **Partially fixed:** 0.
- **Untouched / deferred:** 1 LOW — Finding 2 (`Comment hygiene` — LOW, aggregated), intentionally deferred in `pre-pr-review-1.md`'s remediation closure table under its MEDIUM-and-above scope.

## What was verified and how

| Check                                                              | Method                                                                                                                                                                                                                                                                                          | Result                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fix commit surface check                                           | `DOC_AT=$(git log --diff-filter=A --format=%H -1 -- docs/reviews/stillstats-559/pre-pr-review-1.md)` (`a118a71d`) and `git log --reverse --format='%H %s' "$DOC_AT"..HEAD --grep "pre-PR review 1 finding"` plus `git diff --stat a118a71d..HEAD`                                               | Held: exactly 1 fix commit (`47847193`, `docs/research/youtube-measured-sizes.md` +5/−5), matching `pre-pr-review-1.md`'s closure table; the only other commit (`c2f05343`) appends the closure table to `pre-pr-review-1.md` (+20/−0)                                                                                                                  |
| Finding 1 preserved proof (parent vs HEAD)                         | Extracted `47847193^:docs/research/youtube-measured-sizes.md` via `git show` into a `mktemp -d` folder and ran the `pre-pr-review-1.md` Node Landscape-section check on both parent and HEAD                                                                                                    | Held: parent (`47847193^`) showed 3 table rows and 2 orphaned pipe rows (`Search results` and `Watch page, suggested`); HEAD shows 5 contiguous table rows (header, separator, all 3 data rows), 0 orphaned pipe rows, and exits 0                                                                                                                      |
| Regression check: parent (`47847193^`) & base (`9df971d9`) vs HEAD | Executed Node comparison over `docs/research/youtube-measured-sizes.md` comparing trimmed table cells against both `9df971d9` and `47847193^`, non-table lines in `## Landscape`, all bytes before `## Landscape` and from `## Shorts` onward, and uniform column counts across every GFM table | Held: Landscape cells match `9df971d9` and `47847193^` identically; non-table lines in `## Landscape`, everything before `## Landscape` (including the 2026-12-17 amendment block at lines 24–49), and everything from `## Shorts` onward (including lines 84–91) are byte-for-byte identical to `47847193^`; all GFM tables have uniform column counts |
| Code/test callers of `youtube-measured-sizes.md`                   | `git grep -n 'youtube-measured-sizes.md'`                                                                                                                                                                                                                                                       | Held: doc cross-references and a comment in `packages/thumbnail-preview/src/thumbnail-sizes.ts:18` only; no parser or test reads the markdown                                                                                                                                                                                                           |
| Public-repository privacy check                                    | `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                                                  | Held: exit 0                                                                                                                                                                                                                                                                                                                                            |
| Repo lint                                                          | `pnpm lint` (`biome check . && node lint/test-limits.mjs`)                                                                                                                                                                                                                                      | Held: exit 0 (0 errors; only pre-existing warnings elsewhere in the repo)                                                                                                                                                                                                                                                                               |
| Affected package & site tests                                      | `pnpm exec vitest run packages/thumbnail-preview/ apps/site/`                                                                                                                                                                                                                                   | Held: 20 files, 332 passed                                                                                                                                                                                                                                                                                                                              |

**Overall:** Commit `47847193` cleanly closes Finding 1 from `docs/reviews/stillstats-559/pre-pr-review-1.md` by moving the `Search results` and `Watch page, suggested` rows back into the `Landscape (16:9)` table in `docs/research/youtube-measured-sizes.md:68-72` and leaving the `**Superseded in part, 2026-12-17:**` callout immediately below it (lines 74–77), matching the Shorts section and the recorded approach decision. The preserved Node proof fails on `47847193^` and passes at HEAD, every cell matches both base `9df971d9` and parent `47847193^`, the rest of the file is byte-for-byte unchanged, and `pnpm check:private --range origin/main..HEAD`, `pnpm lint`, and all 332 affected tests are green. No regressions or unclosed findings remain; the branch is ready to open a PR.

## Approach decisions

- Supersession callouts in `docs/research/youtube-measured-sizes.md`: each historical table stays whole and its `**Superseded in part, <date>:**` paragraph follows the table after a blank line, mirroring the Shorts section's table-then-callout layout (carried forward from `pre-pr-review-1.md`; `47847193` conforms).

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **Finding 1 preserved proof (`docs/research/youtube-measured-sizes.md:68-77`)** — held: failed on parent `47847193^` (2 orphaned pipe rows after the blank line) and exited 0 at HEAD with all 3 data rows (`Grid card`, `Search results`, `Watch page, suggested`) contiguous inside the `Landscape (16:9)` table and the `**Superseded in part, 2026-12-17:**` paragraph directly below after a blank line.
- **Content preservation and surrounding sections (`docs/research/youtube-measured-sizes.md`)** — held: every trimmed cell in the Landscape table matches both base `9df971d9` and parent `47847193^` verbatim (including strikethroughs and bolding), the supersession paragraph wording is unchanged, and every byte outside the Landscape table/paragraph reorder (including the 2026-12-17 amendment block at lines 24–49 and the Shorts section at lines 82–96) is byte-for-byte identical to `47847193^`.
- **Callers, lint, privacy check, and affected test suites** — held: no code or test parses `docs/research/youtube-measured-sizes.md`, `pnpm check:private --range origin/main..HEAD` and `pnpm lint` exited 0, and `pnpm exec vitest run packages/thumbnail-preview/ apps/site/` passed 332 of 332 tests across 20 files.

## Minor / nits

None.

## Test quality

Fix commit `47847193` adds no tests (prose-only markdown fix verified by the preserved Node check from `pre-pr-review-1.md`); audit not run.

## Before opening the PR

- **CI readiness:** `pnpm check:private --range origin/main..HEAD`, `pnpm lint`, and `pnpm exec vitest run packages/thumbnail-preview/ apps/site/` (20 files, 332 tests) are green.
- **Commit hygiene:** working tree is clean aside from this untracked re-check doc (`docs/reviews/stillstats-559/pre-pr-review-2.md`); commit it with subject `stillstats#559 pre-PR review 2` if desired.
- **Likely reviewer asks:** `pre-pr-review-1.md` Finding 2 (LOW, Comment hygiene — 4 stale `*-tracing.test.ts` comments) remains intentionally deferred and can ship as a follow-up; `pnpm test:browser` remains the standard pre-merge local visual check noted in `pre-pr-review-1.md`.

## Verdict

**Ready to open PR** (with optional follow-up for deferred LOW Finding 2 from `pre-pr-review-1.md`). Finding 1 (MEDIUM) from `docs/reviews/stillstats-559/pre-pr-review-1.md` is closed with zero regressions (0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW confirmed in re-check).
