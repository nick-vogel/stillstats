# Pre-PR review: stillstats#671 running worker check (adversarial)

**Branch:** `stillstats-671-running-worker-check` vs `origin/main` (merge-base `cdcd52f6`, Merge pull request #818 from nick-vogel/stillstats-817-revenue-placeholder-change-line)  
**Reviewed at:** HEAD `45e786aaddfdf5cd3f3d8888f774858cbcc46b07` (stillstats#671 record the fixes of pre-PR review 47), clean start, 17 branch files, +937 / −14  
**Delta under review:** `pre-pr-review-47.md` at `e86e000a` (stillstats#671 pre-PR review 47). Only the two fixes below, 22 files, +423 / −4725. The subject search and closure table agree.  
**Reviewed against:** Review 47's four deployment findings, stillstats#671, AGENTS.md and `.claude/rules/`  
**Date:** 2026-12-27  
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

- `ee799c95` stillstats#671 pre-PR review 47 findings 1, 3 and 4: ask which worker runs, not which one started (21 files, +389 / −4704).
- `5ccc0305` stillstats#671 pre-PR review 47 finding 2: check the worker after a rollback to an older version too (`.github/workflows/rollback.yml`, +34 / −21).

## What was verified and how

| Check                          | Method                                                                                                                                                                                                                                                                                                                                  | Result                                                                                                                                                                      |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope                          | Checked commit objects and subjects, both diffs, the removed snapshot and the workflow callers.                                                                                                                                                                                                                                         | No merged `origin/project/*` base. No code changes outside the two fixes reviewed.                                                                                          |
| Regression suites              | `pnpm exec vitest run --no-cache packages/database/test/running-worker-check.test.ts packages/database/test/feedback.test.ts packages/database/test/open.test.ts apps/worker/test/worker.test.ts` and `pnpm exec vitest run packages/releases/test/rollback-check.test.ts packages/releases/test/rollback-check-cli.test.ts --no-cache` | 51/51 and 20/20 passed, including connection identity, mixed and empty sets, late replies, CLI, role inventory, rollback rule and marker.                                   |
| Original proofs                | Ran both cases in `repro/running-worker.config.ts`, `ruby docs/reviews/stillstats-671/repro/legacy-worker.rb` and `node docs/reviews/stillstats-671/repro/worker-deadline.mjs`.                                                                                                                                                         | The table and writer are gone, the Ruby parser expects `records-start`, and the old poller import is gone. Those errors establish no verdict. Replayed the scenarios below. |
| R1 Stopped target              | Adapted the original two-process proof in memory to observe sessions as the migrator, without an extra app login. Killed the target, ran the committed deletion smoke job and allowed the real CLI 35 s.                                                                                                                                | Held. The previous worker completed the job. The CLI exited 1 and identified that worker, even with time for the 30 s check.                                                |
| R2 Legacy rollback             | Executed the rule, worker decision, API poll and final shell step against the test Postgres with a surviving worker from a different legacy tag.                                                                                                                                                                                        | Broke, 1. The final step returned 0 with no target worker.                                                                                                                  |
| R3 Reordered writes            | Compared `packages/database/drizzle`, `src/schema.ts` and `src/access.ts` in the database package to the branch base. Checked `to_regclass('worker_start')` on the migrated harness and ran the simultaneous-connection tests.                                                                                                          | Held. Identical to base, no table, and both worker sessions visible independently.                                                                                          |
| R4 Deadline                    | Ran the parent and HEAD pollers with 300 ms reads, the target first available at 305 s and a 300 s budget. Also ran the new late-answer test.                                                                                                                                                                                           | Held for late success. Parent passed at 309.3 s; HEAD rejected at 300.3 s. A final read can still finish after the deadline, but cannot change failure to success.          |
| R5 First fix regression check  | Ran the parent and HEAD pollers on a matching worker, a wrong worker, absence and recovery from read errors after 20 s.                                                                                                                                                                                                                 | Held. Both accepted the match and recovery and refused wrong and absent workers. HEAD required the additional 30 s of stability.                                            |
| R6 Second fix regression check | Executed the parent and HEAD rollback decisions and API steps with the original local tag and matching legacy API before and after rollback.                                                                                                                                                                                            | Held. Both allowed the rollback. The parent skipped verification; HEAD selected `by-hand` and exited 1 after API success, as intended.                                      |

**Overall:** The live connection check fixes the stopped-target case for named workers. The legacy path still allows the wrong worker to pass because it uses the API's version to infer which worker ran before rollback. The proof used local processes and a disposable Postgres, not a production deployment.

## Prior-review closure

Three fully closed (1, 3 and 4), one partially closed (2), none untouched. The explicit skip is gone, and an unknown or legacy API now leads to manual verification. A named API with a different, unnamed worker still leaves the original rollback failure reachable. No separate regression proved.

## Confirmed Issues

### 1. A rollback can pass with the wrong legacy worker still running — MEDIUM

- **Location:** `.github/workflows/rollback.yml:102-115,182-195`, `packages/database/src/running-worker-check.ts:60-81`, `packages/database/src/running-worker-check-cli.ts:40-48`.
- **Attribution:** Pre-existing, exposed; review 47 finding 2 remains open in part. `git show cdcd52f6:.github/workflows/rollback.yml` ends at the API check. The parent of `5ccc0305` skipped legacy checks. `git log -S'check=--unnamed'` identifies `5ccc0305` as the new decision and `git log -S'worker that names no version runs'` identifies `ee799c95` as the new success message. The earlier workflow also could not reject this mismatch.
- **Real-world trigger:** The first release with named connections updates the API but leaves the previous unnamed worker in place. The operator rolls back to a different compatible legacy release. The API rolls back successfully but the worker again does not move. The separate deploys and this failure mode are described in `docs/deploy.md:41-43,56,84-88,217`. This is a false deployment result, not evidence of lost creator data.

**Evidence**

```bash
running="$(curl --silent --max-time 10 https://stillstats.com/api/client-settings | jq -r '.version // empty' || true)"
if [[ "$running" =~ ^[0-9.]+$ ]] \
  && git fetch --quiet --depth 1 origin "refs/tags/$running:refs/tags/$running" \
  && names_version "$running"; then
  check=--unnamed
fi
```

**Failure mode** — The actual rule accepted `2026.12.26`. The only worker was the entry point from v2026.12.26.1, started before the decision and still alive at the end. The pre-rollback API fixture named a release with the session marker; the post-rollback answer matched the target and its commit. The selector chose `--unnamed`. The real command waited for stability and exited **0**: “A worker that names no version runs, and no newer worker is connected.” Both legacy versions produce the same observation. No worker of the target version was started.

**Recommended fix** — Use the existing `by-hand` outcome for every target without the marker. Keep the target tag fetch mandatory and the named check unchanged. Remove the decision based on the prior API version. Without independent worker identity, finish the rollback and fail the final check with the existing manual instructions.

**Remediation brief**

- **Design intent:** The API and worker can change independently. Absence of a named connection cannot identify a particular unnamed release. No additional deployment credentials are required to fail closed.
- **Full surface:** `.github/workflows/rollback.yml:39-42,94-115,175-195` (choice, tailnet condition, final action); `docs/deploy.md:88,102,217` (manual outcome and recovery). Cover the actual decision alongside `packages/database/test/running-worker-check.test.ts:120-128,231-241`. The marker test alone cannot show which command runs. If retaining `--unnamed` for diagnostics, never use its success as proof of a rollback version (`packages/database/src/running-worker-check-cli.ts:7-21,40-48`, `packages/database/src/running-worker-check.ts:61-81`).
- **Must preserve:** Newest-tag, compatibility, registry and target-fetch failures before any deploy; the production approval, both redeploys, no migrations and API version plus commit check. Unknown identity must fail **after** deployment, skip tailnet setup for `by-hand` and explain what to inspect. A named target still requires its own steady connection and no other version. Preserve the six suites above and test both selector outcomes, including a failed target fetch.
- **Do not touch:** Named-worker polling, worker pool settings, schema or release and CI checks (R1, R3–R5). Keep the already correct manual path (R6).
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-671/repro/legacy-rollback.config.ts --root . --no-cache --reporter=verbose` from the repository root. Requires the local release tags `2026.12.26` and `2026.12.26.1`, the repository Node/pnpm toolchain, Ruby with Psych, Bash, jq and Docker for the database harness. `repro/legacy-rollback.test.ts` runs the tagged entry point with current dependencies and release content. It maps the prospective named tag to HEAD, supplies API responses and runs the workflow's pnpm command locally instead of inside the API image. Expected 1 with `::error::`; received 0. No registry, fetch, webhook or production database access.

## Reviewed and Dismissed

- held: R1 — a stopped named target cannot pass on the surviving worker's connections.
- held: R3 — no shared start row remains for a delayed writer to overwrite.
- held: R4 — neither the late start nor a late successful reply produces a pass. This is a verdict deadline, not a guarantee that the process exits at exactly five minutes.
- held: R5 — parent and HEAD agree on ordinary match, mismatch, absence and recovery results.
- held: R6 — the original legacy-to-legacy fixture now ends with a manual verification error after the API succeeds.

## Verdict

One MEDIUM merge blocker, zero CRITICAL, HIGH or LOW. Require manual verification when the worker cannot identify the rollback target, or prove its identity independently of the API.

## Remediation — 2026-12-27

| Finding | Commit   | Proof                                                                                                                                                                                                                                                                           | Comments added      | Verify verdict      |
| ------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ------------------- |
| 1       | 3ee14d60 | `packages/releases/test/rollback-worker-check.test.ts` runs the workflow's own two steps. Red first: the last step ran the check, exit 0, for a version whose worker names none. Green after: exit 1, and no check runs. The named version and the failed fetch hold as before. | 1 fewer than before | Proved by execution |

### Approach decisions

- This replaces the decision in review 47 about a rollback to an older version: what the API ran before no longer counts for anything, and every such rollback ends in a check by hand.
- The command has no mode for a worker with no name, so its success always names the version that runs.
