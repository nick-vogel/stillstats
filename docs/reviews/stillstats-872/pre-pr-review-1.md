# Pre-PR review: stillstats#872 Leave revenue out of a list asked for named videos

**Branch:** `stillstats-872-named-videos-no-revenue` vs `origin/main` (merge-base `eca1fc7f2883d9abad421acdd6db9d8f3aa328ad`, Merge pull request #867 from nick-vogel/release-2026.12.28)
**Reviewed at:** HEAD `58b83b1c960bd313d928b27f9fb682047824e048` (stillstats#872 Leave revenue out of a list asked for named videos), 0 uncommitted files, 0 untracked files at start, 8 files total, +316 / −16
**Reviewed against:** [stillstats#872](https://github.com/nick-vogel/stillstats/issues/872), `AGENTS.md`, `CONTEXT.md`, `README.md`, global review rules (`~/.claude/rules/` and `~/.claude/docs/review/rules/`), and repo rules (`.claude/rules/public-repository.md`, `testing.md`, `row-level-security-tests.md`, `youtube-test-limits.md`). Fresh review (`--fresh`). No separate brief, spec, plan, or prior review doc found.
**Date:** 2026-12-28
**Reviewer:** Gemini through Antigravity (Gemini Neon (High)) + verify pass

## What was verified and how

| Check                                         | Method                                                                                                                                                                                                                                                                                                                                                                                             | Result                                                                                                                                                                                                                                                                                                     |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope and attribution                         | Local merge-base `eca1fc7f`, `git diff`, `git status --porcelain`, `git log`, `git show`, and `git log -S`                                                                                                                                                                                                                                                                                         | Clean working tree at start; single commit `58b83b1c` across 8 files. HEAD and tracked files stayed unchanged throughout.                                                                                                                                                                                  |
| Typecheck                                     | `pnpm typecheck` (`pnpm -r typecheck`) across all 19 workspace projects                                                                                                                                                                                                                                                                                                                            | Passed (0 errors).                                                                                                                                                                                                                                                                                         |
| Lint and Limits script                        | `pnpm lint` (`biome check . && node lint/test-limits.mjs`) plus targeted `biome check` on all 8 changed files                                                                                                                                                                                                                                                                                      | Passed. 0 diagnostics on the 8 changed files (134 pre-existing warnings elsewhere).                                                                                                                                                                                                                        |
| Private-terms and diff hygiene                | `pnpm check:private --range origin/main..HEAD` and `git diff --check origin/main`                                                                                                                                                                                                                                                                                                                  | Passed (0 issues).                                                                                                                                                                                                                                                                                         |
| Focused unit and Postgres suites              | `pnpm test apps/api/src/video-revenue.test.ts apps/api/src/video-list.test.ts apps/web/src/video-list.test.ts apps/extension/src/product-api.test.ts` (Docker 28.3.0 / Testcontainers Postgres)                                                                                                                                                                                                    | 4 files, 544 tests passed (including all 6 new cases in `video-revenue.test.ts`).                                                                                                                                                                                                                          |
| Test audit against `$BASE`                    | Ran the 6 new tests in `apps/api/src/video-revenue.test.ts` with `$BASE`'s `apps/api/src/video-list.ts` (from `git show`) substituted via a temporary Vite `load` plugin in `mktemp -d`; then mutated `readsRevenue = ids === null` to verify the 3 revenue-sort tests go red                                                                                                                      | 3 skip-revenue tests failed red against `$BASE` (`502` vs `200`). 3 revenue-sort-with-`ids` tests passed against `$BASE` (testing the preserved exception) and all 3 failed red when `isRevenueSortKey(sort.key)` was omitted (`{ notRead: true }` vs `{ currency: 'USD', reported: true }`).              |
| Union discriminant check                      | `tsc --noEmit --strict` on [revenue-union-check.ts](repro/revenue-union-check.ts) and a scratch check of the proposed `never` fields                                                                                                                                                                                                                                                               | Confirmed Finding 1: `{ notRead: true, currency: 'USD', reported: true }`, `{ notRead: true, currency: 'USD' }`, and `{ notRead: true, reported: false }` all pass `satisfies Pick<VideoListAnswer, 'revenue'>`. Proposed fix rejects all 6 mixed shapes and preserves all valid shapes and web narrowing. |
| Edge cases and web acceptance                 | Temporary Vitest suite in `mktemp -d` testing `ids` without revenue consent (non-revenue sort and `-estimatedRevenue` / `-rpm`), `ids` on `window=custom` with failing revenue queries, and `apps/web/src/video-list.ts` helpers (`revenueNoteOf`, `listRevenueCurrencyOf`, `listCurrencyNoteOf`, `sourcesButtonShownOf`, `sourceColumnsShownOf`, `routeAfterListAnswerOf`) on `{ notRead: true }` | All 3 passed: no-consent non-revenue returns `200` with `{ notRead: true }`; no-consent revenue/RPM sorts refuse `403 consent_missing` with 0 Google calls; `custom` returns `200` with `{ notRead: true }`; web helpers emit no false notes or currency.                                                  |
| Released extensions and Studio card benchmark | Inspected `apps/extension/` at tags `extension-0.2.0`, `extension-0.3.0`, and `HEAD`; ran `docs/reviews/stillstats-872/repro/studio-card-reads.test.ts` (`RUNS=1`) against `HEAD`, `extension-0.2.0`, and `extension-0.3.0` (with `kept.ts` alongside `product-api.ts`)                                                                                                                            | All 3 passed. Zero `videoRevenue` calls on the first card read (`revenue: { notRead: true }`); full second read (`revenue: { currency: 'USD', reported: true }`). Writing only `product-api.ts` out of a tag fails on `./kept.ts` (Finding 3).                                                             |
| Full repo suite and live Google check         | Not run                                                                                                                                                                                                                                                                                                                                                                                            | Full monorepo test suite was not run in this focused review (only the 4 affected suites, 544 tests, plus the repro). No live Google API calls or deployed Studio card check; no full base checkout under the non-Claude reviewer protocol.                                                                 |

**Overall:** The core change is tight, well-scoped, and satisfies every functional acceptance criterion of stillstats#872: named-video lists skip revenue queries across calendar, lifetime, custom, and after-publish windows, return `{ notRead: true }` without row revenue fields, preserve revenue reads and consent preflight on revenue/source/RPM sorts, leave full lists and gateway caching untouched, and work with the web app and both released extensions. No CRITICAL, HIGH, or MEDIUM defects were found. Three LOW hygiene/type-guard issues remain and do not block opening the PR.

## Confirmed Issues

### 1. `VideoListRevenue` and `VideoListRevenueNotRead` do not exclude each other's fields — LOW

- **Location:** `packages/api-types/src/videos.ts:421-447`, `apps/api/test/answer-types.ts:163-166`
- **Attribution:** Introduced. At `$BASE` (`git show eca1fc7f:packages/api-types/src/videos.ts`), `VideoListAnswer['revenue']` was `VideoListRevenue | RevenueRefusal`, mutually separated by `refusal?: never`. `git log --oneline -S'VideoListRevenueNotRead' eca1fc7f..HEAD` identifies `58b83b1c`.
- **Real-world trigger:** None for users today: `apps/api/src/video-list.ts` builds `{ notRead: true }`, `{ refusal }`, and `{ currency, reported }` in separate branches and never mixes them. This is a compile-time contract gap (`nearest-in-repo-precedent` against `ChannelRevenue`'s `refusal?: never` rule in `packages/api-types/src/channel-summary.ts:113-119`). Severity is capped at LOW because there is no runtime user path.

**Evidence**

```ts
export interface VideoListRevenue {
  currency: RevenueCurrency
  reported: boolean
  /** Never present, as on `ChannelRevenue`, so `refusal` tells this from a `RevenueRefusal`. */
  refusal?: never
}

export interface VideoListRevenueNotRead {
  notRead: true
  /** Never present, as on `ChannelRevenue`, so `refusal` tells this from a `RevenueRefusal`. */
  refusal?: never
}
```

**Failure mode**

Because neither interface declares `never` for the other's properties, TypeScript accepts mixed literals such as `{ notRead: true, currency: 'USD', reported: true }`, `{ notRead: true, currency: 'USD' }`, and `{ notRead: true, reported: false }` against `Pick<VideoListAnswer, 'revenue'>` and `VideoListAnswer`. Running `tsc` on [revenue-union-check.ts](repro/revenue-union-check.ts) fails with three `TS2578: Unused '@ts-expect-error' directive` errors, proving the `satisfies VideoListAnswer` guard in `apps/api/src/routes/videos.ts:169` would not catch a future edit that accidentally combines `notRead` with `currency` or `reported`.

**Recommended fix**

```diff
--- a/packages/api-types/src/videos.ts
+++ b/packages/api-types/src/videos.ts
@@ -432,6 +432,7 @@ export interface VideoListRevenue {
   reported: boolean
   /** Never present, as on `ChannelRevenue`, so `refusal` tells this from a `RevenueRefusal`. */
   refusal?: never
+  notRead?: never
 }
 
 /**
@@ -442,6 +443,8 @@ export interface VideoListRevenue {
 export interface VideoListRevenueNotRead {
   notRead: true
   /** Never present, as on `ChannelRevenue`, so `refusal` tells this from a `RevenueRefusal`. */
   refusal?: never
+  currency?: never
+  reported?: never
 }
```

And add a negative compile check beside `apps/api/test/answer-types.ts:163-166` asserting that `{ notRead: true, currency: 'USD', reported: true }`, `{ notRead: true, currency: 'USD' }`, and `{ notRead: true, reported: false }` fail `satisfies Pick<VideoListAnswer, 'revenue'>`.

**Remediation brief**

- **Design intent:** `VideoListAnswer['revenue']` is a three-way discriminated union where exactly one branch holds: answered (`currency` + `reported`), refused (`refusal`), or skipped (`notRead: true`). Following `ChannelRevenue` (`packages/api-types/src/channel-summary.ts:113-119`), `never` properties ensure TypeScript rejects any object literal mixing fields across branches at `satisfies VideoListAnswer` boundaries.
- **Full surface:** `packages/api-types/src/videos.ts:421-447` (`VideoListRevenue` and `VideoListRevenueNotRead`) and `apps/api/test/answer-types.ts:158-167` (negative type checks). `RevenueRefusal` in `packages/api-types/src/channel-summary.ts:126-128` does not need changes because `refusal?: never` on both other branches already makes `{ notRead: true, refusal: 'not_monetized' }` and `{ refusal: 'not_monetized', currency: 'USD' }` fail.
- **Must preserve:** All four valid shapes (`{ currency, reported }`, `{ refusal: 'consent_missing' }`, `{ refusal: 'not_monetized' }`, `{ notRead: true }`), existing narrowing in `apps/web/src/video-list.ts:1019-1122` (`'currency' in revenue`, `answer.revenue.refusal === 'not_monetized'`), and `pnpm -r typecheck` across all 19 workspace packages.
- **Do not touch:** `packages/api-types/src/channel-summary.ts` (`RevenueRefusal` is shared with summary and detail answers, which never return `notRead`).
- **Proof:** `pnpm exec tsc --noEmit --strict --target esnext --module esnext --moduleResolution bundler --allowImportingTsExtensions docs/reviews/stillstats-872/repro/revenue-union-check.ts` fails today with three `TS2578` errors and must exit 0 after the fix, followed by `pnpm typecheck`.

### 2. The Studio card benchmark test does not name the human step for what fake Google cannot observe — LOW

- **Location:** `docs/reviews/stillstats-872/repro/studio-card-reads.test.ts:10-15`
- **Attribution:** Introduced. File added in `58b83b1c`.
- **Real-world trigger:** None for users; repo-rule miss (`.claude/rules/youtube-test-limits.md`, which applies to `**/*.test.{ts,tsx}` and requires every fake-Google test file to name both what the stand-in cannot observe and the human step that observes it).

**Evidence**

```ts
// Limits: the fake Google holds each read for a fixed time, so this shows which reads the answer
// waits for, not what a real card waits. The times are production's medians of Google's own time for
// each read, from the request timings of 14 to 27 December 2026, taken from stillstats#872 and the
// bench its design was tested with: n=40 to 49 for the first list's reads, n=395 for the daily rows.
// The uploads and the channel's name stay cached, as they do between cards. The harness runs every
// scope on one connection, so database work that production runs side by side takes turns here.
```

**Failure mode**

The `// Limits:` block explains what the fake server cannot measure, and documents the source and sample sizes of the fixed delays, but omits the human verification step that measures a real Studio card's wait after deploy (compare `docs/reviews/creator-analytics-1037/repro/video-list-speed.test.ts:13-14`, which names the staging cold-cache walk and production `answer_shown` check).

**Recommended fix**

Append one sentence to the `// Limits:` block in `docs/reviews/stillstats-872/repro/studio-card-reads.test.ts:10-15` naming the human step: Nick opening a video in YouTube Studio with the extension against the deployed API and checking production request timings after release.

**Remediation brief**

- **Design intent:** Under `.claude/rules/youtube-test-limits.md`, every `*.test.ts` file backed by `packages/fake-google` records both what only real Google can show and the concrete human step that verifies it.
- **Full surface:** `docs/reviews/stillstats-872/repro/studio-card-reads.test.ts:10-15` only (`apps/api/src/video-revenue.test.ts:1-9` already names Nick reading his own videos on the deployed product).
- **Must preserve:** The existing limits statements, sample sizes (`n=40 to 49`, `n=395`), and date window (`14 to 27 December 2026`), which satisfy `measured-claims`.
- **Do not touch:** `lint/test-limits.mjs` (intentionally scoped to `apps/` and `packages/`).
- **Proof:** Inspect `docs/reviews/stillstats-872/repro/studio-card-reads.test.ts:10-16` and confirm `pnpm lint` and `pnpm check:private` pass.

### 3. Comment hygiene — LOW (aggregated)

- `docs/reviews/stillstats-872/repro/studio-card-reads.test.ts:8-9` — `PRODUCT_API names another product-api.ts to read with, such as a released extension's, written out of its tag.` → `PRODUCT_API names another product-api.ts to read with, such as a released extension's, written out of its tag alongside its sibling kept.ts.` (Verified by execution: extracting only `product-api.ts` from `extension-0.2.0` fails with `Cannot find module './kept.ts'`; placing `kept.ts` alongside it passes for both `extension-0.2.0` and `extension-0.3.0`.)

## Needs Further Investigation

None. Live Google latency reduction on a real Studio card after deploy cannot be observed against `packages/fake-google` and is covered by the human check after release.

## Reviewed and Dismissed

- **Three revenue-sort-with-`ids` tests pass unchanged against `$BASE` (`apps/api/src/video-revenue.test.ts:787-814`)** — Not a tautology. At `$BASE`, `listVideos` unconditionally read revenue even with `ids`. On this branch, those 3 tests guard the newly introduced exception (`|| isRevenueSortKey(sort.key)`): mutating `readsRevenue` to `ids === null` turns all 3 red (`{ notRead: true }` vs `{ currency: 'USD', reported: true }`). Keep them.
- **Passing `probeMissGroup: new Set(['videoRevenue'])` when `revenueItems` is empty (`apps/api/src/video-list.ts:626-633`)** — Harmless. `packages/youtube-gateway/src/youtube-gateway.ts:1653-1677` puts every non-matching item straight into `primaryWave`, leaving `probeEntry` null and `deferredProbe` empty, with zero extra waves or DB work.
- **Web app compatibility with `revenue: { notRead: true }` (`apps/web/src/video-list.ts:1019-1122`)** — Cleared. The web app never sends `ids`, compiles cleanly against the wider union, and every helper (`reportsNoRevenue`, `revenueNoteOf`, `listRevenueCurrencyOf`, `listCurrencyNoteOf`, `sourcesButtonShownOf`, `sourceColumnsShownOf`, `routeAfterListAnswerOf`) handles `{ notRead: true }` without crashing, without showing a false `not_monetized` or `noRevenue` note, and without formatting missing revenue as `$0.00`.
- **Both released extensions (`extension-0.2.0`, `extension-0.3.0`) and `HEAD` (`apps/extension/src/product-api.ts`)** — Cleared. `isVideoListAnswer` checks only `typeof body === 'object' && body !== null && Array.isArray(Reflect.get(body, 'videos'))`, no source file under `apps/extension/src/` reads `.revenue` or `estimatedRevenue`, and `studio-card-reads.test.ts` passed against `extension-0.2.0`, `extension-0.3.0`, and `HEAD`.
- **Freshness calculation when revenue is skipped (`apps/api/src/video-list.ts:504,732`)** — Cleared. `uploads` and `lastProcessedDay` always run and succeed before `freshness()` is called, so `fetched` is never empty and freshness reflects only the reads actually performed.
- **No-consent channel with `ids` (`apps/api/src/video-list.ts:515-520,539`)** — Cleared. Verified by execution: a non-revenue sort returns `200` with `{ notRead: true }` (never falsely claiming `consent_missing` when revenue was not read), while `-estimatedRevenue` and `-rpm` still fail preflight with `403 consent_missing` and 0 Google calls.
- **`CONTEXT.md` `Refusal` entry (`CONTEXT.md:289`)** — Still accurate; `{ notRead: true }` is an omitted read, not a refusal.

## Minor / nits

- `README.md:75`: the pre-existing sentence immediately after the new one reads "A list sorted by revenue or one of its sources without revenue consent is refused with `consent_missing`", omitting "or RPM" even though `consentSortKeys` includes `rpm`. Pre-existing, not blocking.
- `apps/api/src/video-revenue.test.ts`: no existing test pairs `ids` with a channel lacking revenue consent (non-revenue sort returning `{ notRead: true }` and revenue/RPM sort refusing `consent_missing` with 0 Google calls). Verified directly in this review and working as intended; optional coverage if desired.

## Test quality

Tests added: 6 runtime cases in `apps/api/src/video-revenue.test.ts` (two `test.for` blocks of 3) + 1 compile-time negative check in `apps/api/test/answer-types.ts` (plus 1 out-of-suite benchmark harness in `docs/reviews/stillstats-872/repro/studio-card-reads.test.ts`).

- Red against `$BASE`: 3 of 6 runtime cases (`lifetime`, `last28`, `first7` with `ids` and failing Google revenue queries all failed `502` vs `200`).
- Green against `$BASE`: 3 of 6 runtime cases (`lifetime/-estimatedRevenue`, `last28/otherSources`, `first7/-rpm` with `ids`). All 3 guard the branch's `isRevenueSortKey(sort.key)` exception and were verified to fail red when that clause is removed; keep all 3.
- Tautology / removal shapes found: 0. No removal-only tests, no self-computed expectations, no mocked units under test, no call-shaped-only assertions, no unread snapshots, and no copy assertions.

## Before opening the PR

- **CI readiness:** `pnpm typecheck`, `pnpm lint`, `pnpm check:private --range origin/main..HEAD`, and all 4 focused test suites (544 tests) passed. Run the full `pnpm test` suite before merging per repo merge rules.
- **Commit hygiene:** Single clean commit `58b83b1c`, no stray uncommitted files. Commit this review doc and [revenue-union-check.ts](repro/revenue-union-check.ts) if keeping the review record on the branch.
- **Likely reviewer asks:** None beyond the three LOW items above (tightening `VideoListRevenue` / `VideoListRevenueNotRead` mutual `never` fields, adding the human step to `studio-card-reads.test.ts`'s `// Limits:` block, and clarifying `kept.ts` for `PRODUCT_API`).

## Verdict

**Ready with follow-ups (ready to open the PR as-is).** Zero CRITICAL, HIGH, or MEDIUM findings. Findings 1, 2, and 3 are all LOW and can either be addressed quickly via `/pr-review-remediate` or tracked as follow-ups.
