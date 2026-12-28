# Pre-PR review: stillstats#68 Block previews and refusal messages (adversarial)

**Branch:** `stillstats-68-block-refusals` vs `origin/main` (merge-base `ed45de335ab5e91067f02abc474a4b4c7f2e8b5e`, Merge pull request #823 from nick-vogel/stillstats-800-app-test-lines)  
**Reviewed at:** HEAD `0978249838726977585682369abebe309879dd0a` (stillstats#68 pre-PR review 1), clean at start, 14 files total, +702 / −112  
**Reviewed against:** stillstats#68, #45, #64 and #71 under #671, ADRs 0022 and 0024, CONTEXT.md, AGENTS.md and the repository rules  
**Date:** 2026-12-28  
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

The product diff covers README.md, `apps/api/src/{billing.ts,routes/billing.ts,add-block.test.ts}` and `apps/web/src/{App.tsx,Settings.tsx,block-refusals.ts,subscribe.ts,fake-api.ts,app-screens.test.ts,settings.test.ts}` (+411 / −112). The three existing review artifacts count toward the branch total only. The tests and README supply the contracts for the runtime checks below. Message selection is synchronous and has no independent writers or I/O, so timing and failed reads were exercised through Settings.

| Check                                   | Method                                                                                                                                              | Result                                                                                                                              |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Checkout                                | Verify origin, loaded instructions, branch, merge-base, status and commit objects                                                                   | Stillstats, clean, no merged project branch                                                                                         |
| Project suite                           | `pnpm test` on HEAD                                                                                                                                 | 361 files passed, 8,446 tests passed and two expected failures. Node v26.3.0 prompted an engine warning (project requests Node 24). |
| Base comparison                         | Load the merge-base versions of billing, routes, App, Settings and subscribe from temporary files in the same runner, retaining the new test inputs | #68 reproduced on base. Only the grant preview among six UI cases already showed the same failure on base.                          |
| API controls                            | Postgres harness and fake Stripe, pending-removal group plus a forced retrieval failure                                                             | 11 passed                                                                                                                           |
| Web controls                            | Filter app-screens.test.ts to block refusals, declines, refused Keep and repeated Keep                                                              | 15 passed                                                                                                                           |
| Adversarial UI cases                    | Happy DOM, real App, fake API, held replies and failed reads in `repro/late.test.ts`                                                                | Six failed assertions across five findings. No live charges or browser layout tested.                                               |
| A1. Refused preview versus unpick       | Deliver a pre-unpick read after the unpick landed                                                                                                   | Broke, 1                                                                                                                            |
| A2. Last paid Block with a Pro grant    | Fail the read after the removal preview or confirm                                                                                                  | Broke, 2                                                                                                                            |
| A3. Unrecorded schedule                 | Fail the read after the add refusal                                                                                                                 | Broke, 3                                                                                                                            |
| A4. Keep in another tab                 | Hold a refusal, complete Keep, deliver the refusal and retry the preview                                                                            | Broke, 4                                                                                                                            |
| A5. Unpaid Subscription                 | Fail the read after the preview loses paid eligibility                                                                                              | Broke, 5                                                                                                                            |
| A6. Missing local schedule              | Fail the schedule update and release, preview and confirm                                                                                           | Held, both refused                                                                                                                  |
| A7. Schedule changes during read        | Substitute released, completed and canceled responses at lookup                                                                                     | Held, preview and writes agree                                                                                                      |
| A8. Finished removal                    | Leave the last phase attached after a failed release                                                                                                | Held, preview read only                                                                                                             |
| A9. Schedule read outage                | Fail schedule retrieval, recover and retry                                                                                                          | Held, no quote or mutation                                                                                                          |
| A10. Subscription ends                  | End before add or removal, at preview or confirm, with a successful read                                                                            | Held, subscribe controls replace stale controls                                                                                     |
| A11. Refusal after another tab's change | Change the removal or grant state before reply, refresh successfully                                                                                | Held for recorded removals and known grant counts                                                                                   |
| A12. Repeated Keep and refused changes  | Hold Keep across a second press, refuse Keep separately and decline a card                                                                          | Held, single Keep and correct events                                                                                                |

**Overall:** The preview now refuses the unrecorded schedule that the confirm refuses. Settings can still overwrite a newer channel choice and give incorrect instructions about cancellation, keeping a Block, contacting support or subscribing again. All five are payment or entitlement display errors with real user paths. No test showed a wrong charge or a reverted server write.

The web changes below trace to `47b98f11` (stillstats#45 stillstats#64 stillstats#68 stillstats#71 redraw Settings when a block change is refused, and say what fits what the user holds now). Each proof runs from the repository root. The source comparison uses `git show` at the merge-base and `git log --reverse -S` through HEAD.

## Confirmed Issues

### 1. A late refusal refresh puts an unpicked channel back on screen as Pro — MEDIUM

- **Location:** `apps/web/src/App.tsx:1057-1059`
- **Attribution:** Introduced on preview. Base App.tsx:1067-1070 and 1096-1099 returned after the alert. The search for `refuseBlockChange` found the web commit above. The same unpick stayed visible on base.
- **Real-world trigger:** Another tab schedules a removal. While the refused add is refreshing Settings over a slow connection, the creator takes a channel out of Pro.

**Evidence**

```ts
const held = await readEntitlements().catch(() => null)
if (held) setEntitlements(held)
showError(refusalMessageOf(answer, 'Pro', textsOf(held)))
```

**Failure mode:** The control changes to Pick for Pro. After the delayed reply that control disappears even though the API still has zero slots in use and the channel is Free. The creator no longer sees how to restore Pro.

**Recommended fix:** Keep the latest accepted entitlement snapshot and a revision together. Capture the revision before the refusal read. If another snapshot has landed since, keep that snapshot and use it to choose the alert. Also ignore replies from an ended session. Avoid using the original render's captured state as the newer value.

**Remediation brief**

- **Design intent:** ADR 0024 makes the owner's latest pick determine the channel's tier. The refusal read reconciles changes from another tab only while its snapshot is current.
- **Full surface:** In `apps/web/src/App.tsx` cover initialization at 607, bootstrap read at 866, disconnect at 989, pick and unpick at 1010/1023, Checkout at 1039, the shared read at 1052-1059 and successful block changes at 1093/1121/1135. Its callers are 1078/1088/1102/1119/1133. Settings.tsx:262-269 leaves the channel controls live.
- **Must preserve:** Keep the alert's session guard at App.tsx:723-728, the usual redraw, chooser closure, decline event, success toasts and double-click protection in app-screens.test.ts. On read failure keep the latest screen and the original refusal. Never replay a write.
- **Do not touch:** The schedule decision or the successful Keep path (A6-A9, A12).
- **Proof:** `repro/late.test.ts:43` via `pnpm exec vitest run --config docs/reviews/stillstats-68/repro/late.config.mts --root . -t 'a late refresh'`.

### 2. A failed read tells a Pro grant holder that cancellation stops Pro — MEDIUM

- **Location:** `apps/web/src/block-refusals.ts:84`
- **Attribution:** Pre-existing, exposed. Base subscribe.ts:109-114 used the no-grant line at preview too. Base App.tsx:1116-1119 let a failed confirm refresh replace that line with a read error. The search for `lastBlockTextOf(held?.grants ?? [])` found the web commit. Both cases now leave the incorrect cancellation advice visible.
- **Real-world trigger:** Settings is open with two paid Blocks and a Pro grant when the scheduled cut takes effect. The next removal attempt meets the last paid Block and its follow-up read fails.

**Evidence**

```ts
last_block: lastBlockTextOf(held?.grants ?? []),
```

**Failure mode:** The alert says cancellation stops Pro even while the unchanged screen shows the grant. A failed read supplies no evidence of zero granted Blocks.

**Recommended fix:** Give an unknown grant count its own last-paid-Block message explaining where to cancel the paid Subscription without claiming what happens to all Pro access. Keep the two existing choices for known counts.

**Remediation brief**

- **Design intent:** A Pro grant survives cancellation under ADR 0024. Only a successful read establishes the current grant list.
- **Full surface:** `apps/web/src/block-refusals.ts:39-48,82-86`, called through App.tsx:1102/1119 and Settings.tsx:324/345. Keep Settings.tsx:335 on the known-grants path. Exercise both failures next to app-screens.test.ts:2612-2628 and include new text in settings.test.ts:519.
- **Must preserve:** The known grant and no-grant outcomes at app-screens.test.ts:1941 and 2616, the original refusal after a failed read, and closure of the confirm chooser. A second failure must leave the last screen intact.
- **Do not touch:** Paid capacity, grant calculation and the confirmed last-Block rule (A11).
- **Proof:** `repro/late.test.ts:63` via `pnpm exec vitest run --config docs/reviews/stillstats-68/repro/late.config.mts --root . -t 'a failed refresh of the last paid block'`.

### 3. An unrecorded schedule sends the creator to a missing Keep control — MEDIUM

- **Location:** `apps/web/src/block-refusals.ts:78,85`
- **Attribution:** Introduced on add. Base billing.ts:821-823 went straight to pricing, and base App.tsx:1067-1070 had no Keep advice. Searches for `!isEnded(schedule) && !isFinishedRemoval(schedule)` and `openChangeAddText` locate the new refusal in `6c99cdb3` (stillstats#68 refuse the price of a block while a removal is pending, one only Stripe knows of included) and its handling in the web commit.
- **Real-world trigger:** The #68 schedule update and release both fail. The creator tries Add and the follow-up entitlement request also fails.

**Evidence**

```ts
removal_pending: held === null || held.removal ? keepBeforeAddText : openChangeAddText,
```

**Failure mode:** The creator sees “Keep it first” with no Keep button. The unrecorded schedule cannot be kept from Settings even after a reload.

**Recommended fix:** When the read fails, explain that the change was refused and direct the creator to refresh before choosing a next step. Reserve Keep for a known removal. Apply this to both add and removal.

**Remediation brief**

- **Design intent:** A pending change can be known only to Stripe. Settings.tsx:286-298 offers Keep only for a locally recorded removal.
- **Full surface:** `apps/web/src/block-refusals.ts:27-37,54,74-86`, App.tsx:1057-1059/1078/1088/1102/1119, Settings.tsx:318/324/345. Change the failed-read expectation at app-screens.test.ts:2600-2610 that currently requires the guess. Add both operation variants, and cover new text at settings.test.ts:305.
- **Must preserve:** Keep the real refusal, unchanged screen, enabled retry after settlement and no success toast or event when the read fails. Keep the known pending cases at app-screens.test.ts:2560-2582 and the API refusal at add-block.test.ts:1075. Continued read failures must keep guidance independent of unverified state.
- **Do not touch:** The API preview guard or schedule release policy (A6-A9).
- **Proof:** `repro/late.test.ts:77` via `pnpm exec vitest run --config docs/reviews/stillstats-68/repro/late.config.mts --root . -t 'an unrecorded schedule with'`.

### 4. Keeping a Block in another tab triggers a false support request — MEDIUM

- **Location:** `apps/web/src/block-refusals.ts:34-37,78,85`
- **Attribution:** Introduced. Base App.tsx:1067-1070 passed the refusal to the generic lookup in refusals.ts:25. The search for `openChangeAddText` found the web commit. Base did not assert an open Stripe change.
- **Real-world trigger:** A preview is refused while a removal is pending. The creator completes Keep in a second tab before the first tab receives that refusal.

**Evidence**

```ts
...(held && !held.removal && { removal_pending: openChangeRemoveText }),
```

**Failure mode:** The successful refresh correctly finds no removal. The alert says Stripe still has an open change and asks the creator to send an address. A repeat preview immediately returns 200 for three Blocks.

**Recommended fix:** When a successful read shows no removal, describe the earlier refusal and suggest trying the preview again. Make the feedback step conditional on the refusal persisting. Avoid claiming Stripe's current state from a local read.

**Remediation brief**

- **Design intent:** The refusal and the entitlement read observe different times. Both a cleared removal and #68's unrecorded schedule can leave the same local result.
- **Full surface:** Update both no-removal messages in `apps/web/src/block-refusals.ts:34-37,78,85` through App.tsx:1078/1088/1102/1119. Exercise the second-tab Keep through fake-api.ts:874-888 beside app-screens.test.ts:2585-2598. Keep settings.test.ts:307-308 in sync.
- **Must preserve:** For an unresolved schedule retain a route to support and no Keep instruction. Preserve the actual Keep branch when a removal exists, and finding 3's separate failed-read behavior. Never automatically retry a charge or removal.
- **Do not touch:** Local entitlement reads or the API schedule predicates (A6-A9, A11).
- **Proof:** `repro/late.test.ts:87` via `pnpm exec vitest run --config docs/reviews/stillstats-68/repro/late.config.mts --root . -t 'a removal already kept'`.

### 5. An unpaid subscriber is told the Subscription ended and to buy again — MEDIUM

- **Location:** `apps/web/src/block-refusals.ts:70-71`
- **Attribution:** Introduced. Base App.tsx:1067-1070 and refusals.ts:25 fell back to a generic error. The search for `held === null || held.canSubscribe` found the web commit.
- **Real-world trigger:** A subscriber's status changes to unpaid while Settings is open. Add is refused, then the entitlement read fails.

**Evidence**

```ts
return held === null || held.canSubscribe ? { not_subscribed: subscriptionEndedText } : {}
```

**Failure mode:** The alert tells a creator whose Subscription remains manageable to subscribe again. They cannot start another Checkout. The route tests paid eligibility, which can lapse before the Subscription ends.

**Recommended fix:** Use the ended message only on a successful read that allows subscribing. For an unavailable read explain that the change could not be made and the Subscription status could not be refreshed. Use the shared helper on both paths.

**Remediation brief**

- **Design intent:** `packages/entitlements/src/entitlements.ts:35-40,193-195,244,275,339-341` separates paid eligibility from an ended Subscription. `apps/api/src/routes/billing.ts:111-119,293,312,347,366` uses these two decisions for Checkout and block changes.
- **Full surface:** `apps/web/src/block-refusals.ts:22-25,66-71,79,86`, App.tsx:1057-1059/1078/1088/1102/1119 and Settings.tsx:301-313. Extend the matrix at app-screens.test.ts:2532-2556 and the text checks at settings.test.ts:305.
- **Must preserve:** A verified end still exposes subscribe controls, the existing successful unpaid read never offers Checkout, and repeated failures leave the last screen usable with the refusal visible. Preserve the decline and authentication paths at App.tsx:1081-1088.
- **Do not touch:** Eligibility, Checkout or paid-status rules (A10, A12).
- **Proof:** `repro/late.test.ts:111` via `pnpm exec vitest run --config docs/reviews/stillstats-68/repro/late.config.mts --root . -t 'a failed refresh cannot turn'`.

## Reviewed and Dismissed

- held: A6, add-block.test.ts returned 409 removal_pending at preview and confirm for the orphan left by failed update and release. The base preview returned 200 and a price.
- held: A7, released and completed returned 200 across preview, removal and add. Canceled returned 409 across all three. No extra release ran.
- held: A8, preview priced the finished removal without release. The add released it before updating.
- held: A9, forcing retrieval to fail returned 500. Recovery returned removal_pending. Both attempts made only reads against fake Stripe.
- held: A10, app-screens.test.ts replaced the old actions with subscription controls in all four ended cases with a working refresh.
- held: A11, app-screens.test.ts showed Keep for a recorded removal and selected the correct last-Block advice with and without grants after successful reads.
- held: A12, app-screens.test.ts sent a single Keep across repeated clicks, no success event on a refused Keep and the decline event for a rejected card.

## Verdict

Five MEDIUM merge blockers, zero CRITICAL, zero HIGH and zero LOW. Resolve 1 through 5 and rerun the six cases with `pnpm exec vitest run --config docs/reviews/stillstats-68/repro/late.config.mts --root .` before merge.

## Remediation — 2026-12-28

| Finding                                              | Commit     | Proof                                                                                                                                           | Comments added | Verify verdict      |
| ---------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------- |
| 1. A late refresh put a channel back in Pro          | `a9a52620` | Review 1 finding 1, the same defect. "a channel taken out of Pro stays out on screen" failed before the fix and passes, as does the repro case. | see review 1   | proved by execution |
| 2. A failed read told a grant holder that Pro stops  | `4dd71c81` | The case of the last paid block failed before the fix and passes. Both repro cases pass.                                                        | see review 1   | proved by execution |
| 3. An unrecorded schedule led to a missing Keep      | `4dd71c81` | The two cases of a block set to end failed before the fix and pass, as does the repro case.                                                     | see review 1   | proved by execution |
| 4. A removal already undone led to a support request | `6209664e` | The repro case failed before the fix and passes. No suite test holds it: only the sentence changed, and the suite does not test wording.        | 2              | proved by execution |
| 5. An unpaid subscriber was told to subscribe again  | `4dd71c81` | The two unpaid cases and the two failed-read cases failed before the fix and pass, as does the repro case.                                      | see review 1   | proved by execution |

### Approach decisions

- **One text for every change that Settings has no "Keep the block" for.** A removal another tab has ended, a schedule only Stripe knows of and a failed read look the same to the web app, and a second try tells them apart. So the text says to reload and try again, and names Send feedback only for a change that stays open. It replaces the two texts that said Stripe still holds a change.
- See review 1 for the order of the reads, the shared alert and the texts of a failed read.
