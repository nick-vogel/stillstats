# Pre-PR review: stillstats#643 late events of an old subscription (adversarial)

**Branch:** `stillstats-643-late-events-of-an-old-subscription` vs `origin/main` (merge-base `af4da4cc`, "Merge pull request #770 from nick-vogel/stillstats-645-one-open-checkout")
**Reviewed at:** HEAD `a1472a2a` (stillstats#643 pre-PR review 1), 0 files with uncommitted changes, 11 files total, +4999 / −2
**Reviewed against:** nick-vogel/stillstats#643 (its three Done-when criteria), `AGENTS.md`, `.claude/rules/`, `README.md:101` and `:103`, `docs/deploy.md:126`
**Date:** 2026-12-27
**Reviewer:** Claude Opus 5.5 (effort as dispatched), adversarial pass

The one behaviour change is `packages/database/drizzle/0059_older_other_subscription_event.sql:112`: an event of another subscription replaces a stored row that is not paid only when `event_created >= stored.updated_at`, for every status, where 0048 compared times only for a stored `incomplete` row. The rest of the body is 0048's, byte for byte (diffed), and the function is dropped and created rather than replaced.

## What was verified and how

| Check                                                                                                          | Method                                                                                                                                                                          | Result                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Setup: the branch's database suites                                                                            | `pnpm exec vitest run packages/database/test/subscriptions.test.ts packages/database/test/record-user-subscription-migration.test.ts packages/database/test/migrations.test.ts` | 80 passed                                                                                                                                                    |
| Setup: the API callers of `record_user_subscription`                                                           | `pnpm exec vitest run apps/api/src/checkout.test.ts apps/api/src/subscription-events.test.ts apps/api/src/add-block.test.ts`                                                    | 103 passed                                                                                                                                                   |
| Done-when 1: the new test fails on the code before the fix                                                     | The branch's `subscriptions.test.ts`, copied into `repro/` with a `beforeAll` that put 0048's body back as admin, run with `-t "stillstats#643"`; scratch copy deleted          | Held: both `canceled` and `unpaid` cases fail on 0048 (`recorded`, expected `unchanged`); the same-second test passes on 0048, as a preservation test should |
| Break: a live subscription read from Stripe at Checkout, older than the stored ended one, at the database seam | Scratch harness test: B stored and canceled at T5, C live since before T5, C's snapshot sent stamped at C's creation; run on HEAD, then on 0048's body                          | Broke on HEAD (row stays `sub_b canceled`), passes on 0048. Superseded by the API repro below and deleted                                                    |
| Break: the same at the API seam                                                                                | `docs/reviews/stillstats-643/repro/checkout-live-other-subscription.test.ts`, through `POST /api/me/checkout` on the fake Stripe; run on HEAD, then on 0048's body              | **Broke** on HEAD (409 answered, row stays `sub_b canceled`); passes on 0048 → Finding 1                                                                     |
| Older `active` event of A after B ended `incomplete_expired`                                                   | Scratch harness test                                                                                                                                                            | Held: `unchanged`, purge date kept                                                                                                                           |
| Older `past_due` event of A after B canceled                                                                   | Scratch harness test                                                                                                                                                            | Held: `unchanged`, purge date kept                                                                                                                           |
| Older `unpaid` event of A with its own purge date after B canceled                                             | Scratch harness test                                                                                                                                                            | Held: `unchanged`, B's purge date kept                                                                                                                       |
| New B's created event (incomplete) and a stale A event, in both orders                                         | Scratch harness test                                                                                                                                                            | Held: `sub_b incomplete` either way                                                                                                                          |
| New C after an ended row: its Checkout lands before its older created event                                    | Scratch harness test                                                                                                                                                            | Held: C `active`, period end filled, channel Pro, purge cleared                                                                                              |
| The CREATE OR REPLACE guard in `migrations.test.ts:64`                                                         | Node script on its regex and stripper: plain, schema-qualified, quoted, split over lines, `_payment` suffix, line and block comments, DROP + CREATE; and the 0059 file itself   | Held: 8 of 8 as intended, 0059 not flagged                                                                                                                   |

**Overall:** the fix does what the ticket asks: an older event of an ended subscription no longer revives the account, and a genuinely new subscription still replaces an ended one. One break: widening time ordering to every non-paid row also refuses the API's own snapshot of a live subscription read from Stripe at Checkout, which is stamped at that subscription's creation, so a user paying for a second, older subscription stays Free. It is a MEDIUM merge blocker, fixed in the API's Checkout route.

## Confirmed Issues

### 1. A live paid subscription found at Checkout is no longer recorded when the row holds a newer ended one, so the user pays and stays Free — MEDIUM

- **Location:** `apps/api/src/routes/billing.ts:248-254` (the stamp), made a refusal by `packages/database/drizzle/0059_older_other_subscription_event.sql:110-112`
- **Attribution:** Introduced. 0048 let another subscription replace any stored row that was not paid and not `incomplete` whatever its time (`git show af4da4cc:packages/database/drizzle/0048_unpick_over_capacity_picks.sql`, the line `AND (stored.status <> 'incomplete' OR event_created >= stored.updated_at) THEN`); 0059 drops the status clause (`61bf872f`, "stillstats#643 Ignore older events of another subscription on ended rows"). The API repro passes with 0048's body swapped in and fails on HEAD.
- **Real-world trigger:** a user holds two live Stillstats subscriptions, B (stored) and C (answered `other_subscription`), from a second Checkout paid in another tab before stillstats#645 (README.md:101 names that path: "Stripe charges and the user never records"). They cancel B in the Customer Portal, which opens on B's customer. The row turns `canceled`, their channels turn Free, and C keeps billing. Settings then offers Subscribe (`canSubscribe`, since the stored subscription ended). The click finds C live in Stripe, answers 409 `already_subscribed` as designed, and records C stamped at C's creation, which is older than B's cancel, so `record_user_subscription` answers `unchanged`. The user stays Free and sees no error, while Stripe bills C, until C's next event: its renewal, up to a month or a year away. MEDIUM, capped (money, rare path): upgrade to HIGH if any production user holds two live subscriptions. To check, look in GlitchTip for "A second Stripe subscription names a paid user", or search Stripe subscriptions by `metadata['stillstats_user_id']` for a user with more than one live.

**Evidence**

```ts
// apps/api/src/routes/billing.ts:248-254
    // Paid, and its event has not landed: recorded now, as an add of a block is, so Settings shows
    // Pro when it reads again. Stamped at the subscription's own creation, which no event of it is
    // older than, so the webhook's events still land after it.
    for (const subscription of started.subscriptions) {
      const fields = subscriptionSnapshotOf(subscription, new Date(subscription.created * 1000))
      if (fields) await database.asAnonymous((tx) => recordSubscription(tx, fields))
    }
```
```sql
-- 0059:110-112
    ELSIF NOT was_paid
      AND subscription_status IS DISTINCT FROM 'canceled'
      AND event_created >= stored.updated_at THEN
```

**Failure mode:** stored row `sub_b canceled`, `updated_at` = B's cancel (T−1 day). Stripe lists `sub_c` active, created at T−10 days. `POST /api/me/checkout {"plan":"monthly"}` → 409 `already_subscribed`, and the row is still `sub_b canceled` (the repro's assertion: expected `[{ subscription: 'sub_c', status: 'active' }]`, received `[{ subscription: 'sub_b', status: 'canceled' }]`). With 0048's body the same run records `sub_c active`. README.md:101 promises "When Stripe holds a live one, whose event has not landed, the API records it at once".

**Recommended fix:** stamp the Checkout snapshot as the add of a block stamps its own (`apps/api/src/routes/billing.ts:332-338`): with the API's clock floored to the second, inside the anonymous transaction. Then rewrite the comment above the loop to state the new stamp and why (see Design intent).

```diff
-    // Paid, and its event has not landed: recorded now, as an add of a block is, so Settings shows
-    // Pro when it reads again. Stamped at the subscription's own creation, which no event of it is
-    // older than, so the webhook's events still land after it.
     for (const subscription of started.subscriptions) {
-      const fields = subscriptionSnapshotOf(subscription, new Date(subscription.created * 1000))
-      if (fields) await database.asAnonymous((tx) => recordSubscription(tx, fields))
+      await database.asAnonymous(async (tx) => {
+        const at = new Date(Math.floor(tx.now.getTime() / 1000) * 1000)
+        const fields = subscriptionSnapshotOf(subscription, at)
+        if (fields) await recordSubscription(tx, fields)
+      })
     }
```

**Remediation brief**

- **Design intent:** `record_user_subscription` orders Stripe's unordered events by `updated_at`, and after 0059 another subscription replaces a non-paid row only with an event no older than it. The database cannot tell a stale event of a dead subscription from a live one by its time, and the ticket's fix rightly sides with time. The Checkout snapshot is different: it is read from Stripe's current state, so it is true as of the read, and a stamp at the read is its honest time. A stamp at the subscription's creation was harmless under 0048 only because time ordering then applied to the same subscription and to `incomplete` rows. The comment above the loop must say the snapshot is stamped at the API's clock, floored to the second as Stripe stamps its events, so that it replaces a newer ended subscription the row holds, and so that the subscription's own earlier events read as older and take nothing back.
- **Full surface:** `apps/api/src/routes/billing.ts:248-254` (the stamp and its comment). `apps/api/src/checkout.test.ts`: a new test in the `seam 1: two open Checkouts never leave a user with two subscriptions (stillstats#645)` describe, beside the test at `:468`, carrying over the repro's setup and assertions (it uses the file's `opened(web, clock)` helper in place of the repro's own `startApi` and `signIn` calls). `README.md:101`: the sentence "When Stripe holds a live one, whose event has not landed, the API records it at once" gains ", stamped with the API's clock floored to the second, so it replaces a newer ended subscription the row holds", matching the add-block sentence's wording later in the same paragraph. No database change.
- **Must preserve:** the 409 `already_subscribed` answer and the closing of the new session (`checkout.test.ts:151`, `:370`, the `test.for` at `:392`, `:468`). A snapshot with no row inserts it (`:370`, `:468`). `subscriptionSnapshotOf` answering null for a subscription no Stillstats Checkout made still records nothing (the `if (fields)` stays inside the transaction). Each subscription in `started.subscriptions` is recorded in its own transaction, as now. The add-block stamp at `billing.ts:338` is the precedent, unchanged.
- **The fix's own failure:** a change Stripe makes to C within the same second as the stamp, or within any lead the API host's clock has over Stripe's, reads as older than the stamp and only fills nulls. A cancel of C in that window would leave the row `active` with no later event to correct it. The add of a block accepts the same window (`billing.ts:332-335`). The window is the user canceling C at the very second they click Subscribe, and C usually sits on a customer the Portal does not open. A webhook-only heal stays as narrow as 0059 makes it: C's events retried from before B's cancel are refused, and C's next event after it (its renewal) records it.
- **Do not touch:** the `event_created >= stored.updated_at` clause of 0059 (`0059_older_other_subscription_event.sql:112`). It is the ticket's fix, and loosening it for live-looking statuses brings back the bug, since a stale `active` event of a dead subscription looks the same (see the dismissed "same-second" and "unpaid before canceled" lines).
- **Remediation scope (added by the session that runs the gates, not by the reviewer):** the recommended diff turns red a test it does not name, `checkout.test.ts` "the late events of a Checkout recorded that way still land, a cancellation from before the second press included" (stillstats#645, held on purpose). So keep the stamp at the subscription's creation as the first try, and stamp later only where that one cannot land. After the loop, read in the user's scope whether they now hold a live subscription (`proAccountOf(tx).subscribed`, as `checkoutCheck` does). When they do not, the row is an ended subscription's that is newer, so record the same subscriptions once more, stamped at the time the route's own check read before Stripe was asked, floored to the second. That time is no later than Stripe's answer, so a change at Stripe after it still lands. The first test is the repro's case. Add one where the live subscription is canceled at Stripe right after the press: its event, created in the same second as that stamp, still ends it. Keep every existing test as it is. `README.md:101` says this in one sentence. This note replaces the diff above and the "stamped at the read" wording of the design intent, and nothing else in the brief.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-643/repro/vitest.config.ts --root .` fails now at the stored-row assertion (`sub_b canceled`), and must pass after the fix: the row then holds `sub_c active`, and the entitlements answer `canSubscribe: false, canManage: true, blocks: 1`. The new test in `checkout.test.ts` must fail the same way with the stamp put back to `subscription.created`.

## Reviewed and Dismissed

- held: Done-when 1, the branch's two `stillstats#643` tests fail against 0048's body and pass on HEAD (copy of `subscriptions.test.ts` with 0048 swapped in).
- held: an older `active` event of A after B ended `incomplete_expired` answers `unchanged` and keeps the purge date (scratch harness test).
- held: an older `past_due` event of A after B was canceled answers `unchanged` and keeps the purge date (scratch harness test).
- held: an older `unpaid` event of A carrying its own purge date leaves canceled B's purge date as it was (scratch harness test).
- held: a new B's created event and a stale A event race in either order, and B is stored (scratch harness test, both orders).
- held: a genuine new C whose Checkout lands before its older created event ends `active`, Pro, period end filled, purge date cleared (scratch harness test).
- held: the `migrations.test.ts:64` guard regex flags every CREATE OR REPLACE spelling tried and none of the non-matches, and does not flag 0059 (node script, 8 cases).
- cleared: `0059_older_other_subscription_event.sql:112`, the `>=` lets a stale event at the same second as the stored end replace it. A's events all predate A's end, which predates B's Checkout, so this needs B's whole life inside one second.
- cleared: `packages/entitlements/src/entitlements.ts:39` and `apps/api/src/billing.ts:590-599`, a new Checkout while an older subscription is still `unpaid`, `incomplete` or `past_due`, whose later cancel would then outdate the new one's events. Both refuse Checkout while any subscription is live, so a new subscription's events always postdate the old one's end.
- cleared: `docs/deploy.md:126`, a webhook call during the 0059 deploy that waits on no lock runs the old body. 0059 takes no lock on `user_subscriptions`, the doc's claim covers only a call that waits on a migration lock, and such a call is the same as an event delivered before the deploy. The waiting case is proven by `record-user-subscription-migration.test.ts`, which passed.
- cleared: `0059_older_other_subscription_event.sql:64` (`FOR UPDATE`) and `:75-86` (`ON CONFLICT ... DO NOTHING` then a re-read), two deliveries for one user at once are serialized on the row exactly as in 0048. The branch changed neither.
- cleared: a partial migration. The DROP, CREATE, grants and owner change run in the migrator's one transaction, and `record-user-subscription-migration.test.ts` shows signature, owner, `SECURITY DEFINER`, `search_path`, volatility and ACL equal before and after.
- cleared: `apps/api/src/routes/stripe-events.ts:101-120`, the caller contract. The outcome values are unchanged (`unchanged` for a refused event, as 0048 answered for a refused `incomplete` replacement), so the webhook's reporting and its 200 are as before.

## Verdict

One proven break, MEDIUM: a merge blocker. Finding 1 is fixed in the API's Checkout route, with no change to 0059. No HIGH or CRITICAL break was found.

## Remediation: 2026-12-27

| Finding    | Commit                                                                                                                    | Proof                                                                                                                                                                                                                                                                                 | Comments added    | Verify verdict      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | ------------------- |
| 1 (MEDIUM) | `165e76f7` stillstats#643 pre-PR review 2 finding 1: record an older live subscription over a newer ended row at Checkout | red to green: `pnpm exec vitest run --config docs/reviews/stillstats-643/repro/vitest.config.ts --root .` (1 passed) and `apps/api/src/checkout.test.ts` (44 passed, including both new tests); preserve suites 185 passed; `pnpm typecheck`, `pnpm lint`, `pnpm check:private` clean | 0 net (3 updated) | proved by execution |

## Approach decisions

- **Two-pass Checkout snapshot stamp.** Keep the first pass stamped at each subscription's creation so late webhook events of a newly recorded Checkout, including a cancellation from before the second press (`checkout.test.ts`, stillstats#645), still land. After the loop, check `proAccountOf(tx).subscribed` in the user's scope; only when it is still false (because a newer ended row refused the creation stamp under 0059) record the same subscriptions once more stamped at `checkoutCheck`'s `tx.now` read before Stripe was asked, floored to the second (mirroring `billing.ts:338`), so the live subscription replaces the ended row while a change at Stripe from that second onward still lands.
- **Keep 0059 unchanged.** `event_created >= stored.updated_at` stays as written in `0059_older_other_subscription_event.sql:112`.
