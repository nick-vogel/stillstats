# Pre-PR review: stillstats#796 Remove unneeded lines in thumbnail-preview (adversarial)

**Branch:** `stillstats-796-thumbnail-lines` vs `origin/main` (merge-base `be51c9ed`, `Merge pull request #786 from nick-vogel/stillstats-785-shard-flag-values`)
**Reviewed at:** HEAD `19c3c382` (`stillstats#796 pre-PR review 2`), working tree clean, 21 files total (+547 / −1,535; 18 files in `packages/thumbnail-preview`, +255 / −1,535)
**Reviewed against:** `nick-vogel/stillstats#796`, `AGENTS.md`, `.claude/rules/testing.md`, `.claude/rules/public-repository.md`, `.claude/rules/youtube-test-limits.md`
**Date:** 2026-12-27
**Reviewer:** Gemini 4 Neon (high reasoning effort), adversarial pass

## What was verified and how

| Check                                                                                                  | Method                                                                                                                                                                    | Result                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Package typecheck and full workspace typecheck                                                         | `pnpm --filter @creator-analytics/thumbnail-preview typecheck` and `pnpm typecheck`                                                                                       | passed                                                                                                                                          |
| Package unit suite                                                                                     | `pnpm exec vitest run packages/thumbnail-preview/test/`                                                                                                                   | passed (12 files, 150 tests)                                                                                                                    |
| Site unit suite and build                                                                              | `pnpm exec vitest run apps/site/src/ apps/site/test/site.test.ts` and `pnpm --filter @creator-analytics/site build`                                                       | passed (7 files, 134 tests; site build succeeded)                                                                                               |
| Repo lint and test-limits check                                                                        | `pnpm lint`                                                                                                                                                               | passed (exit 0, 0 errors)                                                                                                                       |
| Public repository private-terms check                                                                  | `pnpm check:private --range origin/main..HEAD`                                                                                                                            | passed (exit 0)                                                                                                                                 |
| Attack 1: `styles.css` focus-mode computed style differential                                          | Real headless Chrome comparing `$BASE` vs `HEAD` `styles.css` across 280 selector-state snapshots (light/dark page x light/dark focus stage x rest/hover on 14 selectors) | held (0 diffs)                                                                                                                                  |
| Attack 2: `accept-image.ts` and `assign-files.ts` differential                                         | Node script comparing `$BASE` vs `HEAD` across 40 edge-case files and 32 slot-occupancy/target states x 7 file batches                                                    | held (0 diffs)                                                                                                                                  |
| Attack 3: `slot-state.ts` `revoke()` without guard                                                     | Node script executing `toolReducer` `removed` under real Node `URL.revokeObjectURL` and with `URL.revokeObjectURL = undefined`                                            | held (real Node succeeded; missing global unreachable in supported runtimes)                                                                    |
| Attack 4: `slot-state.ts` `toolReducer` unknown action                                                 | Code trace of `src/index.ts` exports and `ToolAction` callers, plus runtime probe with cast action                                                                        | cleared (not exported, closed TS union enforced by `tsc`)                                                                                       |
| Attack 5: `assign-files.ts` `overflowMessage` singular `dropped`                                       | Exhaustive check of `planAssignment` over all 32 occupancy/target states with 1-file input                                                                                | held (0 reachable cases; `assignments >= 1` and `overflow >= 1` imply `dropped >= 2`)                                                           |
| Attack 6 & 7: `slot-state.test.ts` non-persistence regression tests for `newBadge` and `conversion`    | `node docs/reviews/stillstats-796/repro/slot-state-non-persistence.mjs` (mutating `slot-state.ts` to persist `newBadge` and `conversion` across `initialToolState()`)     | **broke** (`$BASE` failed both; `HEAD` passed full file for `newBadge` and isolated test for `conversion`)                                      |
| Attack 8: `slot-state.test.ts` `new-badge-selected` overwriting `modeSource`                           | `node docs/reviews/stillstats-796/repro/slot-state-new-badge-mode-source.mjs` (mutating `new-badge-selected` to set `modeSource: 'detected'`)                             | **broke** (`$BASE` failed; `HEAD` passed all 53 tests)                                                                                          |
| Attack 9: `drop-highlight.test.ts` mutation suite                                                      | 5 mutants of `drop-highlight.ts` run against `$BASE` and `HEAD` `drop-highlight.test.ts`                                                                                  | held (every mutant killed by `$BASE` still fails on `HEAD`)                                                                                     |
| Attack 10: `accept-image.test.ts` mutation suite                                                       | 4 mutants of `accept-image.ts` run against `$BASE` and `HEAD` `accept-image.test.ts`                                                                                      | held (logic mutants killed; prose wording check removed per `.claude/rules/testing.md` rule 2)                                                  |
| Attack 11: `assign-files.test.ts`, `mismatch-notice.test.ts`, `thumbnail-sizes.test.ts` mutation suite | Mutants for `"not added"` wording, `TILE_MARKER`, and `descriptionLines` spread                                                                                           | held / cleared (`assign-files` and `thumbnail-sizes` mutants killed; `TILE_MARKER` covered by `apps/site/test/screenshot/browser-walk.ts:1814`) |
| Attack 12: `thumbnail-tool.tsx` `onSurfaceChange={setSurface}` focus mode toggle                       | Real headless Chrome on built `apps/site/dist/tools/thumbnail-preview.html` toggling Light/Dark repeatedly and exiting focus mode                                         | held (0 console exceptions, classes and computed surface colors updated)                                                                        |
| Removed exports/fields caller check and comment-only files                                             | `git grep` across `apps/`, `packages/`, `scripts/`, `evals/`, `lint/` and diff inspection                                                                                 | cleared (0 callers; comment-only diffs changed no logic or assertions)                                                                          |

**Overall:** Every runtime code and CSS cleanup in `packages/thumbnail-preview/src/` held under real headless Chrome and differential execution against `origin/main` (`be51c9ed`). Two test removals in `packages/thumbnail-preview/test/slot-state.test.ts` broke `stillstats#796`'s explicit rule that a test goes only when another test still fails for the same regression (or `.claude/rules/testing.md` forbids it): both weakened tests let real `slot-state.ts` regressions pass on `HEAD` where `be51c9ed` failed. Restore those assertions before merging.

## Confirmed Issues

### 1. Weakened `slot-state.test.ts` tests no longer catch `newBadge` or `conversion` persisting across fresh loads — MEDIUM

- **Location:** `packages/thumbnail-preview/test/slot-state.test.ts:904-906` and `packages/thumbnail-preview/test/slot-state.test.ts:917-919`
- **Attribution:** introduced by `da73935c` (`stillstats#796 Remove the unneeded lines in the thumbnail preview package`); confirmed via `git show be51c9ed:packages/thumbnail-preview/test/slot-state.test.ts` lines 1005-1039 and `git log --oneline --reverse -S "remembered the last" be51c9ed..HEAD`
- **Real-world trigger:** A future change stores `newBadge` or `conversion` in module state or storage so the tool remembers the choice across loads, silently breaking the non-persistence invariant documented at `packages/thumbnail-preview/src/slot-state.ts:89` (a returning load would hide the New badge by default or add storage not listed in the privacy inventory). MEDIUM, capped: production `src/slot-state.ts` does not persist either field today, so there is no active runtime bug, and this finding enforces `stillstats#796`'s explicit no-regression-loss rule for test removals.

**Evidence**

```ts
// packages/thumbnail-preview/test/slot-state.test.ts:904-906
  it('starts at luminance on a fresh initialToolState', () => {
    assert.equal(initialToolState().conversion, 'luminance')
  })

// packages/thumbnail-preview/test/slot-state.test.ts:917-919
  it('starts on show on a fresh initialToolState', () => {
    assert.equal(initialToolState().newBadge, 'show')
  })
```

**Failure mode**

Mutating `packages/thumbnail-preview/src/slot-state.ts` so `new-badge-selected` writes to module-level state read by `initialToolState()` -> all 53 tests in `packages/thumbnail-preview/test/slot-state.test.ts` pass on `HEAD` (whereas `be51c9ed` failed), because `starts on show on a fresh initialToolState` runs before any `new-badge-selected` action and the following test restores `'show'`. Applying the same persistence mutant to `conversion` passes `starts at luminance on a fresh initialToolState` in isolation on `HEAD` (whereas `be51c9ed` failed); full-file execution on `HEAD` only fails accidentally due to execution order after `keeps the conversion across preview-selected and mode-selected`. Neither removed check violates `.claude/rules/testing.md`, and no other test in the repository guards non-persistence of `newBadge` or `conversion` across loads.

**Recommended fix**

```diff
--- a/packages/thumbnail-preview/test/slot-state.test.ts
+++ b/packages/thumbnail-preview/test/slot-state.test.ts
@@ -903,6 +903,12 @@ describe('the conversion selector', () => {
 
   it('starts at luminance on a fresh initialToolState', () => {
     assert.equal(initialToolState().conversion, 'luminance')
+    toolReducer(initialToolState(), { type: 'conversion-selected', conversion: 'red' })
+    assert.equal(
+      initialToolState().conversion,
+      'luminance',
+      'a fresh load remembered the last conversion',
+    )
   })
 })
 
@@ -916,6 +922,8 @@ describe('the New badge toggle (#63)', () => {
 
   it('starts on show on a fresh initialToolState', () => {
     assert.equal(initialToolState().newBadge, 'show')
+    toolReducer(initialToolState(), { type: 'new-badge-selected', newBadge: 'hide' })
+    assert.equal(initialToolState().newBadge, 'show', 'a fresh load remembered the last toggle')
   })
 
   it('changes the toggle and NOTHING else on new-badge-selected', () => {
```

**Remediation brief**

- **Design intent:** `preview`, `conversion`, and `newBadge` are deliberately not persisted across loads (`packages/thumbnail-preview/src/slot-state.ts:89-93`): each answers one question about one design and writes no storage key or cookie. `stillstats#796` requires that a test assertion is removed only when another test still fails for the same regression or `.claude/rules/testing.md` forbids it.
- **Full surface:** `packages/thumbnail-preview/test/slot-state.test.ts:904-906` and `packages/thumbnail-preview/test/slot-state.test.ts:917-919`. No production file changes.
- **Must preserve:** All 53 tests in `packages/thumbnail-preview/test/slot-state.test.ts` and all 150 tests across `packages/thumbnail-preview/test/` stay green, with zero new comments and clean `pnpm lint`.
- **Do not touch:** `packages/thumbnail-preview/src/slot-state.ts` (already pure and non-persisting; all runtime checks held).
- **Proof:** `node docs/reviews/stillstats-796/repro/slot-state-non-persistence.mjs` (currently exits 1 showing both persistence mutants survive; must exit 0 after the fix, alongside `pnpm exec vitest run packages/thumbnail-preview/test/slot-state.test.ts`).

### 2. Removing the reverse-direction `new-badge-selected` check left `modeSource: 'selected'` uncovered — MEDIUM

- **Location:** `packages/thumbnail-preview/test/slot-state.test.ts:921-959`
- **Attribution:** introduced by `da73935c` (`stillstats#796 Remove the unneeded lines in the thumbnail preview package`); confirmed via `git show be51c9ed:packages/thumbnail-preview/test/slot-state.test.ts` lines 1075-1086 and `git log --oneline --reverse -S "is independent of Format, Preview and Conversion in both directions" be51c9ed..HEAD`
- **Real-world trigger:** A future edit to `case 'new-badge-selected'` in `packages/thumbnail-preview/src/slot-state.ts` resets `modeSource` to `'detected'` (or `mode` to `'landscape'`), causing a creator who manually selected Format to see the wrong format or the `"Shorts was set from your first image"` hint after toggling the New badge. MEDIUM, capped: production `src/slot-state.ts` returns `{ ...state, newBadge: action.newBadge }` cleanly today, and this finding enforces `stillstats#796`'s explicit rule against removing a test when no surviving test catches the same regression.

**Evidence**

```ts
// packages/thumbnail-preview/test/slot-state.test.ts:921-927
  it('changes the toggle and NOTHING else on new-badge-selected', () => {
    let before = run(initialToolState(), ...fill('A', 'first.png'), ...fill('B', 'second.png'))
    before = toolReducer(before, { type: 'title-changed', slot: 'A', title: 'Six months of this' })
    before = toolReducer(before, { type: 'preview-selected', preview: 'grayscale' })
    before = toolReducer(before, { type: 'conversion-selected', conversion: 'red' })
    assert.equal(before.newBadge, 'show')
```

**Failure mode**

On `be51c9ed`, `is independent of Format, Preview and Conversion in both directions` put the state into `modeSource: 'selected'` before dispatching `new-badge-selected: 'show'` and asserting `modeSource` stayed `'selected'`. On `HEAD`, those reverse-direction assertions were deleted on the assumption that `changes the toggle and NOTHING else on new-badge-selected` already covered all other fields. However, unlike `changes conversion and NOTHING else on conversion-selected` (`packages/thumbnail-preview/test/slot-state.test.ts:845`), `changes the toggle and NOTHING else on new-badge-selected` never dispatches `mode-selected`, leaving `before.mode` at `'landscape'` and `before.modeSource` at `'detected'`. Mutating `case 'new-badge-selected'` to return `{ ...state, newBadge: action.newBadge, modeSource: 'detected' }` now passes all 53 tests in `packages/thumbnail-preview/test/slot-state.test.ts` on `HEAD` (whereas `be51c9ed` failed).

**Recommended fix**

```diff
--- a/packages/thumbnail-preview/test/slot-state.test.ts
+++ b/packages/thumbnail-preview/test/slot-state.test.ts
@@ -921,6 +921,7 @@ describe('the New badge toggle (#63)', () => {
   it('changes the toggle and NOTHING else on new-badge-selected', () => {
     let before = run(initialToolState(), ...fill('A', 'first.png'), ...fill('B', 'second.png'))
     before = toolReducer(before, { type: 'title-changed', slot: 'A', title: 'Six months of this' })
+    before = toolReducer(before, { type: 'mode-selected', mode: 'shorts' })
     before = toolReducer(before, { type: 'preview-selected', preview: 'grayscale' })
     before = toolReducer(before, { type: 'conversion-selected', conversion: 'red' })
     assert.equal(before.newBadge, 'show')
```

**Remediation brief**

- **Design intent:** `new-badge-selected` must touch only `newBadge`, leaving slots, titles, `mode`, `modeSource`, `preview`, `conversion`, and `loads` unchanged. Setting `before` to non-default creator-selected state (`mode: 'shorts'`, `modeSource: 'selected'`), matching `changes conversion and NOTHING else on conversion-selected` at `packages/thumbnail-preview/test/slot-state.test.ts:845`, ensures `exceptNewBadge` catches regressions that reset `mode` to `'landscape'` or `modeSource` to `'detected'`/`'default'` without re-adding the deleted duplicate block.
- **Full surface:** `packages/thumbnail-preview/test/slot-state.test.ts:921-939`. No production file changes.
- **Must preserve:** Keep both filled slots (`A` and `B`), the title on `A`, `preview: 'grayscale'`, `conversion: 'red'`, `before.newBadge === 'show'`, and both the `hide` and restored `show` `exceptNewBadge` assertions. All 53 tests in `packages/thumbnail-preview/test/slot-state.test.ts` and all 150 tests in `packages/thumbnail-preview/test/` must pass.
- **Do not touch:** `packages/thumbnail-preview/test/slot-state.test.ts:941-959` (`keeps the toggle across Format, Preview and Conversion` stays compact; no need to re-add its deleted reverse-direction block once `changes the toggle and NOTHING else` exercises `mode-selected`).
- **Proof:** `node docs/reviews/stillstats-796/repro/slot-state-new-badge-mode-source.mjs` (currently exits 1 showing the `modeSource: 'detected'` mutant survives; must exit 0 after the fix, alongside `pnpm exec vitest run packages/thumbnail-preview/test/slot-state.test.ts`).

## Reviewed and Dismissed

- held: `packages/thumbnail-preview/src/styles.css` focus-mode rule removals — headless Chrome differential against `be51c9ed` across 280 selector-state snapshots (light/dark page x light/dark focus stage x rest/hover on `.t-vtitle`, `.t-rail__ctx`, `.t-rail__px`, `.t-rail__scroll`, `.t-tag`, `.t-seg`, `.t-seg__label`, `.t-seg button`, `.t-button`, `.t-focusbar__exit`, `.t-tile img`) produced 0 diffs.
- held: `packages/thumbnail-preview/src/accept-image.ts` and `src/assign-files.ts` differential against `be51c9ed` — 40 edge-case files (empty MIME, parameterized/uppercase MIME, leading/trailing dots, prototype property names, boundary/negative/NaN/Infinity sizes, oversized SVG/HEIC) and 32 slot-occupancy/target states x 7 batches produced 0 diffs in refusal, assignment, rejection message, or overflow message.
- held: `packages/thumbnail-preview/src/slot-state.ts:193` `revoke()` guard removal — real Node `URL.revokeObjectURL` succeeded on a synthetic `blob:` URL; stubbing `URL.revokeObjectURL = undefined` threw `TypeError`, which is unreachable in supported runtimes because Node >=24 and all browsers implement it and `packages/thumbnail-preview/src/thumbnail-tool.tsx:113,124,142` already call `URL.createObjectURL`/`URL.revokeObjectURL` unconditionally.
- cleared: `packages/thumbnail-preview/src/slot-state.ts:210` `toolReducer` `default: return state` removal — `packages/thumbnail-preview/src/index.ts:1-2` does not export `toolReducer`, `ToolAction` is a closed 9-case TypeScript union verified by `tsc`, and `thumbnail-tool.tsx` is the only production caller.
- held: `packages/thumbnail-preview/src/assign-files.ts:113` `overflowMessage` removal of singular `files()` helper — exhaustive check over all 32 occupancy/target states proved `planAssignment` never reaches line 113 with `dropped === 1`, and `thumbnail-tool.tsx:161` passes only `planAssignment`'s output.
- held: `packages/thumbnail-preview/test/drop-highlight.test.ts` mutation audit after removing `current()` and `depthOf()` — all four mutants killed by `be51c9ed` (`reset` clearing only `over`, `leave` skipping non-active zones, `leave` not flooring at 0, `leave` clearing any zone at 0) still fail on `HEAD`.
- held: `packages/thumbnail-preview/test/accept-image.test.ts` mutation audit — `refused-before-size`, `indexOf` vs `lastIndexOf`, and missing leading-dot guard mutants all still fail on `HEAD`; `TOO_LARGE_MESSAGE` prose wording check was removed per `.claude/rules/testing.md` rule 2.
- held: `packages/thumbnail-preview/test/assign-files.test.ts` and `test/thumbnail-sizes.test.ts` mutation audit — `overflowMessage` `"not added"` wording remains pinned by `assign-files.test.ts:184`, and spreading `descriptionLines` onto another `beside` tile still fails `thumbnail-sizes.test.ts:261-265`.
- cleared: `packages/thumbnail-preview/test/mismatch-notice.test.ts` removal of `TILE_MARKER === 'Cropped'` check — `apps/site/test/screenshot/browser-walk.ts:1814` still fails if any Shorts tile head lacks the `'Cropped'` marker.
- held: `packages/thumbnail-preview/src/thumbnail-tool.tsx:547` passing `setSurface` directly to `Toolbar` `onSurfaceChange` — verified in real headless Chrome on built `apps/site/dist/tools/thumbnail-preview.html` through repeated Light/Dark toggles and focus-mode exit with 0 console exceptions; `segmented-control.tsx:37` passes only string option values.
- cleared: removed exports and fields across `accept-image.ts`, `drop-highlight.ts`, `slot-state.ts`, and `thumbnail-sizes.ts` (`ACCEPTED_EXTENSIONS`, `'needs-decode'`, `MODES`, `PREVIEWS`, `CONVERSIONS`, `NEW_BADGE_VISIBILITIES`, `SURFACES`, `LOAD_SOURCES`, `current`, `depthOf`, `TitleProvenance`, `provenance`) — `git grep` across `apps/`, `packages/`, `scripts/`, `evals/`, and `lint/` found 0 callers and `pnpm typecheck` passed.
- cleared: `packages/thumbnail-preview/src/slots.tsx`, `src/grayscale-weights.ts`, `test/grayscale-weights.test.ts`, `src/mismatch-notice.ts`, and `src/youtube.css` — diff inspection confirmed comment-only edits with no code, CSS declaration, or test assertion changes.

## Verdict

**Not ready to merge as-is.** 2 confirmed MEDIUM breaks (merge blockers), 0 CRITICAL, 0 HIGH, 0 LOW:

- **Blockers (fix before merge):** Finding 1 (`slot-state.test.ts` non-persistence checks for `newBadge` and `conversion`) and Finding 2 (`slot-state.test.ts` `new-badge-selected` coverage with `modeSource: 'selected'`).
- **Follow-ups:** none.

## Remediation, 2026-12-27

| Finding    | Commit                                                                                                                     | Proof                                                                                                          | Comments added | Verify verdict      |
| ---------- | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------- | ------------------- |
| 1 (MEDIUM) | `8d166eaf` stillstats#796 pre-PR review 3 finding 1: no test caught the New badge or the conversion surviving a fresh load | red then green: `node docs/reviews/stillstats-796/repro/slot-state-non-persistence.mjs` (exit 1, then 0)       | 0              | proved by execution |
| 2 (MEDIUM) | `ddf4041e` stillstats#796 pre-PR review 3 finding 2: no test caught the New badge toggle undoing a chosen Format           | red then green: `node docs/reviews/stillstats-796/repro/slot-state-new-badge-mode-source.mjs` (exit 1, then 0) | 0              | proved by execution |

With both fixes in place, `pnpm exec vitest run packages/thumbnail-preview/test/` passed (12 files, 150 tests), as did `pnpm typecheck`, `pnpm lint` and the full suite in two shards (341 files, 8,859 passed, 2 expected failures).

With only finding 1 fixed, the full `pnpm test` run failed: two tests in `apps/api/src/user-quota.test.ts` hit the 5-second timeout, and one unhandled Postgres disconnect came from `apps/api/src/scoped-quota-concurrency.test.ts`. Both files passed when rerun alone on the same tree (8 tests), and again in the later full run. A likely cause, not measured: other worktrees' suites had the machine at a load average of about 53 on 14 cores.

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions

- A default that must not survive a load is tested by making a choice first and then reading a fresh `initialToolState()`, so the test fails on its own and does not lean on the order of the cases.
- A "changes X and NOTHING else" case starts from values the creator chose, `mode-selected` included, as `changes conversion and NOTHING else on conversion-selected` does.
