# Pre-PR review: stillstats#646 account deletion refunds capped at what is left

**Branch:** `stillstats-646-refund-what-is-left` vs `origin/main` (merge-base `d96407a03bc1aa9da911d0b427c2214a9b8ca48e`, `Merge pull request #768 from nick-vogel/stillstats-671-payment-alerts`)
**Reviewed at:** HEAD `3904486a7d62473db8582223374f0997779b8e63` (`stillstats#646 Cap account deletion refunds at what is left unrefunded`) + 0 files with uncommitted changes, 0 untracked files, 5 files total, +276 / -52
**Reviewed against:** `nick-vogel/stillstats#646` (title and "Done when"), the commit message, `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`), the global rules (`comments-must-be-load-bearing`, `tests-state-a-rule`, `tests-can-go-red`, `whole-surface-of-a-change`, `test-every-fallback-path`, `nearest-in-repo-precedent`), `README.md`, ADR 0024, and Stripe's docs through the `stripe docs` CLI (rung 1, the `stripe:stripe-docs` skill): `/api/idempotent_requests` and `/error-low-level`, read 2026-12-27. No plan or spec docs name this issue, and no prior review exists (`--fresh`).
**Date:** 2026-12-27
**Reviewer:** 1 code-review agent + 1 test-audit agent + verify pass

## What was verified and how

| Check                                              | Method                                                                                                                         | Result                                                                                                                                       |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Full suite on HEAD                                 | `pnpm test` (testcontainer Postgres)                                                                                           | Passed: 335 files, 8750 tests, 2 expected fail, exit 0                                                                                       |
| Canceller and fake Stripe suites                   | `pnpm vitest run packages/retention-engine/src/subscription-cancellation.test.ts packages/fake-stripe/src/fake-stripe.test.ts` | Passed, 28 of 28                                                                                                                             |
| Every suite that uses the fake Stripe              | add-block, checkout, portal, remove-block, `apps/worker` `jobs.test.ts`, the canceller tests                                   | Passed, 6 files, 133 tests                                                                                                                   |
| Typecheck                                          | `pnpm --filter @creator-analytics/retention-engine --filter @creator-analytics/fake-stripe typecheck`                          | Passed                                                                                                                                       |
| Biome on the changed packages and README           | `pnpm exec biome check packages/retention-engine packages/fake-stripe README.md`                                               | Passed                                                                                                                                       |
| Private terms                                      | `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`, with the maintainer's list                            | Passed, no findings                                                                                                                          |
| Whole surface                                      | `git grep` for `refunds.create`, `refunds.list`, `cancelAndRefund` outside tests                                               | One refund site (`subscription-cancellation.ts:119`), two callers (`retention-engine.ts:289`, `:311`), both covered by the change            |
| Base-checkout oracle                               | Scratch worktree at `d96407a0` with the branch's two test files and the branch's fake, base `subscription-cancellation.ts`     | 5 of 7 new test blocks red; the 2 green ones go red under mutations of the branch's cap (Test quality)                                       |
| Mutation runs                                      | Cap kept with the old key; `unused - refunded` in place of `Math.min`; status filter removed; fake caching only 2xx            | Each mutation turns at least one new test red                                                                                                |
| Stripe 500 on a refund, retried at the same amount | Node repro against the fake (which now replays a cached 500), branch code                                                      | 11 of 11 retries fail. Dismissed as by design after reading Stripe's guidance (Reviewed and Dismissed); repro deleted as it proved no defect |
| pg-boss overlap window                             | `queueOptions` in `packages/database/src/jobs.ts:67`; pg-boss 12.41 default `expireInSeconds` 900 in `dist/migrationStore.js`  | Two runs of one cancellation overlap only if one outlives 900 s plus the 3600 s retry delay                                                  |
| Not run                                            | A real Stripe sandbox walk                                                                                                     | Out of scope for a pre-PR review; the canceller test file's `// Limits:` header names Nick's production walk (creator-analytics#791)         |

**Overall:** The fix does what #646 asks. The seam test deletes an account whose invoice is partly refunded, fails on the base code, and passes on HEAD with one refund of what is left and no report; the cancellation finishes on its first run. The one confirmed finding is a LOW fidelity gap in the fake Stripe's idempotency replay (it treats DELETE like POST), plus a short comment hygiene batch. The branch is ready to open a PR; both items are cheap enough to fold in first.

## Approach decisions

- **Refund cap:** `min(unused share of amount_paid, amount_paid - refunds of the PaymentIntent not failed or canceled)`, and no refund call when that is 0 or less. Stripe's refund statuses from `/api/refunds/object`.
- **Refund idempotency key:** `refund-${cancellationId}-${amount}`. A change of amount between attempts gets a new key; an unchanged amount keeps the key, so a Stripe 500 replays until the 12 hour alarm. Kept deliberately: Stripe's `/error-low-level` ("Server errors") says to treat a 500 as indeterminate and not retry with a new key until the original outcome is resolved, since Stripe's incident reconciliation can still create the refund later. A fresh key per attempt was considered and rejected for that reason; the alarm is the backstop for a 500.
- **Cross-attempt dedupe:** the `stillstats_cancellation_id` metadata lookup before the refund, unchanged from base. It is Stripe's recommended "local identifier in metadata" for reconciling.

## Confirmed Issues

### 1. The fake Stripe replays and refuses idempotency keys on DELETE, which Stripe ignores — LOW

- **Location:** `packages/fake-stripe/src/index.ts:1151`, `:1168`
- **Attribution:** Pre-existing, exposed. Base already stored DELETE answers under a key (`git show d96407a0:packages/fake-stripe/src/index.ts | grep -n "req.method !== 'GET'"` finds the same guard), but only 2xx answers, and it compared the route only. This branch widens what is stored to 400 and 500 answers and adds the parameter comparison, so a DELETE that reuses a key now replays a stored error too.
- **Real-world trigger:** None in production: this is test infrastructure. In tests, a DELETE that reuses an idempotency key, such as a second `client.subscriptions.cancel(id, {}, { idempotencyKey })`, replays the first answer (200) where Stripe answers the real result (400, already canceled). No current test does this: the canceller retrieves the subscription and never cancels a canceled one, and `a second cancellation of a canceled subscription is refused` sends no key. LOW, no user path.

**Evidence**

```ts
const replay = idempotencyKey === null ? undefined : replays.get(idempotencyKey)
...
if (idempotencyKey !== null && req.method !== 'GET') {
  const end = res.end.bind(res)
  res.end = ((responseBody: string) => {
    if (res.statusCode < 300 || res.statusCode === 400 || res.statusCode === 500) {
```

**Failure mode** - Stripe, `/api/idempotent_requests` (read 2026-12-27): "all POST requests accept idempotency keys. Don't send idempotency keys in GET and DELETE requests because it has no effect." The fake stores a DELETE's answer under its key and replays it, and also checks a DELETE's key against stored POST keys and can answer 400 `idempotency_error`. A future test of a repeated cancel under one key would pass against the fake for the wrong reason, and `subscription-cancellation.ts:81` sends exactly such a key (`cancel-${cancellationId}`) on a DELETE.

**Recommended fix**

```diff
-      const replay = idempotencyKey === null ? undefined : replays.get(idempotencyKey)
+      const replay =
+        idempotencyKey === null || req.method !== 'POST' ? undefined : replays.get(idempotencyKey)
@@
-      if (idempotencyKey !== null && req.method !== 'GET') {
+      if (idempotencyKey !== null && req.method === 'POST') {
```
Then say "POST" in the two places that describe the replay: the docblock at `index.ts:15-18` ("A POST request repeated under its idempotency key ...") and the comment at `index.ts:1130-1133`.

**Remediation brief**

- **Design intent:** The fake models Stripe's v1 idempotency layer: a POST under a key stores its answer once the endpoint ran (2xx, a 400 raised during execution, a 500), replays it to a repeat with the same route and parameters, and refuses the key with other parameters. GET and DELETE are idempotent by definition and Stripe ignores their key. A 503 outage and the latency/abort path answer before any storing.
- **Full surface:** `packages/fake-stripe/src/index.ts:1151` (lookup), `:1168` (store), `:15-18` (docblock), `:1130-1133` (comment). The only production DELETE with a key is `packages/retention-engine/src/subscription-cancellation.ts:81`; leave it, it is harmless at Stripe.
- **Must preserve:** POST replay of 2xx, 400 and 500, and the 400 `idempotency_error` on a changed route or parameters, pinned by `packages/fake-stripe/src/fake-stripe.test.ts` "Checkout Session, Customer Portal, and idempotency key replay/conflict match stripe-node expectations". The canceller retry tests in `packages/retention-engine/src/subscription-cancellation.test.ts` ("a retry after a failed refund attempt still succeeds when a partial refund was made by hand in between, and refunds once", "a second run for one cancellation refunds nothing more, though Stripe has forgotten its idempotency key"). Outages (503) never stored.
- **Do not touch:** The caching of 400 answers on POST (Reviewed and Dismissed: Stripe caches a 400 raised after execution begins). The amount in the refund key (Approach decisions).
- **Proof:** Add to `fake-stripe.test.ts` "a second cancellation of a canceled subscription is refused" a key on both cancels: `client.subscriptions.cancel('sub_fake', {}, { idempotencyKey: 'cancel-twice' })` twice, the second `rejects.toMatchObject({ statusCode: 400 })`. Red on HEAD (the second call resolves with the replayed 200), green after. Run `pnpm vitest run packages/fake-stripe/src/fake-stripe.test.ts packages/retention-engine/src/subscription-cancellation.test.ts`.

### 2. Comment hygiene — LOW (aggregated)

- `packages/fake-stripe/src/fake-stripe.test.ts:70` - `// A 500 response on an idempotency key is cached and rejects different parameters on retry.` restates the three assertions below it → delete the line.
- `packages/retention-engine/src/subscription-cancellation.ts:114-118` - "Stripe caches the result of a POST request, including 500 errors, and refuses the same idempotency key with different parameters. Including the amount lets a retry go through when a refund made by hand lowers what is left between attempts, while the metadata check above keeps any retry from refunding twice." → "Stripe caches a POST's result once the endpoint starts executing, a 500 included, and refuses the key with other parameters. Including the amount lets a retry go through when a refund made by hand lowers what is left between attempts. An unchanged amount keeps the key, so a 500 replays until the alarm: Stripe's error-low-level guide says to treat a 500 as indeterminate and not retry under a new key, since its reconciliation can still make the refund." (Keeps a later reader from "fixing" the replay with a fresh key per attempt, which risks a double refund.)

## Needs Further Investigation

### A. The cap and the refund use the whole invoice's `amount_paid` and the first PaymentIntent payment, whatever its status (pre-existing)

`subscription-cancellation.ts:90-92` takes the first `invoice.payments` entry of type `payment_intent` without checking its `status`, and `:112` caps at `invoice.amount_paid - refunded`, where `refunded` is that one PaymentIntent's refunds. If an invoice is paid by more than one payment, or lists a canceled or open payment first, the cap exceeds what that PaymentIntent can refund (or the refund targets the wrong PaymentIntent), Stripe refuses every retry, and the alarm fires: the same symptom #646 fixes. stripe-node 23.2.0 types give each `InvoicePayment` its own `amount_paid` and `status`. Both habits predate the branch (`git show d96407a0:packages/retention-engine/src/subscription-cancellation.ts | grep -n "payments?.data.find"`). The README now says "capped at what is left unrefunded on that invoice's PaymentIntent", which holds only when one PaymentIntent paid the whole invoice. **What would confirm it:** any Stillstats subscription invoice with more than one entry in `payments`, read in the Stripe Dashboard or with `stripe invoices list --expand data.payments` on the live account (read-only). If one exists, this is MEDIUM (payments) and the fix picks the payment with `status === 'paid'` and caps at its `amount_paid`. **What would kill it:** Checkout plus Managed Payments subscription invoices always carrying a single payment.

## Reviewed and Dismissed

- **A Stripe 500 on the refund leaves every same-amount retry stuck until the alarm** - Real (proved against the fake, 11 of 11 retries fail) but by design: Stripe's `/error-low-level` says a 500's outcome is indeterminate, "Don't retry with a new idempotency key until you've resolved the original outcome", and its incident reconciliation can still create the refund. A fresh key per attempt could then refund twice. The 12 hour alarm is the backstop and hands it to a person. Unchanged from base, where the key was `refund-${cancellationId}`. Do not "fix" with a per-attempt key; the comment hygiene entry above records why.
- **The amount in the key allows a double refund when two runs overlap** - Two runs of one cancellation overlap only if one outlives pg-boss's 900 s expiry and the 3600 s retry delay (`jobs.ts:67`, pg-boss 12.41). With no manual refund in between, both compute the same key and Stripe deduplicates. Not a realistic path.
- **A 500, then a manual refund, then Stripe's reconciliation completing the original** - The amount-in-key retry could then refund once more. Three independent events inside the 11 hour retry window, and Stripe still caps total refunds at the amount paid. Not a realistic path.
- **The fake caches 400 answers, which Stripe does not for validation failures** - Stripe's `/error-low-level` ("Content errors"): "Retrying a cached 400 response with the same key returns the same error"; only errors before execution begins are not cached. The fake's 400s are its own execution-time refusals (over the remainder, already canceled, not open). No test retries after an injected 400 (`fail*(` calls inject only 500 and 503). Keep.
- **`refunds.list` reads one page of 100** - More than 100 refunds on one subscription invoice's PaymentIntent has no writer in the system. Manufactured.
- **A manual refund made for the same purpose is not subtracted from the unused share** - #646's rule is "at most what is left to refund", which the code follows. An operator acts on the alarm at 12 hours, after the last retry at about 11 hours, so the job does not race a manual refund in practice.
- **Reading the POST body once at the top of the fake's handler** - Outage and latency/abort checks still answer first; GET and DELETE bodies stay unread; a `formBody` failure lands in `handled.catch` before the `res.end` wrapper and is not stored; the `idempotency_error` answer is sent before the wrapper. Clean.
- **`canonicalParams`** - Deterministic sort of keys then values; stripe-node sends a request's parameters identically on a retry. No false mismatch.
- **README paragraph** - Matches the code: "period's paid invoice" is `periodInvoiceOf`, the failed/canceled exclusion, "makes no refund and finishes", and the amount in the key. No em-dash, no private data. Its "that invoice's PaymentIntent" wording is covered by NFI A.

## Minor / nits

- `packages/fake-stripe/src/index.ts:80`: `addRefund` answers an ID that no caller reads; it could return `void`.
- `packages/fake-stripe/src/fake-stripe.test.ts:126-130` pins the fake's refund list in insertion order (oldest first); Stripe lists newest first. Sums and metadata lookups do not depend on order.
- `packages/retention-engine/src/subscription-cancellation.test.ts:561`: in "an invoice already refunded in full asks for no refund and finishes the cancellation", the `stripe.refunds` empty assertion cannot go red alone, since the fake records only accepted refunds. The POST-request assertion beside it carries the guard.
- The 500-caching assertions sit in a test named for Checkout, Portal and idempotency replay; a name such as "a POST's 500 under an idempotency key replays, and other parameters are refused" would state the rule.
- `subscription-cancellation.ts:163-168`: the `unusedAmount` docblock was reworded with no change in meaning.

## Test quality

Tests added: 7 blocks (5 canceller or seam tests, 2 additions in the fake's conformance tests). Red at the oracle (base canceller, branch fake): 5. Green at the oracle: 2, "an earlier partial refund that leaves room keeps the refund at the full unused share" and "an earlier refund that failed or was canceled does not lower what is left". Both came from this branch's commit (`git log -S`), so neither is an earlier finding's proof; they are boundary tests of the new cap, green at base only because base never capped, and each goes red under a mutation (`unused - refunded` gives `[367]`, dropping the status filter gives `[100]`). Three oracle reds are thrown Stripe errors rather than assertions; with the refund error swallowed, the full-refund test still fails on its POST-request assertion, and the seam and retry tests' `[200]` assertions go red under the `unused - refunded` mutation. The fake's conformance additions are red against the base fake (param mismatch resolves; the 500 is not replayed; listed statuses read `succeeded`). Tautology shapes found: 0. Removal tests: 0 (the "no `POST /v1/refunds`" assertion is a live rule).

## Before opening the PR

- **CI readiness:** Full suite, typecheck, Biome and `check:private` all pass on HEAD.
- **Commit hygiene:** One commit, clean tree. Commit this doc as `stillstats#646 pre-PR review 1`.
- **Likely reviewer asks:** Why the amount is in the idempotency key, and why a 500 is not retried under a fresh key (Approach decisions); whether invoices can carry more than one payment (NFI A).

## Verdict

**Ready to open a PR.** No finding is MEDIUM or higher. Finding 1 (fake DELETE replay, LOW) and finding 2 (comment hygiene) are small enough to fix before the PR through `/pr-review-remediate`; neither blocks it. NFI A needs one read of the live Stripe account to settle, and becomes a MEDIUM blocker only if a multi-payment invoice exists.
