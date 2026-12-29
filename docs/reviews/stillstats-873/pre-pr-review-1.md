# Pre-PR review: stillstats#873 Let the extension ask for lists without revenue

**Branch:** `stillstats-873-extension-no-revenue` vs `origin/main` (merge-base `51fcc0d62fdd997ce9178e7ab7cae540f1f6de17`, Merge pull request #878 from nick-vogel/stillstats-877-kept-number-formats)
**Reviewed at:** HEAD `f37aa5148cfc0ae42ffc35044dc47ffb55f9e6d4` (stillstats#873 Let the extension ask for lists without revenue), 0 uncommitted files, 0 untracked files at start, 9 files total, +107 / −22
**Reviewed against:** [stillstats#873](https://github.com/nick-vogel/stillstats/issues/873), `AGENTS.md`, `CONTEXT.md`, `README.md`, `docs/adr/0023-id-free-traces-leave-the-process.md`, global review rules (`~/.claude/rules/` and `~/.claude/docs/review/rules/`), repo rules (`.claude/rules/public-repository.md`, `testing.md`, `row-level-security-tests.md`, `youtube-test-limits.md`), and sibling review precedents in `docs/reviews/stillstats-872/`. Fresh review (`--fresh`). No separate brief, spec, plan, or prior review doc found.
**Date:** 2026-12-29
**Reviewer:** Gemini through Antigravity (Gemini Neon (High)) + verify pass

## What was verified and how

| Check                                                    | Method                                                                                                                                                                                                                                                                                                                                                                                                                      | Result                                                                                                                                                                                                                                                                              |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope and attribution                                    | Local merge-base `51fcc0d6`, `git diff`, `git status --porcelain`, `git log`, `git show`, and `git log -S`                                                                                                                                                                                                                                                                                                                  | Clean working tree at start; single commit `f37aa514` across 9 files. HEAD and tracked files stayed unchanged throughout.                                                                                                                                                           |
| Typecheck                                                | `pnpm typecheck` (`pnpm -r typecheck`) across 19 workspace projects                                                                                                                                                                                                                                                                                                                                                         | Passed (0 errors).                                                                                                                                                                                                                                                                  |
| Lint and Limits script                                   | `pnpm lint` (`biome check . && node lint/test-limits.mjs`) plus targeted `biome check` on all 9 changed files                                                                                                                                                                                                                                                                                                               | Passed. 0 diagnostics on the 9 changed files (134 pre-existing warnings elsewhere).                                                                                                                                                                                                 |
| Private-terms and diff hygiene                           | `pnpm check:private --range origin/main..HEAD` and `git diff --check 51fcc0d6`                                                                                                                                                                                                                                                                                                                                              | Passed (0 issues).                                                                                                                                                                                                                                                                  |
| Focused unit and Postgres suites                         | `pnpm test apps/api/src/video-revenue.test.ts apps/api/src/video-list.test.ts apps/api/src/traces.test.ts apps/extension/src/product-api.test.ts` (Docker / Testcontainers Postgres)                                                                                                                                                                                                                                        | 4 files, 261 tests passed (including all 6 new cases in `video-revenue.test.ts`, the 2 modified cases in `video-list.test.ts`, and all 84 tests in `product-api.test.ts`).                                                                                                          |
| Test audit against `$BASE`                               | Ran the branch's new and modified tests with `$BASE`'s `apps/api/src/routes/videos.ts`, `apps/api/src/video-list.ts`, and `apps/extension/src/product-api.ts` (via `git show` into `mktemp -d` and a Vite `load` plugin); then mutated `readsRevenue` to omit `                                                                                                                                                             |                                                                                                                                                                                                                                                                                     | isRevenueSortKey(sort.key)` | 3 skip-revenue cases in `video-revenue.test.ts`, 2 modified cases in `video-list.test.ts`, and 9 cases in `product-api.test.ts` failed red against `$BASE`. 3 revenue-sort cases in `video-revenue.test.ts` passed unchanged against `$BASE` (Finding 1) and all 3 failed red when `isRevenueSortKey(sort.key)` was removed (`{ notRead: true }` vs `{ currency: 'USD', reported: true }`). |
| Extension vs older API (`$BASE`)                         | Ran `HEAD`'s `createProductApi` (`readVideos` with `ids`, `readVideos` with `format`/`newest`, and 2-page `readUploads` across 52 uploads) against `$BASE`'s `routes/videos.ts` and `video-list.ts`                                                                                                                                                                                                                         | Passed. Older API ignored `withoutRevenue=true`; every extension call returned `{ state: 'read' }` with the expected rows.                                                                                                                                                          |
| Differential parity (`withoutRevenue` omitted, no `ids`) | Ran `lifetime`, `last28`, and `first7` video list queries against both `$BASE` and `HEAD` in `mktemp -d` and compared serialized HTTP responses and sorted Analytics queries                                                                                                                                                                                                                                                | Passed (`IDENTICAL: True` — byte-identical JSON answers and Google Analytics query strings).                                                                                                                                                                                        |
| Edge cases and request tracing                           | Temporary Vitest suite in `mktemp -d` covering no-consent channel (default sort + all 10 `consentSortKeys` directions), `window=custom` with failing revenue, `ids` + `withoutRevenue=false`, `ids` + `withoutRevenue=true` + `-estimatedRevenue`, warm revenue cache isolation, invalid values (`''`, `'1'`, `'TRUE'`, `'yes'`), two-parameter precedence (`window` + `withoutRevenue`), and `requestTrace` filter capture | All functional edge cases and tracing passed (`filters: 'withoutRevenue'`, zero IDs leaked). Precedence check confirmed Finding 2 (`twoBad` → `invalid_query`, `twoRepeats` → `invalid_window`).                                                                                    |
| Studio card cold-read benchmark                          | Ran `RUNS=1 pnpm exec vitest run --config docs/reviews/stillstats-872/repro/vitest.config.ts`                                                                                                                                                                                                                                                                                                                               | Passed. Both card reads (`ids` lifetime and `newest` `first7`) made 0 revenue queries (`videoRevenue` and `videoDailyRevenueRows` absent), both returned `{ notRead: true }`, and total cold wait was 1,365 ms (350 uploads).                                                       |
| Full repo suite and live Google check                    | Not run                                                                                                                                                                                                                                                                                                                                                                                                                     | Full monorepo `pnpm test` suite was not run in this focused review (only the 4 affected suites, 261 tests, plus the benchmark and scratch harnesses). No live Google API calls, deployed extension check, or full `$BASE` worktree checkout under the non-Claude reviewer protocol. |

**Overall:** The implementation is clean, minimal, and satisfies every acceptance criterion and invariant of stillstats#873: `withoutRevenue=true` skips revenue reads across calendar, lifetime, custom, and after-publish windows, preserves revenue reads and consent preflight on revenue/source/RPM sorts, leaves lists without `withoutRevenue` and without `ids` byte-identical to `$BASE`, records the parameter name safely in request traces, sends `withoutRevenue=true` on every extension video list read, and remains compatible with an API that does not know the parameter. Zero CRITICAL, HIGH, or MEDIUM issues were found. Three LOW items remain and do not block opening the PR.

## Approach decisions

- Strengthen revenue-sort exception tests by pairing the sorted request with a follow-up default-sort request on the same warm-cache fixture (mirroring `docs/reviews/stillstats-872/pre-pr-review-2.md` Finding 1), rather than deleting the sort tests, so the tests fail against `$BASE`, fail if `isRevenueSortKey` is removed, and prove warm-cache isolation.

## Confirmed Issues

### 1. The three new revenue-sort cases pass unchanged against `$BASE` — LOW

- **Location:** `apps/api/src/video-revenue.test.ts:854-875`
- **Attribution:** Introduced. `git show 51fcc0d6:apps/api/src/video-revenue.test.ts` has no `withoutRevenue` cases, and `git log --oneline --reverse -S'a list asked for without revenue and sorted by' 51fcc0d6..HEAD` identifies `f37aa514` (`stillstats#873 Let the extension ask for lists without revenue`).
- **Real-world trigger:** Test-coverage gap only (`tests-can-go-red`, matching the recorded precedent in `docs/reviews/stillstats-872/pre-pr-review-2.md` Finding 1). A maintainer running these three cases alone sees a green pass on `$BASE` even though `$BASE` ignores `withoutRevenue`. Capped at LOW because there is no creator-facing failure path and mutating `readsRevenue` to drop `isRevenueSortKey(sort.key)` turns all three cases red.

**Evidence**

```ts
  // Newest first, the order of rows that tie on 0 revenue, is 3, 2, 1.
  test.for([
    ['lifetime', '-estimatedRevenue', [1, 3, 2]],
    ['last28', 'otherSources', [2, 3, 1]],
    ['first7', '-rpm', [1, 2, 3]],
  ] as const)(
    'in %s, a list asked for without revenue and sorted by %s reads the revenue and runs in its order (stillstats#873)',
    async ([window, sort, order], { web, clock }) => {
      ...
      const listed = await listVideos(browser, channelId, { window, sort, withoutRevenue: 'true' })

      expect(listed.body.revenue).toEqual({ currency: 'USD', reported: true })
      expect(revenueOf(listed.body)).toEqual(order.map((n) => [`video-${n}`, revenue[n]]))
    },
  )
```

**Failure mode**

Each case issues only the revenue-sorted request. At `$BASE`, `singleQueryOf` ignores unknown `withoutRevenue=true` and `listVideos` always reads revenue when `ids === null`, so all three cases pass unchanged against `$BASE` (`3 passed | 3 failed` across the 6 new `stillstats#873` cases when running with [base-without-revenue.config.ts](repro/base-without-revenue.config.ts)).

**Recommended fix**

```diff
--- a/apps/api/src/video-revenue.test.ts
+++ b/apps/api/src/video-revenue.test.ts
@@ -870,6 +870,13 @@ describe('seam 1: revenue in the video list', () => {
       const listed = await listVideos(browser, channelId, { window, sort, withoutRevenue: 'true' })
 
       expect(listed.body.revenue).toEqual({ currency: 'USD', reported: true })
       expect(revenueOf(listed.body)).toEqual(order.map((n) => [`video-${n}`, revenue[n]]))
+
+      const defaultOrder = await listVideos(browser, channelId, { window, withoutRevenue: 'true' })
+
+      expect(defaultOrder.body.revenue).toEqual({ notRead: true })
+      expect(Object.keys(defaultOrder.body.videos[0] ?? {})).not.toEqual(
+        expect.arrayContaining([expect.stringMatching(/revenue/i)]),
+      )
     },
   )
```

**Remediation brief**

- **Design intent:** `withoutRevenue=true` skips revenue reads on non-revenue sorts even when a preceding revenue-sorted request already populated the revenue read cache, while a sort in `consentSortKeys` overrides `withoutRevenue=true` and reads revenue normally. Following the Approach decision from `docs/reviews/stillstats-872/pre-pr-review-2.md` Finding 1, keeping the revenue-sorted request first and adding a default-sort `withoutRevenue: 'true'` read afterward verifies both halves in one test and ensures every new case fails against `$BASE`.
- **Full surface:** `apps/api/src/video-revenue.test.ts:854-875` only (test name may stay or be widened to note the warm-cache non-revenue read).
- **Must preserve:** The three `[window, sort, order]` cases (`lifetime/-estimatedRevenue`, `last28/otherSources`, `first7/-rpm`), the `revenue` object and `revenueOf` order assertions on the first request, and the warm-cache ordering (sorted request first, default-sort `withoutRevenue: 'true'` request second).
- **Do not touch:** `apps/api/src/video-list.ts` (`readsRevenue` logic), `apps/api/src/routes/videos.ts`, or gateway caching; warm-cache isolation already works at `HEAD`.
- **Proof:** Run from the repository root with [base-without-revenue.config.ts](repro/base-without-revenue.config.ts). Today the base run produces 3 failures and 3 passes; after the fix all 6 `stillstats#873` cases must fail against `$BASE` and all 6 must pass on `HEAD`:

```sh
scratch=$(mktemp -d)
git show 51fcc0d62fdd997ce9178e7ab7cae540f1f6de17:apps/api/src/routes/videos.ts > "$scratch/routes-videos.ts"
git show 51fcc0d62fdd997ce9178e7ab7cae540f1f6de17:apps/api/src/video-list.ts > "$scratch/video-list.ts"
BASE_DIR="$scratch" pnpm exec vitest run --no-cache --config docs/reviews/stillstats-873/repro/base-without-revenue.config.ts --root . -t 'stillstats#873' --reporter=verbose
rm -rf "$scratch"
pnpm exec vitest run apps/api/src/video-revenue.test.ts -t 'stillstats#873'
```

### 2. `repeatedRefusals` lists `withoutRevenue` (and pre-existing `withRetentionCurve`) out of `videoListRequestOf`'s check order — LOW

- **Location:** `apps/api/src/routes/videos.ts:122-140`
- **Attribution:** Introduced for `withoutRevenue` (`f37aa514`, `git log --oneline --reverse -S'withoutRevenue' 51fcc0d6..HEAD`), mirroring a pre-existing placement of `withRetentionCurve` (`git show 51fcc0d6:apps/api/src/routes/videos.ts` line 135).
- **Real-world trigger:** No plausible user path: neither the web app nor the extension ever repeats a query parameter. Only a hand-crafted request repeating both `withoutRevenue` (or `withRetentionCurve`) and another parameter (`window` through `minImpressions`) sees a different 400 error code than two bad values of the same parameters. Capped at LOW because the input is manufactured and the request is still refused with HTTP 400.

**Evidence**

```ts
// The code a repeat of each parameter gets, in the order the checks above run, so a query with two
// repeats is refused for the first, as one with two bad values is.
const repeatedRefusals = {
  page: 'invalid_query',
  pageSize: 'invalid_query',
  includeScheduled: 'invalid_query',
  window: 'invalid_window',
  ...
  withRetentionCurve: 'invalid_query',
  withoutRevenue: 'invalid_query',
} satisfies Record<keyof VideoListQuery, ErrorCode>
```

**Failure mode**

In `videoListRequestOf` (`apps/api/src/routes/videos.ts:74-83`), `withRetentionCurve` and `withoutRevenue` are validated in the first `if` block alongside `page`, `pageSize`, and `includeScheduled`, before `window`. Verified by execution:

- `GET /api/channels/:id/videos?window=bad&withoutRevenue=yes` returns `400 { error: 'invalid_query' }`.
- `GET /api/channels/:id/videos?window=lifetime&window=last28&withoutRevenue=true&withoutRevenue=false` returns `400 { error: 'invalid_window' }`, contradicting the invariant stated at `apps/api/src/routes/videos.ts:122-123` (and the parameter order in `apps/api/src/video-list.test.ts:1859-1865`).

**Recommended fix**

```diff
--- a/apps/api/src/routes/videos.ts
+++ b/apps/api/src/routes/videos.ts
@@ -124,6 +124,8 @@ const repeatedRefusals = {
   page: 'invalid_query',
   pageSize: 'invalid_query',
   includeScheduled: 'invalid_query',
+  withRetentionCurve: 'invalid_query',
+  withoutRevenue: 'invalid_query',
   window: 'invalid_window',
   from: 'invalid_range',
   to: 'invalid_range',
@@ -134,8 +136,6 @@ const repeatedRefusals = {
   ids: 'invalid_ids',
   trafficSource: 'invalid_traffic_source',
   minImpressions: 'invalid_min_impressions',
-  withRetentionCurve: 'invalid_query',
-  withoutRevenue: 'invalid_query',
 } satisfies Record<keyof VideoListQuery, ErrorCode>
```

**Remediation brief**

- **Design intent:** `singleQueryOf` iterates `Object.keys(repeatedRefusals)` in declaration order so a request with two repeated query parameters fails with the same error code as a request with two invalid values of those parameters. Moving `withRetentionCurve` and `withoutRevenue` beside `includeScheduled` aligns `repeatedRefusals` with `videoListRequestOf`'s first validation block (and fixes the walked-past pre-existing placement of `withRetentionCurve` under `leave-the-code-better`).
- **Full surface:** `apps/api/src/routes/videos.ts:124-140` (`repeatedRefusals`). Add a paired assertion in `apps/api/src/video-list.test.ts` (under `seam 1: the video list refuses a repeated query parameter`, lines 1892-1922) checking that repeated `window` + repeated `withoutRevenue` returns `invalid_query`, matching `window=bad&withoutRevenue=yes`.
- **Must preserve:** All existing repeated-parameter tests in `apps/api/src/video-list.test.ts:1855-1922` (`format` + `sort` → `invalid_sort`, `ids` + `visibility` → `invalid_visibility`) and `apps/api/src/retention-curves.test.ts:452-453`, plus `satisfies Record<keyof VideoListQuery, ErrorCode>`.
- **Do not touch:** `apps/api/src/single-query.ts` or `videoListRequestOf`'s validation order.
- **Proof:** Run `pnpm test apps/api/src/video-list.test.ts apps/api/src/retention-curves.test.ts` after adding the precedence test (red before moving the keys in `repeatedRefusals`, green after).

### 3. Comment hygiene — LOW (aggregated)

- `apps/extension/src/product-api.ts:44-47` — `A query's parameters on the wire. With the Studio channel id, they are the key its read is kept under.` → `A query's own parameters, before readVideoList appends withoutRevenue=true. With the Studio channel id, they are the key its read is kept under.`
- `apps/extension/src/product-api.ts:100` — `The uploads read's query, but its page.` → `The uploads read's query, but its page and withoutRevenue.`

## Needs Further Investigation

None. Live Google latency savings on a real Studio card and public uploads read after deploy cannot be observed against `packages/fake-google` and are verified on production after the API and next extension release ship.

## Reviewed and Dismissed

- **Extension compatibility with an older API that does not know `withoutRevenue`** — Cleared by execution against `$BASE`'s `routes/videos.ts` + `video-list.ts`. `singleQueryOf` ignores unknown parameters (`apps/api/src/single-query.ts:15-19`), and `HEAD`'s `createProductApi` (`readVideos` with `ids`, `readVideos` with `format`/`newest`, and 2-page `readUploads` across 52 uploads) all answered `{ state: 'read' }` with the expected rows.
- **Differential parity when `withoutRevenue` and `ids` are omitted** — Cleared by execution. Comparing `HEAD` against `$BASE` on `lifetime`, `last28`, and `first7` returned byte-identical HTTP status codes, JSON bodies, and sorted Google Analytics query strings.
- **Extension video list caller coverage (`apps/extension/src/product-api.ts`)** — Cleared. `git grep '/api/' apps/extension/` and `git grep 'fetch(' apps/extension/src/` confirm `product-api.ts` is the only API caller and `readVideoList` (`product-api.ts:244`) is the only `/videos` requester, covering `ids`, `format`/`newest`, and every page of `readUploads`. Neither `parametersOf` nor `uploadsParameters` includes `withoutRevenue`, so duplicate query parameters cannot be emitted.
- **No-consent channel with `withoutRevenue=true`** — Cleared by execution. Default sort returns `200` with `revenue: { notRead: true }` and 0 revenue queries; all 10 revenue/source/RPM sort combinations (`consentSortKeys`, ascending and descending) fail preflight with `403 { refusal: 'consent_missing' }` and 0 Google calls.
- **Edge-case matrix (`window=custom`, `ids` + `withoutRevenue=false`, `ids` + `withoutRevenue=true` + revenue sort, warm revenue cache isolation, malformed `withoutRevenue` values)** — Cleared by execution. All behave as documented in `packages/api-types/src/videos.ts:311-318`.
- **Request tracing and scrubbing (`apps/api/src/request-trace.ts:37`, `packages/reporter/src/scrub.ts`)** — Cleared by execution. `withoutRevenue` is checked by `satisfies Record<FilterName, true>`, recorded only as the filter key name (`filters: 'withoutRevenue'`), never its value, and leaks no channel or video ID.
- **Store screenshot stub (`apps/extension/test/screenshot/stub-product-api.ts:79-95`)** — Cleared by inspection. `videoListOf` reads only known parameters and ignores `withoutRevenue=true`, so store screenshot capture will not record `unanswered` requests.
- **Studio card cold-read benchmark (`docs/reviews/stillstats-872/repro/studio-card-reads.test.ts`, `RUNS=1`)** — Cleared by execution. Both card reads (`ids` lifetime and `newest` `first7`) skipped all revenue queries (`revenue: [{ notRead: true }, { notRead: true }]`) in 1,365 ms total.
- **Pre-existing `VideoListRevenue` / `VideoListRevenueNotRead` mutual `never` gap (`packages/api-types/src/videos.ts:421-455`)** — Pre-existing, untouched (already recorded as Finding 1 in `docs/reviews/stillstats-872/pre-pr-review-1.md`; this branch only edited the JSDoc comment).

## Minor / nits

- `apps/api/src/video-revenue.test.ts`: no in-repo test explicitly exercises `withoutRevenue=true` on a channel without revenue consent (default sort returning `{ notRead: true }` vs revenue/RPM sort refusing `consent_missing` with 0 Google calls), or `HEAD`'s `createProductApi` against an API without `withoutRevenue`. Both were verified directly in this review and work as intended; optional coverage if desired.

## Test quality

Tests added/modified: 6 new runtime cases in `apps/api/src/video-revenue.test.ts` (two `test.for` blocks of 3), 2 modified validation cases in `apps/api/src/video-list.test.ts` (plus 1 struct field in a direct `listVideos` call), and 7 updated URL assertions across 9 test cases in `apps/extension/src/product-api.test.ts`.

- Red against `$BASE`: 3 of 6 new cases in `video-revenue.test.ts` (`lifetime`, `last28`, `first7` with `withoutRevenue: 'true'` and failing revenue queries failed `502` vs `200`), both modified cases in `video-list.test.ts` (`{ withoutRevenue: 'yes' }` and repeated `withoutRevenue`), and 9 test cases in `product-api.test.ts`.
- Green against `$BASE`: 3 of 6 new cases in `video-revenue.test.ts` (`lifetime/-estimatedRevenue`, `last28/otherSources`, `first7/-rpm` with `withoutRevenue: 'true'`). All 3 guard the `isRevenueSortKey(sort.key)` override (verified red when that clause is removed), and are tracked as Finding 1 to strengthen with a warm-cache default-sort assertion so they also fail against `$BASE`.
- Tautology / removal shapes found: 0. No removal-only tests, no self-computed expectations, no mocked units under test, no call-shaped-only assertions, no unread snapshots, and no copy assertions.

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:private --range origin/main..HEAD`, and all 4 focused test suites (261 tests) passed. Run the full `pnpm test` suite before merging per `docs/merge-rules.md`.
- **Commit hygiene:** Single clean commit `f37aa514`, no stray uncommitted files. Commit this review doc and [base-without-revenue.config.ts](repro/base-without-revenue.config.ts) if keeping the review record on the branch.
- **Likely reviewer asks:** Ordering of `withoutRevenue`/`withRetentionCurve` in `repeatedRefusals` (Finding 2) and strengthening the 3 revenue-sort tests to fail against `$BASE` (Finding 1); rollout order (API deploys before the next extension release, as stated in the issue).

## Verdict

**Ready with follow-ups (ready to open the PR as-is).** Zero CRITICAL, HIGH, or MEDIUM findings. Findings 1, 2, and 3 are all LOW and can either be addressed via `/pr-review-remediate` or tracked as follow-ups.
