# Pre-PR review: stillstats#735 Remove the day count from the Year report (adversarial)

**Branch:** `stillstats-735-year-day-count` vs `main` (merge-base `5b3b30ba830fb9887f44b20c048618c4d4ac98be`, Merge pull request #733 from nick-vogel/stillstats-682-remove-year-report-flag)
**Reviewed at:** HEAD `3743e7684493f90df5ec63f3c83cd20bc752529a` (stillstats#735 pre-PR review 1), clean tree, 0 uncommitted and 0 untracked files. 19 files, +418 / -363, of which 16 are code, tests and `CONTEXT.md` and 3 are the first review's records.
**Reviewed against:** nick-vogel/stillstats#735 and its acceptance criteria, `AGENTS.md`, `.claude/rules/`. The first review's findings were not read.
**Date:** 2026-12-26
**Reviewer:** Claude Opus 5.6 (effort level not visible to the session), adversarial pass

Files attacked: `CONTEXT.md`, `apps/api/src/year-report.test.ts`, `apps/site/test/screenshot/browser-walk.ts`, `apps/site/test/screenshot/stub-api.ts`, `apps/web/src/YearReport.tsx`, `apps/web/src/app.css`, `apps/web/src/year-image-block.ts`, `apps/web/src/year-image-layout.test.ts`, `apps/web/src/year-image-rows.ts`, `apps/web/src/year-image.test.ts`, `apps/web/src/year-image.ts`, `apps/web/src/year-report-page.test.ts`, `apps/web/src/year-report.test.ts`, `apps/web/src/year-report.ts`, `packages/api-types/src/year-report.test.ts`, `packages/api-types/src/year-report.ts`.

## What was verified and how

The base and the head were each exported to a temporary folder. The browser rows built both there and drove them in headless Chrome against the repo's own stub API, with its sample channel of five years.

| Check                                                             | Method                                                                                                                                                                                                                             | Result                                                                                                                                    |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 1. A share image with no part year changed                        | Base and head layouts compared mark by mark: the layout test's 22 named reports with 24 metric picks, 3 last days, 3 creation days and 3 locales, plus 6,000 seeded random reports, in both sizes. 27,546 layouts had no part year | Held. Same marks in the same order, positions within 1.2e-13 of a unit                                                                    |
| 2. A share image with a part year overlaps, is cut or keeps a gap | The same runs, 12,966 layouts with a part year, each compared to the base's layout with the count taken out, then checked for overlaps and cut text                                                                                | Held. No gap and no cut text. The only clashes are identical on the base (see the dismissed list)                                         |
| 3. "Too new" lost or gained at a boundary                         | 9 pairs of creation day and selected year: 1 January, 2 January, 31 December, 29 February, none, and the channel's first year                                                                                                      | Held on the page and in the image                                                                                                         |
| 4. A count left on a card or for a screen reader                  | Chrome's accessibility tree and the page's HTML, 12 metrics, each of the 5 years selected, channel started 2022-05-12                                                                                                              | Held. 0 counts                                                                                                                            |
| 5. The placeholder and the cards differ in height                 | Each card's height while the read was held, then landed, at 1280, 728 and 390px, 4 years, with a part year and without                                                                                                             | Held. 24 of 24 equal                                                                                                                      |
| 6. The print runs onto a second sheet without the 11px rule       | PDFs for A4 and Letter with 1, 5, 6, 9, 10, 11 and 12 metrics: a part year with 2026, 2023 and 2022 selected, and no part year with 2026 selected                                                                                  | Held. 56 of 56 on one sheet                                                                                                               |
| 7. An old tab reads the new API's answer, which has no `span`     | The base's web build against answers without `span`                                                                                                                                                                                | Held. The page, the placeholder and the image all rendered, with no count                                                                 |
| 8. The real image pixels changed                                  | PNGs of the base and head builds in Chrome, both sizes, 3 years, 2 creation days, up to 4 runs each                                                                                                                                | Held. 9 of 12 pictures are byte-identical in every run. The other 3 vary between runs of one build too, by at most 20 pixels and 1 of 255 |
| 9. The count could come back unseen by the tests                  | The count drawn again in a temporary copy, in the image and in the page's bar cell                                                                                                                                                 | Held for the image, 7 tests red. The page's visible line is not guarded (see the dismissed list)                                          |
| 10. The first load passes its budget                              | `pnpm exec vitest run apps/web/test/initial-javascript.test.ts`                                                                                                                                                                    | Held. 9 passed, and the budget's file is unchanged                                                                                        |
| 11. The branch conflicts with the stub API changes now on `main`  | A three-way merge of `stub-api.ts` in a temporary folder                                                                                                                                                                           | Held. No conflict, and the new code on `main` does not call `setFullYearReport`                                                           |
| Setup: types                                                      | `pnpm typecheck`                                                                                                                                                                                                                   | Passed                                                                                                                                    |
| Setup: Year report suites                                         | `pnpm exec vitest run apps/web/src/year packages/api-types/src/year-report.test.ts apps/api/src/year-report.test.ts`                                                                                                               | 393 passed in 8 files                                                                                                                     |
| Setup: lint                                                       | Biome on the changed files                                                                                                                                                                                                         | No errors. 75 warnings, not compared to the base                                                                                          |
| Not run                                                           | The full `pnpm test` suite and the whole `pnpm test:browser` walk                                                                                                                                                                  | Left to the gate. Rows 4 to 8 drove the changed screens directly                                                                          |

**Overall:** No attack produced a wrong result. The count is gone from the page, the print, the share image and the accessibility tree, and what stays ("Too new", the placeholder's height, one sheet, the layout of a picture with no part year) held in execution.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: a share image with no part year is drawn as before. 27,546 layouts compared to the base, positions within 1.2e-13 of a unit.
- held: a share image with a part year has no gap or cut text. In the 6,000 random reports, 4 layouts put the total "1%" over its circle's band. The base does the same in all 4, two of them with no part year, so it is pre-existing and untouched here.
- held: "Too new" on the page and no change in the image, at 9 boundaries of creation day and selected year.
- held: no count in the HTML or the accessibility tree, for each of the 5 selected years.
- held: the placeholder is as tall as the cards, 24 of 24 cases at three widths.
- held: one sheet of A4 and of Letter, 56 of 56 PDFs, with the 11px rule gone.
- held: a page from before the deploy reads an answer with no `span`. `held < span` is then false, so it shows no count and does not fail.
- held: Chrome's own pictures match the base. The 3 that vary do so within one build as well, by at most 1 of 255 on at most 20 pixels.
- held: the count drawn again in the image turns 7 layout tests red. The same words put back under a page's bar leave all 55 page tests green, since the cell is hidden from a screen reader and the test on its text went with the count. A test for text that no longer exists is not asked for by the ticket, and the year's own cell is still checked word for word.
- held: the initial JavaScript stays within its unchanged budget.
- held: `stub-api.ts` merges with `main` with no conflict.
- cleared: two quick year picks, or an answer that lands late: `apps/web/src/YearReport.tsx:308`, the branch changes only what is drawn from an answer. It adds no request, state or effect.
- cleared: a failed or refused read of a year: `apps/web/src/year-report.ts:525`, the row no longer reads the days, and the refused, zero and "Unavailable" values take the path they had. Refused years were among the reports of the first two attacks.
- cleared: a new page reading an answer from the previous API: the extra `span` is never read.
- cleared: another caller of `span` or `days`: `git grep` finds no reader left in the apps or packages.
- cleared: `held` as code that only served the count: `apps/web/src/year-report.ts:392`, the Views card's note still needs it to leave out a year with no days.
- cleared: `heldDaysLabelOf` and "N of M days" on the channel screen, the numbers table and the charts: the diff does not touch `processing.ts` or its other callers.

## Verdict

No proven break. Nothing here blocks the merge.
