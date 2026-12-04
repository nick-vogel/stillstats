# Pre-PR review: stillstats#122 Custom layouts, the channel summary as cards the creator arranges

**Branch:** `stillstats-122-custom-layouts` vs `origin/main` (merge-base `a1484921`, "Merge pull request #140 from nick-vogel/stillstats-123-get-more-views-card")
**Reviewed at:** HEAD `a506d501` (stillstats#122 Return focus to Done or Save layout after a failed save) + 0 files with uncommitted changes, 0 untracked files. Whole branch: 94 files, +18024 / −1144 with the review docs.
**Delta under review:** since `ea036f24` (stillstats#122 pre-PR review 1 remediation closure table), the HEAD that `pre-pr-review-2.md` reviewed. The delta is the review-doc commit `b6f545e8` and the three close-out fixes: `eb7fc6f0` (the highlight line), `42e51ea5` (the saved column switches in a set with two or more optional columns, round 1 Needs Further Investigation G) and `a506d501` (focus after a failed save, round 2 Needs Further Investigation A). Code and tests: 5 files, +159 / −25 (`apps/web/src/video-list.ts`, `video-list.test.ts`, `EditLayoutBar.tsx`, `app.test.ts`, `packages/releases/highlights/layouts.md`).
**Reviewed against:** `pre-pr-review-2.md` (its findings 1 to 4, Needs Further Investigation A, Approach decisions); `pre-pr-review-1.md` Needs Further Investigation G; the epic stillstats#122 ("The list columns preference and the revenue sources preference still apply inside the set. Revenue still needs revenue consent."); the close-out decisions (Nick, 2026-12-03): the highlight line word for word, fix G as "the video list applies the saved column switches whenever the metric set holds two or more optional columns", focus back to the pressed button after a failed "Done" or "Save layout", no new copy, no OpenPanel change; the global rules in `~/.claude/rules/` and `.claude/rules/public-repository.md`. The repo has no `AGENTS.md` or `CLAUDE.md`.
**Date:** 2026-12-03
**Reviewer:** 1 code-review agent + a tautology-audit agent + verify pass

## What was verified and how

| Check                                                                                    | Method                                                                                                                                         | Result                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`                                                                              | integration worktree at `a506d501`, with this review's repro file in place                                                                     | pass (965 files)                                                                                                                                                                                                                                                                                                                                           |
| `pnpm typecheck`, `pnpm build`, `pnpm test`, the browser walk, both `check:private` runs | not re-run by this review: the 5-minute load was 32.19 on 14 cores when the review started                                                     | the close-out worker reported all green at `a506d501` (256 files, 6872 passed, 1 expected fail; browser walk; both private checks). Taken as reported, not re-verified                                                                                                                                                                                     |
| Delta tests at HEAD                                                                      | finder: `pnpm exec vitest run apps/web/src/video-list.test.ts`, and the 7 stillstats#122 tests in `app.test.ts`                                | 314 passed; 7 passed                                                                                                                                                                                                                                                                                                                                       |
| Tautology audit (Phase 4.5)                                                              | scratch worktree at `ea036f24`, HEAD's `app.test.ts` and `video-list.test.ts` copied in, each new or changed test run alone from the repo root | all 4 red on their intended assertion (`app.test.ts:7510`, `:8418`, `:9166`; `video-list.test.ts:2605`); none failed on import                                                                                                                                                                                                                             |
| Mutations                                                                                | scratch worktree at `a506d501`, one mutant at a time                                                                                           | M1 (no `pressed` on "Save layout") and M2 (none on "Done") each killed by their own test; M4 (no `if (saving) return`) killed by both; M5 (`>= 3`) killed by the `video-list.test.ts` test only; M6 (consent dropped) killed; M3 (`const lost = true`) **survives** every "Done", "Save layout", "focus", "edit mode" and "saved layouts" test (finding 2) |
| Default column switches in a set without engaged views                                   | finder: executed matrix over `listSwitchesOf`, `optionalColumnsOf`, `listColumnsShownOf` for every set, consent and saved state                | views and watch hours with switches never saved: no wide-screen metric column (finding 1)                                                                                                                                                                                                                                                                  |
| Finding 1 at the App seam                                                                | `repro/repro-list-columns-default.test.ts` copied into `apps/web/src/` of scratch worktrees                                                    | red at `a506d501` (wide headings `["Video", "Published"]`), green at `ea036f24`                                                                                                                                                                                                                                                                            |
| Finding 1's recommended fix                                                              | applied in a scratch worktree at `a506d501`                                                                                                    | repro green; `video-list.test.ts` 314 passed; `app.test.ts -t "column\|current layout\|Revenue only"` 78 passed; `components.test.ts` 166 passed; `apps/web` `tsc --noEmit` clean                                                                                                                                                                          |
| The highlight line                                                                       | diff against the approved text; `menuButtonText = 'Menu'` (`sidebar.ts:59`); the Layout item in `HeaderMenu.tsx`                               | word for word as approved, and true on a phone                                                                                                                                                                                                                                                                                                             |
| Focus when a focused button turns disabled in Chrome                                     | not run in a browser; happy-dom keeps focus on a disabled button, so the new tests move it to the body by hand                                 | Needs Further Investigation A                                                                                                                                                                                                                                                                                                                              |
| Node version                                                                             | every pnpm command                                                                                                                             | Node 26.3.0 against `>=24.22.1 <25`: engine warning only                                                                                                                                                                                                                                                                                                   |

**Overall:** The highlight line and the focus fix hold, and every new test goes red without its change. Fix G does not: in a set without engaged views it now applies the saved column switches, whose defaults are off for Views and Watch hours, so a creator who never touched them and whose layout has no Engaged views card sees the cards' metrics vanish from the list, down to no metric column at all on a channel without revenue consent. That one MEDIUM, a three-line fix with a preserved repro, should land before the PR opens.

## Approach decisions

- Carried from round 1: a screen's revenue text shows only when revenue is in the metric set (`metrics.has('revenue')`). `0d229c94`.
- Carried from round 1: `MetricCharts` decides its charts part and its numbers table part each on its own. `721000b6`.
- Carried from round 1: every edit-mode write takes the one in-flight lock `layoutSavingNow`; only an explicit "Done" awaits `preferences.save` under it, and a failed "Done" keeps edit mode and the draft. `a6f68f15`.
- Carried from round 2 (open, finding 1 there): what runs after "Done"'s `await` is bound to the edit session that pressed it; "Save as new layout" takes the lock as "Save layout" and "Done" do.
- Carried from round 2 (open, finding 2 there): on the detail screen the processed-data note shows whenever either part of `MetricCharts` shows.
- Close-out fix G (Nick, 2026-12-03), `42e51ea5`: the saved column switches apply, and are offered, when engaged views is in the set or the set holds two or more optional columns; Revenue counts only with revenue consent. A set with one optional column, as Revenue only, keeps it on with no switch.
- New, finding 1: in a set without engaged views where the switches apply, a column switch the creator never saved (`viewsColumn` or `watchTimeColumn` absent or null) shows on for an in-set column; a saved value wins. It keeps what such a creator saw before fix G (every in-set column on) and matches `revenueColumn`'s default on. A set with engaged views keeps `preferenceDefaults` (Views and Watch hours off), so Everything is unchanged.
- Close-out focus fix, `a506d501`: `EditLayoutBar` remembers the button pressed for a save and focuses it again when `saving` falls while focus sits on the body; a save that lands ends edit mode and unmounts the bar, so it takes no focus then.

## Confirmed Issues

### 1. A layout without the Engaged views card hides the list columns of its own metric cards by default, down to no metric column at all — MEDIUM

- **Location:** `apps/web/src/video-list.ts:831-836` (the branch of `listSwitchesOf` where the switches apply), reached through `switchesApplyIn` at `:806-808`; the defaults in `apps/web/src/preferences.ts:53-56` (`viewsColumn: false`, `watchTimeColumn: false`, `revenueColumn: true`)
- **Attribution:** introduced by the close-out fix `42e51ea5` ("Apply the saved column switches in a set with two or more optional columns"): `git log --oneline -S'switchesApplyIn' a1484921..HEAD` names only it, and at `ea036f24` the repro passes. Against `$BASE` `a1484921`: introduced by this branch (`listSwitchesOf` there takes no metric set; the set-aware rule arrived in `2a1ea6ec`, #125).
- **Real-world trigger:** a creator on Everything opens Layout, presses Edit layout, removes the Engaged views card and presses Done, never having touched the list's column switches. Everything holds the views, watch hours and revenue cards (`packages/api-types/src/layouts.ts:125-135`). On a channel without revenue consent the set holds two optional columns, both default off, and the list on a computer shows Video and Published with no number at all. With consent it shows Revenue alone, with Views and Watch hours hidden though their cards are on the summary. "Start blank" plus the Views and Watch hours cards gives the first case too. Before `42e51ea5` every in-set column showed. MEDIUM: a core screen loses its numbers in the default state; no number shown is wrong, so the display cap holds.

**Evidence**

```ts
function switchesApplyIn(revenueConsented: boolean, metrics: MetricSet): boolean {
  return metrics.has('engagedViews') || optionalColumnsInSet(revenueConsented, metrics).length >= 2
}
...
  const switches = listColumnsOf(saved, revenueConsented)
  return {
    views: switches.views && inSet('views'),
    watchTime: switches.watchTime && inSet('watchTime'),
    revenue: switches.revenue && inSet('revenue'),
  }
```
With engaged views in the set, the Engaged views column keeps a number on every row whatever the switches. Without it, nothing does, and `listColumnsOf` falls back to `preferenceDefaults`. A Views column with its switch off is `narrowOnly` (`video-list.ts:686`), hidden on a wide screen by `.video-list .video-list-narrow-only { display: none; }` (`app.css:1504`).

**Failure mode** — executed. `repro/repro-list-columns-default.test.ts` renders App with a layout of the views and watch hours cards and no saved switch, and reads the list's headings that are not narrow-only: `["Video", "Published"]` at `a506d501`, a Views or Watch hours heading at `ea036f24`. The finder's matrix over the helpers: views and watch hours (any consent) and views, watch hours and revenue without consent give no wide metric column; with consent, any set of two or more optional columns shows Revenue alone by default. Revenue only, a single-column set, and every set with engaged views are unchanged.

**Recommended fix**

```diff
--- a/apps/web/src/video-list.ts
+++ b/apps/web/src/video-list.ts
@@ listSwitchesOf
   const switches = listColumnsOf(saved, revenueConsented)
+  const unsavedOn = !metrics.has('engagedViews')
   return {
-    views: switches.views && inSet('views'),
-    watchTime: switches.watchTime && inSet('watchTime'),
+    views: (unsavedOn ? (saved.viewsColumn ?? true) : switches.views) && inSet('views'),
+    watchTime:
+      (unsavedOn ? (saved.watchTimeColumn ?? true) : switches.watchTime) && inSet('watchTime'),
     revenue: switches.revenue && inSet('revenue'),
   }
```
Then update the doc comments of `switchesApplyIn` (`:800-805`) and `listSwitchesOf` (`:810-817`) to state the rule: where the switches apply without engaged views, a switch never saved shows on for an in-set column. Drop "so the list never shows no metric at all" from `switchesApplyIn`'s comment, or narrow it to the one-column case it describes; a creator can still switch every column off by hand (Needs Further Investigation B).

Audit, line by line: the `revenue` line is unchanged (its default is already on, and `listColumnsOf` applies consent). With engaged views in the set, `unsavedOn` is false and both lines reduce to the current `switches.views && inSet('views')`, so Everything and every engaged-views set are byte-for-byte as now. Without engaged views and with a saved boolean, `saved.viewsColumn ?? true` is that boolean, equal to `switchOf`'s result, so saved switches are honoured as fix G intends. The only change is a never-saved Views or Watch hours switch in a no-engaged-views set with two or more optional columns, off to on. The one-column branch above (`:824-830`) is untouched. The checked state of each offered switch reads the same `switches` (`listReadOf`, `:941`), so the switch shows on, and the first press off writes `false` through `toggleColumn` (`VideoList.tsx:559-567`) with no dead state. The fix's own failure case: an API that returned an explicit `false` for a never-touched switch would bypass it; the database keeps such a column null ("A missing row or a null column means the default", `packages/database/src/preferences.ts:23`), and `?? true` also covers a null.

**Remediation brief**

- **Design intent:** the metric cards decide which numbers the app shows; the list columns preference still applies inside the set (epic stillstats#122). With engaged views in the set, its column is the list's lead and the switches follow `preferenceDefaults`. Without it, a set of one optional column shows that column with no switch, and a set of two or more offers the switches (fix G), where the creator's saved choice wins and an unsaved one shows the card's column.
- **Full surface:** `apps/web/src/video-list.ts:831-836` (the fix), `:800-805` and `:810-817` (the two doc comments); a new test in `apps/web/src/app.test.ts`, describe "the current layout" (beside the test at `:7490`), and one assertion set in `apps/web/src/video-list.test.ts` beside `:2601`. No other caller: `listSwitchesOf` is read only through `listReadOf` (`video-list.ts:941`), whose `switches` also drive the source columns, the sort reset and the currency note, which then follow on their own. `listColumnsOf` in `preferences.ts` stays as it is.
- **Must preserve:** `app.test.ts:7490` (saved switches honoured in a three-column set); `video-list.test.ts:2601` (two columns with consent apply the saved switches; Watch hours and Revenue without consent keep Watch hours on with no switch); the Revenue only tests at `video-list.test.ts:2311`, `:2402`, `:2454`, `:2516`; "with engaged views and revenue, the saved switches apply inside the set" at `video-list.test.ts:2592`; `apps/web/src/components.test.ts`; on Everything, Views and Watch hours stay off until switched on.
- **Do not touch:** the threshold and the consent rule in `switchesApplyIn` and `optionalColumnsInSet` (Nick's fix G decision and its recorded consent assumption); `preferenceDefaults`; no disabled or "last switch" guard in `VideoList.tsx` (Needs Further Investigation B is Nick's decision).
- **Proof:** `cp docs/reviews/stillstats-122/repro/repro-list-columns-default.test.ts apps/web/src/ && pnpm exec vitest run apps/web/src/repro-list-columns-default.test.ts; rm apps/web/src/repro-list-columns-default.test.ts` from the repo root: red at `a506d501`, green after the fix. The permanent test at the App seam: "a layout of the views and watch hours cards, with no engaged views and the column switches never saved, shows both columns and offers both switches on", `installFakeApi({ layout })` with no column preference, asserting the wide `thead th` (not `.video-list-narrow-only`) hold Views and Watch hours and both switches are checked; red at `a506d501`, green after. Run `pnpm exec vitest run apps/web/src/app.test.ts -t "column switches never saved"` from the repo root, never from `apps/web`.

### 2. The focus fix's "unless the creator moved it meanwhile" has no test — LOW

- **Location:** `apps/web/src/EditLayoutBar.tsx:68-69`
- **Attribution:** introduced by `a506d501` (`git log -S'const lost = document.activeElement' a1484921..HEAD` names only it).
- **Real-world trigger:** none for users; a claim of coverage the suite does not hold. With `const lost = true` (mutant M3) every test that names "Done", "Save layout", "focus", "edit mode" or "saved layouts" stays green, so a change that steals focus back from a control the creator moved to during the wait would ship unseen (`tests-can-go-red`, `test-every-fallback-path`).

**Evidence**

```tsx
    const lost = document.activeElement === null || document.activeElement === document.body
    if (button?.isConnected && lost) button.focus()
```

**Recommended fix** — one test in `app.test.ts`, describe "edit mode with the keyboard (stillstats#129)", beside `:8398`: hold `savePreferences`, focus "Done" and click it, then focus the "Add card" trigger (the bar's first button, live during the wait), fail the save, and expect `document.activeElement` to be that trigger.

**Remediation brief**

- **Design intent:** focus goes back to the pressed button only when the failed save left it on the body; a control the creator chose meanwhile keeps it.
- **Full surface:** `apps/web/src/app.test.ts` only.
- **Must preserve:** `app.test.ts:8398` and `:9145`.
- **Proof:** the new test goes red with `const lost = true` at `EditLayoutBar.tsx:68` in a scratch copy, green as the code stands. `pnpm exec vitest run apps/web/src/app.test.ts -t "Done"` from the repo root.

### 3. Comment hygiene — LOW (aggregated)

- `apps/web/src/EditLayoutBar.tsx:60-62` — `focus goes back to that button once it is enabled again, unless the creator moved it meanwhile.` → `focus goes back to that button once it is enabled again, unless the creator moved it to another control meanwhile.`
- Carried open from round 2 finding 4: `apps/web/src/App.tsx:565-567` — `Whether a "Save layout" PUT is on its way: ... the state to disable the button.` → `Whether an edit-mode write ("Save layout"'s PUT or "Done"'s preferences save) is on its way: ... the state to disable the bar's write buttons.`
- Carried open from round 2 finding 4: `apps/web/src/MetricCharts.tsx:301-302`, `:287`; `apps/web/src/App.tsx:1072` and `:1095`; `apps/web/src/channel-summary.ts:95`, `:98-100`, each with the corrected text `pre-pr-review-2.md` finding 4 gives (those files are untouched since, so the lines hold).

## Needs Further Investigation

### A. A focused button that turns disabled in Chrome — check in Chrome: Tab to "Done" after a change, hold `PUT /api/me/preferences`, press Enter, read `document.activeElement`, then fail the PUT and read it again

Carried from round 2. `a506d501` now acts on it, but both its tests (`app.test.ts:8398`, `:9145`) call `document.body.focus()` by hand to imitate Chrome's focus fixup; without those lines they pass at `ea036f24`, since happy-dom keeps focus on a disabled button. If Chrome leaves focus on the disabled button instead, the fix is harmless (the effect does nothing) and the original concern was unfounded. If Chrome moves focus to the body, the fix works as the tests model it. Either way no defect is shown; the check settles whether the tests model the browser.

### B. A creator can switch every list column off in a set without engaged views — a decision for Nick

With two or more optional columns offered and no engaged views, switching each one off leaves the list with Video and Published only. It is the creator's own choice with the switches in view, and the list already handles a set with no metric column (Revenue only without consent, `video-list.ts:1307`), but the close-out's recorded intent for fix G was that a set must not offer a switch that could leave the list with no metric column. Keep it (finding 1's fix makes it reachable only by hand), or give such a set a lead column with no switch, which overturns fix G's "applies the saved column switches" for that one column.

## Reviewed and Dismissed

- A successful save stealing focus — `setLayoutSaving(false)` and `setEditDraft(null)` run in one continuation and commit together; the bar unmounts and its effect never runs.
- React StrictMode's second effect run — `pressed` is null then, so nothing is focused.
- A stale `pressed` from a press that never set `saving` — "Done" with no change ends edit mode at once (unmount); a second press while the lock holds hits a disabled button.
- "Save layout" gone when the effect runs — `button?.isConnected` covers `onSaveLayout` turning null.
- The "Save as new layout" dialog open during the wait — focus is inside the dialog, not on the body, so it is left alone.
- The source columns, the sort reset and the currency note under the new switch rule — all read the one `switches` from `listReadOf` (`video-list.ts:941`), so they follow it; `routeAfterLostSwitches` is unaffected.
- Revenue only and every single-column set — unchanged; mutant `>= 1` turns the four Revenue only tests red (`video-list.test.ts:2311`, `:2402`, `:2454`, `:2516`).
- The highlight line — word for word as approved; the header button reads "Menu" (`sidebar.ts:59`) and its panel always holds Layout (`HeaderMenu.tsx`).
- The rewritten `saving` prop comment (`EditLayoutBar.tsx:45-48`) — now true: both `saveLayout` and `finishEditing` set `layoutSaving`, and both buttons take `disabled={saving}`. It closes that entry of round 2 finding 4.

## Minor / nits

- The highlight says Menu is where Layout sits "on a phone"; Menu also replaces the sidebar on any window under 44rem tall (`sidebarColumnQuery`, `sidebar-column.ts:19`), such as a laptop browser about 650 pixels high. The line is approved word for word, so this is for Nick only.
- The focus effect reads a click on blank page space during the wait as lost focus and returns focus to the button after a failed save. Harmless, arguably helpful.
- The test at `app.test.ts:7490` uses a three-column set, so it does not pin the threshold of two (mutant `>= 3` leaves it green); `video-list.test.ts:2601` does.

## Test quality

Tests added or changed in the delta: 3 in `app.test.ts` (`:7490`, `:8398`, `:9145`) and 1 changed in `video-list.test.ts` (`:2601`) · red at `ea036f24`: 4 of 4, each on its intended assertion · green at `ea036f24`: 0 · tautology shapes: 0 (no mocked unit, no computed expectation, no snapshot, no call-shaped or prose assertion) · surviving mutant: M3, the "moved it meanwhile" branch (finding 2). The new tests all save every column switch explicitly, which is why none could see finding 1's default path. `app.test.ts:8398` and `:9145` stand on a hand-made focus move to the body (Needs Further Investigation A).

## Prior-review closure

Round 2's findings: 4, all LOW. Fully fixed: 0. Partly fixed: 2. Untouched: 2. None was "resolved" by a comment edit alone, except the one comment-hygiene entry that was itself a comment.

| Prior finding                                                                                    | Round 2                    | This review                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------ | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (LOW) a waiting "Done" acts on a later edit session; "Save as new layout" live during the lock | open, no remediation round | untouched                                                                                                                                                                          |
| 2 (LOW) detail screen drops the processed-data note for a table-only set                         | open                       | untouched (`MetricCharts.tsx` not in the delta)                                                                                                                                    |
| 3 (LOW) the "Done" lock has no test                                                              | open                       | partly fixed: `app.test.ts:8398` asserts "Done" is disabled during its save; the `layoutSavingNow` ref guard against a double press and an edit during the wait are still untested |
| 4 (LOW) comment hygiene                                                                          | open                       | partly fixed: the `EditLayoutBar.tsx:45` entry is closed by `a506d501`; the rest carry into finding 3 here                                                                         |
| Needs Further Investigation A (focus after "Done" turns disabled)                                | open                       | acted on by `a506d501` for "Done" and "Save layout"; the Chrome check is still open (A here)                                                                                       |
| Round 1 Needs Further Investigation G (list switches without engaged views)                      | decided by Nick            | changed by `42e51ea5` as decided; its default path is finding 1 here                                                                                                               |
| stillstats#132 F1.5 (the highlight on a phone)                                                   | close-out                  | fixed word for word by `eb7fc6f0`                                                                                                                                                  |

Round 2 had no MEDIUM-or-higher finding, so nothing of that weight is left unclosed. The edit-mode save flow in `App.tsx` was not changed by this delta (`a506d501` adds focus handling in the bar only), so round 2's split-ticket tripwire was not reached. Finding 1 is the fix-begets-finding pattern on its first turn: the list's switch rule changed once in response to review and the change brought one defect, so an in-place fix is still right.

## Before opening the PR

- **CI readiness:** lint green at `a506d501` with this review's files; the rest green at `a506d501` as the close-out worker reported. Re-run the full checks after finding 1's fix.
- **Commit hygiene:** commit this doc and `repro/repro-list-columns-default.test.ts`; nothing else is outstanding in the tree.
- **Likely reviewer asks:** as rounds 1 and 2: the reworded #133 AC 3 in the PR body, the approved screen text, the expand release note for 0051 and 0052; and now how a set without engaged views treats the list's column switches (finding 1 and Needs Further Investigation B).

## Verdict

Not ready to open as-is; one gate. Finding 1 (MEDIUM, introduced by the close-out fix `42e51ea5`) must be fixed before the PR opens: a three-line change in `listSwitchesOf` with a preserved repro and one App-seam test. Finding 2 (an untested branch of the focus fix) and finding 3 (comment hygiene) can ship as follow-ups. The close-out's other two fixes hold: the highlight line is the approved text, and the focus fix behaves as designed in every path traced, pending the Chrome check. The confirmed list is 3, down from 4, and its one behaviour defect came from this delta, not from the earlier rounds.
