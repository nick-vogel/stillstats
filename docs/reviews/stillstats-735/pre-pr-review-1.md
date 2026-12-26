# Pre-PR review: stillstats#735 Remove the day count from the Year report

**Branch:** `stillstats-735-year-day-count` vs `origin/main` (merge-base `5b3b30ba830fb9887f44b20c048618c4d4ac98be`, Merge pull request #733 from nick-vogel/stillstats-682-remove-year-report-flag)
**Reviewed at:** HEAD `f2f451bc6871ad1e4969046cb2b88d47d29bc5be` (stillstats#735 Remove the day count from the Year report), clean tree, 0 uncommitted and 0 untracked files. 16 files, +173 / -363, one commit.
**Reviewed against:** nick-vogel/stillstats#735 and its acceptance criteria, `AGENTS.md`, `.claude/rules/`, the global rules and the reviewer rubric, and the Approach decisions of `docs/reviews/stillstats-677/` and `docs/reviews/stillstats-688/`. No plan or spec doc was read.
**Date:** 2026-12-26
**Reviewer:** 2 code-review agents + verify pass (Claude Opus 5.6, `--fresh`)

## What was verified and how

| Check                                    | Method                                                                                                                          | Result                                                                                                                                                          |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint, types                              | `pnpm lint`, `pnpm typecheck`                                                                                                   | green, exit 0 (lint prints warnings only)                                                                                                                       |
| Full suite                               | `npx vitest run` in the worktree                                                                                                | green: 330 files, 8,602 passed, 2 expected fail                                                                                                                 |
| Browser walk                             | the whole `browser-walk.ts` in a scratch checkout of HEAD, on Node 26.3.0 where the repo asks for 24                            | "The browser walk passed.", exit 0                                                                                                                              |
| One sheet of A4 or Letter                | the walk's own step: five years, seven card counts from 1 to 12, three layouts                                                  | passed, with the 11px print rule gone                                                                                                                           |
| Loading place against cards              | scratch step in headless Chrome, all 12 metrics, the read held, then released                                                   | after a pick of 2025 or 2024 at 1280 and 390px, place and cards agree within 0.02px, in all 8 cases, with a part year on view                                   |
| Loading place on the first load          | same step at 1280, 728 and 390px                                                                                                | 251px, the height of five years, until the channel's days are known. A channel of three years lands at 203px. The base has the same default of five (Dismissed) |
| Share image against the base             | one agent drew base and HEAD side by side: 11,072 layouts, days blanked on both sides                                           | no mark moved by more than 1.2e-13; count, order, text, style and ink equal                                                                                     |
| "400 drawn in Chrome are the same bytes" | not run                                                                                                                         | the commit's claim stands unchecked here                                                                                                                        |
| Count gone everywhere                    | `git grep` for `year-days`, `partial-years`, `daysUnder`, `daysPlaceOf`, `besideStyleOf`, "of 36x days", outside `docs/reviews` | no hits                                                                                                                                                         |
| `heldDaysLabelOf` stays                  | `git grep`                                                                                                                      | still used by `channel-summary.ts`, `chart-grouping.ts`, `history.ts` and `processing.ts`                                                                       |
| `span` gone from the API answer          | search for readers                                                                                                              | none left. An old web bundle compares `held < undefined`, which is false, so it shows no count and does not fail                                                |
| First-load budget                        | the production web build, which fails over the budget                                                                           | built; the budget is not in the diff                                                                                                                            |
| Base oracle                              | HEAD's 5 changed web and api-types test files, run at the merge-base without Postgres                                           | 1 of 333 red. See Test quality                                                                                                                                  |
| API test at the merge-base               | not run                                                                                                                         | needs Postgres; the first try timed out starting its container. It is green at HEAD in the full suite                                                           |
| Private terms                            | `pnpm check:private --range origin/main..HEAD`                                                                                  | no term found                                                                                                                                                   |
| Merge with the newer `main`              | `git merge-tree` with `origin/main` at `2b53b7c5` (Merge pull request #734 from nick-vogel/stillstats-729-screenshot-whats-new) | no conflict. The suites were not run on the merge                                                                                                               |

**Overall:** The count is gone from the page, the print, the share image and what a screen reader hears, and the pictures without a part year are unchanged. No product defect was found, and nothing is MEDIUM or above. Three LOW findings remain: a weakened test, a few leftovers that the issue's sixth criterion asks to remove, and two comments.

## Approach decisions

- **A test whose subject was the count loses that subject or goes,** and a creation day stays in a fixture only where it changes the picture. Source: the issue's criterion "No code, style or test that only served the count is left", and the global rule `tests-state-a-rule`.
- The search for a text's size (`largestOf`) and the all-or-none rule for the numbers in bars stay as `docs/reviews/stillstats-688/` decided. This branch keeps both.

## Confirmed Issues

### 1. "the first year has one bar" passes when that year has no bar (LOW)

- **Location:** `apps/web/src/year-report.test.ts:321`, and the same shape at `:312`
- **Attribution:** Introduced for the assertions: `f2f451bc` turned `[year, days]` into `year` alone, which repeats the years the test passed in. The missing look at the bar is older, from `62f72be6` (stillstats#677 Add the Year report page, with revenue, engaged views and watch hours).
- **Real-world trigger:** a later change to `barsOf` that drops the bar of a channel's only year. No user meets anything today. LOW, not the usual MEDIUM for a weak test, because each test's main rule, "Too new", is still asserted and can go red.

**Evidence**

```ts
test('the first year has one bar, and is too new too', () => {
  ...
  expect(card.rows.map(({ year }) => year)).toEqual([2025])
```

**Failure mode:** with `barsOf` made to return no bar for a lone year (`if (!figure || figures.length === 1) return null`), the six Year report and share image test files stay green, 343 of 343. With the fix below, this test goes red.

**Recommended fix:** `docs/reviews/stillstats-735/repro/first-year-bar.patch`:

```diff
-    expect(card.rows.map(({ year }) => year)).toEqual([2026, 2025])
     expect(card.card.change?.text).toBe('Too new')
...
-    expect(card.rows.map(({ year }) => year)).toEqual([2025])
+    expect(card.rows).toMatchObject([{ year: 2025, bar: { start: 0, width: 100 } }])
```

**Remediation brief**

- **Design intent:** a card has one row per year on view, newest first, and each bar's length is its year's share of the largest. A channel's only year is therefore a full bar. The year after a part year, and the first year itself, say "Too new" in place of a change.
- **Full surface:** `apps/web/src/year-report.test.ts:312` and `:321`. No product code changes.
- **Must preserve:** both "Too new" assertions. The order and years of the rows, which line 312 also touched, are held by `hold a bar for each year, from zero, on the scale of the largest` in the same file.
- **Do not touch:** `barsOf` in `apps/web/src/year-report.ts`, which is right.
- **Proof:** `git apply docs/reviews/stillstats-735/repro/first-year-bar.patch && npx vitest run apps/web/src/year-report.test.ts` passes (86 tests). Then change `if (!figure) return null` in `barsOf` to `if (!figure || figures.length === 1) return null`: "the first year has one bar, and is too new too" goes red. Undo that change after. Both were run in this review.

### 2. Test data and one style that only served the count are still there (LOW)

- **Location:** `apps/web/src/year-image-layout.test.ts:209-212`, `:255`, `:263`, `:272`, `:282`, `:304`, `:312`, `:340-342`; `apps/web/src/app.css:5603`
- **Attribution:** Introduced for the six dates and the style, which lost their purpose in `f2f451bc`. Pre-existing, untouched for the unused `from` option of `chatOfThree` at `:340`: no call passes it at the merge-base either.
- **Real-world trigger:** none for a creator. The issue's sixth criterion asks for it, and two report names now describe something the picture does not show.

**Evidence**

```ts
'a first year of four with part of its days': {
  years: [totals(12), totals(15), totals(6), totals(8)],
  from: '2023-05-12',
},
```

**Failure mode:** each of the six reports was drawn with its own creation day and with the default, over 24 sets of metrics, 2 sizes and 2 last days. In all six, 0 of 96 pictures differ. In the three that still matter (`a year before with part of its days`, `a first year with part of its days`, `net subscribers below zero after a part year at zero`), 96 of 96 differ. For the style, `vertical-align: top` kept the year and the total level with the bar while the count made the middle cell taller. In Chrome, with every cell set to `middle` and then `bottom`, no text moved and no card changed height, at 1280 and 390px.

**Recommended fix:** `docs/reviews/stillstats-735/repro/count-leftovers.patch`. It deletes the report "a first year of four with part of its days", removes the other five dates, cuts "with part of its days" from the net subscribers report's name, removes the unused option of `chatOfThree`, and deletes `vertical-align: top` from `.year-table :is(th, td)`.

**Remediation brief**

- **Design intent:** `reports` lists the awkward years a picture must hold, each drawn over every set of metrics and both sizes to prove no text overlaps or is cut. `from` is the channel's creation day. It changes a picture only when it takes away the selected year's change, or there is one year alone.
- **Full surface:** the lines above, all in two files. No test looks up either changed report by name.
- **Must preserve:** `from` on `two years only`, `a year before with part of its days`, `a first year with part of its days` (looked up by name at `:687`) and `net subscribers below zero after a part year at zero`. Every report's `years`. The other declarations of `.year-table :is(th, td)`.
- **Do not touch:** the second `vertical-align: top` in `app.css` (line 5771), which is another table's, and `setFullYearReport` in `apps/site/test/screenshot/stub-api.ts` (see Dismissed).
- **Proof:** `git apply docs/reviews/stillstats-735/repro/count-leftovers.patch && npx vitest run apps/web/src/year-image-layout.test.ts` passes (121 tests), as run in this review with Biome and the web type check clean. For the style, run `pnpm test:browser` after.

### 3. Comment hygiene (LOW, aggregated)

- `apps/web/src/year-image-rows.ts:36`: `The smallest the words of a year with no figure go.` → `The smallest a text goes where the bars hold no numbers: the word or the zero of a year with no bar, and a number beside a circle.` `earlierRowsOf` uses it for all three. Rewritten by this branch.
- `packages/api-types/src/year-report.ts:19`: `One year of a report: its days, and how many of them the channel had started by.` → `One year of a report: its days, and how many of them the channel had.` Older than this branch, directly above a line it changed.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **The print stub still starts its channel partway through 2022** (`stub-api.ts:568`): its comment is true, and it keeps the print step on a report with a part year, the case the issue is about.
- **The first load holds places for five years, taller than a younger channel's cards:** the placeholder does not know the channel's days yet. The base does the same, and `app.css` says so.
- **The print walk no longer runs a channel that started in 2019:** that day only made a sheet with no count. Every sheet is now one.
- **Deleting "keep their place when the first year has its days":** its subject was the count's place. Its overlap check moved into "fit with watch hours beside revenue at five years", which runs it in both sizes.
- **The two sweeps assert only that there is no clash:** they go red when a number is let past its line's end, and other tests in the file hold that the numbers are drawn.
- **`held` stays on a year's days:** `viewCountChangesOn` reads it to leave out a year with none of its days yet.
- **The earlier `continue` in `besideRowsAt`:** the lines it now skips only fed the removed search for the count's place.
- **A first year's Story leaves about 41 units above its footer:** the base left about 42.

## Minor / nits

- `year-image-layout.test.ts:537`: the case for average view percentage alone sweeps a "bar of any length", and that metric draws circles.

## Test quality

Tests added: 0. Changed: assertions in 5 web and api-types files and the API's report test, and one test deleted. At the merge-base, 1 of the 333 tests in those 5 files is red: "a screen reader hears each year with its total, and which is selected", which hears the count there. The rest pass at both, as expected of tests that only lost the count. No removal test was added. Weakened: finding 1.

## Before opening the PR

- **CI readiness:** lint, types, the full suite and the browser walk are green. Only the public repository workflow has run on the branch so far, and it passed.
- **Commit hygiene:** one commit, subject and author in order. This doc and `repro/` are untracked.
- **Likely reviewer asks:** a look at a share image with a part year in Chrome, since the walk does not check how its text fits.

## Verdict

**Ready to open a PR as-is.** No finding blocks it. Findings 1 to 3 are small enough to fix before the PR, and finding 2 closes the issue's sixth criterion in full.
