# Pre-PR review: stillstats#677 The Year report page

**Branch:** `stillstats-677-year-report-page` vs `origin/main` (merge-base `8bb5556aa8db46c43c1597bc3bfbbb866164d83d`, "Merge pull request #683 from nick-vogel/stillstats-676-year-report-flag")
**Reviewed at:** HEAD `62f72be60ddd0b8bbd97c0d4646a3c365d0b8e24` (stillstats#677 Add the Year report page, with revenue, engaged views and watch hours) + 0 files with uncommitted changes, 44 files total, +3026 / −58
**Reviewed against:** stillstats#677 and its draft strings, the parent epic stillstats#675, the approved mockup the epic names, `AGENTS.md`, `.claude/rules/`, the global rules. No prior review doc for this issue.
**Date:** 2026-12-24
**Reviewer:** Claude Opus 5.6, 2 code-review agents + 1 test-audit agent + verify pass (`--fresh`)

Local runs used Node 26.3.0, while the repository pins 24.

## What was verified and how

| Check                                      | Method                                                                                       | Result                                                                                    |
| ------------------------------------------ | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Types, lint                                | `pnpm typecheck`, `pnpm lint`                                                                | Pass                                                                                      |
| Full suite, flags at registry defaults     | `pnpm test`                                                                                  | 8,168 passed, 1 expected fail, 320 files                                                  |
| Suites with staging's flags on             | `apps/web apps/site` and `apps/api`, with staging's JSON in `STILLSTATS_SUITE_FLAGS`         | 4,326 and 1,580 passed                                                                    |
| Tooling suite                              | `pnpm test:tooling`                                                                          | 271 passed                                                                                |
| JavaScript budget                          | `apps/web/test`, which builds and weighs the initial JavaScript                              | Pass                                                                                      |
| Private terms                              | `check-private-terms.mjs` on the tree and on `origin/main..HEAD`, with the maintainer's list | Exit 0 for both                                                                           |
| Year report in real Chrome                 | The branch's two walk steps, in a scratch worktree at HEAD                                   | Pass at 1280, 728 and 390px, light and dark, and with the flag off                        |
| Long totals                                | Scratch probe: 15 and 20 character totals at 1280, 1024, 728, 390 and 320px                  | The page never scrolls sideways. At 320px a 20 character total runs 5px past its own card |
| Table semantics                            | Chrome's accessibility tree                                                                  | Row headers, column headers and table names are all exposed                               |
| Sidebar column with the new item           | Scratch probe and the walk's minimum height step, with `release_year_report` on              | **Fails**, finding 1                                                                      |
| New tests against the base                 | Test audit in scratch worktrees                                                              | 92 cases added. Finding 2                                                                 |
| Mutations                                  | 81 mutants, by the audit agent                                                               | 63 killed, 18 survived. Finding 2                                                         |
| Every other step of the browser walk       | Not run                                                                                      | Only the steps this branch adds, and the sidebar's, were run                              |
| VoiceOver, real YouTube totals, live quota | Not run                                                                                      | They need Nick on staging                                                                 |

**Overall:** The page does what the ticket asks. The year rules, the query count (at most ten, plus the shared last processed day), the refusals and the bars all hold, in the suite and in Chrome. One layout defect appears as soon as the flag is on, and the tests leave several stated rules unguarded. Both are small. Fix them before the PR opens.

## Approach decisions

- The sidebar column's minimum height rises to fit a new row, and the column never scrolls: stillstats#100 and stillstats#128 did the same (`apps/web/src/sidebar-column.ts`).
- A "once for a channel" event keeps the channel's ID in a ref: `apps/web/src/Upgrade.tsx`, `viewedFor`.
- **The two copies of the sidebar's threshold.** `sidebarColumnQuery` and the `@media` rule in `app.css` move together by hand, and the comment on the query says so. The test that held them equal went in `b930b7ff` (stillstats#421), whose rule is that no test asserts stylesheet property values, so it is not written again. Precedent: `.claude/rules/testing.md`, rule 2.

## Confirmed Issues

### 1. With the Year report item, the sidebar no longer fits the shortest window that shows it — MEDIUM

- **Location:** `apps/web/src/sidebar-column.ts:20`, `apps/web/src/app.css:4561`
- **Attribution:** introduced for two of the three failing setups below. The third already overflowed on the base, and this branch adds 44px to it (pre-existing, exposed).
- **Real-world trigger:** the flag is on and the window is at least 704px tall but shorter than the column needs. The user looks for "Collapse sidebar" at the bottom of the column.

**Evidence**

```ts
export const sidebarColumnQuery = '(min-width: 48rem) and (min-height: 44rem)'
```

The comment above it says the column does not scroll, "so it shows only where its rows fit", and that the rows took about 685px of 704px. The branch adds one 2.5rem row and its 0.25rem gap, 44px.

**Failure mode** — Measured in headless Chrome at 1280x704. The column is `position: fixed` with no scroll, so what falls below the window cannot be reached with the mouse.

| Setup, with the support item shown  | Height needed, flag off | Height needed, flag on |
| ----------------------------------- | ----------------------- | ---------------------- |
| One channel, paid                   | fits 704px              | fits 704px             |
| One channel, free, "Upgrade" shown  | fits 704px              | 711.6px                |
| Two channels, paid                  | fits 704px              | 729.2px                |
| Two channels, free, "Upgrade" shown | 741.2px                 | 785.2px                |

With two paid channels at 704px, 25px of the 40px button is below the window.

**Recommended fix**

```diff
--- a/apps/web/src/sidebar-column.ts
-export const sidebarColumnQuery = '(min-width: 48rem) and (min-height: 44rem)'
+export const sidebarColumnQuery = '(min-width: 48rem) and (min-height: 46rem)'
--- a/apps/web/src/app.css
-@media (min-width: 48rem) and (min-height: 44rem) {
+@media (min-width: 48rem) and (min-height: 46rem) {
--- a/apps/site/test/screenshot/browser-walk.ts   (step 'state: sidebar column at its minimum height')
     stub.listSecondChannel(true)
+    stub.setFlags({ release_year_report: true })
```

In that step's existing `finally`, also call `stub.setFlags({})`.

**Remediation brief**

- **Design intent:** from this size the sidebar is a fixed, full-height column that never scrolls. Below it, the header and its Menu hold the same items. So the threshold must be at least the height of the rows. 46rem is 736px, which holds 729.2px. It does not hold the last setup (785.2px), which was already broken on the base: a threshold of 50rem would take the column from common laptop windows, so that case is a follow-up for Nick to decide and not part of this fix.
- **Full surface:** `apps/web/src/sidebar-column.ts:20` and its comment (add the Year report row, about 729px, and 46rem); `apps/web/src/app.css:4561`; `apps/web/src/app.test.ts:6643` (comment), the 703px test at `:6645` (735) and the 704px test at `:6663` (736); the walk step above and its comment.
- **Must preserve:** `apps/web/test/web.test.ts` holds the CSS query equal to the constant. One pixel under the threshold shows the header with its Menu. The other `44rem` values in `app.css` and `placeholder.test.ts` are the reading width: leave them. Intended change: windows from 704px to 735px tall take the header layout even while the flag is off.
- **Do not touch:** the column's `position: fixed` and its lack of scroll.
- **Proof:** add the `setFlags` line alone and run `pnpm test:browser`. The step fails with `{"bottom":729.15625,"height":704}`. With 46rem it passes. Both were run in scratch, and there the only other test to fail was the 704px one in `app.test.ts`.

### 2. The tests leave stated rules of the page and its read unguarded — MEDIUM

- **Location:** `apps/web/src/year-report-page.test.ts:4`, `apps/api/src/year-report.test.ts`
- **Attribution:** introduced (both files are new).
- **Real-world trigger:** none today, since the code is right. A later ticket of this epic changes this page, and could break these rules with a green suite.

**Evidence** — The page test's header says its tests "read each bar's place as the page sets it". None reads a bar. The API test titled "and a running one for 6" passes with a 1 hour cache.

**Failure mode** — Each of these changes leaves the current suite green:

| Rule                                                                    | Change that goes unseen                                | Caught by the patch |
| ----------------------------------------------------------------------- | ------------------------------------------------------ | ------------------- |
| A late answer never replaces a newer pick                               | drop `return` before `latestOnly(` in `YearReport.tsx` | Yes                 |
| Bars are drawn to their share, with a zero mark                         | drop the bar's `style`, or the `.year-zero` element    | Yes                 |
| "through 28 Dec", the compared line and "231 of 362 days" show on sight | remove any of the three                                | Yes                 |
| A refused year drops the compared line                                  | always render it                                       | Yes                 |
| Loading is announced                                                    | pass `null` to `LoadingStatus`                         | Yes                 |
| The flag-off address is replaced, not pushed                            | drop `replace: true` in `App.tsx`                      | Yes                 |
| Earlier totals are asked before earlier revenue                         | swap the two lists in `apps/api/src/year-report.ts`    | Yes                 |
| A running year is cached for 6 hours                                    | 1 hour in `year-totals.ts`                             | Yes                 |
| Years follow the Pacific day                                            | use the UTC day in place of `reportingDayOf(now)`      | Yes                 |
| The header's Menu holds the item                                        | drop `yearReport` in `HeaderMenu.tsx`                  | No, write it        |
| Opening the report ends edit mode                                       | drop `!route.yearReport` from `summaryOnView`          | No, write it        |

**Recommended fix** — `git apply docs/reviews/stillstats-677/repro/test-gaps.patch`, then add the last two tests to `apps/web/src/app.test.ts`.

**Remediation brief**

- **Design intent:** the page draws from shared year rules and one answer. The helpers in `year-report.ts` are well tested. What lacks tests is that the page shows their results, and the order and lifetime of the API's reads.
- **Full surface:** the two test files the patch changes. For the Menu, model on the 375px tests that use `openMenuPanel` and `menuNavIn` (`app.test.ts:6989`), with `release_year_report` on, and expect "Year report" after Retention. For edit mode, model on "leaving the channel screen during edit mode ends it and saves the draft" (`app.test.ts:8252`), clicking the "Year report" link.
- **Must preserve:** the existing assertions. The patch only adds.
- **Do not touch:** product code.
- **Proof:** the patch passes at HEAD (16 page tests, 19 API tests), and the changes marked "Yes" turned its tests red, run in three groups. One was not run against the patch: removing the compared line altogether, which the patch asserts directly. Run `pnpm vitest run apps/web/src/year-report-page.test.ts apps/api/src/year-report.test.ts`. Watch the two hand-written tests fail under their change before keeping them.

### 3. Switching the channel on the Year report does not count as opening it — LOW

- **Location:** `apps/web/src/YearReport.tsx:88`
- **Attribution:** introduced
- **Real-world trigger:** a creator with two channels switches between them on this page. Only a usage count is wrong.

**Evidence**

```ts
const opened = useRef(false)
useEffect(() => {
  if (channelId === null || opened.current) return
```

`README.md` says `year_report_opened` is sent "once each time the Year report opens for a channel". `routeToChannel` keeps the page mounted, so the second channel sends nothing.

**Failure mode** — The repro opens the page and picks a second channel. One event is sent, not two.

**Recommended fix**

```diff
-  const opened = useRef(false)
+  const openedFor = useRef<string | null>(null)
   useEffect(() => {
-    if (channelId === null || opened.current) return
-    opened.current = true
+    if (channelId === null || openedFor.current === channelId) return
+    openedFor.current = channelId
     track(yearReportOpenedEvent)
   }, [channelId])
```

**Remediation brief**

- **Design intent:** one event for each channel the page opens for, and none for a year change or StrictMode's second effect. It carries no channel.
- **Full surface:** the lines above, and three comments that say "once a visit": `YearReport.tsx` (component), `year-report.ts` (`yearReportOpenedEvent`) and `landing.ts` (`year_report_opened`).
- **Must preserve:** `year-report-page.test.ts` expects exactly one event for one channel, picks included.
- **Do not touch:** `year_report_year_changed`.
- **Proof:** `pnpm vitest run --config docs/reviews/stillstats-677/repro/vitest.config.ts` is red now and passed with this fix. Move the test into `year-report-page.test.ts`.

### 4. The compared line ends its sentence with two full stops in some languages — LOW

- **Location:** `apps/web/src/year-report.ts:80`
- **Attribution:** introduced
- **Real-world trigger:** a browser set to German, French or Brazilian Portuguese, on a running year in a month whose short name ends in a full stop.

**Evidence and failure mode** — Run with the last processed day at 28 December 2026: de-DE gives "Compared to 2025 through 28. Dez.. Every year stops on the same date." fr-FR gives "28 déc.." and pt-BR "28 de dez..".

**Recommended fix**

```diff
-  const compared = `Compared to ${earlierWordsOf(earlier, locale).words}.`
+  const { words } = earlierWordsOf(earlier, locale)
+  const compared = `Compared to ${words}${words.endsWith('.') ? '' : '.'}`
```

**Remediation brief**

- **Design intent:** the date follows the browser's language, and the sentence around it is approved English.
- **Full surface:** this line. `noComparisonOf` puts its date mid-sentence, so it is not affected.
- **Must preserve:** the approved en-GB and en-US text, held by `apps/web/src/year-report.test.ts`.
- **Do not touch:** `earlierWordsOf`, which the channel screen shares.
- **Proof:** add a de-DE case to that file's heading tests, expecting "Compared to 2025 through 28. Dez. Every year stops on the same date." It is red now.

### 5. Comment hygiene — LOW (aggregated)

- `apps/web/src/YearReport.tsx`, component comment — "with the select kept to leave it by" → "with the select kept to leave it by once the channel's years are known" (a page loaded straight onto a refused year shows the message alone; run and confirmed)
- `apps/web/src/ControlsBar.tsx`, `ownLine` — "When true (phone controls bar, stillstats#570), the line takes its own row and never hides its text" → add that the Year report sets it at every width, for the text it never hides
- `apps/api/src/activity-days.test.ts:62` — "The routes that read a channel's numbers." → "Routes that read a channel's numbers." (the sponsor report and retention curves are not listed)
- `packages/youtube-gateway/src/reads/channel-revenue.ts:31` — names the channel summary alone → add the Year report's ended years
- `apps/api/src/year-report.ts:58` — "a year that has ended keeps its cache entry whether it is the selected one or an earlier one" → add "beside whole years" (beside a running year it is cut, so it has another key)
- `CONTEXT.md:223` — "on the year that just ended" → add "unless the channel has only the new one"

## Needs Further Investigation

None.

## Reviewed and Dismissed

- A selected year with $0 revenue replaces the revenue card and its earlier bars with a message. The approved mockup does exactly this, and a test holds it.
- A failed revenue read of the selected year stops the earlier revenue reads. The card shows only the message then, so they would be spent for nothing.
- An ended year cached past 24 hours. The audit's 48 hour mutant goes red.
- The hidden table head loses its columns for a screen reader. Chrome exposes every column header.
- A reload loses the year while settings load. `main.tsx` mounts the app only after the settings are read.
- A year before the channel existed shows zeros and "0 of 69 days". It is true, and a test holds it.
- The change of a revenue below zero keeps a percent. The ticket keeps the channel screen's rule here.
- The `channelRangeScoped` refactor. Its reads, order, refusals and returned fields are the same.
- `sideEffects: false` in `packages/api-types`. No module there has a side effect at import.

## Minor / nits

- `?year=0123`, typed by hand, reads as 123 and shows "Reading the year report failed: invalid_query". `/^[1-9]\d{3}$/` in `yearOfText` ends it.
- In Thai and Persian browsers the heading uses the local calendar's year while the select says 2026.
- On 29 February the approved line "Every year stops on the same date." sits beside "28 Feb". For Nick, before 2028.
- A change of 28 characters or more, such as "+IDR 123,456,789.00 (+12.3%)", loses its last character or two to an ellipsis at a 1200px window. It fits at 1280px, and is spoken whole.
- "Send feedback" from this page names the video list as its screen, as it does from Retention.
- With no year asked, `yearReportOf` in `fake-api.ts` and in `stub-api.ts` opens the newest year, where the API uses `openingYearOf`.

## Test quality

92 cases added. Of the 26 the base could run, 4 pass there: a sign-in guard, a kept route key, a year ignored on other routes, and the flag-off page. Keep all four: each holds a rule the base met by having no such page. The other 66 import modules the base lacks, and all go red against stubs. No removal, copy, mocked-unit or assertion-free test was found. What to strengthen is in finding 2.

## Before opening the PR

- **CI readiness:** types, lint, the full suite and the tooling suite pass.
- **Commit hygiene:** commit this folder. Nothing else is uncommitted.
- **Likely reviewer asks:** the draft strings on stillstats#677 still need Nick's approval, and finding 1's flag-off layout change belongs in the PR body.

## Verdict

**Not ready to open the PR yet.** Fix findings 1 and 2 first. Findings 3, 4 and 5 are a few lines each and worth taking in the same pass. Follow-up ticket: the sidebar's two-channel free setup, which needed more height than it gets before this branch too.

## Remediation (2026-12-24)

| Finding       | Commit                                                                                                                   | Proof                                                                                                                                                                                                                                                                                | Comments added                 | Verify verdict      |
| ------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ | ------------------- |
| 1 (MEDIUM)    | `9fe499f4` stillstats#677 pre-PR review 1 finding 1: The sidebar's last row fell below the shortest window that shows it | red to green: the walk's step "state: sidebar column at its minimum height" with the flag on, run alone against the 44rem build (`{"bottom":729.15625,"height":704}`) and the 46rem build, and the 735px test in `app.test.ts`. The whole `pnpm test:browser` then passed, 317 steps | 0 new, 3 corrected             | fixed               |
| 1, follow-up  | `e3153df0` stillstats#677 pre-PR review 1 finding 1: The walk's minimum height step did not check its Year report row    | the step run alone passes with the flag on, and fails with it off: `No link named "Year report" on screen`. The whole walk was not run again for this line                                                                                                                           | 0                              | proved by execution |
| 2 (MEDIUM)    | `77f393ba` stillstats#677 pre-PR review 1 finding 2: Rules of the Year report page and its read had no test              | each rule broken on its own in the product code, 14 changes over the 11 rows, and each turned a test red. `pnpm exec vitest run apps/web/src/year-report-page.test.ts apps/api/src/year-report.test.ts` passes, 16 and 19 tests, with the two new ones in `app.test.ts`              | 3, two of them the patch's own | proved by execution |
| 3, 4, 5 (LOW) | not worked                                                                                                               | in the end report                                                                                                                                                                                                                                                                    | none                           | deferred            |

After the last code commit: types, lint and `pnpm check:private` with its range pass, the full suite passes (320 files, 8,181 tests, and 1 expected failure), and `pnpm test:tooling` passes (271 tests). They ran before `e3153df0`, which touches the walk alone.

Finding 1's brief says `apps/web/test/web.test.ts` holds the CSS query equal to the constant. No test does since `b930b7ff`. The two were compared by hand, at 46rem in the source and in the built stylesheet.

### Rework briefs

- `e3153df0`: the step must fail when the row it was written to measure is absent. It keeps every other check and the stub's reset. Proof: the step passes with the flag on, and fails with `setFlags` taken out.
