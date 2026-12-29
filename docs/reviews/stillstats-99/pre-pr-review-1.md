# Pre-PR review: stillstats#99 Revenue only view, Get more views, and Edit in YouTube Studio

**Branch:** `stillstats-99-revenue-only-view` vs `origin/main` (merge-base `10f18305`, "Merge pull request #98 from nick-vogel/security-zod-4.6.7")
**Reviewed at:** HEAD `1a3500d0` (stillstats#105 The Revenue only highlight, and the browser walk in Revenue only) + 0 files with uncommitted changes, 0 untracked files, 59 files total, +7675 / −399 (3811 of the added lines are the generated `packages/database/drizzle/meta/0050_snapshot.json`)
**Reviewed against:** the epic stillstats#99 and its children #100, #101, #102, #103, #104, #105 (all read with `gh`); `.claude/rules/` (public-repository, row-level-security-tests, youtube-test-limits) and the global rules in `~/.claude/rules/`; `CONTEXT.md`. The repo has no `AGENTS.md` or `CLAUDE.md`. No plan or spec doc under `docs/` names this epic, and this is the folder's first review.
**Date:** 2026-12-02
**Reviewer:** 3 code-review agents + a tautology-audit agent + a full-checks agent + verify pass

## What was verified and how

| Check                                                               | Method                                                                                                                                                                                 | Result                                                                                                                                                    |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`                                    | integration worktree                                                                                                                                                                   | ok, lockfile up to date                                                                                                                                   |
| `pnpm lint`                                                         | integration worktree, HEAD `1a3500d0`                                                                                                                                                  | pass (942 files)                                                                                                                                          |
| `pnpm typecheck`                                                    | same                                                                                                                                                                                   | pass                                                                                                                                                      |
| `pnpm build`                                                        | same                                                                                                                                                                                   | pass (Vite chunk-size warning only)                                                                                                                       |
| `pnpm test`                                                         | same, Testcontainers Postgres, `TEST_DATABASE_ADMIN_URL` unset                                                                                                                         | pass: 254 files, 6685 passed, 1 expected fail, first run                                                                                                  |
| `pnpm run --if-present test:browser`                                | same, system Chrome                                                                                                                                                                    | pass: 149 steps, no CSP violation, the Revenue only pass included                                                                                         |
| `pnpm check:private` and `--range origin/main..HEAD`                | same, private list present                                                                                                                                                             | pass, no hits                                                                                                                                             |
| Node version                                                        | every pnpm command                                                                                                                                                                     | ran on Node 26.3.0 against the repo's `>=24.22.1 <25`: engine warning only                                                                                |
| Tautology audit (Phase 4.5)                                         | scratch worktree at `10f18305`, the branch's 20 new or modified test files copied in, run with vitest's JSON reporter                                                                  | 207 new or modified test declarations; 192 red at base; 15 green at base, of which 13 are Everything-unchanged guards and 2 legitimate (see Test quality) |
| Finding 1 repro                                                     | `repro/repro-revenue-only-loading-layout.test.ts`, first test                                                                                                                          | red: while the preferences read is held, the nav lists Audience and Retention and the summary holds 3 card places                                         |
| Finding 2 repro                                                     | same file, second test                                                                                                                                                                 | red: on a channel without consent, the held summary holds 1 chart place and the landed summary draws 0                                                    |
| Scope leak into Everything                                          | read by the three finders across every changed module (`chartsDrawnOf`, `plotsOf`, `barWindowOptionsOf`, `metricCellsOf`, `listReadOf`, `sidebarLinksOf`, `ListSelect` without a hint) | none found; no differential harness built, as the Everything guards above run green at base and at HEAD                                                   |
| Migration and snapshot                                              | read `0050_preferences_view.sql`, the journal, and the snapshot's `preferences` table                                                                                                  | nullable `view text` with `preferences_view` check; snapshot `prevId` is 0049's `id`                                                                      |
| Studio addresses on live YouTube                                    | not run                                                                                                                                                                                | Google documents neither; #100 records the maintainer's check by hand on 2026-12-01                                                                       |
| Real-pointer press on "Get more views" inside a chart-choosing card | not run in a browser                                                                                                                                                                   | judged from the CSS stacking; see Reviewed and Dismissed                                                                                                  |

**Overall:** Every acceptance criterion of #100 to #105 holds, the full checks are green, and Everything is unchanged from base. What remains is two LOW layout jumps that the Revenue only placeholders cause, a set of tests that state no rule or cannot go red, and comment drift. Nothing gates the PR.

## Approach decisions

- A display preference that the first frame must already reflect is kept as a browser copy in `localStorage`, read once at mount and used until the server's value is known, as the theme does (`theme.ts` `storedTheme`, `preferences.ts` `themeOnViewOf`, creator-analytics#691). Finding 1 mirrors it for the view.
- Whether a channel has revenue consent is known from `ListedChannel.revenueConsentedAt` before any read lands, as the list does (`VideoList.tsx:462`, `consented`). Finding 2 uses it for the placeholders.
- Revenue only is a client-side projection of unchanged API answers ("The screen modules decide what shows; the API answers do not change shape", stillstats#99 Implementation Decisions). Fixes here keep the API as it is.

## Confirmed Issues

### 1. Before the preferences read lands, a Revenue only user sees Everything's nav and placeholders, which then shrink — LOW

- **Location:** `apps/web/src/App.tsx:514-516`, and the context value at `apps/web/src/App.tsx:582-584`
- **Attribution:** introduced. `git log -S"const view = viewPreferenceOf(saved ?? {})" 10f18305..HEAD` names `ad9d4be5` (stillstats#101 The view preference, with Revenue only in Settings and the sidebar); the view-dependent placeholders came in `2440b973` (#102) and `2610b4d0` (#104). Base has no view.
- **Real-world trigger:** every cold load or reload of the app by a user whose saved view is Revenue only, for as long as `GET /api/me/preferences` takes. The channel screens already wait for that read (`App.tsx:491-494`), so no hidden number shows: only the layout moves. LOW, as a display issue with no wrong data.

**Evidence**

```ts
// App.tsx:514-516
// The view, which leaves Audience and Retention out of the sidebar and the Menu in Revenue only
// (stillstats#101). Everything until the preferences read lands, as the sidebar is open until then.
const view = viewPreferenceOf(saved ?? {})
// App.tsx:584, the context every screen reads its view from
saved: saved ?? {},
```

**Failure mode** — executed with `repro/repro-revenue-only-loading-layout.test.ts`, test "the nav leaves out Audience and Retention, and the summary holds one card place": with `{ view: 'revenue' }` saved and the preferences read held, the nav reads `Videos, Audience, Retention, What's new, Thumbnail preview, Get more views` and the summary holds 3 `.placeholder-card` places; once the read lands, the nav drops two items and the summary shows one card. The same holds for the video detail placeholder (3 cards, the smaller figures, the since publish table, retention and breakdowns, then one card) and the list's placeholder rows, whose columns come from the same view. The comment's reason, "as the sidebar is open until then", does not explain the choice.

**Recommended fix** — keep a browser copy of the view, as the theme does, and use it wherever `saved` is still null.

`apps/web/src/preferences.ts`, beside `viewPreferenceOf`:

```ts
export const viewCopyKey = 'view'

export function storedView(storage: ThemeStorage): ViewPreference {
  try {
    return storage.getItem(viewCopyKey) === 'revenue' ? 'revenue' : 'everything'
  } catch {
    return 'everything'
  }
}

export function keepViewCopy(view: ViewPreference, storage: ThemeStorage): boolean {
  try {
    if (view === 'revenue') storage.setItem(viewCopyKey, view)
    else storage.removeItem(viewCopyKey)
    return true
  } catch {
    return false
  }
}
```
`ThemeStorage` is the storage interface `theme.ts` already exports for `pageStorage`; import it as a type. If the name reads wrong beside the view, rename it to `PageStorage` in `theme.ts` in a separate refactor commit.

`apps/web/src/App.tsx`:

```diff
+  const [viewAtLoad] = useState(() => storedView(pageStorage))
+  const savedOnLoad = useMemo<Preferences>(
+    () => (viewAtLoad === 'revenue' ? { view: viewAtLoad } : {}),
+    [viewAtLoad],
+  )
-  // The view, which leaves Audience and Retention out of the sidebar and the Menu in Revenue only
-  // (stillstats#101). Everything until the preferences read lands, as the sidebar is open until then.
-  const view = viewPreferenceOf(saved ?? {})
+  const view = viewPreferenceOf(saved ?? savedOnLoad)
+  useEffect(() => {
+    if (serverPreferencesKnown) keepViewCopy(view, pageStorage)
+  }, [serverPreferencesKnown, view])
```
and in the context value at `App.tsx:584`, `saved: saved ?? savedOnLoad` in place of `saved: saved ?? {}`, with `savedOnLoad` added to that `useMemo`'s dependencies.

**Remediation brief**

- **Design intent:** the view belongs to the user and lives on the server (`preferences.view`); a missing value is Everything. The web app reads it only through `viewPreferenceOf`, from App's `saved` state or from `PreferencesContext.saved`. Channel screens wait for the preferences read (`channelOnView`), and placeholders hold their place meanwhile so the page does not move when numbers land (creator-analytics#509). The copy only shapes the first frames; the server's value always wins once known.
- **Full surface:** `apps/web/src/preferences.ts` (the two helpers, beside `viewPreferenceOf` at :128-134); `apps/web/src/App.tsx:416-419` (beside `themeAtLoad`, where `useState`, `useMemo`, `pageStorage` are already in scope), `:514-516`, `:582-584`. The readers that then follow without change: `Sidebar.tsx:147` and `:210`, `HeaderMenu.tsx:131`, `ChannelSummaryFigures.tsx:246`, `VideoDetail.tsx:324`, `VideoList.tsx` (`listReadOf(route, channel, saved)` and `PlaceholderRow` at :860-864), `Settings.tsx:179` and `:368`.
- **Must preserve:** `view` is never an address value (`route.test.ts` "ignores a parameter it does not know"); loading the app sends no `dashboard_view_changed`, and "Reset preferences" puts Everything back (`app.test.ts` "chooses Revenue only when it is saved, and loading the app sends no dashboard_view_changed", "\"Reset preferences\" puts Everything back and sends preferences_reset, not dashboard_view_changed"); a failed save restores the old view (`app.test.ts` "a failed save puts Everything back in the select and says so"); the theme's copy and its key are untouched (`app.test.ts` theme tests around `themeCopyKey`); Everything with no copy draws exactly what it draws today. A reset makes `serverPreferencesKnown` true with `saved` `{}`, so the effect removes the copy.
- **The fix's own failure:** a browser that throws on `localStorage` gets Everything until the read lands, as today (the `catch` in both helpers); add a test with a throwing storage for `storedView` and `keepViewCopy`, per `test-every-fallback-path`. A failed preferences read leaves `saved` null, so the copy stays in force, as the theme's does: say so in `storedView`'s doc.
- **Do not touch:** the channel screens' wait for the preferences read (`App.tsx:491-497`); it is what keeps hidden numbers off the screen (Reviewed and Dismissed, "number flash on load").
- **Proof:** `cp docs/reviews/stillstats-99/repro/repro-revenue-only-loading-layout.test.ts apps/web/src/ && pnpm exec vitest run apps/web/src/repro-revenue-only-loading-layout.test.ts -t "the nav leaves out Audience and Retention" ; rm apps/web/src/repro-revenue-only-loading-layout.test.ts` is red now. It stays red after the fix unless the copy is in storage before render, so the fix's own test adds `localStorage.setItem('view', 'revenue')` before `renderApp()` and asserts the held nav and card count; that test goes in `apps/web/src/app.test.ts` beside "a change before the first preferences read lands".

### 2. In Revenue only, the loading placeholder holds a revenue chart's place for a channel without revenue consent, where nothing lands — LOW

- **Location:** `apps/web/src/ChannelSummaryFigures.tsx:119-137` and `:281`; `apps/web/src/VideoDetail.tsx:378-384` and `:435-472`
- **Attribution:** introduced. `git log -S"<MetricChartsPlaceholder route={route} viewPreference={viewPreference} />" 10f18305..HEAD` names `2440b973` (#102) and `2610b4d0` (#104). In Everything a channel without consent still lands the engaged views and watch hours charts, so the place the placeholder holds is filled; only Revenue only lands no chart.
- **Real-world trigger:** a Revenue only user on a channel that has not given revenue consent, on every read of the channel summary or a video's detail (each window or format change reads again). LOW: a jump of one chart's height, no wrong data. The not-monetized and no-revenue cases cannot be known before the read and stay as they are.

**Evidence**

```tsx
// ChannelSummaryFigures.tsx:119-137
 * The summary's place while its read is in flight: its cards and its charts, as many as the user's
 * view shows, so the page holds still when they land (creator-analytics#509): the revenue card and
 * one chart in Revenue only.
...
      <CardsPlaceholder count={viewPreference === 'revenue' ? 1 : 3} />
      <MetricChartsPlaceholder route={route} viewPreference={viewPreference} />
```

**Failure mode** — executed with `repro/repro-revenue-only-loading-layout.test.ts`, test "the placeholder holds no chart place, as the landed summary draws no chart": with `{ view: 'revenue' }` saved, the fake channel (`revenueConsentedAt: null`) and the summary read held, the page holds 1 `.metric-charts`; once the read lands it holds 0. For the detail screen, `components.test.ts` pins both halves already: "while the video's detail is read in Revenue only, ..." holds one chart place for any video (the screen takes no channel), and "in Revenue only without revenue consent, the revenue card shows its message, and no chart" lands none.

**Recommended fix** — hold no chart place in Revenue only when the channel is known to lack consent.

```diff
 function ChannelSummaryPlaceholder({
   route,
   viewPreference,
+  consentMissing,
 }: {
   route: Route
   viewPreference: ViewPreference
+  consentMissing: boolean
 }) {
   return (
     <div className="placeholders" aria-busy="true">
       <CardsPlaceholder count={viewPreference === 'revenue' ? 1 : 3} />
-      <MetricChartsPlaceholder route={route} viewPreference={viewPreference} />
+      {!(viewPreference === 'revenue' && consentMissing) && (
+        <MetricChartsPlaceholder route={route} viewPreference={viewPreference} />
+      )}
     </div>
   )
 }
```
with `consentMissing={channel !== null && channel.revenueConsentedAt === null}` at `ChannelSummaryFigures.tsx:281`. The same gate in `VideoDetailPlaceholder` at `VideoDetail.tsx:472`, fed by a new optional `consentMissing?: boolean` prop on `VideoDetailScreen` (default `false`), which `VideoDetail` passes at `VideoDetail.tsx:724` as `channel !== null && channel.revenueConsentedAt === null`. Rewrite the docstring at `ChannelSummaryFigures.tsx:119-122` and the Revenue only sentence of `VideoDetailPlaceholder`'s docstring (`VideoDetail.tsx:431-434`) to say that a channel without consent holds no chart place.

**Remediation brief**

- **Design intent:** a placeholder holds the place of what will land, so the page does not move (creator-analytics#509). In Revenue only the charts area draws only the revenue chart, and nothing when the days carry no revenue (`chartsDrawnOf`, `metric-charts.ts:283-293`); a channel without consent never carries revenue. Consent is on the listed channel before any read (`VideoList.tsx:462`).
- **Full surface:** `ChannelSummaryFigures.tsx:119-137`, `:281` (the `channel` prop is already in scope, `:214-223`); `VideoDetail.tsx:302-323` (the new prop), `:378-384` (pass it to the placeholder), `:431-472`, `:724` (the call site; `channel` is the `VideoDetail` prop at `:617`). The four `createElement(VideoDetailScreen, ...)` calls in `components.test.ts` (:194, :634, :2808, :2934) compile unchanged, as the prop is optional.
- **Must preserve:** with `channel` null (still loading) the chart place is held, since consent is unknown; Everything's placeholders are unchanged whatever the consent (`components.test.ts` "while the video's detail is read in Revenue only, ..." Everything half, and the Everything placeholder tests in `video-detail.test.ts` "cards the detail's placeholder holds"); Revenue only with consent still holds one chart place.
- **Do not touch:** `MetricChartsPlaceholder` itself (`Placeholder.tsx:122-151`), which other placeholders share.
- **Proof:** `cp docs/reviews/stillstats-99/repro/repro-revenue-only-loading-layout.test.ts apps/web/src/ && pnpm exec vitest run apps/web/src/repro-revenue-only-loading-layout.test.ts -t "the placeholder holds no chart place" ; rm apps/web/src/repro-revenue-only-loading-layout.test.ts` is red now and must be green after. Add the detail half to `components.test.ts` beside the placeholder test, rendering `VideoDetailScreen` with `answer: null`, Revenue only and `consentMissing: true`, asserting no `metric-chart`.

### 3. Tests that state no rule: a copy test, copy assertions, and duplicates — LOW

- **Location:** `apps/web/src/settings.test.ts:111-122`; `apps/web/src/studio-links.test.ts:9-17`, `:38-46`, `:67-76`; `apps/web/src/sidebar.test.ts:295-307`; `apps/web/src/cards.test.ts:255-257`; `apps/web/src/channel-summary.test.ts:142-154`; `apps/web/src/controls-bar.test.ts:70`, `:74`
- **Attribution:** introduced, in the commits of #100, #101 and #102 (`git log -S"viewHint: 'Revenue only shows" 10f18305..HEAD` names `ad9d4be5`).
- **Real-world trigger:** none for a creator: these cost run time and fail on an approved wording edit, never on a code break. LOW, as the repo's earlier copy-test findings were (creator-analytics#640 pre-PR review 1, finding 3).

**Evidence**

```ts
// settings.test.ts:112-121, its only assertion
expect({ viewLabel, viewOptions, viewHint }).toStrictEqual({
  viewLabel: 'View',
  viewOptions: [ { value: 'everything', label: 'Everything' }, { value: 'revenue', label: 'Revenue only' } ],
  viewHint: 'Revenue only shows your estimated revenue and hides the other numbers.',
})
```

**Failure mode** — by the rule `tests-state-a-rule`: settings.test.ts:112 restates the literals `settings.ts:129-135` writes, and no such test exists for the theme or currency options; `app.test.ts` "sits in Account after Currency and the Theme group, with Everything and Revenue only, ... described by its help line" covers the rendered select. The `text` and `label` literals in `studio-links.test.ts:12-16`, `:41-45` and `sidebar.test.ts:297-303` are copy assertions inside tests whose `href`, event and icon assertions do state rules. `studio-links.test.ts:67-76` repeats the event shape `:19-34` already asserts. In `cards.test.ts:255-257` the third assertion uses the fixed `revenue`, not the row's `answer`, so each of the three rows repeats the earlier test "the card with a number loses its RPM line". `channel-summary.test.ts:142` is covered by the `test.each` in "the channel summary in Revenue only (stillstats#102)", which asserts `link: getMoreViewsInRevenueOnly` in all four card states. `controls-bar.test.ts:70` and `:74` repeat the first test of that describe.

**Recommended fix** — delete `settings.test.ts:111-122` (the whole describe, and the then-unused imports `viewLabel`, `viewOptions`, `viewHint` if nothing else in the file uses them); delete the `text` and `label` keys from the asserted objects at `studio-links.test.ts:10-16` and `:39-45` and rename both tests for the address alone; delete `studio-links.test.ts:67-76` and its unused `studioLinkOpenedEvent` import; in `sidebar.test.ts:297-303` assert only `{ icon, href, event }` (rename for the icon, the address and the sidebar place); delete `cards.test.ts:255-257` and drop ", while the card with a number loses its RPM line in Revenue only" from its name; delete the test at `channel-summary.test.ts:142-154`; delete the lines `controls-bar.test.ts:70` and `:74`.

**Remediation brief**

- **Design intent:** one rule, one test, named for it; approved copy is held by Nick's approval on the issue, not by the suite. Accessible names are held where they are rendered (`app.test.ts` tests that read `accessibleNameOf`).
- **Full surface:** the lines listed under Location.
- **Must preserve:** the address assertions (`https://www.youtube.com/upload`, `https://studio.youtube.com/video/<id>/edit`) and the escape test `studio-links.test.ts:48-52`; the event tests `studio-links.test.ts:19-34` and `:54-64`; `app.test.ts` "sits in Account after Currency ..." and every rendered-link test that checks the accessible name.
- **Do not touch:** `app.test.ts:1869`'s reset warning assertion, which observes the confirm text the app passes, the effect of the reset button; and `video-detail.test.ts`'s cross-view revenue card comparison (Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run apps/web/src/settings.test.ts apps/web/src/studio-links.test.ts apps/web/src/sidebar.test.ts apps/web/src/cards.test.ts apps/web/src/channel-summary.test.ts apps/web/src/controls-bar.test.ts` stays green, and `grep -n "viewHint: 'Revenue only" apps/web/src/settings.test.ts` prints nothing.

### 4. Assertions that cannot go red in the Revenue only list tests — LOW

- **Location:** `apps/web/src/video-list.test.ts:2281-2283`, `:2352`; `apps/web/src/app.test.ts:1227-1228`
- **Attribution:** introduced in `60f53f39` (stillstats#103 Revenue only on the video list).
- **Real-world trigger:** none for a creator; a regression that showed a revenue note without consent would pass these lines. LOW.

**Evidence**

```ts
// video-list.ts:937-941, the function under test
export function revenueNoteOf(answer: VideoListAnswer, switches: ColumnSwitches): string | null {
  if (!switches.revenue) return null
  if (answer.revenue.refusal === 'not_monetized') return revenueText.notMonetized
  return reportsNoRevenue(answer) ? revenueText.noRevenue : null
}
```

**Failure mode** — read, not executed: for `revenue: { refusal: 'consent_missing' }`, `revenueNoteOf` returns null for any switches and any view (`reportsNoRevenue` is false for `consent_missing`, `video-list.ts:915-917`), so `video-list.test.ts:2281-2283` cannot fail, and `app.test.ts:1227-1228` cannot either. `video-list.test.ts:2352`, `expect(saved).toEqual({ view: 'revenue', revenueColumn: false })`, checks that a `const` literal was not mutated by a pure function; the real "writes no preference" rule is held in `app.test.ts` "the saved column switches stay as they are, and a change to Everything in Settings shows them again", which reads `api.preferences`.

**Recommended fix** — delete `video-list.test.ts:2281-2283` and drop ", and no revenue note" from that test's name; delete `app.test.ts:1227-1228` and drop ", and no revenue note" from its name; delete `video-list.test.ts:2352` and drop ", and leaves the saved preferences as they are" from that test's name.

**Remediation brief**

- **Design intent:** without consent the list has no revenue column, and the revenue card carries the consent message; no note is the absence of a branch, not a rule a test can observe in `revenueNoteOf`.
- **Full surface:** the four sites under Location.
- **Must preserve:** the headings halves of both "without revenue consent" tests (`['Published']` and `['Video', 'Published']`); `video-list.test.ts` "with consent, the note above the list says the channel is outside the YouTube Partner Program, ..." which does state the note rule.
- **Do not touch:** `revenueNoteOf` itself.
- **Proof:** `pnpm exec vitest run apps/web/src/video-list.test.ts apps/web/src/app.test.ts -t "without revenue consent"` stays green after the deletions.

### 5. Comment hygiene — LOW (aggregated)

- `apps/web/src/sidebar.ts:136` — "The accessible name, from the same new-tab helper the avatar menu's free tools use." → "The accessible name, which says the link opens a new tab." (`getMoreViewsLinkOf` takes its label from `studio-links.ts`, not `newTabLabelOf`)
- `apps/web/src/MetricCharts.tsx:345` — "The upload markers and their day lines sit under the engaged views chart, so they show with it." → "The upload markers and their day lines show only in a view that draws the engaged views chart: Revenue only draws none (stillstats#102)." (the docstring at :300-304 says the row sits under the axis whatever chart shows, and on a narrow screen in Everything it shows beside the watch hours chart)
- `apps/web/src/MetricCharts.tsx:307-308` — "and no upload markers or upload day lines, which sit under the engaged views chart" → "and no upload markers or upload day lines, which show only where the engaged views chart is drawn"
- `apps/web/src/VideoDetail.tsx:300` — "so nothing loads from YouTube there at all." → "so no YouTube player loads there." (the head's thumbnail still loads from YouTube's image host, and the detail read still asks the API for every section)

## Needs Further Investigation

None.

## Reviewed and Dismissed

- Number flash on load in Revenue only — the channel screens wait for the preferences read (`App.tsx:491-494`, `channelOnView`), so no hidden number is ever drawn; only the layout moves (finding 1).
- "Get more views" inside a chart-choosing card on a narrow screen (card-is-one-link) — the link is a sibling of the label and RPM buttons, not nested; `.card-link a { position: relative; z-index: 1 }` (`app.css:940-946`) sits above the label's stretched `::after` inside the card's own stacking context (`.card-chooser { z-index: 0 }`), as the RPM line's `.card-choose-detail` does. Not pressed in a real browser in this review. The card's accent border on hover over the link is cosmetic (Minor).
- The video detail read still asks for retention, traffic sources, the subscriber split and reach in Revenue only, and a refusal of any of them refuses the screen (`apps/api/src/video-detail.ts:84-95`) — the epic chose "the API answers do not change shape"; behaviour is base's. A follow-up if Nick wants Revenue only to spare those reads.
- Revenue only rewrites the list's address without the traffic source, the minimum impressions and a hidden sort (`VideoList.tsx:491-493`) — mirrors `listRouteFor`'s switched-off column sort, and the spec's "falls back to the default sort".
- A video awaiting processing, in Revenue only without consent, shows no "not processed" text (`video-list.ts:1229-1230`) — with no metric column nothing is missing; the empty cells were the fix in `df983119` (stillstats#103 review pass 1 finding 1).
- A change of the view reads the summary again (`ChannelSummaryFigures.tsx:247-261`) — mirrors the RPM switch, which re-reads the same way.
- `video-detail.test.ts` compares the Revenue only revenue card with Everything's (`headlineOf(..., { view: 'everything' }).cards[2]`) — a cross-view equality is the rule ("the revenue card alone, as in Everything"), not a self-fulfilling expectation; the consent card is pinned literally beside it.
- `app.test.ts` finds links by `aria-label` and then asserts the accessible name (`app.test.ts:609`, `:2043`, `:6308`, `:6871`) — the same assertions also check text, `href`, `target` and `rel`.
- `route.test.ts:55` and `app.test.ts:6396` pass at base — the first guards that `view` is never an address value, the second is the 656px partner of the red 655px test that carries the 41rem rule.
- The 41rem sidebar column threshold — `sidebar-column.ts`, `app.css`, `web.test.ts:826-829` and the 655/656px app tests agree, and the walk's minimum height step reads `sidebarColumnQuery`.
- The video detail keeps the windows after publish in Revenue only (`controls-bar.test.ts` fourth test) — #102 limits the omission to the channel summary.
- A failed save of the View select — handled by the generic save and toast; `app.test.ts` "a failed save puts Everything back in the select and says so".
- The Revenue only pass in the browser walk is not vacuous — its nav, cards, charts, table, list columns and head links are compared with exact arrays, and every class it reads exists in `apps/web/src/*.tsx`.

## Minor / nits

- The sample video ID then in use (since replaced, stillstats#343), a real public video's ID, is the sample ID in `studio-links.test.ts:39`, `:43`, `:57`. The repo has used it as its sample since before this branch (31 times in `route.test.ts` at base, 8 files in all); `public-repository` reads strictly against it. A repo-wide swap is a follow-up for Nick to decide.
- Comment lines past Biome's 100-column `lineWidth`, which Biome does not wrap: `HeaderMenu.tsx:40`, `Sidebar.tsx:49`, `browser-walk.ts:98`, `:2143`, `:2679`, `sidebar-column.ts:12`, `Cards.tsx:14`, `channel-summary.ts:136`, and the `ListRead` doc in `video-list.ts`.
- `sidebar-column.ts:10-12`: "to about 641px" is worked out, not measured as the comment's earlier figures were; the walk proves 41rem holds, not that 40rem would not.
- `summaryPlaceOf` returns three places, and its one caller (`ChannelSummaryFigures.tsx:173`) uses only `'empty'`.
- No app-level test clicks the Menu's "Get more views" in Revenue only, or shows the collapsed sidebar without Audience and Retention; the code is shared with the tested paths.
- The walk's Revenue only check (`browser-walk.ts:7686-7692`) polls for about three seconds, so it judges the settled screen; a hidden number shown briefly would pass, which the README's "a hidden number shown" does not say.
- Hovering "Get more views" inside a chart-choosing card lights the card's accent border.
- In Revenue only the list also drops the newest average sentences, the history note, the average viewed note and the launch swatch (`VideoList.tsx:754-760`); they follow from what the view hides, and the PR description can name them.

## Test quality

Tests added or modified: 207 declarations across 20 files. Green against `10f18305`: 15, of which 13 are Everything-unchanged guards that gained the `'everything'` argument (`walk-modes.test.ts:37`, `video-detail.test.ts:350`, `:354`, `:361`, `:387`, `:403`, `video-list.test.ts:1528`, `:1536` twice, `:1835`, `:1842`, `:1848`, `:1856`), each with a red Revenue only partner, and 2 legitimate (`route.test.ts:55`, `app.test.ts:6396`, see Dismissed). Tautology shapes: one copy test and three copy assertions (finding 3), three assertions that cannot go red (finding 4). No snapshot and no test without an assertion; no new test mocks the unit it tests (`analytics.ts` is mocked as the boundary).

## Before opening the PR

- **CI readiness:** lint, typecheck, build, test, the browser walk and both private-term checks are green at `1a3500d0`. The repro under `repro/` is a `.test.ts` outside vitest's `include`, so CI's `pnpm test` does not run it; `pnpm lint` covers it.
- **Commit hygiene:** each child landed as a lane commit plus a `--no-ff` merge with the same subject; nothing to drop. Commit this review doc and `repro/`.
- **Likely reviewer asks:** the highlight's title is approved in #105; both Studio addresses were opened by hand on 2026-12-01 (#100); the two OpenPanel events are the ones the epic named, with no ids; the migration adds a nullable column only.

## Verdict

Ready to open the PR with follow-ups. No finding is MEDIUM or higher. Findings 1 and 2 (layout jumps while loading in Revenue only) and 3 to 5 (test and comment hygiene) can be remediated before the PR or carried as follow-ups; none blocks it.
