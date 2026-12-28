# Pre-PR review: stillstats#57 Recheck of review 1

**Branch:** `stillstats-57-subscription-ending` vs `origin/main` (merge-base `f26ff564`, "Merge pull request #819 from nick-vogel/stillstats-671-running-worker-check")
**Reviewed at:** HEAD `8b0cc94a` ("stillstats#57 record what each finding's fix changed"), 0 uncommitted changes, 0 untracked files. Whole branch: 48 files, +6842 / −81.
**Delta under review:** `--recheck docs/reviews/stillstats-57/pre-pr-review-1.md`. The three commits matching `pre-PR review 1 finding` after `06967b21` ("stillstats#57 pre-PR review 1") agree with the closure table. Only these fixes and their direct effects were checked (12 files, +249 / −34):

- `ef2ce358` stillstats#57 pre-PR review 1 finding 1 and review 2 finding 1: undo only the block removal whose schedule was released
- `d5a1f234` stillstats#57 pre-PR review 1 finding 2: leave another product's released schedule on the Stripe account alone
- `1f507d4c` stillstats#57 pre-PR review 1 finding 3: check the ending day in the runner's own locale

**Reviewed against:** Review 1's findings, remediation briefs, preserved repros and closure table. This is not a recheck of the separate review 2 fixes.
**Date:** 2026-12-27
**Reviewer:** GPT-6.3 Astra through Cursor + verify pass

## What was verified and how

| Check                             | Method                                                                                                                                                                                                                                                                                                                                                                                                      | Result                                                                                                                                                                                                                                                                                  |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Parent controls                   | Temporary Vitest loader serving `git show <fix>^:<path>` for the changed modules and parent tests, with each API parent's migration 0065 in a temporary migration directory. Kept the same marked Stripe event fixture on both sides.                                                                                                                                                                       | Repeated the API comparisons with `--no-fsModuleCache --no-cache` to isolate the two revisions after a shared-cache run reused transforms. Only the original repros failed in the isolated runs.                                                                                        |
| Replacement during undo           | `pnpm exec vitest run --config docs/reviews/stillstats-57/repro/vitest.config.ts docs/reviews/stillstats-57/repro/keep-block-toctou.test.ts`                                                                                                                                                                                                                                                                | Parent: the replacement was `null`; 64 existing removal tests passed. HEAD: the replacement and its marks survived, and the cut dropped the two chosen channels, not the newest two.                                                                                                    |
| Another product's schedule        | `pnpm exec vitest run --config docs/reviews/stillstats-57/repro/vitest.config.ts docs/reviews/stillstats-57/repro/foreign-schedule-released.test.ts`                                                                                                                                                                                                                                                        | Parent: one anonymous database call for a known foreign schedule and HTTP 500 for an unknown one; 85 existing removal and Stripe event tests passed. HEAD: both repros passed, including the zero-database-call assertion. The API regression test also saw no outbound Stripe request. |
| Cancellation day                  | `LC_ALL=en_GB.UTF-8 pnpm exec vitest run apps/web/src/app-screens.test.ts -t 'a cancelled subscription of'`, repeated with `LC_ALL=en_US.UTF-8`                                                                                                                                                                                                                                                             | Parent: 2/4 British and 4/4 US cases passed. HEAD: 4/4 in each locale, covering one and two blocks with the flag on and off.                                                                                                                                                            |
| Existing and new regression tests | `pnpm exec vitest run apps/api/src/{keep-block-race,remove-block,add-block,checkout,billing-settings,stripe-events,subscription-changes,subscription-events,subscription-retired-price,subscription-revenue,delete-user-checkout}.test.ts packages/database/test/{block-removals,subscriptions,subscription-ending,record-user-subscription-migration}.test.ts apps/web/src/{app-screens,settings}.test.ts` | 593/593 passed in 17 files at HEAD, including the two-connection race, named and zero-argument cancellation, marked releases and the weekly-price case. Real Postgres and local fake Stripe; no live Stripe calls.                                                                      |
| Static checks                     | `pnpm --filter @creator-analytics/database --filter @creator-analytics/entitlements --filter @creator-analytics/api --filter @creator-analytics/web typecheck`, Biome, `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                       | Passed. Biome reported no diagnostics on the 11 scoped TypeScript files; workspace diagnostics were outside the fixes. Node 26.3.0 was above the project's declared Node 24 range.                                                                                                      |
| Broader checks                    | Full workspace tests, browser walk and whole-branch test audit                                                                                                                                                                                                                                                                                                                                              | Not run: this pass is limited to review 1's fixes.                                                                                                                                                                                                                                      |

**Overall:** All three original failures reproduced on their respective parents and passed at HEAD. No regression was found in the behavior these fixes changed.

## Prior-review closure

Three fully fixed (two MEDIUM, one LOW), zero partial, zero untouched, zero closed by documentation alone.

1. **Fixed.** `apps/api/src/routes/billing.ts:425-436` passes the schedule actually released. `packages/database/drizzle/0065_subscription_ending.sql:472-485` compares it after locking the row and before clearing either the schedule or the marks. A replacement committed before the lock is left alone.
2. **Fixed.** `apps/api/src/stripe-events.ts:354-357` rejects unmarked releases before the handler invokes Stripe or Postgres. Stillstats writes the marker in `apps/api/src/billing.ts:994`. A marked release still checks the live schedule and its cut before clearing the stored removal.
3. **Fixed.** `apps/web/src/app-screens.test.ts:2350-2362` derives the expected long date from local noon using `Intl`, independently of the display helper. Both the presence and absence of the date and the available actions remain asserted.

## Approach decisions

- Keep the schedule comparison inside the database lock, as in `clear_released_removal`. The default argument preserves the old database call during rollout and rollback.
- Filter verified release events by the schedule marker, then use the schedule ID to match the stored removal. The subscription-event backstop still checks the stored schedule independently, outside the transaction.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- Old callers omitting the schedule still cancel a pending removal, and a second call changes nothing. The database suite exercises the original zero-argument call as well as matching and mismatched IDs.
- Reading the quantity after a cut no longer requires a monthly or yearly price. The weekly-price test confirms HTTP 200 with the removal retained for the cut event. Ordinary previews still validate the price and plan in `blockOf`.

## Minor / nits

None in scope.

## Test quality

The fixes added two race and database cases and two release cases, and corrected four parameterized Settings cases. The preserved race checks the actual tiers after the cut; the API race checks the replacement's chosen marks. The foreign-event tests check both outbound work and the HTTP response. Parent comparisons above replace a full merge-base audit for this recheck.

## Before opening the PR

- **CI readiness:** Targeted suites, affected package typechecks, scoped lint and commit-range privacy check passed. The normal project gates still apply.
- **Commit hygiene:** Only this report was added. No source or test changes.

## Verdict

**Ready to open a PR as far as review 1 is concerned.** No remaining blocker or follow-up from these three fixes. The independent review 2 gate is outside this verdict.
