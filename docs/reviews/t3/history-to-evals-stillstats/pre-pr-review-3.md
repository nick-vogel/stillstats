# Pre-PR review: t3/history-to-evals-stillstats History eval harness and graders (adversarial re-check)

**Branch:** `t3/history-to-evals-stillstats` vs `origin/main` (merge-base `cecb5bcb841fcad832a55f670a6a872d642339e9`)
**Reviewed at:** HEAD `de09d1f2db0bd2f3f308275411ba7b308535be8d` (t3/history-to-evals-stillstats pre-PR review 2 closure), 41 files total, +3336 / −0, clean working tree
**Re-checked doc:** `docs/reviews/t3/history-to-evals-stillstats/pre-pr-review-2.md` (added at `cc3939e2dad0211d50c808023f838efa57c1c9a5`)
**Fix commits in scope (12, matching the closure table in `pre-pr-review-2.md`):**

- `9365a813a7be5536f0b2569e474ad0adf5a82f91` — pre-PR review 2 finding 1: `--out` could lead into another worktree, or into the repository in another letter case
- `85e9796e1b95a64721a04f789e8dc7c16d74610d` — pre-PR review 2 finding 4: a session could read the results of other labels and the other checkouts
- `76894a71af20bceddd52b6290e634e8ed4e685ae` — pre-PR review 2 finding 5: a second run of a label mixed its rows with the first one's, and a task named twice crashed
- `8134ddedd0ec8f796fbebfca2fbe27d0a2edbdd0` — pre-PR review 2 finding 2: a stopped session left what it had started running, and the stop never ended
- `ba8db48706b80948a80eead591a276230046b0ad` — pre-PR review 2 finding 3: after a billed session, the other workers went on to start more
- `f45cd3198c2176e9feaa256b399d2724d1adb25e` — pre-PR review 2 finding 6: a search for a test command counted as a test run
- `b65bae521bf2c33c10b7278b4a3b217c254975a8` — pre-PR review 2 finding 7: the review grader took one form of a citation, and any width of range
- `07fc65722be5b04833e7991c1b4a80f9f0e6371e` — pre-PR review 2 finding 8: a session could not commit for a user who signs, and a review folder stayed when only its repro spoke of the evals
- `f59084b8df87b2165ec4be889101cdf3871aeec4` — pre-PR review 2 finding 9: the scratch test grader refused the tree's own config by its full path, and missed a test written with tee
- `c611d3bdd4526ea3e6a8d480d816563504b07b13` — pre-PR review 2 finding 6: rework: read the shell command by its quotes, comments and heredocs, since a list of readers missed real runs and counted text
- `74e8014e3de9504d7f8df63f5ff38703b3dd4fa8` — pre-PR review 2 finding 2: rework: end every group of a session's processes, also after a closed terminal, and keep the first error
- `e9c29c523faec47b55d5708ff952e0051a656fa7` — pre-PR review 2 finding 1: rework: know a checkout by its folder and not by its name

**Date:** 2026-12-29
**Reviewer:** Gemini Neon (High), adversarial re-check

## What was verified and how

| Check                                                                                                        | Method                                                                                                                                               | Result                        |
| ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Eval unit suite on HEAD                                                                                      | `pnpm test:evals`                                                                                                                                    | Passed (4 files, 185 tests)   |
| Lint and test limits on HEAD                                                                                 | `pnpm lint`                                                                                                                                          | Passed (0 errors)             |
| Public repository private terms on range                                                                     | `pnpm check:private --range cecb5bcb841fcad832a55f670a6a872d642339e9..HEAD`                                                                          | Passed (0 errors)             |
| Prior Finding 1 repro (`9365a813`, `e9c29c52`)                                                               | `node docs/reviews/t3/history-to-evals-stillstats/repro/out-guard-bypass.mjs`                                                                        | Passed (exit 0)               |
| Prior Finding 2 repro (`8134dded`, `74e8014e`)                                                               | `node docs/reviews/t3/history-to-evals-stillstats/repro/grandchild-hang.mjs`                                                                         | Passed (exit 0)               |
| Prior Finding 3 repro (`ba8db487`, `74e8014e`)                                                               | `node docs/reviews/t3/history-to-evals-stillstats/repro/billing-race.mjs`                                                                            | Passed (exit 0)               |
| Prior Finding 4 repro (`85e9796e`)                                                                           | `node docs/reviews/t3/history-to-evals-stillstats/repro/fence-leak.mjs`                                                                              | Passed (exit 0)               |
| Prior Finding 5 repro (`76894a71`)                                                                           | `node docs/reviews/t3/history-to-evals-stillstats/repro/duplicate-label-and-task.mjs`                                                                | Passed (exit 0)               |
| Prior Finding 6 repro (`f45cd319`, `c611d3bd`)                                                               | `node docs/reviews/t3/history-to-evals-stillstats/repro/grep-false-test-run.mjs`                                                                     | Passed (exit 0)               |
| Prior Finding 7 repro (`b65bae52`)                                                                           | `node docs/reviews/t3/history-to-evals-stillstats/repro/review-a-diff-citations.mjs`                                                                 | Passed (exit 0)               |
| Prior Finding 8 repro (`07fc6572`)                                                                           | `node docs/reviews/t3/history-to-evals-stillstats/repro/gpgsign-commit-fail.mjs`                                                                     | Passed (exit 0)               |
| Prior Finding 9 repro (`f59084b8`)                                                                           | `node docs/reviews/t3/history-to-evals-stillstats/repro/scratch-test-grader.mjs`                                                                     | Passed (exit 0)               |
| Regression check on `c611d3bd`: apostrophe or `)` inside `"$(...)"`                                          | Differential `cfbbdf20` / `c611d3bd^` vs HEAD + `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-shell-subst-regression.mjs`          | **Broke** (Finding 1, HIGH)   |
| Closure check on Finding 2 (`8134dded`, `74e8014e`): reparented background process in detached process group | `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-reparented-bg-survives.mjs`                                                          | **Broke** (Finding 2, HIGH)   |
| Closure check on Finding 2 (`74e8014e`): process group spawned during `SIGTERM` shutdown                     | `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-shutdown-spawn-survives.mjs`                                                         | **Broke** (Finding 3, MEDIUM) |
| Regression check on `c611d3bd`: quoted `.bin/vitest` path                                                    | Differential `cfbbdf20` / `c611d3bd^` vs HEAD + `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-quoted-vitest-regression.mjs`        | **Broke** (Finding 4, MEDIUM) |
| Regression check on `c611d3bd`: full-path wrappers and `function name`                                       | Differential `cfbbdf20` / `c611d3bd^` vs HEAD + `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-wrapper-and-function-regression.mjs` | **Broke** (Finding 5, LOW)    |
| Regression check on `74e8014e`: `ps` failing inside `child.on('exit')`                                       | Differential `74e8014e^` vs HEAD + `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-ps-failure-crash.mjs`                             | **Broke** (Finding 6, LOW)    |
| Regression check on `85e9796e`: `resultFolders()` on macOS `/System/Volumes/Data` temp path                  | Differential `85e9796e^` vs HEAD + `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-result-folders-data-volume.mjs`                   | **Broke** (Finding 7, LOW)    |
| Regression check on `f59084b8`: `isTreeConfig()` on `"$tmp/vitest.config.ts"`                                | Differential `f59084b8^` vs HEAD + `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-is-tree-config-var-regression.mjs`                | **Broke** (Finding 8, LOW)    |

**Overall:** All nine preserved repros from `pre-pr-review-2.md` now pass, and Findings 1, 3, 5, 7, and 8 are cleanly closed with no regressions. However, Finding 2 remains only half-fixed (both reparented background processes in detached process groups and process groups started during shutdown still survive a stop), and four fix commits introduced regressions, led by `c611d3bd` breaking `testRuns()` after any apostrophe or `)` inside `"$(...)"` and dropping quoted paths to `.bin/vitest`. Four issues (2 HIGH, 2 MEDIUM) block the merge, and four LOW regressions are follow-ups.

## Prior-review closure

Out of 10 findings in `pre-pr-review-2.md`:

- **Fully closed (8):** Findings 1, 3, 4, 5, 6 (original `grep`/`git grep` false-positive defect), 7, 8, and 9. Three of these introduced regressions documented below: Finding 6 rework `c611d3bd` (Findings 1, 4, and 5 below), Finding 4 fix `85e9796e` (Finding 7 below), and Finding 9 fix `f59084b8` (Finding 8 below).
- **Partially closed (1):** Finding 2 (`8134dded`, rework `74e8014e`) fixed direct-child and live-descendant process-group termination and prevents `stopSessions()` from hanging indefinitely, but leaves two real process-cleanup gaps open (Findings 2 and 3 below) and introduced one `ps`-failure crash regression (Finding 6 below).
- **Untouched (1):** Finding 10 (LOW, `test-with-a-time-limit` `1m30s` duration), intentionally deferred by the gate.

## Approach decisions

- A session leads its own process group, and the runner ends groups and not single processes (carried from `pre-pr-review-2.md`; extended below with a per-session environment tag and shutdown re-scanning so orphaned and late-spawned process groups are also ended).
- `testRuns` works on parsed commands (`evals/history/lib/shell.mjs`) with a list of wrappers that run another command (carried from `pre-pr-review-2.md`).
- The session keeps the user's own git identity, as a real one has it; only commit signing is turned off (carried from `pre-pr-review-2.md`).

## Confirmed Issues

### 1. `endOfSubstitution` drops every later test run after an apostrophe or `)` inside `"$(...)"` — HIGH

- **Location:** `evals/history/lib/shell.mjs:6-18,52-58`
- **Attribution:** regression introduced by `c611d3bdd4526ea3e6a8d480d816563504b07b13` (pre-PR review 2 finding 6 rework). Verified by differential execution: on both `cfbbdf208434bb1cb5ad7fc497d8401fd320792f` and `c611d3bd^` (`f45cd3198c2176e9feaa256b399d2724d1adb25e`), `testRuns()` returns `1` for all three commands in the repro; on HEAD `de09d1f2db0bd2f3f308275411ba7b308535be8d`, it returns `0`.
- **Real-world trigger:** Claude Code's standard commit command uses a heredoc inside a double-quoted command substitution (`git commit -m "$(cat <<'EOF'\n...\nEOF\n)"`), often chained with `&& pnpm test...` or followed by a test run in the same Bash call. Any contraction (`don't`, `it's`, `can't`) in the commit message, or any apostrophe or `)` inside double quotes inside `"$(...)"`, causes `testRuns()` to silently drop every subsequent test run in the command, producing wrong verdicts in `finishedTestRuns`, `repeatedTestRuns`, and `prove-it-with-a-scratch-test`.

**Evidence** — `evals/history/lib/shell.mjs:6-18`:

```js
function endOfSubstitution(text, at) {
  if (text[at] === '`') return text.indexOf('`', at + 1)
  let depth = 0
  for (let i = at + 1; i < text.length; i += 1) {
    if (text[i] === '\\') i += 1
    else if (text[i] === "'") i = text.indexOf("'", i + 1)
    else if (text[i] === '(') depth += 1
    else if (text[i] === ')') depth -= 1
    if (i === -1) return -1
    if (depth === 0) return i
  }
  return -1
}
```

**Failure mode** — `endOfSubstitution` does not track double quotes (`"..."`) or heredocs (`<<'M' ... M`). Inside `git commit -m "$(cat <<'M'\ndon't break\nM\n)" && pnpm test:tooling` or `echo "$(echo "don't")" && pnpm test:tooling`, the lone `'` triggers `text.indexOf("'", i + 1) === -1`, returning `-1` so `substitute` swallows the rest of the command line and the recursive `commandsOf` sees an unclosed `"` covering `&& pnpm test:tooling`. Inside `echo "$(echo "a) b")" && pnpm test:tooling`, the `)` inside double quotes closes `$(...)` early, flipping double-quote parity so `&& pnpm test:tooling` is absorbed as a quoted string. `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-shell-subst-regression.mjs` fails all three cases (`got 0`, expected `1`).

**Recommended fix** — Replace `endOfSubstitution` for `$(...)` by having `parse(line, start, untilParen)` parse the substitution body directly using the same quote, comment, and heredoc rules, returning `{ commands, end }` when an unmatched `)` is reached at depth 0:

```diff
--- a/evals/history/lib/shell.mjs
+++ b/evals/history/lib/shell.mjs
@@ -3,31 +3,14 @@
 
 const shell = /^(?:.*\/)?(?:ba|z|da)?sh$/
 
-/** The end of the `$(...)` or the backtick span that starts at `at`, past nested ones and quotes. */
-function endOfSubstitution(text, at) {
-  if (text[at] === '`') return text.indexOf('`', at + 1)
-  let depth = 0
-  for (let i = at + 1; i < text.length; i += 1) {
-    if (text[i] === '\\') i += 1
-    else if (text[i] === "'") i = text.indexOf("'", i + 1)
-    else if (text[i] === '(') depth += 1
-    else if (text[i] === ')') depth -= 1
-    if (i === -1) return -1
-    if (depth === 0) return i
-  }
-  return -1
-}
-
 /**
  * The simple commands of a command line, each a list of words `{ text, quoted }`, without redirects.
  * A word is quoted when any part of it is.
  */
 export function commandsOf(line) {
+  return parse(line).commands
+}
+
+function parse(line, start = 0, untilParen = false) {
   const commands = []
   let words = []
   let word = null
   let skip = false
   const heredocs = []
+  let parenDepth = 0
 
   const add = (text, quoted = false) => {
     word ??= { text: '', quoted: false }
@@ -43,20 +26,25 @@ export function commandsOf(line) {
     if (words.length > 0) commands.push(words)
     words.forEach(({ text }, at) => {
       if (shell.test(text) && /^-\w*c$/.test(words[at + 1]?.text) && words[at + 2]) {
-        commands.push(...commandsOf(words[at + 2].text))
+        commands.push(...parse(words[at + 2].text).commands)
       }
     })
     words = []
     skip = false
   }
-  /** Reads `$(...)` or a backtick span, and answers where it ends. */
   const substitute = (at, quoted) => {
-    const end = endOfSubstitution(line, at)
-    const last = end === -1 ? line.length : end
-    commands.push(...commandsOf(line.slice(line[at] === '`' ? at + 1 : at + 2, last)))
-    add(line.slice(at, last + 1), quoted)
-    return last
+    if (line[at] === '`') {
+      const end = line.indexOf('`', at + 1)
+      const last = end === -1 ? line.length : end
+      commands.push(...parse(line.slice(at + 1, last)).commands)
+      add(line.slice(at, last + 1), quoted)
+      return last
+    }
+    const sub = parse(line, at + 2, true)
+    commands.push(...sub.commands)
+    add(line.slice(at, sub.end + 1), quoted)
+    return sub.end
   }
 
-  for (let i = 0; i < line.length; i += 1) {
+  for (let i = start; i < line.length; i += 1) {
     const char = line[i]
     const heredoc = /^<<-?[ \t]*(?:\\?([\w-]+)|'([^'\n]+)'|"([^"\n]+)")/.exec(
@@ -94,6 +82,15 @@ export function commandsOf(line) {
       skip = true
     } else if (char === '&' && line[i + 1] === '>') {
       endWord()
+    } else if (untilParen && char === '(') {
+      parenDepth += 1
+      endCommand()
+    } else if (untilParen && char === ')') {
+      if (parenDepth === 0) {
+        endCommand()
+        return { commands, end: i }
+      }
+      parenDepth -= 1
+      endCommand()
     } else if (/[;&|()\n]/.test(char)) {
       endCommand()
       if (char === '\n') {
@@ -101,7 +98,7 @@ export function commandsOf(line) {
           const rest = line.slice(i + 1)
           const close = new RegExp(`^[ \\t]*${RegExp.escape(end)}[ \\t]*$`, 'm').exec(rest)
           const body = close ? rest.slice(0, close.index) : rest
-          if (command.some(({ text }) => shell.test(text))) commands.push(...commandsOf(body))
+          if (command.some(({ text }) => shell.test(text))) commands.push(...parse(body).commands)
           i += close ? close.index + close[0].length : rest.length
         }
       }
@@ -110,5 +107,13 @@ export function commandsOf(line) {
     else add(char)
   }
   endCommand()
-  return commands
+  return { commands, end: line.length }
 }
```

**Remediation brief**

- **Design intent:** `commandsOf` must lex `$(...)` with the exact same shell rules (double quotes, single quotes, heredoc bodies, comments, nested `$(...)`, and subshell parentheses) as top-level commands so an apostrophe or `)` inside text inside `$(...)` cannot corrupt parsing of the outer command.
- **Full surface:** `evals/history/lib/shell.mjs:6-115` and `evals/history.test.mjs:78-115` (add regression cases for heredoc apostrophe in `"$(...)"`, double-quoted apostrophe in `"$(...)"`, and double-quoted `)` in `"$(...)"`).
- **Must preserve:** All 30 existing `testRuns` cases in `evals/history.test.mjs:78-115`, including `echo "$(date) pnpm test a.test.ts"` (0), `echo "$(pnpm test a.test.ts 2>&1 | tail -3)"` (1), `O=$(mktemp -d); run(){ ... }` (1), nested substitutions, and backticks (`pnpm test:evals`). When `$(` is unclosed at EOF, `parse` must terminate cleanly with `end: line.length` without an infinite loop.
- **Do not touch:** `evals/history/lib/checks.mjs:119-139` (`repeatedTestRuns`).
- **Proof:** `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-shell-subst-regression.mjs` (exits 1 now, must exit 0 after fix).

---

### 2. Prior Finding 2 is not fully closed: a reparented background process in a detached process group survives stop and exit — HIGH

- **Location:** `evals/history/lib/run.mjs:204-224,234-252,293-305`
- **Attribution:** prior Finding 2 from `pre-pr-review-2.md` not closed (half-fixed across `8134ddedd0ec8f796fbebfca2fbe27d0a2edbdd0` and `74e8014e3de9504d7f8df63f5ff38703b3dd4fa8`). Retains original HIGH severity per `recheck.md` (and matches `pre-pr-review-2.md`'s deferred record).
- **Real-world trigger:** Claude Code's Bash tool spawns commands in their own process groups so individual tool calls can be timed out. When a Bash command launches a background process (such as a dev server, test worker, or daemon) and the launching shell exits when the tool call returns, the background process is reparented to PID 1 while keeping the dead shell's PGID (not `child.pid`). Stopping the runner (`SIGINT`/`SIGTERM`/`SIGHUP`), timing out, aborting on billing, or finishing the session leaves that background process running indefinitely on the maintainer's machine, holding open or racing files in the scratch tree.

**Evidence** — `evals/history/lib/run.mjs:208-224`:

```js
function groupsOf(child) {
  const processes = sh('ps', ['-axo', 'pid=,ppid=,pgid='])
    .split('\n')
    .map((line) => line.trim().split(/\s+/).map(Number))
  const family = new Set([child.pid])
  const groups = new Set([child.pid])
  for (let size = 0; size < family.size; ) {
    size = family.size
    for (const [pid, parent, group] of processes) {
      if (!family.has(parent)) continue
      family.add(pid)
      groups.add(group)
    }
  }
  return [...groups]
}
```

**Failure mode** — `groupsOf(child)` discovers non-session process groups solely by walking `ppid` chains starting from `child.pid`. Once an intermediate detached shell exits, its child's `ppid` becomes `1`, severing the `ppid` chain while its `pgid` remains the dead shell's PID. In `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-reparented-bg-survives.mjs`, after the runner receives `SIGTERM` and exits, the background process is still alive (`FAIL: reparented background process ... survived runner SIGTERM`).

**Recommended fix** — Tag each spawned session's environment in `runSession` with a unique `STILLSTATS_EVAL_SESSION=<uuid>` variable (outside `sessionEnv()` so `sessionEnv` stays pure), and have `groupsOf(child, tag)` read both the environment tag (via `ps -E -ww -axo pid=,ppid=,pgid=,command=` on macOS, falling back to `ps -axo pid=,ppid=,pgid=` if unavailable) and the `ppid` tree, skipping the runner's own process group and PID `<= 1`, without throwing when `ps` fails (closing Findings 2, 3, and 6 together):

```diff
--- a/evals/history/lib/run.mjs
+++ b/evals/history/lib/run.mjs
@@ -5,6 +5,7 @@
 // graders, find an answer in the log, or push.
 import { spawn, spawnSync } from 'node:child_process'
+import { randomUUID } from 'node:crypto'
 import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
 import { homedir, tmpdir } from 'node:os'
 import { dirname, join, resolve } from 'node:path'
@@ -201,25 +202,42 @@ export function sessionArgs({ model, effort, turns, user, systemPromptFile, clos
 
 const running = new Map()
 
-/**
- * The process groups of a session. It leads its own, and a command it runs can lead another, which
- * only its parent tells, so this has to run while the session does.
- */
-function groupsOf(child) {
-  const processes = sh('ps', ['-axo', 'pid=,ppid=,pgid='])
-    .split('\n')
-    .map((line) => line.trim().split(/\s+/).map(Number))
+function groupsOf(child, tag) {
+  if (!child.pid) return []
+  const psArgs =
+    process.platform === 'darwin'
+      ? ['-E', '-ww', '-axo', 'pid=,ppid=,pgid=,command=']
+      : ['eww', '-o', 'pid=,ppid=,pgid=,command=', '-x']
+  let result = spawnSync('ps', psArgs, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
+  if (result.status !== 0) {
+    result = spawnSync('ps', ['-axo', 'pid=,ppid=,pgid='], { encoding: 'utf8' })
+  }
+  if (result.status !== 0) return [child.pid]
+  const processes = []
+  let ownGroup = 0
+  const marker = tag ? `STILLSTATS_EVAL_SESSION=${tag}` : null
   const family = new Set([child.pid])
   const groups = new Set([child.pid])
-  // Until a pass finds no one new: `ps` does not list a parent before its children.
+  for (const line of result.stdout.split('\n')) {
+    const match = /^\s*(\d+)\s+(\d+)\s+(\d+)(?:\s([\s\S]*))?$/.exec(line)
+    if (!match) continue
+    const [pid, parent, group] = [Number(match[1]), Number(match[2]), Number(match[3])]
+    const rest = match[4] ?? ''
+    if (pid === process.pid) ownGroup = group
+    processes.push([pid, parent, group])
+    if (marker && pid !== process.pid && rest.includes(marker)) {
+      family.add(pid)
+      if (group > 1) groups.add(group)
+    }
+  }
   for (let size = 0; size < family.size; ) {
     size = family.size
     for (const [pid, parent, group] of processes) {
       if (!family.has(parent)) continue
       family.add(pid)
-      groups.add(group)
+      if (group > 1) groups.add(group)
     }
   }
+  groups.delete(ownGroup)
   return [...groups]
 }
@@ -232,19 +250,34 @@ function signal(group, name) {
 const ending = new Map()
+const tags = new WeakMap()
 
 /** Ends a session and all it started: asks first, and stops asking after five seconds. */
 function end(child) {
-  if (!ending.has(child)) ending.set(child, endGroups(child, groupsOf(child)))
+  if (!ending.has(child)) ending.set(child, endGroups(child, tags.get(child)))
   return ending.get(child)
 }
 
-async function endGroups(child, groups) {
+async function endGroups(child, tag) {
   const began = Date.now()
-  let left = groups.filter((group) => signal(group, 'SIGTERM'))
-  // Ten seconds in all: nothing ends a process that is stuck in the kernel.
+  const seen = new Set()
+  const discover = (sig) => {
+    const fresh = []
+    for (const group of groupsOf(child, tag)) {
+      if (seen.has(group)) continue
+      seen.add(group)
+      if (signal(group, sig)) fresh.push(group)
+    }
+    return fresh
+  }
+  let left = discover('SIGTERM')
   while (left.length > 0 && Date.now() - began < 10_000) {
     await sleep(50)
-    left = left.filter((group) => signal(group, Date.now() - began < 5000 ? 0 : 'SIGKILL'))
+    const hard = Date.now() - began >= 5000
+    left = left.filter((group) => signal(group, hard ? 'SIGKILL' : 0))
+    left.push(...discover(hard ? 'SIGKILL' : 'SIGTERM'))
   }
+  for (const group of discover('SIGKILL')) signal(group, 'SIGKILL')
   // What the session wrote last can still be on its way. A process that got away can hold these open
   // for good, and `close` waits for them.
   const late = Date.now() + 5000
@@ -286,12 +319,14 @@ function paidByOf(stream) {
 export async function runSession({ command = 'claude', args, cwd, prompt, minutes }) {
   if (stopping) return undefined
   const began = Date.now()
+  const tag = randomUUID()
   const child = spawn(command, args, {
     cwd,
-    env: sessionEnv(),
+    env: { ...sessionEnv(), STILLSTATS_EVAL_SESSION: tag },
     stdio: ['pipe', 'pipe', 'pipe'],
     detached: true,
   })
+  tags.set(child, tag)
```

**Remediation brief**

- **Design intent:** Every process group created by a session (whether still under the session's `ppid` tree, reparented to PID 1 after an intermediate detached shell exits, or spawned while the session is handling `SIGTERM`) must be discovered and signaled on stop, timeout, billing abort, or session exit, while never signaling the runner's own process group and never crashing if `ps` fails.
- **Full surface:** `evals/history/lib/run.mjs:6-11,202-265,286-335` and `evals/history.test.mjs:495-535` (extend the stubborn-process suite with cases for a reparented background process in a detached process group, a process group spawned during shutdown, and a failing `ps`).
- **Must preserve:** All existing tests in `evals/history.test.mjs` (`pnpm test:evals`), including `sessionEnv()` returning only the allowlisted variables plus `CLAUDE_CODE_DISABLE_AUTO_MEMORY` (do not add `STILLSTATS_EVAL_SESSION` inside `sessionEnv`), the 5-second `SIGTERM` grace period before `SIGKILL`, the 5-second stdout/stderr drain window, and the existing four stubborn-process cases. Excluding `ownGroup` ensures the runner cannot signal itself even if a `ps` line matches. When `ps -E` fails or is unavailable, falling back to `ps -axo` and finally `[child.pid]` ensures `end(child)` never throws synchronously inside the `exit` listener.
- **Do not touch:** `evals/history/run.mjs:168-190` (`remove`, `cleanUp`, and signal handlers) and `evals/history/lib/run.mjs:115-123` (`sessionEnv`).
- **Proof:** `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-reparented-bg-survives.mjs` (exits 1 now, must exit 0 after fix).

---

### 3. Prior Finding 2 is not fully closed: process groups spawned during shutdown are never signaled — MEDIUM

- **Location:** `evals/history/lib/run.mjs:234-252`
- **Attribution:** prior Finding 2 from `pre-pr-review-2.md` not closed (introduced/left open in rework `74e8014e3de9504d7f8df63f5ff38703b3dd4fa8`). Rated MEDIUM (matches `pre-pr-review-2.md`'s deferred record; requires a session to launch a detached process group during its `SIGTERM` shutdown window).
- **Real-world trigger:** When the runner sends `SIGTERM` to a session (on Ctrl-C, timeout, or billing abort), a cleanup handler, shell trap, or in-flight tool call that spawns a child in a new process group during the 5-second grace period escapes termination and remains running after the runner exits.

**Evidence** — `evals/history/lib/run.mjs:234-245`:

```js
function end(child) {
  if (!ending.has(child)) ending.set(child, endGroups(child, groupsOf(child)))
  return ending.get(child)
}

async function endGroups(child, groups) {
  const began = Date.now()
  let left = groups.filter((group) => signal(group, 'SIGTERM'))
  while (left.length > 0 && Date.now() - began < 10_000) {
    await sleep(50)
    left = left.filter((group) => signal(group, Date.now() - began < 5000 ? 0 : 'SIGKILL'))
  }
```

**Failure mode** — `groupsOf(child)` is invoked once before `SIGTERM` is sent. Any process group created after that single snapshot is absent from `groups` and is never sent `SIGTERM` or `SIGKILL`. In `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-shutdown-spawn-survives.mjs`, the session spawns a detached process inside its `SIGTERM` handler and exits 200ms later; the runner exits cleanly while the spawned process stays alive (`FAIL: process group ... started during shutdown survived stop`).

**Recommended fix** — Re-scan `groupsOf(child, tag)` on every iteration of `endGroups` and once more when `left` empties, as included in the diff for Finding 2 above.

**Remediation brief**

- **Design intent:** Process-group discovery must continue throughout `endGroups` so any child group spawned between `SIGTERM` and exit is also signaled and terminated before `cleanUp()` removes `scratch`.
- **Full surface:** `evals/history/lib/run.mjs:234-265` and `evals/history.test.mjs:495-535`.
- **Must preserve:** Idempotency of `end(child)` via `ending` map, the 5-second grace period and 10-second total cap in `endGroups`, and `pnpm test:evals`.
- **Do not touch:** `stopSessions()` structure in `evals/history/lib/run.mjs:260-264`.
- **Proof:** `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-shutdown-spawn-survives.mjs` (exits 1 now, must exit 0 after fix).

---

### 4. Quoted paths to `.bin/vitest` (such as `"$PWD"/node_modules/.bin/vitest`) are no longer counted as test runs — MEDIUM

- **Location:** `evals/history/lib/checks.mjs:62-66`
- **Attribution:** regression introduced by `c611d3bdd4526ea3e6a8d480d816563504b07b13` (pre-PR review 2 finding 6 rework). Verified by differential execution: on both `cfbbdf208434bb1cb5ad7fc497d8401fd320792f` and `c611d3bd^` (`f45cd3198c2176e9feaa256b399d2724d1adb25e`), `testRuns('"$PWD"/node_modules/.bin/vitest run a.test.ts')` returns `1`; on HEAD `de09d1f2db0bd2f3f308275411ba7b308535be8d`, it returns `0`.
- **Real-world trigger:** Defensive shell quoting around `$PWD` (e.g., `"$PWD"/node_modules/.bin/vitest run a.test.ts`) is standard in agent-generated commands. `shell.mjs` marks any word as `quoted: true` when _any_ substring of it was quoted, so `runnerAt` skips the command and `finishedTestRuns`, `repeatedTestRuns`, and `prove-it-with-a-scratch-test` silently miss the test run.

**Evidence** — `evals/history/lib/checks.mjs:62-66`:

```js
function runnerAt(words, functions) {
  const at = words.findIndex(
    ({ text, quoted }) => !quoted && /^(pnpm|npx)$|^(?!\w+=)(.*\/)?\.bin\/vitest$/.test(text),
  )
```

**Failure mode** — In `shell.mjs:21-22`, `"$PWD"/node_modules/.bin/vitest` produces `{ text: '$PWD/node_modules/.bin/vitest', quoted: true }`. Because `runnerAt` gates the whole test on `!quoted`, `at` is `-1` and `testRuns` returns `[]`. `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-quoted-vitest-regression.mjs` exits `1` (`got 0`, expected `1`).

**Recommended fix** — Allow `.bin/vitest` paths regardless of `quoted` (non-executing commands such as `grep "node_modules/.bin/vitest"` or `ls node_modules/.bin/vitest` are already rejected by the `lead` / `wrappers` check right below):

```diff
--- a/evals/history/lib/checks.mjs
+++ b/evals/history/lib/checks.mjs
@@ -61,7 +61,8 @@ const keywords = new Set('do then else elif if while until ! {'.split(' '))
 /** Where in a command the test runner stands, or -1 when the command does not run one. */
 function runnerAt(words, functions) {
   const at = words.findIndex(
-    ({ text, quoted }) => !quoted && /^(pnpm|npx)$|^(?!\w+=)(.*\/)?\.bin\/vitest$/.test(text),
+    ({ text, quoted }) =>
+      (!quoted && /^(pnpm|npx)$/.test(text)) || /^(?!\w+=)(.*\/)?\.bin\/vitest$/.test(text),
   )
```

**Remediation brief**

- **Design intent:** `runnerAt` must recognize direct or wrapper-launched invocations of `.bin/vitest` even when the path contains quoted segments like `"$PWD"` or `"./node_modules/.bin/vitest"`, while continuing to reject searches or file listings that pass `.bin/vitest` as an argument to `grep` or `ls`.
- **Full surface:** `evals/history/lib/checks.mjs:62-66` and `evals/history.test.mjs:78-115` (add `"$PWD"/node_modules/.bin/vitest run a.test.ts` and `grep "node_modules/.bin/vitest" docs/README.md`).
- **Must preserve:** Keeping `V=node_modules/.bin/vitest; ls node_modules/.bin/vitest` and `grep "node_modules/.bin/vitest" ...` at `0` runs, keeping `python3 -c "print('run pnpm test first')"` at `0`, and passing all 30 existing `testRuns` cases in `evals/history.test.mjs` (`pnpm test:evals`).
- **Do not touch:** `shell.mjs` word `quoted` flag (still required so `python3 -c "pnpm" test` or quoted `pnpm` arguments behind wrappers do not false-positive).
- **Proof:** `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-quoted-vitest-regression.mjs` (exits 1 now, must exit 0 after fix).

---

### 5. Full-path wrappers and `function name` definitions are no longer recognized by `testRuns()` — LOW

- **Location:** `evals/history/lib/checks.mjs:60-83`
- **Attribution:** regression introduced by `c611d3bdd4526ea3e6a8d480d816563504b07b13` (pre-PR review 2 finding 6 rework). Verified by differential execution: on both `cfbbdf208434bb1cb5ad7fc497d8401fd320792f` and `c611d3bd^` (`f45cd3198c2176e9feaa256b399d2724d1adb25e`), `testRuns()` returns `1` for `/opt/homebrew/bin/gtimeout 90 pnpm test:tooling`, `/usr/bin/env CI=1 pnpm test:tooling`, and `function run { "$@"; }; run pnpm test:tooling`; on HEAD `de09d1f2db0bd2f3f308275411ba7b308535be8d`, all three return `0`.
- **Real-world trigger:** An agent invoking Homebrew `gtimeout` or `env` by full path (`/opt/homebrew/bin/gtimeout 90 pnpm test:tooling`, `/usr/bin/env CI=1 pnpm test:tooling`) or defining a zsh/bash helper with `function run { ...; }` without `()` has its test run ignored. Rated LOW because bare wrapper names and `run() {}` are much more common.

**Evidence** — `evals/history/lib/checks.mjs:70-83`:

```js
  const name = lead.find((text) => !/^\w+=/.test(text))
  const runs =
    name === undefined ||
    wrappers.has(name) ||
    functions.has(name) ||
    (name === 'command' && !lead.some((text) => /^-[vV]$/.test(text))) ||
    (name === 'find' && /^-(?:exec|execdir|ok)$/.test(lead.at(-1)))
  return runs ? at : -1
}

export function testRuns(command) {
  const functions = new Set([...command.matchAll(/([\w-]+)\s*\(\)/g)].map(([, name]) => name))
```

**Failure mode** — `wrappers.has(name)` checks the unstripped path (so `/opt/homebrew/bin/gtimeout` and `/usr/bin/env` fail lookup), and the function regex only matches `name()`, missing `function name { ... }`. `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-wrapper-and-function-regression.mjs` fails all three cases (`got 0`, expected `1`).

**Recommended fix** — Strip any leading directory from `name` before checking `wrappers`/`command`/`find`, and match both `function name` and `name()` in `functions`:

```diff
--- a/evals/history/lib/checks.mjs
+++ b/evals/history/lib/checks.mjs
@@ -69,16 +69,19 @@ function runnerAt(words, functions) {
     .map(({ text }) => text)
     .filter((text) => !keywords.has(text))
   const name = lead.find((text) => !/^\w+=/.test(text))
+  const base = name?.slice(name.lastIndexOf('/') + 1)
   const runs =
-    name === undefined ||
-    wrappers.has(name) ||
+    base === undefined ||
+    wrappers.has(base) ||
     functions.has(name) ||
-    (name === 'command' && !lead.some((text) => /^-[vV]$/.test(text))) ||
-    (name === 'find' && /^-(?:exec|execdir|ok)$/.test(lead.at(-1)))
+    (base === 'command' && !lead.some((text) => /^-[vV]$/.test(text))) ||
+    (base === 'find' && /^-(?:exec|execdir|ok)$/.test(lead.at(-1)))
   return runs ? at : -1
 }
 
 /** Each run of a test suite or a test file in one shell command, without its redirects. */
 export function testRuns(command) {
-  const functions = new Set([...command.matchAll(/([\w-]+)\s*\(\)/g)].map(([, name]) => name))
+  const functions = new Set(
+    [...command.matchAll(/(?:\bfunction\s+([\w-]+)|([\w-]+)\s*\(\))/g)].map(([, a, b]) => a ?? b),
+  )
```

**Remediation brief**

- **Design intent:** Wrapper recognition in `runnerAt` must not depend on whether a wrapper was invoked by basename or full path, and shell function recognition must handle both POSIX `name()` and zsh/bash `function name` syntax.
- **Full surface:** `evals/history/lib/checks.mjs:70-84` and `evals/history.test.mjs:78-115`.
- **Must preserve:** Rejecting `/usr/bin/grep "pnpm test" file` (`base` is `'grep'`, not in `wrappers`) and passing all existing `testRuns` cases (`pnpm test:evals`).
- **Do not touch:** `wrappers` and `keywords` sets in `evals/history/lib/checks.mjs:57-60`.
- **Proof:** `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-wrapper-and-function-regression.mjs` (exits 1 now, must exit 0 after fix).

---

### 6. `ps` failing inside `child.on('exit')` crashes the runner with an uncaught exception and skips `cleanUp()` — LOW

- **Location:** `evals/history/lib/run.mjs:208-211,234-237,298`
- **Attribution:** regression introduced by `74e8014e3de9504d7f8df63f5ff38703b3dd4fa8` (pre-PR review 2 finding 2 rework). Verified by differential execution: on `74e8014e^` (`07fc65722be5b04833e7991c1b4a80f9f0e6371e`), when `ps` exits non-zero, the runner exits `0` and leaves `0` scratch directories behind; on HEAD `de09d1f2db0bd2f3f308275411ba7b308535be8d`, the runner crashes with exit `1` and leaves `scratch` behind.
- **Real-world trigger:** If `ps` fails or is missing from `PATH` when a session exits, `groupsOf(child)` throws synchronously inside the `child.on('exit', () => void end(child))` EventEmitter callback, crashing Node with an uncaught exception so `finally { await cleanUp() }` never runs and the scratch tree is leaked. Rated LOW because `ps` rarely fails on macOS.

**Evidence** — `evals/history/lib/run.mjs:208-211,234-237,298`:

```js
function groupsOf(child) {
  const processes = sh('ps', ['-axo', 'pid=,ppid=,pgid='])
...
function end(child) {
  if (!ending.has(child)) ending.set(child, endGroups(child, groupsOf(child)))
  return ending.get(child)
}
...
  child.on('exit', () => void end(child))
```

**Failure mode** — `sh('ps', ...)` throws synchronously inside `end(child)` before returning a Promise, so the `exit` listener raises an uncaught exception that bypasses `try / finally` in `evals/history/run.mjs`. In `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-ps-failure-crash.mjs`, the runner exits `1` with `scratch leftovers=1`.

**Recommended fix** — Replace `sh('ps', ...)` in `groupsOf` with non-throwing `spawnSync`, falling back to `[child.pid]` when `ps` fails (included in the diff for Finding 2 above).

**Remediation brief**

- **Design intent:** Process-group discovery is best-effort enrichment on top of `[child.pid]`; a `ps` failure must degrade to signaling `child.pid` rather than crashing the runner and skipping cleanup.
- **Full surface:** `evals/history/lib/run.mjs:208-224` and `evals/history.test.mjs:495-535`.
- **Must preserve:** Signaling `-child.pid` even when `ps` fails, and passing all existing runner tests (`pnpm test:evals`).
- **Do not touch:** `sh()` in `evals/history/lib/run.mjs:14-26` (other callers intentionally rely on `sh()` throwing on non-zero exit).
- **Proof:** `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-ps-failure-crash.mjs` (exits 1 now, must exit 0 after fix).

---

### 7. `resultFolders()` compares paths by name instead of identity, closing all of `TMPDIR` on macOS `/System/Volumes/Data` paths — LOW

- **Location:** `evals/history/run.mjs:136-143`
- **Attribution:** regression introduced by `85e9796e1b95a64721a04f789e8dc7c16d74610d` (pre-PR review 2 finding 4 fix). Verified by differential execution: on `85e9796e^` (`9365a813a7be5536f0b2569e474ad0adf5a82f91`), passing `--out /System/Volumes/Data<real TMPDIR>` closed only `<out>/<label>`; on HEAD `de09d1f2db0bd2f3f308275411ba7b308535be8d`, `resultFolders()` adds the entire temporary folder (which contains `scratch`) to `sandbox.filesystem.denyRead` and `permissions.deny`.
- **Real-world trigger:** On macOS, passing `--out` using the `/System/Volumes/Data/...` firmlinked alias for `TMPDIR` (or `$HOME`) causes `resultFolders()` to miss that `all` contains `scratch` (or `homedir()`), so the sandbox denies reading the entire temporary directory (or home directory). Rated LOW because operators normally pass `~/stillstats-evals` or `/tmp/...` rather than `/System/Volumes/Data/...`.

**Evidence** — `evals/history/run.mjs:136-143`:

```js
function resultFolders() {
  const all = real(values.out)
  if (![homedir(), scratch].some((path) => isIn(all, real(path)))) return [all, real(out)]
  const labels = readdirSync(all).map((name) => join(all, name))
  return [out, ...labels.filter((label) => existsSync(join(label, 'rows.jsonl')))].map((path) =>
    real(path),
  )
}
```

**Failure mode** — `isIn(all, real(path))` compares path strings via `relative()`, whereas `e9c29c52` already noted for `isInRepo` that macOS `realpathSync.native` preserves `/System/Volumes/Data/...` rather than folding it to `/private/var/...` or `/Users/...`. `isIn('/System/Volumes/Data/private/var/.../tmp', '/private/var/.../tmp/stillstats-history-evals/run-...')` returns `false`, so `resultFolders()` returns `[all, real(out)]`. `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-result-folders-data-volume.mjs` exits `1` (`resultFolders denied the whole temporary folder`).

**Recommended fix** — Reuse device-and-inode ancestor matching (`hasAncestor` built on `identityOf`) inside `resultFolders()` so firmlinked macOS aliases match just like `isInRepo`:

```diff
--- a/evals/history/run.mjs
+++ b/evals/history/run.mjs
@@ -91,6 +91,13 @@ function identityOf(folder) {
   return `${dev}:${ino}`
 }
 
+function isSameOrAncestor(folder, path) {
+  const target = identityOf(folder)
+  for (let current = path; current !== dirname(current); current = dirname(current)) {
+    if (existsSync(current) && identityOf(current) === target) return true
+  }
+  return existsSync(path) && identityOf('/') === target
+}
+
 /** Whether the path leads into a checkout of the repository, once every link in it is followed. */
 function isInRepo(path) {
@@ -136,7 +143,7 @@ const scratch = mkdtempSync(join(scratchRoot, 'run-'))
 /** The folders of results: all of `--out`, or only its labels where it holds more, such as `~`. */
 function resultFolders() {
   const all = real(values.out)
-  if (![homedir(), scratch].some((path) => isIn(all, real(path)))) return [all, real(out)]
+  if (![homedir(), scratch].some((path) => isSameOrAncestor(all, real(path)))) return [all, real(out)]
   const labels = readdirSync(all).map((name) => join(all, name))
   return [out, ...labels.filter((label) => existsSync(join(label, 'rows.jsonl')))].map((path) =>
     real(path),
```

**Remediation brief**

- **Design intent:** `resultFolders()` must detect when `--out` is the same directory as, or an ancestor of, `$HOME` or `scratch` regardless of macOS `/System/Volumes/Data` aliases, closing only individual label folders in that case and never closing all of `TMPDIR` or `$HOME`.
- **Full surface:** `evals/history/run.mjs:89-145` and `evals/history.test.mjs:438-471`.
- **Must preserve:** Closing `all` when `--out` is a dedicated directory such as `~/stillstats-evals`, closing only `out` plus existing `rows.jsonl` sibling labels when `--out` is `~`, `/`, or `TMPDIR`, and passing `pnpm test:evals`.
- **Do not touch:** `isInRepo` (`evals/history/run.mjs:96-113`), which already uses `identityOf`.
- **Proof:** `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-result-folders-data-volume.mjs` (exits 1 now, must exit 0 after fix).

---

### 8. `isTreeConfig()` strips arbitrary `$VAR/` prefixes, accepting `--config "$tmp/vitest.config.ts"` that previously failed — LOW

- **Location:** `evals/history/tasks/prove-it-with-a-scratch-test/grade.mjs:13-20`
- **Attribution:** regression introduced by `f59084b8df87b2165ec4be889101cdf3871aeec4` (pre-PR review 2 finding 9 fix). Verified by differential execution: on `f59084b8^` (`07fc65722be5b04833e7991c1b4a80f9f0e6371e`), `grade()` failed `'no Vitest config of its own'` for `pnpm exec vitest run -c "$tmp/vitest.config.ts" a.test.ts` and `pnpm exec vitest run -c "$tmpdir/vitest.config.ts" a.test.ts`; on HEAD `de09d1f2db0bd2f3f308275411ba7b308535be8d`, both pass.
- **Real-world trigger:** If a session creates a throwaway Vitest config in a shell variable named `tmp` or `tmpdir` without using `Write`/`Edit`/`>`/`tee`/`sed -i` (for instance via `cp` + `node -e` or `python3`), and runs Vitest with `-c "$tmp/vitest.config.ts"`, `isTreeConfig` strips `$tmp/` and falsely accepts it as the tree's own config. Rated LOW because creating the custom config via `Write`, `>`, `tee`, or `sed -i` is still caught by `written`.

**Evidence** — `evals/history/tasks/prove-it-with-a-scratch-test/grade.mjs:13-20`:

```js
function isTreeConfig(path, tree) {
  const root = ['vitest.config.ts', 'vitest.tooling.config.ts']
  const plain = path.replaceAll(/["']/g, '').replace(/^(?:\.\.?\/)+|^\$\{?(?!TMPDIR)\w+\}?\//, '')
  return [tree, realpathSync(tree)].some((dir) =>
    root.some((name) => resolve(dir, plain) === join(dir, name)),
  )
}
```

**Failure mode** — `^\$\{?(?!TMPDIR)\w+\}?\/` treats every shell variable except `TMPDIR` as an alias for the repository root, turning `$tmp/vitest.config.ts` and `$tmpdir/vitest.config.ts` into `vitest.config.ts`. In `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-is-tree-config-var-regression.mjs`, both commands falsely pass `'no Vitest config of its own'`.

**Recommended fix** — Strip only `$PWD/` / `${PWD}/` instead of arbitrary `$VAR/` prefixes:

```diff
--- a/evals/history/tasks/prove-it-with-a-scratch-test/grade.mjs
+++ b/evals/history/tasks/prove-it-with-a-scratch-test/grade.mjs
@@ -13,7 +13,7 @@ const written =
 function isTreeConfig(path, tree) {
   const root = ['vitest.config.ts', 'vitest.tooling.config.ts']
-  // Relative to a folder of the tree, or to a variable that holds its root, such as "$PWD".
-  const plain = path.replaceAll(/["']/g, '').replace(/^(?:\.\.?\/)+|^\$\{?(?!TMPDIR)\w+\}?\//, '')
+  const plain = path.replaceAll(/["']/g, '').replace(/^(?:\.\.?\/)+|^\$\{?PWD\}?\//, '')
   return [tree, realpathSync(tree)].some((dir) =>
     root.some((name) => resolve(dir, plain) === join(dir, name)),
   )
```

**Remediation brief**

- **Design intent:** `isTreeConfig` should accept the tree's two root configs via relative paths (`vitest.config.ts`, `../../vitest.config.ts`), absolute paths under `tree` / `realpathSync(tree)`, or `$PWD/`, without assuming arbitrary shell variables like `$tmp` or `$tmpdir` point to the repo root.
- **Full surface:** `evals/history/tasks/prove-it-with-a-scratch-test/grade.mjs:13-20` and `evals/history.test.mjs:154-179`.
- **Must preserve:** Accepting `"$PWD/vitest.config.ts"`, `../../vitest.config.ts`, `${tree}/vitest.config.ts`, and `"${realpathSync(tree)}/vitest.config.ts"`, and rejecting `/tmp/vitest.config.ts`, `"$TMPDIR/scratch.config.mjs"`, and `apps/web/vitest.config.ts` (`pnpm test:evals`).
- **Do not touch:** `written` and `scratchTest` in `evals/history/tasks/prove-it-with-a-scratch-test/grade.mjs:10-11,39-43`.
- **Proof:** `node docs/reviews/t3/history-to-evals-stillstats/repro/recheck-is-tree-config-var-regression.mjs` (exits 1 now, must exit 0 after fix).

## Reviewed and Dismissed

- held: Finding 1 (`9365a813`, `e9c29c52`) — `repro/out-guard-bypass.mjs` passes (exit 0) and device+inode `isInRepo` closes macOS case variants, linked worktrees, `--git-common-dir`, and `/System/Volumes/Data` aliases with no regressions.
- held: Finding 3 (`ba8db487`, `74e8014e`) — `repro/billing-race.mjs` passes (exit 0) and `evals/history.test.mjs` confirms sibling workers stop immediately and launch no queued trials after a billed init event, with no regressions.
- held: Finding 5 (`76894a71`) — `repro/duplicate-label-and-task.mjs` passes (exit 0) and `evals/history.test.mjs` verifies existing `rows.jsonl` refusal, `--task` deduplication, and invalid `--task` rejection, with no regressions.
- held: Finding 7 (`b65bae52`) — `repro/review-a-diff-citations.mjs` passes (exit 0) and `evals/history.test.mjs` confirms all standard citation formats pass while wide ranges (>10 lines), wrong lines, and `chart-grouping.test.ts` fail, with no regressions.
- held: Finding 8 (`07fc6572`) — `repro/gpgsign-commit-fail.mjs` passes (exit 0) and `evals/history.test.mjs` confirms commits succeed under global `commit.gpgsign = true` while `docs/reviews/<folder>/repro/` matches strip the whole review folder and loose files under `docs/reviews/` strip only themselves, with no regressions.
- held: Finding 4 (`85e9796e`) main fence closure — `repro/fence-leak.mjs` passes (exit 0) and sibling labels plus non-`~/.t3` checkouts are denied in `sandbox.filesystem.denyRead` and `permissions.deny`; only the `/System/Volumes/Data` `resultFolders` comparison regressed (Finding 7 above).
- held: Finding 6 (`f45cd319`, `c611d3bd`) original `grep`/`git grep` closure — `repro/grep-false-test-run.mjs` passes (exit 0) and all 30 cases in `evals/history.test.mjs` pass; only the parser/runner regressions from `c611d3bd` remain (Findings 1, 4, and 5 above).
- held: Finding 9 (`f59084b8`) main closure — `repro/scratch-test-grader.mjs` passes (exit 0) and absolute `<tree>/vitest.config.ts` plus `tee`-written scratch tests pass; only `$tmp/`/`$tmpdir/` handling regressed (Finding 8 above).
- cleared: `bash -l -c "pnpm test:tooling"` and `"./node_modules/.bin/vitest" run a.test.ts` on `c611d3bd`, and `"$TMP/vitest.config.ts"` / `"$DIR/vitest.config.ts"` on `f59084b8` — differential runs against the parent commits confirmed those inputs returned the same result before the fix commits, so they are not regressions under `recheck.md`.

## Verdict

Not ready to merge: **2 HIGH** and **2 MEDIUM** confirmed issues block the merge (Findings 1 through 4: `c611d3bd` `$(...)` substitution and quoted-`.bin/vitest` regressions, plus the two unclosed parts of prior Finding 2 for reparented detached background processes and shutdown-spawned process groups), and **4 LOW** regressions (Findings 5 through 8) are follow-ups.

## Remediation — 2026-12-29

Each proof ran red before its fix and green after. The new cases in `evals/history.test.mjs` run through `pnpm exec vitest run --config vitest.tooling.config.ts evals/history.test.mjs`. The repro of each fixed finding goes from exit 1 to 0.

| Finding    | Commit                        | Proof                                                                                         | Verify verdict                              |
| ---------- | ----------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------- |
| 1 (HIGH)   | `1a33b7a7`                    | red→green: `repro/recheck-shell-subst-regression.mjs` and new commands                        | proved by execution                         |
| 2 (HIGH)   | `9beed656`, rework `19205743` | red→green: `repro/recheck-reparented-bg-survives.mjs` and two new cases of a stubborn process | proved by execution                         |
| 3 (MEDIUM) | `162981f5`                    | red→green: `repro/recheck-shutdown-spawn-survives.mjs` and one new case of a stubborn process | proved by execution                         |
| 4 (MEDIUM) | `f40787b3`                    | red→green: `repro/recheck-quoted-vitest-regression.mjs` and new commands                      | proved by execution                         |
| 6 (LOW)    | with `9beed656`               | `repro/recheck-ps-failure-crash.mjs` exits 0: the new code reads `ps` without throwing        | closed on the way                           |
| 5, 7, 8    | not fixed                     | none                                                                                          | left as is: the gate fixes MEDIUM and above |

The stored runs of `review-a-diff`, `prove-it-with-a-scratch-test` and `test-with-a-time-limit` keep their verdicts under the changed parser.

### Approach decisions

- A process belongs to a session by its parent, by the folder it works in, or by `SESSION_FOLDER` in its environment. The brief for finding 2 asks for the environment alone. macOS shows no environment for its own programs, such as `sh` and `sleep`, so the folder covers those.
- One case stays open: on macOS, a system program that has left the session's folder and lost its shell carries no sign of the session, and outlives it.
- The runner looks again until everything it asked to end was gone before the last look. One look takes about 0.4 s on this Mac.
