# Pre-PR review: stillstats#671 answer an add of a block by what Stripe holds (re-check of review 11)

**Branch:** `stillstats-671-add-block-answers` vs `origin/main` (merge-base `f971989fe14142f563c7d74a1ffa65943e653bf2`, `Merge pull request #776 from nick-vogel/stillstats-671-dated-test`)
**Reviewed at:** HEAD `0a639dc2e4750366ea7985fa650e1b814f6a220b` (`Merge main into stillstats-671-add-block-answers`) + 0 files with uncommitted changes, 17 files total vs merge-base (+2264 / -39)
**Delta under review:** Re-check of [pre-pr-review-11.md](pre-pr-review-11.md) (added at `b14c62486c21d7d438a0dfa7fa4b0b264e741405`, `stillstats#671 pre-PR review 11`). The fix-commit list from `git log --reverse --format='%H %s' b14c6248..HEAD --grep "pre-PR review 11 finding"` matches the closure table in `pre-pr-review-11.md`:

- `473a235a733e2dedeb16c8daa33abd12fe049489` (`stillstats#671 pre-PR review 11 finding 1: the replay test sent no second update`): 1 file changed (`apps/api/src/add-block.test.ts`), +56 / -10
- `d5dd85236013f218b1d446dd15e58f6393e4cf26` (`stillstats#671 pre-PR review 11 finding 2: the missing-date test did not pin the stamp`): 1 file changed (`apps/api/src/add-block.test.ts`), +16 / -4

**Reviewed against:** `docs/reviews/stillstats-671/pre-pr-review-11.md` (Findings 1 and 2 remediation briefs and closure table), `apps/api/src/add-block.test.ts`, `apps/api/src/billing.ts`, `apps/api/test/stripe.ts`, and `packages/database/test/harness.ts`
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check                                                                | Method                                                                                                                                                                                                                                                                                                                                                                            | Result                                                                                                                                                                                                                          |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Finding 1 targeted suite and stability                               | Ran `pnpm exec vitest run apps/api/src/add-block.test.ts -t "answers the second as the first"` on HEAD `0a639dc2` across 5 consecutive runs.                                                                                                                                                                                                                                      | Passed (5/5 runs, `1 passed \| 48 skipped`).                                                                                                                                                                                    |
| Finding 1 red-check (`473a235a^` vs HEAD)                            | Swapped `apps/api/src/billing.ts` in memory via a `mktemp -d` Vite `load` hook with the `idempotencyKey` option on `stripe.subscriptions.update` removed (`{}`), and ran `-t "answers the second as the first"` against `git show 473a235a^:apps/api/src/add-block.test.ts` (`ca06c219`) and HEAD `0a639dc2`.                                                                     | Passed on `473a235a^` (`1 passed \| 33 skipped`, exit 0); failed red on HEAD (`expected 2 to be 1` at `apps/api/src/add-block.test.ts:809`, exit 1).                                                                            |
| Finding 2 targeted suite                                             | Ran `pnpm exec vitest run apps/api/src/add-block.test.ts -t "carries no Date header"` on HEAD `0a639dc2`.                                                                                                                                                                                                                                                                         | Passed (`1 passed \| 48 skipped`).                                                                                                                                                                                              |
| Finding 2 red-checks (`d5dd8523^` vs HEAD)                           | Swapped `apps/api/src/billing.ts` via a `mktemp -d` Vite `load` hook with three mutations to `answeredAt`: (a) `now().getTime() + 60_000`, (b) `Date.now()` in place of `now().getTime()`, and (c) `new Date(at)` without flooring to the second; ran `-t "carries no Date header"` against `git show d5dd8523^:apps/api/src/add-block.test.ts` (`b3513132`) and HEAD `0a639dc2`. | Mutation (a) passed on `d5dd8523^` (`1 passed \| 32 skipped`, exit 0). All three failed red on HEAD: (a) `expected 2 to be +0` at `:659`, (b) `expected 1 to be 2` at `:654`, (c) `expected 2 to be +0` at `:659` (all exit 1). |
| Regression check: full `add-block.test.ts` suite                     | Ran `pnpm exec vitest run apps/api/src/add-block.test.ts` on HEAD `0a639dc2`.                                                                                                                                                                                                                                                                                                     | Passed (49/49 tests, covering all callers of `inFrontOfStripe`, `heldFirstUpdate`, `heldReplay`, and `subscriptionPath`).                                                                                                       |
| Typecheck, lint, and private-terms check                             | Ran `pnpm typecheck`, `pnpm lint`, `pnpm exec biome check apps/api/src/add-block.test.ts`, and `pnpm check:private --range origin/main..HEAD` on HEAD `0a639dc2`.                                                                                                                                                                                                                 | Passed (19/19 workspace packages typecheck; `pnpm lint` exited 0 with 0 errors and 0 diagnostics on `apps/api/src/add-block.test.ts`; `check:private` exited 0).                                                                |
| Full workspace `pnpm test`, `pnpm test:browser`, and review-12 fixes | Not run.                                                                                                                                                                                                                                                                                                                                                                          | Out of scope for this re-check of `pre-pr-review-11.md`, whose two fix commits touch only `apps/api/src/add-block.test.ts`.                                                                                                     |

**Overall:** Both findings from `pre-pr-review-11.md` (1 MEDIUM, 1 LOW) are closed and proved by execution on HEAD `0a639dc2`. Commit `473a235a` gates both concurrent `GET /v1/subscriptions/:id` calls and holds the second `POST` until the first settles so Stripe actually serves an idempotent replay, failing red when the idempotency key is removed. Commit `d5dd8523` pins the API clock and brackets the missing-`Date` fallback timestamp, failing red when the fallback is late, uses system time, or drops the second floor. Neither fix touches production code, and all 49 tests in `apps/api/src/add-block.test.ts`, typecheck, lint, and private-terms checks pass with no regressions.

## Prior-review closure

Two fixed, zero partial, zero untouched, matching `pre-pr-review-11.md`'s closure table.

| Prior finding                                                                                                                                                                        | Verdict                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 (MEDIUM). Concurrent idempotent-replay test never reaches Stripe's replay path and duplicates the `blocks_changed` test (`apps/api/src/add-block.test.ts:550-567`, now `:784-815`) | **Closed** by `473a235a733e2dedeb16c8daa33abd12fe049489`: passes 5/5 runs on HEAD, asserts both confirms return `200 { blocks: 2 }` with 2 `POST` requests sharing 1 idempotency key, 1 Stripe update, and 1 queued reporting job, and fails red on HEAD (where `473a235a^` passed) when the idempotency key is removed. |
| 2 (LOW). Missing-`Date` fallback test does not verify that the fallback stamps the API's floored clock (`apps/api/src/add-block.test.ts:491-507`, now `:626-660`)                    | **Closed** by `d5dd85236013f218b1d446dd15e58f6393e4cf26`: passes on HEAD with `clock: clock.now` advanced 30 seconds and bracketing events at `stamped - 1s` and `stamped`, and fails red on HEAD (where `d5dd8523^` passed) under all three mutations (+60s stamp, `Date.now()`, and unfloored timestamp).              |

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `473a235a` (`apps/api/src/add-block.test.ts:116-124`, `inFrontOfStripe` forwarding `idempotent-replayed`) and `subscriptionPath` extraction (`:132,147`): verified all 49 tests in `apps/api/src/add-block.test.ts` pass on HEAD with no regressions across `inFrontOfStripe` or `heldFirstUpdate` callers.
- `473a235a` (`apps/api/src/add-block.test.ts:169-203`, `heldReplay` synchronization): traced both request orderings (`Promise.race(adding)` resolves only after the first confirm finishes updating FakeStripe and returns HTTP 200, so `front.release` always releases the second `POST` after FakeStripe has cached the first response) and confirmed 5/5 consecutive passes on HEAD.
- `d5dd8523` (`apps/api/src/add-block.test.ts:626-660`, missing-`Date` fallback test): verified `clock.advance(30_000)` shifts `clock.now()` 30 seconds ahead of system time after `connectEachItsOwnMinute`, and all three `answeredAt` fallback mutations fail red at lines 654 and 659.
- `pnpm typecheck`, `pnpm lint`, `pnpm exec biome check apps/api/src/add-block.test.ts`, and `pnpm check:private --range origin/main..HEAD`: all exited 0 on HEAD `0a639dc2`.

## Minor / nits

None.

## Before opening the PR

- **CI readiness:** `pnpm typecheck` (19/19 packages), `pnpm lint` (0 errors; 0 diagnostics on `apps/api/src/add-block.test.ts`), `pnpm check:private --range origin/main..HEAD`, and `apps/api/src/add-block.test.ts` (49/49 tests) are green on HEAD `0a639dc2`.
- **Commit hygiene:** Working tree had 0 uncommitted changes at review time. No further remediation commits are needed for `pre-pr-review-11.md`.

## Verdict

**Ready to open a PR as-is** (with respect to `pre-pr-review-11.md`) - 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW. Both findings from `pre-pr-review-11.md` (1 MEDIUM, 1 LOW) are closed and proved by execution, and no regressions were introduced.
