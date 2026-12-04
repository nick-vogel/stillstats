# Pre-PR review: stillstats#122 Custom layouts, the channel summary as cards the creator arranges

**Branch:** `stillstats-122-custom-layouts` vs `origin/main` (merge-base `a1484921`, "Merge pull request #140 from nick-vogel/stillstats-123-get-more-views-card")
**Reviewed at:** HEAD `ea036f24` (stillstats#122 pre-PR review 1 remediation closure table) + 0 files with uncommitted changes, 0 untracked files. Whole branch: 91 files outside `docs/reviews/`, +16975 / −1133 (93 files, +17662 / −1133 with the review docs).
**Delta under review:** since `196f0143` (stillstats#133 The rest of the metric cards), the HEAD that `pre-pr-review-1.md` reviewed. The delta is the three remediation commits `0d229c94` (finding 1), `721000b6` (finding 2) and `a6f68f15` (finding 3), plus the review-doc commits `4fdaf76d` and `ea036f24`: 8 code and test files, +190 / −30, all in `apps/web/src/`.
**Reviewed against:** `pre-pr-review-1.md` (its findings 1 to 3, their briefs and Approach decisions, the remediation closure table and its "Known regressions, deferred" list); the epic stillstats#122 as round 1 read it; the global rules in `~/.claude/rules/` and `.claude/rules/public-repository.md`; the run's stage 2 decision (Nick, 2026-12-03: round 2 on the delta since round 1, with the full checks). The repo has no `AGENTS.md` or `CLAUDE.md`.
**Date:** 2026-12-03
**Reviewer:** 1 code-review agent + a tautology-audit agent + verify pass

## What was verified and how

| Check                                                | Method                                                                                                                                                                                                                             | Result                                                                                                                                                                                                                                                 |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm install --frozen-lockfile`                     | integration worktree                                                                                                                                                                                                               | ok, lockfile up to date                                                                                                                                                                                                                                |
| fonts                                                | `test -f packages/visual-system/fonts/Switzer-Variable.woff2 \|\| pnpm fonts`                                                                                                                                                      | font present                                                                                                                                                                                                                                           |
| `pnpm lint`                                          | integration worktree, HEAD `ea036f24`                                                                                                                                                                                              | pass (964 files)                                                                                                                                                                                                                                       |
| `pnpm typecheck`                                     | same                                                                                                                                                                                                                               | pass                                                                                                                                                                                                                                                   |
| `pnpm build`                                         | same                                                                                                                                                                                                                               | pass                                                                                                                                                                                                                                                   |
| `pnpm test`                                          | same, Testcontainers Postgres, `TEST_DATABASE_ADMIN_URL` unset                                                                                                                                                                     | pass on the first run: 256 files, 6869 passed, 1 expected fail                                                                                                                                                                                         |
| `pnpm run --if-present test:browser`                 | same, system Chrome                                                                                                                                                                                                                | pass: 165 steps, no CSP violation                                                                                                                                                                                                                      |
| `pnpm check:private` and `--range origin/main..HEAD` | same, private list present                                                                                                                                                                                                         | pass, no hits                                                                                                                                                                                                                                          |
| Node version                                         | every pnpm command                                                                                                                                                                                                                 | Node 26.3.0 against the repo's `>=24.22.1 <25`: engine warning only                                                                                                                                                                                    |
| Tautology audit (Phase 4.5) of the delta's tests     | scratch worktree at `196f0143`, HEAD's `app.test.ts` and `video-detail.test.ts` copied in, only the new tests run                                                                                                                  | 6 rows red at `196f0143`, each on its intended assertion (`app.test.ts:3478`, `:3495`, `:7514` twice, `:8378`, `video-detail.test.ts:483`); 3 "with the revenue card" and existing rows green, as guards; nothing failed to import; no tautology shape |
| Prior findings 1 to 3 against their intent           | finder read the delta against each brief's Design intent and Must preserve; verify pass traced `finishEditing`, `saveLayout`, `saveLayoutAsNew`, `applyLayout`, the `editEnds` effect, `preferences.save` and `saveTracker.lostOf` | 1, 2 and 3 fixed; see Prior-review closure                                                                                                                                                                                                             |
| The six known regressions round 1 deferred           | finder re-traced each; verify pass checked the code at each site                                                                                                                                                                   | a, c, d, f present (findings 1 and 4, Needs Further Investigation A); b dismissed as the documented rule; e dismissed (see Reviewed and Dismissed)                                                                                                     |
| Focus when a focused "Done" turns disabled           | not run in a browser; happy-dom does not apply the focus fixup                                                                                                                                                                     | Needs Further Investigation A                                                                                                                                                                                                                          |

**Overall:** The three MEDIUM fixes hold against their intent, their new tests go red without them, and every full check is green. What remains is LOW: a "Done" that is still waiting acts on whatever edit session is current when its save lands, a video's detail screen with the numbers table and no chart drops the processed-data note, the new "Done" lock has no test of its own, and comment drift. No finding blocks the PR.

## Approach decisions

- Carried from round 1: a screen's revenue text shows only when revenue is in the metric set, beside the consent and "revenue reported" checks (`metrics.has('revenue')`). Finding 1 of round 1, `0d229c94`.
- Carried from round 1: `MetricCharts` decides each of its two parts on its own, the numbers table when `viewsTableOf(days, total, defaultViewsSort, undefined, { metrics }).columns.length > 1`. Round 1 finding 2, `721000b6`.
- Carried from round 1: every write edit mode starts takes the one in-flight lock `layoutSavingNow`; only an explicit "Done" awaits `preferences.save` (`Promise<boolean>`) under it, and a failed "Done" keeps edit mode and the draft. "Save layout" and "Save as new layout" end edit mode at once with `finished`. Implicit ends stay fire-and-forget. Round 1 finding 3, `a6f68f15`.
- New, finding 1: what runs after "Done"'s `await` is bound to the edit session that pressed it, by a session counter (`editSession`, a ref) that every start and every end of edit mode bumps. The continuation does nothing when the counter moved. "Save as new layout" takes the lock as "Save layout" and "Done" do (`disabled={saving}` and a ref guard).
- New, finding 2, overturning round 1's reading of known regression b: the processed-data note (`note`) belongs to the section whenever either part shows on the detail screen, not to the charts part alone. With no day, the note alone is the documented rule ("With no day, it shows the note alone", `MetricCharts.tsx:299`), so a table-only set showing it with no days is correct; with days, the table-only set must show it too.

## Confirmed Issues

### 1. A "Done" still waiting on its save acts on whatever edit session is current when the save lands, and "Save as new layout" stays live meanwhile — LOW

- **Location:** `apps/web/src/App.tsx:1243-1266` (`finishEditing`, the continuation at `:1259-1265`); `apps/web/src/EditLayoutBar.tsx:76-81` ("Save as new layout" has no `disabled={saving}`); `apps/web/src/App.tsx:1599-1602` (`onSaveAsNew`, no lock check)
- **Attribution:** known regression, deferred. `pre-pr-review-1.md`'s "Known regressions, deferred" names both: ""Done"'s continuation can close a later edit session ... introduced by `a6f68f15`, verdict "Done's success can close a later edit session"" and ""Save as new layout" stays live while "Done" holds the lock and its dialog closes when the save lands (finding 4's open half, its window widened by `a6f68f15`)". Against `$BASE` `a1484921`: introduced by this branch (edit mode is new in `a2830860`).
- **Real-world trigger:** on a slow connection the creator changes a card and presses "Done", then leaves the summary for a video and comes back, or presses "Edit layout" again, before the save lands. When it lands, `setEditDraft(null)` ends the new session, `setSavingAsNew(false)` closes its name dialog, and focus jumps to the layout opener from wherever the creator is. Or they press "Save as new layout" during the wait: the name dialog opens and closes with the typed name when the save lands. LOW: nothing stored is lost, since every edit in the new session is refused while the lock holds (`applyEdit`, `App.tsx:1197`); what goes is a typed name and the focus position.

**Evidence**

```ts
      try {
        if (!(await preferences.save({ layout, view: viewPreferenceOf({ layout }) }))) return
      } finally {
        layoutSavingNow.current = false
        setLayoutSaving(false)
      }
    }
    setEditDraft(null)
    setEditAnnouncement('')
    setSavingAsNew(false)
```
Nothing after the `await` checks that the session it started from is still the one on screen. Traced by code reading, not executed.

**Failure mode** — "Done" with a change, the `PUT /api/me/preferences` held; route to `videos/video-1` (the `editEnds` effect ends edit mode, saving nothing since `saved` already holds the layout); route back; "Edit layout"; release the PUT: the edit bar is gone. Or, with the PUT held, press "Save as new layout": the name dialog opens; release: the dialog closes.

**Recommended fix**

```diff
--- a/apps/web/src/App.tsx
+++ b/apps/web/src/App.tsx
@@ state
   const layoutSavingNow = useRef(false)
   const [layoutSaving, setLayoutSaving] = useState(false)
+  const editSession = useRef(0)
@@ applyLayout
     // An apply in edit mode drops the draft, and the confirmed layout replaces it.
+    if (editDraft) editSession.current += 1
     setEditDraft(null)
@@ startEditing
     const draft = editDraft ?? editDraftOf(from ?? layoutOf(saved ?? {}))
+    if (!editDraft) editSession.current += 1
     if (add) {
@@ finishEditing
   async function finishEditing(returnFocus: boolean, finished?: Layout) {
     const draft = editDraft
     if (!draft) return
+    const session = editSession.current
     const layout = finished ?? draft.layout
     const changed = !sameLayout(layout, layoutOf(saved ?? {}))
     if (returnFocus && !finished && changed) {
       if (layoutSavingNow.current) return
       layoutSavingNow.current = true
       setLayoutSaving(true)
       try {
         if (!(await preferences.save({ layout, view: viewPreferenceOf({ layout }) }))) return
       } finally {
         layoutSavingNow.current = false
         setLayoutSaving(false)
       }
+      if (session !== editSession.current) return
     }
+    editSession.current += 1
     setEditDraft(null)
@@ the edit bar
                             onSaveAsNew={(button) => {
+                              if (layoutSavingNow.current) return
                               saveAsNewButton.current = button
                               setSavingAsNew(true)
                             }}
--- a/apps/web/src/EditLayoutBar.tsx
+++ b/apps/web/src/EditLayoutBar.tsx
       <button
         type="button"
         className="button"
+        disabled={saving}
         onClick={(event) => onSaveAsNew(event.currentTarget)}
       >
```
Audit: no existing line is removed or reordered. The new `return` after the `finally` only fires when an end or a new start happened during the await; the lock is already released by then, so a later "Done" is not blocked. The failed-save path (`return` inside `try`) is unchanged, so the toast and the kept draft stand. The failure of the fix itself: if the save fails after the session moved, `preferences.save`'s own failure handler still reverts and shows the toast (as for any implicit end), so the failure still surfaces.

**Remediation brief**

- **Design intent:** edit mode holds one draft; an explicit "Done" is its commit point and waits for the save under `layoutSavingNow`, the single edit-mode write lock that "Save layout" also holds. What runs after the wait belongs to the session that pressed "Done": a session that has since ended, or a new one, is left alone. Every edit-mode write takes the lock, and the bar disables every write button while it holds.
- **Full surface:** `App.tsx:568-569` (add the ref beside the lock); `App.tsx:1039-1046` (`applyLayout` ends a session); `App.tsx:1158-1172` (`startEditing` begins one; covers `startBlank` and `addCard`, which call it); `App.tsx:1243-1266` (`finishEditing`, used by "Done", the `editEnds` effect at `:1285-1287`, `saveLayout` at `:1112` and `saveLayoutAsNew` at `:1089` through `finishEditingNow`); `App.tsx:1599-1602` (`onSaveAsNew`); `EditLayoutBar.tsx:76-81`.
- **Must preserve:** in `apps/web/src/app.test.ts`: "a failed save on "Done" says so and keeps edit mode and the draft, and "Done" again saves the draft and ends edit mode" (`:8366`); ""Edit layout" closes the dialog and starts edit mode ... "Done" with no change ends it and saves nothing" (`:7843`); the "Done" saves tests from `:7895`; "a double click on "Save layout" sends one PUT ..." (`:9090`); "an edit while "Save layout" waits for the API changes nothing ..." (`:9119`); the edit-mode tests that narrow the window below 48rem (`grep -n "48rem" apps/web/src/app.test.ts`); focus returns to the layout opener after a "Done" that saved. "Save layout" and "Save as new layout" still end edit mode at once (they call `finishEditing` with `finished`, which skips the await).
- **Do not touch:** the revert and the toast in `preferences.save`'s failure handler; the "no toast when a later save holds the keys" rule there (Reviewed and Dismissed, known regression e); the name dialog's own `busy` guard (`LayoutNameDialog.tsx`).
- **Proof:** add to `app.test.ts` "edit mode with the keyboard (stillstats#129)", modelled on `:9090` and `:9119` (`api.hold(savePreferences)`, then `act(async () => put.release())` and `settle()`): (1) "Done" with a change held, route to `videos/video-1`, route back, "Edit layout", release: the edit bar is still on screen; (2) "Done" held: "Save as new layout" is disabled. Both are red at `ea036f24` and must pass after; run `pnpm exec vitest run apps/web/src/app.test.ts -t "edit mode with the keyboard"`.

### 2. On a video's detail screen, a layout whose numbers table shows with no chart drops the processed-data note — LOW

- **Location:** `apps/web/src/MetricCharts.tsx:435` (`{part !== 'table' && chartsShown && chartsPart}`), with `noteLine` only inside `chartsPart` (`:405`)
- **Attribution:** introduced by the remediation, `721000b6` (round 1 finding 2). At `196f0143` the whole section was null for such a set; the fix made the table show and gated the charts part, and the note with it.
- **Real-world trigger:** a creator's layout holds the views card (or subscribers gained, average view duration, or impressions and CTR on a channel with history) and the numbers table, and no engaged views or watch hours. On a video's detail screen (`VideoDetail.tsx:260-267`, which passes `note={delayNote}` and no `part`) the table shows its numbers with no "YouTube has processed data up to ..." line, which every other detail screen shows. LOW: missing context, no wrong number.

**Evidence**

```tsx
    <section className="video-detail-section metric-charts">
      {part !== 'table' && chartsShown && chartsPart}
      {part !== 'charts' && tableShown && tablePart}
    </section>
```
`noteLine` appears at `:358-359` (the no-day early return) and `:405` (inside `chartsPart`) only. The passing test "a video's detail screen draws the numbers table with its views column for a layout of the views card and the numbers table alone, with no chart" (`app.test.ts:7494`) proves `chartsPart` is absent on that screen, so the note is too. Traced, not executed.

**Recommended fix**

```diff
--- a/apps/web/src/MetricCharts.tsx
+++ b/apps/web/src/MetricCharts.tsx
       {part !== 'table' && chartsShown && chartsPart}
+      {part === undefined && !chartsShown && noteLine}
       {part !== 'charts' && tableShown && tablePart}
```
Audit: no line removed. The added line renders only on the detail screen (`part` undefined) when the charts part is hidden, which can reach here only with `tableShown` true (`:357`). The summary's cards (`part` set) are unchanged, and the no-day early return at `:359` is unchanged.

**Remediation brief**

- **Design intent:** on the detail screen `MetricCharts` draws one section; the processed-data note explains every number in it, so it shows whenever either part shows. With no day, the note alone is the documented rule (`:299`). On the summary the note rides with the charts card, unchanged.
- **Full surface:** `MetricCharts.tsx:433-437` only; the one detail caller `VideoDetail.tsx:260-267` and the summary callers in `ChannelSummaryFigures.tsx:112` need no change.
- **Must preserve:** `apps/web/src/metric-charts.test.ts`; the round 1 finding 2 tests at `app.test.ts:7490-7517`; the Revenue only detail tests in `apps/web/src/video-detail.test.ts`; Everything's detail screen shows the note once, under the charts.
- **Do not touch:** the no-day early return at `:359` (known regression b, dismissed below).
- **Proof:** extend the detail row of `app.test.ts:7490` ("%s draws the numbers table with its views column ...") to expect `container.querySelector('.metric-charts p.note')?.textContent` to start with "YouTube has processed data up to": red at `ea036f24`, green after. `pnpm exec vitest run apps/web/src/app.test.ts -t "draws the numbers table with its views column"`.

### 3. The "Done" write lock has no test of its own — LOW

- **Location:** `apps/web/src/App.tsx:1248-1257` (the lock branch of `finishEditing`); `apps/web/src/EditLayoutBar.tsx:82` (`disabled={saving}` on "Done")
- **Attribution:** introduced by the remediation, `a6f68f15`. Its one test, "a failed save on "Done" ..." (`app.test.ts:8366`), covers the failure path only.
- **Real-world trigger:** none for users; a claim of coverage the suite does not hold. `grep -n 'double click on\|while "Done"' apps/web/src/app.test.ts` finds the two "Save layout" lock tests (`:9090`, `:9119`) and no "Done" one. Removing the `if (layoutSavingNow.current) return` at `:1249`, the lock itself, or `disabled={saving}` on "Done" turns no test red (`nearest-in-repo-precedent`, `tests-can-go-red`). Mutation not run; the absence was located by grep.

**Recommended fix** — in `app.test.ts` "edit mode with the keyboard (stillstats#129)", two tests modelled on `:9090` and `:9119`: "a double click on "Done" sends one preferences save, and "Done" stays disabled until the API answers" (two `click()`s inside one `act`, `api.hold(savePreferences)`, assert `buttonNamed(editBarIn(container), 'Done').disabled` is true, release, assert `savesOf(api)` has one body); and "an edit while "Done" waits for the API changes nothing" (hold, "Done", "Remove Engaged views", release: the saved layout is the draft from before the second remove).

**Remediation brief**

- **Design intent:** one in-flight lock for every edit-mode write; the disabled state shows it, and the ref guards two presses in one frame.
- **Full surface:** `apps/web/src/app.test.ts` only.
- **Must preserve:** `:8366`, `:9090`, `:9119`.
- **Proof:** each new test goes red with `if (layoutSavingNow.current) return` deleted from `App.tsx:1249` (double press) or the `applyEdit` guard at `:1197` deleted (edit while waiting), in a scratch copy; green as the code stands.

### 4. Comment hygiene — LOW (aggregated)

- `apps/web/src/MetricCharts.tsx:301-302` — `With no chart drawn and neither engaged views nor watch time in the set, the two charts every day draws, it shows nothing at all.` → `Each part shows when it has something to show: the charts with a chart drawn or engaged views or watch time in the set, the numbers table with a column beyond the day; with neither, it shows nothing at all.` (known regression a, deferred in round 1)
- `apps/web/src/MetricCharts.tsx:287` — `the line on other sources under the table when the days carry revenue` → `the line on other sources under the table when revenue is in the metric set and the days carry revenue`
- `apps/web/src/App.tsx:565-567` — `Whether a "Save layout" PUT is on its way: ... the state to disable the button.` → `Whether an edit-mode write ("Save layout"'s PUT or "Done"'s preferences save) is on its way: ... the state to disable the bar's write buttons.`
- `apps/web/src/EditLayoutBar.tsx:45` — `Whether "Save layout"'s write is on its way, which disables the button.` → `Whether an edit-mode write ("Save layout" or "Done") is on its way, which disables the write buttons.`
- `apps/web/src/App.tsx:1072` and `:1095` — `then ends edit mode as "Done" does` → `then ends edit mode at once, saving the current layout without waiting for it`
- `apps/web/src/channel-summary.ts:95` — `when there is any.` → `when there is any and revenue is in the metric set.`
- `apps/web/src/channel-summary.ts:98-100` — `when the summary shows revenue.` → `when the summary shows revenue and revenue is in the metric set.`

## Needs Further Investigation

### A. A keyboard user's focus after "Done" turns disabled — check in Chrome: Tab to "Done" after a change, hold `PUT /api/me/preferences`, press Enter, read `document.activeElement`, then fail the PUT

Known regression d from round 1: `disabled={saving}` on a focused "Done" (`EditLayoutBar.tsx:82`) may drop focus to the body under Chrome's focus fixup, and a failed save returns at `App.tsx:1253` before any focus call. "Save layout" already behaves so (`:9090`). If confirmed, the fix is one shared decision for both buttons (refocus the pressed button once the lock releases, or `aria-disabled` with a click guard), not a "Done"-only patch.

## Reviewed and Dismissed

- Known regression b (the detail screen's note alone for a table-only set with no days) — the documented rule "With no day, it shows the note alone" (`MetricCharts.tsx:299`) gives Everything the same screen; finding 2 makes the note follow the section, so the two cases agree.
- Known regression e (a failed "Done" with no toast when a later `{layout, view}` save started meanwhile) — every writer that can start during the wait (`applyLayout` `:1043`, `saveLayoutAsNew` `:1089`) ends edit mode itself, and the implicit end saves nothing since `saved` already holds the layout; the silence is `saveTracker.lostOf`'s shared rule that a later save owns its keys.
- An implicit end (leaving the summary, narrowing) while "Done" waits sends a second save — it does not: `preferences.save` sets `saved` before the wait, so `changed` is false in the effect's `finishEditing(false)`.
- `saveLayout` passing `draft` as `finished` (`App.tsx:1112`) — needed: without it the call takes the awaited branch, finds the lock it holds and returns, so edit mode would never end. `draft` is the same layout `layoutSource` came from, so `from: { saved: id }` still saves.
- "Done" with no change skips the lock (`App.tsx:1248`) — a press in the frame before "Save layout" disables it ends edit mode at once; "Save layout"'s later `finishEditingNow.current(true, draft)` finds no draft and returns, the saved list and `layout_saved` still go. Nothing lost.
- `viewsTableOf` with no days or a bare total — returns `rows: []` and its columns from the set; no throw.
- Revenue only, with and without revenue on the days — `tableShown` is false with no revenue (`['day']` only), so nothing draws; unchanged with revenue.
- The list's currency note — `listCurrencyNoteOf` keys on the revenue switch, which `listSwitchesOf` (`video-list.ts:798-818`) turns off outside the set.
- The new tests' expected strings from `revenueText` and `failedSaveNotice` — the "with" rows prove the constants are what renders, so the "without" rows cannot pass on a text mismatch; not an identity.

## Minor / nits

- `MetricCharts.tsx:355-356` builds the whole table (sort, every cell) to count its columns, and `NumbersTable` builds it again; the summary renders `MetricCharts` twice. A `viewsColumnsOf` step shared by both would do. Round 1's closure already named it a cost, not a defect.
- `preferences.ts:325` declares `save(change: Preferences): void` on `SavedPreferences`, while App's object now returns `Promise<boolean>`; only `finishEditing` reads the result, through App's own object.
- Edits during a waiting "Done" are dropped with no sign (`App.tsx:1197`, `:1212`, `:1589`), as they already were during "Save layout"; the window is now hit more often.
- The test template at `app.test.ts:3471` and `:3488` reads "with the revenue card ... only with it" once filled in; it still states the rule.

## Test quality

Tests added or modified in the delta: 7 rows in `app.test.ts` and 1 new plus 2 changed in `video-detail.test.ts` · red at `196f0143`: 6 (each on its intended assertion) · green at `196f0143`: the 3 "with the revenue card" guard rows and the existing currency-note rows, by design · tautology shapes found: 0 · every name states a rule. The gap is coverage of the new lock (finding 3), not the quality of what was added.

## Prior-review closure

Prior findings: 10. Fully fixed: 3 (1, 2, 3, all MEDIUM). Partly fixed: 1 (4, LOW: "Done" is now disabled while the lock holds; "Save as new layout" is still live, carried into finding 1 here). Untouched: 6 (5 to 10, all LOW, deferred as the LOW tail in round 1's closure table). None was "resolved" by a comment or doc edit alone.

| Prior finding                                     | Round 1 closure   | This review                                                                              |
| ------------------------------------------------- | ----------------- | ---------------------------------------------------------------------------------------- |
| 1 (MEDIUM) revenue notes without the revenue card | fixed, `0d229c94` | fixed: all three surfaces gated on `metrics.has('revenue')`; tests red at `196f0143`     |
| 2 (MEDIUM) numbers table card draws nothing       | fixed, `721000b6` | fixed; its introduced note gap is finding 2 here                                         |
| 3 (MEDIUM) failed "Done" loses the edit session   | fixed, `a6f68f15` | fixed; the continuation's session binding is finding 1 here (known regression, deferred) |
| 4 (LOW) bar buttons live during "Save layout"     | partly closed     | partly fixed, rest in finding 1                                                          |
| 5 to 10 (LOW)                                     | deferred          | untouched                                                                                |

The edit-mode write path has now been changed in response to review twice (`15f81883`, `a6f68f15`). Finding 1's fix is a guard on the existing continuation, not a third redesign; if it begets another finding, split the edit-mode save flow into its own ticket with its own test matrix.

## Before opening the PR

- **CI readiness:** lint, typecheck, build, `pnpm test`, the browser walk and both private checks green at `ea036f24`.
- **Commit hygiene:** commit this doc; nothing else is outstanding in the tree.
- **Likely reviewer asks:** as round 1: the reworded #133 AC 3 in the PR body, Nick's approval of the new screen text, the expand release note for 0051 and 0052, and round 1's Needs Further Investigation G.

## Verdict

Ready to open a PR, with follow-ups. Round 1's three MEDIUM findings are fixed against their intent, and this round confirms 4 LOW findings, none a merge gate: finding 1 (a waiting "Done" acting on a later session, known regression, deferred), finding 2 (the detail screen's missing note for a table-only layout, introduced by `721000b6`), finding 3 (no test of the "Done" lock) and finding 4 (comment hygiene). The confirmed list shrank from 10 to 4 and moved from behaviour toward tests and comments, which is the expected shape of a closing round.
