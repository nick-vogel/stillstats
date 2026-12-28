# Pre-PR review: stillstats#800 Remove the unneeded lines in the web app tests

**Branch:** `stillstats-800-web-test-lines` vs `origin/main` (merge-base `0c0b1116`, "Merge pull request #812 from nick-vogel/stillstats-804-scopes-and-refund")
**Reviewed at:** HEAD `494b9d58` (Merge remote-tracking branch 'origin/main' into stillstats-800-web-test-lines, carrying `4937f3fa`, "stillstats#800 remove the unneeded lines in the web app tests") + 0 files with uncommitted changes, 102 files total, +1,184 / −4,570 (net −3,386 lines)
**Reviewed against:** issue `nick-vogel/stillstats#800` and parent epic `nick-vogel/stillstats#793` (read via `gh`), `AGENTS.md`, the global rules in `~/.claude/rules/` and `~/.claude/docs/review/rules/`, and the repo rules in `.claude/rules/` (`public-repository.md`, `testing.md`, `row-level-security-tests.md`, `youtube-test-limits.md`). Fresh whole-branch review (`--fresh`).
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check                                                                                    | Method                                                                                                                                                                                                                                                 | Result                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint                                                                                     | `pnpm lint` (`biome check . && node lint/test-limits.mjs`)                                                                                                                                                                                             | green (exit 0; 0 errors, 0 `test-limits` violations; pre-existing warnings elsewhere in repo)                                                                                                                                                                          |
| Typecheck                                                                                | `pnpm typecheck` (`pnpm -r typecheck`)                                                                                                                                                                                                                 | green (exit 0 across all 19 workspace projects, including `apps/web` `tsconfig.json` and `test/tsconfig.json`)                                                                                                                                                         |
| Build                                                                                    | `pnpm build` (`pnpm -r build`)                                                                                                                                                                                                                         | green (exit 0 across all 19 workspace projects, including `apps/web` Vite production bundle)                                                                                                                                                                           |
| Public-repository privacy check                                                          | `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                | green (exit 0 for both)                                                                                                                                                                                                                                                |
| Web app test suite                                                                       | `pnpm vitest run apps/web`                                                                                                                                                                                                                             | green: 144 files passed, 4,351 passed                                                                                                                                                                                                                                  |
| Tooling suite                                                                            | `pnpm test:tooling`                                                                                                                                                                                                                                    | green: 11 files passed, 300 passed                                                                                                                                                                                                                                     |
| Non-web app/package suites, evals, browser walk (`pnpm test:evals`, `pnpm test:browser`) | Not run: all 102 changed files are under `apps/web/src/` and `apps/web/test/` (tests, fixtures, and test helpers only; zero production code files touched)                                                                                             | not run                                                                                                                                                                                                                                                                |
| Full `$BASE` checkout oracle (Phase 4.5)                                                 | Not run as a full base checkout (`git worktree add` stays out of non-Claude runs); verified the branch's 7 test-bug fixes and deleted-test coverage via `--no-fsModuleCache` in-memory Vite mutation harnesses against real Vitest                     | confirmed red-to-green on bug fixes (including `preferencesAfterRead` mutation surviving `$BASE`'s `api.hold('GET /api/me/preferences')` and failing HEAD's `{ answerAt: 'request' }`), plus Finding 1 survival                                                        |
| Finding 1 proof (`phoneRowDisclosureNameOf` em-dash guard)                               | `node docs/reviews/stillstats-800/repro/phone-disclosure-emdash.mjs` (mutates `apps/web/src/phone-video-list.ts:35` in memory to insert `\u2014` and runs `phone-video-list-helpers.test.ts` and `phone-video-list.test.ts` with `--no-fsModuleCache`) | red at HEAD (exit 1): em-dash mutation survived both test files                                                                                                                                                                                                        |
| Finding 2 proof (`// Limits:` header edits)                                              | `git diff 0c0b1116 -- apps/web/src/video-step.test.ts apps/web/src/video-list.test.ts` cross-checked against `apps/web/src/app-paging.test.ts:712-1065` and `apps/web/src/Thumbnail.tsx:46`                                                            | confirmed: `video-step.test.ts` had zero test changes yet rewrote its `// Limits:` header with an inaccurate claim about adjacent-page reads; `video-list.test.ts` dropped real untested limits (thumbnail `onError`, placeholder heights, narrow-only CSS visibility) |
| Finding 3 proof (`chunkGateOf()` initial state)                                          | Node check importing `chunkGateOf` from `apps/web/src/chunk-gate.ts` and testing `isPending()` alongside `promise()` before `reset()`                                                                                                                  | red at HEAD (exit 1): `{ isPending: true, promiseAlreadyResolved: true }`                                                                                                                                                                                              |
| `built-css.ts` `oklch` coverage after dropping shadcn colour list                        | Node check calling `coloursOutsideTokens` on `oklch(0.205 0 0)`, `oklch(20.5% 0 0)`, `oklch(1 0 0 / 10%)`, `oklch(1 0 0)` outside tokens                                                                                                               | held: all 4 rejected by `coloursOutsideTokens`                                                                                                                                                                                                                         |

**Overall:** The −3,386 net line cleanup across 102 test and test-helper files in `apps/web` is remarkably disciplined: every production module stays untouched, lint/typecheck/build/privacy checks and all 144 web test files (4,351 tests) pass, and mutation checks confirmed that the branch's 7 test-bug fixes now catch real regressions (most notably `app-video.test.ts:701` with `{ answerAt: 'request' }`, which previously passed even when a stale preferences read clobbered a local theme change). Two branch-introduced **MEDIUM** defects block the PR: deleting `phoneRowDisclosureNameOf includes the video title verbatim with no em-dash` leaves the phone row disclosure's no-em-dash copy rule with zero failing tests, and unrequested edits to `// Limits:` headers in `video-step.test.ts` and `video-list.test.ts` break issue #800's rule that `// Limits:` headers stay as they are while introducing an inaccurate claim and dropping real happy-dom limits. Two **LOW** items (`chunkGateOf()`'s pre-`reset()` state and two single-element `test.each` tables in `date-range-picker.test.ts`) are quick cleanups. Zero CRITICAL or HIGH defects were found.

## Approach decisions

- Em-dash copy guards in `apps/web` stay as explicit `not.toContain('\u2014')` assertions (matching `settings.test.ts`, `upgrade.test.ts`, and `retention-comparison.test.ts`, per `tests-state-a-rule`). For `phoneRowDisclosureNameOf`, asserting on the rendered `aria-label` in `phone-video-list.test.ts:233-245` covers both the helper and its wiring in `PhoneVideoList.tsx:115` without reviving a separate unit test.
- `// Limits:` headers stay untouched unless the branch actually removed the test behaviour the header described (`client-settings.test.ts:2-4`, `settings.test.ts:1-2`, and `apps/web/test/web.test.ts:16-18` stay updated; `video-step.test.ts` and `video-list.test.ts` revert to `$BASE`).

## Confirmed Issues

### 1. Deleting the `phoneRowDisclosureNameOf` em-dash test leaves the phone row disclosure's no-em-dash rule unguarded — MEDIUM

- **Location:** `apps/web/src/phone-video-list-helpers.test.ts:193-196` and `apps/web/src/phone-video-list.test.ts:233-245` (guarding `apps/web/src/phone-video-list.ts:34-36` and `apps/web/src/PhoneVideoList.tsx:115`)
- **Attribution:** introduced in `4937f3fa` (`stillstats#800 remove the unneeded lines in the web app tests`). `git show 0c0b1116:apps/web/src/phone-video-list-helpers.test.ts` shows `phoneRowDisclosureNameOf includes the video title verbatim with no em-dash` at lines 196–200; `git log --oneline --reverse -S'phoneRowDisclosureNameOf includes the video title verbatim with no em-dash' 0c0b1116..HEAD` names only `4937f3fa`.
- **Real-world trigger:** Issue #800 explicitly requires: "A test goes only when another test still fails for the same regression, or when `.claude/rules/testing.md` says it should not exist." Under `tests-state-a-rule`, no-em-dash guards are rules over copy (not copy tests) and must be kept. `phoneRowDisclosureNameOf` (`apps/web/src/phone-video-list.ts:34-36`) builds the spoken `aria-label` of every phone video row's disclosure button (`PhoneVideoList.tsx:115`). No other test in the repository checks that `phoneRowDisclosureNameOf` or `.video-list-phone-disclosure`'s `aria-label` contains no em-dash (`\u2014`).

**Evidence**

```ts
// apps/web/src/phone-video-list.ts:34-36
export function phoneRowDisclosureNameOf(title: string): string {
  return `More figures for ${title}`
}

// apps/web/src/phone-video-list.test.ts:233-245
  test('a row disclosure is named by the video title', async () => {
    const list = await openPhoneList('?window=last28&sort=-engagedViews')
    ...
    expect(title).toBeTruthy()
    expect(disclosure?.getAttribute('aria-label')).toContain(title)
  })
```

**Failure mode**

Running `node docs/reviews/stillstats-800/repro/phone-disclosure-emdash.mjs` mutates `apps/web/src/phone-video-list.ts:35` in memory to return `` `More figures \u2014 ${title}` `` and runs both `apps/web/src/phone-video-list-helpers.test.ts` and `apps/web/src/phone-video-list.test.ts` with `--no-fsModuleCache`. Every test in both files passes (mutation survives; repro exits 1).

**Recommended fix**

Assert the no-em-dash rule on the rendered disclosure button's `aria-label` in `apps/web/src/phone-video-list.test.ts:233-245` so both `phoneRowDisclosureNameOf` and its `PhoneVideoList.tsx:115` wiring stay guarded without re-adding a separate unit test:

```diff
--- a/apps/web/src/phone-video-list.test.ts
+++ b/apps/web/src/phone-video-list.test.ts
@@ -230,7 +230,7 @@ describe('phone video list rows behind release_phone_controls (stillstats#573)',
     expect(liveSortNoticeIn(list)).toBe('Engaged views, highest first')
   })
 
-  test('a row disclosure is named by the video title', async () => {
+  test('a row disclosure is named by the video title, with no em-dash', async () => {
     const list = await openPhoneList('?window=last28&sort=-engagedViews')
 
     const firstRow = list.querySelector<HTMLLIElement>('.video-list-phone-row')
@@ -242,6 +242,7 @@ describe('phone video list rows behind release_phone_controls (stillstats#573)',
     )
     expect(title).toBeTruthy()
     expect(disclosure?.getAttribute('aria-label')).toContain(title)
+    expect(disclosure?.getAttribute('aria-label')).not.toContain('\u2014')
   })
 
   test('a row disclosure expands and collapses the remaining figures, naming them in aria-controls while they show, and sends no event', async () => {
```

**Remediation brief**

- **Design intent:** `phoneRowDisclosureNameOf` (`apps/web/src/phone-video-list.ts:34-36`) formats the accessible name for `.video-list-phone-disclosure` in `apps/web/src/PhoneVideoList.tsx:115`. Shipped UI strings must never contain em-dashes (`\u2014`), and the suite defends that rule across copy modules (`settings.test.ts`, `upgrade.test.ts`, `retention-comparison.test.ts`).
- **Full surface:** `apps/web/src/phone-video-list.test.ts:233-245` (the sole rendered assertion on `.video-list-phone-disclosure`'s `aria-label`). `apps/web/src/phone-video-list.ts:34-36` and `apps/web/src/PhoneVideoList.tsx:115` are unchanged.
- **Must preserve:** Existing assertions in `apps/web/src/phone-video-list.test.ts` (including `expect(title).toBeTruthy()` and `expect(disclosure?.getAttribute('aria-label')).toContain(title)`); `fakeVideo.title` in `apps/web/src/fake-api.ts` must remain em-dash-free so the assertion tests the label prefix rather than fixture text.
- **Do not touch:** `apps/web/src/phone-video-list-helpers.test.ts` (keeping the deleted unit test gone preserves the line reduction once `phone-video-list.test.ts` guards the rule).
- **Proof:** `node docs/reviews/stillstats-800/repro/phone-disclosure-emdash.mjs` (exits 1 before the fix; must exit 0 after) and `pnpm vitest run apps/web/src/phone-video-list.test.ts apps/web/src/phone-video-list-helpers.test.ts`.

### 2. Unrequested edits to `// Limits:` headers in `video-step.test.ts` and `video-list.test.ts` violate issue #800, misstate page-edge coverage, and drop untested browser limits — MEDIUM

- **Location:** `apps/web/src/video-step.test.ts:1-4` and `apps/web/src/video-list.test.ts:1-4`
- **Attribution:** introduced in `4937f3fa` (`stillstats#800 remove the unneeded lines in the web app tests`). `git show 0c0b1116:apps/web/src/video-step.test.ts | head -n 5` and `git show 0c0b1116:apps/web/src/video-list.test.ts | head -n 16` show the original headers on `$BASE`; `git log --oneline --reverse -S'No test steps across a page edge' 0c0b1116..HEAD` names only `4937f3fa`.
- **Real-world trigger:** Issue #800 explicitly states under "What must stay true?": _"Applied migrations, the previous release's running images, `// Limits:` headers and row-level security tests stay as they are."_ Two of the four edited `// Limits:` headers are not driven by test removals in those files and make the limits statements worse:
  1. `apps/web/src/video-step.test.ts` has zero test changes anywhere in the file; its entire diff is rewriting lines 2–5 of `// Limits:`. The rewritten header claims `"No test steps across a page edge, where the screen reads the adjacent page: Nick checks that at /app in a real browser."`, contradicting `apps/web/src/app-paging.test.ts:712-820`, `:902-925`, and `:1019-1065` (which explicitly step to a video at the page edge and read page 2).
  2. `apps/web/src/video-list.test.ts:1-4` compresses a 16-line `// Limits:` header into 4 lines claiming `app-*.test.ts` holds the rendered list, dropping limits that `app-*.test.ts` (running in happy-dom without CSS layout or real image fetches) still cannot observe and does not test: the empty placeholder box when a thumbnail fails to load (`apps/web/src/Thumbnail.tsx:46` `onError` has zero tests in `apps/web/src/*.test.ts`), placeholder row heights keeping the page from shifting, and CSS `.video-list-narrow-only` visibility on a narrow screen (`tests-state-a-rule`: "A test states its own limits").

**Evidence**

```ts
// apps/web/src/video-step.test.ts:1-4 (HEAD)
// Limits: these tests cover the choices the detail screen's previous and next video links make, as
// pure functions. `components.test.ts` holds the links' markup, and `app-*.test.ts` the focus after a
// step. No test steps across a page edge, where the screen reads the adjacent page: Nick checks
// that at /app in a real browser.

// apps/web/src/video-list.test.ts:1-4 (HEAD)
// Limits: these tests cover the choices the video list makes, as pure functions, so none renders the
// list. `app-*.test.ts` renders App and holds the rendered list and its wiring to the launch chart.
// None shows the layout at 375 pixels wide, or that a real double or triple click selects a row's
// text rather than opening it: Nick checks those at /app in a real browser.
```

**Failure mode**

A maintainer reading `video-list.test.ts:1-4` believes `app-*.test.ts` verifies thumbnail load errors, placeholder row heights, and narrow-screen `.video-list-narrow-only` CSS rules (none of which happy-dom tests), and a maintainer reading `video-step.test.ts:1-4` believes no test covers reading the adjacent page on a step (though `app-paging.test.ts:712-1065` does). Both edits also violate issue #800's explicit no-change rule on `// Limits:` headers.

**Recommended fix**

Restore the `$BASE` (`0c0b1116`) `// Limits:` headers in `apps/web/src/video-step.test.ts` and `apps/web/src/video-list.test.ts`:

```diff
--- a/apps/web/src/video-step.test.ts
+++ b/apps/web/src/video-step.test.ts
@@ -1,7 +1,8 @@
 // Limits: these tests cover the choices the detail screen's previous and next video links make, as
-// pure functions. `components.test.ts` holds the links' markup, and `app-*.test.ts` the focus after a
-// step. No test steps across a page edge, where the screen reads the adjacent page: Nick checks
-// that at /app in a real browser.
+// pure functions. None renders the screen or follows a link, so none shows the links' place in the
+// head and at the bottom, that the screen reads the adjacent page, or that a step moves focus to
+// the new title. `components.test.ts` holds the links' markup; Nick checks the rest at /app in a
+// real browser.
 import type { VideoListAnswer, VideoRow } from '@creator-analytics/api-types'
 import { describe, expect, test } from 'vitest'
 import { defaultRoute, type Route } from './route.ts'
```

```diff
--- a/apps/web/src/video-list.test.ts
+++ b/apps/web/src/video-list.test.ts
@@ -1,7 +1,19 @@
-// Limits: these tests cover the choices the video list makes, as pure functions, so none renders the
-// list. `app-*.test.ts` renders App and holds the rendered list and its wiring to the launch chart.
-// None shows the layout at 375 pixels wide, or that a real double or triple click selects a row's
-// text rather than opening it: Nick checks those at /app in a real browser.
+// Limits: these tests cover the choices the video list makes, as pure functions. No test here
+// renders the screen, so none shows the table, the thumbnails, the empty box that keeps a row's
+// place when a video has no thumbnail or its thumbnail fails to load, the controls, what a screen
+// reader announces for a sorted heading, the muted "No data" in the Format cell of a video with no
+// format, the layout at 375 pixels wide, that a click on a row opens its video while the title
+// stays the row's one link and tab stop, that a real double or triple click selects a row's text
+// rather than opening it, that the column switches show and hide their columns, or that a narrow
+// screen shows views with its switch off. While a page is read, they show how many placeholder
+// rows the list holds and whether it holds the delay note's place, not their height, so not that
+// the page keeps its height; nor the region's aria-busy, nor what a screen reader announces for the
+// wait. Nor does any test run the wiring between the list and the launch chart, which App connects
+// and only effects and pointer events drive: the list reporting what it shows (`onShown`), a row's
+// pointer entering and leaving (`onRowHover`), and a line selected on the chart (`onMark`). They
+// hold the pure parts, which list a mark marks (`markedVideoOf`) and the marked row's class
+// (`listRowClassOf`), not that hovering a row accents its line, that selecting a line marks its row,
+// or that a row click and Back leaves no mark. Nick checks those at /app in a real browser.
 
 import type {
   ListedChannel,
```

**Remediation brief**

- **Design intent:** `// Limits:` headers document what a test file cannot observe so reviewers and future sessions know which behaviours still depend on real browser checks (`tests-state-a-rule`, `.claude/rules/youtube-test-limits.md`). Issue #800 explicitly keeps `// Limits:` headers as they are.
- **Full surface:** `apps/web/src/video-step.test.ts:1-4` and `apps/web/src/video-list.test.ts:1-4`.
- **Must preserve:** All test removals and helper consolidations in `apps/web/src/video-list.test.ts` below line 19; `pnpm lint` (`node lint/test-limits.mjs`) green.
- **Do not touch:** `apps/web/src/client-settings.test.ts:2-4`, `apps/web/src/settings.test.ts:1-2`, and `apps/web/test/web.test.ts:16-18` (see Reviewed and Dismissed: those three files removed the tests their old headers described, so updating those headers prevented stale comments).
- **Proof:** `git diff 0c0b1116 -- apps/web/src/video-step.test.ts` outputs nothing, `git diff 0c0b1116 -- apps/web/src/video-list.test.ts` shows no hunk on lines 1–19, and `pnpm lint` exits 0.

### 3. `chunkGateOf()` starts with `isPending() === true` and an already-resolved promise until `reset()` is called — LOW

- **Location:** `apps/web/src/chunk-gate.ts:5-23`
- **Attribution:** introduced in `4937f3fa` (`stillstats#800 remove the unneeded lines in the web app tests`). `git show 0c0b1116:apps/web/src/lazy-chart-remount.test.ts:20-43`, `custom-range-focus.test.ts:13-25`, and `lazy-charts.test.ts:14-24` all created an unresolved initial promise (either directly or via `gate.reset()` before returning). `chunk-gate.ts` dropped that initial `reset()`.
- **Real-world trigger:** Test-only helper; all four current callers (`custom-range-focus.test.ts:69`, `lazy-chart-remount.test.ts:50`, `lazy-charts-grouping.test.ts:32`, `lazy-charts.test.ts:53`) call `.reset()` in `beforeEach`, so no existing test hits the bad state today. Capped at **LOW** because no current caller omits `reset()`; upgrade only if a new test file constructs `chunkGateOf()` without a `beforeEach` reset (check via `git grep -n 'chunkGateOf' apps/web/src/`).

**Evidence**

```ts
// apps/web/src/chunk-gate.ts:5-11
export function chunkGateOf() {
  let pending = true
  let release = () => {}
  let blocker = Promise.resolve()
  return {
    isPending: () => pending,
    promise: () => blocker,
```

**Failure mode**

Before `reset()` is called, `gate.isPending()` returns `true` while `gate.promise()` is already fulfilled (`Promise.resolve()`), and `gate.release()` is a no-op. A test that skips `beforeEach(() => gate.reset())` passes a fulfilled promise to React's `use(gate.promise())` and never suspends. Verified via Node: `{ isPending: true, promiseAlreadyResolved: true }`.

**Recommended fix**

```diff
--- a/apps/web/src/chunk-gate.ts
+++ b/apps/web/src/chunk-gate.ts
@@ -6,7 +6,7 @@ export function chunkGateOf() {
   let pending = true
   let release = () => {}
   let blocker = Promise.resolve()
-  return {
+  const gate = {
     isPending: () => pending,
     promise: () => blocker,
     reset() {
@@ -20,4 +20,6 @@ export function chunkGateOf() {
       release()
     },
   }
+  gate.reset()
+  return gate
 }
```

**Remediation brief**

- **Design intent:** `chunkGateOf()` holds a mocked lazy chunk in Suspense until `release()` is called, and `reset()` re-arms it between tests. `isPending()` and `promise()` should agree from construction.
- **Full surface:** `apps/web/src/chunk-gate.ts:5-23` (imported by `custom-range-focus.test.ts:13`, `lazy-chart-remount.test.ts:18`, `lazy-charts-grouping.test.ts:14`, `lazy-charts.test.ts:14`).
- **Must preserve:** All 4 lazy-chunk test files (`custom-range-focus.test.ts`, `lazy-chart-remount.test.ts`, `lazy-charts-grouping.test.ts`, `lazy-charts.test.ts`) passing with no hanging promises after `release()`.
- **Do not touch:** The callers' `beforeEach(() => chunk.reset())` calls; they still reset between tests.
- **Proof:** `node --input-type=module -e "import { chunkGateOf } from './apps/web/src/chunk-gate.ts'; const g = chunkGateOf(); let r = false; g.promise().then(() => { r = true }); await Promise.resolve(); if (g.isPending() && r) process.exit(1)"` (exits 1 before the fix; must exit 0 after) and `pnpm vitest run apps/web/src/custom-range-focus.test.ts apps/web/src/lazy-chart-remount.test.ts apps/web/src/lazy-charts-grouping.test.ts apps/web/src/lazy-charts.test.ts`.

### 4. Two single-element `test.each([{ ... }])` tables left behind in `date-range-picker.test.ts` — LOW

- **Location:** `apps/web/src/date-range-picker.test.ts:475` and `apps/web/src/date-range-picker.test.ts:488`
- **Attribution:** introduced in `4937f3fa` (`stillstats#800 remove the unneeded lines in the web app tests`), which trimmed four-row and three-row viewport tables down to one row each without unwrapping `test.each` into `test` (`leave-the-code-better`, `nearest-in-repo-precedent`: `phone-retention.test.ts:152`, `phone-video-list.test.ts:163`, and `card-change.test.ts:434` unwrapped their single-row tables in the same commit).
- **Real-world trigger:** Test readability / convention consistency only; no behavioural impact.

**Evidence**

```ts
// apps/web/src/date-range-picker.test.ts:475-491
  test.each([{ width: 720, height: 450 }])(
    'on a short screen, $width by $height, the picker opens its modal sheet (stillstats#608)',
    async (size) => { ... },
  )

  test.each([{ width: 1280, height: 720 }])(
    'a phone turned sideways opens the sheet, and a $width by $height window then opens the panel (stillstats#608)',
    async (size) => { ... },
  )
```

**Failure mode**

Leaving one-row `test.each` wrappers in `date-range-picker.test.ts` splits the convention used elsewhere in the same commit (`phone-retention.test.ts`, `phone-video-list.test.ts`, `card-change.test.ts`).

**Recommended fix**

```diff
--- a/apps/web/src/date-range-picker.test.ts
+++ b/apps/web/src/date-range-picker.test.ts
@@ -472,33 +472,27 @@ describe('the date range picker (stillstats#498)', () => {
     ).toBeNull()
   })
 
-  test.each([{ width: 720, height: 450 }])(
-    'on a short screen, $width by $height, the picker opens its modal sheet (stillstats#608)',
-    async (size) => {
-      readerLocale('en-GB')
-      setViewport(size)
-      pickerApi()
-      rendered = await renderApp('?window=last28')
-      await click(requirePickerField())
-      expect(document.querySelector('[data-slot="date-range-sheet"]')).not.toBeNull()
-      expect(document.querySelector('[data-slot="date-range-panel"]')).toBeNull()
-    },
-  )
+  test('on a short screen, 720 by 450, the picker opens its modal sheet (stillstats#608)', async () => {
+    readerLocale('en-GB')
+    setViewport({ width: 720, height: 450 })
+    pickerApi()
+    rendered = await renderApp('?window=last28')
+    await click(requirePickerField())
+    expect(document.querySelector('[data-slot="date-range-sheet"]')).not.toBeNull()
+    expect(document.querySelector('[data-slot="date-range-panel"]')).toBeNull()
+  })
 
-  test.each([{ width: 1280, height: 720 }])(
-    'a phone turned sideways opens the sheet, and a $width by $height window then opens the panel (stillstats#608)',
-    async (size) => {
-      readerLocale('en-GB')
-      setViewport({ width: 844, height: 390 })
-      pickerApi()
-      rendered = await renderApp('?window=last28')
-      await click(requirePickerField())
-      expect(document.querySelector('[data-slot="date-range-sheet"]')).not.toBeNull()
-      await click(buttonByLabel(requirePickerDialog(), 'Close date range'))
-      expect(pickerDialog()).toBeNull()
-      await act(async () => setViewport(size))
-      await settle()
-      await click(requirePickerField())
-      expect(document.querySelector('[data-slot="date-range-panel"]')).not.toBeNull()
-      expect(document.querySelector('[data-slot="date-range-sheet"]')).toBeNull()
-    },
-  )
+  test('a phone turned sideways opens the sheet, and a 1280 by 720 window then opens the panel (stillstats#608)', async () => {
+    readerLocale('en-GB')
+    setViewport({ width: 844, height: 390 })
+    pickerApi()
+    rendered = await renderApp('?window=last28')
+    await click(requirePickerField())
+    expect(document.querySelector('[data-slot="date-range-sheet"]')).not.toBeNull()
+    await click(buttonByLabel(requirePickerDialog(), 'Close date range'))
+    expect(pickerDialog()).toBeNull()
+    await act(async () => setViewport({ width: 1280, height: 720 }))
+    await settle()
+    await click(requirePickerField())
+    expect(document.querySelector('[data-slot="date-range-panel"]')).not.toBeNull()
+    expect(document.querySelector('[data-slot="date-range-sheet"]')).toBeNull()
+  })
```

**Remediation brief**

- **Design intent:** Parameterized tables (`test.each`) exist for multiple cases; a single case is a plain `test(...)`.
- **Full surface:** `apps/web/src/date-range-picker.test.ts:475-505` (grep verified no other single-row `test.each`/`test.for` was added in the diff).
- **Must preserve:** Both short-screen and sideways-to-panel assertions in `apps/web/src/date-range-picker.test.ts`.
- **Do not touch:** Multi-row `test.each`/`test.for` blocks elsewhere in `apps/web/src/date-range-picker.test.ts`.
- **Proof:** `pnpm vitest run apps/web/src/date-range-picker.test.ts`.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `apps/web/src/fake-api.ts:1600-1611` (`mountFromBootstrap` passing `onUncaughtError` when called from `apps/web/src/bootstrap.test.ts`) — proved by execution that React's `act()` still rethrows uncaught render errors from components outside `ChunkErrorBoundary` (`Sidebar.tsx` throw failed `bootstrap.test.ts` both with and without `onUncaughtError`).
- `apps/web/src/client-settings.test.ts:2-4`, `apps/web/src/settings.test.ts:1-2`, and `apps/web/test/web.test.ts:16-18` (updated `// Limits:` / header comments) — those three files genuinely removed the behaviours the old comments named (toy `<Feature>` render, event-payload unit tests, shadcn colour list), so updating them kept the comments truthful without dropping any uncovered limit. Do not revert them.
- `apps/web/src/windows.test.ts` (deleted file) — `apps/web/src/controls-bar.test.ts:75-124` asserts the complete `windowOptions` order including `last12months`, `last24months`, `last365`, `custom`, and `first1`–`first365`.
- `apps/web/src/video-list.test.ts` (`listReadOf(...).metrics` and `watchTime`-only column tests removed) — mutation checks against `apps/web/src/video-list.ts` proved both regressions are caught by remaining tests in `apps/web/src/video-list.test.ts` and `apps/web/src/app-list.test.ts`.
- `apps/web/src/cards.test.ts` (`revenueCardOf` refusal `chart` and zero-views `detailChart` tests removed) — mutation checks against `apps/web/src/cards.ts` proved both regressions are caught by remaining deep-equality assertions in `apps/web/src/cards.test.ts`.
- `apps/web/src/picker-year-of-months.test.ts` (`Next year` extra-row removal loop trimmed) — mutation check on `shown < last - 2` in `apps/web/src/date-range-picker.ts:361` was caught by the remaining test in `apps/web/src/picker-year-of-months.test.ts:297-360`.
- `apps/web/src/phone-controls-bar.test.ts:197` and `apps/web/src/phone-video-list.test.ts:499` (`{ width: 720, height: 450 }` removed from gate loop) — `apps/web/src/phone-controls-bar.test.ts:218-332` still tests `{ width: 720, height: 450 }` against the shared `usePhoneLayout` hook in `apps/web/src/wide-viewport.ts:31-34`.
- `apps/web/src/chunk-error.test.ts` (`installPreloadErrorHandler` two deleted tests) — the deleted guard-window test did not call `dispose()`, so it only hit the in-memory `reloading` flag; the kept test (`apps/web/src/chunk-error.test.ts:120-142`) disposes between loads and exercises the stored timestamp window, while `apps/web/src/chunk-error.test.ts:144-232` covers `defaultPrevented` on both reload and suppressed events.
- `apps/web/src/phone-video-list.test.ts:272-284` (`Escape` on phone row disclosure rewritten) — verified in `apps/web/src/PhoneVideoList.tsx:125-135` that `.video-list-phone-details` contains only `<dt>`/`<dd>` with no focusable controls, so the old test's `infoInside ?? disclosure` never moved focus off the disclosure.
- `apps/web/test/built-css.ts` and `apps/web/test/shadcn-default-theme.ts` (shadcn colour list removed) — verified by execution that `coloursOutsideTokens` rejects all `oklch(...)` formats (`oklch(0.205 0 0)`, `oklch(20.5% 0 0)`, `oklch(1 0 0 / 10%)`, `oklch(1 0 0)`), and `shadcnDefaultsIn` already filtered `outsideTokens` before checking colours, so removing the colour list loses zero coverage.
- `apps/web/test/initial-javascript.test.ts` (`writes sizes with thousands separators, right-aligned` removed) — mutation check confirmed `toLocaleString('en-US')` and `padStart(width)` in `apps/web/test/initial-javascript.ts` are no longer exercised, but `initial-javascript.ts` is a test-only helper formatting a CI failure message (not product code), so trimming its formatting sub-test aligns with `.claude/rules/testing.md` rule 3.
- Deleted unit tests for analytics event builders (`account-menu.test.ts`, `analytics.test.ts`, `settings.test.ts`, `sponsor-report.test.ts`, `studio-links.test.ts`, `upgrade.test.ts`) and shared bar/share helpers (`cities.test.ts`, `us-states.test.ts`, `share.test.ts`, `viewer-shares.test.ts`, `traffic-sources.test.ts`, `since-publish.test.ts`, `admin-feedback.test.ts`, `admin-grants.test.ts`, `route.test.ts`, `preferences.test.ts`, `summary-grid.test.ts`, `year-report.test.ts`, `year-report-page.test.ts`, `heading-notes.test.ts`) — grep-verified that every deleted rule stays covered by its integration test in `apps/web/src/app-*.test.ts`, `components.test.ts`, `controls-bar.test.ts`, or shared helper tests.

## Minor / nits

- `apps/web/src/resize-observer-fake.ts:1` omits the `// Test only: ... No production file imports it.` header carried by the other three new test-only helper files (`chart-scene-fixture.ts:1`, `chunk-gate.ts:1`, `launch-chart-fixture.ts:1`).

## Test quality

- **Tests added or meaningfully modified:** 20 across the branch (including all 7 test-bug fixes named in `4937f3fa` and merged/rewritten assertions).
- **Green against `$BASE` (assert nothing new):** Full `$BASE` checkout oracle not run (`git worktree add` stays out of non-Claude runs); verified the branch's new/strengthened assertions by in-memory mutations against Vitest with `--no-fsModuleCache`:
  - `apps/web/src/app-video.test.ts:701` (`{ answerAt: 'request' }` on theme change before read lands): proved red-to-green (mutating `preferencesAfterRead` to overwrite local changes survived `$BASE` and failed HEAD).
  - `apps/web/src/app-video.test.ts:1097-1102` (summary notes empty check in Revenue only): proved red when `ChannelSummaryFigures.tsx` renders a leaked `<p className="note">`.
  - `apps/web/src/upgrade.test.ts:3,199-203` (`slotsPerBlock` imported from `subscribe.ts` instead of hardcoded `4`): proved red when `subscribe.ts`'s `slotsPerBlock` changes to `5` (compares literal prose in `upgrade.ts` against `subscribe.ts`'s constant, so not self-fulfilling).
  - `apps/web/src/video-player.test.ts:268-270` (`iframe` `title` after stepping): proved red when `playerFrameTitleOf` returns a stale title.
  - `apps/web/src/app-edit-mode.test.ts:857-861` (free channel impressions card moved with `ArrowLeft` from place 8 to 7 before removal): exercises real keyboard move and checks `aria-label` change before removal.
  - `apps/web/src/phone-video-list.test.ts:272-284` (Escape on disclosure): asserts real collapse (`aria-expanded="false"` and `.video-list-phone-details` removed) without the false focus-return claim.
  - `apps/web/src/chunk-error.test.ts:120-142` (reload guard window across page loads): disposes between loads so the stored timestamp window is genuinely exercised.
- **Tautology / removal-test shapes found:** 0 new tautologies or removal tests introduced (in fact, the branch deleted several existing absence/removal assertions in `components.test.ts`, such as `no numbers table`, `no access key`, and repeated `not.toContain(processedNote)` checks). One deleted non-tautological rule guard is Finding 1 (`phoneRowDisclosureNameOf` em-dash check).

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm check:private`, `pnpm check:private --range origin/main..HEAD`, `pnpm vitest run apps/web` (144 files / 4,351 tests), and `pnpm test:tooling` (11 files / 300 tests) are all green. Re-run `pnpm lint` and `pnpm test` after remediating Findings 1–2.
- **Commit hygiene:** Working tree is clean (HEAD `494b9d58`). Before opening the PR, fix Findings 1 and 2 (and optionally 3–4) in one commit per finding via `/pr-review-remediate`.
- **Likely reviewer asks:** Issue #800 requires the PR description to state the net lines removed (`−3,386` before remediation) and name every December 2026 audit finding in this area that was left in place, with the reason.

## Verdict

**Not ready to open a PR yet.** Fix the two branch-introduced **MEDIUM** findings first: restore the no-em-dash assertion for the phone video list disclosure label (Finding 1) and revert the unrequested `// Limits:` header edits in `video-step.test.ts` and `video-list.test.ts` (Finding 2). The two **LOW** findings (`chunkGateOf()` initial state and single-element `test.each` wrappers in `date-range-picker.test.ts`) are non-blocking and can be fixed in the same pass or tracked as follow-ups.

## Remediation — 2026-12-27

| Finding    | Commit                                              | Proof                                                                                                                                | Comments added                  | Verify verdict                  |
| ---------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------- | ------------------------------- |
| 1 (MEDIUM) | `d4a40f08` stillstats#800 pre-PR review 1 finding 1 | red→green: `node docs/reviews/stillstats-800/repro/phone-disclosure-emdash.mjs` (exit 1, then 0)                                     | 0                               | proved by execution             |
| 2 (MEDIUM) | `0b4359f5` stillstats#800 pre-PR review 1 finding 2 | `git diff 0c0b1116 -- apps/web/src/video-step.test.ts` is empty, and the same diff of `video-list.test.ts` has no hunk in its header | 20 restored header lines, 0 new | proved by execution             |
| 3 (LOW)    | deferred                                            | not run                                                                                                                              | 0                               | below MEDIUM, outside this pass |
| 4 (LOW)    | deferred                                            | not run                                                                                                                              | 0                               | below MEDIUM, outside this pass |

With both fixes in place, before they were committed, `pnpm lint`, `pnpm typecheck` and the full `pnpm test` (two shards, 356 files) were green. No verify agent ran, since both findings are MEDIUM, their proofs were executed, and they touch only test files.
