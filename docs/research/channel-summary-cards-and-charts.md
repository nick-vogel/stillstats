# The channel summary's cards and charts: pairing, grouping and packing

The question, from stillstats#250, the first child of the chart grouping epic stillstats#246: what pattern should the channel summary use so that every card has a chart, the charts sit in groups, and the summary stops growing taller with each chart added? Origin: Nick's capture of 2026-12-04 on #167, "if there's a card, there needs to be a chart... group charts and include tabs between charts... I'm good with stacked charts, but we're getting a little tall".

Read on 2026-12-05. The code named here is `main` at `37b15ae2`. Every source is public and listed at the end with the date mark it carried. No Studio or youtube.com page was captured, and no channel's figures appear here. The terms are the glossary's (`CONTEXT.md`): the channel summary, its **Grid**, its **Layout**, a **Card**, **Edit mode**, the **Metric set**. The sources say "dashboard"; this doc uses that word only when quoting them.

## The recommendation

**The charts card shows one chart group at a time, chosen by tabs, with the group's charts stacked on one x axis, at every screen size.**

- Five groups, each named for the cards it serves: Views (engaged views and views), Watch hours (watch hours and average view duration), Revenue (estimated revenue and RPM), Reach (impressions and CTR) and Subscribers (subscribers gained). The tab labels are proposals and need Nick's approval word for word, as the chart headings did.
- Every metric card and the Subscribers card chooses its group, at every size, as the cards choose one chart below the stacked-charts breakpoint today. The tabs inside the charts card choose the same group. One choice, two ways to make it, saved as the chart choice is today.
- A group shows only when one of its charts is drawn, by the rule `chartsDrawnOf` already applies. With one group drawn, as in Revenue only, there is no tab list, as today there is no choice with fewer than two charts.
- The charts card holds the place of its tallest group, so switching tabs moves nothing below it.
- The stacked-charts breakpoint, `(min-width: 60rem) and (min-height: 45rem)`, retires. The summary has one chart rule from a phone up.
- No sparklines on the cards, and no stacking of two short cards in a tall card's place.

The rest of this doc answers the four questions in #250 in order, then checks the recommendation against ADR 0011 and ADR 0017, lists what the spec still has to settle, and gives the sources.

## Where the summary stands

- **Cards.** Eight metric cards and the Subscribers card, each 3 rows high and at least 3 columns wide (`packages/api-types/src/layouts.ts`, `cardTypes`). Everything puts them in rows of three, then "Get more views", then the charts and the numbers table, each the full row.
- **Charts.** Six, in this order: engaged views (with views as its second line), watch hours, estimated revenue, RPM, impressions and CTR (`apps/web/src/metric-charts.ts`, `chartCardOrder`). The revenue and RPM charts draw only with revenue on the days, the impressions and CTR charts only with stored history, and each only when its metric is in the metric set.
- **Pairing today.** A card chooses a chart only below the stacked-charts breakpoint (`apps/web/src/chart-choice.ts`): its label becomes a pressed or unpressed button, and the revenue card's RPM line chooses the RPM chart (`Cards.tsx`, `detailChart`). The choice is a preference and sits in the address. At and above the breakpoint every chart stacks, engaged views at 10rem and each chart under it at 6rem, "so four stacked charts fit the 45rem the query asks" (`app.css`).
- **Gaps.** The views, subscribers gained, average view duration and Subscribers cards choose no chart. The views line rides on the engaged views chart, so views has a line but no chart of its own to choose. RPM has a chart and a line on the revenue card, but no card. The daily series carries engaged views, views, watch time, revenue, impressions and CTR; subscribers gained and average view duration need new daily fields.
- **Placement.** One rule, `placementsOf` in `apps/web/src/summary-grid.ts`: the cards flow in the layout's order and a card starts a new row when it does not fit the columns left or when its height differs from the row's. Edit mode's moves run through it ("#129 and #130 move a card by this one rule").

Stacking all charts does not survive the epic. With the three new charts (views on its own, average view duration, subscribers gained) the stack is 10rem plus eight charts at 6rem, about 58rem of plots before gaps, headings and the upload marker row, well past the 45rem the breakpoint assumes. That is the growth Nick's capture asks to stop.

## 1. Card-to-chart pairing, and a sparkline on each card

**Recommended: each card pairs with a group, and pressing the card shows that group.** The pairing is the one the summary already uses below the breakpoint, extended to every size and every card. It is the pattern Google uses in Search Console's Performance report: "You can choose which metrics to display by toggling the appropriate heading above the chart." The card is the heading; the chart is in the charts card.

The pairs:

| Card | Group | Charts in the group |
| --- | --- | --- |
| Engaged views | Views | Engaged views (and views, see the spec questions) |
| Views | Views | as above |
| Watch hours | Watch hours | Watch hours, average view duration |
| Average view duration | Watch hours | as above |
| Revenue, and its RPM line | Revenue | Estimated revenue, RPM |
| Impressions | Reach | Impressions, CTR |
| CTR | Reach | as above |
| Subscribers gained | Subscribers | Subscribers gained |
| Subscribers | Subscribers | as above |

Each group holds the charts a creator reads together: CTR means little without the impressions it divides, RPM without the revenue it comes from, average view duration beside the watch hours it explains. GOV.UK's tabs guidance says not to use tabs if users "compare information in different tabs", and NN/g puts tabs where "users don't need to simultaneously see information presented under different tabs". Grouping the pairs a creator compares keeps each comparison inside one tab.

The Subscribers card pairs with subscribers gained, not with a chart of the subscriber total. The total is rounded by YouTube to three significant figures and stored nowhere (ADR 0006, the glossary's **Subscriber total**), so a daily total would be built backwards from a rounded number, and a line of the total climbing is the number a creator checks to watch it move, which ADR 0017 keeps out unless it serves a decision.

**Rejected: a sparkline on each card.** Tufte defines one as "a small intense, simple, word-sized graphic with typographic resolution", and its strength is "Placed in the relevant context, a single number gains meaning." Four things weigh against it here:

- **It has no scale.** "Lacking a scale of measurement, this free-floating line is dequantified." A sparkline scales to its own lowest and highest day, so a flat channel's small wobble draws as a cliff. On a card that is a growth alert by another route, which ADR 0011 refuses. A sparkline drawn from zero avoids that and then shows a near-flat line on most channels, which carries nothing.
- **It costs the height #244 wins back.** #244 makes a card as tall as its lines, and #245 puts a comparison line on most cards. A sparkline is another line on every card, the tallest kind.
- **It drops what the charts carry.** No hover card with the day's figure, no upload markers, no running total mode, no earlier range from #245. A sparkline is a second, weaker chart of a metric that already has a full one a press away.
- **It needs a text alternative per card.** Nine small graphics each need a description of their trend in words, which is the card's number and #245's comparison again.

The card's comparison (#245) already answers the sparkline's question, "is this up or down against before", as a plain number with no colour, and the full chart is one press away.

**Rejected: a chart card per group in the grid.** Each group as its own card in the layout, which the creator places beside its metric cards, pairs by position, which is the layout's native way. It hands the height problem to the creator: Everything would hold five chart cards, stacked, which is today's stack again, and a creator who removes one loses a chart that a card still names.

## 2. Tabs, a segmented control, or stacking

**Recommended: tabs.** The W3C pattern describes exactly this: "Tabs are a set of layered sections of content, known as tab panels, that display one panel of content at a time." A tab list gives the keyboard model a creator expects (the arrow keys move between tabs, and Tab moves on into the panel), and the panel is named by its tab. The pattern recommends "that tabs activate automatically when they receive focus" where the panel shows without delay, which holds here: every group draws from the daily series the summary has already read.

**Rejected: a segmented control.** It switches the same state, but the summary already has one: "Show numbers as" Daily or Running total, drawn as pressed buttons (`ChartModes.tsx`). A second row of pressed buttons beside it would make two controls that look the same and do different kinds of thing, one choosing what is shown and one how it is drawn. A segmented control also carries no panel semantics, so a screen reader hears a set of toggles, not which content they reveal. (Apple's and Material's guidance pages render only with a script and could not be read for this doc, so they are not cited.)

**Rejected: stacking every chart.** It is the only pattern that lets a creator compare any two charts on one screen, which is what tabs give up. It is also the pattern that grows by 6rem with every chart, which is the problem #246 exists to solve, and after this epic it holds nine. The comparisons a creator makes most are kept inside a group, and every plot keeps the upload markers' dashed lines at the same days, so a creator who switches tabs reads the same days in the same places.

GOV.UK's caution stands and the design answers it rather than dismisses it: "Tabs hide content from users and not everyone will notice them or understand how they work." The cards answer that. Every card is a visible way into its chart, so a creator who never notices the tabs still reaches every chart from the number they are looking at.

## 3. How many charts at once, at each screen size

**Recommended: one group at every size, so one or two charts, about 16rem of plot.** The first chart keeps its 10rem, the second its 6rem, and the place does not grow as metrics are added: a new metric joins a group or adds a tab, never a plot under the others.

- **A phone** (the grid's one column). One group, its charts stacked. Five tab labels do not fit one line at 375px, so the tab list wraps to a second line rather than scrolling sideways: a scrolled tab list hides tabs, which is the failure GOV.UK warns of. Reflow (WCAG 1.4.10) holds either way, since nothing needs two-dimensional scrolling.
- **From 40rem**, where the grid has 12 columns. The same. At the full row, as in both built-in layouts, the tab list fits one line from about there; a creator's narrower charts card wraps it as a phone does.
- **A wide and tall screen**, where every chart stacks today. The same. This is the change a creator on a laptop sees: one group in place of the full stack.

That retires `stackedChartsQuery` and the placeholder's stacked-only places (`app.css`), so the summary has one chart rule rather than two, and the placeholder no longer guesses which one applies. Few's definition of the form, "arranged on a single screen so the information can be monitored at a glance", and NN/g's "at-a-glance, single-screen view" both argue for the bounded height: the summary's cards, then one group of charts, fit one laptop screen after #244.

**Rejected: two groups side by side on a very wide screen.** It would bring back a second rule, and the charts card's width is the creator's choice in the layout (6 to 12 columns), so the rule would have to read the card's width, not the screen's. It can come later as a container query if Nick asks for it; nothing in the recommendation blocks it.

**Rejected: keeping the stack on a wide and tall screen and tabs below it.** That is today's two rules with tabs in place of the card choice. It keeps the growth on exactly the screens where Nick saw it.

## 4. Two short cards stacked in a tall card's place

**Recommended: no.** The placement rule stays one rule, and a creator who wants a denser row sets short cards to 3 columns, four to a row, which the rule already allows.

The heights, from `app.css` at `37b15ae2` (padding 2rem, border 2px, the label 0.875rem at 1.6, the gaps 0.25rem, the number 1.75rem at 1.2, each smaller line 0.9375rem at 1.4), with #244's rule that a card is as tall as its lines. These are worked from the stylesheet, not measured in a browser:

| Card | Without a comparison | With #245's comparison line |
| --- | --- | --- |
| A short card (label and number) | about 5.9rem | about 7.4rem |
| A tall card (engaged views: number, views line, ratio line) | about 9.0rem | about 10.6rem |
| Two short cards stacked, with the 1rem gap | about 12.8rem | about 15.9rem |

Two short cards stacked are taller than the tall card they would sit beside, with or without comparisons, so the row grows by about 4 to 5rem. The packing saves a column and spends a row, the opposite of what #246 asks. With comparisons on by default, most cards carry a second line on most ranges, so the short card the packing needs is the rare case.

The cost to the rule is real as well:

- **The packing would change with the range.** A card is short on Lifetime and Since publish, where #245 shows no comparison, and taller on every other range. A packing that depends on height would rearrange the summary when the creator changes the range, which is the movement #244 removes.
- **Edit mode would stop being predictable.** A move "to the next place" would land beside a card or under it depending on its neighbours' heights, and a drag would pair or unpair cards the creator did not touch. The keyboard's one step would mean different things in different rows.
- **The placeholder would have to guess heights** before the numbers land, and a wrong guess moves the page.
- **Order.** CSS's own dense packing is ruled out as such: MDN says it "may cause items to appear out-of-order", and the Grid spec says authors "must use order and the grid-placement properties only for visual, not logical, reordering", which keeps focus and reading order (WCAG 2.4.3 and 1.3.2) with the layout's order. A packing done in `placementsOf` could keep that order, top card then bottom card, but the three costs above stand.

## Against ADR 0011 and ADR 0017

- **No attention tricks (ADR 0011).** The tabs carry no badge, dot or count, and nothing marks a group as changed since the last visit. Switching tabs has no animation beyond what the charts already draw. The sparkline is rejected partly because its own-range scale exaggerates small changes into alerts. #245's comparison stays a plain number with no colour.
- **A fresh number must serve a decision (ADR 0017).** The recommendation adds no fresher figure: every chart draws the processed days the summary already reads. The Subscribers card pairs with subscribers gained, which tells a creator which days and uploads brought subscribers in, rather than a line of the total rising.
- **The creator's own past.** Every chart and comparison is the channel against itself. Nothing here compares with another channel.

## For the spec

`/to-spec` for #246 settles these, none of which changes the pattern:

1. **The views line.** Keep views as the engaged views chart's second line, or give views its own chart in the Views group, so each card has exactly one chart and #245's earlier-range line has room on each. Two lines on one chart plus an earlier range of each makes four lines.
2. **The tab labels**, word for word, with Nick.
3. **A group with one chart.** The Subscribers group draws one chart, and the card holds the tallest group's place. Either its chart fills that place, or the group adds subscribers lost (`subscribersLost`, ranked first in `docs/research/youtube-analytics-metrics-and-dimensions.md`), so subscribers gained less lost shows the net a window brought in.
4. **Average view duration in Running total mode.** An average does not add up across days. The RPM chart shows the RPM to date there; whether average view duration does the same (minutes watched over views to date, simple arithmetic under ADR 0013) or keeps its daily line needs a decision.
5. **The saved choice.** The preference and the address hold a chart card today (`chartCard`). A chart card names its group, so the stored value can stay and the group be read from it, with no migration, or the preference can hold the group. Either way the cards' pressed state follows the group.
6. **The new daily fields.** Subscribers gained and average view duration by day, each with a live check of the query shape before it is built, as the metrics doc asks of every new metric.
7. **Where the tabs sit** relative to "Show numbers as", and the glossary term for a group (this doc says "chart group").

## Sources

- W3C WAI-ARIA Authoring Practices, "Tabs Pattern", https://www.w3.org/WAI/ARIA/apg/patterns/tabs/, no date mark on the page. "Tabs are a set of layered sections of content, known as tab panels, that display one panel of content at a time." "It is recommended that tabs activate automatically when they receive focus".
- Nielsen Norman Group, "Tabs, Used Right", https://www.nngroup.com/articles/tabs-used-right/, "August 2, 2024 · Last reviewed Sep. 2, 2026". Use tabs "When users don’t need to simultaneously see information presented under different tabs". "Otherwise, users must repeatedly switch between tabs to compare or reference information."
- GOV.UK Design System, "Tabs", https://design-system.service.gov.uk/components/tabs/, newest change "Aug 2024". Tabs suit related information if "users will not need to view all the sections at once". "Tabs hide content from users and not everyone will notice them or understand how they work." "Do not use tabs if your users might need to:" "compare information in different tabs".
- Edward Tufte, "Sparkline theory and practice", https://www.edwardtufte.com/notebook/sparkline-theory-and-practice-edward-tufte/, "May 27, 2004". "A sparkline is a small intense, simple, word-sized graphic with typographic resolution." "Lacking a scale of measurement, this free-floating line is dequantified." "Placed in the relevant context, a single number gains meaning."
- Stephen Few, "Dashboard Confusion", https://www.perceptualedge.com/articles/ie/dashboard_confusion.pdf, the PDF's metadata dated 2008-04-07. "A dashboard is a visual display of the most important information needed to achieve one or more objectives; consolidated and arranged on a single screen so the information can be monitored at a glance."
- Nielsen Norman Group, "Dashboards: Making Charts and Graphs Easier to Understand", https://www.nngroup.com/articles/dashboards-preattentive/, "June 18, 2017". "Like operational dashboards, analytical dashboards also require an at-a-glance, single-screen view of the data".
- Google Search Console Help, "Performance report (Search results)", https://support.google.com/webmasters/answer/7576553, no date mark. "You can choose which metrics to display by toggling the appropriate heading above the chart."
- MDN, "grid-auto-flow", https://developer.mozilla.org/en-US/docs/Web/CSS/grid-auto-flow, "last modified on Aug 11, 2026". Dense packing "may cause items to appear out-of-order, when doing so would fill in holes left by larger items."
- W3C, "CSS Grid Layout Module Level 2", https://www.w3.org/TR/css-grid-2/, Candidate Recommendation Draft, 26 March 2025, section 4 "Reordering and Accessibility". "Authors must use order and the grid-placement properties only for visual, not logical, reordering of content."
- W3C, "Understanding SC 1.3.2: Meaningful Sequence", https://www.w3.org/WAI/WCAG22/Understanding/meaningful-sequence.html, "Updated 16 September 2025", and "Understanding SC 2.4.3: Focus Order", https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html, "Updated 16 November 2026". "authors should generally still make sure that the focus order reinforces the reading order implied by the visual layout".
- W3C, "Understanding SC 1.4.10: Reflow", https://www.w3.org/WAI/WCAG22/Understanding/reflow.html. Content reflows "without requiring scrolling in two dimensions".
- Carbon Design System, "Dashboards", https://carbondesignsystem.com/data-visualization/dashboards/, no date mark, read and not cited: it gives no guidance on chart counts or on pairing cards with charts.
- Apple's "Segmented controls" and Material 3's "Segmented button" guidelines render only with a script, returned no text, and are not cited.
