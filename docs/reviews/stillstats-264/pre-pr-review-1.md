# Pre-PR review: stillstats#264 pnpm flow names the branch flow an epic runs (adversarial)

**Branch:** `stillstats-264-pnpm-flow-names-branch` vs `origin/main` (merge-base `3b0c1979` Merge pull request #359 from nick-vogel/stillstats-261-eval-task-set)
**Reviewed at:** HEAD `f661beab` (`stillstats#264 review pass 2 finding 1: drop the copy test on the creator-analytics#1037 sentence in AGENTS.md`), clean working tree, 4 files total (`AGENTS.md`, `package.json`, `scripts/flow.mjs`, `scripts/flow.test.mjs`), +303 / −5
**Reviewed against:** `nick-vogel/stillstats#264`, parent epic `nick-vogel/stillstats#251` (User Stories 8–10, 19–20), PR #419 (`stillstats#264 pnpm flow names the branch flow an epic runs`), `AGENTS.md`, `.claude/rules/public-repository.md`, `~/.claude/docs/worktrees.md`, `~/.claude/skills/worktree-bootstrap/SKILL.md`
**Date:** 2026-12-12
**Reviewer:** Gemini 4 Neon (High), adversarial pass

## What was verified and how

| Check                                                                                                                       | Method                                                                                                                                                                                                                                                                                             | Result                      |
| --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| Setup: scripts test suite                                                                                                   | `pnpm exec vitest run scripts/` (includes `scripts/flow.test.mjs`, `scripts/lib/repo-root.test.mjs`, `scripts/claude-instruction-files.test.mjs`, `scripts/check-private-terms.test.mjs`)                                                                                                          | passed (9 files, 123 tests) |
| Setup: lint and formatting                                                                                                  | `pnpm exec biome check AGENTS.md package.json scripts/flow.mjs scripts/flow.test.mjs`                                                                                                                                                                                                              | passed (4 files, 0 issues)  |
| Setup: public repository private-terms check                                                                                | `pnpm check:private --range 3b0c19793d3f413f5263471c6d890cc7555079a3..HEAD` and `gh pr view 419` piped to `pnpm check:private --stdin`                                                                                                                                                             | passed                      |
| Attack 1: Real git remote whose name contains `/`                                                                           | Bare scratch git repo with `git remote add team/origin ...` and `refs/remotes/team/origin/stillstats-17-pro-tier` (`docs/reviews/stillstats-264/repro/slash-remote.mjs`)                                                                                                                           | broke: Finding 1            |
| Attack 2: `FLOW_BRANCH_LISTING` missing path, relative path from another cwd, and CRLF line endings                         | Executed `scripts/flow.mjs` with missing path, relative `./refs.txt` from a scratch cwd after `runFromRepoRoot()`, and CRLF / mixed CRLF+LF files (`docs/reviews/stillstats-264/repro/listing-edge-cases.mjs`)                                                                                     | broke: Finding 2            |
| Attack 3: Real git unusual refs and corrupt loose ref                                                                       | Bare scratch git repos testing non-ASCII slug (`stillstats-21-café-résumé`), hierarchical branch (`stillstats-22-foo/bar`), remote named `stillstats-23-foo` with `main`, `origin/HEAD` symref pointing to an epic branch, empty-slug branch (`stillstats-20-`), and a corrupt unrelated loose ref | held                        |
| Attack 4: Real git failure modes                                                                                            | Executed `scripts/flow.mjs` with `PATH=""` (`git` missing `ENOENT`), invalid `GIT_DIR` on normal epic and `creator-analytics#1037`, empty bare repo (0 commits, 0 refs), invalid `GIT_CONFIG_*` before `fatal:`, and `GIT_TRACE=1`                                                                 | held                        |
| Attack 5: CLI argument parsing edge inputs and `creator-analytics#1037` zero/multi-branch states                            | Executed `scripts/flow.mjs` against `""`, trailing `\n`, leading/trailing spaces, negative number, uppercase tracker, fullwidth Unicode digits, 30-digit number, `--`, `-`, and `creator-analytics#1037` with 0 and 2 matching branches                                                            | held                        |
| Attack 6: Concurrent invocations                                                                                            | Spawned 12 parallel `node scripts/flow.mjs` processes (6 `stillstats#17`, 6 `stillstats#251`) against a real bare git repository                                                                                                                                                                   | held                        |
| Attack 7: Caller contract, `pnpm flow` invocation, deleted cwd, and real-repo epics                                         | Executed `pnpm flow` / `pnpm --silent flow` against real epics (`stillstats#251`, `#244`, `#99`, `#17`, `creator-analytics#1037`, `#6`), verified `runFromRepoRoot()` from a deleted cwd, checked `git grep` across repo and `~/.claude/{skills,docs}/`                                            | held                        |
| Attack 8: Promise audit (`stillstats#264` ACs 1–3, `stillstats#251` User Stories 8–10, 19–20, `AGENTS.md` sentence mapping) | Line-by-line diff of `AGENTS.md` (`3b0c1979..HEAD`) against PR #419's carrier table, `scripts/flow.mjs`, `scripts/flow.test.mjs`, and `.claude/rules/public-repository.md`                                                                                                                         | cleared                     |
| Attack 9: Test quality and red-provability against `$BASE`                                                                  | Audited all 22 tests in `scripts/flow.test.mjs` against `$BASE` (`3b0c1979`) and `scripts/lib/repo-root.test.mjs`                                                                                                                                                                                  | cleared                     |

**Overall:** `pnpm flow` meets every acceptance criterion of `stillstats#264`: epic-branch detection, per-ticket detection, the `creator-analytics#1037` exception, malformed-reference exit 2 diagnostics, real-git ref reading, `runFromRepoRoot()` safety from a deleted cwd, and the `AGENTS.md` trim all hold with zero merge blockers. Two **LOW** edge-case breaks were proved by execution: a git remote whose name contains `/` causes `branchName` to leave part of the remote name on the branch and silently report `per-ticket` / `main`, and the test-injection variable `FLOW_BRANCH_LISTING` crashes with an unhandled `readFileSync` stack trace on missing or relative external-cwd paths and leaks `\r` on CRLF files. Neither has a plausible real-world user path in Stillstats today, so both are follow-ups rather than merge blockers.

## Confirmed Issues

### 1. Remote names containing `/` are misclassified as `per-ticket` / `main` — LOW

- **Location:** `scripts/flow.mjs:65-68`
- **Attribution:** introduced by this branch. `git show 3b0c1979:scripts/flow.mjs` reports the file did not exist on `$BASE`; `git log --oneline --reverse -S'refs\/remotes\/' 3b0c1979..HEAD -- scripts/flow.mjs` points to `391d6a80` (`stillstats#264 pnpm flow names the branch flow an epic runs`).
- **Real-world trigger:** only occurs if a checkout configures a git remote whose name contains `/` (for example `git remote add team/origin <url>`) and an epic branch exists exclusively under that remote (not locally and not on `origin` or `archive`). In Stillstats today, configured remotes are `origin` and `archive` (`git config --get-regexp '^remote\.'`), neither contains `/`, and post-2026-12-04 epics have no epic branch. **LOW, capped for no plausible user path (upgrade to MEDIUM if any clone configures a remote with `/` holding an active pre-2026-12-04 epic branch; check via `git remote | grep /`).**

**Evidence**

```js
// scripts/flow.mjs:65-68
const branchName = (refname) =>
  refname.startsWith('refs/heads/')
    ? refname.slice('refs/heads/'.length)
    : refname.replace(/^refs\/remotes\/[^/]+\//, '')
```

**Failure mode**

In a bare git repository with `git remote add team/origin https://example.invalid/repo.git` and `refs/remotes/team/origin/stillstats-17-pro-tier`, `git branch -a --list '*stillstats-17-*'` returns `remotes/team/origin/stillstats-17-pro-tier`, but `branchName` strips only `refs/remotes/team/`, yielding `origin/stillstats-17-pro-tier`, which fails `startsWith('stillstats-17-')`. Executing `node docs/reviews/stillstats-264/repro/slash-remote.mjs` against HEAD `f661beab` exits 0 from `scripts/flow.mjs` with `flow: per-ticket\nbase: main\n` instead of `flow: epic-branch\nbase: stillstats-17-pro-tier\n`.

**Recommended fix**

```diff
--- a/scripts/flow.mjs
+++ b/scripts/flow.mjs
@@ -44,28 +44,41 @@ const [, tracker, number] = match
 // A test injects the listing through FLOW_BRANCH_LISTING, the path of a file of full refnames, one per line,
 // in the format the git call below prints.
-const readListing = () => {
-  if (process.env.FLOW_BRANCH_LISTING) return readFileSync(process.env.FLOW_BRANCH_LISTING, 'utf8')
+const readBranches = () => {
+  if (process.env.FLOW_BRANCH_LISTING) {
+    return { listing: readFileSync(process.env.FLOW_BRANCH_LISTING, 'utf8'), remotes: [] }
+  }
   try {
-    return execFileSync(
-      'git',
-      ['for-each-ref', '--format=%(refname)', 'refs/heads', 'refs/remotes'],
-      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
-    )
+    const git = (args) =>
+      execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
+    const listing = git(['for-each-ref', '--format=%(refname)', 'refs/heads', 'refs/remotes'])
+    const remotes = git(['remote'])
+      .split('\n')
+      .filter(Boolean)
+      .sort((a, b) => b.length - a.length)
+    return { listing, remotes }
   } catch (error) {
     const firstLine =
       String(error.stderr ?? '')
         .trim()
         .split('\n')[0] || String(error.code)
     console.error(`flow: git cannot read the branches: ${firstLine}`)
     process.exit(1)
   }
 }
-const listing = readListing()
+const { listing, remotes } = readBranches()
 
-const branchName = (refname) =>
-  refname.startsWith('refs/heads/')
-    ? refname.slice('refs/heads/'.length)
-    : refname.replace(/^refs\/remotes\/[^/]+\//, '')
+const branchName = (refname) => {
+  if (refname.startsWith('refs/heads/')) return refname.slice('refs/heads/'.length)
+  if (refname.startsWith('refs/remotes/')) {
+    const rest = refname.slice('refs/remotes/'.length)
+    const remote = remotes.find((name) => rest.startsWith(`${name}/`))
+    return remote ? rest.slice(remote.length + 1) : refname.replace(/^refs\/remotes\/[^/]+\//, '')
+  }
+  return refname
+}
```

**Remediation brief**

- **Design intent:** `scripts/flow.mjs` strips `refs/heads/` or `refs/remotes/<remote>/` to recover the branch name without confusing nested branch namespaces (such as `refs/remotes/origin/t3/stillstats-17-foo`, whose branch name is `t3/stillstats-17-foo` and must not match `stillstats-17-`). Querying `git remote` and matching configured remote names longest-first distinguishes a slash inside a remote name from a slash inside a branch name; when no configured remote matches (such as injected `FLOW_BRANCH_LISTING` runs or scratch repos that populate `refs/remotes/origin/*` without `git remote add`), falling back to `refname.replace(/^refs\/remotes\/[^/]+\//, '')` keeps both injected listings and malformed single-segment `refs/remotes/<name>` refs behaving safely. If `git remote` itself fails, the shared `try/catch` surfaces the error and exits 1.
- **Full surface:** `scripts/flow.mjs:46-68` (no other module parses `refs/remotes/` for `pnpm flow`; `scripts/flow.mjs` has no exports). Add a test in `scripts/flow.test.mjs` covering a slash-named remote in a scratch bare repository and a `refs/remotes/origin/t3/stillstats-17-foo` non-match.
- **Must preserve:** All 22 existing tests in `scripts/flow.test.mjs` (especially the scratch bare-repo test at `scripts/flow.test.mjs:140-174` that creates `refs/remotes/origin/stillstats-18-remote-only` without `git remote add`, and all `FLOW_BRANCH_LISTING` tests), `runFromRepoRoot()` running before the first spawn (`scripts/lib/repo-root.test.mjs`), and excluding namespaced branches such as `t3/stillstats-17-foo`.
- **Do not touch:** `AGENTS.md`, `package.json`, and `scripts/flow.mjs:70-79` prefix matching for `refs/heads/` (Attack 3 held).
- **Proof:** `node docs/reviews/stillstats-264/repro/slash-remote.mjs` (fails on HEAD `f661beab` with `AssertionError: expected epic-branch for remote team/origin, got: "flow: per-ticket\nbase: main\n"`; must exit 0 after the fix, alongside `pnpm exec vitest run scripts/`).

### 2. `FLOW_BRANCH_LISTING` crashes unhandled on missing or external relative paths and leaks `\r` on CRLF files — LOW

- **Location:** `scripts/flow.mjs:20,46-47,73-74`
- **Attribution:** introduced by this branch. `git show 3b0c1979:scripts/flow.mjs` reports the file did not exist on `$BASE`; `git log --oneline --reverse -S'FLOW_BRANCH_LISTING' 3b0c1979..HEAD -- scripts/flow.mjs` points to `391d6a80` (`stillstats#264 pnpm flow names the branch flow an epic runs`).
- **Real-world trigger:** test-only injection hook (`FLOW_BRANCH_LISTING`), not documented for agents or end users. Its only caller (`scripts/flow.test.mjs:26-27`) writes LF-terminated lines to an absolute path in `os.tmpdir()`. Triggered only if a test or script passes a relative `FLOW_BRANCH_LISTING` from another directory, a missing/unreadable path, or a CRLF-formatted fixture. **LOW, capped for no real-world user path.**

**Evidence**

```js
// scripts/flow.mjs:20,46-47,73-74
runFromRepoRoot()
// ...
const readListing = () => {
  if (process.env.FLOW_BRANCH_LISTING) return readFileSync(process.env.FLOW_BRANCH_LISTING, 'utf8')
// ...
    listing
      .split('\n')
```

**Failure mode**

1. `FLOW_BRANCH_LISTING=/nonexistent` throws an unhandled `ENOENT` with a multi-line Node.js stack trace instead of exiting 1 with a single-line `flow:` diagnostic.
2. `FLOW_BRANCH_LISTING=./refs.txt` invoked from outside the repo root fails with `ENOENT` even when `./refs.txt` exists in the caller's cwd, because `runFromRepoRoot()` (`:20`) calls `process.chdir(REPO_ROOT)` before `readFileSync` runs.
3. A CRLF (`\r\n`) listing retains `\r` on every branch name: a CRLF-only file prints `base: stillstats-17-pro-tier\r\n`, and a mixed CRLF/LF file (`refs/heads/stillstats-17-pro-tier\r\n` + `refs/remotes/origin/stillstats-17-pro-tier\n`) fails deduplication and exits 1 reporting two epic branches (`stillstats-17-pro-tier\r, stillstats-17-pro-tier`).

All three fail in `node docs/reviews/stillstats-264/repro/listing-edge-cases.mjs` on HEAD `f661beab`.

**Recommended fix**

```diff
--- a/scripts/flow.mjs
+++ b/scripts/flow.mjs
@@ -14,9 +14,17 @@
 // 2 on a malformed reference.
 import { execFileSync } from 'node:child_process'
 import { readFileSync } from 'node:fs'
+import { resolve } from 'node:path'
 
 import { runFromRepoRoot } from './lib/repo-root.mjs'
 
+let listingPath
+if (process.env.FLOW_BRANCH_LISTING) {
+  try {
+    listingPath = resolve(process.env.FLOW_BRANCH_LISTING)
+  } catch {}
+}
+
 runFromRepoRoot()
 
 // The one place the rule bends. creator-analytics#1037 began on the epic-branch flow and moved to the
@@ -44,7 +52,18 @@ const [, tracker, number] = match
 // A test injects the listing through FLOW_BRANCH_LISTING, the path of a file of full refnames, one per line,
 // in the format the git call below prints.
 const readListing = () => {
-  if (process.env.FLOW_BRANCH_LISTING) return readFileSync(process.env.FLOW_BRANCH_LISTING, 'utf8')
+  if (process.env.FLOW_BRANCH_LISTING) {
+    try {
+      return readFileSync(listingPath ?? process.env.FLOW_BRANCH_LISTING, 'utf8')
+    } catch (error) {
+      const firstLine = (error instanceof Error ? error.message : String(error))
+        .trim()
+        .split('\n')[0]
+      console.error(`flow: cannot read FLOW_BRANCH_LISTING: ${firstLine}`)
+      process.exit(1)
+    }
+  }
   try {
     return execFileSync(
       'git',
@@ -71,7 +90,7 @@ const prefix = `${tracker}-${number}-`
 const epicBranches = [
   ...new Set(
     listing
-      .split('\n')
+      .split(/\r?\n/)
       .filter(Boolean)
       .map(branchName)
       .filter((name) => name.startsWith(prefix)),
```

**Remediation brief**

- **Design intent:** `runFromRepoRoot()` must still execute unconditionally without calling `process.cwd()` during normal CLI invocations (when `FLOW_BRANCH_LISTING` is unset or empty), preserving recovery from a deleted working directory (`scripts/lib/repo-root.mjs:31-36`). Resolving `process.env.FLOW_BRANCH_LISTING` inside a guarded `if` before `runFromRepoRoot()` captures caller-relative paths without breaking deleted-cwd invocations (and if cwd is deleted while a relative `FLOW_BRANCH_LISTING` is set, the `catch` falls through so `readListing()` reports a single-line `flow:` error and exits 1). Splitting on `/\r?\n/` normalizes CRLF without altering LF listings. Note that if Finding 1 is also applied, apply these edits inside `readBranches()` rather than `readListing()`.
- **Full surface:** `scripts/flow.mjs:15-20,46-48,73-75` (sole consumer of `FLOW_BRANCH_LISTING`). Add coverage in `scripts/flow.test.mjs` for missing file, relative path from another cwd, and CRLF line endings.
- **Must preserve:** Argument validation at `scripts/flow.mjs:35-42` still runs before reading `FLOW_BRANCH_LISTING` (malformed reference still exits 2 even if `FLOW_BRANCH_LISTING` is missing); `FLOW_BRANCH_LISTING=""` still falls through to `git` (`scripts/flow.test.mjs:180`); running `scripts/flow.mjs` from a deleted working directory still exits 0; and `scripts/lib/repo-root.test.mjs` continues to pass (`runFromRepoRoot()` precedes the first spawn).
- **Do not touch:** `scripts/lib/repo-root.mjs` and `scripts/lib/repo-root.test.mjs`.
- **Proof:** `node docs/reviews/stillstats-264/repro/listing-edge-cases.mjs` (fails on HEAD `f661beab` with unhandled `ENOENT` stack trace; must exit 0 after the fix, alongside `pnpm exec vitest run scripts/`).

## Reviewed and Dismissed

- held: Attack 3 (real git unusual refs and corrupt loose ref) — bare scratch git runs confirmed non-ASCII slug `stillstats-21-café-résumé` and hierarchical branch `stillstats-22-foo/bar` resolved cleanly to `epic-branch`, remote `stillstats-23-foo` holding `main` resolved to `per-ticket`, `origin/HEAD` symref pointing to `refs/remotes/origin/stillstats-24-symref-target` deduplicated to a single epic branch, and a corrupt unrelated loose ref did not break `stillstats#17`; an empty-slug branch `stillstats-20-` matches `startsWith('stillstats-20-')`, which has no realistic branch-naming path under `<repo>-<number>-<slug>`.
- held: Attack 4 (real git failure modes) — running `scripts/flow.mjs` with `PATH=""` exited 1 with `flow: git cannot read the branches: ENOENT`, invalid `GIT_DIR` exited 1 with single-line `fatal:` for both `stillstats#251` and `creator-analytics#1037`, an empty bare repository (0 commits, 0 refs) exited 0 with `flow: per-ticket` / `base: main`, and an invalid `GIT_CONFIG_*` key still surfaced `fatal: not a git repository`; setting debug `GIT_TRACE=1` prints line 1 of git's trace ahead of `fatal:` while still exiting 1 with empty stdout (debug-env diagnostic quirk, not a wrong flow verdict).
- held: Attack 5 (CLI argument parsing edge inputs and `creator-analytics#1037` variants) — empty string `""`, trailing `\n`, leading/trailing spaces, `stillstats#-1`, `Stillstats#251`, fullwidth Unicode digits `stillstats#２５１`, `--`, and `-` all exited 2 with empty stdout and clear `flow:` diagnostics; 30-digit `stillstats#999999999999999999999999999999` stayed string-typed with no overflow and exited 0; `creator-analytics#1037` with 0 matching branches printed clean `note: ... not from its epic branch.` and with 2 branches exited 0 with `base: main`.
- held: Attack 6 (concurrent invocations) — 12 simultaneous `node scripts/flow.mjs` processes (6 `stillstats#17`, 6 `stillstats#251`) against a real bare git repository all exited 0 with exact expected stdout and empty stderr; the script is strictly read-only with no shared mutable files.
- held: Attack 7 (caller contract, `pnpm flow`, deleted cwd, and real-repo epics) — `pnpm --silent flow` returned the expected flow and base on live repo epics (`stillstats#251`, `#244`, `#17` → `per-ticket`/`main`; `stillstats#99`, `creator-analytics#6` → `epic-branch`; `creator-analytics#1037` → `per-ticket`/`main` + note), invoking `scripts/flow.mjs` after deleting the process cwd succeeded via `runFromRepoRoot()`, `scripts/flow.mjs` file mode (`644`) matches every other `.mjs` script in `scripts/`, and `git grep` across the repo and `~/.claude/{skills,docs}/` confirmed `AGENTS.md` preserves `"per-ticket flow"` required by `worktree-bootstrap`, `teardown`, and `epic-loop`.
- cleared: Attack 8 (promise audit) — `scripts/flow.mjs`, `scripts/flow.test.mjs`, `AGENTS.md`, and PR #419 satisfy all three acceptance criteria of `nick-vogel/stillstats#264` and User Stories 8–10 and 19–20 of `nick-vogel/stillstats#251`: every removed sentence from `AGENTS.md` is listed in PR #419 beside a real enforcer (`scripts/flow.mjs` + `scripts/flow.test.mjs`), the sole uncarried sentence (the `creator-analytics#1037` private-archive tracker split) was kept in `AGENTS.md:7`, and `pnpm check:private` passed on both `3b0c1979..HEAD` and PR #419's title/body.
- cleared: Attack 9 (test quality and red-provability against `$BASE`) — all 22 tests in `scripts/flow.test.mjs` fail against `$BASE` (`3b0c1979`), where `scripts/flow.mjs`, `package.json`'s `flow` script, and `AGENTS.md`'s `pnpm flow` mention did not exist; tests spawn the real CLI with injected `FLOW_BRANCH_LISTING` and a real scratch bare git repo, assert exact exit codes and output, clean up temp dirs in `afterEach`, and pass `scripts/lib/repo-root.test.mjs` and `scripts/claude-instruction-files.test.mjs`.

## Verdict

**0 CRITICAL, 0 HIGH, 0 MEDIUM, 2 LOW** — no merge blockers. Both proven breaks (Findings 1 and 2) are **LOW** follow-ups with no plausible real-world user path in Stillstats today, so the branch is ready to open/merge its PR as-is with the two LOW items tracked as optional follow-ups.
