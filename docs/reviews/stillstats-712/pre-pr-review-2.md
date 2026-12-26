# Pre-PR review: stillstats#712 Show no percentage on Year report revenue after a year below zero (adversarial)

**Branch:** `stillstats-712-revenue-below-zero` vs `main` (merge-base `6dee798d`, "Merge pull request #710 from nick-vogel/stillstats-605-tick-years")
**Reviewed at:** HEAD `7a1090b5` ("stillstats#712 Add the first pre-PR review") + 0 files with uncommitted changes, 7 files total, +287 / −12: `apps/web/src/year-report.ts`, `apps/web/src/year-report.test.ts`, `apps/web/src/year-image.test.ts`, `apps/web/src/year-image-layout.test.ts`, and three files under `docs/reviews/stillstats-712/`
**Reviewed against:** stillstats#712 (it names no parent spec), `.claude/rules/`, `CONTEXT.md`
**Date:** 2026-12-26
**Reviewer:** Claude Opus 5.6 (effort level not shown to the session), adversarial pass

## What was verified and how

"Base" is the merge-base's code, unpacked in a temporary folder. The picture attacks use the layout test's ruler, which only approximates letter widths, so their counts are estimates of what a browser draws.

| Check                                                            | Method                                                                                                                                                       | Result                                                        |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| Setup: suites on the branch head                                 | The `year-*`, `card-change` and `channel-summary*` tests and the first-load budget test, without the Postgres setup                                          | 760 passed                                                    |
| 1. The rule against its letter                                   | Script: 11 amounts for this year and the year before, 5 currencies, 6 locales, the RPM switch off and on; each change set against text built from the ticket | Held in all 4,500 revenue cards where the rule applies        |
| 2. Edge amounts                                                  | The same run: under a cent, equal years, zero, very large                                                                                                    | Held                                                          |
| 3. Revenue outside the rule                                      | The same run, base vs HEAD                                                                                                                                   | Held: identical                                               |
| 4. The other 11 metrics, RPM included                            | The same run, base vs HEAD                                                                                                                                   | Held: identical in all 101,640 cards                          |
| 5. A year before that was refused, missing or too new            | The same run, and a separate too-new year                                                                                                                    | Held                                                          |
| 6. A year of zero revenue after one below zero                   | Script                                                                                                                                                       | Held: the no-revenue message, no change                       |
| 7. The picture's change and description against the page's       | The same run, `yearImageOf`                                                                                                                                  | Held in all 4,500                                             |
| 8. The earlier years' numbers in the picture                     | Script: 1,280 pictures, base vs HEAD, 8 currencies, 5 runs of years, 8 picks, 2 sizes, 2 view scales                                                         | **Broke:** 43 pictures lose numbers they had at base. Issue 1 |
| 9. The picture's change line, whole or broken before its percent | Script: 6,180 pictures at HEAD                                                                                                                               | Held: none lost                                               |
| 10. The merge-base's layout test on HEAD's code                  | `year-image-layout.test.ts` from `6dee798d`, run on a copy of HEAD                                                                                           | **Broke:** 1 of 122 red. Part of issue 1                      |
| 11. First-load budget                                            | `apps/web/test/initial-javascript.test.ts`                                                                                                                   | Held                                                          |
| 12. The channel screen                                           | `card-change` and `channel-summary*` tests; neither module is in the diff                                                                                    | Held                                                          |

**Overall:** The change line is right in every case the ticket names, on the page and in the picture, and no other metric moved. One break is proved: some share images in long currencies lose the earlier years' numbers. It is the same defect as issue 1 of `pre-pr-review-1.md`, found again here by comparing base and HEAD. The branch head has no fix for it, so the review had not converged when this pass ran.

## Confirmed Issues

### 1. Some share images in long currencies lose the earlier years' numbers on the revenue line — MEDIUM

- **Location:** `apps/web/src/year-image-rows.ts:101-104` (`rowsWidthOf`); the accepting test at `apps/web/src/year-image-layout.test.ts:962-975`
- **Attribution:** pre-existing, exposed. The width rule came in with `5d62f8a3` ("stillstats#688 Draw a number line in the image for a metric with a year below zero"), and this branch does not touch that file. The shorter change asks for less width, so the revenue column is narrower and more pictures meet the bug. The loosened test is introduced here.
- **Real-world trigger:** a creator paid in rupiah, dong or Uzbek som, with one year of revenue below zero, shares a picture of three metrics. All 43 new losses in attack 8 are in those currencies: 10 of 160 pictures in IDR, 4 of 160 in VND, 29 of 160 in UZS. The other five currencies (USD, EUR, JPY, INR, KRW) had none. HEAD also cures 40 pictures that lost numbers at base, none of them in IDR or UZS. MEDIUM is the most a missing figure can be: the picture omits numbers and shows no wrong one.

**Evidence**

```ts
const past =
  chart.kind === 'circles' ? pastCircleOf(Number.POSITIVE_INFINITY) : lineLeast.width + between
const beside = known.length > 0 ? past + widest(known, size) : 0
```

`lineRowsOf` in the same file then demands more than that:

```ts
const room = width - Math.max(lineLeast.width, width * lineLeast.share) - column
```

**Failure mode**: a column gets the width it asked for, 52 units and its numbers. Over 130 units wide, its line must keep 40% of the column, which is more than 52. The numbers then count as too long, and every one of them on that line is left out. A Story of engaged views, watch hours and revenue with IDR 20,467,840 after -IDR 1,928,000 draws the dot for 2025 and no "-IDR 1,928,000". At base the same picture has the number. `CONTEXT.md`, **Year image**, promises that each earlier year carries its own number, and makes an exception for bars only.

**Recommended fix**: ask for the width `lineRowsOf` requires.

```diff
-  const past =
-    chart.kind === 'circles' ? pastCircleOf(Number.POSITIVE_INFINITY) : lineLeast.width + between
-  const beside = known.length > 0 ? past + widest(known, size) : 0
+  const numbers = widest(known, size)
+  const besideLine = Math.max(
+    lineLeast.width + between + numbers,
+    (between + numbers) / (1 - lineLeast.share),
+  )
+  const past =
+    chart.kind === 'circles' ? pastCircleOf(Number.POSITIVE_INFINITY) + numbers : besideLine
+  const beside = known.length > 0 ? past : 0
```

Then put `numbersWithout` and `ways` in `apps/web/src/year-image-layout.test.ts` back as they are at `6dee798d`, and move the cases of `repro/adversarial-line-numbers.test.ts` into that file.

**Remediation brief**

- **Design intent:** `columnsOf` asks each metric how much width its earlier rows need (`rowsWidthOf`), shares the room out, and `lineRowsOf` then places the numbers. The ask and the later check must be one rule, so a column that got what it asked for always holds its numbers. A line keeps at least 52 units and 40% of its column. All the numbers past a block's lines are drawn, or none are.
- **Full surface:** `apps/web/src/year-image-rows.ts:101-104` (the ask) and `:244` (the check, which stays). The one caller is `apps/web/src/year-image-block.ts:228`, used for both the wished size and the least size. `apps/web/src/year-image-layout.test.ts:962-975` goes back to the merge-base's form. No other module reads `lineLeast`.
- **Must preserve:** circles ask for the same width as now. A metric with no known earlier figure still asks for its word alone (`Unavailable`, `–`). The least line, 52 units and 40%, stays. Changes stay whole, or break before their percent. `year-image-layout.test.ts`, `year-image-draw.test.ts` and `year-image.test.ts` pin these. The diff drops no behaviour.
- **What the fix does not reach:** where three columns together ask for more than the picture has, the numbers still go. In 6,180 pictures (6 currencies, 5 runs of years, 103 picks, 2 sizes), those with a missing number on a line fell from 542 to 100. No picture lost a number on a line or a bar that HEAD draws, and no change was lost. Other sizes and positions in the picture can shift: 1,171 of the 6,180 differ in some mark.
- **Do not touch:** `lineAroundZeroOf` and `moneyChangeOf` in `apps/web/src/year-report.ts`. Attacks 1 to 7 held.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-712/repro/vitest.config.ts --root .` runs `repro/adversarial-line-numbers.test.ts` (2 red at HEAD; both green on the base and with the fix) and the first review's `repro/line-numbers.test.ts` (2 red at HEAD; both green with the fix). With the fix, the merge-base's `year-image-layout.test.ts` passes unchanged. That run was on a copy with a bare config, where `year-image-panel.test.ts` could not load, so run it in the repository after the fix.

## Reviewed and Dismissed

- held: the four cases of the ticket, written and spoken, in 4,500 cards (attack 1).
- held: amounts under a cent, equal years, zero and very large (attack 2). Two equal years below zero now read "$0.00 (–)" where they read "$0.00 (0.0%)", which is the ticket's rule and RPM's own form. The spoken "No change from" is the same.
- held: two years at or above zero, and a year before of zero, are identical to the base (attack 3).
- held: RPM, net subscribers and the other nine metrics are identical to the base, with the RPM switch off and on (attack 4).
- held: a refused, missing or too-new year before reads as at the base (attack 5).
- held: a year of zero revenue after one below zero shows the no-revenue message (attack 6).
- held: the picture's change and spoken description match the page's (attack 7).
- held: the picture draws every change, on one line or broken before its percent (attack 9).
- held: the first load stays within its budget, which the diff does not change (attack 11).
- held: the channel screen's own tests pass, and its modules are not in the diff (attack 12).
- cleared: the page's card cuts a long change with an ellipsis: `apps/web/src/app.css:917`. "(–)" is never longer than the percent it replaces, so the branch can only shorten the line.
- cleared: the PDF differs from the page: `apps/web/src/YearReport.tsx:265`, it prints the same cards.
- cleared: two currencies in one change: `apps/web/src/card-change.ts:385-390`, the API reads the earlier revenue in the selected year's currency.
- cleared: concurrency and failures midway: `apps/web/src/year-report.ts:479-499`, the changed code is pure functions of one answer, with no write, request or wait.
- not run: a real picture in a browser. This pass ran modules only, so the counts in issue 1 rest on the approximate ruler.

## Verdict

One proven break: 1 MEDIUM, which blocks the merge. No CRITICAL, HIGH or LOW. Fix issue 1 and restore the original layout test, then run a re-check on this doc.

## Remediation (2026-12-26)

| Finding    | Commit                                                                                                                                        | Proof                                                                                                                                                                                                                                                                | Comments added                                                       | Verify verdict      |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------- |
| 1 (MEDIUM) | `f1786deb` stillstats#712 pre-PR review 1 finding 1 and review 2 finding 1: A number line's column asked for less width than its numbers need | red→green: `pnpm exec vitest run --config docs/reviews/stillstats-712/repro/vitest.config.ts --root .` (4 of 4 red, then green), and `pnpm exec vitest run apps/web/src/year-image-layout.test.ts` (the restored rule and the two new cases red, then all 124 green) | 0 new. The restored test brings back its one comment from `6dee798d` | proved by execution |

Issue 1 of `pre-pr-review-1.md` is the same defect, closed by the same commit. The two cases of `repro/adversarial-line-numbers.test.ts` are now in `apps/web/src/year-image-layout.test.ts`, with that file's measured ruler. The repro stays for the re-check.

**Checks on the fix:** the full suite in two shards (8,593 passed, 2 expected fails), `pnpm test:tooling` (283), `pnpm test:evals` (133), `pnpm typecheck`, `pnpm lint` and `pnpm check:private` pass. `pnpm test:browser` was not run, and nobody looked at a real picture.

**Before and after:** 44,928 invented pictures (6 currencies, 6 runs of years, 2 scales, net subscribers above and below zero, 156 picks of up to three metrics, both sizes), laid out at `b1e3386e` and with the fix, by an approximate ruler near the one in `repro/`. Pictures with a number missing from a number line fell from 1,344 to 416. No picture lost a number or a change it had. The 9,384 with no number line, and all in US dollars and euros, are identical. In all, 3,916 differ in some mark. The 416 left were not looked at one by one; a likely reason, not measured, is that their columns together ask for more than the picture has, as the second review describes.

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

- **A column asks for the width its texts need** in `rowsWidthOf`, and a number line's ask satisfies both of its least sizes, 52 units and 40% of the column. Carried from `pre-pr-review-1.md`, whose diff was applied; the one here works out the same width.
