# Studio page fixtures

Three YouTube Studio pages from Nick's own signed-in Studio (creator-analytics#91), for the extension's "Studio page in, figures out" tests. Each file is the page as Chrome drew it (`document.documentElement.outerHTML`), not the HTML Studio first sends, which holds none of the cards. The first line of each file records its Studio URL and save time.

| File | Studio page | Saved |
|---|---|---|
| `dashboard.html` | The dashboard, with the latest video card | 2026-10-10 |
| `content-list.html` | The Content list, Videos tab, first page | 2026-10-10 |
| `video-analytics.html` | One video's analytics page, Overview tab, period "Last 90 days" | 2026-10-10 |

**The analytics period is in the URL.** Studio carries the selected period as the last path segment: `/video/<video id>/analytics/tab-overview/period-quarter` is "Last 90 days". The page's period menu names each period with a `test-id` that matches the segment (the explore links carry the same name as `time_period=quarter`): `week` "Last 7 days", `4_weeks` "Last 28 days", `quarter` "Last 90 days", `year` "Last 365 days", `lifetime` "Since uploaded (lifetime)", and `since_publish`, `first_24_hours`, `current_year`, `minus_1_year`, `current_month`, `minus_1_month`, `minus_2_month` and `fixed`, which the extension does not map. Only `period-quarter` was seen in a URL; #99 confirms the rest in real Studio. The nav drawer's link to the page carries `period-default`.

**What was removed.** Every `script`, `noscript`, `style`, `iframe`, `link` and `meta` element except the charset, so no session token or Studio configuration is in the repo, and every inline event handler. On the dashboard, the Comments card and the Recent activity card, which name other people. The player's playback address on the analytics page, which carried the IP address and a signed session for the video stream, the signatures on the channel's own thumbnail addresses (`sqp` and `rs` on `i9.ytimg.com`), and the affiliate id in a sponsored video's description. Without styles, a fixture opens in a browser as unstyled text, which still shows each surface.

**Every page holds sample values, each in Studio's own format.** When a page is saved again, give the new save the same swaps, with the same samples as the youtube.com pages (`apps/extension/test/fixtures/youtube/README.md`), so a video in both folders has one id and one title:

- **Ids, titles and names:** the channel, every video, every description and the post. On the Content list, the scheduled row is `sampleSched` and the unlisted row `sampleUnlst`, each with its own sample title. `9wnVideo008`, on the Content list and the dashboard, starts with a digit, so a parser meets an id with no letter first.
- **Revenue:** each Content list row's "Est. revenue", the dashboard's "Estimated revenue" and the analytics page's revenue.
- **Public figures and dates:** each video's views, comments and likes, the subscriber count, the number of uploads, the video lengths, the publish dates (in the same order, newest first), and the latest video's age.
- **Figures only the channel owner sees:** on the dashboard, the 28-day subscriber gain, views and watch time with their typical-range tooltips, the 48-hour top videos' views, and the latest video card's click-through rate, average view duration and the ranking tooltip's views. The latest video ranks 6 of 10, so its views sit between the fifth and the seventh. On the analytics page, the 90-day views and watch time, the views chart's axis, the retention figures, and the 48-hour views and their traffic shares.
- **Charts:** the analytics page's drawn lines, areas and bars are redrawn from sample points that agree with the sample figures beside them: 287 views over the 90 days, 38 over the 48 hours, and 64% still watching at 0:30.
- **Dashboard cards about YouTube itself:** the Ideas, Creator Insider, news and shopping cards hold sample text, images and offer ids.

The analytics page's `mini-card` attribute, which repeats the 48-hour views as JSON, is removed, and so are the marks that other browser extensions left. Every element, class and other attribute stays as Chrome drew it, so every parser reads the pages as before.

**Studio's stylesheet, for the store screenshots.** `studio.css` is Studio's own stylesheet from the same three saves, cut to the rules these pages use, so the store screenshots (creator-analytics#100) draw them as Studio does. It is YouTube's own file, so it is not committed (creator-analytics#942): `.gitignore` names it, and each machine that takes the screenshots writes its own copy. The full saves stay out of the repository too, since their scripts hold the signed-in session. `apps/extension/test/screenshot/extract-studio-styles.ts` writes it from them, and leaves out a style another extension in that browser had written into the page (`ytsd-style`, which hid Studio's Likes column and trend arrows). Write it again whenever these pages are saved again. No test in the suite reads it; without it, `pnpm --filter @creator-analytics/extension screenshots` stops and says how to write it.
