# Pre-PR review: stillstats#795 Remove the unneeded lines in the packages

**Branch:** `stillstats-795-package-lines` vs `origin/main` (merge-base `6c75b0d8`, Merge pull request #815 from nick-vogel/stillstats-671-staging-migration-gate)  
**Reviewed at:** HEAD `273d56064dbb2f8d9ae31e5220617f48cc02a721` (Merge remote-tracking branch 'origin/main' into stillstats-795-package-lines), 0 uncommitted changes and 0 untracked files at review start. 103 files, +930 / −2,207, net 1,277 lines removed before review artifacts.  
**Reviewed against:** [stillstats#795](https://github.com/nick-vogel/stillstats/issues/795), [epic #793](https://github.com/nick-vogel/stillstats/issues/793), AGENTS.md, repository and global review rules, CONTEXT.md and ADRs 0002, 0003, 0006, 0010, 0022, 0023 and 0024. Fresh review. No earlier ticket review or separate ticket plan found.  
**Date:** 2026-12-27  
**Reviewer:** Codex (GPT-6.3 Astra) + verify pass

## What was verified and how

| Check                             | Method                                                                                                                                                                                                                                                                                                          | Result                                                                                                                                                                                                                                       |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope                             | Local merged project refs, merge-base, status, commit log, full working diff and `git diff --check 6c75b0d8`                                                                                                                                                                                                    | Clean start. No ancestor project branch. No applied migration, previous image or Limits header changed.                                                                                                                                      |
| Workspace                         | Node 24.22.1, pnpm 10.13.1, `pnpm lint`, `pnpm typecheck`, `pnpm build`                                                                                                                                                                                                                                         | All passed. Lint reported 125 warnings and 3 informational diagnostics. The gateway includes both src and test in its typecheck.                                                                                                             |
| Public history                    | `pnpm check:private --range origin/main..HEAD`                                                                                                                                                                                                                                                                  | Passed.                                                                                                                                                                                                                                      |
| Package tests                     | Vitest with a temporary config, two workers and no database setup. Selected api-types, event-relay, fake-google, fake-stripe, releases, reporter, youtube-gateway and entitlements, excluding cache-sweep.test.ts                                                                                               | 474 passed in 33 files. Includes the card authentication and schedule advance checks, the release commands and the gateway boundary.                                                                                                         |
| Shared computations               | Loaded individual base modules from `git show` and the branch modules in a temporary directory. Compared serialized outputs for four years of dates including leap day, rolling and custom windows, clipped starts, Unicode names, event and trace URLs, and gateway reads with empty, single and multiple rows | 23,376 range and matching-day cases, 8 name lengths, 14 scrubbed events or transactions and 78 read cases matched. Read comparison included cache key, lifetime, scopes, sorted query parameters and result.                                 |
| Database                          | Generated the migration between the two schema exports using the repository's migration generator. Traced the changed policy helpers and the functions that return turned_pro                                                                                                                                   | Zero SQL statements. The functions initialize the array before early returns. This comparison does not exercise live policies. See finding 2 for role documentation.                                                                         |
| Test audit                        | Read all 25 changed or deleted test files and the changed helpers. Ran 10 non-database test files with current fixtures and helpers against base source in a temporary folder                                                                                                                                   | 161 passed, 1 failed as expected. The app tag test now checks the note body which the old pure check omitted. No removal-only tests added. See finding 1.                                                                                    |
| Rollback mutation                 | Compared the branch and base unit tests against the same base validator, first unchanged and then returning the newest app version on success                                                                                                                                                                   | Branch 15/15 passed both times. Base 17/17 passed unchanged and 5 failed on the mutation, including four retained cases.                                                                                                                     |
| Full suite and full base checkout | Not run                                                                                                                                                                                                                                                                                                         | The default setup starts Postgres. This review does not start infrastructure or create a separate checkout. Database, token vault, retention and app integration coverage still needs the full suite. Tooling and eval files did not change. |

**Overall:** Not ready to open a PR. The requested fixes to the Stripe tests, release folder cleanup and gateway typecheck are present. Five rollback success tests lost their result assertions. The database role summary repeats an incorrect privilege boundary. No wrong rollback output or change to live database privileges was observed.

## Approach decisions

- Keep the validated target as the value passed to the rollback command, as on the base. The release tag check and staging migration check likewise return the result their callers consume.
- Describe the runtime and migration logins separately, following `docs/deploy.md:172-176`. Leave the grants and policy implementations alone.
- Remediation 1: the rollback check returns `{ version }` again, as on the base, with the type local to its module. The command prints the returned version, not its input.
- Remediation 1: the login rule for the function-owning roles is stated once, above all eight in `access.ts`, and each role's comment names only its functions and why it needs them.

## Confirmed Issues

### 1. Five rollback success tests now check only for a thrown exception — MEDIUM

- **Location:** `packages/releases/test/rollback-check.test.ts:22,57,67,79,88`.
- **Attribution:** Introduced. `git show 6c75b0d8:packages/releases/test/rollback-check.test.ts` checks the target at lines 41, 76, 86, 98 and 107. `git log -S'not.toThrow()' 6c75b0d8..HEAD -- packages/releases/test/rollback-check.test.ts` points to `494796b2` (stillstats#795 remove the unneeded lines in the packages, and fix four test bugs).
- **Real-world trigger:** An operator selects an older release that is safe to run, including the release that removed a schema feature. The check must accept that exact version. This is a test-quality gate under #795 and `tests-state-a-rule`. The current command still prints the requested version.

**Evidence**

```ts
expect(() => checkRollback('2026.11.10', releases)).not.toThrow()
```

**Failure mode**

The branch made the check return void and the command echo its input. The five tests still detect a false refusal but no longer inspect the accepted target. The CLI suite checks one successful path with no removal. In the mutation run the validator selected 2026.11.12 when asked for 2026.11.10 at a removal boundary. The revised unit tests passed. The prior assertion failed on that same input. The mutation tests coverage of the former result contract, not a live failure of the command.

**Recommended fix**

Return the approved version from the validator, propagate it through the content reader and print that result. Restore the five exact approved-version assertions. The base's small result object can be local to the module.

**Remediation brief**

- **Design intent:** The rollback workflow reads a version from stdout only after the target passes all checks. A newer app removal blocks a rollback. The target's own removal, older removals and extension releases do not block it.
- **Full surface:** `packages/releases/src/rollback-check.ts:14,39,46-48` (both return types and results), `packages/releases/src/rollback-check-cli.ts:17-18` (consume the checked version) and `packages/releases/test/rollback-check.test.ts:15-22,50-57,60-67,72-79,82-88` (five named inputs). The consumer is `.github/workflows/rollback.yml:69`. No workflow or barrel change is needed.
- **Must preserve:** All refusal cases, ordering of multiple removals and version checks in rollback-check.test.ts. Preserve exit code, empty stdout on refusal, error output and the single version line on success in rollback-check-cli.test.ts:47-73. A read or validation error must still reach the command's catch before it prints a target.
- **Do not touch:** The release tag body or temporary-folder cleanup. See Reviewed and Dismissed.
- **Proof:** Run `sh docs/reviews/stillstats-795/repro/rollback-target.sh` from the root. It exits 1 now because the mutant passes. After the fix the original must pass and the mutant must fail the version assertion, making the script exit 0. Then run `pnpm test packages/releases/test/rollback-check` and `pnpm typecheck`.

### 2. The role summary excludes the migration login and omits a billing function — MEDIUM

- **Location:** `packages/database/src/access.ts:19-22`.
- **Attribution:** Pre-existing, untouched in substance. `git show 6c75b0d8:packages/database/src/access.ts` lines 19-45 made the same claims individually. `git log -S'Each role below owns only' 6c75b0d8..HEAD -- packages/database/src/access.ts` identifies `494796b2` (stillstats#795 remove the unneeded lines in the packages, and fix four test bugs) as the consolidation. The rewritten comment still fails `comments-must-be-load-bearing`.
- **Real-world trigger:** A maintainer reviewing which credentials can assume a privileged role, or deciding whether the billing role still needs to insert pending cancellations, can draw the wrong conclusion from this inventory.

**Evidence**

```ts
// Each role below owns only the functions named here, and no login role is a member of it.
// record_user_subscription, record_user_subscription_payment and the retired channel ones, which
// raise: Stripe's webhook calls them in the anonymous scope, which touches none of their rows.
```

**Failure mode**

The migration login is explicitly a member of all five roles in the new summary and the three above it. Migration 0061 also assigns the pending cancellation function to the billing role. The deletion path at `apps/api/src/app.ts:409-412` calls it through `packages/entitlements/src/entitlements.ts:535-543` after a paid Checkout outlives the user. Removing its insert access on the strength of the comment would break that path. The defect is in the description of who can act, with no evidence of an application login gaining access.

**Recommended fix**

State once which roles the migration login holds and which the API and worker logins must never hold. Include pending cancellation in the billing responsibilities and drop the claim that the short list is exhaustive.

**Remediation brief**

- **Design intent:** The migration login creates the database objects and can transfer ownership. Runtime logins use the web and worker roles. A narrowly scoped function can write a pending cancellation after account deletion while the anonymous caller cannot write that table directly.
- **Full surface:** Correct the role descriptions in `packages/database/src/access.ts:9,12,15,19-22`. The same login wording occurs in `packages/database/test/pro-grant-policies.test.ts:11` and `packages/database/test/pro-pick-policies.test.ts:11`. If aligning those descriptions, change prose alone and leave the Limits blocks and tests intact. The authority for the distinction is `docs/deploy.md:172-176`, `packages/database/test/global-setup.ts:49,67`, and `packages/database/drizzle/0061_pend_account_cancellation.sql:46-53`.
- **Must preserve:** No privilege, policy, function, migration, test logic or Limits changes. Keep the reason the runtime roles need the functions, including cancellation after deletion. Retain the refusal and duplicate cases in account-cancellations.test.ts and the policy suites.
- **Do not touch:** The grants themselves or the extracted policy helpers. See Reviewed and Dismissed.
- **Proof:** `git grep -n -E '^(GRANT app_.* TO app_migrator|ALTER FUNCTION pend_account_cancellation.*OWNER TO app_billing)' -- 'packages/database/drizzle/*.sql'` returned eight grants and the ownership transfer. Compare with `git grep -n -E 'no login (role is a member|member)|owns only the functions named here' -- packages/database/src/access.ts packages/database/test/pro-{pick,grant}-policies.test.ts` which returned six conflicting descriptions. After correction the descriptions must agree with those nine statements and the runtime split in the deploy guide. Verify the change is comment-only.

## Needs Further Investigation

None. The unrun integration checks remain a delivery requirement.

## Reviewed and Dismissed

- **Gateway refunds and in-flight reads.** The transaction and wave paths still reserve before calling, refund unanswered calls by their respective mechanisms and distinguish monetary refusals and rate limiting. Both success and catch remove owned entries by promise identity before resolving waiters.
- **Schema and Pro state.** The generated migration is empty. The unpick function does not emit the removed no-free-slot case. The shared helpers still use the original user scope, role and savepoint. The lock test observes the second session while the migrator has already finished its statements.
- **Removed database tests.** The two-connection last-slot test in pro-picks-locks.test.ts:124 checks both outcomes and actual Pro state. subscriptions.test.ts:455 and 784 cover a replacement and unchanged delivery. Worker isolation is exercised by worker-databases.test.ts, superseding the source scan for overlapping seed names.
- **Refund cap and sponsor figures.** subscription-cancellation.test.ts:206 still seeds 101 partial refunds and expects 397 after retry. The API sponsor-report suite exercises the stored revenue refusal. The distinct unknown-name case remains.
- **Release tag and folder cleanup.** The command checks actual nonempty markdown and the deployment decision. Client settings checks the fourth version component in the release URL. The shared folder helper registers teardown immediately after creation.
- **Token refresh and consent.** The leader awaits the refresh in the same turn. The parameterized consent cases retain missing fields, corrupt payloads, null and scalar bodies, rate limiting and service failure. No change to the stand-in Limits headers.

## Minor / nits

None.

## Test quality

No new standalone test file. The Stripe tests now actually advance the schedule and request authentication, then observe the resulting subscription, invoice and payment state. Existing consent cases moved into tables. No removal-only or self-fulfilling assertions found. Five success assertions now observe only whether a call threw, covered by finding 1. The base comparison was limited to the 10 files listed by scope in the verification table.

## Before opening the PR

- **CI readiness:** Run the full Postgres-backed suite, lint, typecheck and build on the corrected head. Confirm the review fixes independently.
- **Commit hygiene:** Only the review and its reproduction script were added by this review. Neither was committed.
- **PR description:** Recompute the net reduction after fixes and list every audit item retained with its reason as #795 requires.

## Verdict

Not ready. Zero critical, zero high, two medium and zero low findings. Restore the rollback assertions and correct the role description before opening the PR. No runtime regression was confirmed.

## Remediation — 2026-12-27

| Finding    | Commit                                                                                                                     | Proof                                                                                                                                                              | Comments added                                                            | Verify verdict                                    |
| ---------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- | ------------------------------------------------- |
| 1 (MEDIUM) | `72082425` stillstats#795 pre-PR review 1 finding 1: five rollback tests no longer checked the accepted version            | red→green: `sh docs/reviews/stillstats-795/repro/rollback-target.sh` (exit 1, then 0), and the five assertions in `rollback-check.test.ts` (5 failed, then passed) | 0                                                                         | proved by execution                               |
| 2 (MEDIUM) | `6d71aba1` stillstats#795 pre-PR review 1 finding 2: the role comments left out the migration login and a billing function | the brief's two greps: the nine statements unchanged, the six conflicting descriptions now none. The diff holds comment lines only                                 | 15 rewritten lines, no net new comment block beyond the shared login rule | proved by the greps and by reading the migrations |

- On the fixed tree, before the two commits, the full suite passed (8,558 passed and 2 expected failures in 358 files), as did `pnpm typecheck` and `pnpm lint` (125 warnings and 3 informational diagnostics, the counts the review recorded). `pnpm build`, `pnpm test:tooling`, `pnpm test:evals` and the browser walk were not run.
- No verify agent ran: both findings are MEDIUM and their proofs ran.
- The applied migration `0042_pro_picks_by_owner.sql` still says no login role is a member of `app_pro_pick`. It stays, since an applied migration does not change.

- `6d71aba1` also reworded one comment line in each of `pro-grant-policies.test.ts` and `pro-pick-policies.test.ts`. The brief left that optional, and #795 keeps row-level security tests as they are, so a later commit puts both files back.

### Known regressions, deferred

None.
