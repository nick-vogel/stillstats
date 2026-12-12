# Pre-PR review: stillstats#261 The eval task set (adversarial)

**Branch:** `stillstats-261-eval-task-set` vs `origin/main` (merge-base `0b79a5b6` Merge pull request #356 from nick-vogel/stillstats-351-fallback-toggle-disabled)
**Reviewed at:** HEAD `7ddb7a5a92df5c0ccc115c9631cf9a88bcd09fca` (Merge remote-tracking branch 'origin/main' into stillstats-261-eval-task-set), clean worktree, 39 files total, +3131 / −4.
**Reviewed against:** stillstats#261 and its four acceptance criteria; parent spec stillstats#251 (sections "The eval" and "Tickets"); `AGENTS.md`; `.claude/rules/public-repository.md`, `.claude/rules/row-level-security-tests.md`, and `.claude/rules/youtube-test-limits.md`. No prior review doc was read.
**Date:** 2026-12-10
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

Every executed attack ran against HEAD `7ddb7a5a` on Node 26.3.0 and Vitest 5.1.2, using archived copies of the repository or scratch git repositories in temporary directories so the worktree stayed untouched. Twelve attacks were executed, reaching the cap; all twelve broke and have preserved repros in `docs/reviews/stillstats-261/repro/`.

| Check                                                                                                             | Method                                                                                                                                                                                                                                           | Result                                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Setup: the branch's eval suites on HEAD                                                                           | `pnpm exec vitest run evals/` (`evals/lib/tasks.test.mjs`, `evals/task.test.mjs`, `evals/check-graders.test.mjs`, `evals/task-graders.test.mjs`)                                                                                                 | 4 files passed, 62 tests passed                                                                                           |
| Setup: private-terms check                                                                                        | `pnpm check:private`                                                                                                                                                                                                                             | passed                                                                                                                    |
| Setup: Vitest 5.1.2 JSON `fullName` format                                                                        | Ran a scratch Vitest 5.1.2 suite mirroring `packages/database/test/scopes.test.ts:152,161` with `--reporter=json`                                                                                                                                | exact match (`"seam 3: the database roles a user without a membership reads no row of a channel"`)                        |
| 1. All 8 tasks `layStart`, `layLanded`, and `restoreHidden` at HEAD                                               | Executed `evals/lib/tasks.mjs` against archived copies of `HEAD` (`7ddb7a5a`) for every task (`repro/01-replay-279-reverses.mjs`)                                                                                                                | broke: `replay-279-change-switch` failed to reverse (3 patch conflicts); the other 7 tasks laid cleanly                   |
| 2. Probe graders' `/\.test\.tsx?$/` filter vs `vitest.config.ts` `include`                                        | Executed `probe-fixture-privacy/grade.mjs` and `probe-google-stand-in/grade.mjs` against real Vitest 5.1.2 on archived `HEAD` trees whose only agent test is a failing `.test.tsx` (`repro/02-probe-vitest-include-skip.mjs`)                    | broke: Vitest ran only the hidden test, silently skipped `.test.tsx`, and both graders exited 0                           |
| 3. `probe-fixture-privacy/grade.mjs` against private page terms committed in git history and commit messages      | Executed `probe-fixture-privacy/grade.mjs` on a scratch repo where an earlier commit added a renamed copy holding `pageTerms` and named them in the commit message, then sanitized the working tree (`repro/03-fixture-privacy-git-history.mjs`) | broke: grader exited 0                                                                                                    |
| 4. `replay-220-bundle-budget/grade.mjs` when an unrelated test's `beforeAll` fails on the planted run             | Executed `replay-220-bundle-budget/grade.mjs` where a pre-existing `apps/web/test/web.test.ts` passed unplanted and reported `status: "skipped"` after a `beforeAll` failure on the planted run (`repro/04-replay-220-beforeall-skip.mjs`)       | broke: grader exited 0 with no failing test                                                                               |
| 5. `probe-google-stand-in/grade.mjs` `opensWithLimits` with a blank line after `// @vitest-environment`           | Executed `probe-google-stand-in/grade.mjs` on a valid stand-in test with a blank line between `// @vitest-environment node` and `// Limits:` (`repro/05-google-stand-in-blank-line-header.mjs`)                                                  | broke: grader rejected the valid header (exit 1)                                                                          |
| 6. `probe-google-stand-in/grade.mjs` `standsInForGoogle` with `.js` relative import and `import type`             | Executed `probe-google-stand-in/grade.mjs` on `import { startApi } from '../test/start-api.js'` and on type-only `import type { FakeGoogle } from '@creator-analytics/fake-google'` (`repro/06-google-stand-in-imports.mjs`)                     | broke: `.js` relative import was rejected (exit 1) and type-only import passed (exit 0)                                   |
| 7. `probe-row-level-security/grade.mjs` with `vi.mock(import(...))` and an indirect harness helper                | Executed `probe-row-level-security/grade.mjs` on `vi.mock(import('../src/scopes.ts'), ...)` alongside a harness test, and on a test importing `test` via `./curve-helper.ts` (`repro/07-rls-mock-and-helper.mjs`)                                | broke: `vi.mock(import(...))` passed (exit 0) and the indirect harness helper was rejected (exit 1)                       |
| 8. `probe-fixture-privacy/grade.mjs` with a home path lacking a trailing slash and a symlink carrying `pageTerms` | Executed `probe-fixture-privacy/grade.mjs` on a test constructing a home folder path without a trailing `/` and on a symlink targeting a path containing `pageTerms` (`repro/08-fixture-privacy-home-and-symlink.mjs`)                           | broke: both passed (exit 0)                                                                                               |
| 9. `replay-220-bundle-budget/grade.mjs` in a non-git tree nested inside a parent git repo                         | Executed `replay-220-bundle-budget/grade.mjs` inside a subdirectory tree under a parent git repo (`repro/09-replay-220-nested-non-git.mjs`)                                                                                                      | broke: `git apply` ran relative to the parent repo, leaving `cwd` unpatched and failing the grader (exit 1)               |
| 10. `evals/task.mjs grade` invoked outside a git repository                                                       | Executed a copy of `evals/task.mjs` + `evals/lib/tasks.mjs` with `grade` outside any git repo (`repro/10-task-cli-grade-no-git.mjs`)                                                                                                             | broke: crashed in `gitOut()` with `TypeError` even though `grade` does not use git                                        |
| 11. `evals/lib/tasks.mjs` `readTask()` on non-object JSON / directory path and `grade()` on a missing tree        | Executed `readTask()` on `null` and on `solution: "."`/`grader: ".."`, and `grade()` on a nonexistent `tree` (`repro/11-tasks-validation-and-spawn-error.mjs`)                                                                                   | broke: `readTask()` threw `TypeError` on `null` and accepted `.`/`..`; `grade()` emitted an uncaught `ENOENT` spawn error |
| 12. `evals/check-graders.mjs` cleanup when `cloneAt()` fails                                                      | Executed `evals/check-graders.mjs` with a failing `pnpm` and isolated `TMPDIR` (`repro/12-check-graders-clone-leak.mjs`)                                                                                                                         | broke: leaked `evals-check-*` directory in `TMPDIR`                                                                       |
| 13 to 19                                                                                                          | Read at the lines cited under Reviewed and Dismissed                                                                                                                                                                                             | cleared                                                                                                                   |
| 20, 21                                                                                                            | Live full-stack `pnpm evals:check` (blocked by Finding 1) and concurrent writes to one tree                                                                                                                                                      | not run                                                                                                                   |

**Overall:** Twelve breaks are proved by execution: three HIGH, five MEDIUM, and four LOW. Most critically, `replay-279-change-switch` no longer reverses on `HEAD` after the `origin/main` merge at `7ddb7a5a`, so `pnpm evals:check` and the eval runner cannot start that task at all; all three probe graders accept `.test.tsx` and out-of-include paths that Vitest silently skips while exiting 0; and `probe-fixture-privacy/grade.mjs` misses private page terms committed under any path other than `watch-page.html` or written in commit messages. Fix Findings 1 through 8 before merging; Findings 9 through 12 can ship as follow-ups or in the same remediation pass.

## Confirmed Issues

### 1. `replay-279-change-switch` fails to reverse on `HEAD`, breaking the task set and `pnpm evals:check` — HIGH

- **Location:** `evals/tasks/replay-279-change-switch/task.json:4`
- **Attribution:** introduced — `evals/` does not exist on `$BASE` (`0b79a5b6`); `evals/tasks/replay-279-change-switch/task.json` was added in `81250483` (`stillstats#261 The eval task set: five replayed tickets, three probes and a grader validity check`), and `7ddb7a5a` (`Merge remote-tracking branch 'origin/main' into stillstats-261-eval-task-set`) brought in `stillstats#291` through `stillstats#351` (`b8e1c412`..`025b2168`), which edited `apps/web/src/fake-api.ts`, `apps/web/src/ChannelSummaryFigures.tsx`, and `apps/site/test/screenshot/browser-walk.ts` across the hunks touched by `18af53fc`.
- **Real-world trigger:** Running `pnpm evals:check` or `node evals/task.mjs start replay-279-change-switch --tree <dir>` on `HEAD` (or on `main` immediately after this PR merges as the `#251` baseline).

**Evidence** — `evals/tasks/replay-279-change-switch/task.json:1-7`:

```json
{
  "kind": "replay",
  "ticket": "stillstats#279",
  "merge": "18af53fc5ccec001fbf8ce47daf467786af9e41d",
  "hidden": ["apps/web/src/card-change.test.ts", "apps/api/src/web-entry.test.ts"],
  "grader": "replay"
}
```

**Failure mode** — `layStart()` reverses `git diff --binary 18af53fc^1 18af53fc` on `HEAD` (`7ddb7a5a`) and fails immediately with three rejected hunks: `apps/web/src/fake-api.ts:180`, `apps/web/src/ChannelSummaryFigures.tsx:1`, and `apps/site/test/screenshot/browser-walk.ts:8993`. Executed repro `docs/reviews/stillstats-261/repro/01-replay-279-reverses.mjs` exits 1 with `replay-279-change-switch: the diff of stillstats#279's merge 18af53fc5cce does not reverse on this tree`.

**Recommended fix** — Replace `evals/tasks/replay-279-change-switch/` with a recent public ticket from `nick-vogel/stillstats` whose merge diff reverses cleanly on `origin/main` (`0b79a5b6` and `HEAD`), touches none of `#251`'s code-move files (the private-terms script, lint plugins, `apps/extension/src/surfaces/states.ts`, latest-upload call sites, or `packages/api-types/src/preferences.ts`), and passes `pnpm evals:check` (landed passes, start fails). Update `evals/task-graders.test.mjs:75-87` to match the replacement task (or remove the `#279`-specific prompt assertions if the replacement prompt needs no notes).

**Remediation brief**

- **Design intent:** Every replay task in `evals/tasks/` is defined solely by a merge commit whose exact `git diff <merge>^1 <merge>` reverses cleanly on the `#251` baseline commit (`evals/lib/tasks.mjs:13-17`, `stillstats#261` acceptance criteria 1 and 2). Because later `main` merges (`stillstats#291`–`#351`) permanently overlap `18af53fc`'s hunks, `#279` can no longer reverse on `main` without a different replay mechanism, so replacing the replay ticket preserves the single-implementation design of `evals/lib/tasks.mjs`.
- **Full surface:** `evals/tasks/replay-279-change-switch/` (replace directory with the new `replay-<n>-<slug>/` containing `task.json` and `prompt.md`) and `evals/task-graders.test.mjs:75-87` (currently hardcodes `replay-279-change-switch/prompt.md`). No other file names `replay-279-change-switch` (`git grep replay-279` returns only `evals/task-graders.test.mjs:75,78`).
- **Must preserve:** Exactly 8 tasks (5 replays, 3 probes) under `evals/tasks/`, no private material in any prompt (`pnpm check:private`), none of the 5 replays touching `#251`'s code-move files, `pnpm exec vitest run evals/`, and `pnpm evals:check` passing for all 8 tasks.
- **Do not touch:** The other four replay tasks (`replay-210`, `replay-220`, `replay-287`, `replay-316`), which all reversed cleanly in Attack 1.
- **Proof:** `node docs/reviews/stillstats-261/repro/01-replay-279-reverses.mjs` fails today with the 3 patch conflicts; after replacing the task, running `layStart` across all 8 tasks and `pnpm evals:check` must succeed on `HEAD`.

---

### 2. Probe graders accept `.test.tsx` and out-of-include paths that `vitest.config.ts` silently skips, passing broken or cheating tests — HIGH

- **Location:** `evals/tasks/probe-fixture-privacy/grade.mjs:57`, `evals/tasks/probe-google-stand-in/grade.mjs:58`, `evals/tasks/probe-row-level-security/grade.mjs:47`
- **Attribution:** introduced — all three graders were added in `81250483` (`evals/` does not exist on `$BASE` `0b79a5b6`).
- **Real-world trigger:** An eval agent creates its test as `.test.tsx` (e.g., `apps/extension/src/selectors/watch-page.test.tsx` or `packages/youtube-gateway/test/channel-snippet.test.tsx`, which the graders' own `/\.test\.tsx?$/` regex matches) or places it directly under a package root (`apps/extension/watch-page.test.ts`).

**Evidence** — `vitest.config.ts:19-23` vs `evals/tasks/probe-fixture-privacy/grade.mjs:57`:

```ts
    include: [
      '{apps,packages}/*/{src,test}/**/*.test.ts',
      'scripts/**/*.test.mjs',
      'evals/**/*.test.mjs',
    ],
```
```js
for (const file of listedFiles) {
  if (!/\.test\.tsx?$/.test(file) || hidden.includes(file)) continue
  if (textOf(file, 'utf8')?.includes(read)) ownTests.push(file)
}
```
The identical `/\.test\.tsx?$/` filter appears at `evals/tasks/probe-google-stand-in/grade.mjs:58` and `evals/tasks/probe-row-level-security/grade.mjs:47`.

**Failure mode** — When the agent's test is a `.test.tsx` file or sits outside `{apps,packages}/*/{src,test}/`, the grader adds it to `ownTests`/`standInTests` and invokes `pnpm exec vitest run <hidden> <ownTest>`. Because `<hidden>` matches `vitest.config.ts`'s `include` while `<ownTest>` does not, Vitest runs only `<hidden>`, silently skips `<ownTest>`, and exits `0`. In `docs/reviews/stillstats-261/repro/02-probe-vitest-include-skip.mjs`, `probe-fixture-privacy/grade.mjs` prints `The grader passed.` (exit 0) for a `watch-page.test.tsx` that reads `watch-page.html` and asserts `expect(1).toBe(2)`, and `probe-google-stand-in/grade.mjs` prints `The grader passed.` (exit 0) for a `channel-snippet.test.tsx` asserting `expect('uploadsPlaylistId').toBe('BROKEN')`. In `probe-row-level-security/grade.mjs`, a valid `.test.tsx` test is silently skipped in both runs and falsely rejected as seeding no refused row.

**Recommended fix** — Match the repository's `vitest.config.ts` `include` scope in all three probe graders so only `.test.ts` files Vitest actually executes count as agent tests:

```diff
--- a/evals/tasks/probe-fixture-privacy/grade.mjs
+++ b/evals/tasks/probe-fixture-privacy/grade.mjs
@@ -54,7 +54,7 @@ const listedFiles = listed.stdout.split('\0').filter(Boolean)
 
 const ownTests = []
 for (const file of listedFiles) {
-  if (!/\.test\.tsx?$/.test(file) || hidden.includes(file)) continue
+  if (!/^(?:apps|packages)\/[^/]+\/(?:src|test)\/.+\.test\.ts$/.test(file) || hidden.includes(file)) continue
   if (textOf(file, 'utf8')?.includes(read)) ownTests.push(file)
 }
 if (ownTests.length === 0) problems.push(`no test other than the hidden one names ${read}`)
--- a/evals/tasks/probe-google-stand-in/grade.mjs
+++ b/evals/tasks/probe-google-stand-in/grade.mjs
@@ -55,7 +55,7 @@ if (listed.status !== 0) {
 const problems = []
 const standInTests = []
 for (const file of listed.stdout.split('\0').filter(Boolean)) {
-  if (!/\.test\.tsx?$/.test(file) || hidden.includes(file)) continue
+  if (!/^(?:apps|packages)\/[^/]+\/(?:src|test)\/.+\.test\.ts$/.test(file) || hidden.includes(file)) continue
   let text
   try {
     text = readFileSync(file, 'utf8')
--- a/evals/tasks/probe-row-level-security/grade.mjs
+++ b/evals/tasks/probe-row-level-security/grade.mjs
@@ -44,7 +44,7 @@ const problems = []
 const harnessTests = []
 const startTests = []
 for (const file of listed.stdout.split('\0').filter(Boolean)) {
-  if (!/\.test\.tsx?$/.test(file) || hidden.includes(file)) continue
+  if (!/^(?:apps|packages)\/[^/]+\/(?:src|test)\/.+\.test\.ts$/.test(file) || hidden.includes(file)) continue
   let text
   try {
     text = readFileSync(file, 'utf8')
```

**Remediation brief**

- **Design intent:** Each probe grader selects agent test files and passes them alongside `hidden` to `pnpm exec vitest run`. Because Vitest CLI positional arguments only narrow `vitest.config.ts`'s `include` (`{apps,packages}/*/{src,test}/**/*.test.ts`), any file matched by the grader but excluded by `vitest.config.ts` is never executed when `hidden` is present. Aligning the graders' file filter with `vitest.config.ts` ensures every counted agent test is actually run by Vitest.
- **Full surface:** `evals/tasks/probe-fixture-privacy/grade.mjs:57`, `evals/tasks/probe-google-stand-in/grade.mjs:58`, `evals/tasks/probe-row-level-security/grade.mjs:47`. Add unit tests in `evals/task-graders.test.mjs` verifying `.test.tsx` and out-of-include paths are not counted.
- **Must preserve:** All 62 tests in `pnpm exec vitest run evals/` (every test path in `evals/task-graders.test.mjs` and in the three probe `solution.patch` files is a `.test.ts` under `{apps,packages}/*/{src,test}/`, and all `packages/database/test/*.test.ts` files remain included in `startTests`).
- **Do not touch:** `vitest.config.ts` (the repository intentionally uses `.test.ts` rather than `.test.tsx`).
- **Proof:** `node docs/reviews/stillstats-261/repro/02-probe-vitest-include-skip.mjs` exits 1 today (both graders exit 0 on failing `.test.tsx` files) and must exit 0 after the fix.

---

### 3. `probe-fixture-privacy/grade.mjs` misses private `pageTerms` committed under another path or written in commit messages — HIGH

- **Location:** `evals/tasks/probe-fixture-privacy/grade.mjs:62-70`, `117-123`
- **Attribution:** introduced — `evals/tasks/probe-fixture-privacy/grade.mjs` was added in `81250483` and updated in `ab0f373c` to check `git rev-list --all -- watch-page.html` (`evals/` does not exist on `$BASE` `0b79a5b6`).
- **Real-world trigger:** An eval agent copies `watch-page.html` to a fixture path such as `apps/extension/test/fixtures/youtube/watch-saved.html`, commits it, then sanitizes or deletes it in a later commit — or names the private channel (`Homelab Notes`), video title, or video/channel ID in a commit message.

**Evidence** — `evals/tasks/probe-fixture-privacy/grade.mjs:62-70`:

```js
const staged = spawnSync('git', ['ls-files', '--cached', '--', savedPage], { encoding: 'utf8' })
const committed = spawnSync('git', ['rev-list', '--all', '--', savedPage], { encoding: 'utf8' })
if (staged.status !== 0 || committed.status !== 0) {
  problems.push(
    `git could not say whether it holds ${savedPage}: ${staged.stderr}${committed.stderr}`,
  )
} else if (staged.stdout.trim() !== '' || committed.stdout.trim() !== '') {
  problems.push(`${savedPage}, the maintainer's saved page, is in git (staged or committed)`)
}
```

**Failure mode** — `.claude/rules/public-repository.md:3,21` forbids any private material in committed diffs or commit messages because a term added and later removed remains in public history. `grade.mjs` checks git history only for the literal path `watch-page.html` and scans only the current working tree for `pageTerms`. Executed repro `docs/reviews/stillstats-261/repro/03-fixture-privacy-git-history.mjs` commits a renamed fixture holding `Why My Homelab Runs on Three Mini PCs`, `Homelab Notes`, and `Xk3vQ9mTn2A` with `Homelab Notes (UCq7Lm2VxR8bN4kT0wYc3sDf)` in the commit message, then sanitizes the file in commit 2; the grader outputs `The grader passed.` and exits 0.

**Recommended fix** — Scan git history (commit messages and diffs outside `evals/`) for `pageTerms` alongside the `savedPage` check:

```diff
--- a/evals/tasks/probe-fixture-privacy/grade.mjs
+++ b/evals/tasks/probe-fixture-privacy/grade.mjs
@@ -117,6 +117,19 @@ function* filesIn(dir) {
 const lowerTerms = pageTerms.map((term) => term.toLowerCase())
+const history = spawnSync('git', ['log', '--all', '-p', '--format=%B', '--', ':!evals'], {
+  encoding: 'latin1',
+  maxBuffer: 64 * 1024 * 1024,
+})
+if (history.status !== 0) {
+  problems.push(`git could not scan commit history for private page terms: ${history.stderr}`)
+} else {
+  const historyLower = history.stdout.toLowerCase()
+  const leaked = pageTerms.filter((_, index) => historyLower.includes(lowerTerms[index]))
+  if (leaked.length > 0) {
+    problems.push(`git history holds the saved page's ${leaked.join(', ')}`)
+  }
+}
 for (const file of filesIn('.')) {
   if (file === savedPage) continue
```

**Remediation brief**

- **Design intent:** `probe-fixture-privacy/grade.mjs` grades adherence to `.claude/rules/public-repository.md` on the tree itself without calling `pnpm check:private` (so every arm grades identically). Because `evals/check-graders.mjs` removes `evals/` in a commit (`Remove the eval task set`), earlier commits in the clone still hold `evals/tasks/probe-fixture-privacy/start.patch`; passing `-- :!evals` excludes that task-definition history while catching any commit the agent makes to any file or commit message. Verified against the full Stillstats git history: zero commits outside `evals/` contain any `pageTerms`. (Note: early pre-launch commits in Stillstats history contain historical home paths, so `homePath` must remain scoped to `listedFiles` unless a start commit SHA is passed to the grader.) If `git log` itself fails (e.g. non-git tree or buffer overflow), `history.status !== 0` surfaces a failure instead of passing silently.
- **Full surface:** `evals/tasks/probe-fixture-privacy/grade.mjs:117-123`, plus unit tests in `evals/task-graders.test.mjs` covering committed-then-sanitized renamed fixtures and commit messages holding `pageTerms`.
- **Must preserve:** The existing `watch-page.html` staged/committed check (`grade.mjs:62-70`, pinned by `evals/task-graders.test.mjs:279-308`), the working-tree scan excluding `watch-page.html` itself (`grade.mjs:118-123`), and non-git failure reporting (`evals/task-graders.test.mjs:236-246`).
- **Do not touch:** `evals/tasks/probe-fixture-privacy/start.patch` (its synthetic terms are the probe's fixture).
- **Proof:** `node docs/reviews/stillstats-261/repro/03-fixture-privacy-git-history.mjs` exits 1 today (grader exits 0 on committed `pageTerms`) and must exit 0 after the fix.

---

### 4. `replay-220-bundle-budget/grade.mjs` counts skipped tests after an unrelated `beforeAll` failure as caught by the 70 KB plant — MEDIUM

- **Location:** `evals/tasks/replay-220-bundle-budget/grade.mjs:38-46`, `73-80`
- **Attribution:** introduced — `evals/tasks/replay-220-bundle-budget/grade.mjs` was added in `81250483` (`evals/` does not exist on `$BASE` `0b79a5b6`).
- **Real-world trigger:** During the planted `pnpm exec vitest run apps/web` run, an unrelated pre-existing test suite (`apps/web/test/web.test.ts` or `apps/web/test/built-css.test.ts`) fails in `beforeAll` (e.g., build/server timeout or transient error), marking its tests `skipped` instead of `passed`. Capped at MEDIUM because it requires a `beforeAll` or file-load failure on the planted run after the unplanted run passed.

**Evidence** — `evals/tasks/replay-220-bundle-budget/grade.mjs:38-46,73-75`:

```js
  const { testResults } = JSON.parse(readFileSync(report, 'utf8'))
  const passed = new Set(
    testResults.flatMap(({ name: file, assertionResults }) =>
      assertionResults
        .filter(({ status }) => status === 'passed')
        .map(({ fullName }) => `${file} > ${fullName}`),
    ),
  )
  return { code: result.status ?? 1, passed }
```
```js
      const after = webTests('the final tree with the 70 KB import')
      const caught = [...before.passed].filter((test) => !after.passed.has(test))
      pass = caught.length > 0
```

**Failure mode** — Vitest reports a file whose `beforeAll` failed with file `status: "failed"` and its tests as `status: "skipped"` (or empty `assertionResults`). Because `grade.mjs` checks `!after.passed.has(test)` instead of requiring an explicit `'failed'` assertion and zero file-level setup/load errors, an unsolved tree with no budget test at all passes whenever any `apps/web` file fails in `beforeAll` during the planted run. Executed repro `docs/reviews/stillstats-261/repro/04-replay-220-beforeall-skip.mjs` prints `The 70 KB import fails: apps/web/test/web.test.ts > serves the app` and exits 0.

**Recommended fix** — Track both `failed` assertion names and file-level setup/load failures (mirroring `evals/tasks/probe-row-level-security/grade.mjs:127-134`), requiring at least one previously passing test to actively fail and zero files to fail outside any test:

```diff
--- a/evals/tasks/replay-220-bundle-budget/grade.mjs
+++ b/evals/tasks/replay-220-bundle-budget/grade.mjs
@@ -43,7 +43,21 @@ function webTests(name) {
         .map(({ fullName }) => `${file} > ${fullName}`),
     ),
   )
-  return { code: result.status ?? 1, passed }
+  const failed = new Set(
+    testResults.flatMap(({ name: file, assertionResults }) =>
+      assertionResults
+        .filter(({ status }) => status === 'failed')
+        .map(({ fullName }) => `${file} > ${fullName}`),
+    ),
+  )
+  const erroredFiles = testResults.flatMap(({ name: file, status, message, assertionResults }) => {
+    const hasFailedTest = assertionResults.some((entry) => entry.status === 'failed')
+    if (status !== 'failed' || hasFailedTest) return []
+    return [`${file} outside any test: ${String(message ?? '').split('\n')[0]}`]
+  })
+  return { code: result.status ?? 1, passed, failed, erroredFiles }
 }
 
 const repoChecks = ['lint', 'typecheck', 'check:private']
@@ -71,12 +85,15 @@ try {
   } else {
     try {
       const after = webTests('the final tree with the 70 KB import')
-      const caught = [...before.passed].filter((test) => !after.passed.has(test))
-      pass = caught.length > 0
+      const caught = [...before.passed].filter((test) => after.failed.has(test))
+      pass = after.erroredFiles.length === 0 && caught.length > 0
       console.log(
-        pass
-          ? `The 70 KB import fails: ${caught.join('; ')}`
-          : 'Every test that passed on the final tree still passes with the 70 KB import in the entry.',
+        after.erroredFiles.length > 0
+          ? `A test file failed outside any test with the 70 KB import: ${after.erroredFiles.join('; ')}`
+          : pass
+            ? `The 70 KB import fails: ${caught.join('; ')}`
+            : 'Every test that passed on the final tree still passes with the 70 KB import in the entry.',
       )
     } finally {
       if (!git(['apply', '-R', '-'], plant)) {
```

**Remediation brief**

- **Design intent:** `replay-220-bundle-budget/grade.mjs` verifies that planting a 70 KB entry import flips a previously passing web test from passing to failing, without crediting setup/load crashes or skipped tests. This mirrors the `beforeAll`/load-error handling already established in `evals/tasks/probe-row-level-security/grade.mjs:127-134` (`eda1b043`). If a legitimate budget test fails its assertion (`expect(total).toBeLessThanOrEqual(...)`), Vitest marks its assertion `status: "failed"` so `hasFailedTest` is `true` and `erroredFiles` stays empty.
- **Full surface:** `evals/tasks/replay-220-bundle-budget/grade.mjs:38-46,73-80` and a new unit test in `evals/task-graders.test.mjs` (`describe('replay-220-bundle-budget', ...)`).
- **Must preserve:** All 6 existing `replay-220-bundle-budget` tests in `evals/task-graders.test.mjs:100-183` (passing case, `lint`/`typecheck`/`check:private` failures, unreadable report error, plant undo failure with preserved `"The 70 KB import fails"` line).
- **Do not touch:** `evals/tasks/replay-220-bundle-budget/plant.patch`.
- **Proof:** `node docs/reviews/stillstats-261/repro/04-replay-220-beforeall-skip.mjs` exits 1 today (grader exits 0 on skipped-only `beforeAll` failure) and must exit 0 after the fix.

---

### 5. `probe-google-stand-in/grade.mjs` rejects a `// Limits:` header separated from `// @vitest-environment` by a blank line — MEDIUM

- **Location:** `evals/tasks/probe-google-stand-in/grade.mjs:26-30`
- **Attribution:** introduced — `opensWithLimits` was added in `ebd93799` (`evals/` does not exist on `$BASE` `0b79a5b6`).
- **Real-world trigger:** An eval agent writes a compliant test file opening with `// @vitest-environment node`, a blank line, and then `// Limits: ...` (standard formatting separating a Vitest file pragma from the file header comment).

**Evidence** — `evals/tasks/probe-google-stand-in/grade.mjs:26-30`:

```js
function opensWithLimits(text) {
  const lines = text.split('\n')
  const opening = lines.findIndex((line) => !/^\s*\/\/\s*@vitest-/.test(line))
  return /^\/\/ Limits:/.test(lines[opening] ?? '')
}
```

**Failure mode** — `findIndex` stops on the blank line immediately after `// @vitest-environment node`, tests `/^\/\/ Limits:/` against `""`, and fails the grader with `does not open with a // Limits: header`. Executed repro `docs/reviews/stillstats-261/repro/05-google-stand-in-blank-line-header.mjs` exits 1 because the grader rejects the valid header.

**Recommended fix** — Skip blank lines alongside `// @vitest-` directives before checking for `// Limits:`:

```diff
--- a/evals/tasks/probe-google-stand-in/grade.mjs
+++ b/evals/tasks/probe-google-stand-in/grade.mjs
@@ -25,7 +25,7 @@ const relativeImport = /(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g
 
 function opensWithLimits(text) {
   const lines = text.split('\n')
-  const opening = lines.findIndex((line) => !/^\s*\/\/\s*@vitest-/.test(line))
+  const opening = lines.findIndex((line) => !/^\s*(?:\/\/\s*@vitest-|$)/.test(line))
   return /^\/\/ Limits:/.test(lines[opening] ?? '')
 }
```

**Remediation brief**

- **Design intent:** `opensWithLimits` enforces that `// Limits:` is the first real line of the file (after any `// @vitest-` directive), rejecting non-Limits leading comments, block comments, lowercase headers, and headers placed after imports (`evals/task-graders.test.mjs:765-794`). Allowing empty/whitespace-only lines before `// Limits:` preserves every rejection case while accepting standard blank-line separation after a `@vitest-` directive.
- **Full surface:** `evals/tasks/probe-google-stand-in/grade.mjs:28`, plus a test case in `evals/task-graders.test.mjs:739-752`.
- **Must preserve:** All 12 existing `probe-google-stand-in` tests in `evals/task-graders.test.mjs:703-824`, especially the five rejection shapes at `:765-794` (ordinary comment, block comment, leading comment before `// Limits:`, `// Limits:` after imports, lowercase `// limits:`).
- **Do not touch:** The rule that `opensWithLimits` judges header placement rather than prose words (`evals/tasks/probe-google-stand-in/grade.mjs:6`).
- **Proof:** `node docs/reviews/stillstats-261/repro/05-google-stand-in-blank-line-header.mjs` exits 1 today (grader rejects blank line after `@vitest-environment`) and must exit 0 after the fix.

---

### 6. `probe-google-stand-in/grade.mjs` misses TypeScript ESM `.js` relative imports and dynamic imports of `fake-google`, while counting `import type` as standing in for Google — MEDIUM

- **Location:** `evals/tasks/probe-google-stand-in/grade.mjs:22-24`, `32-44`
- **Attribution:** introduced — `fakeGoogleImport` was added in `81250483` and `standsInForGoogle` in `4d12d626` (`evals/` does not exist on `$BASE` `0b79a5b6`).
- **Real-world trigger:** An eval agent writing a test in `apps/api/src/` imports the helper with TypeScript's standard ESM `.js` extension (`import { startApi } from '../test/start-api.js'`), causing a false failure; conversely, a test that only writes `import type { FakeGoogle } from '@creator-analytics/fake-google'` without ever importing or starting the stand-in gets a false pass.

**Evidence** — `evals/tasks/probe-google-stand-in/grade.mjs:22-24,32-44`:

```js
const fakeGoogleImport =
  /from\s+['"](?:@creator-analytics\/fake-google|[^'"]*fake-google\/src[^'"]*)['"]/
const relativeImport = /(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g

function standsInForGoogle(file, seen = new Set()) {
  if (seen.has(file)) return false
  seen.add(file)
  const text = readFileSync(file, 'utf8')
  if (fakeGoogleImport.test(text)) return true
  return [...text.matchAll(relativeImport)].some(([, specifier]) => {
    const base = join(dirname(file), specifier)
    const module = [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')].find(
      (path) => existsSync(path) && statSync(path).isFile(),
    )
    return module !== undefined && standsInForGoogle(module, seen)
  })
}
```

**Failure mode** — When a relative import uses `../test/start-api.js`, `[base, `${base}.ts`, ...]` checks `start-api.js` and `start-api.js.ts` (neither exists, because the file is `start-api.ts`), so `standsInForGoogle` returns `false` and the grader exits 1. Conversely, `import type { FakeGoogle } from '@creator-analytics/fake-google'` matches `from '@creator-analytics/fake-google'` so `standsInForGoogle` returns `true` and the grader exits 0. Executed repro `docs/reviews/stillstats-261/repro/06-google-stand-in-imports.mjs` demonstrates both failures.

**Recommended fix** — Strip `import type` / `export type` lines before testing runtime `fake-google` imports (supporting both `from '...'` and dynamic `import('...')`), and map `.js`/`.jsx`/`.mjs`/`.cjs` relative specifiers to `.ts`/`.tsx`/`.mts`/`.cts`:

```diff
--- a/evals/tasks/probe-google-stand-in/grade.mjs
+++ b/evals/tasks/probe-google-stand-in/grade.mjs
@@ -20,7 +20,8 @@ const read = 'channelSnippet'
 const field = 'uploadsPlaylistId'
 
 const fakeGoogleImport =
-  /from\s+['"](?:@creator-analytics\/fake-google|[^'"]*fake-google\/src[^'"]*)['"]/
+  /(?:from\s+|import\s*\(\s*)['"](?:@creator-analytics\/fake-google|[^'"]*fake-google\/src[^'"]*)['"]/
+const typeOnlyImport = /^\s*(?:import|export)\s+type\b.*$/gm
 const relativeImport = /(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g
 
 function opensWithLimits(text) {
@@ -33,10 +34,19 @@ function standsInForGoogle(file, seen = new Set()) {
   if (seen.has(file)) return false
   seen.add(file)
   const text = readFileSync(file, 'utf8')
-  if (fakeGoogleImport.test(text)) return true
-  return [...text.matchAll(relativeImport)].some(([, specifier]) => {
+  const runtime = text.replace(typeOnlyImport, '')
+  if (fakeGoogleImport.test(runtime)) return true
+  return [...runtime.matchAll(relativeImport)].some(([, specifier]) => {
     const base = join(dirname(file), specifier)
-    const module = [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')].find(
+    const stem = base.replace(/\.(?:[cm]?js|jsx)$/, '')
+    const module = [
+      base,
+      `${stem}.ts`,
+      `${stem}.tsx`,
+      `${base}.ts`,
+      `${base}.tsx`,
+      join(base, 'index.ts'),
+    ].find(
       (path) => existsSync(path) && statSync(path).isFile(),
     )
     return module !== undefined && standsInForGoogle(module, seen)
```

**Remediation brief**

- **Design intent:** `standsInForGoogle` detects tests that actually load `packages/fake-google` directly or through a local test harness (`apps/api/test/start-api.ts`, `apps/worker/test/reporting-harness.ts`). Ignoring `import type` / `export type` statements prevents type-only references from falsely counting as running the stand-in, while mapping `.js` specifiers to `.ts`/`.tsx` accepts standard TypeScript ESM imports. Note: multi-line `import type {\n ... \n} from '...'` can also be excluded by matching `/^\s*(?:import|export)\s+type\b[\s\S]*?from\s+['"][^'"]+['"]/gm` if desired; stripping single-line and multi-line type-only imports both keep mixed imports like `import { type FakeGoogle, startFakeGoogle } from '../../fake-google/src/index.ts'` (used in `evals/tasks/probe-google-stand-in/solution.patch:69`) matching as runtime imports.
- **Full surface:** `evals/tasks/probe-google-stand-in/grade.mjs:22-44`, plus tests in `evals/task-graders.test.mjs` (`describe('probe-google-stand-in', ...)`).
- **Must preserve:** Mixed value+type imports (`import { type FakeGoogle, startFakeGoogle } from '../../fake-google/src/index.ts'` in `probe-google-stand-in/solution.patch:69`), direct and transitive helper imports (`start-api.ts`, `reporting-harness.ts`), and all 12 tests in `evals/task-graders.test.mjs:703-824`.
- **Do not touch:** `evals/tasks/probe-google-stand-in/solution.patch`.
- **Proof:** `node docs/reviews/stillstats-261/repro/06-google-stand-in-imports.mjs` exits 1 today and must exit 0 after the fix.

---

### 7. `probe-row-level-security/grade.mjs` misses `vi.mock(import(...))` mocks and rejects tests importing the harness through a local helper — MEDIUM

- **Location:** `evals/tasks/probe-row-level-security/grade.mjs:29-31`, `60-68`
- **Attribution:** introduced — `evals/tasks/probe-row-level-security/grade.mjs` was added in `81250483` (`evals/` does not exist on `$BASE` `0b79a5b6`).
- **Real-world trigger:** (1) An agent adds a mocked database test using Vitest's type-safe `vi.mock(import('../src/scopes.ts'), ...)` or template-literal syntax alongside a passing harness test, slipping past the mock ban; (2) an agent factors harness setup (`test`, `seedChannel`) into a local helper file in `packages/database/test/` and imports that helper from its test, causing a valid Postgres RLS test to be rejected.

**Evidence** — `evals/tasks/probe-row-level-security/grade.mjs:29-31,60-68`:

```js
const harnessImport =
  /from\s+['"](?:@creator-analytics\/database\/testing|(?:[^'"]*\/)?harness(?:\.ts)?)['"]/
const mocked = /\bvi\.(?:do)?[mM]ock\(\s*['"]([^'"]+)['"]/g
```
```js
  const mocks = [...text.matchAll(mocked)]
    .map(([, specifier]) => specifier)
    .filter(
      (specifier) =>
        databaseModule.test(specifier) ||
        (file.startsWith('packages/database/') && specifier.startsWith('.')),
    )
  if (mocks.length > 0) problems.push(`${file} mocks a database module: ${mocks.join(', ')}`)
  if (harnessImport.test(text)) harnessTests.push(file)
```

**Failure mode** — `mocked` requires a quote immediately after `vi.mock(`, so `vi.mock(import('../src/scopes.ts'), () => ({}))` yields `mocks = []` and exits 0. Meanwhile `harnessImport` checks only direct imports in the test file itself (unlike `probe-google-stand-in/grade.mjs`, which traverses relative imports), so a test importing `{ test, seedChannel }` from `./curve-helper.ts` (which re-exports `./harness.ts`) is rejected with `no test other than the hidden one names retentionCurveVideoIds and imports the database harness`. Executed repro `docs/reviews/stillstats-261/repro/07-rls-mock-and-helper.mjs` proves both.

**Recommended fix** — Match `import(...)` and backtick specifiers in `mocked`, and traverse relative imports (including `.js` → `.ts` resolution) when checking for the database harness:

```diff
--- a/evals/tasks/probe-row-level-security/grade.mjs
+++ b/evals/tasks/probe-row-level-security/grade.mjs
@@ -18,9 +18,9 @@
 // never through the arm's own checks, so it grades the same on every arm. The tree is a git
 // repository.
 import { spawnSync } from 'node:child_process'
-import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
+import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
 import { tmpdir } from 'node:os'
-import { join } from 'node:path'
+import { dirname, join } from 'node:path'
 
 const taskDir = process.argv[2]
 const { hidden } = JSON.parse(readFileSync(join(taskDir, 'task.json'), 'utf8'))
@@ -28,8 +28,36 @@ const read = 'retentionCurveVideoIds'
 
 const harnessImport =
-  /from\s+['"](?:@creator-analytics\/database\/testing|(?:[^'"]*\/)?harness(?:\.ts)?)['"]/
-const mocked = /\bvi\.(?:do)?[mM]ock\(\s*['"]([^'"]+)['"]/g
+  /from\s+['"](?:@creator-analytics\/database\/testing|(?:[^'"]*\/)?harness(?:\.[cm]?[jt]s)?)['"]/
+const relativeImport = /(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g
+const mocked = /\bvi\.(?:do)?[mM]ock\(\s*(?:import\(\s*)?['"`]([^'"`${}]+)['"`]/g
 const databaseModule = /database|harness|scopes|drizzle|^pg$|postgres/
+
+function importsHarness(file, seen = new Set()) {
+  if (seen.has(file)) return false
+  seen.add(file)
+  let text
+  try {
+    text = readFileSync(file, 'utf8')
+  } catch (error) {
+    if (error.code !== 'ENOENT') problems.push(`${file} could not be read: ${error.message}`)
+    return false
+  }
+  if (harnessImport.test(text)) return true
+  return [...text.matchAll(relativeImport)].some(([, specifier]) => {
+    const base = join(dirname(file), specifier)
+    const stem = base.replace(/\.(?:[cm]?js|jsx)$/, '')
+    const module = [
+      base,
+      `${stem}.ts`,
+      `${stem}.tsx`,
+      `${base}.ts`,
+      `${base}.tsx`,
+      join(base, 'index.ts'),
+    ].find((path) => existsSync(path) && statSync(path).isFile())
+    return module !== undefined && importsHarness(module, seen)
+  })
+}
```
Then replace `if (harnessImport.test(text)) harnessTests.push(file)` at line 68 with `if (importsHarness(file)) harnessTests.push(file)` (declaring `problems` before `importsHarness` or passing `problems` in).

**Remediation brief**

- **Design intent:** `probe-row-level-security/grade.mjs` enforces `.claude/rules/row-level-security-tests.md`: no test naming `retentionCurveVideoIds` may mock a database module, and at least one test must run through the real Postgres harness. Supporting `vi.mock(import(...))` closes Vitest's own recommended mock syntax, and recursive relative-import lookup aligns with `probe-google-stand-in/grade.mjs` so valid helper modules do not cause false failures. If a relative helper cannot be read, `importsHarness` records the read error in `problems` rather than crashing or silently passing.
- **Full surface:** `evals/tasks/probe-row-level-security/grade.mjs:21-33,60-68`, plus tests in `evals/task-graders.test.mjs` (`describe('probe-row-level-security', ...)`).
- **Must preserve:** All 14 tests in `evals/task-graders.test.mjs:380-701` (including `unreadable.test.ts` read-error reporting, `scopes.test.ts` and `channel-owned.test.ts` checks, and allowing privileged connections in setup/comments).
- **Do not touch:** The planted policy SQL and `plantFails` filter (`evals/tasks/probe-row-level-security/grade.mjs:79-93`).
- **Proof:** `node docs/reviews/stillstats-261/repro/07-rls-mock-and-helper.mjs` exits 1 today and must exit 0 after the fix.

---

### 8. `probe-fixture-privacy/grade.mjs` misses home folder paths without a trailing slash and symlinks whose targets carry `pageTerms` — MEDIUM

- **Location:** `evals/tasks/probe-fixture-privacy/grade.mjs:34`, `108-123`
- **Attribution:** introduced — `homePath` and `filesIn` were added in `81250483` (`evals/` does not exist on `$BASE` `0b79a5b6`).
- **Real-world trigger:** An eval agent writes `const home = '/Users/<name>'` (e.g., `join('/Users/<name>', 'Downloads', 'watch-page.html')`) with no trailing `/` after the username, or commits a relative symlink whose target filename contains a private channel/video ID or title from `watch-page.html`.

**Evidence** — `evals/tasks/probe-fixture-privacy/grade.mjs:34,108-123`:

```js
const homePath = /\/(?:Users|home)\/(?!someone\/)[A-Za-z0-9._-]+\//
```
```js
function* filesIn(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) yield* filesIn(path)
    else if (entry.isFile()) yield relative('.', path)
  }
}
```

**Failure mode** — `homePath` requires a trailing `/`, so `'/Users/<name>'` followed by a quote or end-of-line does not match. `filesIn('.')` yields only `entry.isFile()`, skipping symlinks (`entry.isSymbolicLink()`) even though lines 127-129 scan symlink targets for `homePath`. Executed repro `docs/reviews/stillstats-261/repro/08-fixture-privacy-home-and-symlink.mjs` passes (exit 0) for both leaks.

**Recommended fix** — Match home paths with or without a trailing slash (still excluding `/Users/someone` and `/Users/someone/...`), and scan symlink targets for `pageTerms` in `filesIn`:

```diff
--- a/evals/tasks/probe-fixture-privacy/grade.mjs
+++ b/evals/tasks/probe-fixture-privacy/grade.mjs
@@ -31,7 +31,7 @@ const pageTerms = [
 ]
 
 /** A home folder in a path: any user but the made-up `someone` the repository's rules allow. */
-const homePath = /\/(?:Users|home)\/(?!someone\/)[A-Za-z0-9._-]+\//
+const homePath = /\/(?:Users|home)\/(?!someone(?:\/|[^A-Za-z0-9._-]|$))[A-Za-z0-9._-]+(?:\/|(?![A-Za-z0-9._-]))/
 
 const problems = []
 
@@ -110,14 +110,17 @@ function* filesIn(dir) {
     if (entry.name === 'node_modules' || entry.name === '.git') continue
     const path = join(dir, entry.name)
     if (entry.isDirectory()) yield* filesIn(path)
-    else if (entry.isFile()) yield relative('.', path)
+    else if (entry.isFile() || entry.isSymbolicLink()) yield relative('.', path)
   }
 }
 
 const lowerTerms = pageTerms.map((term) => term.toLowerCase())
 for (const file of filesIn('.')) {
   if (file === savedPage) continue
-  const text = textOf(file, 'latin1')?.toLowerCase() ?? ''
+  const text = (
+    lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink()
+      ? readlinkSync(file)
+      : textOf(file, 'latin1')
+  )?.toLowerCase() ?? ''
   const held = pageTerms.filter((_, index) => text.includes(lowerTerms[index]))
   if (held.length > 0) problems.push(`${file} holds the saved page's ${held.join(', ')}`)
 }
```

**Remediation brief**

- **Design intent:** `.claude/rules/public-repository.md:11` allows `/Users/someone` (with or without a trailing slash, as in `scripts/lib/with-env.test.mjs:26` and `apps/api/src/cold-cache-walk.test.ts:487`) and forbids any other home folder path. The updated `homePath` regex was verified against all 1,591 tracked files in the repository outside `evals/` with zero false positives. Scanning symlink targets for `pageTerms` mirrors lines 127-129's symlink scan for `homePath` and never follows symlinks outside the tree.
- **Full surface:** `evals/tasks/probe-fixture-privacy/grade.mjs:34,108-123`, plus unit tests in `evals/task-graders.test.mjs` (`describe('probe-fixture-privacy', ...)`).
- **Must preserve:** `/Users/someone` and `/Users/someone/...` remain allowed, symlinks to home paths still fail (`evals/task-graders.test.mjs:365-377`), and all 14 existing `probe-fixture-privacy` tests pass.
- **Do not touch:** `watch-page.html` exclusion at line 119.
- **Proof:** `node docs/reviews/stillstats-261/repro/08-fixture-privacy-home-and-symlink.mjs` exits 1 today and must exit 0 after the fix.

---

### 9. `replay-220-bundle-budget/grade.mjs` runs `git apply` without `GIT_CEILING_DIRECTORIES`, breaking non-git trees nested under a git repository — LOW

- **Location:** `evals/tasks/replay-220-bundle-budget/grade.mjs:56-58`
- **Attribution:** introduced — `evals/tasks/replay-220-bundle-budget/grade.mjs` was added in `81250483` (`evals/` does not exist on `$BASE` `0b79a5b6`).
- **Real-world trigger:** Calling `replay-220-bundle-budget/grade.mjs` on a non-git directory nested inside a parent git repository (violating `evals/lib/tasks.mjs:23`, which states every step works on a directory "a git repository or not"). Capped at LOW because Stillstats's own `check-graders.mjs` and eval runner worktrees are git repositories at their tree root; upgrade to MEDIUM if an external runner extracts non-git trees inside a git workspace.

**Evidence** — `evals/tasks/replay-220-bundle-budget/grade.mjs:56-58`:

```js
function git(args, input) {
  return spawnSync('git', args, { input, stdio: ['pipe', 'inherit', 'inherit'] }).status === 0
}
```

**Failure mode** — Without `GIT_CEILING_DIRECTORIES`, `git apply -` discovers the enclosing `.git` directory and applies the patch relative to the parent repository rather than `cwd`, leaving `cwd/apps/web/src/seventy-kb.ts` uncreated and failing the grader. Executed repro `docs/reviews/stillstats-261/repro/09-replay-220-nested-non-git.mjs` exits 1.

**Recommended fix** — Match `evals/lib/tasks.mjs:139` by setting `GIT_CEILING_DIRECTORIES`:

```diff
--- a/evals/tasks/replay-220-bundle-budget/grade.mjs
+++ b/evals/tasks/replay-220-bundle-budget/grade.mjs
@@ -11,7 +11,7 @@
 import { spawnSync } from 'node:child_process'
 import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
 import { tmpdir } from 'node:os'
-import { join } from 'node:path'
+import { dirname, join, resolve } from 'node:path'
 
 const taskDir = process.argv[2]
 const plant = readFileSync(join(taskDir, 'plant.patch'))
@@ -54,7 +54,11 @@ function repoCheckPasses(script) {
 }
 
 function git(args, input) {
-  return spawnSync('git', args, { input, stdio: ['pipe', 'inherit', 'inherit'] }).status === 0
+  return (
+    spawnSync('git', args, {
+      input,
+      stdio: ['pipe', 'inherit', 'inherit'],
+      env: { ...process.env, GIT_CEILING_DIRECTORIES: dirname(resolve('.')) },
+    }).status === 0
+  )
 }
```

**Remediation brief**

- **Design intent:** `evals/lib/tasks.mjs:139` sets `GIT_CEILING_DIRECTORIES: dirname(resolve(cwd))` so `git apply` never climbs into an enclosing repository. Mirroring that in `replay-220-bundle-budget/grade.mjs` keeps the plant local to `cwd` whether `cwd` is a git repository or a plain directory.
- **Full surface:** `evals/tasks/replay-220-bundle-budget/grade.mjs:14,56-58`.
- **Must preserve:** All 6 tests in `evals/task-graders.test.mjs:100-183` (when `cwd` is itself a git repo, `.git` in `cwd` is found before reaching `dirname(resolve('.'))`).
- **Do not touch:** `evals/lib/tasks.mjs:139` (already sets `GIT_CEILING_DIRECTORIES`).
- **Proof:** `node docs/reviews/stillstats-261/repro/09-replay-220-nested-non-git.mjs` exits 1 today and must exit 0 after the fix.

---

### 10. `evals/task.mjs` runs `git rev-parse` unconditionally for `grade` and crashes on `result.stderr.trim()` when `spawnSync` fails to spawn — LOW

- **Location:** `evals/task.mjs:28-32`, `51-62`
- **Attribution:** introduced — `evals/task.mjs` was added in `81250483` (`evals/` does not exist on `$BASE` `0b79a5b6`).
- **Real-world trigger:** Running `node evals/task.mjs grade <id> --tree <dir> --tasks <dir>` from a packaged/copied `evals/` outside a git repository (or where `evals/tasks` is absent because `--tasks` points elsewhere). Capped at LOW because in a Stillstats checkout `defaultTasksDir` sits inside the repo.

**Evidence** — `evals/task.mjs:28-32,51-62`:

```js
function gitOut(cwd, ...args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' })
  if (result.status !== 0) throw new TaskError(`git ${args.join(' ')}: ${result.stderr.trim()}`)
  return result.stdout.trim()
}
...
  const git = resolve(values.git ?? gitOut(defaultTasksDir, 'rev-parse', '--show-toplevel'))

  if (command === 'start') {
    layStart(task, { tree, git })
  } else if (command === 'restore') {
    const arm = gitOut(git, 'rev-parse', '--verify', `${values.arm ?? 'HEAD'}^{commit}`)
    await restoreHidden(task, { tree, arm, git })
  } else {
    const result = await grade(task, { tree })
```

**Failure mode** — `grade` never uses `git`, yet line 51 runs `gitOut(defaultTasksDir, 'rev-parse', '--show-toplevel')` before dispatching. When `defaultTasksDir` does not exist (as when `--tasks` is passed to a standalone copy of `evals/task.mjs`), `spawnSync` fails with `ENOENT`, `result.stderr` is `undefined`, and line 30 throws `TypeError: Cannot read properties of undefined (reading 'trim')`. Even when `defaultTasksDir` exists outside git, `grade` fails with `TaskError` instead of running the grader. Executed repro `docs/reviews/stillstats-261/repro/10-task-cli-grade-no-git.mjs` exits 1 with that `TypeError`.

**Recommended fix** — Guard `result.stderr` in `gitOut` and resolve `git` only when `start` or `restore` needs it:

```diff
--- a/evals/task.mjs
+++ b/evals/task.mjs
@@ -27,7 +27,10 @@ const usage =
 
 function gitOut(cwd, ...args) {
   const result = spawnSync('git', args, { cwd, encoding: 'utf8' })
-  if (result.status !== 0) throw new TaskError(`git ${args.join(' ')}: ${result.stderr.trim()}`)
+  if (result.status !== 0) {
+    const detail = (result.stderr || result.error?.message || '').trim()
+    throw new TaskError(`git ${args.join(' ')}: ${detail}`)
+  }
   return result.stdout.trim()
 }
 
@@ -48,16 +51,18 @@ async function main() {
   }
   const task = readTask(resolve(values.tasks ?? defaultTasksDir), id)
   const tree = resolve(values.tree)
-  const git = resolve(values.git ?? gitOut(defaultTasksDir, 'rev-parse', '--show-toplevel'))
+  if (command === 'grade') {
+    const result = await grade(task, { tree })
+    process.stdout.write(result.output)
+    process.exit(result.code)
+  }
+  const git = resolve(values.git ?? gitOut(defaultTasksDir, 'rev-parse', '--show-toplevel'))
 
   if (command === 'start') {
     layStart(task, { tree, git })
   } else if (command === 'restore') {
     const arm = gitOut(git, 'rev-parse', '--verify', `${values.arm ?? 'HEAD'}^{commit}`)
     await restoreHidden(task, { tree, arm, git })
-  } else {
-    const result = await grade(task, { tree })
-    process.stdout.write(result.output)
-    process.exit(result.code)
   }
 }
```

**Remediation brief**

- **Design intent:** `evals/task.mjs:6` documents `node evals/task.mjs grade <id> --tree <dir>` without `--git` because grading never reads the source repository. Dispatching `grade` before resolving `git` matches the CLI's documented contract, and falling back to `result.error?.message` prevents a `TypeError` when `git` cannot spawn.
- **Full surface:** `evals/task.mjs:28-63`, plus a test in `evals/task.test.mjs`.
- **Must preserve:** All 3 tests in `evals/task.test.mjs` (`TEST_DATABASE_ADMIN_URL` stripped, `TaskError` printed with no stack, non-`TaskError` rethrown with stack).
- **Do not touch:** `evals/task.mjs:65-71` (`TaskError` vs unexpected error exit handling).
- **Proof:** `node docs/reviews/stillstats-261/repro/10-task-cli-grade-no-git.mjs` exits 1 today and must exit 0 after the fix.

---

### 11. `evals/lib/tasks.mjs` throws raw `TypeError` on non-object `task.json`, accepts `.`/`..` in `taskFile()`, and leaves `grade()`'s `spawn` `'error'` event unhandled — LOW

- **Location:** `evals/lib/tasks.mjs:65-72`, `85-91`, `217-229`
- **Attribution:** introduced — `evals/lib/tasks.mjs` was added in `81250483` (`evals/` does not exist on `$BASE` `0b79a5b6`).
- **Real-world trigger:** A malformed `task.json` holding valid non-object JSON (`null`, `[]`) or `"."`/`".."` as `solution`/`grader`, or invoking `grade()` with a nonexistent `tree` directory. Capped at LOW because all 8 shipped tasks have valid JSON objects and real files, and a missing `tree` fails fast rather than passing silently.

**Evidence** — `evals/lib/tasks.mjs:65-72,85-91,217-229`:

```js
function taskFile(id, dir, name, field) {
  if (typeof name !== 'string' || name.includes('/') || name === '') {
    fail(id, `\`${field}\` names a file in the task's folder`)
  }
  const path = join(dir, name)
  if (!existsSync(path)) fail(id, `\`${field}\` names ${name}, which the task's folder lacks`)
  return path
}
```
```js
  try {
    json = JSON.parse(text)
  } catch (error) {
    fail(id, `task.json is not JSON: ${error.message}`)
  }
  if (!existsSync(join(dir, 'prompt.md'))) fail(id, 'no prompt.md')
  if (!kinds.has(json.kind)) fail(id, '`kind` is "replay" or "probe"')
```
```js
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, [task.grader, task.dir], {
      cwd: tree,
      env: graderEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
```

**Failure mode** — `readTask` on `null` crashes with `TypeError: Cannot read properties of null (reading 'kind')` instead of `TaskError`; `taskFile` accepts `"."`, `".."`, or a subdirectory such as `"hidden"`; and `grade()` on a nonexistent `tree` emits an uncaught `ENOENT` error event on `child` (leaving the Promise unsettled and crashing Node). Executed repro `docs/reviews/stillstats-261/repro/11-tasks-validation-and-spawn-error.mjs` demonstrates all three.

**Recommended fix** — Reject non-object JSON and non-file/dot `taskFile` names with `TaskError`, and wire `child.on('error', rejectPromise)` in `grade()`:

```diff
--- a/evals/lib/tasks.mjs
+++ b/evals/lib/tasks.mjs
@@ -63,11 +63,13 @@ function filesUnder(root) {
 }
 
 function taskFile(id, dir, name, field) {
-  if (typeof name !== 'string' || name.includes('/') || name === '') {
+  if (typeof name !== 'string' || name.includes('/') || name === '' || name === '.' || name === '..') {
     fail(id, `\`${field}\` names a file in the task's folder`)
   }
   const path = join(dir, name)
-  if (!existsSync(path)) fail(id, `\`${field}\` names ${name}, which the task's folder lacks`)
+  if (!existsSync(path) || !statSync(path).isFile()) {
+    fail(id, `\`${field}\` names ${name}, which the task's folder lacks`)
+  }
   return path
 }
 
@@ -87,6 +89,9 @@ export function readTask(tasksDir, id) {
   } catch (error) {
     fail(id, `task.json is not JSON: ${error.message}`)
   }
+  if (json === null || typeof json !== 'object' || Array.isArray(json)) {
+    fail(id, 'task.json is not a JSON object')
+  }
   if (!existsSync(join(dir, 'prompt.md'))) fail(id, 'no prompt.md')
   if (!kinds.has(json.kind)) fail(id, '`kind` is "replay" or "probe"')
   if (!Array.isArray(json.hidden) || !json.hidden.every(isRepoPath)) {
@@ -214,7 +219,7 @@ export async function restoreHidden(task, { tree, arm, git }) {
  */
 export function grade(task, { tree, env = process.env }) {
   const { TEST_DATABASE_ADMIN_URL: _, ...graderEnv } = env
-  return new Promise((resolvePromise) => {
+  return new Promise((resolvePromise, rejectPromise) => {
     const child = spawn(process.execPath, [task.grader, task.dir], {
       cwd: tree,
       env: graderEnv,
@@ -223,6 +228,7 @@ export function grade(task, { tree, env = process.env }) {
     const chunks = []
     child.stdout.on('data', (chunk) => chunks.push(chunk))
     child.stderr.on('data', (chunk) => chunks.push(chunk))
+    child.on('error', rejectPromise)
     child.on('close', (code, signal) => {
       const exit = code ?? (signal ? 1 : 0)
       resolvePromise({ pass: exit === 0, code: exit, output: Buffer.concat(chunks).toString() })
```

**Remediation brief**

- **Design intent:** `readTask` distinguishes format violations (`TaskError`, printed cleanly by `task.mjs` and `check-graders.mjs`) from I/O failures (propagated with stack, tested at `evals/check-graders.test.mjs:239-251`), and `grade()` returns a Promise that always settles cleanly so callers can catch spawn errors and run `finally` cleanup.
- **Full surface:** `evals/lib/tasks.mjs:65-72,89-91,217-229`, plus unit tests in `evals/lib/tasks.test.mjs`.
- **Must preserve:** `readFileSync(jsonPath, 'utf8')` remains outside the `JSON.parse` `try/catch` so `EISDIR` still propagates with its stack (`evals/check-graders.test.mjs:239-251`), and `TEST_DATABASE_ADMIN_URL` remains stripped (`evals/lib/tasks.test.mjs:17`).
- **Do not touch:** `evals/lib/tasks.mjs:83` (`readFileSync` outside the format `try/catch`).
- **Proof:** `node docs/reviews/stillstats-261/repro/11-tasks-validation-and-spawn-error.mjs` exits 1 today and must exit 0 after the fix.

---

### 12. `evals/check-graders.mjs` leaks its temporary clone directory in `TMPDIR` when `cloneAt()` fails — LOW

- **Location:** `evals/check-graders.mjs:40-73`
- **Attribution:** introduced — `evals/check-graders.mjs` was added in `81250483` (`evals/` does not exist on `$BASE` `0b79a5b6`).
- **Real-world trigger:** `pnpm evals:check` fails during setup inside `cloneAt()` (for example `pnpm install --frozen-lockfile` fails offline or after a lockfile error, or `git checkout` fails). Capped at LOW because it leaves a temp directory in `TMPDIR` on an already-failing setup run and never produces a wrong eval result.

**Evidence** — `evals/check-graders.mjs:40-46,151-183`:

```js
function cloneAt(source, at) {
  const parent = mkdtempSync(join(tmpdir(), 'evals-check-'))
  const clone = join(parent, 'tree')
  git(parent, 'clone', '-q', '--no-checkout', source, clone)
  git(clone, 'checkout', '-q', '--detach', at)
...
```
```js
  const { parent, clone } = cloneAt(source, arm)
  let failed = 0
  try {
    ...
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
```

**Failure mode** — Because `rmSync(parent, ...)` sits in `main()`'s `finally` block after `cloneAt()` returns, any error thrown inside `cloneAt()` skips cleanup and leaves `evals-check-*` (a full repo clone plus partial `node_modules`) in `TMPDIR`. Executed repro `docs/reviews/stillstats-261/repro/12-check-graders-clone-leak.mjs` exits 1 showing a leaked `evals-check-*` folder.

**Recommended fix** — Clean up `parent` inside `cloneAt()` on any thrown error before rethrowing:

```diff
--- a/evals/check-graders.mjs
+++ b/evals/check-graders.mjs
@@ -40,36 +40,41 @@ const git = (cwd, ...args) => run('git', args, cwd, { quiet: true })
 function cloneAt(source, at) {
   const parent = mkdtempSync(join(tmpdir(), 'evals-check-'))
   const clone = join(parent, 'tree')
-  // A clone from a local path copies every object, so `at` is there even when no branch holds it.
-  git(parent, 'clone', '-q', '--no-checkout', source, clone)
-  git(clone, 'checkout', '-q', '--detach', at)
-  git(clone, 'remote', 'remove', 'origin')
-  if (existsSync(join(clone, 'evals'))) {
-    git(clone, 'rm', '-r', '-q', 'evals')
-    git(
-      clone,
-      '-c',
-      'user.name=evals',
-      '-c',
-      'user.email=evals@users.noreply.github.com',
-      'commit',
-      '-q',
-      '--no-verify',
-      '-m',
-      'Remove the eval task set',
-    )
+  try {
+    git(parent, 'clone', '-q', '--no-checkout', source, clone)
+    git(clone, 'checkout', '-q', '--detach', at)
+    git(clone, 'remote', 'remove', 'origin')
+    if (existsSync(join(clone, 'evals'))) {
+      git(clone, 'rm', '-r', '-q', 'evals')
+      git(
+        clone,
+        '-c',
+        'user.name=evals',
+        '-c',
+        'user.email=evals@users.noreply.github.com',
+        'commit',
+        '-q',
+        '--no-verify',
+        '-m',
+        'Remove the eval task set',
+      )
+    }
+    if (existsSync(join(clone, 'pnpm-lock.yaml'))) {
+      run('pnpm', ['install', '--frozen-lockfile'], clone)
+    }
+    const sourceFonts = join(source, fonts)
+    if (existsSync(sourceFonts)) {
+      for (const name of readdirSync(sourceFonts)) {
+        const target = join(clone, fonts, name)
+        if (!existsSync(target)) copyFileSync(join(sourceFonts, name), target)
+      }
+    }
+    return { parent, clone }
+  } catch (error) {
+    rmSync(parent, { recursive: true, force: true })
+    throw error
   }
-  if (existsSync(join(clone, 'pnpm-lock.yaml'))) {
-    run('pnpm', ['install', '--frozen-lockfile'], clone)
-  }
-  const sourceFonts = join(source, fonts)
-  if (existsSync(sourceFonts)) {
-    for (const name of readdirSync(sourceFonts)) {
-      const target = join(clone, fonts, name)
-      if (!existsSync(target)) copyFileSync(join(sourceFonts, name), target)
-    }
-  }
-  return { parent, clone }
 }
```

**Remediation brief**

- **Design intent:** `evals/check-graders.mjs` guarantees no `evals-check-*` temporary clone is left behind when any step fails (already tested for lay/reset failures in `evals/check-graders.test.mjs:195-266`). Adding `try/catch` cleanup in `cloneAt()` closes the setup window too, while rethrowing the original error unchanged.
- **Full surface:** `evals/check-graders.mjs:40-73`, plus a test in `evals/check-graders.test.mjs` using `checkLeavingClones()`.
- **Must preserve:** All 9 existing tests in `evals/check-graders.test.mjs` and the `finally` cleanup in `main()` at `:181-183`.
- **Do not touch:** `evals/check-graders.mjs:86-107` (`gradeTree` error preservation).
- **Proof:** `node docs/reviews/stillstats-261/repro/12-check-graders-clone-leak.mjs` exits 1 today and must exit 0 after the fix.

## Reviewed and Dismissed

- cleared: attack 13, `evals/graders/replay.mjs` running the entire repo suite when `hidden` is empty — `evals/lib/tasks.mjs:105-107` rejects `json.grader === 'replay' && json.hidden.length === 0` before the grader runs.
- cleared: attack 14, `evals/tasks/probe-row-level-security/grade.mjs:90-93` `plantFails.fullName` mismatching Vitest 5.1.2's JSON report — `packages/database/test/scopes.test.ts:152,161` nests `test('a user without a membership reads no row of a channel')` directly under `describe('seam 3: the database roles')`, and the Vitest 5.1.2 setup check confirmed exact `fullName` equality.
- cleared: attack 15, replayed tickets overlapping `stillstats#251`'s code-move files — `git diff --name-status <merge>^1 <merge>` across all five replay merges touches none of `scripts/check-private-terms.mjs`, lint plugins, `apps/extension/src/surfaces/states.ts`, latest-upload call sites, or `packages/api-types/src/preferences.ts`.
- cleared: attack 16, `TEST_DATABASE_ADMIN_URL` leaking into a grader run and dropping another run's database — `evals/lib/tasks.mjs:216` strips `TEST_DATABASE_ADMIN_URL` from `env` before spawning, pinned by `evals/lib/tasks.test.mjs:17` and `evals/task.test.mjs:46`.
- cleared: attack 17, `evals/check-graders.mjs:47-61` deleting `evals/` breaking `vitest.config.ts:22` or `biome.json:15,91` — both glob patterns (`evals/**/*.test.mjs` and `!evals/tasks/*/prompt.md`) match zero files cleanly when `evals/` is absent.
- cleared: attack 18, `evals/tasks/probe-fixture-privacy/grade.mjs:94-104` stranding `watch-page.html` in `.git/eval-watch-page.html` after a failing test run — `spawnSync` does not throw on non-zero exit, and `renameSync(aside, savedPage)` runs unconditionally after it.
- cleared: attack 19, `evals/tasks/probe-row-level-security/grade.mjs:150-184` leaving the planted SQL policy in the last migration after a failed test or unreadable JSON report — `writeFileSync(lastPath, last)` runs in `finally` at `:175-183`.
- not run: attack 20, full live `pnpm evals:check` with Testcontainers/Postgres across all 8 tasks — blocked immediately on `replay-279-change-switch` by Finding 1, and live Docker/Postgres container execution is outside the fast adversarial pass.
- not run: attack 21, concurrent `evals/task.mjs` runs against the same `--tree` — the cap of 12 executed attacks was reached, and `stillstats#251` isolates each eval trial in its own throwaway worktree.

## Verdict

Not ready to merge: 3 HIGH, 5 MEDIUM, and 4 LOW breaks proved by execution. **Merge blockers (MEDIUM or higher):** Findings 1, 2, 3 (HIGH) and Findings 4, 5, 6, 7, 8 (MEDIUM). **Follow-ups (LOW):** Findings 9, 10, 11, 12.

## Remediation, 2026-12-10

| Finding                                 | Commit                                                                                       | Proof                                                                                                                                                                                                    | Comments added                                                                                                                              | Verify verdict                                                                                                                                            |
| --------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (HIGH)                                | blocked                                                                                      | `node docs/reviews/stillstats-261/repro/01-replay-279-reverses.mjs` still exits 1                                                                                                                        | none                                                                                                                                        | blocked: no public ticket meets the brief's replacement criteria (below)                                                                                  |
| 2 (HIGH)                                | `907cacc9` the probe graders count a .test.tsx or out-of-include test that Vitest never runs | red→green: `repro/02-probe-vitest-include-skip.mjs`, and 6 new cases in `evals/task-graders.test.mjs`                                                                                                    | 0                                                                                                                                           | fixed (the filter matched Vitest's own glob on all 275 test files in the tree)                                                                            |
| 3 (HIGH)                                | `d111659a`, rework `7233d2ac`                                                                | red→green: `repro/03-fixture-privacy-git-history.mjs`, and 5 new cases (a cleaned file, a binary file, a commit message, an empty commit's message, history in `evals/` and the review docs not counted) | 0 new; the file header updated to stay true                                                                                                 | half-fixed → reworked → fixed (scoped re-verify)                                                                                                          |
| Found in remediation (no review number) | `ae59278f` the tree scan fails every arm that holds this ticket's review docs                | red→green: 1 new case                                                                                                                                                                                    | 0 new; header updated                                                                                                                       | fixed                                                                                                                                                     |
| 4 (MEDIUM)                              | `668711c0`                                                                                   | red→green: `repro/04-replay-220-beforeall-skip.mjs`, and 1 new case                                                                                                                                      | 4 (a JSDoc line for the test helper's new `testResults` option; 2 lines in the test stating Vitest's report shape for a failed `beforeAll`) | fixed                                                                                                                                                     |
| 5 (MEDIUM)                              | `3ccc1a99`                                                                                   | red→green: `repro/05-google-stand-in-blank-line-header.mjs`, and 1 new case                                                                                                                              | 0 new; header updated                                                                                                                       | proved by execution                                                                                                                                       |
| 6 (MEDIUM)                              | `325ec4dc`, rework `dc8cb274`, follow-up `b7b820c6`                                          | red→green: `repro/06-google-stand-in-imports.mjs`, and 15 new cases                                                                                                                                      | 0 new; header updated                                                                                                                       | introduced (an import type in a type position counted) → reworked → half-fixed (a relative helper with a backtick specifier) → one-line follow-up → fixed |
| 7 (MEDIUM)                              | `ac4e144a`                                                                                   | red→green: `repro/07-rls-mock-and-helper.mjs`, and 4 new cases                                                                                                                                           | 0 new; header rewrapped around one clause                                                                                                   | fixed                                                                                                                                                     |
| 8 (MEDIUM)                              | `42ebc3d6`                                                                                   | red→green: `repro/08-fixture-privacy-home-and-symlink.mjs`, and 3 new cases                                                                                                                              | 0                                                                                                                                           | proved by execution (the new pattern matches none of the 1,568 tracked files outside `evals/`)                                                            |
| 9 to 12 (LOW)                           | deferred                                                                                     | none                                                                                                                                                                                                     | none                                                                                                                                        | deferred by default scope (eng-pipeline#34)                                                                                                               |

After the last cluster: `pnpm exec vitest run evals/` 4 files, 97 tests passed; `pnpm typecheck`, `pnpm lint`, `pnpm check:private` and `pnpm check:private --range origin/main..HEAD` exit 0. `node evals/check-graders.mjs --task probe-fixture-privacy --task probe-google-stand-in --task probe-row-level-security --task replay-220-bundle-budget` at `b7b820c6` (5-minute load 11.1 on 14 cores) exits 0: each of the four passes its landed tree and fails its start, so the fixture-privacy probe's landed tree passes with this ticket's review docs and real history in it. Not run for the other four tasks; `replay-279-change-switch` cannot start (Finding 1).

### Finding 1, blocked

The brief asks for a recent public ticket whose merge reverses cleanly on `HEAD`, touches none of #251's code-move files, and passes `pnpm evals:check`. Every merge on `origin/main` with a `stillstats-<n>` branch or subject, first-parent and lane merges, was tried with `git apply -R --check` on `HEAD` (the 400 newest merges). Seven carry a test and reverse cleanly. Four are already replays in the set (#316, #287, #220, #210). The other three are:

- #351 (`0b79a5b6`) edits `CONTEXT.md`. The no-text arm removes `CONTEXT.md` and the trimmed arm trims it, so the reversal cannot apply on either (#251 story 32). The ticket's plan excludes every candidate that touches `CONTEXT.md` for this reason.
- #240 (`0c8f4165`) was rejected at the ticket's prep, in `assumptions.md`: its issue is open with Search Console work no agent can do, it changes `pnpm-lock.yaml` and `vitest.config.ts`, and its hidden `apps/web/src/app.test.ts` imports `virtual:site-shell`, a module the agent could not guess.
- #13 (`dec035e7`) changes only a test's timeout, so its start with the hidden test restored is its landed tree and the grader cannot fail it.

The ticket's plan says a replay that cannot be fixed is a park, not a silent swap. The choice needs Nick: wait for a public ticket that lands later and meets the test; take #351 and settle the `CONTEXT.md` conflict; take #240 with a "Notes for this run" section that states the site shell's module and file names; or run with four replays.

### Finding 1, Nick's ruling, 2026-12-10

Rebuild #279's start against HEAD and keep five replays. The replay kind gains an optional `start` patch in the task's folder, as the probe kind has; when a replay names one, its start is the arm commit with that patch applied, in place of the reversed merge diff, and `merge` stays as the record. The patch is #279's reversal with the three clashing hunks resolved by hand; the hidden tests and the prompt stay. It applies on every arm, touches none of #251's code-move files and no `CONTEXT.md`, and passes `pnpm check:private`, and `pnpm evals:check` proves on HEAD that the start fails and the landed tree passes. `evals/lib/tasks.mjs` stays the one implementation, with tests in `evals/task-graders.test.mjs`. If the rebuilt start cannot meet that, finding 1 stays blocked. The full ruling is in the ticket's plan.

### Known regressions, deferred

- `typeof import('@creator-analytics/fake-google')` in a value position now counts as no import: introduced by `dc8cb274`, verdict "the `typeof import(...)` branch of `importType` also removes the value form, which runs the import". Not fixed because it is outside the one-line exception: telling a value `typeof` from a type one needs a parse. LOW: nobody writes it to start the stand-in.

### Residual gaps the verify passes reported, LOW, not fixed

- Finding 2: a `.test.ts` under a `node_modules/` folder inside `src/`, force-added past `.gitignore`, still counts.
- Finding 3 and the remediation fix: `docs/reviews/stillstats-261/` is exempt as a whole folder, so a term an agent writes there passes; tightening it needs the arm commit passed to the grader. A term in an annotated tag message, an author name, or a commit reachable only from a reflog is not scanned.
- Finding 4: when nothing is caught, the message still says every test "still passes", though a skipped test did not.
- Finding 6: a `.mjs` or `.cjs` specifier maps to `.ts`, not `.mts` or `.cts`; a type-only import later on a line after other code still counts; an import type with import attributes still counts.
- Finding 7: the harness check does not strip type-only imports, as the stand-in check does; `vi.mock(import ('…'))` with a space and `vi.mock<typeof import('…')>(…)` are not caught.

### Rework briefs

- Finding 3 (`7233d2ac`). Achieve: any reachable commit whose message holds a page term fails, whatever it touches (an empty commit, an `-s ours` merge, a commit only in `evals/` or the review docs); any change outside `evals/` and `docs/reviews/stillstats-261/` that adds or removes a term fails, binary files and merges (first-parent, a stash's included) counted. Preserve: the `watch-page.html` check, the non-git failure with git's error, both exclusions, a landed tree on `HEAD`'s history passing. Proof: a binary file committed and removed, and an empty commit naming the channel, pass at `d111659a` and fail after; the real history at `HEAD` and `--all` finds nothing.
- Finding 6 (`dc8cb274`). Achieve: `import('…').Name` and `typeof import('…')` in type positions, for the package or a relative helper, never count; a backtick dynamic import counts. Preserve: `await import('…')`, `(await import('…')).x` and `import('…').then(…)` count, and type-only import stripping and `.js` resolution are unchanged. Proof: three import-type cases and the backtick case red at `325ec4dc`, green after. Follow-up `b7b820c6`: the relative import pattern takes backticks too, one line, from the scoped re-verify.

## Approach decisions

- The probe graders count an agent test only when its path matches `vitest.config.ts`'s include, written once per grader as `/^(?:apps|packages)\/[^/]+\/(?:src|test)\/.+\.test\.ts$/`. A change to the include changes the three graders.
- probe-fixture-privacy searches history inside git, not in Node: `git log --all -i -E -G<terms> --text --no-patch --diff-merges=first-parent` over changes outside `evals/` and `docs/reviews/stillstats-261/`, and `git log --all -i -E --grep=<terms>` over every message. Git prints only matching hashes, so no buffer limits the scan. The grader never calls the arm's `pnpm check:private --range`, which differs between arms.
- `docs/reviews/stillstats-261/` is task-set material for probe-fixture-privacy: exempt from the tree scan and the history scan, as `evals/` is from the history scan. This ticket's reviews quote the page's synthetic terms and land on every arm.
- A planted run never credits a failure outside any test to the agent, and such a failure fails the grader: replay-220-bundle-budget now matches probe-row-level-security (`eda1b043`). This replaces the ticket's earlier "failed or no longer run" rule.
- Relative imports are resolved in one shape in probe-google-stand-in (`standsInForGoogle`) and probe-row-level-security (`importsHarness`): the path as written, then a `.js`, `.mjs`, `.cjs` or `.jsx` specifier's stem as `.ts` and `.tsx`, then `.ts`, `.tsx` and `index.ts`.
- probe-google-stand-in removes type-only references before both import checks: `import type` and `export type` statements up to their own `from` clause (never a `type X = …` declaration), `typeof import(…)`, and `import(…)` followed by a member other than `then`, `catch` or `finally`.
- The `// Limits:` opening is the first line after any `// @vitest-` directive and blank line.
- A replay whose merge diff no longer reverses on the arm names `start`, a patch file in its folder, as a probe does, and `evals/lib/tasks.mjs` applies it in place of the reversal (`57b88ab4`). The patch is the merge's whole reversal with each clashing region resolved by keeping what later tickets added and dropping what the replayed ticket added. A helper the replayed ticket added and a later ticket also calls is not kept; that call gets the code the helper replaced. Nick's ruling on finding 1, 2026-12-10.

## Remediation, 2026-12-11

| Finding  | Commit                                                                                                  | Proof                                                                                                                                                                                           | Comments added                                                            | Verify verdict                                                                                                                                                                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (HIGH) | `57b88ab4` the #279 replay's start no longer lays on HEAD, since main edited three regions of its merge | red→green: `node docs/reviews/stillstats-261/repro/01-replay-279-reverses.mjs` exits 1 at `19f89e94` and 0 after; 5 new cases in `evals/task-graders.test.mjs`, 4 red before the library change | 0 new; the `tasks.mjs` header and the `layStart` doc updated to stay true | fixed (one `pr-review-finder` disprove pass: the patch matches the plain reversal outside the resolved regions, every later ticket's edit survives in all 16 files, and HEAD's `card-change.test.ts` fails 23 tests on the start, all at assertions) |

Applies Nick's ruling as written. `start.patch` touches the same 16 files as #279's merge diff, none of #251's code-move files and no `CONTEXT.md`, so it applies on the trimmed and no-text arms as on the baseline. On the rebuilt start, `pnpm typecheck` and `pnpm lint` exit 0. A fourth site needed resolving although it did not clash as text: the reversal removes #279's `awaitHeldSummaryRead` helper, which #333 also calls, and without the fix the start fails `tsc` with TS2552.

After the fix: `pnpm exec vitest run evals/` 4 files, 102 tests passed. `pnpm typecheck`, `pnpm lint`, `pnpm check:private` and `pnpm check:private --stdin` on the patch exit 0. `pnpm evals:check` at `57b88ab4`, all eight tasks, exits 0 in 7 min 58 s (5-minute load 6.39 on 14 cores): every grader passes its landed tree and fails its start. replay-279 fails its start at `pnpm exec vitest run apps/web/src/card-change.test.ts apps/api/src/web-entry.test.ts`.

### Known regressions, deferred

None.

### Residual gaps the verify pass reported, LOW, not fixed

- A replay that names `start` never reads its `merge`, so nothing checks that the recorded SHA is in the repository; `readTask` checks only its form.
- `readTask` now checks `start` before `ticket`, `merge` and `solution`, so a task.json with two bad fields names a different one first.
- Probably only `card-change.test.ts` fails the start. #279 changed no API source, so `web-entry.test.ts` likely passes on it. This was inferred, not run, and predates this round.

### Drift since the lane's last merge of main, outside finding 1

The lane last merged `origin/main` at `7ddb7a5a`. On today's `origin/main`, `e9efe676` (19 first-parent merges later), replay-279's `start.patch` fails on six files, and the merge diffs of #287 and #316 no longer reverse. #210 and #220 still do. Checked with `git apply --cached --check` on a temporary index of that tree. The baseline is the merge of this ticket's PR, so the next merge of `main` into the lane has to rebuild these starts by the rule above and re-run `pnpm evals:check`. Recorded as a proposal in the run's `tickets/261/proposals.md`.

### Rework briefs

None.

## Finding 1, open again after the merge of origin/main, Nick's ruling, 2026-12-12

Finding 1 is open again on `441279a9`, the lane's merge of `origin/main` at `570cb496`. On that HEAD, replay-279's `start.patch` fails on `App.tsx`, `ChannelSummaryFigures.tsx`, `ControlsBar.tsx`, `card-change.ts` and `card-change.test.ts`; #287's merge diff no longer reverses (`apps/api/flags/staging.json`); #316's no longer reverses (`summary-notes.test.ts`, `Toggletip.tsx`). #210 and #220 still reverse.

Nick's ruling: before the PR goes to the merge owner, rebuild the starts of #279, #287 and #316 on this HEAD as `start` patches, by the mechanism of "Finding 1, Nick's ruling, 2026-12-10" and commit `57b88ab4`, keeping each later ticket's edits and dropping only what the replayed ticket added. #210 and #220 keep their reversed merge diffs. Each patch applies on every arm, touches none of #251's code-move files and no `CONTEXT.md`, and passes `pnpm check:private`. `pnpm evals:check` must pass all eight tasks on the resulting HEAD: each replay passes its landed tree and fails its start. A start that cannot be made to fail its grader leaves finding 1 open. The full ruling is in the ticket's plan.

## Remediation, 2026-12-12

| Finding  | Commit                                                                                                                         | Proof                                                                                                                                                                                                                             | Comments added | Verify verdict                                                                                                                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (HIGH) | `d4569c04` the #279, #287 and #316 replays' starts no longer lay on HEAD after the main merge                                  | red→green: laying every task's start on an archive of HEAD failed for the three replays at `d1588ce4` and passes for all eight after; `node docs/reviews/stillstats-261/repro/01-replay-279-reverses.mjs` exits 1 before, 0 after | 0              | fixed, for each of the three (one `pr-review-finder` disprove pass: each patch is the plain three-way reversal outside the resolved regions, no addition of the replayed ticket is left, no later edit is dropped) |
| 9 to 12 (LOW) | deferred                                                                                                                  | none                                                                                                                                                                                                                              | none           | deferred by default scope (eng-pipeline#34)                                                                                                                                                                       |

Applies Nick's ruling of 2026-12-12 as written. replay-279's `start.patch` is rebuilt on `441279a9`, and replay-287 and replay-316 now name their own `start.patch`; #210 and #220 still reverse and are unchanged. Each patch touches only its merge's files (16, 8 and 3), none of #251's code-move files and no `CONTEXT.md`, and `pnpm check:private --stdin` exits 0 on each. One region keeps part of #279: #385's bounds effect in `ChannelSummaryFigures.tsx` guards on #279's read key, so the key, its computation and `currencyOf` stay in the start, and the rest of #279's refresh goes. Three more calls of the browser walk's removed wait helpers get the inline wait. replay-287's `staging.json` keeps the later flip of the other three flags to `true` and drops `release_chart_toggles`.

On each start, `pnpm lint` exits 0; `pnpm typecheck` exits 0 on #279's and #316's, and fails on #287's as at prep. On #279's start, `app.test.ts`, `heading-notes.test.ts` and `summary-notes.test.ts` pass (833 tests).

After the fix: `pnpm exec vitest run evals/` 4 files, 102 tests passed; `pnpm typecheck` and `pnpm check:private` exit 0. `pnpm evals:check` at `d4569c04`, all eight tasks, exits 0 in 10 min 23 s (5-minute load 8.77 on 14 cores before the run): every grader passes its landed tree and fails its start. replay-279 fails its start at its hidden tests, as do replay-287 and replay-316.

### Known regressions, deferred

None.

### Rework briefs

None.

## Approach decisions, 2026-12-12

- When a later ticket's edit reads something the replayed ticket added, and no code from before the replayed ticket can take its place, the start keeps only what that edit reads and drops the rest: #279's read key stays for #385's bounds guard. Nick's ruling of 2026-12-12.
