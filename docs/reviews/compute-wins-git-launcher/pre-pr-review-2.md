# Pre-PR review: Stillstats Git launcher (adversarial)

**Branch:** `compute-wins-git-launcher` vs `origin/main` (merge-base `a76bfa6481f30b1c9fbf1663ea31598a6446bfd2`, Merge pull request #923 from nick-vogel/release-2026.12.30)
**Reviewed at:** HEAD `b276439e016f433eb1c292d5346b70231e40b909` (stillstats-git-launcher pre-PR review 1), 0 uncommitted and 0 untracked files at start, 5 files total, +242 / −0
**Reviewed against:** `docs/reviews/stillstats-git-launcher/brief.md` (no issue), `AGENTS.md`, ADR 0010, `testing`, `public-repository`, `tests-can-go-red`, `test-every-fallback-path`, `whole-surface-of-a-change` and `measured-claims`
**Date:** 2026-12-31
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                                | Method                                                                                                                   | Result                                                                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and surface                 | Checked origin, instructions, merge base, commit types and clean starting status. Read the code diff and the brief.      | Helper +30, tests +31, tooling config +2, brief +22, prior review +157 counted only.                                                    |
| Branch suites on Node 24.22.1        | `pnpm test:tooling` and `pnpm test:evals` on macOS                                                                       | 293/293 tooling and 194/194 evals passed.                                                                                               |
| Baseline control                     | Same tree with the base tooling config in a temporary directory, excluding the new test file.                            | One timeout in each suite, 289/290 tooling and 193/194 evals. The eval timeout also had a cleanup error. No full-suite speed estimate.  |
| Initial run with the shell's Node 26 | Same two commands, outside the declared engine range.                                                                    | 293/293 tooling and 193/194 evals. The same grader timed out under the base config on Node 24. The supported runtime is the gate here.  |
| Finder failure and empty lookup      | Run the focused Mac integration test with a missing developer directory, then with no Git on PATH.                       | Broke, finding 1. The assertion got both cases backwards.                                                                               |
| Equivalent launcher path             | Resolve the executable with a trailing slash before a second system entry.                                               | Broke, finding 2.                                                                                                                       |
| Standard Mac                         | Compare lookup to the developer tool and execute Git.                                                                    | Held.                                                                                                                                   |
| Earlier executable and concurrency   | Eight concurrent child processes alternating between a temporary earlier Git and the default.                            | Held. Four of each, no crossovers.                                                                                                      |
| Other platforms                      | Inject Linux and Windows with a counting finder.                                                                         | Held. Zero lookups, identical strings.                                                                                                  |
| Duplicate entries and retry          | Apply the helper twice to a path containing empty entries and two system directories.                                    | Held for executable selection. Duplicate insertions remain.                                                                             |
| Other executables                    | Run Python with and without Homebrew before the system path.                                                             | Held for interpreter and version.                                                                                                       |
| Integration control                  | Run the new test against the base config with the ordinary launcher path.                                                | Held. The assertion failed as expected.                                                                                                 |
| Processor time                       | Two batches of 50 successful `git rev-parse --is-inside-work-tree` calls per path, original, changed, changed, original. | Held. Summed user and system time for 100 calls was 1.26 s original and 0.43 s changed. Excludes one-time discovery and all suite work. |
| Default test and CI isolation        | Diff the default config, package scripts and workflows and trace config imports.                                         | Cleared. No changes to these files.                                                                                                     |

**Overall:** The ordinary Mac path selects the developer Git and the direct measurement supports the optimization. Correct the integration assertion before merge. An alternate spelling of the system directory still misses the optimization.

## Confirmed Issues

### 1. The Mac check fails on a correct fallback and passes with no Git at all — MEDIUM

- **Location:** `scripts/lib/past-git-launcher.test.mjs:26-30`
- **Attribution:** Introduced. Neither the test nor the helper exists in the merge base. `git log --oneline --reverse -S"not.toBe('/usr/bin/git')" origin/main..HEAD -- scripts` identifies `a57946a7` (Start the real git, not Apple's launcher, in the tooling suites).
- **Real-world trigger:** A developer has removed or renamed the selected Xcode installation. With a stale [developer directory](https://developer.apple.com/documentation/xcode/configuring-command-line-tools-settings), the launcher remains visible and discovery fails. The opposite case is a restricted search path with no Git. This is an absence-only assertion under `tests-can-go-red`. The MEDIUM rating applies to that test, with no claim that the other Git-dependent suites work without Git.

**Evidence**

```js
const git = spawnSync('/usr/bin/which', ['git'], { encoding: 'utf8' }).stdout.trim()
expect(git).not.toBe('/usr/bin/git')
```

**Failure mode**

With an unavailable developer directory, the finder failed and the helper correctly kept the original PATH. The test rejected the launcher. With only `/bin`, the lookup exited 1 with empty output and all three tests passed. The same assertion accepted the spelling `/usr/bin//git` in finding 2.

**Recommended fix**

Replace the negative assertion with a check of which executable the worker selected. Give the test the original search path through Vitest [provide and inject](https://vitest.dev/config/provide), as the harness consumes provided data at `packages/database/test/harness.ts:55`. Run the lookup against both the original path and the worker path. Require success and nonempty output before resolving either filename. If the original selects the launcher and discovery succeeds, expect the resolved developer Git. Otherwise expect the original executable. On failed discovery also check that the worker PATH stayed byte-for-byte intact.

**Remediation brief**

- **Design intent:** The two suites share a worker environment. A developer's earlier Git wins. When the active tools cannot supply a replacement, the original search order and the launcher's own diagnostics must survive.
- **Full surface:** `vitest.tooling.config.ts:8-11` holds the original input and supplies the worker PATH. `scripts/lib/past-git-launcher.test.mjs:26-30` is the sole integration assertion. Keep the helper's failure return at `scripts/lib/past-git-launcher.mjs:21-25`.
- **Must preserve:** Keep the Mac guard and both pure cases at `scripts/lib/past-git-launcher.test.mjs:12-24`. A worker lookup error must fail with its status or error. A failed developer lookup must leave an earlier working Git usable. Check both `pnpm test:tooling` and `pnpm test:evals`.
- **Do not touch:** The default suite, CI and worker limits are separate (dismissal 8).
- **Proof:** On a Mac with working developer tools run `node docs/reviews/compute-wins-git-launcher/repro/launcher.mjs fallback` and `node docs/reviews/compute-wins-git-launcher/repro/launcher.mjs missing`. Both probes exit 1 on HEAD and should exit 0 after correction. The second expects the nested test to reject a missing executable.

### 2. A trailing slash leaves the launcher first — LOW

- **Location:** `scripts/lib/past-git-launcher.mjs:26-29`
- **Attribution:** Pre-existing, exposed. The base `vitest.tooling.config.ts` supplied no PATH override and ran the launcher in both spellings. `git log --oneline --reverse -S'pastGitLauncher' origin/main..HEAD -- scripts vitest.tooling.config.ts` identifies `a57946a7` (Start the real git, not Apple's launcher, in the tooling suites) as adding the optimization that misses this case.
- **Real-world trigger:** A shell profile puts `/usr/bin/` ahead of the standard system path. The developer still pays the launcher cost. Git commands continue to work.

**Evidence**

```js
.flatMap((entry) => (entry === '/usr/bin' ? [folder, entry] : [entry]))
```

**Failure mode**

For `/usr/bin/:/usr/bin:/bin` the first entry already resolves Git. The helper inserts the developer directory after that entry. The actual executable resolves to `/usr/bin/git` while the developer lookup names Xcode's Git.

**Recommended fix**

Recognize the absolute system directory with optional trailing slashes when choosing the insertion point. Compare a trimmed copy of each entry and emit the original spelling. Add a case where the slashed spelling precedes the ordinary one and check the winner.

**Remediation brief**

- **Design intent:** Launch the selected developer Git ahead of the first system launcher. Leave earlier directories in order and retain empty entries.
- **Full surface:** Change the predicate at `scripts/lib/past-git-launcher.mjs:28` and extend `scripts/lib/past-git-launcher.test.mjs:12-16`. The sole config call at `vitest.tooling.config.ts:10` covers both commands in `package.json:15-16` and the grader at `evals/history/tasks/get-a-suite-green/grade.mjs:29`.
- **Must preserve:** Keep the non-Mac early return and the original string on discovery failure. Avoid filesystem lookups per entry, which could fail on a missing directory. Retain the earlier-Git and unrelated-program behavior checked below.
- **Do not touch:** Leave the Git callers and the Python command alone (dismissals 2 and 5).
- **Proof:** Run `node docs/reviews/compute-wins-git-launcher/repro/launcher.mjs slash` on a Mac with working developer tools. The resolved launcher differs from the expected Git on HEAD. The probe should exit 0 after correction.

## Reviewed and Dismissed

- held: The ordinary search path selected exactly the file named by `/usr/bin/xcrun --find git`, and `git --version` succeeded.
- held: Eight simultaneous child processes selected their own expected executable, including four with a custom earlier directory containing a space. The parent PATH stayed unchanged.
- held: Linux and Windows inputs retained empty, repeated and ordinary entries without calling the finder.
- held: Reapplying the helper duplicated developer entries but left the correct Git first. The two suites each use one config call.
- held: Homebrew Python stayed first. On a system-only PATH the command path changed but both runs reported the same Xcode interpreter and version. The copy command at `evals/history/lib/run.mjs:124` runs from `evals/history/run.mjs:197`.
- held: On the ordinary path the new Mac assertion turned red with the base config and green with the branch config.
- held: The repeated Git command used less CPU in the measured batches. Overlapping runs and baseline timeouts preclude an estimate for the two suites.
- cleared: `vitest.config.ts:19-23`, `package.json:14-16` and `.github/workflows/ci.yml:165-182` keep separate test selection and the Linux tooling job. No app or CI changes.

## Verdict

One MEDIUM merge blocker (1) and one LOW follow-up (2). Zero CRITICAL and zero HIGH. No changes to implementation or tests in this review.

## Remediation

| Finding | Verdict | Commit     | Proof                                                               |
| ------- | ------- | ---------- | ------------------------------------------------------------------- |
| 1       | fixed   | `d582c46d` | The repro and the new test fail before the commit and pass after it |
