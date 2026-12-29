# Stillstats

Privacy-first YouTube analytics for creators. It shows a creator the numbers that still matter about their own channel, stores only what a feature needs, never sells that data, and shares it only with the services its privacy policy names.

## Language

### People and access

**Creator**:
A person who runs a YouTube channel and uses the product to see that channel's numbers.
_Avoid_: Customer, YouTuber, user (when you mean the creator)

**User**:
A person who signs in to the product. The row-level security tests (`packages/database/test/scopes.test.ts`) hold how a user reaches channels.
_Avoid_: Account

**Channel**:
A YouTube channel connected to the product. The channel is the core unit: every analytics record belongs to exactly one channel.
_Avoid_: Account, property

**Membership**:
The link that gives one user access to one channel, with a role. A creator holds one membership; an agency holds many.
_Avoid_: Seat, access grant

**Agency**:
An organisation whose users hold memberships to several channels they manage for creators.
_Avoid_: MCN, team

**Agency workspace**:
The view where an agency switches between its channels one at a time. It never shows totals across channels.
_Avoid_: Dashboard (for this view), portfolio

**Connection**:
The Google OAuth grant that lets the product read one channel's data on a user's behalf. Revoking it ends the product's right to that channel's data.
_Avoid_: Integration, link

**Revenue consent**:
A separate, opt-in connection step that grants access to a channel's revenue data. `apps/api/src/channel-summary.test.ts`, `apps/api/src/video-revenue.test.ts` and `apps/web/src/app-*.test.ts` hold what a channel without it shows.
_Avoid_: Monetization scope (in product language)

**Consent screen**:
The product's own screen that says what a connection or a revenue consent reads, before the creator continues to Google. The signed-out screen carries the connection's consent text too, because a first visit goes from Google sign-in straight on to the connect consent.
_Avoid_: Google's consent screen (Google's own page, where the creator grants the scopes), permission dialog

**Preference**:
A choice a user saves outside any channel: a display choice, such as the **Layout**, the page size, the chart mode, whether the metric cards show their change against the same number of days just before the range (on by default), the charts' **Grouping** (by day by default), the currency or the theme (Light, Dark or System), the dismissal of the sidebar's support prompt, the dismissal of the sidebar's "Upgrade" item, or the "What's new" marker, the newest app version whose highlights the user has seen. It holds no YouTube data.
_Avoid_: User settings

**Layout**:
What the channel summary holds, and so what the whole app shows: an ordered list of **Cards**, each with its width in columns, the Audience and Retention switches, a format version, and where it came from (a **Built-in layout** or a **Saved layout**). The creator's current layout is a **Preference**, so it belongs to the user, applies to each of the user's channels, and is never in the address. Every user who used Stillstats before layouts got one from their view; a user who joined after has none, and their channel summary shows the first-run choice, "Choose a layout", in its place: Everything and Revenue only, or "Start blank". Every other screen reads Everything until they choose.
_Avoid_: Template, view, dashboard, mode

**Built-in layout**:
A **Layout** the app defines: "Everything", every card, so every metric card and the Subscribers card, with Audience and Retention on, and "Revenue only", the estimated revenue with Audience and Retention off. The creator applies one from the layout dialog, after a confirmation, as it replaces the current layout; with no layout yet, or one with no cards, nothing is replaced and no confirmation is asked. Applying one stores a copy as the current layout, so a later change to its definition moves no creator's cards.
_Avoid_: Default layout (Everything is only the one a reset gives), preset, template

**Saved layout**:
A **Layout** the creator saved under a name they chose, theirs alone, which no other user can read, change or delete. "Reset preferences" keeps them, as they are not **Preferences**.
_Avoid_: Custom layout, preset, template, favourite

**Card**:
One piece of a **Layout** on the channel summary: a metric card, the Subscribers card, the charts, the numbers table, or "Get more views". The Subscribers card shows the channel's **Subscriber total** and its distance to the next **Plaque**, or to 1,000 subscribers below that (ADR 0026). A metric card or the Subscribers card is as tall as the lines its type can show, never as the figures it holds: views, subscribers gained, average view duration, Average viewed and watch hours show a label and a number, so they are short; engaged views keeps its views line and its ratio line, revenue its RPM line, impressions and CTR their "N of M days" line, and the Subscribers card its threshold line, shown or not; and each metric card its **Change** line, where the window and the **Preference** give it one. A line no card of the type ever shows takes no place. The charts, the numbers table and "Get more views" are as tall as what they hold. While the layout holds the charts card and the summary is not in **Edit mode**, a metric card whose chart draws toggles that chart with its label, and the revenue card's RPM line toggles RPM; several can be on at once, and a second press turns one off. A card showing a message in place of its number, such as "No data" on the Subscribers card or the impressions and CTR cards' on a channel with no stored history, is never a toggle; where its chart draws, the charts card's heading still toggles it. The charts card holds the charts its creator turned on, in the order their cards sit in the layout whatever order they were turned on in: each chart takes its card's place, RPM right after revenue, as it lives on the revenue card, and net subscribers at the Subscribers card's. Moving a card in edit mode moves its chart, and the charts card's heading still toggles the charts there. The numbers table's columns follow the same order after the date column, each at its card's place, RPM and then the revenue sources right after revenue, the total row last. The average view duration and Average viewed columns each show only while their chart is shown on the charts card, at their card's place: a row's figure is its chart point's, and the total row YouTube's own for the range, as the card shows it (stillstats#636, stillstats#591). Everything's cards give the fixed chart order: engaged views, watch hours, revenue, RPM, views, subscribers gained, average view duration, Average viewed, impressions, CTR, net subscribers.
_Avoid_: Block (the Pro term), widget, tile

**Grid**:
Where the channel summary draws its **Layout**'s cards: 12 columns on a wide screen, where the cards flow in the layout's order, each at its width, and wrap to a new row when one does not fit; and one column on a phone, in the same order. Each card is its type's height (**Card**). Metric cards and the Subscribers card share rows with each other whatever their heights; "Get more views", the charts and the numbers table never share a row with one of them, and share a row with each other only at one height, as "Get more views" can sit beside charts narrower than the row. A row grows to fit what its cards hold, as the charts' and the numbers table's do.
_Avoid_: Dashboard, canvas, board

**Edit mode**:
The state of the channel summary in which the creator adds, removes, moves and resizes the **Layout**'s **Cards** on the **Grid**, and sets the Audience and Retention switches. `apps/web/src/app-edit-mode.test.ts`, `apps/web/src/layout-edit.ts` and `apps/site/test/screenshot/browser-walk.ts` hold how it starts, moves and resizes cards, and ends.
_Avoid_: Customize mode, design mode, editing the dashboard

**Metric set**:
The metrics the app shows on every screen: the list's columns, a video's detail, the sidebar's figures and the charts. It is read from the metric cards the current **Layout** holds and never stored on its own, so the cards and the set cannot disagree. A screen asks whether a metric is in the set, never which layout is on.
_Avoid_: Visible metrics, metric filter

**View (the preference)**:
The choice between Everything and Revenue only that came before the **Layout**, which replaced it. `ViewPreference` (`packages/api-types/src/preferences.ts`) is deprecated, and its tag says why it is kept and when it goes.
_Avoid_: The plain word "view" where YouTube's views or a screen could be meant

**Feedback message**:
A message a signed-in creator sends to Nick from the web app's "Send feedback" item, which sits beside "Support Stillstats" in the sidebar, or from the popup's "Send feedback" link, which opens the same form: its type (something wrong, an idea, or other), its text, the name of the screen it was sent from (the video list, a video's detail, Audience, the retention comparison, the Year report, Settings, "What's new", the upgrade screen or the extension, for a message from the popup's link, never a path, a channel or a video), the app version, a reply address only when the creator chooses to give one, and the time it was handled. Nick reads every message on the admin feedback screen and marks each one "Done", which sets the time it was handled. It cascades from its user, so "Delete me" removes it, and it is deleted one year after it is handled.
_Avoid_: Ticket, support request, report (the error reports GlitchTip holds)

### Plans

**Free tier**:
Access to a channel's current analytics, including engaged views, with no stored history beyond a short cache.

**Pro**:
The paid tier, sold as "Stillstats Pro" at $7 a month or $70 a year for each Block of 4 channels: access that adds stored history (CTR and impressions first). It was called the Paid tier until 2026-11-19 (creator-analytics#913). Code, database values, API fields and analytics events keep the word `paid`, as the paid Entitlement does.
_Avoid_: Paid tier, premium

**Block**:
4 channel slots of Pro, bought at $7 a month or $70 a year. `packages/database/test/subscriptions.test.ts` holds how a Subscription's Blocks pick channels.
_Avoid_: Seat, bundle

**Entitlement**:
What a channel may use under its current plan.

**Subscription**:
A user's purchase of a number of Blocks of Pro, monthly or annual. It belongs to the user, not to a channel, and only its user starts, changes or cancels it. It keeps its price while it stays active. Before 2026-11-27 it belonged to a channel (ADR 0024).
_Avoid_: Plan (the tier it buys), membership (a different thing), Pro (the tier, not the purchase)

**Pro grant**:
Blocks of Pro given to a user with no purchase, from the admin screen, which fill slots as a Subscription's Blocks do and add to them. A Pro grant is not a Subscription: it has no Stripe customer and no invoice, and never counts as revenue.
_Avoid_: Grant (alone), access grant, comp

**Purge date**:
The day a channel's stored history is deleted: 30 days after the channel stopped being Pro, because its Subscription ended, because its Pro grant ended or was removed, or later because it left its Block. Until then the history stays readable and shows the purge date, and picking the channel again for a live Block before it keeps the history and clears the date.
_Avoid_: Expiry, deletion date

**Free period**:
A time a channel was Free after being Pro: from the moment it left Pro, because its Subscription or Pro grant ended or it left its Block, to the moment it returned. A return to Pro stores no reach report of a Pacific day any part of which falls inside one, so the history has a gap there.
_Avoid_: Lapse, gap (the days the history lacks, not the period)

**Tip**:
A one-time payment of an amount the creator chooses, to support Stillstats. It gives no Entitlement and does not count toward Pro.
_Avoid_: Donation, contribution, supporter

### Data

**Engaged view**:
YouTube's `engagedViews` metric: a view counted under YouTube's previous, stricter methodology. Kept distinct from a view because YouTube aligned public view counting across all formats in August 2026.
_Avoid_: Real view, quality view

**Subscriber total**:
The channel's subscriber count as YouTube's API gives it (`statistics.subscriberCount`), rounded down by YouTube to three significant figures above 1,000. Passed through and stored nowhere: it lives only in the read cache (ADR 0006).
_Avoid_: Subscribers, which is ambiguous with subscribers gained

**Plaque**:
One of the four YouTube Creator Awards: Silver, Gold, Diamond and Red Diamond, at 100,000, 1,000,000, 10,000,000 and 100,000,000 subscribers. From 1,000 subscribers the Subscribers card names the next one the channel has not reached, as a distance from the subscriber total; under 1,000 it names 1,000 subscribers, and from 100,000,000 it names nothing (ADR 0026).
_Avoid_: Milestone, goal, target

**Watch hours**:
YouTube's `estimatedMinutesWatched` metric divided by 60, shown with one decimal in the browser's locale, such as 12.3. Simple arithmetic on the channel's own numbers, not a derived metric (ADR 0013).
_Avoid_: Watch time hours, viewing hours

**Revenue sources**:
The parts of YouTube's estimated revenue (`estimatedRevenue`, in the creator's currency): ads (`estimatedAdRevenue`), YouTube Premium (`estimatedRedPartnerRevenue`), and other sources, the estimated revenue less ads and YouTube Premium, such as channel memberships and Supers. Other sources is simple arithmetic, not a derived metric (ADR 0013). YouTube also ties some revenue to no video or format: the `creatorContentTypeUnspecified` row, with zero views, of a revenue report by `creatorContentType`, which the channel summary carries as the no-format amount. A video's revenue is its own, read with a `video==` filter. The videos' revenue does not add up to the channel's, as YouTube ties some revenue to no video.
_Avoid_: Revenue streams, income

**Currency**:
The creator's preferred currency for revenue, a preference: one of the codes Google's Analytics API documents for its `currency` parameter, USD by default. Every revenue read asks Google for it, and Google converts at its daily exchange rate. The payout currency is in AdSense, which no API exposes, so the app never guesses it.
_Avoid_: Payout currency, local currency

**RPM**:
Estimated revenue per 1,000 engaged views: estimated revenue divided by engaged views, times 1,000, for every format. Simple arithmetic on the channel's own numbers, not a derived metric (ADR 0013).
_Avoid_: CPM, revenue per view

**Authorized data**:
Data about a channel that has a connection to the product. YouTube's term.

**Non-authorized data**:
Public data about a channel that has no connection to the product. YouTube's term. Held for no more than 30 days unless the product is accepted under YouTube's derived-metrics policy.
_Avoid_: Competitor data, public data (as a category name)

**Derived metric**:
A number the product calculates from YouTube data that goes beyond simple arithmetic on one channel's or one video's own numbers, such as a score, a rank or a comparison with other channels. Allowed only after acceptance under YouTube's derived-metrics policy. A sum, a share, a running total or a division such as RPM is not one. Nor is a sort: sorting the channel's own videos by one of their own numbers, or placing one video among the channel's own uploads by such a number, such as the latest video card's "3 of 10 Shorts", is a sort, not a rank or a score (ADR 0013).
_Avoid_: Custom metric, score (unqualified)

**Outlier score**:
A derived metric comparing one video's views to the median of its own channel's recent long-form uploads. Compared only against channels of a similar size.
_Avoid_: Viral score, breakout score

**Retired metric**:
A metric the product deliberately does not offer because it measures something other than how a channel's own viewers respond to its videos, such as tags or SEO scores. Each one is listed in the principles with its reason.
_Avoid_: Unsupported metric

**Export workbook**:
One file with one tab per channel, produced on request for an agency. Channel data is never combined inside the product.
_Avoid_: Report, combined export

**Retention window**:
How long a category of data may exist before the product deletes it.
_Avoid_: Retention (unqualified), audience retention (a different thing)

**Reporting job**:
The YouTube Reporting API job each connected channel has, free or paid, for which YouTube produces the channel's daily reach reports. `apps/worker/test/reach-history.test.ts` holds which channels download them.
_Avoid_: Report job, export

**Calendar window**:
A window of days that ends at the last day Google has processed: the last 7, 28, 90 or 365 days, starting its length before it so each holds its full count of days with numbers, or the last 12 or 24 months, going back 12 or 24 calendar months from that day (using 28 February when that year has no 29 February) and starting on the following day. No calendar window starts before the channel's creation day. The last day Google has processed is the latest day Google answers a row for, or four days before today when that is later: today is the reporting day in Pacific Time, and four days back is the last day surely past Google's 72-hour delay. A custom range is a calendar window too. It lives in the address only (`window=custom&from=…&to=…`) and is never a preference.
_Avoid_: Rolling window

**Earlier range**:
The days a calendar window or a custom range is set against, in Pacific reporting days, by one rule for the API's read and the web's words (`earlierRangeOf` in `packages/api-types/src/earlier-range.ts`): the earlier period that matches the selection (stillstats#533): all of the year before a whole year, all of the month before a whole month, the same days a year earlier for a year to date, the same part of the month before for a part of a month, and the 12 or 24 months before Last 12 or Last 24 months; any other span, the same number of days ending the day before the range starts. `packages/api-types/src/earlier-range.test.ts`, `apps/api/src/channel-summary.test.ts`, `apps/api/src/channel-history.test.ts`, `apps/web/src/earlier-line.test.ts` and `apps/web/src/metric-plot.test.ts` hold when it has numbers and how the charts draw it, and `apps/web/src/change-switch-dates.test.ts` the dates the Change switch gives for it.
_Avoid_: Previous period, comparison range, baseline

**Change**:
A metric card's line under its figure that sets the figure against the **Earlier range**'s: the difference in the card's own unit, then that difference as a percent of the earlier figure, such as "+1,204 (+10.8%)"; on the CTR and Average viewed cards the difference in percentage points alone, never divided by the earlier figure, "+1.0 pt", and on the average view duration card the difference in minutes and seconds, "+0:12", each with no percent; in plain text with no colour, arrow or grade (ADR 0011). It is one of the lines each metric card type declares, so a card holds its place whenever the window has an **Earlier range** and the **Preference** is on, whatever the earlier figures turn out to be, and the summary's placeholder holds the same place. It never wraps.
_Avoid_: Delta, trend, comparison (the **Comparison row** and the **Retention comparison** are other things)

**Window after publish**:
A window that runs from each video's own publish day: the publish day, or the first 7, 28, 90 or 365 days, with the publish day as day 1. Only a video has a publish day. A video whose window Google has not processed to its end is partial and carries the days it has, for example 10 of 28.
_Avoid_: Launch window, first week

**Last processed day**:
The latest day whose numbers Google has processed for a channel: `lastProcessedDay` in the channel summary, video list and video detail answers. The latest video card shows it as "Through 7 Oct", in the browser's locale.
_Avoid_: Freshness (when the API read the numbers from Google, a different thing)

**History start**:
The first day a channel's stored history holds. A calendar window, lifetime or a window after publish that starts before it is partial: it carries the "N of M days" label and a note that gives this day.
_Avoid_: Backfill, first day (unqualified)

**Grouping**:
How the channel summary's charts and its numbers table group a range's days into points: by day, or by Monday-to-Sunday week, calendar month or calendar quarter, every day a Pacific reporting day. A grouped point is the sum of its days, its RPM, CTR and average view duration worked out from the period's own sums, never an average of daily figures, with one exception for Average viewed. The average view duration is the period's minutes watched over its engaged views, a figure Stillstats works out, since YouTube documents no formula for its own and a live read found it within seconds of watch time over engaged views (ADR 0013, stillstats#589). Average viewed uses YouTube's own daily percentage under Day. For a week, month or quarter, Stillstats sums each day's percentage times its engaged views and divides by the period's engaged views, using only the days in the range. On 2026-12-21 Nick approved this weighted average as the one exception to ADR 0013's rule against averaging average view percentage. Stillstats computes the estimate itself, so it is not Google's own figure. Relative retention and every other use of average view percentage stay as YouTube returns them. A period with no engaged views is zero. YouTube documents no formula for a period. The estimate came close to YouTube's figure in a check on one channel on 2026-12-21 (ADR 0013, stillstats#635). A week is named for its Monday, "Week of 30 Nov", with its year only on a range that spans more than one calendar year, "Week of 30 Nov 2025". The x axis, whose labels are read together, gives a week's label its year only on such a range, and only where the year changes from the label before it; a range inside one calendar year shows no year anywhere.
_Avoid_: Bucket, interval, aggregation (the running total is a chart mode, a different thing)

**Running total**:
A chart mode in which each point is the sum of every day of the range up to its day's or its period's end, for the counts and amounts alone: engaged views, views, watch hours, revenue, impressions, subscribers gained and net subscribers. A rate (RPM, CTR, average view duration, Average viewed) keeps its own line in it, each point the same day's or period's own figure the chart draws daily, never a rate to date. So "Show numbers as", the control between Daily and Running total, shows only where a chart shown would change between them (stillstats#391). Its last point can differ from YouTube's own total over the range, which is never a sum of the days.
_Avoid_: Cumulative, to date (a rate to date is what it does not draw)

**Since publish**:
One video's six stages side by side: each window after publish, each the sum of the video's own daily rows from one query, partial as a window after publish is, then its lifetime, YouTube's own total and never a sum. `apps/api/src/video-detail.test.ts` holds how its stages are read.
_Avoid_: Launch stats, milestones

**Sponsor report**:
One video's page made to print for a sponsor, and the read behind it: the video's views, engaged views, watch time, average view duration, average view percentage, likes, comments, shares and subscribers gained over its first 7, 14 and 30 days, the publish day as day 1, each Google's own total up to the last processed day and partial as a window after publish is. Its 14 and 30 days are windows of this read only, never a window after publish. Which figures it shows is the channel's figure choice: a per-channel record any member of the channel writes, read by every sponsor report of the channel. It is not a **Preference**, which belongs to one user and is outside any channel.
_Avoid_: Media kit, export (the export workbook is a different thing)

**Year report**:
One channel's page for a year it has, and the read behind it: each metric's total over the year on a card, its **Change** from the year before, and a bar for each of up to five years, every total YouTube's own, or net subscribers or **RPM** worked out from the year's own totals, and never a sum of days (ADR 0013). RPM counts what the reader's own RPM **Preference** says, alike in every year. While the selected year runs, every year beside it stops on the last processed day's month and day; a past year is whole, beside whole years. It opens on the last processed day's year, or, while that day is in January, on the year that just ended. It takes no window and no format, and each year reads its totals and its revenue in at most one query each. Which metrics it shows is the channel's choice, stored for the channel and shared by its members, always in one fixed order and never empty; a channel that never chose shows the defaults, which are never stored. `packages/api-types/src/year-report.test.ts` holds its days and years, and `apps/api/src/year-report.test.ts` its reads.
_Avoid_: Year in review, annual report

**Year image**:
A picture of one **Year report** that a creator copies, saves or shares, with one to three of its metrics in a size for a chat or a story. Its totals, changes and bars are the report's own, in the order the creator gives them, and the first is the large one. A metric with a year below zero, as net subscribers can have, takes a number line in place of its bars, each year a dot on one scale, and average view percentage takes circles filled to their share of 100%; the page keeps its bars for both. Each earlier year carries its own number, rounded to a whole one from 1,000 up, unless no size that reads fits a bar's, and then no bar has one. The browser draws it from the answer on the page, and nothing of it is sent or stored.
_Avoid_: Share card, export

**Visibility**:
Which of a channel's videos the full video list shows: the public ones only, by default, or the unlisted and private ones too, by each video's privacy status on YouTube. It applies to the full list only. The channel summary's uploads, which the upload markers show, follow it too, while the summary's numbers stay the whole channel's whatever it says.
_Avoid_: Privacy (that word means a single video's status)

**Embeddable**:
Whether a video plays in an embedded player, Google's `status.embeddable` beside its privacy status, true when Google leaves it out. `apps/web/src/video-player.test.ts` holds what a video that is not embeddable shows.

**Made for kids**:
Whether a video is made for kids, Google's `status.madeForKids` beside its privacy status, false when Google leaves it out. A video made for kids sends no player event (Developer Policies III.E.4.j).

**Latest upload**:
The channel's newest upload whose privacy status is public, whatever the visibility setting says (Nick, 2026-10-19). `latestPublicUpload` (`packages/api-types/src/videos.ts`) chooses it at every call site, and says what does not count and which averages count through it. The newest average impressions and CTR is a paid channel's, and `qualifiesForNewestAverage` adds its window rule.
_Avoid_: Latest video card (Studio's card for the newest upload, a different thing)

**Upload marker**:
One mark under the channel summary's charts, on a publish day of the window, at that day's x on every plot, as YouTube Studio marks uploads under its own chart. A single upload's marker holds its format's shape (a play triangle for a video, a tall rectangle for a Short, a dot in a ring for a live stream, a small square for an upload with no format). Uploads on one day share one tile with their count, read as "2 uploads", whose card lists them newest first, each a link to its video's page. A tile's card opens on hover, and a click, a tap or Enter opens it and keeps it open until Escape or a press outside it. Markers whose boxes would overlap at the chart's drawn width join into one tile with their count too, which can cover nearby days, and a resize joins or splits them again. Every plot draws a faint dashed line at each upload day, one for each day a tile covers. When the channel's uploads list is still being read, the summary's numbers and charts show first, with the markers' place held, and the markers draw once the list is in (stillstats#883).
_Avoid_: Pin, upload dot, timeline

**Audience retention**:
YouTube's curve of how many of a video's viewers are still watching at each point in the video. It describes viewers inside one video, and has nothing to do with how long the product keeps data.
_Avoid_: Retention (unqualified), retention window (a different thing)

**Retention comparison**:
The web app's page at `/app/retention` that draws up to 5 of a Pro channel's stored audience retention curves on one chart, each labelled with its video and the date its curve was read, and its read, `GET /api/channels/:channelId/retention-curves`. Each curve is the creator's own video's absolute share still watching: Google's relative retention performance stays off it (ADR 0004). The sidebar link that opens it reads "Retention", the one place the bare word stands, because the page's heading "Compare retention curves" qualifies it at once (Nick, 2026-11-21).
_Avoid_: Retention window (a different thing), benchmark, ranking

**Video player**:
YouTube's player on the video detail screen, loaded from YouTube as the screen opens, when the video has a duration and a retention curve and Google has processed it (ADR 0020). `apps/web/src/video-player.test.ts` and `apps/web/src/youtube-player.test.ts` hold how it loads and moves.
_Avoid_: Embed, facade

**Player placeholder**:
What the video player's box shows in the player's place: the thumbnail, drawn over the player's frame until the player is ready, or the thumbnail with the "does not allow embedding" text and the "Watch on YouTube" link for a video that is not embeddable, and no player. `apps/web/src/video-player.test.ts` holds which player error shows which text.

**Format**:
What kind of upload a video is, read from Google's content type for it: a video, a Short or a live stream (`video`, `short` or `live`). The video detail answer carries the video's format too, read as the video list reads it, over the video's lifetime.
_Avoid_: Content type (Google's dimension the format is read from)

**Activity day**:
The row that says a user read a channel's numbers on a UTC day: one per user and day, however many reads. It holds the user and the day and nothing else, no channel, no route and no time of day. A signed-in read of the video list, a video's detail, the channel summary or the audience records it, whatever the route answers, and no other route does.
_Avoid_: Visit, session (the sign-in session, a different thing)

**Active user**:
A user with an activity day on the counted day, the UTC day that just ended: `dau` counts them. `apps/worker/test/active-user-count.test.ts` holds `wau` and `mau`.
_Avoid_: Account, visitor, rolling window

### API

**Answer**:
The JSON body the API returns for a request it serves, typed in `packages/api-types` as a `...Answer` type.

**Channel summary**:
YouTube's own totals for one channel over a calendar window or lifetime, of every format or of one (videos, Shorts or live): engaged views, views, watch time, the subscribers gained and lost each day, and with revenue consent the estimated revenue, its revenue sources, each day's revenue, and the no-format amount, which no format filter narrows. A format's summary also carries the whole channel's subscribers gained and lost each day, since YouTube ties almost no unsubscribes to a format. Net subscribers is never the **Subscriber total**. Never a sum the product computes, and never across channels (ADR 0005). It has no window after publish, since a channel has no publish date. In a window after publish its place on the channel screen shows the launch chart, each listed video's engaged views by day from its publish day, or under "Publish day" the top 10 videos by engaged views on their publish day, both drawn from the video list's answer; neither is a summary.
_Avoid_: Readout (the retired one-number answer it replaced)

**Video list**:
The product API's list of one channel's uploads, `GET /api/channels/:channelId/videos`, each with its format and its numbers over a calendar window, lifetime or a window after publish. Videos that tie on the sort run newest first, then by id: the tie order the comparison row reuses. It also sorts by impressions or CTR for a channel whose stored history is readable (paid, or ended before its purge date), and refuses those sorts with the error code `sort_without_history` for any other; in them a video whose counted days the history does not hold whole follows every complete one, and a video with no impressions, which has no CTR, follows the others in a CTR sort in either direction. For the same channels it also counts one traffic source alone in each video's impressions and CTR, which the CTR and impressions sorts then follow. The web app's screen that shows it is also the video list. The Studio extension reads every figure it shows from the video list.
_Avoid_: Content list (Studio's own list of uploads), uploads list (YouTube's playlist the API reads the uploads from)

**Refusal**:
An answer that says why the API cannot answer a valid request for this channel: the channel's connection, its consent, the quota, a Google failure, a video the channel does not hold, or a channel outside the YouTube Partner Program. `not_monetized` is Google's 403 to a revenue read for a channel outside the program, cached for 6 hours like an answer; the channel summary, the video list and a video's detail carry it in place of revenue, and carry `consent_missing` the same way for a channel without revenue consent. Kept distinct from an error code, which names a request the API turns away by its own rules, malformed or not allowed (such as `invalid_window`, `invalid_range`, `window_after_publish`, `sort_after_publish`, `invalid_visibility` or `invalid_preference`), or a failure of the API itself (`unauthenticated`, `not_found`, `internal`).
_Avoid_: Error (for a refusal)

**Freshness**:
When the API read an answer's numbers from Google (`fetchedAt`), and whether every read came from the cache (`fromCache`). `apps/api/src/channel-summary.test.ts` holds which freshness an answer of several reads carries.

**Stale read**:
A cached value past its cache window that still answers at once, while one read in the background replaces it. Only the uploads list has one: fresh for 6 hours, kept for 23 (ADR 0025).

### Studio extension

**Studio extension**:
The product's one browser extension for Chrome and Firefox, which shows a creator's own engaged views on the surfaces of YouTube Studio and, with YouTube access, on public page surfaces. It reads every number from the product API with the creator's stillstats.com session, never from the page, and its required host access is to `studio.youtube.com` and the product API's domain only (ADR 0008, as amended by ADR 0016). It is free and shows free tier numbers only.
_Avoid_: Plugin, add-on, Chrome extension

**Public page**:
A page on www.youtube.com that anyone can open, as distinct from Studio.
_Avoid_: Front end, the main site

**Surface**:
One of the places where the extension shows a figure: three in YouTube Studio, the latest video card (`card`), the Content list (`content_list`) and a video's analytics page (`analytics`), and four on public pages, the channel's Videos, Live and Home tabs (`channel_page`), the view count under a watch page's title (`watch_page`), the home feed and search results with their Shorts shelves, the subscriptions feed, the history page, playlist and hashtag pages, and the watch page's sidebar (`feed`), and the channel's Shorts tab and the Shorts player (`shorts`). The popup is not a surface: it shows no figure and sits outside Studio and the public pages.
_Avoid_: Widget, panel (for a surface), injection, overlay

**Engaged views pill**:
The extension's element on a public page: the Stillstats icon, the video's lifetime engaged views in compact form and "engaged views", with the full figure and its day in its hover.
_Avoid_: Badge, chip, tag

**Stillstats mark**:
The extension icon, the S from stillstats.com's favicon, that opens the engaged views pill on the latest video card, the Content list and every public page surface, before the figure when there is one and the words "engaged views". It says the figure comes from Stillstats and not from YouTube.

**Latest video card**:
The card on the Studio dashboard for the channel's newest upload. `apps/extension/src/surfaces/card.test.ts` holds what the extension adds to it.
_Avoid_: Dashboard card, latest upload card, Latest upload (the newest public upload itself, a different thing)

**Comparison row**:
The row the extension adds to the latest video card that places the newest upload among the channel's last 10 public uploads of the same format by each upload's engaged views over its own first N days, N being the days Google has processed for the newest upload, from its publish day as day 1 through the last processed day, as a window after publish counts them. It is a place in a sort of the channel's own uploads, the same as sorting the video list, and compares no other channel.
_Avoid_: Rank, ranking (Studio's own row is "Ranking by views", and the comparison row's text never contains it), score

**Content list**:
Studio's list of the channel's uploads, on every page and tab, where each row gains the video's lifetime engaged views under Studio's views, in the row's Views cell. Studio's Views column heading gains a small engaged views pill, the Stillstats mark and "engaged views", under Studio's word "Views" and ending where the word ends, inside the heading. The pill sits beside the line that holds Studio's word, never in it, so the word "Views" and the column's width stay as Studio draws them, and a click on it sorts the column as Studio's heading does.
_Avoid_: Video list (the product API's and the web app's list), videos page

**Video's analytics page**:
Studio's analytics page for one video. The extension adds the video's engaged views inside Studio's Views tile, centred under Studio's number: the visible words "engaged views", in the font of Studio's own label (Roboto, normal weight), a little smaller than the tile's type and muted, then the Stillstats mark and the figure under them. On Studio's new analytics page (stillstats#92) they sit in the wide Views card and start where Studio's number starts. A screen reader hears the words first too, as Studio's tile reads "Views" before its number.
_Avoid_: Video detail screen (the web app's own screen for a video), analytics panel

**Sign-in line**:
The one line a surface shows instead of figures when the creator has no stillstats.com session in that browser, or it has expired. `statusLines` (`apps/extension/src/surfaces/states.ts`) holds its words and link. The popup shows the same link. The extension has no sign-in of its own; it reuses the web app's session.
_Avoid_: Login prompt

**Refusal line**:
The one line a surface shows instead of figures when the API answers a refusal, or a read fails with no answer. `statusLines` holds its two texts and `lineOf` which refusal shows which. It never covers Studio.
_Avoid_: Refusal message (the web app's sentence for a refusal, `refusalMessageOf`)

**Access line**:
The one line a surface shows instead of figures when the creator has let the extension run on Studio but withheld its host access to stillstats.com, in Chrome's or Firefox's site access setting, or by granting Chrome's request beside the extensions icon on a Studio tab, which grants only that tab's origin. `statusLines` holds its words. The background checks host access before it reads, as the popup does, and answers this state without asking the API, so a surface in this state never shows the sign-in line or "Try again later". No surface can make the grant itself, since a click in Studio is not a user action the browser lets the extension ask for host access in, so the creator makes it with the popup's "Allow access" or in the browser's site access setting. It differs from the sign-in line, whose creator has no stillstats.com session: the access line's creator may be signed in, and the fix is in the browser, not at stillstats.com. It differs from the refusal line, which answers a refusal from the API or a read that failed: the fix here is a browser grant, not a reconnect or a retry. It is also distinct from the popup's prompt to grant site access, which asks for the same grant inside the popup.
_Avoid_: Access prompt (the popup's prompt with "Allow access", as `apps/extension/src/popup.test.ts` names it)

**Connect prompt**:
What a surface shows instead of figures when Studio has a channel open that matches, by YouTube channel id, none of the channels the user reaches through memberships. `statusLines` holds its words and link, which opens the web app, where the creator makes the connection. Kept distinct from the popup's prompt to grant site access.
_Avoid_: Connect button, reconnect prompt

**YouTube access**:
The optional host permission for www.youtube.com, which the creator grants or removes with the popup's toggle.
_Avoid_: youtube.com permission, opt-in

**Popup**:
The extension's toolbar popup: whether the creator is signed in, the connected channels, a prompt to grant site access when the creator has withheld it in Chrome or Firefox, the YouTube access toggle, a link to the web app, and, for a signed-in creator, a "Send feedback" link to the web app's feedback form. The extension has no options page.
_Avoid_: Options page, toolbar menu

**First-run page**:
The extension page that opens once, on install and never on update, saying what the extension reads on Studio, and on www.youtube.com once YouTube access is on, what it sends to stillstats.com and what Stillstats keeps, with a link to the privacy policy. It is the in-product disclosure the Chrome Web Store requires.
_Avoid_: First-run screen, welcome page, onboarding, consent screen (the web app's own screen before Google)

### Compliance

**Principles**:
The published commitments the product is held to: what it never does with data, and which metrics it refuses to show.
_Avoid_: Policy (that word means the privacy policy), values

**Compliance audit**:
YouTube's review of an API client, required for quota above the default and for acceptance under the derived-metrics policy.
_Avoid_: Verification (that word means Google OAuth verification)

**Homepage**:
The public page Google's OAuth verification requires.
_Avoid_: Landing page (the web app uses "landing" for its post-redirect state)

**Attention trick**:
Any interface device that rewards checking rather than informs a decision, such as a streak, a red or green delta, or a growth alert. The product offers none.

**OAuth verification**:
Google's review of the product's Google consent screen, homepage, and privacy policy before more than 100 users can connect.
_Avoid_: Audit

### Tools

**Thumbnail preview tool**:
The free tool at `stillstats.com/tools/thumbnail-preview` that shows up to three candidate thumbnails at YouTube's measured sizes. It works in the browser only, and nothing is uploaded. Its logic and its component are the `thumbnail-preview` package. Its `surface`, the light or dark YouTube stage in focus mode, is not the Studio extension's **Surface**.
_Avoid_: Thumbnail tester, thumbnail checker

**Tool page**:
A page on the site that hosts a free tool as its one React island, with its own content security policy.
_Avoid_: Public page (that word means a www.youtube.com page), landing page

### Releases

**Release**:
One published version of the app, which is the API, the worker, the web app and the site together, or of the Studio extension, with its release note. Publishing an app release on GitHub is the production deploy; an extension release deploys nothing.
_Avoid_: Deploy (a merge to `main` deploys staging, and that is no release), build

**Release note**:
The markdown file for one release in `packages/releases/notes/`, named by its version. `releaseOf` (`packages/releases/src/read-release-content.ts`) names and checks its frontmatter fields. Its body says what changed in plain words for creators. The GitHub release body is a copy of it.
_Avoid_: Changelog, release notes (for one file)

**Release page**:
The page on stillstats.com at `/releases/<version>` that the site build writes from one release note, with the summary as its description. `apps/site/test/site.test.ts` holds what the release index at `/releases/` lists.
_Avoid_: Changelog page, blog post

**Highlight**:
One feature a release note picks for the "What's new" screen: a markdown file in `packages/releases/highlights/` with a title, an optional web app screen it links to and a short body. It merges with its feature and never names a version.
_Avoid_: Announcement, news

**Staging**:
The environment at `staging.stillstats.com`, behind Cloudflare Access for Nick alone (its API refuses any request without a valid Access token, since a request to the box's IP skips Cloudflare), with its own database, Google client and OpenPanel project, which every merge to `main` deploys. Production changes only on a release.
_Avoid_: Dev environment, preview, test database (the suite's own database, a different thing)

**Version**:
The name of one release. The app's is CalVer, `2026.11.9`, then `2026.11.9.1` for a second release that day, shared by the API, the worker, the web app and the site.
_Avoid_: Build number, `v2026.11.9` (a tag with a prefix)
