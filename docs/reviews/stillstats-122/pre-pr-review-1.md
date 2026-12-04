# Pre-PR review: stillstats#122 Custom layouts, the channel summary as cards the creator arranges

**Branch:** `stillstats-122-custom-layouts` vs `origin/main` (merge-base `a1484921`, "Merge pull request #140 from nick-vogel/stillstats-123-get-more-views-card")
**Reviewed at:** HEAD `196f0143` (stillstats#133 The rest of the metric cards) + 0 files with uncommitted changes, 0 untracked files, 91 files total, +16839 / −1157 (7741 of the added lines are the generated `packages/database/drizzle/meta/0051_snapshot.json` and `0052_snapshot.json`)
**Reviewed against:** the epic stillstats#122 and its children #124 to #133 (all read with `gh`); `.claude/rules/` (public-repository, row-level-security-tests, youtube-test-limits) and the global rules in `~/.claude/rules/`; `CONTEXT.md`; ADR 0002, 0014, 0018, 0024 as the epic cites them; the run's recorded decisions for #133 (Nick chose option (a) on 2026-12-03, AC 3 reworded, see Reviewed and Dismissed). The repo has no `AGENTS.md` or `CLAUDE.md`. This is the folder's first review, run with `--fresh`.
**Date:** 2026-12-03
**Reviewer:** 3 code-review agents + a tautology-audit agent + a full-checks agent + verify pass

## What was verified and how

| Check                                                                                   | Method                                                                                                                                                          | Result                                                                                                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`                                                        | integration worktree                                                                                                                                            | ok, lockfile up to date                                                                                                                                                                                                                                                                             |
| fonts                                                                                   | `test -f packages/visual-system/fonts/Switzer-Variable.woff2 \|\| pnpm fonts`                                                                                   | font present                                                                                                                                                                                                                                                                                        |
| `pnpm lint`                                                                             | integration worktree, HEAD `196f0143`                                                                                                                           | pass (963 files)                                                                                                                                                                                                                                                                                    |
| `pnpm typecheck`                                                                        | same                                                                                                                                                            | pass                                                                                                                                                                                                                                                                                                |
| `pnpm build`                                                                            | same                                                                                                                                                            | pass (Vite chunk-size warning only)                                                                                                                                                                                                                                                                 |
| `pnpm test`                                                                             | same, Testcontainers Postgres, `TEST_DATABASE_ADMIN_URL` unset                                                                                                  | pass on the second run: 256 files, 6861 passed, 1 expected fail. The first run timed out 3 tests in `apps/worker/test/retention-curves.test.ts` (:208, :318, :382, 5000ms each) under load; the branch touches no worker code                                                                       |
| `pnpm run --if-present test:browser`                                                    | same, system Chrome                                                                                                                                             | pass: 165 steps, no CSP violation                                                                                                                                                                                                                                                                   |
| `pnpm check:private` and `--range origin/main..HEAD`                                    | same, private list present                                                                                                                                      | pass, no hits                                                                                                                                                                                                                                                                                       |
| Node version                                                                            | every pnpm command                                                                                                                                              | Node 26.3.0 against the repo's `>=24.22.1 <25`: engine warning only                                                                                                                                                                                                                                 |
| Tautology audit (Phase 4.5)                                                             | scratch worktree at `a1484921`, the 22 new or modified test files and the test-only helpers `layout-seeds.ts` and `fake-api.ts` copied in, vitest JSON reporter | 252 new or modified declarations: 9 red at base, 6 green at base (renamed rows of `web.test.ts:421`, guards), 243 did not import at base (`appliedCopyOf`, `layout-dialog.ts`, `api-types/src/layouts.ts` absent); 11 sampled App-seam tests judged red against a stub; shape findings in finding 6 |
| Findings 1 to 5 repro                                                                   | `repro/repro-layouts.test.ts`, run in a scratch worktree at HEAD from `apps/web/src/`                                                                           | all 6 tests red at HEAD, each on its intended assertion                                                                                                                                                                                                                                             |
| Row-level security of `saved_layouts`                                                   | read 0052's policy and snapshot beside `preferences_web`; API seam tests `saved-layouts.test.ts:339`, `:359`                                                    | policy matches `preferences_web`; no database-harness test (finding 8)                                                                                                                                                                                                                              |
| Migration 0051                                                                          | read the SQL, the journal, and `layout-migration.test.ts`                                                                                                       | every user reached through `users LEFT JOIN preferences`, Revenue only only for `view = 'revenue'`; JSON equals `builtInLayouts`                                                                                                                                                                    |
| Mixed metric sets on every screen                                                       | finder C read every screen's gate; executed a probe of `summaryViewOf` and `viewsTableOf`                                                                       | findings 1 and 2; the rest in Needs Further Investigation                                                                                                                                                                                                                                           |
| Edit mode between 48rem and the grid's 40rem container                                  | not run in a browser                                                                                                                                            | Needs Further Investigation A                                                                                                                                                                                                                                                                       |
| Real Google answering `subscribersGained` and `averageViewDuration` in the totals query | not run here                                                                                                                                                    | the #133 plan records a live check on 2026-12-03, and `channel-totals.ts` names it                                                                                                                                                                                                                  |

**Overall:** The full checks are green, the API, the migration, the row-level security policy and the event shapes hold, and Everything and Revenue only draw as the built-in layouts define them. What does not hold shows up only in layouts the built-ins never make: a layout without the revenue card still shows revenue notes, and a numbers table card draws nothing without engaged views or watch hours. In edit mode, a failed "Done" throws every edit away. Fix 1 to 3 before the PR opens; 4 to 10 are LOW.

## Approach decisions

- A screen's revenue text shows only when revenue is in the metric set, beside the existing consent and "revenue reported" checks: the gate is `metrics.has('revenue')`, as the revenue card, the revenue chart and the revenue columns already use (`channel-summary.ts:204`, `numbers-table.ts` `columnShownIn`). Finding 1.
- `MetricCharts` decides each of its two parts on its own: the charts when one is drawn or the set holds a charted metric, the numbers table when `viewsTableOf` gives it a value column. A part with nothing to show draws nothing; the component returns null only when neither part shows. Finding 2.
- Every write edit mode starts ("Save layout", "Save as new layout", "Done") takes the one in-flight lock `layoutSavingNow` that `saveLayout` already holds (`15f81883`, stillstats#131 review pass 1 finding 1), the bar disables all three buttons while it holds, and a failed write keeps edit mode and the draft, as a failed "Save layout" does today (`app.test.ts:8945`). Findings 3 and 4.
- Remediation 1: `finishEditing` tells an explicit "Done" from every other end by `returnFocus && !finished`. Only that path awaits `preferences.save` (now `Promise<boolean>`) under the lock; "Save layout" passes the draft it saved as `finished`, so it ends edit mode at once while it still holds the lock, as "Save as new layout" already did. Finding 3, `a6f68f15`.
- Remediation 1: the numbers table part of `MetricCharts` shows when `viewsTableOf(days, total, defaultViewsSort, undefined, { metrics }).columns.length > 1`, the same call `NumbersTable` makes, so the card and the table it draws cannot disagree. Finding 2, `721000b6`.

## Confirmed Issues

### 1. A layout without the revenue card still shows revenue notes, one of them a revenue amount — MEDIUM

- **Location:** `apps/web/src/channel-summary.ts:244-247`; `apps/web/src/MetricCharts.tsx:425`; `apps/web/src/video-detail.ts:213` with `apps/web/src/VideoDetail.tsx:244`
- **Attribution:** pre-existing, exposed. The gates are on the base: `git show a1484921:apps/web/src/channel-summary.ts | grep -n "noFormatNote: \|currencyNote: "` prints lines 192 and 195, `revenueShown ? ...`. At the base every view showed the revenue card whenever revenue showed, so the notes always sat beside it. This branch makes a metric set without revenue reachable (`0a704bac` stillstats#124, then any layout from #129 on), which is what exposes it.
- **Real-world trigger:** a creator who gave revenue consent builds or edits a layout without the revenue card (for example to share their screen without money on it), on a channel where YouTube ties some revenue to no video, which is common. The summary then shows "YouTube ties $0.50 of this channel's revenue to no video or format." and the currency note under the cards. The numbers table card shows "Other sources include channel memberships and Supers." and a video's detail shows the currency note. MEDIUM: a number the creator removed from every screen is still shown.

**Evidence**

```ts
    noFormatNote: revenueShown
      ? noFormatNoteOf(revenue.noFormatRevenue, revenue.currency, locale)
      : null,
    currencyNote: revenueShown ? revenueText.currencyNote : null,
```
`revenueShown` depends on the answer alone (consent and reported revenue), never on the set.

**Failure mode** — consented channel, `noFormatRevenue: 0.5`, layout `[engagedViews 4, watchTime 4]`: the summary grid's text contains `revenueText.currencyNote` and "$0.50". Layout `[engagedViews 4, numbersTable 12]` with days that carry revenue: the table card contains `revenueText.otherSourcesNote`. Both repro tests are red at HEAD.

**Recommended fix**

```diff
--- a/apps/web/src/channel-summary.ts
+++ b/apps/web/src/channel-summary.ts
@@ summaryViewOf return
-    noFormatNote: revenueShown
+    noFormatNote: revenueShown && metrics.has('revenue')
       ? noFormatNoteOf(revenue.noFormatRevenue, revenue.currency, locale)
       : null,
-    currencyNote: revenueShown ? revenueText.currencyNote : null,
+    currencyNote: revenueShown && metrics.has('revenue') ? revenueText.currencyNote : null,
--- a/apps/web/src/MetricCharts.tsx
+++ b/apps/web/src/MetricCharts.tsx
-      {daysCarryRevenue(days) && <p className="note">{revenueText.otherSourcesNote}</p>}
+      {metrics.has('revenue') && daysCarryRevenue(days) && (
+        <p className="note">{revenueText.otherSourcesNote}</p>
+      )}
--- a/apps/web/src/video-detail.ts
+++ b/apps/web/src/video-detail.ts
-export function detailCurrencyNoteOf(answer: VideoDetailAnswer): string | null {
-  return revenueShownOf(answer) ? revenueText.currencyNote : null
+export function detailCurrencyNoteOf(answer: VideoDetailAnswer, metrics: MetricSet): string | null {
+  return metrics.has('revenue') && revenueShownOf(answer) ? revenueText.currencyNote : null
 }
--- a/apps/web/src/VideoDetail.tsx
+++ b/apps/web/src/VideoDetail.tsx
-  const currencyNote = detailCurrencyNoteOf(answer)
+  const currencyNote = detailCurrencyNoteOf(answer, metrics)
```
**Remediation brief**

- **Design intent:** the metric set, read from the layout's metric cards, decides every number a screen shows; a screen asks `metrics.has(metric)`. Revenue additionally needs consent and reported revenue (`revenueShown`), which stays. The notes explain revenue, so they follow the revenue card's own gate.
- **Full surface:** `apps/web/src/channel-summary.ts:244-247` (both notes); `apps/web/src/MetricCharts.tsx:425` (other sources note; `metrics` is in scope at :336); `apps/web/src/video-detail.ts:213` and its one caller `apps/web/src/VideoDetail.tsx:244` (`metrics` is a prop there, :238); `grep -rn "detailCurrencyNoteOf" apps/web/src` finds any test caller to update with `everyMetric`.
- **Must preserve:** `daily` and `total` in `summaryViewOf` keep their revenue whenever `revenueShown` (the RPM and revenue columns read them under their own gates); the notes' order in the grid (`summary-grid.ts:95-97`, the notes item placed before the charts) and the Revenue only tests in `apps/web/src/app.test.ts` "the channel summary and its charts in Revenue only (stillstats#102)" (currency note after the revenue card, :3228-3237); `channel-summary.test.ts:283` (the no-format note in Everything).
- **Do not touch:** the RPM gates (`rpmShownIn`), dismissed as correct; the revenue card's no-consent card.
- **Proof:** `cp docs/reviews/stillstats-122/repro/repro-layouts.test.ts apps/web/src/ && pnpm exec vitest run apps/web/src/repro-layouts.test.ts -t "finding 1"; rm apps/web/src/repro-layouts.test.ts` is red now and must pass after. Add the two tests to `apps/web/src/app.test.ts` beside the Revenue only summary tests, and a detail-screen case (a layout without the revenue card on a consented video: no currency note).

### 2. A numbers table card draws nothing when the layout holds neither engaged views nor watch hours — MEDIUM

- **Location:** `apps/web/src/MetricCharts.tsx:354`
- **Attribution:** introduced. The base returned early only in Revenue only (`if (viewPreference === 'revenue' && drawn.length === 0) return null`, base `MetricCharts.tsx:351`); `0a704bac` (stillstats#124) rewrote it to the metric set, and `928eac72` (stillstats#127) split the component into the summary's two cards behind the same early return.
- **Real-world trigger:** a creator builds a layout of the views card (or subscribers gained, average view duration, or impressions and CTR on a Free channel) and the numbers table. `viewsTableOf` gives the table a views column, but the early return stops the table part, so the card stays blank. The same return blanks the numbers table on a video's detail screen for those sets. MEDIUM: a card the creator added shows nothing, with no wrong number.

**Evidence**

```ts
  if (drawn.length === 0 && !metrics.has('engagedViews') && !metrics.has('watchTime')) return null
```
**Failure mode** — layout `[views 4, numbersTable 12]`: the `numbersTable` grid item renders, with no `table` in it (repro red at HEAD).

**Recommended fix**

```diff
--- a/apps/web/src/MetricCharts.tsx
+++ b/apps/web/src/MetricCharts.tsx
-  if (drawn.length === 0 && !metrics.has('engagedViews') && !metrics.has('watchTime')) return null
+  const chartsShown = drawn.length > 0 || metrics.has('engagedViews') || metrics.has('watchTime')
+  const tableShown =
+    viewsTableOf(days, total, defaultViewsSort, undefined, { metrics }).columns.length > 1
+  if (!(part !== 'table' && chartsShown) && !(part !== 'charts' && tableShown)) return null
@@
-      {part !== 'table' && chartsPart}
-      {part !== 'charts' && tablePart}
+      {part !== 'table' && chartsShown && chartsPart}
+      {part !== 'charts' && tableShown && tablePart}
```
(`viewsTableOf` and `defaultViewsSort` are exported from `numbers-table.ts`.)
**Remediation brief**

- **Design intent:** `MetricCharts` draws the charts and the numbers table, together on the detail screen and as two grid cards on the summary (`part`). Each part shows when it has something to show in the metric set; the component is null only when neither does, which keeps Revenue only without consent drawing nothing.
- **Full surface:** `apps/web/src/MetricCharts.tsx:354` and `:431-432`; the summary's `charts` and `numbersTable` grid items and the detail screen both render this component, so no other call site changes.
- **Must preserve:** Revenue only without consent draws no charts and no table (app.test.ts "the channel summary and its charts in Revenue only (stillstats#102)", and the Revenue only detail tests in `apps/web/src/video-detail.test.ts`); `if (!charts || !first || !last) return part === 'table' ? null : noteLine || null` at :356 stays as it is; Everything's charts and table unchanged (`apps/web/src/metric-charts.test.ts`, `apps/web/src/numbers-table.test.ts`).
- **Do not touch:** `MetricChartsPlaceholder` (`Placeholder.tsx:133`): it cannot know before the answer whether the days carry revenue, so its places for a sparse set are the accepted cost #127 recorded for the history cards; out of scope here.
- **Proof:** `cp docs/reviews/stillstats-122/repro/repro-layouts.test.ts apps/web/src/ && pnpm exec vitest run apps/web/src/repro-layouts.test.ts -t "finding 2"; rm apps/web/src/repro-layouts.test.ts` red now, green after. Make it permanent in `apps/web/src/app.test.ts` "the current layout" describe, plus a detail-screen case for the same set.

### 3. A failed "Done" save throws away every edit made in edit mode — MEDIUM

- **Location:** `apps/web/src/App.tsx:1238-1249` (`finishEditing`), with the revert in `preferences.save`'s failure handler (`App.tsx:733-751`)
- **Attribution:** introduced, `a2830860` (stillstats#129 Edit mode with the keyboard).
- **Real-world trigger:** the creator spends a while adding, removing, moving and resizing cards, then presses "Done" while the network drops or the API restarts on a deploy. The toast says "Your change did not save. Try again.", but edit mode has already ended and the revert puts the stored layout back, so there is nothing to try again with. MEDIUM: destroyed user work, attainable only through a failed request. A failed "Save layout" or "Save as new layout" keeps edit mode and the draft (`App.tsx:1080`, `:1104`), so the two paths disagree.

**Evidence**

```ts
    const layout = finished ?? draft.layout
    setEditDraft(null)
    setEditAnnouncement('')
    setSavingAsNew(false)
    if (!sameLayout(layout, layoutOf(saved ?? {}))) {
      preferences.save({ layout, view: viewPreferenceOf({ layout }) })
    }
```
**Failure mode** — Everything, edit mode, remove the charts card, the next `PUT /api/me/preferences` fails, press "Done": the toast shows the failed notice and the charts card is back (repro red at HEAD).

**Recommended fix** — make `preferences.save` answer whether it saved, and let an explicit "Done" wait for it under the edit-mode lock:

```diff
--- a/apps/web/src/App.tsx
+++ b/apps/web/src/App.tsx
@@ preferences.save
-      save(change: Preferences) {
+      save(change: Preferences): Promise<boolean> {
         setSaved((current) => ({ ...current, ...change }))
         const id = saves.started(change)
-        writePreferences(() => savePreferences(change)).then(
+        return writePreferences(() => savePreferences(change)).then(
           () => {
             confirmed.current = { ...confirmed.current, ...change }
             setFailedSave((failed) => failedSaveAfterSuccessOf(failed, change))
             if (change.currency !== undefined) showSuccess(currencySavedNotice)
+            return true
           },
           () => {
             const lost = saves.lostOf(id, change)
-            if (Object.keys(lost).length === 0) return
+            if (Object.keys(lost).length === 0) return false
             ...
             setFailedSave((failed) =>
               failedSaveAfterFailureOf(failed, { id, address: shownOn, lost }),
             )
+            return false
           },
         )
@@ finishEditing
-  function finishEditing(returnFocus: boolean, finished?: Layout) {
+  async function finishEditing(returnFocus: boolean, finished?: Layout) {
     const draft = editDraft
     if (!draft) return
     const layout = finished ?? draft.layout
+    const changed = !sameLayout(layout, layoutOf(saved ?? {}))
+    if (returnFocus && !finished && changed) {
+      if (layoutSavingNow.current) return
+      layoutSavingNow.current = true
+      setLayoutSaving(true)
+      try {
+        if (!(await preferences.save({ layout, view: viewPreferenceOf({ layout }) }))) return
+      } finally {
+        layoutSavingNow.current = false
+        setLayoutSaving(false)
+      }
+    }
     setEditDraft(null)
     setEditAnnouncement('')
     setSavingAsNew(false)
-    if (!sameLayout(layout, layoutOf(saved ?? {}))) {
+    if (changed && !(returnFocus && !finished)) {
       preferences.save({ layout, view: viewPreferenceOf({ layout }) })
     }
     if (returnFocus) layoutReturnFocus.current?.focus()
   }
```
The `finishEditingNow.current(true)` call inside `saveLayout` (`App.tsx:1110`) runs while `layoutSavingNow` is still held and passes no `finished`; it must keep ending edit mode at once, so the remediator either passes the saved layout as `finished` there or calls `finishEditing` after the `finally` releases the lock. Check that path against "a double click on "Save layout" sends one PUT" (`app.test.ts:8963`).
**Remediation brief**

- **Design intent:** edit mode holds a draft the whole app shows; "Done" is the one commit point. A failed save shows the shared failed-save toast (spec story 64) and must leave the creator able to try again. The implicit ends (leaving the summary, narrowing below 48rem, `editEnds` effect at `App.tsx:1268-1271`) cannot keep edit mode on a screen without the summary; they keep today's fire-and-forget save and revert, a limit the brief declares and does not fix.
- **Full surface:** `App.tsx:721-753` (`preferences.save` returns its promise; the other callers ignore the value, so none changes); `App.tsx:1238-1249` (`finishEditing`); `App.tsx:1087` and `:1110` (the two `finishEditingNow.current` calls from "Save as new" and "Save layout"); `App.tsx:1587` (`onDone`); `EditLayoutBar.tsx:81-83` ("Done" takes `disabled={saving}`, shared with finding 4).
- **Must preserve:** "Done" with no change saves nothing and ends edit mode (`app.test.ts:7751`); "Done" saves `view` beside the layout (`app.test.ts:7803` and the other "Done saves" tests); focus returns to the layout opener after "Done"; leaving the summary or narrowing ends edit mode and saves (`app.test.ts` "below 48rem, where edit mode is not offered", :9431); the failed-save revert for every other preference (`app.test.ts` "a failed save's revert", :2041).
- **Do not touch:** the revert itself in `preferences.save`'s failure handler; it is the shared precedent for every preference.
- **Proof:** `cp docs/reviews/stillstats-122/repro/repro-layouts.test.ts apps/web/src/ && pnpm exec vitest run apps/web/src/repro-layouts.test.ts -t "finding 3"; rm apps/web/src/repro-layouts.test.ts` red now, green after; add it to `app.test.ts` "edit mode with the keyboard (stillstats#129)", also asserting edit mode is still on and a second "Done" saves. Per `test-every-fallback-path`, the test makes the save fail and asserts the toast still shows (the original failure surfaces).

### 4. "Done" and "Save as new layout" stay live while "Save layout" waits for the API — LOW

- **Location:** `apps/web/src/EditLayoutBar.tsx:75-84`, `apps/web/src/App.tsx:1583-1587`
- **Attribution:** introduced. `c35b4284` (stillstats#131 Saved layouts) added the bar's save buttons; `15f81883` (stillstats#131 review pass 1 finding 1) locked "Save layout" and the edits, not the other two buttons.
- **Real-world trigger:** on a slow connection the creator presses "Save layout" and then "Done". "Done" sends the preferences save with `from: { saved: id }` before the saved layout answers; if that PUT then fails, the toast shows after edit mode has ended, and the current layout holds edits the saved layout does not. "Save as new layout" pressed in the gap opens its name dialog, which the landing "Save layout" closes. LOW: the current layout keeps the edits and the toast still shows.

**Evidence**

```tsx
      {onSaveLayout && (
        <button type="button" className="button" disabled={saving} onClick={onSaveLayout}>
          {saveLayoutText}
        </button>
      )}
      <button type="button" className="button" onClick={(event) => onSaveAsNew(event.currentTarget)}>
      ...
      <button type="button" className="button" onClick={onDone}>
```
**Failure mode** — saved layout current, remove a card, hold `PUT /api/me/layouts/<id>`, press "Save layout" then "Done": one `PUT /api/me/preferences` is sent while the saved layout's PUT is still held (repro red at HEAD).

**Recommended fix**

```diff
--- a/apps/web/src/EditLayoutBar.tsx
+++ b/apps/web/src/EditLayoutBar.tsx
       <button
         type="button"
         className="button"
+        disabled={saving}
         onClick={(event) => onSaveAsNew(event.currentTarget)}
       >
         {saveAsNewLayoutText}
       </button>
-      <button type="button" className="button" onClick={onDone}>
+      <button type="button" className="button" disabled={saving} onClick={onDone}>
--- a/apps/web/src/App.tsx
+++ b/apps/web/src/App.tsx
                             onSaveAsNew={(button) => {
+                              if (layoutSavingNow.current) return
                               saveAsNewButton.current = button
                               setSavingAsNew(true)
                             }}
-                            onDone={() => finishEditing(true)}
+                            onDone={() => {
+                              if (!layoutSavingNow.current) void finishEditing(true)
+                            }}
```
**Remediation brief**

- **Design intent:** one in-flight lock for every edit-mode write (Approach decisions). The disabled state shows it; the ref guard covers two presses in one frame, as `saveLayout` does.
- **Full surface:** `EditLayoutBar.tsx:75-84`; `App.tsx:1583-1587`. Land after finding 3, which makes "Done" itself take the lock.
- **Must preserve:** "a double click on "Save layout" sends one PUT and layout_saved once" (`app.test.ts:8963`); "an edit while "Save layout" waits for the API changes nothing" (`app.test.ts:8992`); `saveLayout`'s own `finishEditingNow.current(true)` must still end edit mode (see finding 3's note).
- **Do not touch:** the name dialog's own `busy` guard (`LayoutNameDialog.tsx:28-35`).
- **Proof:** `cp docs/reviews/stillstats-122/repro/repro-layouts.test.ts apps/web/src/ && pnpm exec vitest run apps/web/src/repro-layouts.test.ts -t "finding 4"; rm apps/web/src/repro-layouts.test.ts` red now, green after; make it permanent in `app.test.ts` "saved layouts (stillstats#131)" with a check that "Done" and "Save as new layout" are disabled while the PUT is held.

### 5. A key press at either end of edit mode is not announced again, and the test that says it is cannot go red — LOW

- **Location:** `apps/web/src/layout-edit.ts:121-128` and `:136-155`; `apps/web/src/App.tsx:1194-1198`; `apps/web/src/EditLayoutBar.tsx:88-90`; the test at `apps/web/src/app.test.ts:7828-7831`
- **Attribution:** introduced, `a2830860` (stillstats#129), and the resize half `e6a6a9bd` (stillstats#130).
- **Real-world trigger:** a screen reader user moves the first card left, or resizes a card already at its minimum. The module says "the live region says its place again", but the text set is the same string already in the region, React leaves the text node alone, and a polite live region announces nothing, so the press is silent. LOW: an accessibility gap at the boundary only.

**Evidence**

```ts
  if (index < 0 || index >= count || to < 0 || to >= count || to === index) {
    return { draft, announcement: placeSentenceOf(draft, index), focus: key }
  }
```
and the test:

```ts
    // The first card does not move earlier, and says its place again.
    await press('ArrowLeft')
    expect(order()[0]).toBe('engagedViews')
    expect(editAnnouncementIn(container)).toBe('Engaged views, place 1 of 11.')
```
which reads the text the region already held before the press.

**Failure mode** — with "Engaged views, place 1 of 11." in the region, one more Left arrow causes zero DOM mutations in it (repro, a `MutationObserver` on the region, red at HEAD).

**Recommended fix** — keep a repeat count with the announcement, and let the text alternate a trailing no-break space on a repeat, so the node changes:

```diff
--- a/apps/web/src/App.tsx
+++ b/apps/web/src/App.tsx
-  const [editAnnouncement, setEditAnnouncement] = useState('')
+  const [editAnnouncement, setEditAnnouncement] = useState('')
+  const announcementRepeats = useRef(0)
@@ applyEdit
-    setEditAnnouncement(edited.announcement)
+    setEditAnnouncement((current) => {
+      if (current.trimEnd() !== edited.announcement) return edited.announcement
+      announcementRepeats.current += 1
+      return announcementRepeats.current % 2 ? `${edited.announcement} ` : edited.announcement
+    })
```
**Remediation brief**

- **Design intent:** every key press in edit mode is announced (spec story 28), at the ends too, as the module's own doc says. A polite live region speaks only on a DOM change, so a repeated sentence must still change the node.
- **Full surface:** `App.tsx:575` (state), `App.tsx:1194-1198` (`applyEdit`), and `App.tsx:1209-1215` (a pointer resize that ends calls `applyEdit`, so it inherits the fix); `EditLayoutBar.tsx:88-90` renders it unchanged.
- **Must preserve:** every exact announcement the App seam reads (`app.test.ts:7803` onward, `editAnnouncementIn`); compare with `.trim()` in those tests if the trailing space shows, or read `textContent.trimEnd()` in `editAnnouncementIn` (`app.test.ts:7703-7705`).
- **Do not touch:** `placeSentenceOf` and `widthSentenceOf` copy.
- **Proof:** `cp docs/reviews/stillstats-122/repro/repro-layouts.test.ts apps/web/src/ && pnpm exec vitest run apps/web/src/repro-layouts.test.ts -t "finding 5"; rm apps/web/src/repro-layouts.test.ts` red now, green after. Replace the assertion at `app.test.ts:7831` (and the resize-at-minimum one) with the mutation check, so the test can go red.

### 6. Tests that cannot go red or state no rule — LOW

- **Location:** listed below
- **Attribution:** introduced by the commits that added each test (all inside `a1484921..196f0143`).
- **Real-world trigger:** none for users; each is a claim of coverage the suite does not hold (`tests-can-go-red`, `tests-state-a-rule`).

**Evidence and fix, per test**

- `apps/web/src/app.test.ts:7613-7620` "a free channel ... draws every card of Everything, the impressions and CTR cards among them": expects `everythingSaved.layout?.cards.map(...)`, the very definition the app renders, so dropping impressions and CTR from Everything keeps it green. Assert the literal list (the file already spells it out at :7766-7778, in the "Edit layout" test at :7751). Same shape at `:7642-7644`.
- `apps/web/src/app.test.ts:7427-7435` "Reset preferences from Revenue only saves the Everything layout" and the reset assertions `expect(api.preferences).toEqual(everythingSaved)` at :1965, :2036, :2871, :2885, :3134, :3497, :9197, :12254: `api.preferences` is written by `fake-api.ts`'s own reset handler, so these check the fake against itself. Assert that `DELETE /api/me/preferences` was sent and no `PUT` followed, and what the screen shows; the API test (`apps/api/src/preferences.test.ts:129-134`) owns the Everything write. Rename :7427 to what it then asserts.
- `apps/web/src/video-list.test.ts:2639-2644` "the list read carries the set its saved preferences give" duplicates :2401-2404, and both expect `metricSetOf(...)`, the production call (`video-list.ts:922`). Delete :2639, or assert a literal set.
- `apps/web/test/web.test.ts:1744-1748`: the loop's `.cards` pass compares `.cards`' `--card-place` with itself. Loop over `.summary-grid` alone.
- `apps/web/src/app.test.ts:8014` "...can be moved and removed" never moves a card. Add the arrow-key move, or fold it into :8446, which covers the same cards.
- `apps/site/test/screenshot/browser-walk.ts:3195` "state: the layout dialog" runs in light and dark and checks names, order, `aria-current`, focus and Escape in both, never a colour, so a dialog that stays light in dark mode passes. Read the dialog's computed `backgroundColor` and `color` against the page's in each mode, as the walk already reads computed colours elsewhere.
- **Proof:** for each, break the rule it names (drop `impressions` from `builtInLayouts.everything`; make `fake-api.ts`'s reset write `{}`) and see the rewritten test go red, then restore.

### 7. Two new fallback paths have no test in which they run — LOW

- **Location:** `apps/api/src/routes/saved-layouts.ts:72-76` with `apps/api/src/saved-layouts.ts:146-157` (`isLayoutNameTaken`); `apps/web/src/App.tsx:1217-1219` (`editResizeCancel`) with `apps/web/src/SummaryGrid.tsx:287-296` (`onPointerCancel`, `onLostPointerCapture`)
- **Attribution:** introduced, `c35b4284` (stillstats#131) and `e6a6a9bd` (stillstats#130).
- **Real-world trigger:** none known today; `test-every-fallback-path` requires each to run in a test. Two concurrent renames to one name, or an update that races the name pre-check, reach the unique index, and only `isLayoutNameTaken` turns that into 409; a Drizzle change to how it wraps the pg error turns it into a 500 with no test going red. A touch drag the browser cancels mid-resize relies on `editResizeCancel` to put the width back; neither `app.test.ts` nor the browser walk fires it (`grep -n "pointercancel\|PointerCancel" apps/web/src/app.test.ts` finds nothing).
  **Recommended fix** — in `apps/api/src/saved-layouts.test.ts`, send two concurrent `PUT /api/me/layouts/<id>` renames of two layouts to one name and assert one 200 and one 409 `layout_name_taken`, with the second layout's name unchanged. In `apps/web/src/app.test.ts` "edit mode", dispatch `pointerdown` on a card's resize edge, a `pointermove`, then `pointercancel`, and assert the card's `--card-width` is back to its start and no save is sent.
  **Remediation brief**
- **Design intent:** the unique index `saved_layouts_user_id_name_idx` on `(user_id, lower(name))` is the backstop for name races; the pre-check is the fast path. A cancelled pointer resize leaves the layout as it was.
- **Full surface:** the two catch or cancel sites above; tests only.
- **Must preserve:** the existing name tests at `saved-layouts.test.ts:279` and `:292`.
- **Do not touch:** `onConflictDoNothing()` on create, dismissed as race-safe.
- **Proof:** each new test, run against a stubbed `isLayoutNameTaken` that returns false (and an `editResizeCancel` that does nothing), goes red.

### 8. The `saved_layouts` row-level security policy has no database-harness test — LOW

- **Location:** `packages/database/drizzle/0052_saved_layouts.sql` (policy), `packages/database/src/saved-layouts.ts`; precedent `packages/database/test/preferences.test.ts`
- **Attribution:** introduced, `c35b4284` (stillstats#131).
- **Real-world trigger:** none: the policy matches `preferences_web` (same `USING` and `WITH CHECK` on the user, same `app_web` role, forced by `migrate.ts`), and the API seam shows another user's layout is unreadable, unchangeable and undeletable (`apps/api/src/saved-layouts.test.ts:339`, `:359`). What no test shows is the `WITH CHECK` half (a user-scope insert carrying another user's id is refused) and that the anonymous, channel and system scopes read no row, which `.claude/rules/row-level-security-tests.md` asks of a policy and which `preferences.test.ts` does for preferences. LOW: a missing guard on a correct policy.
  **Recommended fix** — add `packages/database/test/saved-layouts.test.ts` mirroring `preferences.test.ts`'s policy tests: as `app` through `web` in user A's scope, seed a row for A and one for B (through B's scope), assert A reads only A's; an insert with B's `user_id` from A's scope is refused; the anonymous, channel and system scopes read none.
  **Remediation brief**
- **Design intent:** ADR 0002: each user's rows are kept apart by Postgres policies, and only the database harness can show a policy holds.
- **Full surface:** new test file only.
- **Must preserve:** `feedback.test.ts:404` (admin scope reads no saved layout), `delete-user.test.ts:194` (cascade).
- **Do not touch:** the policy SQL, dismissed as correct.
- **Proof:** the new tests go red against a copy of the policy with `WITH CHECK (true)` in a scratch database.

### 9. The migration test ties shipped migration 0051 to the live built-in layouts — LOW

- **Location:** `packages/database/test/layout-migration.test.ts:2-6` and the comparison it describes
- **Attribution:** introduced, `12a67aed` (stillstats#126).
- **Real-world trigger:** after the release runs 0051, the first change to Everything or Revenue only (the spec expects them to change, "a later change to its definition moves no creator's cards") fails this test, and its comment tells the next developer to edit 0051 to match, which changes nothing on a database that already ran it and rewrites history. LOW: a maintenance trap, not a defect today; before the release, keeping 0051 in step is right (#126's assumption).
  **Recommended fix** — before the PR merges, freeze the comparison: hold the two layouts as they stand at 0051 as a literal in the test, and compare 0051's JSON with that literal, not with `builtInLayouts`; reword the comment to say 0051 is frozen once released.
  **Remediation brief**
- **Design intent:** a migration is immutable once it runs; the built-in layouts may change later, and a change moves no stored layout.
- **Full surface:** `layout-migration.test.ts` only.
- **Must preserve:** the test's checks of which user gets which layout.
- **Proof:** change a width in `builtInLayouts.everything` in a scratch copy; the frozen test stays green.

### 10. Comment hygiene — LOW (aggregated)

- `apps/web/src/VideoList.tsx:657` — `Revenue only offers no column switch.` → `A set without engaged views offers no column switch.`
- `apps/web/src/video-list.ts:1289` — `Revenue only without revenue consent shows no metric column, so the text has no cell to span.` → `A set with no metric column to show, such as Revenue only without revenue consent, shows none, so the text has no cell to span.`
- `apps/web/src/ChannelSummaryFigures.tsx:87` — `the cards of the saved metric set (`metricSetOf`)` → `the cards of the metric set on view (`metricSetOf`), edit mode's draft while it lasts`
- `apps/web/src/studio-links.ts:30-31` and `README.md:146` — `the channel summary's short card under its main cards` → `the channel summary's "Get more views" card`
- `README.md:146` — `view`, "the user's view when the link was opened" → "`everything` or `revenue`, from the current layout's built-in source (`revenue` for Revenue only, else `everything`)"

## Needs Further Investigation

### A. Edit mode on the one-column grid between a 48rem window and the grid's 40rem container — check the summary at 48 to 56rem wide with the sidebar open in the browser walk

Edit mode is offered from a 48rem window (`layout-edit.ts:71`), but the grid is 12 columns only from a 40rem `signed-in-screen` container (`app.css:1110`), and the sidebar column takes its width from 48rem when the window is at least 44rem tall (`sidebar-column.ts:19`). If the screen is under 40rem there, edit mode draws one column with no resize edges (`.summary-grid-edge` shows only in the container query) while Shift and the arrows still announce new widths.

### B. A hidden empty grid item may leave a blank row — check Revenue only's charts card with no revenue, then the numbers table, in Chrome

`app.css`'s `.summary-grid > :empty { display: none }` says an empty card takes no row, but the cards after it keep their explicit `--card-row`, and `grid-auto-rows: minmax(var(--grid-row), auto)` may keep the skipped row's height and a gap.

### C. Signing out in edit mode sends a preferences save after the session ends — confirm with an App-seam test that signs out in edit mode and lists the requests

`signOut` (`App.tsx:1314-1321`) sets the session signed-out with the draft still held; `editEnds` then runs `finishEditing`, whose save meets a 401 and sets `failedSave` after `clearToasts()`.

### D. "Save as new layout" in flight when edit mode ends — confirm by holding `POST /api/me/layouts`, narrowing below 48rem, then releasing

`finishEditingNow.current(false, { ...layout, from: { saved: id } })` (`App.tsx:1087`) does nothing once the draft is gone, so the new saved layout is not the current layout's source. A create that lands before the first `GET /api/me/layouts` may also be replaced by the read's older list (`App.tsx:698`).

### E. Focus after "Done" when edit mode started from "Start blank" or the empty grid's "Add card" — confirm with an App-seam test of `document.activeElement` after "Done"

`layoutReturnFocus` is set only by `openLayoutDialog`, so focus may fall to the body or to a stale element.

### F. "Edit layout" for a user with no channel does nothing — confirm, then decide with Nick whether the dialog should offer it

`summaryOnView` is false with no channel, so `editEnds` ends edit mode on the next render.

### G. The list's column switches for a set without engaged views — a decision for Nick

`listSwitchesOf` (`video-list.ts` ~797-813) forces every in-set optional column on and offers no switch whenever engaged views is out of the set, #125's recorded rule from when only Revenue only lacked it. With mixed layouts, a set such as views, watch hours and revenue loses the saved column switches, against the epic's "the list columns preference ... still applies inside the set". Keep the rule, or apply the saved switches whenever the set holds two or more optional columns.

### H. A video's detail screen for a set of views, subscribers gained or average view duration alone — check what the detail shows

`headlineOf` has no views card, the charts and table are null (finding 2), and the sections follow engaged views, so the screen may show only its head.

### I. Case-insensitive name uniqueness outside ASCII — check the deployed and test databases' `LC_CTYPE`

The unique index uses `lower(name)`; under a C locale it folds ASCII only, while the web fake uses `toLowerCase()`.

## Reviewed and Dismissed

- Two metrics newly read from YouTube (`subscribersGained`, `averageViewDuration` in `packages/youtube-gateway/src/reads/channel-totals.ts`, cache key `channelTotals:v3`, `10784d03`) — Nick chose option (a) for #133 on 2026-12-03 and reworded its AC 3 to "no metric outside the epic's catalog is read, and no extra query is sent"; the live check is recorded in the gateway's comment and the research note. The issue body still carries the old wording: the PR body should say so.
- Everything gains the views, subscribers gained and average view duration cards, and the Free channel's impressions and CTR cards show the unheld-history card — #133's recorded assumptions (Everything would otherwise lose three list columns and the detail figures); 0051 has run on no shared database.
- Fake Google tests without their limits — `apps/api/src/channel-summary.test.ts:1-3` and `packages/fake-google/src/fake-google.test.ts:1-10` state what only real Google shows.
- Two concurrent creates with one name — the unique index on `(user_id, lower(name))` with `onConflictDoNothing()` answers one 201 and one 409.
- The `saved_layouts` policy itself — identical to `preferences_web` in 0052 and its snapshot; cascade on user delete tested.
- A current layout whose saved source was deleted — kept as is, and "Save layout" is no longer offered (`savedLayoutSourceOf`), as CONTEXT.md says.
- No "analysis cards" group in "Add card" — #127's recorded decision: the group comes with its first card, and today's summary shows no analysis card (the after-publish place is not a summary card).
- Views riding with the engaged views card and chart while the table and list gate on `views` — #124's and #133's recorded rule; the ratio line needs both numbers.
- Sections and filters that follow engaged views (Format, sponsor report, since publish, breakdowns, the after-publish windows) — #125's recorded map.
- The same card type twice in a layout — #126's recorded validation rule.
- Event shapes — `layout_applied` carries a built-in key or `saved`, never a name; `layout_start_blank`, `layout_saved`, `layout_saved_as_new` carry nothing; no event on add, remove, move or resize.
- Copy — no em-dash in any added line of `apps/web/src`, the docs or `packages/releases/highlights/layouts.md`.

## Minor / nits

- `apps/web/src/fake-api.ts:863-893` checks a taken name before it trims, and refuses none of the bodies the real API refuses (`invalid_saved_layout`, an invalid `layout` preference); the web cleans names first, so no path reaches it today.
- `apps/site/test/screenshot/stub-api.ts:1131-1134` ids from `savedLayouts.length + 1` repeat after a delete; an unknown id gets the default answer, not 404.
- `apps/api/src/saved-layouts.ts:117-127` answers 409 before 404 for an id the caller does not hold when the new name collides with one of theirs.
- `packages/api-types/src/saved-layouts.ts:48` strips `\p{Cc}` but not `\p{Cf}`, so a name of one zero-width space is accepted.
- `maxLayoutCards` is tested only at 33 (refused), not at 32 (saved).
- The "metric set a metric card puts its metric in" tests sit in `cards.test.ts`, calling `metricSetOf` from `preferences.ts`.
- The walk confirms Revenue only applied by polling the legacy `view` (`browser-walk.ts`, "Revenue only applied in the layout dialog") before it checks the cards.

## Test quality

Tests added or modified: 252 declarations in 22 files · red at `a1484921`: 9 · green at base: 6 (renamed rows of `web.test.ts:421`, preserved-behaviour guards, keep) · did not import at base: 243, of which 11 sampled App-seam tests read as red against a stub · tautology shapes found: identity expectations (finding 6), the live-region test (finding 5), a duplicate (finding 6), a name that overclaims (finding 6). The `--card-width`, `--card-column`, `--card-row` reads in `app.test.ts` state happy-dom's limit and name the browser walk (`app.test.ts:7446-7450`), which measures real widths; `app.test.ts:8565-8570` cannot go red in happy-dom and says so, with the walk covering the rule.

## Before opening the PR

- **CI readiness:** lint, typecheck, build and `pnpm test` green at `196f0143` (the retention-curves timeouts are a load flake in code the branch does not touch); the browser walk green, 165 steps.
- **Commit hygiene:** commit this doc and `repro/`; nothing else is outstanding in the tree.
- **Likely reviewer asks:** the reworded #133 AC 3 in the PR body; Nick's word-for-word approval of the new screen text (the apply confirmation, "Choose a layout", the edit mode bar, the dialog, the new card names), which the epic asks for before the PR; the expand release note for 0051 and 0052 per `docs/deploy.md`; finding G's decision.

## Verdict

Not ready as-is. Fix findings 1, 2 and 3 before the PR opens: a revenue amount shown on a layout the creator built without revenue, a numbers table card that draws nothing, and a failed "Done" that loses the edit session. Findings 4 to 10 are LOW and can land with them or as follow-ups; the Needs Further Investigation items need a browser check or Nick's decision, not a fix. No prior review findings were claimed by this branch.

## Remediation — 2026-12-03

| Finding    | Commit                                                                                                                       | Proof                                                                                                                                                                                                                                                              | Comments added                                                                 | Verify verdict                         |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | -------------------------------------- |
| 1 (MEDIUM) | `0d229c94` stillstats#122 pre-PR review 1 finding 1: a layout without the revenue card still shows revenue notes             | red→green: repro `-t "finding 1"` (2 tests); new `app.test.ts` "the revenue notes follow the revenue card, not the revenue answer (stillstats#122)" (4 rows, the 2 without the card red at `4fdaf76d`) and a `video-detail.test.ts` case for a set without revenue | 0 (one existing doc comment on `detailCurrencyNoteOf` updated to the new gate) | fixed                                  |
| 2 (MEDIUM) | `721000b6` stillstats#122 pre-PR review 1 finding 2: a numbers table card draws nothing without engaged views or watch hours | red→green: repro `-t "finding 2"`; new `app.test.ts` "the current layout" rows for the summary and a video's detail on `[views 4, numbersTable 12]` (both red at `4fdaf76d`)                                                                                       | 0                                                                              | fixed; introduced 2 LOW (below)        |
| 3 (MEDIUM) | `a6f68f15` stillstats#122 pre-PR review 1 finding 3: a failed "Done" save throws away every edit made in edit mode           | red→green: repro `-t "finding 3"`; new `app.test.ts` "edit mode with the keyboard (stillstats#129)" test: the failed save's toast shows, edit mode and the draft stay, a second "Done" saves and ends it (red at `4fdaf76d`)                                       | 0 (the existing comment above `finishEditing` rewritten to match)              | fixed; introduced 3 LOW (below)        |
| 4 (LOW)    | — deferred (LOW tail, eng-pipeline#34)                                                                                       | the repro `-t "finding 4"` now passes, since finding 3's brief disabled "Done" while the lock holds; "Save as new layout" is still live during a held write                                                                                                        | —                                                                              | partly closed by finding 3, not worked |
| 5 (LOW)    | — deferred                                                                                                                   | repro `-t "finding 5"` still red                                                                                                                                                                                                                                   | —                                                                              | not worked                             |
| 6 (LOW)    | — deferred                                                                                                                   | —                                                                                                                                                                                                                                                                  | —                                                                              | not worked                             |
| 7 (LOW)    | — deferred                                                                                                                   | —                                                                                                                                                                                                                                                                  | —                                                                              | not worked                             |
| 8 (LOW)    | — deferred                                                                                                                   | —                                                                                                                                                                                                                                                                  | —                                                                              | not worked                             |
| 9 (LOW)    | — deferred                                                                                                                   | —                                                                                                                                                                                                                                                                  | —                                                                              | not worked                             |
| 10 (LOW)   | — deferred                                                                                                                   | —                                                                                                                                                                                                                                                                  | —                                                                              | not worked                             |

Suites: `app.test.ts`, `video-detail.test.ts`, `metric-charts.test.ts`, `numbers-table.test.ts`, `channel-summary.test.ts`, `layout-edit.test.ts` green after each cluster; `pnpm exec vitest run apps/web` (74 files, 3025 tests), `pnpm typecheck` and `pnpm lint` green at `a6f68f15`; the repro file at `a6f68f15`: findings 1 to 4 green, finding 5 red. Phase 2: one `pr-review-finder` disprove agent on all three fixes (finding 2 and 3 touched the shared `MetricCharts` and `preferences.save`). It reported 5 defects the fixes introduce, all LOW, which trips Phase 2.5 (more than 2): no rework was done, and the round stops here for Nick.

### Known regressions, deferred

- The doc comment above `MetricCharts` still says that with no chart drawn and neither engaged views nor watch time in the set it shows nothing at all, now false when the set gives the table a column (views, impressions, CTR) — introduced by `721000b6`, verdict "a stale doc comment", not fixed because of the tripwire.
- On a video's detail screen for a set such as `[views, numbersTable]` over a window with no days, the delay note now shows alone, where the component drew nothing: `tableShown` reads the set alone, so the early return no longer fires and `if (!charts || !first || !last)` returns `noteLine` — introduced by `721000b6`, verdict "the note belongs to the charts part, and here the charts part isn't shown", not fixed because of the tripwire.
- "Done"'s continuation can close a later edit session: press "Done" on a slow network, leave the summary (edit mode ends), come back and start edit mode again; when the first PUT lands, `setEditDraft(null)` ends the new session. Nothing is lost, as edits stay locked until the PUT lands. Suggested shape: the continuation does nothing unless the draft it started from is still the current one — introduced by `a6f68f15`, verdict "Done's success can close a later edit session", not fixed because of the tripwire.
- A focused "Done" that becomes `disabled` while its save runs loses focus to the body, and a failed save puts it nowhere, so a keyboard user has to find the button again ("Save layout" already behaves so) — introduced by `a6f68f15`, verdict "focus is lost when the save fails" (from reasoning, not run in a browser), not fixed because of the tripwire.
- A failed "Done" can show no toast when another `{ layout, view }` save started while it was in flight, since `preferences.save`'s failure handler returns before the toast when `lost` is empty; edit mode stays, and "Done" again recovers — introduced by `a6f68f15`, verdict "a failed Done can say nothing", edge case, not fixed because of the tripwire.
- Not counted as introduced: "Save as new layout" stays live while "Done" holds the lock and its dialog closes when the save lands (finding 4's open half, its window widened by `a6f68f15`); `viewsTableOf` runs once in `MetricCharts` to count columns and again in `NumbersTable` (the brief's recommended shape, a cost and not a defect).

### Rework briefs

- None: the Phase 2.5 tripwire stopped the round before any rework.
