# Pre-PR review: stillstats#633 Average viewed release flag (adversarial)

**Branch:** `stillstats-633-average-viewed-flag` vs `origin/main` (merge-base `bf19c19afb8473e0c12bde87b99bf7a1b1642578`, "Merge pull request #615 from nick-vogel/stillstats-575-577-flip")
**Reviewed at:** HEAD `efcad00c1d8791a6a1d745cb3170879fe0a7a8b6` (stillstats#633 pre-PR review 1) + 0 files with uncommitted changes, 7 files total, +82 / −15
**Reviewed against:** stillstats#633, the release scope of stillstats#632, PR #639, AGENTS.md and the repository and global review rules
**Date:** 2026-12-21
**Reviewer:** GPT-6.3-astra (high), adversarial pass

The product and test diff covers `apps/api/flags/production.json`, `apps/api/flags/staging.json`, `apps/api/src/client-settings.test.ts`, `apps/web/src/client-settings.test.ts`, `packages/api-types/src/flags.ts` and `packages/api-types/test/suite-flags.test.ts` (+22 / −15). The remaining file, `docs/reviews/stillstats-633/pre-pr-review-1.md` (+60), is outside the review.

## What was verified and how

| Check                                    | Method                                                                                                                                                                                                                   | Result                                                                                                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope                       | Compared origin, AGENTS.md, the PR head and base, git status and the merge-base diff.                                                                                                                                    | Matched Stillstats PR #639 on main. Clean at start.                                                                                                     |
| Committed values                         | Ran `pnpm flags check` on Node 24.22.1.                                                                                                                                                                                  | Both files passed for all three flags.                                                                                                                  |
| Default settings                         | Ran Vitest on the API flag values, command, flags, client settings and web entry, web client settings and shared suite flags.                                                                                            | 91 tests passed in 7 files.                                                                                                                             |
| Production settings                      | Set `STILLSTATS_SUITE_FLAGS` from production.json and reran both client settings files, web entry and suite flags.                                                                                                       | 51 tests passed in 4 files.                                                                                                                             |
| Cross-environment leakage                | Sent 100 interleaved requests through two in-process Hono routes with the real environment loaders and client settings builder. Checked the environment, all three values, cache header and web reader on each response. | Held. Only staging enabled Average viewed. Both phone flags stayed on in both environments.                                                             |
| Duplicate or misclassified flag          | Filtered the real registry by exact name and checked the entire resulting array and the empty API override map.                                                                                                          | Held. One release entry for stillstats#632, default and empty-map read both false.                                                                      |
| Wrong initial values or retry drift      | Replayed each `set` twice through `runFlagsCommand` on temporary copies of the base files. Compared each result with HEAD byte for byte.                                                                                 | Held. Both files matched on both writes.                                                                                                                |
| Stale or malformed values file           | Removed the key or substituted a string, null, zero, one, an array or an object in temporary files for each environment. Called `flagsOfEnvironment`.                                                                    | Held. Each error named the new flag.                                                                                                                    |
| Older or malformed client settings       | Called `flagOf` with absent settings, absent or null flags, missing key, non-booleans and both booleans.                                                                                                                 | Held. Only literal true enabled it.                                                                                                                     |
| Failed fetch or embedded settings        | Used `readClientSettings` with a rejected fetch, invalid JSON, HTTP 503, broken meta content with a working route and valid meta content with a failing fetch.                                                           | Held. Unavailable settings read off. Both usable paths preserved the environment value.                                                                 |
| Suite state leakage                      | Alternated defaults, production and a partial true override, mutating each returned map. Supplied non-boolean overrides.                                                                                                 | Held. Later calls were independent and malformed overrides threw.                                                                                       |
| Tests that stay green without the change | Used a temporary Vitest loader to supply the merge-base registry and both base files to the changed tests at HEAD.                                                                                                       | Held. Both API cases and the web case received undefined instead of a boolean. The suite default assertion lacked the new key. All four passed at HEAD. |
| Web name contract                        | Ran `pnpm exec tsc -p apps/web/tsconfig.json --noEmit` including the new name and the existing expected error for a misspelling.                                                                                         | Held. Type check passed.                                                                                                                                |
| Unexpected screen change                 | Searched application callers of the new name, the flag reader and the settings map.                                                                                                                                      | Cleared. The only web screen reads are for the two phone flags.                                                                                         |
| Rollout exception                        | Checked the registry commit's file list and message against the PR body and ticket.                                                                                                                                      | Held. The same commit includes both files and records both commands. PR #639 explicitly explains why staging starts on and production stays off.        |

**Overall:** The API serves the intended values, and older settings leave Average viewed off. The API tests check boolean presence, so the separate route check verified the exact values. The change adds static data and test cases with no new writer, asynchronous state or screen consumer.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: The interleaved route requests kept staging and production separate and preserved both phone flags.
- held: The registry contained one correctly attributed release flag and the API defaulted it off.
- held: Replaying and repeating both CLI writes reproduced the committed files exactly.
- held: The environment loader rejected each missing or malformed value in both files.
- held: The web reader left older and malformed settings off.
- held: Failed reads stayed off and both the embedded and fetched settings paths preserved valid values.
- held: Suite default, production and explicit override reads stayed isolated and invalid values threw.
- held: The four changed cases failed at their assertions with the base inputs and passed with HEAD.
- held: The web type check accepted the new name and continued to reject the misspelling.
- cleared: `apps/web/src/App.tsx:673–675` reads only the two phone flags. No screen reads the new key or enumerates the settings map.
- held: The implementation commit and PR #639 document the requested staging exception and production value.

## Verdict

No proven break. Zero CRITICAL, HIGH, MEDIUM or LOW findings. No merge blocker or follow-up from this pass.
