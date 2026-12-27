# Pre-PR review: stillstats#671 re-check of pre-pr-review-35.md (stillstats#669)

**Branch:** `stillstats-671-log-values` vs `origin/main` (merge-base `21bd815b126e6c5276568cdcf562598ade215129`, `Merge pull request #792 from nick-vogel/stillstats-671-pick-insert-owner`)
**Reviewed at:** HEAD `a2b45d25bc92d40e344e2b4c1d7b17d322c0195f` (`stillstats#671 pre-PR review 37`), clean working tree (0 uncommitted files, 0 untracked files at start), 11 files total, +646 / -6
**Delta under review:** Re-check of `docs/reviews/stillstats-671/pre-pr-review-35.md` (added at `0777bfdda6f068bafbd21fbcb8d2686f4acb0da4`), Finding 1. Fix commit: `5f49a59b165e2f56357691cd80c34271646cafd8` (`stillstats#671 pre-PR review 35 finding 1: a refused value with quotes in it left partway`), 3 files (`packages/reporter/src/scrub.ts`, `packages/reporter/src/scrub.test.ts`, `apps/api/src/refused-values.test.ts`), +35 / -6. The git log query and the closure table in `pre-pr-review-35.md` agree.
**Reviewed against:** `docs/reviews/stillstats-671/pre-pr-review-35.md` (Finding 1, Approach decisions, and Remediation closure table), `nick-vogel/stillstats#669` under `nick-vogel/stillstats#671`, `AGENTS.md`, and `.claude/rules/public-repository.md`
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon, high) + verify pass

## What was verified and how

| Check                                                                    | Method                                                                                                                                                                                                                                                                                                                                        | Result                                                                                                                                                                                                          |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope and closure-table agreement                                        | `DOC_AT=$(git log --diff-filter=A --format=%H -1 -- docs/reviews/stillstats-671/pre-pr-review-35.md)` (`0777bfdd`) and `git log --reverse --format='%H %s' "$DOC_AT"..HEAD --grep "pre-PR review 35 finding"`; inspected `git show 5f49a59b`                                                                                                  | Matched the closure table: one commit (`5f49a59b`), modifying `packages/reporter/src/scrub.ts` (+8 / -6), `packages/reporter/src/scrub.test.ts` (+24 / -0), and `apps/api/src/refused-values.test.ts` (+3 / -0) |
| Finding 1 preserved repro on `HEAD`                                      | `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/scrub-refused-value-bypass.test.ts`                                                                                                                                                                              | Passed (6/6 tests: all 3 real Postgres `time zone` cases and all 3 `scrubEvent` cases)                                                                                                                          |
| Parent vs `HEAD` suite cross-check                                       | Loaded `git show 5f49a59b^:packages/reporter/src/scrub.ts` in a temporary `mktemp -d` folder and ran `scrub.test.ts`, `logger.test.ts`, `index.test.ts`, `traces.test.ts`, `refused-values.test.ts`, and `scrub-refused-value-bypass.test.ts` against both revisions                                                                          | Parent (`5f49a59b^`): 62 passed, 17 failed (only the 6 preserved repro cases, the 3 new real Postgres `time zone` cases, and 8 new `scrub.test.ts` cases). `HEAD`: 79/79 passed                                 |
| Expanded Finding 1 closure & differential matrix (`5f49a59b^` vs `HEAD`) | Ran Node harness in `mktemp -d` over 18 Finding 1 variants (all 3 middle-quoted shapes bare and `error:`-prefixed with quotes, `for "`, `not recognized`, `: `, `is out of range for type`, and newlines, plus colon-to-end messages embedding middle-quoted phrases), 30 regression inputs, and 6 long non-matching inputs (40 KB to 140 KB) | 18/18 Finding 1 variants passed on `HEAD`; all existing Postgres refused-value and kept-name inputs matched identically; new rules ran in 0.28 ms to 4.10 ms on 140 KB inputs                                   |
| Touched and adjacent suites on `HEAD`                                    | `pnpm exec vitest run packages/reporter/ apps/api/src/refused-values.test.ts apps/api/src/auth-logger.test.ts apps/api/src/sign-in.test.ts` and `pnpm exec vitest run apps/worker/test/jobs.test.ts`                                                                                                                                          | Passed (10/10 files, 137/137 tests)                                                                                                                                                                             |
| Typecheck, lint, and private-terms check                                 | `pnpm typecheck`, `pnpm lint`, `pnpm exec biome check packages/reporter/src/scrub.ts packages/reporter/src/scrub.test.ts apps/api/src/refused-values.test.ts`, `pnpm check:private`, and `pnpm check:private --range origin/main..HEAD`                                                                                                       | Passed (0 errors; 0 diagnostics on the 3 files touched by `5f49a59b`; private-terms checks exited 0)                                                                                                            |

**Overall:** Finding 1 from `pre-pr-review-35.md` is closed and no regression was introduced. Commit `5f49a59b` replaces the combined lazy middle-quoted pattern with three start-anchored greedy patterns placed before the colon-to-end rule plus a fallback rule for embedded `time zone "` / `value "` refusals, closing all six preserved repro cases and every tested quote/keyword/newline bypass across all three middle-quoted Postgres shapes. All 62 pre-existing tests across `packages/reporter/` and `apps/api/src/refused-values.test.ts` keep passing identically on `HEAD`, and typecheck, lint, and private-terms checks are green.

## Prior-review closure

1 fully fixed, 0 partially fixed, 0 untouched. Review 35 Finding 1 (MEDIUM, capped) is closed by `5f49a59b165e2f56357691cd80c34271646cafd8`.

## Approach decisions

- Carried forward and confirmed: `packages/reporter/src/scrub.ts:82-86` runs the three start-anchored greedy middle-quoted Postgres rules (`time zone`, `invalid value ... for "..."`, and `is out of range for type ...`) before the colon-to-end rule, followed by the fallback rule `/\b((?:time zone|value) )"[\s\S]*/g` for refusals embedded inside longer text with earlier quotes.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- Fallback pattern `/\b((?:time zone|value) )"[\s\S]*/g` in `packages/reporter/src/scrub.ts:86` over-scrubbing non-refused messages - dismissed: `git grep -n -E '(value|time zone) "' apps/ packages/` finds only `packages/reporter/src/scrub.test.ts` and `apps/site/release-pages.ts:26` (a build-time static site script that does not use `@creator-analytics/reporter`). All 6 kept Postgres identifier-name messages in `scrub.test.ts:154-162` and all pre-existing reporter, API, and worker tests pass unchanged on both `5f49a59b^` and `HEAD`.
- Embedded bare out-of-range message after a quoted prefix (e.g., `Read of "b": "1e999" is out of range for type real`, which `5f49a59b^` masked and `HEAD` leaves unmasked) - dismissed: no writer in Stillstats emits a double-quoted prefix before a bare Postgres `DatabaseError` message (`packages/reporter/src/logger.ts:53` formats `${error.name}: ${error.message}` where `pg` `DatabaseError.name` is `error`, and `@sentry/node` sends `error.message` directly). Under the manufactured-input rule, a state no writer produces is dismissed rather than filed.
- ReDoS / backtracking risk on the updated `secretPatterns` rules in `packages/reporter/src/scrub.ts:82-86` - dismissed: executed timing checks on 140 KB near-matching inputs ran in 0.28 ms to 4.10 ms for the new rules (and 39.42 ms on 40 KB repeated `invalid ` for the pre-existing colon rule).

## Minor / nits

None.

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, the preserved repro, and all 10 tested reporter, API, and worker suites pass on `HEAD`.
- **Commit hygiene:** Commit `5f49a59b` is cleanly scoped to `pre-pr-review-35.md` Finding 1 with no stray changes.

## Verdict

**Ready to open a PR as-is** (with respect to this re-check). 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW. Review 35 Finding 1 is closed and no regression was introduced.
