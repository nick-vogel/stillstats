# Pre-PR review: stillstats#800 Recheck of findings 1 and 2

**Branch:** `stillstats-800-web-test-lines` vs `origin/main` (merge-base `0c0b1116`, "Merge pull request #812 from nick-vogel/stillstats-804-scopes-and-refund")
**Reviewed at:** HEAD `f4e11689` (stillstats#800 pre-PR review 1, remediation of findings 1 and 2) + 0 files with uncommitted changes, 0 untracked files. Branch total excluding `docs/reviews/`: 101 files, +1,179 / −4,551 (net −3,372 lines); 103 files total including `docs/reviews/`, +1,644 / −4,551.
**Delta under review:** Recheck of [pre-pr-review-1.md](pre-pr-review-1.md) (`--recheck`). The commit search after `3b27b890` (`stillstats#800 pre-PR review 1`) matches the closure table: `d4a40f08` (`stillstats#800 pre-PR review 1 finding 1: no test held the phone row disclosure's name free of em-dashes`) and `0b4359f5` (`stillstats#800 pre-PR review 1 finding 2: two rewritten Limits headers misstated what the tests cover`), 3 test files, +22 / −8.
**Reviewed against:** [pre-pr-review-1.md](pre-pr-review-1.md) (findings 1 and 2, their remediation briefs, and Approach decisions), `nick-vogel/stillstats#800`, `AGENTS.md`, `.claude/rules/` (`public-repository.md`, `testing.md`, `youtube-test-limits.md`), and the global rules (`tests-can-go-red`, `tests-state-a-rule`).
**Date:** 2026-12-27
**Reviewer:** Gemini through Antigravity (Gemini 4 Neon) + verify pass

## What was verified and how

| Check                                               | Method                                                                                                                                                                                                                                                        | Result                                                                                                                                                                                                                                                                                                      |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fix scope and commit match                          | `git log --reverse --format='%H %s' 3b27b890..HEAD --grep "pre-PR review 1 finding"` and `git diff --stat d4a40f08^ 0b4359f5`                                                                                                                                 | Matches the review 1 closure table exactly: `d4a40f08` (`apps/web/src/phone-video-list.test.ts`, +2 / −1) and `0b4359f5` (`apps/web/src/video-list.test.ts`, +16 / −4; `apps/web/src/video-step.test.ts`, +4 / −3). `f4e11689` updates only `docs/reviews/stillstats-800/pre-pr-review-1.md`.               |
| Finding 1 preserved proof                           | `node docs/reviews/stillstats-800/repro/phone-disclosure-emdash.mjs`                                                                                                                                                                                          | Exited 0 (`PASS: em-dash mutation in phoneRowDisclosureNameOf was caught`).                                                                                                                                                                                                                                 |
| Finding 1 independent parent-vs-HEAD mutation check | Loaded `git show d4a40f08^:apps/web/src/phone-video-list.test.ts` into a temporary folder (`mktemp -d`) and ran Vitest with `--no-fsModuleCache`, `enforce: 'pre'` mutation of `apps/web/src/phone-video-list.ts`, and verbose output on both parent and HEAD | Parent passed 26/26 under mutation (`exit=0`, markers `swapped-parent,mutated`); HEAD failed 1/26 (`exit=1`, marker `mutated`) on `a row disclosure is named by the video title, with no em-dash` with `AssertionError: expected 'More figures — A video' not to contain '—'`.                              |
| Finding 2 base comparison                           | `git diff 0c0b1116 -- apps/web/src/video-step.test.ts` and `diff -u` of lines 1–20 of `apps/web/src/video-list.test.ts` against `0c0b1116`                                                                                                                    | Empty diff for `video-step.test.ts` and byte-identical 16-line `// Limits:` header in `video-list.test.ts`. No lines below line 19 of `video-list.test.ts` changed, and the three dismissed `// Limits:` files (`client-settings.test.ts`, `settings.test.ts`, `apps/web/test/web.test.ts`) were untouched. |
| Affected test suites                                | `pnpm vitest run apps/web/src/phone-video-list.test.ts apps/web/src/phone-video-list-helpers.test.ts apps/web/src/video-list.test.ts apps/web/src/video-step.test.ts`                                                                                         | Green: 4 files passed, 360 tests passed (`video-list.test.ts` 293, `video-step.test.ts` 27, `phone-video-list.test.ts` 26, `phone-video-list-helpers.test.ts` 14).                                                                                                                                          |
| Lint, typecheck, and diff hygiene                   | `pnpm lint` (`biome check . && node lint/test-limits.mjs`), `pnpm exec biome check` on the 3 changed files, `pnpm --dir apps/web typecheck`, `git diff --check d4a40f08^ 0b4359f5`                                                                            | All exited 0 (0 errors on the 3 changed files; 0 `test-limits` violations).                                                                                                                                                                                                                                 |
| Public-repository privacy check                     | `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                       | Both exited 0.                                                                                                                                                                                                                                                                                              |
| Full workspace suites, build, evals, browser walk   | Not rerun in this recheck of two test-only fix commits (3 test files, +22 / −8)                                                                                                                                                                               | Not run.                                                                                                                                                                                                                                                                                                    |

**Overall:** Both MEDIUM blockers from review 1 are cleanly closed with zero regressions. The phone row disclosure test now catches em-dash regressions in `phoneRowDisclosureNameOf` through the rendered `aria-label` without reviving a separate unit test, and both `// Limits:` headers in `video-step.test.ts` and `video-list.test.ts` match merge-base `0c0b1116` byte for byte. Zero new findings were introduced; the two LOW items from review 1 remain deferred.

## Prior-review closure

Two fully fixed, zero partial, two untouched (deferred LOWs), zero closed through documentation alone.

- **1 (MEDIUM), closed (`d4a40f08`).** `apps/web/src/phone-video-list.test.ts:245` now asserts `expect(disclosure?.getAttribute('aria-label')).not.toContain('\u2014')` on the rendered `.video-list-phone-disclosure` button (after asserting `title` is truthy and `aria-label` contains `title`), covering both `phoneRowDisclosureNameOf` (`apps/web/src/phone-video-list.ts:34-36`) and its `PhoneVideoList.tsx:115` wiring. Confirmed via both the preserved repro and an uncached parent-vs-HEAD mutation run showing the exact assertion failure on HEAD. `apps/web/src/phone-video-list-helpers.test.ts` stayed untouched as specified.
- **2 (MEDIUM), closed (`0b4359f5`).** Restored the `0c0b1116` `// Limits:` headers in `apps/web/src/video-step.test.ts:1-5` and `apps/web/src/video-list.test.ts:1-16` byte for byte. `apps/web/src/video-step.test.ts` now has zero diff against `$BASE`, `apps/web/src/video-list.test.ts` preserves all test removals below line 19, and the three dismissed header updates (`client-settings.test.ts`, `settings.test.ts`, `apps/web/test/web.test.ts`) were left untouched.
- **3 and 4 (LOW), deferred.** `chunkGateOf()` initial state (`apps/web/src/chunk-gate.ts:5-23`) and the two single-element `test.each` tables in `apps/web/src/date-range-picker.test.ts:475,488` remain open from review 1 and had no fix commits to recheck.

## Approach decisions

- Carried forward from review 1 unchanged: keep the phone row disclosure em-dash guard on the rendered `aria-label` in `apps/web/src/phone-video-list.test.ts` rather than reviving a separate unit test in `phone-video-list-helpers.test.ts`, and keep `// Limits:` headers untouched unless the branch removed the behaviour the header described.

## Confirmed Issues

None.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- `apps/web/src/phone-video-list.test.ts:233-246` (`disclosure?.getAttribute('aria-label')` optional chaining) — line 244 already asserts `expect(title).toBeTruthy()` and `expect(disclosure?.getAttribute('aria-label')).toContain(title)`, so a missing button or missing `aria-label` fails line 244 before line 245 runs; line 245 cannot silently pass on `undefined`.
- `apps/web/src/video-list.test.ts:1-16` and `apps/web/src/video-step.test.ts:1-5` — restored lines are comment-only `// Limits:` headers matching `0c0b1116` byte for byte, passing `node lint/test-limits.mjs` and Biome with zero behavioural change to any test.

## Minor / nits

None in the fixes.

## Test quality

- **Tests added or modified in the rechecked fixes:** 1 test assertion strengthened (`apps/web/src/phone-video-list.test.ts:233-246`), 0 tests added or removed.
- **Red-to-green verified:** Parent (`d4a40f08^`) passed 26/26 when `phoneRowDisclosureNameOf` emitted `\u2014`; HEAD failed 1/26 on the strengthened assertion with `expected 'More figures — A video' not to contain '—'`.
- **Tautology / removal-test shapes found:** 0.

## Before opening the PR

- **CI readiness:** Affected suites (4 files / 360 tests), `apps/web` typecheck, `pnpm lint`, `pnpm check:private`, and `pnpm check:private --range origin/main..HEAD` are all green.
- **Commit hygiene:** Working tree is clean except for this review doc. Commit `docs/reviews/stillstats-800/pre-pr-review-2.md` with subject `stillstats#800 pre-PR review 2` before opening the PR.
- **Likely reviewer asks:** Update the PR description's net line count to `−3,372` across 101 non-review files (`git diff --shortstat 0c0b1116 -- . ':(exclude)docs/reviews'`) and list any retained December 2026 audit items with reasons as issue #800 requests.

## Verdict

**Ready with follow-ups.** Zero CRITICAL, HIGH, MEDIUM, or new LOW findings. Both review 1 MEDIUM blockers (findings 1 and 2) are closed with no regressions. Review 1 LOW findings 3 and 4 remain deferred and non-blocking.
