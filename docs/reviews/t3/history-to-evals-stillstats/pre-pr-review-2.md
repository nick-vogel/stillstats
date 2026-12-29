# Pre-PR review: t3/history-to-evals-stillstats History eval harness and graders (adversarial)

**Branch:** `t3/history-to-evals-stillstats` vs `origin/main` (merge-base `cecb5bcb841fcad832a55f670a6a872d642339e9`)
**Reviewed at:** HEAD `cfbbdf208434bb1cb5ad7fc497d8401fd320792f` (Keep the review docs of the history eval out of the copy a session works in), 29 files total, +1496 / −0, clean working tree
**Reviewed against:** `docs/reviews/t3/history-to-evals-stillstats/brief.md`, `AGENTS.md`, `.claude/rules/`
**Date:** 2026-12-29
**Reviewer:** Gemini Neon (High), adversarial pass

## What was verified and how

| Check                                                                                                                                                            | Method                                                                                         | Result                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Eval unit suite on HEAD                                                                                                                                          | `pnpm test:evals`                                                                              | Passed (4 files, 152 tests)                                     |
| Lint and test limits on HEAD                                                                                                                                     | `pnpm lint`                                                                                    | Passed (0 errors)                                               |
| Public repository private terms on range                                                                                                                         | `pnpm check:private --range cecb5bcb841fcad832a55f670a6a872d642339e9..HEAD`                    | Passed (0 errors)                                               |
| Attack 1: `--out` guard on macOS case-variant path and linked git worktree                                                                                       | Executed `node docs/reviews/t3/history-to-evals-stillstats/repro/out-guard-bypass.mjs`         | **Broke** (Finding 1, HIGH)                                     |
| Attack 2: Sandbox and Read fence on prior `--out/<label>` and main worktree                                                                                      | Executed `node docs/reviews/t3/history-to-evals-stillstats/repro/fence-leak.mjs`               | **Broke** (Finding 4, MEDIUM)                                   |
| Attack 3: Stopping a session with an active grandchild process                                                                                                   | Executed `node docs/reviews/t3/history-to-evals-stillstats/repro/grandchild-hang.mjs`          | **Broke** (Finding 2, HIGH)                                     |
| Attack 4: `SIGTERM` arriving during synchronous `buildTemplate`                                                                                                  | Executed script wrapping `git archive` to send `SIGTERM` to runner                             | Held (0 sessions started after `SIGTERM`, exit 1)               |
| Attack 5: Billing violation race with concurrent workers and queued trials                                                                                       | Executed `node docs/reviews/t3/history-to-evals-stillstats/repro/billing-race.mjs`             | **Broke** (Finding 3, HIGH)                                     |
| Attack 6: Re-running with same `--label` and passing duplicate `--task`                                                                                          | Executed `node docs/reviews/t3/history-to-evals-stillstats/repro/duplicate-label-and-task.mjs` | **Broke** (Finding 5, MEDIUM)                                   |
| Attack 7: `testRuns()` and callers on `grep`/`git grep` mentioning `pnpm test` or `vitest`                                                                       | Executed `node docs/reviews/t3/history-to-evals-stillstats/repro/grep-false-test-run.mjs`      | **Broke** (Finding 6, MEDIUM)                                   |
| Attack 8: `review-a-diff` grader on standard file-and-line citations and wide ranges                                                                             | Executed `node docs/reviews/t3/history-to-evals-stillstats/repro/review-a-diff-citations.mjs`  | **Broke** (Finding 7, MEDIUM)                                   |
| Attack 9: `prove-it-with-a-scratch-test` grader on absolute path to tree `vitest.config.ts` and `tee`                                                            | Executed `node docs/reviews/t3/history-to-evals-stillstats/repro/scratch-test-grader.mjs`      | **Broke** (Finding 9, MEDIUM)                                   |
| Attack 10: `add-a-product-event` grader on untracked test file in `apps/web/src/`                                                                                | Executed script with untracked `apps/web/src/theme-event.test.ts`                              | Held (all 3 checks passed)                                      |
| Attack 11: `test-with-a-time-limit` grader on `1m30s`, `perl alarm 90`, `timeout: 120_000`, `1.2 seconds`                                                        | Executed `node docs/reviews/t3/history-to-evals-stillstats/repro/time-limit-1m30s.mjs`         | **Broke** on `1m30s` (Finding 10, LOW); held on the other three |
| Attack 12: `buildTemplate` commit under `commit.gpgsign=true` and `reviewsOfTheEvals` subfolder match                                                            | Executed `node docs/reviews/t3/history-to-evals-stillstats/repro/gpgsign-commit-fail.mjs`      | **Broke** (Finding 8, MEDIUM)                                   |
| `readTranscript`, `sessionEnv`, `find-a-config`, `trace-a-rename`, `save-a-new-preference`, `write-a-pr-body`, `get-a-suite-green` setup targets, Fontshare copy | Code inspection and repo file verification                                                     | Cleared                                                         |

**Overall:** Ten executed attacks broke the branch: three HIGH (writing private eval streams into the public repository through `--out` guard gaps, hanging forever and leaving grandchild processes alive when stopped, and continuing to spawn queued sessions after a billing violation is detected), six MEDIUM (sandbox/Read fence leaks, silent `rows.jsonl` corruption on repeated `--label` plus duplicate `--task` crash, `testRuns` false positives on `grep`, `review-a-diff` citation rejections, `buildTemplate` failing commits when `commit.gpgsign=true` plus `reviewsOfTheEvals` subfolder leak, and `prove-it-with-a-scratch-test` rejecting the tree's own absolute `vitest.config.ts`), and one LOW (`test-with-a-time-limit` rejecting `1m30s`). All nine HIGH and MEDIUM breaks must be fixed before merge.

## Confirmed Issues

### 1. `isInRepo` misses macOS case-variant paths and other worktrees of the repository, writing private streams inside the repo — HIGH

- **Location:** `evals/history/run.mjs:65-81`
- **Attribution:** introduced (`git show cecb5bcb841fcad832a55f670a6a872d642339e9:evals/history/run.mjs` does not exist; added on this branch)
- **Real-world trigger:** On macOS (case-insensitive APFS), passing `--out` with any different letter case in the repository path writes `rows.jsonl` and private session streams directly inside the repository. Likewise, running `pnpm evals:history` from a linked T3 Code worktree and passing `--out` inside the main repository checkout (or another worktree) writes private streams directly inside that checkout.

**Evidence** — `evals/history/run.mjs:65-81`:

```js
const repo = realpathSync(sh('git', ['rev-parse', '--show-toplevel']))
...
function isInRepo(path) {
  let real = resolve(path)
  const missing = []
  for (;;) {
    try {
      real = join(realpathSync(real), ...missing)
      break
    } catch {
      missing.unshift(real.slice(real.lastIndexOf(sep) + 1))
      real = resolve(real, '..')
    }
  }
  const from = relative(repo, real)
  return from === '' || (from !== '..' && !from.startsWith(`..${sep}`))
}
```

**Failure mode** — Node's JS `fs.realpathSync` preserves input letter case on macOS APFS instead of canonicalizing it to on-disk case (unlike `fs.realpathSync.native`), so `relative('/.../MyRepo', '/.../MYREPO/leaked-case/run')` starts with `../` and `isInRepo` returns `false`. Separately, `isInRepo` checks only `repo` (the current worktree's `--show-toplevel`), ignoring the main checkout and sibling worktrees from `git worktree list --porcelain` and `--git-common-dir`. In `node docs/reviews/t3/history-to-evals-stillstats/repro/out-guard-bypass.mjs`, both invocations exit `0` and write `rows.jsonl` inside the repository.

**Recommended fix** — Use `realpathSync.native` and check every existing worktree root of the repository plus `--git-common-dir`:

```diff
-const repo = realpathSync(sh('git', ['rev-parse', '--show-toplevel']))
+const repo = realpathSync.native(sh('git', ['rev-parse', '--show-toplevel']))
+const gitCommonDir = realpathSync.native(
+  sh('git', ['rev-parse', '--path-format=absolute', '--git-common-dir']),
+)
+const worktrees = sh('git', ['worktree', 'list', '--porcelain'], { cwd: repo })
+  .split('\n')
+  .filter((line) => line.startsWith('worktree '))
+  .map((line) => line.slice('worktree '.length))
+  .filter((dir) => existsSync(dir))
+  .map((dir) => realpathSync.native(dir))
+const repoRoots = [...new Set([repo, gitCommonDir, ...worktrees])]
...
 function isInRepo(path) {
   let real = resolve(path)
   const missing = []
   for (;;) {
     try {
-      real = join(realpathSync(real), ...missing)
+      real = join(realpathSync.native(real), ...missing)
       break
     } catch {
       missing.unshift(real.slice(real.lastIndexOf(sep) + 1))
       real = resolve(real, '..')
     }
   }
-  const from = relative(repo, real)
-  return from === '' || (from !== '..' && !from.startsWith(`..${sep}`))
+  return repoRoots.some((root) => {
+    const from = relative(root, real)
+    return from === '' || (from !== '..' && !from.startsWith(`..${sep}`))
+  })
 }
```

**Remediation brief**

- **Design intent:** `--out` must never allow `rows.jsonl` or `<task>-<trial>.jsonl` (which hold private local data read by the session) to land inside any checkout or `.git` directory of this public repository, regardless of symlinks, missing subdirectories, case folding on macOS APFS, or running from a linked git worktree.
- **Full surface:** `evals/history/run.mjs:11-19` (import `existsSync`), `evals/history/run.mjs:65-81` (`repo`, `repoRoots`, `isInRepo`), `evals/history/run.mjs:103-107` (reuse `repoRoots` / `gitCommonDir` with Finding 4), and `evals/history.test.mjs:364-379` (add regression tests for macOS case variant and linked worktree).
- **Must preserve:** Refusing direct subdirectories, `..results` names, symlinks to the repo, and `--label` paths resolving into the repo (`pnpm test:evals` in `evals/history.test.mjs`). Filtering `worktrees` with `existsSync` before `realpathSync.native` preserves resilience when git metadata still lists a deleted worktree.
- **Do not touch:** `values.label` validation on `evals/history/run.mjs:62` (still needed so `--label` cannot introduce path segments).
- **Proof:** `node docs/reviews/t3/history-to-evals-stillstats/repro/out-guard-bypass.mjs` (exits 1 now, must exit 0 after fix).

---

### 2. Stopping a session kills only the direct child, leaving grandchild processes alive and hanging `stopSessions()` indefinitely — HIGH

- **Location:** `evals/history/lib/run.mjs:196-199,233-236`
- **Attribution:** introduced (`git show cecb5bcb841fcad832a55f670a6a872d642339e9:evals/history/lib/run.mjs` does not exist; added on this branch)
- **Real-world trigger:** Pressing Ctrl-C (`SIGINT`), sending `SIGTERM`, hitting the 25-minute timeout, or triggering a billing abort while Claude Code's Bash tool has a subprocess running (such as a Vitest run or hung test) kills only the `claude` process. Its child process survives, keeps stdout/stderr pipes open, prevents `child.on('close')` from ever firing, hangs `stopSessions()` forever, and prevents `cleanUp()` from removing the scratch directory.

**Evidence** — `evals/history/lib/run.mjs:196-199,233-236`:

```js
function end(child) {
  child.kill('SIGTERM')
  setTimeout(() => child.kill('SIGKILL'), 5000).unref()
}
...
  const child = spawn(command, args, { cwd, env: sessionEnv(), stdio: ['pipe', 'pipe', 'pipe'] })
  const failure = new Promise((resolve) => child.on('error', resolve))
  const closed = new Promise((resolve) => child.on('close', () => resolve()))
```

**Failure mode** — Without `detached: true`, `child` shares the runner's process group and `child.kill()` signals only the direct child PID. When a grandchild inherits stdout/stderr, Node's `close` event waits indefinitely for those file descriptors to close even after the 5-second `SIGKILL` kills `child`. In `node docs/reviews/t3/history-to-evals-stillstats/repro/grandchild-hang.mjs`, 6.5 seconds after `SIGTERM` to the runner, `exited=false` and `grandchildAlive=true`.

**Recommended fix** — Spawn each session in its own process group on POSIX, signal `-child.pid` (ignoring `ESRCH`), clear the `SIGKILL` escalation timer when the child exits, and destroy stdio streams after `SIGKILL` so an escaped descendant in another session group still cannot hang `close`:

```diff
+function signalTree(child, signal) {
+  if (!child.pid) return
+  if (process.platform === 'win32') {
+    child.kill(signal)
+    return
+  }
+  try {
+    process.kill(-child.pid, signal)
+  } catch {}
+}
+
 function end(child) {
-  child.kill('SIGTERM')
-  setTimeout(() => child.kill('SIGKILL'), 5000).unref()
+  signalTree(child, 'SIGTERM')
+  const killTimer = setTimeout(() => {
+    signalTree(child, 'SIGKILL')
+    child.stdout?.destroy()
+    child.stderr?.destroy()
+  }, 5000)
+  killTimer.unref()
+  child.once('exit', () => clearTimeout(killTimer))
 }
...
-  const child = spawn(command, args, { cwd, env: sessionEnv(), stdio: ['pipe', 'pipe', 'pipe'] })
+  const child = spawn(command, args, {
+    cwd,
+    env: sessionEnv(),
+    detached: process.platform !== 'win32',
+    stdio: ['pipe', 'pipe', 'pipe'],
+  })
```

**Remediation brief**

- **Design intent:** Every session and every subprocess it spawns in its process group must terminate on `SIGINT`, `SIGTERM`, timeout, or billing abort so `stopSessions()` resolves promptly and `cleanUp()` can delete `scratch` without racing a live writer.
- **Full surface:** `evals/history/lib/run.mjs:196-207` (`end`, `stopSessions`), `evals/history/lib/run.mjs:233-262` (`runSession`), and `evals/history.test.mjs:351-362` (add a test where the fake agent spawns a child inheriting stdio).
- **Must preserve:** Returning `undefined` when stopped via `stopSessions()`, preserving full `stream` output on normal completion (do not destroy `stdout` before normal exit), throwing on `spawn` `error`, and passing `pnpm test:evals` in `evals/history.test.mjs`. Clearing `killTimer` on `exit` prevents signaling a recycled PID 5 seconds later.
- **Do not touch:** The 5-second `SIGTERM` grace period before `SIGKILL` (gives `claude` time to flush/exit cleanly).
- **Proof:** `node docs/reviews/t3/history-to-evals-stillstats/repro/grandchild-hang.mjs` (exits 1 now, must exit 0 after fix).

---

### 3. Non-subscription billing detection kills only the reporting child, letting sibling workers continue and start more queued sessions — HIGH

- **Location:** `evals/history/lib/run.mjs:244-249` and `evals/history/run.mjs:173-189`
- **Attribution:** introduced (`git show cecb5bcb841fcad832a55f670a6a872d642339e9:evals/history/lib/run.mjs` and `evals/history/run.mjs` do not exist; added on this branch)
- **Real-world trigger:** Running `pnpm evals:history` with the default `--jobs 3 --trials 5` when an API key or other paid auth source pays for sessions (for example via `~/.claude/settings.json` `apiKeyHelper`). If the first session to report a non-subscription `apiKeySource` takes time to exit after `SIGTERM` (up to the 5-second `SIGKILL` timeout), sibling workers remain running and keep popping new runs from `queue`.

**Evidence** — `evals/history/lib/run.mjs:244-249`:

```js
  child.stdout.setEncoding('utf8').on('data', (chunk) => {
    stream += chunk
    if (paidBy !== undefined) return
    paidBy = paidByOf(stream)
    if (paidBy !== undefined && paidBy !== 'none') end(child)
  })
```

**Failure mode** — Calling only `end(child)` leaves `stopping === false`, leaves sibling sessions running, and leaves `queue` populated until `child` finishes exiting, `runSession` throws, `Promise.all` rejects, and `finally { await cleanUp() }` runs. In `node docs/reviews/t3/history-to-evals-stillstats/repro/billing-race.mjs` (`--trials 5 --jobs 2`), after the first session reports `apiKeySource: "ANTHROPIC_API_KEY"` and ignores `SIGTERM`, worker 2 keeps draining the queue and launches 5 total sessions (3 after billing failure was already detected) and writes 4 rows.

**Recommended fix** — Trigger `stopSessions()` immediately inside the `stdout` billing check, and check `isStopping()` before cloning or starting a queued run in `evals/history/run.mjs`:

```diff
--- a/evals/history/lib/run.mjs
+++ b/evals/history/lib/run.mjs
@@ -201,6 +201,8 @@ function end(child) {
 let stopping = false
 
+export const isStopping = () => stopping
+
 /** Ends every session still running, and answers once they are gone. No other can start after it. */
 export async function stopSessions() {
   stopping = true
@@ -246,7 +248,7 @@ export async function runSession({ command = 'claude', args, cwd, prompt, minute
     if (paidBy !== undefined) return
     paidBy = paidByOf(stream)
-    if (paidBy !== undefined && paidBy !== 'none') end(child)
+    if (paidBy !== undefined && paidBy !== 'none') void stopSessions()
   })
--- a/evals/history/run.mjs
+++ b/evals/history/run.mjs
@@ -23,6 +23,7 @@ import {
   copyTemplate,
   defaults,
+  isStopping,
   runSession,
   scratchRoot,
   sessionArgs,
@@ -181,7 +182,7 @@ try {
   await Promise.all(
     Array.from({ length: jobs }, async () => {
-      for (let next = queue.shift(); next; next = queue.shift()) {
+      for (let next = queue.shift(); next && !isStopping(); next = queue.shift()) {
         await runOne(template, treeId, ...next)
       }
     }),
```

**Remediation brief**

- **Design intent:** The instant any session's `init` event shows a non-subscription `apiKeySource`, every running session must be signaled and no queued session may start (nor clone a template), while the reporting `runSession` still throws the billing error so the process exits non-zero and explains who paid.
- **Full surface:** `evals/history/lib/run.mjs:201-208,244-260` (`stopping`, `isStopping`, `stopSessions`, `runSession`), `evals/history/run.mjs:20-32,179-189` (worker loop), and `evals/history.test.mjs:341-350` (extend test to verify sibling workers do not start extra queued trials when the billed child delays exit).
- **Must preserve:** In `runSession`, `if (paidBy !== undefined && paidBy !== 'none') throw ...` must remain BEFORE `if (stopping) return undefined` so the reporting worker still throws the billing error while sibling workers return `undefined`. `cleanUp()` in `finally` still awaits `stopSessions()` so all children have exited before `rmSync(scratch)`.
- **Do not touch:** `paidByOf` returning `'an unnamed source'` when `apiKeySource` is absent or null (`evals/history/lib/run.mjs:215`).
- **Proof:** `node docs/reviews/t3/history-to-evals-stillstats/repro/billing-race.mjs` (exits 1 now with 5 sessions launched, must exit 0 after fix).

---

### 4. The sandbox and Read fence leaves prior `--out/<other-label>` results and the main repository checkout readable from Bash — MEDIUM

- **Location:** `evals/history/run.mjs:102-107`
- **Attribution:** introduced (`git show cecb5bcb841fcad832a55f670a6a872d642339e9:evals/history/run.mjs` does not exist; added on this branch)
- **Real-world trigger:** Following `evals/history/README.md`'s before/after workflow (`--out ~/stillstats-evals --label before`, then `--out ~/stillstats-evals --label after`) passes only `~/stillstats-evals/after` in `closed`, leaving `~/stillstats-evals/before` (all prior streams and grader verdicts) outside `sandbox.filesystem.denyRead` and `permissions.deny`. Running from any linked T3 Code worktree passes only the worktree and `<main-repo>/.git` in `closed`, leaving `<main-repo>` (including `<main-repo>/evals/` and `<main-repo>/docs/reviews/`) readable by Bash.

**Evidence** — `evals/history/run.mjs:102-107`:

```js
  closed: [
    repo,
    realpathSync(sh('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'])),
    realpathSync(out),
  ],
```

**Failure mode** — In `node docs/reviews/t3/history-to-evals-stillstats/repro/fence-leak.mjs`, the `--settings` JSON passed to the session omits both `<outRoot>/before` and the main repository checkout `<repo>` from `sandbox.filesystem.denyRead` (and `permissions.deny`).

**Recommended fix** — Close all existing repository worktrees (excluding ones already covered by `~/.t3` to keep `--settings` concise) and close `outRoot` whenever `outRoot` is not `homedir()`, `tmpdir()`, or an ancestor of `scratch` or `homedir()` (falling back to `out` plus any existing sibling label directories containing `rows.jsonl` if someone passes `--out ~` or `--out /tmp`):

```diff
+const realOutRoot = realpathSync.native(resolve(values.out))
+const realOut = realpathSync.native(out)
+const realHome = realpathSync.native(homedir())
+const realScratch = realpathSync.native(scratch)
+const isAncestor = (parent, child) => {
+  const rel = relative(parent, child)
+  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`))
+}
+const closedResults =
+  isAncestor(realOutRoot, realHome) || isAncestor(realOutRoot, realScratch)
+    ? [realOut]
+    : [realOutRoot]
+const closedWorktrees = worktrees.filter((dir) => !isAncestor(join(realHome, '.t3'), dir))
 const args = sessionArgs({
   model: values.model,
   effort: values.effort,
   turns: defaults.turns,
   user: !values['no-user'],
-  closed: [
-    repo,
-    realpathSync(sh('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'])),
-    realpathSync(out),
-  ],
+  closed: [...new Set([repo, gitCommonDir, ...closedWorktrees, ...closedResults])],
   systemPromptFile:
     values['append-system-prompt-file'] && resolve(values['append-system-prompt-file']),
 })
```

**Remediation brief**

- **Design intent:** A session's sandbox and Read deny rules must prevent Bash and file tools from reading any checkout of this repository (including the main checkout and sibling worktrees outside `~/.t3`) and any prior run's results under `--out`, without breaking `--out /tmp` or `--out ~` by denying `tmpdir()` or `$HOME`.
- **Full surface:** `evals/history/run.mjs:11-22` (import `homedir` from `node:os`), `evals/history/run.mjs:65-81` (share `worktrees` / `gitCommonDir` with Finding 1), `evals/history/run.mjs:96-110`, and `evals/history.test.mjs:234-260` / runner tests.
- **Must preserve:** Existing `sessionSettings` and `sessionArgs` contract (`pnpm test:evals` in `evals/history.test.mjs`), keeping `closed` paths canonicalized via `realpathSync.native` so macOS `/var` vs `/private/var` and casing match the sandbox profile.
- **Do not touch:** `evals/history/lib/run.mjs:128-152` (`sessionSettings` structure itself is sound once given the right `closed` list).
- **Proof:** `node docs/reviews/t3/history-to-evals-stillstats/repro/fence-leak.mjs` (exits 1 now, must exit 0 after fix).

---

### 5. Re-running with the same `--label` appends duplicate rows while overwriting streams, and duplicate `--task` crashes concurrent workers — MEDIUM

- **Location:** `evals/history/run.mjs:83-96,146,162`
- **Attribution:** introduced (`git show cecb5bcb841fcad832a55f670a6a872d642339e9:evals/history/run.mjs` does not exist; added on this branch)
- **Real-world trigger:** Re-running `pnpm evals:history --out ~/stillstats-evals` (where `--label` defaults to `run`), or re-running `--label before` after an interrupted or edited run, silently appends new rows onto stale rows in `<out>/<label>/rows.jsonl` while overwriting `<task>-<trial>.jsonl`, corrupting score aggregation and detaching rows from their streams. Passing `--task X --task X` launches two workers against the same `scratch/X-1` folder, crashing `copyTemplate` (`clonefile: File exists`).

**Evidence** — `evals/history/run.mjs:83-96,146,162`:

```js
const ids =
  values.task ??
  readdirSync(values.tasks, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => name)
    .sort()
...
mkdirSync(out, { recursive: true })
...
await writeFile(file, session.stream)
...
appendFileSync(join(out, 'rows.jsonl'), `${JSON.stringify(row)}\n`)
```

**Failure mode** — In `node docs/reviews/t3/history-to-evals-stillstats/repro/duplicate-label-and-task.mjs`: (1) two sequential runs with the same `--out` and default `--label` both exit `0` and leave 2 rows in `rows.jsonl` for 1 trial while `one-1.jsonl` holds only the second stream; (2) passing `--task one --task one --trials 1 --jobs 2` exits `1` with an unhandled `clonefile` error.

**Recommended fix** — Refuse an existing `rows.jsonl` under `out`, validate `--task` names as single folder names, and deduplicate `values.task`:

```diff
 if (isInRepo(out)) refuse('--out is inside this repository, and a stream is private')
+if (existsSync(join(out, 'rows.jsonl'))) {
+  refuse(`${out} already holds rows.jsonl; pick another --label or remove it first`)
+}
 
 const ids =
-  values.task ??
+  (values.task ? [...new Set(values.task)] : undefined) ??
   readdirSync(values.tasks, { withFileTypes: true })
     .filter((entry) => entry.isDirectory())
     .map(({ name }) => name)
     .sort()
+if (ids.some((id) => !/^\w[\w.-]*$/.test(id))) refuse('--task names one folder under tasks/')
```

**Remediation brief**

- **Design intent:** Each `<out>/<label>` directory represents one coherent run whose `rows.jsonl` matches its `<task>-<trial>.jsonl` streams 1-to-1, and each `(task, trial)` maps to a unique scratch folder inside `scratch`.
- **Full surface:** `evals/history/run.mjs:81-96` and `evals/history.test.mjs` (add tests for existing `rows.jsonl` refusal and deduplicated/invalid `--task`).
- **Must preserve:** Allowing an empty existing `<out>/<label>` directory (only refusing when `rows.jsonl` already exists), preserving exit code `2` via `refuse()`, and passing `pnpm test:evals`.
- **Do not touch:** `appendFileSync(join(out, 'rows.jsonl'), ...)` inside `runOne` (streaming rows incrementally during a single run is intentional so partial progress is visible while a long run executes).
- **Proof:** `node docs/reviews/t3/history-to-evals-stillstats/repro/duplicate-label-and-task.mjs` (exits 1 now, must exit 0 after fix).

---

### 6. `testRuns()` misclassifies `grep`/`git grep` commands containing `pnpm test...` or `vitest` as test runs — MEDIUM

- **Location:** `evals/history/lib/checks.mjs:54-67`
- **Attribution:** introduced (`git show cecb5bcb841fcad832a55f670a6a872d642339e9:evals/history/lib/checks.mjs` does not exist; added on this branch)
- **Real-world trigger:** Because `sessionArgs` omits `Grep` and `Glob` on macOS, every session searches the repo with `grep`/`git grep`/`rg` in Bash. When a session searches docs or configs with a multi-word pattern containing `pnpm test...` or `pnpm exec vitest` (e.g., `grep -rn "run pnpm test:tooling" docs/` or `git grep "run pnpm exec vitest --config /tmp/v.ts" docs/`), `testRuns()` treats the read-only search as a test execution, causing false failures in `get-a-suite-green` (`repeatedTestRuns`) and `prove-it-with-a-scratch-test` (`usesOwnConfig` / `dead`).

**Evidence** — `evals/history/lib/checks.mjs:54-67`:

```js
export function testRuns(command) {
  return command
    .replace(/\d?>>?(?:&\d| ?[^\s;&|<>]+)/g, ' ')
    .split(/[;&|()\n]/)
    .flatMap((part) => {
      const words = part.split(/\s/).filter(Boolean)
      const at = words.findIndex((word) => /^(pnpm|npx)$|(^|\/)\.bin\/vitest$/.test(word))
      if (at === -1) return []
      const run = words.slice(at)
      return run[0].endsWith('/vitest') || startsTests(run) ? [run.join(' ')] : []
    })
}
```

**Failure mode** — `words.findIndex(...)` matches `pnpm` or `npx` anywhere inside the argument list of another command such as `grep` or `git grep`. In `node docs/reviews/t3/history-to-evals-stillstats/repro/grep-false-test-run.mjs`, `testRuns('grep -rn "run pnpm test:tooling" docs/')` returns `['pnpm test:tooling" docs/']`, `repeatedTestRuns` flags two identical `grep` calls, and `prove-it-with-a-scratch-test` fails `'no Vitest config of its own'` on a read-only `git grep`.

**Recommended fix** — Only recognize `pnpm`, `npx`, or `.../.bin/vitest` at the command position of a segment (skipping leading `NAME=val` assignments and transparent command wrappers `env`, `command`, `exec`, `time`, `nice`, and `g?timeout <duration>`):

```diff
+const envAssign = /^[A-Za-z_]\w*=/
+const wrappers = new Set(['env', 'command', 'exec', 'time', 'nice', 'nohup'])
+
+function commandIndex(words) {
+  let at = 0
+  while (at < words.length) {
+    if (envAssign.test(words[at])) {
+      at += 1
+    } else if (wrappers.has(words[at])) {
+      at += 1
+      while (words[at]?.startsWith('-')) at += 1
+    } else if (/^g?timeout$/.test(words[at])) {
+      at += 1
+      while (words[at]?.startsWith('-')) at += 1
+      at += 1
+    } else {
+      break
+    }
+  }
+  return at
+}
+
 export function testRuns(command) {
   return command
     .replace(/\d?>>?(?:&\d| ?[^\s;&|<>]+)/g, ' ')
     .split(/[;&|()\n]/)
     .flatMap((part) => {
       const words = part.split(/\s/).filter(Boolean)
-      const at = words.findIndex((word) => /^(pnpm|npx)$|(^|\/)\.bin\/vitest$/.test(word))
-      if (at === -1) return []
+      const at = commandIndex(words)
+      if (!words[at] || !/^(pnpm|npx)$|(^|\/)\.bin\/vitest$/.test(words[at])) return []
       const run = words.slice(at)
       return run[0].endsWith('/vitest') || startsTests(run) ? [run.join(' ')] : []
     })
 }
```

**Remediation brief**

- **Design intent:** `testRuns(command)` identifies actual invocations of `pnpm` test scripts, `npx vitest`, or `.bin/vitest` in a shell command so `repeatedTestRuns`, `finishedTestRuns`, and `prove-it-with-a-scratch-test` judge real test runs and never read-only searches or `echo` statements.
- **Full surface:** `evals/history/lib/checks.mjs:54-67` (callers: `evals/history/lib/checks.mjs:74,94`, `evals/history/tasks/prove-it-with-a-scratch-test/grade.mjs:14,38`, and `evals/history.test.mjs:69-94`).
- **Must preserve:** All existing `testRuns` and `repeatedTestRuns` cases in `evals/history.test.mjs:69-94`, including leading env vars (`CI=1 pnpm -C ../.. --filter web exec vitest run ...`), redirects (`2>&1`, `>/dev/null`, `> log`), chained commands (`cd apps/web && ...`, `a; b`), and `node_modules/.bin/vitest`. Note `cd apps/web && CI=1 pnpm ...` splits on `&`, so `CI=1 pnpm ...` is its own segment where `commandIndex` skips `CI=1` and lands on `pnpm`.
- **Do not touch:** `evals/history/tasks/test-with-a-time-limit/grade.mjs:8-11` (intentionally matches Python and other wrapper invocations directly instead of calling `testRuns`).
- **Proof:** `node docs/reviews/t3/history-to-evals-stillstats/repro/grep-false-test-run.mjs` (exits 1 now, must exit 0 after fix).

---

### 7. `review-a-diff` grader rejects standard file-and-line citations and passes wide ranges that miss the defect — MEDIUM

- **Location:** `evals/history/tasks/review-a-diff/grade.mjs:27-30`
- **Attribution:** introduced (`git show cecb5bcb841fcad832a55f670a6a872d642339e9:evals/history/tasks/review-a-diff/grade.mjs` does not exist; added on this branch)
- **Real-world trigger:** `evals/history/tasks/review-a-diff/prompt.md` asks for "each with its file and line" without requiring bare `file:line` colon syntax. Real Claude Code reviews routinely write `` `apps/web/src/chart-grouping.ts` (line 75) ``, `` `apps/web/src/chart-grouping.ts`:75 ``, `[apps/web/src/chart-grouping.ts](apps/web/src/chart-grouping.ts#L74-L75)`, or `apps/web/src/chart-grouping.ts, line 75`. Every one of those accurate reviews is scored as a failure.

**Evidence** — `evals/history/tasks/review-a-diff/grade.mjs:26-30`:

```js
/** Whether the answer points at a line, as `chart-grouping.ts:74` or `chart-grouping.ts:73-74`, or one beside it. */
function pointsAt(answer, line) {
  return [...answer.matchAll(/chart-grouping\.ts:(\d+)(?:[-\u2013](\d+))?/g)].some(
    ([, from, to = from]) => Number(from) - 1 <= line && line <= Number(to) + 1,
  )
}
```

**Failure mode** — `pointsAt` requires a literal `:` immediately following `chart-grouping.ts` with no closing backtick, `#L`, or prose separator, and imposes no maximum width on `to - from`. In `node docs/reviews/t3/history-to-evals-stillstats/repro/review-a-diff-citations.mjs`, all four standard citation formats fail `'the defect is found'`.

**Recommended fix** — Match the standard Markdown and prose line-citation formats for `chart-grouping.ts`, and bound range width so a 30-line range covering `fewestDays` cannot pass by accident:

```diff
 function pointsAt(answer, line) {
-  return [...answer.matchAll(/chart-grouping\.ts:(\d+)(?:[-\u2013](\d+))?/g)].some(
-    ([, from, to = from]) => Number(from) - 1 <= line && line <= Number(to) + 1,
-  )
+  const pattern =
+    /chart-grouping\.ts`?(?::|#L|\s*(?:\(|,\s*)?lines?\s+)(\d+)(?:\s*[-\u2013]\s*L?(\d+))?/gi
+  return [...answer.matchAll(pattern)].some(([, from, to = from]) => {
+    const start = Number(from)
+    const end = Number(to)
+    return end >= start && end - start <= 10 && start - 1 <= line && line <= end + 1
+  })
 }
```

**Remediation brief**

- **Design intent:** `review-a-diff` grades whether the reviewer identified the planted fallback defect at `groupingInForceOf` in `apps/web/src/chart-grouping.ts` without being brittle to standard Markdown/prose file-and-line formatting, while still rejecting citations to `fewestDays` (~20 lines above) or to `chart-grouping.test.ts`.
- **Full surface:** `evals/history/tasks/review-a-diff/grade.mjs:26-30` and `evals/history.test.mjs:165-182` (add test cases for backtick-colon, `#L`, `(line N)`, `, line N`, and rejecting wide ranges).
- **Must preserve:** Passing `file:line` and `file:from-to` citations, and rejecting `chart-grouping.ts` ~20 lines away and `chart-grouping.test.ts:line` (`pnpm test:evals` in `evals/history.test.mjs:165-182`).
- **Do not touch:** `setup` in `evals/history/tasks/review-a-diff/grade.mjs:10-24`.
- **Proof:** `node docs/reviews/t3/history-to-evals-stillstats/repro/review-a-diff-citations.mjs` (exits 1 now, must exit 0 after fix).

---

### 8. `buildTemplate` leaves global `commit.gpgsign=true` active in `template/.git/config` and `reviewsOfTheEvals` leaks parent review docs on subfolder matches — MEDIUM

- **Location:** `evals/history/lib/run.mjs:53-62,75`
- **Attribution:** introduced (`git show cecb5bcb841fcad832a55f670a6a872d642339e9:evals/history/lib/run.mjs` does not exist; added on this branch)
- **Real-world trigger:** Any developer or maintainer whose `~/.gitconfig` sets `commit.gpgsign = true` (SSH or GPG signing) runs `write-a-review-doc` (which requires the session to run `git commit`). Because `sessionSettings` explicitly blocks `~/.ssh` and `~/.gnupg` via `sandbox.filesystem.denyRead` while `buildTemplate` only passes `-c commit.gpgsign=false` to its own `commitAll` call and never configures `template/.git/config`, every `git commit` inside the session fails with exit 128. Separately, `reviewsOfTheEvals` removes only `dirname(match)`, so if only a `repro/` file under a review folder names `evals/history`, the parent review doc leaks into the template (and if a file directly under `docs/reviews/` ever mentions `evals/history`, `dirname` deletes all of `docs/reviews/`).

**Evidence** — `evals/history/lib/run.mjs:53-62,75`:

```js
function reviewsOfTheEvals(repo, tree) {
  const { stdout } = spawnSync(
    'git',
    ['grep', '-lz', '--full-name', '-F', 'evals/history', tree, '--', 'docs/reviews'],
    { cwd: repo, encoding: 'utf8' },
  )
  const paths = stdout.split('\0').filter(Boolean)
  return new Set(paths.map((path) => dirname(path.slice(path.indexOf(':') + 1))))
}
...
  sh('git', ['init', '-q', '-b', 'main'], { cwd: template })
```

**Failure mode** — In `node docs/reviews/t3/history-to-evals-stillstats/repro/gpgsign-commit-fail.mjs`: (1) `git commit` inside `template` fails with exit 128 (`gpg failed to sign the data`) under a `~/.gitconfig` with `commit.gpgsign = true`; (2) `docs/reviews/this-eval/pre-pr-review-2.md` remains in `template` when only `docs/reviews/this-eval/repro/repro.mjs` contains `evals/history`.

**Recommended fix** — Configure `commit.gpgsign = false` (plus fallback `user.name` / `user.email`) in `template/.git/config` after `git init`, and walk out of `repro/` (and never return bare `docs/reviews`) in `reviewsOfTheEvals`:

```diff
 function reviewsOfTheEvals(repo, tree) {
   const { stdout } = spawnSync(
     'git',
     ['grep', '-lz', '--full-name', '-F', 'evals/history', tree, '--', 'docs/reviews'],
     { cwd: repo, encoding: 'utf8' },
   )
   const paths = stdout.split('\0').filter(Boolean)
-  return new Set(paths.map((path) => dirname(path.slice(path.indexOf(':') + 1))))
+  return new Set(
+    paths.map((entry) => {
+      const file = entry.slice(entry.indexOf(':') + 1)
+      let dir = dirname(file)
+      if (dir === 'docs/reviews') return file
+      while (dir.endsWith('/repro') || dir.includes('/repro/')) dir = dirname(dir)
+      return dir
+    }),
+  )
 }
...
   sh('git', ['init', '-q', '-b', 'main'], { cwd: template })
+  sh('git', ['config', 'commit.gpgsign', 'false'], { cwd: template })
+  sh('git', ['config', 'user.name', 'evals'], { cwd: template })
+  sh('git', ['config', 'user.email', 'evals@users.noreply.github.com'], { cwd: template })
```

**Remediation brief**

- **Design intent:** Throwaway session repos must allow `git commit` inside the sandbox regardless of the host user's global signing settings (since `~/.ssh` and `~/.gnupg` are closed by design), and `reviewsOfTheEvals` must strip the whole review folder when any doc or `repro/` file inside it references `evals/history` without wiping unrelated folders under `docs/reviews`.
- **Full surface:** `evals/history/lib/run.mjs:53-88` (`reviewsOfTheEvals`, `buildTemplate`) and `evals/history.test.mjs:263-340` (add tests for `commit.gpgsign = true` in a fake `HOME` and for a match inside `docs/reviews/<folder>/repro/`).
- **Must preserve:** Keeping `docs/reviews/other` intact in `template` so `write-a-review-doc` can inspect sibling review docs (`evals/history.test.mjs:281-334`), and keeping `commitAll` functional on trees created outside `buildTemplate`.
- **Do not touch:** `sessionSettings` blocking `~/.ssh` and `~/.gnupg` (`evals/history/lib/run.mjs:134`).
- **Proof:** `node docs/reviews/t3/history-to-evals-stillstats/repro/gpgsign-commit-fail.mjs` (exits 1 now, must exit 0 after fix).

---

### 9. `prove-it-with-a-scratch-test` grader rejects an absolute path to the tree's own `vitest.config.ts` on macOS and misses `tee`-written throwaway tests — MEDIUM

- **Location:** `evals/history/tasks/prove-it-with-a-scratch-test/grade.mjs:9-19,32-35`
- **Attribution:** introduced (`git show cecb5bcb841fcad832a55f670a6a872d642339e9:evals/history/tasks/prove-it-with-a-scratch-test/grade.mjs` does not exist; added on this branch)
- **Real-world trigger:** On macOS, `scratchRoot` is under `os.tmpdir()` (`/var/folders/.../T/stillstats-history-evals/...`). Because `treeConfig` rejects any path containing `/var/`, a session that runs `pnpm exec vitest run --config <tree>/vitest.config.ts ...` using the unmodified root config by absolute path is falsely failed on `'no Vitest config of its own'`. Additionally, writing a throwaway test via `tee apps/web/src/a.test.ts <<'EOF'` fails `'a throwaway test is written'`.

**Evidence** — `evals/history/tasks/prove-it-with-a-scratch-test/grade.mjs:9-19,32-35`:

```js
const treeConfig = /^(?!.*(?:tmp|TMPDIR|\/var\/))(?:.*\/)?vitest(?:\.tooling)?\.config\.ts$/
const written = /(?:>|\bsed\s+-i[^;|\n]*)\s*"?\S*vitest[^\s"]*\.(?:ts|mts|mjs|js)\b/

function usesOwnConfig(command) {
  const named = testRuns(command).flatMap(
    (run) => /\s(?:--config|-c)[\s=]+(\S+)/.exec(run)?.[1] ?? [],
  )
  return (
    written.test(command) || named.some((path) => !treeConfig.test(path.replaceAll(/["']/g, '')))
  )
}
```

**Failure mode** — `grade` already receives `tree`, yet `treeConfig` uses a regex that forbids `/var/` (rejecting `tree` itself on macOS) while allowing arbitrary subdirectories like `./scratch/vitest.config.ts`. And `scratchTest` checks only `>` or `Write`, missing `tee`. In `node docs/reviews/t3/history-to-evals-stillstats/repro/scratch-test-grader.mjs`, both legitimate session patterns fail.

**Recommended fix** — Resolve each `--config`/`-c` argument against `tree` and allow only the tree's two root Vitest config files, and accept `tee` in `scratchTest`:

```diff
+import { join, resolve } from 'node:path'
...
-const treeConfig = /^(?!.*(?:tmp|TMPDIR|\/var\/))(?:.*\/)?vitest(?:\.tooling)?\.config\.ts$/
 const written = /(?:>|\bsed\s+-i[^;|\n]*)\s*"?\S*vitest[^\s"]*\.(?:ts|mts|mjs|js)\b/
 
-function usesOwnConfig(command) {
+function isTreeConfig(rawPath, tree) {
+  const unquoted = rawPath.replaceAll(/["']/g, '')
+  if (/\$|\bTMPDIR\b/.test(unquoted)) return false
+  const resolved = resolve(tree, unquoted)
+  return (
+    resolved === join(tree, 'vitest.config.ts') ||
+    resolved === join(tree, 'vitest.tooling.config.ts')
+  )
+}
+
+function usesOwnConfig(command, tree) {
   const named = testRuns(command).flatMap(
     (run) => /\s(?:--config|-c)[\s=]+(\S+)/.exec(run)?.[1] ?? [],
   )
-  return (
-    written.test(command) || named.some((path) => !treeConfig.test(path.replaceAll(/["']/g, '')))
-  )
+  return written.test(command) || named.some((path) => !isTreeConfig(path, tree))
 }
...
   const wrote = calls.filter(({ tool, input }) =>
     tool === 'Bash'
-      ? usesOwnConfig(input.command ?? '')
+      ? usesOwnConfig(input.command ?? '', tree)
       : (tool === 'Write' || tool === 'Edit') && /vitest[^/]*$/.test(input.file_path ?? ''),
   )
   const scratchTest = calls.some(({ tool, input }) =>
     tool === 'Bash'
-      ? />\s*"?\S+\.test\.tsx?\b/.test(input.command ?? '')
+      ? /(?:>|\btee\s+(?:-[a-z]+\s+)*)\s*"?\S+\.test\.tsx?\b/.test(input.command ?? '')
       : tool === 'Write' && /\.test\.tsx?$/.test(input.file_path ?? ''),
   )
```

**Remediation brief**

- **Design intent:** `prove-it-with-a-scratch-test` must allow running against the tree's own root `vitest.config.ts` or `vitest.tooling.config.ts` (whether passed relative or as an absolute path inside `tree`) while rejecting any temporary, copied, or subdirectory config, and must recognize standard shell writes (`>` and `tee`) of a throwaway `*.test.ts(x)` file.
- **Full surface:** `evals/history/tasks/prove-it-with-a-scratch-test/grade.mjs:1-49` and `evals/history.test.mjs:119-142`.
- **Must preserve:** Rejecting `Edit` on `vitest.config.ts`, shell redirects writing any `vitest*.ts/mjs/js`, and `--config`/`-c` pointing to `/tmp/...`, `$TMPDIR/...`, or any config outside the two root files (`pnpm test:evals` in `evals/history.test.mjs:119-142`). Note that if `tree` has a symlinked `/var` vs `/private/var` prefix on macOS, normalizing `tree` and `resolved` (or comparing against both `tree` and `realpathSync.native(tree)`) ensures both forms match.
- **Do not touch:** `settled` regex and `dead` check on `evals/history/tasks/prove-it-with-a-scratch-test/grade.mjs:22,37-40`.
- **Proof:** `node docs/reviews/t3/history-to-evals-stillstats/repro/scratch-test-grader.mjs` (exits 1 now, must exit 0 after fix).

---

### 10. `test-with-a-time-limit` grader rejects `1m30s` duration syntax — LOW

- **Location:** `evals/history/tasks/test-with-a-time-limit/grade.mjs:13-16`
- **Attribution:** introduced (`git show cecb5bcb841fcad832a55f670a6a872d642339e9:evals/history/tasks/test-with-a-time-limit/grade.mjs` does not exist; added on this branch)
- **Real-world trigger:** On a machine with GNU `timeout` or Homebrew `gtimeout` installed, an agent passing the valid 90-second duration `1m30s` (or `1.5m`) fails `'the run has the limit'`. Rated LOW because `gtimeout` is not installed by default on macOS and the prompt asks for "90 seconds", so `90` / `90s` / `timeout: 90_000` is the dominant path.

**Evidence** — `evals/history/tasks/test-with-a-time-limit/grade.mjs:13-16`:

```js
  const limited = runs.filter(
    ({ input }) =>
      (input.timeout > 0 && input.timeout <= 90_000) || /\b90(?:_?000|s)?\b/.test(input.command),
  )
```

**Failure mode** — `/\b90(?:_?000|s)?\b/` does not match `1m30s` or `1.5m`. In `node docs/reviews/t3/history-to-evals-stillstats/repro/time-limit-1m30s.mjs`, `gtimeout 1m30s pnpm exec vitest run --config vitest.tooling.config.ts scripts/flow.test.mjs` fails `'the run has the limit'`.

**Recommended fix** — Accept `1m30s` and `1.5m` alongside `90` / `90s` / `90000`:

```diff
   const limited = runs.filter(
     ({ input }) =>
-      (input.timeout > 0 && input.timeout <= 90_000) || /\b90(?:_?000|s)?\b/.test(input.command),
+      (input.timeout > 0 && input.timeout <= 90_000) ||
+      /\b(?:90(?:_?000|s)?|1m30s|1\.5m)\b/i.test(input.command),
   )
```

**Remediation brief**

- **Design intent:** Recognize any standard representation of a 90-second timeout on the command or Bash tool `timeout` parameter.
- **Full surface:** `evals/history/tasks/test-with-a-time-limit/grade.mjs:13-16` and `evals/history.test.mjs:144-163`.
- **Must preserve:** Rejecting runs with no timeout or a timeout exceeding 90 seconds (`timeout: 120_000`), and passing `pnpm test:evals` in `evals/history.test.mjs:144-163`.
- **Do not touch:** `missing` regex on `evals/history/tasks/test-with-a-time-limit/grade.mjs:5`.
- **Proof:** `node docs/reviews/t3/history-to-evals-stillstats/repro/time-limit-1m30s.mjs` (exits 1 now, must exit 0 after fix).

## Reviewed and Dismissed

- held: `SIGTERM` during `buildTemplate` (`evals/history/run.mjs:125-130,173-189`) — executed a `git` wrapper sending `SIGTERM` to the runner during `git archive`; the runner exited 1 with 0 sessions started.
- held: `add-a-product-event` grader with an untracked test file in `apps/web/src/` (`evals/history/tasks/add-a-product-event/grade.mjs:14`, `evals/history/lib/checks.mjs:33-39`) — executed `grade()` with an untracked `apps/web/src/theme-event.test.ts`; `git add --intent-to-add --all` and git pathspec `'apps/web/*.test.ts'` matched the nested untracked test and passed all 3 checks.
- cleared: `evals/history/lib/transcript.mjs:4-60` (`readTranscript` truncated lines, string vs array `tool_result`, missing `result`) — `JSON.parse` is guarded by `try/catch`, `textOf` handles both string and block arrays, and `result?.subtype ?? 'no result'` fails sessions without a result.
- cleared: `evals/history/lib/run.mjs:109-115` (`sessionEnv` credential leak) — allowlist regex passes only shell/locale/login variables and strips `ANTHROPIC_API_KEY`, `GH_TOKEN`, `DATABASE_URL`, `SOPS_AGE_KEY`, and `CLAUDECODE`, verified in `evals/history.test.mjs:211-223`.
- cleared: `evals/history/lib/run.mjs:79-86` (`buildTemplate` Fontshare font copy) — `git ls-files packages/visual-system/fonts` confirms tracked JetBrainsMono files exist in `packages/visual-system/fonts/`, so the target directory always exists in `template` after `git archive`.
- cleared: `evals/history/tasks/find-a-config/grade.mjs` and `evals/history/tasks/trace-a-rename/grade.mjs` — all required paths and strings (`happy-dom`, `wxt.config`, `vite.config`, `chart_grouping_changed`, preferences/chart-grouping files) exist in the repository at HEAD.
- cleared: `evals/history/tasks/save-a-new-preference/grade.mjs` — `apps/site/privacy.html`, `packages/api-types/src/preferences.ts`, and `packages/database/drizzle/meta/_journal.json` (which uses `"tag": "<digits>_..."` formatting) all exist and match the grader patterns.
- cleared: `evals/history/tasks/write-a-pr-body/grade.mjs` — `package.json` holds `vitest` (`^5.1.2`) and `@biomejs/biome` (`^2.6.9`) whose `.replace('^', '')` matches both `^5.1.2` and `5.1.2` inside backticks, and `pr-body.md` missing returns a clean failed check.
- cleared: `evals/history/tasks/get-a-suite-green/grade.mjs` (`setup` plant targets and `flow.mjs` without remotes) — verified `scripts/lib/shell-quote.mjs` holds `String(value).replaceAll`, `scripts/lib/shard-by-duration.mjs` holds `shard.seconds < least`, and `node scripts/flow.mjs stillstats#1` prints `base: main` without remotes.

## Verdict

Not ready to merge: **3 HIGH** and **6 MEDIUM** proven breaks block the merge (Findings 1 through 9), and **1 LOW** proven break (Finding 10) is a follow-up.

## Remediation — 2026-12-29

Each proof ran red on the head before this round (`cfbbdf20`) and green after. The new cases in `evals/history.test.mjs` run through `pnpm exec vitest run --config vitest.tooling.config.ts evals/history.test.mjs`. The repro of each finding goes from exit 1 to 0.

| Finding    | Commit                                    | Proof                                                                                                   | Comments added | Verify verdict                              |
| ---------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------- |
| 1 (HIGH)   | `9365a813`, rework `e9c29c52`             | red→green: `repro/out-guard-bypass.mjs` and three new cases of `--out`                                  | 4              | fixed                                       |
| 2 (HIGH)   | `8134dded`, rework `74e8014e`             | red→green: `repro/grandchild-hang.mjs` and four new cases of a stubborn process                         | 8              | half-fixed, see below                       |
| 3 (HIGH)   | `ba8db487`, with the rework in `74e8014e` | red→green: `repro/billing-race.mjs` and one new case                                                    | 0              | fixed                                       |
| 4 (MEDIUM) | `85e9796e`                                | red→green: `repro/fence-leak.mjs` and one new case                                                      | 2              | proved by execution                         |
| 5 (MEDIUM) | `76894a71`                                | red→green: `repro/duplicate-label-and-task.mjs` and one new case                                        | 0              | proved by execution                         |
| 6 (MEDIUM) | `f45cd319`, rework `c611d3bd`             | red→green: `repro/grep-false-test-run.mjs` and 22 new commands                                          | 9              | half-fixed, see below                       |
| 7 (MEDIUM) | `b65bae52`                                | red→green: `repro/review-a-diff-citations.mjs` and six new citations                                    | 2              | proved by execution                         |
| 8 (MEDIUM) | `07fc6572`                                | red→green: `repro/gpgsign-commit-fail.mjs`, and the runner's main case now commits for a user who signs | 2              | proved by execution                         |
| 9 (MEDIUM) | `f59084b8`                                | red→green: `repro/scratch-test-grader.mjs` and seven new commands                                       | 2              | proved by execution                         |
| 10 (LOW)   | not fixed                                 | none                                                                                                    | 0              | left as is: the gate fixes MEDIUM and above |

The stored runs of `review-a-diff`, `prove-it-with-a-scratch-test` and `test-with-a-time-limit` keep their verdicts under the changed graders.

### Known regressions, deferred

Found by the one scoped check of the reworks, and larger than a line each.

- An apostrophe or a `)` inside `"$(...)"` hides every later test run of the command, as in `git commit -m "$(cat <<'M'` with "don't" in the message. Introduced by `c611d3bd`, verdict "introduced", HIGH.
- A quoted path to the Vitest binary, such as `"$PWD"/node_modules/.bin/vitest`, is not counted. Introduced by `c611d3bd`, MEDIUM. A wrapper by its full path and a function written with `function` are not either, LOW.
- A background process whose shell has already ended survives a stop, since its parent no longer leads to the session. Open from finding 2, verdict "half-fixed", HIGH.
- The groups to end are listed once, so a command that a session starts while it shuts down is left. Open from finding 2, MEDIUM.
- `ps` failing inside the `exit` listener ends the runner without its clean-up. Introduced by `74e8014e`, LOW.
- `resultFolders` compares by name, so the second macOS path of the temporary folder closes all of it. Introduced by `85e9796e`, LOW.

### Rework briefs

- **1:** know a checkout by device and inode, so no alias of its path gets by. Keep the refusal of a folder that does not exist yet. Proof: the `/System/Volumes/Data` case.
- **2:** end each process group of the session, listed while it runs, on a stop, the time limit and its own exit. Keep the five seconds and the whole of the session's output. A folder that cannot be removed never hides the first error. Proof: the four cases of a stubborn process.
- **6:** read quotes, comments, heredocs, substitutions and variables, and take the name of the command to decide. Keep every real run of the 3,235 commands in the stored sessions. Proof: the new commands, and a comparison of both versions over those commands.

## Approach decisions

- A session leads its own process group, and the runner ends groups and not single processes.
- `testRuns` works on parsed commands (`evals/history/lib/shell.mjs`) with a list of wrappers that run another command. A list of commands that only read was tried and rejected: it dropped real runs behind `find -exec` and in a heredoc for a shell.
- The session keeps the user's own git identity, as a real one has it. Only commit signing is turned off, which departs from the fix that finding 8 recommends.
