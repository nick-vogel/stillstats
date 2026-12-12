# Pre-PR review: stillstats#393 pnpm perf:pull: pull a window of production timing for the baseline (adversarial)

**Branch:** `stillstats-393-perf-pull` vs `origin/main` (merge-base `494abd1d` Merge pull request #399 from nick-vogel/stillstats-391-modes-and-grouped-avd)
**Reviewed at:** HEAD `cffe253bd0a7583854ea7a4f5727b54b24313924` (`stillstats#393 Test a pull's file that appears after the folder check, and drop the unused HOME from the test env`), clean worktree, 14 files total, +1322 / −14. Files: `.env.example`, `README.md`, `apps/api/package.json`, `apps/api/src/perf-pull-cli.ts`, `apps/api/src/perf-pull.test.ts`, `apps/api/src/perf-pull.ts`, `apps/api/src/routes/admin-request-timings.ts`, `docs/performance/baseline.md`, `package.json`, `scripts/check-local-env.mjs`, `scripts/lib/local-env.test.mjs`, `scripts/lib/with-env.mjs`, `scripts/lib/with-env.test.mjs`, `scripts/with-env.mjs`.
**Reviewed against:** `stillstats#393` and its four acceptance criteria; `AGENTS.md`; `.claude/rules/public-repository.md`. No prior review doc existed or was read.
**Date:** 2026-12-11
**Reviewer:** Gemini 4 Neon (high), adversarial pass

## What was verified and how

Every executed attack ran against HEAD `cffe253b` on Node 26.3.0. Non-database Vitest suites ran through a temporary config in `mktemp -d` with `globalSetup: []` because no container runtime (Docker) was running in this environment; all 12 attacks ran as plain `node` TypeScript scripts and real `pnpm perf:pull` subprocesses, with the 5 confirmed breaks preserved in `docs/reviews/stillstats-393/repro/perf-pull-breaks.test.ts` and executed via `node --test`.

| Check                                                                                                                                                                                                                                   | Method                                                                                                                                                                                                                                                                                             | Result                                                                                                                                                                                                     |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Setup: private terms check                                                                                                                                                                                                              | `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                                                     | no term found                                                                                                                                                                                              |
| Setup: API typecheck                                                                                                                                                                                                                    | `pnpm --filter @creator-analytics/api typecheck`                                                                                                                                                                                                                                                   | pass                                                                                                                                                                                                       |
| Setup: Biome lint & format on changed code files                                                                                                                                                                                        | `pnpm exec biome check apps/api/src/perf-pull.ts apps/api/src/perf-pull-cli.ts apps/api/src/perf-pull.test.ts apps/api/src/routes/admin-request-timings.ts scripts/check-local-env.mjs scripts/lib/local-env.test.mjs scripts/lib/with-env.mjs scripts/lib/with-env.test.mjs scripts/with-env.mjs` | 9 files, pass                                                                                                                                                                                              |
| Setup: env-wrapper unit suites on HEAD                                                                                                                                                                                                  | `pnpm exec vitest run` with temporary `globalSetup: []` config on `scripts/lib/local-env.test.mjs` and `scripts/lib/with-env.test.mjs`                                                                                                                                                             | 2 files, 51 tests, green                                                                                                                                                                                   |
| Setup: `perf-pull.test.ts` non-database suites on HEAD                                                                                                                                                                                  | `pnpm exec vitest run` with temporary `globalSetup: []` config on `apps/api/src/perf-pull.test.ts`, skipping the 2 `databaseTest` cases                                                                                                                                                            | 46 passed, 2 skipped (no container runtime for Postgres)                                                                                                                                                   |
| 1. `pullOpenPanelEvents`: live production events arriving during `first page one row a page`, `one row a page`, and `wide` boundary shift                                                                                               | executed plain script + preserved `node --test` repro (`Finding 1`) with newest-first live inserts during paging                                                                                                                                                                                   | **broke**: returns `missing: 1` (exiting 1 on a whole window) and, when a live event shifts the oldest row past the frozen `pagesUpTo(totalCount)`, drops `event-0` with `missing: 2`. Finding 1           |
| 2. `getJson`: mid-body TCP reset (`await response.json()` rejecting) and HTTP 200 HTML/non-JSON response                                                                                                                                | executed against a real local TCP HTTP server (`Finding 2`) and mocked 200 HTML response                                                                                                                                                                                                           | **broke**: mid-body reset fails on attempt 1 with `TypeError: terminated` without retrying; 200 HTML throws raw `SyntaxError` quoting body text and omitting source/env names. Finding 2                   |
| 3. `inPool` / `pullOpenPanelEvents`: one page fails (401) on a 50-page export while sibling workers run                                                                                                                                 | executed plain script + preserved `node --test` repro (`Finding 3`) counting requests before and after rejection                                                                                                                                                                                   | **broke**: after rejection at 7 requests, the other 5 workers issue all 43 remaining page requests in the background. Finding 3                                                                            |
| 4. `perfPullSettingsOf` + real `fetch`: DevTools-truncated cookie (`…` `\u2026`), C0/DEL control characters (`\x07`, `\x7f`), and whitespace-only credentials                                                                           | executed against `perfPullSettingsOf` and a real local HTTP server via Node `fetch` (`Finding 4`)                                                                                                                                                                                                  | **broke**: accepted up front, lets GlitchTip requests run, then retries a deterministic `TypeError` 4 times across 12 s of backoff (no secret leaked). Finding 4                                           |
| 5. `boundOf` & `utcDayWindowsOf` vs `admin-request-timings.ts`: year `0000` bound and year `0050` `Date.UTC` rollover                                                                                                                   | executed against `perfPullSettingsOf`, `utcDayWindowsOf`, and `requestTimingsRangeOf` (`Finding 5`)                                                                                                                                                                                                | **broke**: `0000-01-01` passes `perfPullSettingsOf` though `requestTimingsRangeOf` rejects it; `utcDayWindowsOf(0050-01-01, 0050-01-05)` collapses 4 days into 1 window. Finding 5                         |
| 6. `pnpm perf:pull` end-to-end through `scripts/with-env.mjs`: missing env names, leading `--`, relative `--out` from repo root and `docs/` subdirectory, `--out` with spaces                                                           | executed real `pnpm perf:pull` subprocesses with isolated `SOPS_ENV_DIR` and `env -i`                                                                                                                                                                                                              | held: missing env names stop in `with-env` before any request; `--`, spaces, and repo-root relative `--out` work; subdirectory `--out` resolves against repo root as `cold-cache-walk` does                |
| 7. `pullTransactionGroups`: protocol-relative (`//evil.example.com`), scheme-downgrade (`http://`), comma-in-URL, cyclic `Link` headers, and non-array 200 JSON body                                                                    | executed plain script against `pullTransactionGroups`                                                                                                                                                                                                                                              | held: cross-origin and scheme-downgrade links throw before sending the token; comma-in-URL, cyclic `Link`, and non-array 200 body are unreachable on GlitchTip's `/transaction-groups/?limit=100` contract |
| 8. `outRefusalOf` & `writePerfPull`: dangling symlinks at `out` and `out/openpanel.json`                                                                                                                                                | executed plain script with temporary symlinks                                                                                                                                                                                                                                                      | held: `writePerfPull` still refuses to overwrite (`ENOENT` / `EEXIST` via `wx`); `outRefusalOf` pre-flight check only misses dangling symlinks                                                             |
| 9. Secret/host leak audit across all error paths & `createdAt` timezone/invalid timestamp edges                                                                                                                                         | executed `perfPull` across 401/302/403/404/network/200-non-JSON errors and `+01:00` / invalid `createdAt` inputs                                                                                                                                                                                   | held: no host, token, or cookie leaked in logs or errors; `[from, to)` honored with offsets and invalid `createdAt` excluded                                                                               |
| 10. `pullOpenPanelEvents` edge counts: `totalCount = 0`, duplicate IDs on one page, and shrinking `totalCount`                                                                                                                          | executed plain script against `pullOpenPanelEvents`                                                                                                                                                                                                                                                | held: `totalCount = 0` returns empty with `missing: 0`; duplicate IDs and mid-pull shrinkage report `missing: 1` loudly rather than silently claiming a whole export                                       |
| 11. `perfPullSettingsOf` CLI & URL edges: duplicate `--from`, IPv6 `http://[::1]:3000`, `http://localhost.evil.com`, `--target` with path, trailing slash / trailing space on API URLs, missing option value, `parseEnv` trailing space | executed plain script + real `perf-pull-cli.ts` subprocess                                                                                                                                                                                                                                         | held: `localhost.evil.com` refused, IPv6 localhost accepted, `--target` stripped to origin, `parseEnv` trims `.env` trailing whitespace, empty secret exits 1 before any request                           |
| 12. Real-DB admin route integration tests (`perf-pull.test.ts:523-566`)                                                                                                                                                                 | attempted via `pnpm exec vitest run`                                                                                                                                                                                                                                                               | not run: no container runtime (Docker) running for Testcontainers                                                                                                                                          |
| 13–17. `windowCloseAllowanceMs` export, `scripts/with-env.mjs` / `scripts/check-local-env.mjs` / `.env.example` / `package.json` wiring, `README.md` and `docs/performance/baseline.md` claims, `perf-pull-cli.ts` exit/output ordering | read at the lines cited under Reviewed and Dismissed                                                                                                                                                                                                                                               | cleared                                                                                                                                                                                                    |

**Overall:** The env-wrapper integration, secret/host isolation, GlitchTip origin guard, admin day-windowing on real dates, and non-overwrite guarantees (`wx` flag plus pre-flight check) all held under attack: no host, token, or cookie leaked into logs, errors, or output file names. One **MEDIUM** break and four **LOW** breaks were proved by execution, all introduced by this branch. The **MEDIUM** break is a merge blocker: when a live production event arrives during OpenPanel's fallback one-row-a-page paging, `pullOpenPanelEvents` fails to fetch the newly arrived head row and any shifted tail row, causing the CLI to exit 1 on a whole window (after writing to the default `--out` folder, blocking reruns) and, on a page-boundary shift, dropping the oldest historical row. Fix Finding 1 before merging; Findings 2 to 5 are follow-ups.

## Confirmed Issues

### 1. Live OpenPanel events arriving during fallback paging cause `pullOpenPanelEvents` to report `missing > 0` (making the CLI exit 1 and block default `--out` reruns) and can drop the oldest shifted row — MEDIUM

- **Location:** `apps/api/src/perf-pull.ts:305-320` (`pullOpenPanelEvents`), consumed by `apps/api/src/perf-pull-cli.ts:39-47`
- **Attribution:** introduced. `apps/api/src/perf-pull.ts` is a new file (`git diff --name-status 494abd1d` lists it as `A`); `git log --oneline --reverse -S'pullOpenPanelEvents' 494abd1d..HEAD -- apps/api/src/perf-pull.ts` names `33363840` (`stillstats#393 Pull a window of production timing from OpenPanel, GlitchTip and the admin route`), and `git log --oneline --reverse -S'Math.max(totalCount' 494abd1d..HEAD -- apps/api/src/perf-pull.ts` names `1ab709db` (`stillstats#393 Test the whole pull, and harden its reads of the three sources`).
- **Real-world trigger:** the maintainer runs `pnpm perf:pull` against production while any user (or their own browser/extension) sends one `answer_shown`, `web_vital`, or `extension_surface_shown` event. Per `perf-pull.ts:265-267`, OpenPanel's first page drops rows on every production pull, so every event enters `first page one row a page` (100 requests). One live event arriving after page 1 is read raises `totalCount` without being fetched, forcing a full-export `one row a page` pass over all-time events (already 711+ `extension_surface_shown` events on 2026-12-04 in `docs/performance/baseline.md`, growing over time); one live event arriving during that pass causes `missing >= 1` and CLI exit 1 after `writePerfPull` has already occupied the default `--out` folder. MEDIUM (not HIGH): `missing > 0` is reported loudly rather than silently delivering a short window as whole, so no wrong result is silently accepted, but normal live traffic breaks Acceptance Criterion 1 (`pnpm perf:pull` writes the window with matching counts).

**Evidence**

```ts
  if (byId.size < totalCount) {
    paging = 'first page one row a page'
    const firstRows = pagesUpTo(Math.min(pageSize, totalCount))
    for (const page of await inPool(firstRows, 6, (page) => read(1, page))) keep(page.data)
  }
  if (byId.size < totalCount) {
    paging = 'one row a page'
    for (const page of await inPool(pagesUpTo(totalCount), 6, (page) => read(1, page)))
      keep(page.data)
  }
```

**Failure mode** — `read()` updates `totalCount = Math.max(totalCount, answer.meta.totalCount)` on every page response, while `firstRows` and `pagesUpTo(totalCount)` are computed once before `inPool` begins and page 1 is read in the first batch of 6 concurrent requests. Because OpenPanel orders newest-first, any event arriving after page 1 is read lands at page 1 (never re-read in that pass) and pushes the oldest row past the end of `pagesUpTo(totalCount)`:

- Executed repro case 1 (25 initial events, `pageSize: 10`, page 1 drops `event-20`, one live event arrives at request 8 during `first page one row a page` and one at request 22 during `one row a page`): all 25 initial events are recovered, yet `pulled.totalCount` is `27`, `pulled.events.length` is `26`, and `pulled.missing` is `1` (making `perf-pull-cli.ts` exit 1 after writing the folder).
- Executed repro case 2 (20 initial events, `pageSize: 10`, zero dropped rows, one live event arrives at request 2 before wide page 2 and one at request 20 during `one row a page`): `event-0` is shifted from position 20 to 21 and then to 22, past `pagesUpTo(21)`, returning `pulled.missing = 2` with `event-0` absent from `pulled.events`.

**Recommended fix**

```diff
+  const readOneRowPages = async (pages: readonly number[]) => {
+    for (const page of await inPool(pages, 6, (p) => read(1, p))) keep(page.data)
+  }
   let paging: OpenPanelPaging = 'wide'
   if (byId.size < totalCount) {
     paging = 'first page one row a page'
-    const firstRows = pagesUpTo(Math.min(pageSize, totalCount))
-    for (const page of await inPool(firstRows, 6, (page) => read(1, page))) keep(page.data)
+    let covered = Math.min(pageSize, totalCount)
+    let before = totalCount
+    await readOneRowPages(pagesUpTo(covered))
+    for (let round = 0; round < 5 && byId.size < totalCount && totalCount > before; round++) {
+      const delta = totalCount - before
+      const nextCovered = Math.min(covered + delta, totalCount)
+      const catchUp = [
+        ...new Set([
+          ...pagesUpTo(Math.min(delta, totalCount)),
+          ...Array.from({ length: nextCovered - covered }, (_, i) => covered + 1 + i),
+        ]),
+      ]
+      before = totalCount
+      covered = nextCovered
+      await readOneRowPages(catchUp)
+    }
   }
   if (byId.size < totalCount) {
     paging = 'one row a page'
-    for (const page of await inPool(pagesUpTo(totalCount), 6, (page) => read(1, page)))
-      keep(page.data)
+    let covered = totalCount
+    await readOneRowPages(pagesUpTo(covered))
+    for (let round = 0; round < 5 && byId.size < totalCount && totalCount > covered; round++) {
+      const delta = totalCount - covered
+      const target = totalCount
+      const catchUp = [
+        ...new Set([
+          ...pagesUpTo(Math.min(delta, target)),
+          ...Array.from({ length: target - covered }, (_, i) => covered + 1 + i),
+        ]),
+      ]
+      covered = target
+      await readOneRowPages(catchUp)
+    }
   }
```

**Remediation brief**

- **Design intent:** OpenPanel returns all-time events newest-first. Because forward paging (`1..N`) only ever sees duplicates on interior rows when new events prepend at page 1, the only rows missed when `totalCount` increases by `delta` during a pass are the `delta` new rows at `1..delta` and the `delta` shifted rows at `(covered + 1)..(covered + delta)`. A bounded catch-up loop (5 rounds) reads only those `<= 2 * delta` pages so normal live traffic finishes cleanly without unnecessary full-export scans or false `missing > 0` failures. If sustained traffic still arrives on all 5 catch-up rounds, the loop terminates and `missing` still surfaces the honest shortfall so `perf-pull-cli.ts` never treats a short export as whole.
- **Full surface:** `apps/api/src/perf-pull.ts:304-314` (`pullOpenPanelEvents`), and new regression tests in `apps/api/src/perf-pull.test.ts` under `describe("the OpenPanel export's paging")` (`:261-424`). No other caller: `git grep -n 'pullOpenPanelEvents'` lists `perf-pull.ts` and `perf-pull.test.ts` only.
- **Must preserve:** when `totalCount` does not grow during a pass, zero catch-up rounds execute, preserving exact request counts and `paging` values pinned by `apps/api/src/perf-pull.test.ts:264-303` (`wide`, `first page one row a page` requesting `[1..10]`, `one row a page` requesting `10 + 25` one-row pages, and fixed permanent shortfall `missing: 2`); also preserves `apps/api/src/perf-pull.test.ts:336-350` (live event shifting a dropped row past the first page).
- **Do not touch:** `Math.max(totalCount, answer.meta.totalCount)` at `apps/api/src/perf-pull.ts:292` (still needed so `byId.size >= totalCount` guarantees no pre-pull row was missed; see Dismissed bullet on shrinking `totalCount`).
- **Proof:** `node --test --test-name-pattern='Finding 1' docs/reviews/stillstats-393/repro/perf-pull-breaks.test.ts` fails now (`1 !== 0` and `2 !== 0`), and must pass after. Repro: `docs/reviews/stillstats-393/repro/perf-pull-breaks.test.ts`.

### 2. `getJson` does not retry mid-body stream failures and lets raw `SyntaxError` escape on HTTP 200 non-JSON responses — LOW

- **Location:** `apps/api/src/perf-pull.ts:213-229` (`getJson`), specifically line `226`
- **Attribution:** introduced. New file `apps/api/src/perf-pull.ts` (`33363840`), retry loop added in `1ab709db` (`stillstats#393 Test the whole pull, and harden its reads of the three sources`).
- **Real-world trigger:** a transient TCP reset while reading a large JSON response body (e.g. a 100-event OpenPanel export page with properties or a busy UTC day of request timings), or a reverse proxy / maintenance page answering HTTP 200 with HTML instead of JSON. LOW: fails loudly rather than delivering wrong results; the cost is losing retry protection on mid-body drops and printing a raw `SyntaxError` (which lacks the source/env-var hint and quotes up to 10 characters from byte 0 of the response body).

**Evidence**

```ts
      try {
        response = await fetch(url, {
          headers: { ...headers, 'user-agent': userAgent },
          redirect: 'manual',
        })
      } catch (error) {
        if (attempt === 4)
          throw new Error(`${refusal(0)} The request failed: ${(error as Error).name}.`)
        await pause(2_000 * attempt)
        continue
      }
      if (response.ok) return { body: await response.json(), response }
```

**Failure mode** — `await response.json()` sits outside the `try / catch` retry loop. Against a real local HTTP server that sends HTTP 200 chunked headers and partial JSON then resets the TCP socket (`req.socket.destroy()`), `pullRequestTimings` fails on attempt 1 with `TypeError: terminated`, zero retries, and no `refusal(...)` message. Against an HTTP 200 HTML response (`<!DOCTYPE html>...`), `pullTransactionGroups` throws `SyntaxError: Unexpected token '<', "<!DOCTYPE "... is not valid JSON` instead of naming GlitchTip and its env vars, and quotes the start of the body into stderr.

**Recommended fix**

```diff
-    if (response.ok) return { body: await response.json(), response }
+    if (response.ok) {
+      try {
+        return { body: await response.json(), response }
+      } catch (error) {
+        if (error instanceof SyntaxError) {
+          throw new Error(`${refusal(response.status)} The answer was not valid JSON.`)
+        }
+        if (attempt === 4) {
+          throw new Error(`${refusal(0)} The request failed: ${(error as Error).name}.`)
+        }
+        await pause(2_000 * attempt)
+        continue
+      }
+    }
```

**Remediation brief**

- **Design intent:** `getJson` is the single HTTP transport boundary for all three sources: transient network errors (whether before headers or while streaming the body) get up to 4 tries with `2_000 * attempt` backoff, and every thrown error passes through `refusal(...)` so stderr names the source and env vars to check while never leaking URLs, credentials, or response body text. Non-JSON 200 responses (`SyntaxError`) fail immediately without wasting 12 seconds retrying an HTML error page. If a mid-body stream drop persists across all 4 attempts, the `attempt === 4` branch surfaces `${refusal(0)} The request failed: <ErrorName>.`.
- **Full surface:** `apps/api/src/perf-pull.ts:226` (`getJson`), plus tests in `apps/api/src/perf-pull.test.ts`. All three sources (`pullOpenPanelEvents`, `pullTransactionGroups`, `pullRequestTimings`) call `getJson` directly.
- **Must preserve:** pre-header network errors still retry 4 times with `2_000 * attempt` backoff (`apps/api/src/perf-pull.test.ts:382-407`); retried statuses `{429, 502, 503, 504}` still retry 4 times (`:352-380`); redirects (`redirect: 'manual'`) and other non-2xx statuses still throw `refusal(response.status)` immediately (`:323-334, :409-423`).
- **Do not touch:** `retried` set at `apps/api/src/perf-pull.ts:199` and `redirect: 'manual'` at `:218`.
- **Proof:** `node --test --test-name-pattern='Finding 2' docs/reviews/stillstats-393/repro/perf-pull-breaks.test.ts` fails now (`TypeError: terminated` on attempt 1, and raw `SyntaxError` quoting `<!DOCTYPE`), and must pass after. Repro: `docs/reviews/stillstats-393/repro/perf-pull-breaks.test.ts`.

### 3. `inPool` leaves sibling workers issuing all remaining page requests after one page rejects — LOW

- **Location:** `apps/api/src/perf-pull.ts:233-244` (`inPool`), called by `pullOpenPanelEvents` (`:303, :308, :312`)
- **Attribution:** introduced. New file `apps/api/src/perf-pull.ts`, added in `33363840` (`stillstats#393 Pull a window of production timing from OpenPanel, GlitchTip and the admin route`).
- **Real-world trigger:** a programmatic caller (or test) invoking `pullOpenPanelEvents` or `perfPull` hits an auth refusal (401/403) or persistent 503 on an early page of a multi-page export. In `perf-pull-cli.ts`, the `catch` block immediately calls `process.exit(1)`, which cuts off the background workers in the CLI, so real-world impact through `pnpm perf:pull` is minimal; capped at LOW.

**Evidence**

```ts
async function inPool<T, R>(items: readonly T[], limit: number, work: (item: T) => Promise<R>) {
  const results: R[] = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await work(items[index] as T)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}
```

**Failure mode** — when one worker's `await work(...)` throws, `Promise.all` rejects immediately, but the remaining `limit - 1` (5) workers keep looping `while (next < items.length)` because nothing sets a stop condition. In the executed repro (50-page export where page 2 returns 401), `pullOpenPanelEvents` rejected at 7 requests (`page 1` plus the initial batch of 6), and the other 5 workers then fired all 43 remaining page requests (`50` total) in the background after rejection.

**Recommended fix**

```diff
 async function inPool<T, R>(items: readonly T[], limit: number, work: (item: T) => Promise<R>) {
   const results: R[] = new Array(items.length)
   let next = 0
+  let failed = false
   const worker = async () => {
-    while (next < items.length) {
+    while (!failed && next < items.length) {
       const index = next++
-      results[index] = await work(items[index] as T)
+      try {
+        results[index] = await work(items[index] as T)
+      } catch (error) {
+        failed = true
+        throw error
+      }
     }
   }
   await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
   return results
 }
```

**Remediation brief**

- **Design intent:** `inPool` bounds concurrent page fetches to `limit` (6) and preserves item order. Once any page fails, no worker should dequeue further items from `items`, preventing hundreds or thousands of zombie requests after `pullOpenPanelEvents` has rejected. Already-in-flight requests (at most `limit - 1`) still settle on their own, and `Promise.all` still rejects immediately with the first error.
- **Full surface:** `apps/api/src/perf-pull.ts:233-244` (`inPool`), plus a regression test in `apps/api/src/perf-pull.test.ts`. `inPool` is module-private and called only in `pullOpenPanelEvents` (`:303, :308, :312`).
- **Must preserve:** result ordering (`results[index]`), concurrency cap `Math.min(limit, items.length)`, empty `items` handling, and rejection with the failing worker's error; pinned by `apps/api/src/perf-pull.test.ts:261-424`.
- **Do not touch:** the concurrency limit `6` in `pullOpenPanelEvents`.
- **Proof:** `node --test --test-name-pattern='Finding 3' docs/reviews/stillstats-393/repro/perf-pull-breaks.test.ts` fails now (`expected no further requests after rejection, saw 43 extra`), and must pass after. Repro: `docs/reviews/stillstats-393/repro/perf-pull-breaks.test.ts`.

### 4. `perfPullSettingsOf` accepts non-Latin1 characters (such as a DevTools-truncated cookie ending in `…`), C0/DEL control characters, and whitespace-only values in credentials — LOW

- **Location:** `apps/api/src/perf-pull.ts:139-145` (`perfPullSettingsOf`)
- **Attribution:** introduced. New file `apps/api/src/perf-pull.ts`, added in `33363840` (`stillstats#393 Pull a window of production timing from OpenPanel, GlitchTip and the admin route`).
- **Real-world trigger:** the maintainer copies a visually truncated `Cookie` header from browser DevTools (per `perf-pull-cli.ts:10-11`), which appends `…` (`\u2026`), or leaves a whitespace-only value in `.env`. LOW: no credential leaks (verified: `getJson` logs only `TypeError`), and no wrong data is written; the cost is failing to reject up front before any request, sending GlitchTip requests first, and waiting 12 seconds across four futile retries (`2s + 4s + 6s`) before reporting a generic `answered 0 ... TypeError`.

**Evidence**

```ts
  for (const name of environmentNames) {
    const value = env[name]
    if (!value) return refuse(`${name} must be set.`)
    // `Headers` refuses a value with CR, LF or NUL by throwing an error that quotes the whole value.
    if (/[\r\n\0]/.test(value))
      return refuse(`${name} must be one line, with no line break or NUL.`)
  }
```

**Failure mode** — Node's `fetch` (undici) rejects HTTP header values containing any character code in `0..8`, `10..31`, `127`, or `>= 256` (empirically verified against a local HTTP server). Because line 143 only checks `/[\r\n\0]/` and line 141 only checks `!value`, `STILLSTATS_SESSION_COOKIE='better-auth.session_token=sample…'`, `GLITCHTIP_API_TOKEN='sample\x7ftoken'`, and `GLITCHTIP_API_TOKEN='   '` all pass `perfPullSettingsOf`. With the ellipsis cookie, `perfPull` executes GlitchTip requests first and then retries the deterministic `TypeError` four times (`pauses: [2000, 4000, 6000]`) before failing with `The admin route answered 0 to the request timings: ... The request failed: TypeError.`.

**Recommended fix**

```diff
+function hasInvalidHeaderChar(value: string): boolean {
+  for (let i = 0; i < value.length; i++) {
+    const code = value.charCodeAt(i)
+    if (code > 0xff || code === 0x7f || (code < 0x20 && code !== 0x09)) return true
+  }
+  return false
+}
```

```diff
   for (const name of environmentNames) {
     const value = env[name]
-    if (!value) return refuse(`${name} must be set.`)
-    // `Headers` refuses a value with CR, LF or NUL by throwing an error that quotes the whole value.
-    if (/[\r\n\0]/.test(value))
-      return refuse(`${name} must be one line, with no line break or NUL.`)
+    if (!value || value.trim() === '') return refuse(`${name} must be set.`)
+    if (hasInvalidHeaderChar(value)) {
+      return refuse(
+        `${name} must be one line of HTTP header characters, with no line break, control character or non-Latin1 character.`,
+      )
+    }
   }
```

**Remediation brief**

- **Design intent:** `perfPullSettingsOf` is the pre-flight gate before any network call (Acceptance Criterion 2). Every credential and URL env value must be non-blank and carry only characters Node's `fetch` / `Headers` accepts (tab `0x09`, printable ASCII `0x20-0x7E`, and Latin-1 `0x80-0xFF`), using a char-code helper rather than a control-character regex so Biome lint stays clean and refusal messages never quote the env value.
- **Full surface:** `apps/api/src/perf-pull.ts:139-145` (`perfPullSettingsOf`), plus new test cases in `apps/api/src/perf-pull.test.ts:174-179`.
- **Must preserve:** refusing missing or empty names with `${name} must be set.` without quoting any env value (`apps/api/src/perf-pull.test.ts:144-159`); refusing `GLITCHTIP_API_TOKEN: 'one\ntwo'` with a message matching `/GLITCHTIP_API_TOKEN must be one line/` (`apps/api/src/perf-pull.test.ts:174-178`); accepting normal ASCII/tab cookies, tokens, and `https://` URLs.
- **Do not touch:** `getJson`'s catch error formatting (`(error as Error).name`) at `apps/api/src/perf-pull.ts:222`, which remains the backstop preventing `Headers` errors from ever quoting secrets.
- **Proof:** `node --test --test-name-pattern='Finding 4' docs/reviews/stillstats-393/repro/perf-pull-breaks.test.ts` fails now (`true !== false` on ellipsis cookie, DEL char, and whitespace-only token), and must pass after. Repro: `docs/reviews/stillstats-393/repro/perf-pull-breaks.test.ts`.

### 5. `boundOf` accepts year `0000` (which the admin route refuses with 400) and `utcDayWindowsOf` rolls years `0..99` to `1900..1999` — LOW

- **Location:** `apps/api/src/perf-pull.ts:69-76` (`boundOf`) and `:362-374` (`utcDayWindowsOf`)
- **Attribution:** introduced. New file `apps/api/src/perf-pull.ts`, added in `33363840` (`stillstats#393 Pull a window of production timing from OpenPanel, GlitchTip and the admin route`).
- **Real-world trigger:** passing an open-ended `--from 0000-01-01` bound to read every stored row, or calling `utcDayWindowsOf` with dates in years `0001..0099`. Capped at LOW: Stillstats holds no production data before 2026, so normal pulls do not cross year `0099`; the only user path is an open-ended `--from 0000-01-01` that currently passes pre-flight validation, runs GlitchTip first, and then fails with 400 at `/api/admin/request-timings` (which enforces UTC years `0001..9999` per `apps/api/src/admin-request-timings.ts:34`).

**Evidence**

```ts
function boundOf(text: string | undefined): Date | undefined {
  if (text === undefined || !boundPattern.test(text)) return undefined
  const date = new Date(text.length === 10 ? `${text}T00:00:00.000Z` : text)
  if (Number.isNaN(date.getTime())) return undefined
  // `Date` rolls 2026-02-30 over to March 2 rather than refusing it.
  if (date.toISOString().slice(0, 10) !== text.slice(0, 10)) return undefined
  return date
}
```

```ts
  while (start < to) {
    const midnight = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + 1),
    )
    const end = midnight < to ? midnight : to
```

**Failure mode** — `boundOf('0000-01-01')` returns `0000-01-01T00:00:00.000Z`, which `requestTimingsRangeOf` (`apps/api/src/admin-request-timings.ts:41-49`) rejects (`undefined` -> HTTP 400 `invalid_query`). Separately, JavaScript's `Date.UTC(year, ...)` adds 1900 to years `0..99`, so `utcDayWindowsOf(0050-01-01T00:00:00.000Z, 0050-01-05T00:00:00.000Z)` computes `midnight = 1950-01-02T00:00:00.000Z > to` and returns 1 four-day window instead of 4 daily windows.

**Recommended fix**

```diff
   if (date.toISOString().slice(0, 10) !== text.slice(0, 10)) return undefined
+  if (date.getUTCFullYear() < 1) return undefined
   return date
```

```diff
   while (start < to) {
-    const midnight = new Date(
-      Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + 1),
-    )
+    const midnight = new Date(start.getTime())
+    midnight.setUTCHours(24, 0, 0, 0)
     const end = midnight < to ? midnight : to
```

**Remediation brief**

- **Design intent:** `boundOf` should accept only UTC timestamps that the admin route (`requestTimingsRangeOf`) also accepts (years `0001..9999`, at most millisecond precision), and `utcDayWindowsOf` should advance to the next UTC midnight for every valid `Date` without `Date.UTC`'s 2-digit year quirk. `setUTCHours(24, 0, 0, 0)` on a clone of `start` advances cleanly across day, month, leap-year, and year boundaries for every year `0001..9999`.
- **Full surface:** `apps/api/src/perf-pull.ts:74-75` (`boundOf`) and `:366-368` (`utcDayWindowsOf`), plus refusal and day-splitting cases in `apps/api/src/perf-pull.test.ts:110-142` and `:181-198`.
- **Must preserve:** all existing bound refusals (no timezone, >3 fractional digits, non-existent day like `2026-02-30`, `to <= from`, `to > now - windowCloseAllowanceMs`) and UTC day splitting on modern dates; pinned by `apps/api/src/perf-pull.test.ts:88-142, :181-198`.
- **Do not touch:** `apps/api/src/admin-request-timings.ts:19-35`, which already enforces UTC years `0001..9999`.
- **Proof:** `node --test --test-name-pattern='Finding 5' docs/reviews/stillstats-393/repro/perf-pull-breaks.test.ts` fails now (`true !== false` on year `0000` and `1 !== 4` on year `0050`), and must pass after. Repro: `docs/reviews/stillstats-393/repro/perf-pull-breaks.test.ts`.

## Reviewed and Dismissed

- held: Attack 6 (`pnpm perf:pull` through `scripts/with-env.mjs`) — ran real `pnpm perf:pull` subprocesses with isolated `SOPS_ENV_DIR` and `env -i`; missing `.env.example` names fail by name in `with-env` before any request, leading `--` and spaces in `--out` forward intact, and a relative `--out` from `docs/` resolves against the repo root just as `apps/api/src/cold-cache-walk.ts:478-481` documents (`with-env` spawns inner `pnpm --filter` with `cwd: root`).
- held: Attack 7 (`pullTransactionGroups` `Link` header & body attacks) — executed protocol-relative (`//evil.example.com`), scheme-downgrade (`http://`), comma-in-URL, cyclic `Link`, and non-array 200 body; protocol-relative and scheme-downgrade links throw before sending the token (`apps/api/src/perf-pull.ts:352-356`), while comma-in-URL (`?env=prod,stage`), cyclic `Link`, and non-array 200 JSON cannot arise on GlitchTip's `/transaction-groups/?limit=100` endpoint without a broken server.
- held: Attack 8 (`outRefusalOf` & `writePerfPull` dangling symlinks) — executed with temporary dangling symlinks at `out` and `out/openpanel.json`; `writePerfPull` still refuses to overwrite (`ENOENT` on `mkdir`, `EEXIST` via `flag: 'wx'` on `writeFile`), and dangling symlinks in `~/.cache/stillstats/perf/` have no plausible user path.
- held: Attack 9 (secret/host leak audit & `createdAt` edge timestamps) — executed `perfPull` across 401/302/403/404/network errors and timezone-offset / malformed `createdAt` values; zero secret/host substrings leaked in logs or error messages (other than the 200 non-JSON `SyntaxError` covered in Finding 2), `+01:00` bounds matched `[from, to)` accurately, and invalid `createdAt` was excluded cleanly.
- held: Attack 10 (`pullOpenPanelEvents` count edge cases) — executed `totalCount = 0`, duplicate IDs on one page, and shrinking `totalCount`; `totalCount = 0` returned `{ events: [], totalCount: 0, paging: 'wide', missing: 0 }`, and duplicate/shrinking counts surfaced `missing: 1` loudly rather than silently claiming a whole export.
- held: Attack 11 (`perfPullSettingsOf` CLI & URL edges) — executed duplicate `--from`, IPv6 `http://[::1]:3000`, `http://localhost.evil.com`, `--target` with path, trailing slash / trailing space on API URLs, missing option value (`--from`), `parseEnv` trailing whitespace, and empty secret in `perf-pull-cli.ts`; `localhost.evil.com` was refused, `--target` stripped to origin, `parseEnv` trimmed `.env` trailing spaces, and empty secret exited 1 before any request (`--from` without value prints `Unknown option --from <value>.`, a cosmetic wording quirk only).
- not run: Attack 12 (the two Postgres-backed `databaseTest` cases in `apps/api/src/perf-pull.test.ts:523-566`) — no container runtime (Docker) was running in this environment for `packages/database/test/global-setup.ts`, so only the 46 non-DB tests in `perf-pull.test.ts` and the unit-level `requestTimingsRangeOf` contract check ran.
- cleared: `apps/api/src/routes/admin-request-timings.ts:14` (`export const windowCloseAllowanceMs = 60_000`) — purely exports the existing constant so `perf-pull.ts` shares the exact 60 s allowance with the admin route; no runtime behaviour of the route changed.
- cleared: `scripts/lib/with-env.mjs:115,127`, `scripts/with-env.mjs`, `scripts/check-local-env.mjs`, `.env.example`, `package.json:20`, `apps/api/package.json:11` — verified by code read and the 51 passing tests in `scripts/lib/local-env.test.mjs` and `scripts/lib/with-env.test.mjs` (`PROFILES['perf-pull']` runs a fixed `pnpm --filter @creator-analytics/api perf-pull` command, `PACKAGE_ENV_DIRS['perf-pull']` is empty, and all 6 new `.env.example` names are read in `apps/api/src/perf-pull.ts`).
- cleared: `README.md:62` and `docs/performance/baseline.md:376` — every claim about `pnpm perf:pull`, the four wrapped commands, `.env.example`, the admin route replacing container logs, and `apps/api/src/perf-pull-cli.ts` holding the run steps matches the code on HEAD.
- cleared: `apps/api/src/perf-pull-cli.ts:27-51` — `outRefusalOf` runs before `perfPull`, `writePerfPull` writes `manifest.json` last with `flag: 'wx'`, `missing > 0` writes the manifest (recording `missing`) and exits 1 per the file header's documented contract, and `catch` prints `(error as Error).message` only.
- cleared: `apps/api/src/perf-pull.ts:59-64` & `public-repository.md` compliance — `pnpm check:private --range origin/main..HEAD` found zero private terms, default `target` is the public `https://stillstats.com` already in `docs/deploy.md`, and OpenPanel/GlitchTip hosts appear nowhere in the repo, logs, or output filenames.

## Verdict

**Not ready to merge** — 1 **MEDIUM** break (merge blocker) and 4 **LOW** breaks (follow-ups):

- **Merge blocker (MEDIUM):** Finding 1 (`pullOpenPanelEvents` fails with `missing > 0` / CLI exit 1 and can drop the oldest shifted row when a live production event arrives during fallback paging).
- **Follow-ups (LOW):** Findings 2 (`getJson` mid-body reset retry and 200 non-JSON handling), 3 (`inPool` stopping sibling workers on rejection), 4 (`perfPullSettingsOf` rejecting header-invalid / whitespace-only env values), and 5 (`boundOf` year `0000` and `utcDayWindowsOf` years `0..99` rollover).

## Remediation — 2026-12-11

| Finding    | Commit                                                                                                                               | Proof                                                                                                                                                                                                                                                                                              | Comments added                                     | Verify verdict      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | ------------------- |
| 1 (MEDIUM) | `d29f65cd` an event sent during a one-row-a-page read no longer leaves a row unread; `c4c85f97` type the arrivals the new test reads | red→green: `pnpm exec vitest run apps/api/src/perf-pull.test.ts -t "events sent"` (2 red on the old code; removing the shrink check makes the every-request test run without end); `node --test --test-name-pattern='Finding 1' docs/reviews/stillstats-393/repro/perf-pull-breaks.test.ts` passes | 3 (the function's docblock, kept true to the code) | proved by execution |
| 2 (LOW)    | deferred by design                                                                                                                   |                                                                                                                                                                                                                                                                                                    |                                                    |                     |
| 3 (LOW)    | deferred by design                                                                                                                   |                                                                                                                                                                                                                                                                                                    |                                                    |                     |
| 4 (LOW)    | deferred by design                                                                                                                   |                                                                                                                                                                                                                                                                                                    |                                                    |                     |
| 5 (LOW)    | deferred by design                                                                                                                   |                                                                                                                                                                                                                                                                                                    |                                                    |                     |

## Approach decisions

- OpenPanel arrivals during a one-row-a-page read: one helper serves both one-row reads. After the read, while the count grew and each round finds fewer new rows than the last, it reads the new rows at the front and the rows moved past its reach. The recommended diff's cap of five rounds bounded rounds and not work: with an event on every request, rounds doubled and the fake answered 42,087 requests. The shrinking condition ends that in under 500 and leaves `missing` to report the shortfall. Rows missed inside one round by out-of-order answers among the six concurrent requests aren't located; `missing` reports them.
