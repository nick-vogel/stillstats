# Pre-PR review: stillstats#645 One open Checkout per user (adversarial)

**Branch:** `stillstats-645-one-open-checkout` vs `origin/main` (merge-base `c44ee823`, Merge pull request #769 from nick-vogel/stillstats-646-refund-what-is-left)
**Reviewed at:** HEAD `28b63610e69f047564647a2e5a173223c39c9c19` (stillstats#645 pre-PR review 3), clean start. Branch total 23 files, +1,762 / −51.
**Delta under review:** Re-check of [pre-pr-review-2.md](pre-pr-review-2.md). The five matching fixes below change 12 files, +427 / −123 net.
**Reviewed against:** stillstats#645, review 2's findings, remediation and approach decisions, ADRs 0015, 0022 and 0024, and the repository rules.
**Date:** 2026-12-27
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

| Fix        | Commit subject                                                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `ccd15b83` | stillstats#645 pre-PR review 2 finding 1: find a payment whose events never landed, however old                                            |
| `7069a76e` | stillstats#645 pre-PR review 2 findings 2, 3 and 4: answer each press its own Checkout, and close only older ones                          |
| `b8b3b384` | stillstats#645 pre-PR review 2 findings 1 and 4: count no declined card as paid, and lean on no order of Stripe's list                     |
| `cb8d0521` | stillstats#645 pre-PR review 2 finding 4: cap the wait for an earlier start, and let one that failed hold up nothing                       |
| `4db4e5b2` | stillstats#645 pre-PR review 2 findings 2, 3 and 4: enable the subscribe buttons again as the page is left, within the first load's budget |

The commit search includes the last web change described in the rework notes but missing from the closure table. The table also names `8552c0af` (stillstats#645 pre-PR review 1 finding 1: report the refused expiry when the read after it fails too). I checked its shared proof for finding 5. It falls outside the five-commit diff.

The fixes cover `README.md`, `apps/api/src/{billing,checkout.test}.ts`, `apps/api/test/start-api.ts`, `apps/web/src/{App,Settings,Upgrade}.tsx`, `apps/web/src/{app,components}.test.ts`, `packages/fake-stripe/src/{index,fake-stripe.test}.ts` and `repro/close-checkout-fallback.mjs`.

## What was verified and how

| Check                               | Method                                                                                                                                                                                                              | Result                                                                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Scope                               | Origin, AGENTS.md, issue, merged project refs, status, commit objects, fix diffs and direct callers                                                                                                                 | Stillstats, clean start, no merged project branch                                                                                       |
| Project suite                       | `pnpm test` on Node 24.22.1                                                                                                                                                                                         | 335 files passed, 8,777 tests passed, 2 expected failures                                                                               |
| Focused regression tests            | `pnpm exec vitest run apps/api/src/checkout.test.ts packages/fake-stripe/src/fake-stripe.test.ts apps/web/src/app.test.ts -t 'Checkout\|checkout\|SDK wire conformance\|card was declined\|another user.*live one'` | 53 passed                                                                                                                               |
| Missing events                      | Saved late-payment test with its Vitest config, plus the 72-hour test using the parent of `ccd15b83` and HEAD                                                                                                       | Held. Parent returned 200 at 72 hours. HEAD refused and recorded the purchase. The saved 48-hour-plus-one-second case passed.           |
| Different plans                     | `node docs/reviews/stillstats-645/repro/mixed-plans.mjs` and the four-request test against the parent of `7069a76e` and HEAD                                                                                        | Held. The parent mixed plans. HEAD matched each choice and left the last payable.                                                       |
| Payment during cleanup              | Payment case in `repro/expiry-races.mjs` and both plans in the API tests                                                                                                                                            | Held. The first Subscription came back and the new page could not be paid.                                                              |
| Declined card and same-second order | Load the parent of `b8b3b384` with the current fake, then run the same API cases at HEAD                                                                                                                            | Held. The parent refused a retry and allowed both payments in the annual switch case. HEAD allowed the retry and only the last payment. |
| Overlap during expiry               | Overlap case in `repro/expiry-races.mjs`, failed predecessor and hanging expiry tests                                                                                                                               | Held. The latest monthly session stayed open.                                                                                           |
| Overlap before the list returns     | Run `repro/slow-list.mjs` with the parent of `cb8d0521` and HEAD at the default wait                                                                                                                                | Broke 1. One open monthly page on the parent, zero open pages on HEAD.                                                                  |
| Failed reread                       | Failed status case in `repro/expiry-races.mjs`, `repro/close-checkout-fallback.mjs` and the API test of both failures                                                                                               | Held. Original expiry failure surfaced.                                                                                                 |
| Subscribe controls                  | Temporary copy of the two screen tests sending pagehide then persisted pageshow, plus the retry test, with the parent of `4db4e5b2` and HEAD                                                                        | Held. All three passed on both. This exercises simulated events only.                                                                   |

**Overall:** The new wait limit lets an older request close the page a later request has already returned. The saved overlap test passes because the delay starts after the older request has read its list. These checks used local Stripe and the API test database. They measured no live payment or network latency.

## Prior-review closure

Four fixed (1, 2, 3 and 5), one partially fixed (4), one untouched (6, deferred test double). Finding 4 holds during the saved expiry delay and regresses when the wait expires before the list is taken. The new finding below counts that regression once.

## Confirmed Issues

### 1. A slow Checkout request can expire the latest page after the wait ends (review 2 finding 4) — MEDIUM

- **Location:** `apps/api/src/billing.ts:602-616,642-658`
- **Attribution:** Introduced. `git show c44ee823:apps/api/src/billing.ts` at 518-539 created a session without expiring others. `git log --oneline --reverse -S'delay(checkoutWaitMs' c44ee823..HEAD` identifies `cb8d0521`. Its parent `b8b3b384` waited for the earlier request and passed the same script.
- **Real-world trigger:** With monthly already open, the owner tries annual and then monthly again in another tab. The annual session is created, but its list request stalls on the way to Stripe for longer than the ten-second wait. One API process is enough.

**Evidence**

```ts
const waited = earlier && Promise.race([earlier, delay(checkoutWaitMs, null, { ref: false })])
const turn = (waited ?? Promise.resolve()).then(start)
```

```ts
if (session.status === 'open' && session.id !== created.id) {
  paid.push(await closeCheckout(session.id))
}
```

**Failure mode**

The proxy delays the second list by 12 seconds before forwarding it. The latest monthly request starts after ten seconds, expires the original and annual pages and returns its URL. The annual request then sees that new monthly page, expires it and returns its own already expired URL. Both requests succeeded. All three sessions were expired. [Stripe documents what the owner sees on an expired page](https://docs.stripe.com/api/checkout/sessions/expire). The owner must start again. The run showed no double charge.

**Recommended fix**

Keep the wait bounded. When a queued request takes over after the deadline, revoke the earlier request's authority to close other sessions before starting the replacement. Keep that decision on the earlier request even after the replacement finishes. Check it after the list returns, before each expiry and before releasing a URL. A superseded request can reconcile its own session only. Withhold its URL and use the existing error path for a retry unless a real Subscription was found. A queued request still waiting its turn must leave the current request alone.

**Remediation brief**

- **Design intent:** Only the current start for this user may retire other pages. A timeout lets another start proceed while the original network operation can still finish. Distinguish the running request from the queue tail, including when several requests wait. A process-local change covers the demonstrated regression. It gives no cross-process guarantee.
- **Full surface:** `apps/api/src/billing.ts:62-76,270,535-562,602-658` for the contract, wait, cleanup and result. Add the slow-list regression beside `apps/api/src/checkout.test.ts:277-341`, using `apps/api/test/start-api.ts:280-286` for the short wait and a controllable list pause at `packages/fake-stripe/src/index.ts:550-568`. Update the ordering statement in `README.md:101`. Verify both callers at `apps/api/src/routes/billing.ts:235-255,270-277` and the error and retry behavior at `apps/web/src/App.tsx:289-300,728-732,1027-1040,1806,1880`.
- **Must preserve:** Keep the ordinary queue, unrelated users, requested price, latest payable page, bounded wait, retry after failure and payment reconciliation in `checkout.test.ts`. Keep the hanging-expiry test's proof that the last page alone can be paid. If the superseded request now fails, replace its success expectation at lines 336-339 with a no-URL assertion and check the session states directly. If cleanup and its reread both fail, report the original failure, withhold the uncertain URL and let the next start reconcile. A detected payment still goes through recording and 409, with webhooks as backstop.
- **Do not touch:** Keep the search and declined-card rules, the 409 refresh and both screens' button handling verified below. Do not reintroduce same-price reuse or infer order from list position.
- **Proof:** `node docs/reviews/stillstats-645/repro/slow-list.mjs` must leave exactly the last monthly URL open. It fails on HEAD with an empty list. The passing parent comparison uses the same script and dependencies.
- **Escalation:** This is the third revision of ordering. Split further coordination work into a separate ticket if it needs shared state across processes. Keep the demonstrated single-process regression blocking.

```sh
scratch=$(mktemp -d)
mkdir -p "$scratch/apps/api/src" "$scratch/docs/reviews/stillstats-645/repro"
git show cb8d0521^:apps/api/src/billing.ts > "$scratch/apps/api/src/billing.ts"
ln -s "$PWD/apps/api/src/auth.ts" "$scratch/apps/api/src/auth.ts"
ln -s "$PWD/apps/api/node_modules" "$scratch/apps/api/node_modules"
ln -s "$PWD/apps/api/test" "$scratch/apps/api/test"
ln -s "$PWD/packages" "$scratch/packages"
cp docs/reviews/stillstats-645/repro/slow-list.mjs "$scratch/docs/reviews/stillstats-645/repro/"
node "$scratch/docs/reviews/stillstats-645/repro/slow-list.mjs"
```

## Reviewed and Dismissed

- held: The saved late payment and the 72-hour regression both blocked a second purchase. Ended and unrelated Subscriptions allowed a return.
- held: The saved mixed-plan run returned monthly for monthly and annual for annual. The four-request test left one payable page.
- held: Payment during cleanup returned the first Subscription for either next plan.
- held: A declined card allowed a retry and same-second ordering left only the replacement payable.
- held: Pausing expiry after listing preserved the latest monthly page. A failed earlier request also allowed a retry.
- held: Both fallback probes surfaced the expiry failure after the status read failed too.
- held: Settings and Upgrade suppressed a second press, recovered on simulated return and retained the existing refusal refresh. Settings allowed retry after failure.

## Verdict

Block merge on finding 1. Zero CRITICAL, zero HIGH, one MEDIUM and zero LOW in this re-check. Review 2's deferred fake-expiration follow-up stays outside the fix scope.

## Remediation: 2026-12-27

| Finding    | Commit     | Proof                                                                                                                                                                                                                              | Verify verdict      |
| ---------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| 1 (MEDIUM) | `7f984e18` | red to green: the hanging start's test, now run for a hang on the list and on the expiry, answered 200 for both before the fix. `repro/slow-list.mjs` exits 0. Letting the late start close, or answer its URL, turns the test red | proved by execution |

## Approach decisions

- **The turn is what may close.** A start that takes over after the wait takes the user's turn with it. The late one checks its turn once its list has returned, since only a list read after the takeover can hold the newer session, and again before it answers a URL.
- **A late start with a paid subscription still records it.** It answers 409, as any start does. With none, it answers the existing error, and the user has the newer page.
- **Two processes stay out of scope,** as the finding says. They share no turn, so at worst each closes the other's page. Two payable pages are never left.
