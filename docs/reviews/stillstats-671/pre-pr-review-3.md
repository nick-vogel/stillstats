# Pre-PR review: stillstats#671 cancel and refund a Checkout paid after its account was deleted

**Branch:** `stillstats-671-deleted-account-open-checkout` vs `origin/main` (merge-base `da0b97c96d6fc0d36c9562df6e1cdcb3e115a276`, `Merge pull request #772 from nick-vogel/stillstats-644-report-a-late-paid-subscription`)
**Reviewed at:** HEAD `2d093559ddad866f6e26f9f405f658a2558b7e33` (`stillstats#671 cancel and refund a Checkout paid after its account was deleted`) + 0 files with uncommitted changes, 0 untracked files at start, 15 files total, +4750 / -18 (of which `packages/database/drizzle/meta/0061_snapshot.json` is 4,150 lines)
**Reviewed against:** `nick-vogel/stillstats#671` (and its sub-issue for cancelling and refunding a Checkout completed after account deletion), commit `2d093559ddad866f6e26f9f405f658a2558b7e33`, `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `row-level-security-tests.md`, `youtube-test-limits.md`), `~/.claude/rules/` (`tests-can-go-red.md`, `measured-claims.md`), `~/.claude/docs/review/rules/`, `CONTEXT.md`, ADR 0022, ADR 0024, and the Approach decisions of `docs/reviews/stillstats-645/` and `docs/reviews/stillstats-646/`
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

The branch closes two halves of the deleted-account Checkout gap: (1) after `DELETE /api/me` deletes the user row and commits any stored-subscription cancellation, `billing.endAccount` lists the last 48 hours of Checkout Sessions without naming the user to Stripe, expires open sessions for that user, and pends cancellations for paid sessions whose events have not landed, bounded by `checkoutWaitMs` (10 seconds); (2) when Stripe delivers a live subscription event for a missing user (`recordSubscription` answering `no_user` with a non-null `userId` and non-ended, non-null `status`), `pendDeletedAccountCancellation` pends the cancellation through the new `pend_account_cancellation` function (`SECURITY DEFINER`, owned by `app_billing`, migration 0061) and enqueues `cancelAccountSubscription` and `accountCancellationAlarm` in the same transaction. Migration 0061 adds a unique constraint on `account_cancellations.stripe_subscription_id` so concurrent or repeated events pend once at a time, and `createStripeCanceller` now treats any refund carrying `stillstats_cancellation_id` metadata as already refunded so a late event after the first cancellation finished never double-refunds.

## What was verified and how

| Check                                                                           | Method                                                                                                                                                                                                                                                                                                     | Result                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Typecheck                                                                       | `pnpm typecheck` (`pnpm -r typecheck`)                                                                                                                                                                                                                                                                     | Passed across all 19 workspace packages.                                                                                                                                                                                                                                                                                                                                                                                                     |
| Lint                                                                            | `pnpm lint` (`biome check . && node lint/test-limits.mjs`) and targeted `pnpm exec biome check` on all 10 changed TS files                                                                                                                                                                                 | Passed (0 errors; 0 warnings on changed files; 101 pre-existing warnings and 3 infos in untouched files).                                                                                                                                                                                                                                                                                                                                    |
| Public-repo guard                                                               | `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                                    | Passed both with the local private terms list.                                                                                                                                                                                                                                                                                                                                                                                               |
| Changed and adjacent billing/deletion suites                                    | `pnpm exec vitest run` on `apps/api/src/{delete-user-checkout,stripe-events,subscription-events,subscription-changes,delete-user,billing-settings}.test.ts`, `packages/database/test/{account-cancellations,subscriptions}.test.ts`, and `packages/retention-engine/src/subscription-cancellation.test.ts` | Passed (9 files, 228 tests).                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Package suites (`database`, `entitlements`, `retention-engine`, `checkout`)     | `pnpm exec vitest run packages/database packages/entitlements packages/retention-engine apps/api/src/checkout.test.ts`                                                                                                                                                                                     | Passed (37 files, 398 tests, including `migrations.test.ts`, `roles.test.ts`, `open.test.ts`, and `account-cancellations.test.ts` in real Postgres).                                                                                                                                                                                                                                                                                         |
| Full `apps/api` suite                                                           | `pnpm exec vitest run apps/api`                                                                                                                                                                                                                                                                            | Passed (65 files, 1,645 passed, 1 expected fail, 0 failed).                                                                                                                                                                                                                                                                                                                                                                                  |
| Drizzle snapshot and journal integrity                                          | Node check comparing `0060_snapshot.json` and `0061_snapshot.json`, plus `packages/database/test/migrations.test.ts`                                                                                                                                                                                       | Chain intact (`0060.id === 0061.prevId`); only `public.account_cancellations` changed (`account_cancellations_stripe_subscription_id_unique` and `account_cancellations_billing`); `generateMigration` delta is empty.                                                                                                                                                                                                                       |
| Phase 4.5 `$BASE` oracle & differential check on `subscription-cancellation.ts` | Extracted `da0b97c9:packages/retention-engine/src/subscription-cancellation.ts` into `mktemp -d` and ran HEAD vs `$BASE` against `startFakeStripe`                                                                                                                                                         | New test failed red at `$BASE` (`['467', '233']` instead of `['467']`). Differential check byte-identical on same-`cancellationId` retry (`['467']`), manual partial refund (`['200']`), and failed manual refund (`['467']`). Full Postgres `$BASE` worktree run for API/DB tests was not executed because Gemini runs stay out of `git worktree add`; `$BASE` behaviour for each of the 17 API/DB tests is analysed in Test quality below. |
| Adversarial probes on `endAccount`                                              | Executed 5 probes against `createBilling` + `startFakeStripe` (multi-session partial failures, in-flight `startCheckout` + `endAccount`, hanging `startCheckout` > `checkoutWaitMs` + `endAccount`, hanging `endAccount` rejecting after timeout)                                                          | Proved Finding 1 (repro preserved at `docs/reviews/stillstats-671/repro/end-account-partial-failure.mjs`); concurrency and timeout probes held cleanly.                                                                                                                                                                                                                                                                                      |
| Stripe API grounding                                                            | Checked `docs.stripe.com` (Checkout Session 24-hour expiration window, `POST /v1/checkout/sessions/:id/expire`, `GET /v1/checkout/sessions` with `expand[]=data.subscription`)                                                                                                                             | Confirmed 48-hour list window covers every open session (max 24h lifetime) and recent completions; `expand: ['data.subscription']` expands each listed session's subscription.                                                                                                                                                                                                                                                               |
| Full `pnpm test`, `pnpm test:tooling`, `pnpm test:browser`, live Stripe         | Not run                                                                                                                                                                                                                                                                                                    | No web/site/extension/tooling files changed; no live Stripe network access in review (fake Stripe stands in).                                                                                                                                                                                                                                                                                                                                |

**Overall:** The core design is solid: migration 0061 enforces minimal `app_billing` privileges and deploy-window compatibility, `inTurn` coordinates concurrent checkouts with account deletion without leaking user IDs to Stripe search, and the canceller prevents double refunds across repeated cancellations. One confirmed MEDIUM defect was proved by execution: `endAccount` aborts its session loop on the first session error, skipping remaining open or paid sessions for that user. One LOW comment-wrapping nit was also found. Fix Finding 1 before opening the PR.

## Approach decisions

- **Stateless Checkout cleanup on deletion (no user ID sent to Stripe):** `DELETE /api/me` runs `billing.endAccount` after committing the user deletion, listing the last 48 hours of Checkout Sessions (`checkoutsOf`) and filtering in-process by `metadata.stillstats_user_id` so an account that never opened Checkout is never named to Stripe (matching `privacy.html` and `stillstats#645`'s `checkoutsOf`).
- **Dual-path idempotent pending (`pend_account_cancellation`, migration 0061):** Both `endAccount` and `recordSubscription` (on `no_user` with a non-null `userId` and a live non-null status) pend cancellations via `pend_account_cancellation`, a `SECURITY DEFINER` function owned by `app_billing` in the `anonymous` scope backed by `UNIQUE(stripe_subscription_id)` on `account_cancellations`, and enqueue the cancellation and alarm jobs in the same transaction.
- **Cross-cancellation refund dedupe:** `createStripeCanceller` returns without refunding whenever any refund on the period invoice's PaymentIntent carries `stillstats_cancellation_id` metadata, regardless of whether it came from the same or an earlier cancellation job, mirroring `stillstats#646`'s paginated metadata scan.

## Confirmed Issues

### 1. `endAccount` aborts remaining Checkout sessions when one session fails — MEDIUM

- **Location:** `apps/api/src/billing.ts:690-699`
- **Attribution:** Introduced in `2d093559` (`stillstats#671 cancel and refund a Checkout paid after its account was deleted`). `git show da0b97c9:apps/api/src/billing.ts | grep -n endAccount` returns nothing; `git log --oneline --reverse -S'endAccount' da0b97c9..HEAD` shows `2d093559` alone.
- **Real-world trigger:** During a rolling deploy with two API processes (the scenario noted at `apps/api/src/billing.ts:688-689`), or after a partial `startCheckout` failure leaves a newly created session unclosed alongside a completed one, a user can hold two actionable Checkout Sessions in the 48-hour list (for example, a newer `open` session and an older `complete` session whose webhook has not landed, or vice versa). When the user clicks "Delete me", if `closeCheckout` fails transiently on the newer open session (Stripe 500 on expire) or `pend` fails transiently on the newer paid session (Postgres error), the loop aborts immediately and leaves the older session unpended or still open and payable on Stripe. Touches payments on a real deploy/user path, so rated MEDIUM rather than LOW (webhook remains the backstop if a skipped session is paid or its event arrives later, so not HIGH).

**Evidence**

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

**Failure mode**

Executed with `node --test docs/reviews/stillstats-671/repro/end-account-partial-failure.mjs`:

1. User has an older completed Checkout (`sub_paid_older`) and a newer open Checkout. Failing expiry (`stripe.failCheckoutExpiries(500)`) causes `closeCheckout` on the newer open session to reject, exiting the loop before `pend('sub_paid_older')` runs: `pended` is `[]` instead of `['sub_paid_older']`, even though `sub_paid_older` was already returned in memory by `checkoutsOf` and `pend` needs only Postgres.
2. User has an older open Checkout and a newer completed Checkout (`sub_paid_newer`). Failing `pend('sub_paid_newer')` with a database error exits the loop before `closeCheckout` runs on the older open session: `stripe.completeCheckout(olderOpen, 'sub_late_pay')` still returns `true` (session left open and payable), even though Stripe is healthy.

**Recommended fix**

```diff
     async endAccount(userId, pend, reportFailure) {
       // In turn, so a Checkout this process is still opening for the user is closed too. One another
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
     },
```

**Remediation brief**

- **Design intent:** `endAccount` runs after `DELETE /api/me` has committed the user's deletion. Its job is best-effort cleanup of every Checkout Session belonging to the user in the last 48 hours: expiring each open session so it cannot be paid and pending each already-paid live subscription whose webhook has not landed, serialized with `startCheckout` through `inTurn(userId, ...)` and bounded on the HTTP response by `checkoutWaitMs`. One session's failure (a Stripe error on `closeCheckout` or a database error on `pend`) must be reported through `reportFailure` without preventing the remaining sessions in the already-fetched list from being closed or pended. If `checkoutsOf` itself fails, or if every session fails, the error(s) still surface to `reportFailure`, the already-committed deletion still answers 200 and signs the user out, and Stripe's webhook (`recordSubscription` on `no_user`) remains the backstop.
- **Full surface:**
  - `apps/api/src/billing.ts:687-700` (`endAccount` loop isolation).
  - `apps/api/src/delete-user-checkout.test.ts` (add regression tests covering per-session failure in both directions: open-session expiry failure still pends an older paid session and reports the Stripe error; paid-session `pend` failure still closes an older open session and reports the error).
  - Checked all other callers of `endAccount`: `apps/api/src/app.ts:388-397` is the only call site and needs no signature change.
- **Must preserve:**
  - `inTurn(userId, ...)` serialization with `startCheckout` (so an in-flight `startCheckout` on the same process still finishes and gets closed, or loses `mayClose()` and closes its own session).
  - `Promise.race([ended, delay(checkoutWaitMs, undefined, { ref: false })])` so a hanging Stripe does not block `DELETE /api/me` past `checkoutWaitMs` and late rejections still go to `reportFailure` with no unhandled rejection.
  - `checkoutsOf(userId)` staying outside the per-session `try` so a list failure reports once through `.catch(reportFailure)`.
  - Existing suites: `apps/api/src/delete-user-checkout.test.ts` (13 tests), `apps/api/src/checkout.test.ts` (44 tests), `apps/api/src/delete-user.test.ts` (9 tests).
- **Do not touch:** `startCheckout` (`apps/api/src/billing.ts:637-686`) intentionally aborts on a session failure because it must not return a new Checkout URL while another open session could not be closed (see Reviewed and Dismissed). Do not change `apps/api/src/app.ts:394`'s report message string (`"A deleted account's Checkouts could not be closed at Stripe"`), which `README.md:93` and `apps/api/src/delete-user-checkout.test.ts:163` pin.
- **Proof:** `node --test docs/reviews/stillstats-671/repro/end-account-partial-failure.mjs` (currently fails 2/2; must pass 2/2 after the fix), followed by `pnpm exec vitest run apps/api/src/delete-user-checkout.test.ts apps/api/src/checkout.test.ts apps/api/src/delete-user.test.ts`.

### 2. Comment hygiene — LOW

- `packages/database/src/retention.ts:136` — 191-character unwrapped JSDoc line (`* time. The row exists only while the cancellation is pending: the system scope's cancellation job deletes it once Stripe accepts the cancellation and the refund, so no Stripe id outlives a`) → rewrap to ~100 columns to match the surrounding JSDoc lines (`:130-137`).

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **In-flight `startCheckout` racing with `DELETE /api/me` (`endAccount`)** - Cleared by execution (Probes C and D). `inTurn(userId, ...)` serializes both: when `startCheckout` finishes within `checkoutWaitMs`, `endAccount` runs immediately after and expires the new session (`cs3State: 'expired'`); when `startCheckout` hangs past `checkoutWaitMs`, `endAccount` takes over `running`, `startCheckout` sees `mayClose() === false`, expires `created.id` itself, and throws. A `startCheckout` running in a second process or entering `inTurn` after `endAccount` finished is covered by the webhook's `no_user` pending path.
- **Late failure of `endAccount` after `checkoutWaitMs` timeout causing an unhandled rejection** - Cleared by execution (Probe E). `.catch(reportFailure)` is attached to `inTurn(...)` before `Promise.race`, so a rejection after the 10-second timeout reports through `reportFailure` with no unhandled rejection.
- **Race between `requestAccountCancellation` and a webhook arriving during `accounts.deleteUser` (while Google token revocation runs)** - Cleared. If a webhook inserts `user_subscriptions` after `requestAccountCancellation` read zero rows and before `DELETE FROM users` cascades it, `endAccount` runs right after the transaction commits, sees the completed session in the last 48 hours, and pends the cancellation (and any later webhook event also hits `no_user` and pends it).
- **Double cancellation or double refund when `requestAccountCancellation` finishes before `endAccount` or a late webhook arrives** - Cleared by execution. While the first row is pending, `UNIQUE(stripe_subscription_id)` + `ON CONFLICT DO NOTHING` in `pend_account_cancellation` suppresses duplicates. Once the first cancellation finishes and deletes its row, a second pending job sees `subscription.status === 'canceled'` (no second cancel) and `refund.metadata?.[cancellationMetadataKey]` truthy (no second refund).
- **Skipping re-refund when an earlier cancellation's refund has `status: 'failed'`** - Cleared. Matches `$BASE`'s same-`cancellationId` behaviour and `receiveRefund`'s design (`apps/api/src/routes/stripe-events.ts:169-174`): a failed refund is reported via `refund.failed` for out-of-band payout rather than retried automatically on a closed card.
- **Live user's subscription pended by `pend_account_cancellation`** - Cleared. Both callers invoke it only after the user is deleted (`endAccount` after `deleteUser` commits; `recordSubscription` only on `outcome === 'no_user'`), and `pend_account_cancellation` also guards with `IF EXISTS (SELECT 1 FROM user_subscriptions WHERE stripe_subscription_id = subscription) THEN RETURN false; END IF;`.
- **Pre-blocks channel-keyed subscription (`legacyChannelId`, `userId === null`) on `no_user` not pended** - Cleared. Per ADR 0024, disconnecting a channel frees its slot and does not cancel a subscription that still pays for the owner's other channels; `userId !== null` in `packages/entitlements/src/entitlements.ts:623` prevents cancelling a live owner's subscription and is tested at `apps/api/src/delete-user-checkout.test.ts:247`.
- **`status: 'incomplete'` subscription events (`status === null`) not pended on `no_user`** - Cleared. An `incomplete` subscription has not been paid yet; if it expires (`incomplete_expired`) nothing is charged, and if payment succeeds Stripe sends `checkout.session.completed` and `customer.subscription.updated` (`active`), which pend cancellation.
- **Anonymous scope / `app_billing` privilege boundary in migration 0061** - Cleared. `app_billing` receives only `INSERT` (no `SELECT`/`UPDATE`/`DELETE`) on `account_cancellations`, scoped to `anonymous`; `CREATE` on `public` is revoked immediately after `ALTER FUNCTION ... OWNER TO app_billing` (verified by `roles.test.ts`); `account-cancellations.test.ts` proves in real Postgres that all other scopes are refused and `app_web` in `anonymous` scope can neither read nor insert rows directly.
- **`startCheckout` aborting on `closeCheckout` failure** - Cleared. Unlike `endAccount` (post-deletion best-effort cleanup), `startCheckout` must fail the request rather than hand out a second open Checkout URL when closing an older open session failed.
- **Concurrent double `DELETE /api/me` hitting `account_cancellations_stripe_subscription_id_unique`** - Cleared. Before 0061, two concurrent `DELETE /api/me` requests for a paid user could insert two duplicate rows into `account_cancellations`; with 0061, the first commits and deletes the user while the second fails on the unique constraint and rolls back without creating a duplicate pending row.
- **Deploy-window gap while new API runs alongside old worker** - Cleared. Only a late active event arriving in the brief seconds after the old worker already finished and deleted the first cancellation row and before the new worker starts could see the old `=== cancellationId` check; normal migration compatibility (old API inserting and old worker selecting/deleting after 0061) is proved in `account-cancellations.test.ts:138`.
- **`docs/deploy.md` restricted key permissions** - Cleared. `endAccount` uses only `GET /v1/checkout/sessions`, `POST /v1/checkout/sessions/:id/expire`, and `GET /v1/checkout/sessions/:id`, all already covered by "write on Checkout Sessions" in `docs/deploy.md:174`.
- **Em-dashes and private terms** - Cleared. `git diff` adds 0 em-dashes and passes `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`.

## Minor / nits

- `apps/api/src/app.ts:394`: When `pend` (Postgres) fails inside `endAccount`, `reportFailure` logs `"A deleted account's Checkouts could not be closed at Stripe"`, which names Stripe even though the attached `error` is a database error. The attached `error` still identifies the real cause, so this is cosmetic.
- `apps/api/src/delete-user-checkout.test.ts:147`: `expect(stripe.requests).toMatchObject([{ method: 'GET', path: '/v1/checkout/sessions' }])` asserts the path (not the query string), which proves no `/v1/subscriptions/search` call was made, though `fake-stripe` does not record query parameters on `stripe.requests`.

## Test quality

Tests added: 18 (13 in `apps/api/src/delete-user-checkout.test.ts`, 4 in `packages/database/test/account-cancellations.test.ts`, 1 in `packages/retention-engine/src/subscription-cancellation.test.ts`) · tautology shapes found: 0 · removal tests: 0.

- **Executed against `$BASE` (`da0b97c9`):** `packages/retention-engine/src/subscription-cancellation.test.ts:513` (`a second cancellation of a subscription the first one refunded refunds nothing more (stillstats#671)`) failed red on `$BASE` with `['467', '233']` instead of `['467']`.
- **Expected red at `$BASE` by inspection (full `$BASE` Postgres worktree not created per Gemini runner rule):**
  - `apps/api/src/delete-user-checkout.test.ts`: 7 of 13 cases fail red on assertions at `$BASE` (`:81` open checkout stays payable, `:99` paid-meanwhile not pended, `:118` case `whose events have not landed` not pended, `:142` `stripe.requests` is `[]`, `:151` `reports` is `[]`, `:169` `/expire` never called, `:189` webhook `no_user` pends nothing).
  - `packages/database/test/account-cancellations.test.ts`: all 4 tests target migration 0061 (`pend_account_cancellation` and the 0060->0061 upgrade); every assertion directly tests real Postgres rows, RLS policies, and scope refusals against seeded rows (satisfying `.claude/rules/row-level-security-tests.md`).
- **Expected green at `$BASE` as intentional non-regression boundary guards (6 of 13 in `delete-user-checkout.test.ts`):**
  - `:118` case `the webhook recorded`: passes at `$BASE` because `endAccount` did not exist there; on HEAD it guards that `endAccount` + `requestAccountCancellation` do not double-pend.
  - `:218` (4 `test.for` cases: `incomplete`, `deleted`, `updated -> canceled`, `updated -> incomplete_expired`) and `:247` (`one made before blocks, whose channel is gone`): pass at `$BASE` because `recordSubscription` never pended on `no_user`; on HEAD each guards one clause of `userId !== null && status !== null && !endedStatuses.includes(status)` in `packages/entitlements/src/entitlements.ts:621-628` and turns red if its clause is removed.
- **Coverage gap (tied to Finding 1):** No test in `apps/api/src/delete-user-checkout.test.ts` yet exercises a per-session failure inside `endAccount` (either `closeCheckout` failing on one session with another paid session present, or `pend` failing on one paid session with another open session present). Adding those tests is part of Finding 1's remediation brief.

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm lint` (0 errors; 0 warnings on changed files), `pnpm check:private` (working tree and `--range origin/main..HEAD`), `packages/database`, `packages/entitlements`, `packages/retention-engine`, and `apps/api` (102 files / 2,043 tests across those packages) all pass on HEAD.
- **Commit hygiene:** Working tree had 0 uncommitted changes and 0 untracked files at start; commit `2d093559` is clean. Commit this review doc (and its repro script) as `stillstats#671 pre-PR review 3`, then remediate Finding 1 before opening the PR.
- **Likely reviewer asks:** Why `endAccount` lists 48 hours of sessions instead of searching by `stillstats_user_id` (privacy contract in `privacy.html`: Stripe must not hear an account ID that never opened Checkout, already documented at `delete-user-checkout.test.ts:139` and `README.md:93`), and whether staging and production share a Stripe sandbox (`docs/deploy.md:199` now warns against sharing one sandbox because unknown users' live subscriptions are auto-cancelled and refunded).

## Verdict

**Not ready to open a PR yet.** Fix Finding 1 (MEDIUM, `endAccount` aborting remaining Checkout sessions on the first session error) with its regression tests before opening the PR. Finding 2 (LOW, comment wrapping) can land alongside it or be left.

## Remediation — 2026-12-27

| Finding    | Commit                                                                 | Proof                                                                                                                                                                                                                 | Comments added                                              | Verify verdict                                |
| ---------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------- |
| 1 (MEDIUM) | `e2115348` Close or pend each Checkout of a deleted account on its own | red→green: two tests in `apps/api/src/delete-user-checkout.test.ts`, one with a newer open Checkout that fails to close and one with a newer paid one that fails to pend, and `repro/end-account-partial-failure.mjs` | 6 lines, the doc comment of `endAccount` and the tests' own | fixed, proved by execution                    |
| 2 (LOW)    | none                                                                   | none                                                                                                                                                                                                                  | 0                                                           | left as it is, and listed in the pull request |
