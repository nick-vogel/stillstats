# Pre-PR review: stillstats#857 Show engaged views on Studio's Content list again (adversarial)

**Branch:** `stillstats-857-content-list` vs `origin/main` (merge-base `aa8f975b3ee00354051158cbe41c7fb535affa00` Merge pull request #862 from nick-vogel/stillstats-92-studio-hub-overview)
**Reviewed at:** HEAD `5c66f26642404fda04c0edcb75899adcf3f697c4` (stillstats#857 pre-PR review 1), 0 uncommitted files, 12 files total, +4672 / −14
**Reviewed against:** `nick-vogel/stillstats#857` (and `nick-vogel/stillstats#544`), `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, `.claude/rules/youtube-test-limits.md`, `docs/adr/0008-studio-only-extension-on-the-official-api.md`
**Date:** 2026-12-29
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

| Check                                                                                                                                                                                                              | Method                                                                                                              | Result                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Extension unit and surface suite                                                                                                                                                                                   | `pnpm exec vitest run apps/extension`                                                                               | Passed (38 files, 1,156 tests)                                                             |
| Monorepo typecheck                                                                                                                                                                                                 | `pnpm typecheck`                                                                                                    | Passed (19 workspace projects, including extension `wxt prepare` and `test/tsconfig.json`) |
| Extension production build                                                                                                                                                                                         | `pnpm --filter @creator-analytics/extension build`                                                                  | Passed (`chrome-mv3` and `firefox-mv3` built cleanly)                                      |
| Lint and test-limits check                                                                                                                                                                                         | `pnpm exec biome check <7 changed TS files>` and `node lint/test-limits.mjs`                                        | Passed (0 errors on changed files; `test-limits.mjs` exited 0)                             |
| Public repository private-terms check                                                                                                                                                                              | `pnpm check:private --range aa8f975b3ee00354051158cbe41c7fb535affa00..HEAD` (with local private-terms list present) | Passed (exit 0)                                                                            |
| Attack 1: `pageTitleIn` with an earlier hidden `ytcp-content-section`                                                                                                                                              | Vitest repro `docs/reviews/stillstats-857/repro/multiple-content-sections.test.ts`                                  | **Broke** (LOW; line attaches to hidden section instead of `#video-list`'s section)        |
| Attack 2: `ytcp-entity-page-header` replaced in place with toggled `.ytcpContentSectionHeaderPageHeader`                                                                                                           | Vitest repro `docs/reviews/stillstats-857/repro/title-redraw-inset-drift.test.ts`                                   | **Broke** (LOW; connected sibling line keeps stale `inset: false` style)                   |
| Attack 3: rapid tab switches Videos -> Shorts (in-flight read) -> Live on 2026-12-28 fixtures                                                                                                                      | Executed in Vitest against `contentList` + `watchPage`                                                              | Held                                                                                       |
| Attack 4: navigating from 2026-12-28 Videos tab to non-video tabs (`playlists`, `posts`, `podcasts`, `collabs`, `promotions`)                                                                                      | Executed in Vitest against `contentList` + `watchPage` + `isContentList`                                            | Held                                                                                       |
| Attack 5: failure paths and all status lines (`signed-out`, `channel-not-in-stillstats`, `refused`, `failed`, `host-access-withheld`, sync throw, async reject, sign-in recovery) on all three 2026-12-28 fixtures | Executed in Vitest against `contentList` + `watchPage`                                                              | Held                                                                                       |
| Attack 6: Live tab row 6 (empty `.tablecell-views` cell, `own_vid_059`) under figure, `awaitingProcessing`, and omitted API responses                                                                              | Executed in Vitest on `content-list-live.html`                                                                      | Held                                                                                       |
| Attack 7: dropping and restoring `ytcp-entity-page-header` on 2026-12-28 fixture                                                                                                                                   | Executed in Vitest on `content-list-videos.html`                                                                    | Held                                                                                       |
| Attack 8: `renderPageLine` inset CSS rules (`margin-inline-start: 32px`, preserved `padding: 0.5em 0`, no clipping) across all `PageView` kinds                                                                    | Executed in Vitest against `renderPageLine`                                                                         | Held                                                                                       |
| Attack 9: `take-screenshots.ts` region selectors across 2026-10-10 and 2026-12-28 fixtures                                                                                                                         | Executed in Vitest against all four Content list fixtures                                                           | Held                                                                                       |
| Attack 10: fixture scrub rules (`public-repository.md`, `README.md`) and base-selector red check                                                                                                                   | Executed in Vitest over raw HTML and DOM of all three 2026-12-28 fixtures                                           | Held                                                                                       |
| Attack 11: `swapStudioPage` combined with updated `take-screenshots.ts` region selector on `content-list.html`                                                                                                     | Executed in Vitest against `swapStudioPage`                                                                         | Held                                                                                       |
| Attack 12: multi-surface `studioSurfaces` navigation across `dashboard`, 2026-12-28 Content tabs, `video-analytics-hub-28-days`, and 2026-10-10 `content-list`                                                     | Executed in Vitest against `studioSurfaces` + `watchPage`                                                           | Held                                                                                       |
| Caller contract for `renderPageLine` required `inset: boolean`                                                                                                                                                     | `git grep renderPageLine` + `pnpm typecheck`                                                                        | Cleared                                                                                    |
| Concurrency and failure paths on `saved-pages.ts` `StudioPage` additions                                                                                                                                           | Code inspection of `apps/extension/src/surfaces/saved-pages.ts`                                                     | Cleared                                                                                    |
| Concurrency and failure paths on `take-screenshots.ts` selector change                                                                                                                                             | Code inspection of `apps/extension/test/screenshot/take-screenshots.ts`                                             | Cleared                                                                                    |

**Overall:** The branch delivers what stillstats#857 and stillstats#544 ask for: Videos, Shorts and Live tabs on the 2026-12-28 Studio markup all show engaged views, the heading pill, and the inset page line, the 2026-10-10 fixture still passes without inset, and all three new fixtures are cleanly scrubbed. Two edge-case breaks were proved by execution, both on synthetic DOM states with no known real Studio user path, so both cap at LOW and are follow-up items rather than merge blockers.

## Confirmed Issues

### 1. `pageTitleIn` matches the first `ytcp-content-section` in the document instead of the section holding `#video-list` — LOW

- **Location:** `apps/extension/src/selectors/content-list.ts:21-23` (called at `apps/extension/src/surfaces/content-list.ts:78` and `apps/extension/src/surfaces/content-list.ts:392`)
- **Attribution:** Introduced by `be78cca06f726011441f782a73e774175724842e` (`stillstats#857 Show engaged views on Studio's Content list again`). At merge-base `aa8f975b3ee00354051158cbe41c7fb535affa00`, `git show "$BASE":apps/extension/src/selectors/content-list.ts` line 20 queried `ytcp-content-section#video-list > ytcp-entity-page-header`, which was anchored by `#video-list`. Dropping `#video-list` left `ytcp-content-section > ytcp-entity-page-header` unscoped across the document.
- **Real-world trigger:** No known real-world trigger in current YouTube Studio. In the saved Studio fixtures (`content-list.html`, `dashboard.html`, `video-analytics.html`), `<ytcp-content-section>` appears only inside `<ytcp-animatable name="channel.videos">`. Capped at LOW because the repro injects a second preceding `<ytcp-content-section>` (manufactured DOM state); upgrade to MEDIUM if real Studio ever mounts another `<ytcp-content-section>` earlier in `.all-pages` (check in a signed-in Studio tab via `document.querySelectorAll('ytcp-content-section').length > 1` after visiting other Studio sections).

**Evidence** — `apps/extension/src/selectors/content-list.ts:21-23`:

```ts
export function pageTitleIn(document: Document): Element | null {
  return document.querySelector('ytcp-content-section > ytcp-entity-page-header')
}
```
And `apps/extension/src/surfaces/content-list.ts:72-79`:

```ts
function listPageIn(document: Document, url: string) {
  const list = videoListIn(document)
  const header = list && tableHeaderIn(list)
  const heading = header && viewsHeadingIn(header)
  const wordLine = heading && viewsWordLineIn(heading)
  const title = pageTitleIn(document)
```

**Failure mode** — When a preceding hidden `<ytcp-animatable>` contains another `<ytcp-content-section><ytcp-entity-page-header>` ahead of the active Content section holding `ytcp-video-section-content#video-list`, `pageTitleIn(document)` returns the hidden section's header. `contentList` then inserts the "Data from Stillstats as of ..." line after the hidden header (`lineAfterHiddenTitle: true`) and places no line under the visible Content list header (`lineAfterActiveTitle: false`), while still rendering the Views pill and row figures in the active section. Proved by `docs/reviews/stillstats-857/repro/multiple-content-sections.test.ts`.

**Recommended fix** — Scope `pageTitleIn` to `list`'s enclosing `ytcp-content-section` instead of querying the whole document:

```diff
--- a/apps/extension/src/selectors/content-list.ts
+++ b/apps/extension/src/selectors/content-list.ts
@@ -18,8 +18,11 @@ export function videoListIn(document: Document): Element | null {
  * words, which Studio translates.
  */
-export function pageTitleIn(document: Document): Element | null {
-  return document.querySelector('ytcp-content-section > ytcp-entity-page-header')
+export function pageTitleIn(list: Element): Element | null {
+  return (
+    list.closest('ytcp-content-section')?.querySelector(':scope > ytcp-entity-page-header') ?? null
+  )
 }
```
```diff
--- a/apps/extension/src/surfaces/content-list.ts
+++ b/apps/extension/src/surfaces/content-list.ts
@@ -75,7 +75,7 @@ function listPageIn(document: Document, url: string) {
   const header = list && tableHeaderIn(list)
   const heading = header && viewsHeadingIn(header)
   const wordLine = heading && viewsWordLineIn(heading)
-  const title = pageTitleIn(document)
+  const title = list && pageTitleIn(list)
   const youtubeChannelId = channelIdOf(url)
   const rows = list ? videoRowsIn(list) : []
   const ids = [...new Set(rows.flatMap((row) => rowIdOf(row) ?? []))].sort()
@@ -389,7 +389,7 @@ export function contentList(options: SurfaceOptions): Surface {
       const headingNow = viewsHeadingIn(header)
       const wordLineNow = headingNow && viewsWordLineIn(headingNow)
-      const titleNow = pageTitleIn(document)
+      const titleNow = pageTitleIn(list)
       if (!current()) return cutFrom(read.state === 'read' && read.answer.fromCache)
```

**Remediation brief**

- **Design intent:** Every Content list selector except `videoListIn(document)` is scoped to the list element it belongs to (`tableHeaderIn(list)`, `viewsHeadingIn(header)`, `viewsWordLineIn(heading)`, `videoRowsIn(list)`). Scoping `pageTitleIn(list)` via `list.closest('ytcp-content-section')` ties the page header to the same section as `#video-list` without needing `#video-list` on `ytcp-content-section`. If Studio ever moves `#video-list` outside `ytcp-content-section` (for instance into a detached portal), `pageTitleIn(list)` returns `null` and the surface fails closed by reporting `extension_surface_missing` rather than attaching to an unrelated section.
- **Full surface:**
  - `apps/extension/src/selectors/content-list.ts:21-23` (`pageTitleIn` definition and JSDoc)
  - `apps/extension/src/surfaces/content-list.ts:78` (`listPageIn`)
  - `apps/extension/src/surfaces/content-list.ts:392` (`place` post-read re-check)
  - `apps/extension/test/screenshot/take-screenshots.ts:196` (symmetric screenshot region selector; optional to keep aligned as `document.querySelector('ytcp-video-section-content#video-list')?.closest('ytcp-content-section')?.querySelector(':scope > ytcp-entity-page-header').getBoundingClientRect()`)
- **Must preserve:**
  - Returning `null` when `list` is missing, when `list` has no ancestor `ytcp-content-section`, or when `ytcp-content-section` has no direct `ytcp-entity-page-header` child.
  - All 122 tests in `apps/extension/src/surfaces/content-list.test.ts` (including 2026-10-10 `content-list.html` and all three 2026-12-28 tab fixtures) and `apps/extension/src/surfaces/studio-surfaces.test.ts` and `apps/extension/test/page-boundary.test.ts`.
  - At `apps/extension/src/surfaces/content-list.ts:394`, `!header.isConnected` continues to reject a replaced `list` before `titleNow` is used.
- **Do not touch:** `videoListIn` (`apps/extension/src/selectors/content-list.ts:5-7`) and `isContentList` (`apps/extension/src/surfaces/studio-url.ts:39-41`), both held under Attacks 3, 4, 9, and 12 in Reviewed and Dismissed.
- **Proof:**

  ```sh
  pnpm exec vitest run --config docs/reviews/stillstats-857/repro/vitest.config.ts --root . docs/reviews/stillstats-857/repro/multiple-content-sections.test.ts
  ```

---

### 2. Reused Content list page line does not update its inset style when `ytcp-entity-page-header` is replaced in place with a toggled inset class — LOW

- **Location:** `apps/extension/src/surfaces/content-list.ts:356-362` (and `answered` state at `apps/extension/src/surfaces/content-list.ts:121-136`, `413`, `422`, `433`)
- **Attribution:** Introduced by `be78cca06f726011441f782a73e774175724842e` (`stillstats#857 Show engaged views on Studio's Content list again`). `git log --oneline --reverse -S'titleIsInset' "$BASE..HEAD"` shows `be78cca0` added `titleIsInset` and `inset: titleIsInset(title)` in `placePageElements` without tracking the applied `inset` state on `answered`. Before `be78cca0`, `renderPageLine` did not depend on `title`'s class, so keeping a connected sibling line after `title.replaceWith(...)` produced the same output.
- **Real-world trigger:** No known real-world trigger in current YouTube Studio; requires Studio to render rows and a bare `<ytcp-entity-page-header>` first, and later replace that header in place with `.ytcpContentSectionHeaderPageHeader` while leaving the extension's sibling `<div>` connected. Capped at LOW because both attainability is unproven and the worst-case consequence is a 32px horizontal alignment offset on the page line (no wrong figures, no missing data, no broken interaction). Upgrade to MEDIUM only if a live Studio trace shows `<ytcp-entity-page-header>` hydrating `.ytcpContentSectionHeaderPageHeader` after `contentList` has already placed the line.

**Evidence** — `apps/extension/src/surfaces/content-list.ts:356-362`:

```ts
        if (
          answered.pageHosts.length === 0 ||
          !answered.pageHosts.every((host) => host.isConnected)
        ) {
          takeDownPage()
          answered.pageHosts = placePageElements(document, { title, heading, wordLine }, view)
        }
```

**Failure mode** — `placePageElements` inserts `line` via `title.after(line)` as a sibling of `title`, not a child. When `title.replaceWith(newTitle)` replaces `title` with a header whose `titleIsInset(newTitle)` value differs (e.g., gaining `.ytcpContentSectionHeaderPageHeader`), `line.isConnected` remains `true`, so on the next pass `answered.pageHosts.every((host) => host.isConnected)` stays `true`, `placePageElements` is skipped, and `line` keeps its stale `inset: false` stylesheet. Proved by `docs/reviews/stillstats-857/repro/title-redraw-inset-drift.test.ts`.

**Recommended fix** — Record `titleInset: boolean` on `answered` and re-place page elements when `titleIsInset(title)` changes or `answered.pageHosts[0]` is no longer `title.nextSibling`:

```diff
--- a/apps/extension/src/surfaces/content-list.ts
+++ b/apps/extension/src/surfaces/content-list.ts
@@ -130,6 +130,7 @@ export function contentList(options: SurfaceOptions): Surface {
         reads: VideosRead[]
         partial: boolean
         pageHosts: Element[]
+        titleInset: boolean
         placement: Placement
         at: number
       }
@@ -353,12 +354,16 @@ export function contentList(options: SurfaceOptions): Surface {
           return answeredHere && answered.read.state === 'read'
             ? redrawnFrom(answered.read.answer.fromCache, 'not-found')
             : 'not-found'
         }
+        const inset = titleIsInset(title)
         if (
           answered.pageHosts.length === 0 ||
+          answered.titleInset !== inset ||
+          answered.pageHosts[0] !== title.nextSibling ||
           !answered.pageHosts.every((host) => host.isConnected)
         ) {
           takeDownPage()
           answered.pageHosts = placePageElements(document, { title, heading, wordLine }, view)
+          answered.titleInset = inset
         }
         const shows = showInRows(document, rows, { ...answered, fresh: false })
@@ -410,7 +415,12 @@ export function contentList(options: SurfaceOptions): Surface {
       if (!headingNow || !titleNow) {
-        answered = { ...page, pageHosts: [], placement: view.kind !== 'line' ? 'shown' : 'placed' }
+        answered = {
+          ...page,
+          pageHosts: [],
+          titleInset: false,
+          placement: view.kind !== 'line' ? 'shown' : 'placed',
+        }
         takeDownPageAndRows(list)
         return redrawnFrom(read.state === 'read' && read.answer.fromCache, 'not-found')
       }
       if (view.kind !== 'line' && !wordLineNow) {
-        answered = { ...page, pageHosts: [], placement: 'shown' }
+        answered = { ...page, pageHosts: [], titleInset: false, placement: 'shown' }
         takeDownPageAndRows(list)
         return redrawnFrom(read.state === 'read' && read.answer.fromCache, 'not-found')
       }
@@ -430,7 +440,7 @@ export function contentList(options: SurfaceOptions): Surface {
       const shows = showInRows(document, rowsNow, { read, fresh: true })
       const placement: Placement = shows ? 'shown' : 'placed'
-      answered = { ...page, pageHosts, placement }
+      answered = { ...page, pageHosts, titleInset: titleIsInset(titleNow), placement }
       return answerOf(placement, read)
     },
   }
```

**Remediation brief**

- **Design intent:** `answered.pageHosts` caches the DOM hosts rendered for the current kept answer (`[line]` for a line state, `[line, pill]` for a figure state) so steady-state mutation passes do not tear down and recreate shadow hosts. Because `line` is placed as `title.nextSibling` and its shadow stylesheet depends on `titleIsInset(title)`, the cache is only valid while `line` is still connected, still immediately follows `title`, and still matches `titleIsInset(title)`. Note the fix's own boundary: `watchPage`'s `MutationObserver` (`apps/extension/src/surfaces/page-watcher.ts:637-642`) intentionally omits `'class'` from `attributeFilter` to avoid firing on hover/ripple animations, so an isolated `class` mutation on an unreplaced `title` with zero other DOM mutations would only refresh on the next pass; do not add `'class'` to `attributeFilter`.
- **Full surface:**
  - `apps/extension/src/surfaces/content-list.ts:121-136` (`answered` type)
  - `apps/extension/src/surfaces/content-list.ts:356-362` (kept-answer reuse guard)
  - `apps/extension/src/surfaces/content-list.ts:413`, `422`, `433` (all three assignments to `answered`)
- **Must preserve:**
  - Element identity (`sameElements(pageHosts(), shown)`) on steady-state passes and row-only redraws in `apps/extension/src/surfaces/content-list.test.ts` (since `title.nextSibling === answered.pageHosts[0]` and `titleIsInset(title) === answered.titleInset` hold whenever `title` is untouched).
  - Clean single-line deduplication on title redraws in `apps/extension/src/surfaces/content-list.test.ts:1070-1086`.
  - All 122 tests in `apps/extension/src/surfaces/content-list.test.ts` and `apps/extension/test/page-boundary.test.ts`.
- **Do not touch:** `MutationObserver` options in `apps/extension/src/surfaces/page-watcher.ts:637-642` and `insetLineStyle` in `apps/extension/src/surfaces/render.ts:126-128` (held under Attack 8 in Reviewed and Dismissed).
- **Proof:**

  ```sh
  pnpm exec vitest run --config docs/reviews/stillstats-857/repro/vitest.config.ts --root . docs/reviews/stillstats-857/repro/title-redraw-inset-drift.test.ts
  ```

## Reviewed and Dismissed

- held: Attack 3 (rapid tab switches Videos -> Shorts with in-flight read -> Live on 2026-12-28 fixtures) — late-arriving Shorts figures were discarded, Live rendered 6 row figures + 1 heading pill + 1 inset line, and `extension_surface_shown` fired twice (once for Videos, once for Live).
- held: Attack 4 (navigating from 2026-12-28 Videos tab to `playlists`, `posts`, `podcasts`, `collabs`, and `promotions`) — `isContentList` returned `false` on all five URLs, `watchPage` removed all 8 surface hosts cleanly, and no extra `read-videos` requests were sent.
- held: Attack 5 (failure paths and all status lines on all three 2026-12-28 fixtures, including synchronous throw and rejected promise from `ask`, plus sign-in click recovery) — every state rendered its expected status line directly after `ytcp-entity-page-header` with `margin-inline-start: 32px`, no pill, and no row figures, and clicking sign-in then signing in emitted `extension_sign_in_clicked` and transitioned cleanly to figures.
- held: Attack 6 (Live tab row 6 `own_vid_059` with empty `.tablecell-views` cell) — handled figure (`10,005`), `awaitingProcessing: true` (`Not processed yet`), and API omission (0 hosts in row 6) cleanly without errors or duplicate hosts.
- held: Attack 7 (dropping and restoring `ytcp-entity-page-header` on `content-list-videos.html`) — removing the header tore down all 8 hosts together, and restoring it brought back the inset line, pill, and all 6 row figures with 0 extra reads.
- held: Attack 8 (`renderPageLine` CSS for `inset: true` and `inset: false` across `through` with/without day and status lines) — `insetLineStyle` preserves `padding: 0.5em 0`, adds logical `margin-inline-start: 32px`, introduces no `text-overflow` or `overflow: hidden` clipping, and `inset: false` omits `margin-inline-start`.
- held: Attack 9 (`take-screenshots.ts` `region` selectors `ytcp-content-section > ytcp-entity-page-header` and `[role="columnheader"].tablecell-views`) — resolved on `content-list.html`, `content-list-videos.html`, `content-list-shorts.html`, and `content-list-live.html`, with `titleIsInset` false on 2026-10-10 and true on all three 2026-12-28 pages.
- held: Attack 10 (fixture scrub rules in `.claude/rules/public-repository.md` and `README.md`, plus base-selector red check) — all three 2026-12-28 fixtures have zero forbidden tags (`script`, `noscript`, `style`, `iframe`, `link`, `svg`, `template`, `dom-if`), zero post-line-1 comments, zero inline `on*` handlers, zero `sqp`/`rs` thumbnail params, valid `isContentList` URLs, and `$BASE`'s `ytcp-content-section#video-list > ytcp-entity-page-header` returns `null` on all three while `pageTitleIn` matches.
- held: Attack 11 (`swapStudioPage` combined with the updated `take-screenshots.ts` region selector on `content-list.html`) — swapped all 30 rows cleanly and resolved both region selectors with `titleIsInset` false.
- held: Attack 12 (full multi-surface `studioSurfaces` navigation across `dashboard` -> `content-list-videos` -> `video-analytics-hub-28-days` -> `content-list-shorts` -> `content-list-live` -> `content-list`) — zero cross-surface host leaks, correct inset toggling between 2026-12-28 and 2026-10-10 pages, and accurate host counts on every page.
- cleared: `apps/extension/src/surfaces/render.ts:385-404` caller contract for `renderPageLine`'s new required `inset: boolean` parameter — `git grep renderPageLine` confirms `apps/extension/src/surfaces/content-list.ts:205` is the sole caller in the repository, and `pnpm typecheck` passed across all 19 workspace packages.
- cleared: `apps/extension/src/surfaces/saved-pages.ts:21-26` concurrency and failure paths on the three new `StudioPage` union entries — test-only helper using synchronous `readFileSync` + in-memory `Map` cache; all three HTML files exist, parse, and load across `content-list.test.ts` and `studio-surfaces.test.ts`.
- cleared: `apps/extension/test/screenshot/take-screenshots.ts:196` concurrency and failure paths — single-line selector update inside a sequential offline screenshot capture script; no async races or new failure paths introduced.

## Verdict

Ready to merge with follow-ups: **0 CRITICAL, 0 HIGH, 0 MEDIUM merge blockers; 2 LOW breaks (follow-up)**. Both proven breaks rely on synthetic DOM states with no known real Studio user path (`docs/reviews/stillstats-857/repro/multiple-content-sections.test.ts` and `docs/reviews/stillstats-857/repro/title-redraw-inset-drift.test.ts`) and can be addressed as follow-up work rather than blocking the PR.
