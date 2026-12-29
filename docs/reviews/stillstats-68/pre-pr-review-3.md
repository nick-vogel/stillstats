# Pre-PR review: stillstats#68 Re-check of Block refusals in Settings

**Branch:** `stillstats-68-block-refusals` vs `origin/main` (merge-base `ed45de33`, "Merge pull request #823 from nick-vogel/stillstats-800-app-test-lines")
**Reviewed at:** HEAD `c36afd19c6102fe49ac66fc76add431d0a55ebba` ("stillstats#68 pre-PR reviews 1 and 2, remediation record"). Clean at entry, 0 untracked files. Branch total 17 files, +1255 / −143.
**Delta under review:** Re-check of `docs/reviews/stillstats-68/pre-pr-review-1.md`. The three matching commits changed five files, +260 / −64.
**Reviewed against:** stillstats#68, review 1 and its remediation record, AGENTS.md, CONTEXT.md and ADRs 0022 and 0024.
**Date:** 2026-12-28
**Reviewer:** Codex (GPT-6.3 Astra) + verify pass

## Scope

- `8e79be60` stillstats#68 pre-PR review 1 finding 2: keeping the block left the alert that says to keep it
- `a9a52620` stillstats#68 pre-PR review 1 finding 1, review 2 finding 1: a late read after a refusal undid a newer change on screen
- `4dd71c81` stillstats#68 pre-PR review 1 finding 3, review 2 findings 2, 3 and 5: the alert of a refusal guessed what the user holds when the fresh read failed

The closure table also cites `6209664e` ("stillstats#68 pre-PR review 2 finding 4: a change another tab had ended sent the creator to Send feedback at once, and one comment was too narrow (review 1 finding 4)"). Its subject lacks the full review 1 prefix. I checked the cited comment at HEAD and kept the regression comparison to the three matches above.

## What was verified and how

| Check               | Method                                                                                                                                                                                                                                                                      | Result                                                                                                                                                                                                         |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope               | Checked origin, instructions, commit objects, history after the first review, all three diffs and status                                                                                                                                                                    | HEAD stayed put. Only this review and its two proof files were added.                                                                                                                                          |
| Original failures   | `pnpm exec vitest run --config docs/reviews/stillstats-68/repro/refusals.config.mts`                                                                                                                                                                                        | All seven passed.                                                                                                                                                                                              |
| Before and after    | Read App, fake API and refusal texts from each fix's parent into a temporary folder. Loaded those files in the project runner and repeated the same cases on HEAD. Supplied the three new text constants for the old advice tests without changing the old selection logic. | Of seven repros and 13 app cases, 18 failed on the respective parents and all 20 passed on HEAD. Eight existing cases covering Disconnect, refusal, grant and decline behavior passed on each parent and HEAD. |
| Web                 | Project config with database setup omitted. Ran all of `apps/web/src` on Node 24.16.0, below the project minimum. Repeated both changed suites, the focused comparisons and repros on Node 24.22.1.                                                                         | 4,259 passed in 141 files, with iframe loading disabled in the player tests. The two changed suites passed all 189 cases on the supported runtime.                                                             |
| Static checks       | Web typecheck, Biome on all five changed files and both proof files, diff whitespace and private terms                                                                                                                                                                      | Passed.                                                                                                                                                                                                        |
| Overlapping actions | Ran the two orders in `repro/decline.test.ts` using each parent's modules and HEAD                                                                                                                                                                                          | Both passed before the first fix. One failed after the shared alert change. Both failed after the outcome counter change and at HEAD.                                                                          |
| Limits              | Full database-backed suite, browser and live payments                                                                                                                                                                                                                       | Not run. The review uses isolated web tests and starts no infrastructure. The proof concerns the rendered notice only.                                                                                         |

**Overall:** All four original findings are closed. An earlier removal preview can now hide the result of a later payment attempt. Fix the alert ordering before opening the PR.

## Prior-review closure

1. **Fixed.** A delayed read no longer undoes a successful add or restores an unpicked channel. A second failed read still allows the earlier usable snapshot to land.
2. **Fixed.** Keep clears the advice after both a refused price and a refused confirmation. The broader clearing rule caused the regression below.
3. **Fixed.** Missing account information no longer leads to unsupported advice about Keep, grants or resubscribing. An unpaid Subscription with Manage available gets a readable explanation.
4. **Fixed, comments only as requested.** The owner helper no longer claims to install the confirmation hook. The price preview comment includes pending changes.

Four fully fixed, zero partial, zero untouched. No behavioral issue was closed by prose alone.

## Approach decisions

- Keep the ordering of Pro snapshots separate from the ordering of alerts. Keep the refusal texts in Settings and use only confirmed account facts.
- Keep the shared alert for completed Block changes, including Keep after a refused add. Narrow review 1's rule for a successful removal preview. Opening the chooser can resolve an earlier preview failure, but it cannot settle a later payment attempt. Use the existing outcome counter to distinguish them.

## Confirmed Issues

### 1. An earlier removal preview can hide a later card decline — MEDIUM

- **Location:** `apps/web/src/App.tsx:765-771,1095-1099,1126-1129,1139-1144`
- **Attribution:** Introduced. `git show ed45de33:apps/web/src/App.tsx` lines 1060-1084 and 1093-1101 show separate alert sources. The searches `git log --oneline --reverse -S'const blockAlert' ed45de33..HEAD -- apps/web/src/App.tsx` and the same search for `blockChangeAccepted()` identify the first and second scope commits respectively. The parent comparisons isolate one failure to each.
- **Real-world trigger:** A creator with two paid Blocks presses Remove a block. While the preview is slow they change their mind, press the still-enabled Add a block and confirm the charge. The card is declined. The pending preview then returns before or after the decline's follow-up read.

**Evidence**

```ts
const blockChangeAccepted = () => {
  blockOutcome.current += 1
  clearAlertFrom(blockAlert)
}
```

The successful preview calls this at line 1143 before opening the chooser. If the refusal is still refreshing, line 1098 drops it because the counter moved. If the refusal has rendered, line 770 clears it.

**Failure mode.** Both runs opened the chooser and returned a null alert. In the second order the test first observed the decline on screen. The creator loses the explanation that no Block was added and what to do about the card. The proof shows no incorrect charge or stored quantity.

**Recommended fix.** Capture the current Block outcome before requesting the removal preview. On preview success, call the existing acceptance helper only if that outcome is unchanged. Keep opening the chooser independently of the guard. A newer outcome must survive both the counter increment and the alert clear.

**Remediation brief**

- **Design intent:** A preview reads the choices available to the creator. Only confirming a change commits it. A preview may clear advice it supersedes, while a later add still owns the result of its payment attempt.
- **Full surface:** In `apps/web/src/App.tsx`, check the shared source at 347-351, source-specific clear at 640-645, outcome helper at 765-771, refusal completion at 1090-1100, add at 1116-1135 and preview at 1139-1144. Limit the guard to the preview success call. Actual successes at 1130, 1160 and 1174 still supersede old refusals. The two actions can overlap through 1854-1862 and `apps/web/src/Settings.tsx:315-327`. Add both orders beside the decline case at `apps/web/src/app-screens.test.ts:2106`, using the held reads already exercised at 2683-2735.
- **Must preserve:** Opening the chooser on a successful preview, clearing a resolved error on an uncontested retry, closing on confirmation, the decline event, re-enabled controls and the decline even if its refresh fails. A refused preview still follows the existing refusal path. A failed request still reaches the action error handler. Keep must still clear the refused add's advice in both cases at 2737-2754. A successful add must still suppress stale removal advice.
- **Do not touch:** The Pro snapshot ordering, the fake's paid quantity, the billing API or the refusal copy. The chooser and the decline can coexist.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-68/repro/decline.config.mts` fails twice at HEAD. Both orders must retain the card decline with the chooser available. Run the seven original repros and both changed suites again.

## Needs Further Investigation

None within this re-check.

## Reviewed and Dismissed

- The original stale read no longer replaces newer capacity or channel picks. The new failure concerns only alert ownership.
- The ordinary failed-refresh case preserves the decline. The overlapping successful preview is what hides it.

## Minor / nits

None.

## Test quality

The 13 focused app cases include 11 that failed against the relevant parent. The other two protect existing behavior when a second read fails or a declined card is followed by a failed refresh. The seven original repros each failed against their corresponding parent. The two new proof cases assert the rendered chooser and the decline in both response orders.

## Before opening the PR

- **CI readiness:** Fix finding 1, run both saved proof suites and the project checks with the database harness.
- **Commit hygiene:** This review and `repro/decline.config.mts` and `repro/decline.test.ts` belong together. No implementation edit or commit.
- **Copy:** Review 1 records that Nick's approval of the new wording is still pending.

## Verdict

**Not ready to open a PR.** 0 critical, 0 high, 1 medium, 0 low. Finding 1 is the sole blocker from this re-check.

## Remediation — 2026-12-28

| Finding                                  | Commit     | Proof                                                                                                                                                                                      | Comments added | Verify verdict      |
| ---------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | ------------------- |
| 1. A removal preview hid a later decline | `939f6795` | Both orders of the new case in `app-screens.test.ts` failed before the fix and pass after it, as do the two cases in `repro/decline.test.ts`. The thirteen earlier repro cases still pass. | 1              | proved by execution |

### Approach decisions

- **Opening the chooser is no outcome of its own.** It clears the alert only when no add, removal or keep has gone through or been refused since "Remove a block" was pressed. The chooser opens either way.
