# Pre-PR review: stillstats#678 Store a channel's choice of Year report metrics

**Branch:** `stillstats-678-year-report-choice` vs `origin/main` (merge-base `8bb5556aa8db46c43c1597bc3bfbbb866164d83d`, "Merge pull request #683 from nick-vogel/stillstats-676-year-report-flag")
**Reviewed at:** HEAD `7ee2fb51bf7edb7bb1dd3d256a1e5102704b3410` (stillstats#678 Store and serve a channel's choice of Year report metrics) + 0 files with uncommitted changes, 17 files total, +4889 / −0 (4133 of the added lines are the generated `0057_snapshot.json`)
**Reviewed against:** stillstats#678 and its acceptance criteria, the parent epic stillstats#675, the sibling tickets #677, #679, #681 and #682, PR #684's body, `AGENTS.md`, `.claude/rules/`, the global review rules
**Date:** 2026-12-24
**Reviewer:** Claude Opus 5.6, 2 code-review agents + verify pass (`--fresh`; no earlier review of this branch exists)

PR #684 was already open when this review ran. Local runs used Node 26.3.0, while `.node-version` pins 24. CI ran on the same HEAD and is green.

## What was verified and how

| Check                                                      | Method                                                                                                                                            | Result                                                                                                      |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Full suite                                                 | `pnpm test` in the reviewed worktree                                                                                                              | 319 files pass, 8116 tests pass, 1 expected fail                                                            |
| Types                                                      | `pnpm typecheck` in `packages/api-types`, `packages/database`, `apps/api`, `apps/web`                                                             | Clean                                                                                                       |
| Lint                                                       | `pnpm lint`                                                                                                                                       | No error (89 warnings, 2 infos across the repository, not compared with the base)                           |
| Private terms                                              | `node scripts/check-private-terms.mjs --range origin/main..HEAD`                                                                                  | Exit 0                                                                                                      |
| CI on PR #684 at this HEAD                                 | `gh pr view 684`                                                                                                                                  | Every check that ran succeeded                                                                              |
| Migration metadata                                         | Script comparing `0056_snapshot.json` with `0057_snapshot.json`, and the journal's times                                                          | `prevId` chains, the one new table is `year_report_metrics`, no other table changed, times ascend           |
| Migration against its precedent                            | Read 0057 beside `0037_sponsor_report_figures.sql`                                                                                                | Same policies, cascade and check, apart from the names and the metric list                                  |
| Route behaviour                                            | Mutations in a scratch checkout: the `GET`'s or the `PUT`'s membership check removed, the sent order kept, the defaults answered in place of null | Each turns at least one new test red                                                                        |
| Policies, check and cascade                                | Mutations of 0057 in a scratch checkout: policy open, `WITH CHECK (true)`, check removed or halved, cascade removed                               | Each turns a new test red, except the worker policy's `WITH CHECK (true)`, which turns none red (finding 1) |
| Finding 1 and its fix                                      | `repro/open-write-check.sh`, on the current tests and on the recommended ones                                                                     | Exit 1 now for `web` and `worker`, exit 0 with the fix. The fixed file passes 13 of 13 unmutated            |
| Finding 3                                                  | The second sponsor `PUT` changed to an unknown figure in a scratch checkout                                                                       | The test still passes                                                                                       |
| The two metric lists stay in step                          | A twelfth name added to one list at a time, `tsc` in `apps/api`                                                                                   | Both fail the type check in `apps/api/src/year-report-choice.ts`                                            |
| Not run: browser walk                                      | No screen changes on this branch                                                                                                                  | Not needed for a criterion here                                                                             |
| Not run locally: `test:tooling`, `test:evals`, image build | The branch touches none of their inputs. CI ran them on this HEAD                                                                                 | Green in CI                                                                                                 |
| Not run: 0057 on the staging or production database        | No access used                                                                                                                                    | CI's staging migration was skipped on the PR                                                                |

**Overall:** The routes, the parser, the table and its policies are correct, and every acceptance criterion holds. No defect was found in what ships. The Postgres tests claim more than they prove on one point: two tests named for a refused first write stay green when the policy lets that write through. Fix finding 1 before the merge. Finding 2 gates the production flip, not this merge.

## Approach decisions

- A refused first write is tested with a plain insert, never an upsert. Postgres applies the read policy to an upsert's new row as well, so an upsert cannot show that `WITH CHECK` holds.
- The stored choice mirrors the sponsor report's (`sponsor_report_figures`, `routes/sponsor-report.ts`). Helpers the two routes share move to one module, with no change to either route's answers.

## Confirmed Issues

### 1. Two tests named for a refused first write stay green when the policy admits it — MEDIUM

- **Location:** `packages/database/test/year-report-metrics.test.ts:100` and `:156`
- **Attribution:** introduced. The file is new in `7ee2fb51`.
- **Real-world trigger:** a later migration or a change to `webPolicy` or `workerPolicy` loosens the write check. No user path today, since both policies are right. MEDIUM because the ticket asks for proof in real Postgres that an outsider cannot write, and two tests claim it without giving it.

**Evidence**

```ts
await web.asUser(owner, (scope) => scope.sql.delete(yearReportMetricChoices))
expect(await web.asUser(outsider, save)).toMatchObject(policyRefusal)
```

`save` and `store` both call `saveChoice`, which is `insert ... on conflict do update`.

**Failure mode:** for an upsert, Postgres also checks the new row against the policy's `USING` half, so the refusal comes from there. With the web policy at `WITH CHECK (true)`, both tests pass, although a plain insert into another channel is then stored. Only "a user cannot move their channel's choice to a channel they do not hold" goes red. With the worker policy at `WITH CHECK (true)`, all 13 tests pass.

**Recommended fix**

```diff
+function insertChoice(scope: Scoped<ScopeKind>, channelId: string, metrics: Metrics) {
+  return scope.sql
+    .insert(yearReportMetricChoices)
+    .values({ channelId, metrics, updatedAt: scope.now })
+}
+
@@ a user outside the channel can neither store its first choice nor replace the one it holds
     await web.asUser(owner, (scope) => scope.sql.delete(yearReportMetricChoices))
-    expect(await web.asUser(outsider, save)).toMatchObject(policyRefusal)
+    const storeFirst = (scope: Scoped<ScopeKind>) =>
+      refusalOf(scope, (tx) => insertChoice(tx, channelId, ['views']))
+    expect(await web.asUser(outsider, storeFirst)).toMatchObject(policyRefusal)
@@ the anonymous and system scopes, which have no user, read no choice and store none
     const store = (scope: Scoped<ScopeKind>) =>
-      refusalOf(scope, (tx) => saveChoice(tx, channelId, ['views']))
+      refusalOf(scope, (tx) => insertChoice(tx, channelId, ['views']))
```

`insertChoice` goes after `saveChoice`, before the doc comment of `refusalOf`.

**Remediation brief**

- **Design intent:** each channel-owned table has two policies, one for `app_web` in a user scope and one for `app_worker` in a channel scope. Each has a `USING` half, which rows it sees, and a `WITH CHECK` half, which new rows it admits. The tests should go red when either half opens. The API writes with an upsert, so the upsert stays under test for the replace case.
- **Full surface:** `packages/database/test/year-report-metrics.test.ts:100-117` (the second refusal, after the owner's delete) and `:156-171` (the `store` helper, used for the anonymous and the system scope). No source file changes.
- **Must preserve:** the first refusal at `:108`, which proves an outsider cannot replace a choice the channel holds, keeps `saveChoice`. The reads after each refusal stay. In the anonymous and system test the channel already holds a row: with the policy intact the policy error comes first, and with it open the insert fails on the primary key instead, which is what turns the test red.
- **Do not touch:** the policies, `channelOwned` and migration 0057, all correct.
- **Proof:** from the repository root, `bash docs/reviews/stillstats-678/repro/open-write-check.sh web` and `bash docs/reviews/stillstats-678/repro/open-write-check.sh worker`. Both exit 1 now and must exit 0 after. The script opens the write check in a scratch worktree and runs the working tree's copy of the test there. Then `pnpm vitest run packages/database/test/year-report-metrics.test.ts` passes 13 of 13.

### 2. No ticket holds the privacy policy line this record needs — MEDIUM (gates the production flip)

- **Location:** `apps/site/privacy.html:140` ("What Stillstats stores") and `:203-207`, the sponsor report's item. Tracker: stillstats#681.
- **Attribution:** introduced. The branch adds the stored record.
- **Real-world trigger:** #681 turns `release_year_report` on in production, a creator ticks a metric, and Stillstats stores a record its privacy policy does not list. MEDIUM, capped: nobody meets it while the flag is off and no screen writes the choice.

**Evidence:** the policy has a line for the direct precedent:

```html
For each connected channel, the figures you chose to include in its sponsor report. It
holds no numbers.
```

PR #684's body says the Year report's record "has no line there yet, and the wording is mine to approve". Neither the bodies of #677, #679, #681 and #682 nor the epic's "Wording" section mentions the policy.

**Failure mode:** the reminder lives only in the body of a PR that is about to merge. The flip ticket's checklist can be completed in full with the line still missing.

**Recommended fix:** add an acceptance criterion to #681, with Nick's approval: "The privacy policy lists the stored metric choice, in words Nick approved, before the flag goes on." A draft for him to approve or change: "For each connected channel, the metrics you chose to include in its Year report. It holds no numbers."

**Remediation brief**

- **Design intent:** the policy lists each record Stillstats stores, and Nick approves its wording word for word.
- **Full surface:** #681's acceptance criteria now. `apps/site/privacy.html`, after the sponsor report's item, once the words are approved.
- **Must preserve:** every other item's approved wording and its approval comment.
- **Do not touch:** the policy on this branch, unless Nick approves the words first.
- **Proof:** `gh issue view 681 --repo nick-vogel/stillstats --json body --jq .body | grep -i privacy` prints nothing now and prints the criterion after.
- **Escalation:** needs Nick. An unattended remediation skips it and reports it as waiting on him.

### 3. The sponsor report test cannot see its second write fail — LOW

- **Location:** `apps/api/src/year-report-metrics.test.ts:233`
- **Attribution:** introduced. The file is new in `7ee2fb51`.
- **Real-world trigger:** none known today. A sponsor `PUT` that fails would also turn `sponsor-report.test.ts` red.

**Evidence**

```ts
await putSponsorFigures(['views'])
expect((await readChoice(browser, channelId)).body).toEqual({
  metrics: ['estimatedRevenue', 'likes'],
})
```

**Failure mode:** the response is dropped and the sponsor row is not read again. With the second write changed to `['nope']`, which the API refuses, the test still passes. So it does not prove that a sponsor write leaves the Year report's choice alone. The other direction, which the ticket asks for, is proven.

**Recommended fix**

```diff
     await putSponsorFigures(['views'])
+    expect(await sponsorFigures()).toEqual([{ figures: ['views'] }])
     expect((await readChoice(browser, channelId)).body).toEqual({
```

**Remediation brief**

- **Design intent:** the two choices live in two tables, and a write to either leaves the other as it was. Each half of the test shows its write landed, then reads the other choice.
- **Full surface:** `apps/api/src/year-report-metrics.test.ts:233`, one line.
- **Must preserve:** the first half, `:228-231`.
- **Do not touch:** `routes/sponsor-report.ts`, for this finding.
- **Proof:** change `:233` to `['nope']` for one run of `pnpm vitest run apps/api/src/year-report-metrics.test.ts -t 'leave each other'`. It passes now and must fail with the new line. Then restore `['views']` and it passes.

### 4. The new route adds a fourth copy of `jsonOf` and a second membership check — LOW

- **Location:** `apps/api/src/routes/year-report-metrics.ts:14-25`
- **Attribution:** introduced for this copy. The other three copies of `jsonOf` are on the base.
- **Real-world trigger:** none today. A change to one copy that misses the others.

**Evidence:** the same two-line comment and function stand in `routes/preferences.ts:12`, `routes/saved-layouts.ts:16`, `routes/sponsor-report.ts:23` and here. `routes/sponsor-report.ts:78` holds inline the expression this file names `holdsChannel`.

**Failure mode:** the two stored-choice routes can drift apart in how they read a body and in who they admit (`leave-the-code-better`).

**Recommended fix:** a new `apps/api/src/json-of.ts` exports `jsonOf`, with its existing comment, and a new `apps/api/src/holds-channel.ts` exports `holdsChannel` as written here. The four routes import `jsonOf`, and the two choice routes import `holdsChannel`.

```diff
 // apps/api/src/routes/sponsor-report.ts
-      const held = (await heldChannelsOf(tx)).some((each) => each.channelId === channelId)
+      const held = await holdsChannel(tx, channelId)
```

**Remediation brief**

- **Design intent:** a malformed body is the client's mistake, so it parses to `undefined` and each route's own validator answers 400. A channel the user does not hold answers 404 before any write.
- **Full surface:** `apps/api/src/routes/preferences.ts:12-20`, `saved-layouts.ts:16-24`, `sponsor-report.ts:23-31` and `:78`, `year-report-metrics.ts:14-25`, and the two new modules. Remove each import of `heldChannelsOf` or `Scoped` that this leaves unused.
- **Must preserve:** every status and error code of the four routes, and the comment that says why `c.req.json()` is not used. The suites that pin them are the preferences, saved layouts, sponsor report and Year report tests in `apps/api/src`.
- **Do not touch:** `routes/billing.ts`, which needs the held channel's owner and not only whether it is held. `routes/events.ts` and `routes/feedback.ts`, which read their bodies with `c.req.json().catch(...)`.
- **Proof:** `grep -rn "function jsonOf" apps/api/src` prints four lines now and one after. Then `pnpm vitest run apps/api` and `pnpm typecheck` pass. One commit of its own, since it is a refactor.

### 5. Three API cases repeat rules other tests hold — LOW

- **Location:** `apps/api/src/year-report-metrics.test.ts:176` (signed out), and the "an extra key" and "no body" rows at `:190-196`
- **Attribution:** introduced.
- **Real-world trigger:** none. The cost is suite time and upkeep.

**Evidence:** `apps/api/src/sign-in.test.ts`, "the API refuses every route but the public ones with 401", walks `api.app.routes`, so it already requests both new routes. "An extra key" is a case in `packages/api-types/src/year-report-metrics.test.ts`. "No body" takes the same `JSON.parse` catch as "malformed JSON".

**Failure mode:** a rule held twice costs two edits when it changes (`tests-state-a-rule`: one rule, one test).

**Recommended fix:** delete the signed-out test and the two rows.

**Remediation brief**

- **Design intent:** the parser's shapes are held in process in `api-types`. The API test holds what only the route can show: a refusal happens before the write.
- **Full surface:** the test at `:176-188` and the two rows. No helper becomes unused.
- **Must preserve:** the "an empty list", "an unknown name" and "malformed JSON" rows, which the ticket's criterion names, and their read of the stored choice after the refusal.
- **Do not touch:** the sponsor report's own signed-out test, and the database tests listed under Reviewed and Dismissed.
- **Proof:** `pnpm vitest run apps/api/src/year-report-metrics.test.ts apps/api/src/sign-in.test.ts packages/api-types/src/year-report-metrics.test.ts` passes after the deletion.

### 6. Comment hygiene — LOW (aggregated)

- `apps/api/src/year-report-metrics.test.ts:1-3`: "these tests sign in and connect a channel through the fake Google server that start-api.ts starts, so they cannot show Google's real consent screen or the channel it grants." → "sign-in and the connected channel are seeded in Postgres, with a token the fake Google server issues, so these tests cannot show a real sign-in, consent or grant." Keep the rest of the header.
- `apps/api/src/year-report-metrics.test.ts:22-23`: "Emails no other test file signs in with. Test files run in parallel against one database, ..." → delete. Each Vitest worker has its own database (`packages/database/test/harness.ts`, `databaseUrls`).
- `packages/database/src/year-report-metrics.ts:5-6`: "The API's test of a choice of all eleven metrics keeps the two in step." → "The type check of apps/api/src/year-report-choice.ts keeps the two in step."
- `apps/api/src/year-report-metrics.test.ts`, the test title "a choice of all eleven metrics is stored, so the database holds the same set as the API" → "a choice of all eleven metrics is stored, so the database refuses none the API takes". A name only the database allowed would not turn it red.
- `packages/database/test/year-report-metrics.test.ts:74`: "the year_report_metrics table, as app_web" → "the year_report_metrics table: who reads and writes it". The group also holds `app_worker` scopes.
- `README.md:111`: "A channel the user is no member of answers both with 404 `not_connected`." → "A channel the user is no member of answers the read, and a write with a valid body, with 404 `not_connected`." An invalid body answers 400 first.

## Needs Further Investigation

None.

## Reviewed and Dismissed

- The routes do not read `release_year_report`: the ticket asks for the choice stored and served with no screen, and the flag hides the page. The routes admit only a member of the channel.
- A `PUT` with an invalid body for another user's channel answers 400, not 404: the body is judged before any read, so the answer says nothing about the channel. The sponsor route checks in the same order.
- Names sent out of order or twice are accepted and stored in order, each once: the sponsor route does the same, and the PR body says so.
- The database check admits a repeated name or another order: the ticket asks the database to refuse only an empty list and an unknown name. The API is the only writer and always orders.
- A null inside the list slips past the database check: it is refused, and a test holds it.
- No `recordActivityDay` on the new routes: it marks reads of a channel's numbers. The sponsor `PUT` omits it too.
- No stub in `apps/web/src/fake-api.ts`: no screen calls the routes yet.
- `yearReportMetrics` is exported and used only in its own module: #679's checklist needs it.
- No **Year report** entry in `CONTEXT.md`: #677 adds it.
- No test asserts `updated_at` on a replaced choice: nothing reads the column, and the precedent is the same.
- The database tests for an unset user, a channel scope and the channel's deletion overlap shared tests: they stay. The ticket names those rules, and the shared unset-user and channel-scope tests run on `fixture_notes`, so they cannot see an error in 0057's own SQL.
- Removing `scope = 'user'` from the web policy turns no test red: the admin scope still reads nothing, because `memberships` has its own policy.

## Minor / nits

- `addMember` is copied from `sponsor-report.test.ts`, which has it from `checkout.test.ts`. A shared helper in `apps/api/test/flows.ts` would serve them all, as a change of its own.
- `README.md:111` says "in their fixed order" and does not name the eleven or point to `packages/api-types/src/year-report-metrics.ts`.
- The stale "one database" comment of finding 6 also stands in other test files, outside this branch.

## Test quality

The branch adds three test files and seeds the new table in two existing ones. The base has neither the table nor the modules, so every new test fails there on import, which proves nothing. The audit mutated the new code in a scratch checkout instead.

- Every test in the database file went red under at least one mutation. Two of them miss the write check their names claim (finding 1).
- The membership, order, replacement and no-choice tests in the API file went red under their mutations. Half of the sponsor independence test cannot go red for its rule (finding 3).
- Not mutated: the `invalid_metric` rows and the signed-out test in the API file, and the refusal cases in `api-types`. They were read only. The commit message says they were seen red first.
- Tautology shapes: none. Expected values are written out, nothing is mocked, there is no snapshot, and each absence has a presence beside it.
- Removal tests: none.

## Before opening the PR

PR #684 is open already.

- **CI readiness:** types, lint and the full suite pass locally, and CI is green on this HEAD.
- **Commit hygiene:** one commit, nothing uncommitted. Commit this doc and `repro/open-write-check.sh` with it. Run `pnpm check:private` before the push.
- **Likely reviewer asks:** the privacy line (finding 2), and proof that the write policy holds (finding 1).

## Verdict

**Not ready to merge until finding 1 is fixed.** It is a test-only change, and the code it guards is correct.

- Before the merge: finding 1.
- Before the production flip: finding 2, with Nick's approval, recorded on #681.
- Fix here or as follow-ups: findings 3 to 6.

## Remediation, 2026-12-24

| Finding      | Commit                                                                                                                    | Proof                                                                                                                                                                                                                                                             | Comments added | Verify verdict                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------- |
| 1 (MEDIUM)   | `5a4a0985` stillstats#678 pre-PR review 1 finding 1: two refused-first-write tests stayed green with the write check open | red to green: `bash docs/reviews/stillstats-678/repro/open-write-check.sh web` and `worker` (each exit 1 before, exit 0 after); the unmutated file passes 13 of 13; `pnpm test` in two shards passes 319 files, 8116 tests, 1 expected fail; types and lint clean | 0              | proved by execution                                                             |
| 2 (MEDIUM)   | not worked                                                                                                                | `gh issue view 681` still has no line on the privacy policy                                                                                                                                                                                                       |                | waiting on Nick: the criterion on #681 and the policy wording need his approval |
| 3 to 6 (LOW) | not worked                                                                                                                |                                                                                                                                                                                                                                                                   |                | deferred: LOW, in the end report                                                |

Local runs used Node 26.3.0, while `package.json` asks for Node 24. Finding 1 follows the first line of Approach decisions as written, and this round adds no decision.

### Known regressions, deferred

None.

### Rework briefs

None.
