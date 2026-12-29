# Pre-PR review: t3/shell-globs-like-bash Keep unmatched globs literal (adversarial)

**Branch:** `t3/shell-globs-like-bash` vs `origin/main` (merge-base `ae1631e9`, "Merge pull request #915 from nick-vogel/stillstats-531-info-icon")
**Reviewed at:** HEAD `d229a2478213b80899d268892d593ada8c101961` ("t3/shell-globs-like-bash Add the brief and put the review on record") + 0 files with uncommitted changes, 0 untracked files, 5 files total, +129 / −0
**Reviewed against:** `docs/reviews/t3/shell-globs-like-bash/brief.md` in place of an issue, `AGENTS.md`, the repository rules and the global review rules.
**Date:** 2026-12-29
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                                  | Method                                                                                                                                             | Result                                                                                                             |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Checkout and scope                     | Verified origin, instructions, merge base, commit objects, file modes, status and callers.                                                         | Clean start. The diff adds the hook (+13), settings (+11), shell tests (+54), brief (+23) and review record (+28). |
| Tooling suite                          | `pnpm test:tooling` on Node v24.22.1                                                                                                               | 290 passed across 14 files.                                                                                        |
| Mixed shells                           | Source the same file in strict Bash under a zsh parent before and after the hook, with explicit export and again with automatic export.            | Broke #1, exit 127.                                                                                                |
| Strict hook with no file               | Export Bash options with unset variables refused, then execute the hook by its shebang.                                                            | Broke #2, exit 1.                                                                                                  |
| Concurrent starts                      | Eight hook processes append to one file.                                                                                                           | Broke #3, three copies in round three of the preserved run.                                                        |
| Temporary directory with a dollar sign | Run the actual test file under a literal dollar-prefixed path component.                                                                           | Broke #4, both shell cases failed.                                                                                 |
| Registration and sequential retries    | Execute the JSON command four times from outside the checkout through a path with spaces, brackets and Unicode, after an export without a newline. | Held, one line, zero output bytes, prior value readable.                                                           |
| zsh argument handling                  | Source with `-eu`, print actual arguments for matched and unmatched patterns, then read a missing variable.                                        | Held, literal include and missing pattern, expanded match, next command ran, unset read refused.                   |
| Bash control                           | Repeat the argument and unset-read checks without inherited zsh metadata.                                                                          | Held, same arguments and strictness.                                                                               |
| Missing or empty path                  | Run the configured command with the variable unset and empty in ordinary Bash.                                                                     | Held, zero exit and empty streams.                                                                                 |
| Failed append                          | Supply a path under a nonexistent directory.                                                                                                       | Held, failure reported on stderr and no prompt text on stdout.                                                     |
| Test sensitivity                       | Run the branch tests with a no-op hook in a temporary copy because the base has no hook.                                                           | Held, the file assertion and zsh case went red. The two compatibility controls passed.                             |
| Scope and state                        | Inspect settings, test fixture ownership, app and workflow diffs.                                                                                  | Cleared, no second writer in settings, shared test fixture, app edit or workflow edit.                             |
| Other shell hosts                      | Check availability of a PowerShell session host for end-to-end propagation.                                                                        | Not run, no PowerShell executable here.                                                                            |

**Overall:** The normal zsh and Bash paths work. A Bash child of a zsh launcher can stop before the requested command starts. Fix that guard before merging. The other three breaks have narrower impact.

## Confirmed Issues

### 1. Bash can stop before the first command when launched from zsh — MEDIUM

- **Location:** `.claude/hooks/session-shell.sh:9`
- **Attribution:** Introduced. `git show ae1631e9:.claude/hooks/session-shell.sh` finds no file. The history search for `setopt NO_NOMATCH` starts at `827ee061` ("Have zsh run a command whose glob matches no file, as bash does"). `7ac42ef3` ("Write the hook's line on its own, also for a shell that refuses unset variables, and test that line") handles unset values but keeps the positive check.
- **Real-world trigger:** A launcher uses [zsh automatic export](https://zsh.sourceforge.io/Doc/Release/Options.html) and runs Bash with error exit enabled. The child inherits a genuine version value. This is an opt-in launcher configuration. It can stop every command that sources the file under those options.

**Evidence**

```sh
line='[ -z "${ZSH_VERSION:-}" ] || setopt NO_NOMATCH'
```

**Failure mode**

The control printed `kept` and `after`. After the hook, Bash tried to run `setopt`, reported command not found and exited 127 before either print. The preserved case uses `zsh -afc` without assigning a version.

**Recommended fix**

Keep the unset-safe version check and also require the running shell to provide the zsh builtin before using it. Make the unsupported-shell path return success silently. Use a capability check that rejects an unrelated external command or function of the same name.

**Remediation brief**

- **Design intent:** The [session file](https://code.claude.com/docs/en/hooks) can carry previous hooks' exports. Only zsh should change its glob option. Bash must remain usable with both error exit and unset-variable checks enabled.
- **Full surface:** Change the emitted guard at `.claude/hooks/session-shell.sh:9`, update the exact-line expectation at `scripts/session-shell.test.mjs:11,24-25` and extend the shell checks at lines 40-52 with the mixed-shell control. The only registered caller is `.claude/settings.json:6`.
- **Must preserve:** Keep the existing literal glob, matching glob, line continuation, earlier export, quiet start and repeat-start behavior in `scripts/session-shell.test.mjs`. A missing capability must leave the sourced file successful. A genuine failure to set the option in zsh should remain visible.
- **Do not touch:** The quoted project path and event registration passed the sequential retry check.
- **Proof:** `/bin/sh docs/reviews/t3/shell-globs-like-bash/repro/inherited.sh` must print the two control lines twice and exit zero.

### 2. The no-file hook fails under inherited unset-variable checking — LOW

- **Location:** `.claude/hooks/session-shell.sh:10`
- **Attribution:** Introduced. The base lacks the hook. The history search for the direct file-variable check starts at `827ee061` (subject in #1).
- **Real-world trigger:** Bash exports its shell options with unset-variable checking enabled and the hook receives no path. Reproduced through the actual shebang on this Mac. The effect is limited to a start without a file.

**Evidence**

```sh
[ -n "$CLAUDE_ENV_FILE" ] || exit 0
```

**Failure mode**

The expansion failed before the early exit. The process printed an unbound-variable diagnostic and returned 1.

**Recommended fix**

Use `[ -n "${CLAUDE_ENV_FILE:-}" ] || exit 0` in the writer.

**Remediation brief**

- **Design intent:** A start with no destination must succeed silently even if the invoking shell exports strict options. This check runs before the emitted shell line ever exists.
- **Full surface:** Update `.claude/hooks/session-shell.sh:10` and extend `scripts/session-shell.test.mjs:28-36` to exercise inherited strictness. The caller at `.claude/settings.json:6` invokes the file directly.
- **Must preserve:** Keep the empty-string case, clean stdout and stderr, successful append to a new path and error reporting for a real write failure. Keep the no-file assertion in `scripts/session-shell.test.mjs`.
- **Do not touch:** The missing-parent check confirmed a supplied but unusable path already surfaces an error.
- **Proof:** `/bin/bash docs/reviews/t3/shell-globs-like-bash/repro/no-file.sh` must exit zero with both streams empty.

### 3. Overlapping starts can append the same line more than once — LOW

- **Location:** `.claude/hooks/session-shell.sh:13`
- **Attribution:** Introduced. The base lacks the writer. The history search for `grep -qxF` starts at `827ee061` (subject in #1).
- **Real-world trigger:** Two invocations must share a destination and overlap. The probe forces that schedule. I did not establish that normal session starts share a file concurrently. LOW cap applies. Reassess if a live session trace shows overlapping invocations on the same file with a command failure.

**Evidence**

```sh
grep -qxF "$line" "$CLAUDE_ENV_FILE" 2>/dev/null || printf '\n%s\n' "$line" >>"$CLAUDE_ENV_FILE"
```

**Failure mode**

Several readers can see no match before any appends. The earlier export survived and the same option appeared three times. The option itself is idempotent.

**Recommended fix**

If concurrent starts share a destination, serialize this hook's check and append per destination. Recheck after acquiring ownership. Keep append semantics so another hook's output survives.

**Remediation brief**

- **Design intent:** The file may contain unrelated exports. A retry should add at most one active copy without replacing the file.
- **Full surface:** The only check and write are at `.claude/hooks/session-shell.sh:13`. Cover overlapping invocations alongside `scripts/session-shell.test.mjs:13-25`. Registration at `.claude/settings.json:6` needs no duplicate hook.
- **Must preserve:** Retain exact-line matching, leading newline, fresh-file creation, silence, prompt completion and sequential idempotence. Bound any wait, release only owned locks on exit, and test an interrupted owner or failed acquisition. A failed append must still surface without truncating prior exports.
- **Do not touch:** The sequential retry check passed. Keep the path quoting and newline separation.
- **Proof:** `/bin/sh docs/reviews/t3/shell-globs-like-bash/repro/overlap.sh` checks up to 20 rounds. The failure is timing dependent. Each round must finish with one copy.

### 4. The shell tests expand dollar signs in temporary paths — LOW

- **Location:** `scripts/session-shell.test.mjs:46`
- **Attribution:** Introduced. `git show ae1631e9:scripts/session-shell.test.mjs` finds no file. The history search for `envFileAfter(1)` starts at `827ee061` (subject in #1).
- **Real-world trigger:** A contributor runs the tooling suite with a temporary directory whose name includes a literal dollar sign followed by a variable name. The failure affects the tests only.

**Evidence**

```js
const result = spawnSync(shell, ['-u', '-c', `. "${envFileAfter(1)}"; ${command}`], {
```

**Failure mode**

Both shells expanded the variable in the path while parsing the command. Under unset-variable checking they stopped before sourcing the file. Two tests failed and the two direct hook tests passed.

**Recommended fix**

Pass the file path as a separate [child process argument](https://nodejs.org/api/child_process.html) after a fixed shell name for argument zero. Source `"$1"` from the command text.

**Remediation brief**

- **Design intent:** The shell must interpret the test's glob expression. The generated file name is data and must arrive unchanged.
- **Full surface:** Change the sole shell invocation at `scripts/session-shell.test.mjs:45-49`. The path producer at lines 13-20 already returns the correct path. Exercise a literal dollar sign in the fixture directory.
- **Must preserve:** Keep both available shells, `-u`, fixture working directory, unquoted search patterns, output and status assertions, and automatic cleanup. A genuine source failure must still fail the test.
- **Do not touch:** The configured project path survived unusual characters. Leave the production registration and shared temp helper alone.
- **Proof:** `/bin/sh docs/reviews/t3/shell-globs-like-bash/repro/temp-path.sh` must pass both shell cases where both are installed.

## Reviewed and Dismissed

- held: Four sequential runs through the configured command preserved a prior export without a final newline and wrote one line silently.
- held: zsh preserved unmatched arguments, expanded the matching pattern and ran the next command while retaining unset-variable checking.
- held: Ordinary strict Bash preserved the arguments and still rejected a missing variable.
- held: Unset and empty destination values both succeeded silently with ordinary hook options.
- held: A nonexistent parent caused an explicit append failure with empty stdout. This supplied path is distinct from an omitted destination.
- held: A no-op writer made the zsh and file-content assertions fail. Bash compatibility and the absent-file case correctly stayed green.
- cleared: `.claude/settings.json:3-8` has one registration. `scripts/session-shell.test.mjs:14,43` creates separate temporary directories. No app or workflow paths changed.
- not run: End-to-end propagation to PowerShell was unavailable on this host. The shell probes used the configured command and real local shells outside a live Claude Code session.

## Verdict

One MEDIUM merge blocker (#1) and three LOW follow-ups (#2 to #4). Zero CRITICAL or HIGH findings. Re-run the mixed-shell proof and the tooling suite before merge.

## Remediation — 2026-12-29

| Finding       | Commit    | Proof                                                                                                                                         | Verify verdict                              |
| ------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| 1 (MEDIUM)    | 99d067bf  | red→green: repro/inherited.sh, and the bash case of scripts/session-shell.test.mjs with an inherited version and an exit at the first failure | proved by execution                         |
| 2, 3, 4 (LOW) | not fixed | none                                                                                                                                          | left as is: the gate fixes MEDIUM and above |

The line now asks the running shell for the builtin and reads no variable. The brief for finding 1 asks to keep the version check beside a capability check. The builtin alone answers both, since a function or a program named setopt is not one.
