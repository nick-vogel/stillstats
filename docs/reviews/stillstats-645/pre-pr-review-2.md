# Pre-PR review: stillstats#645 One open Checkout per user (adversarial)

**Branch:** `stillstats-645-one-open-checkout` vs `origin/main` (merge-base `c44ee823c38297f092e09b2345884c178c1f5b6c`, Merge pull request #769 from nick-vogel/stillstats-646-refund-what-is-left)
**Reviewed at:** HEAD `aae97716399818db6ef556aff2e6c3af77428a5f` (stillstats#645 pre-PR review 1), clean start, 12 files total, +839 / −33
**Reviewed against:** stillstats#645 and its slow webhook example, stillstats#671, ADR 0015, ADR 0022, ADR 0024, the repository rules and Stripe's Checkout and webhook documentation
**Date:** 2026-12-27
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

The diff covers `README.md` (+1/−1), `apps/api/src/billing.ts` (+99/−9), `apps/api/src/checkout.test.ts` (+240/−1), `apps/api/src/routes/billing.ts` (+13/−3), `apps/web/src/App.tsx` (+17/−4), `apps/web/src/app.test.ts` (+31), `packages/entitlements/src/entitlements.ts` (+1/−1), its `index.ts` (+1), `packages/fake-stripe/src/fake-stripe.test.ts` (+19), its `index.ts` (+123/−14), and the prior review record (+207) and repro (+87), excluded from the attack.

## What was verified and how

| Check                          | Method                                                                                                                                                                                   | Result                                                        |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Checkout and scope             | Origin, AGENTS.md, merged project refs, merge base, porcelain status, commit objects and caller search                                                                                   | Stillstats, clean, no merged project base                     |
| Project suite                  | `pnpm test` on Node 24.16.0, below the package minimum                                                                                                                                   | 335 files passed, 8,765 tests passed, 2 expected failures     |
| Affected behavior              | `pnpm exec vitest run apps/api/src/checkout.test.ts packages/fake-stripe/src/fake-stripe.test.ts apps/web/src/app.test.ts -t 'Checkout\|checkout\|SDK wire conformance'` on Node 24.22.1 | 41 passed                                                     |
| Late delivery                  | Real API and Postgres, local Stripe, no events, second purchase at 48 hours plus one second                                                                                              | Broke 1 on base and HEAD                                      |
| Different plans                | Start monthly and annual together, read the returned sessions                                                                                                                            | Broke 2                                                       |
| Payment on the page being kept | Complete it while expiring the new duplicate                                                                                                                                             | Broke 3                                                       |
| Overlapping switches           | Hold the first expiry while switching back                                                                                                                                               | Broke 4                                                       |
| Failed fallback                | Expiry returns 500, its status read returns 503                                                                                                                                          | Broke 5                                                       |
| Natural expiry                 | Advance the fake clock one second past the page's deadline                                                                                                                               | Broke 6                                                       |
| Regression test sensitivity    | Load both base billing modules with a temporary Vitest plugin, keeping the new test and fake                                                                                             | Held, both tabs paid on base and only the second paid on HEAD |
| Pagination and cutoff          | Put 100 unrelated sessions ahead of a paid one, then retry at exactly 48 hours                                                                                                           | Held, only the owner's subscription came back on page two     |
| Subscription status            | Exercise eight statuses through the billing client and fake                                                                                                                              | Held, only canceled and incomplete_expired permitted a return |
| Reuse cutoff                   | Retry with one hour remaining and again one second later                                                                                                                                 | Held, reused then replaced                                    |
| Both subscribe screens         | Run the Settings refusal test and a temporary Upgrade refusal case through the app harness                                                                                               | Held, both removed the offers without redirect or alert       |
| Failed entitlement refresh     | Fail the Settings read after a 409 in the app harness                                                                                                                                    | Held, alert shown and no redirect                             |

**Overall:** The two-tab regression test catches the original bug. A paid user can still buy twice during a webhook outage, and concurrent requests can send a creator to the wrong plan or a dead page. These are local executions with the real billing client and the repository's Stripe stand-in. No live charge or delivery time was measured.

## Confirmed Issues

### 1. A user can pay twice while Stripe is still retrying delivery — HIGH

- **Location:** `apps/api/src/billing.ts:266,570-579,605-607` and `apps/api/src/routes/billing.ts:82-87,235-255`
- **Attribution:** Pre-existing, exposed by the cutoff test. `git show c44ee823:apps/api/src/billing.ts` at 526-539 always returned the new session. `git log -S'const checkoutWindowMs'` traces the partial guard to `549789b3` (stillstats#645 Leave a user one open Checkout, so two tabs never pay twice). The late purchase succeeded on both versions. The branch narrows the original exposure.
- **Real-world trigger:** The webhook endpoint fails for two days while the app still works. The owner sees Subscribe in Settings and pays again. [Stripe retries live events for up to three days](https://docs.stripe.com/webhooks#automatic-retries). Two independently renewing subscriptions can leave only one visible in the app.

**Evidence**

```ts
const checkoutWindowMs = 48 * 60 * 60 * 1000
created: { gte: Math.floor((now().getTime() - checkoutWindowMs) / 1000) },
```

**Failure mode**

The first monthly Checkout completed immediately. With no events delivered, a second request returned 200 and its distinct page accepted a second payment. At exactly 48 hours the same guard found the subscription. The cutoff measures time since creation, so paying near the end of a session shortens coverage further. This case involves successive paid pages, separate from the simultaneous open tabs covered by the ticket test.

**Recommended fix**

Keep a durable reference to the user's outstanding Checkout before releasing its URL. Resolve it against Stripe until it is confirmed expired or the resulting subscription is accounted for. Reconcile recently issued pages across rollout. A longer lookback alone still discards unresolved payments.

**Remediation brief**

- **Design intent:** One user buys one Subscription. A missing webhook cannot authorize another purchase. Keep Stripe calls outside open database transactions. If persistence or reconciliation fails, withhold a new URL and keep the unresolved reference available for retry.
- **Full surface:** `apps/api/src/billing.ts:71-78,536-579,592-629`, `apps/api/src/routes/billing.ts:82-87,235-255,270-277` for both routes, `apps/api/src/stripe-events.ts:191-198,229-241`, `apps/api/src/routes/stripe-events.ts:101-120` and `packages/entitlements/src/entitlements.ts:237-270,565-585` for recording and reconciliation. Update `README.md:101` and `apps/api/src/checkout.test.ts:297-383`. Coordinate any new persistence with the database owner before changing schema.
- **Must preserve:** Owner checks, returning customers, the one-Block price, event ordering, the 409 refresh and immediate recording. Keep the expiry race, late-event and ended-subscription tests in `checkout.test.ts`.
- **Do not touch:** The terminal status classification or the one-hour reuse policy, both held below. A second-subscription report alone cannot stop billing.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-645/repro/vitest.config.ts --root .` runs `repro/late-payment.test.ts`. The second completion returned true.

### 2. A monthly click can open the annual Checkout — MEDIUM

- **Location:** `apps/api/src/billing.ts:592-617,628-629`
- **Attribution:** Introduced. Base 526-539 returned the session created at the requested price. `git log -S'const kept = open'` identifies `549789b3` (stillstats#645 Leave a user one open Checkout, so two tabs never pay twice).
- **Real-world trigger:** A creator opens different plans in two tabs before the first redirect lands. Stripe displays the price before payment. The repro proves a wrong offer, with no evidence of an automatic charge.

**Evidence**

```ts
place === 0 ||
(session.metadata?.[priceMetadataKey] === open[0]?.metadata?.[priceMetadataKey] &&
  session.expires_at * 1000 - now().getTime() >= checkoutLeftMs)
```

**Failure mode**

Both requests returned the same open annual page. The monthly caller gets no indication its choice was superseded. The browser navigates to the URL unconditionally after success.

**Recommended fix**

Check the selected session against the caller's requested price before returning success. If another plan won, withhold the losing redirect and give the client a retryable outcome distinct from an existing subscription. Never let the losing request expire the winning page.

**Remediation brief**

- **Design intent:** The latest plan may win across tabs. Every successful URL must still sell the plan that caller selected. An unknown price or a failed verification must leave the caller off Checkout.
- **Full surface:** `apps/api/src/billing.ts:71-78,592-629`, `apps/api/src/routes/billing.ts:246-255,270-277`, `apps/api/src/signed-in.ts:31`, `apps/web/src/App.tsx:289-300,1024-1026,1793,1866`, `apps/web/src/Settings.tsx:292` and `apps/web/src/Upgrade.tsx:100,119`. The client currently interprets every 409 as already subscribed. Cover this in `apps/api/src/checkout.test.ts:229-277` and `apps/web/src/app.test.ts:12502-12560,15319-15412`.
- **Must preserve:** Same-plan reuse, one payable page, retired-price replacement, existing-subscription refresh and the clicked plan in checkout_started.
- **Do not touch:** Unrelated users or tips. Keep the reuse boundary verified below.
- **Proof:** `node docs/reviews/stillstats-645/repro/mixed-plans.mjs` printed annual for both requested plans and failed the monthly assertion.

### 3. A payment on the retained page returns a spent URL — MEDIUM

- **Location:** `apps/api/src/billing.ts:605-629`
- **Attribution:** Introduced. Base 526-539 had no reuse. `git log -S'const paid = await closeCheckout(session.id)'` identifies `549789b3` (stillstats#645 Leave a user one open Checkout, so two tabs never pay twice).
- **Real-world trigger:** One tab pays while the other starts the same plan again. The paid tab is the one the second request decided to keep.

**Evidence**

```ts
if (session === kept) continue
const paid = await closeCheckout(session.id)
if (paid) subscriptions.push(paid)
```

**Failure mode**

The first page completed before the duplicate expired. Billing still returned `open` with the first URL. The route therefore skipped recording and the browser missed the 409 refresh. [Stripe supplies the URL only for an active session](https://docs.stripe.com/api/checkout/sessions/object).

**Recommended fix**

After cleanup, retrieve the retained session with its subscription expanded. Use that response for the URL or live subscription. On a failed read or an unusable page, withhold the stale URL. A payment after the last read remains possible and still relies on webhook delivery.

**Remediation brief**

- **Design intent:** Payment on either page during cleanup must take the same path. Keep the final check inside the per-user ordering described in finding 4.
- **Full surface:** `apps/api/src/billing.ts:537-561,605-629`, `apps/api/src/routes/billing.ts:246-255`, `apps/web/src/App.tsx:295-298,1024-1026`, `apps/api/src/checkout.test.ts:244-258,297-335` and `README.md:101`.
- **Must preserve:** A payment on the page being expired still wins. Record the subscription at its creation time and close remaining unpaid pages. Keep the current no-URL failure when verification is inconclusive.
- **Do not touch:** The two screens' working 409 handling below.
- **Proof:** `node --test --test-name-pattern 'a payment on' docs/reviews/stillstats-645/repro/expiry-races.mjs` expected already_subscribed and received open.

### 4. Overlapping plan changes can expire every returned page — MEDIUM

- **Location:** `apps/api/src/billing.ts:610-629`
- **Attribution:** Introduced. Base 526-539 expired no pages. `git log -S'const kept = open'` identifies `549789b3` (stillstats#645 Leave a user one open Checkout, so two tabs never pay twice).
- **Real-world trigger:** With a monthly page open, the owner tries annual and returns to monthly while the first expiry is in flight.

**Evidence**

```ts
for (const session of open) {
  if (session === kept) continue
  const paid = await closeCheckout(session.id)
```

**Failure mode**

The annual request paused before closing the original monthly page. The next monthly request kept that page and closed both newer ones. The annual request resumed and closed the original. Both requests succeeded and all three pages were expired. A final read alone cannot prevent an older writer expiring a page after that read.

**Recommended fix**

Order selection and retirement per user across API instances. In the durable state from finding 1, reserve a page for retirement before expiring it. Later requests must never select one being retired. Reconcile abandoned reservations after a failed writer or timeout before allowing another redirect.

**Remediation brief**

- **Design intent:** One request cannot retire a page a later request has reclaimed. Keep independent owners separate and network calls outside transactions.
- **Full surface:** `apps/api/src/billing.ts:570-579,592-629`, both entry points in `apps/api/src/routes/billing.ts:235-255,270-277`, `apps/api/src/checkout.test.ts:229-295` and `README.md:101`. Use the same coordination as finding 1.
- **Must preserve:** Same-plan double-click reuse, sequential plan replacement, payment during expiry and refusal on unresolved expiry. Confirm the last chosen plan remains payable.
- **Do not touch:** The one-hour threshold and status rules below.
- **Proof:** `node --test --test-name-pattern 'overlapping switches' docs/reviews/stillstats-645/repro/expiry-races.mjs` printed three expired sessions.

### 5. A failed reread hides the original expiry error — MEDIUM

- **Location:** `apps/api/src/billing.ts:551-561`
- **Attribution:** Introduced. Base 526-539 had no expiry or fallback. `git log -S'await stripe.checkout.sessions.retrieve' -- apps/api/src/billing.ts` identifies `549789b3` (stillstats#645 Leave a user one open Checkout, so two tabs never pay twice).
- **Real-world trigger:** During a Stripe incident both the expiry and its follow-up read fail. Support loses the initial failure. The request still withholds the URL.

**Evidence**

```ts
} catch (error) {
  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ['subscription'],
  })
  if (session.status === 'open') throw error
```

**Failure mode**

The read's 503 replaced the expiry's 500 before the error reached the API reporter. This violates `test-every-fallback-path` on the payment path.

**Recommended fix**

Preserve the initial expiry error when the read also fails. Keep the read failure as secondary diagnostic context if safe. Never infer that the session closed on either failure.

**Remediation brief**

- **Design intent:** Only a successful reread can resolve an ambiguous expiry. A failed reread must still surface the original error through the existing reporting boundary.
- **Full surface:** `apps/api/src/billing.ts:551-561,620,624`, `apps/api/src/routes/billing.ts:246`, `apps/api/src/app.ts:294-304`, `apps/api/src/checkout.test.ts:319-335,386-395` and the fake route in `packages/fake-stripe/src/index.ts:566-579`.
- **Must preserve:** A successful reread distinguishes open, expired and completed. The API still answers generic 500 without a URL on uncertainty. Keep the webhook as payment backstop and the next attempt able to reconcile.
- **Do not touch:** The successful 409 refresh or subscription classification below.
- **Proof:** `node --test --test-name-pattern 'a failed status' docs/reviews/stillstats-645/repro/expiry-races.mjs` received read failed instead of expiry failed.

### 6. The Stripe fake accepts payment after its own expiry time — LOW

- **Location:** `packages/fake-stripe/src/index.ts:524-539,566-579,1425-1438`
- **Attribution:** Introduced. `git show c44ee823:packages/fake-stripe/src/index.ts` at 474-490 only created a page. `git log -S'completeCheckout(sessionId, subscriptionId)'` identifies `549789b3` (stillstats#645 Leave a user one open Checkout, so two tabs never pay twice).
- **Real-world trigger:** A test advances the supported fake clock past the Checkout lifetime. This is confined to the test double. No live payment path uses it.

**Evidence**

```ts
expires_at: session.created + 24 * 60 * 60,
url: session.status === 'open' ? `${origin}/c/pay/${session.id}` : null,
```

**Failure mode**

One second after the advertised deadline the read returned open with a URL and completion succeeded. [Stripe sets a default 24-hour deadline](https://docs.stripe.com/api/checkout/sessions/create) and [an expired page cannot complete](https://docs.stripe.com/api/checkout/sessions/expire).

**Recommended fix**

Use a single deadline and apply the fake clock to open sessions before listing, reading, expiring or completing them. Make natural expiry terminal, including when a payment-before-expiry hook is queued.

**Remediation brief**

- **Design intent:** The fake supports controlled time. An expiry refused for an already expired page must still let the client read its terminal status. Completed pages must keep their subscriptions, and moving time back must never revive an expired page.
- **Full surface:** `packages/fake-stripe/src/index.ts:509-539,550-579,1425-1438`, its `fake-stripe.test.ts:42-60` and `apps/api/src/checkout.test.ts:204-207,416-428`.
- **Must preserve:** Explicit expiry, one completion, URL removal, expansion, pagination and the still-open payment race. Keep one compact wire check per the testing rule.
- **Do not touch:** The production reuse threshold below.
- **Proof:** `node docs/reviews/stillstats-645/repro/fake-expiration.mjs` observed open, a non-null URL and accepted true.

## Reviewed and Dismissed

- held: The new sequential two-plan test failed on the two base billing modules with both completions true and passed on HEAD. The new fake was available for both runs.
- held: The 48-hour inclusive cutoff found the owner's paid session on page two behind 100 unrelated payments.
- held: Of eight subscription statuses, only canceled and incomplete_expired let the owner start again.
- held: At one hour remaining the same URL was reused. One second later it was replaced.
- held: Settings and Upgrade removed the subscribe buttons on a successful refresh after 409. Neither redirected or raised an alert.
- held: A failed Settings entitlement refresh after 409 showed an alert and did not redirect.

## Verdict

Block merge on findings 1 through 5. There are zero CRITICAL, one HIGH, four MEDIUM and one LOW. Finding 6 is a test-only follow-up. The full suite and focused checks passed independently of the preserved failing probes.

## Remediation: 2026-12-27

| Finding    | Commit                                            | Proof                                                                                                                                                      | Verify verdict                    |
| ---------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| 1 (HIGH)   | `ccd15b83`, reworked in `b8b3b384`                | red to green: a payment 72 hours old with no event delivered answered 200, and now 409 with the subscription recorded. `repro/late-payment.test.ts` passes | half-fixed, then reworked (below) |
| 2 (MEDIUM) | `7069a76e`                                        | red to green: four presses at the same moment were each answered the annual page, and now the plan asked for. `repro/mixed-plans.mjs` exits 0              | fixed                             |
| 3 (MEDIUM) | `7069a76e`                                        | red to green: the test of a page paid during the cleanup, now run for the same plan too. `repro/expiry-races.mjs` passes                                   | fixed                             |
| 4 (MEDIUM) | `7069a76e`, reworked in `b8b3b384` and `cb8d0521` | red to green: a press during another's cleanup left no open page, and now leaves its own. `repro/expiry-races.mjs` passes                                  | fixed, then reworked (below)      |
| 5 (MEDIUM) | `8552c0af`                                        | the same defect as review 1 finding 1                                                                                                                      | proved by execution               |
| 6 (LOW)    | deferred                                          | test double only                                                                                                                                           | listed in the pull request        |

### Rework briefs

- **Finding 1, the declined card.** A search also finds the `incomplete` subscription of an open session whose card was declined, and closing that session ends it. It must not refuse the next press. A completed session's incomplete subscription must still refuse it. Proof: the declined card test.
- **Finding 4, sessions of the same second.** Stripe documents no order for them, so "older" cannot come from the list. Must preserve: each press answered its own plan, and never two payable pages. Proof: the fake now lists such sessions oldest first, which turned nine of these tests red before the rework.
- **Finding 4, a hanging start.** The scoped re-verify found that a call Stripe leaves hanging held up the user's next press for as long as it hung. The wait is now capped at 10 seconds. This is a third small change after the re-verify, so no verifier has read `cb8d0521`. The next pass does.

- **Findings 2 to 4, the first load.** The disabled buttons took the web app's initial JavaScript 55 bytes over its budget. They are now enabled again on `pagehide`, once the browser leaves for Stripe, which is shorter than the listener for the restored page. It measures 747,502 bytes of 747,537. Proof: the second press test on both screens.

### Open

- **A stored `incomplete` subscription still refuses Checkout until it ends.** The verifier rated it HIGH against the rework's intent. It is older than this branch, and `checkout.test.ts` holds it on purpose, "a user with a live not yet paid subscription is refused", since such a subscription can still settle and charge. Not changed here.
- **The subscribe buttons stay disabled if the user stops the navigation to Stripe.** LOW, introduced in `7069a76e`. A reload brings them back. "Continue to Google" behaves the same way.

## Approach decisions

- **No reuse of an open session.** Findings 2, 3 and 4 recommend checks around the reuse. All three come from the reuse itself, so it is gone: each press is answered the session it opened, which no one else was sent to, and closes every other open one. This departs from two "must preserve" lines, the reuse on the same plan and its one-hour cutoff. The double click they were for is covered in the web app, whose subscribe buttons are disabled while a Checkout opens.
- **Stripe is the durable record.** Finding 1 recommends a stored reference to the open Checkout. The published privacy policy lists what Stillstats stores and names no such reference, so storing one needs new approved wording. Stripe already holds the subscription with the user's ID in its metadata, and [its search](https://docs.stripe.com/search) has no time limit. A payment too recent for the search, under a minute as a rule and up to an hour in an outage, is found in the list of the last 48 hours' sessions. If either read fails, no URL is answered.
- **A search result's status is current.** The verifier asked for each hit to be read again. Stripe's docs say the search "returns data based on the latest version", so it is not.
- **One start of a user at a time, in the process.** Two processes, or a start past the 10-second cap, can overlap. Each then closes the other's page, so at worst no page is left and the user presses again. Two payable pages are never left.
