# Pre-PR review: stillstats#762 Shorts shelves of search (adversarial re-check)

**Branch:** `stillstats-762-shorts-shelves` vs `origin/main` (merge-base `2b0db372e8a5621b501e877bd5719390befedc27`, `Merge pull request #754 from nick-vogel/stillstats-722-date-range-bar`)
**Reviewed at:** HEAD `fd89c68a8dec26532ae066a47977c3c8dd0c21dd` (`stillstats#762 pre-PR review 3: remediation closure`) + 0 files with uncommitted changes, 36 files total (+2006 / −88)
**Delta under review:** Re-check of [pre-pr-review-3.md](pre-pr-review-3.md) (added at `d84197577d2ac4e4e406ba13d3942c4621e104b5`, `stillstats#762 pre-PR review 3`). Scope is the single fix commit matching both `git log --grep "pre-PR review 3 finding"` and the closure table:

- `e73a715c917d7d308943122e29babce62862f302` (`stillstats#762 pre-PR review 3 finding 1: A detour to another search made a later one keep the last one's Shorts pills`) — 2 files changed (`apps/extension/src/surfaces/feed.ts`, `apps/extension/src/surfaces/feed.test.ts`), +81 / −5
  **Reviewed against:** `docs/reviews/stillstats-762/pre-pr-review-3.md` (Finding 1 remediation brief, closure table, and preserved repro `docs/reviews/stillstats-762/repro/ahead-drawn-in.test.ts`), `apps/extension/src/surfaces/page-watcher.ts`
  **Date:** 2026-12-26
  **Reviewer:** Gemini Neon (high), adversarial re-check

## What was verified and how

| Check                                                                                                          | Method                                                                                                                                                                                                                                        | Result                                                                       |
| -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Preserved repro (`ahead-drawn-in.test.ts`) on `e73a715c^` vs HEAD                                              | `pnpm exec vitest run --config docs/reviews/stillstats-762/repro/adversarial.vitest.config.ts --root . docs/reviews/stillstats-762/repro/ahead-drawn-in.test.ts` (and against `e73a715c^:apps/extension/src/surfaces/feed.ts` in `mktemp -d`) | Failed 2/2 on `e73a715c^`; **Passed 2/2 on HEAD**                            |
| New regression tests in `feed.test.ts` on `e73a715c^` vs HEAD                                                  | Ran `apps/extension/src/surfaces/feed.test.ts` (`after a detour to another search that WXT never reported`) against `e73a715c^` in `mktemp -d` and against HEAD                                                                               | 3/3 new tests failed on `e73a715c^` (65/68 passed); **68/68 passed on HEAD** |
| Direct callers and full extension test suite                                                                   | `pnpm exec vitest run apps/extension` (includes `feed.test.ts` 68 tests and `youtube-surfaces.test.ts` 18 tests)                                                                                                                              | Pass (36 files, 1162 tests)                                                  |
| Typecheck, Biome, and privacy check                                                                            | `pnpm --filter @creator-analytics/extension typecheck`, `pnpm exec biome check apps/extension/src/surfaces/feed.ts apps/extension/src/surfaces/feed.test.ts`, `pnpm check:private`                                                            | Pass                                                                         |
| Regression probe 1: `giveUp` pass on Search A without `sweep`, then navigate back to detour URL during refresh | Differential Vitest run on `e73a715c^` vs HEAD, preserved at `docs/reviews/stillstats-762/repro/giveup-clears-drawn-ahead.test.ts`                                                                                                            | **Broke** (passed on `e73a715c^`; failed on HEAD; Finding 1, LOW)            |
| Regression probe 2: dropped Navigation API move handing back to Search A during refresh                        | Differential Vitest run on `e73a715c^` vs HEAD in `mktemp -d`                                                                                                                                                                                 | Held (passed on both)                                                        |
| Regression probe 3: same-URL re-navigation during refresh                                                      | Differential Vitest run on `e73a715c^` vs HEAD in `mktemp -d`                                                                                                                                                                                 | Held (passed on both)                                                        |
| Regression probe 4: ahead pass on Search B whose flag expires before WXT reports B, then resolves `false`      | Differential Vitest run on `e73a715c^` vs HEAD in `mktemp -d`                                                                                                                                                                                 | Held (passed on both)                                                        |

**Overall:** Fix commit `e73a715c` closes Finding 1 (MEDIUM) from `pre-pr-review-3.md`: both tests in `ahead-drawn-in.test.ts` and all three new detour tests in `feed.test.ts` failed on `e73a715c^` and pass on HEAD, and the full extension suite (1,162 tests), typecheck, and Biome checks are green. One narrow LOW regression was proved by execution: because `feed.ts` clears `drawnAhead` only in `sweep()` and not in `place()`, a `giveUp` settled pass on Search A (which runs `place()` without `sweep()`) leaves an earlier detour's `drawnAhead` intact, whereas `e73a715c^` overwrote `drawnIn` back to Search A. No merge blockers remain.

## Prior-review closure

One fixed, zero partial, three LOW findings left unfixed and listed for follow-up in the pull request, matching `pre-pr-review-3.md`'s closure table.

| Prior finding                                                 | Verdict                                                                                                                                                            |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 (MEDIUM). Unreported ahead pass corrupts `feed`'s `drawnIn` | **Closed** by `e73a715c` (`ahead-drawn-in.test.ts` 2/2 red→green; 3 new `feed.test.ts` tests red→green). One narrow LOW regression in `place()` (Finding 1 below). |
| 2 (LOW). `morePagePills` backward clock step                  | Left unfixed as follow-up (per closure table).                                                                                                                     |
| 3 (LOW). `keptFlag` future-dated entry resurrection           | Left unfixed as follow-up (per closure table).                                                                                                                     |
| 4 (LOW). `hasFlags` accepts JSON array                        | Left unfixed as follow-up (per closure table).                                                                                                                     |

## Confirmed Issues

### 1. A sweep-less `place` pass (such as `giveUp`) on Search A does not clear `drawnAhead`, allowing a later move back to that detour URL during refresh to keep stale Shorts pills — LOW

- **Location:** `apps/extension/src/surfaces/feed.ts:172-173`, `apps/extension/src/surfaces/feed.ts:181-183`, `apps/extension/src/surfaces/feed.ts:201-206`
- **Attribution:** Introduced (regression of `e73a715c`) — `git show e73a715c^:apps/extension/src/surfaces/feed.ts | grep -n -A5 'drawnIn = navigation'` shows `e73a715c^` overwrote `drawnIn = navigation` on `giveUp`'s `place()` pass on Search A, so the repro passes on `e73a715c^`; `git log --oneline --reverse -S'drawnAhead' 2b0db372..HEAD` identifies `e73a715c` (`stillstats#762 pre-PR review 3 finding 1: A detour to another search made a later one keep the last one's Shorts pills`).
- **Real-world trigger:** In Firefox (where WXT polls the URL every 1 s), a creator loads Search A (`navigation = 1`) and Shorts pills draw within the 5 s `giveUpAfterMs` window. Before `giveUp` fires, the creator detours to Search B and returns to Search A within the 1 s poll window after a 250 ms pass drew on Search B (`drawnAhead = { url: B, navigation: 2 }`). After returning to Search A, no DOM mutation occurs for 30 s, so `sweep()` never runs on Search A; `giveUp` fires at 5 s and runs `place()` on Search A directly without `sweep()` (`page-watcher.ts:88-89`). While `drawnOn` updates to Search A, `drawnAhead` stays set to `{ url: B, navigation: 2 }`. After `signedInReadKeptMs` (30 s) with the server flag turned off, if the creator's very next navigation is back to that exact URL B while a reused tile from Search A is still in the DOM and the flag refresh is in flight, `sweep()` sees `document.URL === B === drawnAhead.url` and keeps `drawnAhead`, so `place()` matches `isThis(drawnAhead)`, keeps stale Shorts pills mounted during refresh, and emits a duplicate `extension_surface_shown` event even when the refresh answers `false`. Rated **LOW** by consequence × attainability: bounded UI-flag refresh glitch and one extra telemetry event (no wrong metrics, auth, isolation, payments, schema, or data corruption), and very low attainability (requires all six conditions to coincide, including zero DOM mutations on Search A after returning and returning specifically to the exact prior detour URL).

**Evidence** — `apps/extension/src/surfaces/feed.ts:172-184,201-207`:

```ts
    sweep(document) {
      if (drawnAhead?.url !== document.URL) drawnAhead = undefined
...
    async place({ document, url, navigation, ahead, current, passAgain }) {
      const isThis = (drawn: DrawnPage | undefined) =>
        drawn?.url === url && drawn.navigation === navigation
...
        if (release === 'on') {
          if (ahead) drawnAhead = { url, navigation }
          else drawnOn = { url, navigation }
        }
        if (release === 'refreshing' && (isThis(drawnOn) || isThis(drawnAhead)))
          return matchable.filter(({ tile, videoId }) => placer.holds(tile, videoId))
```

**Failure mode** — Search A draws at 500 ms (`drawnOn = { url: A, navigation: 1 }`). Unreported detour to `/results?search_query=detour` draws at 750 ms (`drawnAhead = { url: detour, navigation: 2 }`), then URL returns to Search A. At 5,000 ms, `giveUp` runs `place()` on Search A without `sweep()`, leaving `drawnAhead` untouched. After `signedInReadKeptMs`, navigating to `/results?search_query=detour` (`navigation = 2`) while refresh is in flight and resolves `false` leaves `['mXOpXnRl91s', 'j1AfECVDLU0']` mounted during refresh (expected `[]`) and emits a second `extension_surface_shown` event. Passed on `e73a715c^`; failed on HEAD. Proved by `docs/reviews/stillstats-762/repro/giveup-clears-drawn-ahead.test.ts`.

**Recommended fix** — Clear `drawnAhead` at the start of `place` when `url` has left `drawnAhead.url`, matching `sweep` (audited against `giveup-clears-drawn-ahead.test.ts`, `ahead-drawn-in.test.ts`, and all 68 tests in `feed.test.ts`):

```diff
--- a/apps/extension/src/surfaces/feed.ts
+++ b/apps/extension/src/surfaces/feed.ts
@@ -179,6 +179,7 @@ export function feed(
         placer.takeDownRepointed(kind.tilesIn(container), (tile) => videoIdIn(kind, tile))
     },
     async place({ document, url, navigation, ahead, current, passAgain }) {
+      if (drawnAhead?.url !== url) drawnAhead = undefined
       const isThis = (drawn: DrawnPage | undefined) =>
         drawn?.url === url && drawn.navigation === navigation
       const page = feedPageOf(url)
```

**Remediation brief**

- **Design intent:** `page-watcher.ts:88-89` documents that `giveUp`'s settled pass and a pass queued during another run (`again = true`) call `place()` without calling `sweep()` first. Clearing `drawnAhead` at the top of `place` whenever `drawnAhead?.url !== url` keeps `drawnAhead` strictly scoped to the page it was drawn on across every pass entry point, matching `sweep(document)` at line 173. Because `place` only clears `drawnAhead` when `url !== drawnAhead.url`, an ahead pass on Search B followed by a reported pass on Search B (`url === drawnAhead.url`) still retains `drawnAhead` during refresh. No error path is added by this guard.
- **Full surface:** `apps/extension/src/surfaces/feed.ts:181-183` and regression test in `apps/extension/src/surfaces/feed.test.ts` (under `describe('after a detour to another search that WXT never reported', ...)`).
- **Must preserve:** All 68 tests in `apps/extension/src/surfaces/feed.test.ts`, all 18 tests in `apps/extension/src/surfaces/youtube-surfaces.test.ts`, and both tests in `docs/reviews/stillstats-762/repro/ahead-drawn-in.test.ts` (including an ahead pass on Search B keeping its pills when WXT reports Search B while a refresh is out).
- **Do not touch:** `apps/extension/src/surfaces/page-watcher.ts` (the sweep-less `giveUp` contract is intentional) and `apps/extension/src/surfaces/feed.ts:173` (`sweep`'s guard is still needed when a pass awaits a slow read while the URL moves).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-762/repro/adversarial.vitest.config.ts --root . docs/reviews/stillstats-762/repro/giveup-clears-drawn-ahead.test.ts` (passes on `e73a715c^`, fails on HEAD; must pass after the fix).

## Reviewed and Dismissed

- held: Preserved Finding 1 repro (`docs/reviews/stillstats-762/repro/ahead-drawn-in.test.ts`) — failed 2/2 on `e73a715c^` and passed 2/2 on HEAD; both a later different search during refresh and staying on the original search during refresh behave as required.
- held: New detour regression suite (`apps/extension/src/surfaces/feed.test.ts:700-761`) — all 3 new tests failed on `e73a715c^` and passed on HEAD alongside all 65 prior feed tests.
- held: Regression probe 2 (dropped Navigation API navigation handing back to Search A during refresh) — ran against both `e73a715c^` and HEAD; Search A kept its standing Shorts pills on both.
- held: Regression probe 3 (same-URL re-navigation bumping `navigation` during refresh) — ran against both `e73a715c^` and HEAD; both dropped stale pills (`[]`) and emitted no duplicate `extension_surface_shown` event when refresh answered `false`.
- held: Regression probe 4 (ahead pass on Search B whose flag expires before WXT reports B, followed by refresh answering `false`) — ran against both `e73a715c^` and HEAD; both kept Search B's standing pills during refresh before and after WXT's report, then removed them when refresh resolved `false`.
- held: Full extension suite (`apps/extension`, 36 files, 1162 tests), `youtube-surfaces.test.ts` (direct `feed()` caller), extension typecheck, Biome check on changed files, and `pnpm check:private` — all passed on HEAD.
- cleared: `apps/extension/src/surfaces/feed.ts:201-204`, omission of `drawnAhead` promotion to `drawnOn` recorded in `pre-pr-review-3.md` Approach decisions — when WXT reports Search B during refresh and the refresh resolves `true`, the subsequent pass on `'on'` writes `drawnOn = { url, navigation }`; if the refresh resolves `false` or a detour occurs during refresh, `takeDownAllBut` removes the pills from the DOM so `placer.holds` is false either way.

## Verdict

**Ready to merge with follow-ups (no merge blockers).** Finding 1 (MEDIUM) from `pre-pr-review-3.md` is closed and proved by execution. Zero CRITICAL, HIGH, or MEDIUM breaks remain; **1 LOW** regression (Finding 1 above, `place()` not clearing `drawnAhead` on a sweep-less pass) can be tracked as a follow-up alongside the 3 deferred LOW follow-ups from `pre-pr-review-3.md`.
