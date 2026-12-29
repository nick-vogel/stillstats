# Pre-PR review: stillstats#799 Site and browser walk cleanup

**Branch:** `stillstats-799-site-walk-lines` vs `origin/main` (merge-base `1cf468d6b5be04cdb84217ee61366577e33fb73b`, “Merge pull request #816 from nick-vogel/stillstats-671-rollback-rule-and-relay-alert”)  
**Reviewed at:** HEAD `1d30e5f5672acf74c12af160b4da99fb6e116409` (“stillstats#799 remove the unneeded lines in the site and its browser walk, and fix six walk faults”) + 0 uncommitted files and 0 untracked files, 21 files total, +1,505 / −3,788 (net −2,283 before review artifacts)  
**Reviewed against:** [stillstats#799](https://github.com/nick-vogel/stillstats/issues/799), [#680](https://github.com/nick-vogel/stillstats/issues/680), AGENTS.md, global and repository review rules, CONTEXT.md, ADRs 0012, 0018 and 0021, docs/deploy.md and README.md. Fresh review. No prior review or ticket plan found. The issue describes the audit but does not attach its itemized list.  
**Date:** 2026-12-27  
**Reviewer:** Codex (GPT-6.3 Astra) + verify pass

## What was verified and how

| Check               | Method                                                                                                                                                                                             | Result                                                                                                                                                                                                                |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope               | Local merge-base, working diff, status, commit history and `git diff --check`                                                                                                                      | One commit, clean tree at intake. Both commit objects verified.                                                                                                                                                       |
| Workspace           | `pnpm lint`, `pnpm typecheck`, `pnpm check:private` and `pnpm check:private --range origin/main..HEAD`                                                                                             | Passed. Lint reported 125 warnings and 3 informational diagnostics. Local Node v26.3.0 is outside the declared Node 24 range.                                                                                         |
| Build               | `pnpm build`                                                                                                                                                                                       | Passed across the workspace. The browser walk also built the site and web app with its own fixtures.                                                                                                                  |
| Site tests          | Temporary Vitest config without database setup, two workers                                                                                                                                        | 141 passed, 12 database cases excluded. Initially those 12 failed at missing worker URLs. One SIGTERM test timed out once in the filtered run, then passed on the same settings. Its launcher and test are unchanged. |
| Whole suite         | `pnpm test`                                                                                                                                                                                        | Not run. Global setup starts Postgres or recreates the configured test databases. No infrastructure started for review. Tooling and eval files unchanged.                                                             |
| Chrome              | `pnpm test:browser`                                                                                                                                                                                | Passed all 332 steps in the default locale with zero policy violations. The signed-out and deliberately blocked-player cases logged expected console errors.                                                          |
| Test audit          | Read changed tests, extracted the old socket client with `git show` and supplied an unfiltered error handler for the missing helper                                                                | Both new tests red in those controls, green on the branch. Full base checkout excluded by the review procedure.                                                                                                       |
| Sample calculations | Loaded both versions of the sample data and stub in memory. Compared serialized data, then response bodies for summary, list and video detail, four formats, six windows and both history settings | All 144 sample videos matched. All 144 HTTP response pairs returned 200 and matched byte for byte.                                                                                                                    |
| Walk changes        | Traced the background replies, socket close, Year report cleanup, phone width comparisons and the route replay                                                                                     | Lost connections reject pending and later calls. Year steps reset the emulation. The three phone bar comparisons use the requested width. Findings 1 and 2 cover the remaining problems.                              |
| Reproductions       | Ran the four probes in `repro/` using the branch builds and the indicated base snippets                                                                                                            | Phone, locale and keyboard probes exit 1. The build mutation survives only on the branch. Commands and expected results below.                                                                                        |

**Overall:** Not ready. The walk still misses production phone states, and a correct localized list can fail it. The cleanup also loses two independent regression checks. These are test failures or gaps, with no observed change to the unmodified product's output.

## Approach decisions

- Use the production flags at navigation time for ordinary phone scenarios, as the chart stack does. Keep explicit off cases as separate comparisons.
- Scope the locale to the numeric check, following the date picker and phone list precedents. Keep both cell assertions.
- Exercise keyboard activation in the existing button step. Check the OpenPanel build contract on the existing site build, as the web build does.
- Remediation: a phone step of the walk runs in `withFlags(productionFlags, ...)`, as the chart stack
  does, and a case that keeps the flags off says so in its error text.
- Remediation: on Live, the cards under the charts may move by one shared distance, the upload marker
  row's, which creator-analytics#509 accepted for the numbers table.

## Confirmed Issues

### 1. Several phone checks still exercise the desktop list and controls — MEDIUM

- **Location:** `apps/site/test/screenshot/browser-walk.ts:5565-5597,12565-12655,16601-16641,16684-16711`
- **Attribution:** Pre-existing, untouched in the affected steps. `git show 1cf468d6:apps/site/test/screenshot/browser-walk.ts` shows the default stub at 636, the list check at 6346, the Change check at 13875 and Revenue only at 18598. `git log --oneline --reverse -S'withFlags(productionFlags' 1cf468d6..HEAD` identifies the partial fix in `1d30e5f5`. The ticket explicitly requires fixing this.
- **Real-world trigger:** A creator opens Videos at 375px, presses Change or switches to Revenue only. Production has both phone flags on. The ordinary phone steps for these actions still pass with both off.

**Evidence**

```ts
const stub = await startStubApi(0, { history: true })
const headings = [...rows.querySelectorAll('thead th')].map((th) => th.textContent)
withFlags({}, async () => {
expect("the video list's columns are", read.list, ['Video', 'Published', 'Revenue'])
```

**Failure mode**

The instrumented nine-step subset passed. The impressions check, Change check and both phone Revenue only visits each saw a table, zero phone video links and no phone bar. Reloading the same sample at 375px with production flags showed no table, ten phone links and the phone bar in both Everything and Revenue only. The final route replay starts after Revenue only has been restored. It cannot cover those assertions.

**Recommended fix**

Set the production flags before the first navigation of each affected scenario. Read the phone rows and expand their details where necessary. Keep the table checks at desktop width. Keep a narrow flag-off table case if needed to retain the existing fallback coverage, and label it explicitly.

**Remediation brief**

- **Design intent:** The stub supplies flags on page load. The viewport and those flags together select the controls, card order and video list. Each ordinary phone check should exercise the layout a creator sees.
- **Full surface:** In `apps/site/test/screenshot/browser-walk.ts`, use the settings and cleanup at 7966-7989 for 5565-5669 and 12565-12655. Make the settings available before the first use. Cover the Revenue only landing at 13598-13705 and the separate application, assertions and mode loop at 16581-16706. Check the same default at 11904-11959 and 13717-13788. The list switches at `apps/web/src/VideoList.tsx:838,974`. Read the collapsed figures and remaining values at `apps/web/src/PhoneVideoList.tsx:73-136`, following the walk at 11418-11576. The stub starts empty at `apps/site/test/screenshot/stub-api.ts:1373,1425`.
- **Must preserve:** Both metrics for every row, traffic sources, the held save and reread checks, the desktop table and Revenue only restrictions in both themes. Restore flags, preferences, emulation and held requests on failure. Avoid resetting to light inside an individual dark visit before the assertions run.
- **Do not touch:** Explicit flag comparisons and the final production replay, discussed below. No changes to production flags or app rendering.
- **Proof:** After `pnpm test:browser`, run `node docs/reviews/stillstats-799/repro/phone.mjs`. It exits 1 today. Require the four named phone observations to agree with both production controls and the walk to pass.

### 2. Correctly localized impressions and CTR fail the walk — MEDIUM

- **Location:** `apps/site/test/screenshot/browser-walk.ts:5567-5568,5589,5646`
- **Attribution:** Introduced. The base at 6374 and 6445 checked an initial digit and a trailing percent sign on different surfaces. `git log --oneline --reverse -S'const holdsReach =' 1cf468d6..HEAD` identifies `1d30e5f5`.
- **Real-world trigger:** A contributor runs the required Chrome walk with German or French number formatting.

**Evidence**

```ts
const holdsReach = ([impressions = '', ctr = '']: string[]) =>
  /^[\d,]+$/.test(impressions) && /^[\d.,]+%$/.test(ctr)
```

**Failure mode**

The same real page and sample passed the extracted base step in English, German and French. The branch passed in English and rejected the first German row with `18.753` and `5,2 %`, and the French row with `18 753` and `5,2 %`. The count grouping and space before the percent sign are valid output.

**Recommended fix**

Set a known locale for this step before navigating, then clear the override in an outer finally. Retain separate positive count and percentage checks in all rows, including phone details from finding 1.

**Remediation brief**

- **Design intent:** The screen formats numbers in the browser's locale. The walk must fail on missing numbers or swapped columns even when the host uses different separators.
- **Full surface:** `apps/site/test/screenshot/browser-walk.ts:5565-5669` owns both loops. Mirror the scoped locale override at 9061-9065 and 11656-11682. The formatters are in `apps/web/src/video-list.ts:588-604` and `apps/web/src/history.ts:64-71`.
- **Must preserve:** Reject blank, nonnumeric and interchanged values. Keep partial-window notes out of the numeric text. Restore viewport and locale even on failure, and allow a failed reset to fail the walk.
- **Do not touch:** The application's localized output or the separate Portuguese layout check.
- **Proof:** After `pnpm test:browser`, run `node docs/reviews/stillstats-799/repro/reach.mjs`. It exits 1 today. Both steps should pass in all three locales. Recheck a blank CTR and a blank impression count independently.

### 3. The Year report lost its keyboard print check — MEDIUM

- **Location:** `apps/site/test/screenshot/browser-walk.ts:8600-8617`
- **Attribution:** Introduced. The base at 9603-9637 pressed Enter and Space after a mouse press. `git log --oneline --reverse -S'await printed(2' 1cf468d6..HEAD` identifies `1d30e5f5`.
- **Real-world trigger:** A keyboard user activates Save as PDF. A key handler cancelling the button's default action can now leave the walk green. Issue #680 requires both input methods.

**Evidence**

```ts
const { x, y } = await centreOf(await control('button', 'Save as PDF'))
await pressAt(x, y)
const prints = await evaluate('window.prints')
```

**Failure mode**

The base and branch steps both passed normally. Cancelling only Enter and Space on this button left the base reporting one print instead of two after Enter at 1280px. The branch passed. The remaining test at `apps/web/src/year-report-page.test.ts:1003-1017` invokes a click directly.

**Recommended fix**

Use the same button for the mouse press and both key presses. Focus it before the keys and check the cumulative print count after each action, at both widths.

**Remediation brief**

- **Design intent:** Headless Chrome counts print requests. Each gesture should request exactly one print without needing a visible dialog.
- **Full surface:** Change the step name and body at `apps/site/test/screenshot/browser-walk.ts:8600-8617`. Use the existing input helpers at 2456-2497 and the button at `apps/web/src/YearReport.tsx:208-222`.
- **Must preserve:** 1280px and 390px, the phone flag, the mouse check, and the separate print layout checks starting at 8619. Keep the unit test's analytics count and ordering.
- **Do not touch:** The sponsor report and the production click handler. No product failure was observed.
- **Proof:** After `pnpm test:browser`, run `node docs/reviews/stillstats-799/repro/walk-check.mjs`. The failure counts for base and branch, normally then with keys cancelled, are `[0,0,1,0]`. Expect `[0,0,1,1]` and exit 0 after restoration.

### 4. The site build can embed an environment's OpenPanel client ID without failing a test — MEDIUM

- **Location:** `apps/site/test/site.test.ts:222-229,681,703-706`
- **Attribution:** Introduced. `git show 1cf468d6:apps/site/test/site.test.ts` shows the test at 727-746. `git log --oneline --reverse -S'a-client-id-left-in-the-build-env' 1cf468d6..HEAD` records its deletion in `1d30e5f5`.
- **Real-world trigger:** A future site change adds a build-time fallback for the client ID. The same artifact serves staging and production, which choose different projects at load time (`docs/deploy.md:109`).

**Evidence**

```ts
vi.stubEnv('VITE_OPENPANEL_API_URL', 'https://openpanel.invalid')
vi.stubEnv('VITE_GLITCHTIP_DSN', 'https://public-key@glitchtip.invalid/1')
siteRoot = await builtSite(fixtureContentRoot)
```

**Failure mode**

An in-memory change added a default client ID from the build environment to the site analytics module. The build probe confirmed the sample ID in the emitted JavaScript. All 49 database-independent branch tests in this file passed. The base test caught the contaminated file. This demonstrates lost coverage. The unmodified site still reads its ID at runtime.

**Recommended fix**

Set a distinct canary ID in the shared site build setup. Check that the built scripts include the configured API host and that the site output excludes that ID. Reuse the existing build.

**Remediation brief**

- **Design intent:** The host is shared across environments. The project identifier comes from the API at page load. This guards the deployment artifact independently of the client constructor.
- **Full surface:** `apps/site/test/site.test.ts:85-96,222-229,703-706,1213-1228` provides the build, setup and an existing output scan. Mirror `apps/web/test/web.test.ts:98-105,575-593` for the separate site output. The client reads settings at `apps/site/src/analytics.ts:21-31`.
- **Must preserve:** No additional build, a nonempty artifact check, the existing host and policy assertions and runtime settings tests in `apps/site/src/main.test.ts:582-606`. A read error must fail the test.
- **Do not touch:** Deployment settings, runtime analytics and the web app's parallel guard.
- **Proof:** Run `pnpm exec vitest run --config docs/reviews/stillstats-799/repro/build-id.mjs apps/site/test/site.test.ts --disableConsoleIntercept --no-fsModuleCache`. The probe announces the injected ID and currently exits 0. With `PROBE_BASE=1` it exits 1 on the deleted assertion. After the fix, the mutation must fail in both runs and the unmodified site tests must pass.

### 5. Comment hygiene — LOW (aggregated)

- `apps/site/test/screenshot/browser-walk.ts:9` (introduced) says every step has a comment explaining failure. Remove that sentence now that the step names carry much of the explanation.
- `apps/site/test/screenshot/browser-walk.ts:119` (pre-existing, untouched) says no real highlight is committed. Keep the reason for deterministic fixtures and drop the obsolete claim. See `packages/releases/highlights/`.
- `apps/site/test/screenshot/browser-walk.ts:12504` (introduced mismatch) still labels the remaining Lifetime check as “with the change line”. Name Lifetime and the absence of that line, as 12473-12476 explain. Last 28 days is now checked at 12565.
- `README.md:56` (pre-existing, untouched wording) places the Revenue only action in Settings. The walk applies it through the layout dialog at `apps/site/test/screenshot/browser-walk.ts:16662-16684`.

## Needs Further Investigation

No further unconfirmed defect. The itemized audit and the database-backed full suite remain outside this verification.

## Reviewed and Dismissed

- The wordmark focus test overlapped the surviving unrelated-link focus check in `apps/site/src/main.test.ts:537-553`. Both use the same sign-out swap.
- The free-channel coverage still exists in `apps/web/src/app-paid-channel.test.ts:516-663`. The chart fallback's disabled state is exercised in `apps/web/src/video-chart-toggles.test.ts:351-405`.
- Explicit on/off comparisons and the final replay have separate purposes. Keep the flag-off controls, the production route replay and the existing production phone rows check. The last one exercises the general list, without the Revenue only and Change assertions in finding 1.
- `apps/site/src/main.ts:40` starts upgrade tracking once and discards the former teardown return. No other caller uses it.
- The shared escaping helper handles sitemap text. The two current store URLs already match the asserted absolute strings. The page preview plugin rejects missing descriptions before the structured data plugin runs.
- The walk itself still requires the What's new banner. The screenshot capture independently rejects a visible banner. The removed replica of banner logic adds no independent observation.

## Minor / nits

The robots response check now depends on blank lines and a trailing newline. The crawler contract concerns directives. This is a maintenance cost, with no observed serving defect.

## Test quality

Two new DevTools tests. The old connection timed out with a pending command after the socket closed. Forwarding all three errors made the second test fail on the two cancelled requests. Both tests exercise observable results. No new removal-only or self-fulfilling tests found. The screenshot layout case was narrowed and renamed. Findings 3 and 4 are independent losses under #799's test-removal rule. The canary checks a recurring build invariant, distinct from verifying a one-time field removal.

## Before opening the PR

- **CI readiness:** Rerun the full suite with the database harness and the required workspace checks, including the Chrome walk, after remediation.
- **Commit hygiene:** The review and its four proofs are the only new files. No application edits, commits or pushes.
- **Likely reviewer asks:** Recalculate the net line change after fixes and list every retained audit item with its reason in the PR. The issue's 2,570 lines were a ceiling.

## Verdict

**Not ready to open a PR.** Findings 1 through 4 are MEDIUM and block #799. Finding 5 is LOW and can follow separately. Zero CRITICAL or HIGH findings.

## Remediation — 2026-12-27

Worked from the fix brief's four MEDIUM findings. Finding 5 (LOW) is deferred.

| Finding    | Commit                                                                     | Proof                                                                                                                          | Comments added                                                              | Verify verdict              |
| ---------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- | --------------------------- |
| 1 (MEDIUM) | `c11a06e1` several phone checks drew the desktop list and controls         | red→green: `node docs/reviews/stillstats-799/repro/phone.mjs`                                                                  | 3 new helper or constant notes, the rest moved or corrected with their code | proved by execution         |
| 2 (MEDIUM) | `fa777e95` correct impressions and CTR in another locale failed the walk   | red→green: `node docs/reviews/stillstats-799/repro/reach.mjs`; a blank CTR and a blank count on the phone rows each still fail | 1                                                                           | proved by execution         |
| 3 (MEDIUM) | `b838ea71` a keyboard press on Save as PDF could break with the walk green | red→green: `node docs/reviews/stillstats-799/repro/walk-check.mjs`, `[0,0,1,0]` to `[0,0,1,1]`                                 | 1 corrected                                                                 | proved by execution         |
| 4 (MEDIUM) | `596bc503` the site build could carry an environment's OpenPanel client ID | mutation now fails in both `build-id.mjs` runs; the unmodified site passes 50 tests with no database                           | 1                                                                           | proved by execution         |
| 5 (LOW)    | not worked                                                                 |                                                                                                                                |                                                                             | deferred: outside this pass |

No verify agents ran: all four are MEDIUM and each proof ran red, then green.

The probes changed with the walk. `withFlags` and `productionFlags` moved up beside `goTo`, so
`reach.mjs` and `walk-check.mjs` no longer cut them from their old place. `phone.mjs` names its own
reload apart from the last Revenue only visit, which it had been recorded against.

After the last fix, `pnpm test:browser` passed, `pnpm test` passed 8,548 tests in 357 files with 2
expected failures, and `pnpm test:tooling`, `pnpm lint`, `pnpm typecheck` and
`pnpm check:private` passed, on Node v26.3.0, outside the declared Node 24 range.

### Open: other phone steps with the flags off

A full walk that recorded each page read under 640px found 76 steps that read the bar or the table
of the flag-off layout at least once. The count is an upper bound on the steps to convert: it holds
steps that keep the flags off on purpose, steps that turn on one flag alone, and steps that read the
page once before their own load. The brief does not list them, so they are as they were. Examples:
the layout dialog, "Get more views", the date picker, the grouping and the toggletip steps at 375px.
