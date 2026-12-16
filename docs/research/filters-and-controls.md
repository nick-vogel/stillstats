# What does 2025 compare to?

A creator choosing next year's series picks 2025. Stillstats offers “Compare to the previous 365 days”. That drops 1 January 2024. Would the creator leave that day out of the year's figures?

Read on 2026-12-16 for [#528](https://github.com/nick-vogel/stillstats/issues/528). The code here is `main` at `aeee7174`. The terms are the [glossary's](../../CONTEXT.md). The examples are made up. All proposed copy, including the examples, mock-ups and spoken names, is draft for Nick's word-for-word approval.

**Fix the comparison range in the current web app.** Choose 2025 and the existing switch should say “Compare to 2024”, with “1 January to 31 December 2024” underneath. The earlier read must include all 366 days. The total, chart, cursor and spoken Change must use the same dates. Keep the [picker](date-range-picker.md) approved in [#493](https://github.com/nick-vogel/stillstats/issues/493) and [#526](https://github.com/nick-vogel/stillstats/issues/526). This changes Decision 1 in #493 and the words that depend on it.

Keep the web controls and layout as they are on desktop and phones. The [three designs](#three-ways-to-put-the-controls-on-the-page) are research for later. Keep the phone version of C as a reference for a possible app.

[Comparison examples](#which-days-count) · [How the figures line up](#the-card-and-the-line-must-agree) · [Decisions](#for-nick) · [Inventory](#where-the-controls-stand)

## Which days count

Use inclusive Pacific reporting days. Here the channel has data through 12 December 2026 and predates every earlier range. Keep the exact dates under the existing switch whether it is on or off. The preference starts on. Use the reader's locale, here en-GB.

| Date range | Earlier range | Switch, draft | Under it, draft |
| --- | --- | --- | --- |
| 2025 | All of the year before | Compare to 2024 | 1 January to 31 December 2024 |
| 2024 | All of 2023 | Compare to 2023 | 1 January to 31 December 2023 |
| November 2026 | All of the month before | Compare to October 2026 | 1 to 31 October 2026 |
| 2026 to date, through 12 Dec | Same end date a year earlier | Compare to 2025 through 12 Dec | 1 January to 12 December 2025 |
| December, 1 to 12 | Same part of the month before | Compare to November’s first 12 days | 1 to 12 November 2026 |
| Last 7 days | Seven days before 6 Dec | Compare to the previous 7 days | 29 November to 5 December 2026 |
| Last 28 days | Four weeks before 15 Nov | Compare to the previous 28 days | 18 October to 14 November 2026 |
| Last 90 days | 90 days before 14 Sept | Compare to the previous 90 days | 16 June to 13 September 2026 |
| Last 365 days, old link | Exactly 365 days before 13 Dec 2025 | Compare to the previous 365 days | 13 December 2024 to 12 December 2025 |
| Last 12 months | 12 months ending the day before the selected start | Compare to the previous 12 months | 13 December 2024 to 12 December 2025 |
| Last 24 months | 24 months ending the day before 13 Dec 2024 | Compare to the previous 24 months | 13 December 2022 to 12 December 2024 |
| Custom, 26 Oct to 4 Nov 2026 | Ten days just before | Compare to the previous 10 days | 16 to 25 October 2026 |
| Custom, 8 Nov 2026 | Day before | Compare to the previous day | 7 November 2026 |
| Lifetime | None before the channel existed | Omit | No earlier read |
| Publish day or first 7, 28, 90 or 365 days | None before a video existed | Omit | Each video starts on its own publish day. Show “4 of 7 days” on an unfinished window. |

**November goes against October.** A creator planning the next upload can ask what changed since the last month, including the 31st. November last year answers a seasonal question and needs another year of history. The cost of whole months is real. At 100 views a day November has 3,000 and October 3,100. The card says “−100 (−3.2%)”. Show “November has 30 days. October has 31. Both totals include every day.” Keep the actual totals. No new daily rate or second date picker. The equal counts on the old rolling link and Last 12 months in this example are a coincidence. Through 28 February 2025 the two choices differ by a day.

### What a link means

1. Read the window first. A rolling choice keeps its unit even if its dates happen to fill a year. For 12 and 24 months apply #493 Decision 2 twice. From each end go back that many months, clamp an absent 29 February to the 28th and start the next day. End the earlier span one day before the selected start. Through 28 February 2025 the selected 12 months start on 29 February 2024. The earlier 12 months run from 1 March 2023 to 28 February 2024. No gap or overlap.
2. For fixed dates I would use the dates alone. Keep `window=custom&from=2025-01-01&to=2025-12-31`. Recognise a complete year or month first. Then a first-of-month start ending within that month as a partial month, then 1 January through a later month in that year as a partial year. January alone uses the month, as the picker removes the duplicate year button. One day on the first of a month therefore goes against the first of the preceding month. For 1 December use “Compare to November’s first day” over “1 November 2026”. All other fixed dates take the preceding equal count.
3. This deliberately changes the earlier figures of existing custom links with those shapes, including a hand-picked 1 to 12 December. It keeps identical dates on the same rule after a reload. Today the address cannot tell how those dates were chosen. The alternative is to add a month or year key for new shortcuts and carry it through the API and every return link. Old links and identical hand-picked dates would then need an explanation for a different Change. I would accept the change and mention it in the release note.
4. A saved 1 to 12 December still ends on the 12th in January. Never decide it was a partial month by comparing it with today's processed bound. Carry both ends through `listWindow`, `listFrom` and `listTo` when Audience or Retention needs a different window. Keep [route.ts](../../apps/web/src/route.ts)'s Last 28 days fallback on an invalid or refused range. Discard open drafts and old bounds on a channel change.

### Where a date or a figure is missing

- **A shorter month or a leap year.** A whole February goes against all of January. March through the 30th goes against 1 to 28 February 2025, or 1 to 29 February 2024. Use the actual last day in the name and description. Through 29 February 2024 the year goes against 1 January to 28 February 2023. A whole 2025 includes all 366 earlier days. Through 1 March 2025 the earlier span includes 29 February 2024. Never carry that day into March.
- **A young channel.** Clip the selected shortcut at creation. Show its actual dates. For 8 to 12 December on a channel created on the 8th, the fixed five days need 3 to 7 December. A clipped rolling day count uses the five days actually shown. With a clipped rolling month span, apply the month rule at that actual start. A creation cut inside a calendar shortcut leaves fixed dates. Classify those dates as above. In all these cases creation prevents a complete comparison. If even one earlier day predates creation, give the intended dates and “Too new”. Skip the earlier read, keep the preference editable and show no earlier line. For a channel opened on 19 August 2024, 2025 still asks for all of 2024. Never pass off August through December as a year.
- **Waiting.** While bounds load, reserve the space and avoid a guessed count. When creation falls after the processed day, show “Waiting for the first day of data”. No dated shortcut, invented one-day figure, comparison switch or earlier request. Keep the chosen window and preference for the next usable answer. A missing creation date alone follows the picker's open lower bound. Use the reported coverage.
- **Incomplete earlier answer.** Leave the selected result usable. A refused read or known incomplete earlier total gives “Unavailable” on affected cards. Missing stored days give “No history”. Omit the affected line or leave a gap for a missing point. Distinguish a processed day with no activity from a day outside coverage. A valid earlier zero still gives the difference and “(–)” for the percent. A missing denominator gives “–” and “No figure for October 2026”. An earlier line can fail independently of an earlier total.
- **Lagging impressions and CTR.** Only for a continuous prefix still being delivered, compare through the matching earlier date and put the shorter dates on those cards and their chart notes. For November held through the 28th, count 1 to 28 October. Once November is complete take all 31 October days. On a history start inside the selection, an internal gap or ended coverage, keep the held-day count and withhold the affected Change if coverage is incomplete. Do not move the other cards' dates. This tightens today's treatment of gaps.
- **Off.** Keep the earlier dates available before a press. Skip earlier reads, drop Change and its line, ignore an old answer arriving late. Lifetime and After publish leave the saved choice alone. Audience, one video, the sponsor report and Retention gain no calendar comparison.

### The card and the line must agree

The [shared day rule](../../packages/api-types/src/days.ts) currently takes only two ends. [The read plan](../../apps/api/src/channel-summary.ts) and [the switch and spoken Change](../../apps/web/src/card-change.ts) use the equal count. [Earlier points](../../apps/web/src/chart-grouping.ts) shift by a constant and slice at the selected length. [Earlier history](../../apps/api/src/channel-history.ts) matches by day position. Changing just the switch would leave a wrong read. Changing just the read would discard 31 October and shift every point after leap day.

Give those callers one answer from the window, fixed dates and channel bounds. It needs the two inclusive spans, the unit used to match points, and the coverage or refusal per metric. Use the same format, currency, consent and RPM choice on both sides. Derive names from that answer, including “2024” in the legend and “12,000 more than 2024” in the spoken Change. Keep each channel total from its own report. Keep CTR in percentage points and average duration in time. Neither takes a percent of a rate.

- **Day.** Match calendar months by day of month, years by month and day. Make room for every date on either side. On 31 October show the earlier point alone and say “31 October 2026. No matching day in November.” On leap day leave the missing side blank and resume with 1 March against 1 March. No zero, interpolation or extra upload marker. For day counts and ordinary custom ranges keep day one on day one. For rolling months pair the months in order and days by number within each pair of partial or full months.
- **Month and Quarter.** Group each calendar span on its own boundaries and pair the corresponding groups. Show both actual intervals and any partial counts in the cursor. For rolling months with a partial edge, align by month offset from the two ends. Keep an unmatched edge if it occurs. An equal-day comparison keeps today's grouping by selected day positions.
- **Week.** Keep Monday to Sunday on each side. Pair the first intersecting weeks, then the second and so on. Label both actual spans, including partial first and last weeks. If one side has an extra week give it its own point. These are weeks in order, with different dates. A creator wanting March 1 against March 1 should choose Day. This choice costs an extra axis position in some ranges.
- **Running total.** Accumulate each side in its own order before pairing. An unmatched date counts exactly once in that side's next total. Leave the other point empty. Keep rates at their own period values, computed from each period's inputs. A running sum of daily rows can still differ from a reported total. The numbers table keeps only the selected periods. The chart's description, cursor and keyboard stops must reach every drawn point, including one at the end of only one line.

## Against ADR 0011 and ADR 0017

[ADR 0011](../adr/0011-no-attention-tricks-and-the-benchmark-rule.md) keeps the comparison on this creator's own channel. The switch chooses whether to see it. The solid and broken lines identify dates. The sign and unit carry the difference, without an arrow or colour that grades it. The only sort arrow belongs to a table heading. Keep the arithmetic of [ADR 0013](../adr/0013-simple-arithmetic-is-not-a-derived-metric.md). Its equal-days example and the glossary's Earlier range and Preference entries would need updating if Nick chooses calendar matching.

[ADR 0017](../adr/0017-a-fresh-number-must-serve-a-decision.md) asks what a creator can still do. October beside November can inform the next upload. The same part of last year can inform how much of a series to commission. The first days of two uploads can inform which one to revisit. Use the same authorised reports, show the processed day where it matters and the read date on each stored curve. No new collection, live counter, forecast or refresh loop.

## For Nick

The web change is confined to comparison. These choices affect which figures a creator sees.

1. **Which month goes beside November?** I recommend all of October. At a steady 100 views a day the difference is 100 fewer, because October has an extra day. November last year would answer a seasonal question.
2. **What should an existing custom link do?** I recommend matching fixed dates by shape. That makes 1 to 12 December compare with 1 to 12 November even when the dates were entered by hand. Other custom spans keep the preceding equal day count. Rolling choices keep their own units.
3. **How should unequal lengths draw?** Keep every real day in its total. Leave the other side blank for an unmatched point. Pair calendar weeks in order and show the actual dates of both. Withhold a comparison when the earlier coverage is incomplete.
4. **Approve the comparison words.** Review the switch names, earlier dates, explanations of gaps and spoken Change in the existing layout. The wider design studies can wait.

### Checks for the comparison fix

- Select 2025. Verify the earlier request begins on 1 January 2024, includes 29 February and ends on 31 December. The daily chart pairs 1 March with 1 March. Check the switch, totals, cursor and spoken dates together.
- Select November. Include 31 October in the earlier total and make that point reachable by keyboard. Repeat with a short February and a year to date that crosses leap day.
- Reopen a saved partial month after the processed day advances. Check Last 28 days, Last 12 months, Last 24 months and a custom span across a month boundary.
- Check a young channel, a missing day of earlier history and a channel awaiting its first processed day. Turn comparison off while an earlier request is in flight. The dates stay visible and the late answer cannot restore Change. Lifetime and After publish still skip the earlier read.

## Where the controls stand

I ran the web build against the browser walk's sample channel in headless Chrome, with the picker, card comparison, chart grouping and chart toggles on together. I used the fake player and local answers for the sponsor report and grants where the walk's stub has none. I read the other branches in the code, including the account actions. No subscription, consent or real channel was touched.

The channel screen is one page. A creator can pass the summary, three rows of cards and several charts on the way to the list. The date field stays in sight. The comparison stays there too, even over the list, whose columns have no Change. At 720 by 450 the sample's Last 28 days bar took about 178 CSS pixels before the table headings. At 375 by 812 it took 257. Format alone took the last row in both.

### The channel screen

| Control today | What moves and how to tell | Where it can mislead |
| --- | --- | --- |
| Date range | Last 28 days by default. Recent, a month or a year applies on press. Check on the pick, name or fixed dates on the field. Changes the cards, charts, numbers table and each video's figures. Resets the list to page 1. | A November report can include a video published in July. The dates count activity, not publication dates. |
| Previous and next year, Custom range, After publish | Arrows browse. Custom opens the Calendar on the applied dates, with month and year navigation, a start, an end, count or error and Apply. After publish shows five immediate choices. Back returns to the action. Close, Escape and outside dismissal leave the report alone. | The picker knows which button was pressed. Both arrive at the summary as two custom dates. With the picker flag off the old select and separate custom button remain. |
| Data through, info button | At the processed end the date and delay note go beside the field. Older fixed ends lose the line. When space runs out the text stays available to a screen reader and the button stays visible. | A phone can lose the only visible explanation of why the last few days are missing. |
| Change switch | Checked by default. Saves one preference across channels. On a calendar window it adds Change to eligible cards and, with grouping and chart toggles, the earlier line to supported charts. Exact earlier dates stay under the name when off. | It looks like a checkbox. The count names the earlier days everywhere, even for a whole year. It changes neither table, the Subscriber total nor the list. |
| Format | All, Videos, Shorts or Live. A filled radio segment selects one format for the summary, markers and list, back to page 1. | A channel's Subscriber total stays the channel's. Net subscribers can use the whole channel's gains and losses. Revenue with no format stays separate. |
| Metric card, RPM line, chart heading buttons | With chart toggles on, a pressed heading or outlined card shows a chart. A second press hides it. Several can show, in layout order. The fallback can be pressed and unavailable. Edit mode, a missing charts card or a message in place of a figure takes away the card action. | Up to ten more buttons repeat the card choices. Subscribers opens net subscribers. Engaged views can draw views too. A chart can still be available at the heading where its card has no action. |
| Group by | Day, Week, Month, Quarter at 1, 14, 60, 180 actual days. Filled segment. Changes chart points and numbers rows together. Only Day hides the control. A shorter range uses the largest available fallback and keeps the saved choice. | It sits by the chart even when the table is far away. A partial week retains its Monday and day count. |
| Daily, Running total | Two pressed-state buttons under the spoken name “Show numbers as”. Counts and amounts accumulate. With grouping enabled, RPM, CTR and average view duration keep each point's rate. Hide the pair when nothing drawn can change. | Two buttons for one choice, beside a radio group for one choice. “Daily” can describe a chart with four quarterly points. Table rows never accumulate. |
| Chart cursor, upload markers, notes | Point, tap or use the slider keys to read the stack. Marker shapes or a count open the upload links. Arrow keys move between markers. A press pins the note, Escape dismisses it. Info buttons explain coverage, revenue and delays. | A marker opens a video. A card changes a chart. A note explains a number. All three can sit beside the same figure. |
| Numbers table | Heading buttons sort the displayed periods locally. Direction mark, `aria-sort` and a spoken announcement. The total stays last. Show or hide revenue sources expands Ads, YouTube Premium and Other. | The sort belongs here. The revenue sources choice is saved and shared with other numbers tables and the video list. |
| Publish day, First 7, 28, 90 or 365 days after publish | The summary gives way to the top ten by publish-day engaged views or a chart of the first ten videos on this page with data. Daily and Running total apply to the chart. Left and right move by day, up and down by video. A line and its row highlight each other. | Sorting or paging the list can change the chart. The newest public uploads' average is a separate sentence. Without engaged views the channel screen’s date picker omits these windows except an active link. |

See [ControlsBar](../../apps/web/src/ControlsBar.tsx), [DateRangePicker](../../apps/web/src/DateRangePicker.tsx), [the bar rules](../../apps/web/src/controls-bar.ts), [ChangeSwitch](../../apps/web/src/ChangeSwitch.tsx), [ChartModes](../../apps/web/src/ChartModes.tsx), [MetricCharts](../../apps/web/src/MetricCharts.tsx) and [LaunchChart](../../apps/web/src/LaunchChart.tsx). With chart toggles off, the older layout stacks on a large screen and offers one chart at a time on smaller screens.

### The video list

| Control today | What moves and how to tell | Where it can mislead |
| --- | --- | --- |
| Sort heading | Published starts newest first. Press a sortable heading to order the list, press again to reverse. The arrow, spoken sort and address follow it. Page 1 on a change. Ties run newest first, then by video ID. | A sideways scroll can hide the arrow. The other two tables sort in place. Retention has a select instead. |
| Traffic source | All sources or one named source in a select. Narrows each video's impressions and CTR and therefore those sorts. | A source looks as though it filters all the views on the page. It leaves the summary and the video's other figures alone. |
| Minimum impressions | Whole number from 1, on Enter or blur. Empty clears it. Invalid text reverts. Filters rows on the chosen source's count. Rows with no reported count stay. | Reverting can look like success. A source or minimum from an old link must still be clearable after a refusal. |
| Show unlisted and private | Off means public only. Checked adds both statuses to the list and upload markers. The list's page and its launch chart follow. | The summary totals stay put. The newest public uploads' average stays public. The Retention picker inherits visibility without a control for it. |
| Columns, revenue sources | Saved switches for Views, Watch hours and Revenue where offered. Revenue carries RPM and its source columns. The separate sources button shares the numbers table's setting. | A narrow list can still show Views with its switch off. Hiding a sorted column can also restore newest first and page 1. Revenue only has no column switches. |
| Videos per page, page links | 10, 25 or 50 in a select, first, previous, next and last where available, with the current page and count. Changing size goes to page 1. | Size is saved and also affects Retention. The page belongs to the address. Today the size comes before the filters. |
| Row, title and thumbnail | A click on the row opens the video in list order. The title is the keyboard link. The marked row connects to the chart after publish. | A row press navigates. A heading press changes the order. Selecting text should do neither. |

The sortable figures are Engaged views, Impressions, CTR, Views, Watch hours, Revenue, Ads, YouTube Premium, Other sources, RPM, Average viewed and Subscribers gained. Title and Format have no sort. The metric set, consent, readable history and visible columns limit the choices. Average viewed leaves after publish. Incomplete history follows complete rows in either direction of an impressions or CTR sort. Missing CTR follows the others. Source and minimum go when the layout has neither impressions nor CTR. Where a channel lacks readable history, leave an applied filter reachable to clear it.

See [VideoList](../../apps/web/src/VideoList.tsx), [column and sort rules](../../apps/web/src/video-list.ts), [the list read](../../apps/api/src/video-list.ts), [SortableHeading](../../apps/web/src/SortableHeading.tsx) and [RevenueSourcesButton](../../apps/web/src/RevenueSourcesButton.tsx).

### Audience, Retention and one video

| Screen and control today | What moves and how to tell | Where it can mislead |
| --- | --- | --- |
| Audience | Date range and Format use the channel controls. Calendar windows and Custom range only. Last 28 days stands in for Lifetime and windows after publish. The picker gives the bound. | The bar omits Data through. Countries, age, gender, devices, operating systems and subscriber split follow Format. US states and cities count all formats. Their info buttons carry that exception. There are no extra filters on those cards. |
| Retention, Videos to compare | Lifetime. Format and Sort change the candidate list, with a selected segment and Newest first, Oldest first, Highest or Lowest average viewed. The pager uses the list's size and visibility. Only videos with a drawable stored curve qualify for the picker. | A changed format leaves the picks in place, even off page. Source and minimum have no part in this read. A sort the picker lacks displays as newest first. |
| Compare retention curves | Check up to five of this channel's videos. Ordered picks live in the address. Legend gives each title and read date or reason for no line. One cursor reads the same share of each video. At five, further boxes disable. Clear all picks returns focus to the picker heading. | Removing just one off-page pick can mean finding its page again. This comparison uses whole-video absolute curves. There is no earlier calendar range. |
| Video detail | Date range, processed note and all windows. The format is fixed. Back to videos and the steppers above and below follow the list's sort, with retry on a failed page. The changed window keeps the page. Watch and edit links leave the app. Sponsor report opens a separate print view. | No Change switch or Group by. The chart selection and mode are shared preferences even here. The available charts differ from the channel's. |
| Video figures and tables | Card and heading toggles, chart cursor, Daily or Running total, sortable daily numbers and shared revenue sources. Since publish sorts finished stages and Lifetime locally by engaged views, views, watch hours or reported revenue. | Since publish keeps the stages even when the field changes. The traffic, reach and subscriber breakdowns have no extra filter. A figure choice in the layout can remove a whole section. |
| Audience retention on one video | The absolute and relative plots share a cursor. Hover or arrow to inspect, click, tap, Enter or Space to seek where available. Player controls move the playhead. A non-embeddable video has a watch link. | Moving through a video is different from moving through reporting days. Retention comparison has no player or relative line. |
| Sponsor report | Back to video, Figures to include checkboxes and Save as PDF. Views, engaged views, watch hours, average duration and percentage, likes, comments, shares, subscribers gained and eligible impressions and CTR. Last checked box disabled. Fixed first 7, 14 and 30 days with partial labels. | One member's choice is saved for the channel's reports. It looks like a choice for one PDF. Revenue never belongs here. |

See [Audience](../../apps/web/src/Audience.tsx), [RetentionComparison](../../apps/web/src/RetentionComparison.tsx), [VideoDetail](../../apps/web/src/VideoDetail.tsx), [AudienceRetention](../../apps/web/src/AudienceRetention.tsx), [SincePublishTable](../../apps/web/src/SincePublishTable.tsx) and [SponsorReport](../../apps/web/src/SponsorReport.tsx).

### Layout, Settings and the rest of the app

| Screen and control today | What moves and how to tell | Where it can mislead |
| --- | --- | --- |
| Sidebar, Menu and account | Current link, collapse or expand, Menu on small screens, channel choice for multiple channels, avatar menu with Settings, Theme radio items, tools, Sign out and version link. Hide Support or Upgrade, close the new release notice or open What's new. | The channel shows a handle and name in the sidebar and a labelled select in Menu. The Settings row opens another menu. Theme checks the same choice as Settings. Hiding an invitation saves a preference. |
| Choose a layout and Layout | Everything, Revenue only, Start blank where offered. Current mark on a built-in or saved choice. Apply with confirmation when replacing cards. Saved layouts also have Rename and Delete. Name, Save and Cancel handle a new name. | The choice changes other screens and every channel for this user. An empty layout can return to the chooser. Reset preferences keeps named layouts. |
| Edit layout | From 48rem. Add card groups available types, disabling held ones. Remove, drag, resize or use arrows to move and Shift with left or right to resize. Focus and spoken position or width follow the card. Audience and Retention switches change screen availability. | The report controls still sit above a second bar. Removing a metric can remove a list sort. The two screen switches are part of the draft. |
| Done and saves | Done applies the current layout. Save layout updates a named source when present. Save as new layout makes a named copy. Saves end editing. Leaving the summary or going below 48rem also ends editing and can save. | Three ways out can look interchangeable. A change of zoom can end an edit. Keep a failed Done draft available to retry. |
| Settings, Account | Currency select, Light, Dark or System segments and a switch to count only ads and YouTube Premium in RPM. Saved immediately. Reset preferences, Sign out and Delete me are actions. | The theme also changes from the account menu. RPM changes figures and sorts across channels. Reset and deletion sit by ordinary actions. |
| Your channels, Pro, Upgrade and Support | Channel links, connect, disconnect, grant revenue consent, pick or unpick a Pro channel. Plan, slots and dates explain availability. Monthly and annual subscription actions, manage billing, add, remove or keep a Block. Removal has channel checks, the required count, confirm and cancel. Tip opens checkout. | A pick affects a channel's access. A subscription action can affect several. Keep confirmations, capacity, dates and errors next to each action. |
| Entry, notices and forms | Sign in, consent and continue, connect, retry, dismiss a notice or toast. Feedback has type radios, text and counter, optional reply checkbox and address, Send and another message after thanks. | A choice in a form waits for submission. A report choice usually takes effect on press. Keep explicit submit and pending states here. |
| Admin | Feedback and Grants links. Only open messages filters the queue. Done changes one message. Page buttons move through results. Grants takes email, Blocks and optional end date, with Grant and removal actions. | Two similar checks filter a list and write a record. Put the filter by the heading and Done on its row. Keep grant changes in a separate form. |

See [App](../../apps/web/src/App.tsx), [Sidebar](../../apps/web/src/Sidebar.tsx), [AccountMenu](../../apps/web/src/AccountMenu.tsx), [LayoutDialog](../../apps/web/src/LayoutDialog.tsx), [EditLayoutBar](../../apps/web/src/EditLayoutBar.tsx), [Settings](../../apps/web/src/Settings.tsx), [Feedback](../../apps/web/src/Feedback.tsx), [AdminFeedback](../../apps/web/src/AdminFeedback.tsx) and [AdminGrants](../../apps/web/src/AdminGrants.tsx). The thumbnail tool and extension are separate products at the ends of links.

## What other analytics products do

**What came just before?** [Matomo](https://matomo.org/faq/reporting-tools/compare-date-ranges/) takes a day back a day and a month back a month. It offers the same time last year separately for a seasonal question. [Google Analytics](https://support.google.com/analytics/answer/13412290?hl=en) distinguishes the preceding dates, a weekday match and the previous year. It puts the unit of the line chart on the chart. A calendar choice can settle the first question here. Last 7 and Last 28 already line up weekdays.

**How much can close up?** [Plausible](https://plausible.io/docs/compare-stats) remembers comparison, carries it through the report and limits chart intervals by range. Its [filter guide](https://plausible.io/docs/filters-segments) describes editable values at the top and individual removal. That works where the whole report changes. In Stillstats a traffic source above the summary would imply the wrong thing. Keep the applied value and a way to clear it beside the result it affects. These are precedents from the published guides. They tell us nothing about how often a creator would open a menu here.

## Three ways to put the controls on the page

These sketches explore the wider brief. None is needed for the comparison fix. The costs and measurements below are here in case the controls come up again.

All three retain Recent beside the year of months, the checked choice, the year arrows, Custom range and After publish. All three keep the phone sheet and scroll its choices between the heading and actions. A single choice applies immediately. Only a draft with two ends needs Apply. None adds a comparison builder.

### A. Controls in place

**Show the few choices that change the report.** Date range first, then the switch with its earlier dates, then Format. Keep the selected format visible all the way to the list. Leave the name and dates in place when the switch turns off. Where an earlier range makes no sense close up the space. A video's bar holds just the date and, when due, Data through.

At 1440 keep the four Format segments. At 720 the same field becomes a labelled select so the three controls share a row. At 375 put Date range beside the select, then the full-width switch. Let a long date take the row and put Format below. Match focus order to the layout. Give Data through its own line when due, with the info button. On one video after publish, keep it only until the processed age exceeds the window. On the channel, each upload has its own age, so keep the line. Extend that rule to Audience. Keep it out of a completed November when the processed day is in December.

**Put the rest by the result.** Keep the card shortcuts. Fold the repeat row of chart buttons into “Charts” with the visible choices named. Open a checklist in place. Put Group by before Show numbers as. Match the first mode to the grouping, “Daily”, “Weekly”, “Monthly” or “Quarterly”, beside “Running total”. Give the table its grouping in its heading. A creator reading quarterly numbers should never have to interpret Daily.

On the list show Traffic source, Minimum impressions and visibility first. Put “Clear source and minimum” beside Videos only when either is set. Then “Columns” with a summary of the optional choices, Videos per page and the current sort where the heading could be out of sight. Keep the headings as the one way to sort the table. On Retention show Format and Sort by the videos, the count and Clear all picks by the picks. In Settings expose Currency, Theme and the RPM switch. In Edit layout replace the report bar with the editing controls and retain the report behind them. Return to the same range on Done.

The cost is a taller bar and two presentations of Format to keep in step. Changing a chart without a usable card, or a column, takes an extra press. The crowded case is a recent range with a long description on a phone. Let the bar scroll away on phones and short screens. On tall desktop screens keep the report row in view and measure its actual height for the list headings. Never pin an open checklist over the rows.

### B. Summaries that open

**Read what is applied, then open it to change it.** Keep the date button in reach. Next to it put “Compared with 2024 · All formats” with a disclosure arrow, spoken as “Report options” and the visible summary. When off, say “Comparison off · All formats”. For a partial period give the actual earlier dates. On a phone stack the summary under the date. Open the same switch, dates and Format inline across the row. A press on the date always goes straight to the approved picker.

Use the same disclosure at each heading. “Chart options” gives the charts and mode, “Video filters” gives the source, minimum and visibility. Columns stays separate. Give Retention the format and order of the candidates, the sponsor report the checked figures, Layout the enabled screens and Settings the currency, theme and RPM basis. Keep direct actions, sort headings, pick boxes, Done, print, submit and confirmations outside the disclosure. A screen with only the date needs no disclosure. Feedback and the controls for inspecting one video are the same in A and B.

The cost is a press each time a closed group needs changing and a second description to keep accurate. Expand in the page so the result stays reachable. An open group can move most of the report below the fold. On a short screen the creator may have to close it to see what changed. A count alone cannot tell the creator which filters are in force.

### C. Chart first

**One report, two widths.** Keep the Stillstats colours, type, wordmark, navigation, saved layouts and approved calendar. Keep the video list on the channel page. A creator at a desk can scan three totals at once. The same three figures stacked on a phone can push the entire chart off the screen. Give the controls the space available in each case.

**At a desk.** Leave Date range at the start of the row. Put “Compare to 2024” beside it with “1 January to 31 December 2024” below. A switch shows whether the earlier figures are in use. Keep all four formats in view at the other end. The date field opens the approved panel directly below it.

In the three-figure example, bring the totals together above the chart. Give the selected figure a line icon and an underline. Give an available figure a plus. Pressing Watch hours adds its chart in the current layout order. Keep the same selection in “Charts”, including any available chart without a card. Keep custom layouts and their sizes. This row illustrates three equal cards, not a new limit on how many a creator can have.

Use the chart heading for the controls that only affect charts and the numbers table. “Monthly” opens the allowed intervals, spoken as “Group by, Monthly”. Keep the “Running total” switch separate so a creator can change the interval without losing the mode. Leave it out where no displayed figure can accumulate. “Charts” opens a short checklist under its button. A creator can read the result while the checklist is open. Close it with Close, Escape or a click outside. Keep the trigger in reach and return focus on keyboard dismissal.

**On a phone or at 200% zoom.** Keep Date range and a labelled Format select together when they fit. Give the comparison its own row on the phone. A tap on the label or the switch toggles Change. The selected figure, difference, two line keys and chart come next. Put the other totals under “Add a chart”. One press adds a chart. Keep the order of several selected charts. Avoid making somebody who came to check Views scroll through all the other totals first.

“Monthly” beside Views opens “Chart options”, spoken as “Chart options, Monthly”. Put the chart checks, Group by and Show numbers as in that order. Say “Quarterly · Running total” on the button when both apply. Keep the same choices across a resize. One video's charts work the same way without Group by. Keep a single choice such as Daily or Running total after publish in view.

| Where | At a desk | On a phone |
| --- | --- | --- |
| Videos | Keep Traffic source, Minimum impressions, visibility and the action to clear source and minimum above the table. Open Columns at its button. Sort on the heading. | Put Filters and Columns by the heading. Keep the source, visibility and minimum in words. Show the sort figure and direction. Put that figure beside every title. Expand the date and impressions row for the remaining figures. Give the disclosure the video's name. |
| Audience | Let the reports span columns with their own coverage labels. | Stack them. Keep Format beside the date. |
| Retention | Give the curve and titles the extra width. Put Format and Sort by the candidate list. | Show the curve, removable picks and read dates before the list. On one video keep the point value with the seek action. |
| Layout and Settings | Move and size cards where the editor already allows it. Keep currency, theme and the RPM switch in view. | Use full rows for layout choices and switches. Keep the current mark. |
| Sponsor report and feedback | Lay the figure checks out in columns. | Let checks and form labels wrap. Keep print and submit in the form. |

**When space runs out.** In the study the chart controls and video list change at 960 CSS pixels. Open Chart options, Filters and Columns from the bottom on phones. At 720 by 450 use a centred dialog with the choices scrolling between the heading and Done. Keep the title, Close and Done clear of the keyboard and the device's bottom inset. Move focus into the sheet. Keep Tab inside it, let Escape close it and return focus to the opener. Choices take effect as today. Done closes the sheet. A typed minimum still needs a valid commit. Keep an invalid entry in view and restore the applied minimum on dismissal. Keep the applied sort, page and filter values across a resize.

**The cost is two presentations of the same choices.** A creator comparing several totals on a phone has farther to travel. Reading the fourth figure on several videos takes several taps. Try sorting by Revenue first so that every row shows the figure of interest. Check the keyboard order again when a select takes over from a group and when the chart controls move into the sheet. A is the smaller change if the totals must come first on every screen.

### How much room they took

The samples use [the app's fonts and tokens](../../packages/visual-system/src/styles.css) and the picker from the sample build. C uses the same brand colours in both themes. These are measured heights of the report controls in CSS pixels, excluding the header and gaps. The zoom check emulates the 720 by 450 CSS viewport of a 1440 by 900 window at 200%.

| Sample | 1440 by 900 | 720 by 450 | 375 by 812 | 360 by 640 |
| --- | ---: | ---: | ---: | ---: |
| A, 2025 | 103 | 99 | 162 | 162 |
| B, 2025, closed | 76 | 76 | 122 | 137 |
| C, 2025 | 104 | 85 | 145 | 145 |
| A, 1 to 12 December | 134 | 136 | 212 | 212 |
| B, 1 to 12 December, closed | 104 | 113 | 169 | 169 |
| C, 1 to 12 December | 140 | 123 | 181 | 194 |
| A, Last 28 days, off | 134 | 136 | 192 | 192 |
| B, Last 28 days, open to turn it off | 263 | 301 | 329 | 329 |
| C, Last 28 days, off | 140 | 123 | 181 | 181 |

**How far down the page is the last month label?** With 2025 selected and three figures, this is the bottom of the chart's date labels from the top of the window, in CSS pixels. On a phone C moves two figures after the chart. At a desk all three figures stay together above it.

| Direction | 1440 by 900 | 720 by 450 | 375 by 812 | 360 by 640 |
| --- | ---: | ---: | ---: | ---: |
| A | 713 | 748 | 1,148 | 1,148 |
| B | 666 | 627 | 925 | 957 |
| C | 714 | 412 | 597 | 558 |

At a desk A and C both fit the chart. In C the interval, running total and chart choices fit on the heading. On the short phone the last label in C has 82 pixels to spare. At 320 by 568 it landed at 521. At 200% zoom it landed at 412 out of 450. The examples use one row of three totals. A larger saved layout may still require scrolling on desktop.

The review shows 23 states per direction at four sizes in light and dark, 552 captures in headless Chrome. A and B scroll to Chart choices and Columns. C opens a checklist at the button on desktop and a sheet on a phone. Layout shows the chooser below 48rem. The picker uses a separate sample with data through 13 October. The checks covered fit, fonts, image dimensions and links. In C I also checked the 2025 switch by touch and Space, opening and closing the sheets and desktop checklists, focus return, Format across a resize and expanding a video row. The month buttons measured 54 pixels high on desktop and 46 on a phone, as in the app. These are static examples with some working controls. Figures, saved changes, live announcements and player actions still need testing in the app. Emulated touch leaves real phone keyboards and safe areas to check.

## What the three directions share

- **One choice.** Name each radio group and select. Keep the value visible when the name is spoken only. One tab stop in a group, arrows change it. Preserve the value and focus when reflow replaces segments with a select. Use labelled groups outside a toolbar. Keep the name of each switch stable across on and off, Space to change it, and the dates as its description. Keep the same input while dates arrive. Give switches a moving thumb, multiple choices a check and actions a verb. Keep a visible focus ring, room for a 44 pixel touch target and a forced-colours state.
- **Several choices.** Card buttons and the Charts checklist share one selection, with the current fallback and layout order. Revenue sources stays one saved choice wherever offered. Show what it affects. In Columns put sources under Revenue and explain a dependent reset. Honour the Views choice at narrow widths as well, subject to the metric set. A hidden sort goes back to newest first with a spoken notice. Keep the sort direction on the heading or in the phone select and announce it once. Let only the labelled table region scroll sideways.
- **Local results.** “Clear source and minimum” does just that, once, at page 1. Keep Format, visibility, columns, sort and date. On an invalid minimum keep the applied value in effect, show “Enter a whole number of 1 or more, or clear the field.” and associate the error with the input. No request per keystroke. Keep a refused filter available to undo. If the controls disappear, return focus to Videos per page. Show “All formats” on US states and Cities whenever the Audience filter differs.
- **Two kinds of retention.** Say “2 of 5 picked”, keep each title and read date visible and add “Remove Folding a paper boat” to the corresponding legend button. Keep the other picks on a sort, page or format change. At five let any checked box clear its pick. Give the new count once. Keep the point keys and player permissions on one video. The optional “Go to 2:00” action in the study repeats the seek at the selected point only for a playable video. Preserve the restrictions on player events in [ADR 0020](../adr/0020-youtube-player-loads-with-the-video-screen.md).
- **What gets saved.** Write dates, format, sort, source, minimum, page and curve picks to the address as today. Chart choice, grouping, mode, size and visibility take an explicit address value before the saved preference. Keep Change, optional columns, revenue sources, layout, theme, currency and RPM basis as preferences. On a failed save restore the previous effective choice and announce it. A channel change starts on page 1 with fresh bounds. Keep Audience's return range, the video stepper's list order and the current route rules for Back and Forward. A screen change must never copy picks to another channel.
- **Which person or channel.** “Done applies this layout to all your channels.” Keep the current mark and distinguish saving a named layout from Done. Below 48rem keep choosing, applying, renaming and deleting layouts available. Keep account changes away from disconnect, payment and deletion. A sponsor report says “Saved for every sponsor report on this channel.” Confirmations and the last checked figure stay. The account menu and Settings show the same theme. Keep form labels, errors and submit actions visible without opening a filter group.
- **Open and close.** Give disclosures a name and expanded state. Keep focus on the opener on expansion, Tab into the contents, Escape back to the opener. In the date picker focus the selected choice, retain Calendar day focus and return from Back to its action. Keep focus inside the modal sheet. Escape and Close restore the trigger. No read or event on browsing or dismissal. Preserve the existing events for a committed change. Keep dates, titles and channel identifiers out of new tracking.

## Sources

Public guides read on 2026-12-16.

- [Matomo, Compare date ranges](https://matomo.org/faq/reporting-tools/compare-date-ranges/), preceding month and seasonal comparisons.
- [Google Analytics, Change and compare date ranges in reports](https://support.google.com/analytics/answer/13412290?hl=en), range choices and chart granularity.
- [Plausible, Compare your stats over time](https://plausible.io/docs/compare-stats) and [Filter and segment your audience](https://plausible.io/docs/filters-segments), saved comparison, intervals, applied values and removal.
- [W3C, Switch](https://www.w3.org/WAI/ARIA/apg/patterns/switch/), [Radio group](https://www.w3.org/WAI/ARIA/apg/patterns/radio/) and [Modal dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/), stable labels, descriptions, focus and keyboard behaviour.
