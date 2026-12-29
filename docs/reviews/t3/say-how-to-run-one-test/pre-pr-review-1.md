# Pre-PR review: Tell agents that most tests run without Docker

**Branch:** `t3/say-how-to-run-one-test` vs `origin/main`, pull request #907
**Reviewed at:** `5f62a40d`, and again at `3b81a314`. This branch has merged `main` since.
**Reviewer:** Gemini 4 Neon (high) through T3 Code, read only. The author of this record is the author of the branch.
**Date:** 2026-12-29

The passes ran as plain review tasks and not through the pass counter. This doc puts them on record. Their adversarial pass comes after it.

## Findings by pass

**Pass 1, at `5f62a40d`.** Fixed in `3b81a314`.

- MEDIUM: the section said that Postgres starts only for a test that uses it. It starts for every file of four packages, used or not.
- MEDIUM: it said that a throwaway test can sit beside any code, and the config includes only the `src/` and `test/` folders of apps and packages.
- In the pull request's text, three MEDIUM. Fixed there.

**Pass 2, at `3b81a314`.** Every sentence of the section is true on `main`.

## Confirmed Issues

None is open.
