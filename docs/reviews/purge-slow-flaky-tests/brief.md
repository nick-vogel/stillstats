# purge-slow-flaky-tests: the brief

This branch has no issue. This file stands in for one: its acceptance criteria are what the review and the adversarial pass check the branch against. Review docs for this branch go in this folder.

## The problem

The suite feels slow, flaky and full of tests nobody would miss. I want the ones that earn nothing gone, the ones that catch mistakes marked and kept, and CI to answer sooner.

## Acceptance criteria

1. A baseline comes first: local test time over 10 full runs, CI wall time, and how often CI fails for no good reason over the last 30 days.
2. The tests that caught a mistake or a regression in the last 30 days, in pull request CI or in a local agent run, are listed in `good-tests.md` here. None of them is deleted or weakened.
3. Every other test is marked keep, trim or delete. A deleted test is one of these: it cannot fail, the types already prove it, it tests the framework and not this code, it only checks that a removed feature is still gone, or another named test fails on every break it would catch.
4. A deleted or trimmed test loses no protection: a break of the behaviour it covered still turns a named test red. Row-level security tests stay as they are.
5. The checks that CI makes on a pull request stay the same ones, under the same names. Images that a push to main builds, and the checks a release and a rollback run, do not change.
6. CI wall time is lower than the baseline. If the purge alone does not lower it, the branch finds what holds it up and fixes that.
7. The pull request gives the numbers before and after, each with its set and its count.
