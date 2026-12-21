# Pre-PR review: stillstats#501 Remove the picker flag (adversarial)

**Branch:** `stillstats-501-remove-picker-flag` vs `origin/main` (merge-base `754f6a224e6c2c3edd4a777383406c04dcd2e8fd`, Merge pull request #590 from nick-vogel/stillstats-589-grouped-duration-engaged-views)  
**Reviewed at:** HEAD `495675d22641ab74f0e6c99f429d77830c340d54` (stillstats#501 Remove the release_date_range_picker flag) + 0 files with uncommitted changes, 0 untracked files at start, 62 files total, +510 / −1490  
**Reviewed against:** [stillstats#501](https://github.com/nick-vogel/stillstats/issues/501) and its three acceptance criteria, the states of its parent #493 and its blockers #496 to #500, `AGENTS.md`, `.claude/rules/public-repository.md` and `.claude/rules/testing.md`. No prior review doc was read.  
**Date:** 2026-12-21  
**Reviewer:** Claude Fable 5.2 (effort level not shown to the session), adversarial pass

The diff is one commit. Source: `apps/api/src` (`app.ts`, `channel-summary.ts`, `web-entry.ts`, `window-query.ts`, four files in `routes/`), `apps/api/flags` (both values files), `packages/api-types/src` (`flags.ts`, `earlier-range.ts`, `channel-summary.ts`), and `apps/web/src` (`App.tsx`, `Audience.tsx`, `ChangeSwitch.tsx`, `ControlsBar.tsx` at +4 / −127, `DateRangePicker.tsx`, `Switch.tsx`, `VideoDetail.tsx`, `app.css`, `card-change.ts`, `controls-bar.ts`, `custom-range.ts`, `date-range-picker.ts`, `route.ts`). Harnesses and tests: `apps/web/src/fake-api.ts`, `apps/site/test/screenshot/stub-api.ts`, `apps/site/test/screenshot/browser-walk.ts` (−250 net), `packages/api-types/test/earlier-dates.ts` and 29 test files. Docs: `CONTEXT.md` and `docs/research/filters-and-controls.md`.

## What was verified and how

| Check                                                                     | Method                                                                                                                                                                                                              | Result                                                                                                                                                                                           |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Checkout and scope                                                        | `git merge-base origin/main HEAD`, `git diff --stat`, `git status --porcelain`, `git cat-file -t` on both SHAs                                                                                                      | One commit on a clean tree, 62 files                                                                                                                                                             |
| Blockers and the production value                                         | `gh issue view` for #493 and #496 to #500; `git show 754f6a22:apps/api/flags/production.json` through the diff                                                                                                      | #496 to #500 closed, #493 open as the ticket expects; the flag was `true` in production on the base                                                                                              |
| Build, type check, lint, values check                                     | `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm --silent flags check` on HEAD                                                                                                                                    | All four exit 0; both values files hold the registry's 2 flags                                                                                                                                   |
| Attack 1: criterion 2, the full suite with no flag                        | `pnpm test` on HEAD, Postgres through Testcontainers                                                                                                                                                                | held: 304 files, 7891 tests passed, 1 expected fail                                                                                                                                              |
| Attack 2: criterion 2, every walk step                                    | `pnpm test:browser` on HEAD, headless Chrome                                                                                                                                                                        | held: "The browser walk passed."                                                                                                                                                                 |
| Attack 3: the suites under the flags the next flip sets                   | `STILLSTATS_SUITE_FLAGS="$(jq -c . apps/api/flags/staging.json)" pnpm test apps/api apps/web apps/site`, both phone flags on                                                                                        | held: 183 files, 5667 tests passed                                                                                                                                                               |
| Attack 4: the tooling and eval suites against the removed names           | `pnpm test:tooling`, `pnpm test:evals`                                                                                                                                                                              | held: 10 files and 259 tests, 4 files and 133 tests                                                                                                                                              |
| Attack 5: criterion 1, a search for the flag's name                       | `git grep -l release_date_range_picker` on HEAD                                                                                                                                                                     | held: no match outside `docs/reviews/`, where 37 earlier review records and repros name it                                                                                                       |
| Attack 6: criterion 3, leftovers of the flag-off control                  | `node docs/reviews/stillstats-501/repro/flag-off-residue.mjs`                                                                                                                                                       | broke: 13 leftovers. See #1                                                                                                                                                                      |
| Attack 7: exports that lost their last importer                           | A shell scan of every export of 22 touched or neighbouring modules, counting other non-test files that name it on the base and on HEAD                                                                              | held: three exports (`BarStep`, `focusTargetDayIn`, `flagsOf`) lost their outside importer, and each is still used inside its own file                                                           |
| Attack 8: callers that rode the old default of "off"                      | `git grep` for every caller of the eight functions that dropped the parameter, then a Vitest probe of `screenRouteOf` in `apps/web/src/whats-new.ts`, the one caller that never passed the flag                     | held: 5 links, a "What's new" link to `last12months` or `last24months` on the list, Audience and a video now opens that window, `last365` stays, and a misspelt window falls back to the default |
| Attack 9: client settings that carry no flag, a stale `false`, or nothing | A Vitest probe rendering App on the list, Audience and a video's detail at `last12months` or `last24months`, with `flags` empty, with a stale `release_date_range_picker: false`, and with the settings read failed | held: 9 cases, the address keeps its window, the picker's field shows, the bar holds no select                                                                                                   |
| Attack 10: tests dropped beyond the flag-off control                      | Test titles of all 29 changed test files on the base and on HEAD, diffed                                                                                                                                            | held: every title that left names the select, the compact button, the flag's gate or the flag-off value; the rest were renamed without the flag clause                                           |
| Attack 11: the public repository rule                                     | `node scripts/check-private-terms.mjs` on the tree and with `--range origin/main..HEAD`                                                                                                                             | held: both exit 0                                                                                                                                                                                |
| Version skew, concurrency, failure paths, copy                            | Read against the code                                                                                                                                                                                               | cleared, one line each under Reviewed and Dismissed                                                                                                                                              |

**Overall:** The removal holds at runtime. The API, the web app, the full suite, the walk and the suites under staging's flag values all behave as the flag-on path did on the base, and no executed attack produced a wrong result for a user. One promise is short by its letter: criterion 3 says no flag-off path is left, and the draft model still works out three values for the select, the Popover and the compact button that are gone, two test helpers still fall back to a date range select that no screen renders, and five comment lines still describe the old control. That is one LOW finding and a follow-up, not a merge blocker.

## Confirmed Issues

### 1. Leftovers of the flag-off date range control remain after the removal — LOW

- **Location:** `apps/web/src/controls-bar.ts:193-220` and its doc comments at `:202-204`, `:223-225`, `:232-236`; `apps/web/src/card-change.test.ts:816-829`; `apps/web/src/video-player.test.ts:107-119`; `apps/web/src/fake-api.ts:1233-1236`; `apps/web/src/controls-bar.test.ts` (the expectations listed under Full surface).
- **Attribution:** Introduced, as dead code. On the base the flag-off branch of `ControlsBar.tsx` read all five members: `git show 754f6a22:apps/web/src/ControlsBar.tsx | grep -n 'rangeFieldsOf(kept'` prints line 254, `const { window, open, fields, applied, error } = rangeFieldsOf(kept, route, bounds)`. This branch deletes that reader (`git diff 754f6a22 -- apps/web/src/ControlsBar.tsx`) and leaves `DateRangePicker.tsx:276`, which takes `fields` and `error` alone. The two test helpers have carried both paths since stillstats#498 (`bf41d77b` stillstats#498 The date range picker, with Recent, Custom range and After publish; `b78bc72f` stillstats#498 review pass 1 finding standards 3: share the picker test helpers in fake-api). Their select half was live while the flag could be off, and this branch makes it unreachable. `video-player.test.ts` is not in the diff at all.
- **Real-world trigger:** None for a user: nothing here changes what the app draws or reads. LOW, capped: there is no user path. The cost is to the next reader, who finds a model that still answers for a select and a compact button, and test helpers that claim to handle "select or picker".

**Evidence**

```ts
// apps/web/src/controls-bar.ts:211-220
): RangeShown {
  const onView = draftOnViewOf(draft, route)
  const error = onView.error?.text ?? null
  const applied = route.window === 'custom' ? (route.range ?? null) : null
  if (!onView.typed) {
    return { window: route.window, open: false, fields: null, applied, error }
  }
  const fields = fieldDaysOf(onView, route, bounds)
  return { window: 'custom', open: true, fields, applied, error }
}
```

**Failure mode** — `node docs/reviews/stillstats-501/repro/flag-off-residue.mjs` on HEAD prints `RangeShown.window`, `RangeShown.open` and `RangeShown.applied` as "read by no source file", then two lines in each of `card-change.test.ts` and `video-player.test.ts` (the "(select or picker)" comment and the `No ${dateRangeLabel} select` throw), one in `fake-api.ts` ("false when the native select is rendered instead") and five comment lines in `controls-bar.ts` that name "the select" or "the compact button". It ends "13 leftover(s) of the flag-off date range control." and exits 1. The fallback in the two helpers cannot run: attack 9 and the suite's own `the controls bar renders the date range picker field instead of a native select` (`apps/web/src/date-range-picker.test.ts:71`) show that no screen puts a select in the bar's date range, so the lookup after `choosePickerWindow` can only reach its `throw`.

**Recommended fix** — Narrow the model to what the picker reads, and make the two helpers fail when the picker is missing, as `calendar-month-windows.test.ts:43-47` already does.

```diff
--- a/apps/web/src/controls-bar.ts
+++ b/apps/web/src/controls-bar.ts
 export interface RangeShown {
-  window: VideoWindow
-  open: boolean
   fields: CustomRange | null
-  applied: CustomRange | null
   error: string | null
 }
@@
   const onView = draftOnViewOf(draft, route)
   const error = onView.error?.text ?? null
-  const applied = route.window === 'custom' ? (route.range ?? null) : null
-  if (!onView.typed) {
-    return { window: route.window, open: false, fields: null, applied, error }
-  }
-  const fields = fieldDaysOf(onView, route, bounds)
-  return { window: 'custom', open: true, fields, applied, error }
+  if (!onView.typed) return { fields: null, error }
+  return { fields: fieldDaysOf(onView, route, bounds), error }
 }
```

```diff
--- a/apps/web/src/video-player.test.ts
+++ b/apps/web/src/video-player.test.ts
 async function chooseWindow(container: HTMLElement, value: string): Promise<void> {
-  if (await choosePickerWindow(container, value)) return
-  const select = [...container.querySelectorAll('label')]
-    .find((label) => label.firstChild?.textContent === dateRangeLabel)
-    ?.querySelector('select')
-  if (!select) throw new Error(`No ${dateRangeLabel} select`)
-  await act(async () => {
-    select.value = value
-    select.dispatchEvent(new Event('change', { bubbles: true }))
-  })
-  await settle()
+  if (!(await choosePickerWindow(container, value))) {
+    throw new Error(`Could not choose ${value} in ${dateRangeLabel} picker`)
+  }
 }
```

`card-change.test.ts:817-829` takes the same change, with its `rendered` guard kept: `if (!rendered || !(await choosePickerWindow(rendered.container, value))) throw new Error(...)`, the shape its own second helper has at `:1375-1377`.

**Remediation brief**

- **Design intent:** The date range has one control, `DateRangePicker`, which keeps its own open state and view. The draft model in `controls-bar.ts` holds only what the creator typed or picked for a custom range on the view it was typed for, and the error Apply answered. `rangeFieldsOf` answers the Calendar's days (`fields`, null while no draft is open) and that error. The window on show, whether the panel is open and the applied range all come from the route and the picker's own state, never from the draft.
- **Full surface:**
  - `apps/web/src/controls-bar.ts:193-199` (`RangeShown`) and `:207-220` (`rangeFieldsOf`): the diff above. `VideoWindow` stays imported, as `barWindowOptionsOf` and `windowPickedOf` use it; let `pnpm typecheck` and `pnpm lint` confirm.
  - `apps/web/src/controls-bar.ts:202-205`: the comment says what the select shows, whether the Popover is open and what the compact button shows. Rewrite it to the two members left: the Calendar's days while a draft is open on the view, and the error Apply answered.
  - `apps/web/src/controls-bar.ts:223-225` (`dismissedOf`): "so the select shows the window the route holds" becomes the picker's field. `:232-236` (`windowPickedOf`): "picks a window in the select, or presses the compact button" becomes a pick in the picker, and "which the select offers while the Popover is open" goes.
  - `apps/web/src/controls-bar.test.ts`: each `toEqual` and `toMatchObject` on `rangeFieldsOf(...)` drops `window`, `open` and `applied` (the expectations that start at lines 291, 305, 320, 390, 415, 428, 440, 451, 464, 472, 486, 505 and 539). Where `open` was the point of the check, hold the same state through `fields`: line 316, `.window).toBe('custom')`, and the `open: true` at lines 464 and 472 become a check that `fields` is not null, and an `open: false` becomes `fields: null` where the object does not already say so. Keep each test: what it holds about `fields` and `error` is the picker's behaviour.
  - `apps/web/src/card-change.test.ts:816-829` and `apps/web/src/video-player.test.ts:107-119`: the helper change above, and the comment loses "(select or picker)". Drop the `act` and `settle` imports only where nothing else in the file uses them.
  - `apps/web/src/fake-api.ts:1233-1236`: the doc comment of `choosePickerWindow` says it answers false "when the native select is rendered instead". It answers false when the picker's field is not on the page.
- **Must preserve:** `DateRangePicker.tsx:276` reads `fields` and `error`, and `fields` stays null until Custom range opens, then holds the days on screen under the days picked. An error stays keyed to its view (`draftOnViewOf`). The suites that pin this: `apps/web/src/controls-bar.test.ts` (the draft model), `apps/web/src/date-range-picker.test.ts`, `apps/web/src/custom-range-focus.test.ts`, the `the custom range Calendar in the picker` block of `apps/web/src/app.test.ts`, `apps/web/src/card-change.test.ts` and `apps/web/src/video-player.test.ts`. Dropping `window`, `open` and `applied` from the answer is intended: each served a control this ticket removed, and each is derivable from the route.
- **Do not touch:** `choose` in `apps/web/src/app.test.ts:388-396` keeps its select path, which Currency and Videos per page use; for Date range it already goes through the picker. The `withFlags({}, ...)` wrappers in `apps/site/test/screenshot/browser-walk.ts` set no flag now but still restore the viewport, let held reads go and reload the page after their step (see the dismissal below). The "Popover" in the comments at `controls-bar.ts:265-266` and `CustomRangeCalendar.tsx:39` is still true, since the picker's desktop panel is a Popover.
- **Proof:** `node docs/reviews/stillstats-501/repro/flag-off-residue.mjs` from the repo root exits 1 with 13 leftovers on HEAD and must exit 0 after. Then `pnpm typecheck` and `pnpm test apps/web` stay green.

## Reviewed and Dismissed

- held: the full suite on HEAD with no flag, 304 files and 7891 tests passed with 1 expected fail (`pnpm test`).
- held: the browser walk on HEAD passed in headless Chrome (`pnpm test:browser`).
- held: the API, web and site suites under staging's flag values, both phone flags on, 183 files and 5667 tests passed, so the tests this branch rewrote do not break under the values the next flip sets.
- held: the tooling and eval suites, 259 and 133 tests passed, so no grader or lint fixture leaned on a removed name.
- held: `git grep` for `release_date_range_picker` finds nothing outside `docs/reviews/`. The 37 files there are earlier review records and their repros, which the review doc format keeps as the audit trail, as earlier flag removals left them.
- held: no export was orphaned. Of the exports of 22 modules, `BarStep`, `focusTargetDayIn` and `flagsOf` lost their last outside importer, and each still has a use in its own file.
- held: a "What's new" screen link with `last12months` or `last24months` now opens that window on all three screens. On the base `screenRouteOf` never passed the flag, so such a link fell back to the default window even with the flag on; the branch fixes that in passing.
- held: App keeps a `last12months` or `last24months` address and draws the picker with client settings that carry no flag, a stale `false` for the removed flag, or a failed settings read, on the list, Audience and a video's detail.
- held: every test title that left the 29 changed test files names the select, the compact button, the flag's gate or its off value. No test of the picker's own behaviour was dropped.
- held: `scripts/check-private-terms.mjs` passes on the tree and on `origin/main..HEAD`, the commit's message and author included.
- cleared: `apps/api/src/app.ts:402-407`, `apps/api/src/routes/*.ts` and `apps/api/src/channel-summary.ts:161-173`, the API reads no flag any more, and each route takes the code the flag-on value took on the base, so no timing, retry or failed read can pick a different branch.
- cleared: `apps/web/src/route.ts:725-768`, `readAddress` takes no argument and the `popstate` effect has no dependency left, the same listener the flag-on value kept for the life of the page.
- cleared: `apps/web/src/client-settings.ts:9-18` and `docs/deploy.md:64`, an older bundle cannot read the new settings, since the settings ride in the same HTML that names the bundle, and a rollback puts back the older image with its own values file.
- cleared: `apps/api/src/flag-values.ts:28-56`, a values file that names a flag the registry lacks stops the API at start, and both files and the registry lose the flag in the same commit (`pnpm --silent flags check` exits 0).
- cleared: `apps/site/test/screenshot/browser-walk.ts:8027-8040`, the `withFlags({}, ...)` wrappers set no flag but still run the cleanup their steps rely on, so they are not dead.
- cleared: `apps/web/src/app.css:1670`, the branch changes one CSS comment and no copy, label or rule, so no truncation attack reaches it.

## Verdict

No proven break at runtime. Zero CRITICAL, HIGH or MEDIUM findings, and no merge blocker. One LOW follow-up: criterion 3 of stillstats#501 is short by its letter while the draft model, two test helpers and five comment lines still carry the flag-off control (#1).
