# Pre-PR review: stillstats#802 Scripts, lint fixtures and eval graders (adversarial)

**Branch:** `stillstats-802-tooling-lines` vs `origin/main` (merge-base `35c4b82a`, Merge pull request #810 from nick-vogel/stillstats-797-api-worker-lines)  
**Reviewed at:** HEAD `4eca4472a223df50b9fbb1d3af98e78a763b538c` (stillstats#802 pre-PR review 1), clean start, 24 files total, +247 / −534 including one prior review record  
**Reviewed against:** stillstats#802, AGENTS.md, testing, public-repository, youtube-test-limits, row-level-security-tests, tests-can-go-red, whole-surface-of-a-change and measured-claims  
**Date:** 2026-12-27  
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                           | Method                                                                                                                                                                                                                      | Result                                                                                                                                                                |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope              | Checked origin, instructions, ancestry, diff and starting status. Excluded the prior review record from the code read.                                                                                                      | Stillstats, 23 implementation files, 359 net lines removed. No workflow, migration, release image or app test changed.                                                |
| Local checks                    | On macOS with Node 24.22.1, ran `pnpm lint`, `pnpm typecheck`, `pnpm test:tooling`, `pnpm test:evals` and `pnpm build`. Built an archive of HEAD with the checkout's dependencies and local fonts in a temporary directory. | Passed. Lint reported warnings. Tooling passed 280 tests, evals 124.                                                                                                  |
| App and package checks          | `pnpm test` with the shell's Node 26.3.0, outside the project's Node 24 range.                                                                                                                                              | Passed across 356 files, with 8,804 passes and two expected failures.                                                                                                 |
| Publication checks              | `pnpm check:private`, `pnpm check:private --range origin/main..HEAD` and `git diff --check origin/main...HEAD`.                                                                                                             | Passed. The PR description and CI result were outside this local pass.                                                                                                |
| A. Command names                | Renamed only the timing command in a scratch copy. Ran the full tooling suite, then compared the wrapper tests with the deleted test restored.                                                                              | Broke, finding 1. All 280 stayed green after the rename. Restoring the test caught it.                                                                                |
| B. Benchmark input              | Ran the actual benchmark with zero and fractional upload counts.                                                                                                                                                            | Broke, finding 2. Zero reached a missing video. A fraction appeared in a successful report.                                                                           |
| C. Sign-in and concurrent reads | Ran `node scripts/benchmark-first-data.ts` with defaults against the existing build, temporary Postgres, fake Google and headless Chrome.                                                                                   | Held. The API and browser measurements completed.                                                                                                                     |
| D. Grader output and exits      | Ran both macOS pipe tests plus a scratch bundle replay with a 300,000-character setup error and a final marker through `evals/task.mjs grade`.                                                                              | Held. The replay returned 1 with 300,287 bytes of output including the marker. The CLI test kept exit 3.                                                              |
| E. Grading failures             | Ran the eval cases for malformed tasks, failed reset, clone cleanup, environment isolation, inline type-only imports, missing reports, failed setup and plant reversal.                                                     | Held. The task CLI stripped the placeholder admin URL and the grader tests distinguished setup failures from a caught plant.                                          |
| F. Home folder detection        | Ran the escaped-path and symlink cases together with the private check's Windows, file URI, punctuation, URL and placeholder cases.                                                                                         | Held. Both consumers used the shared matcher.                                                                                                                         |
| G. Interrupt timing             | Disabled signal forwarding in a scratch copy.                                                                                                                                                                               | Held. The new interrupt test went red after 20 seconds. The unmodified test passed.                                                                                   |
| H. Temporary folders            | Isolated the tooling run's temporary directory and inspected it again after the failed interrupt test in a separate copy.                                                                                                   | Held. Neither run left a launcher or wrapper folder behind.                                                                                                           |
| I. Lint fixtures                | Removed the fake Google module check in a scratch copy and ran the fixture suite. Checked the remaining mock placements against the plugin globs.                                                                           | Held. The retained relative import test caught the mutation. The database fixtures still exercise package and relative mocks inside and outside the database package. |
| J. Checkout and instructions    | Removed the root call in a scratch env checker and added a local instruction file to the scratch root.                                                                                                                      | Held. Both retained tests failed on their respective mutations.                                                                                                       |
| K. Private check invocation     | Searched the workflow, package scripts and callers for preload invocations and checked direct, stdin and import paths.                                                                                                      | Cleared for repository callers. The removed preload refusal was an explicit exception in the implementation commit.                                                   |

**Overall:** The default benchmark and long grader output worked on macOS. The cleanup lost a check on which commands invoke the environment wrapper, contrary to #802. Restore that coverage before merge. The benchmark also needs an input check as a follow-up.

## Confirmed Issues

### 1. The suite accepts a missing documented command — MEDIUM

- **Location:** `scripts/lib/with-env.test.mjs:275-280` and the deletion at `scripts/lib/local-env.test.mjs:168` (base).
- **Attribution:** Introduced. `git show 35c4b82a:scripts/lib/local-env.test.mjs` lines 176-188 check the script names. `git log --reverse -S'wraps the scripts that need values' 35c4b82a..HEAD -- scripts/lib/local-env.test.mjs` identifies `f1440b21` (stillstats#802 remove the unneeded lines in the scripts, lint rules and evals, and fix five tool bugs).
- **Real-world trigger:** A maintainer normalizes the public command name to match its internal profile. The documented `pnpm perf:pull` then disappears. The current command works. The loss today is the only test that detects this regression, which #802 expressly requires keeping.

**Evidence**

```js
const wrapped = Object.values(scripts)
  .map((line) => /^node scripts\/with-env\.mjs (.+)$/.exec(line)?.[1])
  .filter(Boolean)
expect(wrapped.sort()).toEqual(Object.keys(PROFILES).sort())
```

**Failure mode**

Changing the key from `perf:pull` to `perf-pull` leaves every value intact. All 53 wrapper tests pass on that copy. Restoring just the base local environment test file produces one failing assertion on the fourth command. The full tooling run on a complete HEAD archive with that rename passed all 280 tests.

**Recommended fix**

Read entries in the existing package test. Compare the wrapped command names and their captured profiles to the four documented pairs. Keep the separate check that each registered profile has exactly one command. This also catches wrapping any additional CI command.

**Remediation brief**

- **Design intent:** The root command is the interface the maintainer types. The profile selects a fixed package command. They can differ, as they do for the timing pull. The suite must catch a lost command even when the wrapper still knows its profile.
- **Full surface:** Change `scripts/lib/with-env.test.mjs:262-281` only. Read the keys and values from `package.json:19-22`, the contract at `README.md:62`, and the profile definitions at `scripts/lib/with-env.mjs:95-117`. The three other commands map to identically named profiles. The wrapper consumes the profile at `scripts/with-env.mjs:35,47`. The precedent for testing a command by name is `scripts/flow.test.mjs:188-191`.
- **Must preserve:** Keep the direct invocation guard, the full argument capture so extra tokens fail, and the registry comparison so new profiles require wiring. Keep the argv and quoting coverage in `with-env.test.mjs` and the failure cases in `with-env-cli.test.mjs`. A missing entry must fail the assertion even if the same value moves to another key.
- **Do not touch:** Leave the actual commands, launcher and temporary directory handling alone (G and H).
- **Proof:** Run `sh docs/reviews/stillstats-802/repro/command-name.sh` from the root. It exits 1 today because the rename passes. It must exit 0 when the control passes and the mutation turns the wrapper suite red. Adding `base` restores the old local environment test in the scratch copy for comparison. Run `pnpm test:tooling` on the unmodified commands too.

### 2. The benchmark accepts upload counts it cannot measure — LOW

- **Location:** `scripts/benchmark-first-data.ts:51,325,402-404,507`.
- **Attribution:** Pre-existing, exposed. `git show 35c4b82a:scripts/benchmark-first-data.ts` lines 50, 323, 339 and 400 show the existing conversion, seed, incomplete sign-in and unconditional video read. The range search with `git log -S'videos/vid-0001?' 35c4b82a..HEAD` is empty. The same search for `origin, google, database: web` identifies the sign-in fix in the implementation commit above. That fix lets the benchmark reach the read and report.
- **Real-world trigger:** A developer tries the documented upload count setting with zero to time an empty channel. The benchmark requires a video and a visible list row. A fraction is a synthetic boundary case. Impact is limited to an optional local benchmark.

**Evidence**

```ts
const UPLOAD_COUNT = Number(process.env.UPLOAD_COUNT ?? 200)
const uploads = Array.from({ length: UPLOAD_COUNT }, (_, index) => ({
```

**Failure mode**

Zero starts the database and completes sign-in before the detail request fails with `Cold videoDetail failed: 404`. With 1.5, the seed has one element but the successful report prints `"UPLOAD_COUNT": 1.5`.

**Recommended fix**

Document a positive integer at line 11 and validate the converted count before measuring the bundle. Reject an invalid count with a nonzero exit and a diagnostic naming `UPLOAD_COUNT`. Keep the default when the variable is unset.

**Remediation brief**

- **Design intent:** Every run times the first video and waits for a list row. The report's count should describe the number seeded. Reject unsupported inputs before starting any services.
- **Full surface:** Only `scripts/benchmark-first-data.ts:11,51,219-220` needs a change. The consumers are the seed at 325-340, the read at 402, browser waits at 492 and 497, and report at 507. No other script sets this option.
- **Must preserve:** Keep the default 200, positive integer overrides, zero latency settings, failure on a genuine missing video, and the complete output shape. The existing top-level failure handler should still exit nonzero if validation throws. No fallback to a different sample size.
- **Do not touch:** Leave the database and cookie setup, parallel API reads and browser selectors alone (C).
- **Proof:** With the app built and the benchmark prerequisites available, run `sh docs/reviews/stillstats-802/repro/upload-count.sh`. It exits 1 today. It should return 0 when both counts fail before bundle output and name the option. Recheck `node scripts/benchmark-first-data.ts` for a successful control.

## Reviewed and Dismissed

- held: C. The benchmark reached both the cold and warm reads and completed the browser runs.
- held: D. Both pipe tests and the long bundle setup error retained their last line and exit status.
- held: E. The real task entry point and remaining grader tests caught the failure paths and kept the environment isolated.
- held: F. The shared matcher caught escaped paths and links while allowing placeholder names and feed URLs.
- held: G. Suppressing forwarding caused a timeout instead of a false pass.
- held: H. No test-owned launcher or wrapper folders remained, including after the timeout.
- held: I. The surviving relative fixture detected the missing module check. The unmodified fixture suite passed.
- held: J. The order check rejected the absent root call and the real checkout check rejected the extra file.
- cleared: K. `.github/workflows/public-repository.yml:43,72,84,90` and `package.json:24` invoke the file directly. The helper import in `evals/tasks/probe-fixture-privacy/grade.mjs:16` has its own script entry point.

## Verdict

One MEDIUM merge blocker (1) and one LOW follow-up (2). No CRITICAL or HIGH findings.

## Remediation — 2026-12-27

| Finding    | Commit                                                                                              | Proof                                                                                                                                                           | Comments added | Verify verdict         |
| ---------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ---------------------- |
| 1 (MEDIUM) | `70d1685f` stillstats#802 pre-PR review 2 finding 1: the suite accepts a missing documented command | red→green: `sh docs/reviews/stillstats-802/repro/command-name.sh`. Also red on a wrapped `lint`, an extra token after the profile and a profile with no script. | 0              | proved by execution    |
| 2 (LOW)    | none, deferred                                                                                      | none                                                                                                                                                            | none           | outside this pass: LOW |

Checks on Node 24.16.0, below the `>=24.22.1` in `package.json`: `pnpm lint`, `pnpm typecheck`, `pnpm test:tooling` (280), `pnpm test:evals` (124), `pnpm build` and `pnpm test` (8,804 passes, two expected failures) passed.

## Approach decisions

- Wrapped commands: the test holds the documented name and profile pairs as literals, as `scripts/flow.test.mjs` does for `pnpm flow`, and compares the profiles with the registry separately.
