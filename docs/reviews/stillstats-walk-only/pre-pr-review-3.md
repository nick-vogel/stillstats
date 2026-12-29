# Pre-PR review: stillstats-walk-only run only named steps of the browser walk (adversarial)

**Branch:** `stillstats-walk-only` vs `origin/main` (merge-base `2a9a682d`, Merge pull request #884 from nick-vogel/stillstats-881-cache-windows)
**Reviewed at:** HEAD `7888b7575fc76729644e53394c14f860824a5ae1` (stillstats-walk-only pre-PR review 2), clean working tree, 9 files total (6 outside `docs/reviews/`), +533 / -16
**Reviewed against:** `docs/reviews/stillstats-walk-only/brief.md`, `AGENTS.md`, `.claude/rules/public-repository.md`, `.claude/rules/testing.md`
**Date:** 2026-12-29
**Reviewer:** Gemini Neon (high), adversarial pass

## What was verified and how

| Check                                                                                               | Method                                                                                                                                       | Result                                                                                                                                                                                           |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unit tests                                                                                          | `pnpm exec vitest run apps/site/test/screenshot/walk-only.test.ts apps/site/test/screenshot/walk-report.test.ts`                             | Passed (2 files).                                                                                                                                                                                |
| Site typecheck                                                                                      | `pnpm --filter @creator-analytics/site typecheck`                                                                                            | Passed.                                                                                                                                                                                          |
| Lint                                                                                                | `pnpm lint`                                                                                                                                  | Passed (0 errors, 134 pre-existing warnings, 3 infos).                                                                                                                                           |
| Public repository                                                                                   | `pnpm check:private --range 2a9a682d..HEAD`                                                                                                  | Passed.                                                                                                                                                                                          |
| Attack 1: `--` option terminator in `onlyOf`                                                        | `node docs/reviews/stillstats-walk-only/repro/only-option-terminator.mjs`                                                                    | **Broke.** `onlyOf(['--'])` returned `[]` and `onlyOf(['--only', 'account menu', '--'])` returned `['account menu']` instead of throwing. Confirmed Issue 1.                                     |
| Attack 2: `onlyOf` / `picksStep` / `textsWithNoStep` edge inputs                                    | Node ESM probe testing empty, whitespace-only, missing value, positional, unknown flag, `--only --other`, `--only=-foo`, and duplicate texts | Held. All invalid forms threw; `--only=-foo` returned `['-foo']`; duplicates passed through consistently.                                                                                        |
| Attack 3: invalid CLI args refused before build                                                     | `pnpm test:browser --only ""` and `pnpm test:browser -- --only "account menu"`                                                               | Held. Both threw in `onlyOf` and exited non-zero before `vite build` started.                                                                                                                    |
| Attack 4: `reportOf` verdict guard and unmatched reporting                                          | Node ESM probe on full pass/fail, partial pass/fail, `--only "The browser walk passed."`, and duplicate unmatched texts                      | Held. Partial verdict never holds `"The browser walk passed."` or `"The browser walk failed."` and always notes a pull request needs the full walk; adversarial text fails with `passed: false`. |
| Attack 5: `state: launch chart keys` picked alone                                                   | `pnpm test:browser --only "state: launch chart keys"`                                                                                        | Held. 1 step passed, exit 0, partial pass verdict.                                                                                                                                               |
| Attack 6: `state: the tool page signed out` picked alone                                            | `pnpm test:browser --only "state: the tool page signed out"`                                                                                 | Held. `inPlaceOf(signedInStep)` populated signed-in heading tops; 1 step passed, exit 0.                                                                                                         |
| Attack 7: `route: /app/ in Revenue only at a phone width` picked alone                              | `pnpm test:browser --only "route: /app/ in Revenue only at a phone width"`                                                                   | Held. `inPlaceOf` applied Revenue only preferences; 1 step passed, exit 0.                                                                                                                       |
| Attack 8: `state: stacked charts pointer after a key` picked alone                                  | `pnpm test:browser --only "state: stacked charts pointer after a key"`                                                                       | Held. `inPlaceOf` navigated to the video screen; 1 step passed, exit 0.                                                                                                                          |
| Attack 9: `state: format set` picked alone                                                          | `pnpm test:browser --only "state: format set"`                                                                                               | Held. 1 step passed, exit 0.                                                                                                                                                                     |
| Attack 10: `What's new` banner gone picked alone                                                    | `pnpm test:browser --only "banner gone"`                                                                                                     | Held. `firstVisit` visited `/app/whats-new` first and saved the marker; 1 step passed, exit 0.                                                                                                   |
| Attack 11: case-insensitive multi `--only` with unmatched text                                      | `pnpm test:browser --only "RELEASE INDEX" --only "nonexistent-step"`                                                                         | Held. Matched `state: release index lists the releases`, reported only `No step's name holds "nonexistent-step"`, printed partial fail verdict, exit 1.                                          |
| Attack 12: `state: the retention picker keeps its place as the picks change` picked alone           | `pnpm test:browser --only "state: the retention picker keeps its place as the picks change"`                                                 | Held. 1 step passed, exit 0.                                                                                                                                                                     |
| Attack 13: caller contracts and concurrency on `walk-only.ts` and `walk-report.ts`                  | `git grep` for all references plus site typecheck and code inspection                                                                        | Cleared. Only `browser-walk.ts` and `walk-report.ts` call `walk-only.ts`; all functions are pure synchronous helpers.                                                                            |
| Attack 14: cross-step state isolation and full-walk preservation across all 180 `walk()` call sites | Balanced-block and state-mutation scan across `apps/site/test/screenshot/browser-walk.ts`                                                    | Cleared. With `only: []`, `picksStep` always returns `true` and `inPlaceOf` is a no-op; dark mode, stub, and viewport overrides restore before dependent steps.                                  |
| Attack 15: `inPlaceOf` and `firstVisit` running unpicked setup navigations                          | Code inspection of `browser-walk.ts:453-462` and `580-588`                                                                                   | Cleared. Unpicked first visits are intentional setup so later steps start on their screen and `/app/whats-new` records its marker; they are not added to `result.steps`.                         |
| Attack 16: `README.md` accuracy and repository rules                                                | Diff review, `pnpm check:private`, and em-dash scan                                                                                          | Cleared. Documentation matches CLI behavior and passes repository checks.                                                                                                                        |

**Overall:** The `--only` filtering, partial-walk verdict, unmatched-text failure, and isolated step execution held across every headless Chrome and unit-level probe. One low-severity CLI parsing break was proven: `onlyOf` silently accepts a lone or trailing `--` option terminator instead of refusing it before the build. No merge blockers were found.

## Confirmed Issues

### 1. `onlyOf` silently accepts the `--` option terminator instead of refusing it before the build — LOW

- **Location:** `apps/site/test/screenshot/walk-only.ts:11-21`
- **Attribution:** Introduced in `10b1407d` (Run only named steps of the browser walk with --only). `git show 2a9a682d:apps/site/test/screenshot/walk-only.ts` confirms the file did not exist at merge-base `2a9a682d`.
- **Real-world trigger:** A developer or agent runs `pnpm test:browser --` (or `pnpm test:browser --only "account menu" --`) in a shell. Because `pnpm` forwards `--` literally to scripts, a bare `--` silently falls through to the full 8-to-10-minute walk instead of being refused before the build. (Separately, passing `pnpm test:browser -- --only "account menu"` out of npm habit fails before the build with Node's `Unexpected argument '--only'` positional error.)

**Evidence**

```ts
export function onlyOf(argv: string[]): string[] {
  const { values } = parseArgs({
    args: argv,
    options: { only: { type: 'string', multiple: true } },
    allowPositionals: false,
  })
  const only = values.only ?? []
  if (only.some((text) => text.trim() === '')) {
    throw new Error('--only needs a part of a step\'s name, such as --only "account menu"')
  }
  return only
}
```

**Failure mode**
`node:util` `parseArgs` with `allowPositionals: false` still accepts an `option-terminator` token (`--`) when no positional tokens follow it. Calling `onlyOf(['--'])` returns `[]` (starting a full walk rather than refusing before the build), and `onlyOf(['--only', 'account menu', '--'])` returns `['account menu']` without throwing. Executed proof: `node docs/reviews/stillstats-walk-only/repro/only-option-terminator.mjs` fails with `AssertionError: Missing expected exception: Expected onlyOf(["--"]) to refuse the "--" option terminator`.

**Recommended fix**

```diff
--- a/apps/site/test/screenshot/walk-only.ts
+++ b/apps/site/test/screenshot/walk-only.ts
@@ -9,11 +9,15 @@ import { parseArgs } from 'node:util'
 /** The texts `--only` gives on the command line, none for the full walk. Throws on anything else. */
 export function onlyOf(argv: string[]): string[] {
-  const { values } = parseArgs({
+  const { values, tokens } = parseArgs({
     args: argv,
     options: { only: { type: 'string', multiple: true } },
     allowPositionals: false,
+    tokens: true,
   })
+  if (tokens.some((token) => token.kind === 'option-terminator')) {
+    throw new Error('"--" is not taken: pass --only straight to pnpm test:browser')
+  }
   const only = values.only ?? []
   if (only.some((text) => text.trim() === '')) {
     throw new Error('--only needs a part of a step\'s name, such as --only "account menu"')
```

**Remediation brief**

- **Design intent:** `onlyOf` parses `process.argv.slice(2)` before the web and site builds start, accepting only repeatable non-blank `--only <text>` flags and throwing on any other argument so the walk never starts on unintended input. Mirror `scripts/check-private-terms.mjs:40-53` by inspecting `tokens` for `kind === 'option-terminator'`. Inline values such as `--only=--` produce a `kind === 'option'` token rather than `'option-terminator'`, so they remain accepted; `['--', '--only', 'account menu']` still throws before the build via `parseArgs` rejecting the positional `'--only'`.
- **Full surface:** `apps/site/test/screenshot/walk-only.ts:11-21` (reject `option-terminator` tokens) and `apps/site/test/screenshot/walk-only.test.ts:26-34` (add `['--']` and `['--only', 'account menu', '--']` cases to the refusal table). `git grep` confirms `apps/site/test/screenshot/browser-walk.ts:205` is the only production caller of `onlyOf`.
- **Must preserve:** All existing assertions in `apps/site/test/screenshot/walk-only.test.ts` and `apps/site/test/screenshot/walk-report.test.ts`, including `onlyOf([])` returning `[]`, repeatable `--only` flags, inline `--only=-foo` / `--only=--` values, and refusal of empty, whitespace-only, missing-value, positional, and unknown-flag arguments.
- **Do not touch:** `apps/site/test/screenshot/walk-report.ts` and `apps/site/test/screenshot/browser-walk.ts` (`inPlaceOf` and `firstVisit`), which passed all executed probes (see Reviewed and Dismissed).
- **Proof:** `node docs/reviews/stillstats-walk-only/repro/only-option-terminator.mjs` (currently exits 1; must exit 0 after the fix), followed by `pnpm exec vitest run apps/site/test/screenshot/walk-only.test.ts apps/site/test/screenshot/walk-report.test.ts`.

## Reviewed and Dismissed

- held: Attack 2 (`onlyOf` / `picksStep` / `textsWithNoStep` edge inputs) - ran Node ESM probe across empty, whitespace-only, missing value, positional, unknown flag, `--only --other`, `--only=-foo`, and duplicate texts; every invalid input threw and valid inputs behaved as specified.
- held: Attack 3 (invalid CLI args refused before build) - ran `pnpm test:browser --only ""` and `pnpm test:browser -- --only "account menu"`; both exited non-zero from `onlyOf` before `vite build` ran.
- held: Attack 4 (`reportOf` verdict sentence guard and unmatched reporting) - ran Node ESM probe on full pass/fail, partial pass/fail, `--only "The browser walk passed."`, and duplicate unmatched texts; the partial verdict line never contained `"The browser walk passed."` or `"The browser walk failed."`, always stated a pull request needs the full walk, and failed on unmatched text.
- held: Attack 5 (`state: launch chart keys` picked alone) - ran `pnpm test:browser --only "state: launch chart keys"`; 1 step passed, exit 0, partial pass verdict.
- held: Attack 6 (`state: the tool page signed out` picked alone) - ran `pnpm test:browser --only "state: the tool page signed out"`; `inPlaceOf` populated `toolHeadingTopsSignedIn`, 1 step passed, exit 0.
- held: Attack 7 (`route: /app/ in Revenue only at a phone width` picked alone) - ran `pnpm test:browser --only "route: /app/ in Revenue only at a phone width"`; `inPlaceOf` set Revenue only preferences, 1 step passed, exit 0.
- held: Attack 8 (`state: stacked charts pointer after a key` picked alone) - ran `pnpm test:browser --only "state: stacked charts pointer after a key"`; `inPlaceOf` navigated to the video screen, 1 step passed, exit 0.
- held: Attack 9 (`state: format set` picked alone) - ran `pnpm test:browser --only "state: format set"`; 1 step passed, exit 0.
- held: Attack 10 (`What's new` banner gone picked alone) - ran `pnpm test:browser --only "banner gone"`; `firstVisit` visited `/app/whats-new` and saved the marker before `/app/`, 1 step passed, exit 0.
- held: Attack 11 (case-insensitive multi `--only` with unmatched text) - ran `pnpm test:browser --only "RELEASE INDEX" --only "nonexistent-step"`; matched 1 step, named only `"nonexistent-step"`, printed partial fail verdict, exit 1.
- held: Attack 12 (`state: the retention picker keeps its place as the picks change` picked alone) - ran `pnpm test:browser --only "state: the retention picker keeps its place as the picks change"`; 1 step passed, exit 0.
- cleared: Attack 13 (caller contracts and concurrency) - `apps/site/test/screenshot/browser-walk.ts:205` and `apps/site/test/screenshot/walk-report.ts:6` are the only production callers of `walk-only.ts`, site typecheck passed, and all helpers in `walk-only.ts` and `walk-report.ts` are pure synchronous functions.
- cleared: Attack 14 (cross-step state isolation and full-walk preservation) - `apps/site/test/screenshot/walk-only.ts:26-27` returns `true` for every step when `only` is empty and `apps/site/test/screenshot/browser-walk.ts:454` skips `inPlaceOf` when `picksStep` is true, so the full walk runs identically; state-mutation scan across all 180 `walk()` sites confirmed dark-mode, stub, and viewport resets cover dependent steps.
- cleared: Attack 15 (`inPlaceOf` and `firstVisit` running unpicked setup navigations) - `apps/site/test/screenshot/browser-walk.ts:453-462` and `580-588` intentionally perform first-pass route visits for downstream screen state and the `What's new` marker without adding unpicked steps to `result.steps`.
- cleared: Attack 16 (`README.md` accuracy and repository rules) - `README.md:56` matches the implemented CLI and verdict contract, `pnpm check:private --range 2a9a682d..HEAD` passed, and no em-dashes appear in changed files.

## Verdict

**No merge blockers.** 0 CRITICAL, 0 HIGH, 0 MEDIUM, 1 LOW (follow-up: Finding 1).
