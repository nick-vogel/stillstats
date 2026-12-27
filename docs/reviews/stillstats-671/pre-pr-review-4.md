# Pre-PR review: stillstats#671 cancel and refund a Checkout paid after its account was deleted (adversarial)

**Branch:** `stillstats-671-deleted-account-open-checkout` vs `origin/main` (merge-base `da0b97c9`, "Merge pull request #772 from nick-vogel/stillstats-644-report-a-late-paid-subscription")
**Reviewed at:** HEAD `774234d6` (stillstats#671 pre-PR review 3) + 0 files with uncommitted changes, 17 files total, +5026 / -18 (`README.md`, `apps/api/src/app.ts`, `apps/api/src/billing.ts`, `apps/api/src/delete-user-checkout.test.ts`, `apps/api/src/routes/stripe-events.ts`, `docs/deploy.md`, `docs/reviews/stillstats-671/pre-pr-review-3.md`, `docs/reviews/stillstats-671/repro/end-account-partial-failure.mjs`, `packages/database/drizzle/0061_pend_account_cancellation.sql`, `packages/database/drizzle/meta/0061_snapshot.json`, `packages/database/drizzle/meta/_journal.json`, `packages/database/src/retention.ts`, `packages/database/test/account-cancellations.test.ts`, `packages/entitlements/src/entitlements.ts`, `packages/entitlements/src/index.ts`, `packages/retention-engine/src/subscription-cancellation.test.ts`, `packages/retention-engine/src/subscription-cancellation.ts`)
**Reviewed against:** `nick-vogel/stillstats#671` ("Follow-ups that need the full gates"), commit `2d093559` ("stillstats#671 cancel and refund a Checkout paid after its account was deleted"), `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `row-level-security-tests.md`, `youtube-test-limits.md`)
**Date:** 2026-12-27
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

| Check                                                                                                  | Method                                                                                                                                                                     | Result                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup: branch test suites on HEAD                                                                      | `pnpm test apps/api/src/delete-user-checkout.test.ts packages/database/test/account-cancellations.test.ts packages/retention-engine/src/subscription-cancellation.test.ts` | Held: 3 files, 41 of 41 passed                                                                                                                                                |
| Setup: adjacent RLS and user-deletion suites on HEAD                                                   | `pnpm test packages/database/test/scopes.test.ts apps/api/src/delete-user.test.ts`                                                                                         | Held: 2 files, 43 of 43 passed                                                                                                                                                |
| Setup: private-terms, lint, and typecheck                                                              | `pnpm check:private --range da0b97c96d6fc0d36c9562df6e1cdcb3e115a276..HEAD && pnpm lint && pnpm typecheck`                                                                 | Held: all three exited 0                                                                                                                                                      |
| Attack 1: late `active` webhook for an already-canceled subscription of a deleted account              | `docs/reviews/stillstats-671/repro/late-active-event-refunds-canceled.test.ts` (real Postgres + API + FakeStripe + worker `cancelAccountSubscription`)                     | **Broke:** pended a cancellation and sent a 467-cent Stripe refund for a subscription already canceled before account deletion                                                |
| Attack 2: partial failure across multiple Checkout sessions in `Billing.endAccount`                    | `docs/reviews/stillstats-671/repro/end-account-multi-session-failure.test.ts` (expiry 500 before older paid session, and `pend` failure before older open session)         | **Broke:** failure on the newer session aborted the loop, skipping the older paid session's `pend` and leaving the older open session payable                                 |
| Attack 3: concurrent `DELETE /api/me` (`requestAccountCancellation`) for a paid user                   | `docs/reviews/stillstats-671/repro/concurrent-delete-me-unique-violation.test.ts` (two real Postgres connections overlapping while tx1 holds the transaction open)         | **Broke:** second transaction rejected with Postgres `23505` on `account_cancellations_stripe_subscription_id_unique`                                                         |
| Attack 4: migration `0061` with pre-existing duplicate `account_cancellations` rows                    | `docs/reviews/stillstats-671/repro/migration-0061-duplicate-cancellations.test.ts` (`migrationDatabase` at `0060_late_other_subscription` upgraded via `migrateOn()`)      | **Broke:** migration `0061` failed with Postgres `23505` (`could not create unique index "account_cancellations_stripe_subscription_id_unique"`)                              |
| Attack 5: webhook committing between `requestAccountCancellation` and `deleteUser`                     | `docs/reviews/stillstats-671/repro/delete-me-webhook-race.test.ts` (two real Postgres connections; webhook records while deletion tx is open)                              | **Broke:** webhook committed `'recorded'` without pending, `DELETE FROM users` cascaded the subscription row, leaving `account_cancellations` empty (pre-existing, untouched) |
| Attack 6: non-ended Stripe statuses (`past_due`, `unpaid`, `trialing`, `paused`) for a deleted account | Real Postgres + API webhook delivery for each status after `DELETE /api/me`                                                                                                | Held: all four pended one `account_cancellations` row each                                                                                                                    |
| Attack 7: concurrent `startCheckout` entering `inTurn` after `endAccount` finishes                     | `createBilling` + `FakeStripe`, calling `endAccount` then `startCheckout` for the same user                                                                                | Held: opens a Checkout as documented for cross-process races, which the webhook backstop pends if paid (`apps/api/src/billing.ts:688`, `README.md:93`)                        |
| Attack 8: concurrent `pendDeletedAccountCancellation` calls for one subscription                       | Two simultaneous `asAnonymous` calls to `pendDeletedAccountCancellation(tx, 'sub_race_pend')`                                                                              | Held: exactly 1 row in `account_cancellations`, 1 `cancelAccountSubscription` job, and 1 `accountCancellationAlarm` job                                                       |
| Attack 9: `cancelAndRefund` with an earlier `failed` refund carrying `stillstats_cancellation_id`      | `createStripeCanceller` + `FakeStripe` seeded with a failed refund carrying `stillstats_cancellation_id`                                                                   | Held: canceled once and sent 0 refunds, matching `apps/api/src/routes/stripe-events.ts:171`                                                                                   |
| Attack 10: `Billing.endAccount` when `pend` rejects on a single paid session                           | `createBilling` + `FakeStripe` with a rejecting `pend` callback                                                                                                            | Held: resolved cleanly and called `reportFailure` once                                                                                                                        |
| Attack 11: `Billing.endAccount` pagination across >100 Checkout sessions                               | `startApi` + `FakeStripe` with 105 newer sessions from other users pushing the deleted user's open session to page 2                                                       | Held: paginated `checkoutsOf` and expired the user's open session on page 2                                                                                                   |
| Static check: `startCheckout` losing `inTurn` to `endAccount`                                          | Code inspection (`apps/api/src/billing.ts:675-683`)                                                                                                                        | Cleared: `mayClose() === false` closes `created.id` via `closeCheckout` and throws                                                                                            |
| Static check: privacy and tip-session isolation in `checkoutsOf`                                       | Code inspection (`apps/api/src/billing.ts:591-599`, `apps/api/src/delete-user-checkout.test.ts:140-149`)                                                                   | Cleared: `userId` is never sent to Stripe and tip sessions carry no `stillstats_user_id` metadata                                                                             |
| Static check: `pend_account_cancellation` scope guard, nulls, and `app_billing` privileges             | Code inspection (`packages/database/drizzle/0061_pend_account_cancellation.sql:21-44`)                                                                                     | Cleared: enforces `anonymous` scope, `NOT NULL` columns reject nulls, `app_billing` gets `INSERT` only and loses `CREATE ON SCHEMA public`                                    |

**Overall:** Six attacks and three static checks held, and five attacks broke by execution against real Postgres and `FakeStripe`. Four breaks were introduced by this branch (one causes an unintended Stripe refund on an already-canceled subscription when a late `active` event arrives after account deletion; one aborts `Billing.endAccount` on the first failing Checkout session and skips remaining sessions; one makes concurrent `DELETE /api/me` for a paid user crash with Postgres `23505` on the new unique constraint; one fails migration `0061` if pre-existing duplicate `account_cancellations` rows exist), and one is a pre-existing race in `DELETE /api/me` between `requestAccountCancellation` and `accounts.deleteUser` that loses a subscription when `endAccount` also fails. All five touch payments, auth/account deletion, or schema migrations and are rated MEDIUM.

## Confirmed Issues

### 1. Late `active` webhook event for an already-canceled subscription of a deleted account pends cancellation and issues an unintended Stripe refund — MEDIUM

- **Location:** `packages/entitlements/src/entitlements.ts:621-628`, `apps/api/src/routes/stripe-events.ts:105-116`
- **Attribution:** introduced — `git show da0b97c9:packages/entitlements/src/entitlements.ts` returned `answer.outcome` right after `sendTurnedProDownloads` with no `pendDeletedAccountCancellation` call; `git log --oneline --reverse -S'pendDeletedAccountCancellation' da0b97c9..HEAD` shows commit `2d093559` ("stillstats#671 cancel and refund a Checkout paid after its account was deleted") added it.
- **Real-world trigger:** A user pays for a subscription (`sub_1`), and mid-period an operator cancels it immediately in the Stripe Dashboard (for example, for a dispute, fraud, or support cancellation with no refund or a manual partial goodwill refund, so no refund carries `stillstats_cancellation_id`). `customer.subscription.deleted` records `status = 'canceled'`, and the user later deletes their account (`DELETE /api/me` pends nothing). When a delayed or retried earlier event (`customer.subscription.created`, `customer.subscription.updated`, or `checkout.session.completed` with `status = 'active'`) arrives after account deletion, `recordSubscription` pends `sub_1` without checking whether `sub_1` is still live in Stripe, and the worker's `cancelAccountSubscription` job refunds the unused share against an already-canceled subscription. Even when Stillstats itself canceled and refunded `sub_1` on deletion, any late `active` event arriving after the `account_cancellations` row was deleted re-inserts a pending row, enqueues two jobs (`cancelAccountSubscription` and a 12-hour `accountCancellationAlarm`), and makes 4 Stripe calls.

**Evidence** — `packages/entitlements/src/entitlements.ts:619-628`

```ts
  // Only for a user the event names. A subscription made before blocks names a channel, whose owner
  // can have disconnected it and still pay for their others. A null status is one not paid yet.
  if (
    answer.outcome === 'no_user' &&
    userId !== null &&
    status !== null &&
    !endedStatuses.includes(status)
  ) {
    await pendDeletedAccountCancellation(tx, subscription)
  }
```

**Failure mode** — `sub_canceled_before_delete` (paid 700 cents for a 30-day period) is canceled on day 10 in Stripe (`status: 'canceled'`, `ended_at: day 10`) with no `stillstats_cancellation_id` refund, recorded as `canceled`, and the user deletes their account on day 12 (`account_cancellations` is empty). Delivering a delayed `customer.subscription.updated` (`status: 'active'`, stamped on day 1) returns 200, inserts `sub_canceled_before_delete` into `account_cancellations`, and enqueues `cancelAccountSubscription`. Running `retention.cancelAccountSubscription` then executes `POST /v1/refunds` for `amount = 467` cents on `sub_canceled_before_delete`.

**Recommended fix** — Remove `pendDeletedAccountCancellation` from `recordSubscription`, and gate webhook pending on `await billing.isSubscriptionLive(subscribed.fields.subscription)` in `receiveSubscription` outside the database transaction (matching `stillstats#644`'s `late_other_subscription` check in the same function). Also pend on `no_user` in `POST /api/me/checkout`'s `recordAll`, where the subscriptions were just read live from Stripe.

```diff
--- a/packages/entitlements/src/entitlements.ts
+++ b/packages/entitlements/src/entitlements.ts
@@ -616,16 +616,6 @@ export async function recordSubscription(
   const [answer] = result.rows
   if (!answer?.outcome) throw new Error('record_user_subscription answered no outcome')
   await sendTurnedProDownloads(tx, answer.turned_pro ?? [])
-  // Only for a user the event names. A subscription made before blocks names a channel, whose owner
-  // can have disconnected it and still pay for their others. A null status is one not paid yet.
-  if (
-    answer.outcome === 'no_user' &&
-    userId !== null &&
-    status !== null &&
-    !endedStatuses.includes(status)
-  ) {
-    await pendDeletedAccountCancellation(tx, subscription)
-  }
   return answer.outcome
 }
```

```diff
--- a/apps/api/src/routes/stripe-events.ts
+++ b/apps/api/src/routes/stripe-events.ts
@@ -1,4 +1,8 @@
-import { recordSubscription } from '@creator-analytics/entitlements'
+import {
+  endedStatuses,
+  pendDeletedAccountCancellation,
+  recordSubscription,
+} from '@creator-analytics/entitlements'
 import type { Hono } from 'hono'
 import type Stripe from 'stripe'
@@ -114,6 +118,16 @@ async function receiveSubscription(
       message: 'A paid Stripe subscription names no user',
       context: { stripeObject: subscribed.stripeObject },
     })
+  }
+  if (
+    outcome === 'no_user' &&
+    subscribed.fields.userId !== null &&
+    subscribed.fields.status !== null &&
+    !endedStatuses.includes(subscribed.fields.status) &&
+    (await billing.isSubscriptionLive(subscribed.fields.subscription))
+  ) {
+    await database.asAnonymous((tx) =>
+      pendDeletedAccountCancellation(tx, subscribed.fields.subscription),
+    )
   }
   if (outcome === 'other_subscription') {
```

```diff
--- a/apps/api/src/routes/billing.ts
+++ b/apps/api/src/routes/billing.ts
@@ -14,6 +14,7 @@ import {
   blockSubscriptionOf,
   cancelBlockRemoval,
   entitlementOf,
+  endedStatuses,
   heldChannelsOf,
   pickProChannel,
   portalCustomerOf,
+  pendDeletedAccountCancellation,
   proAccountOf,
   recordSubscription,
@@ -254,7 +255,17 @@ export function billingRoute(
     const recordAll = async (stamp: (subscription: (typeof subscriptions)[number]) => Date) => {
       for (const subscription of subscriptions) {
         const fields = subscriptionSnapshotOf(subscription, stamp(subscription))
-        if (fields) await database.asAnonymous((tx) => recordSubscription(tx, fields))
+        if (fields) {
+          await database.asAnonymous(async (tx) => {
+            const outcome = await recordSubscription(tx, fields)
+            if (
+              outcome === 'no_user' &&
+              fields.userId !== null &&
+              fields.status !== null &&
+              !endedStatuses.includes(fields.status)
+            ) {
+              await pendDeletedAccountCancellation(tx, fields.subscription)
+            }
+          })
+        }
       }
     }
```

**Remediation brief**

- **Design intent:** Stripe delivers webhook events out of order and retries them for days. `record_user_subscription` runs inside a database transaction with no Stripe access and answers `'no_user'` for any subscription whose user is gone. Only the webhook handler (which holds `billing`) can ask Stripe whether that subscription is still live right now before pending a cancellation and refund, just as `receiveSubscription` already does for `late_other_subscription` (`stillstats#644`). If `billing.isSubscriptionLive` throws (Stripe outage), the webhook must let the error propagate (500) so Stripe retries delivery; if Stripe already shows the subscription as `canceled` or `incomplete_expired`, nothing is pended (if an earlier account-deletion job canceled it and is still retrying its refund, that row is already in `account_cancellations` with its own retries and 12-hour alarm).
- **Full surface:**
  - `packages/entitlements/src/entitlements.ts:585-628` (remove `pendDeletedAccountCancellation` call and update `recordSubscription` JSDoc)
  - `apps/api/src/routes/stripe-events.ts:1,79-82,105-128` (gate `pendDeletedAccountCancellation` on `billing.isSubscriptionLive` outside the transaction, update JSDoc)
  - `apps/api/src/routes/billing.ts:14-24,254-262` (keep pending live subscriptions when `startCheckout`'s `already_subscribed` path hits `no_user` concurrently with account deletion)
  - `apps/api/src/delete-user-checkout.test.ts:190-217` (seed `sub_gone` as live in `api.fakeStripe` before delivering the three events so `billing.isSubscriptionLive` finds it)
  - `apps/api/src/subscription-events.test.ts:696-708` (seed the subscription in `api.fakeStripe` for the `no-such-user` test so `billing.isSubscriptionLive` does not 404 on an unseeded ID)
  - `README.md:93` (align wording if it says `recordSubscription` rather than the webhook checks liveness and pends)
- **Must preserve:**
  - `apps/api/src/delete-user-checkout.test.ts` (live subscription events for a deleted user pend one cancellation with job now and alarm at 12 hours; `incomplete`, `canceled`, `incomplete_expired`, and legacy channel-keyed subscriptions pend nothing and make no Stripe `isSubscriptionLive` call).
  - `apps/api/src/subscription-events.test.ts` and `apps/api/src/subscription-changes.test.ts` (GlitchTip reporting on `no_user`, `other_subscription`, and `late_other_subscription`).
  - `packages/retention-engine/src/subscription-cancellation.test.ts` (retries after cancel succeeded and refund failed still refund; second cancellation of a refunded subscription still refunds nothing more).
- **Do not touch:** `packages/retention-engine/src/subscription-cancellation.ts:105` (keeping the broad `stillstats_cancellation_id` check remains a valid defense-in-depth guard if a cancellation is ever pended twice by any other path; see Attack 9 in Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/late-active-event-refunds-canceled.test.ts`

---

### 2. Partial failure in `Billing.endAccount` aborts processing of remaining Checkout sessions — MEDIUM

- **Location:** `apps/api/src/billing.ts:687-699`
- **Attribution:** introduced — `git show da0b97c9:apps/api/src/billing.ts` has no `endAccount`; `git log --oneline --reverse -S'endAccount' da0b97c9..HEAD` shows commit `2d093559` ("stillstats#671 cancel and refund a Checkout paid after its account was deleted") added it.
- **Real-world trigger:** A user has two Checkout sessions in Stripe's 48-hour window (for example, an older paid Checkout whose webhook has not landed alongside a newer open Checkout from another process during a deploy, or an older open Checkout alongside a newer paid Checkout). On `DELETE /api/me`, `endAccount` loops over `checkoutsOf(userId)` newest first with a single `.catch(reportFailure)` outside the loop. A transient error on the first session (Stripe 500 on `closeCheckout`, unexpanded subscription, or transient DB error on `pend`) aborts the loop before any remaining session is closed or pended.

**Evidence** — `apps/api/src/billing.ts:687-699`

```ts
    async endAccount(userId, pend, reportFailure) {
      // In turn, so a Checkout this process is still opening for the user is closed too. One another
      // process opens is the webhook's to pend, once it is paid.
      const ended = inTurn(userId, async () => {
        for (const session of await checkoutsOf(userId)) {
          const paid =
            session.status === 'open'
              ? await closeCheckout(session.id)
              : subscriptionPaidBy(session)
          if (paid) await pend(paid.id)
        }
      }).catch(reportFailure)
      await Promise.race([ended, delay(checkoutWaitMs, undefined, { ref: false })])
    },
```

**Failure mode** —

1. With an older completed session (`sub_repro_older_paid`) and a newer open session, failing Stripe expiry/read (500) on the newer open session aborts the loop so `account_cancellations` stays `[]` instead of pending `sub_repro_older_paid`.
2. With an older open session and a newer completed session, throwing a DB error from `pend` on the newer paid session aborts the loop so the older open session is never expired and `completeCheckout(olderOpen.id, ...)` still succeeds (`true`).

**Recommended fix** — Catch and report per-session failures inside the loop so every session in `checkoutsOf(userId)` is still processed, while keeping `.catch(reportFailure)` on `inTurn` for `checkoutsOf(userId)` failures.

```diff
--- a/apps/api/src/billing.ts
+++ b/apps/api/src/billing.ts
@@ -689,11 +689,15 @@ export function createBilling({
       // process opens is the webhook's to pend, once it is paid.
       const ended = inTurn(userId, async () => {
         for (const session of await checkoutsOf(userId)) {
-          const paid =
-            session.status === 'open'
-              ? await closeCheckout(session.id)
-              : subscriptionPaidBy(session)
-          if (paid) await pend(paid.id)
+          try {
+            const paid =
+              session.status === 'open'
+                ? await closeCheckout(session.id)
+                : subscriptionPaidBy(session)
+            if (paid) await pend(paid.id)
+          } catch (error) {
+            reportFailure(error)
+          }
         }
       }).catch(reportFailure)
       await Promise.race([ended, delay(checkoutWaitMs, undefined, { ref: false })])
```

**Remediation brief**

- **Design intent:** `Billing.endAccount` is best-effort cleanup after account deletion: it lists the last 48 hours of Checkout sessions without naming the user to Stripe, expires every open session of that user, and pends every paid live subscription whose webhook may not have landed. Each session is independent, so a failure on one session must be reported via `reportFailure` without preventing the remaining sessions from being expired or pended. If `checkoutsOf(userId)` itself fails, `.catch(reportFailure)` reports it once and `endAccount` still resolves; if `pend` fails on a paid session, the webhook remains the backstop.
- **Full surface:**
  - `apps/api/src/billing.ts:687-699` (`endAccount` loop; sole caller is `apps/api/src/app.ts:388`)
  - `apps/api/src/delete-user-checkout.test.ts` (add regression coverage for both partial-failure directions)
- **Must preserve:**
  - `apps/api/src/delete-user-checkout.test.ts` (`a deletion still goes when Stripe fails, and reports it`, `a deletion does not wait for a Stripe that hangs`, `a deletion asks Stripe for its sessions alone`, and `inTurn` serialization with `startCheckout`).
  - `endAccount` must never reject, must bound its wait to `checkoutWaitMs`, and must continue running in the background after `checkoutWaitMs` elapses.
- **Do not touch:** `checkoutsOf` (`apps/api/src/billing.ts:591-599`), which intentionally lists sessions without passing `userId` to Stripe (see Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/end-account-multi-session-failure.test.ts`

---

### 3. Concurrent `DELETE /api/me` for a paid user crashes with Postgres `23505` on the new `account_cancellations` unique constraint — MEDIUM

- **Location:** `packages/entitlements/src/entitlements.ts:490-506`, `packages/database/drizzle/0061_pend_account_cancellation.sql:7`
- **Attribution:** introduced — `git show da0b97c9:packages/database/src/retention.ts` had no unique constraint on `account_cancellations.stripe_subscription_id`; commit `2d093559` added `UNIQUE("stripe_subscription_id")` in migration `0061` and handled conflicts with `ON CONFLICT DO NOTHING` in `pend_account_cancellation`, but left `requestAccountCancellation` doing a plain `INSERT`.
- **Real-world trigger:** A paid user triggers two concurrent `DELETE /api/me` requests (for example, clicking "Delete me" in two open Settings tabs or retrying a slow request while the first transaction is open waiting on Google's token-revocation HTTP call in `vault.disconnect`). Both requests pass session auth and read `user_subscriptions` before the first commits. The first inserts `(id1, sub_1)` into `account_cancellations`; the second executes `requestAccountCancellation`'s unguarded `INSERT`, blocks on `account_cancellations_stripe_subscription_id_unique` until the first commits, and then fails with Postgres `23505`, turning the second `DELETE /api/me` into HTTP 500 and skipping `auth.api.signOut` (leaving stale session cookies on that response).

**Evidence** — `packages/entitlements/src/entitlements.ts:499-505`

```ts
  const cancellationId = randomUUID()
  await tx.sql
    .insert(accountCancellations)
    .values({ id: cancellationId, stripeSubscriptionId: live.subscription, createdAt: tx.now })
  await sendAccountCancellation(tx, cancellationId)
  return { cancellationId }
```

**Failure mode** — Two concurrent `web.asUser(userId, ...)` deletion transactions for a user with active `sub_repro_conc`: transaction 1 fulfills, and transaction 2 rejects with Postgres error `23505` (`duplicate key value violates unique constraint "account_cancellations_stripe_subscription_id_unique"`).

**Recommended fix** — Use `.onConflictDoNothing()` on the insert in `requestAccountCancellation` and skip enqueuing jobs (returning `null`) when `rowCount` is `0`. Do not add `.returning()`, because the `user` scope has no `SELECT` RLS policy on `account_cancellations`.

```diff
--- a/packages/entitlements/src/entitlements.ts
+++ b/packages/entitlements/src/entitlements.ts
@@ -498,9 +498,11 @@ export async function requestAccountCancellation(
   // The id is written here, not returned by the insert: the user scope may pend a cancellation and
   // read none back.
   const cancellationId = randomUUID()
-  await tx.sql
+  const inserted = await tx.sql
     .insert(accountCancellations)
     .values({ id: cancellationId, stripeSubscriptionId: live.subscription, createdAt: tx.now })
+    .onConflictDoNothing()
+  if ((inserted.rowCount ?? 0) === 0) return null
   await sendAccountCancellation(tx, cancellationId)
   return { cancellationId }
 }
```

**Remediation brief**

- **Design intent:** Migration `0061` enforces at most one pending row per `stripe_subscription_id` in `account_cancellations`. `pend_account_cancellation` already treats a duplicate insert as a no-op (`ON CONFLICT DO NOTHING`) and enqueues jobs only when `ROW_COUNT = 1`. `requestAccountCancellation` must follow the same rule: on conflict (another concurrent deletion already pended the same subscription), it must not throw `23505` and must not enqueue duplicate `cancelAccountSubscription` / `accountCancellationAlarm` jobs, while still keeping `account_cancellations` write-only to `app_web` (no `SELECT` policy, so no `.returning()`).
- **Full surface:**
  - `packages/entitlements/src/entitlements.ts:490-506` (`requestAccountCancellation`; callers are `apps/api/src/app.ts:385` and `packages/retention-engine/src/subscription-cancellation.test.ts:113`)
  - `packages/database/test/account-cancellations.test.ts` or `apps/api/src/delete-user-checkout.test.ts` (add concurrent `requestAccountCancellation` test)
- **Must preserve:**
  - `apps/api/src/delete-user.test.ts` (`a paid user's deletion pends the cancellation of their subscription...` and `a free user's deletion pends no cancellation`).
  - `packages/retention-engine/src/subscription-cancellation.test.ts` (`only the system scope reads a pending account cancellation, and a user pends only their own subscription`).
  - `packages/database/test/scopes.test.ts` (`app_web` cannot read `account_cancellations`).
- **Do not touch:** `packages/database/src/retention.ts:138-162` RLS policies on `account_cancellations` (do not add a `SELECT` policy for `app_web`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/concurrent-delete-me-unique-violation.test.ts`

---

### 4. Migration `0061_pend_account_cancellation.sql` fails with `23505` if duplicate `stripe_subscription_id` rows already exist — MEDIUM

- **Location:** `packages/database/drizzle/0061_pend_account_cancellation.sql:7`
- **Attribution:** introduced — `packages/database/drizzle/0061_pend_account_cancellation.sql` was added in commit `2d093559` ("stillstats#671 cancel and refund a Checkout paid after its account was deleted").
- **Real-world trigger:** Before migration `0061`, `account_cancellations` had no unique constraint on `stripe_subscription_id`, and `requestAccountCancellation` inserted unconditionally. Two concurrent `DELETE /api/me` requests for a paid user while Stripe is unreachable (or before the worker drains the first job) write duplicate `stripe_subscription_id` rows into `account_cancellations`. Deploying this release then fails in `migrate-staging` or production migrations on `ALTER TABLE "account_cancellations" ADD CONSTRAINT "account_cancellations_stripe_subscription_id_unique" UNIQUE("stripe_subscription_id")`.

**Evidence** — `packages/database/drizzle/0061_pend_account_cancellation.sql:7`

```sql
ALTER TABLE "account_cancellations" ADD CONSTRAINT "account_cancellations_stripe_subscription_id_unique" UNIQUE("stripe_subscription_id");--> statement-breakpoint
```

**Failure mode** — Seeding two rows in `account_cancellations` with the same `stripe_subscription_id` at `0060_late_other_subscription` and running `migrateOn()` rejects with Postgres `23505`: `could not create unique index "account_cancellations_stripe_subscription_id_unique" (Duplicate keys exist.)`.

**Recommended fix** — Deduplicate `account_cancellations` before adding the unique constraint, lifting and restoring `FORCE ROW LEVEL SECURITY` around the `DELETE` just as `0041_user_subscriptions.sql:393-431` does, because staging and production force RLS on existing tables and no policy admits `app_migrator`.

```diff
--- a/packages/database/drizzle/0061_pend_account_cancellation.sql
+++ b/packages/database/drizzle/0061_pend_account_cancellation.sql
@@ -4,6 +4,12 @@
 -- deletion pends the stored one's.
 --
 -- Pended once at a time: Stripe sends several events of one payment.
+ALTER TABLE "account_cancellations" NO FORCE ROW LEVEL SECURITY;--> statement-breakpoint
+DELETE FROM "account_cancellations" a
+USING "account_cancellations" b
+WHERE a."stripe_subscription_id" = b."stripe_subscription_id"
+  AND (a."created_at", a."id") > (b."created_at", b."id");--> statement-breakpoint
+ALTER TABLE "account_cancellations" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
 ALTER TABLE "account_cancellations" ADD CONSTRAINT "account_cancellations_stripe_subscription_id_unique" UNIQUE("stripe_subscription_id");--> statement-breakpoint
 CREATE POLICY "account_cancellations_billing" ON "account_cancellations" AS PERMISSIVE FOR INSERT TO "app_billing" WITH CHECK ((nullif(current_setting('app.scope', true), '') = 'anonymous'));--> statement-breakpoint
```

**Remediation brief**

- **Design intent:** Migrations on staging and production run as `app_migrator` against databases where `FORCE ROW LEVEL SECURITY` is already active on every existing table (`packages/database/test/migration-database.ts`, `0041_user_subscriptions.sql:389-397`). Because no RLS policy on `account_cancellations` admits `app_migrator`, a plain `DELETE` without `NO FORCE ROW LEVEL SECURITY` would match zero rows and the subsequent `ADD CONSTRAINT ... UNIQUE` would still fail. Running `NO FORCE` -> `DELETE` -> `FORCE` -> `ADD CONSTRAINT` inside the migration's single transaction keeps the table locked and leaves RLS forced before commit, retaining the oldest pending cancellation `(created_at, id)` per subscription (the duplicate's job, if already queued, simply finds its `id` gone and exits cleanly).
- **Full surface:**
  - `packages/database/drizzle/0061_pend_account_cancellation.sql:7`
  - `packages/database/test/account-cancellations.test.ts:115-160` (verify the migration test also keeps `FORCE ROW LEVEL SECURITY` enabled and deduplicates duplicate `stripe_subscription_id` rows)
- **Must preserve:**
  - `packages/database/test/account-cancellations.test.ts` (distinct pre-existing pending cancellations stay intact and old-image API/worker operations continue working).
  - `packages/database/test/scopes.test.ts` (forced RLS remains active on `account_cancellations`).
- **Do not touch:** `packages/database/drizzle/meta/0061_snapshot.json` and `packages/database/drizzle/meta/_journal.json` (no schema-structure change beyond deduplicating pre-existing rows before the existing `UNIQUE` constraint).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/migration-0061-duplicate-cancellations.test.ts`

---

### 5. Webhook recording a subscription between `requestAccountCancellation` and `accounts.deleteUser` loses the pending cancellation when `endAccount` fails — MEDIUM

- **Location:** `apps/api/src/app.ts:384-387`
- **Attribution:** pre-existing, untouched — `git show da0b97c9:apps/api/src/app.ts:377-380` already called `await requestAccountCancellation(tx)` before `return accounts.deleteUser(tx)`. This branch narrowed the failure window by adding `billing?.endAccount(...)` after `database.asUser`, so the subscription is now only lost when `endAccount` also fails (for example, a Stripe 500) or the Checkout is older than 48 hours.
- **Real-world trigger:** A user pays a Checkout (`sub_paid`) and clicks "Delete me" (`DELETE /api/me`) just before Stripe's `checkout.session.completed` webhook arrives. `DELETE /api/me` runs `requestAccountCancellation(tx)` (seeing no `user_subscriptions` row yet), then calls `accounts.deleteUser(tx)`, which runs `vault.disconnect` (performing HTTP token revocations against Google while holding the Postgres transaction open). While `vault.disconnect` is waiting on Google, Stripe delivers `checkout.session.completed`: `record_user_subscription` inserts `sub_paid` into `user_subscriptions` (succeeding because the `users` row still exists), commits with `outcome = 'recorded'` (so the webhook does not pend cancellation and answers 200 to Stripe). `deleteUser` then runs `DELETE FROM users`, which cascades and deletes `user_subscriptions` (`sub_paid`). If `endAccount` then hits a Stripe outage (500) and reports failure, `sub_paid` is never canceled or refunded and Stripe will not retry `checkout.session.completed`.

**Evidence** — `apps/api/src/app.ts:383-387`

```ts
    const userId = c.get('user').id
    const { revokedAtGoogle } = await database.asUser(userId, async (tx) => {
      await requestAccountCancellation(tx)
      return accounts.deleteUser(tx)
    })
```

**Failure mode** — Transaction 1 (`web.asUser`) runs `requestAccountCancellation(tx)` (returns `null`), then pauses (as during `vault.disconnect` HTTP revocation). Transaction 2 (`web.asAnonymous`) runs `recordSubscription` for `sub_repro_raced_paid` (`status: 'active'`), which commits and returns `'recorded'`. Transaction 1 then executes `delete from users where id = $1` and commits. `account_cancellations` is `[]`, leaving `sub_repro_raced_paid` unpended.

**Recommended fix** — Run `vault.disconnect` before `requestAccountCancellation` and serialize `requestAccountCancellation` + `DELETE FROM users` against `record_user_subscription` for the same `user_id` using a transaction-scoped advisory lock (`pg_advisory_xact_lock(hashtextextended('user_subscriptions:' || user_id, 0))`) acquired right before `requestAccountCancellation` (after Google HTTP revocations finish, so no lock is held across network calls) and at the start of `record_user_subscription` once `user_key` is resolved (via a `DROP FUNCTION` + `CREATE FUNCTION` migration per `stillstats#51`). Do not use `SELECT ... FOR UPDATE` on `users` from `app_web`, because `users` has no `UPDATE` RLS policy for `app_web` in the `user` scope.

```diff
--- a/packages/accounts/src/accounts.ts
+++ b/packages/accounts/src/accounts.ts
@@ -74,7 +74,10 @@ export interface Accounts {
    * Deletes the scope user, revoking every active connection at Google and requesting every
    * channel's deletion as a user deletion, in the caller's transaction (ADR 0024).
    */
-  deleteUser(tx: Scoped<'user'>): Promise<{ endedChannels: string[]; revokedAtGoogle: boolean }>
+  deleteUser(
+    tx: Scoped<'user'>,
+    beforeDelete?: () => Promise<void>,
+  ): Promise<{ endedChannels: string[]; revokedAtGoogle: boolean }>
 }
@@ -160,7 +163,7 @@ export function createAccounts({ vault }: AccountsOptions): Accounts {
       return { ok: true, revokedAtGoogle }
     },
 
-    async deleteUser(tx) {
+    async deleteUser(tx, beforeDelete) {
       // A channel has one owner and no other member in this epic, so the user is the last member
       // of every channel they hold. Agency members (#7) must leave a channel others hold alone.
       const held = await tx.sql.select({ channelId: memberships.channelId }).from(memberships)
@@ -169,6 +172,7 @@ export function createAccounts({ vault }: AccountsOptions): Accounts {
         const disconnected = await vault.disconnect(tx, channelId, 'user_deletion')
         revokedAtGoogle &&= disconnected.revokedAtGoogle
       }
+      await beforeDelete?.()
       await tx.sql.delete(users).where(eq(users.id, setting('app.user_id')))
       return { endedChannels: held.map(({ channelId }) => channelId), revokedAtGoogle }
     },
```

```diff
--- a/apps/api/src/app.ts
+++ b/apps/api/src/app.ts
@@ -382,9 +382,11 @@ export function createApi({
   signedIn.delete('/me', async (c) => {
     const userId = c.get('user').id
-    const { revokedAtGoogle } = await database.asUser(userId, async (tx) => {
-      await requestAccountCancellation(tx)
-      return accounts.deleteUser(tx)
-    })
+    const { revokedAtGoogle } = await database.asUser(userId, (tx) =>
+      accounts.deleteUser(tx, () => requestAccountCancellation(tx)),
+    )
```

And acquire `pg_advisory_xact_lock(hashtextextended('user_subscriptions:' || user_key, 0))` in both `requestAccountCancellation` (`packages/entitlements/src/entitlements.ts:490`, using `tx.userId`) and `record_user_subscription` (after resolving `user_key` and checking `user_key IS NULL`).

**Remediation brief**

- **Design intent:** Every live subscription for a deleted user must be pended either by `DELETE /api/me` (if recorded before the user row goes) or by the webhook's `'no_user'` path (if recorded after), even when Stripe is unreachable during `endAccount` ("Delete me never needs Stripe"). Because `user_subscriptions` cascades from `users`, `requestAccountCancellation` must read `user_subscriptions` and `DELETE FROM users` atomically with respect to `record_user_subscription` for that `user_id`, without holding a database lock across Google's HTTP token revocations in `vault.disconnect` and without widening `app_web` RLS privileges on `users`. Taking `pg_advisory_xact_lock` on `'user_subscriptions:' || user_id` in both `requestAccountCancellation` (invoked after `vault.disconnect` and immediately before `DELETE FROM users`) and `record_user_subscription` guarantees that a concurrent webhook either commits before `requestAccountCancellation` reads `user_subscriptions` or waits until `DELETE FROM users` commits and receives `'no_user'`.
- **Full surface:**
  - `packages/accounts/src/accounts.ts:77,163-174` (optional `beforeDelete` callback invoked after `vault.disconnect` and before `DELETE FROM users`)
  - `apps/api/src/app.ts:384-387` (pass `() => requestAccountCancellation(tx)` as `beforeDelete`)
  - `packages/entitlements/src/entitlements.ts:490-506` (take `pg_advisory_xact_lock(hashtextextended('user_subscriptions:' || ${tx.userId}, 0))` before selecting from `user_subscriptions`)
  - New migration (or follow-up ticket since pre-existing, untouched): `DROP FUNCTION` + `CREATE FUNCTION record_user_subscription` (per `stillstats#51`) adding `PERFORM pg_advisory_xact_lock(hashtextextended('user_subscriptions:' || user_key, 0));` after `IF user_key IS NULL THEN outcome := 'no_user'; RETURN; END IF;`
  - `packages/database/test/record-user-subscription-migration.test.ts` (update migration deploy-window test if `record_user_subscription` changes)
- **Must preserve:**
  - `apps/api/src/delete-user.test.ts` (every user-deletion and `revokedAtGoogle` test, plus paid user pending cancellation).
  - `packages/database/test/subscriptions.test.ts` and `packages/database/test/record-user-subscription-migration.test.ts`.
  - Google token revocation HTTP calls in `vault.disconnect` must stay outside the advisory lock so slow Google calls do not stall unrelated webhook deliveries for that user.
- **Do not touch:** `packages/database/src/auth.ts` / `users` RLS policies (do not grant `app_web` an `UPDATE` policy on `users`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/delete-me-webhook-race.test.ts`

## Reviewed and Dismissed

- held: Attack 6, delivering `customer.subscription.updated` with `past_due`, `unpaid`, `trialing`, and `paused` after `DELETE /api/me` pended one `account_cancellations` row for each status.
- held: Attack 7, calling `startCheckout` after `endAccount` finished opened a live Checkout session, which matches the documented cross-process contract (`apps/api/src/billing.ts:688`, `README.md:93`) where a paid Checkout is caught and pended by the webhook.
- held: Attack 8, two concurrent `asAnonymous` calls to `pendDeletedAccountCancellation` for the same subscription inserted 1 row in `account_cancellations` and enqueued 1 `cancelAccountSubscription` job and 1 `accountCancellationAlarm` job.
- held: Attack 9, `cancelAndRefund` against a subscription with an earlier `failed` refund carrying `stillstats_cancellation_id` canceled the subscription once and sent 0 refunds, preserving the manual-payout rule in `apps/api/src/routes/stripe-events.ts:171`.
- held: Attack 10, `Billing.endAccount` with a rejecting `pend` callback on a single paid session called `reportFailure` once and resolved without rejecting `DELETE /api/me`.
- held: Attack 11, `Billing.endAccount` paginated past 105 newer Checkout sessions from other users and expired the deleted user's open session on page 2.
- cleared: `apps/api/src/billing.ts:675-683`, a `startCheckout` that loses its `inTurn` slot to `endAccount` observes `mayClose() === false`, expires its newly created session via `closeCheckout(created.id)`, and throws.
- cleared: `apps/api/src/billing.ts:591-599`, `checkoutsOf(userId)` filters locally on `session.metadata?.[userMetadataKey] === userId` without sending `userId` to Stripe, and tip Checkout sessions carry no `stillstats_user_id` metadata so they are never modified.
- cleared: `packages/database/drizzle/0061_pend_account_cancellation.sql:21-44`, `pend_account_cancellation` rejects non-`anonymous` scopes, `NOT NULL` column constraints reject null arguments, `app_billing` receives `INSERT` only on `account_cancellations`, and `CREATE ON SCHEMA public` is revoked from `app_billing` immediately after `ALTER FUNCTION ... OWNER TO app_billing`.

## Verdict

Not ready to merge: 5 confirmed MEDIUM breaks proved by execution (0 CRITICAL, 0 HIGH, 5 MEDIUM, 0 LOW). Findings 1 through 4 were introduced by this branch and are merge blockers; Finding 5 is pre-existing and untouched (narrowed by this branch's `endAccount`) and is also a MEDIUM payment finding on `DELETE /api/me`.

## Remediation — 2026-12-27

| Finding    | Commit                                                                                                      | Proof                                                                                                                                                                                                                                          | Comments added                                                                                 | Verify verdict             |
| ---------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------- |
| 1 (MEDIUM) | `f7eb89de` Ask Stripe whether a deleted account's subscription is live before its refund                    | red→green: tests in `apps/api/src/delete-user-checkout.test.ts`, and `repro/late-active-event-refunds-canceled.test.ts`                                                                                                                        | 9 lines, the doc comments of the webhook's second step and of `pendDeletedAccountCancellation` | fixed, proved by execution |
| 2 (MEDIUM) | `e2115348` The same defect as finding 1 of review 3                                                         | red→green: as there                                                                                                                                                                                                                            | as there                                                                                       | fixed, proved by execution |
| 3 (MEDIUM) | `b02f5f78` Let a deletion through when its subscription is already pended, on top of the lock of `e20e6749` | red→green: two tests in `apps/api/src/delete-user-races.test.ts`, one of two deletions at once and one of a subscription already pended, and `repro/concurrent-delete-me-unique-violation.test.ts`                                             | 3 lines, the doc comment of `requestAccountCancellation`                                       | fixed, proved by execution |
| 4 (MEDIUM) | `a9fe011c` Keep the oldest of a subscription pended twice before migration 0061                             | red→green: a migration test in `packages/database/test/account-cancellations.test.ts`, which also fails without the two statements that lift and restore forced row-level security, and `repro/migration-0061-duplicate-cancellations.test.ts` | 3 lines in the migration                                                                       | fixed, proved by execution |
| 5 (MEDIUM) | `e20e6749` and `fabfc958` Pend a payment recorded while a deletion waits on Google                          | red→green: two tests in `apps/api/src/delete-user-races.test.ts`, on connections that commit, and `repro/delete-me-webhook-race.test.ts`                                                                                                       | 14 lines, the doc comments of the lock and of `deleteUser`, and the test file's limits         | fixed, proved by execution |

The repro of finding 5 waited, inside the deletion, for the webhook to commit. The fix makes the webhook wait for the deletion, so the repro would have waited forever. It now runs both, and pends an event that finds no user as the webhook's second step does.

### Known before this branch, left as it is

- Two deletions at once of a user who holds a channel: the second can still fail in `requestDeletion` ("A deletion request conflicted with no open request"), since the first ended the membership its scope reads the open request through. `packages/retention-engine/src/retention-engine.ts` is the same on `main`. The first deletion stands, so nothing is lost: the second request alone answers 500. LOW, listed in the pull request.

## Approach decisions

- A deletion and an event that records the same user's subscription take turns on a transaction lock, `pg_advisory_xact_lock(hashtext('user_subscriptions'), hashtext(<user id>))`, in the style of the locks on `feedback_messages` and `reach_history`. A row lock cannot do it, since a user with no subscription yet has no row.
- The deletion takes the lock after its last call to Google, so no webhook waits on Google's answer.
- `recordSubscription` takes the lock in a statement of its own, before `record_user_subscription`, whose only caller it is, so the function's reads start after the wait and the migration stays as it was.
