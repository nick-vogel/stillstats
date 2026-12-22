# Pre-PR review: stillstats#634 Average viewed on the channel summary (adversarial)

**Branch:** `stillstats-634-average-viewed-card` vs `origin/main` (merge-base `b7ad6f66`, Merge pull request #639 from nick-vogel/stillstats-633-average-viewed-flag)

**Reviewed at:** HEAD `219c1b9f370d34bb58f95198675d23764a2434d0` (stillstats#634 pre-PR review 3 remediation closure). The branch diff covers 35 files, +1,857 / −117. The checkout began with no tracked changes and five untracked files in `repro/`.

**Reviewed against:** [Pre-PR review 3](pre-pr-review-3.md), its closure table and preserved proofs. Re-check only.

**Delta under review:** The five matching commits after `339a5b9f` (stillstats#634 pre-PR review 3) agree with the closure table. Together they changed nine files, +232 / −39.

- `34b56377` stillstats#634 pre-PR review 3 finding 1: a reset in a tab open across a flag change wrote the wrong Everything back
- `9deead34` stillstats#634 pre-PR review 3 finding 2: a change of half a tenth of a point could read as no change
- `71cbbf46` stillstats#634 pre-PR review 3 finding 3: the card showed 40.05% as 40%
- `ee37e222` stillstats#634 pre-PR review 3 finding 1 rework: a hidden card followed the first of two cards of a type
- `c8c9e1e2` stillstats#634 pre-PR review 3 finding 1 rework follow-up: a hidden type held twice followed the wrong copy after a reorder

**Date:** 2026-12-21

**Reviewer:** GPT-6.3-astra (high), adversarial pass

## What was verified and how

| Check                     | Method                                                                                                                                                                                                                                                 | Result                                                                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope        | Matched origin and AGENTS.md to Stillstats. Checked the commit objects, subjects and five diffs. Loaded each fix's parent runtime files from temporary copies made with `git show`, using Vitest with `--no-cache --no-fsModuleCache` for comparisons. | Same regression tests on each relevant parent and HEAD.                                                                                 |
| Web suites                | Node 24.16.0, `pnpm exec vitest run --no-cache apps/web/src/{app,preferences,card-change,cards,channel-summary,video-list,video-detail,retention-comparison}.test.ts`                                                                                  | 1,673 passed in eight files. Happy DOM logged disabled iframe loads.                                                                    |
| A. Reset and edit         | `pnpm exec vitest run --no-cache --config docs/reviews/stillstats-634/repro/flag-reset.config.mts --root .` and both new App tests                                                                                                                     | Held. Both directions failed before the fix and passed on HEAD. The stable Revenue only reset passed on both.                           |
| B. Reinsertion            | Ran the preferences cases for removal, movement, unchanged layouts and absent hidden cards.                                                                                                                                                            | Held. Four original placement cases failed before the reset fix. All passed on HEAD.                                                    |
| C. Duplicate shown cards  | Ran the unchanged edit with Views at two widths before a hidden card.                                                                                                                                                                                  | Held. Failed before the first rework and passed on HEAD.                                                                                |
| D. Duplicate hidden cards | Ran the reorder with three hidden cards split across two anchors.                                                                                                                                                                                      | Held. Failed before the follow-up and passed on HEAD.                                                                                   |
| E. Point changes          | `node --test --test-name-pattern=change docs/reviews/stillstats-634/repro/rounding.mjs` and the card-change cases                                                                                                                                      | Held. The 41.2 to 41.25 rise and reverse failed on the parent. Visible and spoken outputs passed on HEAD, including the 0.0499 control. |
| F. Main figure            | `node --test --test-name-pattern=figure docs/reviews/stillstats-634/repro/rounding.mjs` and summary and video tests                                                                                                                                    | Held. 40.05 and 40.15 failed on the parent. Both ties, the below-tie control and the figure above 100 passed on HEAD.                   |
| G. Interrupted reset body | Kept the flag off, let the fake commit the reset, rejected only the body read, then removed Charts and pressed Done.                                                                                                                                   | Broke. The parent saved 11 cards and HEAD saved three. See finding 1.                                                                   |

**Overall:** The original flag transitions and both rounding failures now pass. A new dependency on reading the reset response body can leave the editor using the old layout after the server has reset it. Reconcile that state before merge.

## Prior-review closure

Two fully fixed, one partially fixed, none untouched. Findings 2 and 3 passed their proofs. Finding 1 passes both flag transitions and both reworks, but the interrupted-body case in its preservation requirements regressed. This is counted once below.

## Confirmed Issues

### 1. A lost reset response body lets the next edit overwrite the reset — MEDIUM

- **Location:** `apps/web/src/App.tsx:401–405,1061–1076,1280–1282,1362–1376`
- **Attribution:** Introduced. `git show b7ad6f66:apps/web/src/App.tsx` and the parent of the reset fix check the DELETE status alone. `git log --oneline --reverse -S'function clearPreferences(): Promise<PreferencesAnswer>' b7ad6f66..HEAD` identifies `34b56377`. The same interrupted-body test passed on its parent and failed on HEAD.
- **Real-world trigger:** A creator resets Revenue only on an unstable connection. The browser receives the success headers, then loses the connection before reading the body. The creator returns to Videos and removes Charts. The mismatch is recoverable by resetting again. The test simulates that timing and says nothing about its frequency.

**Evidence**

```ts
const response = await fetch('/api/me/preferences', { method: 'DELETE' })
assertAnswered(response)
return (await response.json()) as PreferencesAnswer
```

**Failure mode**: The body read rejects after the fake has saved 12 cards. The queued call rejects before App marks the reset or replaces its saved and confirmed values. The generic alert leaves the pre-reset editor available. Removing Charts from the old four-card layout saves Revenue, Get more views and Numbers table. The other eight cards expected after that edit are missing. No flag change is required.

**Recommended fix**: Keep DELETE status checking separate from body decoding. After a successful status, mark the reset so a late initial read cannot restore old values. If decoding fails, read preferences once inside the same queued operation. Use the server answer from either path for the existing reset completion. If recovery also fails, surface the body failure and the uncertainty, keep the layout unknown and prevent edits based on the stale copy until a fresh read succeeds. Never replay DELETE.

**Remediation brief**

- **Design intent:** DELETE commits before its response is consumed. The server chooses Everything using the flags at reset time. The tab needs that complete result as its save and rollback baseline even when it hides some cards.
- **Full surface:** In `apps/web/src/App.tsx`, reuse the GET at 260–264 from the DELETE path at 401–405. Coordinate the reset marker and known state at 565–574, initial read at 805–819 and reset at 1061–1087. Keep the queued read ahead of later writes through `apps/web/src/preferences.ts:488–495`. Guard stale drafts and edits at App.tsx:1272–1289,1362–1387,1422–1429,1815. Add cases alongside `apps/web/src/app.test.ts:1936–2030,15050–15075`. The routes at `apps/api/src/routes/preferences.ts:39–42,49–52` already return saved preferences.
- **Must preserve:** Confirmation, failed DELETE alerts, serialization, later queued changes and rollback, late-read suppression, support refresh, URL cleanup, toast and event. Keep A–D green. Test both recovery success and a failed GET. For the latter verify that the original failure remains visible, no second DELETE runs, a stale initial read cannot re-enable editing, and refresh restores the server layout. A successful recovery should complete the reset once.
- **Do not touch:** Hidden-card placement, named layouts, rounding and video formatters. B–F passed.
- **Proof:** `pnpm exec vitest run --no-cache --no-fsModuleCache --config docs/reviews/stillstats-634/repro/reset-body.config.mts --root .` runs the interrupted-body test, `repro/reset-body.test.ts`, which the reviewer kept outside the repository. It must save Everything minus Charts, 11 cards with the flag off.

## Reviewed and Dismissed

- held: A. Both flag transitions saved the server layout with only Views removed.
- held: B. Hidden cards followed the surviving anchor or returned first when none survived.
- held: C. Two shown cards of the same type retained their positions and widths on an unchanged edit.
- held: D. Reordering preserved the consecutive hidden cards after their own anchor.
- held: E. Both directions of the half-tenth change and the smaller control gave the expected visible and spoken values.
- held: F. The main figure passed the original decimal boundaries and controls.

## Verdict

One MEDIUM merge blocker, zero CRITICAL, zero HIGH and zero LOW. Resolve finding 1 and rerun the interrupted-body proof and both flag transitions before merge.

## Approach decisions (remediation)

- A reset whose 2xx answer loses its body reads the preferences again inside the same queued write. With that read failed too, it takes `appliedCopyOf('everything', hiddenCards)`, the reset's behaviour before `34b56377`, in place of the brief's unknown state, so no new state locks edit mode. That copy is wrong only when the flag changed since the page loaded, which needs a lost body, a failed read and a flag change together, and a second reset mends it. The reset is never sent twice.

## Remediation, 2026-12-22

| Finding    | Commit                                                                             | Proof                                                                                                                                                                                | Comments added                              | Verify verdict      |
| ---------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- | ------------------- |
| 1 (MEDIUM) | `b971cd4c` a reset whose answer lost its body left the old layout to be saved back | red to green: `pnpm exec vitest run apps/web/src/app.test.ts -t "loses its body"` (read again, and read again with that read failed); the review's `repro/reset-body.test.ts` passes | 2 (clearPreferences doc, the fallback note) | proved by execution |

### Known regressions, deferred

None.

### Rework briefs

None.
