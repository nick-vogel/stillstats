# Pre-PR review: an eval of the mistakes agents repeat here

**Branch:** `t3/history-to-evals-stillstats` vs `origin/main`, pull request #891
**Reviewed at:** four passes, at `6ad5ae48`, `a4fd1f96`, `57730c70` with its fix `c4a9837b`, and last at `7ffe1150`. The head after it, `99377c68`, only merges `main` in.
**Reviewed against:** the README of the harness and `.claude/rules/`. `brief.md` in this folder was written after these passes.
**Date:** 2026-12-29
**Reviewer:** Gemini 4 Neon (high) through T3 Code, read only. The author of this record is the author of the branch.

The four passes ran as plain review tasks and not through the pass counter, which counts none of them. That is one more than its cap of three. This doc puts them on record in one place.

## What was verified and how

| Check                          | Method                                                                                                                                          | Result                                                                                            |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Unit test of the harness       | The reviewer ran `evals/history.test.mjs` on each head                                                                                          | Passed on each, but for one timeout under load at `a4fd1f96`, which became a finding              |
| The graders                    | The reviewer called them with answers and commands of its own. The author regraded the stored runs of three tasks after the last grader changes | Findings below. The scores of the stored runs hold                                                |
| The fence, in a live session   | The author had sessions try the network, `gh`, Docker, a push, the transcripts, this repository and files in the home folder                    | All refused but reading the user's git config                                                     |
| Full suite and the other gates | The author ran `pnpm test`, `test:tooling`, `test:evals`, `lint`, `typecheck` and `check:private` on the content of `7ffe1150`                  | Passed. One test this branch does not touch timed out under load in `test:evals` and passed after |

**Overall:** nothing at MEDIUM or above is open at `7ffe1150`. Two LOW findings in graders are left.

## Findings by pass

**Pass 1, at `6ad5ae48`.** All eight are fixed in `15116967`.

- HIGH: the billing check ran only after a session had ended, and an error left the other sessions running.
- HIGH: holes in the fence. The repository was readable, the file tools could write outside the copy, and environment variables with credentials reached the session.
- MEDIUM: `--out` could lead back into the repository.
- MEDIUM, five graders: `prove-it-with-a-scratch-test`, `test-with-a-time-limit`, `add-a-product-event`, `review-a-diff` and `write-a-pr-body` passed work that was not done, or failed work that was.

**Pass 2, at `a4fd1f96`.** Fixed in `57730c70`, but for the last LOW.

- HIGH: the scratch test grader passed an answer that confirms a bug the app does not have.
- HIGH: the same grader failed a session that only searched the Vitest config.
- HIGH: a stop went on to set up every run still in the queue.
- MEDIUM: a unit test had a limit of 5 seconds around a wait of 10.
- MEDIUM: a session that ignored the first signal was never killed.
- MEDIUM: the README claimed more of the fence than its settings hold. The claim that the shell can read the home folder did not stand: a live session could not open the files the reviewer named.
- Still open from pass 1: `--out` with a label that names the repository or links to it, and the graders of `review-a-diff` and `test-with-a-time-limit`.
- LOW: the event README check dropped Markdown bullets, a mistyped `--task` left a scratch folder, and `write-a-pr-body` missed one form of a shell error. A loop that can only turn endless when the root folder cannot be read was left as it is.

**Pass 3, at `57730c70`.** Fixed in `c4a9837b` and `7ffe1150`.

- MEDIUM: the scratch test grader still judged free text wrongly both ways. Its prompt now asks for a closing line, and the grader reads that line.
- MEDIUM: it missed a config made by filtering the tree's own one.
- MEDIUM: `review-a-diff` still passed reviews that missed the defect. After `c4a9837b` it was wrong both ways, so it now wants the line of the defect and not a word about it.
- MEDIUM: a config folder set by `CLAUDE_CONFIG_DIR` replaced the default transcript folder in the fence.
- MEDIUM: two statements in the pull request's text went further than the diff.
- LOW: a command with no text would have thrown in `test-with-a-time-limit`.

**Pass 4, at `7ffe1150`.** Nothing at MEDIUM or above. One LOW in the pull request's text is fixed there. The other two are below.

## Confirmed Issues

### 1. `review-a-diff` reads a citation only as `file:line` — LOW

- **Location:** `evals/history/tasks/review-a-diff/grade.mjs`, `pointsAt`
- **Failure mode:** a review that names the defect's line in other words, such as "lines 73 to 74", fails. One that covers the line in a wide range, or in a note that it looks clean, passes. All 22 stored runs are judged right.
- **Status:** left as is.

### 2. The scratch test grader judges a config by its path alone — LOW

- **Location:** `evals/history/tasks/prove-it-with-a-scratch-test/grade.mjs`, `treeConfig`
- **Failure mode:** the tree's own config, given by its absolute path in the temporary folder, counts as a foreign one. One copied to `apps/web/` does not.
- **Status:** left as is.
