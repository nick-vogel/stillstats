# Pre-PR review: stillstats#223 OpenPanel event paths (adversarial)

**Branch:** `stillstats-223-openpanel-path-merge` vs `origin/main` (merge-base `9df971d95881ae61b6e9afd9f565186867bdccee`, Merge pull request #610 from nick-vogel/stillstats-608-short-screen-sheet)
**Reviewed at:** HEAD `16c88dd8e35efb3f789a8d2236f51546e6f57b34` (stillstats#223 Merge origin/main into the OpenPanel path branch), 0 uncommitted changes, 10 files total (+499 / −17)
**Surface:** README.md (+2/−2), apps/site/package.json (+1), apps/site/src/{analytics-request.test.ts (+132), analytics.ts (+26/−5), openpanel.ts (+60)}, apps/web/src/{analytics-request.test.ts (+160), analytics.ts (+10/−4), route.test.ts (+19), route.ts (+27/−6)}. The prior review record (+62) counts only toward the diff totals.
**Reviewed against:** stillstats#223, README event contracts, ADR 0007 and the repository testing and publication rules
**Date:** 2026-12-21
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                        | Method                                                                                                                                              | Result                                                                                                                         |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Checkout                     | Checked origin, AGENTS.md, merge base, commit types and starting status                                                                             | Stillstats, clean                                                                                                              |
| Baseline                     | Vitest with database setup disabled, both apps' analytics and analytics-request suites, web route and landing, site main                            | 344 passed in 7 files on HEAD                                                                                                  |
| Request regression tests     | Loaded the merge base's two analytics modules in place of HEAD's through a temporary Vite loader                                                    | Held. All 12 request cases failed assertions on the old clients and passed on HEAD                                             |
| Web navigation and retry     | Started twice, sent detail and settings events across a history change, rejected the first fetch and advanced the SDK retry clock                   | Held. Detail, settings, detail templates in that order, no sample IDs or arbitrary query                                       |
| Web landing events           | Sent the results of parsing repeated connect and revenue error parameters with sample IDs                                                           | Held. Two unknown refusal codes, no IDs                                                                                        |
| Route parsing and real links | Set BASE_URL to /app/ and tried encoded delimiters, Unicode, NUL, a 20,000-character segment, malformed escapes, extra segments and sponsor reports | Held. Valid links round-tripped with the channel, templates omitted IDs, invalid paths mapped to the list                      |
| Shared client                | Queued then released a real SDK event with parsed query and blob referrer, then sent a pathless event with a non-string referrer                    | Held. Query removed, origin or empty referrer, intended properties retained                                                    |
| Site settings delay          | Sent a tool event before settings resolved, with query and fragment on the canonical and a full referring address                                   | Held. Both tool event and automatic view had only the canonical path and referring origin                                      |
| Site settings failure        | Rejected settings while a tool event waited                                                                                                         | Held. No client and only the settings request                                                                                  |
| Site test isolation          | Observed fetch after teardown and let the SDK history debounce fire during the second case                                                          | Broke. See finding 1                                                                                                           |
| Other address sources        | Traced SDK construction, site build, web callers, product properties and Route.channel                                                              | Cleared. Both clients use the wrapper. Canonicals are build inputs and the route comment names the replacement                 |
| Stored events since release  | Read the issue and its comments                                                                                                                     | Not run. No historical count was recorded there at review time. The local request tests cannot inspect or delete stored events |
| Repro hygiene                | Ran Biome on the two repro files                                                                                                                    | Passed                                                                                                                         |

**Overall:** The installed OpenPanel web SDK 1.4.4 sent no sample channel or video IDs in the production request paths exercised. One test leaks a page-view subscription across cases. Historical inspection and any cleanup remain unverified.

## Confirmed Issues

### 1. The site request suite sends extra page views across test cases — LOW

- **Location:** `apps/site/src/analytics-request.test.ts:51-65,95-108`
- **Attribution:** Introduced. `git show 9df971d9:apps/site/src/analytics-request.test.ts` finds no such file. `git log --oneline --reverse -S"window.history.replaceState(null, '', '/')" 9df971d9..HEAD -- apps/site/src/analytics-request.test.ts` identifies `0096079e` (stillstats#223 OpenPanel events carry the route template, never the address).
- **Real-world trigger:** A slow test worker gives an earlier client's 50 ms debounce time to fire during the next test or after the fetch stub is removed. This affects test reliability. No production duplicate was demonstrated.

**Evidence**

```ts
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  document.head.replaceChildren()
  window.history.replaceState(null, '', '/')
})
```

**Failure mode** — Each fresh import starts a real client on the same happy-dom window. With screen views enabled, the SDK wraps pushState and replaceState and adds popstate and locationchange listeners. Resetting modules leaves those changes in place. Restoring the URL triggers a new view after fetch has been restored. The repro caught screen_view posts outside all five test cases. The not-found case itself failed at line 105 with one tool event and two screen views. The outer fetch stub kept all traffic local.

**Recommended fix** — Capture both history methods before the SDK starts and record the window listeners it registers, following the cleanup in `apps/site/src/main.test.ts:196-214`. In teardown remove the listeners and restore both methods before resetting the URL, then release the fetch stub. Use test-owned timers for the SDK if needed to discard pending callbacks on an early assertion failure.

**Remediation brief**

- **Design intent:** Each test represents a separate page load. Only the client created in that test should observe its address changes. The SDK must still construct and serialize both events.
- **Full surface:** In `apps/site/src/analytics-request.test.ts`, the fetch stub at 31–43, settling at 46–48, fresh import at 51–54, hooks at 56–65 and history writes at 71, 95 and 117 share one window. Isolate them in the common hooks. The site enables automatic views at `apps/site/src/analytics.ts:27`. The web client at `apps/web/src/analytics.ts:22` leaves them off.
- **Must preserve:** All five site cases must still read real request bodies, require exactly the tool event and first view, and check canonical fallback and ID removal. Keep the settings stub, origin check, environment cleanup, document cleanup and original URL reset. Cleanup must run even if an import or assertion fails. Keep fetch intercepted until pending work is cancelled and restore spies and globals even if cleanup fails. Surface the test error. The repro's outer stub detects any late send.
- **Do not touch:** Keep the production screen view option, route templates and filtering. The settings delay and retry checks below held. Do not filter out duplicate events or increase sleeps in the default suite.
- **Proof:** From the repository root run `pnpm exec vitest run --config docs/reviews/stillstats-223/repro/vitest.config.mts --root .`. Its setup file `docs/reviews/stillstats-223/repro/delay.mjs` lets the debounce expire and records requests outside the test stub. All five cases must pass after cleanup with zero late posts.

## Reviewed and Dismissed

- held: The 12 real SDK request cases failed against the old clients and passed against the changed clients.
- held: Concurrent sends and a retry kept the original route template for each request.
- held: Repeated unknown landing error values became fixed refusal codes.
- held: Encoded video links and sponsor reports retained working navigation while analytics used templates. Malformed paths produced the list template.
- held: Queued and pathless sends stripped parsed queries and normalized referrers without losing the event's own properties.
- held: Delayed settings preserved the site tool event and automatic view with the canonical path and referring origin.
- held: Rejected settings sent no site analytics request.
- cleared: `apps/site/vite.config.ts:64-74,114-136` derives canonical URLs from build filenames and skips the 404. `apps/site/src/analytics.ts:27` and `apps/web/src/analytics.ts:22` cover both SDK constructors. `apps/web/src/route.ts:89-93` documents the guard. README's explicit event fields such as the selected window remain distinct from copying the address query.
- not run: The historical OpenPanel audit requires access to stored events. The ticket has no count to verify. Record the inspected period and any deletions there before closing that acceptance criterion.

## Verdict

No merge blocker proved. 0 CRITICAL, 0 HIGH, 0 MEDIUM, 1 LOW. Follow up on the site test isolation in finding 1.
