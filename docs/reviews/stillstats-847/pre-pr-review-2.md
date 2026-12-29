# Pre-PR review: stillstats#847 Check the eval tasks at the experiment's baseline, not at main (adversarial)

**Branch:** `stillstats-847-evals-baseline` vs `origin/main` (merge-base `7a10175f`, Merge pull request #829 from nick-vogel/t3/purge-slow-flaky-tests)
**Reviewed at:** HEAD `2bc02a7d` (stillstats#847 pre-PR review 1), clean checkout, no uncommitted or untracked files at start, 8 files total, +124 / −494
**Reviewed against:** stillstats#847 ("What should change, and why?", "How will we know it works?", "What must stay true?"), stillstats#251 (baseline commit `3b0c1979`), `AGENTS.md`, `.claude/rules/` (public-repository, testing). Prior review docs skipped, as the adversarial pass attacks the code only.
**Date:** 2026-12-28
**Reviewer:** Gemini Neon (high effort), adversarial pass

## What was verified and how

| Check                                                                        | Method                                                                                                                                                                                                                                                         | Result                                                                                                                                                           |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup: eval and tooling suites                                               | `pnpm test:evals` (3 files, 126 tests) and `pnpm test:tooling` (12 files, 284 tests)                                                                                                                                                                           | passed (410/410)                                                                                                                                                 |
| Setup: lint, typecheck, privacy check                                        | `pnpm lint`, `pnpm typecheck`, `pnpm check:private --range 7a10175f..HEAD`                                                                                                                                                                                     | passed                                                                                                                                                           |
| Setup: full app suite (`pnpm test`)                                          | Not run here: the gate starts this pass on a branch whose CI is green, and the branch touches `evals/` only                                                                                                                                                    | not run                                                                                                                                                          |
| 1. Full `pnpm evals:check` at default baseline (AC 1, AC 2)                  | Executed `pnpm evals:check` with no flags on this worktree (whose `main` has moved past `3b0c1979` and holds a populated default private-terms list on disk); verified all 8 tasks pass landed and fail start                                                  | held: 8/8 `ok` at `3b0c1979`, exit 0 (13m12s)                                                                                                                    |
| 2. Poisoned `PRIVATE_TERMS_FILE` with real `check:private` (AC 4)            | Node script in `mktemp -d`: `evals/task.mjs grade` running both HEAD's and baseline `3b0c1979`'s `scripts/check-private-terms.mjs` against a repo holding `stillstats`, with `PRIVATE_TERMS_FILE` listing `stillstats` (direct control failed exit 1 for both) | held: exit 0 on both HEAD and baseline `check:private`                                                                                                           |
| 3. Poisoned default list under `HOME` with `PRIVATE_TERMS_FILE` unset (AC 4) | Same harness with `PRIVATE_TERMS_FILE` unset and `HOME` pointing to a temp folder holding `.config/stillstats/private-terms.txt` listing `stillstats` (direct control failed exit 1 for both)                                                                  | held: exit 0 on both HEAD and baseline `check:private`                                                                                                           |
| 4. No-list checks still fail under `PRIVATE_TERMS_FILE: devNull` (promise 2) | Same harness running HEAD's `scripts/check-private-terms.mjs` through `evals/task.mjs grade` on a repo holding a home folder path, a non-documentation IPv4 address and a non-example Cloudflare Access team domain                                            | held: exit 1, reported all three violations                                                                                                                      |
| 5. `--at <commit>` on another arm (AC 3)                                     | Executed `pnpm evals:check --at HEAD --task probe-fixture-privacy` (checking HEAD's `watch.html` date and `--at HEAD` override)                                                                                                                                | held: `ok` (87s), exit 0                                                                                                                                         |
| 6. Edge inputs on `--at` in `evals/check-graders.mjs`                        | Node script in `mktemp -d`: empty `--at ""`, blob `--at HEAD:a.txt`, missing 40-hex SHA, flag-like `--at=--help`, short SHA of an older arm after `main` broke the replay, and running from a subdirectory (`evals/`)                                          | held: invalid forms failed cleanly with 0 temp clones left; short SHA and subdir passed                                                                          |
| 7. `replay-220-bundle-budget` start reversal without `start.patch`           | Node script calling `layStart` for `replay-220-bundle-budget` on clones at `3b0c1979` and at `HEAD`                                                                                                                                                            | held: reverses cleanly at `3b0c1979` (removes `initial-javascript*.ts` and `docs/reviews/stillstats-220/`, reverses `web.test.ts`); throws `TaskError` at `HEAD` |
| 8. `cloneAt` failure partway through setup                                   | `node docs/reviews/stillstats-847/repro/clone-at-cleanup.mjs`: scratch repo with an invalid `pnpm-lock.yaml`, custom `TMPDIR`, `evals/check-graders.mjs --at HEAD`                                                                                             | **broke**: finding 1                                                                                                                                             |
| 9. `probe-fixture-privacy` reference solution on both arms                   | Node script calling `layLanded` and `restoreHidden` for `probe-fixture-privacy` on clones at `3b0c1979` and `HEAD`                                                                                                                                             | held: applies cleanly on both commits                                                                                                                            |
| 10. Mutation check of `solution.patch` and `evals/task.test.mjs`             | Node script checking `/ ago$/` against the date each arm shows, a view count, the spacer `'  '`, and `undefined`; and checking `evals/task.test.mjs`'s grader snippet against unset, `""`, missing, and non-empty `PRIVATE_TERMS_FILE`                         | held: all wrong spans rejected; all 4 broken `PRIVATE_TERMS_FILE` mutations caught                                                                               |
| 11. Concurrent `evals/task.mjs grade` calls with conflicting envs            | Node script launching 6 parallel `evals/task.mjs grade` processes alternating poisoned `PRIVATE_TERMS_FILE` and poisoned `HOME`                                                                                                                                | held: all 6 exited 0 and read `""`                                                                                                                               |

**Overall:** Ten of eleven executed attacks held, including a full `pnpm evals:check` run where all eight tasks passed their landed tree and failed their start at the default baseline `3b0c1979`, and end-to-end checks proving `grade()` isolates `check:private` from both `PRIVATE_TERMS_FILE` and the default list while keeping the no-list checks active. The one break is pre-existing in `cloneAt` (`evals/check-graders.mjs`), which leaks its temporary clone directory in `TMPDIR` when setup fails partway (such as `pnpm install --frozen-lockfile` failing on the older baseline lockfile); it is LOW and does not block the merge.

## Confirmed Issues

### 1. `cloneAt` leaks its temporary clone directory in `TMPDIR` when setup fails partway — LOW

- **Location:** `evals/check-graders.mjs:53-80`
- **Attribution:** pre-existing, exposed slightly wider. `git show 7a10175f:evals/check-graders.mjs | sed -n '45,80p'` and `sed -n '145,188p'` show `cloneAt` created `parent` with `mkdtempSync` outside `main()`'s `try ... finally` on the base as well, and `git log --oneline -S'mkdtempSync' 7a10175f..HEAD -- evals/check-graders.mjs` is empty. Switching `--at`'s default from `HEAD` to the older `baseline` commit (`3b0c1979`) makes `pnpm install --frozen-lockfile` inside `cloneAt` install an older lockfile whose packages may not all sit in the local pnpm store, so an offline run or registry failure now hits this path more plausibly.
- **Real-world trigger:** running `pnpm evals:check` offline (or during a registry hiccup) when the baseline commit's `pnpm-lock.yaml` needs a package not cached in the local pnpm store, or running `--at <commit>` against an arm with a broken lockfile. Developer-only eval tooling; leaves one `evals-check-*` folder in `TMPDIR` until the OS clears temporary files. No wrong result is delivered and no user work is affected, so severity is LOW.

**Evidence**

```js
function cloneAt(source, at) {
  const parent = mkdtempSync(join(tmpdir(), 'evals-check-'))
  const clone = join(parent, 'tree')
  // A clone from a local path copies every object, so `at` is there even when no branch holds it.
  git(parent, 'clone', '-q', '--no-checkout', source, clone)
  ...
  if (existsSync(join(clone, 'pnpm-lock.yaml'))) {
    run('pnpm', ['install', '--frozen-lockfile'], clone)
  }
  ...
  return { parent, clone }
}
```

**Failure mode** — `main()` wraps only the post-`cloneAt` loop in `try { ... } finally { rmSync(parent, { recursive: true, force: true }) }` (`evals/check-graders.mjs:158-193`). When `git clone`, `git checkout`, `git commit`, `pnpm install --frozen-lockfile`, or `copyFileSync` throws inside `cloneAt`, `parent` is never removed. Executing `node docs/reviews/stillstats-847/repro/clone-at-cleanup.mjs` fails with `FAIL: cloneAt leaked temp clone(s) on failure: evals-check-jt0QBx` (exit 1).

**Recommended fix**

```diff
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
-  }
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
+    try {
+      rmSync(parent, { recursive: true, force: true })
+    } catch {}
+    throw error
+  }
 }
```

**Remediation brief**

- **Design intent:** `evals/check-graders.mjs` creates a disposable clone under `TMPDIR` for the duration of one check run and guarantees that no `evals-check-*` folder is left behind whether the run passes, fails a grader, or throws an infrastructure error. Wrapping `cloneAt`'s setup steps in `try ... catch` extends that invariant to setup failures as well. Swallowing any secondary error from `rmSync` inside the `catch` ensures the original setup failure (`git` or `pnpm install`) always surfaces rather than being masked by a cleanup error.
- **Full surface:** `evals/check-graders.mjs:53-80` (`cloneAt`), paired with `evals/check-graders.mjs:158-193` (`main()`'s existing `try ... finally` cleanup). Add a unit test beside `evals/check-graders.test.mjs:225-260` reusing `checkLeavingClones` (`evals/check-graders.test.mjs:124-130`). `evals/task.mjs` does not clone repositories and needs no change.
- **Must preserve:** Keep the existing comment on local-path cloning (`evals/check-graders.mjs:56`), the exact `cloneAt` return shape `{ parent, clone }`, the original error and stack trace on failure, and all 10 existing tests in `evals/check-graders.test.mjs` (`pnpm test:evals`).
- **Do not touch:** `evals/check-graders.mjs:146-147` (`rev-parse --verify` runs before `cloneAt` and already leaves zero temp directories; see Dismissed attack 6) and `evals/lib/tasks.mjs:227-243` (`grade()`).
- **Proof:** `node docs/reviews/stillstats-847/repro/clone-at-cleanup.mjs` exits 1 now (`FAIL: cloneAt leaked temp clone(s) on failure: evals-check-...`) and exits 0 after the fix, and `pnpm test:evals` stays green.

## Reviewed and Dismissed

- held: full `pnpm evals:check` with default `--at` (baseline `3b0c1979`) passed all 8 tasks (`ok`, landed passed and start failed) on this worktree even with `main` moved past baseline and a real private-terms list on disk.
- held: `evals/task.mjs grade` with a poisoned `PRIVATE_TERMS_FILE` containing `stillstats` passed both HEAD's and baseline `3b0c1979`'s `scripts/check-private-terms.mjs`, while direct runs failed.
- held: `evals/task.mjs grade` with `PRIVATE_TERMS_FILE` unset and a poisoned `$HOME/.config/stillstats/private-terms.txt` passed both HEAD's and baseline `3b0c1979`'s `scripts/check-private-terms.mjs`, while direct runs failed.
- held: `evals/task.mjs grade` with `PRIVATE_TERMS_FILE: devNull` still failed HEAD's `scripts/check-private-terms.mjs` on a home folder path, a non-documentation IPv4, and a non-example Cloudflare Access domain.
- held: `pnpm evals:check --at HEAD --task probe-fixture-privacy` passed (`ok`, 87s), confirming `--at <commit>` overrides the baseline and `solution.patch` passes against HEAD's `watch.html`.
- held: edge inputs on `--at` (`""`, blob `HEAD:a.txt`, missing SHA, `--at=--help`) failed before cloning with 0 temp clones left; short SHA and subdirectory execution passed.
- held: `replay-220-bundle-budget` without `start.patch` reversed merge `22bf6585` cleanly at `3b0c1979` and raised a clean `TaskError` at `HEAD`.
- held: `probe-fixture-privacy/solution.patch` applied cleanly via `layLanded` on both `3b0c1979` and `HEAD`.
- held: mutation check confirmed `/ ago$/` accepts the date each arm shows while rejecting a view count, `'  '`, and `undefined`, and `evals/task.test.mjs`'s grader check catches unset, `""`, missing, and non-empty `PRIVATE_TERMS_FILE`.
- held: 6 concurrent `evals/task.mjs grade` processes with alternating poisoned `PRIVATE_TERMS_FILE` and `HOME` all exited 0 and read `""` with no cross-talk.
- cleared: `evals/graders/replay.mjs:21-25` and `evals/tasks/replay-220-bundle-budget/grade.mjs:59-62` do not set `PRIVATE_TERMS_FILE` themselves because both `evals/check-graders.mjs` and the runner's CLI `evals/task.mjs` invoke graders through `grade()` in `evals/lib/tasks.mjs:227-243`, the same single boundary that clears `TEST_DATABASE_ADMIN_URL`; `evals/task-graders.test.mjs` stubs `pnpm` and never invokes real `check:private`.
- cleared: `evals/task.mjs:55` keeping `--arm` defaulted to `HEAD` is intentional; the eval runner passes `--arm <commit>` explicitly (or runs on the arm checkout), and stillstats#847 specifies changing the default of `pnpm evals:check` while keeping `evals/task.mjs`'s contract unchanged.
- cleared: `evals/lib/tasks.mjs:44` baseline SHA `3b0c19793d3f413f5263471c6d890cc7555079a3` matches the commit recorded on stillstats#251 (`Merge pull request #359 from nick-vogel/stillstats-261-eval-task-set`) verbatim and resolves as a commit object.
- not run: `pnpm test` (full application test suite); CI already ran green on this branch and no application or package code changed.

## Verdict

One proven break, LOW: `cloneAt` leaking its temporary clone folder when setup fails partway (finding 1, pre-existing, exposed slightly wider by installing the older baseline lockfile). It is a follow-up, not a merge blocker. Zero breaks at MEDIUM or higher were proved, and all acceptance criteria of stillstats#847 held under execution.
