# Pre-PR review: stillstats#805 Derive state during render in nine web app effects (re-check of review 1)

**Branch:** `stillstats-805-derive-in-render` vs `origin/main` (merge-base `9c6afee7deb7a3a2cb4e2addb7a0a2894ae84e27`, "Merge pull request #790 from nick-vogel/stillstats-785-balance-shards")  
**Reviewed at:** HEAD `9a17cf5b73f63036e4194cb2ba1ee28df5464638` ("stillstats#805 pre-PR review 1, remediation of finding 1") + 0 files with uncommitted changes, 0 untracked files at start, 22 files total, +892 / −174 vs merge-base  
**Delta under review:** Re-check of `docs/reviews/stillstats-805/pre-pr-review-1.md` (added in `1951a0c9702608216894b095748e1d16892ce767`, "stillstats#805 pre-PR review 1"). The fix commit after it whose subject matches `pre-PR review 1 finding` is:

- `6af30697bf7097064498c8d5ffebc86d3538d135` ("stillstats#805 pre-PR review 1 finding 1: a comparison refresh from an earlier visit no longer replaces the summary on return"), 2 files, +117 / −32 (`apps/web/src/ChannelSummaryFigures.tsx`, `apps/web/src/selection-change.test.ts`).

This matches the closure table in `pre-pr-review-1.md` (`6af30697` for Finding 1, MEDIUM). Two other commits after `1951a0c9` (`8b4c6bdc50e871f355e1c6a4bafa01e2ad7243c8`, "stillstats#805 pre-PR review 1, heading in the template's form", and `9a17cf5b73f63036e4194cb2ba1ee28df5464638`, "stillstats#805 pre-PR review 1, remediation of finding 1") edit only `docs/reviews/stillstats-805/pre-pr-review-1.md` and carry no code changes.

**Reviewed against:** `docs/reviews/stillstats-805/pre-pr-review-1.md` Finding 1, its remediation brief, closure table, Approach decisions, and preserved repro (`docs/reviews/stillstats-805/repro/refresh.test.ts`); `AGENTS.md` and `.claude/rules/public-repository.md`.  
**Date:** 2026-12-27  
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

## What was verified and how

| Check                                                         | Method                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Result                                                                                                                                                                           |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope and commit integrity                                    | Verified `DOC_AT`, fix commits matching `pre-PR review 1 finding`, non-finding commits (`8b4c6bdc`, `9a17cf5b`), all cited SHAs (`git cat-file -t`), clean working tree, and `git diff --check 6af30697^..6af30697`.                                                                                                                                                                                                                                    | One fix commit (`6af30697`) matching the closure table; zero whitespace errors; clean tree.                                                                                      |
| Finding 1 closed: preserved repro at HEAD                     | Ran `pnpm exec vitest run --config docs/reviews/stillstats-805/repro/refresh.config.mts` on Node v24.22.1.                                                                                                                                                                                                                                                                                                                                              | Passed (2/2 cases: pending read kept placeholder until 457 arrived; answered read kept 457).                                                                                     |
| Finding 1 closed: preserved repro on fix parent (`6af30697^`) | Loaded `git show 6af30697^:apps/web/src/ChannelSummaryFigures.tsx` via a Vite load hook in a temporary Vitest config under `mktemp -d` on Node v24.22.1 and ran `docs/reviews/stillstats-805/repro/refresh.test.ts`.                                                                                                                                                                                                                                    | Confirmed red (2/2 failed at `repro/refresh.test.ts:65` with `['Subscribers456']` overwriting both placeholder and `['Subscribers457']`).                                        |
| Finding 1 closed: new regression tests on parent vs HEAD      | Ran `apps/web/src/selection-change.test.ts` on Node v24.22.1 against `6af30697^` (via the temporary config) and at HEAD (with `globalSetup: []` and `fsModuleCache: false`).                                                                                                                                                                                                                                                                            | On `6af30697^`: 2 failed (the pending and answered refresh return cases, lines 246 and 262) and 14 passed. At HEAD: 16/16 passed.                                                |
| Regression check: affected web suites at HEAD                 | Ran all 13 web test files touching `ChannelSummaryFigures` or comparison state (`selection-change.test.ts`, `card-change.test.ts`, the four `card-change-runs-*.test.ts` suites, `calendar-month-windows.test.ts`, `change-switch-dates.test.ts`, `components.test.ts`, `earlier-words.test.ts`, `lazy-chart-remount.test.ts`, `lazy-charts.test.ts`, `phone-controls-bar.test.ts`) on Node v24.22.1 with `globalSetup: []` and `fsModuleCache: false`. | 13/13 files passed, 597/597 tests passed.                                                                                                                                        |
| Static checks and public-repo guard                           | Ran `pnpm --filter @creator-analytics/web typecheck`, `pnpm exec biome check apps/web/src/ChannelSummaryFigures.tsx apps/web/src/selection-change.test.ts`, `pnpm check:private`, and `pnpm check:private --range origin/main..HEAD` on Node v24.22.1.                                                                                                                                                                                                  | All passed with zero errors and zero warnings on the changed files.                                                                                                              |
| Not run                                                       | Full Postgres/RLS suite (`pnpm test`), full workspace build, `pnpm test:tooling`, `pnpm test:evals`, and browser walk.                                                                                                                                                                                                                                                                                                                                  | Fix touches only `apps/web/src/ChannelSummaryFigures.tsx` and `apps/web/src/selection-change.test.ts`; re-check starts no infrastructure and tests the changed surface directly. |

**Overall:** Finding 1 (MEDIUM) from `pre-pr-review-1.md` is closed by `6af30697`. Carrying `setRead` from `useRequestState` in the in-flight refresh record, checking it before sending and before applying, clearing `refreshing.current` only by record identity, and including `setRead` in the effect dependencies eliminates the stale-visit overwrite without touching the shared hooks or breaking same-visit refresh handling. The preserved repro and both distinct-figure return cases fail on `6af30697^` and pass at HEAD, and all 597 tests across the 13 affected web suites pass with zero regressions.

## Approach decisions

- Retain the request identity from `useRequestState` for both kinds of summary reads. The setter is stable for one visit and changes on a return. Use that identity alongside the existing comparison switch checks.
- Finding 1 (`6af30697`): confirmed aligned with review 1. `setRead` is carried in the `refreshing` object ref, compared by reference before send and before apply, included in the refresh effect's dependency array, and cleared only when `refreshing.current === refresh`. No visit counter was added.

## Prior-review closure

- **Fully fixed (1 of 1):** Finding 1 (MEDIUM, `apps/web/src/ChannelSummaryFigures.tsx:686-743`, `apps/web/src/selection-change.test.ts:190-290`), closed by `6af30697bf7097064498c8d5ffebc86d3538d135`.
- **Partially fixed:** 0.
- **Untouched:** 0.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **Finding 1 closure across completion orders and visit identities (`apps/web/src/ChannelSummaryFigures.tsx:686-743`):** Held. `useRequestState` (`apps/web/src/api.ts:44-49`) allocates a fresh `{ key }` object and a new `useCallback` setter whenever `selection` (`channelId`, `window`, `range?.from`, `range?.to`, `format`, `visibility`) or `currency` changes, including leaving a window and returning to it. Checking `refreshNow.current.setRead === setRead` before calling the captured `setRead(refreshed)` discards any refresh from a prior visit without writing through either setter, so neither a pending placeholder nor an already-landed return read can be overwritten or blanked.
- **Record-identity cleanup and concurrent return refresh (`apps/web/src/ChannelSummaryFigures.tsx:705-725`):** Held. `refreshing.current` stores the `refresh` object created for each request and clears it only when `refreshing.current === refresh`. A stale refresh finishing after a return visit has started its own refresh cannot clear or suppress the newer record, and same-visit failed-off recovery still deduplicates against the active record (`selection-change.test.ts:265-289`, `card-change.test.ts:1047-1105`).
- **Pre-send and deduplication `setRead` guards (`apps/web/src/ChannelSummaryFigures.tsx:707-723`):** Cleared. As noted in review 1's remediation log, removing either check alone leaves `selection-change.test.ts` green because a return's primary read also waits on `settled()` and a return owes a refresh only after an off has landed (`offsLanded` changes). Both checks match the remediation brief, are defensive, and introduce no regression.
- **Preserved hooks, primary cleanup, and `readSummary` error safety (`apps/web/src/api.ts`, `apps/web/src/preferences.ts`, `apps/web/src/ChannelSummaryFigures.tsx:140-150`):** Cleared. Neither shared hook was modified; `readSummary` delegates to `readAnswer` which catches exceptions and returns `{ error: 'internal' }`, and `settled()` never rejects, so `refreshing.current` cannot stall non-null after a failed refresh.
- **Updated comments (`apps/web/src/ChannelSummaryFigures.tsx:688-690,726-729`):** Cleared. Both comments accurately describe the per-visit setter ownership and stale-answer discard rules.
- **Docs-only commits after review 1 (`8b4c6bdc`, `9a17cf5b`):** Cleared. Both modify only `docs/reviews/stillstats-805/pre-pr-review-1.md`.

## Minor / nits

None.

## Test quality

- **Tests updated/added in `6af30697`:** Replaced the single same-figure return test in `apps/web/src/selection-change.test.ts:190-290` with three cases under `describe("the summary's refresh for the change, still out when its window was left and returned to")`.
- **Red-before-green verification:** Both distinct-figure return cases (pending placeholder and answered return, using `answerAt: 'request'` with `456` vs `457`) fail on `6af30697^` and pass at HEAD, matching the preserved repro. The third case (`neither stands in for the refresh the return owes, nor has it sent twice`) guards the concurrent return refresh and failed-off deduplication invariant against stale cleanup and record collisions.

## Before opening the PR

- **CI readiness:** Preserved repro (2/2), all 13 affected web test files (597/597), web typecheck, Biome check on changed files, and `pnpm check:private` (tree and `--range origin/main..HEAD`) all passed on Node v24.22.1. The remediation record also reports a green full suite, build, tooling, evals, typecheck, and lint.
- **Commit hygiene:** Working tree was clean at HEAD `9a17cf5b` before adding this review doc. Commit `docs/reviews/stillstats-805/pre-pr-review-2.md` with subject `stillstats#805 pre-PR review 2` when ready.
- **Likely reviewer asks:** None remaining for Finding 1.

## Verdict

Ready to open a PR. Review 1's Finding 1 (MEDIUM) is closed by `6af30697`, proved by the preserved repro, parent-vs-HEAD verification, and 597 passing tests across the affected web suites, with zero regressions and zero remaining findings.
