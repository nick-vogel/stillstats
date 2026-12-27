# Pre-PR review: stillstats#805 Derive state during render in nine web app effects

**Branch:** `stillstats-805-derive-in-render` vs `origin/main` (merge-base `9c6afee7deb7a3a2cb4e2addb7a0a2894ae84e27`, "Merge pull request #790 from nick-vogel/stillstats-785-balance-shards")  
**Reviewed at:** HEAD `8db57835e8319c7617ae147309aa5c2a28c69fc6` ("stillstats#805 show no old answer under a new selection, and derive state in render") + 0 uncommitted files, 0 untracked files, 19 files total, +608 / −165  
**Reviewed against:** [stillstats#805](https://github.com/nick-vogel/stillstats/issues/805), AGENTS.md, global and repository review rules, CONTEXT.md, ADRs 0001, 0005, 0020 and 0025, and [React's guidance on deriving state](https://react.dev/learn/you-might-not-need-an-effect). Fresh review. No earlier review or separate plan for this ticket.  
**Date:** 2026-12-27  
**Reviewer:** Codex (GPT-6.3 Astra) + verify pass

## What was verified and how

| Check                      | Method                                                                                                                                                                                                            | Result                                                                                                                                                                                 |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope                      | Verified origin, instructions, both commit objects, status, diff and callers. Ran `git diff --check` against the merge base.                                                                                      | One commit. No dependency or interaction added.                                                                                                                                        |
| Render changes             | Traced the request inputs, saved currency, effect cleanup, focus, bounds, analytics, sort announcement, failed save and rename reset across all nine sites.                                                       | Ordinary reads clear on selection changes. Comparison refreshes have a separate completion path, finding 1.                                                                            |
| Web suite                  | Ran Vitest over `apps/web/src` with the project config and database setup disabled on Node 26.3.0, outside the repo's supported range. Repeated all six changed suites on Node 24.22.1 with module caching off.   | 4,563 passed in 142 files. All 206 cases in the six files passed on the supported runtime.                                                                                             |
| New tests                  | On Node 24.22.1 loaded the 12 production files from `git show` at the base through a scratch Vitest config. Kept the branch's profiler and tests. Repeated at HEAD and with deliberate faults in scratch copies.  | 10 assertion failures on base, nine preservation cases green there. All 19 passed at HEAD and each detected a fault. See Test quality.                                                 |
| React lint                 | Ran [set-state-in-effect](https://react.dev/reference/eslint-plugin-react-hooks/lints/set-state-in-effect) with eslint-plugin-react-hooks 7.1.1 in a temporary package on copies of the changed production files. | Seven diagnostics on base and zero on HEAD. This version did not flag the two indirect setters on base.                                                                                |
| Type check, lint and build | Ran `pnpm typecheck`, `pnpm lint` and `pnpm --filter @creator-analytics/web build` with output in a temporary directory on Node 24.22.1.                                                                          | Passed. Lint reported 136 warnings and three informational diagnostics.                                                                                                                |
| Delayed comparison         | Ran the preserved two-case test on HEAD and again with base production modules. Held the old reply at request time and varied when the return read finished.                                                      | Both cases failed on both revisions with the old subscriber count.                                                                                                                     |
| Remaining checks           | No full base checkout, Postgres setup, full workspace integration suite, browser walk or aggregate build.                                                                                                         | The review uses local base files and starts no infrastructure. The build covered the changed app only. The DOM tests observe commits and focus, with no measurement of browser paints. |

**Overall:** The four fetching paths pass the new checks for the first render of a different selection. A comparison refresh from an earlier visit can still replace the summary on return. Fix that path before opening the PR.

## Approach decisions

- Retain the request identity from `useRequestState` for both kinds of summary reads. The setter is stable for one visit and changes on a return. Use that identity alongside the existing comparison switch checks.
- Finding 1: the setter from `useRequestState` is the visit's identity, carried in the in-flight record as an object and compared by reference. It mirrors `useViewInSavedCurrency`, whose effect also reads again for each new setter. No visit counter was added.

## Confirmed Issues

### 1. A delayed comparison refresh overwrites the summary on return — MEDIUM

- **Location:** `apps/web/src/ChannelSummaryFigures.tsx:686-723` and `apps/web/src/selection-change.test.ts:190-222`.
- **Attribution:** Pre-existing, untouched in effect. The base at `apps/web/src/ChannelSummaryFigures.tsx:714-721` accepts the same key and switch count and calls the shared setter. The range search for `refreshNow.current.setRead` identifies the reviewed commit. It now gives the old response the latest setter. The two executions confirm unchanged reach. This blocks #805 because the rewritten path bypasses the ticket's request ownership rule.
- **Real-world trigger:** A creator enables comparison for the last 28 days, switches to seven days and returns while the first refresh is slow. The figures can move backwards if the reads differ. A slow refresh and a round trip before it finishes are both required. The test controls those timings and does not establish how often live answers differ.

**Evidence**

```tsx
if (
  refreshed.key === refreshNow.current.key &&
  refreshed.offsLanded === offsLandedNow.current &&
  !('refusal' in refreshed.body) &&
  !('error' in refreshed.body)
) {
  refreshNow.current.setRead(refreshed)
}
```

**Failure mode**

Both visits have the same key and no intervening switch-off. The test held an answer with 456 subscribers, then returned with 457 available. Releasing the old refresh while the new read waited showed 456 in the placeholder's place. Releasing it after 457 appeared changed the card back to 456 and left it there. The branch test supplies the same figure both times, so it detects a cleared card but misses the overwrite.

**Recommended fix**

Capture the setter for the visit that incurred the refresh. Compare it with the current setter before sending after saves settle and again before applying the result. Discard a mismatch without writing through either setter. Include the setter in the effect dependencies and in the in-flight record alongside the key and landed-off count. Clear only the exact record that completed, so a stale completion cannot clear or suppress a newer refresh.

**Remediation brief**

- **Design intent:** A primary read waits for saved preferences. A comparison refresh fills in an earlier period while keeping the current cards visible. A return to an identical range starts a new request. Only a refresh belonging to that request may update its cards.
- **Full surface:** In `apps/web/src/ChannelSummaryFigures.tsx:673-676,686-723`, carry the request identity through deduplication, both asynchronous boundaries, both cleanup sites and the final write. The identity already comes from `apps/web/src/preferences.ts:417-432` and `apps/web/src/api.ts:44-50`. Strengthen `apps/web/src/selection-change.test.ts:190-222` with both orders from the repro. Use the existing `answerAt: 'request'` option in `apps/web/src/fake-api.ts:787,1503-1509`.
- **Must preserve:** Keep the currency and query checks, save ordering, one refresh per outstanding comparison on the same visit, the landed-off counter and the same-visit failed-off recovery. An unsent refresh still waits while comparison is off. A refused or failed refresh keeps the cards. Run `apps/web/src/card-change.test.ts:1047-1105`, the card change sequence suites and the selection tests. Cover a return that owes its own refresh while the first is still pending.
- **Do not touch:** Keep the shared hook and primary cleanup. Calling only the captured setter without first checking ownership blanks the current cards, as verified below. Do not cancel every refresh on switch-off.
- **Proof:** Run `pnpm exec vitest run --config docs/reviews/stillstats-805/repro/refresh.config.mts` from the root. Both cases fail at `repro/refresh.test.ts:65`. After remediation the pending case must keep the placeholder until 457 arrives and the answered case must keep 457. Run `pnpm test apps/web/src/card-change apps/web/src/selection-change.test.ts` with the normal test setup as well.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **Ordinary read returning to the same selection.** A fresh request object separates the two visits. The earlier effect's cleanup still suppresses its callback. The separate comparison path is the exception above.
- **Using the old setter alone.** A scratch mutation doing this failed the branch's refresh test. It replaced the held state with an answer tagged to the earlier visit and the card disappeared.
- **Video identity and bounds.** The detail and sponsor endpoints select the requested upload by ID. The app retains channel-specific bounds and provides both required props. The test for stepping now observes the rendered title and figures.
- **Upgrade prices.** The channel guard remains. A format change intentionally keeps that channel's pricing while comparison figures load.
- **Rename and minimum field.** Closing the parent removes the nested dialog state. Enter keeps the input connected and focused after valid and invalid edits. The DOM synchronization and focus effects remain.

## Minor / nits

None.

## Test quality

19 new cases, ten red on base and nine green on base. No removal-only tests or tautologies found. The ten failures caught old figures and refusals in committed DOM on summary, detail, Audience, Upgrade and sponsor report. The other nine guard behavior the refactor must preserve. Comparing just key strings broke all four return cases. Dropping video identity broke stepping and the pending sponsor choice. Remounting the input broke focus. Removing the base rename reset without moving state broke reopening. Writing through the original setter alone broke the refresh case. Strengthen that last case as described in finding 1.

## Before opening the PR

- **CI readiness:** Fix finding 1, rerun its proof and the affected suites, then complete the full project checks on the supported runtime.
- **Commit hygiene:** Keep the review and its two repro files together. No application edits or scratch tooling belong to this review.
- **Likely reviewer ask:** Show distinct answers in both completion orders and preserve the failed switch-off behavior.

## Verdict

Not ready. One MEDIUM finding blocks the PR. Zero CRITICAL, HIGH or LOW findings. No separate follow-up tickets recommended.

## Remediation — 2026-12-27

| Finding    | Commit                                                                                         | Proof                                                                                                                                                                                   | Comments added                                              | Verify verdict      |
| ---------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------- |
| 1 (MEDIUM) | `6af30697` a comparison refresh from an earlier visit no longer replaces the summary on return | red→green: `pnpm exec vitest run --config docs/reviews/stillstats-805/repro/refresh.config.mts` and the first two cases of the refresh group in `apps/web/src/selection-change.test.ts` | 0 new in the component, 2 comments corrected. 3 in the test | proved by execution |

- The third new case, a return that owes its own refresh while the first is out, was already green before the fix. It fails when a stale completion clears the newer record, and when the record ignores both the landed-off count and the setter.
- Two of the brief's checks have no test that fails without them: the setter check before sending, and the setter in the deduplication. Removing either one alone left all 16 cases of `selection-change.test.ts` green. By reading, a return's own read already waits for the same saves, and a return owes a refresh only after an off has landed, which changes the count.
- On Node 24.22.1 the full suite passed (8,915 passed and 2 expected failures, in three shards), as did `pnpm test:tooling`, `pnpm test:evals` and `pnpm build`. `pnpm typecheck` and `pnpm lint` passed on Node 26.3.0. The browser walk was not run.

### Known regressions, deferred

None.
