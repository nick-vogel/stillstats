# Picking the last 28 days, November or a year

A creator wants to decide which of November's uploads to follow up in December. The last 28 days cut off the start of November and take in part of December. The Calendar can answer the question today, if the creator finds both ends. Which ranges are worth a place of their own, and what does November compare to?

Read on 2026-12-14. The code here is `main` at `e75c9392`. The terms are the glossary's ([CONTEXT.md](../../CONTEXT.md)). The sources are public, listed below. All the examples are made up. **Nick chose C, the grouped list beside the month grid, with rolling 12 and 24 months.** This is a design decision. The comparison rule and the leap-day boundary below remain recommendations. All proposed UI copy, including accessible names, dates and the mock-ups, is draft copy for Nick's word-for-word approval.

## The chosen picker

**Keep the two questions in sight.** How far back from the latest figures? Pick a rolling range. Which November? Choose a year and a month. Both take one press from the open picker when the year is in view.

- **Recent** offers Last 7 days, Last 28 days, Last 90 days, Last 12 months, Last 24 months and Lifetime, in that order. Last 28 days stays the default. The longer choices use the units a creator plans in. Keep the start dates beside them. An existing Last 365 days bookmark keeps its exact meaning.
- **The month grid** shows the twelve months of one year. The arrows browse without applying a range. The button below the grid takes the displayed year, through the last processed day where needed. Two smaller buttons take the preceding years. With data through 12 December 2026 the three read “2026 to date”, “2025” and “2024”. Each applies its dates immediately. Browse back once and they become “All of 2025”, “2024” and “2023”.
- **Custom range and After publish** open their own views. The first takes two dates and Apply. The second applies one of the five existing choices immediately. Back returns to the picker. Close leaves the applied dates alone.
- A month or year picks fixed dates. An address opened in February still answers the December question. A rolling link follows the channel's last processed day.
- **Recommended, still open:** keep #245's **Earlier range**, the same number of days immediately before, and give the dates under the switch. November's 30 days go against 2 to 31 October. The missing 1 October is the best reason to spell that out.

## Where the picker stands

- **One control serves three screens.** `apps/web/src/windows.ts` has 11 choices, Lifetime first, four calendar windows, Custom range and five windows after publish. `controls-bar.ts` offers only the four and Custom range on Audience. A video's detail offers all 11. The channel screen without engaged views leaves out the windows after publish, except one already in the address. Keep those rules. The channel summary alone puts the Change switch here.
- **Two steps for a custom range.** `ListSelect.tsx` uses a native select, so the phone draws its own picker. Custom range opens the Calendar on the days in view. It shows two months from 40rem and one below. Apply commits both ends. The compact date button reopens it. The designs fold that button’s dates into a single trigger. Custom range still reopens the Calendar on those dates. `custom-range.ts` and `ControlsBar.tsx` already have the prefill, bounds, date formatting and return of focus.
- **One pair of days reaches the reads.** `route.ts` parses and writes the `WindowChoice` from `packages/api-types/src/videos.ts`. `summaryQueryOf` and `videoListQueryOf` send `window` and, for custom, `from` and `to`. `apps/api/src/window-query.ts` rejects dates on any other window. `calendar-range.ts` checks the channel bounds in `customRangeOf`, reached through `calendarRangeOf` and `spanOf`. A calendar window can start late for a young channel. A custom range outside the bounds is refused.
- **The end has a meaning.** YouTube counts Pacific reporting days, even the 23 and 25 hour ones. A query can end early at the last day available for all its metrics. Processing typically takes 48 to 72 hours. Stillstats's `processedThroughOf` uses the later of the latest row in its search and four Pacific days before today. Treat that as the app's bound. A particular series can still lag. Lifetime has its own rule, through today in `rangeOf`, with the processed day shown separately.

## What other products put within reach

**YouTube and Shopify separate the common case from the rest.** YouTube's [Advanced Mode help](https://support.google.com/youtube/answer/9717005?hl=en) says the overview offers fewer dates. Advanced Mode has the full choice and a separate comparison control. It gives no count or order for the overview. [Shopify](https://help.shopify.com/en/manual/reports-and-analytics/shopify-reports/overview-dashboard/using-the-overview-dashboard) groups popular choices, periods to date, quarters and a shopping event. It distinguishes fixed dates from ranges that move and identifies an in-progress period when included. On mobile a preset takes a tap in the date menu. Custom opens a second choice of dates with Apply. That last distinction fits Stillstats exactly.

**Two published inventories show what a long list buys.** [Plausible's keyboard guide](https://plausible.io/docs/keyboard-shortcuts) lists 14 time choices before Custom, including realtime. It goes from very recent activity to day counts, then month to date, last month, year to date, longer spans and all time. [Adobe Analytics](https://experienceleague.adobe.com/en/docs/analytics/analyze/analysis-workspace/components/calendar-date-ranges/calendar) lists 40 defaults across five columns, day through year. It distinguishes a current period with today from one without it, and full periods from rolling counts. Those counts and sequences describe the published lists. The live menus can differ. Neither guide establishes an ideal number. Stillstats already knows where the processed days end. Two variants for today would make the creator solve that again.

**There are two precedents for the same switch.** [Matomo](https://matomo.org/faq/reporting-tools/compare-date-ranges/) takes a month back one month. [Plausible](https://plausible.io/docs/compare-stats) describes the immediately preceding span of equal length and offers year over year separately. It limits a comparison of today to the elapsed part of yesterday. [Google Analytics](https://support.google.com/analytics/answer/13412290?hl=en) offers a preceding period, a weekday match and a previous year as separate decisions. A Sunday upload can make weekday matching matter. Last 7 and Last 28 already give the same weekdays in the same order.

## Three ways to arrange the choices

### A. One list, with the dates alongside

Five familiar rows, two months, two years, then Custom range and After publish. That is nine direct choices and two actions at most, against 15 choices if all the windows sit together. Months go before years because the last complete month falls out of Last 28 days within weeks and takes two exact picks to recover. A whole year is less often needed. That order is a design judgment to test.

The open picker shows the last processed day above the rows. A check and the accent mark the choice. A press on a range closes it and changes the address once. Custom range opens the existing Calendar, with Apply still required. After publish opens the five existing choices in the same space, with a way back. Open there if one is selected. Omit the action when there are no such choices.

The cost is an extra press for a window after publish, and replacing this one native select to get aligned dates and a second view. A native select with labelled option groups is the cheaper fallback. The app already exports `NativeSelectOptGroup`. It keeps the phone's own controls, but puts up to 15 choices in the list and leaves their layout to the operating system.

### B. A year of months

Recent, Calendar and After publish share a segmented row. Calendar shows twelve months, a year stepper and a choice of the year itself. In December the last cell says how many days it holds. Disable months wholly outside the bounds. Custom range stays below every view. Open on the selected range's view. Changing view or browsing a year makes no read.

This earns its extra press if a creator often goes back to an arbitrary month, for example to plan a seasonal series. It also makes a recent November harder to find from Last 28 days. A year step, a month grid and the Calendar's existing month and year controls are a lot of navigation for four shortcuts. C keeps the month grid within reach from Last 28 days.

### C. Recent ranges beside a year of months (chosen)

C keeps A's date previews and B's grid. Six rows face a four-column grid of months and the three year choices. The grid replaces separate entries for this month and last month. No tab hides either group. Reopening a selected month or year shows its year. Reopening a window after publish starts in the five choices with the selected one checked. Keep the existing screen restrictions. Audience gets the new rolling ranges and calendar choices, with Lifetime and After publish still absent.

The cost is space. In the spike's static prototype, not the app, rendered in headless Chrome at 1440 by 900, the panel measures about 684 by 509 CSS pixels and covers part of the summary while open. At 375 by 812 the list stacks above the grid, with Custom range and After publish side by side. The sheet is about 763 pixels high including its bottom padding. At 375 by 667 the choices scroll between the heading and those two actions. Let longer dates wrap. The custom Calendar keeps its own breakpoint.

Use labelled groups of buttons. Give the trigger its current dates, the selected row a programmatic state and each abbreviated date its full spoken year. Move focus to the choice on open, keep it within a modal sheet, let Escape dismiss without a read and return focus to the opener. Back from the second view returns to its action. Keep the Calendar's day focus. Static renders test fit only. Check keyboard, zoom, VoiceOver and TalkBack before trading the native control for the new picker.

## Which dates earn a place

Here is the channel summary with data through 12 December 2026. The channel predates every example. Each count includes both ends.

| Draft shortcut | Days picked                          | Decision it serves                                                         | Group by                  | Data through in the bar |
| -------------- | ------------------------------------ | -------------------------------------------------------------------------- | ------------------------- | ----------------------- |
| Last 12 months | 13 Dec 2025 to 12 Dec 2026, 365 days | Which series earned its place over a full seasonal cycle?                  | Day, Week, Month, Quarter | 12 December 2026        |
| Last 24 months | 13 Dec 2024 to 12 Dec 2026, 730 days | Did demand return in the same season twice, enough to plan another series? | Day, Week, Month, Quarter | 12 December 2026        |
| Dec, 1 to 12   | 1 to 12 Dec 2026, 12 days            | Which upload gets a follow-up in the remaining December slots?             | Day                       | 12 December 2026        |
| November 2026  | 1 to 30 Nov 2026, 30 days            | Which format from the last full month should get another slot?             | Day, Week                 | Hidden                  |
| 2026 to date   | 1 Jan to 12 Dec 2026, 346 days       | Which series merits the remaining production budget?                       | Day, Week, Month, Quarter | 12 December 2026        |
| 2025           | 1 Jan to 31 Dec 2025, 365 days       | When did seasonal videos find their audience last year?                    | Day, Week, Month, Quarter | Hidden                  |
| 2024           | 1 Jan to 31 Dec 2024, 366 days       | Did an earlier seasonal pattern recur in 2025?                             | Day, Week, Month, Quarter | Hidden                  |

**Leave out** separate Last 365 days and Last 730 days rows in the usual picker. Giving each month span a near duplicate makes the creator choose between them for a difference that can be as small as one day. Last 30 days still misses a calendar month and loses the four complete weeks of Last 28. A calendar week or quarter can wait for a recurring weekly or quarterly decision. Grouping by Quarter already shows the shape of the year, though it cannot select a quarter's totals. Keep Today, Yesterday and live counts out. The source cannot reliably answer them here.

### How the rolling months work

End on the last processed Pacific day. Move back 12 or 24 calendar months and start on the following day. The proposed rule, still open: if 29 February has no counterpart, use 28 February before taking that step. Both ends count. With data through 29 February 2024 the last 12 months start on 1 March 2023. With data through 28 February 2025 they start on 29 February 2024. Both have 366 days. Through 12 December 2024 the two choices span 366 and 731 days. A creator who wants January through December can pick a year directly.

**The links need two new window values.** Proposed keys are `window=last12months` and `window=last24months`, without `from` or `to`. Preserve the same choice in Audience's return address. Keep accepting `window=last365` for a rolling 365 days. Show its original label while active and remove the extra row once the creator picks something else. No 730-day window shipped.

The shared window type, route and API allowlists need to carry the new choices. Resolve the days in one shared rule for the summary, list, detail, Audience and Calendar prefill. The fixed counts in `videoWindowDays` cannot settle how many days a particular 12 months holds. Use the resolved dates for grouping, the comparison label and the earlier read. Wait for bounds before promising a day count. When the channel is younger, start at creation, show that start in the preview and retain the processed line. If no day has processed since creation, keep the existing waiting state.

### What happens as the dates move

1. **Open on the year of the last processed day** unless the selection names another year. Start each month or year on its first day and stop at the earlier of its last day and the processed day. Disable future cells. Show the available days on a partial cell and drop “to date” on a complete year. On 2 January with data through 30 December the grid still shows December through the 30th. January waits for its first processed day. If January and the year to date cover the same days, keep the month selectable and omit the duplicate year action. A rolling choice keeps its own identity even when it happens to cover those same days.
2. **Respect the channel.** Wait for its bounds before offering dated shortcuts. Disable months ending before creation and omit earlier years. Start a straddling one at creation and show the actual dates in place of a whole-period name. A channel started on 8 December gets 8 to 12 December once, Day only, with data through the 12th. It gets neither November nor 2025. Deduplicate after clipping. With no known creation day follow the Calendar's open lower bound. With creation after the processed day offer no dated shortcut yet. Never carry another channel's bounds across a switch.
3. **Pin the choice.** November writes `window=custom&from=2026-11-01&to=2026-11-30`. December to date writes `window=custom&from=2026-12-01&to=2026-12-12`. The years use the same keys with the table's ends. Reuse the custom validation and navigation, including Audience's return window, the list's page reset and detail's retained page. Invalid or refused dates keep today's Last 28 days fallback. Fixed shortcuts need no new API window or saved date preference. A link preserves dates, subject to the reader's channel access. It freezes neither the figures nor the saved comparison switch.
4. **Name what is pinned.** Show a complete month with its year, a complete year by number, otherwise both dates in the closed field. Give a matching shortcut its check by dates, even if picked in the Calendar. When another day arrives the saved 1 to 12 December stays put, Custom range holds those dates, and pressing the December cell again takes in the new day.
5. **Keep grouping and age independent.** `chart-grouping.ts` offers Day from 1 day, Week from 14, Month from 60 and Quarter from 180. Count the actual days after clipping. Fall back to the largest offered grouping and retain the saved choice for a longer range. Keep the partial labels on the first and last groups and the same grouping in the numbers table. With Day alone the control can stay hidden. `rangeReachesLastProcessedDay` shows the bar's processed line for a custom end at the bound, even for a complete month ending there. An older end hides it. Where the line cannot fit, keep the info button and accessible text. These bar rules apply where the processed line is enabled, on the channel screen and video detail. Audience currently omits that line. The open picker gives the bound on all three screens once known. Keep each metric's own coverage notes.

## What November compares to

**Keep one meaning for an Earlier range.** Given N days, count back N from the first day and finish the day before it. Two creators opening the same dates through different controls should see the same Change. Keep the day count from `changeSwitchNameOf`, singular for one day. Put the exact earlier dates under it as a description, visible before the creator turns it on. Carry the same dates into the chart and spoken explanation.

| Choice        | Recommended switch, draft        | Earlier dates, draft           | Calendar alternative, draft              |
| ------------- | -------------------------------- | ------------------------------ | ---------------------------------------- |
| Dec, 1 to 12  | Compare to the previous 12 days  | 19 to 30 November 2026         | Compare to 1 to 12 November 2026         |
| November 2026 | Compare to the previous 30 days  | 2 to 31 October 2026           | Compare to October 2026                  |
| 2026 to date  | Compare to the previous 346 days | 20 January to 31 December 2025 | Compare to 1 January to 12 December 2025 |
| 2025          | Compare to the previous 365 days | 2 January to 31 December 2024  | Compare to 2024                          |

For the example ending 12 December 2026, Last 12 months gives “Compare to the previous 365 days” with 13 December 2024 to 12 December 2025. Last 24 months gives “Compare to the previous 730 days” with 14 December 2022 to 12 December 2024. Choosing 2024 gives “Compare to the previous 366 days” with 31 December 2022 to 31 December 2023. The calendar alternative for 2024 would read “Compare to 2023”.

**The case for the calendar alternative** is strong for accounts and seasonality. It includes all of October and all of leap year 2024. For a period to date, match its elapsed dates in the previous month or year, stopping at that period's last day when the date is missing. Never set twelve days against a whole month. Under the recommended rule, even March 2024 reaches back into January, from 30 January to 29 February. The day-count comparison answers a question about equal time. It cannot stand in for a monthly statement or year-over-year comparison.

Three things tip the choice here.

- A channel with 100 views every day has 3,000 in November and 3,100 in October. Comparing totals shows 100 fewer for the same daily audience. The preceding 30 days give 3,000. Keep the raw figures and avoid an extra calculated rate.
- `earlierRangeOf` and `earlierPlanOf` already give the cards and charts one span. `earlierPointsOf` lays day one on day one and groups by the chosen period boundaries. An extra 31st day would fall off the line while still counting on the card. `earlierHistoryDaysOf` also matches by day position for lagging impressions and CTR. Calendar comparisons need a rule for unmatched days, leap days, grouped points and coverage before a label can promise them.
- A distinct calendar comparison for shortcuts alone would need to survive in the address. Inferring it from the dates would silently change existing custom links. If the creator needs both questions answered, make calendar comparison an explicit choice in a separate design.

Keep comparison off Lifetime and windows after publish. With the saved switch off, skip the earlier reads. Where the earlier range begins before creation, keep the whole-or-nothing refusal and the existing “Too new” treatment. The five-day example needs 3 to 7 December, all before creation. Never invent zeroes, shorten just the earlier range or substitute another channel. A failed earlier read leaves the selected figures usable. A gap in stored history still gets its own treatment.

## Against ADR 0011 and ADR 0017

[ADR 0011](../adr/0011-no-attention-tricks-and-the-benchmark-rule.md) keeps the benchmark on the creator's own channel. The check mark identifies the selected range. The accent never says a change is good. No winning month, ranks, streaks, coloured gains or calls to check again.

[ADR 0017](../adr/0017-a-fresh-number-must-serve-a-decision.md) asks for a decision, a documented source under the creator's grant and the age of the figures. The table names the decisions. All three designs reuse the same authorised reports and processed bound. Opening or browsing reads no metrics. No estimates, live counter, new collection or refresh loop. The creator can go straight to the month that matters for the next upload.

## For the spec

1. Check finding November, returning to Last 28 days and finding Publish day on a short phone. Check the calendar year buttons against the arrows that only browse.
2. Verify fixed and rolling links across New Year, leap day, a change of channel and a bookmark carrying `last365`. Check the same dates on every screen. The prototype exercises local examples only.
3. Confirm the leap-day boundary in “How the rolling months work”.
4. Confirm equal days with the dates shown, or take on calendar comparisons. Ask what November should show for a steady 100 views a day before showing the examples.
5. Review all draft copy word for word, including “Recent”, “From 13 Dec 2025”, “From 13 Dec 2024”, “1 to 12”, “All of 2025”, “Part of 2022”, “After publish”, “Day one is the day each video was published.”, “Close date range”, “Back to date ranges”, “Previous year”, “Next year” and “Pick an end day.” “Part of 2022” names the shown year's button when the channel starts within that year, with the actual dates under it. Read abbreviated months as full months with the year. Keep the existing names for Last 7 days, Last 28 days and Last 90 days, Lifetime, Custom range, Apply, the five windows after publish and the Change switch's approved names.

## Sources

All read on 2026-12-14. Dates below are the update marks shown with the material where available.

- [YouTube Help, Learn how to use Advanced Mode for analytics reports](https://support.google.com/youtube/answer/9717005?hl=en), the overview and the date and comparison controls.
- [Shopify Help Center, Using the Analytics overview dashboard](https://help.shopify.com/en/manual/reports-and-analytics/shopify-reports/overview-dashboard/using-the-overview-dashboard), especially Mobile and Adjust the date range.
- [Adobe Analytics, Date ranges overview](https://experienceleague.adobe.com/en/docs/analytics/analyze/analysis-workspace/components/calendar-date-ranges/calendar), 2026-09-28, the default ranges table.
- [Plausible, Keyboard shortcuts](https://plausible.io/docs/keyboard-shortcuts), 2026-05-26, and [Compare your stats over time](https://plausible.io/docs/compare-stats), 2026-12-08.
- [Matomo, Compare date ranges](https://matomo.org/faq/reporting-tools/compare-date-ranges/) and [Google Analytics, Change and compare date ranges in reports](https://support.google.com/analytics/answer/13412290?hl=en), the definitions of previous period.
- [YouTube Analytics, Dimensions](https://developers.google.com/youtube/analytics/dimensions), [Data model](https://developers.google.com/youtube/analytics/data_model) and [Reports: Query](https://developers.google.com/youtube/analytics/reference/reports/query), reporting days, processing delay, authorisation and the end date.
- [W3C, Modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) and [Date picker dialog example](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/), naming, focus, dismissal and the limits of the example on touch devices.
