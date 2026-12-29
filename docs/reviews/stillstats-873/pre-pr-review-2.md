# Pre-PR review: stillstats#873 Extension lists without revenue (adversarial)

**Branch:** `stillstats-873-extension-no-revenue` vs `origin/main` (merge-base `51fcc0d62fdd997ce9178e7ab7cae540f1f6de17`, "Merge pull request #878 from nick-vogel/stillstats-877-kept-number-formats")
**Reviewed at:** HEAD `8380977f419c9493548f5c1ccfa0e93463edb6f5` (stillstats#873 pre-PR review 1) + 0 files with uncommitted changes, 11 files total, +344 / −22
**Reviewed against:** stillstats#873, the extension and trace requirements of creator-analytics#1037, AGENTS.md, repository and global review rules, ADRs 0003, 0006, 0008, 0013, 0016, 0023 and 0025
**Date:** 2026-12-29
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                      | Method                                                                                                                                                                                   | Result                                                                                                                                                                                                                                              |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope         | Checked the remote, loaded instructions, review source, commit objects, status and merge base.                                                                                           | Clean start. README, API route, list, trace and two API tests, extension client and test, shared video types and two earlier review artifacts. Excluded prior review material from the attack.                                                      |
| Callers and release        | Searched tracked files for the route, request types, query builders, trace middleware and list reads. Inspected the diff for releases.                                                   | The web builder sends no new key. All three extension list paths use one helper. No release or version change. API first and extension with its next release remain operational steps. The types and README have no separate asynchronous behavior. |
| Project suite              | `pnpm test --no-cache` on Node 24.16.0, below the project's engine minimum.                                                                                                              | 8,397 passed, 2 expected failures and 2 timeouts at `apps/api/src/user-quota.test.ts:62,93`. The full run was red.                                                                                                                                  |
| Quota rerun                | `pnpm exec vitest run --no-cache apps/api/src/user-quota.test.ts` on Node 24.22.1, unchanged timeouts.                                                                                   | All 20 passed. The two cases use Audience reads and did not reproduce a list failure.                                                                                                                                                               |
| Focused suites             | `pnpm exec vitest run --no-cache apps/api/src/video-revenue.test.ts apps/api/src/video-list.test.ts apps/api/src/traces.test.ts apps/extension/src/product-api.test.ts` on Node 24.22.1. | 261 passed in four files. All probes below used Node 24.22.1, with the repository's Postgres harness for API requests.                                                                                                                              |
| 1. Consent                 | Requested all five monetary sorts in both directions with the flag and no revenue consent in first7.                                                                                     | Held. All ten returned 403 with `consent_missing` before any new Google request.                                                                                                                                                                    |
| 2. Concurrent clients      | Raced omitted, true, false and named-video requests for lifetime and first7. Reversed the request order on warm data.                                                                    | Held. Each answer kept the correct revenue marker and row fields. Explicit false preserved the named-video exception.                                                                                                                               |
| 3. Revenue sorts           | Compared flagged and ordinary lifetime rows for both directions of all five keys, with and without an ID list.                                                                           | Held. All 20 pairs matched, including ad revenue, Premium and RPM.                                                                                                                                                                                  |
| 4. Revenue outage          | Failed only revenue reads on a custom two-day range and first7. Checked the ordinary list and a flagged RPM sort as controls. Also ran the ticket's lifetime, last28 and first7 cases.   | Held. Flagged ordinary lists returned 200 with the expected figures, no revenue read and `notRead: true`. Both controls returned 502 on each probe window.                                                                                          |
| 5. Required metrics        | Failed the per-video engaged views queries on lifetime and first7, leaving the flag on.                                                                                                  | Held. Both returned 502 with `google_failed`.                                                                                                                                                                                                       |
| 6. New API                 | Ran the real extension client through the API for named videos, ten newest videos and two concurrent readers of 51 uploads.                                                              | Held. One flag on each of four list requests, one shared two-page read, 51 distinct videos and no revenue queries.                                                                                                                                  |
| 7. Older API               | Repeated the client run in a temporary copy using the merge base's route, list and trace modules from `git show`. An initial loader override still ran HEAD and was discarded.           | Held. The comparison returned revenue and all ten videos. Both readers got all 51 uploads. The named-video request still worked.                                                                                                                    |
| 8. Trace privacy           | Recorded concurrent successful and rejected calls with a repeated flag, unknown name and marker values through the reporter transport.                                                   | Held. Filter names were `ids,withoutRevenue` and `withoutRevenue`. The envelopes omitted the supplied values, unknown name, email and identifiers.                                                                                                  |
| 9. Paging failure          | Ran the extension tests for first- and second-page refusals, timeouts, dropped requests, invalid responses, retry and session clearing.                                                  | Held. Failed pages returned no partial list. A subsequent read could retry.                                                                                                                                                                         |
| 10. Invalid flag           | Tried eleven values or combinations including empty, numeric, mixed case, whitespace, Unicode, 10,000 characters and matching or conflicting repeats with IDs and an RPM sort.           | Held. Each returned 400 with `invalid_query` before any new Google request.                                                                                                                                                                         |
| 11. Two invalid parameters | Compared two bad values with two repeated keys in both address orders through the signed-in route.                                                                                       | Broke. Finding 1.                                                                                                                                                                                                                                   |
| 12. Regression sensitivity | Ran 11 selected API and extension cases in temporary copies with base production modules, then with the flag incorrectly overriding every monetary sort.                                 | Held. Eight assertions failed on the base. The three sort cases passed there because the old API ignores the flag. All three failed on the incorrect priority and the other eight passed.                                                           |

**Overall:** The new extension worked with both API versions. The only demonstrated defect changes which error a caller receives for a doubly malformed query. Fake Google exercises list behavior locally. It cannot verify live quota, production latency or store rollout.

## Confirmed Issues

### 1. Repeating both the revenue flag and sort reports the wrong first error — LOW

- **Location:** `apps/api/src/routes/videos.ts:79-87,122-138`
- **Attribution:** Introduced. `git show 51fcc0d6:apps/api/src/routes/videos.ts` shows the old refusal table at lines 121-135 had no revenue flag. `git log --oneline --reverse -S'withoutRevenue' 51fcc0d6..HEAD -- apps/api/src/routes/videos.ts` identifies `f37aa514` (stillstats#873 Let the extension ask for lists without revenue). The same ordering discrepancy for the older retention flag predates this change.
- **Real-world trigger:** A caller would have to assemble a URL with both keys twice. Neither shipped builder does so. LOW cap for a manufactured request. Reassess if a shipped builder starts appending both parameters to an existing query and a caller depends on the specific error.

**Evidence**

`videoListRequestOf` checks the new flag with the other booleans before parsing the window or sort. The table that decides the first repeat instead ends with the following entries.

```ts
  sort: 'invalid_sort',
  format: 'invalid_format',
  visibility: 'invalid_visibility',
  ids: 'invalid_ids',
  trafficSource: 'invalid_traffic_source',
  minImpressions: 'invalid_min_impressions',
  withRetentionCurve: 'invalid_query',
  withoutRevenue: 'invalid_query',
```

**Failure mode**

The existing contract at `apps/api/src/video-list.test.ts:1891-1905` gives two repeated parameters the same priority as two bad values, regardless of URL order. Invalid values for both keys return `invalid_query`. Repeating each key with two valid values returns `invalid_sort` in both orders. All four requests fail with HTTP 400.

**Recommended fix**

Move only the `withoutRevenue: 'invalid_query'` entry immediately after `includeScheduled` in the route's repeat table. Add both address orders to the existing two-repeat regression test, with the two-invalid-value case as a control.

**Remediation brief**

- **Design intent:** A list rejects repeated recognized parameters before reading channel data. The route owns validation priority. The shared single-value reader walks the route's table in key order and returns the first repeat's error.
- **Full surface:** Move the key at `apps/api/src/routes/videos.ts:138` to follow line 127, matching lines 74-87. Extend `apps/api/src/video-list.test.ts:1891-1905` using the list helper at lines 78-86. The single-value reader at `apps/api/src/single-query.ts:14-20` and its route caller at `apps/api/src/routes/videos.ts:147-152` need no change.
- **Must preserve:** Keep HTTP 400, the existing order among all older keys, unknown-key handling, and the single-repeat and sort-before-format cases in `video-list.test.ts`. Keep revenue reads, consent and extension URLs as covered by `video-revenue.test.ts` and `product-api.test.ts`. The move adds no retry or fallback. Other simultaneous repeats must still stop at the first recognized key in table order.
- **Do not touch:** Leave the older retention flag, shared reader, trace filter and both client builders alone. The standalone malformed-value, trace and client checks held.
- **Proof:** `docs/reviews/stillstats-873/repro/query-order.test.ts` and `docs/reviews/stillstats-873/repro/query-order.config.ts`. Run from the repository root. The assertion currently fails on the third and fourth responses and should pass after the move.

```bash
pnpm exec vitest run --config docs/reviews/stillstats-873/repro/query-order.config.ts --root . --no-cache
```

## Reviewed and Dismissed

- held: All ten flagged monetary sorts without consent stopped before Google.
- held: Concurrent cold and warm reads kept the ordinary and omitted revenue answers separate.
- held: All monetary sort directions agreed with the ordinary list, including the named-video cases.
- held: A revenue outage left the other figures available only where revenue was optional and skipped.
- held: Required metrics failures still surfaced in both list paths.
- held: The extension sent the flag once for each named, comparison and paged request on HEAD.
- held: The merge-base API ignored the extra key and the current extension consumed its results.
- held: The trace kept recognized names once and omitted the test identifiers and query values.
- held: A failed uploads page yielded no partial result and did not prevent a later retry.
- held: Malformed or repeated flags alone failed before new Google reads.
- held: The selected assertions detected missing parameter support or a broken sort exception in the respective controls.

## Verdict

0 CRITICAL, 0 HIGH, 0 MEDIUM, 1 LOW. Finding 1 is a follow-up. No finding blocks the merge. The failed full run cannot authorize a merge. A green full suite is still required.
