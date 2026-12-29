# Pre-PR review: stillstats#677 The Year report page (adversarial, re-check of review 2)

**Branch:** `stillstats-677-year-report-page` vs `origin/main` (merge-base `8bb5556aa8db46c43c1597bc3bfbbb866164d83d`, "Merge pull request #683 from nick-vogel/stillstats-676-year-report-flag")
**Reviewed at:** HEAD `37256333aab53d4a0680383ed6df6280fd241db7` (stillstats#677 pre-PR review 3) + 0 files with uncommitted changes, 55 files total, +3985 / −74
**Delta under review:** a re-check of `docs/reviews/stillstats-677/pre-pr-review-2.md` (added in `df05edda`, stillstats#677 pre-PR review 2). Its one fix commit, which matches its closure table:

- `d6ea0905` stillstats#677 pre-PR review 2 finding 1: The heading named another year than the one picked

**Reviewed against:** finding 1 of that doc and its brief. Finding 2 of that doc was deferred, so it is out of scope, as are the fixes for review 1.
**Date:** 2026-12-24
**Reviewer:** Claude Opus 5.6 (effort not reported to the session), adversarial pass, re-check

"The parent" below is `d6ea0905^`, exported to a temporary folder. Local runs used Node 26.3.0.

## What was verified and how

| Check                                      | Method                                                                                                                                                                            | Result                                                                                                             |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Finding 1: the preserved repro             | `heading-calendar.test.ts` on HEAD and on the parent                                                                                                                              | HEAD: 5 pass. Parent: `th-TH` and `fa-IR` red                                                                      |
| Finding 1: the fix's own regression tests  | HEAD's `earlier-words.test.ts` and `year-report.test.ts` on HEAD and on the parent's code                                                                                         | HEAD: pass. Parent: exactly the 4 new Thai and Persian tests red, 54 pass                                          |
| Finding 1: the stated trigger              | Built app in headless Chrome, locale `th-TH` and `fa-IR`, both sides, default year and `?year=2025`                                                                               | Closed. The heading, compared line and spoken change name the select's years                                       |
| Regressions: the shared names              | `earlierWordsOf`, `earlierLineNameOf`, `changeLineOf` and `yearHeadOf` on both sides, 26 locale tags, 32 texts each                                                               | Same text in 22 tags. Changed only in `th-TH`, `fa-IR`, `ps-AF` and `ja-JP-u-ca-japanese`                          |
| Regressions: the channel screen            | Built app in headless Chrome on both sides, a whole month and a year to date, in `en-US`, `th-TH`, `fa-IR` and `de-DE`                                                            | `en-US` and `de-DE` unchanged. In Thai the switch and its dates now disagree: finding 1 below                      |
| Regressions: the chart's legend and hover  | `channel-screen-calendars.test.ts` on both sides                                                                                                                                  | Parent: 4 pass. HEAD: both `th-TH` tests red: finding 1 below                                                      |
| Regressions: tests that touch the change   | `card-change`, `year-report`, `year-report-page`, `earlier-words`, `route`, `chart-pairing`, `cards`, `channel-summary`, `app`, and six more files that use the changed functions | 15 files, 1,713 tests pass                                                                                         |
| Types                                      | `pnpm typecheck`                                                                                                                                                                  | Pass                                                                                                               |
| The other preserved repros                 | The whole `repro/` folder on HEAD, before the new file was added                                                                                                                  | 5 pass, 3 red. The red ones belong to deferred findings: review 2's finding 2 (two) and review 1's finding 3 (one) |
| The full suite, the whole browser walk, CI | Not run in this pass                                                                                                                                                              | Not run. Review 3 records the web suite and the walk passing at `a3491587`, which holds this fix                   |

**Overall:** Finding 1 is closed. The fix has one side effect, rated LOW: in a Thai browser the channel screen now names one period by two calendars. The closure table already defers part of it, and this pass shows it by execution and adds the Change switch, which that entry does not name.

## Prior-review closure

| Finding                                                       | Verdict    | Why                                                                                                                                                            |
| ------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (MEDIUM) The heading names another year than the one picked | **Closed** | In Chrome with 2026 selected, Thai reads "2026 through 13 ต.ค." and Persian "۲۰۲۶ through ۱۳ اکتبر", each compared to 2025. With 2025 selected, both read 2025 |
| 2 (LOW) A year with a leading zero refuses the page           | Deferred   | Not worked, as the closure table says. Its two repro tests are still red                                                                                       |

## Confirmed Issues

### 1. In a Thai browser the channel screen names the earlier period by two calendars — LOW

- **Location:** `apps/web/src/card-change.ts:156` (`dateTextOf`), against `apps/web/src/card-change.ts:148` (`changeSwitchDatesOf`) and `apps/web/src/chart-pairing.ts:224` (`earlierLabelOf`)
- **Attribution:** Introduced by `d6ea0905`, whose brief declared the move of the switch's name, the spoken change and the legend. What the move leaves beside them is the regression. The chart half is in review 2's "Known regressions, deferred", found there by reading. The switch half is not in that entry.
- **Real-world trigger:** A creator with a Thai browser opens the channel screen on a range that matches by the calendar, such as a whole month. No creator is known to use such a browser. LOW, because each date is right in its own calendar and no figure is wrong. Upgrade to MEDIUM if analytics shows Thai browsers.

**Evidence** — The switch for September 2026, read in headless Chrome:

| Side   | Name of the switch     | Dates under it      |
| ------ | ---------------------- | ------------------- |
| Parent | Compare to สิงหาคม 2569 | 1 to 31 สิงหาคม 2569 |
| HEAD   | Compare to สิงหาคม 2026 | 1 to 31 สิงหาคม 2569 |

**Failure mode** — The two lines of one control give the same month two years, 543 apart. On a chart by month, the legend says 2024 and the hover card's label for the same earlier year says 2567. On the parent, both pairs agreed in Thai. Persian is not a clean regression: its parent text was already wrong, as a Gregorian month or year is not a Persian one.

**Recommended fix** — A follow-up, and Nick's decision on the calendar, not one for this fix round. Recommended: the channel screen names its periods and their dates by the Gregorian calendar throughout, as its ranges are Gregorian. Not tried in this pass.

**Remediation brief**

- **Design intent:** The channel screen's calendar ranges are Gregorian months and years. The switch's name, the dates under it, the chart's legend and the hover card all name the same earlier range, so they should agree on its year in every browser language.
- **Full surface:** `card-change.ts:148` (the dates under the switch), `chart-pairing.ts:174` (`dateTextOf`), `chart-pairing.ts:179` (`spanOf`), `chart-grouping.ts:113` (`dateTextOf`), and the comment above `card-change.ts:156`, which says the dates under the switch keep the reader's calendar. The axis labels and hover titles of single days also use the reader's calendar, so decide them together.
- **Must preserve:** The Year report's heading, compared line and spoken change, held by `year-report.test.ts` and `heading-calendar.test.ts`. The reader's language, digits and order of day and month. The text in every language whose own calendar is Gregorian.
- **Do not touch:** `longRangeOf` and `longDateOf` in `processing.ts` themselves. The date range picker and the note on processed data use them for full dates.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-677/repro/vitest.config.ts --root . channel-screen-calendars`. Today both `th-TH` tests fail and both `en-US` tests pass. On the parent all four pass.

### 2. The compared line ends its first sentence with two full stops in German and Thai — LOW [outside re-check]

- **Location:** `apps/web/src/year-report.ts:80`
- **Attribution:** Introduced on this branch by `62f72be6` (stillstats#677 Add the Year report page, with revenue, engaged views and watch hours). The fix did not change it: the parent shows the same.
- **Real-world trigger:** A creator with a German browser opens the Year report on the running year. Cosmetic, so LOW.

**Evidence**

```ts
const compared = `Compared to ${earlierWordsOf(earlier, locale).words}.`
```

**Failure mode** — Some languages shorten a month's name with a full stop of its own. Chrome in `de-DE` shows "Compared to 2025 through 13. Okt.. Every year stops on the same date."

**Recommended fix**

```diff
-  const compared = `Compared to ${earlierWordsOf(earlier, locale).words}.`
+  const { words } = earlierWordsOf(earlier, locale)
+  const compared = `Compared to ${words}${words.endsWith('.') ? '' : '.'}`
```

**Remediation brief**

- **Design intent:** The line is one or two sentences, each ending in one full stop, in any browser language.
- **Full surface:** `year-report.ts:80` alone. `:88` adds the second sentence to it.
- **Must preserve:** The English text, held word for word by `year-report.test.ts`.
- **Do not touch:** `earlierWordsOf`, which other screens share.
- **Proof:** `node -e "import('./apps/web/src/year-report.ts').then(m => console.log(m.yearHeadOf(2026,{lastProcessedDay:'2026-10-13',creationDay:'2019-03-01'},'de-DE').compared))"` prints "Okt.." today.

## Reviewed and Dismissed

- held: the heading's cut of "through" from the front of the name. The year leads both texts in all 26 locale tags compared, and the text is right in Chrome in all four locales tried.
- held: a locale that names its calendar, `th-TH-u-ca-gregory`. Same text on both sides.
- cleared: the too-new line giving the channel's start as "19 สิงหาคม 2567" beside "no full 2024". `year-report.ts:98`, `longDateOf` writes a full date in the reader's own calendar, which review 2's brief keeps on purpose. The parent shows the same.

## Verdict

**Review 2 is closed, with no merge blocker.** Its MEDIUM finding is fixed in the browser it was found in. Both findings here are LOW follow-ups.
