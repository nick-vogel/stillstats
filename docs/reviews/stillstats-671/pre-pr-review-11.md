# Pre-PR review: stillstats#671 answer an add of a block by what Stripe holds (#40, #42, #68)

**Branch:** `stillstats-671-add-block-answers` vs `origin/main` (merge-base `0ad498028328b7fad46d2e83e362bf0c11852f65`, `Merge pull request #775 from nick-vogel/stillstats-671-unknown-user-alerts-only`)
**Reviewed at:** HEAD `0d877f7792b1df9db919f573a581fce07bf54f60` (`stillstats#40 stillstats#42 stillstats#68 answer an add of a block by what Stripe holds`) + 0 files with uncommitted changes, 5 files total, +252 / -31
**Reviewed against:** `nick-vogel/stillstats#671` (epic) and sub-issues `stillstats#40`, `stillstats#42`, `stillstats#68`; commit `0d877f7792b1df9db919f573a581fce07bf54f60`; `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `row-level-security-tests.md`, `youtube-test-limits.md`), `~/.claude/rules/` (`tests-can-go-red.md`, `measured-claims.md`), `~/.claude/docs/review/rules/`, `CONTEXT.md`, `docs/adr/0024-pro-in-blocks-of-4-channels-on-the-users-subscription.md`, `README.md`, `apps/api/node_modules/stripe`, and Stripe API docs (`docs.stripe.com/error-codes`, `docs.stripe.com/error-low-level`, `docs.stripe.com/api/errors`)
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check                                                                              | Method                                                                                                                                                                                                                                                                                                                | Result                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Typecheck                                                                          | `pnpm typecheck`                                                                                                                                                                                                                                                                                                      | Passed (19 workspace projects, 0 errors)                                                                                                                                                                                                                                                                        |
| Lint and test-limits                                                               | `pnpm lint` and `pnpm exec biome check README.md apps/api/src/add-block.test.ts apps/api/src/billing.ts apps/api/src/routes/billing.ts apps/api/test/start-api.ts`                                                                                                                                                    | Passed (0 errors; 101 pre-existing warnings in unrelated historical files; 0 diagnostics on the 5 touched files)                                                                                                                                                                                                |
| Private-terms check                                                                | `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                                                                        | Passed (0 findings)                                                                                                                                                                                                                                                                                             |
| Target suite (`add-block.test.ts`)                                                 | `pnpm exec vitest run apps/api/src/add-block.test.ts`                                                                                                                                                                                                                                                                 | Passed (34/34 tests, including all 5 new tests and 1 modified test)                                                                                                                                                                                                                                             |
| Sibling billing, Stripe, web settings, and fake-stripe suites                      | `pnpm exec vitest run apps/api/src/remove-block.test.ts apps/api/src/checkout.test.ts apps/api/src/subscription-changes.test.ts apps/api/src/subscription-events.test.ts apps/api/src/billing-settings.test.ts` and `pnpm exec vitest run apps/web/src/settings.test.ts packages/fake-stripe/src/fake-stripe.test.ts` | Passed (201/201 tests across 7 suites)                                                                                                                                                                                                                                                                          |
| Phase 4.5 base-code oracle (`$BASE` `billing.ts` + `routes/billing.ts`)            | Extracted `git show 0ad49802:apps/api/src/billing.ts` and `apps/api/src/routes/billing.ts` into a `mktemp -d` folder (no `git worktree add`) and ran `apps/api/src/add-block.test.ts` via Vitest `resolveId` swap                                                                                                     | 3/34 failed at `$BASE` (the 3 primary proofs for `#40`, `#42`, `#68`); 31/34 passed, including 3 touched tests: 1 legitimate regression guard (`add-block.test.ts:818`), 1 missing-`Date` fallback test (`add-block.test.ts:491`, Finding 2), and 1 concurrent replay test (`add-block.test.ts:550`, Finding 1) |
| Phase 5 execution probe: concurrent replay test (`add-block.test.ts:550-567`)      | Ran the exact `Promise.all([addBlock(browser, confirm), addBlock(browser, confirm)])` flow 5 times in `mktemp -d`, logging HTTP statuses, bodies, and `stripe.requests` `POST` counts, then ran with a `GET /v1/subscriptions/:id` barrier                                                                            | Confirmed Finding 1: without a barrier, 5/5 runs returned `[200, 409 blocks_changed]` with `postReqCount: 1` (Stripe replay never ran). With a `GET` barrier, both confirms reached `POST`, returned `[200, 200]`, sent `2` `POST` requests with `1` Stripe update, and queued `1` reporting job                |
| Phase 5 mutation proof: missing-`Date` fallback test (`add-block.test.ts:491-507`) | Mutated `answeredAt`'s fallback in a `mktemp -d` copy of `apps/api/src/billing.ts` to `now().getTime() + 60_000` and ran `apps/api/src/add-block.test.ts -t "carries no Date header"`                                                                                                                                 | Confirmed Finding 2: test passed (`1 passed                                                                                                                                                                                                                                                                     | 33 skipped`) despite stamping 60 seconds into the future                                                                                                      |
| Stripe SDK and API contract check                                                  | Inspected `apps/api/node_modules/stripe/cjs/{Error.js,RequestSender.js,platform/PlatformFunctions.js,platform/NodePlatformFunctions.js}` and searched `docs.stripe.com` for `idempotency_key_in_use` and `409`                                                                                                        | Verified: Node defaults to `NodeHttpClient` (`lastResponse.headers.date` is lowercase `string                                                                                                                                                                                                                   | undefined`) and `maxNetworkRetries = 2`(3 attempts, retrying 409);`generateV1Error`maps 409 to`StripeAPIError extends StripeError`with`error.code = raw.code` |
| Full workspace `pnpm test`, `pnpm test:browser`, live Stripe sandbox               | Not run                                                                                                                                                                                                                                                                                                               | Out of scope for this 5-file billing slice; live Stripe sandbox requires human credentials and is already noted in `add-block.test.ts:1-11`                                                                                                                                                                     |

**Overall:** All three production changes (`stillstats#40` reading Stripe's `Date` header in `answeredAt`, `stillstats#42` mapping `409 idempotency_key_in_use` to `preview_expired`, and `stillstats#68` checking Stripe's attached schedule in `previewBlock`) are sound, well-bounded, and proved red-to-green by their primary tests. No production defects were found. One MEDIUM test-quality defect blocks the PR: the second `#42` concurrency test claims to cover Stripe replaying the first confirm's response, but without a `GET` barrier it never sends a second `POST` to Stripe and instead falls back to `409 blocks_changed` on every run, duplicating the sequential test above it. One LOW test-strength finding covers the missing-`Date` fallback test not pinning the fallback timestamp.

## Confirmed Issues

### 1. Concurrent idempotent-replay test never reaches Stripe's replay path and duplicates the `blocks_changed` test — MEDIUM

- **Location:** `apps/api/src/add-block.test.ts:550-567`
- **Attribution:** Introduced — added in `0d877f7792b1df9db919f573a581fce07bf54f60` (`stillstats#40 stillstats#42 stillstats#68 answer an add of a block by what Stripe holds`); `git show 0ad49802:apps/api/src/add-block.test.ts | grep -n "answers the second as the first"` returns nothing.
- **Real-world trigger:** Test coverage gap (`tests-can-go-red`, `tests-state-a-rule`, `tautology-audit.md`) for `stillstats#42`: the test asserts coverage of two concurrent confirms where Stripe answers the second from the first's cached response, but never exercises that path in practice. Rated MEDIUM per `tautology-audit.md` (tautological test claiming coverage the branch does not have).
  **Evidence** — `apps/api/src/add-block.test.ts:550-567`:
```ts
  test('two confirms of the same preview at once buy one block when Stripe answers the second as the first (stillstats#42)', async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, { billing: testBilling })
    const { browser, stripe } = await subscribedOwner(web, clock, api)
    const confirm = { blocks: 2, prorationDate: nowSeconds() }

    const answers = await Promise.all([addBlock(browser, confirm), addBlock(browser, confirm)])

    expect(answers.map(({ status }) => status)).toContain(200)
    for (const answer of answers) {
      expect(await answer.json()).toEqual(
        answer.status === 200 ? { blocks: 2 } : { refusal: 'blocks_changed' },
      )
    }
    expect(stripe.subscriptionUpdates).toHaveLength(1)
    expect(await stripeQuantityOf(stripe)).toBe(2)
    expect((await entitlementsOf(browser)).blocks).toBe(2)
  })
```
**Failure mode** — `POST /api/me/blocks` runs `blockSubscriptionOf` inside the test harness's single transaction connection (`apps/api/src/routes/billing.ts:346`) and then `GET /v1/subscriptions/:id` (`blockOf`) before `POST /v1/subscriptions/:id`. Without synchronization holding both `GET`s while `quantity === 1`, the first confirm finishes updating FakeStripe (`quantity = 2`) before the second confirm runs `GET /v1/subscriptions/:id`, so the second confirm returns `409 blocks_changed` without ever sending a second `POST /v1/subscriptions/:id` to Stripe. Proved by execution: across 5/5 probe runs, `answers` was `[200, 409]` (`[{ blocks: 2 }, { refusal: 'blocks_changed' }]`) with `getReqCount: 2` and `postReqCount: 1`. Because the test accepts `answer.status === 200 ? { blocks: 2 } : { refusal: 'blocks_changed' }`, it passes unchanged against `$BASE` and silently duplicates the sequential `blocks_changed` test at `apps/api/src/add-block.test.ts:509-524`.

**Recommended fix** — Gate the first two `GET /v1/subscriptions/:id` calls through `inFrontOfStripe` so both concurrent confirms read `quantity === 1` and both send `POST /v1/subscriptions/:id` under the same idempotency key, then assert both return `200 { blocks: 2 }`, Stripe received 2 `POST` requests with one update, and the fifth channel queued only 1 reporting job:

```diff
-  test('two confirms of the same preview at once buy one block when Stripe answers the second as the first (stillstats#42)', async ({
-    web,
-    clock,
-  }) => {
-    const api = await startApi(web, { billing: testBilling })
-    const { browser, stripe } = await subscribedOwner(web, clock, api)
-    const confirm = { blocks: 2, prorationDate: nowSeconds() }
-
-    const answers = await Promise.all([addBlock(browser, confirm), addBlock(browser, confirm)])
-
-    expect(answers.map(({ status }) => status)).toContain(200)
-    for (const answer of answers) {
-      expect(await answer.json()).toEqual(
-        answer.status === 200 ? { blocks: 2 } : { refusal: 'blocks_changed' },
-      )
-    }
-    expect(stripe.subscriptionUpdates).toHaveLength(1)
-    expect(await stripeQuantityOf(stripe)).toBe(2)
-    expect((await entitlementsOf(browser)).blocks).toBe(2)
-  })
+  test('two confirms of the same preview at once buy one block when Stripe answers the second as the first (stillstats#42)', async ({
+    web,
+    findJobs,
+    clock,
+  }) => {
+    let reads = 0
+    const bothRead = Promise.withResolvers<void>()
+    const api = await startApi(web, {
+      billing: testBilling,
+      stripeFront: inFrontOfStripe(async (req) => {
+        if (req.method === 'GET' && /^\/v1\/subscriptions\/[^/]+$/.test(req.url ?? '')) {
+          reads += 1
+          if (reads === 2) bothRead.resolve()
+          if (reads <= 2) await bothRead.promise
+        }
+        return false
+      }),
+    })
+    const { browser, stripe, owned } = await subscribedOwner(web, clock, api)
+    const fifth = owned[4] ?? ''
+    const downloadsBefore = (await downloadsOf(findJobs, fifth)).length
+    const requestsBefore = stripe.requests.length
+    const confirm = { blocks: 2, prorationDate: nowSeconds() }
+
+    const answers = await Promise.all([addBlock(browser, confirm), addBlock(browser, confirm)])
+
+    expect(answers.map(({ status }) => status)).toEqual([200, 200])
+    expect(await Promise.all(answers.map((answer) => answer.json()))).toEqual([
+      { blocks: 2 },
+      { blocks: 2 },
+    ])
+    const posts = stripe.requests
+      .slice(requestsBefore)
+      .filter(
+        ({ method, path }) => method === 'POST' && path === '/v1/subscriptions/sub_test_stillstats',
+      )
+    expect(posts).toHaveLength(2)
+    expect(new Set(posts.map(({ idempotencyKey }) => idempotencyKey)).size).toBe(1)
+    expect(stripe.subscriptionUpdates).toHaveLength(1)
+    expect(await stripeQuantityOf(stripe)).toBe(2)
+    expect((await entitlementsOf(browser)).blocks).toBe(2)
+    expect(await downloadsOf(findJobs, fifth)).toHaveLength(downloadsBefore + 1)
+  })
```
**Remediation brief**

- **Design intent:** `POST /api/me/blocks` sends a deterministic `Idempotency-Key` (`add-block-${subscriptionId}-${prorationDate}-${blocks}`) so two concurrent confirms of the same preview that both pass `blockOf` before either updates Stripe either hit `409 idempotency_key_in_use` (covered by `add-block.test.ts:526-548`) or have Stripe replay the first `200` response to the second (covered here). In the replay case, both callers receive `200 { blocks: 2 }`, Stripe executes only one subscription update across two `POST`s sharing one key, and `recordSubscription` stays idempotent without queuing a second `ensureReportingJob`.
- **Full surface:** `apps/api/src/add-block.test.ts:550-567` (uses existing helpers `inFrontOfStripe` at `:106`, `downloadsOf` at `:181`, `stripeQuantityOf` at `:168`, `entitlementsOf` at `:173`). No production files change.
- **Must preserve:** All 34 tests in `apps/api/src/add-block.test.ts`, including the sequential `blocks_changed` test (`:509-524`) and the 409 `idempotency_key_in_use` test (`:526-548`). Note that `stripeQuantityOf(stripe)` calls `stripe.origin` directly, bypassing `stripeFront`, and gating only `reads <= 2` ensures later `GET`s never block.
- **Do not touch:** `apps/api/src/billing.ts:812-835` (the `idempotency_key_in_use` catch and `preview_expired` refusal were verified and cleared in Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run apps/api/src/add-block.test.ts -t "answers the second as the first"` must pass, and temporarily removing the `idempotencyKey` option at `apps/api/src/billing.ts:822` must make this test fail red (because `stripe.subscriptionUpdates` will have length 2 instead of 1, or the key uniqueness check will fail).

### 2. Missing-`Date` fallback test does not verify that the fallback stamps the API's floored clock — LOW

- **Location:** `apps/api/src/add-block.test.ts:491-507`
- **Attribution:** Introduced — added in `0d877f7792b1df9db919f573a581fce07bf54f60` (`stillstats#40 stillstats#42 stillstats#68 answer an add of a block by what Stripe holds`); `git show 0ad49802:apps/api/src/add-block.test.ts | grep -n "carries no Date header"` returns nothing.
- **Real-world trigger:** No production user path (the production fallback in `apps/api/src/billing.ts:407-411` is correct); this is a test-assertion weakness (`tests-can-go-red`, `tests-state-a-rule`) on the fallback test for `stillstats#40`. Capped at LOW because the fallback code itself is defect-free and the test already goes red if the `Number.isNaN` guard is removed or returns epoch 0.
  **Evidence** — `apps/api/src/add-block.test.ts:491-507`:
```ts
  test("an answer of Stripe's that carries no Date header is recorded by the API's clock, and the raise's own event changes nothing (stillstats#40)", async ({
    web,
    clock,
  }) => {
    const api = await startApi(web, {
      billing: testBilling,
      stripeFront: inFrontOfStripe((_req, res) => {
        res.sendDate = false
        return false
      }),
    })
    const { browser, userId } = await subscribedOwner(web, clock, api)

    expect((await addPreviewed(browser)).status).toBe(200)

    expect((await entitlementsOf(browser)).blocks).toBe(2)
    const raise = subscriptionUpdatedEvent({ userId, quantity: 2, price: keptPrice, periodEnd })
    expect((await deliverStripeEvent(api, raise)).status).toBe(200)
    expect((await entitlementsOf(browser)).blocks).toBe(2)
  })
```
**Failure mode** — `startApi` is called without `clock: clock.now`, and the follow-up webhook `raise` carries `quantity: 2` when stored `blocks` is already `2`. Whether `answeredAt`'s fallback uses `now()`, ignores `now()` in favour of `Date.now()`, fails to floor sub-second milliseconds, or stamps 60 seconds in the future, `deliverStripeEvent(api, raise)` returns `200` and `blocks` stays `2`. Proved by execution: mutating `apps/api/src/billing.ts:409` to `now().getTime() + 60_000` still left this test passing (`1 passed | 33 skipped`).

**Recommended fix** — Inject `clock: clock.now`, advance `clock` past system time so `now()` differs from `Date.now()`, and bracket the stored timestamp by delivering an older `quantity: 1` event one second before the floored clock (must be ignored, keeping `blocks === 2`) and a cancellation at the exact floored clock second (must land, setting `blocks === 0`):

```diff
-  test("an answer of Stripe's that carries no Date header is recorded by the API's clock, and the raise's own event changes nothing (stillstats#40)", async ({
+  test("an answer of Stripe's that carries no Date header is recorded at the API's clock floored to the second (stillstats#40)", async ({
     web,
     clock,
   }) => {
     const api = await startApi(web, {
       billing: testBilling,
+      clock: clock.now,
       stripeFront: inFrontOfStripe((_req, res) => {
         res.sendDate = false
         return false
       }),
     })
     const { browser, userId } = await subscribedOwner(web, clock, api)
+    clock.advance(30_000)
+    const stamped = new Date(Math.floor(clock.now().getTime() / 1000) * 1000)
 
     expect((await addPreviewed(browser)).status).toBe(200)
-
     expect((await entitlementsOf(browser)).blocks).toBe(2)
-    const raise = subscriptionUpdatedEvent({ userId, quantity: 2, price: keptPrice, periodEnd })
-    expect((await deliverStripeEvent(api, raise)).status).toBe(200)
+
+    const older = subscriptionUpdatedEvent({
+      userId,
+      quantity: 1,
+      price: keptPrice,
+      periodEnd,
+      created: new Date(stamped.getTime() - 1000),
+    })
+    expect((await deliverStripeEvent(api, older)).status).toBe(200)
     expect((await entitlementsOf(browser)).blocks).toBe(2)
+
+    const ended = subscriptionDeletedEvent({
+      userId,
+      quantity: 2,
+      price: keptPrice,
+      endedAt: stamped,
+      created: stamped,
+    })
+    expect((await deliverStripeEvent(api, ended)).status).toBe(200)
+    expect(await entitlementsOf(browser)).toMatchObject({ blocks: 0, canSubscribe: true })
   })
```
**Remediation brief**

- **Design intent:** `answeredAt` (`apps/api/src/billing.ts:407-411`) reads Stripe's HTTP `Date` header and falls back to `now()` floored to the whole second when no readable `Date` header is present. Because `record_user_subscription` ignores events with `event_created < updated_at` and accepts events with `event_created >= updated_at`, bracketing `updated_at` with an older `quantity: 1` event at `stamped - 1s` and a `subscriptionDeletedEvent` at `stamped` proves the fallback wrote the exact floored `now()` second.
- **Full surface:** `apps/api/src/add-block.test.ts:491-507`. Verify `subscriptionDeletedEvent` in `apps/api/test/stripe.ts` accepts `created` (or pass `created` the same way `subscriptionUpdatedEvent` does; check `apps/api/test/stripe.ts` before editing). No production files change.
- **Must preserve:** `apps/api/src/add-block.test.ts:471-489` (the primary `#40` test with `Date` header present) and all 34 tests in `apps/api/src/add-block.test.ts`.
- **Do not touch:** `apps/api/src/billing.ts:407-411` (`answeredAt` implementation is already correct; see Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run apps/api/src/add-block.test.ts -t "carries no Date header"` passes on HEAD, and mutating `apps/api/src/billing.ts:409` to `now().getTime() + 60_000` (or dropping `Math.floor(... / 1000) * 1000` when `clock` has non-zero milliseconds) fails red.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `apps/api/src/billing.ts:407-411` (`answeredAt` reading `lastResponse.headers.date`) — verified in `apps/api/node_modules/stripe/cjs/platform/NodePlatformFunctions.js:158` and `RequestSender.js:153-167` that Node defaults to `NodeHttpClient`, where `lastResponse` is `http.IncomingMessage` with lowercase `headers.date?: string`, RFC 9110 `Date` parses to UTC whole seconds, and `Number.isNaN(stamped)` safely falls back to `now()` floored to the second.
- `apps/api/src/billing.ts:824-830` (`error instanceof Stripe.errors.StripeError && error.code === 'idempotency_key_in_use'`) — verified in `apps/api/node_modules/stripe/cjs/Error.js:7-29`, `RequestSender.js:222`, and `PlatformFunctions.js:55` that `stripe-node` retries 409 twice in production (`defaultMaxNetworkRetries = 2`), maps any 409 after retries to `StripeAPIError` (subclass of `StripeError`) with `error.code = raw.code` regardless of `raw.type`, and rethrows every other Stripe error (including `400 idempotency_error` parameter mismatches and `500`, covered by `add-block.test.ts:570`).
- `apps/api/src/billing.ts:831` returning `{ kind: 'preview_expired' }` on `idempotency_key_in_use` — deliberate documented choice (`README.md:101`, `apps/api/src/routes/billing.ts:190`, commit `0d877f77` message); `apps/web/src/App.tsx:1053,1070-1075` already maps `preview_expired` to `previewExpiredText` and refreshes entitlements while the first in-flight confirm settles the add.
- `apps/api/src/billing.ts:741-748` (`previewBlock` checking `!isFinishedRemoval(...)` without calling `releaseFinishedRemoval`) — matches `addBlock`'s exact predicate (`apps/api/src/billing.ts:799`) while keeping `GET /api/me/block-preview` read-only at Stripe; verified by `apps/api/src/add-block.test.ts:818-863` (`releasedByPreview === false`, then `addBlock` releases before updating).
- `apps/web/src/App.tsx:1050-1064` lacking `removal_pending` in `addBlock`'s `refusalTexts` — pre-existing and explicitly tracked as open sibling issue `stillstats#64` in epic `#671`; out of scope for `#40`/`#42`/`#68`.
- `apps/api/src/routes/billing.ts:259-269` (`startCheckout` `already_subscribed` snapshot stamping) — already stamps with Stripe's `subscription.created * 1000` first and falls back to `checked.checkedAt` only when a newer ended row refuses creation time (`stillstats#645`); not a missed `#40` site.
- `apps/api/src/add-block.test.ts:818-863` (modified test passing at `$BASE`) — expected because `$BASE` did not inspect schedules in `previewBlock`; the added assertions (`previewed.status === 200`, `blocks === 2`, `releasedByPreview === false`) are a live regression guard ensuring `previewBlock` neither refuses nor releases a finished removal schedule.
- `apps/api/src/add-block.test.ts:471-489` (`clock.advance(30_000)` after `connectEachItsOwnMinute`) — verified by execution that `connectEachItsOwnMinute` ends at system time (`clockNow === sysNow`), so `clock.advance(30_000)` places the API clock accurately 30 seconds ahead of FakeStripe; fails red at `$BASE` (`blocks: 2, canSubscribe: false`) and passes at HEAD.
- `apps/api/test/start-api.ts:152,189,286` (`stripeFront`) and `README.md:101` — `stripeFront` is short-circuited when `billing` is unset, `inFrontOfStripe` closes its server and connections in `onTestFinished`, and `README.md:101`'s three edits match the implemented routes with zero em-dashes and zero private-terms findings.

## Minor / nits

- `apps/api/src/billing.ts:310-314`: `createBilling`'s `now` option JSDoc mentions only the failed price read window and block preview's proration date, omitting `answeredAt`'s fallback (and pre-existing `addBlock` / `checkoutsOf` uses).
- `apps/api/src/add-block.test.ts:151`: `heldFirstUpdate()` stubs Stripe's 409 error with `type: 'idempotency_error'` where Stripe's current API returns `type: 'invalid_request_error'`; harmless because `stripe-node` maps every 409 to `StripeAPIError` regardless of `type` and `billing.ts:828` matches `error.code === 'idempotency_key_in_use'`.
- `apps/api/src/add-block.test.ts:764-787`: the `#68` test confirms `GET /api/me/block-preview` answers `409 removal_pending`, and could also assert `stripe.invoicePreviews` stayed empty.

## Test quality

- **Tests added:** 5 (plus 1 modified: `add-block.test.ts:818-863`).
- **Red against `$BASE`:** 3 (`add-block.test.ts:471` for `#40`, `add-block.test.ts:526` for `#42`, `add-block.test.ts:764` for `#68`).
- **Green against `$BASE`:** 3:
  - `add-block.test.ts:818` (modified): legitimate regression guard against `previewBlock` refusing or releasing a finished removal schedule. Keep.
  - `add-block.test.ts:491` (added): missing-`Date` fallback test; goes red if the `Number.isNaN` guard is removed, but does not pin the fallback timestamp (Confirmed Issue 2, LOW — strengthen).
  - `add-block.test.ts:550` (added): concurrent replay test; never sends a second `POST` to Stripe and falls back to `409 blocks_changed` on 5/5 runs, duplicating `:509` (Confirmed Issue 1, MEDIUM — strengthen with a `GET` barrier).
- **Removal tests found:** 0.
- **Tautology shapes found:** 2 (Confirmed Issues 1 and 2).

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:private --range origin/main..HEAD`, and all targeted billing/Stripe/web-settings suites (`235/235` tests across 8 files) are green.
- **Commit hygiene:** Working tree had 0 uncommitted changes at review time. Fix Confirmed Issue 1 (and optionally Confirmed Issue 2) before opening the PR; commit this review doc only if keeping the review trail on the branch.
- **Likely reviewer asks:** Confirm whether `stillstats#64` (friendly web alert copy for `removal_pending` on `addBlock`) will ship right after `#68`, since `#68` now surfaces `removal_pending` at the preview step as well as the confirm step.

## Verdict

**Not ready** — 0 CRITICAL, 0 HIGH, 1 MEDIUM, 1 LOW.

**Merge gate:** Fix **Confirmed Issue 1 (MEDIUM)** (`apps/api/src/add-block.test.ts:550-567`, so the concurrent replay test actually reaches Stripe's idempotent replay path instead of duplicating `blocks_changed`) before opening the PR. **Confirmed Issue 2 (LOW)** (`apps/api/src/add-block.test.ts:491-507`) can be tightened in the same pass or deferred as a follow-up. All three production fixes (`stillstats#40`, `stillstats#42`, `stillstats#68`) are ready.

## Remediation — 2026-12-27

| Finding    | Commit                                                                     | Proof                                                                                                            | Comments added          | Verify verdict      |
| ---------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------- | ------------------- |
| 1 (MEDIUM) | `473a235a` Both confirms read one block before either raises it            | the test fails with the `idempotencyKey` option removed: two updates, not one                                    | 1, on the test's helper | proved by execution |
| 2 (LOW)    | `d5dd8523` One event before the stamped second is ignored, one in it lands | the test fails with the stamp a minute late, with system time in place of the API's clock, and without the floor | 1, in the test          | proved by execution |
