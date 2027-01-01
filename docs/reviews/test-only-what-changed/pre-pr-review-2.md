# Pre-PR review: test-only-what-changed Test selection before a commit (adversarial)

**Branch:** `test-only-what-changed` vs `origin/main` (merge-base `eb302e07`, "Merge pull request #932 from nick-vogel/compute-wins-flag-suite-in-ci")
**Reviewed at:** HEAD `2efb2ab751758c24709ec66f4100595fe8338305` ("stillstats-test-only-what-changed pre-PR review 1 finding 1: name the command for each group of tests"), clean checkout, 6 files, +323 / −2.
**Delta under review:** Recheck of [adversarial review 1](pre-pr-review-1.md). The only matching fix was HEAD, after `2971c225` ("stillstats-test-only-what-changed adversarial review 1"). It changed only `.claude/rules/testing.md` (+5 / −3).
**Reviewed against:** Finding 1 and the [branch brief](../stillstats-test-only-what-changed/brief.md). Review 1 has no closure table, so the commit subject determines scope.
**Date:** 2026-12-31
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                      | Method                                                                                                                                                                          | Result                                                                                                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope         | Checked origin, loaded instructions, starting status, commit objects, fix history and the full fix diff.                                                                        | Stillstats, clean at HEAD. The fix added no test and changed neither runner.                                                                                        |
| Finding 1, mixed selection | Ran `sh docs/reviews/test-only-what-changed/repro/selection.sh` on Node v24.22.1 and compared the instructions with both configurations.                                        | Held. The old invocation passed with only 3 web tests. The two commands now prescribed ran all 3 web tests and all 33 tooling tests.                                |
| Regression check           | Extracted the parent rule and probe with `git show` into a temporary directory. Ran the parent probe and the HEAD probe from the repository root against the unchanged runners. | Held. Each single-file selection passed with the same count on both revisions. The tooling file alone under the default configuration exited 1 on both as expected. |

**Overall:** The revised rule sends each selected file to its own runner. The mixed command still omits the tooling file, which is why the rule now explicitly directs readers to split the selection.

## Prior-review closure

One fully fixed (1), none partially fixed, one untouched (2). The LOW follow-up about docs-only CI skips has no matching fix commit and remains outside this recheck.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: Following the revised instructions for the original mixed selection ran both files and passed all 36 tests.
- held: Both single-file selections and the wrong-configuration control gave identical results before and after the edit.

## Verdict

No proven break in the fix. 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW. Finding 1 no longer blocks merge.
