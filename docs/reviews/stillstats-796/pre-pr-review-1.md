# Pre-PR review: stillstats#796 Remove the unneeded lines in the thumbnail preview package

**Branch:** `stillstats-796-thumbnail-lines` vs `origin/main` (merge-base `be51c9ed` `Merge pull request #786 from nick-vogel/stillstats-785-shard-flag-values`)
**Reviewed at:** HEAD `da73935c` (`stillstats#796 Remove the unneeded lines in the thumbnail preview package`), clean working tree (0 uncommitted changes, 0 untracked files at review start), 18 files total, +253 / −1,535 (net −1,282 lines)
**Reviewed against:** `nick-vogel/stillstats#796`, parent epic `nick-vogel/stillstats#793`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`, `~/.claude/rules/tests-can-go-red.md`, `~/.claude/docs/review/rules/`
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini Neon (High)) + verify pass

## What was verified and how

| Check                                                                               | Method                                                                                                                                                                                                                                   | Result                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint and test-limits check                                                          | `pnpm lint` (`biome check . && node lint/test-limits.mjs`)                                                                                                                                                                               | passed                                                                                                                                                                                                                                                                                                                 |
| Public repository private-terms check                                               | `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                           | passed                                                                                                                                                                                                                                                                                                                 |
| Workspace typecheck                                                                 | `pnpm typecheck` (`pnpm -r typecheck`)                                                                                                                                                                                                   | passed                                                                                                                                                                                                                                                                                                                 |
| Workspace build                                                                     | `pnpm build` (`pnpm -r build`)                                                                                                                                                                                                           | passed                                                                                                                                                                                                                                                                                                                 |
| Package unit tests                                                                  | `pnpm vitest run packages/thumbnail-preview`                                                                                                                                                                                             | passed (12 files, 150 tests)                                                                                                                                                                                                                                                                                           |
| Site test suite (sole workspace dependent)                                          | `pnpm vitest run apps/site`                                                                                                                                                                                                              | passed (12 files, 166 tests)                                                                                                                                                                                                                                                                                           |
| Headless Chrome browser walk (tool UI, focus mode light/dark, computed styles, CSP) | `pnpm test:browser` (`node apps/site/test/screenshot/browser-walk.ts`)                                                                                                                                                                   | passed (348 steps, 0 CSP violations)                                                                                                                                                                                                                                                                                   |
| Pure computation differential check (`$BASE` vs `HEAD`)                             | Scratch script in `mktemp -d` importing `git show "$BASE":...` and `HEAD` versions of `accept-image.ts`, `assign-files.ts`, `drop-highlight.ts`, `grayscale-weights.ts`, `mismatch-notice.ts`, `slot-state.ts`, and `thumbnail-sizes.ts` | passed: 25 `acceptImage` cases (reject identical, `accept`/`needs-decode` collapsed to `accept`), 80 `planAssignment` + message cases, 13 `dropHighlight` transitions, 8 `mismatchNotice` cases, 10 `toolReducer` steps, `grayscale-weights`, and `thumbnail-sizes` (modulo removed `provenance` field) byte-identical |
| Phase 4.5 tautology audit (7 modified test files vs `$BASE` `src/`)                 | Copied `$BASE` `src/*.ts` via `git show` and `HEAD` modified `test/*.test.ts` into `mktemp -d`, ran `pnpm exec vitest run --root <tmp>`, plus read every modified test for removal tests and tautology shapes                            | 1 failed (`accept-image.test.ts` new collapse test red at `$BASE`), 126 passed (remaining 3 new tests preserve existing helper/list coverage after allowlist removal); 0 removal tests; 0 tautology shapes introduced; 1 weakened test found and proved by mutation (Finding 1)                                        |
| Full monorepo `pnpm test` (API/worker Postgres integration suites)                  | Not run: Postgres integration infrastructure is not started during branch review, and `apps/api`, `apps/worker`, `apps/web`, and `apps/extension` have no package dependency on `@creator-analytics/thumbnail-preview`                   | not run                                                                                                                                                                                                                                                                                                                |
| Full `$BASE` checkout test run                                                      | Not run: non-Claude reviewers do not create scratch worktrees (`git worktree add`); base comparisons used `git show "$BASE":<path>` in `mktemp -d`                                                                                       | not run                                                                                                                                                                                                                                                                                                                |

**Overall:** Every production removal in `packages/thumbnail-preview` holds: typecheck, lint, workspace build, `check:private`, all 150 package unit tests, all 166 site tests, the 348-step headless Chrome browser walk (including focus mode light/dark computed colors), and a differential harness across all 7 pure modules passed with zero behavioural regressions. One **MEDIUM** test-coverage regression was proved by mutation: removing `depthOf` from `DropHighlight` weakened `test/drop-highlight.test.ts`'s neighbouring-zone test so it no longer checks that leaving zone A while zone B is lit still decrements zone A's depth to zero, violating `stillstats#796`'s "No test is weakened to make a removal pass" rule. Adding two behavioral assertions in that test closes it without re-adding `depthOf`.

## Confirmed Issues

### 1. Neighbouring-zone drop-highlight test no longer verifies the old zone's depth returns to zero — MEDIUM

- **Location:** `packages/thumbnail-preview/test/drop-highlight.test.ts:44-53`
- **Attribution:** introduced by this branch. `git show be51c9ed:packages/thumbnail-preview/test/drop-highlight.test.ts` asserts `assert.equal(highlight.depthOf('A'), 0)` at line 66; `git log --oneline --reverse -S'depthOf' be51c9ed..HEAD -- packages/thumbnail-preview/test/drop-highlight.test.ts` points to `da73935c` (`stillstats#796 Remove the unneeded lines in the thumbnail preview package`), which removed `depthOf` and replaced only the `'B'` check with `assert.equal(highlight.leave('B'), null)`.
- **Real-world trigger:** If a future edit short-circuits `leave(zone)` when `over !== zone` (a natural-looking refactor of the `over === zone` guard), a creator who drags a file across slot A into slot B, back onto slot A, and then off slot A leaves slot A permanently highlighted until a drop or window exit. `stillstats#796` explicitly forbids weakening a test to make a removal pass ("A test goes only when another test still fails for the same regression, or when `.claude/rules/testing.md` says it should not exist. No test is weakened to make a removal pass.").

**Evidence**

```ts
// packages/thumbnail-preview/test/drop-highlight.test.ts:44-53
  it('moves the highlight to a neighbouring zone without the old zone putting it out', () => {
    const highlight = createDropHighlight<Zone>()

    // Crossing from A to B fires `dragenter` on B before `dragleave` on A, so
    // the A leave arrives while B is the lit zone and must be ignored.
    highlight.enter('A')
    assert.equal(highlight.enter('B'), 'B')
    assert.equal(highlight.leave('A'), 'B')
    assert.equal(highlight.leave('B'), null)
  })
```

**Failure mode**

Mutating `packages/thumbnail-preview/src/drop-highlight.ts` to add `if (over !== zone) return over` at the start of `leave(zone)` leaves `'A'` stuck at depth `1` when the pointer crosses from `'A'` to `'B'` and `'A'` fires `dragleave`. On `$BASE` (`be51c9ed`), `test/drop-highlight.test.ts` fails on `depthOf('A')` (`1 !== 0`). On `HEAD` (`da73935c`), all 7 tests in `test/drop-highlight.test.ts` pass while the mutant survives: executing `node docs/reviews/stillstats-796/repro/drop-highlight-neighbour-depth.mjs` exits 1 with `FAIL: mutant survived (leave(zone) skipped decrementing depth when over !== zone, and test/drop-highlight.test.ts still passed)`.

**Recommended fix**

```diff
--- a/packages/thumbnail-preview/test/drop-highlight.test.ts
+++ b/packages/thumbnail-preview/test/drop-highlight.test.ts
@@ -49,6 +49,8 @@ describe('the highlight survives an interior dragleave', () => {
     highlight.enter('A')
     assert.equal(highlight.enter('B'), 'B')
     assert.equal(highlight.leave('A'), 'B')
     assert.equal(highlight.leave('B'), null)
+    assert.equal(highlight.enter('A'), 'A')
+    assert.equal(highlight.leave('A'), null)
   })
 
   it('clears on drop regardless of the depth left behind', () => {
```

**Remediation brief**

- **Design intent:** `createDropHighlight` tracks an independent enter/leave depth counter per zone so interior child crossings do not extinguish a lit zone, while crossing from zone A to zone B fires `enter('B')` before `leave('A')`. `leave('A')` must still decrement A's depth to `0` even though `over` is already `'B'`; otherwise returning to A later enters at depth `2` and leaving A once leaves it stuck at depth `1` (lit). Because `depthOf` was removed from `DropHighlight` as a test-only method, the test must observe A's depth through the public `enter`/`leave` API, matching the pattern used in the other four rewritten tests in this file.
- **Full surface:** `packages/thumbnail-preview/test/drop-highlight.test.ts:44-53` (no other test file exercises `createDropHighlight`; verified by `git grep createDropHighlight`).
- **Must preserve:** All 7 tests in `packages/thumbnail-preview/test/drop-highlight.test.ts`, keeping `depthOf` and `current` removed from `packages/thumbnail-preview/src/drop-highlight.ts`, and `pnpm vitest run packages/thumbnail-preview`.
- **Do not touch:** `packages/thumbnail-preview/src/drop-highlight.ts` (implementation is correct and its `depthOf`/`current` removal is intended), and tests 4–7 in `test/drop-highlight.test.ts` (already assert post-clear/post-reset depth through `enter`/`leave`).
- **Proof:** `node docs/reviews/stillstats-796/repro/drop-highlight-neighbour-depth.mjs` (exits 1 on `da73935c` because the mutant survives; must exit 0 after the fix, alongside `pnpm exec vitest run packages/thumbnail-preview/test/drop-highlight.test.ts`).

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **`styles.css` removal of `--text-primary: var(--yt-fg)` and 7 `.t-focus` color/border rules** — `.t-toolroot` (`--text-primary: var(--ink)`) and `.t-focus` (`--ink: var(--yt-fg)`, `--ink-soft: var(--yt-fg2)`) are always rendered on the same root `<div>` (`thumbnail-tool.tsx:480`), so `--text-primary` resolves against the element's own remapped `--ink`; no other selector sets `--text-primary` or `border` on `img`/`.t-tile img`, no competing class overrides `color` on the affected elements, and `pnpm test:browser` verified light and dark focus stages in headless Chrome.
- **`styles.css` remaining `.t-focus .t-link { color: var(--yt-link) }` and `.t-focus .t-chip { border-color: var(--yt-border) }`** — not redundant walked-past refactors: `.t-focus .t-link` `(0,2,0)` outranks `.t-chip__remove` `(0,1,0)` so Remove links switch from muted ink to `--yt-link` in focus mode, and `.t-focus .t-chip` `(0,2,0)` outranks `.t-chip--over` `(0,1,0)`. Removing either would alter visible focus-mode styling. Do not touch.
- **`assign-files.ts` removal of singular `files(n)` helper in `overflowMessage`** — early returns at lines 102 (`plan.overflow <= 0`) and 106 (`took.length === 0`) guarantee `plan.overflow >= 1` and `plan.assignments.length >= 1`, so any `AssignmentPlan` from `planAssignment` has `plan.dropped >= 2` at line 113; singular `"one files"` is unreachable.
- **`accept-image.ts` collapse of `needs-decode` into `accept` and removal of `ACCEPTED_EXTENSIONS`** — `assign-files.ts` is the sole caller of `acceptImage` and treated `accept` and `needs-decode` identically; `ACCEPTED_EXTENSIONS` had no callers outside `accept-image.test.ts`; differential harness confirmed identical verdicts across 25 file inputs and 80 `planAssignment` combinations; `test/accept-image.test.ts` moved `normalizeType`, `lastIndexOf('.')`, and leading-dot (`.heic`) assertions onto the refusal path so no helper logic lost coverage.
- **`slot-state.ts` removal of `typeof URL.revokeObjectURL` guard, `default: return state`, and 6 unused const arrays** — `URL.revokeObjectURL` is global in Node >= 16.7 and all browsers and is already called unguarded in `thumbnail-tool.tsx`; `toolReducer` is exhaustively typed in TypeScript; `git grep` confirmed zero callers for `MODES`, `PREVIEWS`, `CONVERSIONS`, `NEW_BADGE_VISIBILITIES`, `SURFACES`, and `LOAD_SOURCES`.
- **`thumbnail-tool.tsx` replacing `useCallback((next) => setSurface(next), [])` with `setSurface`** — React guarantees `useState` setters have stable identity across renders.
- **`test/slot-state.test.ts` deletions (`keeps only the later of two drops...`, negative-control block, reverse toggle check, second `initialToolState()` checks)** — `keeps only the later...` duplicated the exact action sequence and assertions of `discards the first decode when a REPLACE started while it was pending`; the reverse toggle check duplicated `changes the toggle and NOTHING else on new-badge-selected`; `preFixFirstEmptySlot` tested a local helper defined in the test file (`tests-can-go-red`); `toolReducer` is pure with no module state or storage.
- **`test/thumbnail-sizes.test.ts` deletions (5 tests/assertions)** — tile counts and Shorts surface coverage are pinned by explicit `deepEqual` assertions on `[500, 376, 347, 220, 160, 72]` and `[208, 186, 148, 72]`; crop-band arithmetic is implied by the two `< 1e-12` assertions on `0.15625` and `0.078125`; absence of `descriptionLines` on other beside tiles is pinned by `carrying.length === 1` (`Search results`, `500`); `TitleSpec` type forbids `descriptionLines` and `provenance` was removed.
- **`test/mismatch-notice.test.ts` deletions** — `targetMode` coverage for case 4 was moved inline so all 4 cases still assert `targetMode`; `chipMarker` was already asserted in all 4 cases; `TILE_MARKER === 'Cropped'` asserted a constant string literal (`tests-state-a-rule`).
- **`test/accept-image.test.ts` deletions (`names what to do instead...`, `refuses an oversized file even when its type is one of the five`)** — the first was a wording/copy test (`.claude/rules/testing.md` rule 2); the second duplicated `refuses one byte over` whose default `file()` already passes `type: 'image/png'`.
- **`test/assign-files.test.ts` deletions (`does not call the surplus files skipped`, `never writes a singular count against a plural noun`)** — the first was a wording/copy test; the second passed 2 files (`plan.dropped === 2`) and tested an unreachable singular case.

## Minor / nits

- `packages/thumbnail-preview/test/assign-files.test.ts:17` still has the pre-existing port comment `which is step 5's suite` (untouched by this branch, covered by the file's `nlvogel-site` port header).

## Test quality

- **Tests added (new cases):** 4 in `packages/thumbnail-preview/test/accept-image.test.ts` (plus 1 renamed case in `test/assign-files.test.ts` and behavioral rewrites in `test/drop-highlight.test.ts` and `test/mismatch-notice.test.ts`).
- **Red against `$BASE`:** 1 (`takes every file it does not refuse by name or size`, failed on `screenshot` returning `'needs-decode'` instead of `'accept'`).
- **Green against `$BASE`:** 3 (`offers five formats in the file dialog`, `refuses a type in odd casing or with a parameter`, `reads the LAST dot, so a dotted name is still refused`). None is vacuous: each preserves existing coverage of `ACCEPTED_MIME_TYPES`, `normalizeType`, and `extensionOf`'s `lastIndexOf('.')` after the old allowlist tests were deleted.
- **Removal tests found:** 0.
- **Tautology shapes found:** 0 introduced (the branch deleted two local-helper negative-control blocks and two copy-wording tests).
- **Weakened tests found:** 1 (`packages/thumbnail-preview/test/drop-highlight.test.ts:44-53`, tracked as Finding 1 above).

## Before opening the PR

- **CI readiness:** `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm check:private --range origin/main..HEAD`, `pnpm vitest run packages/thumbnail-preview`, `pnpm vitest run apps/site`, and `pnpm test:browser` all pass. Run the full `pnpm test` suite (with Postgres) before merging per `~/.claude/docs/worktrees.md` and `stillstats#796`.
- **Commit hygiene:** Fix Finding 1 (2 lines in `packages/thumbnail-preview/test/drop-highlight.test.ts`), then commit the review doc and repro or drop the repro once merged per repo convention.
- **Likely reviewer asks:** `stillstats#796` requires the PR description to state the net lines removed (`−1,280` after Finding 1's `+2` lines) and name every December 2026 audit finding in `packages/thumbnail-preview` that was left in place, with the reason.

## Verdict

**Not ready to open PR** — fix **Finding 1 (MEDIUM)** (`packages/thumbnail-preview/test/drop-highlight.test.ts:44-53`, 2-line behavioral assertion restoring non-active-zone depth coverage), verify with `node docs/reviews/stillstats-796/repro/drop-highlight-neighbour-depth.mjs` and `pnpm vitest run packages/thumbnail-preview`, and include the net lines removed plus any audit findings left in place in the PR description.

## Remediation, 2026-12-27

| Finding    | Commit                                                                                               | Proof                                                                                                                                                                                                                                                       | Comments added | Verify verdict      |
| ---------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------- |
| 1 (MEDIUM) | `8f0c27c5` stillstats#796 pre-PR review 1 finding 1: no test had the old zone's depth return to zero | red then green: `node docs/reviews/stillstats-796/repro/drop-highlight-neighbour-depth.mjs` (exit 1, then 0). `pnpm vitest run packages/thumbnail-preview` passed (12 files, 150 tests), as did `pnpm test` in two shards, `pnpm typecheck` and `pnpm lint` | 0              | proved by execution |

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

- Zone depth is asserted through the public `enter` and `leave` methods, never through a test-only reader, as the other cases in `packages/thumbnail-preview/test/drop-highlight.test.ts` do.
