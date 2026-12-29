# Pre-PR review: stillstats#858 Repeated uploads page tokens, review 2 recheck (adversarial)

**Branch:** `stillstats-858-uploads-repeated-page-token` vs `origin/main` (merge-base `27f14e61`, Merge pull request #856 from nick-vogel/t3/clean-up-prs-issues-stillstats)
**Reviewed at:** HEAD `962a20ad9d659395294b609ca3aa8f5f28a2cd2e` (stillstats#858 pre-PR review 2, table formatted), clean tree at start, 7 files total, +930 / -8
**Delta under review:** Only the two fixes for [pre-PR review 2](pre-pr-review-2.md), 3 files, +212 / -31
**Reviewed against:** [stillstats#858](https://github.com/nick-vogel/stillstats/issues/858), both remediation briefs, ADRs 0003 and 0025
**Date:** 2026-12-28
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

The commit search after review 2 was added matched its closure table exactly.

1. `a7251421` stillstats#858 pre-PR review 2 finding 1: rows answered again beside new ones no longer make a short list look whole
2. `f2d5824f` stillstats#858 pre-PR review 2 finding 2: the fifth page with no new upload fails the read even when it would end the list

The fixes changed `packages/youtube-gateway/src/reads/uploads.ts` (+37 / -16), `packages/youtube-gateway/src/reads/uploads.test.ts` (+90 / -13) and `apps/api/src/kept-uploads.test.ts` (+85 / -2). Only the review record changed after the second fix.

## What was verified and how

| Check                                    | Method                                                                                                  | Result                                                                                                                                                      |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope                       | Verified origin, loaded instructions, branch, starting status, commit objects and both diffs            | Correct repository and branch. Both fixes in scope.                                                                                                         |
| Project suite                            | `pnpm test` on Node 24.22.1                                                                             | 364 files passed, 8,377 tests passed, 2 expected failures.                                                                                                  |
| Changed suites                           | `pnpm test apps/api/src/kept-uploads.test.ts packages/youtube-gateway/src/reads/uploads.test.ts`        | 45 passed, including the miss and refresh cases for all three short lists.                                                                                  |
| 1. Overlapping pages                     | `pnpm exec vitest run --config docs/reviews/stillstats-858/repro/vitest.config.ts --root . -t overlap`  | Held. Both reads on a miss returned `google_failed`. Both stale reads returned 152 uploads. Each pair made eight playlist calls.                            |
| 2. Fifth page without progress           | `pnpm exec vitest run --config docs/reviews/stillstats-858/repro/vitest.config.ts --root . -t fifth`    | Held. Both endings refused the miss and retry, with 12 playlist calls per case.                                                                             |
| 3. Row counting before and after fix 1   | Ran the same 30 gateway tests from HEAD against the first parent and the first fix in temporary folders | Held. Six row-count failures cleared. All 22 previously passing cases still passed, including first title, order and distinct positions for the same video. |
| 4. Progress limit before and after fix 2 | Repeated that comparison with the second parent and HEAD                                                | Held. Both fifth-page failures cleared. All 28 previously passing cases still passed, including both fourth-page endings and progress after four pages.     |

For the comparisons, `git show` supplied the uploads implementation and its two local dependencies at `a8a28583` (stillstats#858 pre-PR review 2, headings in the template's shape), `a7251421` and HEAD. The same gateway test file ran on each with a separate temporary root. The failures on the parents were assertions on returned lists.

**Overall:** Neither saved failure can put a short list in the cache on these inputs. Failed refreshes leave the full list available and the next read retries. The responses were scripted. Only a signed-in read of a real channel can establish whether Google returns these sequences.

## Prior-review closure

Two MEDIUM findings fully fixed, zero partially fixed, zero untouched.

1. The walk counts each [playlist position](https://developers.google.com/youtube/data/reference/rest/v3/playlistItems) once. Where positions are missing, the first page's count for that video and the known position count never add together. The 70 distinct rows in the overlap case fall short of the [reported total](https://developers.google.com/youtube/data/reference/rest/v3/playlistItems/list) of 152 even with the two-row allowance.
2. The walk checks for five consecutive pages without a new upload before either successful exit. A page with a new upload still resets the count first.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: Overlapping pages failed on the cold read and retry. Two refresh attempts left the 152-upload list intact.
- held: The fifth page without progress failed with no next token and with an empty page repeating its token.
- held: Counting distinct rows preserved legitimate duplicate entries, first-item metadata, playlist order and normal quota costs.
- held: Both fourth-page endings still succeeded, and a useful page after four pages without progress still let the read finish.

## Verdict

No proven break. Zero CRITICAL, HIGH, MEDIUM or LOW findings. Neither prior finding remains a merge blocker.
