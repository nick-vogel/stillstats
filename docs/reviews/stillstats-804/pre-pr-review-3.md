# Pre-PR review: stillstats#804 Scope writes and quota refunds (adversarial)

**Branch:** `stillstats-804-scopes-and-refund` vs `origin/main` (merge-base `220741bfee4530381874c1c7ca98c8950a693b93`, Merge pull request #807 from nick-vogel/stillstats-671-log-values)

**Reviewed at:** HEAD `c981c590705fddea24cb546cdeea12506e4850f4` (stillstats#804 pre-PR review 2), 0 uncommitted and 0 untracked files at start, 11 files total, +867 / -23

**Reviewed against:** stillstats#804, the shared constraints of stillstats#793, AGENTS.md, the repository rules, ADR 0002 and ADR 0003.

**Date:** 2026-12-27

**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

The application and test changes span `apps/api/src/revenue-consent-race.test.ts` (+204), `apps/api/src/user-quota.test.ts` (+178 / -1), `packages/accounts/src/accounts.ts` (+2 / -1), `packages/fake-google/src/index.ts` (+9 / -6), `packages/token-vault/src/token-vault.test.ts` (+2 / -1), `packages/token-vault/src/token-vault.ts` (+12 / -4) and `packages/youtube-gateway/src/youtube-gateway.ts` (+73 / -10). The remaining +387 lines are in the two earlier review records and the two attach-race reproducer files. They are outside the application suites.

| Check                                        | Method                                                                                                                                                                   | Result                                                                                                                                                                                              |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and callers                         | Matched origin and AGENTS.md. Traced both grant writers through accounts to the API callback and checked the shared quota helpers and fake Google callers with git grep. | Both writers have one production caller each. No migration, policy or encryption changes.                                                                                                           |
| Regression control                           | Loaded the merge-base accounts, vault and gateway modules into the branch's three affected suites, retaining the selective Google fake.                                  | 11 assertions failed on old behavior, including 4 race cases. The refused extra page passed on the base and caught the deliberate regression in check 7.                                            |
| Application suite                            | `pnpm test` on v24.16.0 (engine warning), then `pnpm test --no-fsModuleCache` on the required v24.22.1                                                                   | Both runs passed all 357 files, with 8,969 passes and 2 expected failures each.                                                                                                                     |
| Other suites                                 | `pnpm test:tooling` and `pnpm test:evals`                                                                                                                                | 300 and 133 passed respectively.                                                                                                                                                                    |
| Static checks                                | `pnpm lint`, `pnpm typecheck`, `pnpm check:private` and its `--range origin/main..HEAD` form                                                                             | Passed. Lint reported 136 warnings and 3 informational diagnostics.                                                                                                                                 |
| Build                                        | `pnpm build` in a temporary archive of HEAD using the worktree dependencies                                                                                              | Passed.                                                                                                                                                                                             |
| 1. Revenue consent loses the row             | The Postgres race tests let revocation commit while the update waited. They read back both creators' rows and followed the callback.                                     | Held. The write and landing reported connection_revoked. Only the status changed.                                                                                                                   |
| 2. Reconnect loses the row                   | Repeated the race for the upsert and counted jobs sent for that channel.                                                                                                 | Held. The callback reported channel_disconnecting and the first connection remained the only source of a reporting job.                                                                             |
| 3. Ordinary writes and early refusals        | Vault, connect and revenue consent suites with fresh, repeated, missing and already revoked connections.                                                                 | Held. Successful grants retained earlier grant times and reconnect retained revenue consent. Early refusals left the records alone.                                                                 |
| 4. Failed flush and failed retry             | One answer and two dropped requests, followed by two full batches of unanswered calls. Failed the flush and retry before work or after writes.                           | Held. Three of four personal units remained on both probes. Shared spend was one after recovery, three when recovery also failed. The base admitted four after a failed flush and successful retry. |
| 5. Reservation rollback with a partial grant | Spent one unit and left only two available shared units before a three-unit request. Rolled back the reservation and restored shared capacity.                           | Held. Exactly three more reads succeeded.                                                                                                                                                           |
| 6. Both APIs in one reservation              | Temporary Postgres case with one Data unit and one remaining shared Analytics unit, then a failed reservation and a retry after restoring capacity.                      | Held. The retry admitted one Data and two Analytics reads and refused the excess read.                                                                                                              |
| 7. Second page granted or refused            | Rolled back the extra reservation in each state. In a separate temporary control, retained the already returned unit in the rollback list.                               | Held. HEAD allowed only the next complete read. The control incorrectly admitted another read and the refused-page test failed.                                                                     |
| 8. Same-day spend during a failed flush      | Temporary case requested a duplicate key, dropped that call and spent the released capacity on other keys before rollback.                                               | Held. Two intervening reads succeeded, subsequent reads stopped at the limit, and shared usage was three.                                                                                           |
| 9. Retry crosses a quota day                 | Moved the test clock forward a day before the intervening spend in check 8.                                                                                              | Held. The new day admitted three reads and no more. The two shared counts were one and three.                                                                                                       |
| 10. Answered error beside a dropped call     | Returned a 503, dropped a second call and answered a third. Raised distinct errors on flush and recovery.                                                                | Held. The caller received the original error, the reporter received the recovery error and only one of three personal units remained.                                                               |
| 11. Concurrent reservations and refunds      | Postgres concurrency and scoped read suites, including reversed API completion order, the last usable units and a failed leader with a waiting reader.                   | Held. The refund waited for the row, the shared cap held and a waiting reader could retry.                                                                                                          |
| 12. Manual check for fake Google             | Ran the header check and compared the manual steps printed by `repro/consent-limits.sh`.                                                                                 | Broke. The race suite omits the required live check. See finding 1.                                                                                                                                 |

**Overall:** The two reported faults reproduced on the merge base and held on HEAD. The only finding concerns the test instructions. The Postgres runs used fake Google and cannot establish live event timing.

## Confirmed Issues

### 1. The consent race suite omits the required manual check (LOW)

- **Location:** `apps/api/src/revenue-consent-race.test.ts:1-4`
- **Attribution:** Introduced. The file is absent from `git show 220741bf:apps/api/src/revenue-consent-race.test.ts`. The path-specific `git log -S'Google is the fake Google server'` identifies `a1d039fe` (stillstats#804 say when added scopes were not stored, and refund a user once).
- **Real-world trigger:** A maintainer checking what still needs a live run gets no instruction from this suite. This affects test documentation only. There is no demonstrated effect on a creator's connection.

**Evidence**

```text
// Limits: Google is the fake Google server, so these tests cannot prove the consent screen or when
// Google sends a security event. The database harness's `test` runs every scope on one connection,
// one at a time, so it cannot end a connection while a consent is storing its grant. These tests
// commit, on connections of their own, in a database of their own.
```

**Failure mode**

The placement check exits successfully. The reproduction prints the existing revenue suite's human step beside the new header and the rest of the race suite's comments. None in the new suite names a human check, which `youtube-test-limits` requires.

**Recommended fix**

Add the manual check to the existing header. Nick can sign in on the deployed product, give revenue consent for his own channel and read it back. State separately that verifying event timing requires observing a real Google event. A normal consent run cannot establish that timing.

**Remediation brief**

- **Design intent:** The fake supplies deterministic consent responses. Independent Postgres connections prove the result for a chosen commit order. The header tells a maintainer which observations require Google.
- **Full surface:** Only `apps/api/src/revenue-consent-race.test.ts:1-4` needs an edit. Mirror `apps/api/src/revenue-consent.test.ts:1-3`. Both race groups share the one header.
- **Must preserve:** Keep the Limits marker, the two stated limitations, the reason for separate database connections and all four tests in the race suite.
- **Do not touch:** Leave the application, the fake, the placement checker and the lock timing in checks 1 and 2 unchanged. Do not add a prose assertion to the suite.
- **Proof:** From the repository root run `sh docs/reviews/stillstats-804/repro/consent-limits.sh`. The manual comparison currently shows a live step in only the first header. After the edit both should give one and the second should still distinguish event timing. The script prints the evidence for inspection.

## Reviewed and Dismissed

- held: 1. A zero-row revenue update returned a refusal all the way to the creator.
- held: 2. A zero-row reconnect produced neither a success landing nor another job.
- held: 3. The existing grant and refusal cases passed without changing stored grant times.
- held: 4. A failed flush and even a failed retry returned the personal units once.
- held: 5. A partial shared grant followed by rollback preserved earlier spend.
- held: 6. A mixed reservation restored both shares on rollback.
- held: 7. Both paging outcomes passed. Keeping an already refunded unit in the rollback list turned the base-green case red.
- held: 8. Duplicate keys and intervening reads left no extra same-day capacity.
- held: 9. A late refund left the new day's spend intact.
- held: 10. An answered error cost one unit, an unanswered call cost none and both database errors reached the intended recipients.
- held: 11. Waiting readers and competing reservations completed with the expected limits.

## Verdict

0 CRITICAL, 0 HIGH, 0 MEDIUM, 1 LOW. No merge blocker from this pass. Finding 1 is a documentation follow-up.
