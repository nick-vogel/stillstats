# Pre-PR review: purge-slow-flaky-tests (adversarial)

**Branch:** `t3/purge-slow-flaky-tests` vs `origin/main` (merge-base `b35c322f`, Merge pull request #820 from nick-vogel/stillstats-799-site-walk-lines)
**Reviewed at:** HEAD `5bfb0466af21e102d15fb631ed712cd574358356` (Pull Postgres from a second registry when Docker Hub refuses the runner), clean checkout, 94 files, +1,000 / −1,085
**Reviewed against:** [The branch brief](brief.md), [the protected tests](good-tests.md), [PR #829](https://github.com/nick-vogel/stillstats/pull/829), `testing`, `tests-can-go-red`, `row-level-security-tests`, `youtube-test-limits` and `measured-claims`. This branch has no issue.
**Date:** 2026-12-28
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                         | Method                                                                                                                                                                                    | Result                                                                                                                                                                                                                                                     |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and surface          | Verified the Stillstats origin, project instructions, merge base, eight commits and changed paths. Excluded the prior review from the evidence.                                           | Clean start. PR head matched, with 25 checks passing and two skipped.                                                                                                                                                                                      |
| Unmodified tests              | `pnpm test` on Node 24.16.0, below the declared 24.22.1 minimum                                                                                                                           | All 361 files passed, 8,201 tests passed and two failed as expected. The comparisons below used Node 24.22.1.                                                                                                                                              |     |
| Other suites                  | Node 24.22.1, `pnpm test:tooling` and `pnpm test:evals`                                                                                                                                   | 279 and 124 tests passed respectively.                                                                                                                                                                                                                     |
| Control for 1 to 3            | Changed three independent modules in memory. Switched only the test files and the former timer helper between base and HEAD. Disabled the module cache and checked the loaded paths.      | The three files with 206 tests per run produced five assertion failures on base tests and none on HEAD tests. With all three faults active on Node 24.22.1 the full suite also passed all 361 files, with 8,201 passes and the same two expected failures. |
| 1. Independent column choices | Swap Views and Watch time while parsing a preferences request, then run the real API against Postgres.                                                                                    | Broke. One base failure disappeared.                                                                                                                                                                                                                       |
| 2. Bounds on Recent rows      | Drop the creation day between the picker model and its date helper.                                                                                                                       | Broke. Two base failures disappeared.                                                                                                                                                                                                                      |
| 3. Long Studio visits         | Expire shown answers after 30 minutes while the same rows remain. Exercise both sides of the navigation poll.                                                                             | Broke. Two base failures disappeared.                                                                                                                                                                                                                      |
| 4. Quoted comment opener      | Put a comment containing an issue number and a quoted opener before a painted hex colour. Compare the two readers.                                                                        | Broke. The whole-sheet reader missed the colour.                                                                                                                                                                                                           |
| 5. Worker startup             | Feed the real check a read error, no rows, mixed versions, then a matching connection and a changed process ID. Try completion on the deadline and 1 ms late.                             | Held. Smoke passed at 15 s, default at 50 s, and only the on-time boundary passed.                                                                                                                                                                         |
| 6. Shard membership           | Run `shardsOf` on all 361 tracked test paths in forward and reverse order, with the changed table and both matrix sizes.                                                                  | Held. Same assignments in both orders, no omissions, duplicates or stale paths.                                                                                                                                                                            |
| 7. CI commands                | Run the workflow shell with a Docker stand-in. Succeed on each pull in turn, then fail all pulls and the run. Compare build arguments and check names with base.                          | Held. Each successful image reached startup, total failure reached the failing waiter, both push commands matched base and only PR builds gained the output argument. No live registry test.                                                               |
| 8. Grader failure and cleanup | Run the replay tests for failing repository checks, unreadable output, failed reversal and successful cleanup.                                                                            | Held. The eval suite exercised the file-backed patch in scratch trees.                                                                                                                                                                                     |
| 9. Short card sequences       | Extract the actual generator and simplifier. Compare the ordered steps before and after simplification in a queue model with a save per switch, a read per move and saves draining first. | Held for this model. All 114 inputs per saved state matched, leaving 27 window-first and 33 switch-first sequences.                                                                                                                                        |
| 10. Upgrade date              | Make the private helper return one day too late in memory.                                                                                                                                | Held. Six route assertions failed, including the free channel's comparison dates.                                                                                                                                                                          |
| 11. Other apparent duplicates | Trace the Pro pick refusal, popup input buttons, Firefox choice, repeated public reads, null-channel placeholders, report formatting and timer failure cases.                             | Cleared for the specific checks below.                                                                                                                                                                                                                     |
| 12. Reported gains            | Read the sets and counts in the PR, compare totals and verify the reviewed revision.                                                                                                      | Held for the arithmetic and attribution of samples. The underlying runs and transcript classifications were not independently replayed.                                                                                                                    |

**Overall:** Three trims lose observable behaviour that the base tests caught, contrary to criterion 4. These are gaps in the tests. The product faults were injected only in memory. The colour reader also misses a literal on a synthetic stylesheet, affecting the guard named in criterion 2.

## How to reproduce issues 1 to 3

The repro for 1 to 3 uses the real suites. Its three changes affect disjoint code paths. `WHOLE_SUITE=1 pnpm exec vitest run --config docs/reviews/purge-slow-flaky-tests/repro/coverage.config.mjs --root .` also checks for coverage in other files. From the repository root, run both commands. Each finding names the assertion that must turn red in the second run after repair. The intended signal is an assertion failure on the planted mistake. A setup failure proves nothing. The ordinary unmodified suite must stay green.

```bash
BASE_TESTS=1 pnpm exec vitest run --config docs/reviews/purge-slow-flaky-tests/repro/coverage.config.mjs --root .
pnpm exec vitest run --config docs/reviews/purge-slow-flaky-tests/repro/coverage.config.mjs --root .
```

For attribution, the three cuts first appear in `bcf487a2` (Purge the tests that earn nothing, and fix the ones that could not fail). Each entry below gives the base source and the string checked with `git log -S` over the reviewed range.

## Confirmed Issues

### 1. The preferences test accepts two switches wired backwards — MEDIUM

- **Location:** `apps/api/src/preferences.test.ts:326-334,353-366`
- **Attribution:** Introduced. `git show b35c322f:apps/api/src/preferences.test.ts` lines 352-359 saved one value per request. The new grouping appears with `-S'puts.find'`.
- **Real-world trigger:** A creator turns on Views alone. A mapping error could restore Watch time instead. The suite now exercises only matching choices for those columns.

**Evidence**

```ts
const put = puts.find((each) => !Object.keys(value).some((key) => key in each))
if (put) Object.assign(put, value)
else puts.push({ ...value })
```

**Failure mode**

The first batch enables both switches and the second disables both. Swapping their names at the input leaves both answers identical. The base test saw the missing Views value on the first separate write.

**Recommended fix**

Keep the batches. In the existing partial-update test, save Views on and Watch time off alongside the initial chart mode and page size. Check that first answer, keep the existing page-size-only update and check both column choices again on the update and GET. This adds no requests.

**Remediation brief**

- **Design intent:** Each choice persists independently. A partial update keeps every omitted choice. Reading the saved row must identify which switch changed.
- **Full surface:** Extend `apps/api/src/preferences.test.ts:98-110` beside the grouped coverage at lines 320-368. The path is `apps/api/src/routes/preferences.ts:17-25`, `apps/api/src/preferences.ts:82,101-138` and `apps/web/src/preferences.ts:135-146`. Only the test needs to change.
- **Must preserve:** Keep the existing chart mode and page size checks, both defaults, all accepted values, refusal cases and the database harness. Check the first answer before the second write can hide a failure.
- **Do not touch:** The production mapping or the separate upgrade date check in dismissal 10.
- **Proof:** Run the two commands above. The base failure is “every value the shared types allow is saved and read back”. The new unequal-pair assertion must catch the same swap.

### 2. The picker tests accept dates from before the channel existed — MEDIUM

- **Location:** `apps/web/src/date-range-picker.test.ts:575-583`
- **Attribution:** Introduced. The base file at lines 578-602 opened the picker for both bounds. `-S'recentDatesOf('` finds the switch to direct helper calls.
- **Real-world trigger:** A creator opens Recent on a young channel, or before the first processed day. The picker can pass incomplete bounds even while its date formatter is correct.

**Evidence**

```ts
expect(recentDatesOf('last12months', bounds, 'en-GB')?.visible).toBe('From 3 May 2026')
expect(recentDatesOf('last28', bounds, 'en-GB')).toBeNull()
```

**Failure mode**

With the mutation, the base tests saw “From 13 Dec 2025” in place of “From 3 May 2026” and a preview before the first processed day. Both direct calls bypass the changed handoff.

**Recommended fix**

Exercise `pickerModelOf` with the two existing bounds and the English UK locale. Locate Last 12 months by value and assert its visible date. For the pending channel assert that the expected rolling rows exist and all have null dates. An empty list must fail.

**Remediation brief**

- **Design intent:** The selected route determines the offered rows. Each row must use the channel's actual bounds for visible and spoken dates.
- **Full surface:** Change the two tests at `apps/web/src/date-range-picker.test.ts:575-583`. The handoff is `apps/web/src/date-range-picker.ts:106-128` into lines 73-98, rendered by `apps/web/src/DateRangePicker.tsx:92-124,337`.
- **Must preserve:** Keep the standard rendered row order, accessible names and selection checks at `date-range-picker.test.ts:81-145`, and the cross-year cases at lines 585-595. Use the actual model output for both edge cases.
- **Do not touch:** Calendar arithmetic or the card sequence reduction in dismissal 9.
- **Proof:** Run the two commands above. Both “a young channel clips Recent previews to its creation day” and “a channel awaiting its first processed day shows no date previews” must reject the missing bound.

### 3. A repeat read halfway through a Studio visit goes unnoticed — MEDIUM

- **Location:** `apps/extension/src/surfaces/content-list.test.ts:759-805`
- **Attribution:** Introduced. The base file at lines 802-809 advanced 60 minutes and checked two reads. `-S'minute < 60'` finds the reduction to five.
- **Real-world trigger:** A creator returns to the same Videos tab and leaves it open while Studio redraws. Giving a displayed answer a time limit would cause an unnecessary read and replace the figures without a navigation.

**Evidence**

```ts
for (let minute = 0; minute < 5; minute += 1) {
  studioChanges()
  await vi.advanceTimersByTimeAsync(60_000)
}
```

**Failure mode**

Both poll timings previously reported three reads against the expected two when shown figures expired after 30 minutes. The shorter visit ends before that third request.

**Recommended fix**

Keep the short poll sequence. Once the second answer is visible, move the fake wall clock forward an hour using the clock control already at line 753. Trigger another Studio change and advance through a pass before checking the count and figures. This exercises age without paying for thousands of polls.

**Remediation brief**

- **Design intent:** A shown answer stands while its navigation and rows stand. A prompt or failed read has a short retry window. A return to the page still needs a fresh read.
- **Full surface:** Extend the shared test body and title at `apps/extension/src/surfaces/content-list.test.ts:764-805`. The clock is installed and restored at lines 305-312. The predicate at `apps/extension/src/surfaces/page-watcher.ts:158-160` feeds `content-list.ts:325,334` and `video-row.ts:166` in the same folder.
- **Must preserve:** Both 600 ms and 1,400 ms visits, the ten-minute absence, the two reads, the second answer on every row, fixture limits and timer cleanup. A missing second answer must fail before the clock jump.
- **Do not touch:** The real caching policy, prompt retry time or the separate public-page read coverage in dismissal 11.
- **Proof:** Run the two commands above. Both “a list visit” cases must reject a third read.

### 4. A quoted comment opener hides the next colour — LOW

- **Location:** `packages/visual-system/test/colour.ts:143-152`
- **Attribution:** Introduced. The base reader at line 142 reads the full text and returned the later hex literal. `git log -S'withoutComments(css)' b35c322f..HEAD -- packages/visual-system/test/colour.ts` points to `c7fab85c` (Stop the quota tests at the first refusal, and balance the shards on the new times).
- **Real-world trigger:** A stylesheet prints a literal comment opener in generated text. No current sheet was found using it. LOW for a synthetic input. Reassess if an own-sheet check encounters this pattern in a shipped file.

**Evidence**

```js
const [before = '', ...opened] = css.split('/*')
```

**Failure mode**

On the repro input, the declaration reader returns `#123456` but the whole-sheet check returns an empty list, the result that passes the web and site guards. The PR already mentions this limitation.

**Recommended fix**

Skip only actual comments with a single forward scan that respects both quote styles and escapes. Retain quoted text for the SVG pass. Check the issue-number case and a later colour together, including an unreadable function that must still throw.

**Remediation brief**

- **Design intent:** Ignore comments such as issue references while checking every painted literal. Quoted SVG attributes can hold actual colours.
- **Full surface:** Change `packages/visual-system/test/colour.ts:138-152` and extend `colour.test.ts:67-88` beside it. Callers are `apps/web/test/web.test.ts:362-363` and `apps/site/test/site.test.ts:1035,1049-1050`.
- **Must preserve:** Keep named and system colour rejection, SVG values, hex and OKLCH conversion, comment removal, and rejection of unsupported functions. An unterminated real comment consumes only the remaining comment text.
- **Do not touch:** The separate declaration parser, token palette or either caller's expected empty list. Keep the other tests in dismissal 11 intact.
- **Proof:** `node docs/reviews/purge-slow-flaky-tests/repro/colour.mjs` fails with an empty list now and must pass after repair.

## Reviewed and Dismissed

- held: 5. A mixed set, an empty set and a failed read never counted as ready. A replacement connection restarted the default wait. Only the smoke invocation supplies zero.
- held: 6. Both actual shard sizes covered all files once even when discovery order reversed.
- held: 7. Registry failures progressed through all four attempts, failure reached the waiter, and the PR output switch left push arguments and job names intact.
- held: 8. The grader rejected failed checks, bad output and a failed undo. The successful path restored the entry and removed the added file.
- held: 9. The short-sequence model retained failure order and final drains. Its scope excludes app-specific reads caused by a switch.
- held: 10. “The owner's free channel answers each comparison's count and date” caught October 4 in place of October 3 through the route.
- cleared: 11. `packages/database/test/pro-picks.test.ts:136` covers the absent subscription, `apps/extension/src/dom.test.ts:33-44` both auxiliary buttons, `usage-events.test.ts:43` the declined event, `surfaces/public-pages.test.ts:102-112` the repeat read, `apps/web/src/video-list.test.ts:1048,1126` both null cases and `sponsor-report.test.ts:226-235` both history figures. `apps/api/src/request-timing.test.ts:655-687` still ticks the interval with the first flush held.
- held: 12. PR #829 distinguishes the 24 before runs from nine green repeats of one revision, reports the tenth failure separately and separates the older ten-run local sample from five base runs. The reported CI medians are 128 s and 102 s for those sets. These samples do not isolate the effect of the purge alone.

## Verdict

Three MEDIUM merge blockers (1 to 3), one LOW follow-up (4), zero HIGH and zero CRITICAL. Restore the three lost checks before merging.

## Remediation — 2026-12-28

| Finding    | Commit     | Proof                                                                                                         | Comments added                        | Verify verdict                          |
| ---------- | ---------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------- | --------------------------------------- |
| 1 (MEDIUM) | `a7c3f7a0` | red→green: the two commands under "How to reproduce issues 1 to 3"                                            | 0                                     | proved by execution                     |
| 2 (MEDIUM) | `2af7e461` | red→green: the same commands, and red with the creation day dropped at `apps/web/src/DateRangePicker.tsx:337` | 0                                     | proved by execution                     |
| 3 (MEDIUM) | `85a7a421` | red→green: the same commands, on both poll timings                                                            | 1, on why the clock moves in one step | proved by execution                     |
| 4 (LOW)    | not worked | none                                                                                                          | 0                                     | left open, as the gate leaves every LOW |

Finding 2 goes further than its brief. The brief asks for the model alone, and a bound lost between the component and the model still passed there. So the young channel test opens the rendered picker again, as on the base.

The three trims share a cause: the proof of each cut broke the behaviour in the way its author thought of, not in the way the old test could see. `441311b4` puts back seven more checks, found by running 55 other trims of the same shapes against planted bugs. 22 further candidates were judged by reading alone.

## Approach decisions

- A trim is proved by running the old test and the new tests against the same planted bug, as `repro/coverage.config.mjs` does. A new test that is red on its own proves less.
- Where a loss is found, the old test comes back in its cheapest form that still sees the bug.
