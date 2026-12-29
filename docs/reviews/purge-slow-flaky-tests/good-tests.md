# The good tests: what caught a mistake between 28 November and 28 December 2026

Each test here failed on a real mistake, and the code or its config was changed because of it. A failure that a change meant to cause, a deliberate break, a flake and a broken setup do not count.

Two sources: the failed `ci.yml` runs on pull requests, and the output of local agent runs. In the local runs, 229 failing outputs came from a test that was there before the change. I sorted them by what the agent did next: 24 caught a mistake, 55 were a change the test had to follow, 71 were deliberate breaks, 36 were flakes, 21 were setup and 22 were unclear. The sorting is a reading of transcripts, so it is an estimate. It misses a catch whose fix came in a later session, and it can count one mistake more than once.

None of these is deleted or weakened on this branch.

## Web app

| Test                                                                                | What it caught                                                                                                                           |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web/test/initial-javascript.test.ts`, "stays within its budget"               | First-load JavaScript over budget: twice in CI (#531, #572) and in many local runs, such as 849 bytes over from the phone layouts (#687) |
| `apps/web/test/web.test.ts`, the three colour and animation guards                  | A raw shadow colour, a transition and system colour keywords in new toggle styles                                                        |
| `apps/web/src/year-image-layout.test.ts`, "no text of a picture overlaps or is cut" | A column too narrow for its text. The test was loosened first, and two reviews then had the code fixed                                   |
| `apps/web/src/placeholder.test.ts`, the subscriber split's heading place            | A new placeholder shape whose name matched one the page allows once                                                                      |
| `apps/web/src/chart-grouping.test.ts`, after "Reset preferences"                    | A lane's earlier commit that broke seven older tests                                                                                     |
| `apps/web/src/lazy-charts.test.ts`, the Suspense boundary                           | The same commit                                                                                                                          |
| `apps/web/src/chart-toggles.test.ts`                                                | A chart's place missing from the summary placeholder (#310, in CI)                                                                       |

## API

| Test                                                                                                     | What it caught                                                              |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `apps/api/src/request-timing.test.ts` and `traces.test.ts`                                               | A Hono upgrade that turned every route label into `/*` (#705, five CI runs) |
| `apps/api/src/server.test.ts`, `flags-command.test.ts` and `packages/api-types/test/suite-flags.test.ts` | A release flag in the registry and in neither values file                   |
| `apps/api/src/add-block.test.ts`                                                                         | Two Stripe answers in the wrong order (#671, in CI)                         |

## Database, releases and scripts

| Test                                                                                                  | What it caught                                                                                             |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `packages/database/test/subscriptions.test.ts`, the cut of a block removal                            | A migration that gave channels a purge date without the 30 days                                            |
| `packages/database/test/scopes.test.ts`, `pro-grant-policies.test.ts` and `pro-pick-policies.test.ts` | A migration whose table grants broke the scopes                                                            |
| `packages/database`, the seed ID guard                                                                | A new test that reused another test's user ID                                                              |
| `packages/releases/test/rollback-worker-check.test.ts`                                                | A rollback step that behaved differently on Linux than on a Mac (#671, in CI)                              |
| `scripts/lib/repo-root.test.mjs`, "calls it before the first spawn, not after"                        | Two scripts that started a child process before moving to the repository root, once in CI and once locally |
