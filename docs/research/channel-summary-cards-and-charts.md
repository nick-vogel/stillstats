# The channel summary's cards and charts: pairing, grouping and packing

The question, from stillstats#250, the first child of the chart grouping epic stillstats#246: what pattern should the channel summary use so that every card has a chart, the charts are easier to see, and the summary stops growing taller with each chart added? Origin: Nick's capture of 2026-12-04 on #167, "if there's a card, there needs to be a chart... group charts and include tabs between charts... I'm good with stacked charts, but we're getting a little tall". On 2026-12-05 Nick added that some creators will want revenue and engaged views side by side, and asked for four patterns to be weighed against tabs: a compare metric on one chart, toggles that show more than one chart, small multiples, and an advanced report page. He also asked for YouTube's older analytics as a source.

Read on 2026-12-05 and 2026-12-06. The code named here is `main` at `37b15ae2`. Every source is public and listed at the end with the date mark it carried; YouTube's older help pages were read as archived copies on the Wayback Machine. No Studio or youtube.com page was captured, and no channel's figures appear here. The terms are the glossary's (`CONTEXT.md`): the channel summary, its **Grid**, its **Layout**, a **Card**, **Edit mode**, the **Metric set**. The sources say "dashboard"; this doc uses that word only when quoting them.

## The recommendation

**Each card toggles its own chart, and the charts a creator turns on stack on one x axis, at every screen size.** Nick chose this pattern on 2026-12-06.

- Every metric card's label is a toggle button, pressed while its chart shows, as the cards choose a chart below the stacked-charts breakpoint today, but with more than one pressed at once. The revenue card's RPM line toggles the RPM chart, as it chooses it today.
- The charts shown stack in the fixed chart order, not the order they were pressed, so the same choice always draws the same summary. The first keeps its 10rem and each after it its 6rem, with the upload markers under the first, as the stack draws today.
- A small default, one or two charts, so the summary is short until the creator asks for more. A creator who wants revenue under engaged views presses both cards. The summary grows only by the charts its creator chose.
- The choice is saved as a preference and sits in the address, as the one chart choice does today.
- The stacked-charts breakpoint, `(min-width: 60rem) and (min-height: 45rem)`, retires. The summary has one chart rule from a phone up.
- Every card gets a chart of its own, so views, subscribers gained and average view duration each get one; the Subscribers card's pairing is a spec question.
- No tabs, no compare metric on one chart, no small multiples, no sparklines on the cards, and no stacking of two short cards in a tall card's place. An advanced report page is a different epic, not this one's pattern.

The next section is what YouTube's own analytics did and does. Then the five patterns are weighed (the four Nick named, and tabs), then #250's four questions are answered with the recommendation, then it is checked against ADR 0011 and ADR 0017, then the spec questions and the sources.

## Where the summary stands

- **Cards.** Eight metric cards and the Subscribers card, each 3 rows high and at least 3 columns wide (`packages/api-types/src/layouts.ts`, `cardTypes`). Everything puts them in rows of three, then "Get more views", then the charts and the numbers table, each the full row.
- **Charts.** Six, in this order: engaged views (with views as its second line), watch hours, estimated revenue, RPM, impressions and CTR (`apps/web/src/metric-charts.ts`, `chartCardOrder`). The revenue and RPM charts draw only with revenue on the days, the impressions and CTR charts only with stored history, and each only when its metric is in the metric set.
- **Pairing today.** A card chooses a chart only below the stacked-charts breakpoint (`apps/web/src/chart-choice.ts`): its label becomes a toggle button (`aria-pressed`), one pressed at a time, and the revenue card's RPM line chooses the RPM chart (`Cards.tsx`, `detailChart`). The choice is the `chartCard` preference and the address's `card`. At and above the breakpoint every chart stacks, engaged views at 10rem and each chart under it at 6rem, "so four stacked charts fit the 45rem the query asks" (`app.css`).
- **Gaps.** The views, subscribers gained, average view duration and Subscribers cards choose no chart. The views line rides on the engaged views chart. RPM has a chart and a line on the revenue card, but no card. The daily series carries engaged views, views, watch time, revenue, impressions and CTR; subscribers gained and average view duration need new daily fields.
- **Placement.** One rule, `placementsOf` in `apps/web/src/summary-grid.ts`: the cards flow in the layout's order and a card starts a new row when it does not fit the columns left or when its height differs from the row's. Edit mode's moves run through it ("#129 and #130 move a card by this one rule").

Stacking every chart does not survive the epic. With the three new charts the stack is 10rem plus eight charts at 6rem, about 58rem of plots before gaps, headings and the upload marker row, well past the 45rem the breakpoint assumes.

## What YouTube's analytics did and do

**Classic YouTube Analytics had a compare metric on its line chart.** Its help article, archived in 2014, 2016 and 2019: "Compare metric: Select a second metric for comparison, which will be displayed on the graph." YouTube announced it in 2012: "Compare metrics provides you with more ways to compare trends and patterns across two different metrics." The same chart could also draw up to 25 videos, channels or places as lines ("Multi-line graphs"), and as a stacked area, a pie, a bar chart or a map. With "Show totals" on, "it's not possible to add another metric". The help does not say whether the second metric took its own axis.

**YouTube Studio kept the main view to one metric at a time and moved comparison to Advanced Mode.** Studio's 2019 help: "You can change the metric you're viewing in the chart, such as views or watch time, using the drop down in the top left." The Overview's "key metrics card" shows "watch time, views, and subscriber metrics". Advanced Mode today: "Metrics: Change or add metrics in the chart and table." "Add comparison: Compare different videos, groups, or time periods. Also, select secondary metrics to compare." And "Date range options are reduced on overview pages and fully accessible only in Advanced Mode." The 2020 and 2024 versions of that article list "Select a secondary metric" as a step of their own.

So YouTube's answer to Nick's question is a second metric, offered where the creator goes to dig, not on the first screen. The summary is closer to Studio's Overview than to its Advanced Mode. The toggles recommended here put that choice on the summary without the overlay's cost, below.

## The five patterns

### Toggles: each card adds or removes its chart (recommended)

Google's own analytics use it. Search Console: "You can choose which metrics to display by toggling the appropriate heading above the chart", and more than one at once: "the comparison mode fully supports cases where more than a single metric is selected". The card is the heading; the charts card holds the charts.

It is the layout Few recommends for two metrics a reader wants to compare: "place them in separate graphs, positioned close to one another so that the patterns in each can be compared to one another, but magnitude comparisons will be discouraged." Stacked charts on one x axis with the upload markers' dashed lines on every plot are exactly that: revenue and engaged views, each on its own scale, the same days in the same places.

It is the control the cards already are. A card's label is a toggle button today (`aria-pressed`), and the W3C button pattern fits it: "A two-state button that can be either off (not pressed) or on (pressed)", with the rule that "the label on a toggle does not change when its state changes", which a card's label already keeps. Only the rule that pressing one card unpresses the others goes, as a multi-select toggle group has it: "pressing a button will have no effect on any of the other buttons in the group" (eBay's toggle button group).

It meets "if there's a card, there's a chart" literally: every card has its chart, a press away, and the creator never has to learn a second control. And it answers Nick's height concern by default rather than by rule: the summary is as tall as the charts its creator chose.

Its costs, which the spec settles:

- **A creator can still press every card** and get the full stack. That is their choice, made one press at a time, and it is their summary; a cap would make a card that does not respond. The spec weighs a cap against that.
- **The cards and the charts can sit apart.** In a creator's own layout, or on a phone, the cards can be a screen above the charts card, so a press changes something out of view. Below the breakpoint this is already so. The spec weighs repeating the toggles as a row in the charts card's heading, the same buttons in the same state.
- **The empty state.** With every card unpressed, the charts card needs to say what to press, or keep the last one pressed.

### Tabs between chart groups (rejected)

The W3C pattern: "Tabs are a set of layered sections of content, known as tab panels, that display one panel of content at a time." Five groups (views, watch hours, revenue, reach, subscribers) would hold the height to one group's charts. This doc's first draft recommended it.

It fails Nick's own case. Revenue and engaged views sit in different groups, so a creator comparing them flips between tabs, which is what the sources warn against. NN/g: use tabs "When users don’t need to simultaneously see information presented under different tabs. Otherwise, users must repeatedly switch between tabs to compare or reference information." GOV.UK: "Do not use tabs if your users might need to:" "compare information in different tabs", and "Tabs hide content from users and not everyone will notice them or understand how they work." Tufte, on why adjacency beats sequence: "Unlike relentlessly sequential screens and slides, 500 sparklines on a large piece of paper are adjacent in space rather than stacked in time. By showing vast amounts of data within the eyespan, spatial adjacency assists comparison". Fixed groups decide in advance which comparisons a creator may make; toggles let the creator decide.

A segmented control fails the same way, since it too shows one choice at a time, and it would sit beside "Show numbers as", a control that looks the same and does a different kind of thing.

### A compare metric on one chart (rejected)

Classic YouTube Analytics' pattern: a second metric drawn on the first's plot. Two metrics in different units on one plot need either a second y axis or an indexed scale.

A second axis misleads. Few: "When lines are associated with different quantitative scales, however, their intersection means nothing", and "Today, I can't think of a single case when there isn't a better solution than a graph with a dual-scaled axis." Datawrapper: "The scales of dual axis charts are arbitrary and can therefore (deliberately) mislead readers about the relationship between the two data series." Datawrapper revised its view in July 2026 and now builds dual-axis charts, but keeps the warning: "A general audience is indeed likely to misread dual-axis charts", and "Use dual-axis charts if your audience knows how to read them." Revenue crossing engaged views would look like an event and mean nothing. On a summary built to inform decisions rather than to provoke them, a line crossing that means nothing is the wrong thing to draw.

An indexed scale (each line as a percentage of its first day) makes crossings meaningful, but drops the numbers: "Indexing a chart ignores the absolute values and looks at the relative change", and it "works only for data series with a similar rate of change". A channel's revenue and engaged views on a short range often do not. And #245 puts the earlier range on each chart; two metrics and two earlier ranges make four lines on one plot.

### Small multiples (rejected for the summary)

Every chart drawn small in a compact grid, each opening full size. Tufte's case for it is the case for comparison ("At the heart of quantitative reasoning is a single question: Compared to what?", Envisioning Information, p. 67), and it shows every metric at once at a fixed height on a wide screen: nine charts in rows of three at 6rem is about 20rem.

Four things weigh against it here:

- **The panels cannot share a scale.** Views, watch hours, revenue and CTR are different units. Wilke: "it is important that each panel uses the same axis ranges and scalings. The human mind expects this to be the case. When it is not, there is a good chance that a reader will mis-interpret what the figure shows." Datawrapper: "Readers might not check the y-axes of the different panels and assume they all share one".
- **A phone undoes it.** In the grid's one column, nine panels stack to the full height again. Datawrapper: "check your chart on mobile screens: Does it take long to scroll through all the panels? Then you might still have too many."
- **A third of the row is narrow** for a hover card, the upload markers and #245's earlier-range line.
- **How many panels**: "Probably fewer than you initially plan."

Toggles give the comparison small multiples are for, at full size, for the charts the creator picked.

### An advanced report page (a separate epic, not this one)

A page of its own, as Studio's Advanced Mode and Google Analytics' Explorations are, where a creator builds any comparison: any metrics, overlaid or stacked, saved as a view. Google Analytics splits them for this reason: "The default reports in Google Analytics help you monitor your key business metrics. Explorations gives you access to data and analytical techniques that aren't available in reports." NN/g on why the split works: "Progressive disclosure defers advanced or rarely used features to a secondary screen, making applications easier to learn and less error-prone", and dashboards "are not intended as expansive views of complex data: Their goal is not to facilitate exploration". The app has one already in miniature: the retention comparison page, which draws up to 5 curves on one chart.

It fits ADR 0017 well, since digging happens where a creator goes on purpose. But it answers a different need from #246's, and NN/g's caution applies to the comparison Nick named: "People use all of these features together, with frequent back-and-forth modifications, so they should be on 1 screen." Revenue against engaged views is common enough to belong on the summary, which toggles give. An advanced page would be its own epic, for comparisons the summary cannot hold: one video against another, a metric by traffic source, a saved view. It is not filed here.

## #250's four questions, answered

### 1. Card-to-chart pairing, including a sparkline on each card

**Each card pairs with its own chart, which it toggles.** Engaged views, views, watch hours, average view duration, revenue (and RPM from its line), impressions, CTR and subscribers gained each get one. The views line on the engaged views chart then repeats the views chart; whether it stays is a spec question.

The Subscribers card has no daily series of its own. A chart of the total would be built backwards from a number YouTube rounds to three significant figures and that is stored nowhere (ADR 0006, the glossary's **Subscriber total**), and a line of the total climbing is the number a creator checks to watch it move, which ADR 0017 keeps out unless it serves a decision. The spec chooses between the Subscribers card toggling the subscribers gained chart with that card, or a net chart of subscribers gained less lost.

**Rejected: a sparkline on each card.** Tufte defines one as "a small intense, simple, word-sized graphic with typographic resolution", and its strength is "Placed in the relevant context, a single number gains meaning." Here:

- **It has no scale.** "Lacking a scale of measurement, this free-floating line is dequantified." A sparkline scales to its own lowest and highest day, so a flat channel's small wobble draws as a cliff. On a card that is a growth alert by another route, which ADR 0011 refuses. Drawn from zero instead, it shows a near-flat line on most channels, which carries nothing.
- **It costs the height #244 wins back.** #244 makes a card as tall as its lines, and #245 puts a comparison line on most cards. A sparkline is another line on every card, the tallest kind.
- **It drops what the charts carry.** No hover card, no upload markers, no running total, no earlier range. It is a weaker second chart of a metric whose full chart is a press away.
- **It needs a text alternative per card**, which is the card's number and #245's comparison again.

#245's comparison already answers the sparkline's question, "is this up or down against before", as a plain number with no colour.

**Rejected: a chart card per group in the grid**, which pairs by position in the layout. Everything would hold several chart cards stacked, which is today's stack again, and a creator who removes one loses a chart that a card still names.

### 2. Tabs, a segmented control, or stacking

**Stacking, of the charts the creator turns on.** Tabs and a segmented control show one choice at a time and so fail the comparison Nick named (above). Stacking every chart is the growth #246 exists to stop. Stacking what the creator chose keeps stacking's strength, adjacency on one x axis, and drops its cost.

### 3. How many charts at once, at each screen size

**As many as the creator turns on, at every size, from a small default.** One rule from a phone up, so `stackedChartsQuery` and the placeholder's stacked-only places (`app.css`) retire, and the placeholder no longer guesses which rule applies; it reads the saved choice, which it already has before the numbers land.

The default is the spec's to set. Few's definition of the form argues for a short one, "arranged on a single screen so the information can be monitored at a glance", as does NN/g's "at-a-glance, single-screen view". Engaged views alone, the primary chart today at 10rem, keeps the summary's cards and its first chart on one laptop screen after #244.

**Rejected: two charts side by side on a very wide screen.** The charts card's width is the creator's choice in the layout (6 to 12 columns), so a side-by-side rule would read the card's width, not the screen's. It can come later as a container query; nothing here blocks it.

### 4. Two short cards stacked in a tall card's place

**No.** The placement rule stays one rule, and a creator who wants a denser row sets short cards to 3 columns, four to a row, which the rule already allows.

The heights, from `app.css` at `37b15ae2` (padding 2rem, border 2px, the label 0.875rem at 1.6, the gaps 0.25rem, the number 1.75rem at 1.2, each smaller line 0.9375rem at 1.4), with #244's rule that a card is as tall as its lines. These are worked from the stylesheet, not measured in a browser:

| Card                                                        | Without a comparison | With #245's comparison line |
| ----------------------------------------------------------- | -------------------- | --------------------------- |
| A short card (label and number)                             | about 5.9rem         | about 7.4rem                |
| A tall card (engaged views: number, views line, ratio line) | about 9.0rem         | about 10.6rem               |
| Two short cards stacked, with the 1rem gap                  | about 12.8rem        | about 15.9rem               |

Two short cards stacked are taller than the tall card they would sit beside, with or without comparisons, so the row grows by about 4 to 5rem. The packing saves a column and spends a row. With comparisons on by default, most cards carry a second line on most ranges, so the short card the packing needs is the rare case.

The cost to the rule is real as well:

- **The packing would change with the range.** A card is short on Lifetime and Since publish, where #245 shows no comparison, and taller on every other range, so a packing that depends on height would rearrange the summary when the creator changes the range, the movement #244 removes.
- **Edit mode would stop being predictable.** A move "to the next place" would land beside a card or under it depending on its neighbours' heights, and a drag would pair or unpair cards the creator did not touch.
- **The placeholder would have to guess heights** before the numbers land, and a wrong guess moves the page.
- **Order.** CSS's own dense packing is ruled out as such: MDN says it "may cause items to appear out-of-order", and the Grid spec says authors "must use order and the grid-placement properties only for visual, not logical, reordering", which keeps focus and reading order (WCAG 2.4.3 and 1.3.2) with the layout's order. A packing done in `placementsOf` could keep that order, but the three costs above stand.

## Against ADR 0011 and ADR 0017

- **No attention tricks (ADR 0011).** A pressed card carries no badge, dot or count, and nothing marks a chart as changed since the last visit. The compare metric's meaningless crossings and the sparkline's own-range scale are rejected partly because each turns a small change into something that looks like an event. #245's comparison stays a plain number with no colour.
- **A fresh number must serve a decision (ADR 0017).** No fresher figure is added: every chart draws the processed days the summary already reads. The Subscribers card does not get a line of the total rising.
- **The creator's own past.** Every chart is the channel against itself. Nothing here compares with another channel.

## For the spec

`/to-spec` for #246 settles these, none of which changes the pattern:

1. **The default charts**, and whether Revenue only's default is its revenue chart.
2. **A cap** on charts shown at once, or none.
3. **A row of the same toggles in the charts card's heading**, for a layout or a phone where the cards sit out of view.
4. **The empty state**, with every card unpressed.
5. **The views line.** With views on its own chart, whether the engaged views chart keeps its second line and its approved heading, "Engaged views and views". #245's earlier-range line is a second line on every chart, so a chart with two metrics would carry four.
6. **The Subscribers card's chart**: subscribers gained with that card, or a net chart that adds `subscribersLost` (ranked first in `docs/research/youtube-analytics-metrics-and-dimensions.md`).
7. **Average view duration in Running total mode.** An average does not add up across days. The RPM chart shows the RPM to date there; whether average view duration does the same (minutes watched over views to date, simple arithmetic under ADR 0013) or keeps its daily line.
8. **The saved choice.** The `chartCard` preference and the address's `card` hold one chart today; they become a set, which needs a reader for the stored single value.
9. **The new daily fields.** Subscribers gained and average view duration by day, each with a live check of the query shape before it is built, as the metrics doc asks of every new metric.
10. **The glossary**: the toggle rule on **Card**, and the charts card's place in it.

## Sources

YouTube's analytics:

- YouTube Help, "YouTube Analytics basics", https://support.google.com/youtube/answer/1714323, read as Wayback snapshots of 2014-12-24 (http://web.archive.org/web/20141224074517/https://support.google.com/youtube/answer/1714323), 2016-10-23 (http://web.archive.org/web/20161023020724/https://support.google.com/youtube/answer/1714323) and 2019-01-04, then titled "YouTube Analytics basics for Creator Studio Classic" (http://web.archive.org/web/20190104024723/https://support.google.com/youtube/answer/1714323). "Compare metric: Select a second metric for comparison, which will be displayed on the graph." "Multi-line graphs allow you to compare the performance of up to 25 videos, channels or geographies over a specific time period". With "Show totals" on, "it's not possible to add another metric." The live URL now opens "Get started with YouTube Insights".
- YouTube Official Blog, "YouTube Analytics now includes Time Watched, Annotation reporting, and more", Oct 11, 2012, https://blog.youtube/news-and-events/youtube-analytics-now-includes-time_11/. "Compare metrics provides you with more ways to compare trends and patterns across two different metrics."
- YouTube Help, "YouTube Studio beta analytics basics", https://support.google.com/youtube/answer/9002587, Wayback snapshot of 2019-08-24 (http://web.archive.org/web/20190824000609/https://support.google.com/youtube/answer/9002587). "You can change the metric you're viewing in the chart, such as views or watch time, using the drop down in the top left."
- YouTube Help, "Get an overview of channel performance", https://support.google.com/youtube/answer/9314414, Wayback snapshot of 2019-10-17 (http://web.archive.org/web/20191017231837/https://support.google.com/youtube/answer/9314414). "The key metrics card on the Overview tab shows your overall performance with watch time, views, and subscriber metrics".
- YouTube Help, "Learn how to use Advanced Mode for analytics reports", https://support.google.com/youtube/answer/9717005, read live on 2026-12-06, no date mark. "Metrics: Change or add metrics in the chart and table." "Add comparison: Compare different videos, groups, or time periods. Also, select secondary metrics to compare." "Date range options are reduced on overview pages and fully accessible only in Advanced Mode." Its 2020-11-10 snapshot (http://web.archive.org/web/20201110035156/https://support.google.com/youtube/answer/9717005), then "Learn how to use expanded analytics reports", lists "4. Select a secondary metric".

Patterns and their evidence:

- Google Search Console Help, "Performance report (Search results)", https://support.google.com/webmasters/answer/7576553, no date mark. "You can choose which metrics to display by toggling the appropriate heading above the chart."
- Google Search Central Blog, "Improved data filtering and comparison on Performance reports", April 7, 2021, https://developers.google.com/search/blog/2021/04/performance-report-data-filtering. "the comparison mode fully supports cases where more than a single metric is selected".
- W3C WAI-ARIA Authoring Practices, "Button Pattern", https://www.w3.org/WAI/ARIA/apg/patterns/button/, no date mark. "Toggle button: A two-state button that can be either off (not pressed) or on (pressed)." "it is critical the label on a toggle does not change when its state changes."
- eBay Evo, "Toggle Button Group Accessibility", https://opensource.ebay.com/evo-web/components/toggle-button-group/accessibility, no date mark. "In a multi select toggle group, pressing a button will have no effect on any of the other buttons in the group."
- W3C WAI-ARIA Authoring Practices, "Tabs Pattern", https://www.w3.org/WAI/ARIA/apg/patterns/tabs/, no date mark. "Tabs are a set of layered sections of content, known as tab panels, that display one panel of content at a time."
- Nielsen Norman Group, "Tabs, Used Right", https://www.nngroup.com/articles/tabs-used-right/, "August 2, 2024 · Last reviewed Sep. 2, 2026". "When users don’t need to simultaneously see information presented under different tabs". "Otherwise, users must repeatedly switch between tabs to compare or reference information."
- GOV.UK Design System, "Tabs", https://design-system.service.gov.uk/components/tabs/, newest change "Aug 2024". "Tabs hide content from users and not everyone will notice them or understand how they work." "Do not use tabs if your users might need to:" "compare information in different tabs".
- Stephen Few, "Dual-Scaled Axes in Graphs: Are They Ever the Best Solution?", Visual Business Intelligence Newsletter, March 2008, https://www.perceptualedge.com/articles/visual_business_intelligence/dual-scaled_axes.pdf. "Today, I can't think of a single case when there isn't a better solution than a graph with a dual-scaled axis." "When lines are associated with different quantitative scales, however, their intersection means nothing." His alternative: "place them in separate graphs, positioned close to one another so that the patterns in each can be compared to one another, but magnitude comparisons will be discouraged."
- Lisa Charlotte Muth, "Why not to use two axes, and what to use instead", Datawrapper, May 8, 2018, with a note of July 2026, https://www.datawrapper.de/blog/dualaxis. "The scales of dual axis charts are arbitrary and can therefore (deliberately) mislead readers about the relationship between the two data series." The 2026 note: "A general audience is indeed likely to misread dual-axis charts". On indexed charts, "This approach works only for data series with a similar rate of change, though."
- Lisa Charlotte Muth, "What to consider when creating dual-axis charts", Datawrapper, July 23, 2026, https://www.datawrapper.de/blog/dual-axis-charts-guide. "Use dual-axis charts if your audience knows how to read them."
- Lisa Charlotte Muth, "When marrying in Wyoming, buy a car: Indexed charts, explained", Datawrapper, May 10, 2018, https://www.datawrapper.de/blog/weeklychart-indexcharts. "Indexing a chart ignores the absolute values and looks at the relative change."
- Wikipedia, "Small multiple", https://en.wikipedia.org/wiki/Small_multiple, quoting Edward Tufte, Envisioning Information (Graphics Press, 1990), p. 67: "At the heart of quantitative reasoning is a single question: Compared to what?" The quote was not found on Tufte's own site; the book is the source.
- Edward Tufte, "Sparkline theory and practice", https://www.edwardtufte.com/notebook/sparkline-theory-and-practice-edward-tufte/, "May 27, 2004". "A sparkline is a small intense, simple, word-sized graphic with typographic resolution." "Lacking a scale of measurement, this free-floating line is dequantified." "Placed in the relevant context, a single number gains meaning." "Unlike relentlessly sequential screens and slides, 500 sparklines on a large piece of paper are adjacent in space rather than stacked in time. By showing vast amounts of data within the eyespan, spatial adjacency assists comparison".
- Lisa Charlotte Muth, "What to consider when creating small multiple line charts", Datawrapper, Feb 7, 2024, https://www.datawrapper.de/blog/what-to-consider-when-creating-small-multiple-line-charts. "Readers might not check the y-axes of the different panels and assume they all share one, giving them false insights about your data." "Probably fewer than you initially plan." "Also check your chart on mobile screens: Does it take long to scroll through all the panels? Then you might still have too many."
- Claus O. Wilke, Fundamentals of Data Visualization (2019), ch. 21 "Multi-panel figures", https://clauswilke.com/dataviz/multi-panel-figures.html. "it is important that each panel uses the same axis ranges and scalings. The human mind expects this to be the case. When it is not, there is a good chance that a reader will mis-interpret what the figure shows."
- Google Analytics Help, "Get started with Explorations", https://support.google.com/analytics/answer/7579450, no date mark. "The default reports in Google Analytics help you monitor your key business metrics. Explorations gives you access to data and analytical techniques that aren't available in reports."
- Nielsen Norman Group, "Progressive Disclosure", Jakob Nielsen, Dec 3, 2006, https://www.nngroup.com/articles/progressive-disclosure/. "Progressive disclosure defers advanced or rarely used features to a secondary screen, making applications easier to learn and less error-prone." "People use all of these features together, with frequent back-and-forth modifications, so they should be on 1 screen."
- Nielsen Norman Group, "Dashboards: Making Charts and Graphs Easier to Understand", Page Laubheimer, June 18, 2017, https://www.nngroup.com/articles/dashboards-preattentive/. Dashboards "are not intended as expansive views of complex data: Their goal is not to facilitate exploration". "Like operational dashboards, analytical dashboards also require an at-a-glance, single-screen view of the data".
- Stephen Few, "Dashboard Confusion", https://www.perceptualedge.com/articles/ie/dashboard_confusion.pdf, the PDF's metadata dated 2008-04-07. "A dashboard is a visual display of the most important information needed to achieve one or more objectives; consolidated and arranged on a single screen so the information can be monitored at a glance."

The grid:

- MDN, "grid-auto-flow", https://developer.mozilla.org/en-US/docs/Web/CSS/grid-auto-flow, "last modified on Aug 11, 2026". Dense packing "may cause items to appear out-of-order, when doing so would fill in holes left by larger items."
- W3C, "CSS Grid Layout Module Level 2", https://www.w3.org/TR/css-grid-2/, Candidate Recommendation Draft, 26 March 2025, section 4 "Reordering and Accessibility". "Authors must use order and the grid-placement properties only for visual, not logical, reordering of content."
- W3C, "Understanding SC 1.3.2: Meaningful Sequence", https://www.w3.org/WAI/WCAG22/Understanding/meaningful-sequence.html, "Updated 16 September 2025", and "Understanding SC 2.4.3: Focus Order", https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html, "Updated 16 November 2026". "authors should generally still make sure that the focus order reinforces the reading order implied by the visual layout".

Read and not cited: Carbon Design System's "Dashboards" page gives no guidance on chart counts or on pairing cards with charts. Apple's segmented control guidelines, Material 3's segmented buttons, Flourish's grid of charts and Observable's facets page returned no readable text. Google Analytics' help describes no two-metric line chart.
