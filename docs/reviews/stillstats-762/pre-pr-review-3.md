# Pre-PR review: stillstats#762 Shorts shelves of search (adversarial)

**Branch:** `stillstats-762-shorts-shelves` vs `origin/main` (merge-base `2b0db372e8a5621b501e877bd5719390befedc27`, `Merge pull request #754 from nick-vogel/stillstats-722-date-range-bar`)
**Reviewed at:** HEAD `91b9efa93276d094509a3d3feec46bf01377630f` (`stillstats#762 pre-PR review 2`) + 0 files with uncommitted changes, 30 files total (+1323 / −88; 25 non-review files, +945 / −88)
**Reviewed against:** `nick-vogel/stillstats#762` (and Nick's split comment scoping PR #765 to search Shorts shelves), epic `nick-vogel/stillstats#760`, `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `youtube-test-limits.md`, `row-level-security-tests.md`), `CONTEXT.md`, `README.md`, `docs/deploy.md`
**Date:** 2026-12-26
**Reviewer:** Gemini Neon (high), adversarial pass

## What was verified and how

| Check                                                                                                                                 | Method                                                                                                                    | Result                                               |
| ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Extension & `api-types` test suite                                                                                                    | `pnpm exec vitest run apps/extension packages/api-types`                                                                  | Pass (46 files, 1383 tests)                          |
| API flags & client-settings tests                                                                                                     | `pnpm exec vitest run apps/api/src/client-settings.test.ts apps/api/src/flags-command.test.ts apps/api/src/flags.test.ts` | Pass (3 files, 36 tests)                             |
| Lint & Limits check                                                                                                                   | `pnpm lint`                                                                                                               | Pass (0 errors; 101 pre-existing warnings)           |
| Typecheck                                                                                                                             | `pnpm --filter @creator-analytics/extension typecheck && pnpm --filter @creator-analytics/api-types typecheck`            | Pass                                                 |
| Flag values & private terms                                                                                                           | `pnpm flags check && pnpm check:private`                                                                                  | Pass                                                 |
| Attack 1: `feed.ts` `drawnIn` vs unreported `ahead` pass & dropped navigation                                                         | Vitest jsdom repro (`docs/reviews/stillstats-762/repro/ahead-drawn-in.test.ts`)                                           | **Broke** (2/2 tests fail on branch head; Finding 1) |
| Attack 2: `more-page-pills.ts` backward system clock step                                                                             | Vitest repro (`docs/reviews/stillstats-762/repro/clock-back-tab-flag.test.ts`)                                            | **Broke** (Finding 2)                                |
| Attack 3: `kept-flag.ts` backward clock step + failed read resurrection                                                               | Vitest repro (`docs/reviews/stillstats-762/repro/clock-back-kept-flag.test.ts`)                                           | **Broke** (Finding 3)                                |
| Attack 4: `feed.ts` Shorts shelf DOM edge inputs, hidden search, navigation away, no IDs sent                                         | Vitest jsdom probe on saved `search.html`                                                                                 | Held                                                 |
| Attack 5a: `product-api.ts` `readFlag` with `{ flags: [] }`                                                                           | Vitest repro (`docs/reviews/stillstats-762/repro/flags-array.test.ts`)                                                    | **Broke** (Finding 4)                                |
| Attack 5b–5c: `product-api.ts` `readFlag` malformed bodies, HTTP errors, sync throw, and real `clientSettingsOf` integration          | Vitest probe                                                                                                              | Held                                                 |
| Attack 6: `kept-flag.ts` concurrency, TTL/backoff boundaries, `keep.write` failure, malformed keep records                            | Vitest probe                                                                                                              | Held                                                 |
| Attack 7: `indexed-db.ts` `indexedDbStore`, `indexedDbFlagKeep`, `indexedDbInstallHold` durability, close-on-error, open/abort errors | Vitest probe with mock `IDBFactory`                                                                                       | Held                                                 |
| Attack 8: `background-answer.ts` `youtubeAccess`/`hostAccess` revocation, sync throws, `installEvent` isolation                       | Vitest probe                                                                                                              | Held                                                 |
| Attack 9: `pillPlacer.holds` and `feed.ts` repointing a drawn Short to another creator Short during `refreshing`                      | Vitest jsdom probe                                                                                                        | Held                                                 |
| Attack 10: Extension Chrome/Firefox manifests, API flag files, and boundary tests                                                     | `apps/extension/test/{manifest,api-boundary,page-boundary}.test.ts` + `pnpm flags check`                                  | Held                                                 |
| Attack 11: Multi-channel uploads with partial failure during refresh and slow flag resolution past `giveUpAfterMs`                    | Vitest jsdom probe                                                                                                        | Held                                                 |
| Static angle checks (home feed scope, `messages.ts`/`background.ts`, `flags.ts`, `feed`/`shorts` isolation, `render.ts` layout)       | Code and issue comment inspection                                                                                         | Cleared (5 items)                                    |

**Overall:** The flag transport, IndexedDB store, permission gating, Shorts shelf DOM matching, and single-navigation refresh guards held up across the tested concurrency, failure, and edge-input paths. Four breaks were proved by execution: one MEDIUM merge blocker where an unreported `ahead` pass corrupts `feed`'s `drawnIn` navigation tracker (allowing a later search to keep stale Shorts pills and emit a false `extension_surface_shown` event while the flag is refreshing to off, and stripping the original search's pills on refresh), plus three LOW follow-ups around backward clock steps in `morePagePills` and `keptFlag` and array acceptance in `hasFlags`.

## Confirmed Issues

### 1. An unreported ahead pass corrupts `feed`'s `drawnIn` tracker, leaking stale Shorts pills and a shown event onto a later search during flag refresh — MEDIUM

- **Location:** `apps/extension/src/surfaces/feed.ts:144`, `apps/extension/src/surfaces/feed.ts:169`, `apps/extension/src/surfaces/feed.ts:187-190`
- **Attribution:** Introduced — `git show 2b0db372:apps/extension/src/surfaces/feed.ts | grep -n 'drawnIn'` finds nothing; `git log --oneline --reverse -S'drawnIn' 2b0db372..HEAD` identifies `c425d5ad` (`stillstats#762 pre-PR review 1 finding 2: An expired on answer drew a new Shorts pill after the flag was turned off`).
- **Real-world trigger:** In Firefox (or any browser where WXT uses its 1-second URL poll instead of the Navigation API), a creator is on a search results page (Search A, `navigation = 1`) with Shorts pills shown. They navigate to another search URL (Search B) and back out to Search A within WXT's 1-second poll window after a 250 ms MutationObserver pass ran on Search B (`ahead = true`, `navigation = 2`), so WXT never reports Search B (`page-watcher.ts:108-110` explicitly names this path). After `signedInReadKeptMs` (30 s), when the creator runs a new search (Search C, whose WXT-reported `navigation` becomes `2`) while the flag refresh is in flight and about to answer `false`, `drawnIn === navigation` (`2 === 2`) falsely matches, keeping leftover Shorts pills from Search A on screen and emitting a false `extension_surface_shown` event for Search C even though the flag is off. Conversely, if the creator stays on Search A (`navigation = 1`) and YouTube mutates the page during refresh, `drawnIn (2) !== 1` strips Search A's own Shorts pills prematurely even when the flag stays on.

**Evidence** — `apps/extension/src/surfaces/feed.ts:143-144,169,187-191`:

```ts
  /** The last navigation whose unreleased tiles a pass drew on an answer that stood. */
  let drawnIn: number | undefined
...
    async place({ document, url, navigation, current, passAgain }) {
...
        if (release === 'on') drawnIn = navigation
        // An answer being replaced draws no new pill, and leaves up those this page already shows.
        if (release === 'refreshing' && drawnIn === navigation)
          return matchable.filter(({ tile, videoId }) => placer.holds(tile, videoId))
        return release === 'on' ? matchable : []
```

**Failure mode** — Search A (`navigation = 1`, `url = A`) draws Shorts pills (`drawnIn = 1`). URL moves to Search B without WXT reporting it; an `ahead` pass runs (`navigation = 2`, `url = B`) and overwrites `drawnIn = 2`. URL returns to Search A before WXT polls. After 30 s (`signedInReadKeptMs`), the flag turns off in the background and refresh starts (`release = 'refreshing'`). (1) Navigating to Search C (`navigated(C)`, `navigation = 2`) hits `drawnIn === navigation`, leaving both creator Shorts pills (`['ownshort035', 'ownshort029']`) mounted during refresh and emitting a second `extension_surface_shown` event (2 events instead of 1) even though the refresh answers `false`. (2) Mutating Search A (`navigation = 1`) hits `drawnIn !== navigation` and removes Search A's standing Shorts pills (`[]` instead of `['ownshort035', 'ownshort029']`) while the refresh is still out. Proved by `docs/reviews/stillstats-762/repro/ahead-drawn-in.test.ts`.

**Recommended fix** — Track reported and ahead placements separately by `{ navigation, url }`, and clear any ahead placement once the URL leaves it (mirroring `readAhead` in `page-watcher.ts:348` and `answered.ahead` in `content-list.ts:123,338`):

```diff
--- a/apps/extension/src/surfaces/feed.ts
+++ b/apps/extension/src/surfaces/feed.ts
@@ -140,8 +140,8 @@ export function feed(
   released: MorePagePills = morePagePills(options),
 ): Surface {
   const placer = pillPlacer('feed')
-  /** The last navigation whose unreleased tiles a pass drew on an answer that stood. */
-  let drawnIn: number | undefined
+  let drawn: { navigation: number; url: string } | undefined
+  let drawnAhead: { navigation: number; url: string } | undefined
 
   /** Takes every feed pill down that is not on one of `kept`. */
   const takeDownAllBut = (document: Document, kept: ReadonlySet<Element>): void => {
@@ -159,6 +159,7 @@ export function feed(
     // A move among the feed's pages leaves the feed on: the last page's pills go at once, before the
     // next page's read lands.
     sweep(document) {
+      if (drawnAhead && document.URL !== drawnAhead.url) drawnAhead = undefined
       const container = containerOf(document, document.URL)
       for (const host of feedPillsIn(document)) if (!container?.contains(host)) host.remove()
       const page = feedPageOf(document.URL)
@@ -166,7 +167,8 @@ export function feed(
       for (const kind of tilesOf[page].kinds)
         placer.takeDownRepointed(kind.tilesIn(container), (tile) => videoIdIn(kind, tile))
     },
-    async place({ document, url, navigation, current, passAgain }) {
+    async place({ document, url, navigation, ahead, current, passAgain }) {
+      if (drawnAhead && url !== drawnAhead.url) drawnAhead = undefined
       const page = feedPageOf(url)
       const container = containerOf(document, url)
       if (!page || !container) return 'not-found'
@@ -184,9 +186,21 @@ export function feed(
         const release = released(() => {
           if (current()) passAgain()
         })
-        if (release === 'on') drawnIn = navigation
-        // An answer being replaced draws no new pill, and leaves up those this page already shows.
-        if (release === 'refreshing' && drawnIn === navigation)
+        if (release === 'on') {
+          if (ahead) drawnAhead = { navigation, url }
+          else {
+            drawn = { navigation, url }
+            drawnAhead = undefined
+          }
+        }
+        if (release === 'off') {
+          if (ahead) drawnAhead = undefined
+          else {
+            drawn = undefined
+            drawnAhead = undefined
+          }
+        }
+        const standing =
+          (ahead ? undefined : drawn?.navigation === navigation && drawn.url === url) ||
+          (drawnAhead?.navigation === navigation && drawnAhead.url === url)
+        if (!ahead && drawnAhead?.navigation === navigation && drawnAhead.url === url) {
+          drawn = drawnAhead
+          drawnAhead = undefined
+        }
+        if (release === 'refreshing' && standing)
           return matchable.filter(({ tile, videoId }) => placer.holds(tile, videoId))
         return release === 'on' ? matchable : []
       })
```

**Remediation brief**

- **Design intent:** `page-watcher.ts:108-112` passes `navigation: ahead ? navigationAtStart + 1 : count` and `ahead: boolean` to `Surface.place`. Because WXT's 1-second poll may never report a URL the page left between polls, a bare `navigation` integer from an `ahead` pass can collide with a different later reported navigation, and must never overwrite the current reported navigation's record. Keeping `drawn` (for `!ahead`) separate from `drawnAhead` (for `ahead`, cleared whenever `url` or `document.URL` leaves `drawnAhead.url`, and promoted to `drawn` once WXT reports that same `{ navigation, url }`) ensures (a) an unreported ahead pass cannot corrupt the standing reported page's `drawn` state, (b) a later search at a different URL or after leaving the ahead URL cannot inherit `drawnAhead`, and (c) a genuine ahead pass whose URL WXT does report right after expiry still preserves the pills it drew on that page while the refresh runs. If a user leaves Search B back to Search A and no `sweep` or `place` runs before they navigate directly back to Search B 30 s later while refreshing, `drawnAhead` would still match `{ navigation, url: B }` unless cleared on `document.URL !== drawnAhead.url`; clearing in both `sweep` (every 250 ms tick) and `place` covers any intermediate pass or mutation on Search A.
- **Full surface:** `apps/extension/src/surfaces/feed.ts:144,161-192` and unit tests in `apps/extension/src/surfaces/feed.test.ts` (under `describe('once the last answer is too old to draw on', ...)`). No other surface calls `morePagePills` (`git grep morePagePills` confirms `feed.ts` is the sole caller).
- **Must preserve:** (1) On the same search page where pills were drawn, existing Shorts pills stay mounted while a refresh is in flight and newly added Shorts wait until the refresh resolves `true` (`feed.test.ts:675-698`); (2) on a new search while a refresh is in flight, no Shorts pills (including reused tiles from the prior search) show and no `extension_surface_shown` event fires if the refresh lands `false` or errors (`feed.test.ts:635-657`); (3) a normal ahead pass on Search B followed by WXT reporting Search B right as the flag expires keeps Search B's pills standing during refresh; (4) all tests in `apps/extension/src/surfaces/feed.test.ts` and `apps/extension/src/surfaces/youtube-surfaces.test.ts`.
- **Do not touch:** `apps/extension/src/surfaces/public-pages.ts:209-212` (`pillPlacer.holds` held in Attack 9) and `apps/extension/src/surfaces/page-watcher.ts` (its `ahead` / `navigation` contract is working as documented).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-762/repro/adversarial.vitest.config.ts --root . docs/reviews/stillstats-762/repro/ahead-drawn-in.test.ts` (currently fails 2/2 tests; must pass after the fix).

---

### 2. `morePagePills` keeps a future-dated flag answer indefinitely after a backward system clock step — LOW

- **Location:** `apps/extension/src/surfaces/more-page-pills.ts:28`
- **Attribution:** Introduced — `git show 2b0db372:apps/extension/src/surfaces/more-page-pills.ts` fails (file did not exist at base); `git log --oneline --reverse -S'morePagePills' 2b0db372..HEAD` identifies `7c38fa34` (`stillstats#762 show the engaged views pill on my Shorts in the Shorts shelves of search, behind the flag`).
- **Real-world trigger:** A creator has a `www.youtube.com` tab open where `morePagePills` cached an answer (`answeredAt = Date.now()`). The machine's system clock steps backward (for example, an NTP step after waking from sleep or a manual clock correction) by more than 30 seconds while `release_more_page_pills` changes on the server. Although `kept-flag.ts:46-48` in this same branch explicitly invalidates its cache when `now() - at < 0`, `more-page-pills.ts:28` only checks `Date.now() - answeredAt < signedInReadKeptMs`, which stays `true` for the entire setback duration plus 30 seconds. The open tab never re-asks the background and keeps returning `'on'` (drawing Shorts pills on new searches after an off-flip) or `'off'` until the clock catches back up. Rated LOW for low attainability (requires a backward clock step coinciding with a flag flip in an already-open tab) and bounded UI-flag impact.

**Evidence** — `apps/extension/src/surfaces/more-page-pills.ts:25-30`:

```ts
  return (changed: () => void): Release => {
    // The latest asker's: an earlier navigation's pass has nothing left to place.
    notify = changed
    const stands = answeredAt !== undefined && Date.now() - answeredAt < signedInReadKeptMs
    if (!asking && !stands) {
      asking = true
```

**Failure mode** — `morePagePills` answers `true` at `12:00:00Z`. The clock moves back 10 minutes to `11:50:00Z` and the flag turns off. Two minutes later (`11:52:00Z`, 120 s after the setback), `Date.now() - answeredAt` is `-480_000 < 30_000`, so `stands` is `true`: `asks` remains `1` (expected `2`) and `released(...)` returns `'on'` instead of `'refreshing'`. Proved by `docs/reviews/stillstats-762/repro/clock-back-tab-flag.test.ts`.

**Recommended fix** — Require `age >= 0` as `kept-flag.ts:47-48` does:

```diff
--- a/apps/extension/src/surfaces/more-page-pills.ts
+++ b/apps/extension/src/surfaces/more-page-pills.ts
@@ -25,7 +25,8 @@ export function morePagePills({ ask }: Pick<SurfaceOptions, 'ask'>) {
   return (changed: () => void): Release => {
     // The latest asker's: an earlier navigation's pass has nothing left to place.
     notify = changed
-    const stands = answeredAt !== undefined && Date.now() - answeredAt < signedInReadKeptMs
+    const age = answeredAt === undefined ? -1 : Date.now() - answeredAt
+    const stands = age >= 0 && age < signedInReadKeptMs
     if (!asking && !stands) {
       asking = true
       void Promise.resolve()
```

**Remediation brief**

- **Design intent:** `morePagePills` caches the background's flag answer in the content script for `signedInReadKeptMs` (30 s) so passes do not message the background on every DOM mutation, while re-asking once the answer is stale or its timestamp is ahead of the current clock (matching `kept-flag.ts:46-48`). When `stands` is false and `on` was `true`, `morePagePills` returns `'refreshing'` while the background ask is out.
- **Full surface:** `apps/extension/src/surfaces/more-page-pills.ts:28` and tests in `apps/extension/src/surfaces/feed.test.ts` (or a new `apps/extension/src/surfaces/more-page-pills.test.ts`).
- **Must preserve:** Normal 30 s keep window (`0 <= age < signedInReadKeptMs`), `'off'` before first answer, `'refreshing'` while re-asking after `'on'`, single in-flight ask (`!asking`), and `apps/extension/src/surfaces/feed.test.ts`.
- **Do not touch:** `apps/extension/src/surfaces/public-pages.ts` and `apps/extension/src/product-api.ts` (pre-existing `Date.now() - at < signedInReadKeptMs` checks are untouched by this branch).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-762/repro/adversarial.vitest.config.ts --root . docs/reviews/stillstats-762/repro/clock-back-tab-flag.test.ts` (currently fails; must pass after the fix).

---

### 3. `keptFlag` resurrects a future-dated `on: true` answer after a clock setback and a failed read — LOW

- **Location:** `apps/extension/src/kept-flag.ts:51-64`, `apps/extension/src/kept-flag.ts:88-96`
- **Attribution:** Introduced — `git show 2b0db372:apps/extension/src/kept-flag.ts` fails (file did not exist at base); `git log --oneline --reverse -S'keptFlag' 2b0db372..HEAD` identifies `6e28dd74` (`stillstats#762 let the extension's background read the release flag, at most once an hour and with no cookie`).
- **Real-world trigger:** A creator's clock is ahead when `keptFlag` reads `on: true` and writes `{ on: true, at: t0 }` to IndexedDB. Later (for instance, on wake from sleep when NTP steps the clock back while Wi-Fi is still reconnecting), a tab asks for the flag: `keptFlag` detects `now() < t0` and calls `readFlag()`, which fails (`undefined`). `keptFlag` sets `failedAt = now()` and returns `false`, but leaves `{ on: true, at: t0 }` intact in both `known` and `keep`. If no successful read happens before the clock reaches `t0` again (even if more than `flagKeptMs` has elapsed in real time and the flag has since been turned off), `within(t0, flagKeptMs)` becomes `true` again (`age >= 0`) and `keptFlag` serves the stale `on: true` for another full hour without calling `readFlag()`. Rated LOW for low attainability (requires a backward clock step, a failed re-read, and no intervening successful read before the clock passes `t0`).

**Evidence** — `apps/extension/src/kept-flag.ts:51-64`:

```ts
  async function ask(): Promise<boolean> {
    if (known && within(known.at, flagKeptMs)) return known.on
    if (within(failedAt, signedInReadKeptMs)) return false
    known = await Promise.resolve()
      .then(() => keep.read())
      .catch(() => undefined)
    if (known && within(known.at, flagKeptMs)) return known.on
    const on = await Promise.resolve()
      .then(readFlag)
      .catch(() => undefined)
    if (on === undefined) {
      failedAt = now()
      return false
    }
```

**Failure mode** — `readFlag()` answers `true` at `t = 10_000_000`. Clock steps back 70 minutes to `5_800_000`, and the re-read fails (`undefined`), returning `false` (`reads = 2`). When the clock later reaches `10_000_001` (over an hour of real elapsed time later, with `readFlag()` now ready to return `false`), `isOn()` returns `true` with `reads = 2` instead of calling `readFlag()` (`reads = 3`) and returning `false`. Proved by `docs/reviews/stillstats-762/repro/clock-back-kept-flag.test.ts`.

**Recommended fix** — Add `clear(): Promise<void>` to `FlagKeep` (implemented via `store.delete(name)` in `indexedDbFlagKeep` and `kept = undefined` in `memoryFlagKeep`) and clear any future-dated entry (`at > now()`) from both `known` and `keep` before calling `readFlag`:

```diff
--- a/apps/extension/src/kept-flag.ts
+++ b/apps/extension/src/kept-flag.ts
@@ -18,6 +18,7 @@ export interface KeptFlag {
 export interface FlagKeep {
   read(): Promise<KeptFlag | undefined>
   write(kept: KeptFlag): Promise<void>
+  clear(): Promise<void>
 }
 
 /**
@@ -55,6 +56,12 @@ export function keptFlag({
       .then(() => keep.read())
       .catch(() => undefined)
     if (known && within(known.at, flagKeptMs)) return known.on
+    if (known && now() < known.at) {
+      known = undefined
+      await Promise.resolve()
+        .then(() => keep.clear())
+        .catch(() => {})
+    }
     const on = await Promise.resolve()
       .then(readFlag)
       .catch(() => undefined)
@@ -92,5 +99,8 @@ export function indexedDbFlagKeep(indexedDB: IDBFactory, name: FlagName): FlagKe
     write: async (kept) => {
       await inFlagStore('readwrite', (store) => store.put(kept, name))
     },
+    clear: async () => {
+      await inFlagStore('readwrite', (store) => store.delete(name))
+    },
   }
 }
```
(Also add `clear: async () => { kept = undefined }` to `memoryFlagKeep` in `apps/extension/src/testing.ts:23-31` and `clear: fails` to the inline failing keep in `apps/extension/src/kept-flag.test.ts:107`.)

**Remediation brief**

- **Design intent:** `keptFlag` persists `{ on, at }` in IndexedDB (`stillstats-flags` / `flags`) so one API read serves all tabs for `flagKeptMs` (1 hour) across service worker idle stops, and discards any timestamp ahead of `now()` (`kept-flag.ts:45`). Discarding a future-dated entry in memory alone is insufficient because `keep.read()` restores it on the next call or after an idle stop; clearing both `known` and `keep` when `now() < known.at` ensures a failed re-read cannot later resurrect the invalidated entry. If `keep.clear()` itself rejects or throws (broken IndexedDB), the `.catch(() => {})` swallows the storage error so `readFlag()` still runs and `known = undefined` still clears memory; if `readFlag()` succeeds on the next attempt, `keep.write(answered)` overwrites the key anyway.
- **Full surface:** `apps/extension/src/kept-flag.ts:18-21,51-64,88-96`, `apps/extension/src/testing.ts:23-31` (`memoryFlagKeep`), and `apps/extension/src/kept-flag.test.ts:107` (inline `{ read: fails, write: fails }` plus a regression test for clock-back + failed read).
- **Must preserve:** Single shared in-flight request across concurrent tabs, 1-hour keep across idle restarts, 30-second backoff after failed reads (`signedInReadKeptMs`), graceful handling when `keep.read`/`write`/`clear` reject or throw synchronously, and all 10 tests in `apps/extension/src/kept-flag.test.ts`.
- **Do not touch:** `apps/extension/src/indexed-db.ts` (held in Attack 7) and `apps/extension/src/held-install.ts` (uses separate database `stillstats`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-762/repro/adversarial.vitest.config.ts --root . docs/reviews/stillstats-762/repro/clock-back-kept-flag.test.ts` (currently fails; must pass after the fix).

---

### 4. `hasFlags` accepts a JSON array (`{ flags: [] }`) as a valid flags object — LOW

- **Location:** `apps/extension/src/product-api.ts:155-159`, `apps/extension/src/product-api.ts:326`
- **Attribution:** Introduced — `git show 2b0db372:apps/extension/src/product-api.ts | grep -n 'hasFlags'` finds nothing; `git log --oneline --reverse -S'hasFlags' 2b0db372..HEAD` identifies `6e28dd74` (`stillstats#762 let the extension's background read the release flag, at most once an hour and with no cookie`).
- **Real-world trigger:** Manufactured input — no writer in Stillstats (`apps/api/src/flags.ts:36`, `apps/api/src/routes/client-settings.ts`) produces an array for `flags`, and the failure is fail-closed (`false` cached for 1 hour rather than `undefined` retried in 30 s). Capped at LOW as a manufactured input with no real user path.

**Evidence** — `apps/extension/src/product-api.ts:155-159`:

```ts
function hasFlags(body: unknown): body is Pick<ClientSettingsAnswer, 'flags'> {
  if (typeof body !== 'object' || body === null) return false
  const flags: unknown = Reflect.get(body, 'flags')
  return typeof flags === 'object' && flags !== null
}
```

**Failure mode** — `GET /api/client-settings` answering HTTP 200 with `{"flags":[]}` passes `hasFlags(body)` because `typeof [] === 'object'`, so `product.readFlag('release_more_page_pills')` returns `false` instead of `undefined`. Proved by `docs/reviews/stillstats-762/repro/flags-array.test.ts`.

**Recommended fix** — Reject arrays in `hasFlags`:

```diff
--- a/apps/extension/src/product-api.ts
+++ b/apps/extension/src/product-api.ts
@@ -155,7 +155,7 @@ function isRefusalAnswer(body: unknown): body is RefusalAnswer {
 function hasFlags(body: unknown): body is Pick<ClientSettingsAnswer, 'flags'> {
   if (typeof body !== 'object' || body === null) return false
   const flags: unknown = Reflect.get(body, 'flags')
-  return typeof flags === 'object' && flags !== null
+  return typeof flags === 'object' && flags !== null && !Array.isArray(flags)
 }
```

**Remediation brief**

- **Design intent:** `readFlag` returns `boolean` only when `/api/client-settings` returns a valid `flags` map (treating an unknown flag name in a valid object as `false`, so an older API without a new flag keeps it off for the 1-hour keep) and `undefined` for any malformed or error response (so `keptFlag` treats it as an unread failure and retries after `signedInReadKeptMs`).
- **Full surface:** `apps/extension/src/product-api.ts:155-159` and `apps/extension/src/product-api.test.ts:280-296`.
- **Must preserve:** `{ flags: {} }` or `{ flags: { release_phone_controls: true } }` still returns `false`; `null`, HTML, 500, 401, and dropped requests still return `undefined` without clearing signed-in caches; all 90 tests in `apps/extension/src/product-api.test.ts`.
- **Do not touch:** `readFlag` non-boolean property check `body.flags[name] === true` (held in Attack 5b).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-762/repro/adversarial.vitest.config.ts --root . docs/reviews/stillstats-762/repro/flags-array.test.ts` (currently fails; must pass after the fix).

## Reviewed and Dismissed

- held: Attack 4 (`feed.ts` Shorts shelf DOM edge inputs) — ran on `search.html` with `/shorts/<id>?feature=share`, `/shorts/<id>/`, missing view count, malformed Short id, a hidden `ytd-search[hidden]` holding a creator Short, another channel's Short, and navigation away to `/@sample_creator/shorts`; only the creator's valid visible Shorts received pills, no video ID left the tab, and navigation away removed all feed pills.
- held: Attack 5b–5c (`product-api.ts` `readFlag` malformed shapes, sync throw, and API integration) — ran against non-boolean truthy values (`"true"`, `1`), `flags: null`, top-level array/string, HTTP 204/403, synchronous `fetch` throw, and real `clientSettingsOf` outputs for both `production` and `staging`; all returned the expected `false` or `undefined`.
- held: Attack 6 (`kept-flag.ts` concurrency, TTL/backoff boundaries, write rejection, malformed keep values) — ran 3 concurrent `isOn()` calls (shared 1 `keep.read` and 1 `readFlag`), verified `signedInReadKeptMs - 1` / `signedInReadKeptMs` and `flagKeptMs - 1` boundaries with a rejecting `keep.write`, and verified `null`, `{}`, and `{ on: true, at: NaN }` from `keep.read` trigger a fresh `readFlag`.
- held: Attack 7 (`indexed-db.ts` `indexedDbStore`, `indexedDbFlagKeep`, `indexedDbInstallHold`) — ran against a mock `IDBFactory` covering `onupgradeneeded`, `durability: 'strict'`, `database.close()` on success/abort/sync `requestOf` throw, `open` error, and sync `open` throw; every connection closed cleanly and both stores round-tripped.
- held: Attack 8 (`background-answer.ts` permission revocation, sync throws, `installEvent` isolation) — revoking `youtubeAccess` or `hostAccess` immediately returned `false` without calling `morePagePills`, synchronous throws returned `false`, and `more-page-pills` never called `installEvent.sendOn`.
- held: Attack 9 (`pillPlacer.holds` and `feed.ts` repointing during `refreshing`) — repointing a drawn Short tile to another of the creator's Shorts while a refresh was in flight removed the old pill and drew no new pill until the refresh answered, while another drawn Short stood until the refresh answered `false`.
- held: Attack 10 (built manifests, API flag files, boundary scans) — `apps/extension/test/manifest.test.ts` (44 tests), `api-boundary.test.ts`, `page-boundary.test.ts`, and `pnpm flags check` passed, confirming no new install permissions, `release_more_page_pills: false` in both values files, and network/page boundaries intact.
- held: Attack 11 (`feed.ts` multi-channel partial failure during refresh and slow flag resolution past `giveUpAfterMs`) — a flag answering `true` after `giveUpAfterMs` drew Shorts pills and emitted `extension_surface_shown` once with no `extension_surface_missing`; with two held channels where channel 2 failed on pass 1 and succeeded during refresh, only channel 1's already-drawn Short stood until the refresh resolved `true`.
- cleared: `apps/extension/src/surfaces/feed.ts:80`, home feed Shorts shelf omitted — Nick's comment on `nick-vogel/stillstats#762` explicitly split the ticket so PR #765 ships search Shorts shelves only while the home feed waits for a saved page holding a Shorts shelf.
- cleared: `apps/extension/src/messages.ts:33,53` and `apps/extension/src/entrypoints/background.ts:81-85`, message union and background wiring — pure type additions and direct dependency wiring with no branching; error handling and caching live in `background-answer.ts`, `kept-flag.ts`, `indexed-db.ts`, and `product-api.ts`.
- cleared: `packages/api-types/src/flags.ts:37` and `apps/api/flags/{production,staging}.json:2`, static flag registry and values files — verified by `pnpm flags check`, `apps/api/src/flags.test.ts`, `apps/api/src/flags-command.test.ts`, and `apps/api/src/client-settings.test.ts`.
- cleared: `apps/extension/src/surfaces/feed.ts:157-164` and `apps/extension/src/surfaces/shorts.ts:233`, cross-surface pill interference — `feed` and `shorts` tag their hosts with distinct `data-stillstats-surface` values (`feed` vs `shorts`), so neither surface removes the other's pills.
- cleared: `apps/extension/src/surfaces/render.ts:144-169`, CSS truncation on Shorts shelf pills — `shelfShorts` uses `layout: 'inline'` and `separator: 'none'` (identical to `shorts.ts:161` on the same `ytm-shorts-lockup-view-model` markup) with no `overflow: hidden` or `text-overflow: ellipsis` on the pill; rendered Chrome/Firefox layout is outside jsdom and covered by the manual hand check noted in `feed.test.ts:1-19`.

## Verdict

**Not ready to merge as-is.** Four breaks were proved by execution: **1 MEDIUM** (merge blocker) and **3 LOW** (follow-ups).

- **Merge blocker:** Finding 1 (MEDIUM) — fix `feed`'s `drawnIn` tracking so unreported `ahead` passes do not collide with later reported navigations or clobber the standing page's state.
- **Follow-ups:** Findings 2, 3, and 4 (LOW) — clock-back guard in `morePagePills`, clearing future-dated entries in `keptFlag`, and rejecting arrays in `hasFlags`.

## Remediation — 2026-12-26

| Finding       | Commit                                                                                  | Proof                                                                                             | Comments added                                     | Verify verdict                                   |
| ------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------ |
| 1 (MEDIUM)    | `e73a715c` A detour to another search made a later one keep the last one's Shorts pills | red→green: three new tests in `feed.test.ts`, and `ahead-drawn-in.test.ts` by the brief's command | the doc comments of the two records and their type | fixed, proved by execution                       |
| 2, 3, 4 (LOW) | none                                                                                    | none                                                                                              | 0                                                  | left as they are, and listed in the pull request |

## Approach decisions

- The page a pass drew is known by its URL and navigation number together. A pass ahead of WXT's report has a record of its own, cleared by the first sweep after the URL leaves that page. The brief's promotion of that record was left out: with it removed, every test still passed, since the first pass on a standing answer after the report writes the page's own record.
