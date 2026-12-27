# Pre-PR review: stillstats#671 Sign-in errors and refused values (adversarial)

**Branch:** `stillstats-671-log-values` vs `origin/main` (merge-base `21bd815b126e6c5276568cdcf562598ade215129`, Merge pull request #792 from nick-vogel/stillstats-671-pick-insert-owner)
**Reviewed at:** HEAD `0777bfdda6f068bafbd21fbcb8d2686f4acb0da4` (stillstats#671 pre-PR review 35), clean start, 8 files total, +363 / −5
**Reviewed against:** stillstats#669 under #671, the repository rules and ADRs 0007 and 0023
**Date:** 2026-12-27
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

The diff covered `README.md` (+1/−1), `apps/api/src/app.ts` (+14/−3), `apps/api/src/auth.ts` (+4/−1), `apps/api/src/refused-values.test.ts` (+120), `packages/reporter/src/scrub.ts` (+8), `packages/reporter/src/scrub.test.ts` (+37) and two prior review artifacts (+130 and +49). The last two count toward the diff only.

| Check                                | Method                                                                                                                                                                                                                | Result                                                                                                                                                                |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope                   | Checked origin, AGENTS.md, ancestry, status and both issues.                                                                                                                                                          | Stillstats, no project ancestor. The two product commits implement #669.                                                                                              |
| Error routing                        | Compared the [Better Auth options](https://better-auth.com/docs/reference/options#onapierror) from rung 3 with installed Better Auth 1.7.29, `api/index.mjs:198-201`, and better-call 1.4.6, `dist/router.mjs:84-97`. | Redirects stay responses. Unexpected errors propagate to the app.                                                                                                     |
| Project suite                        | `pnpm test`                                                                                                                                                                                                           | 354 files passed, 8,923 tests passed and 2 expected failures on both Node 24.22.1 and the shell default, Node 26.3.0. The separate review repro is outside the suite. |
| Focused suite                        | Ran the API's refused-values, auth-logger and sign-in suites, web landing, reporter index and scrub, and worker jobs on Node 24.22.1.                                                                                 | 107 passed across seven files.                                                                                                                                        |
| Base comparison                      | Loaded the three production modules from `git show` via a temporary Vitest config. Ran the branch's refused-values and scrub suites.                                                                                  | 15 of 41 tests failed on base, including both new reporting paths and all six database refusals. The existing redirect and identifier controls passed.                |
| Session write after provider success | Followed fake Google through the real adapter, failing only the session insert. Checked the final page, landing message, current user and reports.                                                                    | Broke, finding 1.                                                                                                                                                     |
| Two starts and a retry               | Rejected anonymous database work on two simultaneous starts, restored it and signed in and out again.                                                                                                                 | Held, two 500s, two reports, no console error and a successful retry.                                                                                                 |
| Start failures                       | Ran the branch's real failed query and the library's own server error through the POST route.                                                                                                                         | Held, each reported once with no direct console write.                                                                                                                |
| Early callback failures              | Followed a missing-state callback through the web landing reader and ran the failed state read and cancellation cases.                                                                                                | Held, the web app received an error. Cancellation retained its original destination.                                                                                  |
| Worker retry and error transport     | Ran a failed UUID cast through the worker callback and production reporter with a recording transport.                                                                                                                | Held, the log kept the statement, the event kept the masked PostgreSQL reason and the rejection named only the queue.                                                 |
| PostgreSQL diagnostics               | Ran six database refusals, the seven event examples and six quoted-name controls.                                                                                                                                     | Held, the refusal kinds and the names in the controls survived.                                                                                                       |
| Repeated masking                     | Sent empty, Unicode, multiline quoted, 4,096-character, whitespace and status-shaped inputs twice through log, event, breadcrumb, trace and repeat masking.                                                           | Held, all 60 checks kept the same masked integer diagnostic.                                                                                                          |

**Overall:** The reporting changes work for the cases above. A failed session write after Google returns still leaves the creator on a server error page. The callback needs to send that browser back to the app.

## Confirmed Issues

### 1. A failed session write leaves the creator on the Google callback with HTTP 500 — MEDIUM

- **Location:** `apps/api/src/app.ts:298-307,322-327,353`, `apps/api/src/auth.ts:74-78`.
- **Attribution:** Pre-existing, exposed. The base also stopped on the callback with 500. `git show 21bd815b:apps/api/src/app.ts` at line 342 passed the request straight to Better Auth. Its router returned an empty 500. `git log --oneline --reverse -S'answeredByBetterAuth' 21bd815b..HEAD -- apps/api/src/app.ts` identifies `073d04c7` (stillstats#669 send an unexpected error in sign-in through our own logger). With the new throw setting the API now reports the failure and returns its own JSON 500. This is the unexpected endpoint failure covered by #669.
- **Real-world trigger:** A creator completes Google sign-in and the database becomes unavailable when Stillstats tries to save the session. They stay signed out and get no retry message. The run showed no incorrect grant of access or loss of saved work.

**Evidence**

```ts
const response = await auth.handler(request)
if (response.status >= 500) {
  reportFailure(c, new Error(`Better Auth answered ${response.status}`))
}
return response
```

**Failure mode**

Better Auth creates the session in `dist/oauth2/link-account.mjs:373`. A database exception passes through `dist/api/routes/callback.mjs:163-165` and skips the response check above. The global API handler reports the exception and answers 500. On both revisions the repro observed `[500, "/api/auth/callback/google", false]` for status, final path and presence of a landing message. HEAD reported the original error once and `/api/me` answered 401. The branch's callback test fails earlier, inside state parsing, where Better Auth already redirects.

**Recommended fix**

Handle the browser callback separately at `apps/api/src/app.ts:353`. Catch an unexpected rejection from the auth handler, report the original error once and redirect to the fixed local destination `${webAppPath}?error=internal_server_error`. For a returned 5xx, reuse the existing status report and redirect without reporting twice. Pass successful responses and existing redirects through intact. Keep the catch limited to the handler call so a reporting failure cannot be mistaken for a second auth failure.

**Remediation brief**

- **Design intent:** The callback is a browser navigation. The two POST routes have API clients. The browser needs a local app URL with a nonempty error code so the existing landing reader can show its retry message. The operator needs the original failure through the API reporter.
- **Full surface:** Keep the reporting logic at `apps/api/src/app.ts:298-307,322-327` consistent with the three callers at lines 338, 353 and 354. Restrict the redirect to line 353. The first-visit handler at lines 442-457 already reports and redirects on failure. Extend `apps/api/src/refused-values.test.ts:104-119` with the late failure and verify the outcome via `apps/web/src/landing.ts:252-261`.
- **Must preserve:** Keep `auth.ts:78` throwing, one report with method and route, the existing handled error redirects, successful callback cookies, sign-out and POST error statuses. Retain `sign-in.test.ts`, `auth-logger.test.ts`, `refused-values.test.ts` and `landing.test.ts`. If the database is still down on arrival, the redirect itself must require no database read. The web entry already reports bootstrap failure and serves HTML at `apps/api/src/web-entry.ts:271-278`. Keep the original report and never append exception text to the redirect.
- **Do not touch:** Leave the working state-error and cancellation paths, the web message copy and the queue-only rejection alone. See the early callback and worker checks below.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/vitest.config.ts --root . callback-session-write` runs `docs/reviews/stillstats-671/repro/callback-session-write.test.ts`. Expect a final 200 on `/app`, a message from the landing reader, a signed-out visitor and exactly one callback report. Fake Google does not verify live consent or scopes.

## Reviewed and Dismissed

- held: Concurrent failed starts produced independent reports. A fresh attempt signed in, then signed out and returned to 401.
- held: Both kinds of sign-in POST failure returned 500 and reached the reporter without a separate console write.
- held: Missing state, failed state lookup and cancellation reached the app, including cancellation from the upgrade screen.
- held: The worker reported the failed query through the recording transport and rejected with a fresh queue-only error, preserving the retry contract at `apps/worker/src/jobs.ts:140-162`.
- held: Real database refusal messages and event examples retained their kinds. Quoted constraint, column, policy, table and relation names in the controls stayed readable.
- held: The repeated masking matrix produced one consistent result across all five checks per input.

## Verdict

0 CRITICAL, 0 HIGH, 1 MEDIUM, 0 LOW. Finding 1 blocks merge until the callback returns the creator to the app and the preserved test passes.

## Remediation — 2026-12-27

| Finding    | Commit                                                                 | Proof                                                                                                                                                      | Comments added | Verify verdict      |
| ---------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------- |
| 1 (MEDIUM) | `85047ba0` A late failure in sign-in left the creator on an error body | red→green: two cases of a new test in `apps/api/src/refused-values.test.ts` (an unexpected error, and a 500 of Better Auth's own), and the preserved repro | 2              | proved by execution |

## Approach decisions

- Finding 1: only the callback redirects, since the browser arrives there by itself. The two POST routes keep their 500, which the web app and the site read.
- Finding 1: the callback always lands on `/app`, also for a sign-in begun on the upgrade screen, since its landing is inside Better Auth's state. The error's text never goes into the address.
