# Pre-PR review: stillstats#875 re-check of pre-PR review 1's fixes

**Branch:** `stillstats-875-lazy-screen-hold` vs `origin/main` (merge-base `eca1fc7f`, "Merge pull request #867 from nick-vogel/release-2026.12.28")
**Reviewed at:** HEAD `288cf21c` ("stillstats#875 pre-PR review 1, table formatted") + 0 files with uncommitted changes, 0 untracked files. Branch total against the merge-base: 9 files, +1,287 / −13
**Delta under review:** re-check (`--recheck docs/reviews/stillstats-875/pre-pr-review-1.md`) of the fix commit after `d533a3c8` ("stillstats#875 pre-PR review 1"):

- `12555b13` "stillstats#875 pre-PR review 1 finding 1: a missing file is reported as an error while a background load is out" (`apps/web/src/chunk-error.ts` +25/−5, `apps/web/src/lazy-screen.test.ts` +136/−11)

`ee97a401` ("stillstats#875 pre-PR review 1, remediation closure") and `288cf21c` ("stillstats#875 pre-PR review 1, table formatted") touch only `docs/reviews/stillstats-875/pre-pr-review-1.md` (`git diff -w ee97a401 288cf21c` changes only the table separator row). The closure table names the same fix commit (`12555b13`) as the `--grep "pre-PR review 1 finding"` list.
**Reviewed against:** `docs/reviews/stillstats-875/pre-pr-review-1.md` (Finding 1, its brief, the closure table, and Approach decisions); `~/.claude/docs/review/recheck.md`
**Date:** 2026-12-28
**Reviewer:** Gemini through Antigravity (Gemini Neon High) + verify pass (re-check, single reader, no fan-out)

Local runs used Node 26.3.0, while `package.json` asks for Node 24.

## What was verified and how

| Check                                           | Method                                                                                                                                                                                                                                    | Result                                                                                                                                                                                                                   |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Scope and SHA verification                      | `git log --reverse --format='%H %s' d533a3c8..HEAD --grep "pre-PR review 1 finding"`, `git show --stat 12555b13`, `git cat-file -t` on all cited SHAs                                                                                     | 1 fix commit (`12555b13`), matching the closure table; all cited SHAs resolve to commits                                                                                                                                 |
| Finding 1 preserved repro                       | `pnpm exec vitest run --config docs/reviews/stillstats-875/repro/vitest.repro.config.ts`                                                                                                                                                  | Passed 2 of 2 (`lazyScreen` and `plainLazy` reload once and report 0 errors)                                                                                                                                             |
| Targeted web tests touching the changed files   | Temporary no-DB Vitest config (`globalSetup: []`) on `chunk-error.test.ts`, `lazy-screen.test.ts`, `app-screens-loaded-ahead.test.ts`, `phone-video-list-chunk-error.test.ts`, `lazy-chart-remount.test.ts`, `initial-javascript.test.ts` | Passed 6 of 6 files, 33 of 33 tests (including all 5 new tests in `lazy-screen.test.ts`; the 5 `act(...)` stderr warnings in `app-screens-loaded-ahead.test.ts` remain from deferred Finding 3)                          |
| Test order independence and standalone run      | Temporary no-DB Vitest config with `--sequence.shuffle` on `apps/web/src/lazy-screen.test.ts`, and `-t "a render error caught as a background load fails"` standalone                                                                     | Passed 13 of 13 shuffled (seed `1798509708515`); standalone `-t` passed 1 of 1                                                                                                                                           |
| Parent (`12555b13^`) vs HEAD differential check | Loaded `git show 12555b13^:apps/web/src/chunk-error.ts` in `mktemp -d` beside HEAD's `apps/web/src/chunk-error.ts` and ran a 7-scenario matrix under `node`                                                                               | All 5 existing scenarios (`syncReload`, `guardBlockedSync`, `backgroundAndClick`, `guardBlockedWithLoadAhead`, `renderBesideFailedBg`) matched identically; both Finding 1 scenarios failed on parent and passed on HEAD |
| Lint and test limits                            | `pnpm exec biome check apps/web/src/chunk-error.ts apps/web/src/lazy-screen.test.ts`, `node lint/test-limits.mjs`, and full `pnpm lint`                                                                                                   | Exit 0 on all three; 0 diagnostics on the two changed files                                                                                                                                                              |
| Typecheck                                       | `pnpm --filter @creator-analytics/web typecheck`                                                                                                                                                                                          | Clean                                                                                                                                                                                                                    |
| Private terms                                   | `node scripts/check-private-terms.mjs --range origin/main..HEAD`                                                                                                                                                                          | Exit 0                                                                                                                                                                                                                   |
| Full `pnpm test` (with Postgres)                | Not re-run here: requires Postgres `globalSetup`, and no infrastructure was started. The closure in `pre-pr-review-1.md` records a green Node 24 run (365 files, 8,355 passed, 2 expected failures) before commit                         | Not re-run for that reason                                                                                                                                                                                               |

**Overall:** Commit `12555b13` fully closes Finding 1 (MEDIUM) from `pre-pr-review-1.md` and introduces no regressions. Both parts of Finding 1 are closed: `unlessReloading` holds error reports while any `vite:preloadError` decision timer is pending and drops them when the page reloads (while flushing them when the reload guard holds or only a background load failed), and `dispose()` cancels pending timers and clears deferred reports. All existing behaviors match `12555b13^`, and the branch is ready to open a PR.

## Approach decisions

- **Preload-error reporting during in-flight `loadAhead` (`apps/web/src/chunk-error.ts`):** carried from `pre-pr-review-1.md`. `12555b13` conforms verbatim: track pending `vite:preloadError` decision timers in module-level `pendingTimers`, queue `unlessReloading` callbacks in `deferredReports` while `pendingTimers.size > 0`, flush in `finally` when the last timer settles and `!reloading`, and clear timers and deferred reports in `dispose()`.

## Prior-review closure

- **Fully fixed: 1 of 1 worked.** Finding 1 (MEDIUM), closed by `12555b13`. Verified against both the preserved repro (`docs/reviews/stillstats-875/repro/vitest.repro.config.ts`, 2 of 2 green), the 5 new regression tests in `apps/web/src/lazy-screen.test.ts`, and a parent-vs-HEAD comparison against `12555b13^`.
- **Deferred by the remediator, untouched: 2 (both LOW).** Finding 2 (`apps/web/src/lazy-screen.test.ts:134, 146` leaving dummy `audience` promises unsettled in `loadsAhead`) and Finding 3 (`apps/web/src/app-screens-loaded-ahead.test.ts:48-55` logging five `act(...)` warnings before `IS_REACT_ACT_ENVIRONMENT` is set) were intentionally left outside this remediation pass. Both remain open as LOW test-hygiene follow-ups and do not block the PR.
- **Resolved only by a doc or comment edit:** none.

## Confirmed Issues

None. Finding 1 is closed and `12555b13` introduced no regressions.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **Multiple concurrent `vite:preloadError` timers before flush (`apps/web/src/chunk-error.ts:143-155`):** `deferredReports` flushes only when `pendingTimers.size === 0` after the last timer deletes itself. If a background load's timer runs first without reloading while a clicked screen's timer is still pending, reports stay held until the clicked timer sets `reloading = true` and drops them; covered by the new `test.each` pair in `apps/web/src/lazy-screen.test.ts:242-265`.
- **`reload()` throwing inside the deferred `setTimeout` (`apps/web/src/chunk-error.ts:145-153`):** `reloadOnce()` sets `reloading = true` before invoking `reload()`, and the `finally` block drains `deferredReports.splice(0)` while skipping each callback because `reloading` is `true`, leaving no stale timers or retained closures.
- **`dispose()` discarding queued `deferredReports` (`apps/web/src/chunk-error.ts:163-165`):** matches Finding 1's recommended diff verbatim; in production `apps/web/src/main.tsx:16` never calls `dispose()`, and in tests clearing timers and deferred reports prevents cross-test leakage.
- **`apps/web/src/lazy-screen.test.ts:286-301` (`a render error caught as a background load fails...`) not asserting `reported` is empty before `vi.runAllTimers()`:** disclosed in the remediation closure (pins that a held report is still flushed and fails if the flush is removed); does not leave Finding 1 open and is not a regression.
- **Do-not-touch boundary (`ChunkErrorBoundary.tsx` and `<Suspense>` in `apps/web/src/App.tsx`):** untouched by `12555b13`.

## Minor / nits

None.

## Test quality

Tests added in `12555b13`: 5 in `apps/web/src/lazy-screen.test.ts` (all pass in order, shuffled, and standalone). Three fail on `12555b13^` (clicked `lazyScreen` and plain `lazy` failing beside in-flight background loads with one failed, and `dispose()` cancelling a pending timer), and two pin the flush paths when no reload happens (reload guard holding back reload, and an unrelated render error beside a failed background load). The preserved repro (`docs/reviews/stillstats-875/repro/preload-report-during-load-ahead.test.ts`) passes 2 of 2 on HEAD.

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm --filter @creator-analytics/web typecheck`, `node scripts/check-private-terms.mjs --range origin/main..HEAD`, the preserved Finding 1 repro, and all 6 targeted web suites (33 tests) pass. The closure records full Node 24 `pnpm test` green before `12555b13` (365 files, 8,355 tests passed, 2 expected failures).
- **Commit hygiene:** this review doc is the only new file. Commit it as `stillstats#875 pre-PR review 2` and re-run `pnpm check:private --range origin/main..HEAD` before pushing.
- **Likely reviewer asks:** none beyond the deferred LOW test-hygiene items (Findings 2 and 3 from `pre-pr-review-1.md`).

## Verdict

**Ready to open the PR.** Finding 1 (MEDIUM) is closed and proved by execution, with no regressions. 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW confirmed in this re-check; Findings 2 and 3 (LOW) from `pre-pr-review-1.md` remain optional follow-ups.
