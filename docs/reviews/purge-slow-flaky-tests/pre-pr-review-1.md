# Pre-PR review: purge-slow-flaky-tests Purge slow, flaky and redundant tests, and speed up PR CI

**Branch:** `t3/purge-slow-flaky-tests` vs `origin/main` (merge-base `b35c322f01886b8e086f7b05adb57b6c1ebb29af`, Merge pull request #820 from nick-vogel/stillstats-799-site-walk-lines)
**Reviewed at:** HEAD `586adabe0b4849b3c020846c564d43fcec546934` (`Balance the shards on the median of this pull request's three runs`, on top of `9032488b0787e699dcaeb58cf48dc6ba52170f03`, `c7fab85cd1c81d29d9049c73743a94feda4d3ad3`, `231d7e07f3dd873fa31064c95f976281fe248393`, `bcf487a258c7371057b5209877a9c59ce97a60f2`, `43dc4bab76ccb378bc32496cf03b9e7380713482`) + 0 files with uncommitted changes, 0 untracked files at start, 93 files total, +832 / −1,082
**Reviewed against:** `docs/reviews/purge-slow-flaky-tests/brief.md` (stands in for an issue; draft PR `nick-vogel/stillstats#829`), `docs/reviews/purge-slow-flaky-tests/good-tests.md`, `AGENTS.md`, `.claude/rules/` (`public-repository`, `testing`, `row-level-security-tests`, `youtube-test-limits`), and global review rules (`comments-must-be-load-bearing`, `tests-can-go-red`, `tests-state-a-rule`, `whole-surface-of-a-change`, `test-every-fallback-path`, `nearest-in-repo-precedent`, `leave-the-code-better`, `measured-claims`)
**Date:** 2026-12-28
**Reviewer:** Gemini through Antigravity (Gemini Neon, High) + verify pass

## What was verified and how

| Check                                      | Method                                                                                                                                                                                                                                                                        | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint                                       | `pnpm lint` (`biome check . && node lint/test-limits.mjs`)                                                                                                                                                                                                                    | Passed (0 errors).                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Typecheck                                  | `pnpm typecheck` (`pnpm -r typecheck`)                                                                                                                                                                                                                                        | Passed across all workspace packages and apps.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Public-repo guard                          | `pnpm check:private --range b35c322f01886b8e086f7b05adb57b6c1ebb29af..HEAD`                                                                                                                                                                                                   | Passed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Tooling suites                             | `pnpm test:tooling` (`vitest run --config vitest.tooling.config.ts scripts lint`)                                                                                                                                                                                             | Passed (11 files, 279/279 tests).                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Eval grader suites                         | `pnpm test:evals` (`vitest run --config vitest.tooling.config.ts evals`)                                                                                                                                                                                                      | Passed (3 files, 124/124 tests, including `replay-220-bundle-budget` with file-based `git apply`).                                                                                                                                                                                                                                                                                                                                                                               |
| Modified package & extension unit suites   | Vitest with `globalSetup: []` (temporary config in `mktemp -d`) across all 21 modified non-DB package and extension test files (`api-types`, `releases`, `thumbnail-preview`, `visual-system`, `youtube-gateway`, `extension`)                                                | Passed (21 files, 736/736 tests).                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Modified web unit & DOM suites             | Vitest with `globalSetup: []` (temporary config in `mktemp -d`) across all 38 modified non-DB web test files, including all four `card-change-runs-*.test.ts` files (120 deduplicated sequences)                                                                              | Passed (38 files, 1,715/1,715 tests).                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Modified database-backed suites            | `pnpm exec vitest run` (real `vitest.config.ts` with Postgres testcontainer) across all 22 modified DB-backed test files (`running-worker-check`, `year-report-rpm-migration`, `token-vault`, `retention-curves`, `site`, and all 17 modified `apps/api/src/*.test.ts` files) | Passed (22 files, 864 passed, 1 expected fail, 0 failed).                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Web build & Postgres suite                 | `pnpm exec vitest run apps/web/test/web.test.ts`                                                                                                                                                                                                                              | Passed (28/28 tests, including shared dev-server `beforeAll` and print/colour guards).                                                                                                                                                                                                                                                                                                                                                                                           |
| Draft PR #829 CI on HEAD `586adabe`        | `gh pr checks 829 --repo nick-vogel/stillstats`                                                                                                                                                                                                                               | Passed (26/26 green, 2 skipped staging jobs; `Build, smoke-run and push the images` 1m13s; all 10 test shards 53s–1m59s; `CodeQL` and `Public repository` green).                                                                                                                                                                                                                                                                                                                |
| Base-checkout oracle (Phase 4.5)           | Extracted `$BASE` (`b35c322f`) versions of `packages/visual-system/test/colour.ts` and `packages/database/src/running-worker-check.ts` via `git show` into `mktemp -d` (no `git worktree add`, per non-Claude reviewer rules) and ran HEAD's new assertions against `$BASE`   | Confirmed red at `$BASE`: `coloursIn('/* ivory, #128 */ ...')` returned `['#128', '#123456']` at `$BASE` vs `['#123456']` on HEAD; `checkRunningWorker(..., { steadyMs: 0 })` took 7 looks / `now: 30000` at `$BASE` vs 1 look / `now: 0` on HEAD. Full base-checkout run of the remaining relocated tests not run because no `git worktree add` is permitted under non-Claude reviewer rules; each relocated/strengthened test was audited by reading production code and diff. |
| `test-durations.json` integrity            | Node script checking all 123 keys exist on disk with finite positive numbers                                                                                                                                                                                                  | Passed (123 entries, 0 missing files, 0 invalid durations).                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Headless Chrome walk (`pnpm test:browser`) | Not run                                                                                                                                                                                                                                                                       | No production UI, stylesheet, or browser-walk code changed on this branch.                                                                                                                                                                                                                                                                                                                                                                                                       |

**Overall:** Every test purge, relocation, and tautology fix across the 93 changed files preserves behavioural coverage, leaves every `good-tests.md` and row-level security test intact, and passes all local suites and all 26 CI checks on HEAD `586adabe`. The PR image compression change (`IMAGE_OUTPUT`) applies strictly to `pull_request` events while leaving pushes to `main`, release checks, and rollback checks untouched. One LOW defect was introduced in the visual-system test helper `withoutComments`, which can truncate stylesheets containing `/*` inside a quoted string; no blockers exist in code, and populating the measured before/after numbers on draft PR #829 remains before marking it ready for review (AC 1 and AC 7).

## Confirmed Issues

### 1. `withoutComments` truncates CSS or SVG after `/*` inside a quoted string, blinding `coloursIn` to later colours — LOW

- **Location:** `packages/visual-system/test/colour.ts:146-152`
- **Attribution:** Introduced (`git show b35c322f:packages/visual-system/test/colour.ts` called `readColours(css)` directly; `c7fab85cd1c81d29d9049c73743a94feda4d3ad3`, `Stop the quota tests at the first refusal, and balance the shards on the new times`, added `withoutComments` to replace `bcf487a2`'s comment regex for CodeQL).
- **Real-world trigger:** A stylesheet or SVG passed to `coloursIn` (used by `apps/web/test/web.test.ts:363`, which is listed in `good-tests.md`, and `apps/site/test/site.test.ts:1035, 1050`) contains `/*` inside a quoted string or quoted `url(...)`, such as `content: "/*"` or a data URI. **LOW, capped:** `git grep -n 'url([^)]*/\*\|"[^"]*/\*\|'\''[^'\'']*/\*' -- '*.css' '*.svg'` returns 0 matches on HEAD, so no current stylesheet or SVG hits this path. Upgrade to MEDIUM if any stylesheet or SVG adds `/*` inside a quoted string or `url()` (check via that grep).

**Evidence** — `packages/visual-system/test/colour.ts:140-152`:

```ts
export function coloursIn(css: string): Colour[] {
  for (const { property, value } of declarationsWritten(css)) rejectColourKeyword(property, value)
  for (const [, attribute = '', , value = ''] of css.matchAll(svgColourAttributePattern)) {
    rejectColourKeyword(attribute, value)
  }
  return readColours(withoutComments(css))
}

function withoutComments(css: string): string {
  const [before = '', ...opened] = css.split('/*')
  const after = opened.map((text) =>
    text.includes('*/') ? text.slice(text.indexOf('*/') + 2) : '',
  )
  return [before, ...after].join(' ')
}
```

**Failure mode** — `css.split('/*')` ignores CSS string delimiters. On `.a::before{content:"/*"}.b{color:#ff0000}`, `opened[0]` contains no `*/`, so `withoutComments` drops the entire tail of the stylesheet and `coloursIn` returns `[]` instead of `['#ff0000']` (at `$BASE`, `coloursIn` returned `['#ff0000']`). On `.a::before{content:"/*"}.b{color:#ff0000}/* ok */.c{color:#00ff00}`, `withoutComments` swallows everything between `"/*"` and `*/`, so `coloursIn` returns `['#00ff00']` and misses `#ff0000`. Proved by direct Node execution against both `$BASE` and HEAD.

**Recommended fix** — Replace `withoutComments` with a linear character scanner that skips `/* ... */` only outside single- and double-quoted strings (respecting `\` escapes) and uses no regular expression so CodeQL stays green:

```diff
--- a/packages/visual-system/test/colour.ts
+++ b/packages/visual-system/test/colour.ts
@@ -143,11 +143,27 @@ export function coloursIn(css: string): Colour[] {
   return readColours(withoutComments(css))
 }
 
 function withoutComments(css: string): string {
-  const [before = '', ...opened] = css.split('/*')
-  const after = opened.map((text) =>
-    text.includes('*/') ? text.slice(text.indexOf('*/') + 2) : '',
-  )
-  return [before, ...after].join(' ')
+  let out = ''
+  let quote = ''
+  for (let i = 0; i < css.length; i += 1) {
+    const ch = css[i]
+    if (quote) {
+      out += ch
+      if (ch === '\\' && i + 1 < css.length) {
+        i += 1
+        out += css[i]
+      } else if (ch === quote) {
+        quote = ''
+      }
+      continue
+    }
+    if (ch === '/' && css[i + 1] === '*') {
+      const end = css.indexOf('*/', i + 2)
+      out += ' '
+      if (end === -1) break
+      i = end + 1
+      continue
+    }
+    if (ch === '"' || ch === "'") quote = ch
+    out += ch
+  }
+  return out
 }
```

**Remediation brief**

- **Design intent:** `coloursIn` reads every hex and `oklch()` colour written in a stylesheet or SVG while throwing on unreadable colour functions and named/system colour keywords, so no stray colour passes the visual-system guards unseen. Comments paint nothing and must be ignored (so an issue number like `#128` in a CSS comment does not read as a 3-digit hex colour), while quoted strings (including SVG `fill="#123456"` attributes and CSS `content` values) must stay intact and must never be mistaken for comment openers. `withoutComments` avoids regex comment stripping so CodeQL's polynomial-ReDoS / incomplete-sanitization rules stay clean.
- **Full surface:** `packages/visual-system/test/colour.ts:146-152` (`withoutComments`), plus a regression assertion in `packages/visual-system/test/colour.test.ts:79-88` covering `/*` inside a quoted string followed by a real colour (and an apostrophe inside a CSS comment such as `/* don't #128 */` so comment parsing stays unaffected by quotes inside comments).
- **Must preserve:** Ignoring `#128` and keywords inside `/* ... */` comments (including nested `/*` inside a comment and unclosed `/*` at EOF), reading quoted SVG colour attributes (`<svg fill="#123456"/>`), and keeping CodeQL (`CodeQL/Analyze (javascript-typescript)`) free of alerts. Pinned by `packages/visual-system/test/colour.test.ts`, `apps/web/test/web.test.ts`, and `apps/site/test/site.test.ts`.
- **Do not touch:** `declarationsWritten` and `notValueText` in `packages/visual-system/test/colour.ts:90-101` (they intentionally strip quoted strings and `url()` when scanning declaration values for named colour keywords, whereas `coloursIn` must keep SVG attribute values intact for `readColours`).
- **Proof:**

  ```sh
  node --input-type=module -e "import { coloursIn } from './packages/visual-system/test/colour.ts'; const got = coloursIn('.a::before{content:\"/*\"}.b{color:#ff0000}').map((c) => c.written); if (got.join(',') !== '#ff0000') { console.error('FAIL:', got); process.exit(1) } console.log('PASS:', got)"
  ```

  Currently exits 1 with `FAIL: []`; must exit 0 with `PASS: [ '#ff0000' ]`, followed by `pnpm exec vitest run packages/visual-system/test/colour.test.ts`.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- **`packages/database/src/running-worker-check-cli.ts:21-26` accepting `--steady-seconds ''`, `--steady-seconds=-5`, or `--steady-seconds Infinity`** — Dismissed (manufactured input). No workflow, script, or command in `docs/deploy.md` passes a variable or non-numeric value to `--steady-seconds`: `.github/workflows/release.yml:199` and `.github/workflows/rollback.yml:183` omit the flag entirely (retaining the 30 s default), and `.github/workflows/ci.yml:338` passes literal `--steady-seconds 0`. Mirrors the pre-existing `Number.isNaN(timeoutMs)` check at `$BASE`; do not file as a follow-up.
- **`.github/workflows/ci.yml:230,276,281,338` uncompressed image output and `--steady-seconds 0` in the smoke run** — Cleared. `IMAGE_OUTPUT` is non-empty only when `github.event_name == 'pull_request'`; a push to `main` leaves `IMAGE_OUTPUT` empty and runs the exact default `docker build` before `Push the images`. Release and rollback workflows remain untouched and keep their 30 s steady window (AC 5). Verified green on PR #829 (`Build, smoke-run and push the images` passed in 1m13s).
- **`apps/web/src/card-change-kit.ts:157-178` (`withoutIdleSteps`) dropping meaningful step sequences** — Cleared. Audited every rule against `play()` (`landEverything` settles held saves before held reads): skipping `back` before any `window`, skipping `save lands`/`save fails` with `held === 0`, and popping trailing `save lands` or trailing `read lands` when `held === 0` only removes sequences identical to another kept sequence. Verified all 120 deduplicated runs (27 × 2 `window`-first + 33 × 2 `switch`-first) execute and pass.
- **`packages/token-vault/src/token-vault.test.ts:1286-1305` microtask ordering between `followerRead()` and `refreshInFlight.get(flightKey)`** — Cleared. `followerRead()` runs after Transaction 1 completes (`await web.asUser(...)`); the test next awaits an async Postgres `DELETE` (`worker.forChannel`), during which `withScopedAuthority` synchronously looks up and awaits the still-open `refreshInFlight` entry before `releaseRefresh()` is ever called. Passed in real Postgres run.
- **`apps/extension/src/usage-events.test.ts` deleting two `usageEventsAllowed` unit tests** — Cleared. Both Chrome (`browser: 'chrome', dataCollection: undefined`) and Firefox declining (`dataCollection: ['authenticationInfo']`) remain tested via `usageEventSettled` in the same file (`usage-events.test.ts:27-57`), which directly calls `usageEventsAllowed`.
- **`apps/extension/src/popup-link.test.ts` deleting middle-click/right-click tests** — Cleared. `popup-link.ts:24` delegates directly to `whenOpened` in `apps/extension/src/dom.ts:32`, and `apps/extension/src/dom.test.ts:30-49` tests click, middle-click (`button: 1`), and right-click (`button: 2`).
- **`apps/extension/src/product-api.test.ts` deleting 200 non-list channel read and 401 video read cache-clear tests** — Cleared. Non-list 200 channel read is still covered at `product-api.test.ts:499`, and `readSignedIn` (`product-api.ts:190-208`) is the single shared 401 handler clearing all three caches, covered at `product-api.test.ts:426, 439, 456, 879`.
- **`apps/extension/src/surfaces/public-pages.test.ts` deleting `a signed-in read is kept for the navigation, also once signedInReadKeptMs has passed`** — Cleared. `public-pages.test.ts:97-108` already advances fake timers by `signedInReadKeptMs * 3` after a signed-in read and asserts `expect(channelReads()).toHaveLength(1)`.
- **`apps/extension/src/surfaces/feed.test.ts` removing `home-feed` and `watch` `flagAsks()` loop** — Cleared. In `apps/extension/src/surfaces/feed.ts:106-119`, neither `'/'` nor `'/watch'` has any `unreleased: true` tile kind, and the remaining search-results test without a Shorts shelf directly tests `kind.unreleased && matchable.length > 0`.
- **`packages/thumbnail-preview/test/slot-state.test.ts` deleting stale-decode mode-detection test** — Cleared. `slot-state.test.ts:634-656` already runs both `decodeOutcome` and `toolReducer` (via `reducerDid`) on a superseded portrait decode and asserts `stale: true` and `detected: false`.
- **`apps/api/src/admin-request-timings.test.ts` moving 12 invalid range cases out of HTTP into `requestTimingsRangeOf` unit tests** — Cleared. The remaining HTTP test (`admin-request-timings.test.ts:277-289`) passes missing `from`/`to` queries through `singleQueryOf` into `requestTimingsRangeOf` (`apps/api/src/routes/admin-request-timings.ts:33-34`), pinning the 400 `invalid_query` route wiring.
- **`apps/api/src/pro-picks.test.ts` deleting `a pick without a subscription answers 409 no_free_slot`** — Cleared. `packages/database/test/pro-picks.test.ts:136-143` directly tests both no-subscription and non-paid subscriptions returning `no_free_slot`, and `apps/api/src/pro-picks.test.ts:140, 260` pin the HTTP 409 `no_free_slot` mapping.
- **`packages/youtube-gateway/test/boundary.test.ts` batching all callers into one `biome lint --reporter=github` invocation** — Cleared. `callers` holds 3 probes (well below Biome's default diagnostic cap), and `boundary.length === 0 || boundary.length !== errors.length` throws on any unexpected lint error. Passed in local run.
- **`evals/tasks/replay-220-bundle-budget/grade.mjs` passing `plant.patch` by file path to `git apply` / `git apply -R`** — Cleared. `taskDir` is always passed as an absolute path (`evals/task-graders.test.mjs:65`, `evals/lib/tasks.mjs`), avoiding the 70 KB pipe hang on macOS while keeping the tree restored in `finally`. Passed all 124 eval tests.
- **`good-tests.md` protection (AC 2) and row-level security protection (AC 4)** — Cleared. None of the 20 test entries in `docs/reviews/purge-slow-flaky-tests/good-tests.md` was deleted or weakened (`add-block.test.ts` strengthened its invalid-body cases by adding `prorationDate`; `request-timing.test.ts` replaced a 40 ms wall-clock sleep with a faked `setInterval` tick; `web.test.ts` kept all three colour and animation guards untouched; `repo-root.test.mjs` kept `calls it before the first spawn, not after` untouched). No row-level security test file was modified.
- **Other trimmed/relocated suites (`admin-feedback`, `admin-grants`, `app-cards-and-layouts`, `app-paid-channel`, `audience`, `channel-history`, `controls-bar`, `date-range-picker`, `first-run`, `held-install`, `host-access-request`, `metric-charts`, `processed-note`, `remove-block`, `retention-curves`, `rollback-check`, `shorts`, `sponsor-report`, `subscription-events`, `traffic-sources`, `video-list`, `year-image`, `year-image-panel`, `year-report`, `year-report-rpm-migration`, `check-private-terms`)** — Cleared after checking production code and sibling tests for each cut; no protection lost.

## Minor / nits

- `apps/api/src/request-timing.test.ts:656-698` — `vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })` is called before `await startApi(...)`, outside the `try { ... } finally { vi.useRealTimers() }` block at line 682. If `startApi` threw during setup, fake `setInterval`/`clearInterval` would leak to later tests in the same file. Moving `try` up (or registering `onTestFinished(() => vi.useRealTimers())`) avoids any cascade failure.
- Commit `bcf487a2` message states `92` of the `228` card-change sequences held an idle step; `withoutIdleSteps` actually modifies `108` of `228` raw sequences (`30 × 2 + 24 × 2`) to arrive at the `120` distinct runs (`27 × 2 + 33 × 2`). The code itself is exact.

## Test quality

- **Tests added or meaningfully rewritten:** 2 new CLI cases in `packages/database/test/running-worker-check.test.ts`, 1 strengthened comment case in `packages/visual-system/test/colour.test.ts`, 1 new invalid-`to` case in `packages/api-types/src/days.test.ts`, 8 tautology fixes (`apps/web/src/app-edit-mode.test.ts:1481`, `apps/api/src/add-block.test.ts:981-990`, `apps/api/src/sponsor-report.test.ts:300-312`, `apps/api/src/user-quota.test.ts:64-152`, `apps/api/src/video-revenue.test.ts:596`, `apps/extension/src/first-run.test.ts:128-133`, `apps/extension/src/held-install.test.ts:64`, `apps/extension/src/kept-flag.test.ts:20-24`, `apps/web/src/app-list.test.ts:914-918`), and pure-unit relocations in `cards.test.ts`, `chart-pairing.test.ts`, `earlier-words.test.ts`, `admin-request-timings.test.ts`, and `date-range-picker.test.ts`.
- **Green against `$BASE` (assert nothing new):** 0 unexplained. Both newly introduced behavioural tests (`colour.ts` comment stripping and `running-worker-check` `steadyMs: 0`) were confirmed red against `$BASE` (`b35c322f`). Relocated tests and `days.test.ts` test existing production behaviour at a cheaper seam or fill a missing edge case (`2026-09-31`).
- **Tautology / removal shapes found:** 0 introduced. The branch actively removes existing tautologies (`app-edit-mode.test.ts` `stillstats#187` guard, `sponsor-report.test.ts` production-list self-assertion, `app-list.test.ts` constant self-assertion, `add-block.test.ts` missing-`prorationDate` masking, `kept-flag.test.ts` async wrapper masking sync throws) and removes old removal/copy assertions (`components.test.ts` `type="date"`/`>From<|>To<`, `manifest.test.ts` copy string).

## Before opening the PR

- **CI readiness:** All local checks (`pnpm lint`, `pnpm typecheck`, `pnpm check:private`, `pnpm test:tooling`, `pnpm test:evals`, and all 82 modified app/package test files) and all 26 checks on draft PR #829 pass on HEAD `586adabe`.
- **PR description (AC 1 & AC 7):** Draft PR #829 currently holds a placeholder noting that the measured before/after numbers will be added once measured and reviewed. Fill in the local 10-run timing, CI wall time, and 30-day flake baseline alongside the after numbers, each scoped to its set and count (`measured-claims`), before marking PR #829 ready for review.
- **Commit hygiene:** Working tree is clean aside from this review doc. All 6 commits pass `pnpm check:private --range b35c322f..HEAD`.
- **Likely reviewer asks:** Confirming the before/after timing table in the PR body matches the exact sets and counts required by `brief.md` AC 1 and AC 7.

## Verdict

**Ready with follow-ups** (0 CRITICAL, 0 HIGH, 0 MEDIUM, 1 LOW).

- **Merge gate:** Zero code blockers. Before converting draft PR #829 to ready, populate the measured before/after numbers in the PR body per `brief.md` AC 1 and AC 7.
- **Follow-up / optional pre-merge:** Finding 1 (`packages/visual-system/test/colour.ts:146-152`, LOW, capped because no current stylesheet or SVG contains `/*` inside a quoted string).
