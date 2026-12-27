# Pre-PR review: stillstats#671 answer an add of a block by what Stripe holds (adversarial)

**Branch:** `stillstats-671-add-block-answers` vs `origin/main` (merge-base `0ad49802` — Merge pull request #774 from nick-vogel/stillstats-671-unknown-user-alerts-only)
**Reviewed at:** HEAD `b14c6248` (`stillstats#671 pre-PR review 11`), working tree clean; 6 files total (`README.md`, `apps/api/src/add-block.test.ts`, `apps/api/src/billing.ts`, `apps/api/src/routes/billing.ts`, `apps/api/test/start-api.ts`, `docs/reviews/stillstats-671/pre-pr-review-11.md`), +513 / −31 (code + README surface at `0d877f77` `stillstats#40 stillstats#42 stillstats#68 answer an add of a block by what Stripe holds`: 5 files, +252 / −31)
**Reviewed against:** `nick-vogel/stillstats#671`, `#40`, `#42`, `#68` (cross-checked `#64` and `#45`), `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `row-level-security-tests.md`, `youtube-test-limits.md`)
**Date:** 2026-12-27
**Reviewer:** Gemini Neon (high reasoning effort), adversarial pass

## What was verified and how

| Check                                                                                        | Method                                                                                             | Result                                                                                                                             |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Existing add-block suite on HEAD                                                             | `pnpm exec vitest run apps/api/src/add-block.test.ts`                                              | Passed (34/34)                                                                                                                     |
| Private terms and public-repo guard                                                          | `pnpm check:private`                                                                               | Passed                                                                                                                             |
| API and web TypeScript typecheck                                                             | `pnpm --filter @creator-analytics/api typecheck && pnpm --filter @creator-analytics/web typecheck` | Passed                                                                                                                             |
| Attack 1: replayed idempotent add response overwrites newer `unpaid` or `quantity: 3` state  | Executed `docs/reviews/stillstats-671/repro/add-block-replayed-overwrites-newer.test.ts`           | **Broke** (2/2 failed: re-activated `unpaid` subscription and cleared purge dates; dropped 3 blocks to 2 and unpicked 9th channel) |
| Attack 2: `POST /api/me/blocks` drops immediate record when `added.at < stored.updated_at`   | Executed `docs/reviews/stillstats-671/repro/add-block-older-date-drops-raise.test.ts`              | **Broke** (2/2 failed: answered `200 { blocks: 2/3 }` while DB stayed at `1/2`)                                                    |
| Attack 3: Settings renders raw `removal_pending` code on `#68` preview refusal               | Executed `docs/reviews/stillstats-671/repro/add-block-preview-removal-pending-raw-code.test.ts`    | **Broke** (alert rendered `"Reading Pro failed: removal_pending"`)                                                                 |
| Attack 4: two concurrent confirms on a declining card race on `pendingAddOf` / `voidInvoice` | Executed `docs/reviews/stillstats-671/repro/add-block-concurrent-declined-500.test.ts`             | **Broke** (responses `[402, 500]` instead of `[402, 402]`)                                                                         |
| Attack 5: `previewBlock` races with schedule release between two Stripe reads                | Executed `docs/reviews/stillstats-671/repro/add-block-preview-released-schedule-race.test.ts`      | **Broke** (answered `409 removal_pending` instead of `200`)                                                                        |
| Attack 6: two tabs confirming different previews hit Stripe `429 lock_timeout`               | Executed `docs/reviews/stillstats-671/repro/add-block-different-previews-lock-timeout.test.ts`     | **Broke** (second tab answered `500` instead of `409 preview_expired`)                                                             |
| Attack 7: real Stripe `409 idempotency_key_in_use` with `type: 'invalid_request_error'`      | Executed scratch probe against `startApi` + `stripeFront`                                          | Held (answered `409 preview_expired`)                                                                                              |
| Attack 8: unparseable `Date` header on Stripe update response                                | Executed scratch probe against `startApi` + `stripeFront`                                          | Held (fell back to `now()`, answered `200` and recorded 2 blocks)                                                                  |
| Attack 9: API clock 30s ahead with valid `Date` header + immediate cancellation webhook      | Executed `apps/api/src/add-block.test.ts`                                                          | Held (cancellation landed)                                                                                                         |
| Attack 10: missing `Date` header on Stripe update response + raise webhook                   | Executed `apps/api/src/add-block.test.ts`                                                          | Held (recorded by API clock, webhook changed nothing)                                                                              |
| Attack 11: `previewBlock` with unrecorded schedule and with finished removal schedule        | Executed `apps/api/src/add-block.test.ts`                                                          | Held (unrecorded returned `409 removal_pending`; finished previewed `200` without releasing)                                       |
| Attack 12: non-`idempotency_key_in_use` errors (`400 idempotency_error`, `500`) on update    | Code read (`apps/api/src/billing.ts:825-827`) + `add-block.test.ts:569`                            | Cleared (rethrown as 500, nothing swallowed)                                                                                       |
| Attack 13: `BlockPreview` `{ kind: 'preview' }` union across callers                         | `git grep previewBlock` + API/web `typecheck`                                                      | Cleared (only caller `apps/api/src/routes/billing.ts:330` checks `preview.kind !== 'preview'`)                                     |
| Attack 14: `inFrontOfStripe` forwarding POST without `content-type`                          | Code read (`packages/fake-stripe/src/index.ts:1307`)                                               | Cleared (`FakeStripe` parses form body via `URLSearchParams` regardless of `content-type`)                                         |
| Attack 15: `startApi` optional `stripeFront` parameter compatibility                         | Code read (`apps/api/test/start-api.ts:152,286`) + suite run                                       | Cleared (optional, defaults to `fakeStripe`)                                                                                       |

**Overall:** The core happy paths of `#40`, `#42`, and `#68` hold, and the existing 34-test suite passes. Adversarial execution proved 6 breaks (1 HIGH, 5 MEDIUM) across idempotent replay ordering, older-`Date` silent write drops, unrecorded-schedule preview error copy in Settings, concurrent declined-card void races, schedule-release races during preview, and concurrent two-tab `lock_timeout` errors. All 6 touch payments and are merge blockers (Finding 3 also overlaps open ticket `stillstats#64`).

## Confirmed Issues

### 1. Replayed idempotent Stripe add response stamps a stale snapshot with a fresh `Date` header and overwrites newer subscription state — HIGH

- **Location:** `apps/api/src/billing.ts:407-411`, `apps/api/src/billing.ts:829-833`, `apps/api/src/routes/billing.ts:365-370`
- **Attribution:** Pre-existing, exposed — `git show 0ad49802:apps/api/src/routes/billing.ts` lines 361-365 previously stamped `added.subscription` with `tx.now`, which had the same replay-overwrites-newer-state bug. Commit `0d877f77` (`stillstats#40`, `stillstats#42`) switched the timestamp to `answeredAt(subscription)` reading `lastResponse.headers.date` and explicitly handles concurrent confirms under one idempotency key, yet ignores Stripe's `Idempotent-Replayed: true` response header on the same `lastResponse.headers` object.
- **Real-world trigger:** Two confirms of the same preview run concurrently (two tabs or a double click, the `stillstats#42` user path) or `stripe-node` retries a `409` or dropped connection under the same idempotency key (default `maxNetworkRetries: 2` retries ~0.5s–1.5s later). Request 1 raises quantity `1 -> 2` at `t0`; a newer Stripe event lands at `t1` (subscription turns `unpaid` with 30-day purge dates, or a 3rd block raises quantity to `3`, or a plan switch changes `monthly` to `annual`); Request 2's retry then receives Stripe's cached `t0` snapshot (`quantity: 2, status: 'active'`) with `Idempotent-Replayed: true` and a fresh HTTP `Date: t2` (`> t1`, per RFC 9110 §6.6.1). `answeredAt` stamps the stale `t0` snapshot at `t2`, so `record_user_subscription` overwrites the newer `t1` state.

**Evidence** — `apps/api/src/billing.ts:407-411,829-833`:

```ts
  function answeredAt({ lastResponse }: Stripe.Response<unknown>): Date {
    const stamped = Date.parse(lastResponse.headers.date ?? '')
    const at = Number.isNaN(stamped) ? now().getTime() : stamped
    return new Date(Math.floor(at / 1000) * 1000)
  }
...
      if (subscription === null) return { kind: 'preview_expired' }
      if (subscription.pending_update === null) {
        return { kind: 'added', subscription, at: answeredAt(subscription) }
      }
```

**Failure mode** — Proved by execution (`docs/reviews/stillstats-671/repro/add-block-replayed-overwrites-newer.test.ts`):

1. After the subscription turned `unpaid` at `t1` (`blocks: 0`, channels holding 30-day `purgeDate`), Request 2's replayed `t0` response (`Date: t2`, `Idempotent-Replayed: true`) overwrote the row back to `status = 'active'`, `blocks: 2`, and wiped `purgeDate` to `null` (re-activating an ended subscription).
2. After a 3rd block raised the subscription to `blocks: 3` at `t1` (9th channel `tier: 'paid'`), Request 2's replayed `t0` response (`quantity: 2`, `Date: t2`) dropped the row back to `blocks: 2`, unpicked the 9th channel (`tier: 'free'`), and wrote a 30-day `purgeDate` on it.

**Recommended fix** — When `subscription.lastResponse.headers['idempotent-replayed'] === 'true'`, do not stamp the cached body with the replay's `Date` header. Re-read the live subscription with `stripe.subscriptions.retrieve(subscriptionId)` so the body and `answeredAt` come from the same current read; if the live subscription is still paid (`active` or `past_due`), return `{ kind: 'added', subscription: current, at: answeredAt(current) }`, and if it is no longer paid (e.g. `unpaid` or `canceled`), return `{ kind: 'added', subscription: null }` so `POST /api/me/blocks` skips `recordSubscription` (avoiding both re-activation and recording an ended status with `purgeAfter: null` that could drop the webhook's purge dates). Also emit `'idempotent-replayed': 'true'` on cached replays in `packages/fake-stripe/src/index.ts`.

```diff
--- a/apps/api/src/billing.ts
+++ b/apps/api/src/billing.ts
@@ -126,7 +126,7 @@ export interface Billing {
     blocks: number
     prorationDate: number
   }): Promise<
-    | { kind: 'added'; subscription: Stripe.Subscription; at: Date }
+    | { kind: 'added'; subscription: Stripe.Subscription; at: Date }
+    | { kind: 'added'; subscription: null }
     | { kind: 'blocks_changed' }
     | { kind: 'removal_pending' }
     | { kind: 'preview_expired' }
@@ -827,7 +827,15 @@ export function createBilling({
         })
       if (subscription === null) return { kind: 'preview_expired' }
       if (subscription.pending_update === null) {
-        return { kind: 'added', subscription, at: answeredAt(subscription) }
+        if (subscription.lastResponse.headers['idempotent-replayed'] !== 'true') {
+          return { kind: 'added', subscription, at: answeredAt(subscription) }
+        }
+        const current = await stripe.subscriptions.retrieve(subscriptionId)
+        if (current.status === 'active' || current.status === 'past_due') {
+          return { kind: 'added', subscription: current, at: answeredAt(current) }
+        }
+        return { kind: 'added', subscription: null }
       }
       return pendingAddOf(subscription)
     },
--- a/apps/api/src/routes/billing.ts
+++ b/apps/api/src/routes/billing.ts
@@ -355,6 +355,7 @@ export function billingRoute(
       return c.json({ refusal, url } satisfies PaymentActionRequiredAnswer, 402)
     }
     if (added.kind !== 'added') return refuse(c, added.kind)
+    if (added.subscription === null) return c.json({ blocks: requested.blocks } satisfies BlockAddAnswer)
     const recorded = await database.asAnonymous(async (tx) => {
       const fields = subscriptionSnapshotOf(added.subscription, added.at)
       if (!fields) throw new Error(`Stripe's answer to the add of a block is not a Stillstats one`)
--- a/packages/fake-stripe/src/index.ts
+++ b/packages/fake-stripe/src/index.ts
@@ -1320,7 +1320,7 @@ export async function startFakeStripe(): Promise<FakeStripe> {
         })
       }
       if (replay) {
-        res.writeHead(replay.status, { 'content-type': 'application/json' })
+        res.writeHead(replay.status, { 'content-type': 'application/json', 'idempotent-replayed': 'true' })
         res.end(replay.body)
         return
       }
```

**Remediation brief**

- **Design intent:** `POST /api/me/blocks` writes Stripe's subscription snapshot through `record_user_subscription` stamped at the time Stripe observed that state (`eventCreated`), so out-of-order events are ordered by Stripe's clock without reverting newer writes. On a fresh `subscriptions.update`, the response body and HTTP `Date` header are from the same moment; on an `Idempotent-Replayed: true` response, the body is cached from an earlier request while `Date` is the replay's send time. Re-reading `subscriptions.retrieve` on replay pairs a current body with its own `Date` header while still recording immediately if the original attempt dropped on the wire before writing. Skipping `recordSubscription` when the live subscription is no longer paid ensures we neither re-activate it nor write `purgeAfter: null` ahead of the webhook's deletion/`unpaid` event. If the re-read `subscriptions.retrieve` itself fails, the error propagates as 500 and the webhook still delivers the state.
- **Full surface:** `apps/api/src/billing.ts:126-135,829-835`, `apps/api/src/routes/billing.ts:357-372`, `packages/fake-stripe/src/index.ts:1322-1326`, `apps/api/src/add-block.test.ts` (add regression tests).
- **Must preserve:** Non-replayed `addBlock` performs zero extra Stripe calls; network retry of a single confirm whose first response dropped still records immediately and fills new slots when the subscription is still paid; `apps/api/src/add-block.test.ts` and `packages/fake-stripe/src/fake-stripe.test.ts` stay green.
- **Do not touch:** `record_user_subscription` SQL ordering rules in `packages/database/drizzle/0060_late_other_subscription.sql`.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/add-block-replayed-overwrites-newer.test.ts`

---

### 2. `POST /api/me/blocks` silently drops the immediate record when `added.at` is earlier than `stored.updated_at` and still answers `200 { blocks }` — MEDIUM

- **Location:** `apps/api/src/routes/billing.ts:365-372`, `apps/api/src/billing.ts:407-411`
- **Attribution:** Introduced — `git show 0ad49802:apps/api/src/routes/billing.ts` lines 361-365 stamped `tx.now` (Postgres's monotonic clock, matching `startCheckout`'s fallback at `routes/billing.ts:268`). Commit `0d877f77` replaced `tx.now` with `added.at` from Stripe's HTTP `Date` header while leaving `answeredAt`'s fallback on `now()` (host clock) and `startCheckout`'s fallback on `checked.checkedAt` (Postgres clock), and ignoring `recordSubscription`'s return value (`'unchanged'`).
- **Real-world trigger:** Two real paths produce `added.at < stored.updated_at`: (1) normal 1-second clock skew between Stripe servers — a preceding webhook event (`event.created = T`) stamps `updated_at = T`, and an add right after receives `Date: T - 1` from a Stripe edge server; (2) when the API host's clock runs ahead of Stripe's (the `stillstats#40` premise) and an earlier write fell back to the host clock (`answeredAt` without a `Date` header, or `startCheckout`'s fallback at `routes/billing.ts:268`), a subsequent add with Stripe's `Date` header carries `added.at < stored.updated_at`. In both cases `record_user_subscription` drops the write (`'unchanged'`), and `POST /api/me/blocks` ignores `'unchanged'` and answers `200 { blocks: N }` while Postgres remains at `N - 1` blocks and enqueues no history downloads.

**Evidence** — `apps/api/src/routes/billing.ts:365-372`:

```ts
    const recorded = await database.asAnonymous(async (tx) => {
      const fields = subscriptionSnapshotOf(added.subscription, added.at)
      if (!fields) throw new Error(`Stripe's answer to the add of a block is not a Stillstats one`)
      await recordSubscription(tx, fields)
      return fields
    })
    return c.json({ blocks: recorded.quantity ?? requested.blocks } satisfies BlockAddAnswer)
```

**Failure mode** — Proved by execution (`docs/reviews/stillstats-671/repro/add-block-older-date-drops-raise.test.ts`):

1. With a preceding webhook event at `T` and Stripe's `POST /v1/subscriptions/:id` `Date` header at `T - 1s`, `POST /api/me/blocks` answered `200 { blocks: 2 }` while `GET /api/me/entitlements` still returned `blocks: 1` (4 slots, 5th channel `free`).
2. With host clock 30s ahead and a prior missing-`Date` add setting `updated_at = T + 30s`, a second add with Stripe's `Date: T` answered `200 { blocks: 3 }` while `GET /api/me/entitlements` still returned `blocks: 2`.

**Recommended fix** — Expose `updatedAt` on `BlockSubscription` in `packages/entitlements/src/entitlements.ts`. When `recordSubscription(tx, fields)` returns `'unchanged'`, check the user's stored `blockSubscriptionOf`: only when it is still the same live paid subscription at the pre-add quantity (`stored.quantity === block.quantity`) and `added.at < stored.updatedAt`, re-record at `eventCreated: stored.updatedAt` (keeping `updated_at` pinned rather than pushing it further ahead, and never overwriting a canceled/unpaid row or a newer higher quantity). Return the stored row's quantity if unchanged and still present.

```diff
--- a/packages/entitlements/src/entitlements.ts
+++ b/packages/entitlements/src/entitlements.ts
@@ -147,6 +147,7 @@ async function ownSubscriptionOf(tx: Scoped<'user'>) {
       periodEnd: userSubscriptions.currentPeriodEnd,
       removalSchedule: userSubscriptions.removalScheduleId,
       removalQuantity: userSubscriptions.removalQuantity,
+      updatedAt: userSubscriptions.updatedAt,
     })
     .from(userSubscriptions)
   return subscription
@@ -181,6 +182,7 @@ export interface BlockSubscription {
   quantity: number
   /** Whether a block removal is pending at the period end (stillstats#23). */
   removalPending: boolean
+  updatedAt: Date
 }
 
 export async function blockSubscriptionOf(tx: Scoped<'user'>): Promise<BlockSubscription | null> {
@@ -191,6 +193,7 @@ export async function blockSubscriptionOf(tx: Scoped<'user'>): Promise<BlockSubs
     subscription: subscription.subscription,
     quantity: subscription.quantity,
     removalPending: subscription.removalSchedule !== null,
+    updatedAt: subscription.updatedAt,
   }
 }
--- a/apps/api/src/routes/billing.ts
+++ b/apps/api/src/routes/billing.ts
@@ -362,13 +362,28 @@ export function billingRoute(
     const recorded = await database.asAnonymous(async (tx) => {
       const fields = subscriptionSnapshotOf(added.subscription, added.at)
       if (!fields) throw new Error(`Stripe's answer to the add of a block is not a Stillstats one`)
-      await recordSubscription(tx, fields)
-      return fields
+      const outcome = await recordSubscription(tx, fields)
+      return { fields, outcome }
     })
-    return c.json({ blocks: recorded.quantity ?? requested.blocks } satisfies BlockAddAnswer)
+    if (recorded.outcome === 'unchanged') {
+      const stored = await database.asUser(c.get('user').id, blockSubscriptionOf)
+      if (
+        stored &&
+        stored.subscription === block.subscription &&
+        stored.quantity === block.quantity &&
+        added.at < stored.updatedAt
+      ) {
+        await database.asAnonymous((tx) =>
+          recordSubscription(tx, { ...recorded.fields, eventCreated: stored.updatedAt }),
+        )
+      } else if (stored) {
+        return c.json({ blocks: stored.quantity } satisfies BlockAddAnswer)
+      }
+    }
+    return c.json({ blocks: recorded.fields.quantity ?? requested.blocks } satisfies BlockAddAnswer)
   })
```

**Remediation brief**

- **Design intent:** `POST /api/me/blocks` guarantees that once Stripe has applied the raise, the new blocks, filled slots, and history download jobs land before the `200 { blocks }` answer, while never stamping further ahead of Stripe's clock than necessary and never overwriting a genuinely newer event (such as a cancellation or a newer raise). Retrying at `stored.updatedAt` only when `outcome === 'unchanged'` and the stored row is still the exact same live paid subscription at the pre-add `block.quantity` with `added.at < stored.updatedAt` recovers from minor Stripe clock skew and mixed-clock fallbacks without advancing `updated_at` or racing past a newer cancellation. If the retry itself fails on DB error, it throws 500 and the webhook remains the backstop.
- **Full surface:** `packages/entitlements/src/entitlements.ts:141-198`, `apps/api/src/routes/billing.ts:362-373`, `apps/api/src/add-block.test.ts` (add regression tests).
- **Must preserve:** All existing `#40` tests in `apps/api/src/add-block.test.ts` (host clock 30s ahead still lets a subsequent cancellation land; older event at old quantity still changes nothing); RLS test discipline in `packages/entitlements` (`blockSubscriptionOf` continues running in user scope).
- **Do not touch:** `record_user_subscription` SQL function; Finding 1's `added.subscription === null` early return (Finding 1 handles replayed ended subscriptions before this block runs).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/add-block-older-date-drops-raise.test.ts`

---

### 3. Clicking "Add a block" with an unrecorded Stripe schedule shows raw `"Reading Pro failed: removal_pending"` in Settings — MEDIUM

- **Location:** `apps/api/src/routes/billing.ts:331`, `apps/web/src/App.tsx:1051-1060`
- **Attribution:** Pre-existing, exposed (wider) — `git show 0ad49802:apps/web/src/App.tsx` lines 1051-1055 already omitted `removal_pending` from `addBlock`'s `refusalTexts` (tracked for the confirm race by open issue `stillstats#64`). On `$BASE`, `GET /api/me/block-preview` only returned `removal_pending` when `block.removalPending` was true in Postgres, in which case Settings hid "Add a block" (`canAddBlock: false`), so only a cross-tab race reached it. Commit `0d877f77` (`stillstats#68`) makes `GET /api/me/block-preview` return `409 removal_pending` whenever Stripe holds an unrecorded schedule — a state where Settings shows "Add a block" (`canAddBlock: true`) even after a full reload — so every creator on the `#68` user path now hits the raw internal code on click.
- **Real-world trigger:** A removal whose schedule update and release both failed leaves a schedule attached in Stripe with no Stillstats record (`stillstats#68`'s exact user path). Settings renders "Add a block"; the creator clicks it; `GET /api/me/block-preview` returns `409 { refusal: 'removal_pending' }`, and `App.tsx:1058` passes it to `refusalMessageOf(preview, 'Pro', refusalTexts)` where `removal_pending` has no entry, displaying `"Reading Pro failed: removal_pending"`.

**Evidence** — `apps/web/src/App.tsx:1051-1060`:

```ts
    const refusalTexts = {
      blocks_changed: blocksChangedText,
      preview_expired: previewExpiredText,
      payment_declined: paymentDeclinedText,
    }
    const preview = await readBlockPreview()
    if ('refusal' in preview) {
      showError(refusalMessageOf(preview, 'Pro', refusalTexts))
      return
    }
```

**Failure mode** — Proved by execution (`docs/reviews/stillstats-671/repro/add-block-preview-removal-pending-raw-code.test.ts`): clicking "Add a block" when `GET /api/me/block-preview` returns `409 { refusal: 'removal_pending' }` renders `[role="alert"]` with text `"Reading Pro failed: removal_pending"`.

**Recommended fix** — Add a user-facing `removal_pending` message in `apps/web/src/subscribe.ts` (note: no em-dash, and word-for-word approval from Nick per `subscribe.ts`; do not reuse `removalRefusalTexts.removal_pending` verbatim because that says "to remove another" and assumes "Keep the block" is shown, which is absent for an unrecorded schedule) and include `removal_pending` in `addBlock`'s `refusalTexts` in `apps/web/src/App.tsx:1051-1055`. Because open ticket `stillstats#64` specifically tracks `removal_pending` in `addBlock()`, Nick may either fold `#64` into this fix or accept the copy and close `#64` with it.

```diff
--- a/apps/web/src/subscribe.ts
+++ b/apps/web/src/subscribe.ts
@@ -78,6 +78,9 @@ export const previewExpiredText =
 export const paymentDeclinedText =
   'Your card was declined. No block was added and nothing was charged. To use another card, open Manage subscription, then add the block again.'
 
+export const addBlockRemovalPendingText =
+  'A block change is already pending on your subscription. Wait for it to finish or clear it before adding a block.'
+
 /**
  * The event an add the API accepted sends: the user's blocks after it, and no channel, user or
  * amount.
--- a/apps/web/src/App.tsx
+++ b/apps/web/src/App.tsx
@@ -1052,6 +1052,7 @@ export function App({
     const refusalTexts = {
       blocks_changed: blocksChangedText,
       preview_expired: previewExpiredText,
       payment_declined: paymentDeclinedText,
+      removal_pending: addBlockRemovalPendingText,
     }
     const preview = await readBlockPreview()
     if ('refusal' in preview) {
```

**Remediation brief**

- **Design intent:** Every 409 refusal the billing API returns to Settings maps to a plain-language alert string rather than falling through to `refusalMessageOf`'s raw-code fallback (`Reading Pro failed: <code>`). `addBlock()` shares one `refusalTexts` map across `readBlockPreview()` and `postBlock()`, so adding `removal_pending` covers both the `#68` unrecorded-schedule preview refusal and the `#64` confirm race.
- **Full surface:** `apps/web/src/subscribe.ts:75-85`, `apps/web/src/App.tsx:155-175,1051-1060`, `apps/web/src/app.test.ts` (add test for `GET /api/me/block-preview` `409 removal_pending` and `POST /api/me/blocks` `409 removal_pending`). Confirm final copy wording with Nick if `stillstats#64` is folded here; keep em-dashes out.
- **Must preserve:** All existing `"Add a block"` refusal tests in `apps/web/src/app.test.ts:12957-13050`; `removalRefusalTexts.removal_pending` for the "Remove a block" flow stays unchanged.
- **Do not touch:** `apps/web/src/refusals.ts` generic fallback format (pinned by `apps/web/src/refusals.test.ts`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/add-block-preview-removal-pending-raw-code.test.ts`

---

### 4. Two concurrent confirms of the same preview on a declined card race on `pendingAddOf` / `voidInvoice` and answer `500` — MEDIUM

- **Location:** `apps/api/src/billing.ts:478-496` (`pendingAddOf`), called from `apps/api/src/billing.ts:834` (`addBlock`)
- **Attribution:** Pre-existing, untouched — `git show 0ad49802:apps/api/src/billing.ts` lines 469-496 are identical, missed by the `stillstats#42` concurrent-confirm handling and tests (which only exercised a paying card).
- **Real-world trigger:** A creator whose card declines confirms "Add a block" twice at once (two tabs with the same preview, or a retry overlapping the first confirm's `pendingAddOf`). Both requests pass `blockOf`, receive Stripe's `200` with `pending_update` naming the same open invoice (the second via idempotent replay, either directly or after `stripe-node` retries `409`), and enter `pendingAddOf` concurrently. Both read `invoice.status === 'open'`; Request 1 voids the invoice (which also marks the PaymentIntent `canceled`), and Request 2 either calls `voidInvoice` on the now-void invoice (Stripe answers `400`: `"You can only void open or uncollectible invoices"`, FakeStripe `"The invoice ... is void, not open"`) or reads `PaymentIntent.status === 'canceled'` and hits the final throw at line 496 — answering HTTP `500` instead of `402 payment_declined`.

**Evidence** — `apps/api/src/billing.ts:478-496`:

```ts
    const invoice = await stripe.invoices.retrieve(invoiceId, { expand: ['payments'] })
    if (invoice.status === 'void') return { kind: 'payment_declined' } as const
...
    const { status } = await stripe.paymentIntents.retrieve(paymentIntentId)
...
    if (status === 'requires_payment_method') {
      await stripe.invoices.voidInvoice(invoiceId)
      return { kind: 'payment_declined' } as const
    }
    throw new Error(`The invoice ${invoiceId} of a pending add has a PaymentIntent ${status}`)
```

**Failure mode** — Proved by execution (`docs/reviews/stillstats-671/repro/add-block-concurrent-declined-500.test.ts`): two concurrent `POST /api/me/blocks` confirms with a declining card answered `[402 { refusal: 'payment_declined' }, 500 { error: 'internal' }]` instead of `[402, 402]`.

**Recommended fix** — In `pendingAddOf`, treat a `canceled` PaymentIntent as `payment_declined` once a re-read confirms `invoice.status === 'void'`, and on a `voidInvoice` error re-read the invoice and return `payment_declined` if it is already `void` (otherwise rethrow the original error, including when the re-read itself fails).

```diff
--- a/apps/api/src/billing.ts
+++ b/apps/api/src/billing.ts
@@ -489,8 +489,22 @@ export function createBilling({
       }
       return { kind: 'payment_action_required', url: invoice.hosted_invoice_url } as const
     }
+    if (status === 'canceled') {
+      const latest = await stripe.invoices.retrieve(invoiceId)
+      if (latest.status === 'void') return { kind: 'payment_declined' } as const
+    }
     if (status === 'requires_payment_method') {
-      await stripe.invoices.voidInvoice(invoiceId)
+      try {
+        await stripe.invoices.voidInvoice(invoiceId)
+      } catch (error) {
+        const latest = await stripe.invoices.retrieve(invoiceId).catch(() => {
+          throw error
+        })
+        if (latest.status !== 'void') throw error
+      }
       return { kind: 'payment_declined' } as const
     }
     throw new Error(`The invoice ${invoiceId} of a pending add has a PaymentIntent ${status}`)
```

**Remediation brief**

- **Design intent:** `pendingAddOf` already handles an already-voided invoice at line 479 (`if (invoice.status === 'void') return { kind: 'payment_declined' }`), which covers sequential retries after a void completed. When two confirms run concurrently on the same pending invoice, the void can land between `invoices.retrieve` and `paymentIntents.retrieve` (turning the PaymentIntent `canceled`) or between `paymentIntents.retrieve` and `voidInvoice` (making `voidInvoice` fail with 400). Re-reading the invoice on either path turns the benign race into `payment_declined` while preserving error propagation whenever the invoice is still `open` (e.g. a real 500 from `voidInvoice`, where the re-read sees `open` and rethrows the original error, or when the re-read itself fails and rethrows the original error).
- **Full surface:** `apps/api/src/billing.ts:471-497`, `apps/api/src/add-block.test.ts` (add concurrent declined-card confirm test).
- **Must preserve:** Existing test `"a void of a declined add's invoice that fails answers 500 with the void's failure reported, records nothing, and leaves Stripe's quantity"` (`apps/api/src/add-block.test.ts:363`) and 3D Secure (`requires_action`) handling in `apps/api/src/add-block.test.ts:302`.
- **Do not touch:** `packages/fake-stripe/src/index.ts:1091-1104` (`voidInvoice` correctly rejects voiding a non-open invoice, matching real Stripe).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/add-block-concurrent-declined-500.test.ts`

---

### 5. `previewBlock` spuriously refuses with `409 removal_pending` when a schedule is released between `subscriptions.retrieve` and `subscriptionSchedules.retrieve` — MEDIUM

- **Location:** `apps/api/src/billing.ts:742-748` (`previewBlock`), and symmetrically `apps/api/src/billing.ts:794` (`addBlock`) and `apps/api/src/billing.ts:461` (`removableBlockOf`)
- **Attribution:** Introduced in `previewBlock` by commit `0d877f77` (`stillstats#68`, lines 742-748; `git show 0ad49802:apps/api/src/billing.ts` had no schedule check in `previewBlock`); pre-existing in `addBlock` and `removableBlockOf`.
- **Real-world trigger:** A creator's previous block removal has already taken effect (or they just clicked "Keep the block" in another tab), and Stripe's webhook retry (or the keep request) releases the schedule in the window between `blockOf(subscriptionId)` (which sees `subscription.schedule = 'sub_sched_...'`) and `stripe.subscriptionSchedules.retrieve(block.schedule)`. The retrieved schedule now has `status === 'released'` (or `'completed'`), so `isFinishedRemoval` (which requires `status === 'active'`) returns `false`, and `previewBlock` (or `addBlock`) spuriously refuses with `409 removal_pending` even though no schedule is attached anymore.

**Evidence** — `apps/api/src/billing.ts:389-397,740-748`:

```ts
  function isFinishedRemoval(schedule: Stripe.SubscriptionSchedule): boolean {
    const last = schedule.phases.at(-1)
    return (
      schedule.metadata?.[removalMetadataKey] === 'true' &&
      schedule.status === 'active' &&
      last !== undefined &&
      schedule.current_phase?.start_date === last.start_date
    )
  }
...
      if (
        block.schedule !== null &&
        !isFinishedRemoval(await stripe.subscriptionSchedules.retrieve(block.schedule))
      ) {
        return { kind: 'removal_pending' }
      }
```

**Failure mode** — Proved by execution (`docs/reviews/stillstats-671/repro/add-block-preview-released-schedule-race.test.ts`): when a webhook retry releases the finished schedule between `subscriptions.retrieve` and `subscriptionSchedules.retrieve`, `GET /api/me/block-preview` answered `409 { refusal: 'removal_pending' }` instead of `200`.

**Recommended fix** — Treat `schedule.status === 'released' || schedule.status === 'completed'` as no longer attached (do not treat `'canceled'` as clear, because cancelling a subscription cancels its attached schedule while the subscription itself is canceled). Keep `releaseFinishedRemoval`'s own public return contract unchanged (`false` when already released or completed, as documented at `apps/api/src/billing.ts:177-182` and used by the webhook at `apps/api/src/routes/stripe-events.ts:140`), and introduce an internal helper for the preview/add/removal checks.

```diff
--- a/apps/api/src/billing.ts
+++ b/apps/api/src/billing.ts
@@ -417,6 +417,15 @@ export function createBilling({
     return true
   }
 
+  async function clearFinishedSchedule(scheduleId: string): Promise<boolean> {
+    const schedule = await stripe.subscriptionSchedules.retrieve(scheduleId)
+    if (schedule.status === 'released' || schedule.status === 'completed') return true
+    if (!isFinishedRemoval(schedule)) return false
+    await stripe.subscriptionSchedules.release(scheduleId)
+    return true
+  }
+
   // docs.stripe.com/api/subscription_schedules/release, read 2026-11-27: a release is allowed
@@ -458,7 +467,7 @@ export function createBilling({
   async function removableBlockOf(subscriptionId: string) {
     const block = await blockOf(subscriptionId)
-    if (block.schedule !== null && !(await releaseFinishedRemoval(block.schedule))) {
+    if (block.schedule !== null && !(await clearFinishedSchedule(block.schedule))) {
       return { kind: 'removal_pending' } as const
     }
@@ -740,12 +749,15 @@ export function createBilling({
     async previewBlock({ subscriptionId }) {
       const block = await blockOf(subscriptionId)
-      // A finished removal is left for the add to release: a preview changes nothing at Stripe.
-      if (
-        block.schedule !== null &&
-        !isFinishedRemoval(await stripe.subscriptionSchedules.retrieve(block.schedule))
-      ) {
-        return { kind: 'removal_pending' }
+      if (block.schedule !== null) {
+        const schedule = await stripe.subscriptionSchedules.retrieve(block.schedule)
+        if (
+          schedule.status !== 'released' &&
+          schedule.status !== 'completed' &&
+          !isFinishedRemoval(schedule)
+        ) {
+          return { kind: 'removal_pending' }
+        }
       }
       const blocks = block.quantity + 1
@@ -791,7 +803,7 @@ export function createBilling({
     async addBlock({ subscriptionId, blocks, prorationDate }) {
       const block = await blockOf(subscriptionId)
-      if (block.schedule !== null && !(await releaseFinishedRemoval(block.schedule))) {
+      if (block.schedule !== null && !(await clearFinishedSchedule(block.schedule))) {
         return { kind: 'removal_pending' }
       }
```

**Remediation brief**

- **Design intent:** `previewBlock`, `addBlock`, and `removableBlockOf` refuse with `removal_pending` only while a non-finished schedule is actively attached to the subscription. Once a schedule transitions to `released` or `completed`, Stripe has already detached it from the subscription, so seeing `released` or `completed` on the follow-up `subscriptionSchedules.retrieve` means no schedule blocks the operation. `canceled` stays refused because a canceled subscription keeps its canceled schedule ID until ended. If `stripe.subscriptionSchedules.release(scheduleId)` inside `clearFinishedSchedule` fails because another caller released it between `retrieve` and `release`, the error still surfaces (or can re-check `released` if desired; note `previewBlock` never calls `release`).
- **Full surface:** `apps/api/src/billing.ts:413-425,458-464,740-752,791-797`, `apps/api/src/add-block.test.ts` (add regression test).
- **Must preserve:** `Billing.releaseFinishedRemoval` keeps returning `false` for already-released/completed schedules (`apps/api/src/routes/stripe-events.ts:140`); `previewBlock` still never mutates Stripe (never calls `release`); `add-block.test.ts:764,819` and `remove-block.test.ts` stay green.
- **Do not touch:** `isFinishedRemoval` (`apps/api/src/billing.ts:389-397`) and `releaseFinishedRemoval` (`apps/api/src/billing.ts:413-418`), both of which serve `keepBlock` and the webhook.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/add-block-preview-released-schedule-race.test.ts`

---

### 6. Two concurrent confirms from different previews (opened >= 1s apart) hit Stripe's `429 lock_timeout` and answer `500` — MEDIUM

- **Location:** `apps/api/src/billing.ts:822-830` (`addBlock`)
- **Attribution:** Pre-existing, untouched — `git show 0ad49802:apps/api/src/billing.ts` lines 786-797 caught neither `idempotency_key_in_use` nor `lock_timeout`. Commit `0d877f77` (`stillstats#42`) caught `error.code === 'idempotency_key_in_use'` for two confirms sharing one `prorationDate` (one idempotency key), leaving two tabs whose previews were fetched >= 1 second apart (different `prorationDate`, therefore different idempotency keys) uncovered.
- **Real-world trigger:** A creator opens "Add a block" in two tabs a second or more apart (`stillstats#42`'s two-tabs user path) and confirms both at once. Because `prorationDate` is part of the idempotency key (`add-block-${subscriptionId}-${prorationDate}-${blocks}`), the two requests carry different keys. While Stripe holds the object lock on the subscription for Tab 1, Stripe answers Tab 2 with HTTP `429` `code: 'lock_timeout'` (`docs.stripe.com/error-codes`). Once `stripe-node`'s retries exhaust (or without `Stripe-Should-Retry: true`), `addBlock` only checks `error.code === 'idempotency_key_in_use'` and rethrows `StripeRateLimitError`, so Tab 2 answers `500` instead of `409 preview_expired`.

**Evidence** — `apps/api/src/billing.ts:819-830`:

```ts
          { idempotencyKey: `add-block-${subscriptionId}-${prorationDate}-${blocks}` },
        )
        .catch((error: unknown) => {
          if (error instanceof Stripe.errors.StripeError && error.code === 'idempotency_key_in_use')
            return null
          throw error
        })
      if (subscription === null) return { kind: 'preview_expired' }
```

**Failure mode** — Proved by execution (`docs/reviews/stillstats-671/repro/add-block-different-previews-lock-timeout.test.ts`): two concurrent `POST /api/me/blocks` confirms with `prorationDate` differing by 1 second, where Stripe holds the first update and returns `429 lock_timeout` to the second, answered `200` and `500 { error: 'internal' }` instead of `409 { refusal: 'preview_expired' }`.

**Recommended fix** — Map `error.code === 'lock_timeout'` alongside `error.code === 'idempotency_key_in_use'` to `preview_expired` (leaving other 429 errors such as account-wide `rate_limit` to keep throwing).

```diff
--- a/apps/api/src/billing.ts
+++ b/apps/api/src/billing.ts
@@ -823,7 +823,10 @@ export function createBilling({
           // docs.stripe.com/error-codes and /error-low-level, read 2026-12-27: Stripe answers 409
           // to a key another request still runs under, here the same confirm sent twice, and
           // stripe-node has retried it by now. The first request settles this add.
-          if (error instanceof Stripe.errors.StripeError && error.code === 'idempotency_key_in_use')
+          if (
+            error instanceof Stripe.errors.StripeError &&
+            (error.code === 'idempotency_key_in_use' || error.code === 'lock_timeout')
+          )
             return null
           throw error
         })
```

**Remediation brief**

- **Design intent:** `addBlock` maps concurrent-modification conflicts on the subscription to `409 preview_expired` so the UI refreshes entitlements and shows a readable message instead of a 500 error. Two confirms of the same preview share an idempotency key and collide on `409 idempotency_key_in_use`; two confirms from previews taken >= 1s apart carry different idempotency keys and collide on `429 lock_timeout`. On `lock_timeout`, Stripe rejected the request before acquiring the lock, so nothing was charged or changed by this request. Non-lock 429s (such as `rate_limit`), 400s, and 500s still rethrow.
- **Full surface:** `apps/api/src/billing.ts:822-830`, `apps/api/src/add-block.test.ts` (add two-different-previews `lock_timeout` test), `README.md:101` (optional wording alignment if desired).
- **Must preserve:** `add-block.test.ts:524` (`idempotency_key_in_use` returns `409 preview_expired`) and `add-block.test.ts:569` (500 from Stripe still answers 500 and records nothing).
- **Do not touch:** The idempotency key format (`add-block-${subscriptionId}-${prorationDate}-${blocks}`), which intentionally varies with `prorationDate` so a retry after a declined card from a new preview is a new attempt.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . docs/reviews/stillstats-671/repro/add-block-different-previews-lock-timeout.test.ts`

## Reviewed and Dismissed

- held: Attack 7 — executed against `startApi` + `stripeFront` returning HTTP 409 with Stripe's real `type: 'invalid_request_error', code: 'idempotency_key_in_use'`; `stripe-node` constructs `StripeAPIError extends StripeError` with `code: 'idempotency_key_in_use'`, and `POST /api/me/blocks` answered `409 preview_expired`.
- held: Attack 8 — executed against `startApi` + `stripeFront` returning `Date: not-a-valid-date` on `POST /v1/subscriptions/:id`; `Date.parse` returned `NaN`, `answeredAt` fell back to `now()`, and `POST /api/me/blocks` answered `200` and recorded 2 blocks.
- held: Attack 9 — executed `apps/api/src/add-block.test.ts:468`; with the API host clock 30 seconds ahead of Stripe's and a valid `Date` header on Stripe's update response, a subsequent `customer.subscription.deleted` event landed and ended the subscription.
- held: Attack 10 — executed `apps/api/src/add-block.test.ts:489`; when Stripe's update response omitted `Date`, `answeredAt` fell back to `now()` and the subsequent raise webhook changed nothing.
- held: Attack 11 — executed `apps/api/src/add-block.test.ts:764,819`; an unrecorded Stripe schedule returned `409 removal_pending` on both preview and confirm, and a finished Stillstats removal previewed `200` without releasing the schedule on `GET`.
- cleared: Attack 12 — `apps/api/src/billing.ts:825-827`, the `.catch` predicate checks `error instanceof Stripe.errors.StripeError && error.code === 'idempotency_key_in_use'`, so parameter-mismatch `400 idempotency_error` (no `code`) and `500` errors rethrow untouched (`add-block.test.ts:569`).
- cleared: Attack 13 — `apps/api/src/routes/billing.ts:330-331`, `git grep previewBlock` found no other caller of `Billing.previewBlock`, the one caller checks `preview.kind !== 'preview'`, and both API and web `typecheck` pass.
- cleared: Attack 14 — `packages/fake-stripe/src/index.ts:1307`, `FakeStripe` parses `POST` bodies with `URLSearchParams` without inspecting `content-type`, and `inFrontOfStripe` lives only inside `apps/api/src/add-block.test.ts`.
- cleared: Attack 15 — `apps/api/test/start-api.ts:152,286`, `stripeFront` is optional and defaults to `fakeStripe`, preserving all existing callers.

## Verdict

Not ready to merge: 6 proven breaks — **1 HIGH** (#1) and **5 MEDIUM** (#2, #3, #4, #5, #6). Every break is MEDIUM or higher and touches payments, so all 6 are merge blockers (Finding #3 also overlaps open ticket `stillstats#64` on `addBlock()`'s `removal_pending` alert copy).

## Remediation scope (added by the session that runs the gates, not by the reviewer)

Finding 3 left this pull request together with its code. The preview's refusal (`stillstats#68`, `b3513132`) is taken out, so the preview is as it is on `main` and the first press of "Add a block" shows no raw code. That code, its tests and the part of finding 5 that only the preview needs are kept on the branch `stillstats-68-preview-refusal`, and come back with the text of `stillstats#64`, which the maintainer approves. The finding is not accepted: it applies to that later change, and its repro stays here for it. The raw code after a confirm is what `main` shows today, and is `stillstats#64`.

## Remediation — 2026-12-27

| Finding    | Commit                                                                               | Proof                                                                                                                                                    | Comments added                            | Verify verdict                                                                               |
| ---------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------- |
| 1 (HIGH)   | `78b5019f` On a replay, read the subscription as it is now                           | red→green: two tests in `apps/api/src/add-block.test.ts` and `repro/add-block-replayed-overwrites-newer.test.ts`; a third holds the failed read          | 2 lines on Stripe's header, 1 in the fake | an agent told to disprove it: fixed                                                          |
| 2 (MEDIUM) | `9aa608cb` Stamp the add no earlier than the news the row held when Stripe was asked | red→green: one test in `apps/api/src/add-block.test.ts` and `repro/add-block-older-date-drops-raise.test.ts`; a second holds news that arrives meanwhile | 1 sentence                                | the same agent: fixed, with one LOW below                                                    |
| 3 (MEDIUM) | moved out with its code, as above                                                    | not here                                                                                                                                                 | 0                                         | not here                                                                                     |
| 4 (MEDIUM) | `528b713a` Read the invoice again before the second confirm fails                    | red→green: two tests in `apps/api/src/add-block.test.ts` and `repro/add-block-concurrent-declined-500.test.ts`; two more hold the failures               | 1 sentence                                | the same agent: fixed                                                                        |
| 5 (MEDIUM) | `201534e7`, `19d40ae9` A schedule released or completed since the read binds nothing | red→green: three tests in `apps/api/src/add-block.test.ts`; two more hold the canceled schedule and the failed release                                   | the doc comment of the new helper         | the same agent: fixed, and it found the same race one call later, fixed in the second commit |
| 6 (MEDIUM) | `4a102aa3` Answer Stripe's lock as an add already running                            | red→green: one test in `apps/api/src/add-block.test.ts` and `repro/add-block-different-previews-lock-timeout.test.ts`; a second holds the other 429      | 2 lines on Stripe's code                  | proved by execution                                                                          |

## Approach decisions

- Finding 1: a replay of a subscription that is no longer paid is refused with `blocks_changed`, where the brief answered 200 with the asked blocks. The creator's blocks did change, and Settings has a true text for it.
- Finding 2: the stamp is the later of Stripe's second and the row's own when it was read before the add, where the brief recorded a second time after a refused write. Stripe's answer follows that news whatever its header says, so one write is enough, and it does not depend on the stored quantity.
- Finding 5: `releaseFinishedRemoval`, which the webhook uses, keeps its answers. Only the add and the removal treat a released schedule as gone.

## Left as LOW

- Finding 2's stamp can tie with an unpaid or quantity event of the same second that is recorded while Stripe is being asked, and the add then wins. It needs two events in one second and a skewed answer. A cancellation still wins.
- An event of the stored second or later that is recorded while Stripe is being asked still wins over an answer dated before it, and the add answers its count all the same. Settings reads the blocks again after every add.
- A replay of an add that waited for the bank, whose payment landed while that replay was on its way, answers 500. The webhook records the block.
- Stripe's lock on the void of a declined add, held longer than stripe-node's retries, answers 500, and Stripe voids the invoice itself within 23 hours.
- A schedule made outside Stillstats that cancels its subscription when it completes, between the two reads, makes the add fail with 500 where it was refused.
