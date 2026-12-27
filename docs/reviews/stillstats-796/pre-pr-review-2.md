# Pre-PR review: stillstats#796 Remove the unneeded lines in the thumbnail preview package (re-check of review 1)

**Branch:** `stillstats-796-thumbnail-lines` vs `origin/main` (merge-base `be51c9ed` `Merge pull request #786 from nick-vogel/stillstats-785-shard-flag-values`)
**Reviewed at:** HEAD `752bc325` (`stillstats#796 record what the review 1 fix changed`), clean working tree (0 uncommitted changes, 0 untracked files at review start), 20 files total vs merge-base (+446 / −1,535)
**Delta under review:** Re-check of [pre-pr-review-1.md](pre-pr-review-1.md) (added at `f05ca96e` `stillstats#796 pre-PR review 1`). Running `git log --reverse --format='%H %s' f05ca96e..HEAD --grep "pre-PR review 1 finding"` returns one commit, matching the closure table in `pre-pr-review-1.md`:

- `8f0c27c5` (`stillstats#796 pre-PR review 1 finding 1: no test had the old zone's depth return to zero`): `packages/thumbnail-preview/test/drop-highlight.test.ts` (+2 / −0)

**Reviewed against:** `docs/reviews/stillstats-796/pre-pr-review-1.md` (Finding 1, remediation brief, approach decisions, and closure table), `packages/thumbnail-preview/src/drop-highlight.ts`, `packages/thumbnail-preview/test/drop-highlight.test.ts`, and `docs/reviews/stillstats-796/repro/drop-highlight-neighbour-depth.mjs`
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon, high) + verify pass

## What was verified and how

| Check                                                              | Method                                                                                                                                          | Result                                                                                                                                                            |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preserved repro on HEAD                                            | `node docs/reviews/stillstats-796/repro/drop-highlight-neighbour-depth.mjs`                                                                     | passed (`PASS: test/drop-highlight.test.ts caught the non-active-zone leave mutant`)                                                                              |
| Regression test on HEAD                                            | `pnpm exec vitest run packages/thumbnail-preview/test/drop-highlight.test.ts`                                                                   | passed (1 file, 7 tests)                                                                                                                                          |
| Parent vs HEAD comparison (`8f0c27c5^` vs `HEAD`)                  | Copied `git show 8f0c27c5^:...` and `HEAD` versions of `drop-highlight.ts` and `drop-highlight.test.ts` into `mktemp -d`; ran clean and mutated | passed: clean `drop-highlight.ts` passed 7/7 on both sides; mutated `leave(zone)` (`if (over !== zone) return over`) survived on `8f0c27c5^` and failed on `HEAD` |
| Package unit tests                                                 | `pnpm vitest run packages/thumbnail-preview`                                                                                                    | passed (12 files, 150 tests)                                                                                                                                      |
| Biome check on changed package                                     | `pnpm exec biome check packages/thumbnail-preview`                                                                                              | passed (35 files, 0 diagnostics)                                                                                                                                  |
| Test-limits check                                                  | `node lint/test-limits.mjs`                                                                                                                     | passed                                                                                                                                                            |
| Repo lint check                                                    | `pnpm lint` (`biome check . && node lint/test-limits.mjs`)                                                                                      | failed (1 error): `docs/reviews/stillstats-796/pre-pr-review-1.md:123-125` Biome table formatting error introduced by `752bc325` (`752bc325^` passed in `mktemp`) |
| Workspace typecheck                                                | `pnpm typecheck` (`pnpm -r typecheck`)                                                                                                          | passed (19/19 workspace projects)                                                                                                                                 |
| Public repository private-terms check                              | `pnpm check:private --range origin/main..HEAD`                                                                                                  | passed                                                                                                                                                            |
| Full monorepo `pnpm test` (API/worker Postgres integration suites) | Not run: Postgres integration infrastructure is not started during branch review, and `8f0c27c5` only added 2 lines to `drop-highlight.test.ts` | not run                                                                                                                                                           |

**Overall:** Finding 1 (MEDIUM) from `pre-pr-review-1.md` is closed and proved by execution, and fix commit `8f0c27c5` introduced no regressions: the preserved repro catches the non-active-zone `leave` mutant on HEAD (where parent `8f0c27c5^` let it survive), all 150 tests in `packages/thumbnail-preview` pass, Biome is clean across `packages/thumbnail-preview`, and `pnpm typecheck` and `pnpm check:private` pass. Outside the fix commit surface, the closure-table commit `752bc325` left an unformatted Markdown table in `docs/reviews/stillstats-796/pre-pr-review-1.md`, causing `pnpm lint` to exit 1. Format `pre-pr-review-1.md` with Biome before opening or merging the PR so CI is green.

## Prior-review closure

1 of 1 prior findings from `docs/reviews/stillstats-796/pre-pr-review-1.md` is fully closed; 0 partially fixed; 0 untouched.

| Prior finding                                                                                             | Status                                                                                                                                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (MEDIUM). Neighbouring-zone drop-highlight test no longer verifies the old zone's depth returns to zero | **Closed** by `8f0c27c5`: `packages/thumbnail-preview/test/drop-highlight.test.ts:53-54` re-enters and leaves `'A'` after crossing `'A'` -> `'B'` -> `leave('A')` -> `leave('B')`, proving `'A'`'s depth returned to zero through the public API. `src/drop-highlight.ts` is untouched. |

## Approach decisions

- Zone depth is asserted through the public `enter` and `leave` methods, never through a test-only reader, as the other cases in `packages/thumbnail-preview/test/drop-highlight.test.ts` do (carried forward from `pre-pr-review-1.md`).

## Confirmed Issues

### 1. Remediation table in `pre-pr-review-1.md` fails Biome format check (`pnpm lint`) — LOW [outside re-check]

- **Location:** `docs/reviews/stillstats-796/pre-pr-review-1.md:123-125`
- **Attribution:** introduced by `752bc325` (`stillstats#796 record what the review 1 fix changed`), outside the `8f0c27c5` fix commit in scope. `git show 752bc325^:docs/reviews/stillstats-796/pre-pr-review-1.md` passes `pnpm exec biome check` with 0 diagnostics in a scratch copy, whereas `HEAD` fails with 1 format error.
- **Real-world trigger:** Running `pnpm lint` locally or in CI (`.github/workflows/ci.yml:85`) exits 1 because `biome check .` formats Markdown files across the repository, including `docs/reviews/`. Rated `LOW [outside re-check]` per `~/.claude/docs/review/recheck.md` because it lives in the remediation-record commit outside `--grep "pre-PR review 1 finding"` and does not affect production or test runtime behaviour.

**Evidence**

```markdown
<!-- docs/reviews/stillstats-796/pre-pr-review-1.md:121-125 -->
## Remediation, 2026-12-27

| Finding | Commit | Proof | Comments added | Verify verdict |
| --- | --- | --- | --- | --- |
| 1 (MEDIUM) | `8f0c27c5` stillstats#796 pre-PR review 1 finding 1: no test had the old zone's depth return to zero | red then green: `node docs/reviews/stillstats-796/repro/drop-highlight-neighbour-depth.mjs` (exit 1, then 0). `pnpm vitest run packages/thumbnail-preview` passed (12 files, 150 tests), as did `pnpm test` in two shards, `pnpm typecheck` and `pnpm lint` | 0 | proved by execution |
```

**Failure mode**

Running `pnpm lint` on `HEAD` (`752bc325`) exits 1 with `docs/reviews/stillstats-796/pre-pr-review-1.md format` because Biome requires column-aligned Markdown table padding in lines 123–125.

**Recommended fix**

Run `pnpm exec biome check --write docs/reviews/stillstats-796/pre-pr-review-1.md` to align the Markdown table columns at lines 123–125.

**Remediation brief**

- **Design intent:** `package.json` runs `biome check . && node lint/test-limits.mjs` as `pnpm lint`, which `.github/workflows/ci.yml:85` enforces on every PR. Every committed Markdown file outside `biome.json`'s exclude list must match Biome's Markdown formatter so the branch stays green on CI.
- **Full surface:** `docs/reviews/stillstats-796/pre-pr-review-1.md:123-125` (verified by running `pnpm lint`, which reported 1 error across 2,038 checked files).
- **Must preserve:** Every cell value and heading in `docs/reviews/stillstats-796/pre-pr-review-1.md`, and clean `pnpm exec biome check` across the repo.
- **Do not touch:** `packages/thumbnail-preview/test/drop-highlight.test.ts` and `packages/thumbnail-preview/src/drop-highlight.ts` (already clean under Biome and all 150 tests pass).
- **Proof:** `pnpm lint` (exits 1 on `752bc325` on `docs/reviews/stillstats-796/pre-pr-review-1.md`; must exit 0 after formatting).

## Needs Further Investigation

None.

## Reviewed and Dismissed

- held: Finding 1 (`8f0c27c5`; `packages/thumbnail-preview/test/drop-highlight.test.ts:53-54`) — preserved repro passes on HEAD and fails on parent `8f0c27c5^`, all 7 tests in `drop-highlight.test.ts` and all 150 tests in `packages/thumbnail-preview` pass, `packages/thumbnail-preview/src/drop-highlight.ts` is untouched, and Biome (`packages/thumbnail-preview`), `node lint/test-limits.mjs`, `pnpm typecheck`, and `pnpm check:private` are all green.

## Minor / nits

None.

## Test quality

Tests modified by the fix commit: 2 behavioral assertions added to `moves the highlight to a neighbouring zone without the old zone putting it out` in `packages/thumbnail-preview/test/drop-highlight.test.ts:53-54` · red under mutation on HEAD / green on parent (assert nothing new): 0 (the non-active-zone `leave` mutant survived on parent `8f0c27c5^` and fails on HEAD) · removal tests: 0 · tautology shapes found: 0.

## Before opening the PR

- **CI readiness:** `packages/thumbnail-preview` tests (12 files, 150 tests), Biome on `packages/thumbnail-preview`, `node lint/test-limits.mjs`, `pnpm typecheck` (19/19), and `pnpm check:private --range origin/main..HEAD` all pass. `pnpm lint` currently exits 1 solely on `docs/reviews/stillstats-796/pre-pr-review-1.md:123-125` (Finding 1 above); run `pnpm exec biome check --write docs/reviews/stillstats-796/pre-pr-review-1.md` before pushing so CI passes.
- **Commit hygiene:** Clean working tree before writing `docs/reviews/stillstats-796/pre-pr-review-2.md`; commit this review doc (and the formatted `pre-pr-review-1.md`) before opening the PR.
- **Likely reviewer asks:** `stillstats#796` requires the PR description to state the net lines removed (`−1,280` across `packages/thumbnail-preview`) and name every December 2026 audit finding in `packages/thumbnail-preview` that was left in place, with the reason.

## Verdict

**Ready with follow-ups** — **0 CRITICAL, 0 HIGH, 0 MEDIUM, 1 LOW `[outside re-check]`**. Finding 1 (MEDIUM) from `pre-pr-review-1.md` is closed and proved by execution, and fix commit `8f0c27c5` introduced no regressions. Before opening or merging the PR, run `pnpm exec biome check --write docs/reviews/stillstats-796/pre-pr-review-1.md` so CI's `pnpm lint` check passes.
