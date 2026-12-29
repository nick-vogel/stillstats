# Pre-PR review: stillstats#760 subscriptions, history and home feed Shorts shelf (adversarial)

**Branch:** `stillstats-760-signed-in-pages` vs `origin/main` (merge-base `2a9a682d`, `Merge pull request #884 from nick-vogel/stillstats-881-cache-windows`)
**Reviewed at:** HEAD `da11cecc` (`stillstats#760 pre-PR review 1`), 11 files total, +293 / −54 (working tree clean at start)
**Reviewed against:** `nick-vogel/stillstats#760`, `nick-vogel/stillstats#761`, `nick-vogel/stillstats#762`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, `.claude/rules/youtube-test-limits.md`
**Date:** 2026-12-29
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

| Check                                                                                                                                                               | Method                                                                                                                                                                                                         | Result                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Public repository privacy check                                                                                                                                     | `pnpm check:private && pnpm check:private --range 2a9a682d113d9ccafdad8dc16db261a0cce55f98..HEAD`                                                                                                              | Pass (0 findings)                                            |
| Extension typecheck                                                                                                                                                 | `pnpm --filter @creator-analytics/extension typecheck`                                                                                                                                                         | Pass                                                         |
| Lint and test-limits header check                                                                                                                                   | `pnpm lint` (`biome check . && node lint/test-limits.mjs`)                                                                                                                                                     | Pass (0 errors; pre-existing warnings outside branch)        |
| Feed surface suite                                                                                                                                                  | `pnpm --filter @creator-analytics/extension exec vitest run src/surfaces/feed.test.ts`                                                                                                                         | Pass (144/144)                                               |
| Boundary, URL, manifest, and multi-surface suites                                                                                                                   | `pnpm --filter @creator-analytics/extension exec vitest run test/page-boundary.test.ts test/api-boundary.test.ts src/surfaces/youtube-surfaces.test.ts src/surfaces/youtube-url.test.ts test/manifest.test.ts` | Pass (141/141)                                               |
| Feature flag registry check                                                                                                                                         | `pnpm flags check`                                                                                                                                                                                             | Pass (`release_more_page_pills: false` in both values files) |
| Attack 1: flag expiry during in-flight uploads read on `/` with Shorts shelf                                                                                        | Executed via `docs/reviews/stillstats-760/repro/home-shorts-sweep-refresh.test.ts`                                                                                                                             | **Broke** — see Confirmed Issue 1                            |
| Attack 2: URL edge cases in `feedPageOf` (trailing slashes, query params, subpaths, origins, case)                                                                  | Executed against `feed()` in jsdom + code check of `feedPageOf`                                                                                                                                                | **Cleared** (trailing slash) / **Held** (all other variants) |
| Attack 3: home feed Shorts shelf concurrency (repointing Short during in-flight read; scrolling new Short while flag refreshes)                                     | Executed against `home-feed-shorts.html` in jsdom                                                                                                                                                              | **Held**                                                     |
| Attack 4: SPA navigation between `/`, `/feed/subscriptions`, `/feed/history` with un-hidden previous `ytd-browse` elements                                          | Executed against all three new fixtures in jsdom                                                                                                                                                               | **Held**                                                     |
| Attack 5: DOM edge cases (duplicate video IDs on history, playlist lockups, Short links with query params, Short without view count, hidden duplicate `ytd-browse`) | Executed against all three new fixtures in jsdom                                                                                                                                                               | **Held**                                                     |
| Attack 6: failure paths (sync throw from `more-page-pills`, failed uploads read with recovery after `signedInReadKeptMs`)                                           | Executed against all three new fixtures in jsdom                                                                                                                                                               | **Held**                                                     |
| Attack 7: contract with `youtubeSurfaces` (all 4 surfaces registered; `shorts.sweep` interference check)                                                            | Executed against all three new fixtures in jsdom                                                                                                                                                               | **Held**                                                     |
| Attack 8: `saved-pages.ts` contract (`loadYouTubePage`, `savedVideoIds` for the three new fixtures)                                                                 | Executed against all three new fixtures in jsdom                                                                                                                                                               | **Held**                                                     |
| Attack 9: unreported detour after page settle (`> giveUpAfterMs`) followed by return via `hidden` toggle and later navigation while refresh is out                  | Executed via `docs/reviews/stillstats-760/repro/detour-after-settle.test.ts`                                                                                                                                   | **Broke** — see Confirmed Issue 2                            |
| Attack 10: cancelled Navigation API move from `/feed/subscriptions` to `/feed/history` dropped at `giveUp`                                                          | Executed against `subscriptions.html` in jsdom                                                                                                                                                                 | **Held**                                                     |

**Overall:** The branch's core behaviour holds across all acceptance criteria of `stillstats#760`, `#761`, and `#762`: the three new pages match only the creator's uploads behind `release_more_page_pills`, leave other channels' videos and Shorts untouched, keep pages byte-identical with zero extra reads when the flag is off, leak no video IDs or personal fixture data, and add no extension permissions. Two low-severity pre-existing state-machine gaps in `feed.ts` and `page-watcher.ts` were proved by execution on the newly added pages; neither blocks the merge.

## Confirmed Issues

### 1. `feed.sweep` never refreshes `morePagePills` on mixed pages (`/` and `/results`), allowing expired Shorts pills to flash and emit `extension_surface_shown` during an in-flight uploads read — LOW

- **Location:** `apps/extension/src/surfaces/feed.ts:227-228`
- **Attribution:** pre-existing, exposed — `git show 2a9a682d:apps/extension/src/surfaces/feed.ts` shows `if (name && isUnreleased(tilesOf[name])) released.ask(passAgain)` at line 216 already skipped `/results` (which had `[searchResults, shelfShorts]`); commit `b8179fa6` (`stillstats#761 stillstats#762 show the engaged views pill on my videos on the subscriptions feed and history, and on my Shorts in the home feed's Shorts shelf, behind the flag`) changed `'/'` from `kinds: [lockups]` to `kinds: [lockups, shelfShorts]`, widening this gap to the home feed.
- **Real-world trigger:** A creator visits a flagged page while `release_more_page_pills` is on. Just under 30 seconds later (before `signedInReadKeptMs` expires), the flag is turned off and the creator navigates to `/` (`home-feed-shorts`) or `/results`. The uploads read begins under the still-fresh flag answer; during that network round trip the 30 s TTL expires and YouTube mutates the DOM, running `sweep()`.

**Evidence** — `apps/extension/src/surfaces/feed.ts:227-231` and `279-281`:

```ts
      // The feed is off on a page not released, so no pass asks for it there.
      const name = feedPageOf(url)
      if (name && isUnreleased(tilesOf[name])) released.ask(passAgain)
      const page = pageOf(url)
      const container = page?.container(document)
```
```ts
      for (const matched of tiles) {
        // A sweep may have asked for the release again during the read.
        if (!mayDraw(matched)) continue
```

**Failure mode** — On `/` (`home-feed-shorts.html`, where `isUnreleased(tilesOf['/'])` is `false`), `sweep()` does not call `released.ask(passAgain)` when the 30 s TTL expires during an in-flight uploads read. When the read resolves, `mayDraw` still reads `released.state() === 'on'`, drawing both Shorts pills on screen (`drawnDuringRead: 2` instead of `0`) and — because YouTube normally serves none of a creator's regular videos on `/` — returning `shownFrom(false)` and emitting a spurious `extension_surface_shown` event (`eventsCount: 2` instead of `1`). Proved by `docs/reviews/stillstats-760/repro/home-shorts-sweep-refresh.test.ts`.

**Recommended fix**

```diff
--- a/apps/extension/src/surfaces/feed.ts
+++ b/apps/extension/src/surfaces/feed.ts
@@ -228,6 +228,20 @@
       if (name && isUnreleased(tilesOf[name])) released.ask(passAgain)
       const page = pageOf(url)
       const container = page?.container(document)
+      if (
+        page &&
+        container &&
+        !isUnreleased(page) &&
+        page.kinds.some(
+          (kind) =>
+            kind.unreleased &&
+            kind.tilesIn(container).some((tile) => {
+              const viewCount = kind.viewCountIn(tile)
+              return Boolean(videoIdIn(kind, tile) && viewCount && kind.pillAfter(viewCount))
+            }),
+        )
+      )
+        released.ask(passAgain)
       for (const host of feedPillsIn(document)) if (!container?.contains(host)) host.remove()
       if (!page || !container) return
       for (const kind of page.kinds)
```

**Remediation brief**

- **Design intent:** `feed.ts` uses `sweep()` to refresh an expired `morePagePills` answer while an uploads read is in flight so `if (!mayDraw(matched)) continue` at line 280 suppresses drawing if the flag turned off before the read landed. On mixed pages (`/` and `/results`), `morePagePills` must still be asked only when at least one matchable unreleased tile (a Shorts shelf tile with valid href, view count, and `pillAfter`) is present in `container`, never on a home feed or search results page without a Shorts shelf. Note that if no DOM mutation happens during the read, `sweep()` does not run; this fix aligns mixed pages with the pure-unreleased pages' invariant (`feed.test.ts:1098`).
- **Full surface:** `apps/extension/src/surfaces/feed.ts:227-235` (covers both `/` and `/results`), plus regression coverage in `apps/extension/src/surfaces/feed.test.ts` (under `the Shorts shelf of the home feed` and `the Shorts shelves of search results`).
- **Must preserve:** Never calling `more-page-pills` on `/` (`home-feed.html`) or `/results` without a Shorts shelf (`feed.test.ts:768` and `feed.test.ts:1141`), never asking `more-page-pills` more than once on initial cold load (`feed.test.ts:563`, `836`), and never blocking regular video/search result pills on a pending flag (`feed.test.ts:598`). Verified by `pnpm --filter @creator-analytics/extension exec vitest run src/surfaces/feed.test.ts`.
- **Do not touch:** `feedPageOf` exact pathname matching (cleared in Reviewed and Dismissed below), `morePagePills` non-blocking contract, or `isUnreleased` logic in `pageOf`.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-760/repro/vitest.config.ts --root . docs/reviews/stillstats-760/repro/home-shorts-sweep-refresh.test.ts`

### 2. An unreported detour after a page settles (`> 5 s`) leaves `drawnAhead` stale across YouTube's `hidden` toggle, keeping old pills up and allowing spurious `extension_surface_missing` on a later move while the flag refreshes — LOW

- **Location:** `apps/extension/src/surfaces/page-watcher.ts:626` and `apps/extension/src/surfaces/feed.ts:225,241`
- **Attribution:** pre-existing, exposed — `git show 2a9a682d:apps/extension/src/surfaces/feed.ts` shows `drawnAhead` and its clearing in `sweep()` (line 213) and `place()` (line 229) already existed for `/playlist`, `/hashtag`, and `/results`; commit `b8179fa6` (`stillstats#761 stillstats#762 show the engaged views pill on my videos on the subscriptions feed and history, and on my Shorts in the home feed's Shorts shelf, behind the flag`) exposed `/feed/subscriptions`, `/feed/history`, and `/` Shorts shelf to the same `drawnAhead` lifecycle.
- **Real-world trigger:** In a browser without the Navigation API (Firefox, where WXT polls `location.href` every 1 s), a creator stays on `/feed/subscriptions` past the 5 s settle timer (`giveUpAfterMs`), clicks `/feed/history` (an ahead pass draws pills there within 250 ms and sets `drawnAhead = { url: '.../feed/history', navigation: 2 }`), and immediately clicks Back to `/feed/subscriptions` before WXT's 1 s poll. YouTube restores the cached `/feed/subscriptions` `ytd-browse` by toggling `hidden` without `childList` or `href` changes. Thirty or more seconds later (after `signedInReadKeptMs`), while a flag refresh is held/turning off, the creator navigates to `/feed/history` (`navigation` becomes `2`).

**Evidence** — `apps/extension/src/surfaces/page-watcher.ts:622-626` and `apps/extension/src/surfaces/feed.ts:224-226,238-241`:

```ts
  const observer = new MutationObserver(schedulePass)
  // Studio reuses a Content list row for another video when the creator pages or sorts, and may
  // change only its links' hrefs, which adds and removes no node. The filter alone turns on
  // watching the names it lists.
  observer.observe(document, { childList: true, subtree: true, attributeFilter: ['href'] })
```
```ts
    sweep(document, passAgain) {
      const url = document.URL
      if (drawnAhead?.url !== url) drawnAhead = undefined
```
```ts
      const isThis = (drawn: DrawnPage | undefined) =>
        drawn?.url === url && drawn.navigation === navigation
      if (!isThis(drawnAhead)) drawnAhead = undefined
```

**Failure mode** — Because `page-watcher.ts` observes only `childList` and `attributeFilter: ['href']` (not `hidden`), returning to `/feed/subscriptions` via YouTube's `hidden` toggle schedules no pass and no `giveUpTimer` is pending after 5 s (unlike `feed.test.ts:1049`, where the detour happens at `1_000 ms` while `giveUpTimer` is still pending and happens to clear `drawnAhead` at `5_000 ms`). `drawnAhead` remains `{ url: '.../feed/history', navigation: 2 }` past `signedInReadKeptMs`. On the later move to `/feed/history`, `navigation` becomes `2`, so `isThis(drawnAhead)` is `true` and `pageOf` treats `/feed/history` as already opened: the 2 stale pills from the earlier detour remain on screen while the refresh is out (expected `[]`), and if the container is absent while the refresh lasts past `giveUpAfterMs`, `giveUp()` emits a spurious `extension_surface_missing` event. Proved by `docs/reviews/stillstats-760/repro/detour-after-settle.test.ts`.

**Recommended fix**

```diff
--- a/apps/extension/src/surfaces/page-watcher.ts
+++ b/apps/extension/src/surfaces/page-watcher.ts
@@ -623,7 +623,7 @@
   // Studio reuses a Content list row for another video when the creator pages or sorts, and may
   // change only its links' hrefs, which adds and removes no node. The filter alone turns on
   // watching the names it lists.
-  observer.observe(document, { childList: true, subtree: true, attributeFilter: ['href'] })
+  observer.observe(document, { childList: true, subtree: true, attributeFilter: ['href', 'hidden'] })
   navigated(url())
 
   return {
```

**Remediation brief**

- **Design intent:** YouTube's SPA keeps visited `ytd-browse`, `ytd-search`, `ytd-shorts`, and `ytd-watch-flexy` pages in the document and switches between them by toggling the `hidden` attribute. `watchPage`'s `MutationObserver` is already throttled to `passEveryMs` (250 ms) and drives `sweep()` to clear `drawnAhead` once the URL leaves a detoured page. Observing `hidden` ensures returning to a cached page triggers `sweep()`, clearing `drawnAhead` and restoring the visible page's pills without waiting for an unrelated `childList`/`href` change. Failure of the fix itself: if a detour returns to the original URL without mutating `childList`, `href`, or `hidden` at all (for example a same-container `history.replaceState` with zero DOM change), `hidden` observation will not fire; listening to `popstate` in the content script would be the backstop for history back/forward without DOM mutations.
- **Full surface:** `apps/extension/src/surfaces/page-watcher.ts:626` (and its adjacent comment at lines 623-625 if updated to stay accurate), plus regression coverage in `apps/extension/src/surfaces/feed.test.ts` (under the `describe.each` `once the last answer is too old to draw on` block) and `apps/extension/src/surfaces/page-watcher.test.ts`.
- **Must preserve:** `feed.test.ts:1066` (`a page drawn ahead of the report of its move keeps its pills once it is reported, while the refresh is out`), `feed.test.ts:1049`, and all suites in `apps/extension/src/surfaces/page-watcher.test.ts`, `feed.test.ts`, `shorts.test.ts`, `watch-page.test.ts`, `channel-page.test.ts`, `content-list.test.ts`, `card.test.ts`, `analytics.test.ts`.
- **Do not touch:** Do not expire `drawnAhead` by `signedInReadKeptMs`, which would break `feed.test.ts:1066`.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-760/repro/vitest.config.ts --root . docs/reviews/stillstats-760/repro/detour-after-settle.test.ts`

## Reviewed and Dismissed

- cleared: Attack 2 (`apps/extension/src/surfaces/feed.ts:44-58`, trailing slashes on `/feed/subscriptions/` and `/feed/history/`) — `feedPageOf` uses exact pathname matching for `/results`, `/watch`, `/playlist`, `/feed/subscriptions`, and `/feed/history`, matching YouTube's canonical URLs and SPA router links; query params (`?flow=1`, `?query=test`) held, and subpaths (`/feed/subscriptions/shorts`, `/feed/history/search_history`, `/feed/history/community_history`), wrong origins, and uppercase paths held (rejected with zero flag asks and zero pills).
- held: Attack 3 (home feed Shorts shelf concurrency) — repointing a Short during an in-flight read drew zero pills on the repointed tile, and scrolling a new Short onto `home-feed-shorts.html` during a held flag refresh withheld its pill until the refresh returned `true`.
- held: Attack 4 (multi-page SPA transitions with un-hidden old `ytd-browse` elements) — moving `/` → `/feed/subscriptions` → `/feed/history` with all three `ytd-browse` elements un-hidden in the DOM cleared old pills on `sweep()` while the next read was held and placed new pills only in the active page's container.
- held: Attack 5 (DOM edge cases on `subscriptions.html`, `history.html`, `home-feed-shorts.html`) — duplicate video IDs on history both received pills and repointing one removed only that tile's pill; playlist lockups on subscriptions and history were excluded; a Short href with `?feature=share` matched while a Short missing its view count was skipped; a hidden duplicate `ytd-browse` before the visible one was ignored by `subscriptionsFeedIn` and `historyListIn`.
- held: Attack 6 (failure paths on all three new pages) — synchronous throw from `more-page-pills` left home feed videos working and left subscriptions and history untouched with zero uploads reads or events; a failed uploads read on subscriptions and history emitted no `extension_surface_missing` and recovered after `signedInReadKeptMs`.
- held: Attack 7 (`youtubeSurfaces` with all 4 surfaces registered) — only `feed` activated on `subscriptions.html`, `history.html`, and `home-feed-shorts.html`, and `shorts.sweep` did not disturb `feed`'s Shorts shelf pills.
- held: Attack 8 (`saved-pages.ts` contract) — `loadYouTubePage` returned the exact saved URLs and `savedVideoIds` returned the expected unique 11-character IDs in page order for `'subscriptions'`, `'history'`, and `'home-feed-shorts'`.
- held: Attack 10 (cancelled Navigation API move dropped at `giveUp`) — `navigated('https://www.youtube.com/feed/history')` without a URL commit restored `/feed/subscriptions` at `giveUp` with its 2 pills intact and no duplicate `extension_surface_shown` or `extension_surface_missing` event.

## Verdict

**Ready to merge (no merge blocker); 2 LOW follow-ups** — 0 CRITICAL, 0 HIGH, 0 MEDIUM, 2 LOW (both pre-existing in `feed.ts` / `page-watcher.ts` and exposed on the new pages by `b8179fa6`). Neither LOW finding blocks the merge and both can be tracked as follow-ups.
