# Pre-PR review: stillstats#794 Trim the saved pages and use sample values (adversarial, re-check of review 3)

**Branch:** `stillstats-794-sample-pages` vs `origin/main` (merge-base `21bd815b126e6c5276568cdcf562598ade215129`, `Merge pull request #792 from nick-vogel/stillstats-671-pick-insert-owner`)  
**Reviewed at:** HEAD `862576f04e9a2bf897f1b6b7560406faea585824` (`stillstats#794 pre-PR review 3: record the two fixes`) + 0 files with uncommitted changes, 95 files total, +2,314 / -9,764 vs merge-base  
**Delta under review:** re-check of `docs/reviews/stillstats-794/pre-pr-review-3.md` (added at `9bba7ac916711add520ab1f8a47c8af791136552`, `stillstats#794 pre-PR review 3, adversarial pass`). The fix commits after it whose subject holds `pre-PR review 3 finding` are:

- `b1b8b7f6014d47891c135385253f6070e7c86b22` `stillstats#794 pre-PR review 3 finding 1: no saved video ID started with a digit` (9 files, +15 / -13)
- `42b3884b187e5b0c69a5295b353915589a6cabf6` `stillstats#794 pre-PR review 3 finding 2: the country test passed on an order by total views` (1 file, +2 / -2)

Total fix surface: 10 files changed, +17 / -15. This list matches the remediation closure table in `docs/reviews/stillstats-794/pre-pr-review-3.md` exactly. Commit `862576f04e9a2bf897f1b6b7560406faea585824` (`stillstats#794 pre-PR review 3: record the two fixes`) sits outside that list and edits only `docs/reviews/stillstats-794/pre-pr-review-3.md`.

**Reviewed against:** `docs/reviews/stillstats-794/pre-pr-review-3.md` Findings 1 and 2 and its Approach decisions, [stillstats#794](https://github.com/nick-vogel/stillstats/issues/794), [PR #809](https://github.com/nick-vogel/stillstats/pull/809), `AGENTS.md`, `.claude/rules/public-repository.md`  
**Date:** 2026-12-27  
**Reviewer:** Gemini Neon (high), adversarial pass (re-check)

## What was verified and how

| Check                                                      | Method                                                                                                                                                                                                                                                      | Result                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout, scope and SHAs                                   | Checked `git remote -v`, `git status --porcelain`, `git merge-base origin/main HEAD`, `git log` after `9bba7ac9`, and `git cat-file -t` on every cited SHA.                                                                                                 | Clean start at `862576f0`. The two `pre-PR review 3 finding` commits (`b1b8b7f6` and `42b3884b`) match review 3's closure table.                                                                                                                                                                                                          |
| 1. Finding 1 preserved repro (`digit.sh`)                  | Ran `sh docs/reviews/stillstats-794/repro/digit.sh` at HEAD and control `sh docs/reviews/stillstats-794/repro/digit.sh b1b8b7f6^`.                                                                                                                          | Held. HEAD caught the letter-first mutation (`4 failed \| 12 passed (16)`, `63 failed \| 749 passed (812)` across URL, Shorts, Content list and a fourth suite). Parent `b1b8b7f6^` passed all 810 of 810 as expected.                                                                                                                    |
| 2. Finding 1 full surface and byte parity                  | Checked `git show b1b8b7f6`, `git grep` for `ownvideo031`, `ownshort002`, `ownvideo008`, byte-exact substitution parity across all 6 edited HTML files vs `b1b8b7f6^`, and distinct/hyphen/underscore/digit-leading ID counts across all 13 saved fixtures. | Held. Zero old IDs remain outside `pre-pr-review-3.md`. All 6 HTML files match `b1b8b7f6^` byte for byte apart from the three 11-character swaps (`7wnVideo031`, `8wnShort002`, `9wnVideo008`). Distinct IDs stayed 260, hyphens 20, underscores 23, and digit-leading IDs went 0 to 3. Both fixture READMEs record the swaps.            |
| 3. Finding 1 parent-vs-HEAD extension suites               | Ran the 6 affected surface suites against `b1b8b7f6^` in `mktemp -d`, `youtube-url.test.ts` at HEAD, and full `pnpm exec vitest run apps/extension` at HEAD.                                                                                                | Held. Parent passed 415 tests across the 6 suites (`youtube-url.test.ts`: 75); HEAD passed 77 in `youtube-url.test.ts` (+2 positive Shorts cases) and 1,206 of 1,206 across all 36 `apps/extension` files.                                                                                                                                |
| 4. Finding 2 preserved repro (`country.sh`)                | Ran `sh docs/reviews/stillstats-794/repro/country.sh` at HEAD and control `sh docs/reviews/stillstats-794/repro/country.sh 42b3884b^`.                                                                                                                      | Held. HEAD caught the views-only country sort (`1 failed \| 32 passed (33)`). Parent `42b3884b^` passed all 33 of 33 as expected.                                                                                                                                                                                                         |
| 5. Finding 2 fixture invariants and suite                  | Inspected `git show 42b3884b`, `apps/api/src/audience.test.ts:24-135`, `apps/api/src/audience.ts:87-120`, and ran `pnpm exec vitest run apps/api/src/audience.test.ts` at HEAD.                                                                             | Held. `DE` is now `{ engagedViews: 640, views: 1060 }` in fixture and expected row, preserving the `DE`/`FR` engaged-views tie (`1060 > 820`), `ZZ` ahead of `DE` (`900 > 640` despite `950 < 1060`), and all 33 of 33 passing tests.                                                                                                     |
| 6. Typecheck, targeted Biome, `test-limits`, private guard | Ran `pnpm typecheck`, `pnpm exec biome check apps/extension/src/surfaces/youtube-url.test.ts apps/api/src/audience.test.ts`, `node lint/test-limits.mjs`, `pnpm check:private`, and `pnpm check:private --range origin/main..HEAD`.                         | Held. All 19 workspace packages typechecked, both edited test files had 0 Biome errors or warnings, `test-limits.mjs` passed, and both private checks passed.                                                                                                                                                                             |
| 7. Repo-wide `pnpm lint` and PR #809 CI                    | Ran `pnpm lint`, `pnpm exec biome check docs/reviews/stillstats-794/pre-pr-review-3.md` vs `862576f0^` in `mktemp -d`, and inspected failing CI run `52166621494` on PR #809.                                                                               | Broke outside re-check scope. `862576f0` (the closure-record commit) left a 1-space column mismatch in `docs/reviews/stillstats-794/pre-pr-review-3.md:139-143`, causing `pnpm lint` and PR #809's `CI/Lint, types, scripts and eval graders` and `CI/Lint, type check and test` checks to fail. Parent `862576f0^` passed Biome cleanly. |

**Overall:** Both worked MEDIUM findings (Findings 1 and 2) from `docs/reviews/stillstats-794/pre-pr-review-3.md` are closed by commits `b1b8b7f6` and `42b3884b`, proved by both preserved repros (`digit.sh` and `country.sh`) and parent-vs-HEAD controls, with zero regressions in the extension and audience suites, typecheck, or private checks. Outside the two fix commits, the remediation closure commit `862576f0` left a Biome table-alignment error in `docs/reviews/stillstats-794/pre-pr-review-3.md` that currently fails `pnpm lint` and PR #809 CI; run Biome format on that doc before merge.

## Prior-review closure

- **Fully fixed (2 of 2 worked; 2 of 3 total):**
  - Finding 1 (MEDIUM, digit-leading video IDs in `youtube-url.test.ts` and saved YouTube/Studio fixtures) closed by `b1b8b7f6014d47891c135385253f6070e7c86b22`.
  - Finding 2 (MEDIUM, country engaged-views vs total-views sort distinction in `apps/api/src/audience.test.ts`) closed by `42b3884b187e5b0c69a5295b353915589a6cabf6`.
- **Partially fixed:** 0.
- **Untouched / deferred (1 of 3 total):**
  - Finding 3 (LOW, `docs/reviews/creator-analytics-268/repro/repick-current-channel.sh:28,36-38`) deferred in review 3's remediation table.

## Confirmed Issues

### 1. The remediation table in `pre-pr-review-3.md` fails Biome formatting - LOW [outside re-check]

- **Location:** `docs/reviews/stillstats-794/pre-pr-review-3.md:139-143`.
- **Attribution:** Introduced outside the two re-checked fix commits, by `862576f04e9a2bf897f1b6b7560406faea585824` (`stillstats#794 pre-PR review 3: record the two fixes`). `git show 862576f0^:docs/reviews/stillstats-794/pre-pr-review-3.md` passed `pnpm exec biome check` with 0 errors in a scratch copy; HEAD exits 1 with 1 error on lines 139-143.
- **Real-world trigger:** Running `pnpm lint` locally or pushing the branch to PR #809 fails CI (`CI/Lint, types, scripts and eval graders` and `CI/Lint, type check and test` in run `52166621494`). Rated `LOW [outside re-check]` under the re-check rules because it lives in the closure-record commit rather than either fix commit and causes a loud CI lint failure rather than a silent wrong result.

**Evidence**

```markdown
| Finding | Commit | Proof | Comments added | Verify verdict |
| ---------- | ------------------------------------------------------------ | ...
| 1 (MEDIUM) | `b1b8b7f6` no saved video ID started with a digit | ...
| 2 (MEDIUM) | `42b3884b` the country test passed on an order by total views | ...
| 3 (LOW) | not worked | ...
```

**Failure mode**  
Column 2's header, separator, row 1 and row 3 are 60 characters wide while row 2 is 61 characters wide, so `pnpm exec biome check .` (invoked by `pnpm lint`) fails with 1 error and blocks the PR's CI lint job.

**Recommended fix**  
Format `docs/reviews/stillstats-794/pre-pr-review-3.md` with Biome (`pnpm exec biome format --write docs/reviews/stillstats-794/pre-pr-review-3.md`), adding the 1 padding space/hyphen in column 2 of lines 139, 140, 141 and 143.

**Remediation brief**

- **Design intent:** `pnpm lint` runs `biome check .` across all Markdown review docs in `docs/reviews/` as well as source files, so every committed review doc must match Biome's Markdown formatter.
- **Full surface:** `docs/reviews/stillstats-794/pre-pr-review-3.md:139-143` only. No other file failed `pnpm exec biome check --diagnostic-level=error .`.
- **Must preserve:** Keep all remediation table cells, SHAs, counts and prose in `docs/reviews/stillstats-794/pre-pr-review-3.md` unchanged; adjust only the table column padding.
- **Do not touch:** Do not alter the two fix commits' files (`apps/extension/...` or `apps/api/src/audience.test.ts`), which already pass Biome with 0 errors and 0 warnings.
- **Proof:** Run `pnpm exec biome check docs/reviews/stillstats-794/pre-pr-review-3.md` (currently exits 1 with 1 format error; must exit 0) and `pnpm lint`.

## Reviewed and Dismissed

- held: Finding 1 preserved repro (`sh docs/reviews/stillstats-794/repro/digit.sh`) now fails 63 of 812 tests across 4 suites (including `youtube-url.test.ts`, `shorts.test.ts` and `content-list.test.ts`) against the letter-first parser mutation, while its parent control (`b1b8b7f6^`) passed all 810 of 810.
- held: Finding 1 full surface (`b1b8b7f6`) replaced `ownvideo031`, `ownshort002` and `ownvideo008` consistently with `7wnVideo031`, `8wnShort002` and `9wnVideo008` across all 6 saved HTML pages, `apps/extension/src/surfaces/youtube-url.test.ts`, and both fixture READMEs, with byte-identical HTML otherwise, zero old IDs left outside `pre-pr-review-3.md`, and unchanged distinct/hyphen/underscore ID counts (260, 20, 23).
- held: Finding 1 regression check showed 415 passing tests across the 6 affected surface suites on `b1b8b7f6^`, 77 passing tests in `youtube-url.test.ts` (+2 positive Shorts cases) and 1,206 of 1,206 passing across all 36 `apps/extension` test files at HEAD.
- held: Finding 2 preserved repro (`sh docs/reviews/stillstats-794/repro/country.sh`) now fails 1 of 33 tests against the views-only country sort mutation, while its parent control (`42b3884b^`) passed all 33 of 33.
- held: Finding 2 fixture and regression check (`42b3884b`) updated only `DE.views` from `910` to `1060` at `apps/api/src/audience.test.ts:28,118`, preserving the `DE`/`FR` engaged-views tie, `ZZ` above `DE` on engaged views, and all 33 of 33 passing tests in `apps/api/src/audience.test.ts`.
- held: `pnpm typecheck` (19 workspace packages), `pnpm exec biome check` on both modified test files, `node lint/test-limits.mjs`, `pnpm check:private` and `pnpm check:private --range origin/main..HEAD` all passed at HEAD.

<!--
BEGIN FINDINGS
### 1 The remediation table in pre-pr-review-3.md fails Biome formatting
severity: LOW
verified: confirmed
where: docs/reviews/stillstats-794/pre-pr-review-3.md:139-143
evidence: Outside the two fix commits, closure commit 862576f0 introduced a 1-space table column width mismatch in docs/reviews/stillstats-794/pre-pr-review-3.md:139-143 that fails pnpm exec biome check docs/reviews/stillstats-794/pre-pr-review-3.md and PR #809 CI lint; parent 862576f0^ passed.
END FINDINGS
-->

## Verdict

0 CRITICAL, 0 HIGH, 0 MEDIUM and 1 LOW (`[outside re-check]`). Both worked MEDIUM findings from review 3 are closed with no proven break or regression in the fix commits. Format `docs/reviews/stillstats-794/pre-pr-review-3.md` (and this review doc when committed) so `pnpm lint` and PR #809 CI pass before merge. Finding 3 (LOW) from review 3 remains deferred as a follow-up.
