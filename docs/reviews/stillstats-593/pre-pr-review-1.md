# Pre-PR review: stillstats#593 Phone video list column notes merge into About these numbers

**Branch:** `stillstats-593-phone-column-notes` vs `origin/main` (merge-base `3df938982e08d8b2ffc769374021f8923aaf9648`, Merge pull request #592 from nick-vogel/stillstats-501-remove-picker-flag)  
**Reviewed at:** HEAD `7e210704def04203e9cb2e3d6cbc05687aee5785` (stillstats#593 Merge phone video list column notes into About these numbers) + 0 uncommitted files, 0 untracked files, 5 files total, +482 / −81  
**Reviewed against:** [stillstats#593](https://github.com/nick-vogel/stillstats/issues/593) (parent #568), `AGENTS.md`, `.claude/rules/`, the global rules and reviewer rubric. No plan or spec doc names this issue, and no earlier review exists for it (`--fresh`).  
**Date:** 2026-12-21  
**Reviewer:** 1 code-review agent + 1 base-oracle agent + verify pass (Claude)

The diff covers `apps/web/src/phone-video-list.ts` (+14/−6), `apps/web/src/PhoneVideoList.tsx` (+4/−6), `apps/web/src/phone-video-list-helpers.test.ts` (+105/−13), `apps/web/src/phone-video-list.test.ts` (+214/−56) and `apps/site/test/screenshot/browser-walk.ts` (+147/−2).

## What was verified and how

| Check                               | Method                                                                                                                                                                                                                | Result                                                                                                                                                                                                 |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Checkout and scope                  | `git fetch`, merge-base with `origin/main`, `git status --porcelain`, `git cat-file -t` on both SHAs                                                                                                                  | Clean tree, one commit, five files                                                                                                                                                                     |
| Lint                                | `pnpm lint`; `pnpm exec biome check` on the five files                                                                                                                                                                | Exit 0. The four warnings in the changed files sit at `browser-walk.ts:9750-9926`, outside the diff                                                                                                    |
| Type check                          | `pnpm typecheck`                                                                                                                                                                                                      | Exit 0                                                                                                                                                                                                 |
| Private terms                       | `pnpm check:private --range origin/main..HEAD`, with the local list                                                                                                                                                   | Exit 0                                                                                                                                                                                                 |
| Em-dashes                           | `git diff 3df93898 \| grep` for U+2014 on added lines                                                                                                                                                                 | None                                                                                                                                                                                                   |
| Changed suites at HEAD              | Vitest, repo config with the Postgres `globalSetup` emptied, on both changed test files                                                                                                                               | 45 of 45 pass in 6.1s                                                                                                                                                                                  |
| Web app suite                       | Same config over `apps/web`                                                                                                                                                                                           | 3985 of 3988 pass. The 3 failures are in `apps/web/test/web.test.ts` ("No test database for the Vitest worker"), which needs the Postgres setup this run left out. The branch does not touch that file |
| First-load budget (AC 5)            | `apps/web/test/initial-javascript.test.ts`, plus `heading-notes.test.ts`                                                                                                                                              | 73 of 73 pass                                                                                                                                                                                          |
| Base oracle                         | Scratch worktree at `3df93898` with the branch's two test files copied in. The helper file ran against a stub that returns the old per-note notes                                                                     | All 3 new helper tests red. 5 of the 6 new or rewritten component tests red. "from 40rem up and with release_phone_controls off…" green at base (finding 3)                                            |
| Dedupe guard                        | HEAD's `phone-video-list.ts` copied to base with the `includes` guard removed                                                                                                                                         | Only "does not repeat identical note text across columns" goes red, so it is the guard's only test (finding 1)                                                                                         |
| Dedupe reachability                 | Traced `VideoList.tsx:924-939` (`sourcesShown: grouped`), `phoneColumnsOf` (`phone-video-list.ts:49-61`), `shownOf` (`video-list.ts:695-696`), `otherSourcesNoteOf` and `storedHistoryNoteOf` (`card-notes.ts:38-62`) | No production state gives two columns the same text (finding 1)                                                                                                                                        |
| Rename surface                      | `git grep phoneListNotesOf`, `git grep video-list-phone-notes`                                                                                                                                                        | No caller of the old name is left. The wrapper class is used at `PhoneVideoList.tsx:218`, `app.css:2154` and one test assertion                                                                        |
| Per-note names at phone widths      | Read the browser-walk toggletip checks (around 9879, 13406, 13505-13615, 13714) and `Toggletip.tsx`                                                                                                                   | Those checks all run under `withFlags({})`, and nothing tracks a toggletip by name                                                                                                                     |
| Browser walk (AC 1, 3, 4 in Chrome) | Not run: `pnpm test:browser` needs the full local stack                                                                                                                                                               | Not run. See A                                                                                                                                                                                         |
| Postgres-backed suites              | Not run: this review started no infrastructure                                                                                                                                                                        | Not run. The branch touches no API or database code                                                                                                                                                    |

**Overall:** The merge does what the issue asks. One "About these numbers" button holds the column notes in column order through `sectionNoteOf`, as the stillstats#482 headings do, and the desktop and flag-off paths are untouched. Every new test but one goes red at base. Three LOW findings: a text dedupe the issue did not ask for, whose only test feeds a state production cannot reach; a toggletip test that departs from the repo's table-driven precedent; and a new "unchanged" test that passes at base and repeats existing coverage. None blocks the PR.

## Approach decisions

- Merging the phone list's notes: `sectionNoteOf(texts)` over every shown column's note texts, in column order, mirroring `TopBarsSection.tsx:31` (stillstats#482). No dedupe, as there (finding 1).
- Testing that an "About these numbers" toggletip opens and closes like the others: the two `test.for` tables in `heading-notes.test.ts:699-752` (opens on a press or Enter with focus inside; closes on Escape, a press outside, or a second press with focus back on its button) (finding 2).

## Confirmed Issues

### 1. Merged note drops repeated texts, a guard the issue did not ask for, tested only through a state production cannot reach — LOW

- **Location:** `apps/web/src/phone-video-list.ts:96-113`, `apps/web/src/phone-video-list-helpers.test.ts:304-320`
- **Attribution:** Introduced. `git show 3df93898:apps/web/src/phone-video-list.ts` has `phoneListNotesOf` push each note whole, with no text comparison.
- **Real-world trigger:** None. No writer produces two columns with the same note text (traced below). LOW: the input is manufactured.

**Evidence**

```ts
  for (const column of shownColumns) {
    const { note } = listHeadingOf(column, headingNotes)
    if (!note) continue
    for (const text of note.texts) {
      if (!texts.includes(text)) texts.push(text)
    }
  }
  return sectionNoteOf(texts)
```
The test builds columns with `sources: true` (Other shown) and passes `sourcesShown: false`:

```ts
    const withSources = phoneColumnsOf(fullSwitches, { window: 'last28', history: false, sources: true }, '-publishedAt')
    expect(phoneListNoteOf(withSources, { otherSources: true, sourcesShown: false, history: null })).toEqual(...)
```

**Failure mode:** Only two pairs of notes could share text. The first pair is the Revenue column's note (needs `!sourcesShown`) and the Other column's note (needs an Other column). The second pair is two history notes (Impressions, and CTR when `!impressionsShown`). `VideoList.tsx:933` sets `sourcesShown: grouped`, and `grouped` is true exactly when the desktop shown columns hold a source column. `phoneColumnsOf` runs the same `shownOf` over the same switches and conditions, and filters only `narrowOnly` columns. Those are only `optional: 'views'` columns (`video-list.ts:696`), and the source columns are `optional: 'revenue'`. So the Other column shows on the phone exactly when `sourcesShown` is true, and Revenue never carries the note beside it. `impressionsShown` comes from the same shown columns, so CTR never carries the history note beside Impressions. The guard never fires in production, and its test pins a contract for an impossible input. The issue asks for "every column note's texts in column order", and no other `sectionNoteOf` caller dedupes. The JSDoc at `:96-98` also says "every shown column note's texts" while the code drops repeats. Proof: with the guard removed (HEAD's file on base), only this test goes red, and the received texts hold the other sources note twice.

**Recommended fix**

```diff
   for (const column of shownColumns) {
     const { note } = listHeadingOf(column, headingNotes)
-    if (!note) continue
-    for (const text of note.texts) {
-      if (!texts.includes(text)) texts.push(text)
-    }
+    if (note) texts.push(...note.texts)
   }
   return sectionNoteOf(texts)
```
Delete the test `phoneListNoteOf does not repeat identical note text across columns (stillstats#593)` (`phone-video-list-helpers.test.ts:304-320`).

**Remediation brief**

- **Design intent:** A column heading holds at most one note (`listHeadingOf`). `otherSourcesNoteOf` and `storedHistoryNoteOf` each place their note in one heading at a time, by design ("So the note is in one heading at a time", `card-notes.ts:50-51`). The phone list's merged note is the concatenation of those notes' texts in column order, under `sectionNoteName`, built by `sectionNoteOf` as the stillstats#482 headings build theirs.
- **Full surface:** `apps/web/src/phone-video-list.ts:105-110` (the loop); `apps/web/src/phone-video-list-helpers.test.ts:304-320` (the test to delete). The JSDoc at `phone-video-list.ts:96-98` becomes accurate with the guard gone, so it needs no edit.
- **Must preserve:** Column order of texts; `null` when no column has a note (`sectionNoteOf` with an empty list); the tests at `phone-video-list-helpers.test.ts:202-302` and the stillstats#593 tests in `phone-video-list.test.ts` (lines 536-762), all of which use reachable inputs.
- **Do not touch:** `sectionNoteOf` in `card-notes.ts:74-76`; `listHeadingOf` in `video-list.ts:756-769`; the 4-case render test at `phone-video-list.test.ts:627` (see Dismissed).
- **Failure of the fix:** If a later change ever let two headings hold the same text, the merged note would show it twice, and `Toggletip.tsx` keys paragraphs by text, so React would warn. The backstop is the `card-notes.ts` invariant above. A change that breaks it breaks the desktop headings as well, where the duplicate would show.
- **Proof:** `pnpm exec vitest run apps/web/src/phone-video-list-helpers.test.ts apps/web/src/phone-video-list.test.ts` passes, and `git grep -n "texts.includes" apps/web/src/phone-video-list.ts` finds nothing.

### 2. The toggletip behaviour test departs from the repo's table-driven precedent and states five rules in one test — LOW

- **Location:** `apps/web/src/phone-video-list.test.ts:720-762`
- **Attribution:** Introduced (added in `7e210704`).
- **Real-world trigger:** None for users. This concerns test maintenance: a failure in step 4 hides steps 5 and 6, and the repo now holds two shapes for one check. LOW.

**Evidence**

```ts
  test('About these numbers toggletip opens on press or Enter and closes on Escape, press outside or second press with focus restored (stillstats#593)', async () => {
    ...
    await click(button)          // opens, focus inside
    await press('Escape')        // closes, focus back
    await pressEnter()           // opens
    await pressOutside()         // closes, focus back
    await click(button); await click(button)  // second press closes
```
The precedent, `heading-notes.test.ts:699-752`, checks the same behaviour for the other "About these numbers" toggletips through two `test.for` tables, one test per way of opening and one per way of closing.

**Failure mode:** AC 3 asks that this button behave "as the other About these numbers toggletips do". The repo states that rule as one test per opening and per closing (nearest-in-repo-precedent, tests-state-a-rule). This test chains all five in one body, so the first failure masks the rest, and the next author has two shapes to choose from.

**Recommended fix:** Replace the single test with two `test.for` tables in the same `describe`, shaped like `heading-notes.test.ts:699-752`. The opening table has rows `'a press'` (`click(button)`) and `'Enter'` (`button.focus()` inside `act`, then `pressEnter()`). It asserts `openToggletips().map(({ name }) => name)` equals `[sectionNoteName]`, `aria-expanded` is `'true'`, and the dialog contains `document.activeElement`. The closing table has rows `'Escape'` (`press('Escape')`), `'a press outside it'` (`pressOutside`) and `'a second press on its button'` (`click(button)`). Each row opens with `click(button)` first, then asserts `openToggletips()` is `[]`, `aria-expanded` is `'false'`, and `document.activeElement` is the button. Each row renders with `readerLocale('en-US')`, `setViewport({ width: 375, height: 812 })`, `phoneApi(true, { paid: true })`, `renderApp('?window=last28')` and `waitForPhoneList(videoListSection())`, as the current test does.

**Remediation brief**

- **Design intent:** `Toggletip.tsx` is the one toggletip component. The suite checks each place's button against the same opening and closing rules, one rule per test, so a failure names the rule that broke.
- **Full surface:** `apps/web/src/phone-video-list.test.ts:720-762` only. The imports `press`, `pressEnter` and `pressOutside` from `./toggletip-presses.ts` stay.
- **Must preserve:** Every assertion the current test makes (the opening name and `aria-expanded`, focus inside the dialog, three closings each with focus restored and `aria-expanded="false"`). The `afterEach` at `phone-video-list.test.ts:29-37` resets the viewport and unmounts.
- **Do not touch:** `heading-notes.test.ts`. Moving the phone case into its `places` table would need `phoneApi` and `setViewport` from this file, so the tables stay local.
- **Proof:** `pnpm exec vitest run apps/web/src/phone-video-list.test.ts` passes with five tests where there was one. Turning the `Escape` row red (temporarily skip `press('Escape')`) fails only that row.

### 3. A new "unchanged" test passes at base and repeats coverage the suite and the walk already hold — LOW

- **Location:** `apps/web/src/phone-video-list.test.ts:764-790`
- **Attribution:** Introduced (added in `7e210704`).
- **Real-world trigger:** None for users. It costs four full app renders on every run and claims coverage it does not add. LOW.

**Evidence**

```ts
  test('from 40rem up and with release_phone_controls off, video list column heading notes stay unchanged (stillstats#593)', async () => {
    for (const [flagOn, size, sources] of [
      [true, { width: 640, height: 900 }, false],
      [true, { width: 1440, height: 900 }, true],
      [false, { width: 375, height: 812 }, false],
      [false, { width: 320, height: 568 }, true],
    ] as const) {
```

**Failure mode:** The base oracle ran it unchanged at `3df93898`, and it passed (tests-can-go-red: a new test that passes against the code from before the change). It is a preservation test with nothing new to preserve. The branch changes only `PhoneVideoList.tsx` and `phone-video-list.ts`, and the existing test `release_phone_controls applies below 40rem alone and leaves 40rem up and flag-off unchanged` (`phone-video-list.test.ts:461`) already proves that neither renders at these sizes and flag states (the table renders, no `.video-list-phone-rows`). `heading-notes.test.ts:162-494` pins which heading holds which note in that table. In real Chrome, the branch's own browser-walk change (`browser-walk.ts:10611-10636`) compares the heading note buttons with the flag on and off, and checks the flag-off phone widths.

**Recommended fix:** Delete the test at `phone-video-list.test.ts:764-790`. Then drop the imports it alone uses: `cardNoteNames` and `otherSourcesHeading` from `./card-notes.ts` (keep `sectionNoteName`). Check each with `git grep -n` in the file first.

**Remediation brief**

- **Design intent:** Below 40rem with the flag on, `VideoList` lazily renders `PhoneVideoList` in place of the table. Otherwise the table renders, and its headings hold the notes (`VideoList.tsx:924-946`). The branch changed only the phone path.
- **Full surface:** `apps/web/src/phone-video-list.test.ts:764-790` and the import line at `:12`.
- **Must preserve:** `phone-video-list.test.ts:461` (the flag and size matrix), `heading-notes.test.ts` (desktop heading notes), and the browser-walk checks at `browser-walk.ts:10611-10636`, which this deletion leans on as the AC 4 proof.
- **Do not touch:** The `[375, 812], [320, 568]` `test.each` at `phone-video-list.test.ts:536-539` (see Dismissed).
- **Proof:** `pnpm exec vitest run apps/web/src/phone-video-list.test.ts apps/web/src/heading-notes.test.ts` passes, and `pnpm typecheck` passes with the unused imports gone.

## Needs Further Investigation

### A. The browser-walk changes have not been seen to run

The new walk block (`browser-walk.ts:14041-14175`) and the modified check (`browser-walk.ts:10563-10636`) are the only real-Chrome proof of AC 1, 3 and 4 at 375 and 320. On reading, the selectors exist (`.video-list-phone-toolbar` at `PhoneVideoList.tsx:208`, `.video-list-rows` at `VideoList.tsx:958`). The block restores preferences, focus emulation and device metrics in `finally`, and `revenueColumn` is a real preference (`packages/api-types/src/preferences.ts:88`). To confirm, run `pnpm test:browser` on the local stack and check that the walk named `state: phone video list Sort by merges column notes into one About these numbers toggletip at 375 and 320 (stillstats#593)` and the stillstats#573 table-unchanged walk pass. The two-paragraph check assumes the sample channel's saved layout shows Impressions or CTR with revenue reported. If an earlier walk leaves a different layout, the walk fails loudly rather than passing silently.

## Reviewed and Dismissed

- Expected history text computed with `historyNewestNoteOf` in the component tests (`phone-video-list.test.ts:553`, `611`, `635`). The unit under test is the merge and its rendering, and the tests hardcode the history days the fake API serves, so the wiring is checked independently. The formatter's wording has its own test (`history.test.ts:101-102`). This is not an identity.
- The 4-case render test at `phone-video-list.test.ts:627` repeating the helper tests. It checks wiring from the real API answer (revenue reported, consent, sources shown) to the rendered button at the render seam, which the helper tests cannot see. Keep it.
- The `[375, 812], [320, 568]` `test.each` at `phone-video-list.test.ts:536-539` running one code path twice in happy-dom. The same file already parameterizes 375 and 320 this way (`:147-148`), so it follows the nearest precedent, and the Limits header (`:2-7`) defers layout to the walk.
- Rename completeness. `phoneListNotesOf` has no remaining reference outside old review docs.
- Old per-note names ("About the stored history", "About this revenue", "About other sources") still needed elsewhere. They stay unchanged in `card-notes.ts` for the desktop headings and summary cards, and no phone-width check or tracking used them.
- First-load budget. `initial-javascript.test.ts` passes. `phone-video-list.ts` loads lazily with `PhoneVideoList`, and `card-notes.ts` was already a dependency.
- `on.noteButtons.includes(sectionNoteName)` beside the on/off equality at `browser-walk.ts:10616`. It is not redundant: it catches the case where both states wrongly hold the merged button.

## Minor / nits

- `.video-list-phone-notes` (`app.css:2154-2161`) keeps `display: inline-flex; gap: 0.25rem`, which spaced several buttons and now spaces one. It is harmless. The `position: relative; z-index: 0` stacking still matters.
- The flag-off phone check at `browser-walk.ts:10628-10634` requires `noteButtons.length > 0` but not the expected list (history, then revenue). It is weaker than it could be, but the on/off desktop comparison and `heading-notes.test.ts` pin the list.

## Test quality

Tests added or rewritten: 9 (3 helper, 6 component, counting the `test.each` as one) plus one browser walk block. Green at `$BASE`: 1, "from 40rem up and with release_phone_controls off…" (finding 3: delete). Red at base only on its own guard, with the base stub unable to reach its assertions: 1, the toggletip behaviour test, which is fine as an acceptance check (its shape is finding 2). Tautology shapes found: none. The expected texts are hardcoded or come from a separately tested collaborator. No test mocks the unit, makes only call-shaped assertions, or uses a snapshot. Removal tests: none. Each `toBeNull` sits beside a positive assertion. The dedupe test goes red without its guard, but it pins an unreachable input (finding 1: delete with the guard).

## Before opening the PR

- **CI readiness:** Lint, type check and private terms pass. The changed suites, the web app suite (apart from the three Postgres-backed tests left out here) and the first-load budget pass. The browser walk was not run (A).
- **Commit hygiene:** One commit, clean tree. Commit this doc as `stillstats#593 pre-PR review 1`.
- **Likely reviewer asks:** A screenshot or the walk's output at 375 and 320 with the merged toggletip open. The issue's own note asks whether the history and revenue texts read clearly with no column heading above them. The texts are unchanged, and any lead-in is a new string for Nick's approval.

## Verdict

**Ready to open the PR, with follow-ups.** No finding is MEDIUM or higher, and the three LOW findings are small test and logic tidy-ups that `/pr-review-remediate` can take before or after the PR opens. The gate that matters before merge is A: see the stillstats#593 walk pass in `pnpm test:browser`.
