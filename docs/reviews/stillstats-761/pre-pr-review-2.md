# Pre-PR review: stillstats#761 playlist and hashtag pages (adversarial)

**Branch:** `stillstats-761-playlist-hashtag-pages` vs `origin/main` (merge-base `e122c7b7`, `Merge pull request #765 from nick-vogel/stillstats-762-shorts-shelves`)
**Reviewed at:** HEAD `e5034ac7` (`stillstats#761 pre-PR review 1`), clean working tree, 14 files total, +2356 / −108
**Reviewed against:** `nick-vogel/stillstats#761` (and its split comment scoping this PR to playlist pages and a hashtag page's video tab), parent epic `nick-vogel/stillstats#760`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, `.claude/rules/youtube-test-limits.md`
**Date:** 2026-12-26
**Reviewer:** Gemini Neon (High), adversarial pass

## What was verified and how

| Check                                                                                                                                           | Method                                                                                                                                                                                                          | Result                        |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Existing extension surface and boundary suites                                                                                                  | `pnpm exec vitest run apps/extension/src/surfaces/feed.test.ts apps/extension/src/surfaces/page-watcher.test.ts apps/extension/src/surfaces/youtube-surfaces.test.ts apps/extension/test/page-boundary.test.ts` | Passed (4 files, 186 tests)   |
| Lint and test-limits check                                                                                                                      | `pnpm lint`                                                                                                                                                                                                     | Passed (0 errors)             |
| Extension typecheck                                                                                                                             | `pnpm --filter @creator-analytics/extension typecheck`                                                                                                                                                          | Passed                        |
| Public repository private-terms check                                                                                                           | `pnpm check:private --range origin/main..HEAD` and `pnpm check:private`                                                                                                                                         | Passed (0 findings)           |
| Attack 1: Return to previously opened playlist or hashtag page after `signedInReadKeptMs` while refresh is out and answers `false`              | Executed vitest repro (`adversarial-return-missing.test.ts`)                                                                                                                                                    | **Broke** (Finding 1, MEDIUM) |
| Attack 2: Post-settle detour ahead of WXT's report, then navigating to the detour URL once the flag expires and turns off                       | Executed vitest repro (`adversarial-post-settle-detour.test.ts`)                                                                                                                                                | **Broke** (Finding 2, LOW)    |
| Attack 3: Stale `morePagePills.state()` when `placeAll` runs via `while (again)` without a preceding `sweep`                                    | Executed vitest probe against `watchPage` + `feed`                                                                                                                                                              | **Held**                      |
| Attack 4: Calling `watchPage.navigated()` after `watchPage.stop()`                                                                              | Executed vitest repro (`adversarial-navigated-after-stop.test.ts`)                                                                                                                                              | **Broke** (Finding 3, LOW)    |
| Attack 5: `sweep` starts flag refresh while uploads read is in flight on a playlist page, then refresh answers `true`                           | Executed vitest probe against `watchPage` + `feed`                                                                                                                                                              | **Held**                      |
| Attack 6: `youtubeSurfaces` integration across `/playlist` -> `/hashtag/sample` -> `/hashtag/sample/shorts` with hidden `ytd-browse` pages kept | Executed vitest probe against `watchPage` + `youtubeSurfaces`                                                                                                                                                   | **Held**                      |
| Attack 7a: Hidden `ytd-browse[page-subtype="playlist"][hidden]` before visible one                                                              | Executed vitest probe against `playlistVideosIn` via `feed`                                                                                                                                                     | **Held**                      |
| Attack 7b: Hashtag tile turning into a playlist (`ytd-playlist-thumbnail` losing `hidden`) while uploads read is in flight                      | Executed vitest probe against `watchPage` + `feed`                                                                                                                                                              | **Held**                      |
| Attack 8: `feedPageOf` URL edge inputs (trailing slashes, unicode tags, `/shorts`, bare `/hashtag`, other origins)                              | Executed vitest probe against `feed.isOn`                                                                                                                                                                       | **Held**                      |
| Attack 9: Synchronous throw from `morePagePills` `ask` on refresh                                                                               | Executed vitest probe against `morePagePills`                                                                                                                                                                   | **Held**                      |
| Attack 10: `savedVideoIds` counts and fixture strip/sample-URL audit on `playlist.html` and `hashtag.html`                                      | Executed vitest probe + Node HTML scan                                                                                                                                                                          | **Held**                      |

**Overall:** One introduced MEDIUM break and two pre-existing LOW breaks were proved by execution. Returning to a previously visited playlist or hashtag URL after the 30-second flag keep expires leaves `drawnOn` matching that URL, so `feed.isOn` stays true while the flag refresh is in flight and emits a false `extension_surface_missing` event even when the refresh answers `false`. Fix Finding 1 before merging; Findings 2 and 3 are LOW follow-ups.

## Confirmed Issues

### 1. Returning to a previously opened playlist or hashtag page after the flag expires emits `extension_surface_missing` while the refresh is out and answers off — MEDIUM

- **Location:** `apps/extension/src/surfaces/feed.ts:187-194`, `apps/extension/src/surfaces/feed.ts:211-226`
- **Attribution:** Introduced by this branch in `8ea64374` (`stillstats#761 show the engaged views pill on my videos on playlist pages and hashtag pages, behind the flag`). Verified with `git show e122c7b7:apps/extension/src/surfaces/feed.ts | grep -n 'isUnreleased\|pageOf'`: neither `isUnreleased` nor `pageOf` existed on `$BASE` (`e122c7b7`, `Merge pull request #765 from nick-vogel/stillstats-762-shorts-shelves`).
- **Real-world trigger:** A creator visits a playlist page (or a hashtag page's "All" tab) while `release_more_page_pills` is on, clicks a video in the playlist to watch it (or switches to the hashtag's "Shorts" tab, or visits any non-unreleased page) for more than 30 seconds (`signedInReadKeptMs`), and then hits Back to return to the same playlist or hashtag URL. If the background flag refresh does not settle before `giveUpAfterMs` (5 s) and later resolves `false` (or fails) while YouTube's list/grid container is absent or has not rendered yet, `watchPage.giveUp` sees `feed.isOn(url) === true` and emits `extension_surface_missing` for `feed`.

**Evidence** — `apps/extension/src/surfaces/feed.ts:187-194`:

```ts
  const pageOf = (url: string): FeedPageTiles | undefined => {
    const name = feedPageOf(url)
    const page = name && tilesOf[name]
    if (!page || !isUnreleased(page)) return page
    const release = released.state()
    const opened = drawnOn?.url === url || drawnAhead?.url === url
    return release === 'on' || (release === 'refreshing' && opened) ? page : undefined
  }
```
`drawnOn` is only set inside `askHere()` when an unreleased page or tile is placed while `released.ask(passAgain) === 'on'` (`apps/extension/src/surfaces/feed.ts:228-232`). Navigating away to `/watch`, `/`, `/hashtag/<tag>/shorts`, `/feed/subscriptions`, or another playlist while refreshing never clears `drawnOn`.

**Failure mode** — Playlist or hashtag page visited on navigation 1 with `morePagePills: true` (`drawnOn = { url, navigation: 1 }`) -> navigate away (`watch` or `/hashtag/sample/shorts`) -> advance `signedInReadKeptMs` -> navigate back to the exact same `url` (navigation 3) with container absent and flag refresh held past `giveUpAfterMs`, then answered `false` -> `sweep` starts the refresh (`released.state() === 'refreshing'`), `pageOf(url)` sees `drawnOn?.url === url` and returns the page, `isOn(url)` returns `true`, and `watchPage.giveUp` reports `{ name: 'extension_surface_missing', surface: 'feed' }` even though the flag answered `false`. Proved by `docs/reviews/stillstats-761/repro/adversarial-return-missing.test.ts` (both playlist and hashtag cases fail with the extra `extension_surface_missing` event).

**Recommended fix** —

```diff
--- a/apps/extension/src/surfaces/feed.ts
+++ b/apps/extension/src/surfaces/feed.ts
@@ -216,12 +216,15 @@ export function feed(
       if (name && isUnreleased(tilesOf[name])) released.ask(passAgain)
       const page = pageOf(url)
       const container = page?.container(document)
+      if (drawnOn && drawnOn.url !== url && (!container || feedPageOf(drawnOn.url) !== name))
+        drawnOn = undefined
       for (const host of feedPillsIn(document)) if (!container?.contains(host)) host.remove()
       if (!page || !container) return
       for (const kind of page.kinds)
         placer.takeDownRepointed(kind.tilesIn(container), (tile) => videoIdIn(kind, tile))
     },
     async place({ document, url, navigation, ahead, current, passAgain }) {
       if (drawnAhead?.url !== url) drawnAhead = undefined
+      if (!ahead && drawnOn && (drawnOn.url !== url || drawnOn.navigation !== navigation))
+        drawnOn = undefined
       const page = pageOf(url)
```

**Remediation brief**

- **Design intent:** `drawnOn` records the currently active committed navigation whose unreleased pills are standing on screen, so a flag refresh in place keeps those pills up until the refresh answers, while any page the creator navigates to (including returning to a URL visited on an earlier navigation) stays off (`isOn === false`) until the refresh answers `'on'`. An `ahead` detour to another page of the same kind (e.g., another playlist or another search) that WXT never reports must not wipe `drawnOn`, because returning to the original page before WXT's poll keeps its pills on screen.
- **Full surface:** `apps/extension/src/surfaces/feed.ts:187-194` (`pageOf`), `apps/extension/src/surfaces/feed.ts:211-223` (`sweep`), `apps/extension/src/surfaces/feed.ts:224-232` (`place`). No other surface uses `morePagePills` (`git grep morePagePills apps/extension/src/`).
- **Must preserve:**
  - Staying on the same playlist/hashtag URL during an in-place refresh keeps existing pills standing and withholds new tiles until the refresh answers `'on'` (`apps/extension/src/surfaces/feed.test.ts`, "on the page they were drawn on, the pills stand while the refresh is out").
  - Returning to a playlist, hashtag, or search page after a same-type `ahead` detour that WXT never reported still keeps its pills while a refresh is out (`apps/extension/src/surfaces/feed.test.ts:744-755` and `apps/extension/src/surfaces/feed.test.ts:1012-1027`).
  - Moving to a different playlist/hashtag URL while a refresh is out still emits no `extension_surface_missing` (`apps/extension/src/surfaces/feed.test.ts:947-958`).
  - Rapid round-trips (`playlist -> away -> playlist` within `< passEveryMs`, before `sweep` runs on `away`) and same-URL re-navigations (`navigation !== drawnOn.navigation`) are covered by the `place` guard because `watchPage.giveUp` always runs `await pass()` before checking `surface.isOn(nav.url)`.
  - Run `pnpm exec vitest run apps/extension/src/surfaces/feed.test.ts apps/extension/src/surfaces/page-watcher.test.ts apps/extension/src/surfaces/youtube-surfaces.test.ts apps/extension/test/page-boundary.test.ts`.
- **Do not touch:** `morePagePills.state()` without `sweep` (dismissed: Attack 3 held) and `hashtagTilesIn` / `playlistVideosIn` (dismissed: Attacks 7a/7b held).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-761/repro/adversarial.config.ts --root . docs/reviews/stillstats-761/repro/adversarial-return-missing.test.ts` (currently 2 failed: both playlist and hashtag emit an unexpected `extension_surface_missing`; must pass after the fix).

---

### 2. A detour ahead of WXT's report after `giveUpAfterMs` leaves `drawnAhead` stale, keeping pills and reporting `extension_surface_shown` when the flag turns off — LOW

- **Location:** `apps/extension/src/surfaces/feed.ts:176-181`, `apps/extension/src/surfaces/feed.ts:213`, `apps/extension/src/surfaces/feed.ts:225`
- **Attribution:** Pre-existing, exposed. Verified with `git show e122c7b7:apps/extension/src/surfaces/feed.ts` and `git log --oneline -S 'drawnAhead'`: `drawnAhead` was introduced for search Shorts shelves in `e73a715c` (`stillstats#762 pre-PR review 3 finding 1: A detour to another search made a later one keep the last one's Shorts pills`), and this branch (`8ea64374`) widened it to playlist and hashtag pages where it also gates `pageOf`/`isOn`.
- **Real-world trigger:** Only reachable on a browser without the Navigation API (WXT's 1 s poll) when, after the page has already settled past `giveUpAfterMs` (5 s), the creator detours to another URL (`ahead` pass draws pills and records `drawnAhead = { url: detour, navigation: N + 1 }`), returns to the original URL inside the 1 s poll window with zero `childList` or `href` DOM mutations (e.g., if YouTube switches cached views via `hidden` alone) for the entire 30 s `signedInReadKeptMs` window while the flag turns off, and then navigates to that exact detour URL again (taking `navigation = N + 1`). Capped at **LOW** because on live YouTube a back navigation normally mutates the DOM (`childList`/`href`), which fires `sweep` and clears `drawnAhead`, and a zero-mutation `replaceState` return is indistinguishable from a 30-second delayed WXT report (`feed.test.ts:997`). Upgrade to MEDIUM if Firefox live-testing shows YouTube switches back between cached `ytd-browse` pages via `[hidden]` with zero `childList`/`href` mutations for 30 s (check in Firefox DevTools by attaching a `{ childList: true, subtree: true, attributeFilter: ['href'] }` `MutationObserver` during a fast click-and-Back between two playlists).

**Evidence** — `apps/extension/src/surfaces/feed.ts:213`, `225`, `238-243`:

```ts
if (drawnAhead?.url !== url) drawnAhead = undefined
...
const shownHere = [drawnOn, drawnAhead].some(
  (drawn) => drawn?.url === url && drawn.navigation === navigation,
)
return (
  release === 'on' || (release === 'refreshing' && shownHere && placer.holds(tile, videoId))
)
```
`feed.test.ts:977` only clears `drawnAhead` because its detour occurs at `1_000 ms`, before `giveUpTimer` fires at `5_000 ms` and runs `place` on `from`. After `giveUpAfterMs`, no timer runs on `from`, so `drawnAhead` persists indefinitely if no `childList`/`href` mutation occurs before the creator later navigates to the detour URL.

**Failure mode** — Settled playlist, hashtag, or search page (flag on) -> `pushState` to `detour` + DOM mutation (`ahead` pass sets `drawnAhead = { url: detour, navigation: 2 }` and draws pills) -> `replaceState` back to `fromUrl` with no DOM mutation -> advance `signedInReadKeptMs` -> `pushState` + `navigated(detour)` (`navigation = 2`) with flag refresh held and answered `false` -> `drawnAhead` still matches `{ url: detour, navigation: 2 }`, so `sweep` leaves the 3 pills (2 on search) on screen during the refresh, `place` reads uploads and keeps them, and `watchPage` emits a second `extension_surface_shown` event even though the refresh answers `false`. Proved by `docs/reviews/stillstats-761/repro/adversarial-post-settle-detour.test.ts` (all 3 cases fail: playlist, hashtag, and search).

**Recommended fix** — Bound `drawnAhead` by the time it was recorded (an `ahead` pass only bridges WXT's 1 s poll, so a `drawnAhead` older than `signedInReadKeptMs` cannot be an unreported navigation from the current poll window), and update `feed.test.ts:758` and `feed.test.ts:997` to advance the clock close to `signedInReadKeptMs` _before_ the ahead pass rather than waiting a full `signedInReadKeptMs` after it:

```diff
--- a/apps/extension/src/surfaces/feed.ts
+++ b/apps/extension/src/surfaces/feed.ts
@@ -122,6 +122,7 @@ const tilesOf: Record<FeedPage, FeedPageTiles> = {
 interface DrawnPage {
   url: string
   navigation: number
+  at?: number
 }
 
 /** A tile a pass can match, as it read it. */
@@ -188,8 +189,10 @@ export function feed(
     const name = feedPageOf(url)
     const page = name && tilesOf[name]
     if (!page || !isUnreleased(page)) return page
+    const aheadFresh =
+      drawnAhead && drawnAhead.at !== undefined && Date.now() - drawnAhead.at < signedInReadKeptMs
     const release = released.state()
-    const opened = drawnOn?.url === url || drawnAhead?.url === url
+    const opened = drawnOn?.url === url || (aheadFresh && drawnAhead?.url === url)
     return release === 'on' || (release === 'refreshing' && opened) ? page : undefined
   }
 
@@ -210,7 +213,12 @@ export function feed(
     // next page's read lands.
     sweep(document, passAgain) {
       const url = document.URL
-      if (drawnAhead?.url !== url) drawnAhead = undefined
+      if (
+        drawnAhead &&
+        (drawnAhead.url !== url ||
+          (drawnAhead.at !== undefined && Date.now() - drawnAhead.at >= signedInReadKeptMs))
+      )
+        drawnAhead = undefined
       // The feed is off on a page not released, so no pass asks for it there.
       const name = feedPageOf(url)
       if (name && isUnreleased(tilesOf[name])) released.ask(passAgain)
@@ -222,12 +230,17 @@ export function feed(
         placer.takeDownRepointed(kind.tilesIn(container), (tile) => videoIdIn(kind, tile))
     },
     async place({ document, url, navigation, ahead, current, passAgain }) {
-      if (drawnAhead?.url !== url) drawnAhead = undefined
+      if (
+        drawnAhead &&
+        (drawnAhead.url !== url ||
+          (drawnAhead.at !== undefined && Date.now() - drawnAhead.at >= signedInReadKeptMs))
+      )
+        drawnAhead = undefined
       const page = pageOf(url)
       /** Asks for the release, and notes the page as one it opens while its answer stands. */
       const askHere = (): void => {
         if (released.ask(passAgain) !== 'on') return
-        if (ahead) drawnAhead = { url, navigation }
+        if (ahead) drawnAhead = { url, navigation, at: Date.now() }
         else drawnOn = { url, navigation }
       }
```

**Remediation brief**

- **Design intent:** `drawnAhead` bridges the short window between a DOM-triggered `ahead` pass and WXT's 1 s `wxt:locationchange` poll, so that if the flag's 30 s keep expires in that 1 s window, the page just drawn ahead keeps its pills while refreshing. A `drawnAhead` entry recorded more than `signedInReadKeptMs` ago is stale (WXT never reported it) and must not authorize a later navigation that reuses `navigation`.
- **Full surface:** `apps/extension/src/surfaces/feed.ts:122-126` (`DrawnPage`), `apps/extension/src/surfaces/feed.ts:187-194` (`pageOf`), `apps/extension/src/surfaces/feed.ts:213` (`sweep`), `apps/extension/src/surfaces/feed.ts:225-232` (`place`, `askHere`), plus the two tests in `apps/extension/src/surfaces/feed.test.ts:758-779` and `apps/extension/src/surfaces/feed.test.ts:997-1010` which currently simulate flag expiry by advancing a full `signedInReadKeptMs` _after_ the ahead pass instead of advancing `signedInReadKeptMs - 1_000` before it and `1_000` after it (explicitly updating those tests' synthetic 30 s poll delay to a realistic 1 s poll delay). Import `signedInReadKeptMs` from `../kept.ts` in `apps/extension/src/surfaces/feed.ts`.
- **Must preserve:** A page drawn ahead of WXT's 1 s poll whose flag answer expires right before WXT reports `navigated(url)` still keeps its pills while the refresh is out (`feed.test.ts:758` and `feed.test.ts:997` with realistic poll timing); `pnpm exec vitest run apps/extension/src/surfaces/feed.test.ts`.
- **Do not touch:** `watchPage`'s `MutationObserver` `attributeFilter: ['href']` (`apps/extension/src/surfaces/page-watcher.ts:630`), because observing `hidden` subtree-wide on YouTube would trigger passes on unrelated tooltips/overlays.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-761/repro/adversarial.config.ts --root . docs/reviews/stillstats-761/repro/adversarial-post-settle-detour.test.ts` (currently 3 failed: playlist, hashtag, and search all keep pills and emit a second `extension_surface_shown`; must pass after the fix).

---

### 3. Calling `watchPage.navigated()` after `watchPage.stop()` still schedules `giveUp`, draws pills, and emits events — LOW

- **Location:** `apps/extension/src/surfaces/page-watcher.ts:606-624`
- **Attribution:** Pre-existing, untouched. Verified with `git show e122c7b7:apps/extension/src/surfaces/page-watcher.ts | grep -n -A5 'function navigated'`: `navigated` was already unguarded at `$BASE` (`e122c7b7`). This branch (`8ea64374`) introduced `let stopped = false` and guarded `schedulePass()` at `apps/extension/src/surfaces/page-watcher.ts:545`, leaving `navigated()` unguarded.
- **Real-world trigger:** No known production user path. Both production callers (`apps/extension/src/entrypoints/youtube.content.ts:27-30` and `apps/extension/src/entrypoints/studio.content.ts:19-22`) register `wxt:locationchange` via `ctx.addEventListener` and `watcher.stop` via `ctx.onInvalidated`, so WXT removes the listener when the context invalidates. Capped at **LOW**; upgrade to MEDIUM if any caller registers `navigated` outside WXT's `ctx.addEventListener` lifecycle (check via `git grep '\.navigated(' apps/extension/src/`).

**Evidence** — `apps/extension/src/surfaces/page-watcher.ts:543-545`, `606-624`, `635-643`:

```ts
  function schedulePass(): void {
    // A surface may ask for a pass from an answer that lands after the watch stopped.
    if (passTimer !== undefined || stopped) return
...
  function navigated(to: string): void {
    navigation += 1
    ...
    giveUpTimer = setTimeout(() => void giveUp(navigationAtStart), giveUpAfterMs)
    schedulePass()
  }
```

**Failure mode** — `watcher.stop()` sets `stopped = true` and removes all surface elements -> caller invokes `watcher.navigated(url)` -> `schedulePass()` returns early due to `stopped`, but `navigated()` still increments `navigation` and arms `giveUpTimer` -> after `giveUpAfterMs`, `giveUp()` calls `await pass()` -> `placeAll()` runs, places all 3 feed pills back into the DOM, and sends `extension_surface_shown`. Proved by `docs/reviews/stillstats-761/repro/adversarial-navigated-after-stop.test.ts`.

**Recommended fix** —

```diff
--- a/apps/extension/src/surfaces/page-watcher.ts
+++ b/apps/extension/src/surfaces/page-watcher.ts
@@ -604,6 +604,7 @@ export function watchPage({
    * `navigate` event, before `location.href` changes.
    */
   function navigated(to: string): void {
+    if (stopped) return
     navigation += 1
     // Only a navigation the page reached is one a drop hands the page back to. Under the Navigation
     // API WXT reports a `navigate` before the URL moves, so the URL still on `nav` counts as reached.
```

**Remediation brief**

- **Design intent:** Once `watchPage().stop()` has been called (on context invalidation or YouTube access removal), the watcher is permanently inactive: no timer (`passTimer` or `giveUpTimer`), no surface placement, and no usage event may fire again.
- **Full surface:** `apps/extension/src/surfaces/page-watcher.ts:606` (`navigated`). Both entrypoints (`apps/extension/src/entrypoints/youtube.content.ts:27-30`, `apps/extension/src/entrypoints/studio.content.ts:19-22`) already stop via `ctx.onInvalidated`.
- **Must preserve:** All active navigation handling, dropped-navigation recovery, and `stop()` cleanup in `apps/extension/src/surfaces/page-watcher.test.ts` and `apps/extension/src/surfaces/feed.test.ts`.
- **Do not touch:** `schedulePass()`'s `stopped` guard (`apps/extension/src/surfaces/page-watcher.ts:545`) and `stop()`'s `navigation += 1` / `again = false` cleanup (`apps/extension/src/surfaces/page-watcher.ts:635-643`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-761/repro/adversarial.config.ts --root . docs/reviews/stillstats-761/repro/adversarial-navigated-after-stop.test.ts` (currently fails with 3 pills re-drawn after `stop()`; must pass after the fix).

## Reviewed and Dismissed

- held: Attack 3 — Stale `morePagePills.state()` when `placeAll` runs via the `while (again)` loop without a preceding `sweep` after a slow watch-page read (`feed.place` calls `askHere()` -> `released.ask()`, transitioning state to `'refreshing'`, drawing no pills and emitting no `extension_surface_missing`).
- held: Attack 5 — `sweep` starting a flag refresh while an uploads read is in flight on a playlist page; when the uploads read resolves during `'refreshing'`, `mayDraw` withholds placement cleanly and pills appear once the refresh answers `true`.
- held: Attack 6 — `youtubeSurfaces` integration across `/playlist` -> `/hashtag/sample` -> `/hashtag/sample/shorts` with hidden `ytd-browse` pages kept in the document; pills clear and appear on the active surface with zero missing events.
- held: Attack 7a — `playlistVideosIn` with a hidden `ytd-browse[page-subtype="playlist"][hidden]` preceding the visible one; only the visible playlist receives pills.
- held: Attack 7b — Hashtag tile converting into a playlist (`ytd-playlist-thumbnail` losing `hidden`) while an uploads read is in flight; the follow-up pass triggered by DOM mutation removes any pill from the playlist tile, leaving zero pills on it.
- held: Attack 8 — `feedPageOf` URL edge inputs (`/playlist`, `/hashtag/`, `/hashtag`, `/hashtag/<tag>/`, percent-encoded unicode tags, `/hashtag/<tag>/shorts`, `m.youtube.com`, `studio.youtube.com`); every case returned the expected match or `undefined`.
- held: Attack 9 — `morePagePills.ask` synchronous throw on refresh; caught via `Promise.resolve().then(...)`, transitions state from `'on'` to `'off'`, and invokes `notify`.
- held: Attack 10 — `savedVideoIds('playlist')` and `savedVideoIds('hashtag')` plus fixture privacy/strip audit (`pnpm check:private --range origin/main..HEAD` and HTML scan); both fixtures hold 29 unique sample video IDs, zero scripts or inline handlers, and zero private terms.

## Verdict

**Not ready to merge:** 1 MEDIUM break (merge blocker) and 2 LOW breaks (follow-ups).

- **Merge blocker:** Finding 1 (MEDIUM, introduced) — clear `drawnOn` when leaving its page/navigation so returning to a previously opened playlist or hashtag URL after the flag expires does not emit `extension_surface_missing` while the refresh is out and answers `false`.
- **Follow-ups:** Finding 2 (LOW, pre-existing, exposed) and Finding 3 (LOW, pre-existing, untouched).

## Remediation — 2026-12-26

| Finding    | Commit                                                                                                                  | Proof                                                                                                                                                                                    | Comments added              | Verify verdict                                   |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------------------ |
| 1 (MEDIUM) | `e581b5ab` Coming back to a playlist or hashtag page could report its tiles missing while the flag was being turned off | red→green: one new test on both pages in `feed.test.ts`, `adversarial-return-missing.test.ts` by the brief's command, and `return.test.ts` of review 1, whose finding 1 this also closes | one constraint in `feed.ts` | fixed, proved by execution                       |
| 2, 3 (LOW) | none                                                                                                                    | none                                                                                                                                                                                     | 0                           | left as they are, and listed in the pull request |

## Approach decisions

- A pass drops the record of any other visit, by URL and navigation number, before it asks whether the feed is on. A pass ahead of WXT's report keeps the reported page's record, so a detour that WXT never reports takes nothing from the page the creator comes back to.
- The brief's second clearing, in the sweep, was left out. A return always runs a pass before the watch judges a page missing, and that pass drops the record.
