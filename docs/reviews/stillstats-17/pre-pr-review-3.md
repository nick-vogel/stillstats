# Pre-PR review: stillstats#17 Pro in blocks of 4 channels, with Pro grants

**Branch:** `stillstats-17-pro-channel-blocks` vs `origin/main` (merge-base `9136cc2a` Merge pull request #31 from nick-vogel/stillstats-30-quota-request)
**Reviewed at:** HEAD `bedf0890` (stillstats#17 pre-PR review 2 remediation closure table), no uncommitted changes, no untracked files before this doc. 139 files total against the merge-base, +45789 / −1429.
**Delta under review:** since `a2bb4a45` (stillstats#17 pre-PR review 1 remediation closure table), the HEAD that pre-PR review 2 reviewed. 9 files, +4294 / −50: `cbbaba12` (the review 2 doc and its repro), `f7b3f70c` (review 1 finding 2 and review 2 finding 1: `packages/database/drizzle/0047_end_replaces_only_pro_purge_dates.sql`, its snapshot and journal entry, two tests in `packages/database/test/subscriptions.test.ts`), `710ccbd5` (review 1 finding 7: `apps/site/test/site.test.ts`, `apps/web/src/upgrade.test.ts`, `apps/web/src/app.test.ts`), `bedf0890` (the closure table).
**Reviewed against:** pre-PR review 2 (`docs/reviews/stillstats-17/pre-pr-review-2.md`), its finding 1 brief, Approach decisions, Remediation scope and closure table; pre-PR review 1's findings 2 and 7 and their briefs; ticket 25's review findings F1.2 to F1.4, which the finding 7 fix folded in; the global rules in `~/.claude/rules/` and the repo rule `public-repository`.
**Date:** 2026-11-28
**Reviewer:** 1 code-review agent + verify pass

## What was verified and how

| Check                                                | Method                                                                                                                                                                                                                             | Result                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full checks at `bedf0890`                            | `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test`, `pnpm run --if-present test:browser`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, at load 3 to 8 on 14 cores | all exit 0; 251 test files, 6448 passed, 1 expected fail (two more than review 2, the two new database tests); the browser walk passed                                                                                                                                                         |
| 0047's function body against 0046's                  | the bodies from `CREATE OR REPLACE FUNCTION` on, diffed                                                                                                                                                                            | three changes, all in the `ELSIF ends_purge_after IS NOT NULL` branch: the `pro_before` select when `was_paid` (0047:269-280, the cut branch's ranking and bound at 0047:209-218), the `CASE` bound (0047:291-292), the guard (0047:296). They match review 2's recommended diff line for line |
| Owner, grants, snapshot and journal                  | finder read the migration header, `0047_snapshot.json` against 0046's, and the journal                                                                                                                                             | no ALTER OWNER or GRANT, as in 0044 to 0046, so `app_billing`, `SECURITY DEFINER` and the EXECUTE grants survive; the snapshot equals 0046's apart from `id` and `prevId`, and `prevId` is 0046's `id`; journal idx 47 with a later `when`                                                     |
| The two new database tests state their rule          | `subscriptions.test.ts` from HEAD copied into a scratch worktree at `a2bb4a45` (0046) and run                                                                                                                                      | the two new tests are the only reds of 67; both green at HEAD                                                                                                                                                                                                                                  |
| Review 1 finding 7's rewritten copy tests can go red | five mutants in a scratch worktree at HEAD: the Pro card's and the FAQ Pro answer's "block of 4 channels" to 5, the blocks answer's "its 4 slots" to 5 and "readable for 30" to 31, the price note's "block of 4 channels" to 5    | each mutant turns exactly its test red                                                                                                                                                                                                                                                         |
| ...and do not pin the sentences                      | a one-word edit to the blocks answer ("at once" to "right away") and to the price note ("tax may apply" to "tax can apply"), then `site.test.ts`, `upgrade.test.ts` and `app.test.ts`                                              | 3 files, 695 of 695 pass                                                                                                                                                                                                                                                                       |
| The em-dash checks the fix removed                   | `grep -n 'u2014\|—' apps/site/test/site.test.ts`                                                                                                                                                                                   | `site.test.ts:339` "no site page contains an em-dash" reads every served page, the homepage, its footer and the terms included, so the removed checks were duplicates (ticket 25 F1.3)                                                                                                         |
| Tautology audit of the delta                         | see Test quality                                                                                                                                                                                                                   | 0 shapes                                                                                                                                                                                                                                                                                       |

**Overall:** Both fixes in the delta hold. Migration 0047 dates every pick that was Pro before an end, whatever quantity the end carries, and replaces a stored date only on those picks. Both new tests were red against 0046. The rewritten copy tests go red when the block size or the purge window drifts from the code, and stay green through a one-word edit. This round confirms nothing. The PR can open.

## Approach decisions

- Carried from reviews 1 and 2: the end path of `record_user_subscription` dates every pick that was Pro just before the end. A disconnect stays a plain membership delete with no function. Each fix to the function goes in a new migration that redefines it from the newest body with `CREATE OR REPLACE`, and leaves applied migrations untouched. 0045, 0046 and 0047 are committed and stay untouched.
- Carried from round 2 and applied in 0047: when `was_paid`, the end computes `pro_before` as the cut does, counts `greatest(stored.quantity, next.quantity)` blocks of ranks, and its guard is `pro_ends.purge_after IS NULL OR pro_ends.channel_id = ANY (pro_before)`.
- Carried from review 1 finding 7: copy is held by Nick's approval on the PR, not the suite. A copy test asserts only what the code supplies: the block size (`slotsPerBlock`), the purge window (`purgeDateOf`), the rendered note (`upgradeText.pricesNote`), and the stale phrases that must be gone. The em-dash rule is the one site-wide test at `site.test.ts:339`.

## Confirmed Issues

None. This round confirms no finding.

## Prior-review closure

Review 2 confirmed 1 finding, LOW. Its remediation also took review 1's findings 2 and 7, both LOW.

- **Fully fixed: 3.** Review 2 finding 1 and review 1 finding 2, by `f7b3f70c`: each has a test that is red against 0046 and green against 0047, and review 2's `repro/end-higher-quantity.case.ts` and review 1's `repro/end-path-purge-dates.case.ts` test 2 are the cases those tests port. Review 1 finding 7, by `710ccbd5`: the `toBe` and phrase pins are gone, and the mutants above show the new assertions observe the code's block size and purge window. All three fixes are behavioural or test changes, not comment or doc edits.
- **Partially fixed: 0.**
- **Untouched: 6**, review 1's findings 3 to 6, 8 and 9, all LOW, deferred by Nick's scope note in review 2's Remediation section. They stand as review 1 wrote them, and they are not repeated here.
- No MEDIUM or higher finding is open in either prior doc. Review 2's closure table lists no known regression.

## Needs Further Investigation

- None new. Review 1's items A to E (the Stripe sandbox items and the double click) stand as written. The delta touches none of their code.

## Reviewed and Dismissed

- The em-dash checks removed from the Pro card, the footer and the terms tests: `site.test.ts:339` covers every served page (ticket 25 F1.3).
- The `pricesChangeNote` key check removed from `upgrade.test.ts`: it read the copy object's keys, not the screen (ticket 25 F1.4), and the `changing soon` regex over every copy string still catches the old notice.
- `app.test.ts:10347` comparing the rendered note with `upgradeText.pricesNote`: it goes red when the screen stops rendering the note, so it observes the render rather than restating the copy.
- `apps/web/src/upgrade.ts:24` still calls the price note a draft for Nick's approval: the copy still waits on that approval on the PR, as the test comment now says too.
- `ends_written` or `outcome` changing meaning: ROW_COUNT still counts inserts and updates, and an end over a paid row always changes the status, so it answers `recorded` either way. A redelivered end over a canceled row leaves `was_paid` false and `pro_before` empty, and writes nothing.
- A pending removal's marked picks under the new guard: they rank inside `pro_before`, so they get the end's date, and `removal_cleared` then clears the marks.
- A stale row on a granted rank: the INSERT keeps `rank > granted_slots`, so it is never written, and a stale row on a Pro channel is inert (review 1, Reviewed and Dismissed).

## Minor / nits

- When `was_paid` and the end carries more blocks than the stored row, `greatest()` widens the range past `pro_before` (0047:291-292). Every pick in that band was free, and the guard keeps its dated row. What it still writes is a row the purge already cleared (`purge_after` null, `clearPurgeDate`, `entitlements.ts:119`), which gets the end's dates again. That needs a raise whose own record failed, more than 30 days after the band's picks went free, and a deletion that overtakes the raise. The base behaves the same way for one channel (`0033_subscription_end.sql`, `coalesce(stored.purge_after, ends_purge_after)`), and 0045 and 0046 covered the same band. Bounding the paid case by `stored.quantity` alone, as review 1 finding 2's design intent says, would leave that band alone. No test pins what a cleared row in the band should get.
- `apps/web/src/upgrade.test.ts:206` holds the block size to a local `const slotsPerBlock = 4`, not the entitlements constant, since `apps/web` does not depend on `@creator-analytics/entitlements`. `apps/web/src/settings.ts:26` and `apps/web/src/subscribe.ts:15` copy the same 4. The site tests import the real one (`site.test.ts:38`).
- The new lower-quantity test (`subscriptions.test.ts:1105`) asserts `purgeAfter`, which equals the cut's own date (`subscriptions.test.ts:141`), so the final assertion alone cannot tell the end's write from the cut's. The `overtaken` answer `unchanged` tells them apart, and the test was red against 0046.
- The blocks answer's test reads every "N days" in the answer and expects exactly `[30]`, so a second "N days" sentence there would turn it red with no rule broken.

## Test quality

Delta tests added: 2 (`subscriptions.test.ts` "an end that carries fewer blocks than the stored row, ahead of the cut it follows, gives every pick that was Pro the purge date" and "an end that carries more blocks than the stored row keeps the purge date of each pick that was already free"). Green against `a2bb4a45`: 0; they are the only reds of 67 there. Rewritten: 7 copy tests in `site.test.ts`, `upgrade.test.ts` and `app.test.ts`, each turned red by a mutant of the fact it states and kept green by a one-word edit. Tautology shapes found: 0. The database tests seed through the real functions with literal fixture dates, and the copy tests compare with `slotsPerBlock` and `purgeDateOf` from the code, never with a helper the copy also uses. Review 1's audit of the branch's other test files stands.

## Before opening the PR

- **CI readiness:** lint, typecheck, build, the test suite, the browser walk and both private-term checks pass at `bedf0890`.
- **Commit hygiene:** this doc is the only addition. No repro was needed, since nothing was confirmed.
- **Likely reviewer asks:** why 0046 and 0047 are separate migrations (each was committed before the next review); the copy, which Nick approves word for word on the PR; review 1's Stripe sandbox items A to C; the LOW findings review 1 left for follow-up.

## Verdict

Ready to open the PR. Nothing gates it. The three findings the last remediation took are fixed for real, each with a test seen red before its fix, and none was closed by editing only a comment or a doc. The confirmed count went from 9 to 1 to 0. Review 1's findings 3 to 6, 8 and 9 stay open by decision, all LOW, for the PR or for follow-up tickets. The end path's statement has now been changed twice in response to reviews, which is below the three rewrites that call for a split ticket.
