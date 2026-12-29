# Pre-PR review: stillstats#92 Extension engaged views on Studio's new video analytics page

**Branch:** `stillstats-92-studio-hub-overview` vs `origin/main` (merge-base `27f14e617df7258bee8e399cec4b9506d9eb74bf`, Merge pull request #856 from nick-vogel/t3/clean-up-prs-issues-stillstats)
**Reviewed at:** HEAD `ee2c62400eb31dcaa3e8c60542209f14feb1ef61` (stillstats#92 Show engaged views on Studio's new video analytics page), 0 files with uncommitted changes, 15 files total, +1389 / −54
**Reviewed against:** [stillstats#92](https://github.com/nick-vogel/stillstats/issues/92), `AGENTS.md`, `.claude/rules/` (`public-repository`, `testing`, `youtube-test-limits`), global review rules (`whole-surface-of-a-change`, `tests-can-go-red`, `tests-state-a-rule`, `comments-must-be-load-bearing`, `nearest-in-repo-precedent`), `CONTEXT.md`, `docs/adr/0008-studio-only-extension-on-the-official-api.md`, `docs/adr/0016-studio-by-default-www-youtube-com-on-request.md`, `apps/site/privacy.html`, and `apps/extension/src/first-run.ts`
**Date:** 2026-12-28
**Reviewer:** Gemini through Antigravity (Gemini Neon, high) + verify pass

## What was verified and how

| Check                                | Method                                                                                                                                                                                                                                               | Result                                                                                                                                                                                                                                                                      |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Surface and history                  | Checked branch, merge-base (`27f14e61`), HEAD (`ee2c6240`), `git status --porcelain`, and all 15 changed files against `stillstats#92`.                                                                                                              | Clean working tree, 1 commit, 15 files (+1389 / −54).                                                                                                                                                                                                                       |
| Extension typecheck                  | `pnpm --filter @creator-analytics/extension typecheck`                                                                                                                                                                                               | Passed (`wxt prepare && tsc -p tsconfig.json && tsc -p test/tsconfig.json`).                                                                                                                                                                                                |
| Lint and Google test limits          | `pnpm lint` (`biome check . && node lint/test-limits.mjs`)                                                                                                                                                                                           | Passed (0 errors; 134 pre-existing repo warnings outside this branch's files).                                                                                                                                                                                              |
| Extension test suite                 | `pnpm vitest run apps/extension`                                                                                                                                                                                                                     | Passed: 38 test files, 1,137 tests.                                                                                                                                                                                                                                         |
| Extension build (Chrome and Firefox) | `pnpm --filter @creator-analytics/extension build`                                                                                                                                                                                                   | Passed (both `chrome-mv3` and `firefox-mv3`, using fallback fonts).                                                                                                                                                                                                         |
| Public repository and privacy checks | `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`; scripted inspection of all 5 new HTML fixtures for scripts, styles, SVGs, inline handlers, IDs, and sample figures against `apps/extension/test/fixtures/studio/README.md`. | Passed: zero forbidden tags, handlers, or private terms; all sample values match `README.md`.                                                                                                                                                                               |
| Phase 4.5 base-checkout test oracle  | Not run (non-Claude reviewer rules forbid `git worktree add`).                                                                                                                                                                                       | Manually verified all 10 test blocks in `analytics-hub.test.ts` plus edits in `studio-surfaces.test.ts` and `page-boundary.test.ts` against `$BASE` source (`git show`), confirming each asserts behaviour absent at `$BASE` and none is a removal test or tautology shape. |
| Phase 5 repro execution              | `pnpm vitest run --config docs/reviews/stillstats-92/repro/vitest.config.ts`                                                                                                                                                                         | Confirmed 2 defects (3 failing repro tests) in `page-watcher.ts` and `analytics.ts`.                                                                                                                                                                                        |
| Live YouTube Studio browser check    | Not run (requires Nick's signed-in YouTube Studio session in Chrome).                                                                                                                                                                                | Covered by the hand check recorded in `apps/extension/src/surfaces/analytics-hub.test.ts:7-10`.                                                                                                                                                                             |

**Overall:** The branch cleanly implements engaged views on Studio's new `/video/<id>/analytics/hub_overview` page with well-sanitized fixtures, accurate period mapping (including the CJK month guard and `"Lifetime"` fallback), intact privacy boundaries, and strong unit coverage. Two MEDIUM defects were confirmed by execution in the new in-place period-change machinery: switching directly between two More-menu periods via a text-node update is unobserved by `MutationObserver`, and `stillOnPeriod()` allows an in-flight read to draw onto a connected page whose selected period or video target ID has gone missing. Fix both before opening the PR.

## Approach decisions

- **In-place period observation on `hub_overview`:** Keep `watchPage`'s `MutationObserver` scoped so `characterData: true` is enabled only when a mounted `Surface` opts in (`observeCharacterData?: true` on `Surface`, set by `videoAnalyticsPage`). Do not enable `characterData: true` unconditionally in `page-watcher.ts`, because `watchPage` is shared with `apps/extension/src/entrypoints/youtube.content.ts` where video playback timer ticks mutate text nodes every second.
- **In-flight period guard when `keyMetricsIn` returns `undefined`:** Preserve `redrawnFrom` timing semantics when Studio detaches `header` (`!header.isConnected`), while refusing to draw when `header` is still connected and `keyMetricsIn(document, url)` returns `undefined`.

## Confirmed Issues

### 1. Switching between two More-menu periods via a text-node update leaves the previous period's engaged views on screen — MEDIUM

- **Location:** `apps/extension/src/surfaces/page-watcher.ts:627-631` (with `apps/extension/src/surfaces/analytics.ts:165-168`)
- **Attribution:** Introduced by `ee2c6240` (`stillstats#92 Show engaged views on Studio's new video analytics page`). At merge-base `27f14e61`, `page-watcher.ts:626` observed `{ childList: true, subtree: true, attributeFilter: ['href'] }`; `ee2c6240` added `'aria-selected'` to catch in-place period switches on `hub_overview`, leaving More-to-More text-node switches unobserved (`whole-surface-of-a-change`).
- **Real-world trigger:** On `/video/<id>/analytics/hub_overview`, the creator picks one period from the More menu (for example `"90 days"`, which sets `aria-selected="true"` on the `[role="combobox"]` chip) and then picks a second period from the More menu (for example `"First 24 hours"`, `"365 days"`, or a year/month). `aria-selected` stays `"true"` on that same combobox button. If Studio updates the chip label's existing text node in place (`characterData`, standard in Polymer/Lit bindings) without a trailing `childList` mutation (for example when the dropdown hides via CSS/attributes and the chart updates attributes in place or has no points), `watchPage` never runs a pass and silently leaves the first period's engaged views (and link window, with no `"Lifetime"` label) under the second period's Views figure. **MEDIUM, capped:** upgrade to HIGH if live Studio in Chrome mutates the More combobox text node in place without a trailing `childList` mutation (check during the `stillstats#92` Chrome hand check by switching `"90 days"` -> `"First 24 hours"` -> `"365 days"`).

**Evidence** — `apps/extension/src/surfaces/page-watcher.ts:627-631`:

```ts
  observer.observe(document, {
    childList: true,
    subtree: true,
    attributeFilter: ['href', 'aria-selected'],
  })
```

**Failure mode** — Load `video-analytics-hub-90-days.html` (where `[role="combobox"]` already has `aria-selected="true"` and `.ytChipShapeText` holds `"90 days"`), wait for `last90` to render, then update the `.ytChipShapeText` text node's `nodeValue` to `"First 24 hours"`. Executed repro (`finding 1` in `docs/reviews/stillstats-92/repro/hub-period-repro.test.ts`): `windows()` stayed `['last90']` instead of `['last90', 'lifetime']`, leaving the 90-day figure drawn without `"Lifetime"`.

**Recommended fix** — Opt into `characterData: true` from `videoAnalyticsPage` through `Surface`:

```diff
--- a/apps/extension/src/surfaces/page-watcher.ts
+++ b/apps/extension/src/surfaces/page-watcher.ts
@@ -80,6 +80,7 @@ const placementOf = (answer: PlaceAnswer): Placement =>
 export interface Surface {
   name: ExtensionSurface
   isOn(url: string): boolean
+  observeCharacterData?: true
   sweep?(document: Document, passAgain: () => void): void
   found?(document: Document, url: string): boolean
```

```diff
--- a/apps/extension/src/surfaces/page-watcher.ts
+++ b/apps/extension/src/surfaces/page-watcher.ts
@@ -627,6 +628,7 @@ export function watchPage({
   observer.observe(document, {
     childList: true,
     subtree: true,
     attributeFilter: ['href', 'aria-selected'],
+    ...(surfaces.some((surface) => surface.observeCharacterData) ? { characterData: true } : {}),
   })
```

```diff
--- a/apps/extension/src/surfaces/analytics.ts
+++ b/apps/extension/src/surfaces/analytics.ts
@@ -165,6 +165,7 @@ export function videoAnalyticsPage(options: SurfaceOptions): Surface {
   return {
     name: 'analytics',
     isOn: isVideoAnalytics,
+    observeCharacterData: true,
     found: (document, url) => keyMetricsIn(document, url) !== undefined,
```

**Remediation brief**

- **Design intent:** `watchPage` observes DOM mutations to re-run surface placement without polling, throttled by `passEveryMs` (250ms). On Studio's new analytics page (`hub_overview`), switching periods changes neither the URL nor, for consecutive More-menu selections, `aria-selected`, so the surface must also react to `characterData` mutations. `watchPage` is shared with `apps/extension/src/entrypoints/youtube.content.ts`, where watching `characterData` globally would wake all four youtube.com surfaces on every video playback timer tick; gating `characterData: true` on `Surface.observeCharacterData` scopes it to Studio watchers while keeping `watcher.stop()` teardown in one observer. Update the comment above `observer.observe` in `page-watcher.ts` to document the More-menu text-node change alongside `aria-selected`.
- **Full surface:**
  - `apps/extension/src/surfaces/page-watcher.ts:80-86` (`Surface` interface)
  - `apps/extension/src/surfaces/page-watcher.ts:623-631` (`observer.observe` and its comment)
  - `apps/extension/src/surfaces/analytics.ts:165-168` (`videoAnalyticsPage` surface definition)
  - `apps/extension/src/surfaces/analytics-hub.test.ts:158-200` (add a test covering a More-menu text-node update while `aria-selected` stays `"true"`)
  - `apps/extension/src/surfaces/page-watcher.test.ts` (verify `characterData` is observed only when a surface sets `observeCharacterData: true`, so `youtubeSurfaces` is unaffected)
- **Must preserve:** `childList: true`, `subtree: true`, and `attributeFilter: ['href', 'aria-selected']` on all `watchPage` callers; zero `characterData` wakeups on `youtubeSurfaces` (`apps/extension/src/entrypoints/youtube.content.ts`); zero extra API reads when an unrelated text node mutates on `hub_overview` (`videoRowPlacer` keeps the existing placement via `placed.get(after)`). Pinned by `apps/extension/src/surfaces/page-watcher.test.ts`, `apps/extension/src/surfaces/analytics.test.ts`, `apps/extension/src/surfaces/analytics-hub.test.ts`, and `apps/extension/src/surfaces/youtube-surfaces.test.ts`.
- **Do not touch:** `apps/extension/src/selectors/analytics.ts:82-85` (`hubPeriodIn` reading `chip.textContent` and `chip.matches('[role="combobox"]')`) and `apps/extension/test/page-boundary.test.ts:72-88` (see Reviewed and Dismissed).
- **Proof:** `pnpm vitest run --config docs/reviews/stillstats-92/repro/vitest.config.ts` (`finding 1` fails now with `expected [ 'last90' ] to deeply equal [ 'last90', 'lifetime' ]` and must pass after the fix), followed by `pnpm vitest run apps/extension` and `pnpm --filter @creator-analytics/extension typecheck`.

---

### 2. `stillOnPeriod()` treats an absent period or section as still matching, drawing an in-flight read onto an invalid page and permanently emitting `extension_surface_shown` — MEDIUM

- **Location:** `apps/extension/src/surfaces/analytics.ts:179-182`
- **Attribution:** Introduced by `ee2c6240` (`stillstats#92 Show engaged views on Studio's new video analytics page`). `git show 27f14e61:apps/extension/src/surfaces/analytics.ts` had no `stillOnPeriod`; `git log -S stillOnPeriod` resolves only to `ee2c6240`.
- **Real-world trigger:** On `/video/<id>/analytics/hub_overview`, while an engaged-views read is in flight, Studio transiently clears `aria-selected="true"` on the active period chip (e.g., deselecting the old tab before selecting the new one during a period switch) while keeping `.ytcpItemSectionRendererItems` connected in the DOM, or updates `data-target-id` on the section to another video's id before WXT reports the navigation. Because `stillOnPeriod()` returns `!now || (now.window === window && now.label === label)`, `now === undefined` evaluates to `true`, `after.isConnected` is still `true`, and `videoRowPlacer` draws the stale figure and line and returns `shownFrom(...)`. `watchPage` immediately marks `'analytics'` as `found` and `shown` and permanently emits `extension_surface_shown` for the invalid state (suppressing `extension_surface_missing` if no valid period arrives and preventing accurate `extension_surface_shown` telemetry when the real period later renders). **MEDIUM, capped:** upgrade to HIGH if live Studio in Chrome clears `aria-selected` during period transitions or reuses `<ytcp-item-section-renderer>` across videos by mutating `data-target-id` in place.

**Evidence** — `apps/extension/src/surfaces/analytics.ts:179-182`:

```ts
      const stillOnPeriod = () => {
        const now = keyMetricsIn(document, url)?.period
        return !now || (now.window === window && now.label === label)
      }
```

**Failure mode** — Start a read on `video-analytics-hub-28-days.html`. Before the read resolves, either (a) set `aria-selected="false"` on all period chips, or (b) change the section's `data-target-id` to `video_overview_time_period_dependent_section_ownvideo001`. Resolve the read. Executed repro (`finding 2` and `finding 2b` in `docs/reviews/stillstats-92/repro/hub-period-repro.test.ts`): both hosts (`line` with `window=last28` and `figure` with `9,999`) are drawn into the DOM before the next 250ms tick, and `watchPage` permanently reports `{ name: 'extension_surface_shown', surface: 'analytics', ms: 50, fromCache: false }`.

**Recommended fix** — Treat `now === undefined` as still current only when `header` has been detached (preserving `videoRowPlacer`'s `redrawnFrom` branch), and return `false` when `header` is still connected:

```diff
--- a/apps/extension/src/surfaces/analytics.ts
+++ b/apps/extension/src/surfaces/analytics.ts
@@ -179,7 +179,7 @@ export function videoAnalyticsPage(options: SurfaceOptions): Surface {
       const stillOnPeriod = () => {
         const now = keyMetricsIn(document, url)?.period
-        return !now || (now.window === window && now.label === label)
+        return now ? now.window === window && now.label === label : !header.isConnected
       }
```

**Remediation brief**

- **Design intent:** `videoRowPlacer` distinguishes two in-flight cancellations: `!current()` returns `cutFrom(...)` (navigation or period change; discards the read without opening a `nav.redrawn` timing chain) and `!after.isConnected` returns `redrawnFrom(...)` (Studio detached and is redrawing the element for the same page/period; preserves the first pass's start time and `fromCache` result in `watchPage`). When `header` (`after`) is still connected in the DOM and `keyMetricsIn(document, url)` returns `undefined`, the page no longer has a valid selected period, video section, or dashboard link, so `stillOnPeriod()` must return `false` to prevent drawing onto the invalid page and emitting a bogus `extension_surface_shown`.
- **Full surface:**
  - `apps/extension/src/surfaces/analytics.ts:179-182` (`stillOnPeriod`)
  - `apps/extension/src/surfaces/analytics-hub.test.ts:183-200` (add tests covering `aria-selected` cleared and `data-target-id` changed while a read is in flight)
- **Must preserve:**
  - When Studio detaches `header` (`.ytcpItemSectionRendererItems` on `hub_overview`, or `#key-metric-header` on the older page) while a read is in flight and redraws it for the same period, `!header.isConnected` is `true`, so `videoRowPlacer` still reaches `if (!after.isConnected) return redrawnFrom(...)` and preserves timing/cache attribution.
  - When Studio replaces `section` with a section for a different period while a read is in flight, `now` is defined with the new period, so `stillOnPeriod()` returns `false` and `videoRowPlacer` returns `cutFrom(...)`.
  - All existing older-page and hub tests in `apps/extension/src/surfaces/analytics.test.ts`, `apps/extension/src/surfaces/analytics-hub.test.ts`, and `apps/extension/src/surfaces/video-row.test.ts`.
- **Do not touch:** `apps/extension/src/surfaces/video-row.ts:171-174` (the `if (!current())` / `if (!after.isConnected)` contract is shared across `card` and `analytics` and works as designed when `stillOnPeriod` returns the right boolean).
- **Proof:** `pnpm vitest run --config docs/reviews/stillstats-92/repro/vitest.config.ts` (`finding 2` and `finding 2b` both fail now — drawing both hosts and emitting `extension_surface_shown` — and must pass after the fix), followed by `pnpm vitest run apps/extension`.

## Needs Further Investigation

None. (Live visual rendering in Chrome light/dark themes and real Studio's live DOM update pattern when switching periods remain covered by the explicit hand check on `stillstats#92`, as documented in `analytics-hub.test.ts:7-10`.)

## Reviewed and Dismissed

- **"Since published" mapping to `lifetime` with `"Lifetime"` label (`analytics.ts:74-79`, `analytics-hub.test.ts:113-126`)** — Deliberate product distinction matching the older page (`analytics.test.ts:204`, `README.md:18`): a video can be uploaded before it is published, so "Since published" differs from Stillstats's `lifetime` ("Since uploaded") and must label the figure `"Lifetime"`. Do not change.
- **`windowsByDays[days]` lookup without `Object.hasOwn` (`analytics.ts:60`)** — `days` is matched by `/\d+/g` (ASCII digits only) and cannot match any `Object.prototype` key.
- **`hubWindowOf` multilingual and More-menu disambiguation (`analytics.ts:51-60`)** — Rejects multi-number custom ranges (`others.length > 0`), years (`2026`), `"First 24 hours"` (`24`), and CJK month numbers in the More menu (`fromMenu && Number(days) <= 12`, e.g. `"7月"`), while mapping 7/28/90/365 day windows across Western-digit locales; non-ASCII-digit locales degrade safely to `lifetime` with `"Lifetime"` rather than showing an unlabelled wrong period.
- **`hubViewsNumberRowIn` first-card selector and missing Views number handling (`selectors/analytics.ts:67-76`, `analytics.ts:216-218`)** — Scoped inside `section` for `videoId`, chains `?.querySelector('ytcp-simple-metric-view-model')` on the first `yt-card-view-model` so a missing Views number never falls through to Watch time, and `analytics.ts:216` returns `redrawnFrom(..., 'not-found')` so `extension_surface_shown` is not reported without the figure.
- **CSS selector safety in `hubSectionIn` (`selectors/analytics.ts:51-55`)** — `videoId` is validated by `videoIdOf` (`/^\/video\/([\w-]{11})(?:\/|$)/`) to `[A-Za-z0-9_-]`; no selector injection is possible.
- **`:host` font declarations in `hubFigureStyle` and `hubLineStyle` (`render.ts:103,123`)** — The author verified against live Studio that Studio's `div` reset clears `padding` (hence `margin-inline-start: 16px` lives inside the shadow root on `.label, .figure, .period`) and sets no colour or background; final visual check in light/dark themes is part of the `stillstats#92` Chrome hand check.
- **Privacy boundary exception in `apps/extension/test/page-boundary.test.ts:67-88`** — ADR 0008, `apps/site/privacy.html:115`, and `apps/extension/src/first-run.ts:13` all explicitly state that the extension reads the selected analytics period on Studio and never a number; the test pins the single `chip.textContent` line in `selectors/analytics.ts` so any other page text read still fails.
- **Store screenshot scripts (`apps/extension/test/screenshot/take-screenshots.ts`, `studio-fixtures.ts`)** — Untouched by design; store screenshots depend on full saves and local `studio.css`, and `stillstats#92` does not ask to retake them.
- **Sanitization of the five new HTML fixtures (`apps/extension/test/fixtures/studio/video-analytics-hub-*.html`)** — Verified against `.claude/rules/public-repository.md` and `README.md`: no scripts, styles, SVGs, inline event handlers, real IDs, or real creator figures remain, and `pnpm check:private --range origin/main..HEAD` passes.
- **Older analytics page and non-overview routes (`studio-url.ts`, `analytics.ts`, `render.ts`)** — `/hub_overview/explore` and non-overview tabs (`hub_reach`, etc.) are excluded, and all existing `analytics.test.ts` cases on the older page pass unchanged.

## Minor / nits

- `CONTEXT.md:332` still describes the video's analytics page figure as "centred under Studio's number", which matches the older narrow tile (`figureStyle`) while the new wide Views card (`hubFigureStyle`) aligns the figure to the start at 16px. Worth a one-line clarification in `CONTEXT.md` when convenient.

## Test quality

Tests added: 1 file (`apps/extension/src/surfaces/analytics-hub.test.ts`, 15 test cases across 10 blocks) plus 1 case added in `studio-surfaces.test.ts` and 1 assertion updated in `page-boundary.test.ts` · green against `$BASE` (assert nothing new): 0 (full base-checkout oracle not executed because non-Claude reviewer rules forbid `git worktree add`; manually verified every test against `$BASE` source via `git show`, and each asserts behaviour absent on `27f14e61`) · removal tests: 0 · tautology shapes found: 0. All new tests assert real DOM output, request payloads, link URLs, or usage events, and `analytics-hub.test.ts` opens with a complete `// Limits:` header naming the Chrome hand check.

## Before opening the PR

- **CI readiness:** Extension typecheck, lint (`biome check . && node lint/test-limits.mjs`), extension unit tests (1,137/1,137), Chrome and Firefox builds, and `pnpm check:private --range origin/main..HEAD` all pass. Re-run after fixing Findings 1 and 2 (and run `pnpm test` across the full suite before committing, per repo merge rules).
- **Commit hygiene:** Clean branch (1 commit `ee2c6240`). When remediating, fold Findings 1 and 2 into focused commits with regression tests in `analytics-hub.test.ts` and `page-watcher.test.ts`.
- **Likely reviewer asks:** Chrome light/dark screenshots from the `stillstats#92` hand check (including switching across the three tabs and consecutive More-menu periods).

## Verdict

**Not ready** to open a PR yet. Gate: fix the two Confirmed **MEDIUM** findings (Finding 1: observe `characterData` for `videoAnalyticsPage` so consecutive More-menu period picks update engaged views; Finding 2: tighten `stillOnPeriod()` so an in-flight read never draws onto a connected page with no selected period or another video's mutated section), verify both with `docs/reviews/stillstats-92/repro/vitest.config.ts` and the full test suite, and complete the live Chrome hand check recorded on `stillstats#92`.
