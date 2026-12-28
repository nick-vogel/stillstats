# Pre-PR review: stillstats#57 Subscription ending and released removals (adversarial)

**Branch:** `stillstats-57-subscription-ending` vs `origin/main` (merge-base `f26ff5645b3a3082cd2ee3ff91e194dfc1416a85`, Merge pull request #819 from nick-vogel/stillstats-671-running-worker-check)  
**Reviewed at:** HEAD `06967b21e6a191045d78c19992de842b2e2ddebc` (stillstats#57 pre-PR review 1) + 0 uncommitted changes, 0 untracked files at start; 41 files total, +5890 / −54 including review artifacts.  
**Reviewed against:** [stillstats#57](https://github.com/nick-vogel/stillstats/issues/57), [#17](https://github.com/nick-vogel/stillstats/issues/17) stories 22–27 and 30–31, [#671](https://github.com/nick-vogel/stillstats/issues/671), `AGENTS.md`, `public-repository`, `testing`, `row-level-security-tests`, `youtube-test-limits`, `whole-surface-of-a-change`, `tests-can-go-red` and `test-every-fallback-path`.  
**Date:** 2026-12-27  
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                                                                                                                         | Method                                                                                                                                                                                                                                                                                                                      | Result                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Scope and provenance                                                                                                          | Merge-base, name/status, diff, history, commit type checks, production callers, snapshot compared with 0064                                                                                                                                                                                                                 | Clean start. Three commits. Prior review artifacts excluded as targets.                                      |
| Baseline                                                                                                                      | `pnpm exec vitest run apps/api/src/remove-block.test.ts apps/api/src/stripe-events.test.ts apps/web/src/settings.test.ts apps/web/src/app-screens.test.ts packages/database/test/subscription-ending.test.ts packages/database/test/record-user-subscription-migration.test.ts packages/api-types/test/suite-flags.test.ts` | 299 passed across 7 files.                                                                                   |
| Caller regressions                                                                                                            | `pnpm exec vitest run apps/api/src/checkout.test.ts apps/api/src/subscription-events.test.ts apps/api/src/add-block.test.ts apps/api/src/subscription-changes.test.ts apps/api/src/delete-user-races.test.ts apps/web/src/can-upgrade.test.ts apps/web/src/components.test.ts apps/worker/test/reporting-jobs.test.ts`      | 338 passed across 8 files. Both runs used Vitest 5.1.2 and Node 26.3.0, outside the declared Node 24 range.  |
| A1. Replace the pending schedule after Keep reads it; then enter the replacement's next phase                                 | HTTP, independent commits in a migrated Postgres database, fake Stripe; proof 1                                                                                                                                                                                                                                             | **Broke:** the wrong two channels became Free and got purge dates.                                           |
| A2. Deliver both ways of learning of an external release before the pending write                                             | HTTP, release at fake Stripe between its update and the next user scope; proof 2                                                                                                                                                                                                                                            | **Broke:** the subsequent record blocked adding a block.                                                     |
| A3. Reverse two different updates bearing the same second                                                                     | Real webhook, entitlements and preview routes; proof 3                                                                                                                                                                                                                                                                      | **Broke:** cancellation day disappeared while preview refused cancellation pending.                          |
| A4. Deliver release after the cut but before the cut event                                                                    | `remove-block.test.ts` phase transition and delayed quantity event                                                                                                                                                                                                                                                          | Held: the chosen picks left.                                                                                 |
| A5. Lose the schedule read and retry the webhook                                                                              | `remove-block.test.ts` schedule failure and redelivery                                                                                                                                                                                                                                                                      | Held: 500 kept the pending state; retry cleared it.                                                          |
| A6. Deliver release via either route after recording, then cut independently                                                  | `remove-block.test.ts` and `subscription-ending.test.ts`                                                                                                                                                                                                                                                                    | Held: marks cleared, later cut dropped newest, unrelated removal survived.                                   |
| A7. Deliver stale and newer unscheduled updates while the schedule is live; replace before Keep's final scope                 | `remove-block.test.ts`                                                                                                                                                                                                                                                                                                      | Held: both orders retained the live removal.                                                                 |
| A8. Replay an older cancellation change, omit cancellation, end and replace a subscription, or write under the migration lock | `subscription-ending.test.ts`, `record-user-subscription-migration.test.ts`, Checkout and add suites                                                                                                                                                                                                                        | Held: older seconds and legacy callers preserved the day; end cleared it. Migration retry passed.            |
| A9. Use either Stripe cancellation field, both or neither; vary block count and flag                                          | `remove-block.test.ts`, `app-screens.test.ts`, `suite-flags.test.ts`                                                                                                                                                                                                                                                        | Held: dates round-tripped and the enabled view hid removal and last-block advice while retaining Manage.     |
| A10. Cross grant dates, vary the chooser and replay user actions                                                              | `settings.test.ts`, `app-screens.test.ts`                                                                                                                                                                                                                                                                                   | Held: dated, indefinite and absent grants took the expected branches; newest picks were selected by default. |
| A11. Bypass the guard with an already-open chooser                                                                            | Read `Settings.tsx:187,326,338` and the `App.tsx:1811` prop                                                                                                                                                                                                                                                                 | Cleared: both controls share the same predicate for a given answer.                                          |
| A12. Check actual viewport clipping of the date                                                                               | DOM tests do not lay out the page; no browser work requested                                                                                                                                                                                                                                                                | Not run.                                                                                                     |

**Overall:** 637 existing tests passed. Three new probes failed on actual returned state. The first ran overlapping requests on different database connections; the other two forced delivery order between scopes. These runs establish the outcomes, not how often Stripe or a user produces the timing. No live Stripe, Google or production data was used.

## Confirmed Issues

### 1. Keeping one block can put the wrong channels on the purge clock for the next removal — HIGH

- **Location:** `apps/api/src/routes/billing.ts:411–415`, `packages/database/drizzle/0045_block_removal.sql:378–390`.
- **Attribution:** Pre-existing, exposed. `git show f26ff564:apps/api/src/routes/billing.ts` at 411 called the unconditional clear. Base 0045:381 checked only for null. `git log -S'clearIfReleased' f26ff564..HEAD -- apps/api` finds `601ecfc9` (stillstats#57 say the day a cancelled subscription ends, and clear a block removal released at Stripe), making a replacement possible through the release webhook before Keep finishes. `git log -S'held?.schedule' f26ff564..HEAD -- apps/api` finds `6800c1d9` (stillstats#57 keep a removal made while "Keep the block" ends the one before it). The added read narrows the window but does not lock it.
- **Real-world trigger:** A creator keeps a block, then confirms a different removal in another tab after the release webhook clears the first. The first tab is still evaluating picks or paused on the database. The second tab commits before the first clears. The interval is narrow but the subsequent cut silently changes the wrong channels and starts their retention clocks.

**Evidence**

```ts
const held = await blockRemovalOf(tx)
if (held?.schedule === removal.schedule) await cancelBlockRemoval(tx)
```

**Failure mode** — The first read sees A. The webhook clears A and a second POST successfully records B, marking the oldest two of six picks. The first request still compares A to A. Its later SQL locks B and clears it unconditionally. Stripe still holds B. At renewal, indices 4 and 5 became Free and acquired purge dates instead of indices 0 and 1. The run observed purge dates, not actual deletion.

**Recommended fix** — Pass the released ID into the owner-scoped cancellation write. In a forward migration add a schedule-aware form of `cancel_block_removal` that compares the expected ID with the row **under the existing lock**, returning unchanged without touching marks on mismatch. Preserve the zero-argument contract for the previous API image. Replace the second full pick scan with this guarded write and read entitlements in the same transaction.

**Remediation brief**

- **Design intent:** A Keep may acknowledge another delivery clearing A but never undo B. The subscription row and pick marks represent a single schedule; the cut consumes those marks before falling back to newest-first.
- **Full surface:** DELETE `apps/api/src/routes/billing.ts:403–417`; `packages/entitlements/src/entitlements.ts:343–369,396–403` and its export `packages/entitlements/src/index.ts:6`; SQL precedent `packages/database/drizzle/0045_block_removal.sql:364–402`, schedule-specific counterpart `0065_subscription_ending.sql:386–414` in the same folder. Register the forward migration after `packages/database/drizzle/meta/_journal.json:459`. The old caller is `packages/database/test/pro.ts:253`. Cover both signatures in `packages/database/test/block-removals.test.ts:98,217–236` and the HTTP interleaving beside `apps/api/src/remove-block.test.ts:912`.
- **Must preserve:** Owner scope, lock order, unchanged/no-removal behavior, fresh entitlements, existing grants, and the pre-cut/post-cut distinction in `apps/api/src/billing.ts:498–508`. Keep Stripe I/O outside the transaction. If the database write fails, roll back both changes and surface the error; webhook redelivery or another Keep must still be safe. Keep the A7 ordering test too.
- **Do not touch:** The cut's newest-first fallback (`packages/database/drizzle/0065_subscription_ending.sql:277–294`) or the post-cut guard (A4). Neither caused the lost choice.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-57/repro/vitest.config.ts --maxWorkers=2 docs/reviews/stillstats-57/repro/ending-order.test.ts -t 'a keep in flight'`. Require B still pending before renewal and only indices 0 and 1 Free with purge dates afterwards.

### 2. A release acknowledged before the local record leaves a removal pending that Stripe no longer holds — MEDIUM

- **Location:** `apps/api/src/routes/billing.ts:373–400`, `apps/api/src/routes/stripe-events.ts:151–162`, `packages/database/drizzle/0065_subscription_ending.sql:399–404`.
- **Attribution:** Pre-existing, untouched in this ordering. `git show f26ff564:apps/api/src/routes/billing.ts` at 383–390 and base `0045_block_removal.sql:349` already wrote the schedule after Stripe answered. `git log -S'await scheduleBlockRemoval' f26ff564..HEAD -- apps/api` is empty. `git log -S'releasedScheduleOf' f26ff564..HEAD -- apps/api` finds `601ecfc9` (stillstats#57 say the day a cancelled subscription ends, and clear a block removal released at Stripe). Its new reconciliation fixes releases after that write only. This remaining order violates the ticket's explicit release criterion.
- **Real-world trigger:** A delayed removal confirmation is waiting for its database scope after Stripe accepted the schedule. An operator releases the visible schedule in Stripe while the request is stalled. Both notifications can finish first; only the release notification is needed for the race. The delay was controlled, not measured in production.

**Evidence**

```sql
SELECT user_id INTO user_key FROM user_subscriptions
  WHERE removal_schedule_id = schedule FOR UPDATE;
cleared := FOUND;
IF NOT cleared THEN
  RETURN;
END IF;
```

**Failure mode** — The release event found no row and the detached subscription update found no pending schedule. Both returned 200. POST then recorded the released ID. A fresh GET showed one block ending on January 17 and `canAddBlock: false`. No further notification was outstanding in the run.

**Recommended fix** — Reconcile the just-recorded ID after commit, outside the existing compensation block, using the same release-before-cut check and schedule-keyed clear as the webhook. On a confirmed early release, refresh state and return the existing 409 `no_removal` refusal so the client reloads instead of announcing a cut. Provide a durable retry for a failed post-commit check, for example by enqueueing reconciliation with the pending write. Never rely solely on another webhook after both were acknowledged.

**Remediation brief**

- **Design intent:** The two observations (pending write and release) must converge in either order. Keep the pending state while Stripe is unavailable or the cut already happened. A retry for A must not erase B.
- **Full surface:** POST and compensation `apps/api/src/routes/billing.ts:373–400`; schedule creation `apps/api/src/billing.ts:940–1011`, classifier `:470–489`; both webhook paths `apps/api/src/routes/stripe-events.ts:148–176`; `packages/entitlements/src/entitlements.ts:379–388,661–665`; writer `packages/database/drizzle/0045_block_removal.sql:341–357` and keyed clear `packages/database/drizzle/0065_subscription_ending.sql:399–410`. Client refusal contract `packages/api-types/src/refusals.ts:101`, `apps/web/src/subscribe.ts:109`, `apps/web/src/App.tsx:1110–1124`. Add the ordering and failed-recheck cases beside `apps/api/src/remove-block.test.ts:818`.
- **Must preserve:** Existing rollback/abandon behavior before commit, original error reporting if abandonment fails, `block_ended` protection and A4–A7. After commit a transient read or clear failure must be reported and retried without abandoning a real schedule, losing the recorded choices or telling the user a committed removal failed. Test the retry after an intervening replacement.
- **Do not touch:** Do not turn every unmatched release into a 500; unrelated and repeated deliveries need no record. Keep the classifier and schedule identity checks (A4, A6).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-57/repro/vitest.config.ts --maxWorkers=2 docs/reviews/stillstats-57/repro/ending-order.test.ts -t 'a release delivered before'`. The next GET must show no removal and allow adds.

### 3. An earlier update delivered last in the same second erases a live cancellation — MEDIUM

- **Location:** `packages/database/drizzle/0065_subscription_ending.sql:96–114`, `apps/api/src/stripe-events.ts:185–189,290`.
- **Attribution:** Introduced for the cancellation field. `git show f26ff564:packages/database/drizzle/0063_first_grant_lock.sql` at 349 already compared strictly older times; `git show f26ff564:apps/api/src/stripe-events.ts` at 171–175 passed no cancellation. `git log -S'next.cancels_at' f26ff564..HEAD -- packages/database` identifies `601ecfc9` (stillstats#57 say the day a cancelled subscription ends, and clear a block removal released at Stripe). The new field inherits an ordering ambiguity.
- **Real-world trigger:** A payment recovery updates an active subscription in the same Stripe timestamp second as the creator schedules cancellation in the Portal. Stripe delivers the cancellation first. This is a display and refused-action error, not evidence of a charge or cancellation being reversed at Stripe.

**Evidence**

```sql
IF stored.stripe_subscription_id = subscription AND event_created < stored.updated_at THEN
  -- ...
ELSIF stored.stripe_subscription_id = subscription THEN
  -- ...
  next.cancels_at := CASE WHEN says_cancel THEN cancel_time ELSE stored.cancels_at END;
```

**Failure mode** — Two distinct event IDs, identical `created`, different cancellation fields. The first response exposed January 17. After the delayed recovery event the API returned `cancelsAt: null` with `canRemoveBlock: true`; preview still returned 409 `cancellation_pending`. The repro evaluates the enabled Settings predicate from that response, not a browser screenshot.

**Recommended fix** — Detect contradictory explicit cancellation values for the same paid subscription and second under the writer's lock. Keep the stored day while reporting the conflict to the caller. Outside the transaction read the current subscription from Stripe, then conditionally reconcile only the cancellation field if the same paid subscription and timestamp are still current. Do not reject all equal timestamps or always prefer cancellation: a genuine undo can tie too. Ensure an authoritative correction cannot recursively trigger the same conflict.

**Remediation brief**

- **Design intent:** No information (Checkout), explicit renewal, and a dated cancellation are distinct. A second is not a total order. A conflict about the day should not change the cut, quantity, plan or download behavior.
- **Full surface:** `apps/api/src/stripe-events.ts:137–144,167–190,202–208,253–263,290`; `apps/api/src/routes/stripe-events.ts:114–116,148–153`; the Stripe retrieval precedent `apps/api/src/billing.ts:364–393,1021–1025`; snapshot callers `apps/api/src/routes/billing.ts:242–246,330–336`. Propagate any new result through `packages/entitlements/src/entitlements.ts:596–601,628–655` and `packages/entitlements/src/index.ts:39`. SQL writer `packages/database/drizzle/0065_subscription_ending.sql:11–26,96–165`; check metadata in `packages/database/test/record-user-subscription-migration.test.ts:63,131,315`. Consumer chain `packages/entitlements/src/entitlements.ts:245,288`, `apps/api/src/routes/billing.ts:115,144`, `apps/web/src/App.tsx:1810–1814`, `apps/web/src/Settings.tsx:187,291,326,338`.
- **Must preserve:** Ten-argument callers, no cancellation on ended rows, older-event filler fields, same-second legitimate changes, paid access, one-time downloads and pending-schedule reporting. On Stripe or correction failure, surface a retryable webhook failure and leave the conflict detectable on replay. For a committed synchronous add or Checkout recovery, retain its outcome and arrange retry separately. Test both tie directions, read failure, and a newer update arriving during the read. Use `subscription-ending.test.ts`, `remove-block.test.ts:957`, `checkout.test.ts:628`, `add-block.test.ts:535` and `app-screens.test.ts:2340`; align fake Stripe's live state with the intended latest update in tie tests.
- **Do not touch:** The release flag default or the last-block/chooser logic (A9, A11). The wrong input reaches both controls upstream.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-57/repro/vitest.config.ts --maxWorkers=2 docs/reviews/stillstats-57/repro/ending-order.test.ts -t 'a late update'`. Keep the date and suppress removal while the live preview refuses it.

## Reviewed and Dismissed

- held: A4 — releasing after the cut retained choices until the delayed quantity event applied them.
- held: A5 — failure reading Stripe surfaced as 500 and redelivery cleared the pending record.
- held: A6 — both post-write release paths cleared marks without disturbing another schedule; a later independent cut used newest-first.
- held: A7 — a live schedule survived unscheduled updates and a replacement completed before the final scope survived Keep.
- held: A8 — older seconds, absent cancellation information, subscription replacement, migration retry and caller regressions passed.
- held: A9 — either field supplied the date; one and two blocks with both flag settings retained the intended controls.
- held: A10 — grant boundaries and moved chooser defaults passed in the Settings suites.
- cleared: A11 — `apps/web/src/Settings.tsx:187,326,338` gates both the opener and open chooser on the same cancellation-aware value.
- not run: A12 — no viewport measurements; the component runner cannot measure CSS clipping.

## Verdict

Not ready to merge: 0 CRITICAL, 1 HIGH, 2 MEDIUM, 0 LOW. Findings 1–3 block merge. Keep the release flag off pending approval; it does not gate the schedule writes.

## Remediation — 2026-12-27

| Finding                                     | Commit                 | Proof                                                                                                                                          | Comments added                                                      | Verify verdict                                                         |
| ------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 1. Keep wipes a removal made since          | `ef2ce358`             | as finding 1 of review 1; the repro test passes                                                                                                | as there                                                            | fixed                                                                  |
| 2. A release acknowledged before the record | `90e62316`, `e9706c58` | `remove-block.test.ts`: both events before the record, the failed check, and the cut before the record, each red before; the repro test passes | 2 (why a failed check undoes nothing, why a recorded cut clears it) | fixed; it named the cut before the record, closed in the second commit |
| 3. Two events of one second                 | `dc97a68b`             | `subscription-ending.test.ts` and `remove-block.test.ts`, both orders, the failed read and a newer event, red before; the repro test passes    | 1 (a second does not order two events)                              | fixed for the cancellation day                                         |

Open, LOW, from before this branch: two events of one second still settle the quantity, the plan and the status by the last delivered, until the subscription's next event. Only the cancellation is asked of Stripe.

### Approach decisions

- Two writers race over one row, so the database decides under its row lock: `cancel_block_removal` names the schedule it released, as `clear_released_removal` does, and `settle_cancellation` names the second it settles. Both changes to an existing function add an argument with a default or a trailing `OUT`, inside migration 0065, which no database has run yet.
- What only Stripe can say is asked outside a transaction, after the commit it follows, as `isSubscriptionLive` does. A webhook's failed read answers 500 and is delivered again. A confirm's failed read is reported and undoes nothing, since the subscription's next event asks again.
- `POST /api/me/blocks` and the Checkout recovery do not settle a conflict: the event that caused it still arrives, and the webhook settles it.
