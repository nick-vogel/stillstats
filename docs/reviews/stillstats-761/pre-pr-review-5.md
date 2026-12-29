# Pre-PR review: stillstats#761 signed-in playlist layout (adversarial)

**Branch:** `stillstats-761-signed-in-playlist` vs `origin/main` (merge-base `afb1cc357588513daf8fa9f476debaf354737f6b`, Merge pull request #911 from nick-vogel/stillstats-760-staging-flags)
**Reviewed at:** HEAD `382e88a6b6d63418a5b041519e00bcd588adfcbd` (stillstats#761 pre-PR review 4, its severities in the form the gate reads) + 0 files with uncommitted changes, 10 files total, +548 / −24 (6 code, fixture, test and doc files in `217168f9`, plus 4 prior review files)
**Reviewed against:** `nick-vogel/stillstats#761`, `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `youtube-test-limits.md`), and the branch diff
**Date:** 2026-12-29
**Reviewer:** Gemini 4 Neon (high reasoning effort), adversarial pass

## What was verified and how

| Check                                                                                                                          | Method                                                                                                                                    | Result                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Branch extension suite                                                                                                         | `pnpm exec vitest run --no-file-parallelism apps/extension/src/surfaces/feed.test.ts apps/extension/test/page-boundary.test.ts`           | Passed (169/169 tests across 2 files)                                                                                                                                    |
| Lint and typecheck                                                                                                             | `pnpm lint` and `pnpm --filter @creator-analytics/extension typecheck`                                                                    | Passed (Biome, `lint/test-limits.mjs`, `wxt prepare`, and both `tsc` configs)                                                                                            |
| Public repository privacy check                                                                                                | `pnpm check:private --range origin/main..HEAD` and DOM inspection of all text and attributes in `playlist-signed-in.html`                 | Passed; no private terms, scripts, session data, or real creator data found                                                                                              |
| Cross-fixture DOM shape scan                                                                                                   | Node + jsdom scan of all 14 files under `apps/extension/test/fixtures/youtube/` for `#video-info`, hidden containers, and `/watch?` links | Confirmed every hidden `#video-info` carries `is-empty=""` with 0 child spans, no fixture holds a hidden list container, and all relative `/watch?` links put `v=` first |
| Attack 1: post-settle detour via `hidden` toggle on `playlist-signed-in`                                                       | Executed in Vitest (`signed-in-playlist-detour.test.ts`)                                                                                  | **Broke** (Confirmed #1, LOW)                                                                                                                                            |
| Attack 2: hidden `yt-section-list-renderer` before `ytd-playlist-video-list-renderer` inside `ytd-browse`                      | Executed in Vitest (`signed-in-playlist-hidden-container.test.ts`)                                                                        | **Broke** (Confirmed #2, LOW)                                                                                                                                            |
| Attack 3: hidden `#video-info` holding 3 spans                                                                                 | Executed in Vitest + verified against all 14 saved YouTube fixtures                                                                       | **Cleared** (synthetic state; YouTube clears spans on `is-empty` `#video-info`)                                                                                          |
| Attack 4: duplicate video IDs in one playlist; hidden signed-out `ytd-browse` before visible signed-in `ytd-browse`            | Executed in Vitest on `playlist-signed-in.html` and `playlist.html`                                                                       | **Held**                                                                                                                                                                 |
| Attack 5: reused `ytd-playlist-video-renderer` rows with kept info lines and distinct figures (`111K`, `333K`, `555K`)         | Executed in Vitest on `playlist-signed-in.html`                                                                                           | **Held**                                                                                                                                                                 |
| Attack 6: repointing rows during held uploads read; redrawing all 5 rows during first 1,200 ms read                            | Executed in Vitest on `playlist-signed-in.html`                                                                                           | **Held**                                                                                                                                                                 |
| Attack 7: mutating `#video-info` to 1 span or 4 spans after pill placement                                                     | Executed in Vitest on `playlist-signed-in.html`                                                                                           | **Held**                                                                                                                                                                 |
| Attack 8: synchronous throw in `more-page-pills` and rejected `read-uploads`, then post-keep recovery                          | Executed in Vitest on `playlist-signed-in.html`                                                                                           | **Held**                                                                                                                                                                 |
| Attack 9: full `youtubeSurfaces` on `playlist-signed-in`, `savedVideoIds`, and `/playlist` to `/watch` navigation              | Executed in Vitest on `playlist-signed-in.html` and `watch.html`                                                                          | **Held**                                                                                                                                                                 |
| Attack 10: `/playlist/` trailing slash URL                                                                                     | Executed in Vitest on `playlist-signed-in.html`                                                                                           | **Cleared** (`feedPageOf` unchanged from `$BASE`; canonical YouTube URL has no trailing slash)                                                                           |
| Attack 11: `/watch?list=...&v=...` query order and pill shadow CSS / accessibility                                             | Executed in Vitest on `playlist-signed-in.html` + 14-fixture scan                                                                         | **Cleared** (`searchVideoHrefIn` unchanged from `$BASE`; shadow CSS and accessibility assertions held)                                                                   |
| Attack 12: in-tab layout switch (`playlist.html` to `playlist-signed-in.html`) and deleted/live rows mixed with creator videos | Executed in Vitest on `playlist.html` and `playlist-signed-in.html`                                                                       | **Held**                                                                                                                                                                 |

**Overall:** Signed-in playlist row matching, local upload lookup, pill placement and separator rendering, row reuse with distinct figures, mid-read repoint teardown, read-failure recovery, and full `youtubeSurfaces` integration all held under adversarial execution. Two LOW breaks were proved by execution: a pre-existing post-settle detour visibility bug now exposed on signed-in playlists, and a newly introduced selector edge case where a hidden `yt-section-list-renderer` inside `ytd-browse[page-subtype="playlist"]` shadows `ytd-playlist-video-list-renderer`. Neither is a merge blocker.

## Confirmed Issues

### 1. Post-settle detour returned via `hidden` toggle leaves stale pills or fires a false missing event during flag refresh — LOW

- **Location:** `apps/extension/src/surfaces/page-watcher.ts:633-638` and `apps/extension/src/surfaces/feed.ts:229-231`
- **Attribution:** Pre-existing, exposed. `git show afb1cc35:apps/extension/src/surfaces/page-watcher.ts | grep -n -A8 'attributeFilter'` shows `attributeFilter: ['href', 'aria-selected']` unchanged at line 637, and `git show afb1cc35:apps/extension/src/surfaces/feed.ts | grep -n -A8 'drawnAhead?.url'` shows the `drawnAhead` clearing logic unchanged at line 230. `git log --oneline --reverse -S'ytd-playlist-video-list-renderer' afb1cc35..HEAD` confirms `217168f9` exposes this behaviour on YouTube's signed-in playlist layout, which previously placed no pills.
- **Real-world trigger:** In a browser without the Navigation API (Firefox, where WXT polls `location.href` every 1 s), the creator stays on a signed-in playlist (`PL1`) past the 5 s settle timer, clicks to another signed-in playlist (`PL2`) where an ahead pass draws pills and records `drawnAhead`, and clicks Back within 1 s before WXT polls. YouTube restores cached `PL1` by toggling `hidden` on the two `ytd-browse` elements without mutating child nodes or `href`. After `signedInReadKeptMs` (30 s), the creator navigates to `PL2` while the flag refresh is pending.

**Evidence**

```ts
// apps/extension/src/surfaces/page-watcher.ts:633-638
observer.observe(document, {
  childList: true,
  subtree: true,
  characterData: surfaces.some(({ watchesText }) => watchesText),
  attributeFilter: ['href', 'aria-selected'],
})
```

```ts
// apps/extension/src/surfaces/feed.ts:229-231
sweep(document, passAgain) {
  const url = document.URL
  if (drawnAhead?.url !== url) drawnAhead = undefined
```

**Failure mode** — Because `hidden` is not in `attributeFilter`, returning to `PL1` triggers no sweep or pass, so `drawnAhead` keeps `{ url: PL2, navigation: N + 1 }`. When the creator later navigates to `PL2` after the flag answer expires, `navigation` increments to `N + 1`, matching `drawnAhead`. While the flag refresh is out: (a) `pageOf(PL2)` treats `PL2` as already opened and keeps all 3 stale pills from the earlier detour visible (`3` hosts instead of `0`); (b) if `PL2`'s container is absent, `giveUp` emits a spurious `extension_surface_missing` event while the refresh is still pending and before it answers `false`. Proved by execution in `docs/reviews/stillstats-761/repro/signed-in-playlist-detour.test.ts` (2/2 assertions failed on HEAD).

**Recommended fix**

```diff
--- a/apps/extension/src/surfaces/page-watcher.ts
+++ b/apps/extension/src/surfaces/page-watcher.ts
@@ -625,7 +625,21 @@ export function watchPage({
     schedulePass()
   }
 
-  const observer = new MutationObserver(schedulePass)
+  const observer = new MutationObserver((records) => {
+    if (
+      records.some(
+        (record) =>
+          record.type !== 'attributes' ||
+          record.attributeName !== 'hidden' ||
+          (record.target instanceof Element &&
+            record.target.localName === 'ytd-browse'),
+      )
+    )
+      schedulePass()
+  })
   // Studio reuses a Content list row for another video when the creator pages or sorts, and may
   // change only its links' hrefs, which adds and removes no node. Its new analytics page changes
   // period with no navigation, and marks the picked one by its `aria-selected`, or, for a second
@@ -634,7 +648,7 @@ export function watchPage({
     childList: true,
     subtree: true,
     characterData: surfaces.some(({ watchesText }) => watchesText),
-    attributeFilter: ['href', 'aria-selected'],
+    attributeFilter: ['href', 'aria-selected', 'hidden'],
   })
   navigated(url())
```

**Remediation brief**

- **Design intent:** `drawnAhead` holds an ahead pass's URL and next navigation count only while the tab stays on that unreported URL. Once the user returns to the settled page, the sweep on the returned page must see `drawnAhead.url !== document.URL` and clear `drawnAhead` before a later navigation can inherit that count. Filtering `hidden` mutations to `ytd-browse` avoids waking passes on unrelated tooltip or badge visibility flips; if YouTube returns to a cached page other than `ytd-browse` (such as `ytd-search`) solely via `hidden`, extend the tag check to those cached page elements too, and if a return causes no DOM mutation at all, only WXT's navigation report can observe it.
- **Full surface:** `apps/extension/src/surfaces/page-watcher.ts:628-639`, `apps/extension/src/surfaces/feed.ts:229-231`, `apps/extension/src/surfaces/feed.test.ts:1066-1126`, `apps/extension/src/surfaces/page-watcher.test.ts:1236-1242`.
- **Must preserve:** Child-list, `href`, `aria-selected`, and opt-in `watchesText` observation; 250 ms pass throttling; teardown on `stop()`; and legitimate ahead placements reported later (`apps/extension/src/surfaces/feed.test.ts` and `apps/extension/src/surfaces/page-watcher.test.ts`).
- **Do not touch:** `signedInReadKeptMs`, `feedPageOf`, or `morePagePills` cache semantics. See Reviewed and Dismissed.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-761/repro/adversarial-5.config.ts --root . docs/reviews/stillstats-761/repro/signed-in-playlist-detour.test.ts` (currently fails both assertions; must pass both after fix).

### 2. Hidden `yt-section-list-renderer` inside `ytd-browse[page-subtype="playlist"]` shadows `ytd-playlist-video-list-renderer` — LOW

- **Location:** `apps/extension/src/selectors/feed.ts:52-56`
- **Attribution:** Introduced. `git show afb1cc35:apps/extension/src/selectors/feed.ts | grep -n -A6 'playlistVideosIn'` matched only `yt-section-list-renderer`. `git log --oneline --reverse -S'ytd-playlist-video-list-renderer' afb1cc35..HEAD` shows `217168f9` introduced the `:is(yt-section-list-renderer, ytd-playlist-video-list-renderer)` union.
- **Real-world trigger:** LOW, capped: no saved fixture currently holds both a hidden `yt-section-list-renderer` and a visible `ytd-playlist-video-list-renderer` in one `ytd-browse[page-subtype="playlist"]`, though `playlist.html` demonstrates that YouTube keeps hidden legacy playlist renderers (`ytd-playlist-sidebar-renderer[hidden]`, `ytd-playlist-header-renderer[hidden]`) directly beside active renderers inside `ytd-browse[page-subtype="playlist"]:not([hidden])`. Upgrade to HIGH if live signed-in Chrome or Firefox retains a hidden `yt-section-list-renderer` inside a reused `ytd-browse[page-subtype="playlist"]` when navigating between playlists of different layouts; check via `document.querySelectorAll('ytd-browse[page-subtype="playlist"]:not([hidden]) :is(yt-section-list-renderer, ytd-playlist-video-list-renderer)')` in DevTools after navigating between playlists.

**Evidence**

```ts
// apps/extension/src/selectors/feed.ts:52-56
export function playlistVideosIn(document: Document): Element | null {
  return document.querySelector(
    'ytd-browse[page-subtype="playlist"]:not([hidden]) :is(yt-section-list-renderer, ytd-playlist-video-list-renderer)',
  )
}
```

**Failure mode** — `querySelector` returns the first match in document order regardless of whether the inner list renderer carries `hidden`. If a hidden `yt-section-list-renderer[hidden]` precedes the visible `ytd-playlist-video-list-renderer` inside `ytd-browse[page-subtype="playlist"]:not([hidden])`, `playlistVideosIn` returns the hidden element, `playlistRowsIn(container)` finds 0 rows, 0 pills are placed on the creator's videos, and `feed.place` returns `'placed'` with no `extension_surface_missing` event. Proved by execution in `docs/reviews/stillstats-761/repro/signed-in-playlist-hidden-container.test.ts` (`0` hosts instead of `3`).

**Recommended fix**

```diff
--- a/apps/extension/src/selectors/feed.ts
+++ b/apps/extension/src/selectors/feed.ts
@@ -51,7 +51,7 @@ export function watchSidebarIn(document: Document): Element | null {
  */
 export function playlistVideosIn(document: Document): Element | null {
   return document.querySelector(
-    'ytd-browse[page-subtype="playlist"]:not([hidden]) :is(yt-section-list-renderer, ytd-playlist-video-list-renderer)',
+    'ytd-browse[page-subtype="playlist"]:not([hidden]) :is(yt-section-list-renderer, ytd-playlist-video-list-renderer):not([hidden])',
   )
 }
```

**Remediation brief**

- **Design intent:** `playlistVideosIn` returns the active playlist video container inside the visible `ytd-browse[page-subtype="playlist"]`, choosing between the lockup layout (`yt-section-list-renderer`) and the signed-in row layout (`ytd-playlist-video-list-renderer`). Excluding `[hidden]` on the inner container prevents an inactive layout element from shadowing the visible one, and ensures an all-hidden state returns `null` rather than silently reporting `'placed'`. If YouTube hides an inactive container solely through CSS `display: none` without the `hidden` attribute, selectors cannot inspect computed styles (`apps/extension/test/page-boundary.test.ts` forbids `getComputedStyle`), so the live browser walk (`creator-analytics#143`) remains the backstop.
- **Full surface:** `apps/extension/src/selectors/feed.ts:52-56` and `apps/extension/src/surfaces/feed.test.ts:877-894` (both playlist fixtures).
- **Must preserve:** Matching visible `yt-section-list-renderer` on `playlist.html`, visible `ytd-playlist-video-list-renderer` on `playlist-signed-in.html`, ignoring containers inside hidden `ytd-browse[page-subtype="playlist"][hidden]`, and sending `extension_surface_missing` when no visible container exists (`apps/extension/src/surfaces/feed.test.ts`).
- **Do not touch:** `playlistRowsIn`, `playlistRowViewCountIn`, and `tilesOf['/playlist'].kinds`. See Reviewed and Dismissed.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-761/repro/adversarial-5.config.ts --root . docs/reviews/stillstats-761/repro/signed-in-playlist-hidden-container.test.ts` (currently fails with `0` hosts; must pass with `3` hosts after fix).

## Reviewed and Dismissed

- cleared: `apps/extension/test/fixtures/youtube/{hashtag,history,search}.html`, injecting `hidden=""` onto populated 3-span `#video-info` elements matched `playlistRowViewCountIn`, but across all 14 saved YouTube pages every hidden `#video-info` carries `is-empty=""` with 0 child spans, so no real YouTube producer for that state was found.
- held: duplicate video IDs in one signed-in playlist (`ownplayl001` in two rows) both received pills and repointing one row took down only that row's pill; a hidden signed-out `ytd-browse[page-subtype="playlist"][hidden]` before a visible signed-in `ytd-browse` placed pills only on the visible signed-in playlist.
- held: reusing `ytd-playlist-video-renderer` rows in place with `#video-info` kept and distinct engaged-views figures (`111K`, `333K`, `555K`) updated every reused row to the new video's figure.
- held: repointing signed-in playlist rows to another channel's video or a different creator video during a held uploads read removed stale pills on `sweep` while the read was still out, and redrawing all 5 rows during a 1,200 ms first read drew no stale pills, placed all 5 on retry, and reported `extension_surface_shown` timed from the first pass (`ms >= 1200`).
- held: mutating `#video-info` from 3 spans to 1 span or 4 spans after pill placement took those rows' pills down cleanly while keeping valid 3-span rows pilled.
- held: synchronous throws from `more-page-pills` and rejected `read-uploads` on `playlist-signed-in.html` produced no unhandled rejections, 0 pills, and 0 missing events, and recovered cleanly after `signedInReadKeptMs`.
- held: full `youtubeSurfaces` on `playlist-signed-in.html` placed only `feed` pills with 1 uploads read and 0 video IDs sent, returned the exact 5 IDs from `savedVideoIds('playlist-signed-in')`, removed playlist pills immediately on navigating to `/watch?v=ownvideo001&list=...` while the watch read was held out, and placed watch and sidebar pills once released.
- cleared: `apps/extension/src/surfaces/feed.ts:48-57`, `/playlist/` with a trailing slash is rejected by `feedPageOf`, which is unchanged from `$BASE` and matches YouTube's canonical pathnames without trailing slashes.
- cleared: `apps/extension/src/selectors/feed.ts:100-102`, `/watch?list=...&v=...` without `v=` first is not matched by `searchVideoHrefIn`, which is unchanged from `$BASE` and matches every relative `/watch?` link across all 14 saved YouTube pages; the shadow CSS and accessibility assertions on `playlist-signed-in.html` (no capsule, `inline-block`, hidden `•` separator) held.
- held: switching in-tab from signed-out `playlist.html` (lockups, space separator) to signed-in `playlist-signed-in.html` (rows, `•` separator) with the old `ytd-browse` hidden removed old lockup pills and placed row pills; deleted (href-less, empty `#video-info`) and live (1-span) rows mixed with creator videos did not block valid rows.

## Verdict

Ready with follow-ups: 0 CRITICAL, 0 HIGH, 0 MEDIUM, 2 LOW proven breaks. No merge blockers; both LOW findings are follow-up candidates.
