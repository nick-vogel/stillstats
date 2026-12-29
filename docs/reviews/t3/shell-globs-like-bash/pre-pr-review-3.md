# Pre-PR review: t3/shell-globs-like-bash Keep unmatched globs literal (adversarial)

**Branch:** `t3/shell-globs-like-bash` vs `origin/main` (merge-base `ae1631e9`, "Merge pull request #915 from nick-vogel/stillstats-531-info-icon")
**Reviewed at:** HEAD `5a1d4d25a92ea1ac4ebb3d11bf2ee17b1e797e2d` ("t3/shell-globs-like-bash pre-PR review 2 closure"), clean checkout, 10 branch files, +351 / −0
**Delta under review:** Recheck of [review 2](pre-pr-review-2.md). The commit search and closure table agree on one fix, `99d067bf` ("t3/shell-globs-like-bash pre-PR review 2 finding 1: a bash that inherits zsh's version variable tried to run setopt"). It changes `.claude/hooks/session-shell.sh` and `scripts/session-shell.test.mjs`, +8 / −5.
**Reviewed against:** [Branch brief](brief.md) and finding 1 of review 2. The control used the hook from `b9da1bc4` ("t3/shell-globs-like-bash pre-PR review 2, the adversarial pass"), the fix's parent.
**Date:** 2026-12-29
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                   | Method                                                                                                                                                                                                                                        | Result                                                                                                                                                                                 |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope                   | Checked the checkout, instructions, commit objects, fix diff and closure table.                                                                                                                                                               | One MEDIUM fix. Three LOW findings were deferred.                                                                                                                                      |
| Inherited version       | Ran `/bin/sh docs/reviews/t3/shell-globs-like-bash/repro/inherited.sh` against the parent hook in a temporary folder and against HEAD.                                                                                                        | Held. The parent printed the control pair then exited 127. HEAD printed `kept` and `after` twice and exited 0.                                                                         |
| Regression test         | Ran both shell cases from the updated test against the parent hook, then `pnpm exec vitest run --config vitest.tooling.config.ts scripts/session-shell.test.mjs` on HEAD.                                                                     | Held. Bash failed on the parent with status 127 and zsh passed. All four tests passed on HEAD.                                                                                         |
| Same-name commands      | Sourced the generated file in strict Bash with an inherited version and an executable named `setopt`, then with a function of that name.                                                                                                      | Held. Neither ran. Both shells reached the next command without diagnostics.                                                                                                           |
| Existing shell behavior | On both revisions, started the hook three times after an export without a trailing newline. Sourced the file in strict zsh and Bash without an inherited version, checked arguments and ran the search, then tested an unset read separately. | Held. Each file had one hook line. Both shells kept the export, expanded `*.ts`, passed `*.nope` literally, found `./a.ts`, printed `after` and rejected the unset read with status 1. |
| Tooling suite           | Ran `pnpm test:tooling` on Node v24.22.1.                                                                                                                                                                                                     | 290 tests passed across 14 files.                                                                                                                                                      |

**Overall:** Strict Bash now runs the requested command when its zsh parent exports the version. The fix uses the shell builtin directly and the comparison found no regression in ordinary Bash or zsh.

## Prior-review closure

One fully fixed (#1), none partially fixed, three untouched (#2 to #4). The no-file case under inherited strict options, overlapping starts and dollar signs in temporary paths remain LOW follow-ups from review 2. They had no fix commits to recheck.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: The original mixed-shell reproduction completed both runs on HEAD.
- held: The updated Bash regression test failed against the parent and passed on HEAD.
- held: A function or executable named `setopt` did not run in Bash.
- held: Repeated starts, earlier exports, glob handling, command continuation and unset-variable checks matched the parent in both shell controls.

## Verdict

No proven break in the fix. Zero CRITICAL, HIGH, MEDIUM or LOW findings in this recheck. The MEDIUM blocker from review 2 is closed.
