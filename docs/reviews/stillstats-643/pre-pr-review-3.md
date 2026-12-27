# Pre-PR review: stillstats#643 late events of an old subscription (adversarial, re-check of review 2)

**Branch:** `stillstats-643-late-events-of-an-old-subscription` vs `origin/main` (merge-base `af4da4cc`, "Merge pull request #770 from nick-vogel/stillstats-645-one-open-checkout")
**Reviewed at:** HEAD `694d4ddf` (stillstats#643 format the record of pre-PR review 2), 0 files with uncommitted changes
**Delta under review:** re-check of `pre-pr-review-2.md` (added in `2fd26e4c`, "stillstats#643 pre-PR review 2"). Fix commits, from `git log 2fd26e4c..HEAD --grep "pre-PR review 2 finding"`: `165e76f7` (stillstats#643 pre-PR review 2 finding 1: record an older live subscription over a newer ended row at Checkout), 3 files, +163 / −9: `apps/api/src/routes/billing.ts`, `apps/api/src/checkout.test.ts`, `README.md`. The closure table of review 2 names the same commit.
**Reviewed against:** `docs/reviews/stillstats-643/pre-pr-review-2.md` Finding 1, its remediation brief and its Remediation scope note
**Date:** 2026-12-27
**Reviewer:** Claude Opus 5.5 (effort as dispatched), adversarial pass, re-check

The fix keeps the Checkout snapshot's first pass stamped at each subscription's creation (`billing.ts:260`), then reads `proAccountOf(tx).subscribed` in the user's scope (`:261-264`). Only when the user still holds no live subscription does it record the same subscriptions again, stamped at `checkoutCheck`'s `tx.now` (read before Stripe was asked, `:88`) floored to the second (`:265-268`). This is the mechanism the Remediation scope note of review 2 asked for.

## What was verified and how

| Check                                                                              | Method                                                                                                                                                                                                                            | Result                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Finding 1: its preserved repro on HEAD                                             | `pnpm exec vitest run --config docs/reviews/stillstats-643/repro/vitest.config.ts --root .`                                                                                                                                       | Held: 1 passed (row `sub_c active`, 409, entitlements Pro)                                                                                                                                                                                 |
| Finding 1: the API suites that call `record_user_subscription`, on HEAD            | `pnpm exec vitest run apps/api/src/checkout.test.ts apps/api/src/subscription-events.test.ts apps/api/src/add-block.test.ts`                                                                                                      | Held: 105 passed (review 2's 103 plus the fix's 2)                                                                                                                                                                                         |
| Finding 1: the fix's two new tests fail on the parent of the fix                   | `docs/reviews/stillstats-643/repro/parent-billing.config.ts` aliases `./routes/billing.ts` to a copy of `git show 165e76f7^:apps/api/src/routes/billing.ts` (commands under Proof below) and runs `apps/api/src/checkout.test.ts` | Held: both fail at the stored-row assertion (`sub_b`, expected `sub_c`); the other 42 pass                                                                                                                                                 |
| Harness control: the same alias pointed at HEAD's own `billing.ts`                 | Same config, HEAD copy                                                                                                                                                                                                            | 44 passed, so the parent run's two failures come from the parent's code and not the harness. (A first harness that swapped the module in a `load` hook failed this control, failing both new tests on HEAD's own code, and was discarded.) |
| Finding 1: the same-second test catches a stamp taken after Stripe answers         | Same config, HEAD's `billing.ts` with the second-pass stamp changed to `tx.now` of a new anonymous scope (read after `startCheckout`, which the test advances 2 s)                                                                | Held: only that test fails, at `checkout.test.ts:619` (row stays `sub_c active` after C's cancel in the press's second), so the test pins "stamped at the pre-Stripe check"                                                                |
| Regression: the 42 Checkout tests that predate the fix                             | Parent run and HEAD run of `checkout.test.ts` through the alias config                                                                                                                                                            | Held: 42 of 42 pass on both sides; the fix changes no existing test (`git show 165e76f7 --numstat`: +140 / −0 in the test file)                                                                                                            |
| Regression: the database suites                                                    | `pnpm exec vitest run packages/database/test/subscriptions.test.ts packages/database/test/record-user-subscription-migration.test.ts`                                                                                             | Held: 75 passed (the fix changes no database file)                                                                                                                                                                                         |
| Regression: callers of the changed `checkoutCheck`                                 | `git grep -n "checkoutCheck\|checkedAt" -- apps packages`                                                                                                                                                                         | One caller, `billing.ts:244`, the Checkout route itself. The added `checkedAt` field changes no other caller                                                                                                                               |
| Regression: a cancel of C landing between the first pass and the `subscribed` read | Read `0059_older_other_subscription_event.sql:103-107`                                                                                                                                                                            | Cleared: the same-subscription branch keeps a stored `canceled` status whatever the event says, so the second pass cannot revive a C the webhook ended                                                                                     |

**Overall:** Finding 1 is closed. A user who holds an older live subscription beside a newer ended one is recorded Pro at Checkout and answered 409. The stillstats#645 late-events test still passes, and a cancel in the press's own second still ends the subscription. No regression was found on the fix's lines or their one caller.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: Finding 1's preserved repro passes on HEAD and its stated trigger (B canceled at T−1 day, C live since T−10 days, Subscribe pressed) records `sub_c active` (repro config run).
- held: the fix's test "a live paid subscription older than the stored ended one is recorded and refused with already_subscribed" fails on the parent of `165e76f7` and passes on HEAD (alias config, both sides, with a HEAD control).
- held: the fix's test "a live subscription recorded over a newer ended one is still ended by a cancellation in the same second as the press" fails on the parent, passes on HEAD, and fails with a stamp read after Stripe answers (alias config, three variants).
- held: the 42 Checkout tests that predate the fix, the stillstats#645 "late events of a Checkout recorded that way still land" test among them, pass on the parent and on HEAD.
- held: `subscription-events.test.ts`, `add-block.test.ts` and the two database suites pass on HEAD (105 API, 75 database).
- cleared: `0059_older_other_subscription_event.sql:103-107`, a webhook cancel of C committed between the first pass and the `subscribed` read makes the second pass fire, but the same-subscription branch keeps `canceled`, so the row stays ended as it would on the parent.
- cleared: `billing.ts:244`, the only caller of `checkoutCheck`; the new `checkedAt` field is read only at `billing.ts:266`.
- cleared: `billing.ts:265-268`, the second pass with no Stillstats subscription in Stripe's answer. `subscriptionSnapshotOf` answers null for each, as in the first pass, so nothing is recorded, as on the parent.

## Verdict

No proven break. Finding 1 of `pre-pr-review-2.md` is closed by `165e76f7`, and the fix broke nothing that worked on its parent.

**Proof** (from the repo root, for the alias runs):

```sh
T=$(mktemp -d); R=$(pwd)
fix() { sed -e "s#from '\.\./#from '$R/apps/api/src/#" -e "s#from '@creator-analytics/#from '$R/apps/api/node_modules/@creator-analytics/#" "$1" > "$2"; }
git show 165e76f7^:apps/api/src/routes/billing.ts > "$T/parent.raw.ts"; fix "$T/parent.raw.ts" "$T/parent.ts"
fix apps/api/src/routes/billing.ts "$T/head.ts"
BILLING_ROUTE="$T/head.ts" pnpm exec vitest run --config docs/reviews/stillstats-643/repro/parent-billing.config.ts --root .
BILLING_ROUTE="$T/parent.ts" pnpm exec vitest run --config docs/reviews/stillstats-643/repro/parent-billing.config.ts --root .
```

The first run passes 44 of 44. The second fails exactly the two tests the fix added, at the stored-row assertion.
