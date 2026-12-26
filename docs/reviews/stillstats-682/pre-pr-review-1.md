# Pre-PR review: stillstats#682 Remove the release_year_report flag

**Branch:** `stillstats-682-remove-year-report-flag` vs `origin/main` (merge-base `ff4593f598d0fbb7e2f78dc455d9a3a7ffafd846`, Merge pull request #724 from nick-vogel/stillstats-712-revenue-below-zero)
**Reviewed at:** HEAD `72c2526bd0875263e4a3116e303aeb9e0173c0e2` (stillstats#682 Remove the release_year_report flag), clean tree, 0 uncommitted and 0 untracked files. 16 files, +227 / -216, one commit.
**Reviewed against:** nick-vogel/stillstats#682 and its acceptance criteria, stillstats#681, the Approach decisions of `docs/reviews/stillstats-677/`, `AGENTS.md`, `.claude/rules/`, the global rules and the reviewer rubric. No plan or spec doc names this issue.
**Date:** 2026-12-26
**Reviewer:** 2 code-review agents + verify pass (Claude Opus 5.6, `--fresh`)

## What was verified and how

| Check                                            | Method                                                                                                                                                       | Result                                                                                                                                                        |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint, types                                      | `pnpm lint`, `pnpm typecheck`                                                                                                                                | green, exit 0 (lint prints warnings only)                                                                                                                     |
| Flag check (acceptance)                          | `pnpm flags check`                                                                                                                                           | green: "Both values files hold each of the registry's 2 flags"                                                                                                |
| Flag search (acceptance)                         | `git grep -n release_year_report -- ':!docs/reviews'`                                                                                                        | no hits                                                                                                                                                       |
| Full suite (acceptance)                          | `pnpm exec vitest run --shard=1/2` and `--shard=2/2`, each in its own scratch checkout of HEAD                                                               | green: 330 files, 8,590 passed, 2 expected fail                                                                                                               |
| Tooling suite                                    | `pnpm test:tooling`                                                                                                                                          | green: 283 tests                                                                                                                                              |
| Browser walk (acceptance)                        | `pnpm test:browser` in a scratch checkout of HEAD, Node 24                                                                                                   | "The browser walk passed.", exit 0                                                                                                                            |
| Eval graders                                     | not run                                                                                                                                                      | `pnpm test:evals` runs in CI, and the diff touches nothing under `evals/`                                                                                     |
| Private terms                                    | `pnpm check:private --range origin/main..HEAD`                                                                                                               | exit 0                                                                                                                                                        |
| Already on in production                         | release tag `2026.12.26` (Merge pull request #709 from nick-vogel/stillstats-681-flip) and its `apps/api/flags/production.json`; stillstats#676 to #681      | the tag holds the flag as `true`; all six blockers are closed                                                                                                 |
| Base oracle                                      | HEAD's 7 changed test files copied over a scratch checkout of the merge-base and run there                                                                   | 124 of 948 red. See Test quality                                                                                                                              |
| Settings unread or without the flag (acceptance) | read `client-settings.ts`, `App.tsx`; the new test in `year-report-page.test.ts`                                                                             | holds: nothing reads the flag, and the test is red at the merge-base                                                                                          |
| `App.tsx` removals                               | read against `git show ff4593f5:apps/web/src/App.tsx`                                                                                                        | with the flag on, the old memo returned `addressRoute` itself and the effect did nothing, so route identity, history and events match production today        |
| Duplicate tests                                  | mutations of `sidebar.ts` and `HeaderMenu.tsx` in a scratch checkout, with and without the patch in finding 1                                                | proved, finding 1                                                                                                                                             |
| Merge with the newer `main`                      | `git merge-tree` with `origin/main` at `134ed769` (Merge pull request #732 from nick-vogel/stillstats-720-calendar-and-upload-cards), checked out in scratch | no conflict, no new use of the flag, types green, the changed test files green (11 files, 1,098 tests). The walk and the full suite were not run on the merge |

**Overall:** The flag is gone from the registry, both values files, the web app, the tests and the walk, and all four acceptance criteria hold at HEAD. No product defect was found, and no finding is MEDIUM or above. Two LOW findings remain: tests the change turned into duplicates, and three comment or doc lines.

## Approach decisions

- **A test that a removal turns into a duplicate goes in the same PR,** and the test that already lists the whole nav keeps the rule. Source: the global rule `tests-state-a-rule`, "One rule, one test".
- The sidebar column's minimum height stays at 46rem, from `docs/reviews/stillstats-677/pre-pr-review-1.md`. This branch adds no row beyond the one that height already fits.

## Confirmed Issues

### 1. Three "Year report" tests now repeat tests that list the whole nav (LOW)

- **Location:** `apps/web/src/app.test.ts:7152`, `apps/web/src/sidebar.test.ts:324`, `apps/web/src/sidebar.test.ts:346`
- **Attribution:** Introduced. At the merge-base the full-list tests ran with the flag off (`installFakeApiYearReportOff`, and `sidebarLinksOf` with no third argument), so these three were the only ones to hold the item. `72c2526b` adds the item to every full list and leaves the three in place.
- **Real-world trigger:** none for a creator. The cost is suite time, and more tests to edit on each change of the nav.

**Evidence**

```ts
test('its nav holds the Year report right after Retention (stillstats#677)', async () => {
  ...
  expect(texts[texts.indexOf(retentionLinkText) + 1]).toBe(yearReportLinkText)
```

**Failure mode:** each rule is now held twice.

- `app.test.ts:7152`: the test above it (`app.test.ts:7113`) asserts the Menu's whole ordered list, Retention then Year report. With the item taken out of `HeaderMenu.tsx` and the 7152 test deleted, three tests still go red: 7113, 7448 and 10970.
- `sidebar.test.ts:324`: its first list, icon and kept query are in `sidebar.test.ts:55`. Its list on the `year-report` address is its own: with `current` forced to `false`, it is the one red test in the file.
- `sidebar.test.ts:346`: its Revenue only half is in `sidebar.test.ts:261`. Its null-switches half is the unit test for the nav before the layout is known, and stays.

**Recommended fix:** apply `docs/reviews/stillstats-682/repro/trim-duplicate-tests.patch`. It deletes the test at `app.test.ts:7152`, and cuts the `sidebar.test.ts` describe to two tests of one rule each: "is the one current item on its page", and "shows before the layout is known, while Audience and Retention hold their places".

**Remediation brief**

- **Design intent:** `sidebarLinksOf(route, switches)` is the one source of the nav's links, for the sidebar, its placeholder while the session is read, and the header's Menu. "Year report" is always in it, after Retention's place. Audience and Retention follow the layout's switches, and with null switches each holds its place with no text.
- **Full surface:** `apps/web/src/app.test.ts:7152-7159` and `apps/web/src/sidebar.test.ts:319-360`. No product code changes.
- **Must preserve:** the item is current on its own page alone; it shows with null switches; its place, icon and kept query (`sidebar.test.ts:55`, `sidebar.test.ts:261`); its place in the Menu (`app.test.ts:7113`). The 7152 test was the red to green proof of `77f393ba` (stillstats#677 pre-PR review 1 finding 2), and 7113 now holds that rule, so name 7113 in the commit message.
- **Do not touch:** the item added to the other full lists in both files, and the other tests in `year-report-page.test.ts`.
- **Proof:** `git apply docs/reviews/stillstats-682/repro/trim-duplicate-tests.patch && pnpm exec vitest run apps/web/src/sidebar.test.ts apps/web/src/app.test.ts` passes. Then, one at a time and each undone after, in `apps/web/src/sidebar.ts`: `current: route.yearReport === true` to `current: false` turns "is the one current item on its page" red, `icon: ChartBar` to `icon: Users` turns `sidebar.test.ts:55` red, and `yearReport,` in the returned list to `...(switches === null ? [] : [yearReport]),` turns "shows before the layout is known" red. All three were run in this review on the patched files. Biome and the web type check were clean of new messages there.

### 2. Comment hygiene (LOW, aggregated)

- `apps/web/src/sidebar.ts:79`: `comparison and "What's new" to its screen, each current there` → `comparison, "Year report" to its page and "What's new" to its screen, each current there`. The list named the permanent items, and this is now one. The last sentence, on its place after Retention, stays.
- `README.md:111`: `opened from the sidebar.` → `opened from the sidebar or the header's Menu.` Line 174 already names both. Older than this branch, on a sentence it rewrote.
- `apps/site/test/screenshot/browser-walk.ts:923`: `Every path routeOf in apps/web/src/route.ts knows, the list last so the states start on it.` → `The app's screens, the list last so the states start on it. The Year report has its own steps below.` Older than this branch: no `visit` names `/app/year-report`, whose own steps cover it at 1280, 728 and 390px in both modes.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **The account menu step presses a point it does not check is blank** (`browser-walk.ts:3163-3173`): the point is measured live between the last link and the footer's first item, and the step passed. The old fixed height now falls on "Get more views", so the change was needed.
- **No walk step opens the page from the nav:** `year-report-page.test.ts:195` clicks the sidebar's link and checks the address, the current item, the cards and the event.
- **The removed walk step left state a later step needs:** `withFlags` restores the flags, the viewport and `/app/` before it, and the whole walk passed.
- **`withFlags({ release_phone_controls: true })` is no longer needed:** `YearReport.tsx` still reads that flag, and it is on in production.
- **A tab left open across the release hides the page:** the client settings are read once, at load (`client-settings.ts:4`), so an open tab keeps the values it started with.
- **The new settings test asserts only an absence:** it asserts the address, the cards and the nav's item, and goes red if a flag gates the page again.
- **`apiWithFlag` is left in `phone-retention.test.ts`:** a different helper, for `release_phone_retention`.

## Minor / nits

- `year-report-page.test.ts:222,224`: the `window.history.length` check comes from the deleted redirect test. Nothing navigates on this path now, and the address check beside it covers it.
- `year-report-page.test.ts:7-8`: "Nick listens to it with VoiceOver on staging" lost "before the flag's flip", so a one-time check reads as a standing one.
- `browser-walk.ts:169`: the edited line of the header comment was not wrapped again.

## Test quality

- **New tests:** 1, "its address opens it, with the sidebar's item, when the client settings could not be read". Red at the merge-base.
- **Red at the merge-base:** 17 of 800 in `app.test.ts`, 17 of 26 in `sidebar.test.ts`, all 55 in `year-report-page.test.ts`, all 34 in `year-image-panel.test.ts`, and 1 of 13 in `suite-flags.test.ts`. The base serves the flag off by default, so most of the page's tests go red on the hidden page and not on what each one asserts.
- **Green at the merge-base:** the two `client-settings.test.ts` files, 20 tests, which only drop the flag's name from a list.
- **Removal tests:** none. The flag-off test and the walk's flag-off step were deleted, and the commit message carries the `git grep` proof.
- **Tautology shapes:** none.
- **To delete or trim:** the three tests in finding 1.

## Before opening the PR

- **CI readiness:** types, lint, flags, the full suite, the tooling suite and the walk pass at HEAD. `main` has moved since the merge-base, and the ruleset requires an up to date branch, so CI runs again on the merge.
- **Commit hygiene:** commit this folder. Nothing else is uncommitted.
- **Likely reviewer asks:** none beyond the findings.

## Verdict

**Ready to open the PR, with follow-ups.** Nothing blocks it: 0 CRITICAL, 0 HIGH, 0 MEDIUM, 2 LOW. Finding 1 is a ready patch and finding 2 is three lines, so both fit in this PR if wanted.
