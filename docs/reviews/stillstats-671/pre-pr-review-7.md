# Pre-PR review: stillstats#671 only alert when Stripe names a user the database does not hold

**Branch:** `stillstats-671-unknown-user-alerts-only` vs `origin/main` (merge-base `3124395a2a619b8e46b269b48dc5282dc1530b6b`, `Merge pull request #773 from nick-vogel/stillstats-671-deleted-account-open-checkout`)
**Reviewed at:** HEAD `e75ed48a2fd50a411ffe7076e776aa6b6fad6d4b` (`stillstats#671 only alert when Stripe names a user the database does not hold`) + 0 files with uncommitted changes, 0 untracked files, 10 files total, +72 / -147
**Reviewed against:** `nick-vogel/stillstats#671` (epic), PR #773 (`3124395a`, prior branch context), commit `e75ed48a` message, `docs/reviews/stillstats-671/pre-pr-review-3.md` and `pre-pr-review-4.md` Approach decisions, `docs/adr/0024-pro-in-blocks-of-4-channels-on-the-users-subscription.md`, `CONTEXT.md`, `.claude/rules/`, and global review rules
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon, high) + verify pass

## What was verified and how

| Check                                                                                                                  | Method                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Result                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Toolchain, typecheck, and lint                                                                                         | `ls node_modules/.bin`, `pnpm typecheck`, `pnpm lint`, and `pnpm exec biome check` on the 8 touched TS files                                                                                                                                                                                                                                                                                                                                                        | Passed: all 19 workspace projects typechecked with 0 errors; `pnpm lint` exited 0 (0 errors; 101 pre-existing warnings in unrelated historical `docs/reviews/*/repro/` files); `biome check` on the 8 touched TS files reported 0 issues.                                                                                                                                                                                                |
| Public-repository hygiene                                                                                              | `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                                                                                                                                                                                                                      | Passed: 0 private-term, path, address, or author findings.                                                                                                                                                                                                                                                                                                                                                                               |
| Affected unit and Postgres/FakeStripe integration suites                                                               | `pnpm exec vitest run apps/api/src/delete-user-checkout.test.ts apps/api/src/delete-user-races.test.ts apps/api/src/delete-user.test.ts apps/api/src/subscription-events.test.ts apps/api/src/checkout.test.ts packages/entitlements/ packages/retention-engine/src/subscription-cancellation.test.ts packages/database/test/account-cancellations.test.ts` and `pnpm exec vitest run apps/api/src/subscription-changes.test.ts apps/api/src/stripe-events.test.ts` | Passed: 9 of 9 test files, 190 of 190 tests passed (`delete-user-checkout.test.ts` 12/12, `delete-user-races.test.ts` 4/4, `delete-user.test.ts` 9/9, `subscription-events.test.ts` 32/32, `checkout.test.ts` 44/44, `subscription-cancellation.test.ts` 24/24, `account-cancellations.test.ts` 5/5, `stripe-events.test.ts` 36/36, `subscription-changes.test.ts` 24/24).                                                               |
| Differential check (`3124395a` vs HEAD) on `apps/api/src/routes/stripe-events.ts` and `apps/api/src/routes/billing.ts` | Extracted `3124395a:apps/api/src/routes/stripe-events.ts` and `3124395a:apps/api/src/routes/billing.ts` via `git show` into a temporary folder (`mktemp -d`) and ran both against real Postgres + `FakeStripe`                                                                                                                                                                                                                                                      | Held: on unknown-user live webhook events, base made 1 Stripe `retrieve` call and pended `sub_after_backup`, while HEAD made 0 Stripe calls, pended nothing, and emitted all 3 alerts; on `POST /me/checkout` with mid-flight account deletion, base pended `sub_old_base` with 0 alerts, while HEAD pended nothing and emitted 1 alert; existing-user and `other_subscription` webhook paths matched identically between base and HEAD. |
| Ended and incomplete unknown-user webhook check on HEAD                                                                | Executed `customer.subscription.deleted`, `customer.subscription.updated` (`canceled`, `incomplete_expired`, `unpaid`), and `customer.subscription.created` (`incomplete`) for a missing user against `stripeEventsRoute` + real Postgres                                                                                                                                                                                                                           | Exposed doc imprecision (Finding 2): only `customer.subscription.deleted` was suppressed (0 reports); all four other events returned 200 and emitted `"A paid Stripe subscription names no user"`, matching `README.md:103` and `apps/api/src/routes/stripe-events.ts:113`, while `docs/deploy.md:100` states "one whose event says it has ended never is".                                                                              |
| Phase 4.5 test audit (base-checkout oracle + removal/tautology review)                                                 | Read all new and modified tests in `delete-user-checkout.test.ts`, `delete-user-races.test.ts`, and `subscription-events.test.ts`, and executed the two new scenarios against extracted `$BASE` route files in `mktemp -d`                                                                                                                                                                                                                                          | Held: full `git worktree add` base checkout was not run (non-Claude reviewer constraint: no `git worktree add`), substituted with extracted `$BASE` route differential runs proving both new tests fail on `$BASE`; 0 removal tests and 0 tautology shapes found.                                                                                                                                                                        |
| Full `pnpm test`, `pnpm test:tooling`, `pnpm test:evals`, `pnpm test:browser`, live Stripe                             | Not run                                                                                                                                                                                                                                                                                                                                                                                                                                                             | No web, site, extension, tooling, or eval files changed; live Stripe network calls are stood in by `FakeStripe`.                                                                                                                                                                                                                                                                                                                         |

**Overall:** The code and test changes cleanly implement the intended safety shift: only `DELETE /api/me` cancels and refunds a deleted account's subscription, while the Stripe webhook and `POST /api/me/checkout` now only report `"A paid Stripe subscription names no user"` to GlitchTip and make no Stripe cancellation or lookup on `no_user`. All 190 affected tests, typecheck, lint, `check:private`, and the `$BASE`-vs-HEAD differential checks pass. One confirmed MEDIUM documentation defect remains: `README.md:101` still states that the webhook cancels and refunds a live subscription naming a missing user, and `README.md:93` still says "Both go through the `pend_account_cancellation` function" right after saying the webhook cancels nothing. Fix Finding 1 (and optionally tighten `docs/deploy.md:100` in Finding 2) before opening the PR.

## Approach decisions

- **Only `DELETE /api/me` pends account cancellations (reverses `pre-pr-review-3.md`'s dual-path webhook pending):** Neither `POST /api/stripe/events` (`apps/api/src/routes/stripe-events.ts`) nor `POST /api/me/checkout` (`apps/api/src/routes/billing.ts`) calls `pendDeletedAccountCancellation` on `outcome === 'no_user'`, because a database restored from a backup holds no users who signed up after it. Both report `"A paid Stripe subscription names no user"` with `{ stripeObject }` to GlitchTip only. `DELETE /api/me` continues to pend stored live subscriptions via `requestAccountCancellation` before deleting the user row and recent Checkout Sessions via `billing.endAccount` -> `pendDeletedAccountCancellation` (`pend_account_cancellation`, migration 0061) after.
- **Advisory transaction lock (`lockSubscriptionOf`) and cross-cancellation refund dedupe remain in place:** Carried forward from `pre-pr-review-3.md` and `pre-pr-review-4.md`; `DELETE /api/me` still relies on `lockSubscriptionOf` to serialize `requestAccountCancellation` against concurrent `recordSubscription`, and `createStripeCanceller` still dedupes refunds by `stillstats_cancellation_id` metadata because `endAccount` can pend a subscription again after the first cancellation job has finished.

## Confirmed Issues

### 1. `README.md` still states that the webhook cancels and refunds subscriptions naming a missing user, and that both paths call `pend_account_cancellation` — MEDIUM

- **Location:** `README.md:93`, `README.md:101`
- **Attribution:** Introduced by `e75ed48a` (`stillstats#671 only alert when Stripe names a user the database does not hold`).
  - `git show 3124395a:README.md | grep -o 'Both go through the .pend_account_cancellation.'` shows `Both go through` was written when both `DELETE /api/me` and the webhook called `pendDeletedAccountCancellation`; `e75ed48a` rewrote the preceding sentence on `README.md:93` to say the webhook cancels and refunds nothing, leaving `Both go through` directly contradicting it.
  - `git show 3124395a:README.md | grep -o 'one that names a user no longer there, and that Stripe still shows as live, is cancelled and refunded'` shows `README.md:101` was written in `f7eb89de` (PR #773) and left untouched by `e75ed48a` after `apps/api/src/routes/stripe-events.ts` stopped cancelling on `no_user`.
- **Real-world trigger:** An operator restoring the production database from a backup, or a maintainer working on Stripe webhooks or `#671` follow-ups, reads `README.md` to verify what the webhook does when an event names a missing user. `README.md:101` directly tells them the webhook cancels and refunds any live subscription naming a missing user (and its next sentence, `"So does a live subscription other than a paid user's own..."`, now reads as if a second subscription is also cancelled and refunded rather than only reported). `README.md:93` tells them `"Both go through the pend_account_cancellation function"` directly after describing `DELETE /api/me` and the alert-only webhook. This violates `whole-surface-of-a-change` and `comments-must-be-load-bearing` on a payment-cancellation invariant. Rated MEDIUM (docs drift caps at MEDIUM, and payment-lifecycle documentation with a real operator/maintainer path is never LOW).

**Evidence**

`README.md:93` (excerpt):

```markdown
Only the deletion cancels. A Checkout that is paid all the same, such as when Stripe was down during the deletion, is reported to GlitchTip when its event names a user the database does not hold, and is neither cancelled nor refunded: after a restore from a backup, everyone who signed up after it is such a user (`docs/deploy.md`, "Restoring the database from a backup"). Both go through the `pend_account_cancellation` function (migration 0061), which pends a subscription once at a time and never one that a user's row names.
```

`README.md:101` (excerpt):

```markdown
One that names a user no longer there, or a channel with no owner, reports to GlitchTip with the session's or the subscription's ID only, and one that names a user no longer there, and that Stripe still shows as live, is cancelled and refunded, as an account deletion's is. So does a live subscription other than a paid user's own, such as a second Checkout paid in another tab, which Stripe charges and the user never records.
```

**Failure mode**

- `apps/api/src/routes/stripe-events.ts:103-135` never calls `pendDeletedAccountCancellation` or `billing.isSubscriptionLive` on `outcome === 'no_user'`; it only calls `reporter.report` with `"A paid Stripe subscription names no user"` (when `event.type !== 'customer.subscription.deleted'`).
- `pendDeletedAccountCancellation` (`packages/entitlements/src/entitlements.ts:549`) has only one production caller: `apps/api/src/app.ts:390` inside `DELETE /api/me`'s `billing.endAccount` callback (`git grep -n pendDeletedAccountCancellation -- ':!docs/reviews/'`).
- Both `README.md:93` and `README.md:101` contradict the code and each other, claiming webhook cancellation and dual-path `pend_account_cancellation` usage that `e75ed48a` removed.

**Recommended fix**

At `README.md:93`, replace:

```markdown
Both go through the `pend_account_cancellation` function (migration 0061), which pends a subscription once at a time and never one that a user's row names.
```
with:

```markdown
The deletion's post-deletion pend goes through the `pend_account_cancellation` function (migration 0061), which pends a subscription once at a time and never one that a user's row names.
```

At `README.md:101`, replace:

```markdown
One that names a user no longer there, or a channel with no owner, reports to GlitchTip with the session's or the subscription's ID only, and one that names a user no longer there, and that Stripe still shows as live, is cancelled and refunded, as an account deletion's is. So does a live subscription other than a paid user's own, such as a second Checkout paid in another tab, which Stripe charges and the user never records.
```
with:

```markdown
One that names a user no longer there, or a channel with no owner, reports to GlitchTip with the session's or the subscription's ID only, and cancels and refunds nothing; a live subscription other than a paid user's own, such as a second Checkout paid in another tab, which Stripe charges and the user never records, reports the same way.
```

**Remediation brief**

- **Design intent:** `README.md` is the repository's primary behavioural specification. After `e75ed48a`, only `DELETE /api/me` may cancel and refund a deleted account's subscription (first via `requestAccountCancellation` in the user scope for the stored `user_subscriptions` row, then via `billing.endAccount` -> `pendDeletedAccountCancellation` -> `pend_account_cancellation` in the anonymous scope for Checkouts paid within 48 hours whose events have not landed). `POST /api/stripe/events` and `POST /api/me/checkout` only report `"A paid Stripe subscription names no user"` to GlitchTip on `no_user` and never cancel or refund.
- **Full surface:** `README.md:93`, `README.md:101`. (Verified via repo-wide `git grep` that `docs/deploy.md:100`, `docs/deploy.md:203`, `apps/api/src/billing.ts:689`, `apps/api/src/routes/billing.ts:272`, `apps/api/src/routes/stripe-events.ts:79-80`, `packages/entitlements/src/entitlements.ts:541-547`, and `packages/retention-engine/src/subscription-cancellation.ts:100-101` are already aligned.)
- **Must preserve:** Every other architectural fact in `README.md:93` and `README.md:101` (including migration 0061's idempotent single-pending rule and refusal of any subscription named by a user's row, and that `other_subscription` reports to GlitchTip with no record and no cancellation). Keep em-dashes and private terms out (`pnpm check:private`).
- **Do not touch:** `packages/database/drizzle/0061_pend_account_cancellation.sql:1-4` (already merged to `main` in PR #773 `3124395a`; see Reviewed and Dismissed).
- **Proof:**

  ```sh
  ! grep -n "Both go through the \`pend_account_cancellation\`" README.md \
    && ! grep -n "and that Stripe still shows as live, is cancelled and refunded" README.md \
    && pnpm check:private --range origin/main..HEAD
  ```

  Currently fails (both `grep` commands match on `README.md:93` and `README.md:101`); must exit 0 after the edit.

### 2. Comment hygiene — LOW (aggregated)

- `docs/deploy.md:100` — `A subscription with no event since the restore is not reported yet, and one whose event says it has ended never is.` -> `A subscription with no event since the restore is not reported yet, and a deleted subscription's event (\`customer.subscription.deleted\`) never is.`(Executed check confirmed`apps/api/src/routes/stripe-events.ts:113`suppresses only`event.type === 'customer.subscription.deleted'`; `customer.subscription.updated`with`status: 'canceled'`or`'incomplete_expired'`still emits`"A paid Stripe subscription names no user"`, matching `README.md:103`and`apps/api/src/routes/stripe-events.ts:77`.)

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `apps/api/src/routes/stripe-events.ts:135` (`billing.releaseFinishedRemoval(subscribed.schedule)` still runs when `outcome === 'no_user'`) — pre-existing, untouched; `isFinishedRemoval` (`apps/api/src/billing.ts:388-402`) only releases a Stillstats block-removal schedule whose last phase has already started, which cancels and refunds nothing and only re-enables Customer Portal actions after a completed cut.
- `apps/api/src/routes/billing.ts:264-270` (`proAccountOf(tx)` and the second `recordAll(() => at)` still run after pass 1 already got `no_user`) — `withoutUser` is a `Set<string>`, so pass 2 emits no duplicate alert (verified by `apps/api/src/delete-user-checkout.test.ts:292-312` and our differential harness) and only triggers on the rare mid-checkout account-deletion race.
- `apps/api/src/billing.ts:64,875` (`Billing.isSubscriptionLive` still defined after `stripe-events.ts` stopped calling it for `no_user`) — not dead code; still called at `apps/api/src/routes/stripe-events.ts:130` for `outcome === 'late_other_subscription'` (`stillstats#644`).
- `apps/api/src/routes/billing.ts:251-279` (whether `withoutUser` could report an ended subscription found by `startCheckout`) — cleared: `liveSubscriptionsOf` filters `status !== 'incomplete' && !endedStatuses.includes(status)` and `subscriptionPaidBy` filters `!endedStatuses.includes(subscription.status)`, so `started.subscriptions` never holds an ended subscription.
- `packages/database/drizzle/0061_pend_account_cancellation.sql:1-4` (header comment still mentions the webhook pending cancellations) — migration 0061 is already merged to `main` (`3124395a`) and deployed to staging; shipped migrations are not rewritten in place.
- `packages/retention-engine/src/subscription-cancellation.ts:100-101` (comment stating a deletion finding the subscription at Stripe can pend it again once the first cancellation is done) — verified true: `DELETE /api/me` commits `requestAccountCancellation` before `billing.endAccount` lists Stripe Checkout Sessions, so the worker can finish and delete the first `account_cancellations` row before `endAccount` calls `pendDeletedAccountCancellation`.
- `apps/api/src/delete-user-checkout.test.ts:251-312` (two new/rewritten tests checking `subscriptionsPended` is `[]` and alerts fire) — neither is a removal test or a tautology: both assert positive GlitchTip alert payloads alongside the safety invariant that unknown-user paths do not invoke `pendDeletedAccountCancellation` (which remains live for `DELETE /api/me`), and both were proved red against `$BASE` route code.

## Minor / nits

None.

## Test quality

Tests added/rewritten: 2 (`apps/api/src/delete-user-checkout.test.ts:251-277` and `apps/api/src/delete-user-checkout.test.ts:292-312`) · tests deleted: 5 (removed webhook-cancels-on-no-user tests matching the removed feature) · tests kept/adjusted: 2 (`apps/api/src/delete-user-races.test.ts:161` comment added; `apps/api/src/subscription-events.test.ts:695-708` unneeded Stripe seeding removed) · green against `$BASE` (assert nothing new): 0 (both new tests were proved red against extracted `$BASE` `routes/stripe-events.ts` and `routes/billing.ts` in `mktemp -d`; a full `git worktree add` base checkout was not run per non-Claude reviewer rules) · removal tests: 0 · tautology shapes found: 0.

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:private --range origin/main..HEAD`, and all 9 affected API/entitlements/retention/database suites (190/190 tests) pass on `e75ed48a`. Run the full `pnpm test` suite before the final commit per repo merge rules.
- **Commit hygiene:** Fix Finding 1 (and optionally Finding 2) cleanly; keep `docs/reviews/stillstats-671/pre-pr-review-7.md` in its own review commit if committing review docs.
- **Likely reviewer asks:** Confirming that `README.md` no longer contradicts `docs/deploy.md` on webhook behaviour after a backup restore.

## Verdict

**Not ready to open a PR as-is** (0 CRITICAL, 0 HIGH, 1 MEDIUM, 1 LOW).

**Gate:** Fix Finding 1 (MEDIUM: update `README.md:93` and `README.md:101` to remove the stale webhook-cancellation and dual-path `pend_account_cancellation` claims) before opening the PR. Finding 2 (LOW: tighten `docs/deploy.md:100`'s wording to match `event.type !== 'customer.subscription.deleted'`) can be batched alongside it or left as a minor doc cleanup.

## Remediation — 2026-12-27

| Finding    | Commit                                                                                                                                       | Proof                                                                 | Comments added | Verify verdict             |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | -------------- | -------------------------- |
| 1 (MEDIUM) | `adb74633` The README says the webhook only alerts                                                                                           | the brief's two searches found the sentences before and find none now | 0              | fixed, proved by execution |
| 2 (LOW)    | `d3bc0431` The fix of finding 1 of review 8 makes the sentence in `docs/deploy.md` true: an ended subscription's event is no longer reported | as there                                                              | 0              | fixed                      |
