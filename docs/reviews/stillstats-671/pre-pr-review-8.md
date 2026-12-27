# Pre-PR review: stillstats#671 only alert when Stripe names a user the database does not hold (adversarial)

**Branch:** `stillstats-671-unknown-user-alerts-only` vs `origin/main` (merge-base `3124395a2a619b8e46b269b48dc5282dc1530b6b` — Merge pull request #773 from nick-vogel/stillstats-671-deleted-account-open-checkout)
**Reviewed at:** HEAD `9b33fb786f4bc655134938286e1547d5c17697ff` (stillstats#671 pre-PR review 7) + 0 files with uncommitted changes, 11 files total, +206 / −147 (10 code, test, and doc files from `e75ed48a2fd50a411ffe7076e776aa6b6fad6d4b` — stillstats#671 only alert when Stripe names a user the database does not hold: +72 / −147; plus `docs/reviews/stillstats-671/pre-pr-review-7.md`)
**Reviewed against:** `nick-vogel/stillstats#671`, commit `e75ed48a2fd50a411ffe7076e776aa6b6fad6d4b`, `AGENTS.md`, `.claude/rules/`, `docs/deploy.md`, and `README.md`
**Date:** 2026-12-27
**Reviewer:** Gemini 4 Neon (high reasoning effort), adversarial pass

## What was verified and how

| Check                                                                                                                                                            | Method                                                                                                                                           | Result                                        |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| Typecheck                                                                                                                                                        | `pnpm typecheck`                                                                                                                                 | Passed (19 workspace projects)                |
| Lint and test-limits                                                                                                                                             | `pnpm lint`                                                                                                                                      | Passed (0 errors; pre-existing warnings only) |
| Private-terms check                                                                                                                                              | `pnpm check:private --range origin/main..HEAD`                                                                                                   | Passed                                        |
| Touched API suites on branch head                                                                                                                                | `pnpm exec vitest run apps/api/src/delete-user-checkout.test.ts apps/api/src/delete-user-races.test.ts apps/api/src/subscription-events.test.ts` | Passed (3 files, 48 tests)                    |
| Attack 1: ended and incomplete subscription events for a missing user                                                                                            | Executed against real Postgres + `startApi` + `FakeStripe` (`repro/missing-user-ended-event-alerts.test.ts`)                                     | **Broke** — Confirmed Issue 1                 |
| Attack 2: missing-user webhook carrying a finished removal schedule (healthy Stripe and Stripe 500)                                                              | Executed against real Postgres + `startApi` + `FakeStripe` (`repro/missing-user-schedule-release.test.ts`)                                       | **Broke** — Confirmed Issue 2                 |
| Attack 3: `startCheckout` with a completed Checkout carrying an `incomplete` subscription during concurrent deletion                                             | Executed against real Postgres + `startApi` + `FakeStripe`                                                                                       | Held                                          |
| Attack 4: `startCheckout` with account deleted between Pass 1 (`late_other_subscription`) and Pass 2 of `recordAll`                                              | Executed against real Postgres + wrapped `WebDatabase` + `startApi` + `FakeStripe`                                                               | Held                                          |
| Attack 5: legacy `/api/channels/:channelId/checkout` route with duplicate subscription across `checkoutsOf` and `liveSubscriptionsOf` during concurrent deletion | Executed against real Postgres + `startApi` + `FakeStripe`                                                                                       | Held                                          |
| Attack 6: `startCheckout` with multiple distinct live subscriptions (`sub_dup`, `sub_older`) during concurrent deletion                                          | Executed against real Postgres + `startApi` + `FakeStripe`                                                                                       | Held                                          |
| Attack 7: `DELETE /api/me` when Stripe returns 500, followed by paying the open Checkout and delivering webhook events                                           | Executed against real Postgres + `startApi` + `FakeStripe`                                                                                       | Held                                          |
| Attack 8: `DELETE /api/me` (`billing.endAccount`) with completed Checkouts whose subscriptions are already `canceled` or `incomplete_expired`                    | Executed against real Postgres + `startApi` + `FakeStripe`                                                                                       | Held                                          |
| Attack 9: backup-restore webhook matrix (`invoice.paid`, `customer.subscription.updated` with unexpected interval `week`, `customer.subscription.deleted`)       | Executed against real Postgres + `startApi` + `FakeStripe`                                                                                       | Held                                          |
| Attack 10: `pendDeletedAccountCancellation` on an active `user_subscriptions` row, and `createStripeCanceller` refund dedupe across two cancellation IDs         | Executed against real Postgres + `FakeStripe` + `createStripeCanceller`                                                                          | Held                                          |
| Attack 11: slow `POST /api/me/checkout` overtaken by `DELETE /api/me` inside `inTurn`                                                                            | Executed against real Postgres + `startApi` + `FakeStripe`                                                                                       | Held                                          |
| Attack 12: `receiveSubscription` `unexpectedInterval` and `no_item` handling for a missing user                                                                  | Code inspection (`apps/api/src/routes/stripe-events.ts:74-75,98-112`)                                                                            | Cleared                                       |
| Attack 13: `startCheckout` Pass 2 calling `recordSubscription` a second time after Pass 1 returned `no_user`                                                     | Code inspection (`apps/api/src/routes/billing.ts:254-278`, `packages/database/drizzle/0060_late_other_subscription.sql:57-73`)                   | Cleared                                       |
| Attack 14: stale cancellation claim in `README.md:93,101` vs executed runtime behaviour                                                                          | Code inspection + Attacks 7 and 9                                                                                                                | Cleared                                       |

**Overall:** The core change holds: neither the Stripe webhook nor `POST /api/me/checkout` cancels or refunds a subscription when its user is absent from the database, while `DELETE /api/me` still closes open Checkouts and pends cancellations for paid ones it finds. Two pre-existing gaps in `receiveSubscription` exposed by this branch's alert-only post-restore contract were proved by execution: ended (`canceled`, `incomplete_expired`) and never-paid (`incomplete`) subscription events still fire `"A paid Stripe subscription names no user"` alerts, and a missing-user event carrying a `schedule` still calls Stripe to read and release the schedule (and returns 500 on Stripe outages, causing repeated alerts). Both are MEDIUM merge blockers to fix before opening the PR.

## Confirmed Issues

### 1. `receiveSubscription` alerts `"A paid Stripe subscription names no user"` on ended (`canceled`, `incomplete_expired`) and incomplete subscription events — MEDIUM

- **Location:** `apps/api/src/routes/stripe-events.ts:113-118`
- **Attribution:** pre-existing, exposed — `git show 3124395a2a619b8e46b269b48dc5282dc1530b6b:apps/api/src/routes/stripe-events.ts` lines 117-122 already gated the alert solely on `outcome === 'no_user' && event.type !== 'customer.subscription.deleted'`, while the removed cancellation branch below it (lines 125-133) checked `status !== null && !endedStatuses.includes(status)`. Commit `e75ed48a2fd50a411ffe7076e776aa6b6fad6d4b` ("stillstats#671 only alert when Stripe names a user the database does not hold") exposed this by making the GlitchTip alert the sole post-restore operator workflow and adding the explicit guarantee in `docs/deploy.md:100` ("A subscription with no event since the restore is not reported yet, and one whose event says it has ended never is").
- **Real-world trigger:** After a database restore from backup or an account deletion, a missing user's Checkout Session expires unpaid and Stripe emits `customer.subscription.created` (`status: 'incomplete'`) followed 23 hours later by `customer.subscription.updated` (`status: 'incomplete_expired'`), or Stripe emits `customer.subscription.updated` with `status: 'canceled'` (for example, an update on an already-canceled subscription). In each case the operator following the `docs/deploy.md` runbook receives false-positive `"A paid Stripe subscription names no user"` alerts in GlitchTip for subscriptions that never charged or have already ended.

**Evidence** — `apps/api/src/routes/stripe-events.ts:113-118`:

```ts
  if (outcome === 'no_user' && event.type !== 'customer.subscription.deleted') {
    reporter.report({
      message: 'A paid Stripe subscription names no user',
      context: { stripeObject: subscribed.stripeObject },
    })
  }
```

**Failure mode** — Delivering `customer.subscription.updated` (`status: 'canceled'`), `customer.subscription.updated` (`status: 'incomplete_expired'`), or `customer.subscription.created` (`status: 'incomplete'`) for `userId: 'signed-up-after-the-backup'` returns HTTP 200 and records `{ message: 'A paid Stripe subscription names no user', context: { stripeObject } }` in GlitchTip for all three events. Proved by `docs/reviews/stillstats-671/repro/missing-user-ended-event-alerts.test.ts` (3/3 assertions fail against HEAD `9b33fb786f4bc655134938286e1547d5c17697ff`).

**Recommended fix** — Reuse `endedStatuses` from `@creator-analytics/entitlements` (which holds `['canceled', 'incomplete_expired']`) and check `subscribed.fields.status !== null && !endedStatuses.includes(subscribed.fields.status)` so ended and incomplete subscription events do not alert:

```diff
--- a/apps/api/src/routes/stripe-events.ts
+++ b/apps/api/src/routes/stripe-events.ts
@@ -1,4 +1,4 @@
-import { recordSubscription } from '@creator-analytics/entitlements'
+import { endedStatuses, recordSubscription } from '@creator-analytics/entitlements'
 import type { Hono } from 'hono'
 import type Stripe from 'stripe'
 import type { ApiDependencies } from '../app.ts'
@@ -110,7 +110,11 @@ async function receiveSubscription(
       context: { stripeObject: subscribed.stripeObject },
     })
   }
-  if (outcome === 'no_user' && event.type !== 'customer.subscription.deleted') {
+  if (
+    outcome === 'no_user' &&
+    subscribed.fields.status !== null &&
+    !endedStatuses.includes(subscribed.fields.status)
+  ) {
     reporter.report({
       message: 'A paid Stripe subscription names no user',
       context: { stripeObject: subscribed.stripeObject },
```

**Remediation brief**

- **Design intent:** `subscriptionEventOf` (`apps/api/src/stripe-events.ts:242-298`) normalizes every subscription event into `SubscriptionFields`: `checkout.session.completed` (paid) sets `status: 'active'`, `customer.subscription.deleted` forces `status: 'canceled'`, `customer.subscription.created`/`updated` with `status: 'incomplete'` maps `status: null` (never paid yet), and all other statuses pass through verbatim. In Stillstats' domain model (`packages/entitlements/src/entitlements.ts:34-37`), `endedStatuses = ['canceled', 'incomplete_expired']` defines the subscriptions that will never charge again, while `active`, `past_due`, and `unpaid` remain live. When `recordSubscription` returns `'no_user'`, the webhook must alert GlitchTip only for live (non-null, non-ended) subscriptions, matching `docs/deploy.md:100`.
- **Full surface:**
  - `apps/api/src/routes/stripe-events.ts:1` (import `endedStatuses` alongside `recordSubscription`)
  - `apps/api/src/routes/stripe-events.ts:74-80` (update `receiveSubscription` JSDoc so it notes ended and incomplete events are not reported)
  - `apps/api/src/routes/stripe-events.ts:113-118` (replace `event.type !== 'customer.subscription.deleted'` with `subscribed.fields.status !== null && !endedStatuses.includes(subscribed.fields.status)`)
  - `apps/api/src/delete-user-checkout.test.ts:248-288` (add regression cases for `updated` with `canceled` and `incomplete_expired` and `created` with `incomplete` reporting nothing for a missing user)
  - Symmetric check: `apps/api/src/routes/billing.ts:259-260` (`startCheckout` already excludes `canceled` and `incomplete_expired` via `liveSubscriptionsOf` and `subscriptionPaidBy`; optionally also require `fields.status !== null` before adding to `withoutUser` if an `incomplete` completed session should not alert before payment)
- **Must preserve:**
  - `checkout.session.completed` (paid), `customer.subscription.created` (`active`/`past_due`/`unpaid`), and `customer.subscription.updated` (`active`/`past_due`/`unpaid`) for a missing user or missing legacy channel still report `"A paid Stripe subscription names no user"` with `context: { stripeObject }` (`apps/api/src/delete-user-checkout.test.ts`, `apps/api/src/subscription-events.test.ts`, `apps/api/src/subscription-changes.test.ts`).
  - `customer.subscription.deleted` for a missing user or missing legacy channel still reports nothing (`apps/api/src/subscription-changes.test.ts:448`).
  - `no_item` events still report `"A Stillstats Stripe subscription carries no item"` regardless of user existence, and `unexpectedInterval` still stays suppressed when `outcome === 'no_user'`.
- **Do not touch:** `packages/entitlements/src/entitlements.ts:37` (`endedStatuses` intentionally keeps `unpaid` outside `endedStatuses` because Stripe can still collect payment on it); `apps/api/src/routes/stripe-events.ts:98-112` (cleared in Attack 12).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/missing-user-ended-event-alerts.test.ts` (fails 3/3 on HEAD `9b33fb786f4bc655134938286e1547d5c17697ff`; must pass after the fix alongside `pnpm exec vitest run apps/api/src/delete-user-checkout.test.ts apps/api/src/subscription-events.test.ts apps/api/src/subscription-changes.test.ts`).

### 2. `receiveSubscription` still reads and releases Stripe subscription schedules when `outcome === 'no_user'` — MEDIUM

- **Location:** `apps/api/src/routes/stripe-events.ts:137`
- **Attribution:** pre-existing, exposed — `git show 3124395a2a619b8e46b269b48dc5282dc1530b6b:apps/api/src/routes/stripe-events.ts` line 149 already called `if (subscribed.schedule !== null) await billing.releaseFinishedRemoval(subscribed.schedule)` unconditionally at the end of `receiveSubscription`. Commit `e75ed48a2fd50a411ffe7076e776aa6b6fad6d4b` exposed this by changing missing-user webhook handling to alert-only with zero Stripe mutations (and asserting `expect(stripe.requests).toEqual([])` in `apps/api/src/delete-user-checkout.test.ts:275`), leaving `releaseFinishedRemoval` as an unguarded Stripe read and write path on `outcome === 'no_user'`.
- **Real-world trigger:** A subscriber who signed up after a database backup (or a user in another environment sharing a Stripe sandbox) had 2 or more blocks and scheduled a block removal (`stillstats_block_removal`). When Stripe transitions to phase 1 and delivers `customer.subscription.updated` carrying `schedule`, `receiveSubscription` receives `outcome === 'no_user'`, reports to GlitchTip, and then still calls `GET /v1/subscription_schedules/:id` and `POST /v1/subscription_schedules/:id/release` on Stripe, mutating an unknown user's Stripe object. If Stripe returns 500 or 404 on that read, the webhook throws after reporting, answers HTTP 500, and Stripe retries over 3 days — repeating both `"A paid Stripe subscription names no user"` and `"The API failed a request"` on every retry.

**Evidence** — `apps/api/src/routes/stripe-events.ts:137`:

```ts
  if (subscribed.schedule !== null) await billing.releaseFinishedRemoval(subscribed.schedule)
```

**Failure mode** — Delivering `customer.subscription.updated` for `userId: 'signed-up-after-the-backup'` with `schedule: created.id` (a finished `stillstats_block_removal` schedule) sends `GET /v1/subscription_schedules/sub_sched_fake_3` and `POST /v1/subscription_schedules/sub_sched_fake_3/release` to Stripe instead of making no Stripe requests. Delivering the same event while Stripe returns 500 responds HTTP 500 instead of 200 after already emitting `"A paid Stripe subscription names no user"`. Proved by `docs/reviews/stillstats-671/repro/missing-user-schedule-release.test.ts` (2/2 assertions fail against HEAD `9b33fb786f4bc655134938286e1547d5c17697ff`).

**Recommended fix** — Gate `billing.releaseFinishedRemoval` so it runs only when the event belongs to the user's stored subscription (`outcome === 'recorded' || outcome === 'unchanged'`):

```diff
--- a/apps/api/src/routes/stripe-events.ts
+++ b/apps/api/src/routes/stripe-events.ts
@@ -134,5 +134,10 @@ async function receiveSubscription(
       context: { stripeObject: subscribed.stripeObject },
     })
   }
-  if (subscribed.schedule !== null) await billing.releaseFinishedRemoval(subscribed.schedule)
+  if (
+    subscribed.schedule !== null &&
+    (outcome === 'recorded' || outcome === 'unchanged')
+  ) {
+    await billing.releaseFinishedRemoval(subscribed.schedule)
+  }
 }
```

**Remediation brief**

- **Design intent:** `receiveSubscription` releases a finished `stillstats_block_removal` schedule only after the subscription's own row has been processed (`apps/api/src/routes/stripe-events.ts:85-88`). In `record_user_subscription` (`packages/database/drizzle/0060_late_other_subscription.sql`), every event for the user's stored subscription returns either `'recorded'` or `'unchanged'` (including retries after a failed release and stale deliveries before the cut's event). The other three outcomes (`'no_user'`, `'other_subscription'`, `'late_other_subscription'`) mean the database does not hold that user or does not track that subscription as the user's row, so the webhook must not mutate Stripe schedules for them or fail with 500 when reading their schedule.
- **Full surface:**
  - `apps/api/src/routes/stripe-events.ts:137` (gate `releaseFinishedRemoval` on `outcome === 'recorded' || outcome === 'unchanged'`)
  - `apps/api/src/delete-user-checkout.test.ts:248-280` (add a test case or assertion verifying a missing-user event with a `schedule` makes no Stripe requests and returns 200 even when Stripe is down)
- **Must preserve:**
  - Finished removal schedules are still released on `outcome === 'recorded'` (the cut's event) and on `outcome === 'unchanged'` (stale events and webhook retries after a failed release), pinned by `apps/api/src/remove-block.test.ts` (specifically the cut-event release tests and the stale-event release test at lines 500-525).
  - A failed `releaseFinishedRemoval` for a stored user's subscription (`'recorded'` or `'unchanged'`) still throws so the webhook returns 500 and Stripe retries.
- **Do not touch:** `apps/api/src/billing.ts:397-402` (`releaseFinishedRemoval` itself is correct when called for a stored subscription); `apps/api/src/routes/stripe-events.ts:128-136` (`late_other_subscription` intentionally calls `billing.isSubscriptionLive` and throws on Stripe failure per `stillstats#644`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/missing-user-schedule-release.test.ts` (fails 2/2 on HEAD `9b33fb786f4bc655134938286e1547d5c17697ff`; must pass after the fix alongside `pnpm exec vitest run apps/api/src/remove-block.test.ts apps/api/src/delete-user-checkout.test.ts`).

## Reviewed and Dismissed

- held: Attack 3, `POST /api/me/checkout` finding a completed Checkout with an `incomplete` subscription while `DELETE /api/me` deleted the user returned 409 `already_subscribed`, reported `sub_inc_checkout` once, and only `DELETE /api/me`'s `endAccount` pended the recent completed Checkout (`startCheckout` pended nothing).
- held: Attack 4, deleting the user between Pass 1 (`late_other_subscription` against a newer ended row) and Pass 2 of `recordAll` in `startCheckout` cleanly ran Pass 2, caught `'no_user'`, reported `sub_old` once, returned 409 `already_subscribed`, and pended nothing.
- held: Attack 5, calling the legacy `POST /api/channels/:channelId/checkout` route while `sub_dup` appeared in both `checkoutsOf` and `liveSubscriptionsOf` during concurrent deletion deduplicated `sub_dup` across both duplicates and both `recordAll` passes to a single GlitchTip alert.
- held: Attack 6, `startCheckout` finding two distinct live subscriptions (`sub_dup` and `sub_older`) after concurrent deletion reported both once each and pended nothing itself (only `DELETE /api/me`'s `endAccount` pended `sub_dup` from the 48-hour Checkout list).
- held: Attack 7, when Stripe returned 500 during `DELETE /api/me`, the deletion still succeeded (200) and reported `"A deleted account's Checkouts could not be closed at Stripe"`; paying the still-open Checkout after Stripe recovered and delivering `checkout.session.completed` + `customer.subscription.created` returned 200, reported both IDs, pended 0 cancellations, and made 0 Stripe requests.
- held: Attack 8, `DELETE /api/me` (`billing.endAccount`) with completed 48-hour Checkout Sessions whose subscriptions were already `canceled` or `incomplete_expired` returned 200, pended 0 cancellations, and sent 0 reports.
- held: Attack 9, delivering `invoice.paid`, `customer.subscription.updated` with unexpected interval `week`, and `customer.subscription.deleted` for a missing user returned 200 on all three, reported only `"A paid Stripe subscription names no user"` for `sub_week` (suppressing the unexpected-interval alert and reporting nothing for `invoice.paid` or `deleted`), pended 0 cancellations, and made 0 Stripe requests.
- held: Attack 10, `pendDeletedAccountCancellation` against a subscription held by an existing `user_subscriptions` row inserted 0 `account_cancellations` rows, and `createStripeCanceller.cancelAndRefund` invoked twice with distinct `cancellationId`s issued exactly 1 `POST /v1/refunds`.
- held: Attack 11, a slow `POST /api/me/checkout` overtaken by `DELETE /api/me` inside `inTurn` threw 500 after expiring its own newly opened Checkout Session, leaving no open Checkout and no pended cancellation.
- cleared: Attack 12, `apps/api/src/routes/stripe-events.ts:98-112` already guards `unexpectedInterval` with `outcome !== 'no_user'`, and reporting `no_item` regardless of user existence is explicitly documented at `apps/api/src/routes/stripe-events.ts:74-75`.
- cleared: Attack 13, `apps/api/src/routes/billing.ts:254-278` running Pass 2 of `recordAll` after Pass 1 returned `'no_user'` causes no DB side effects because `record_user_subscription` (`packages/database/drizzle/0060_late_other_subscription.sql:57-73`) returns `'no_user'` on `foreign_key_violation` before any write, and `withoutUser` is a `Set` so each subscription reports once.
- cleared: Attack 14, `README.md:93` ("Both go through the `pend_account_cancellation` function") and `README.md:101` ("and one that names a user no longer there, and that Stripe still shows as live, is cancelled and refunded, as an account deletion's is") are stale documentation; runtime execution (Attacks 7 and 9) confirms the code obeys the new alert-only contract, so this is prose drift rather than an executed code break (worth cleaning up alongside the fixes).

## Verdict

**Not ready** — 2 MEDIUM breaks proved by execution (0 CRITICAL, 0 HIGH, 2 MEDIUM, 0 LOW). Both Confirmed Issues (1 and 2) are merge blockers and must be remediated before opening or merging the PR.

## Remediation — 2026-12-27

| Finding    | Commit                                                                | Proof                                                                                                                      | Comments added                                                            | Verify verdict             |
| ---------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | -------------------------- |
| 1 (MEDIUM) | `d3bc0431` Report a missing user's subscription only while it is live | red→green: three tests in `apps/api/src/delete-user-checkout.test.ts`, and `repro/missing-user-ended-event-alerts.test.ts` | 0 new, one sentence of the doc comment of `receiveSubscription` corrected | fixed, proved by execution |
| 2 (MEDIUM) | `af2e5ccb` Leave a missing user's subscription schedule alone         | red→green: one test in `apps/api/src/delete-user-checkout.test.ts`, and `repro/missing-user-schedule-release.test.ts`      | one sentence of the same doc comment                                      | fixed, proved by execution |

## Approach decisions

- The schedule is left alone only when the user is missing, not for every outcome other than `recorded` and `unchanged`, as the brief's diff had it. A second or a late subscription of a user who is there still has its finished removal released, as before, so its owner can cancel it in the Customer Portal.
- A Subscribe press that finds its user gone still reports a completed Checkout whose first payment is not through yet: Stripe can still collect it.
