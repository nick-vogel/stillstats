# Pre-PR review: stillstats#866 Draw engaged views as a line on Studio's Views chart (re-check of pre-pr-review-1)

**Branch:** `stillstats-866-chart-line` vs `origin/main` (merge-base `cecb5bcb841fcad832a55f670a6a872d642339e9`, Merge pull request #904 from nick-vogel/stillstats-760-signed-in-pages)
**Reviewed at:** HEAD `1c7e298cbd508a6020f2092653a0a8b2a8f7f571` (stillstats#866 pre-PR review 1 remediation), clean tree at start, 4 files changed since `0295b746` (+143 / -71; 29 files total vs `origin/main`, +2254 / -47)
**Delta under review:** Re-check of `docs/reviews/stillstats-866/pre-pr-review-1.md` (added at `0295b746136ffce76dc458fe21e02f36f116ef4f`, stillstats#866 pre-PR review 1). Fix commits in scope (matches the closure table in `pre-pr-review-1.md`):

- `49807e4596edc533563ad428792019ad9d0f3e8e` — stillstats#866 pre-PR review 1 finding 1: a time since publish matched its numbers in any order
- `4bbadca77d0e570be0d9b38414c643ce9a562055` — stillstats#866 pre-PR review 1 finding 2: a date on the chart matched with its day and month the wrong way round
- `0a8ccd708724dbe3c311aa183ce2d71034e681ba` — stillstats#866 pre-PR review 1 finding 3: the tests that take the line down passed with no line drawn
- `1e07d97b0395cbee1e445908e57fbb1413e68cad` — stillstats#866 pre-PR review 1 findings 1 and 2, rework: a label's words matched inside other words

**Reviewed against:** `docs/reviews/stillstats-866/pre-pr-review-1.md` (Findings 1, 2, and 3, its Remediation closure table, and Approach decisions)
**Date:** 2026-12-29
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

## What was verified and how

| Check                                               | Method                                                                                                                                                                                                                                                                                                                                                            | Result                                                                                                                                                                                               |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preserved repro for Findings 1 & 2                  | `pnpm exec vitest run --config docs/reviews/stillstats-866/repro/vitest.config.ts --root . docs/reviews/stillstats-866/repro/chart-scale.test.ts`                                                                                                                                                                                                                 | 8/8 passed (6/6 Finding 1 cases, 2/2 Finding 2 cases)                                                                                                                                                |
| Preserved repro for Findings 4 & 5 (deferred LOW)   | `pnpm exec vitest run --config docs/reviews/stillstats-866/repro/vitest.config.ts --root .`                                                                                                                                                                                                                                                                       | 2/2 red in `chart-line-races.test.ts`, matching the closure table (Findings 4–7 deferred by design)                                                                                                  |
| Regression tests added by the fixes                 | `pnpm vitest run apps/extension/src/surfaces/chart-scale.test.ts apps/extension/src/surfaces/chart-line.test.ts`                                                                                                                                                                                                                                                  | 2 files, 72/72 passed (`chart-scale.test.ts` 55/55, `chart-line.test.ts` 17/17)                                                                                                                      |
| Timezone invariance                                 | `TZ=UTC` and `TZ=Asia/Tokyo` with `pnpm vitest run apps/extension/src/surfaces/chart-scale.test.ts apps/extension/src/surfaces/chart-line.test.ts`                                                                                                                                                                                                                | 72/72 passed in both timezones                                                                                                                                                                       |
| Differential regression check (`49807e45^` vs HEAD) | Temp Node harnesses (`mktemp -d`, `git show 49807e45^:apps/extension/src/surfaces/chart-scale.ts`) across 50 locales x 7 styles (350 date + 350 timestamp cases), 32 locales x 12 months x 5 date styles (1,920 cases), 32 locales x 7 hours x 5 timestamp styles (1,120 cases), 9 Studio/non-ASCII/zero-padded cases, and 6 empty/invalid/calendar language tags | 0 regressions across all 3,755 cases; worst-case 1,440-minute scan ~35 ms (`en`) / ~28 ms (`ar`)                                                                                                     |
| Full extension Vitest suite                         | `pnpm vitest run apps/extension`                                                                                                                                                                                                                                                                                                                                  | 40/40 files, 1,275/1,275 passed                                                                                                                                                                      |
| Typecheck, lint, build, and privacy check           | `pnpm --filter @creator-analytics/extension typecheck`, `pnpm lint`, `pnpm --filter @creator-analytics/extension build`, `pnpm check:private --range cecb5bcb841fcad832a55f670a6a872d642339e9..HEAD`                                                                                                                                                              | All passed (0 type errors, 0 lint errors across 2,383 files, Chrome and Firefox MV3 builds succeeded, 0 private terms)                                                                               |
| Full `$BASE` Vitest run and live Chrome check       | Not run                                                                                                                                                                                                                                                                                                                                                           | `git worktree add` stays out of non-Claude runs (base comparison ran via `git show 49807e45^:...` in `mktemp -d`); live Chrome check remains required before flipping `release_studio_chart_line` on |

**Overall:** All three gating findings from `pre-pr-review-1.md` (Finding 1 HIGH, Finding 2 MEDIUM, Finding 3 MEDIUM) are closed, and differential testing against `49807e45^` found zero regressions across 50 locales, all 12 months, and 24-hour/12-hour boundaries. Findings 4 through 7 (all LOW) remain deferred as recorded in `pre-pr-review-1.md`. The branch is **ready to open a PR** with those LOW items tracked as follow-ups.

## Prior-review closure

- **Closed (3 of 3 worked; all 3 PR-gating findings):**
  - **Finding 1 (HIGH) — Closed** (`49807e45`, reworked in `1e07d97b`). `spanSincePublish` now matches labels whole via `writersOf(language, { zone, time: true })` and `isWritten`, comparing ordered normalized word and number runs (`wordsAndNumbersIn`) against 5 Gregorian `Intl.DateTimeFormat` forms. Both the 6 preserved repro cases and the 8 new/rework tests in `apps/extension/src/surfaces/chart-scale.test.ts` pass, closing number permutations, missing month checks, and substring dayPeriod collisions (Arabic `ص`/`م`).
  - **Finding 2 (MEDIUM) — Closed** (`4bbadca7`, reworked in `1e07d97b`). `lastDayOn` now uses the same whole-label `writersOf(language, { zone: 'UTC', time: false })` + `isWritten` matcher, removing `sameNumbers`, `monthNames`, and `namesDay`. `apps/extension/src/surfaces/chart-scale.test.ts:88-97` replaces the bogus `2026/27/11` test with `['2026/12/21', '2026/27/12']` and `['2026/05/01', '2026/11/01']` in `'ja'`, plus Albanian substring-month (`gusht`/`sht`) and Spanish month-before-day rejections (`L76-86`). Both preserved repro cases pass.
  - **Finding 3 (MEDIUM) — Closed** (`0a8ccd70`). `apps/extension/src/surfaces/chart-line.test.ts:244-327` extracts `showWithLine()` (`await showPage('video-analytics-hub-7-days')` followed by `expect(lines()).toHaveLength(1)`) and uses it across all 7 tests under `describe('once the line is up', ...)`, including all 4 previously unguarded takedown tests.
- **Deferred by design (4 LOW, not worked):**
  - **Findings 4, 5, 6, and 7 (all LOW)** from `pre-pr-review-1.md` were explicitly left unworked per the Remediation table and remain open as follow-ups.

## Approach decisions

- **Chart labels (carried forward from `pre-pr-review-1.md` remediation):** A label is never parsed. The browser writes each expected date or timestamp in the page's language across 5 Gregorian `Intl.DateTimeFormat` forms (`month: numeric | short | long` and `dateStyle: medium | long`, with `hour/minute` or `timeStyle: short` when `time: true`), and the label must equal one of its forms after normalizing digits, case, spacing, punctuation, and leading zeros (`wordsAndNumbersIn`), mirroring `numberOn`.

## Confirmed Issues

None.

## Needs Further Investigation

Carried forward unchanged from `pre-pr-review-1.md` (not part of the fix commits; live Studio Chrome hand check required before flipping `release_studio_chart_line` on):

- **A.** Aplos truncated x-axis `<title>` concatenation and `>2` x-axis ticks on the new hub Views chart (`apps/extension/src/selectors/analytics.ts:99`, `apps/extension/src/surfaces/chart-scale.ts:147, 179`).
- **B.** Window-resize redraw latency past 250 ms without DOM child mutations (`apps/extension/src/surfaces/chart-line.ts:179-183`).

## Reviewed and Dismissed

- **Potential locale or style regression from replacing part-based matching with whole-label `wordsAndNumbersIn` equality (`apps/extension/src/surfaces/chart-scale.ts:84-120`)** — Tested `49807e45^` vs HEAD across 50 locales x 7 styles, 32 locales x 12 months, 32 locales x 7 clock hours (including `00:00`, `00:05`, `12:00`, `23:59`), Eastern Arabic / Bengali digits, and zero-padded inputs: 0 regressions across 3,755 cases.
- **Empty, invalid, or non-Gregorian calendar language tags (`""`, `"not-a-lang"`, `"und"`, `"en-US-u-ca-buddhist"`, `"th-TH"`)** — Verified parity against `49807e45^`; `th-TH` with English labels improved from returning a wrong timestamp to failing closed (`undefined`).
- **Worst-case 1,440-minute scan cost with 5 formatters in `spanSincePublish`** — Measured ~35 ms (`en`) and ~28 ms (`ar`) for a full 24-hour miss, and `chart-line.ts:94` caches `pointsOf` by `[scaleLabels, dateLabels, window, language]` so a mismatch does not rescan on subsequent passes.
- **Doc comments added on `writersOf`, `wordsAndNumbersIn`, and `isWritten` (`apps/extension/src/surfaces/chart-scale.ts:80-118`)** — Concise and load-bearing, stating the formatting contract, normalization rule, and whole-label comparison invariant.

## Minor / nits

None in the fix commits.

## Test quality

The fix commits added 11 unit tests to `apps/extension/src/surfaces/chart-scale.test.ts` (bringing it from 44 to 55 tests: ordered number matching in 12h/24h/adjacent-day cases, month and day/hour mismatch rejections, reversed numeric dates in `'ja'`, Albanian substring-month and Spanish order rejections, Arabic morning-vs-evening `ص`/`م`, and German 24-hour AM/PM rejection) and added the `showWithLine()` pre-assertion across all 7 tests in `describe('once the line is up', ...)` in `apps/extension/src/surfaces/chart-line.test.ts`. All 72 tests pass across default TZ, `TZ=UTC`, and `TZ=Asia/Tokyo`, and all 8 Finding 1 & 2 repro cases pass.

## Before opening the PR

- **CI readiness:** `pnpm --filter @creator-analytics/extension typecheck`, `pnpm lint`, `pnpm check:private --range origin/main..HEAD`, `pnpm vitest run apps/extension` (40 files, 1,275 tests), and `pnpm --filter @creator-analytics/extension build` all pass on HEAD `1c7e298c`.
- **Commit hygiene:** Four clean fix commits (`49807e45`, `4bbadca7`, `0a8ccd70`, `1e07d97b`) plus the remediation closure commit (`1c7e298c`).
- **Likely reviewer asks:** Live Chrome hand check before flipping `release_studio_chart_line` to `true` (Needs Further Investigation A and B), and follow-up tracking for deferred LOW Findings 4–7 from `pre-pr-review-1.md`.

## Verdict

All worked findings (1, 2, and 3) are closed, and no regressions were found.

**Ready to open a PR** (ready with follow-ups). All three PR-gating findings from `pre-pr-review-1.md` (Findings 1, 2, and 3) are closed with zero regressions. Findings 4, 5, 6, and 7 (all LOW) remain deferred and can ship as follow-up tickets; live Chrome verification remains required before enabling `release_studio_chart_line`.
