# Pre-PR review: stillstats#148 Stop headless Chrome when its script is killed (adversarial)

**Branch:** `stillstats-148-headless-chrome` vs `origin/main` (merge-base `2c3b558a200b042a94bc00a011e8617e05f25201`, Merge pull request #763 from nick-vogel/stillstats-758-upgrade-width)
**Reviewed at:** HEAD `6911eea264949b649e0766b0459ae95150b5a5f3` (`stillstats#148 pre-PR review 1`), 0 uncommitted changes, 6 files total, +297 / −98 (5 code and test files reviewed; `docs/reviews/stillstats-148/pre-pr-review-1.md` skipped per adversarial pass rules)
**Reviewed against:** [stillstats#148](https://github.com/nick-vogel/stillstats/issues/148), `AGENTS.md`, and `.claude/rules/`
**Date:** 2026-12-27
**Reviewer:** Gemini Neon (high), adversarial pass

## What was verified and how

| Check                                                                    | Method                                                                                                                                                                                                                     | Result                                                                                                                                                                                                        |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Surface and SHA verification                                             | Checked `git status --porcelain`, `git diff --name-status` against merge-base `2c3b558a`, and `git cat-file -t` on cited SHAs.                                                                                             | Clean tree at `6911eea2`; 5 code/test files changed (+231 / −98 excluding prior review doc).                                                                                                                  |
| Typecheck, lint, and publication                                         | Ran `pnpm --filter @creator-analytics/site typecheck`, `tsc --noEmit` with `--types node` on `scripts/benchmark-first-data.ts`, `pnpm exec biome check` on changed files, and `pnpm check:private --range 2c3b558a..HEAD`. | All passed (Biome reported only 4 pre-existing warnings and 1 info in untouched lines of `apps/site/test/screenshot/browser-walk.ts`).                                                                        |
| Branch test suite                                                        | Ran `apps/site/test/screenshot/*.test.ts` (including `headless-chrome.test.ts` and `take-screenshot.test.ts`) via a narrowed Vitest config with `globalSetup` omitted (no Postgres).                                       | 5/5 test files under `apps/site/test/screenshot/` passed (32 tests, including all 5 in `headless-chrome.test.ts`).                                                                                            |
| Signal cleanup with real Chrome (SIGTERM, SIGINT, SIGHUP, via `pnpm`)    | Spawned child scripts running real Google Chrome (and via `pnpm` script wrapper), waited for `browserSocketUrl`, sent `SIGTERM` / `SIGINT` / `SIGHUP`, and inspected `ps` and the profile dir.                             | Held. Exit 143, 0 leftover Chrome or helper processes, profile dir deleted.                                                                                                                                   |
| Active load and rapid startup `SIGTERM` with real Chrome                 | Navigated real Chrome to a local server writing canvas, `localStorage`, and `IndexedDB`, and sent `SIGTERM` mid-load (5 trials) and 0–90 ms after launch (10 trials).                                                      | Held. 0 surviving Chrome/helper processes, 0 leftover profile dirs, 0 `rmSync` errors across all 15 trials.                                                                                                   |
| `SIGKILL` orphan cleanup with real Chrome                                | Killed parent scripts with `SIGKILL` while idle (1 trial) and under active page load (3 trials), then ran a second `launchChrome` with the same prefix.                                                                    | Held. Orphaned Chrome and all helpers stopped and old profile dirs deleted.                                                                                                                                   |
| Spaces in `TMPDIR` + `SIGKILL` cleanup                                   | Set `TMPDIR` to a directory containing spaces, launched real Chrome, `SIGKILL`ed the parent, and ran a second `launchChrome`.                                                                                              | Held. `clearLeftChromes` matched the spaced path, stopped Chrome, and removed the profile dir.                                                                                                                |
| `scripts/benchmark-first-data.ts` CDP flow                               | Executed `launchChrome('stillstats-bench-chrome-', { flags: ['--disable-gpu', '--no-sandbox'] })`, `browserSocketUrl`, `/json/list` page lookup, `WebSocket` open, and `close()` against real Chrome.                      | Held. Page target found, WebSocket opened, and `close()` cleaned up process and profile.                                                                                                                      |
| `mkdtemp` suffix charset vs regex                                        | Generated 2,000 temp dirs via `mkdtemp` and tested each 6-character suffix against `/^[A-Za-z0-9]{6}$/`.                                                                                                                   | Held. 0/2,000 suffixes fell outside `[A-Za-z0-9]{6}`.                                                                                                                                                         |
| Dual launch on `SIGTERM`, uncaught exception, and double `close()`       | Ran two concurrent `launchChrome` calls in one process and sent `SIGTERM`, threw an uncaught exception after launch, and called `chrome.close()` twice.                                                                    | Held. All Chrome processes and profiles cleaned up; double `close()` was idempotent.                                                                                                                          |
| Missing or immediately-exiting executable                                | Called `launchChrome` + `browserSocketUrl` with `/nonexistent/chrome-binary` and `/usr/bin/false`.                                                                                                                         | Held. Both rejected cleanly after 10 s via `browserSocketUrl` with no leaked process or profile (minor diagnostic trade-off vs `$BASE` in `scripts/benchmark-first-data.ts`, not a leak or wrong result).     |
| Regex metacharacters in `prefix`                                         | Inspected `apps/site/test/screenshot/headless-chrome.ts:45-47` and all callers via `git grep`.                                                                                                                             | Cleared. JSDoc restricts `prefix` to letters, digits, and hyphens, and all callers obey it.                                                                                                                   |
| Coverage of repo Chrome launchers                                        | Inspected all `git grep` matches for Chrome launchers against `stillstats#148` scope.                                                                                                                                      | Cleared. Both scripts under `apps/site/test/` and `scripts/benchmark-first-data.ts` use `headless-chrome.ts`; `apps/extension/test/screenshot/chrome.ts` is outside scope and uses `--remote-debugging-pipe`. |
| Unrelated `PPID=1` process matched across spaces by `profileOf`          | Spawned an orphaned `PPID=1` process with `--user-data-dir=/tmp/unrelated-chrome-profile` and a second arg `/tmp/<prefix>AbCd12`, then called `launchChrome(prefix)`.                                                      | **Broke (LOW).** `clearLeftChromes` matched across the space and `SIGKILL`ed the unrelated process (`repro/clear-unrelated-process.mjs`).                                                                     |
| `rmSync` error in first `stop()` aborts second Chrome's `'exit'` cleanup | Launched two Chromes in one process, made a subdir in the first profile `0o500` so `rmSync` threw, and sent `SIGTERM`.                                                                                                     | **Broke (LOW).** Uncaught `ENOTEMPTY` in the first `stop()` aborted `'exit'` dispatch, leaving the second Chrome running as an orphan and its profile intact (`repro/exit-rmsync-skips-second-chrome.mjs`).   |
| `parent !== '1'` under Linux subreaper and PID-1 container               | Ran `launchChrome` in Docker `node:24` under a non-PID-1 `PR_SET_CHILD_SUBREAPER` process (as under `systemd --user`) and directly as PID 1 with two calls.                                                                | **Broke (LOW).** Subreaper orphan (`PPID=7`) was never cleared; PID-1 second launch killed its own live Chrome (`repro/clear-subreaper-and-pid1.mjs`).                                                        |

**Overall:** The core goal of `stillstats#148` holds solidly under real Google Chrome on macOS and on Linux CI: `SIGTERM`, `SIGINT`, `SIGHUP`, `pnpm`-forwarded `SIGTERM`, uncaught exceptions, active-load kills, and `SIGKILL` recovery all stop Chrome and remove its profile directory cleanly. Three edge-case breaks were proved in `apps/site/test/screenshot/headless-chrome.ts`, all rated **LOW** follow-ups because none has a plausible merge-blocking failure path in the current scripts on macOS or GitHub Actions CI.

## Confirmed Issues

### 1. `clearLeftChromes` regex crosses argument boundaries and kills unrelated `PPID=1` processes — LOW

- **Location:** `apps/site/test/screenshot/headless-chrome.ts:29`
- **Attribution:** Introduced by this branch (`6cd09d56`, `stillstats#148 stop headless Chrome when its script is killed`; `git show 2c3b558a:apps/site/test/screenshot/headless-chrome.ts` does not exist).
- **Real-world trigger:** LOW, capped: no writer in this repository produces a `PPID=1` process carrying an unrelated `--user-data-dir=/...` followed by a separate argument ending in `/<prefix>[A-Za-z0-9]{6}`. It would require a detached or orphaned external process (such as another Chrome profile) whose command line happens to include a later flag, path, or URL matching `/${prefix}[A-Za-z0-9]{6}`.

**Evidence** — `apps/site/test/screenshot/headless-chrome.ts:28-35`:

```ts
  // `mkdtemp` ends a profile's name with six letters and digits.
  const profileOf = new RegExp(` --user-data-dir=(/.*?/${prefix}[A-Za-z0-9]{6})(?: |$)`)
  for (const line of stdout.split('\n')) {
    const [pid, parent] = line.trim().split(/\s+/, 2)
    const profile = profileOf.exec(line)?.[1]
    if (parent !== '1' || profile === undefined) continue
    try {
      process.kill(Number(pid), 'SIGKILL')
```

**Failure mode** — When `ps -axww -o pid=,ppid=,command=` lists an orphaned (`PPID=1`) process with `--user-data-dir=/tmp/unrelated-chrome-profile /tmp/<prefix>AbCd12`, `.*?` matches across the space separating the two arguments, captures `/tmp/unrelated-chrome-profile /tmp/<prefix>AbCd12`, and sends `SIGKILL` to that unrelated process. Proved by executing `node docs/reviews/stillstats-148/repro/clear-unrelated-process.mjs`, which exited 1 after PID 29144 was killed.

**Recommended fix** — Escape `prefix` and prevent the captured path from crossing flag boundaries (` --`), separate absolute path arguments (` /`), or URL schemes (`[a-z]+://`):

```diff
-  const profileOf = new RegExp(` --user-data-dir=(/.*?/${prefix}[A-Za-z0-9]{6})(?: |$)`)
+  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
+  const profileOf = new RegExp(
+    ` --user-data-dir=(/(?:(?!(?: --| /|[a-z]+://)).)*?/${escapedPrefix}[A-Za-z0-9]{6})(?: |$)`,
+  )
```

**Remediation brief**

- **Design intent:** `clearLeftChromes(prefix)` scans `ps` output for orphaned headless Chrome instances launched with a `mkdtemp` profile directory under `prefix`, kills them, and removes only their own `--user-data-dir` profile directory. Because `ps` flattens argument NUL separators to spaces, the pattern must still allow spaces inside `TMPDIR` while refusing to bridge from an unrelated `--user-data-dir=` into a later argument. If a temporary directory's own name ever contained ` --`, ` /`, or `scheme://`, it would not match; no standard temporary folder uses those sequences, and normal `exit`/signal cleanup remains the primary backstop.
- **Full surface:** `apps/site/test/screenshot/headless-chrome.ts:29` and unit coverage in `apps/site/test/screenshot/headless-chrome.test.ts`.
- **Must preserve:** Matching profile paths in `TMPDIR` directories containing spaces (e.g. `/var/folders/.../my temp dir/browser-walk-AbCd12`), matching commands ending in ` about:blank` or followed by ` --no-first-run`, and all 5 existing tests in `apps/site/test/screenshot/headless-chrome.test.ts`. Do not replace `.*?` with `\S*`, which would break `TMPDIR` paths containing spaces.
- **Do not touch:** The `[A-Za-z0-9]{6}` suffix class (verified across 2,000 `mkdtemp` calls) and the `ESRCH` guard on `process.kill`.
- **Proof:** `node docs/reviews/stillstats-148/repro/clear-unrelated-process.mjs` (fails with exit 1 now; must exit 0 after the fix).

### 2. Uncaught `rmSync` error in `stop()` aborts remaining `'exit'` listeners, leaving a second Chrome running — LOW

- **Location:** `apps/site/test/screenshot/headless-chrome.ts:15-16,40,56-59`
- **Attribution:** Introduced by this branch (`6cd09d56`, `stillstats#148 stop headless Chrome when its script is killed`).
- **Real-world trigger:** LOW, capped: all three current callers (`apps/site/test/screenshot/browser-walk.ts`, `apps/site/test/screenshot/take-screenshot.ts`, and `scripts/benchmark-first-data.ts`) launch only one Chrome per process, and triggering `rmSync` failure required a `chmod 0o500` subdirectory (15/15 active-load and rapid `SIGTERM` trials with real Chrome deleted profiles cleanly). Upgrade to MEDIUM if a future script launches multiple Chromes concurrently in one process or if a profile write race triggers `ENOTEMPTY` after 5 retries.

**Evidence** — `apps/site/test/screenshot/headless-chrome.ts:15-16,56-63`:

```ts
const removeProfile = (profile: string) =>
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
...
  const stop = () => {
    chrome?.kill('SIGKILL')
    removeProfile(profile)
  }
  // An `exit` listener runs to its end before the process does, and only synchronous work counts.
  const onSignal = (signal: NodeJS.Signals) => process.exit(128 + constants.signals[signal])
  process.once('exit', stop)
```

**Failure mode** — When a process holds two open `launchChrome` handles (`c1`, `c2`) and `c1`'s profile directory fails `rmSync` during `process` `'exit'`, Node aborts `'exit'` event dispatch on the uncaught exception. `c2`'s `stop()` listener never runs, leaving `c2`'s Chrome alive (reparented to PID 1) and `c2`'s profile directory on disk. By symmetry, an unguarded `removeProfile(profile)` throw inside `clearLeftChromes` at line 40 aborts the loop before killing any remaining orphaned Chromes. Proved by executing `node docs/reviews/stillstats-148/repro/exit-rmsync-skips-second-chrome.mjs`, which exited 1 with `c2`'s fake Chrome still alive (`PPID=1`) and `p2` still present.

**Recommended fix** — Make `removeProfile` best-effort so a stuck temporary directory never aborts killing subsequent Chrome processes on exit or during orphan cleanup:

```diff
-const removeProfile = (profile: string) =>
-  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
+const removeProfile = (profile: string) => {
+  try {
+    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
+  } catch {
+    return
+  }
+}
```

**Remediation brief**

- **Design intent:** Stopping headless Chrome is the primary invariant of `stillstats#148` (a leftover profile folder in `tmpdir()` is harmless compared to a live Chrome process blocking desktop Chrome). Both `stop()` (called synchronously from `process` `'exit'` and `close()`) and `clearLeftChromes()` must never let a filesystem deletion error prevent killing remaining Chrome processes. If `rmSync` still fails after its 5 retries, the temporary directory remains in `tmpdir()` silently (matching the pre-branch `.catch(() => {})` in `scripts/benchmark-first-data.ts`), while every Chrome process still receives `SIGKILL`.
- **Full surface:** `apps/site/test/screenshot/headless-chrome.ts:15-16` (used by both `clearLeftChromes` at line 40 and `stop` at line 58) and regression coverage in `apps/site/test/screenshot/headless-chrome.test.ts`.
- **Must preserve:** Synchronous `chrome?.kill('SIGKILL')` followed by `rmSync(..., { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })`, exit code `128 + constants.signals[signal]` on `SIGHUP` / `SIGINT` / `SIGTERM`, and all 5 existing tests in `apps/site/test/screenshot/headless-chrome.test.ts`.
- **Do not touch:** The `process.once('exit', stop)` / `process.off('exit', stop)` lifecycle or the signal list `['SIGHUP', 'SIGINT', 'SIGTERM']`.
- **Proof:** `node docs/reviews/stillstats-148/repro/exit-rmsync-skips-second-chrome.mjs` (fails with exit 1 now; must exit 0 after the fix).

### 3. `clearLeftChromes` assumes orphaned Chromes always have `PPID=1`, breaking under Linux subreapers and PID-1 containers — LOW

- **Location:** `apps/site/test/screenshot/headless-chrome.ts:33`
- **Attribution:** Introduced by this branch (`6cd09d56`, `stillstats#148 stop headless Chrome when its script is killed`).
- **Real-world trigger:** On macOS (`launchd` is PID 1) and GitHub Actions `ubuntu-latest` (no user subreaper), orphans always have `PPID=1`. On a Linux desktop running `systemd --user` (which sets `PR_SET_CHILD_SUBREAPER` with a non-1 PID, default on Ubuntu Desktop, Fedora, and systemd-enabled WSL2), running `pnpm test` (`headless-chrome.test.ts` tests 4 and 5) or `scripts/benchmark-first-data.ts` after a `SIGKILL` fails because orphans are reparented to `systemd --user` rather than PID 1. Conversely, in a Linux container where Node runs as PID 1, a live Chrome has `PPID=1`, so a second `launchChrome` with the same prefix kills it. Rated LOW because primary development is on macOS and CI is `ubuntu-latest` (upgrade to MEDIUM if contributors run `pnpm test` or `scripts/benchmark-first-data.ts` on systemd Linux desktops or inside PID-1 containers).

**Evidence** — `apps/site/test/screenshot/headless-chrome.ts:30-35`:

```ts
  for (const line of stdout.split('\n')) {
    const [pid, parent] = line.trim().split(/\s+/, 2)
    const profile = profileOf.exec(line)?.[1]
    if (parent !== '1' || profile === undefined) continue
    try {
      process.kill(Number(pid), 'SIGKILL')
```

**Failure mode** — (1) Under a non-PID-1 Linux subreaper (`PR_SET_CHILD_SUBREAPER`, PID 7), a `SIGKILL`-orphaned Chrome is reparented to PID 7; `parent !== '1'` skips it, leaving both the orphan process and its profile directory behind (`orphanAlive: true, orphanDirExists: true, aliveCount: 2`). (2) When Node itself runs as PID 1 in a container, `c1 = await launchChrome(prefix)` spawns Chrome with `PPID=1`, and a second `launchChrome(prefix)` sees `parent === '1'` and kills `c1`'s live Chrome and deletes `c1.profile` (`c1Alive: false, c1DirExists: false`). Proved by executing `node docs/reviews/stillstats-148/repro/clear-subreaper-and-pid1.mjs`, which exited 1 on both halves.

**Recommended fix** — Write the launching script's PID to `join(profile, 'owner.pid')` before spawning Chrome, and treat a matching Chrome as orphaned when its recorded `owner.pid` differs from its current `PPID` (falling back to `parent === '1' && process.pid !== 1` when `owner.pid` is absent, such as a legacy run):

```diff
-import { rmSync } from 'node:fs'
-import { mkdtemp, readFile } from 'node:fs/promises'
+import { readFileSync, rmSync } from 'node:fs'
+import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
```
```diff
+function isOrphaned(parent: string, profile: string): boolean {
+  try {
+    const owner = readFileSync(join(profile, 'owner.pid'), 'utf8').trim()
+    if (owner) return parent !== owner
+  } catch {
+    return parent === '1' && process.pid !== 1
+  }
+  return parent === '1' && process.pid !== 1
+}
```
Apply `if (profile === undefined || !isOrphaned(parent, profile)) continue` at line 33 and `await writeFile(join(profile, 'owner.pid'), String(process.pid))` right after `mkdtemp` at line 54, before `spawn`.

**Remediation brief**

- **Design intent:** `clearLeftChromes(prefix)` must distinguish a Chrome whose owning script has died from a Chrome belonging to a still-running script (in another worktree or in the same process). Recording `process.pid` in `join(profile, 'owner.pid')` before `spawn` makes orphan detection independent of which PID the OS reparents orphans to (`1` on macOS/CI, a non-1 `systemd --user` PID on Linux desktops) and avoids false positives when the caller itself is PID 1 in a container. When `owner.pid` is missing or unreadable (e.g. a Chrome left by an older or one-off script as in `stillstats#148`), falling back to `parent === '1' && process.pid !== 1` preserves legacy cleanup on macOS and CI without killing a live Chrome in a PID-1 container. If someone deletes `owner.pid` while a Chrome is orphaned under a Linux subreaper, that single orphan would not be detected.
- **Full surface:** `apps/site/test/screenshot/headless-chrome.ts:5-6,33,54-55` and tests in `apps/site/test/screenshot/headless-chrome.test.ts`.
- **Must preserve:** Legacy orphan cleanup when `owner.pid` is absent (e.g. a one-off Chrome launched without `launchChrome`), leaving another live worktree script's Chrome untouched (`parent === owner`), `browserSocketUrl` reading only `DevToolsActivePort`, and all 5 existing tests in `apps/site/test/screenshot/headless-chrome.test.ts`. Note that the recommended diff must contain zero comment lines when applied.
- **Do not touch:** `browserSocketUrl`, the Chrome launch flags, or the three caller scripts (`browser-walk.ts`, `take-screenshot.ts`, `scripts/benchmark-first-data.ts`).
- **Proof:** `node docs/reviews/stillstats-148/repro/clear-subreaper-and-pid1.mjs` (requires Docker with the local `node:24` image; fails with exit 1 now and must exit 0 after the fix).

## Reviewed and Dismissed

- held: Real Google Chrome stopped and its profile directory disappeared on `SIGTERM`, `SIGINT`, `SIGHUP`, and `SIGTERM` forwarded through `pnpm`.
- held: Real Google Chrome actively rendering a canvas and writing `localStorage` and `IndexedDB` left zero surviving processes or profile directories across 5 mid-load `SIGTERM` trials and 10 rapid 0–90 ms `SIGTERM` trials.
- held: Real Google Chrome orphaned by `SIGKILL` both while idle and during active page load (3 trials) was cleared completely by the next `launchChrome`, with zero surviving helper processes or profile directories.
- held: Real Google Chrome launched with a `TMPDIR` containing spaces and orphaned by `SIGKILL` was killed and its profile directory removed by `clearLeftChromes`.
- held: `scripts/benchmark-first-data.ts`'s `openBenchmarkPage()` flow (`--headless`, `--disable-gpu`, `--no-sandbox`, `browserSocketUrl`, `/json/list`, page `WebSocket`, `close()`) worked end-to-end against real Google Chrome.
- held: 2,000 `mkdtemp` calls produced zero 6-character suffixes outside `[A-Za-z0-9]{6}`.
- held: Two concurrent `launchChrome` calls in one process both cleaned up on `SIGTERM`, an uncaught exception triggered `'exit'` cleanup, and calling `chrome.close()` twice was idempotent.
- held: Missing (`/nonexistent/chrome-binary`) and immediately exiting (`/usr/bin/false`) executables both rejected via `browserSocketUrl` after 10 s without leaking processes or profile directories.
- cleared: `apps/site/test/screenshot/headless-chrome.ts:45-47` documents that `prefix` contains only letters, digits, and hyphens, and all three callers (`browser-walk-`, `stillstats-screenshot-`, `stillstats-bench-chrome-`) satisfy that contract.
- cleared: `apps/extension/test/screenshot/chrome.ts:31` is outside `apps/site/test/` (the scope named in `stillstats#148`) and speaks CDP over `--remote-debugging-pipe` (fds 3 and 4); every Chrome script under `apps/site/test/` plus `scripts/benchmark-first-data.ts` uses `headless-chrome.ts`.

## Verdict

Ready to open PR with 3 LOW follow-ups (0 CRITICAL, 0 HIGH, 0 MEDIUM, 3 LOW). No merge blocker was proved; all three confirmed breaks are LOW edge cases in `apps/site/test/screenshot/headless-chrome.ts` and can ship as follow-up fixes.
