# Pre-PR review: stillstats#99 Revenue only view, Get more views, and Edit in YouTube Studio

**Branch:** `stillstats-99-revenue-only-view` vs `origin/main` (merge-base `10f18305`, "Merge pull request #98 from nick-vogel/security-zod-4.6.7")
**Reviewed at:** HEAD `f5274956` (stillstats#99 The Revenue only list tests read a cell's text without a partial tag strip) + 0 files with uncommitted changes, 0 untracked files, 61 files total, +7993 / −399 (3811 of the added lines are the generated `packages/database/drizzle/meta/0050_snapshot.json`, and 306 are `docs/reviews/stillstats-99/pre-pr-review-1.md` and its repro)
**Reviewed against:** `--fresh` full-branch review against the epic stillstats#99 and its closed sub-issues #100, #101, #102, #103, #104, #105 (all read with `gh`); `.claude/rules/` (`public-repository`, `row-level-security-tests`, `youtube-test-limits`) and the global rules in `~/.claude/rules/`; `CONTEXT.md`; and the prior review `docs/reviews/stillstats-99/pre-pr-review-1.md` (written at `1a3500d0` with no remediation run since). The repo has no `AGENTS.md` or `CLAUDE.md`, and no plan or spec doc under `docs/` names this epic.
**Date:** 2026-12-02
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check                                                                                           | Method                                                                                                                                                                                                        | Result                                                                                                                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`                                                                                     | live worktree, HEAD `f5274956`                                                                                                                                                                                | pass (943 files)                                                                                                                                                                                                                                                                            |
| `pnpm typecheck`                                                                                | same                                                                                                                                                                                                          | pass (19 of 20 workspace projects)                                                                                                                                                                                                                                                          |
| `pnpm check:private` and `--range origin/main..HEAD`                                            | same                                                                                                                                                                                                          | pass, no hits                                                                                                                                                                                                                                                                               |
| Touched unit & DB suites (`vitest run` on all 20 new/modified test files + `packages/releases`) | same, Testcontainers Postgres                                                                                                                                                                                 | pass: 20 touched files (2104 tests) + 7 `packages/releases` files (126 tests)                                                                                                                                                                                                               |
| `pnpm test:browser`                                                                             | same, headless Google Chrome                                                                                                                                                                                  | pass: 149 steps, no CSP violation, the Revenue only pass included                                                                                                                                                                                                                           |
| Node version                                                                                    | every pnpm command                                                                                                                                                                                            | ran on Node 26.3.0 against the repo's `>=24.22.1 <25`: engine warning only                                                                                                                                                                                                                  |
| Differential harness (scope leak into Everything)                                               | temp dir (`mktemp -d`) with `$BASE` (`10f18305`) extracted via `git archive`, compared against HEAD across `cards`, `controls-bar`, `metric-charts`, `numbers-table`, `sidebar`, `video-detail`, `video-list` | pass: 7 suites byte-identical in Everything                                                                                                                                                                                                                                                 |
| Tautology audit (Phase 4.5) — base-checkout oracle                                              | not run                                                                                                                                                                                                       | `git worktree add` stays out of a non-Claude run; pre-PR review 1 ran it at `10f18305` (207 declarations, 192 red at base, 15 green at base). All 20 test files (including `f5274956`) were audited by reading for the four tautology shapes, `tests-can-go-red`, and `tests-state-a-rule`. |
| Finding 1 repro                                                                                 | temp-dir vitest repro against `App` with `{ view: 'revenue' }` and `GET /api/me/preferences` held                                                                                                             | red on both channel screen (nav lists Audience & Retention, 3 placeholder cards, `Columns` switches render, 5 after-publish window options shown) and Settings (`View` select shows `everything` until read lands)                                                                          |
| Finding 2 repro                                                                                 | same temp-dir repro against `App` with `{ view: 'revenue' }` and `fakeChannel` (`revenueConsentedAt: null`) while summary and video detail reads are held                                                     | red on both screens: held summary and held video detail each draw 1 `.metric-charts`, then land 0                                                                                                                                                                                           |
| Migration and Drizzle snapshot                                                                  | inspected `0050_preferences_view.sql`, `_journal.json`, and `0050_snapshot.json` vs `0049_snapshot.json`                                                                                                      | nullable `view text` with `preferences_view` check; `0050_snapshot.json` `prevId` matches `0049_snapshot.json` `id`                                                                                                                                                                         |
| Studio addresses on live YouTube                                                                | not run                                                                                                                                                                                                       | Google documents neither; #100 records the maintainer's check by hand on 2026-12-01                                                                                                                                                                                                         |

**Overall:** Every acceptance criterion of stillstats#99 and its children #100–#105 holds, lint, typecheck, private-term checks, the 27 test files covering the touched surface (including Postgres RLS and preferences API tests), the Chrome browser walk, and a BASE-vs-HEAD differential harness for Everything are all green. No CRITICAL, HIGH, or MEDIUM defect was found. Six LOW findings remain: the five unfixed LOWs from review 1 (with Finding 1's surface widened to include Settings, `ControlsBar`, and `VideoList`'s `Columns` switches, and its recommended fix hardened against another preference changing before the preferences read lands) plus four walked-past regex tag strips in `components.test.ts` left behind by `f5274956`. Nothing gates the PR.

## Approach decisions

- A display preference that the first frame must already reflect is kept as a browser copy in `localStorage`, read once at mount and resolved through a dedicated `...OnViewOf(saved, serverKnown, copy)` helper — mirroring `theme.ts` (`storedTheme`) and `preferences.ts` (`themeOnViewOf`, creator-analytics#691). Finding 1 refines review 1's approach so a change to another preference before `GET /api/me/preferences` lands does not drop the stored view copy.
- Whether a channel has revenue consent is known from `ListedChannel.revenueConsentedAt` before any read lands, as `VideoList.tsx:462` already reads it. Finding 2 uses it for both `ChannelSummaryPlaceholder` and `VideoDetailPlaceholder`.
- Revenue only is a client-side projection of unchanged API answers ("The screen modules decide what shows; the API answers do not change shape", stillstats#99 Implementation Decisions). Fixes here keep the API as it is.
- Markup tag stripping in `apps/web/src/components.test.ts` uses the character-walk helper `textOf` introduced in `f5274956` rather than regex tag strips, avoiding CodeQL's incomplete multi-character sanitization alert.

## Confirmed Issues

### 1. Before the preferences read lands, a Revenue only user sees Everything's nav, controls, Settings value, and placeholders, which then shrink or flip — LOW

- **Location:** `apps/web/src/App.tsx:514-516`, `:582-584`
- **Attribution:** introduced. `git log --oneline --reverse -S"const view = viewPreferenceOf(saved ?? {})" 10f18305..HEAD` names `ad9d4be5` (stillstats#101 The view preference, with Revenue only in Settings and the sidebar); the view-dependent placeholders, controls, and column switches came in `2440b973` (#102), `60f53f39` (#103), and `2610b4d0` (#104). Base has no `view`.
- **Real-world trigger:** Every cold load or reload of the app by a user whose saved view is Revenue only, for as long as `GET /api/me/preferences` is in flight. Channel screens wait for `preferencesRead` (`App.tsx:494`) before calling channel APIs, so no hidden numbers are ever drawn — only the nav, controls, Settings value, and placeholders jump. LOW, as a display/layout jump with no wrong data.

**Evidence**

```ts
// apps/web/src/App.tsx:514-516
// The view, which leaves Audience and Retention out of the sidebar and the Menu in Revenue only
// (stillstats#101). Everything until the preferences read lands, as the sidebar is open until then.
const view = viewPreferenceOf(saved ?? {})
// apps/web/src/App.tsx:582-584
const preferences = useMemo(
  () => ({
    saved: saved ?? {},
```

**Failure mode** — executed in a temp-dir vitest repro against `App` with `{ view: 'revenue' }` and `GET /api/me/preferences` held (and also reproduced on the nav and summary cards by `docs/reviews/stillstats-99/repro/repro-revenue-only-loading-layout.test.ts`, first test):

- On `/app/`: while the preferences read is held, the nav lists `["Videos", "Audience", "Retention", "What's new", "Thumbnail preview", "Get more views"]`, the summary holds 3 `.placeholder-card` boxes, `VideoList` renders the `.column-switches` group (`Views`, `Watch hours`) and Everything's placeholder columns, and `ControlsBar` lists all 5 after-publish windows (`first1`, `first7`, `first28`, `first90`, `first365`). Once the read lands, Audience and Retention, the `Columns` group, 2 card places, and the 5 after-publish options all disappear.
- On `/app/settings`: the `View` select shows `"everything"` while held and flips to `"revenue"` when the read lands, unlike `Theme` directly above it (`App.tsx:417-419`).

**Recommended fix** — mirror `themeOnViewOf` (`preferences.ts:141-143`) with a `localStorage` copy and a `viewOnViewOf` helper so the copy stays active until `serverPreferencesKnown` becomes true, even if another preference is edited before the first read lands.

`apps/web/src/preferences.ts`, beside `viewPreferenceOf` and `themeOnViewOf`:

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

export function viewOnViewOf(
  saved: Preferences | null,
  serverKnown: boolean,
  copy: ViewPreference,
): ViewPreference {
  return saved?.view ?? (serverKnown ? preferenceDefaults.view : copy)
}
```
Import `type ThemeStorage` from `./theme.ts`.

`apps/web/src/App.tsx`:

```diff
+  const [viewAtLoad] = useState(() => storedView(pageStorage))
-  // The view, which leaves Audience and Retention out of the sidebar and the Menu in Revenue only
-  // (stillstats#101). Everything until the preferences read lands, as the sidebar is open until then.
-  const view = viewPreferenceOf(saved ?? {})
+  const view = viewOnViewOf(saved, serverPreferencesKnown, viewAtLoad)
+  useEffect(() => {
+    if (serverPreferencesKnown || saved?.view !== undefined) keepViewCopy(view, pageStorage)
+  }, [serverPreferencesKnown, saved?.view, view])
```
and in `preferences` `useMemo` at `App.tsx:582-618`:

```diff
-      saved: saved ?? {},
+      saved: saved?.view === undefined && view === 'revenue' ? { ...saved, view } : (saved ?? {}),
```
adding `view` to that `useMemo`'s dependency array.

**Remediation brief**

- **Design intent:** `preferences.view` lives on the server and belongs to the user; a missing value means Everything. Every screen reads it through `viewPreferenceOf` from `App`'s `view` or `PreferencesContext.saved`. Using `viewOnViewOf(saved, serverPreferencesKnown, viewAtLoad)` — rather than `saved ?? savedOnLoad` — ensures that editing another preference (e.g. Currency or Sidebar toggle, which makes `saved` non-null without `view`) while `GET /api/me/preferences` is still in flight does not drop `viewAtLoad` back to Everything. Once `serverPreferencesKnown` is true, the server's value always wins and updates or clears the browser copy.
- **Full surface:** `apps/web/src/preferences.ts:128-144` (add `viewCopyKey`, `storedView`, `keepViewCopy`, `viewOnViewOf`); `apps/web/src/App.tsx:417-419` (`viewAtLoad` beside `themeAtLoad`, where `pageStorage` and `serverPreferencesKnown` are already in scope), `:514-516` (`view` and the `useEffect`), `:582-618` (`PreferencesContext` `saved` and deps). Downstream readers (`Sidebar.tsx:147,210`, `HeaderMenu.tsx:131`, `ControlsBar` at `App.tsx:1134`, `ChannelSummaryFigures.tsx:246`, `VideoDetail.tsx:324`, `VideoList.tsx:464-465`, `Settings.tsx:179,368`) follow with no change.
- **Must preserve:** `view` is never an address value (`route.test.ts` "ignores a parameter it does not know"); loading the app sends no `dashboard_view_changed`, and "Reset preferences" clears the copy and puts Everything back without sending `dashboard_view_changed` (`app.test.ts` "chooses Revenue only when it is saved...", "\"Reset preferences\" puts Everything back..."); a failed save of `view` restores the old view and shows the toast (`app.test.ts` "a failed save puts Everything back..."); editing another preference while `GET /api/me/preferences` is in flight keeps `viewAtLoad` until the read lands; `theme`'s copy and `themeCopyKey` are untouched (`app.test.ts` theme tests).
- **The fix's own failure:** a browser where `localStorage.getItem`/`setItem`/`removeItem` throws falls back to `'everything'` / `false` (no crash, same behaviour as today); add unit tests with a throwing storage for `storedView` and `keepViewCopy` per `test-every-fallback-path`. A failed `GET /api/me/preferences` leaves `serverPreferencesKnown` false so `viewAtLoad` stays in force, matching `themeOnViewOf`.
- **Do not touch:** `channelOnView = preferencesRead ? selected : null` (`App.tsx:494`), which prevents hidden numbers from rendering before preferences land (Reviewed and Dismissed, "Number flash on load").
- **Proof:** `cp docs/reviews/stillstats-99/repro/repro-revenue-only-loading-layout.test.ts apps/web/src/ && pnpm exec vitest run apps/web/src/repro-revenue-only-loading-layout.test.ts -t "the nav leaves out Audience and Retention" ; rm apps/web/src/repro-revenue-only-loading-layout.test.ts` is red now. Add permanent tests in `apps/web/src/app.test.ts` (with `localStorage.setItem('view', 'revenue')` before `renderApp()` and `GET /api/me/preferences` held) asserting the held nav, 1 placeholder card, absent `.column-switches`, absent after-publish options, and `View` select reading `'revenue'` on Settings, plus the case where another preference is saved while the read is held.

### 2. In Revenue only, the loading placeholder holds a revenue chart's place for a channel without revenue consent, where nothing lands — LOW

- **Location:** `apps/web/src/ChannelSummaryFigures.tsx:124-137`, `:281`; `apps/web/src/VideoDetail.tsx:302-323`, `:378-384`, `:435-484`, `:724`
- **Attribution:** introduced. `git log --oneline --reverse -S"<MetricChartsPlaceholder route={route} viewPreference={viewPreference} />" 10f18305..HEAD` names `2440b973` (stillstats#102 Revenue only on the channel summary and the charts) and `2610b4d0` (stillstats#104 Revenue only on the video detail screen). In Everything, a channel without consent still lands the engaged views and watch hours charts; only Revenue only lands zero charts.
- **Real-world trigger:** A Revenue only user on a channel with `revenueConsentedAt === null`, on every load or window/format/step change of the channel summary or a video detail screen. LOW (vertical jump of one chart + numbers table height, no wrong data). The `not_monetized` and zero-revenue cases are unknown before the read lands and stay as they are.

**Evidence**

```tsx
// apps/web/src/ChannelSummaryFigures.tsx:124-137
function ChannelSummaryPlaceholder({
  route,
  viewPreference,
}: {
  route: Route
  viewPreference: ViewPreference
}) {
  return (
    <div className="placeholders" aria-busy="true">
      <CardsPlaceholder count={viewPreference === 'revenue' ? 1 : 3} />
      <MetricChartsPlaceholder route={route} viewPreference={viewPreference} />
    </div>
  )
}
```
And the matching line at `apps/web/src/VideoDetail.tsx:472`:

```tsx
      <MetricChartsPlaceholder route={route} viewPreference={viewPreference} />
```

**Failure mode** — executed in our temp-dir vitest repro on both screens with `{ view: 'revenue' }` and `fakeChannel` (`revenueConsentedAt: null`):

- Channel summary (`GET /api/channels/${fakeChannel.id}/summary` held): `heldCharts: 1`, `landedCharts: 0` (also reproduced by `docs/reviews/stillstats-99/repro/repro-revenue-only-loading-layout.test.ts`, second test).
- Video detail (`GET /api/channels/${fakeChannel.id}/videos/video-1` held): `heldCharts: 1`, `landedCharts: 0`.

**Recommended fix** — omit `<MetricChartsPlaceholder>` in Revenue only when the listed channel is known to lack revenue consent.

`apps/web/src/ChannelSummaryFigures.tsx`:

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
passing `consentMissing={channel !== null && channel.revenueConsentedAt === null}` at `ChannelSummaryFigures.tsx:281`. Apply the identical prop (`consentMissing?: boolean`, defaulting to `false`) to `VideoDetailScreen` (`VideoDetail.tsx:302-323`) and `VideoDetailPlaceholder` (`VideoDetail.tsx:435-484`), passed from `VideoDetail` at `VideoDetail.tsx:724` as `consentMissing={channel !== null && channel.revenueConsentedAt === null}`. Update the docstrings at `ChannelSummaryFigures.tsx:119-123` and `VideoDetail.tsx:431-434` to reflect the omission.

**Remediation brief**

- **Design intent:** Placeholders hold the height of what will land so the page does not jump (creator-analytics#509). In Revenue only, `MetricCharts` renders nothing when `chartsDrawnOf(days, 'revenue')` is empty (`MetricCharts.tsx:351`), which is guaranteed whenever `channel.revenueConsentedAt === null`. `ListedChannel.revenueConsentedAt` is already in scope on both screens before either read lands (`VideoList.tsx:462`).
- **Full surface:** `apps/web/src/ChannelSummaryFigures.tsx:119-137`, `:281`; `apps/web/src/VideoDetail.tsx:302-323`, `:378-384`, `:431-484`, `:724`. All existing `createElement(VideoDetailScreen, ...)` calls in `apps/web/src/components.test.ts` compile unchanged because `consentMissing` is optional.
- **Must preserve:** When `channel === null` (channels still loading), `consentMissing` is `false` so the chart place stays held; Everything's placeholders are unchanged regardless of consent (`components.test.ts` "while the video's detail is read in Revenue only..." Everything half, `video-detail.test.ts` `detailCardCountOf` tests); Revenue only on a consented channel still holds one chart place.
- **Do not touch:** `MetricChartsPlaceholder` (`apps/web/src/Placeholder.tsx:122-151`), which is shared with Everything.
- **Proof:** `cp docs/reviews/stillstats-99/repro/repro-revenue-only-loading-layout.test.ts apps/web/src/ && pnpm exec vitest run apps/web/src/repro-revenue-only-loading-layout.test.ts -t "the placeholder holds no chart place" ; rm apps/web/src/repro-revenue-only-loading-layout.test.ts` is red now and must pass after. Add the `VideoDetailScreen` half to `apps/web/src/components.test.ts` beside the Revenue only placeholder test (rendering `VideoDetailScreen` with `answer: null`, `{ view: 'revenue' }`, and `consentMissing: true`, asserting no `metric-chart`).

### 3. Tests that state no rule: a copy test, copy assertions, and duplicates — LOW

- **Location:** `apps/web/src/settings.test.ts:111-122`; `apps/web/src/studio-links.test.ts:9-17`, `:38-46`, `:67-76`; `apps/web/src/sidebar.test.ts:295-307`; `apps/web/src/cards.test.ts:254-256`; `apps/web/src/channel-summary.test.ts:142-154`; `apps/web/src/controls-bar.test.ts:70`, `:74`
- **Attribution:** introduced in `59086191` (#100), `ad9d4be5` (#101), and `2440b973` (#102). Still present unchanged at HEAD `f5274956`.
- **Real-world trigger:** None for a creator; violates global rule `tests-state-a-rule` (copy tests fail on approved wording edits rather than code breaks, and duplicate assertions add maintenance drag). LOW.

**Evidence**

```ts
// apps/web/src/settings.test.ts:111-122
describe('the view on the Settings screen (stillstats#101)', () => {
  test('is the select "View", with Everything then Revenue only, and its help line', () => {
    expect({ viewLabel, viewOptions, viewHint }).toStrictEqual({
      viewLabel: 'View',
      viewOptions: [
        { value: 'everything', label: 'Everything' },
        { value: 'revenue', label: 'Revenue only' },
      ],
      viewHint: 'Revenue only shows your estimated revenue and hides the other numbers.',
    })
  })
})
```

**Failure mode** — verified by reading every site against `tests-state-a-rule`:

- `settings.test.ts:111-122` restates the exported literals from `settings.ts:129-135` (no such test exists for Theme or Currency); the rendered control and description are already tested in `app.test.ts:2850-2863`.
- `studio-links.test.ts:12-16`, `:41-45` and `sidebar.test.ts:299-305` include `text` and `label` copy assertions alongside real `href`/`icon`/`event` rules.
- `studio-links.test.ts:67-76` duplicates the `studioLinkOpenedEvent` shape already covered by `:19-34`.
- `cards.test.ts:254-256` asserts on the constant `revenue` (not the row's `answer`) three times, repeating the preceding test (`:223-239`).
- `channel-summary.test.ts:142-154` duplicates the `test.each` in "the channel summary in Revenue only (stillstats#102)" (`:466-513`), which already checks `link: getMoreViewsInRevenueOnly` across all four states.
- `controls-bar.test.ts:70` and `:74` repeat the first test of the same `describe` (`:45-54`).

**Recommended fix** — delete `settings.test.ts:111-122` and its unused imports (`viewLabel`, `viewOptions`, `viewHint`); drop `text` and `label` from the asserted objects in `studio-links.test.ts:10-16` and `:39-45` (renaming both tests for the URL rule); delete `studio-links.test.ts:67-76` and its unused `studioLinkOpenedEvent` import; assert only `{ icon, href, event }` in `sidebar.test.ts:299-305`; delete `cards.test.ts:254-256` and trim the duplicate clause from its test title; delete `channel-summary.test.ts:142-154`; delete `controls-bar.test.ts:70` and `:74`.

**Remediation brief**

- **Design intent:** Under `tests-state-a-rule`, one rule gets one test and fixed copy is governed by Nick's issue approval, not by literal-restatement tests. Rendered accessible names remain covered in `app.test.ts` via `accessibleNameOf`.
- **Full surface:** All eight sites listed under Location.
- **Must preserve:** URL and escaping tests (`studio-links.test.ts:9-17` `href`, `:38-46` `href`, `:48-52` `encodeURIComponent`), event property tests (`studio-links.test.ts:19-34`, `:54-64`), `sidebar.test.ts:295-307` `{ icon, href, event }`, and all rendered-link `accessibleNameOf` assertions in `app.test.ts`.
- **Do not touch:** `app.test.ts:1869` (asserts the confirmation prompt text passed to `confirm` on reset) and `video-detail.test.ts`'s cross-view revenue card equality (Reviewed and Dismissed).
- **Proof:** `pnpm exec vitest run apps/web/src/settings.test.ts apps/web/src/studio-links.test.ts apps/web/src/sidebar.test.ts apps/web/src/cards.test.ts apps/web/src/channel-summary.test.ts apps/web/src/controls-bar.test.ts` stays green and `grep -n "viewHint: 'Revenue only" apps/web/src/settings.test.ts` returns no match.

### 4. Assertions that cannot go red in the Revenue only list tests — LOW

- **Location:** `apps/web/src/video-list.test.ts:2281-2283`, `:2352`; `apps/web/src/app.test.ts:1227-1228`
- **Attribution:** introduced in `60f53f39` (stillstats#103 Revenue only on the video list). Still present unchanged at HEAD `f5274956`.
- **Real-world trigger:** None for a creator; violates `tests-can-go-red`, giving false confidence that a regression showing a consent note above the list or mutating saved preferences would be caught at those lines. LOW.

**Evidence**

```ts
// apps/web/src/video-list.ts:937-941
export function revenueNoteOf(answer: VideoListAnswer, switches: ColumnSwitches): string | null {
  if (!switches.revenue) return null
  if (answer.revenue.refusal === 'not_monetized') return revenueText.notMonetized
  return reportsNoRevenue(answer) ? revenueText.noRevenue : null
}
```
```ts
// apps/web/src/video-list.test.ts:2347-2352
const saved = { view: 'revenue', revenueColumn: false } as const
const read = listReadOf(defaultRoute, consented, saved)
expect(saved).toEqual({ view: 'revenue', revenueColumn: false })
```

**Failure mode** — verified by reading the production call path: for `{ refusal: 'consent_missing' }`, `revenueNoteOf` unconditionally returns `null` regardless of `switches` or `view` (`reportsNoRevenue` is `false` for `consent_missing`, `video-list.ts:915-917`), so `video-list.test.ts:2281-2283` and `app.test.ts:1227-1228` cannot go red. At `video-list.test.ts:2352`, `saved` is a local `const` literal passed to the pure function `listReadOf`; the real "writes no preference" rule is already asserted against `api.preferences` in `app.test.ts:1217`.

**Recommended fix** — delete `video-list.test.ts:2281-2283` (drop ", and no revenue note" from its name), delete `app.test.ts:1227-1228` (drop ", and no revenue note" from its name), and delete `video-list.test.ts:2352` (drop ", and leaves the saved preferences as they are" from its name).

**Remediation brief**

- **Design intent:** Without revenue consent, the list has no Revenue column and no note above it; the revenue card carries the consent message. Every test assertion must be able to fail when a real rule breaks (`tests-can-go-red`).
- **Full surface:** `apps/web/src/video-list.test.ts:2275-2284`, `:2346-2354`; `apps/web/src/app.test.ts:1220-1229`.
- **Must preserve:** The column-heading assertions in both "without revenue consent" tests (`['Published']` and `['Video', 'Published']`), `video-list.test.ts:2297-2304` (which tests `not_monetized` and `noRevenue` notes with consent), and `app.test.ts:1217` (`expect(api.preferences).toEqual(...)`).
- **Do not touch:** `revenueNoteOf` in `apps/web/src/video-list.ts:937-941`.
- **Proof:** `pnpm exec vitest run apps/web/src/video-list.test.ts apps/web/src/app.test.ts -t "without revenue consent"` stays green after removing the vacuous assertions.

### 5. Walked-past regex tag strips in `apps/web/src/components.test.ts` — LOW

- **Location:** `apps/web/src/components.test.ts:1816`, `:1834`, `:2374`, `:2383`
- **Attribution:** pre-existing, untouched at `$BASE` (`git show 10f18305:apps/web/src/components.test.ts` has all four at lines 1593, 1611, 2151, 2160), exposed / walked past by `f5274956` ("stillstats#99 The Revenue only list tests read a cell's text without a partial tag strip"), which added the `textOf` helper at line 1802 of the same file to replace two `.replace(/<[^>]+>/g, '')` calls for CodeQL while leaving four identical regex tag strips untouched (two of them 14 and 32 lines below `textOf`).
- **Real-world trigger:** None for a creator; violates `leave-the-code-better` and `whole-surface-of-a-change` (the file now holds two ways to strip markup tags, and CodeQL's `js/incomplete-multi-character-sanitization` flags the remaining four whenever those lines are touched). LOW.

**Evidence**

```ts
// apps/web/src/components.test.ts:1814-1818 (14 lines below textOf)
function cellsOf(rows: string): string[][] {
  return (rows.match(/<tr>.*?<\/tr>/g) ?? []).map((row) =>
    (row.match(/<t[hd][^>]*>([^<]*)<\/t[hd]>/g) ?? []).map((cell) => cell.replace(/<[^>]*>/g, '')),
  )
}
// apps/web/src/components.test.ts:1833-1835
  return (head.match(/<th[^>]*>.*?<\/th>/g) ?? []).map((heading) =>
    heading.replace(/<span aria-hidden="true">[^<]*<\/span>/g, '').replace(/<[^>]*>/g, ''),
  )
```
And the two matching calls in `headingRowsOf` (`:2372-2374`) and `cellTextsOf` (`:2383`).

**Failure mode** — verified by `git grep -n "replace(/<\[" apps/web/src/components.test.ts`: commit `f5274956` replaced only the two occurrences at `:2521` and `:2526` with `textOf`, leaving four identical regex tag strips in the same file.

**Recommended fix** — use `textOf` at all four sites in `apps/web/src/components.test.ts`:

```diff
 function cellsOf(rows: string): string[][] {
   return (rows.match(/<tr>.*?<\/tr>/g) ?? []).map((row) =>
-    (row.match(/<t[hd][^>]*>([^<]*)<\/t[hd]>/g) ?? []).map((cell) => cell.replace(/<[^>]*>/g, '')),
+    (row.match(/<t[hd][^>]*>([^<]*)<\/t[hd]>/g) ?? []).map((cell) => textOf(cell)),
   )
 }
```
```diff
   return (head.match(/<th[^>]*>.*?<\/th>/g) ?? []).map((heading) =>
-    heading.replace(/<span aria-hidden="true">[^<]*<\/span>/g, '').replace(/<[^>]*>/g, ''),
+    textOf(heading).replace(/[↑↓]/g, ''),
   )
```
```diff
-          text: (inner ?? '')
-            .replace(/<span aria-hidden="true">.*?<\/span>/g, '')
-            .replace(/<[^>]+>/g, ''),
+          text: textOf(inner ?? '').replace(/[↑↓]/g, ''),
```
```diff
-        [...(row ?? '').matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(([, inner]) =>
-          (inner ?? '').replace(/<[^>]+>/g, ''),
-        ),
+        [...(row ?? '').matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(([, inner]) => textOf(inner ?? '')),
```

**Remediation brief**

- **Design intent:** `components.test.ts` parses rendered React SSR markup strings to assert table headings and cells. `textOf` (`:1802-1811`) drops every `<...>` tag in a single character walk so CodeQL does not flag incomplete multi-character sanitization; every helper in the file that strips tags should share it.
- **Full surface:** `apps/web/src/components.test.ts:1816`, `:1834`, `:2372-2374`, `:2383`. (One other repo occurrence exists in `apps/site/test/site.test.ts:259`, outside this branch's touched files.)
- **Must preserve:** All existing `components.test.ts` assertions on numbers table cells/headings and video list heading rows/cell texts; verify that no heading in `numbersTableHeadingsOf` or `headingRowsOf` has an `aria-hidden="true"` span containing text other than `↑`/`↓`.
- **Do not touch:** `apps/site/test/site.test.ts:259` (outside this branch's path, per `leave-the-code-better`).
- **Proof:** `pnpm exec vitest run apps/web/src/components.test.ts` stays green and `git grep -n "replace(/<\[" apps/web/src/components.test.ts` returns no match.

### 6. Comment hygiene — LOW (aggregated)

- `apps/web/src/sidebar.ts:136` — `/** The accessible name, from the same new-tab helper the avatar menu's free tools use. */` → `/** The accessible name, which says the link opens a new tab. */` (`getMoreViewsLinkOf` takes its label from `studio-links.ts`, not `newTabLabelOf`)
- `apps/web/src/MetricCharts.tsx:307-308` — `and no upload markers or upload day lines, which sit under the engaged views chart` → `and no upload markers or upload day lines, which show only where the engaged views chart is drawn` (the docstring at `:300-304` notes the row sits under the axis whatever chart shows)
- `apps/web/src/MetricCharts.tsx:345` — `// The upload markers and their day lines sit under the engaged views chart, so they show with it.` → `// The upload markers and their day lines show only in a view that draws the engaged views chart: Revenue only draws none (stillstats#102).`
- `apps/web/src/VideoDetail.tsx:300` — `so nothing loads from YouTube there at all.` → `so no YouTube player loads there.` (the head's thumbnail still loads from YouTube's image host, and the detail read still requests all sections from the API)

## Needs Further Investigation

None.

## Reviewed and Dismissed

- Number flash on load in Revenue only — `App.tsx:494` holds `channelOnView` null until `preferencesRead` is true, so channel APIs are never queried and no hidden numbers render before the view is known; only placeholders, nav, and controls move (Finding 1).
- "Get more views" inside a chart-choosing card on a narrow screen (`card-is-one-link`) — `<dd className="card-link">` is a sibling of `<dt>`'s `<button className="card-choose">`, never nested; `.card-link a { position: relative; z-index: 1 }` (`app.css:940-946`) paints above `.card-choose::after` inside `.card-chooser`'s own stacking context (`z-index: 0`), matching `.card-choose-detail`.
- `VideoDetail` API read still fetches retention, traffic sources, subscriber split, and reach in Revenue only — intentional per stillstats#99 Implementation Decisions ("the API answers do not change shape").
- `VideoList` rewrites the address via `navigate(route, { replace: true })` to strip hidden sorts, `trafficSource`, and `minImpressions` in Revenue only (`VideoList.tsx:491-493`) — mirrors `listRouteFor` for switched-off columns and matches #103.
- `VideoDetail`'s `useListPages` (`VideoDetail.tsx:530`) and stepper in Revenue only — uses `listReadOf(route, channel, saved)`, so stepping and cached list reads match the Revenue only list's sort and filters even when opened from a bookmarked URL with hidden filters or when `revenueColumn: false` is saved.
- Video awaiting processing in Revenue only without revenue consent — `metricCellsOf` returns `{ kind: 'numbers', cells: [] }` (`video-list.ts:1230`), so the row renders 2 cells (`Video`, `Published`) matching its 2 headings (fixed in `df983119`).
- `MetricCharts` currency lockstep in Revenue only — both `ChannelSummaryFigures` (`channel-summary.ts:195,200`) and `VideoDetail` (`video-detail.ts:199-206`) keep `daysCarryRevenue(days)` and `total.currency` strictly in lockstep, so `drawn = ['revenue']` can never render without a currency.
- `ChannelSummaryFigures` re-reads `/api/channels/:id/summary` on `viewPreference` change (`ChannelSummaryFigures.tsx:247-262`) — mirrors `adsAndPremiumOnly`, which re-reads the same way because `SummaryView` is projected at read time.
- `Settings.tsx:178-182` fires `track(viewChangedEvent(view))` alongside optimistic `save({ view })` — mirrors `changeCurrency` (`:172-176`) and `toggleRpmSources` (`:184-187`) per `nearest-in-repo-precedent`.
- `VideoDetail` keeps windows after publish in Revenue only (`controls-bar.ts:44`) — intentional per #102, because a single video has a concrete calendar span and revenue in windows after publish, whereas the channel summary does not.
- `VideoDetail` `heldPlayerVideo` state (`VideoDetail.tsx:332-343`) — `<AudienceRetention>` and `<VideoPlayer>` are gated by `sections.audienceRetention`, so no YouTube player can ever mount in Revenue only.
- `ChannelSummary` format filter (e.g. Live/Shorts) with zero revenue in that format while another format earned revenue (`channel-summary.ts:163-165`) — `revenueShown` stays true, card shows `$0.00`, and if `daily` is empty `MetricCharts` returns `null`.
- OpenPanel events `dashboard_view_changed` and `studio_link_opened` — carry no user, channel, or video ID, are sent directly by the web app client (not the extension relay), and both are documented in `README.md:136,143`.
- Database migration `0050_preferences_view.sql` and RLS — adds a nullable `view text` column with check constraint `in ('everything', 'revenue')`; existing row-level security policies on `preferences` apply unchanged, verified by `packages/database/test/preferences.test.ts` and `apps/api/src/preferences.test.ts` in Testcontainers Postgres.
- `packages/releases/highlights/revenue-only.md` — matches #105's approved title, three-line body, and `/app/settings` link, names no version, and passes all 7 `packages/releases` test suites.

## Minor / nits

- `.hinted-select` (`apps/web/src/app.css:1038-1041`) has `display: grid` without `justify-items: start`, so moving `className="max-w-full justify-self-start"` from `<label>` to `.hinted-select` in `ListSelect.tsx:433,451` makes the `View` `<select>` stretch to the width of its help sentence instead of fitting "Revenue only" (unlike Currency directly above it). Adding `justify-items: start` on `.hinted-select` would match Currency's fit-content sizing.
- The sample video ID then in use (since replaced, stillstats#343), a real public YouTube video ID, is used in `apps/web/src/studio-links.test.ts:39,43,57`; it is already used across 8 pre-existing test files at `$BASE` (31 times in `route.test.ts`). Strictly read against `public-repository`, a repo-wide swap is a follow-up for Nick to decide.
- Comment lines longer than Biome's 100-column `lineWidth` (which Biome does not wrap): `HeaderMenu.tsx:36`, `Sidebar.tsx:49`, `Cards.tsx:14`, `channel-summary.ts:136`, `video-list.ts:837`, `sidebar-column.ts:12`, `browser-walk.ts:98,2143,2679`.
- `summaryPlaceOf` (`apps/web/src/channel-summary.ts:50-56`) returns three literals (`'summary' | 'after-publish' | 'empty'`), while its sole caller (`ChannelSummaryFigures.tsx:173`) checks only `=== 'empty'`.
- `VideoDetailPlaceholder` (`apps/web/src/VideoDetail.tsx:472`) also holds a chart place in Revenue only when `sincePublishKnownFor(video)` already shows `publishedAt === null` or a custom range ending before `publishedAt` (where the API omits `revenue`).
- In `browser-walk.ts:7686-7692`, `revenueOnlyDrawn` polls for up to 3 seconds, so it verifies the settled screen rather than transient frames during load; `README.md` describes it simply as failing on "a hidden number shown".
- Hovering "Get more views" inside a chart-choosing card lights the card's accent border (`.card-chooser:hover`).

## Test quality

Tests added or modified: 20 test files across `apps/api`, `apps/site`, `apps/web`, and `packages/database` (including `f5274956` in `components.test.ts`). Base-checkout oracle (`git worktree add` at `10f18305`) was not re-run because `git worktree add` stays out of a non-Claude run; pre-PR review 1 recorded 207 declarations, 192 red at base and 15 green at base (13 Everything-unchanged guards with red Revenue only partners, plus 2 legitimate guards at `route.test.ts:55` and `app.test.ts:6396`). Reading audit of all 20 files at HEAD `f5274956` confirmed the same tautology and rule violations as review 1: one pure copy test, three copy-assertion sites, and four duplicates (Finding 3); three assertions that cannot go red in the Revenue only list tests (Finding 4); and four walked-past regex tag strips in `components.test.ts` (Finding 5). No unread snapshots, no assertion-free tests, and no test mocks the unit under test (`analytics.ts` is mocked as the telemetry boundary).

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm check:private` (tree and `--range origin/main..HEAD`), the 20 touched test files + `packages/releases` (Testcontainers Postgres), and `pnpm test:browser` (149 steps, Chrome) are all green at `f5274956`. `docs/reviews/stillstats-99/repro/repro-revenue-only-loading-layout.test.ts` sits outside Vitest's `include` glob so CI's `pnpm test` does not run it, while `pnpm lint` checks it.
- **Commit hygiene:** Working tree is clean at `f5274956`; commit this review doc alone with the subject `stillstats#99 pre-PR review 2`.
- **Likely reviewer asks:** The highlight title (`Revenue only, and Get more views`) is approved in #105; both Studio URLs were verified by hand on live YouTube on 2026-12-01 (#100); both OpenPanel events carry no IDs and are listed in `README.md`; migration `0050_preferences_view.sql` adds a nullable column only.

## Verdict

Ready to open the PR (or proceed to merge) with follow-ups. No finding is CRITICAL, HIGH, or MEDIUM. All six confirmed findings are LOW (two loading-placeholder layout jumps in Revenue only, test-rule and cannot-go-red cleanups, four walked-past regex tag strips in `components.test.ts`, and comment hygiene); they can be remediated via `/pr-review-remediate docs/reviews/stillstats-99/pre-pr-review-2.md` or filed as follow-ups — none blocks the PR.
