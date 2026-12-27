# Pre-PR review: stillstats#645 Leave a user one open Checkout, so two tabs never pay twice

**Branch:** `stillstats-645-one-open-checkout` vs `origin/main` (merge-base `c44ee823c38297f092e09b2345884c178c1f5b6c`, `Merge pull request #769 from nick-vogel/stillstats-646-refund-what-is-left`)
**Reviewed at:** HEAD `549789b377ee3b8b35b5164fdd76d42f509da786` (`stillstats#645 Leave a user one open Checkout, so two tabs never pay twice`) + 0 files with uncommitted changes, 0 untracked files, 10 files total, +545 / -33
**Reviewed against:** `nick-vogel/stillstats#645` (Problem and "Done when"), the commit message, `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `row-level-security-tests.md`), the global rules (`comments-must-be-load-bearing`, `tests-state-a-rule`, `tests-can-go-red`, `whole-surface-of-a-change`, `test-every-fallback-path`, `nearest-in-repo-precedent`, `leave-the-code-better`), `README.md`, `docs/deploy.md`, ADR 0022, ADR 0024, installed `stripe@23.2.0` types, and Stripe docs on `docs.stripe.com` via web search (rung 3, as no Stripe docs skill or Stripe MCP was available in this session: Checkout Sessions list, expire, expand depth, async payments, Search vs List read-after-write consistency, and restricted API key permissions, read 2026-12-27). No plan or spec docs name this issue, and `--fresh` was requested.
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon, high reasoning effort) + verify pass

## What was verified and how

| Check                                                  | Method                                                                                                                                                                                  | Result                                                                                                                                                                          |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Typecheck                                              | `pnpm -r typecheck`                                                                                                                                                                     | Passed across all 19 workspace projects                                                                                                                                         |
| Biome + test-limits lint                               | `pnpm exec biome check <10 changed files> && node lint/test-limits.mjs`                                                                                                                 | 0 errors; 1 pre-existing `noUnusedImports` warning in `apps/web/src/app.test.ts:72-74` (verified present at `$BASE`)                                                            |
| Private terms                                          | `pnpm check:private && pnpm check:private --range origin/main..HEAD`                                                                                                                    | Passed, no findings                                                                                                                                                             |
| Em-dash check                                          | `git diff c44ee823` grep for em-dash                                                                                                                                                    | Passed, 0 occurrences                                                                                                                                                           |
| Targeted Checkout, Web, and Fake Stripe suites         | `pnpm vitest run apps/api/src/checkout.test.ts apps/web/src/app.test.ts packages/fake-stripe/src/fake-stripe.test.ts`                                                                   | Passed: 3 files, 850 tests (33 + 809 + 8)                                                                                                                                       |
| All Stripe / billing / worker / subscription DB suites | `pnpm vitest run` on all 14 Stripe test files + `apps/worker/test/jobs.test.ts`, `packages/database/test/subscriptions.test.ts`, `packages/database/test/subscription-payments.test.ts` | Passed: 17 files, 374 tests                                                                                                                                                     |
| Whole surface                                          | `git grep` for `startCheckout`, `/me/checkout`, `/checkout`, `endedStatuses`, `userMetadataKey`, `onSubscribe` across `apps/` and `packages/`                                           | Both API routes (`/api/me/checkout`, `/api/channels/:channelId/checkout`) share `startCheckout`; both web screens (`Settings`, `Upgrade`) share `subscribe`                     |
| `closeCheckout` fallback failure repro                 | `node docs/reviews/stillstats-645/repro/close-checkout-fallback.mjs`                                                                                                                    | Red on HEAD: `startCheckout` rejected with `503 FALLBACK_RETRIEVE_FAILURE`, masking the original `500 ORIGINAL_EXPIRE_FAILURE`                                                  |
| Base-checkout oracle (`git worktree add`)              | Not run                                                                                                                                                                                 | Non-Claude reviewer run prohibits `git worktree add`; base behaviour was audited by reading `git show c44ee823:<path>` and tracing each new test's assertions against base code |
| Live Stripe sandbox / production walk                  | Not run                                                                                                                                                                                 | Out of scope for pre-PR review; `apps/api/src/checkout.test.ts:1-4` `// Limits:` header names Nick's production walk (creator-analytics#791)                                    |

**Overall:** The core single-open-Checkout design is sound and satisfies `#645`: creating the session first, listing the last 48 hours from Stripe (single unfiltered list, avoiding a status-split TOCTOU gap), keeping the oldest open session at the newest click's price with at least an hour left (or else the newest), expiring every other open session before answering a URL, and recording any already-paid live subscription at `subscription.created` before answering `409 already_subscribed`. Two MEDIUM findings block opening the PR: `closeCheckout`'s fallback `retrieve` masks the original `expire` failure when both fail and has no fallback-failure test (`test-every-fallback-path`), and two new tests in `apps/api/src/checkout.test.ts` fail to prove the rules they claim (`tests-can-go-red`), including the `subscription.created` timestamp rule. Fix both (plus the short comment hygiene batch) before opening the PR.

## Approach decisions

- **Stateless single-open-Checkout coordination:** Create the new Checkout Session first, then list the account's Checkout Sessions over the last 48 hours with `expand: ['data.subscription']` (unfiltered by `status`, so a session completing mid-flow cannot slip between two status-filtered reads). Keep the oldest open session matching the newest open session's `metadata.price` with at least 1 hour left, or else the newest open session; expire every other open session before returning a URL. Nothing is stored in Postgres, so no migration is required.
- **Late-webhook paid-session reconciliation:** Any completed session in that window whose expanded subscription is not in `endedStatuses` (`canceled`, `incomplete_expired`) is recorded immediately through `subscriptionSnapshotOf(subscription, new Date(subscription.created * 1000))` and `recordSubscription`, every open session (including `kept`) is expired, and the route answers `409 already_subscribed` so the web app re-reads entitlements without showing an alert.
- **Fallback on failed session expiry:** `closeCheckout` retrieves the session on expiry failure to distinguish an already-completed or already-expired session from a live expiry error. When that fallback retrieval itself fails, the original expiry error must still surface (`test-every-fallback-path`), leaving no open URL returned to the client and relying on Stripe's webhook to record any payment that completed.

## Confirmed Issues

### 1. `closeCheckout` masks the original expiry error when its fallback read fails, and has no fallback-failure test — MEDIUM

- **Location:** `apps/api/src/billing.ts:551-562`, `apps/api/src/checkout.test.ts:386-395`
- **Attribution:** Introduced. `git show c44ee823:apps/api/src/billing.ts | grep -n 'closeCheckout'` returns no matches; `git log --oneline --reverse -S'closeCheckout' c44ee823..HEAD` names commit `549789b3` (`stillstats#645 Leave a user one open Checkout, so two tabs never pay twice`).
- **Real-world trigger:** A user has an open Checkout in one tab and clicks Subscribe in another tab (switching plans or double-clicking) while Stripe experiences a 500/503 outage or network blip. `POST /v1/checkout/sessions/:id/expire` fails, the `catch` fallback calls `GET /v1/checkout/sessions/:id`, and that retrieval also fails. The route still answers 500 with no Checkout URL (so no second Checkout opens), but `apps/api/src/app.ts:302` reports the fallback `retrieve` error to GlitchTip instead of the original `expire` failure. Rated MEDIUM: violates `test-every-fallback-path` on the payment/Checkout path with a real outage trigger.

**Evidence**

```ts
  async function closeCheckout(sessionId: string): Promise<Stripe.Subscription | null> {
    try {
      await stripe.checkout.sessions.expire(sessionId)
      return null
    } catch (error) {
      const session = await stripe.checkout.sessions.retrieve(sessionId, {
        expand: ['subscription'],
      })
      if (session.status === 'open') throw error
      return subscriptionPaidBy(session)
    }
  }
```

**Failure mode** - When `stripe.checkout.sessions.expire(sessionId)` rejects (for example, `500 ORIGINAL_EXPIRE_FAILURE` or a `400` because the session completed just before expiry) and `stripe.checkout.sessions.retrieve(sessionId, { expand: ['subscription'] })` also rejects (for example, `503 FALLBACK_RETRIEVE_FAILURE`), the unhandled rejection from `retrieve` replaces `error`. Proved by `node docs/reviews/stillstats-645/repro/close-checkout-fallback.mjs`, which fails on HEAD with `AssertionError: Expected values to be strictly equal: 503 !== 500` because `FALLBACK_RETRIEVE_FAILURE` surfaced instead of `ORIGINAL_EXPIRE_FAILURE`. In addition, the only expiry-failure test (`apps/api/src/checkout.test.ts:386-395`) uses `stripe.failCheckoutExpiries(500)`, under which `retrieve` succeeds; no test exercises the path where `retrieve` fails.

**Recommended fix**

```diff
   async function closeCheckout(sessionId: string): Promise<Stripe.Subscription | null> {
     try {
       await stripe.checkout.sessions.expire(sessionId)
       return null
     } catch (error) {
-      const session = await stripe.checkout.sessions.retrieve(sessionId, {
-        expand: ['subscription'],
-      })
+      let session: Stripe.Checkout.Session
+      try {
+        session = await stripe.checkout.sessions.retrieve(sessionId, {
+          expand: ['subscription'],
+        })
+      } catch {
+        throw error
+      }
       if (session.status === 'open') throw error
       return subscriptionPaidBy(session)
     }
   }
```

Add a test control on `FakeStripe` (such as `failCheckoutRetrievals(status: number | null)`) in `packages/fake-stripe/src/index.ts`, and add a test in `apps/api/src/checkout.test.ts` where both expiry (e.g. 500) and session retrieval (e.g. 503) fail, asserting: (1) `POST /api/me/checkout` answers 500 with no `/c/pay/` URL, (2) `api.reporter.reports[0]?.error` carries the original 500 expiry error (not the 503 retrieval error), and (3) if the earlier session had already been paid, delivering its webhook still records the subscription (backstop holds).

**Remediation brief**

- **Design intent:** `closeCheckout` expires one open Checkout Session. Because Stripe refuses `expire` with 400 when the customer paid or the session expired in the meantime, `catch` retrieves the session with `expand: ['subscription']` to check its current status: `open` rethrows the original expiry error, `expired` returns `null`, and `complete` returns any live subscription. If the fallback retrieval itself fails, the original expiry error must surface, `startCheckout` must reject without returning a URL, nothing is written to Postgres, and Stripe's webhook remains the backstop for any payment that completed.
- **Full surface:** `apps/api/src/billing.ts:551-562` (`closeCheckout`), `packages/fake-stripe/src/index.ts:110-114` (`FakeStripe` interface) and `:566-579` (`checkoutSessionRoute` `retrieve` branch), `apps/api/src/checkout.test.ts:386-395` (add fallback-failure test alongside the existing expiry-failure test). `closeCheckout` has two call sites (`apps/api/src/billing.ts:620` and `:624`); both inherit the fix.
- **Must preserve:** All existing `closeCheckout` behaviours: successful expiry returns `null`; refused expiry on a session paid in the meantime returns the live subscription (`apps/api/src/checkout.test.ts:319`); refused expiry on an already-expired session returns `null` (`apps/api/src/checkout.test.ts:260`); refused expiry when `retrieve` succeeds and finds the session still `open` rethrows the expiry error and returns 500 with no URL (`apps/api/src/checkout.test.ts:386`). Pinned by `pnpm vitest run apps/api/src/checkout.test.ts packages/fake-stripe/src/fake-stripe.test.ts`.
- **Do not touch:** The write-then-read `create` before `list` order and the unfiltered `checkout.sessions.list` call (Reviewed and Dismissed bullets 1 and 2).
- **Proof:** `node docs/reviews/stillstats-645/repro/close-checkout-fallback.mjs` (red on HEAD: exits non-zero because `503 FALLBACK_RETRIEVE_FAILURE` masks `500 ORIGINAL_EXPIRE_FAILURE`; must exit 0 after the fix), plus `pnpm vitest run apps/api/src/checkout.test.ts packages/fake-stripe/src/fake-stripe.test.ts` with the new fallback-failure test.

### 2. Two new Checkout tests in `apps/api/src/checkout.test.ts` do not prove the rules they claim — MEDIUM

- **Location:** `apps/api/src/checkout.test.ts:336-355`, `apps/api/src/checkout.test.ts:415-427` (and weaken-against-base gap at `:279-295`)
- **Attribution:** Introduced. Neither test exists at `$BASE` (`git show c44ee823:apps/api/src/checkout.test.ts | grep -n 'about to expire\|recorded that way'` returns no matches; added in `549789b3`).
- **Real-world trigger:** Test coverage gap (`tests-can-go-red`): a regression that stamps the immediate subscription record in `apps/api/src/routes/billing.ts:252` with `tx.now` instead of `subscription.created` would silently drop a delayed `customer.subscription.deleted` or `customer.subscription.updated` event created before the second Checkout click (leaving a canceled user permanently Pro), and a regression that stops expiring a nearly-expired Checkout Session would leave two sessions payable, without either test failing.

**Evidence**

```ts
  test("the late events of a Checkout recorded that way change nothing, and a later one's status still lands", async ({
    web,
  }) => {
    const { api, browser, userId, stripe } = await opened(web)
    const paid = await sessionOf(await checkout(browser, 'monthly'))
    pay(stripe, userId, paid, 'sub_paid')
    await checkout(browser, 'monthly')
    const fields = { userId, subscription: 'sub_paid', customer: 'cus_sub_paid' }

    await deliverStripeEvent(api, subscriptionCreatedEvent(fields))
```

```ts
  test('a Checkout about to expire is closed, not answered again', async ({ web, clock }) => {
    const api = await startApi(web, { billing: testBilling, clock: clock.now })
    const { browser } = await ownedChannel(api)
    const stripe = fakeStripeOf(api)
    const hours = (count: number) => new Date(clock.now().getTime() + count * 60 * 60 * 1000)
    const [soon, later] = [hours(-23.5), clock.now()]
    stripe.setNow(soon)
    const first = await sessionOf(await checkout(browser, 'monthly'))
    stripe.setNow(later)

    expect(await sessionOf(await checkout(browser, 'monthly'))).not.toBe(first)
  })
```

**Failure mode**

1. In `"the late events of a Checkout recorded that way change nothing, and a later one's status still lands"` (`:336-355`):
   - Line 342 awaits `checkout(browser, 'monthly')` without asserting `409` or checking `storedSubscriptions(web, userId)` before webhook delivery. On `$BASE` (where Checkout never records the subscription), line 342 answers 200 and lines 345-354 still pass green once `subscriptionCreatedEvent` inserts the row.
   - All three webhook helpers (`subscriptionCreatedEvent`, `subscriptionCheckoutEvent`, `subscriptionDeletedEvent`) omit `created`, so they default to `new Date()` (`apps/api/test/stripe.ts:99`), which is after the second `checkout` call and ~40 days after `seedStripeSubscription`'s default `periodStart` (`2026-11-17T12:00:00.000Z`). If `apps/api/src/routes/billing.ts:252` were broken to stamp `eventCreated` with `tx.now` instead of `new Date(subscription.created * 1000)`, every event in this test would still have `event.created >= tx.now`, so the test would still pass green even though a delayed deletion created between `subscription.created` and the second Checkout click would be dropped as stale (`event_created < stored.updated_at` in `record_user_subscription`).
2. In `'a Checkout about to expire is closed, not answered again'` (`:415-427`):
   - Line 426 asserts only `expect(...).not.toBe(first)` and never checks that `first` was closed (`pay(stripe, userId, first, 'sub_first')` is `false`). On `$BASE`, `startCheckout` always opened a new session and never reused `first`, so the assertion already passes on `$BASE`, and on HEAD it only guards the "not answered again" half of its name, not the "is closed" half.
3. In `"another user's open Checkout, and a tip's, stay open"` (`:279-295`):
   - Capturing the owner's first session (`const ownFirst = await sessionOf(await checkout(browser, 'monthly'))`) and also asserting `expect(pay(stripe, userId, ownFirst, 'sub_own')).toBe(false)` proves the expiry loop actually ran in the same test (turning it red against `$BASE` as well) while sparing the other user and tip.

**Recommended fix**

In `apps/api/src/checkout.test.ts`:

- In `:336-355`: inject `{ web, clock }`, start the API with `clock: clock.now`, seed the subscription with `periodEnd` derived from `paidAt = new Date(clock.now().getTime() - 60_000)` (so `subscription.created` is `paidAt`, 60 seconds before the second Checkout click at `clock.now()`), assert the second `checkout(browser, 'monthly')` returns `409` and `storedSubscriptions(web, userId)` already equals `[{ subscription: 'sub_paid', status: 'active' }]` before delivering events, then deliver `subscriptionCreatedEvent({ ...fields, created: paidAt })` and `subscriptionCheckoutEvent({ ...fields, id: paid, created: paidAt })` (still `active`), and finally deliver `subscriptionDeletedEvent({ ...fields, endedAt: canceledAt, created: canceledAt })` with `canceledAt = new Date(clock.now().getTime() - 30_000)` (strictly between `subscription.created` and `clock.now()`), asserting `status: 'canceled'` and `api.reporter.reports` is `[]`.
- In `:415-427`: read `userId = await userIdOf(web, owner.email)`, keep the `not.toBe(first)` check, and also assert `expect(pay(stripe, userId, first, 'sub_first')).toBe(false)`.
- In `:279-295`: capture `const ownFirst = await sessionOf(await checkout(browser, 'monthly'))`, then after `await sessionOf(await checkout(browser, 'annual'))` also assert `expect(pay(stripe, userId, ownFirst, 'sub_own')).toBe(false)`.

**Remediation brief**

- **Design intent:** Every test in `apps/api/src/checkout.test.ts` states and proves a single rule introduced by `#645` (`tests-can-go-red`, `tests-state-a-rule`): in particular, recording a paid subscription at `subscription.created` rather than `now` exists specifically so delayed events created after the subscription started but before the second Checkout click still land (`apps/api/src/routes/billing.ts:249-252`), and replacing a nearly-expired session must also expire it so the user cannot pay both.
- **Full surface:** `apps/api/src/checkout.test.ts:279-295`, `:336-355`, and `:415-427`. No production code changes are needed for this finding.
- **Must preserve:** All 33 tests in `apps/api/src/checkout.test.ts` pass on HEAD.
- **Do not touch:** Test 8 (`apps/api/src/checkout.test.ts:357-384`, `'a paid Checkout whose subscription has ended does not stop the user from subscribing again'`) — while it passes on `$BASE` because `$BASE` never read past sessions, it is a live mutation guard on HEAD (removing `endedStatuses.includes(subscription.status)` from `subscriptionPaidBy` turns it red).
- **Proof:** Verify the strengthened tests go red against the broken behaviours before committing: (1) temporarily replacing `new Date(subscription.created * 1000)` with `tx.now` at `apps/api/src/routes/billing.ts:252` must make test `:336-355` fail with status staying `'active'` instead of `'canceled'`, and (2) `pnpm vitest run apps/api/src/checkout.test.ts` passes with the strengthened assertions intact.

### 3. Comment hygiene — LOW (aggregated)

- `apps/api/src/billing.ts:283-286` — `The clock a failed price read's window and a block preview's proration date run on. Unset, system time.` → `The clock a failed price read's window, Checkout's session list and remaining-time checks, and a block preview's proration date run on. Unset, system time.`
- `apps/web/src/app.test.ts:12529-12530` — `// A payment whose webhook is late leaves the screen offering Pro to someone who has it: the API` / `// refuses the Checkout, and the screen reads what is true and says no error (stillstats#645).` restates the test name on `:12531` → delete both lines.
- `packages/fake-stripe/src/fake-stripe.test.ts:42-43` — `// The list is newest first, in pages, from a creation time on; only an open session expires or` / `// takes a payment, and neither leaves it a URL.` restates the assertions at `:44-59` → delete both lines.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **Listing `checkout.sessions.list` without a `status` filter (scanning expired sessions across the account in the last 48 hours)** - Deliberate and required for correctness: splitting into two calls (`status: 'open'` and `status: 'complete'`) creates a TOCTOU gap where a session completing between the two calls appears in neither list. A single unfiltered list is atomic per session and follows Stripe's read-after-write guidance (`docs.stripe.com/search`). Filtering by `customer` is also impossible for a first-time subscriber (`customerId === null`). Do not split the list call.
- **Creating a new Checkout Session before listing existing sessions (`apps/api/src/billing.ts:593` before `:605`)** - Deliberate write-then-read concurrency protocol: listing before creating would allow two concurrent requests with no prior open session to both see `[]`, both create a session, and both return live URLs. Creating first guarantees the second creation sees the first in `list` and closes one. Do not reorder.
- **Concurrent `monthly` and `annual` requests returning `open[0]`'s plan to an overlapping click, or a 3-request cross-plan race expiring all three** - By design for two clicks (`open[0]` is the user's last click, and Stripe's page shows the price before payment). A 3-request cross-plan race (open `S1` monthly, concurrent `S2` annual and `S3` monthly interleaved so `S2` expires `S1` while `S3` picks `S1` and expires `S2` and `S3`) leaves 0 open sessions rather than 2 (never charges twice), requires 3 cross-plan requests within one Stripe round trip, and self-heals on the next click.
- **Completed session with `payment_status: 'unpaid'` and `subscription.status: 'incomplete'` (async payment) refused as `already_subscribed`** - Correct and consistent with `packages/entitlements/src/entitlements.ts:36-39` and `apps/api/src/checkout.test.ts:150`: an `incomplete` subscription can still settle and charge, so a second Checkout risks double billing; `subscriptionSnapshotOf` maps `incomplete` to `null` status and `record_user_subscription` inserts it as `incomplete` (`canSubscribe: false`, `canManage: true`, `blocks: 0`).
- **Restricted API key (`rk_...`) permissions for `checkout.sessions.list`, `retrieve`, and `expire`** - Covered by `docs/deploy.md:170`, which already requires write on Checkout Sessions (grants read, list, retrieve, and expire) and write on Subscriptions (covers `expand: ['data.subscription']`).
- **`apps/api/src/routes/billing.ts:251-254` ignoring the `RecordedSubscription` return value of `recordSubscription`** - Safe: Stripe still delivers the subscription webhooks for every paid Checkout, and `receiveSubscription` (`apps/api/src/routes/stripe-events.ts:113-118`) reports `other_subscription` to GlitchTip there.
- **`apps/web/src/App.tsx:295` treating any `409` from `POST /api/me/checkout` as `already_subscribed`, and tracking `checkout_started` before `fetch`** - Verified all refusal codes in `apps/api/src/routes/billing.ts:82-87` and `:235-255`: `already_subscribed` is the only `409` on `/api/me/checkout` (`invalid_plan` is 400, `not_owner` is 403, `not_found` is 404). Tracking `checkout_started` on click was pre-existing on `$BASE` and pinned by `apps/web/src/app.test.ts:12516`. Both `Settings` (`App.tsx:1793`) and `Upgrade` (`App.tsx:1866`) route through `subscribe(plan)`.
- **Legacy `POST /api/channels/:channelId/checkout` route** - Calls the shared `startCheckout(c, channelId)` handler (`apps/api/src/routes/billing.ts:277`), inheriting the full single-open-Checkout and record-if-paid behaviour.
- **Pre-existing Biome warning in `apps/web/src/app.test.ts:72-74` (`noUnusedImports`: `LayoutCard`, `layoutFormatVersion`)** - Present at `$BASE` (`git show c44ee823:apps/web/src/app.test.ts | sed -n '68,78p'`), far from this branch's edit at `:12529`. Out of scope.
- **`README.md:101` update** - Matches the code on every claim (`price` metadata, 48-hour window, oldest open at newest price with >= 1 hour left or else newest, expire others, nothing stored, live paid subscription recorded and refused `409 already_subscribed`, web app re-reads entitlements with no alert). No em-dashes, no private terms.

## Minor / nits

- `apps/api/src/billing.ts:614`: `session.metadata?.[priceMetadataKey] === open[0]?.metadata?.[priceMetadataKey]` evaluates `undefined === undefined` as `true` if two open sessions both lacked `metadata.price` (only reachable during a rolling deploy if an old container opened a session after a new container while another unpriced session existed). Guarding with `const wantedPrice = open[0]?.metadata?.[priceMetadataKey]` and `wantedPrice !== undefined && ...` avoids that corner case.
- `packages/fake-stripe/src/index.ts:550-554`: `GET /v1/checkout/sessions` does not validate `limit` or answer 400 for an unknown `starting_after` cursor (where `findIndex` returning `-1` yields `start = 0`), unlike `GET /v1/refunds` at `:1166-1180`. Test infrastructure only; `stripe-node` sends valid cursors.
- `apps/api/src/checkout.test.ts:260`: test name says "two Checkouts opened at the same moment", while the body fires three concurrent requests (stronger than two).

## Test quality

Tests added: 13 (11 in `apps/api/src/checkout.test.ts`, 1 in `apps/web/src/app.test.ts`, 1 extended block in `packages/fake-stripe/src/fake-stripe.test.ts`). Removal tests found: 0. Base-checkout oracle via `git worktree add`: not run (prohibited in non-Claude reviewer runs); audited by tracing each test against `git show c44ee823:<path>`.

- **Passes unchanged against `$BASE` / missing key assertion (Confirmed Finding 2):**
  - `apps/api/src/checkout.test.ts:336-355` (`"the late events of a Checkout recorded that way change nothing, and a later one's status still lands"`): does not assert `409` or pre-webhook persistence after the second `checkout`, and uses `new Date()` for event timestamps so it cannot catch a broken `subscription.created` stamp at `apps/api/src/routes/billing.ts:252`. Strengthen per Finding 2.
  - `apps/api/src/checkout.test.ts:415-427` (`'a Checkout about to expire is closed, not answered again'`): asserts only `not.toBe(first)` (already true at `$BASE`), never that `first` was closed. Strengthen with `expect(pay(stripe, userId, first, 'sub_first')).toBe(false)`.
  - `apps/api/src/checkout.test.ts:279-295` (`"another user's open Checkout, and a tip's, stay open"`): passes at `$BASE` because `$BASE` never expired sessions, though it is a live guard on HEAD against dropping the `userMetadataKey` filter. Strengthen by also asserting the owner's own earlier session closed.
- **Passes against `$BASE` by design, live guard on HEAD (keep as-is):**
  - `apps/api/src/checkout.test.ts:357-384` (`'a paid Checkout whose subscription has ended does not stop the user from subscribing again'`): passes at `$BASE` because `$BASE` never read past sessions, and goes red on HEAD if `endedStatuses` is dropped from `subscriptionPaidBy`.
- **Missing fallback-failure test (Confirmed Finding 1):**
  - `apps/api/src/checkout.test.ts:386-395` tests `expire` failing when `retrieve` succeeds, leaving the `retrieve`-fails path in `closeCheckout`'s `catch` untested (`test-every-fallback-path`).
- **Remaining 8 new/extended tests:** Red against `$BASE`, assert real outcomes, no tautology shapes found.

## Before opening the PR

- **CI readiness:** `pnpm -r typecheck`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, `node lint/test-limits.mjs`, and 17 Stripe/web/worker/DB test files (1,224 tests) all pass. `pnpm exec biome check` on the 10 changed files reports 0 errors and 1 pre-existing `noUnusedImports` warning at `apps/web/src/app.test.ts:72-74`.
- **Commit hygiene:** Working tree had 0 uncommitted changes and 1 clean commit (`549789b3`). Remediate Findings 1, 2, and 3 (one commit per finding) before opening the PR.
- **Likely reviewer asks:** Nick's manual Stripe sandbox/production walk (per `checkout.test.ts:1-4` `// Limits:` header) verifying `GET /v1/checkout/sessions` with `expand[]=data.subscription` and `POST /v1/checkout/sessions/:id/expire` under the live restricted API key (`rk_...`) and Managed Payments.

## Verdict

**Not ready to open a PR.** Gate before opening: fix **Finding 1 (MEDIUM)** (`closeCheckout` fallback error preservation + fallback-failure test) and **Finding 2 (MEDIUM)** (strengthen the two weak Checkout tests and the non-interference test). **Finding 3 (LOW)** (comment hygiene) is cheap enough to fold in with the remediation pass.

## Remediation: 2026-12-27

| Finding    | Commit     | Proof                                                                                                                                         | Verify verdict             |
| ---------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| 1 (MEDIUM) | `8552c0af` | red to green: the new test reported 503 before the fix and the refused expiry's 500 after it, and `repro/close-checkout-fallback.mjs` exits 0 | proved by execution        |
| 2 (MEDIUM) | `7ace268c` | the late event test fails with the record stamped now, and the expiring page and other user tests fail with the closing removed               | proved by execution        |
| 3 (LOW)    | deferred   | its `checkoutsOf` order and price comments left with the code they described                                                                  | listed in the pull request |

`repro/close-checkout-fallback.mjs` gained a stand-in for the subscription search, which review 2 finding 1's fix calls.
