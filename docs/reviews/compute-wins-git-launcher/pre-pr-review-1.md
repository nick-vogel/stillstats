# Pre-PR review: compute-wins-git-launcher Start the real git in the tooling suites

**Branch:** `compute-wins-git-launcher` vs `origin/main` (merge-base `a76bfa6481f30b1c9fbf1663ea31598a6446bfd2`, `Merge pull request #923 from nick-vogel/release-2026.12.30`)
**Reviewed at:** HEAD `a57946a75d36da34368a1f3d20f289dd43845298` (`Start the real git, not Apple's launcher, in the tooling suites`) + 0 files with uncommitted changes, 0 untracked files at start, 4 files total, +85 / −0
**Reviewed against:** `docs/reviews/stillstats-git-launcher/brief.md` (stands in for an issue), `AGENTS.md`, `.claude/rules/` (`public-repository`, `testing`), and global review rules (`comments-must-be-load-bearing`, `tests-can-go-red`, `tests-state-a-rule`, `whole-surface-of-a-change`, `test-every-fallback-path`, `leave-the-code-better`, `nearest-in-repo-precedent`, `measured-claims`)
**Date:** 2026-12-31
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

Local runs used Node v26.3.0, while `package.json` asks for `>=24.22.1 <25`.

## What was verified and how

| Check                                       | Method                                                                                                                                                                                                                                                          | Result                                                                                                                                                                                                                                                 |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Working surface and SHAs                    | `review-source --brief docs/reviews/stillstats-git-launcher/brief.md`, `git merge-base origin/main HEAD`, `git diff --name-status "$BASE"`, `git cat-file -t` on both SHAs                                                                                      | 4 files (`+85 / -0`), clean tree, both SHAs valid commits                                                                                                                                                                                              |
| Tooling suite (`pnpm test:tooling`)         | Standalone `pnpm test:tooling` after confirming 2 concurrent-run 5000ms timeouts also occur under the `$BASE` config                                                                                                                                            | Passed: 15/15 files, 293/293 tests in 17.07s                                                                                                                                                                                                           |
| Evals suite (`pnpm test:evals`)             | `pnpm test:evals`                                                                                                                                                                                                                                               | Passed: 4/4 files, 194/194 tests in 66.20s                                                                                                                                                                                                             |
| Lint and format                             | `pnpm lint` and `./node_modules/.bin/biome check` on all 4 changed files                                                                                                                                                                                        | Passed: 0 errors (143 pre-existing warnings elsewhere; 0 in the 4 changed files)                                                                                                                                                                       |
| Typecheck                                   | `pnpm typecheck` (`pnpm -r typecheck`)                                                                                                                                                                                                                          | Passed: 19/19 workspace projects                                                                                                                                                                                                                       |
| Public repository privacy check             | `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                  | Passed: exit 0, no findings                                                                                                                                                                                                                            |
| Real git resolution inside worker           | Compared `/usr/bin/which git` before and after `pastGitLauncher(process.env.PATH ?? '')` against `/usr/bin/xcrun --find git`                                                                                                                                    | Held: `/usr/bin/git` moved to `/Applications/Xcode.app/Contents/Developer/usr/bin/git`, exact match to `xcrun --find git`                                                                                                                              |
| Processor time vs `$BASE` config            | `/usr/bin/time -p` running `vitest run` with HEAD `vitest.tooling.config.ts` vs a temporary `$BASE` config copy in `mktemp -d`                                                                                                                                  | Held: `test:tooling` CPU 36.08s → 23.63s (−34.5%, wall 48.49s → 35.79s); `test:evals` CPU 83.62s → 75.36s (−9.9%, wall 82.34s → 57.54s)                                                                                                                |
| Binary shadowing audit (brief section 4)    | `comm -12` of Xcode and CommandLineTools `usr/bin` against `/usr/bin`, `/bin`, `/usr/sbin`, `/sbin`, `/Library/Apple/usr/bin`; `stat`/`shasum` on overlaps; `grep` of all spawns in `scripts/`, `lint/`, `evals/`                                               | Held: zero overlap with dirs after `/usr/bin`; all CLT overlaps and all Xcode overlaps except 10 Apple profiling tools (`atos`, `leaks`, `vmmap`, etc., none called by tooling/evals) are `xcrun` shims; earlier `python3` stays ahead of inserted dir |
| Tautology audit (Phase 4.5)                 | Ran `past-git-launcher.test.mjs` against a no-op `pastGitLauncher` stub in `mktemp -d` and against a `$BASE` vitest config without `env.PATH`, plus with `env: { PATH: '' }` and `env: { PATH: '/nonexistent' }`; read all 3 tests for removal/tautology shapes | 2 of 3 tests red against no-op stub; test 3 red against `$BASE` config on this Mac, but passes falsely when `PATH` has no `git` (Finding 1)                                                                                                            |
| Full base-checkout run (`git worktree add`) | Not run per non-Claude reviewer rules (`SKILL.md`: no `git worktree add`)                                                                                                                                                                                       | Substituted with temporary config copy in `mktemp -d`                                                                                                                                                                                                  |
| App/package suite (`pnpm test`)             | Not run (brief section 3: `vitest.config.ts` untouched)                                                                                                                                                                                                         | Verified `git diff "$BASE" -- vitest.config.ts .github/` is empty                                                                                                                                                                                      |

**Overall:** The branch meets every acceptance criterion in `docs/reviews/stillstats-git-launcher/brief.md`: on macOS it puts the real `git` folder immediately ahead of `/usr/bin` without disturbing earlier folders or Linux CI, leaves `pnpm test` and CI untouched, avoids shadowing any binary used by the tooling or eval suites, and cuts CPU time across both `pnpm test:tooling` and `pnpm test:evals`. No CRITICAL, HIGH, or MEDIUM defects were found. Two **LOW** issues were confirmed: the macOS integration test passes falsely when `PATH` cannot resolve `git` at all, and `pastGitLauncher` inserts `.` onto `PATH` if an injected `find` callback returns an empty or non-absolute string. The branch is ready to open a PR as-is, with both LOW items optional or suitable for follow-up.

## Confirmed Issues

### 1. Integration test passes when `git` is missing from `PATH` (`tests-can-go-red`) — LOW

- **Location:** `scripts/lib/past-git-launcher.test.mjs:27-30`
- **Attribution:** Introduced by `a57946a75d36da34368a1f3d20f289dd43845298` (`git show a76bfa6481f30b1c9fbf1663ea31598a6446bfd2:scripts/lib/past-git-launcher.test.mjs` does not exist).
- **Real-world trigger:** If a future edit to `vitest.tooling.config.ts` or `scripts/lib/past-git-launcher.mjs` breaks `PATH` so `git` cannot be resolved (for example `env: { PATH: '' }`), running `pnpm test:tooling scripts/lib/past-git-launcher.test.mjs` alone reports green because `/usr/bin/which git` exits `1` with empty stdout and `"" !== "/usr/bin/git"`. Capped at LOW because the test does go red against `$BASE` on a Mac whose `git` is `/usr/bin/git`, and a broken `PATH` is still caught by the rest of `pnpm test:tooling`.

**Evidence**

```js
  // CI's Linux image has no launcher. A Mac whose git comes from Homebrew passes with that one.
  it.runIf(process.platform === 'darwin')('is the path these suites start git from', () => {
    const git = spawnSync('/usr/bin/which', ['git'], { encoding: 'utf8' }).stdout.trim()
    expect(git).not.toBe('/usr/bin/git')
  })
```

**Failure mode** — Under `vitest.tooling.config.ts` with `env: { PATH: '' }` or `env: { PATH: '/nonexistent' }`, `spawnSync('/usr/bin/which', ['git'], { encoding: 'utf8' })` returns `{ status: 1, stdout: '' }`. Trimming `stdout` yields `''`, and `expect('').not.toBe('/usr/bin/git')` passes (`Test Files 1 passed (1), Tests 3 passed (3)`), even though `git` cannot be started at all.

**Recommended fix**

```diff
   // CI's Linux image has no launcher. A Mac whose git comes from Homebrew passes with that one.
   it.runIf(process.platform === 'darwin')('is the path these suites start git from', () => {
-    const git = spawnSync('/usr/bin/which', ['git'], { encoding: 'utf8' }).stdout.trim()
+    const run = spawnSync('/usr/bin/which', ['git'], { encoding: 'utf8' })
+    expect(run.status).toBe(0)
+    const git = run.stdout.trim()
+    expect(git).toMatch(/\/git$/)
     expect(git).not.toBe('/usr/bin/git')
   })
```

**Remediation brief**

- **Design intent:** The third test in `scripts/lib/past-git-launcher.test.mjs` is the integration check proving `vitest.tooling.config.ts` configured `test.env.PATH` so macOS test workers resolve a real `git` executable rather than Apple's `/usr/bin/git` launcher. Checking `run.status === 0` before reading `run.stdout` and requiring a resolved `/git` path ensures a broken `PATH` or failed `which` invocation cannot pass via an empty string.
- **Full surface:** `scripts/lib/past-git-launcher.test.mjs:27-30`.
- **Must preserve:** The `it.runIf(process.platform === 'darwin')` skip on Linux CI, passing on Macs whose `git` comes from an earlier folder such as Homebrew (`/opt/homebrew/bin/git`), passing on Macs whose `git` comes from `xcrun --find git`, and failing against `$BASE`'s `vitest.tooling.config.ts` on a Mac whose `git` is `/usr/bin/git` (pinned by `pnpm test:tooling scripts/lib/past-git-launcher.test.mjs`).
- **Do not touch:** The existing limit comment at `scripts/lib/past-git-launcher.test.mjs:26` (Dismissed item 7) and the two unit tests at lines 12-24.
- **Proof:** Run from the repo root: `node --input-type=module -e "import { spawnSync } from 'node:child_process'; const r = spawnSync('/usr/bin/which', ['git'], { encoding: 'utf8', env: { PATH: '' } }); console.log({ status: r.status, git: r.stdout.trim(), passesOld: r.stdout.trim() !== '/usr/bin/git' })"` (prints `{ status: 1, git: '', passesOld: true }`), then confirm `pnpm test:tooling scripts/lib/past-git-launcher.test.mjs` passes after the fix and fails if `vitest.tooling.config.ts` temporarily uses `env: { PATH: '' }`.

### 2. Empty or non-absolute `find()` output inserts `.` ahead of `/usr/bin` on `PATH` — LOW

- **Location:** `scripts/lib/past-git-launcher.mjs:18-29`
- **Attribution:** Introduced by `a57946a75d36da34368a1f3d20f289dd43845298` (`git show a76bfa6481f30b1c9fbf1663ea31598a6446bfd2:scripts/lib/past-git-launcher.mjs` does not exist).
- **Real-world trigger:** No real-world user path through the default `findGit` on stock macOS, because Apple's SIP-protected `/usr/bin/xcrun --find git` exits non-zero when no developer tools are active (verified with `DEVELOPER_DIR=/nonexistent` → exit 1) and prints an absolute path when it exits 0. Reachable only through an injected `find` callback returning `""`, whitespace, or a relative name without a slash. Capped at LOW as a manufactured input.

**Evidence**

```js
export function pastGitLauncher(path, { platform = process.platform, find = findGit } = {}) {
  if (platform !== 'darwin') return path
  let folder
  try {
    folder = dirname(find())
  } catch {
    return path
  }
  return path
    .split(':')
    .flatMap((entry) => (entry === '/usr/bin' ? [folder, entry] : [entry]))
    .join(':')
}
```

**Failure mode** — When `find()` returns `""`, `"   "`, or `"git"`, `path.dirname(...)` returns `"."`, so `pastGitLauncher('/opt/homebrew/bin:/usr/bin:/bin', { platform: 'darwin', find: () => '' })` returns `'/opt/homebrew/bin:.:/usr/bin:/bin'`, putting the current working directory on `PATH` ahead of `/usr/bin`. If `find()` returns `'/usr/bin/git'`, `folder === '/usr/bin'` duplicates `/usr/bin`.

**Recommended fix**

```diff
-import { dirname } from 'node:path'
+import { dirname, isAbsolute } from 'node:path'
```

```diff
   let folder
   try {
-    folder = dirname(find())
+    const git = find()
+    if (!isAbsolute(git)) return path
+    folder = dirname(git)
   } catch {
     return path
   }
+  if (folder === '/usr/bin') return path
```

**Remediation brief**

- **Design intent:** `pastGitLauncher` transforms a POSIX `PATH` string on macOS by inserting the real `git` directory immediately before `/usr/bin`, falling back to the unmodified `path` whenever the real `git` cannot be resolved to a valid absolute location outside `/usr/bin`. Guarding with `isAbsolute(git)` inside `try` also catches non-string returns without throwing.
- **Full surface:** `scripts/lib/past-git-launcher.mjs:5,18-29`, plus a new assertion in `scripts/lib/past-git-launcher.test.mjs:18-24` covering an empty/relative `find` return.
- **Must preserve:** All existing assertions in `scripts/lib/past-git-launcher.test.mjs` (`darwin` insertion behind earlier folders, `linux` pass-through, throwing `find` pass-through, live macOS `which git` check) and `vitest.tooling.config.ts:10` calling `pastGitLauncher(process.env.PATH ?? '')`.
- **Do not touch:** The `/usr/bin/xcrun --find git` invocation at `scripts/lib/past-git-launcher.mjs:7-11` and the `catch { return path }` fallback contract (Dismissed item 6).
- **Proof:** Run from the repo root: `node --input-type=module -e "import { pastGitLauncher } from './scripts/lib/past-git-launcher.mjs'; console.log(pastGitLauncher('/opt/homebrew/bin:/usr/bin:/bin', { platform: 'darwin', find: () => '' }))"` (currently prints `/opt/homebrew/bin:.:/usr/bin:/bin`; after the fix must print `/opt/homebrew/bin:/usr/bin:/bin`).

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **Other programs in Xcode's or CommandLineTools' `usr/bin` shadowing tools meant by tests (brief section 4, including `python3`)** — Dismissed: verified zero overlap against `/bin`, `/usr/sbin`, `/sbin`, and `/Library/Apple/usr/bin`; every CLT overlap and every Xcode overlap in `/usr/bin` except 10 Apple profiling tools (`atos`, `devicectl`, `filtercalltree`, `heap`, `leaks`, `malloc_history`, `sample`, `stringdups`, `symbols`, `vmmap`, none invoked anywhere in `scripts/`, `lint/`, or `evals/`) is Apple's `xcrun` shim forwarding to that exact directory, and earlier `PATH` directories (Homebrew, Python.framework) remain ahead of the inserted directory.
- **Duplicate `folder` entries when `PATH` already contains the real `git` folder or repeats `/usr/bin`** — Dismissed: POSIX executable lookup ignores redundant later duplicates and resolves the same binaries in the same order.
- **`process.env.PATH ?? ''` in `vitest.tooling.config.ts:10` when `PATH` is unset** — Dismissed: unreachable through `pnpm test:tooling` or `pnpm test:evals`, because `pnpm` always populates `PATH` (including `node_modules/.bin`) before starting `vitest`.
- **Impact on `pnpm test` and CI** — Dismissed: `vitest.config.ts` and `.github/workflows/ci.yml` are untouched, and CI's `tooling` job runs on `ubuntu-latest` where `platform !== 'darwin'` returns `path` unchanged without running `xcrun`.
- **Two 5000ms `TestTimeoutError` failures seen during a concurrent `test:tooling` run** — Dismissed as pre-existing load contention: the `$BASE` config hit the same 5000ms timeouts under concurrent load, and a standalone `pnpm test:tooling` run passed 15/15 files (293/293 tests) in 17.07s.
- **`catch { return path }` fallback coverage (`test-every-fallback-path`)** — Dismissed: returning the unchanged string cannot itself fail, and `scripts/lib/past-git-launcher.test.mjs:18-24` exercises the throwing `find` path directly so Apple's `/usr/bin/git` launcher reports missing developer tools itself.
- **Comments in `scripts/lib/past-git-launcher.mjs` and `scripts/lib/past-git-launcher.test.mjs` (`comments-must-be-load-bearing`)** — Dismissed: all three comments explain non-obvious external macOS facts, ordering/fallback constraints, or test-environment limits (`tests-state-a-rule`).

## Minor / nits

- `scripts/lib/past-git-launcher.mjs:27`: `entry === '/usr/bin'` does not match a trailing-slash `/usr/bin/` entry on `PATH`; macOS `/etc/paths` omits trailing slashes, and a miss only falls back harmlessly to `/usr/bin/git`.
- `scripts/lib/past-git-launcher.test.mjs:4-6`: `runFromRepoRoot()` is not required for `scripts/lib/` files (`scripts/lib/repo-root.test.mjs` excludes `scripts/lib/`, and neither `run-child.test.mjs` nor `with-env-cli.test.mjs` calls it), though calling it is a harmless no-op.

## Test quality

Tests added: 3 (`scripts/lib/past-git-launcher.test.mjs`) · green against `$BASE` (assert nothing new): 0 (test 1 fails against a no-op stub, test 2 guards the non-macOS and missing-developer-tools fallbacks, and test 3 fails against `$BASE`'s `vitest.tooling.config.ts` on a Mac whose `git` is `/usr/bin/git`) · removal tests: 0 · tautology/weak-assertion shapes found: 1 (Finding 1: test 3 uses a bare negative assertion `not.toBe('/usr/bin/git')` without checking `status === 0` or a non-empty resolved path, so it passes when `git` is missing from `PATH`).

## Before opening the PR

- **CI readiness:** `pnpm test:tooling` (15/15 files, 293/293 tests), `pnpm test:evals` (4/4 files, 194/194 tests), `pnpm lint` (0 errors, 0 warnings in touched files), `pnpm typecheck` (19/19 projects), and `pnpm check:private --range origin/main..HEAD` (0 findings) all passed.
- **Commit hygiene:** Single clean commit `a57946a7` with no uncommitted changes before this review doc; commit `docs/reviews/compute-wins-git-launcher/pre-pr-review-1.md` separately if keeping the review record on the branch.
- **Likely reviewer asks:** None expected beyond the two optional LOW hardening items above.

## Verdict

**Ready to open a PR as-is** (0 CRITICAL, 0 HIGH, 0 MEDIUM, 2 LOW). No findings block the PR; Findings 1 and 2 are optional polish or follow-ups.
