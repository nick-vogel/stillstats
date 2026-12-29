# Pre-PR review: stillstats-walk-only Run only named steps of the browser walk

**Branch:** `stillstats-walk-only` vs `origin/main` (merge-base `2a9a682d113d9ccafdad8dc16db261a0cce55f98`, "Merge pull request #884 from nick-vogel/stillstats-881-cache-windows")
**Reviewed at:** HEAD `10b1407daa50425c10c69c376f7cae20ac4479fe` ("Run only named steps of the browser walk with --only"), 7 files total, +192 / -16 (working tree clean)
**Reviewed against:** `docs/reviews/stillstats-walk-only/brief.md`, `AGENTS.md`, `.claude/rules/` (`public-repository`, `testing`), global rules (`tests-can-go-red`, `tests-state-a-rule`, `comments-must-be-load-bearing`, `whole-surface-of-a-change`, `nearest-in-repo-precedent`, `leave-the-code-better`, `test-every-fallback-path`)
**Date:** 2026-12-29
**Reviewer:** Gemini through Antigravity (gemini-4-neon, high reasoning effort) + verify pass

Local runs used Node v26.3.0, while `package.json` asks for `>=24.22.1 <25`.

## What was verified and how

| Check                                                                   | Method                                                                                                                                                                                                                                                                                                                                                                                                     | Result                                                                                                                                                                                                                                            |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Working surface and SHAs                                                | `git merge-base origin/main HEAD`, `git diff --name-status "$BASE"`, `git status --porcelain`, `git cat-file -t` on `2a9a682d` and `10b1407d`                                                                                                                                                                                                                                                              | 7 files (+192 / -16), 1 commit (`10b1407d`), clean working tree, both SHAs verified                                                                                                                                                               |
| Screenshot unit suite                                                   | `pnpm exec vitest run apps/site/test/screenshot/`                                                                                                                                                                                                                                                                                                                                                          | Passed: 7 files, 42 tests (`walk-only.test.ts` 8/8, `walk-report.test.ts` 10/10)                                                                                                                                                                  |
| Typecheck (full monorepo)                                               | `pnpm typecheck`                                                                                                                                                                                                                                                                                                                                                                                           | Passed: 19/19 workspace projects clean (including `@creator-analytics/site` `tsconfig.json` and `test/tsconfig.json`)                                                                                                                             |
| Lint and private-term check                                             | `pnpm lint`, `pnpm exec biome check` on all 5 changed TS files, `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                                                                                             | All exited 0; 0 diagnostics on touched lines (4 pre-existing warnings + 1 info on untouched lines of `browser-walk.ts`)                                                                                                                           |
| CLI refusal before build                                                | `pnpm test:browser --only ""`, `pnpm test:browser -- --only ""`, `pnpm test:browser --onyl foo`, `pnpm test:browser foo`, `node -e` on `onlyOf(["--"])` and `onlyOf(["--only", "account menu", "--"])`                                                                                                                                                                                                     | Empty text, positional text, and unknown flag all failed before build with exit 1; bare `["--"]` returned `[]` (Finding 3)                                                                                                                        |
| Isolated headless Chrome runs                                           | `pnpm test:browser --only "account menu"`, plus `node apps/site/test/screenshot/browser-walk.ts --only "<step>"` for 5 isolated steps across every `inPlaceOf` seam (`state: the tool page signed out`, `state: stacked charts pointer after a key`, `state: launch chart nearest point`, `route: /app/ in Revenue only in dark mode at a phone width`, `state: format set`) and unmatched `"acount menu"` | All 6 matched runs passed in ~20 to 23s each with partial-walk verdict; `"acount menu"` failed with exit 1 and named `"acount menu"`                                                                                                              |
| Static inter-step dependency audit                                      | Scanned all 180 `await walk(` sites in `browser-walk.ts` for DOM reads before navigation, outer mutable state, `stub.*` calls, `localStorage`, and `Emulation`/`Fetch` resets                                                                                                                                                                                                                              | Every non-navigating step starts on a screen guaranteed by `firstVisit`, an `inPlaceOf`, or a surrounding `finally`; all `stub.*` overrides are paired with resets                                                                                |
| Tautology audit (Phase 4.5)                                             | Extracted `$BASE` (`2a9a682d`) `walk-report.ts` and a minimal stub `walk-only.ts` into `mktemp -d`, ran `walk-report.test.ts` and `walk-only.test.ts` against them, plus mutated `textsWithNoStep` to return all `only` texts                                                                                                                                                                              | Caught 2 MEDIUM defects in `walk-report.test.ts` (Findings 1 and 2); `walk-only.test.ts` cleared (7/8 red against stub, 1 tests the empty default)                                                                                                |
| Full `pnpm test:browser` (325 steps)                                    | Not run                                                                                                                                                                                                                                                                                                                                                                                                    | Full headless Chrome walk takes 8 to 10 minutes; verified by code inspection that `picksStep([], name)` is always `true`, making every `inPlaceOf` a no-op and running every step identically to `$BASE`. Run the full walk before opening the PR |
| Full `pnpm test` (Postgres/RLS), `pnpm test:tooling`, `pnpm test:evals` | Not run                                                                                                                                                                                                                                                                                                                                                                                                    | No database, API, UI, script, or eval files changed; Testcontainers infrastructure was not started                                                                                                                                                |

**Overall:** The `--only` filtering, partial-walk verdict, pre-build argument validation, and `inPlaceOf` state preservation in `browser-walk.ts` work as specified and passed live headless Chrome checks across every `inPlaceOf` seam. However, the tautology audit caught two MEDIUM test defects introduced in `apps/site/test/screenshot/walk-report.test.ts`: one new test passes unchanged against `$BASE` and leaves the failed partial-walk verdict unasserted, and another carries a stray comma in its negative assertion so it cannot fail when matched texts leak into the unmatched list. One LOW CLI edge case in `apps/site/test/screenshot/walk-only.ts` also lets bare `--` silently start a full walk and rejects `pnpm test:browser -- --only "..."` with a raw positional error. Fix the two MEDIUM test findings and run the full `pnpm test:browser` walk before opening the PR.

## Approach decisions

- Strip a leading `--` only when arguments follow it (`argv[0] === '--' && argv.length > 1`), and reject any remaining `option-terminator` token with `parseArgs({ ..., tokens: true })`, combining the pnpm `--` forwarding precedent in `apps/api/src/cold-cache-walk.ts:431` and `apps/api/src/perf-pull.ts:106` with the bare-`--` rejection in `scripts/check-private-terms.mjs:53`.

## Confirmed Issues

### 1. New partial-walk failure test passes unchanged against `$BASE` and does not assert the partial-walk failure verdict (`tests-can-go-red`, `tests-state-a-rule`) — MEDIUM

- **Location:** `apps/site/test/screenshot/walk-report.test.ts:112-121`
- **Attribution:** Introduced by `10b1407daa50425c10c69c376f7cae20ac4479fe` (`git show 2a9a682d113d9ccafdad8dc16db261a0cce55f98:apps/site/test/screenshot/walk-report.test.ts` ends at line 101).
- **Real-world trigger:** If a future edit to `apps/site/test/screenshot/walk-report.ts` outputs `"The browser walk failed."` when `run.only` is non-empty and `passed` is `false` (for example, guarding only the passing verdict with `run.only.length === 0`), the entire screenshot test suite stays green even though brief criterion 3 requires that a partial walk's verdict never holds the full walk's sentence and says a pull request needs the full walk.

**Evidence**

```ts
  test('a walk of picked steps fails on a violation as the full walk does', () => {
    const { passed, text } = reportOf({
      ...clean,
      only: ['account menu'],
      steps: ['state: account menu open'],
      failedSteps: [{ step: 'state: account menu open', error: 'No menu opened' }],
    })
    expect(passed).toBe(false)
    expect(text).toContain('state: account menu open did not complete: No menu opened')
  })
```

**Failure mode** — Against `$BASE`'s `walk-report.ts` (which has no `--only` support and always prints `"The browser walk failed."`), running this test passes green (`✓ a walk of picked steps fails on a violation as the full walk does`) because it ignores `only` and checks only `passed === false` and the pre-existing `failedSteps` line. In addition, the test name claims a CSP `"violation"` while passing `failedSteps` rather than `violations`, duplicating the existing test at lines 85 to 92.

**Recommended fix**

```diff
-  test('a walk of picked steps fails on a violation as the full walk does', () => {
+  test('a failing walk of picked steps reports the failure and never reads as the full walk', () => {
     const { passed, text } = reportOf({
       ...clean,
       only: ['account menu'],
       steps: ['state: account menu open'],
-      failedSteps: [{ step: 'state: account menu open', error: 'No menu opened' }],
+      violations: [
+        {
+          step: 'state: account menu open',
+          source: 'listener',
+          directive: 'style-src-attr',
+          blockedUri: 'inline',
+          sample: 'color:red',
+          location: '',
+        },
+      ],
     })
     expect(passed).toBe(false)
-    expect(text).toContain('state: account menu open did not complete: No menu opened')
+    expect(text).toContain('state: account menu open: style-src-attr blocked inline')
+    expect(text).not.toContain('The browser walk failed.')
+    expect(text).toContain('--only')
+    expect(text).toContain('pull request')
   })
```

**Remediation brief**

- **Design intent:** `reportOf` (`apps/site/test/screenshot/walk-report.ts:63-111`) formats the browser walk report and computes `passed`. When `run.only.length > 0`, both the passing and failing verdicts must differ from the full walk's `"The browser walk passed."` / `"The browser walk failed."` sentences and state that a pull request needs the full walk. Every test in `walk-report.test.ts` added by this branch must fail against `$BASE`'s `walk-report.ts` and assert a rule introduced by `--only`.
- **Full surface:** `apps/site/test/screenshot/walk-report.test.ts:112-121` (and verify lines 103 to 110 cover the passing partial verdict beside it).
- **Must preserve:** Existing passing assertions for `failedSteps` (`walk-report.test.ts:85-92`) and `violations` (`walk-report.test.ts:23-41`), and `pnpm exec vitest run apps/site/test/screenshot/walk-report.test.ts` (10/10 tests) plus `pnpm --filter @creator-analytics/site typecheck`.
- **Do not touch:** `apps/site/test/screenshot/walk-report.ts` (its verdict logic already passes this assertion; only the test is defective).
- **Proof:** Copy `$BASE:apps/site/test/screenshot/walk-report.ts` and current `walk-report.test.ts` into `mktemp -d` and run Vitest; before the fix, the test passes green against `$BASE`, and after the fix, all 3 `--only` tests fail red against `$BASE` and all 10 pass on HEAD:

  ```sh
  TMP=$(mktemp -d) && trap 'rm -rf "$TMP"' EXIT && git show 2a9a682d113d9ccafdad8dc16db261a0cce55f98:apps/site/test/screenshot/walk-report.ts > "$TMP/walk-report.ts" && cp apps/site/test/screenshot/walk-report.test.ts "$TMP/walk-report.test.ts" && pnpm exec vitest run --root "$TMP" walk-report.test.ts
  ```

  Then confirm green on HEAD with `pnpm exec vitest run apps/site/test/screenshot/walk-report.test.ts`.

### 2. Negative assertion in unmatched-text test carries a stray comma and cannot go red (`tests-can-go-red`) — MEDIUM

- **Location:** `apps/site/test/screenshot/walk-report.test.ts:131`
- **Attribution:** Introduced by `10b1407daa50425c10c69c376f7cae20ac4479fe` (`git show 2a9a682d113d9ccafdad8dc16db261a0cce55f98:apps/site/test/screenshot/walk-report.test.ts` has no unmatched-text test).
- **Real-world trigger:** If `walk-report.ts` or `textsWithNoStep` fails to filter matched `--only` texts and reports every `--only` text as unmatched (e.g., printing both `No step's name holds "account menu"` and `No step's name holds "acount menu"`), this test still passes green, hiding the regression.

**Evidence**

```ts
  test('a picked text that no step holds fails the walk and is named, so a typo never passes', () => {
    const { passed, text } = reportOf({
      ...clean,
      only: ['account menu', 'acount menu'],
      steps: ['state: account menu open'],
    })
    expect(passed).toBe(false)
    expect(text).toContain('"acount menu"')
    expect(text).not.toContain('"account menu",')
  })
```

**Failure mode** — `apps/site/test/screenshot/walk-report.ts:93` emits one line per unmatched text with no trailing comma (`No step's name holds ${JSON.stringify(text)}`). Because line 131 checks `not.toContain('"account menu",')` with a comma inside the string, mutating `textsWithNoStep` in `mktemp -d` to return `[...only]` produced `No step's name holds "account menu"\nNo step's name holds "acount menu"` and the test still passed (1/1 passed). Removing the comma makes the same mutant fail immediately.

**Recommended fix**

```diff
     expect(passed).toBe(false)
     expect(text).toContain('"acount menu"')
-    expect(text).not.toContain('"account menu",')
+    expect(text).not.toContain('"account menu"')
   })
```

**Remediation brief**

- **Design intent:** `reportOf` (`apps/site/test/screenshot/walk-report.ts:92-93`) calls `textsWithNoStep(run.only, run.steps)` and prints one `No step's name holds "<text>"` line for each unmatched `--only` text, never naming texts that matched a step. The test at lines 123 to 132 must fail if a matched `--only` text is reported as unmatched.
- **Full surface:** `apps/site/test/screenshot/walk-report.test.ts:131`.
- **Must preserve:** `apps/site/test/screenshot/walk-report.test.ts` (10/10 passing on HEAD).
- **Do not touch:** `apps/site/test/screenshot/walk-report.ts:92-93` (one line per unmatched text, no comma, is the intended format).
- **Proof:** Run `walk-report.test.ts` against a stubbed `walk-only.ts` whose `textsWithNoStep` returns `[...only]`; before the fix the test passes, and after the fix it fails on line 131:

  ```sh
  TMP=$(mktemp -d) && trap 'rm -rf "$TMP"' EXIT && cp apps/site/test/screenshot/walk-report.ts apps/site/test/screenshot/walk-report.test.ts "$TMP/" && printf 'export const onlyOf = (a: string[]) => a\nexport const picksStep = () => true\nexport const textsWithNoStep = (o: readonly string[]) => [...o]\n' > "$TMP/walk-only.ts" && pnpm exec vitest run --root "$TMP" walk-report.test.ts -t "a picked text that no step holds"
  ```

  Then confirm green on HEAD with `pnpm exec vitest run apps/site/test/screenshot/walk-report.test.ts`.

### 3. `onlyOf` accepts bare `--` as a full walk and rejects `pnpm test:browser -- --only "..."` with a raw positional error (`nearest-in-repo-precedent`) — LOW

- **Location:** `apps/site/test/screenshot/walk-only.ts:11-22`
- **Attribution:** Introduced by `10b1407daa50425c10c69c376f7cae20ac4479fe` (new file).
- **Real-world trigger:** Two real local CLI invocations: (1) a developer or agent typing `pnpm test:browser -- --only "account menu"` (the standard `npm`/`pnpm` habit for passing flags to a script, which `pnpm` forwards verbatim as `['--', '--only', 'account menu']` and which `apps/api/src/cold-cache-walk.ts:431` and `apps/api/src/perf-pull.ts:106` explicitly strip); (2) passing a bare `--` (`pnpm test:browser --`), which silently returns `[]` and starts the full 8 to 10 minute build and Chrome walk instead of refusing before the build, contradicting `walk-only.ts:10` ("Throws on anything else") and `scripts/check-private-terms.mjs:53`.

**Evidence**

```ts
/** The texts `--only` gives on the command line, none for the full walk. Throws on anything else. */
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

**Failure mode** — Verified by execution: `onlyOf(['--'])` returns `[]` (no error, starts the full walk), `onlyOf(['--only', 'account menu', '--'])` returns `['account menu']`, and `pnpm test:browser -- --only "account menu"` throws `TypeError [ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL]: Unexpected argument '--only'. This command does not take positional arguments`.

**Recommended fix**

```diff
 export function onlyOf(argv: string[]): string[] {
-  const { values } = parseArgs({
-    args: argv,
+  const args = argv[0] === '--' && argv.length > 1 ? argv.slice(1) : argv
+  const { values, tokens } = parseArgs({
+    args,
     options: { only: { type: 'string', multiple: true } },
     allowPositionals: false,
+    tokens: true,
   })
+  if (tokens.some((token) => token.kind === 'option-terminator')) {
+    throw new Error('--only needs a part of a step\'s name, such as --only "account menu"')
+  }
   const only = values.only ?? []
```

**Remediation brief**

- **Design intent:** `onlyOf` (`apps/site/test/screenshot/walk-only.ts:11-22`) is called at `apps/site/test/screenshot/browser-walk.ts:205` before either Vite build starts, so any malformed CLI invocation fails immediately. Per the repo's pnpm script precedents (`apps/api/src/cold-cache-walk.ts:431`, `apps/api/src/perf-pull.ts:106`), a leading `--` before flags is forwarded by `pnpm` and should be accepted when followed by valid `--only` flags; per `scripts/check-private-terms.mjs:53`, a bare `--`, repeated `-- --`, or trailing `--` must throw rather than silently falling through.
- **Full surface:** `apps/site/test/screenshot/walk-only.ts:11-22` and `apps/site/test/screenshot/walk-only.test.ts:26-34` (add test cases for `['--', '--only', 'account menu']` accepted and `['--']`, `['--', '--']`, `['--only', 'account menu', '--']` refused).
- **Must preserve:** All 8 existing tests in `apps/site/test/screenshot/walk-only.test.ts` (`[]` returns `[]`, multiple `--only` flags, case-insensitive matching, refusal of empty/whitespace `--only`, missing value, positional argument, unknown flag) and `pnpm exec vitest run apps/site/test/screenshot/`.
- **Do not touch:** `apps/site/test/screenshot/browser-walk.ts:205` (passes `process.argv.slice(2)` straight to `onlyOf`, matching `cold-cache-walk-cli.ts:35` and `perf-pull-cli.ts:30`).
- **Proof:** Run from the repo root; before the fix, `onlyOf(['--'])` returns `[]` and `onlyOf(['--', '--only', 'account menu'])` throws; after the fix, the command exits 0:

  ```sh
  node -e 'import("./apps/site/test/screenshot/walk-only.ts").then(({ onlyOf }) => { if (JSON.stringify(onlyOf(["--", "--only", "account menu"])) !== "[\"account menu\"]") process.exit(1); for (const bad of [["--"], ["--", "--"], ["--only", "account menu", "--"]]) { try { onlyOf(bad); process.exit(1); } catch {} } })'
  ```

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `firstVisit` running `inPlaceOf(name, () => goTo(route))` for all 12 initial routes even when `--only` skips them (`browser-walk.ts:580-587`) — Intentional and documented in the comment at lines 580 to 581; steps immediately following a visit rely on its loaded screen and `/app/whats-new` sets the banner-seen marker in the stub, and isolated `--only` runs still finish in ~20 to 23s (down from 8 to 10 minutes).
- `inPlaceOf` recording failures or CSP violations against unpicked `name` (`browser-walk.ts:453-462`) — Checked against `walk-report.ts:82-84` and `92-93`; `walk-report.ts` already prints violations whose `step` is not in `run.steps`, `failedSteps` fails the walk with that step name, and not pushing `name` to `result.steps` prevents `textsWithNoStep` from falsely treating a setup visit as a picked step.
- `signedInOnToolPage` gated behind `if (picksStep(result.only, signedOutStep))` (`browser-walk.ts:983`) — Verified both when `--only` picks only `signedOutStep` (runs `signedInOnToolPage` once via `inPlaceOf`, populates `toolHeadingTopsSignedIn`, passed live in Chrome) and when `--only` picks both or neither (`inPlaceOf` returns early on line 454 so `signedInOnToolPage` never runs twice).
- `state: stacked charts pointer after a key` .. `state: retention charts touch drag` and `state: launch chart nearest point` .. `state: launch chart touch drag` (`browser-walk.ts:3469-4325`) — Verified statically and in live Chrome that `inPlaceOf('state: stacked charts keys', ...)` and `inPlaceOf('state: launch chart pointer', ...)` load the required pages, and `retentionRatios` / `launchLines` are fetched outside `walk()`.
- `state: Revenue only` route visits (`browser-walk.ts:16793-16847`) — Verified in live Chrome (`--only "route: /app/ in Revenue only in dark mode at a phone width"`) that `inPlaceOf('state: Revenue only applied in the layout dialog', ...)` puts the exact `revenue_only` layout/view/revenueSources state the subsequent route checks expect, and `withFlags` + `themeBackTo(saved)` restore preferences, emulation, and light mode.
- Full-walk invariance when no `--only` is given — Verified by reading `walk-only.ts:26-27`, `walk-report.ts:92-109`, and all 6 `inPlaceOf` sites in `browser-walk.ts`: when `result.only` is `[]`, `picksStep([], name)` is always `true`, so every `inPlaceOf` is a no-op, every `walk` runs in the original order, `unmatched` is `[]`, and the verdict string is `"The browser walk passed."` or `"The browser walk failed."`.
- `README.md:56` and `docs/reviews/stillstats-walk-only/brief.md` copy and public-repository hygiene — Checked for em-dashes, private terms (`pnpm check:private --range origin/main..HEAD` exited 0), and accuracy against `walk-only.ts` and `walk-report.ts`.

## Minor / nits

- `apps/site/test/screenshot/walk-only.ts:30`: duplicate identical `--only` flags that match no step (e.g. `--only foo --only foo`) print `No step's name holds "foo"` twice; harmless.
- `apps/site/test/screenshot/browser-walk.ts:16796`: `inPlaceOf('state: Revenue only applied in the layout dialog', ...)` and the surrounding `withFlags` / `themeBackTo` run even when no Revenue only step is picked, adding one small stub round-trip and `/app/` navigation (~0.3s); harmless.

## Test quality

Tests added: 11 (8 in `apps/site/test/screenshot/walk-only.test.ts`, 3 in `apps/site/test/screenshot/walk-report.test.ts`) · green against `$BASE` (assert nothing new): 1 (`walk-report.test.ts:112`, Finding 1) · tautology shapes found: 1 (broken negative assertion at `walk-report.test.ts:131`, Finding 2) · removal tests found: 0.

- Strengthen `apps/site/test/screenshot/walk-report.test.ts:112-121` to test a violation (matching its intent) and assert that the failed partial-walk verdict never contains `"The browser walk failed."` and includes `--only` and the pull-request requirement (Finding 1).
- Fix the stray comma in `apps/site/test/screenshot/walk-report.test.ts:131` from `'"account menu",'` to `'"account menu"'` (Finding 2).
- `apps/site/test/screenshot/walk-only.test.ts` (8 tests): 7/8 failed red against a minimal stub and 1 (`with no --only, every step runs`) tests the empty-args default; no tautologies found. Add `--` coverage alongside Finding 3 if fixed.

## Before opening the PR

- **CI readiness:** `pnpm exec vitest run apps/site/test/screenshot/` (42/42), `pnpm typecheck` (19/19), `pnpm lint` (0 errors), and `pnpm check:private --range origin/main..HEAD` (0 hits) all pass at `10b1407d`. Full `pnpm test:browser` (325 steps) was not run in this review and is required before opening the PR per `README.md` and `docs/reviews/stillstats-walk-only/brief.md`.
- **Commit hygiene:** Working tree is clean. Keep `docs/reviews/stillstats-walk-only/brief.md` and any remediation commits clean of private terms and re-run `pnpm check:private --range origin/main..HEAD` before pushing.
- **Likely reviewer asks:** Fix the two MEDIUM test-quality findings in `walk-report.test.ts` and record a passing full `pnpm test:browser` run on the final commit.

## Verdict

**Not ready to open a PR.**

- **Must fix before opening the PR (gate):** Finding 1 (MEDIUM, `walk-report.test.ts:112-121` passes green against `$BASE` and leaves the failed partial-walk verdict unasserted) and Finding 2 (MEDIUM, `walk-report.test.ts:131` negative assertion with stray comma cannot go red), plus a full `pnpm test:browser` pass on the final commit.
- **Optional / follow-up:** Finding 3 (LOW, `walk-only.ts:11-22` handling of `--`).

## Remediation — 2026-12-29

| Finding    | Commit                                                                                  | Proof                                                                                                                                                                                                                                            | Comments added | Verify verdict                              |
| ---------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | ------------------------------------------- |
| 1 (MEDIUM) | `f5edc53f` a failing part of the walk could read as the full walk with every test green | red→green: with `walk-report.ts` from `2a9a682d`, the `--only` tests at `10b1407d` fail 2 of 3 and those at `f5edc53f` and later fail 3 of 3. `pnpm exec vitest run apps/site/test/screenshot/walk-report.test.ts` passes 10 of 10 on the branch | 0              | fixed                                       |
| 2 (MEDIUM) | `613d51df` the test missed a text that picked a step being reported as picking none     | red→green: a report that also names a text that picked a step passed the old test and fails the new one. The same command passes 10 of 10                                                                                                        | 0              | fixed                                       |
| 3 (LOW)    | not fixed                                                                               | none                                                                                                                                                                                                                                             | 0              | left as is: the gate fixes MEDIUM and above |

Both fixes change `walk-report.test.ts` only. The full walk passed 325 steps at `10b1407d`, and nothing it runs has changed since.
