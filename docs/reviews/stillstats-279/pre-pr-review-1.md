# Pre-PR review: stillstats#279 A switch in the controls bar turns the change off (adversarial)

**Branch:** `stillstats-279-comparison-switch` vs `origin/main` (merge-base `dfa3ccc0`, "Merge pull request #312 from nick-vogel/stillstats-277-change-line-place")
**Reviewed at:** HEAD `fbe7eea1` (stillstats#279 Review pass 2: the walk steps read the shared constants by name, and the turn counter says what it counts), 0 files with uncommitted changes, 0 untracked files at the start; vs `$BASE` 13 files changed, +491 / −60
**Reviewed against:** `nick-vogel/stillstats#279`, parent epic `nick-vogel/stillstats#245` (card comparison & switch sections), `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `row-level-security-tests.md`, `youtube-test-limits.md`), and global rules in `~/.claude/rules/`
**Date:** 2026-12-09
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

| Check                                                                                                                                 | Method                                                                                                                                                                                           | Result                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Existing web unit suites                                                                                                              | `vitest run` (with `globalSetup: []`) on `card-change.test.ts`, `preferences.test.ts`, `controls-bar.test.ts`, `route.test.ts`, `components.test.ts`, `custom-range-focus.test.ts` at `fbe7eea1` | 6 files, 605 passed                                                                                                                                                                          |
| Web typecheck                                                                                                                         | `pnpm --filter @creator-analytics/web typecheck` at `fbe7eea1`                                                                                                                                   | exit 0                                                                                                                                                                                       |
| Attack 1 — Failed `PUT /api/me/preferences` on turn-on                                                                                | Preserved happy-dom repro `docs/reviews/stillstats-279/repro/change-switch-save-and-race.test.ts` (Finding 1)                                                                                    | **broke:** fired `GET /summary` after revert (`2` reads vs `1`) and replaced `.summary-grid` with `p[role="alert"]` during outage                                                            |
| Attack 2 — Rapid ON then OFF while `PUT(true)` is in flight                                                                           | Preserved happy-dom repro `docs/reviews/stillstats-279/repro/change-switch-save-and-race.test.ts` (Finding 2)                                                                                    | **broke:** fired `GET /summary` between `PUT(true)` and `PUT(false)` (`2` reads vs `1`) while server still held `compareToEarlierRange: true`                                                |
| Attack 3 — Failed `PUT /api/me/preferences` on turn-off                                                                               | Preserved happy-dom repro `docs/reviews/stillstats-279/repro/change-switch-save-and-race.test.ts` (Finding 3)                                                                                    | **broke:** incremented `turnsOn` on revert, blanked valid change lines, fired redundant `GET /summary` (`2` reads vs `1`), and replaced `.summary-grid` with `p[role="alert"]` during outage |
| Attack 4 — Rapid OFF → ON (held) → OFF → ON (held), out-of-order responses                                                            | Executed happy-dom probe releasing turn-1 summary before turn-2                                                                                                                                  | **held:** turn-1 answer never filled change lines; turn-2 answer filled `+50 (+4.3%)`                                                                                                        |
| Attack 5 — Window transitions (`last28 → first28 → last28`, `last28(OFF) → lifetime → last28 → ON`)                                   | Executed happy-dom probe cycling select windows and switch state                                                                                                                                 | **held:** switch hid/reappeared and change lines stayed accurate                                                                                                                             |
| Attack 6 — Turn switch ON while initial summary read (with switch OFF) is held                                                        | Executed happy-dom probe toggling switch during held initial read                                                                                                                                | **held:** placeholder gained `data-compare` immediately, old read did not clobber, final view showed `+200 (+20.0%)`                                                                         |
| Attack 7 — Clearing dep (format change) after a `keptDeps` turn-on re-read                                                            | Executed happy-dom probe switching format to Videos after toggling switch ON                                                                                                                     | **held:** cleared to `.placeholders` until the new summary landed                                                                                                                            |
| Attack 8 — `changeSwitchNameOf` boundary dates and window variants                                                                    | Executed direct unit probe on DST 1-day/2-day, leap-day 3-day, 1,000-day, missing custom `range`, `lifetime`, and all `windowsAfterPublish`                                                      | **held:** exact approved strings and `null` on non-comparing windows                                                                                                                         |
| Attack 9 — Address isolation, Audience/VideoDetail exclusion, event payload keys                                                      | Executed happy-dom probe checking `window.location.search`, `track` call keys, and `.controls-bar` on Audience and VideoDetail                                                                   | **held:** URL untouched, `card_change_toggled` carried only `name` and `state`, no switch on Audience or VideoDetail                                                                         |
| Attack 10 — Custom range Popover + `ChangeSwitch` interaction                                                                         | Executed happy-dom probe opening custom range Popover on `last28` and toggling switch                                                                                                            | **held:** label stayed for 28 days and switch toggled cleanly                                                                                                                                |
| Attack 11 — Edit mode + `ChangeSwitch` interaction                                                                                    | Executed happy-dom probe entering edit mode and toggling switch OFF then ON                                                                                                                      | **held:** edit draft stayed mounted, `data-compare` and change lines toggled accurately                                                                                                      |
| Attack 12 — In-flight `Reset preferences` + invalid custom range fallback                                                             | Executed happy-dom probe navigating back to channel screen while `DELETE /api/me/preferences` was held, and failing custom range with `invalid_range`                                            | **held:** reset turned switch on and filled change lines once settled; fallback updated switch label to 28 days                                                                              |
| Attack 13 — Inverted custom range (`from > to`) in `changeSwitchNameOf`                                                               | Executed unit call + traced `route.ts:197-201` and `controls-bar.ts:90`                                                                                                                          | **cleared:** upstream validators reject `from > to` before constructing any `Route`                                                                                                          |
| Attack 14 — Optimistic `track(changeToggledEvent(on))` before save settles                                                            | Static check against `ChartModes.tsx:10-25` and `Settings.tsx:83-85`                                                                                                                             | **cleared:** matches the repo's convention for chart mode and RPM switch events                                                                                                              |
| Attack 15 — Caller contracts for `ControlsBar` and `isCalendarWindow`                                                                 | `git grep` across `apps/` and `packages/` + typecheck                                                                                                                                            | **cleared:** `children` is optional and `isCalendarWindow` only narrows its return type                                                                                                      |
| Attack 16 — CSS truncation / overflow on `.controls-bar .list-switch`                                                                 | Static inspection of `apps/web/src/app.css:1512-1537`                                                                                                                                            | **cleared:** `.controls-bar` uses `flex-wrap: wrap` and `.list-switch` sets no clipping or ellipsis                                                                                          |
| Attack 17 — API preload test (`apps/api/src/web-entry.test.ts`) and Chrome browser walk (`apps/site/test/screenshot/browser-walk.ts`) | Static inspection of `web-entry.ts:114-119`, `channel-summary.ts:233`, `web-entry.test.ts:303-340`, `browser-walk.ts:8584-8673`                                                                  | **not run:** API test requires PostgreSQL via `packages/database/test/global-setup.ts` and browser walk requires a built app + headless Chrome server                                        |

**Overall:** The happy-path switch label, visibility, URL isolation, event shape, window transitions, edit-mode behavior, and reset flow hold. However, driving the summary re-read from optimistic `saved.compareToEarlierRange` (via a monotonically increasing `turnsOn` counter that never checks server confirmation or cancels on turn-off) produces three proven MEDIUM breaks on failed preference saves and rapid ON→OFF toggles. Fix all three through one unified confirmation-backed mechanism before opening the PR.

## Confirmed Issues

### 1. Failed `PUT /api/me/preferences` on turn-on still fires `GET /summary` after reverting to off, wiping out the landed summary during an outage — MEDIUM

- **Location:** `apps/web/src/ChannelSummaryFigures.tsx:489-511`, `apps/web/src/preferences.ts:399-423`, `apps/web/src/App.tsx:554-555,790,806-844,1047`
- **Attribution:** introduced by `160933ba` ("stillstats#279 A switch in the controls bar turns the change off") and `1cebe6cf` ("stillstats#279 Review pass 1: an answer from before the change turned on never fills its line"). At `$BASE` (`dfa3ccc0`), `ChannelSummaryFigures.tsx:476-488` had neither `compareTurns` nor `keptDeps`, and `useViewInSavedCurrency` in `preferences.ts:387-402` only ran on clearing deps.
- **Real-world trigger:** A creator with the comparison switch off opens the channel summary (which lands with bare figures). During a brief network disconnect, deploy hiccup, or API 500, they click the switch on. `PUT /api/me/preferences` fails and reverts the switch back to off with the failed-save toast, yet the uncancelled `settled().then(readSummary)` still fires `GET /api/channels/:id/summary`. In that same outage, `GET /summary` fails and replaces the creator's working summary grid with `<p role="alert">`. Even if `GET /summary` succeeds, an unwanted summary read is sent after the switch already reverted to off.

**Evidence** — `apps/web/src/ChannelSummaryFigures.tsx:489-511`

```tsx
  const compare = changeShownOf(cardComparison, window, saved)
  const [compareTurns, setCompareTurns] = useState({ compare, turnsOn: 0 })
  if (compareTurns.compare !== compare) {
    setCompareTurns({ compare, turnsOn: compareTurns.turnsOn + (compare ? 1 : 0) })
  }
  useViewInSavedCurrency(
    summary && channelId !== null
      ? () => readSummary(channelId, summary, compareTurns.turnsOn)
      : null,
    setRead,
    [channelId, window, range?.from, range?.to, format, visibility],
    [compareTurns.turnsOn],
  )
```

**Failure mode** — Starting with `compareToEarlierRange: false` and a landed summary, `PUT /api/me/preferences` fails (500) and `GET /api/channels/c-1/summary` fails (500). `save({ compareToEarlierRange: true })` optimistically flips `compare` to `true`, incrementing `compareTurns.turnsOn` to `1` and scheduling `settled().then(readSummary)`. When `PUT` rejects, `App.tsx:823` reverts `saved.compareToEarlierRange` to `false` (leaving `compareTurns.turnsOn === 1`, so `useViewInSavedCurrency`'s effect does not clean up), `writeQueue` swallows the rejection in `last = written.catch(() => undefined)`, `settled()` resolves, and `GET /summary` fires (`2` summary reads instead of `1`) and overwrites `.summary-grid` with `p[role="alert"]`. Proved by `docs/reviews/stillstats-279/repro/change-switch-save-and-race.test.ts` (Finding 1).

**Recommended fix** — Expose server-confirmed preferences (`confirmed?: Preferences`) on `SavedPreferences` from `App.tsx`, and trigger `ChannelSummaryFigures`'s turn-on re-read only once the server confirms comparison is on (`confirmedCompare`) while the creator still wants it on (`compare`) after comparison had been confirmed off (`needsRead`). This one mechanism closes Findings 1, 2, and 3 together:

```diff
--- a/apps/web/src/preferences.ts
+++ b/apps/web/src/preferences.ts
@@ -370,6 +370,7 @@ export function columnPreferenceOf(column: OptionalColumn, on: boolean): Prefere
 export interface SavedPreferences {
   saved: Preferences
+  confirmed?: Preferences
   save(change: Preferences): void
   settled(): Promise<void>
 }
```

```diff
--- a/apps/web/src/App.tsx
+++ b/apps/web/src/App.tsx
@@ -553,6 +553,7 @@ export function App({
   const [preferencesRead, setPreferencesRead] = useState(() => signedInBootstrap !== null)
   const confirmed = useRef<Preferences>(signedInBootstrap?.preferences ?? {})
+  const [confirmedSaved, setConfirmedSaved] = useState<Preferences>(() => confirmed.current)
   const resetSinceOpened = useRef(false)
```
Update `setConfirmedSaved(confirmed.current)` right after each of the three assignments to `confirmed.current` (`App.tsx:790`, `App.tsx:814`, `App.tsx:1047`), and include `confirmed: confirmedSaved` in `preferences` (`App.tsx:806-844`, adding `confirmedSaved` to its `useMemo` deps).

```diff
--- a/apps/web/src/ChannelSummaryFigures.tsx
+++ b/apps/web/src/ChannelSummaryFigures.tsx
@@ -485,15 +485,20 @@ export function ChannelSummaryFigures({
-  const { saved } = usePreferences()
+  const { saved, confirmed } = usePreferences()
   const visibility = visibilityOf(route, saved)
   const summary = summaryRequestOf(route, visibility)
   const compare = changeShownOf(cardComparison, window, saved)
-  const [compareTurns, setCompareTurns] = useState({ compare, turnsOn: 0 })
-  if (compareTurns.compare !== compare) {
-    setCompareTurns({ compare, turnsOn: compareTurns.turnsOn + (compare ? 1 : 0) })
+  const confirmedCompare = changeShownOf(cardComparison, window, confirmed ?? saved)
+  const [compareTurns, setCompareTurns] = useState({ needsRead: !confirmedCompare, turnsOn: 0 })
+  if (!confirmedCompare && !compareTurns.needsRead) {
+    setCompareTurns({ needsRead: true, turnsOn: compareTurns.turnsOn })
+  } else if (confirmedCompare && compare && compareTurns.needsRead) {
+    setCompareTurns({ needsRead: false, turnsOn: compareTurns.turnsOn + 1 })
   }
@@ -519,7 +524,7 @@ export function ChannelSummaryFigures({
-            compare: compare && read.turn === compareTurns.turnsOn,
+            compare: compare && !compareTurns.needsRead && read.turn === compareTurns.turnsOn,
           })
         : read,
-    [read, adsAndPremiumOnly, metrics, studioLinkView, compare, compareTurns.turnsOn],
+    [read, adsAndPremiumOnly, metrics, studioLinkView, compare, compareTurns.needsRead, compareTurns.turnsOn],
   )
```

**Remediation brief**

- **Design intent:** `compare` (optimistic `saved`) drives layout immediately: pressing the switch off collapses cards and removes change lines at once, and pressing it on restores card height at once before the re-read lands. `confirmedCompare` (from the server-confirmed preferences, defaulting to `saved` when a direct test provider omits `confirmed`) governs server reads: `needsRead` flips to `true` only once the server has confirmed comparison off (or the window has no earlier range), and a new turn (`turnsOn + 1`) starts only when `confirmedCompare && compare && needsRead`. While `needsRead` is `true` or `read.turn !== compareTurns.turnsOn`, change lines stay blank so stale earlier figures from before a turn-off never flash during `PUT(true)` or during the held `GET /summary`. Residual failure case: if `PUT(true)` succeeds so `GET /summary` is already in flight over HTTP and the user clicks off before that HTTP response arrives, a failing `GET /summary` can still surface a refusal alert; if the remediator also wants to shield that in-flight HTTP case, guard `setRead` on kept-view reads against `compare` turning off, without cancelling clearing reads.
- **Full surface:** `apps/web/src/preferences.ts:370-379` (`SavedPreferences`), `apps/web/src/App.tsx:554-556,790,806-844,1047` (`confirmed` ref/state and `preferences` memo — `shownPreferences` at `App.tsx:846-849` spreads `preferences` so it inherits `confirmed` automatically), `apps/web/src/ChannelSummaryFigures.tsx:485-526` (`compareTurns` and `summaryViewOf` call). Direct `PreferencesContext` providers in `apps/web/src/components.test.ts:84`, `apps/web/src/lazy-chart-remount.test.ts:96`, `apps/web/src/lazy-charts.test.ts:117`, and `apps/web/src/placeholder.test.ts:49,185,483,503` require no edits because `confirmed` is optional and falls back to `saved`.
- **Must preserve:**
  - Optimistic card expansion on pressing the switch on (before `PUT` or `GET /summary` settles) and immediate collapse on pressing off (`SummaryGrid` and `ChannelSummaryPlaceholder` keep receiving `compare`, never `confirmedCompare`): pinned by `apps/site/test/screenshot/browser-walk.ts:8584-8673` and `apps/web/src/card-change.test.ts:482-535`.
  - Pressing off (saved) then on again must re-read the summary and keep change lines empty until the new read lands (never filling from the answer read before turning off): pinned by `apps/web/src/card-change.test.ts:517-535` and `apps/site/test/screenshot/browser-walk.ts:8657-8666`.
  - Turning on while the initial summary read (started with switch off) is held must still re-read and land with change lines; switching `lifetime → last28` with switch on must issue only one `GET /summary`; `"Reset preferences"` while `DELETE` is held must turn the switch on and fill change lines once `DELETE` settles; a clearing dep change (format/window/currency) after a kept-view turn-on must still clear to `.placeholders`: pinned by `apps/web/src/card-change.test.ts`, `apps/web/src/preferences.test.ts`, and `apps/web/src/app.test.ts`.
  - When `GET /api/me/preferences` fails on startup (`App.tsx:795-799`), `confirmedSaved` stays `{}` (`compareToEarlierRangeOf({}) === true`), matching `saved ?? {}`.
- **Do not touch:** `apps/web/src/ChangeSwitch.tsx` (`track` remains optimistic per Attack 14 dismissal), `apps/web/src/card-change.ts` (`changeSwitchNameOf` per Attack 13 dismissal), `apps/web/src/ControlsBar.tsx`, and `apps/web/src/route.ts` (per Attack 15 dismissal).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-279/repro/vitest.config.ts --root .` (Finding 1 test in `docs/reviews/stillstats-279/repro/change-switch-save-and-race.test.ts`: currently fails with `expected 2 to be 1`, and `.summary-grid` becomes `null` replaced by `p[role="alert"]`).

### 2. Rapid ON then OFF toggle while `PUT(true)` is in flight fires `GET /summary` between the two saves while the server still holds `compareToEarlierRange: true` — MEDIUM

- **Location:** `apps/web/src/ChannelSummaryFigures.tsx:489-511`, `apps/web/src/preferences.ts:399-423,432-444`
- **Attribution:** introduced by `160933ba` ("stillstats#279 A switch in the controls bar turns the change off") and `1cebe6cf` ("stillstats#279 Review pass 1: an answer from before the change turned on never fills its line"). Verified with `git show dfa3ccc0:apps/web/src/ChannelSummaryFigures.tsx` and `git log -S compareTurns dfa3ccc0..HEAD`.
- **Real-world trigger:** A creator with the switch off accidentally clicks it on and immediately clicks it back off before the `PUT /api/me/preferences` round-trip finishes (e.g., a double-click on a normal or mobile connection). Because the ON effect queued `settled()` directly behind `PUT(true)`, and the OFF click did not increment `compareTurns.turnsOn` (so `useViewInSavedCurrency`'s effect never cleaned up or cancelled `latestOnly`), `settled()` resolves as soon as `PUT(true)` finishes and **before `PUT(false)` runs**. The client fires `GET /api/channels/:id/summary` while the server still holds `compareToEarlierRange: true`, executing the earlier-range YouTube Analytics queries for a switch the creator already turned off (violating epic #245's rule that a turned-off switch makes no earlier read).

**Evidence** — `apps/web/src/preferences.ts:415-422`

```tsx
    const clearing = [...deps, currency, settled]
    const last = cleared.current
    if (!last || clearing.some((each, index) => !Object.is(each, last[index]))) setView(null)
    cleared.current = clearing
    return latestOnly(settled().then(read), setView, (message) =>
      setView({ kind: 'refused', message }),
    )
  }, [...deps, currency, settled, ...keptDeps])
```

**Failure mode** — Starting with `compareToEarlierRange: false` and a landed summary, holding `PUT /api/me/preferences`, pressing the switch ON then OFF, and releasing the held `PUT(true)` produces the exact request sequence: `PUT /api/me/preferences {"compareToEarlierRange":true}` → `GET /api/channels/c-1/summary` → `PUT /api/me/preferences {"compareToEarlierRange":false}` (`2` summary reads instead of `1`). Proved by `docs/reviews/stillstats-279/repro/change-switch-save-and-race.test.ts` (Finding 2).

**Recommended fix** — Closed by the exact same `confirmed` + `compareTurns` (`needsRead` / `turnsOn`) mechanism in Finding 1: when `PUT(true)` resolves while the creator has already clicked OFF, `confirmedCompare` is `true` while `compare` is `false`, so `confirmedCompare && compare && compareTurns.needsRead` is `false`, `turnsOn` does not increment, and no `GET /summary` fires before `PUT(false)`.

**Remediation brief**

- **Design intent:** Same unified mechanism as Finding 1: never start a turn-on summary re-read unless both the server has confirmed comparison on (`confirmedCompare`) and the creator's latest optimistic choice is still on (`compare`).
- **Full surface:** Same files and lines as Finding 1 (`apps/web/src/preferences.ts:370-379`, `apps/web/src/App.tsx:554-556,790,806-844,1047`, `apps/web/src/ChannelSummaryFigures.tsx:485-526`).
- **Must preserve:** Same invariants and suites as Finding 1 (`apps/web/src/card-change.test.ts`, `apps/site/test/screenshot/browser-walk.ts`, `apps/web/src/preferences.test.ts`, `apps/web/src/app.test.ts`), plus rapid OFF → ON while `PUT(false)` is in flight (which transitions `confirmedCompare` `true → false → true` and re-reads after `PUT(true)` succeeds).
- **Do not touch:** Same as Finding 1 (`ChangeSwitch.tsx`, `card-change.ts`, `ControlsBar.tsx`, `route.ts`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-279/repro/vitest.config.ts --root .` (Finding 2 test in `docs/reviews/stillstats-279/repro/change-switch-save-and-race.test.ts`: currently fails with `expected 2 to be 1`).

### 3. Failed `PUT /api/me/preferences` on turn-off increments `compareTurns.turnsOn` on revert, blanking valid change lines and firing a redundant `GET /summary` that wipes the summary during an outage — MEDIUM

- **Location:** `apps/web/src/ChannelSummaryFigures.tsx:489-526`
- **Attribution:** introduced by `160933ba` ("stillstats#279 A switch in the controls bar turns the change off") and `1cebe6cf` ("stillstats#279 Review pass 1: an answer from before the change turned on never fills its line"). Verified with `git show dfa3ccc0:apps/web/src/ChannelSummaryFigures.tsx` and `git log -S compareTurns dfa3ccc0..HEAD`.
- **Real-world trigger:** A creator opens the channel summary with the comparison switch on (default) and valid change lines displayed (`+200 (+20.0%)`). During a brief network glitch or API 500, they click the switch off. `PUT /api/me/preferences` fails, so the app reverts the switch back to on with the failed-save toast. Because `ChannelSummaryFigures` treats every `false → true` change of optimistic `compare` as a new turn-on, it increments `compareTurns.turnsOn`, hides the already-valid change lines while a redundant `GET /api/channels/:id/summary` runs, and—if the same outage fails `GET /summary`—replaces the entire landed summary grid with `<p role="alert">`.

**Evidence** — `apps/web/src/ChannelSummaryFigures.tsx:493-496,522`

```tsx
  const [compareTurns, setCompareTurns] = useState({ compare, turnsOn: 0 })
  if (compareTurns.compare !== compare) {
    setCompareTurns({ compare, turnsOn: compareTurns.turnsOn + (compare ? 1 : 0) })
  }
...
            compare: compare && read.turn === compareTurns.turnsOn,
```

**Failure mode** — Starting with `compareToEarlierRange: true` and a landed summary showing `+200 (+20.0%)`, pressing the switch off when `PUT /api/me/preferences` fails reverts `compare` `false → true`, increments `compareTurns.turnsOn` from `0` to `1`, blanks the change lines (`null` while the redundant summary read is held because `read.turn === 0 !== 1`), fires a redundant `GET /api/channels/c-1/summary` (`2` reads instead of `1`), and when `GET /summary` also fails during the outage, replaces `.summary-grid` with `p[role="alert"]`. Proved by `docs/reviews/stillstats-279/repro/change-switch-save-and-race.test.ts` (Finding 3).

**Recommended fix** — Closed by the exact same `confirmed` + `compareTurns` (`needsRead` / `turnsOn`) mechanism in Finding 1: when `PUT(false)` fails, `confirmedCompare` never becomes `false`, so `needsRead` remains `false`, `turnsOn` stays `0 === read.turn`, valid change lines immediately reappear on revert, and no `GET /summary` fires.

**Remediation brief**

- **Design intent:** Same unified mechanism as Finding 1: a failed turn-off never changed the server's `compareToEarlierRange`, so the landed `read` still belongs to the active confirmed turn and must keep displaying its change lines with zero re-reads.
- **Full surface:** Same files and lines as Finding 1 (`apps/web/src/preferences.ts:370-379`, `apps/web/src/App.tsx:554-556,790,806-844,1047`, `apps/web/src/ChannelSummaryFigures.tsx:485-526`).
- **Must preserve:** Same invariants and suites as Finding 1 (including `apps/web/src/card-change.test.ts:517-535`: a _succeeded_ turn-off followed by turn-on must still set `needsRead: true` and then increment `turnsOn` so stale change lines never fill before the fresh read lands).
- **Do not touch:** Same as Finding 1 (`ChangeSwitch.tsx`, `card-change.ts`, `ControlsBar.tsx`, `route.ts`).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-279/repro/vitest.config.ts --root .` (Finding 3 test in `docs/reviews/stillstats-279/repro/change-switch-save-and-race.test.ts`: currently fails with `expected 2 to be 1`, and `.summary-grid` becomes `null` replaced by `p[role="alert"]`).

## Reviewed and Dismissed

- held: rapid OFF → ON (held) → OFF → ON (held) with turn-1 summary released before turn-2 — `latestOnly` and `read.turn === compareTurns.turnsOn` kept turn-1 stale change lines out and filled `+50 (+4.3%)` when turn-2 landed.
- held: window transitions `last28 → first28 → last28` and `last28 (OFF) → lifetime → last28 → ON` — switch visibility, checked state, and change lines stayed accurate across every transition.
- held: turning the switch ON while the initial summary read (started with switch OFF) is held — placeholder gained `data-compare` immediately, the initial read did not clobber, and `+200 (+20.0%)` filled once the new read landed.
- held: changing format (`Videos`, a clearing dep) after a `keptDeps` turn-on re-read — `useViewInSavedCurrency` cleared to `.placeholders` before the new format's summary landed.
- held: `changeSwitchNameOf` boundary dates — 1-day DST custom range (`"Compare to the previous day"`), 2-day DST range, 3-day leap-day range, 1,000-day range (`"Compare to the previous 1,000 days"`), missing custom `range` (`null`), `lifetime` (`null`), and all five `windowsAfterPublish` values (`null`).
- held: promise checks — pressing the switch left `window.location.search` unchanged, `card_change_toggled` emitted only `name` and `state`, and Audience and VideoDetail screens rendered no `ChangeSwitch` inside `.controls-bar`.
- held: custom range Popover + `ChangeSwitch` — opening the Popover on `last28` kept the switch labelled for 28 days and toggling the switch worked cleanly.
- held: edit mode + `ChangeSwitch` — toggling off and on in edit mode preserved `.summary-grid-editing` and updated `data-compare` and change lines.
- held: in-flight `Reset preferences` (`DELETE /api/me/preferences` held while navigating back to the channel screen) turned the switch on and filled `+200 (+20.0%)` once settled, and an `invalid_range` custom-range fallback updated the switch label to `"Compare to the previous 28 days"`.
- cleared: `apps/web/src/route.ts:197-201` and `apps/web/src/controls-bar.ts:90`, an inverted custom range (`from > to`) cannot reach `ChangeSwitch` because every custom `Route` is validated by `customRangeOfDays` or `customRangeErrorOf`.
- cleared: `apps/web/src/ChartModes.tsx:10-25` and `apps/web/src/Settings.tsx:83-85`, calling `track(changeToggledEvent(on))` synchronously on change matches the repo's convention for chart mode and RPM switch product events.
- cleared: `apps/web/src/ControlsBar.tsx:133,140` and `apps/web/src/route.ts:165-169`, `children` is optional for all existing `ControlsBar` callers (`Audience.tsx`, `VideoDetail.tsx`, tests) and `isCalendarWindow` only narrows the TypeScript return type with unchanged runtime behavior.
- cleared: `apps/web/src/app.css:1512-1537`, `.controls-bar` wraps via `flex-wrap: wrap` and `.list-switch` sets no `overflow: hidden` or `text-overflow: ellipsis`, so the switch label is not clipped at 375px or 1440px.
- not run: `apps/api/src/web-entry.test.ts:303-340` (server preload test) requires PostgreSQL via `packages/database/test/global-setup.ts`, and `apps/site/test/screenshot/browser-walk.ts:8584-8673` requires a built app and headless Chrome server; both were inspected statically and match `apps/api/src/web-entry.ts:114-119` and `apps/api/src/channel-summary.ts:233`.

## Verdict

Not ready to open the PR — **3 MEDIUM** breaks (merge blockers), 0 CRITICAL, 0 HIGH, 0 LOW. All three stem from driving summary re-reads from optimistic `saved.compareToEarlierRange` rather than server-confirmed state and resolve together via the single unified mechanism in Finding 1.

## Remediation, 2026-12-09

Scope: the three MEDIUM findings, one cluster with one mechanism. No LOW finding was confirmed.

| Finding    | Commit                                                                                                                                                             | Proof                                                                                                                                                                                                                                                                                                                                                                    | Comments added                                                                                                                                                         | Verify verdict      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| 1 (MEDIUM) | `d2836943` stillstats#279 pre-PR review 1 finding 1: A turn on whose save fails still reads the summary, and can replace it with an alert                          | red then green: "a turn on whose save fails reads nothing again, and the landed summary stays" in `pnpm exec vitest run apps/web/src/card-change.test.ts`, red with "expected 2 to be 1" before the fix; `pnpm exec vitest run --config docs/reviews/stillstats-279/repro/vitest.config.ts --root .` passes 3 of 3 after it; the web suite passes (85 files, 3102 tests) | 2: why the cards' place and the summary's read follow different sources, and what `confirmed` holds against `saved`; the old 3-line `compareTurns` comment is replaced | proved by execution |
| 2 (MEDIUM) | `7aca6c17` stillstats#279 pre-PR review 1 finding 2: Pressed on then off before the first save lands, the summary is read while the server still has the switch on | red then green: "pressed on then off before the first save lands, it reads nothing again", red with "expected 2 to be 1" before finding 1's fix                                                                                                                                                                                                                          | 0                                                                                                                                                                      | proved by execution |
| 3 (MEDIUM) | `1a9a22a8` stillstats#279 pre-PR review 1 finding 3: A turn off whose save fails blanks the change it showed and reads the summary again                           | red then green: "a turn off whose save fails keeps the change it showed, and reads nothing again", red with "expected 2 to be 1" before finding 1's fix                                                                                                                                                                                                                  | 0                                                                                                                                                                      | proved by execution |

### Known regressions, deferred

None.

### Rework briefs

None.

### Approach decisions, this round

- The switch's re-read (findings 1 to 3): one gate on the server-confirmed preferences. App publishes `confirmed` beside `saved` in the preferences context, set wherever its confirmed ref already is (the first read, a save's success, a reset); the summary keeps the cards' place on `saved` and starts a turn only once `confirmed` has the switch on after having it off, while `saved` still has it on. Mirrors the confirmed ref App already keeps for a failed save's revert. The residual case the brief names, a re-read already out when the creator turns the switch off and that read failing outright, is left as the summary's alert, as on any failed summary read.
