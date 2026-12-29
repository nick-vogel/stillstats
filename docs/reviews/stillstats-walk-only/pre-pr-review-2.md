# Pre-PR review: stillstats-walk-only Recheck of walk report test fixes

**Branch:** `stillstats-walk-only` vs `origin/main` (merge-base `2a9a682d113d9ccafdad8dc16db261a0cce55f98`, "Merge pull request #884 from nick-vogel/stillstats-881-cache-windows")
**Reviewed at:** HEAD `2fcada6abfa6d3df6740d81fb0713bc02a07fdf9` ("stillstats-walk-only pre-PR review 1 closure"), 0 uncommitted files, 0 untracked files. Branch total 8 files, +457 / -16 (excluding `docs/reviews/`: 6 files, +179 / -16).
**Delta under review:** Recheck of [pre-pr-review-1.md](pre-pr-review-1.md), added in `8e90e2ebfe42003817a8512796c4ef11e6109129` ("stillstats-walk-only pre-PR review 1"). The commit search after `8e90e2eb` matches the closure table: two fix commits (`f5edc53f` and `613d51df`) touching 1 file (`apps/site/test/screenshot/walk-report.test.ts`), +16 / -4.
**Reviewed against:** `docs/reviews/stillstats-walk-only/brief.md`, review 1 findings 1 and 2 and their remediation briefs, `AGENTS.md`, `.claude/rules/` (`public-repository`, `testing`), and global rules (`tests-can-go-red`, `tests-state-a-rule`).
**Date:** 2026-12-29
**Reviewer:** Gemini through Antigravity (Gemini Neon, high reasoning effort) + verify pass

Local runs used Node v26.3.0, while `package.json` asks for `>=24.22.1 <25`.

## Fix commits in order

- `f5edc53fdd8f2d85ee36f7c4c3b278bb26e89db5` stillstats-walk-only pre-PR review 1 finding 1: a failing part of the walk could read as the full walk with every test green
- `613d51dfc50fefe4c02a6902ac1c1a52fd5aec14` stillstats-walk-only pre-PR review 1 finding 2: the test missed a text that picked a step being reported as picking none

## What was verified and how

Each parent-vs-HEAD comparison used `git show` into a temporary folder from `mktemp -d` and ran Vitest directly against that folder.

| Check                                               | Method                                                                                                                                                                                                     | Result                                                                                                                                                                                                     |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fix scope and SHAs                                  | `git log --reverse "$DOC_AT"..HEAD --grep "pre-PR review 1 finding"`, `git show` on `f5edc53f` and `613d51df`, `git diff --stat "$DOC_AT"..HEAD -- ':!docs/reviews/'`, `git cat-file -t` on all cited SHAs | Both fix commits match review 1's closure table; only `apps/site/test/screenshot/walk-report.test.ts` changed (+16 / -4); working tree clean; all SHAs verified                                            |
| Finding 1 proof against `$BASE`                     | Copied `$BASE:apps/site/test/screenshot/walk-report.ts` (`2a9a682d`) into `mktemp -d` and ran Vitest with `f5edc53f^` vs HEAD `walk-report.test.ts`                                                        | Before fix (`f5edc53f^`): 2 of 3 `--only` tests failed (the failing partial-walk test passed green). At HEAD: 3 of 3 `--only` tests fail, including line 130 (`not.toContain('The browser walk failed.')`) |
| Finding 1 real-world trigger check                  | Mutated `walk-report.ts` in `mktemp -d` so only the passing verdict checks `run.only.length === 0` (`run.only.length === 0 \|\| !passed`), then ran HEAD `walk-report.test.ts`                             | Failed 1 of 10 tests, specifically the updated test at line 130 (`not.toContain('The browser walk failed.')`)                                                                                              |
| Finding 2 proof against mutant                      | Stubbed `walk-only.ts` in `mktemp -d` with `textsWithNoStep = (o) => [...o]` and ran `walk-report.test.ts -t "a picked text that no step holds"` with `613d51df^` vs HEAD                                  | Before fix (`613d51df^`): 1 passed (missed matched text leaking into unmatched output). At HEAD: 1 failed at line 143 (`not.toContain('"account menu"')`)                                                  |
| Screenshot unit suite (HEAD)                        | `pnpm exec vitest run apps/site/test/screenshot/`                                                                                                                                                          | Passed: 7 files, 42 tests (`walk-report.test.ts` 10/10, `walk-only.test.ts` 8/8)                                                                                                                           |
| Typecheck, lint, private terms                      | `pnpm --filter @creator-analytics/site typecheck`, `pnpm exec biome check apps/site/test/screenshot/walk-report.test.ts`, `pnpm check:private --range origin/main..HEAD`                                   | All exited 0 cleanly                                                                                                                                                                                       |
| Full `pnpm test:browser` and wider workspace suites | Not rerun in this recheck                                                                                                                                                                                  | Both fix commits touched only `walk-report.test.ts`; no code run by `pnpm test:browser` changed since `10b1407d`, where review 1's closure records a 325-step full walk pass                               |

**Overall:** Both MEDIUM findings from review 1 are closed, and neither fix introduced a regression. Both new assertions fail red against their parent failure modes and pass green on HEAD alongside the rest of the screenshot unit suite, site typecheck, Biome, and private-term checks. Review 1's Finding 3 (LOW) remains deferred and does not block the pull request.

## Prior-review closure

Two fully fixed, zero partial, one untouched (LOW, deferred), and zero closed through documentation alone.

- **1 (MEDIUM), closed.** `f5edc53f` switched the failing partial-walk test to a CSP violation and asserted the violation output, the absence of `"The browser walk failed."`, and the presence of `--only` and `pull request`. All 3 `--only` tests now fail red against `$BASE`'s `walk-report.ts`, and the updated test catches the stated partial-guard trigger in `walk-report.ts`.
- **2 (MEDIUM), closed.** `613d51df` removed the stray comma in the negative assertion at `apps/site/test/screenshot/walk-report.test.ts:143`. The test now fails red when a matched `--only` text leaks into the unmatched report lines.
- **3 (LOW), deferred.** `apps/site/test/screenshot/walk-only.ts` handling of bare `--` and leading `--` before `--only` remains untouched, as noted in review 1's closure table (the gate fixes MEDIUM and above).

## Approach decisions

Carried forward from review 1 (no new mechanism added in this recheck):

- Strip a leading `--` only when arguments follow it (`argv[0] === '--' && argv.length > 1`), and reject any remaining `option-terminator` token with `parseArgs({ ..., tokens: true })`, combining the pnpm `--` forwarding precedent in `apps/api/src/cold-cache-walk.ts:431` and `apps/api/src/perf-pull.ts:106` with the bare-`--` rejection in `scripts/check-private-terms.mjs:53` (applies if Finding 3 is taken up as a follow-up).

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- Existing `failedSteps` coverage (`apps/site/test/screenshot/walk-report.test.ts:85-92`) and `violations` coverage (`walk-report.test.ts:23-41`): checked in the diff of `f5edc53f`; switching the failing partial-walk test from `failedSteps` to `violations` did not remove coverage of `failedSteps`, which stays tested directly at lines 85 to 92.
- `apps/site/test/screenshot/walk-report.ts`: unchanged between `10b1407d` and HEAD (`2fcada6a`), as specified by both briefs' "Do not touch" sections.

## Minor / nits

None in the fixes.

## Test quality

Two existing tests in `apps/site/test/screenshot/walk-report.test.ts` were tightened (`f5edc53f` and `613d51df`). Both were verified red against their target regressions (`$BASE` `walk-report.ts`, a partial-guard mutant, and a `textsWithNoStep` mutant) and green on HEAD (10/10). Zero tautologies or removal-only assertions remain in the changed tests.

## Before opening the PR

- **CI readiness:** `pnpm exec vitest run apps/site/test/screenshot/` (42/42), `pnpm --filter @creator-analytics/site typecheck`, `pnpm exec biome check apps/site/test/screenshot/walk-report.test.ts`, and `pnpm check:private --range origin/main..HEAD` all pass on HEAD (`2fcada6a`). Review 1's closure records a passing 325-step full `pnpm test:browser` run at `10b1407d`, and no runtime or browser-walk file changed after `10b1407d`.
- **Commit hygiene:** Only this review document (`docs/reviews/stillstats-walk-only/pre-pr-review-2.md`) was added during the recheck; HEAD and the working tree are otherwise untouched. Run `pnpm check:private --range origin/main..HEAD` again after committing this doc before pushing.
- **Likely reviewer asks:** Mention the passing full `pnpm test:browser` (325 steps) run in the pull request description and note that Finding 3 (LOW, `--` forwarding/bare `--` in `walk-only.ts`) is deferred as a follow-up.

## Verdict

**Ready to open a PR with follow-ups.** Zero CRITICAL, HIGH, or MEDIUM findings remain, and both review 1 blockers are closed with no regressions. Review 1 Finding 3 (LOW, `walk-only.ts` `--` handling) can ship as a follow-up ticket.
