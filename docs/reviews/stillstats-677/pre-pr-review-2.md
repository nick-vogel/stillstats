# Pre-PR review: stillstats#677 The Year report page (adversarial)

**Branch:** `stillstats-677-year-report-page` vs `origin/main` (merge-base `8bb5556aa8db46c43c1597bc3bfbbb866164d83d`, Merge pull request #683 from nick-vogel/stillstats-676-year-report-flag)
**Reviewed at:** HEAD `b2e886940a9936efcc4d236e25ccbbffac0cb38b` (stillstats#677 pre-PR review 1) + 0 files with uncommitted changes, 48 files total, +3495 / −58
**Reviewed against:** stillstats#677 and its parent stillstats#675 (acceptance criteria, "Wording", decisions), the approved mockup, `AGENTS.md`, `.claude/rules/`. The prior review doc was not used as a source of attacks.
**Date:** 2026-12-24
**Reviewer:** Claude Opus 5.6 (effort not reported to the session), adversarial pass

## What was verified and how

| Check                                                 | Method                                                                                                                                     | Result                    |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------- |
| Setup: related suites on the branch head              | `pnpm exec vitest run` on the year report's API, model, page and day tests, `web-entry`, `activity-days`, `route` and `initial-javascript` | 8 files, 405 tests passed |
| Setup: full suite, browser walk, CI state             | Not run and not checked in this pass                                                                                                       | Not run                   |
| 1. Page in a reader's own calendar                    | Built app in headless Chrome with the locale set to `th-TH` and `fa-IR`, then a preserved test                                             | **Broke** (finding 1)     |
| 2. A year with a leading zero in the address          | Preserved test on the route, plus a real API request for `?year=999`                                                                       | **Broke** (finding 2)     |
| 3. Long revenue figures at four widths                | Built app in headless Chrome at 1280, 1024, 728 and 390px, in USD, JPY, COP and IDR, up to 1,782,450,310 a year                            | Held                      |
| 4. Four picks before the first answer                 | App in happy-dom, the read held, picks of 2025, 2024, 2026 and 2023, then released                                                         | Held                      |
| 5. Days and years at their boundaries                 | Eight pairs of last processed day and creation day through the shared rules                                                                | Held                      |
| 6. Other address values                               | `0000`, a repeated `year`, Arabic digits, `year` with `sort`, `page` and `channel`, each written back and read again                       | Held                      |
| 7. Queries of one uncached visit                      | API against the fake Google, counting every Analytics request                                                                              | Held                      |
| 8. Two uncached visits at once                        | Two parallel requests to the API                                                                                                           | Held                      |
| 9. Malformed `year` sent to the API                   | Empty, `0000`, `9999`, `999`, a trailing newline, a plus sign, an extra parameter                                                          | Held                      |
| 10. A channel created late on 31 December, Pacific    | API with a creation time of 06:30 UTC on 1 January 2025                                                                                    | Held                      |
| 11. 31 December becoming processed between two visits | API at 2 January and again at 4 January 2027                                                                                               | Held                      |

**Overall:** The reads, the days, the query count and the layout held under every attack that ran. One break needs a fix before the merge: in a browser whose language uses another calendar, the page's heading names a different year from the one picked. A second, small break needs a hand-typed address.

## Confirmed Issues

### 1. The heading names another year than the one picked, in a browser whose language uses another calendar — MEDIUM

- **Location:** `apps/web/src/year-report.ts:75` to `:80` (`yearHeadOf`), through `apps/web/src/card-change.ts:155` (`dateTextOf`)
- **Attribution:** Pre-existing, exposed. `dateTextOf` reads the same at the merge-base (`git show 8bb5556a:apps/web/src/card-change.ts`, line 155), where it names an earlier period in the Change switch, the spoken change and the chart legend. This branch adds `yearHeadOf` (`62f72be6`), which makes that text the page's `h1` and the line under it, beside a select that writes the Gregorian year.
- **Real-world trigger:** A creator opens the Year report in a browser set to Thai or Persian. Nothing else is needed, and it happens on every visit. No creator is known to use such a browser. If analytics showed none does, LOW would be fair.

**Evidence**

```ts
function dateTextOf(day: string, options: Intl.DateTimeFormatOptions, locale?: string): string {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(
```

```ts
const { words: year } = earlierWordsOf({ from, to, match: { by: 'year' } }, locale)
```

**Failure mode**

With 2026 selected and 13 October 2026 as the last processed day, the built page in Chrome showed:

| Browser language | Select and rows  | Heading                   | Compared line                         |
| ---------------- | ---------------- | ------------------------- | ------------------------------------- |
| `th-TH`          | 2026, 2025, 2024 | พ.ศ. 2569 through 13 ต.ค. | Compared to พ.ศ. 2568 through 13 ต.ค. |
| `fa-IR`          | 2026, 2025, 2024 | ۱۴۰۴ through ۲۱ مهر       | Compared to ۱۴۰۳ through ۲۱ مهر       |

In Thai the heading is the same year under another number, which no option in the select has. In Persian it is also the wrong date. 13 October 2026 is 21 Mehr 1405, but the year is taken from 1 January, which is still 1404, and joined to the day and month of 13 October. So the heading names a day a year before the data's last day. The approved wording is "2026 through 28 Dec" (stillstats#675, "Wording").

**Recommended fix**

A period matched by the Gregorian calendar takes its name from that calendar, in the reader's own language and digits:

```diff
-  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(
+  return new Intl.DateTimeFormat(locale, { ...options, calendar: 'gregory', timeZone: 'UTC' }).format(
```

This gives "2026 through 13 ต.ค." in Thai and "۲۰۲۶ through ۱۳ اکتبر" in Persian. English, German, Korean, Japanese and Arabic text is unchanged.

**Remediation brief**

- **Design intent:** A year on this page runs from 1 January to 31 December, or to the last processed day's month and day, in Pacific reporting days. `earlierWordsOf` names a period of that kind (`year`, `month`, `yearToDate`, `monthStart`), and each of its shapes is a Gregorian one, so its name must come from the Gregorian calendar whatever the reader's language. Correct behaviour: the select, the rows, the heading, the compared line and the spoken change all name the same year.
- **Full surface:** `apps/web/src/card-change.ts:155` is the one line of code. Its only callers are in `earlierWordsOf` (`card-change.ts:185`, `:186`, `:191`, `:193`). The readers of `earlierWordsOf` are `yearHeadOf` (`year-report.ts:75`, `:79`, `:80`), `changeSwitchNameOf` (`card-change.ts:130`), `earlierLineNameOf` (`card-change.ts:262`) and `changeLineOf` (`card-change.ts:287`). The comment above `dateTextOf` says it formats as the dates under the switch do (`longRangeOf`). That stops being true for these languages, so correct the comment in the same commit.
- **Must preserve:** The reader's language, digits and day and month order, which `card-change.test.ts` and `year-report.test.ts` hold for `en-US` and `en-GB`. `yearHeadOf` cuts `through` from the front of the name by the year's length (`year-report.ts:83`), which needs the year first in both texts, as it stays. Intended change outside this page: in a Thai or Persian browser, the channel screen's switch name, spoken change and chart legend also move to the Gregorian calendar.
- **Do not touch:** `longDateOf` and `longRangeOf` in `processing.ts`. They write a full date in the reader's own calendar, which is a correct date. The copies of `dateTextOf` in `chart-grouping.ts` and `chart-pairing.ts` belong to the channel screen's charts and are outside this ticket.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-677/repro/vitest.config.ts --root . heading-calendar`. Today `th-TH` and `fa-IR` fail, and `en-US`, `ar-EG` and `ja-JP` pass. With the fix applied in memory, all five passed, along with the `card-change`, `year-report`, `year-report-page`, `route`, `app`, `chart-pairing` and `cards` tests. That run held finding 2's fix too.

### 2. A year with a leading zero in the address refuses the page — LOW

- **Location:** `apps/web/src/route.ts:381` (`yearOfText`)
- **Attribution:** Introduced. `yearOfText` arrives in `62f72be6` (stillstats#677 Add the Year report page).
- **Real-world trigger:** Only an address typed or edited by hand, such as `/app/year-report?year=0999`. No link in the app writes one, so this is capped at LOW.

**Evidence**

```ts
function yearOfText(text: string | null): number | undefined {
  return text !== null && /^\d{4}$/.test(text) ? Number(text) : undefined
}
```

**Failure mode**

`0999` passes the four-digit check and becomes the number 999. The address is written back as `?year=999`, and the page asks the API for `year=999`. The API answers that with 400 `invalid_query` (executed), which the page's refusal text writes as "Reading the year report failed: invalid_query". The rule in `route.ts` is that a year the channel does not have opens the default year. A reload then recovers, since `999` is not four digits. The two halves were executed separately, the route in the preserved test and the API in a scratch test, and not as one browser session.

**Recommended fix**

```diff
-  return text !== null && /^\d{4}$/.test(text) ? Number(text) : undefined
+  return text !== null && /^[1-9]\d{3}$/.test(text) ? Number(text) : undefined
```

**Remediation brief**

- **Design intent:** The address holds a picked year or none. A value the page cannot use is dropped, the address is rewritten without it, and the page opens on its default year.
- **Full surface:** `apps/web/src/route.ts:381` alone. `searchOf` (`route.ts:358`) writes the number back and needs no change. The API's own check in `apps/api/src/routes/year-report.ts` stays as it is.
- **Must preserve:** `?year=2025` still opens 2025, and `?year=0000` is still dropped, as `routeToYearReport` does with a zero today. `route.test.ts` and `year-report-page.test.ts` hold the address's behaviour.
- **Do not touch:** The API's four-digit rule, whose 400 for `999` is documented in `README.md`.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-677/repro/vitest.config.ts --root . leading-zero`. Both tests fail today and passed with the fix applied in memory.

## Reviewed and Dismissed

- held: long revenue figures. No page or card overflowed at any of the four widths, and the narrowest bar column was 71px, at 1280px with "IDR 1,782,450,310".
- held: four picks before the first answer landed. The page settled on 2023, the last pick, with its heading and rows, and no earlier answer showed.
- held: day and year boundaries. 29 February 2028 sets 2027, 2026 and 2025 to 28 February and 2024 to the 29th. January opens the ended year, 1 February opens the new one, and a channel with only the new year opens that.
- held: a channel started later in a year than the day the running year has reached. Its first year reads "0 of 69 days", which is accurate, and the change reads "Too new".
- held: other address values. `0000`, Arabic digits and a repeated `year` never reach the page as a wrong year, and the list's `sort`, `page` and `channel` survive.
- held: ten queries for five years. The five years cost exactly ten. A visit with nothing cached makes an eleventh, the shared read of the last processed day, which every channel screen makes and the branch's own test leaves out by name. The ticket's criterion counts the years, so this meets it. stillstats#675 words its limit as "an uncached visit", so read strictly it is one over.
- held: two uncached visits at once. Both answered 200, and together they cost the same 11 queries as one.
- held: malformed years sent to the API. Each gave 400 or the default year, and none gave a server error.
- held: a channel created at 06:30 UTC on 1 January 2025. Its creation day is 31 December 2024 in Pacific Time, and 2024 reads 1 of 366 days.
- held: 31 December becoming processed. The later visit read whole years under new cache keys and did not reuse the shorter ones.
- cleared: an answer for one channel landing after a switch to another. `apps/web/src/YearReport.tsx:95`, the effect cancels the earlier read, and a view shows only for the channel and year it was read for.
- cleared: a reload of the page with the flag on being sent to the list before the settings arrive. `apps/web/src/main.tsx`, the app mounts only once the settings are read. If that read fails, every flag is off by design.
- cleared: the server preloading the video list for this page and spending its quota. `apps/api/src/web-entry.ts`, `preloadUrlsFor` answers no paths for a screen it does not name.
- cleared: the picked year or the channel leaking through an event's path. `apps/web/src/route.ts`, `routeTemplateOf` reads the path with no query, which gives `/app/year-report`.
- cleared: a selected year with zero revenue hiding earlier years' revenue rows. `apps/web/src/year-report.ts`, `revenueCardOf` shows the message alone, as the approved mockup does.
- cleared: a percent beside a change from a negative revenue. The epic's en dash rule there is left to the metrics ticket by stillstats#677.
- cleared: feedback sent from this page naming the video list. `apps/web/src/route.ts`, `feedbackScreenOf` does the same for the retention screen, and the ticket asks for no new name.
- cleared: the split of `channelRangeScoped` changing its other callers. `apps/api/src/calendar-range.ts`, the refusal order, the range check and the fields returned are the same as at the merge-base.
- not run: the page in a real browser on staging against YouTube's own totals. That needs Nick's own channel.

## Verdict

One MEDIUM break and one LOW break. Finding 1 is a merge blocker: the heading must name the year that was picked in every browser language. Finding 2 is a follow-up, and its one-line fix can ride along.

## Remediation (2026-12-24)

| Finding    | Commit                                                                                                  | Proof                                                                                                                                                                                                                                                                                                   | Comments added     | Verify verdict |
| ---------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | -------------- |
| 1 (MEDIUM) | `d6ea0905` stillstats#677 pre-PR review 2 finding 1: The heading named another year than the one picked | red to green: `pnpm exec vitest run --config docs/reviews/stillstats-677/repro/vitest.config.ts --root . heading-calendar`, and `th-TH` and `fa-IR` in `year-report.test.ts` and `earlier-words.test.ts`. The `card-change`, `year-report-page`, `route`, `app`, `chart-pairing` and `cards` tests pass | 0 new, 1 corrected | fixed          |
| 2 (LOW)    | not worked                                                                                              | in the end report                                                                                                                                                                                                                                                                                       | none               | deferred       |

The date text before and after the fix was compared in Node over 304 locale tags and 4,864 texts. Only locales whose own calendar is not Gregorian changed: Persian, Thai, Pashto, Luri, Mazanderani, Uzbek in Afghanistan, Central Kurdish in Iran, and tags that name a calendar.

### Known regressions, deferred

- In those languages a chart's legend names the earlier period by the Gregorian calendar, and its hover card names a month, a quarter or a day with no match by the reader's own. Introduced by `d6ea0905`, verdict "the chart legend and its hover card now name the same period by different calendars" (LOW), found by reading the code and not rendered. Not fixed, because the brief leaves the copies of `dateTextOf` in `chart-pairing.ts` and `chart-grouping.ts` outside this ticket.

## Approach decisions

- **The calendar of a period's name.** A period matched by the Gregorian calendar is named from it, through `calendar: 'gregory'` in `dateTextOf` (`card-change.ts`), in the reader's language and digits. Full dates (`longDateOf`, `longRangeOf`) keep the reader's own calendar. No precedent in the repo: no other formatter names a calendar.
