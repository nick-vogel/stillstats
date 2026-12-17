# stillstats#542 pre-PR review 1 (Codex)

## Standards

**MEDIUM — The collision tests can pass without exercising the occupied port.** Hard violation of [tests-can-go-red.md:30](~/.claude/rules/tests-can-go-red.md:30).

- [start-api.test.ts:51–62](apps/api/test/start-api.test.ts:51)
- [notification-email.test.ts:199–218](apps/api/src/notification-email.test.ts:199)
- [index.test.ts:163–182](packages/event-relay/src/index.test.ts:163)

Each successful-start branch requests the returned URL without checking that its port equals the occupied port. I reproduced all four tests passing when the helpers ignored the supplied port. The API collision test also passed against the actual merge-base helper. Assert the returned port equals the occupied port before requesting it.

**LOW — Possible Duplicated Code.** Judgment call. The bystander server, teardown and collision handling repeat across [start-api.test.ts:14](apps/api/test/start-api.test.ts:14), [notification-email.test.ts:185](apps/api/src/notification-email.test.ts:185) and [index.test.ts:149](packages/event-relay/src/index.test.ts:149). A shared test helper would keep the collision assertions consistent.

## Spec

**No findings.** The three servers named by [issue #542](https://github.com/nick-vogel/stillstats/issues/542) bind and advertise `127.0.0.1`. No active test server still uses `localhost`. One historical [review reproduction:36](docs/reviews/creator-analytics-2/repro/quota-rollback.test.ts:36) retains it outside the default suite.

With port injection preserved and the binding fix reverted in memory, all three collision tests received 403 from their own bystander. They require no existing listener on this Mac. The separate origin test failed on `localhost` as expected.

All 38 focused tests passed on HEAD. The private-term range check passed. The PR records ten successful full-suite runs, which I did not independently repeat.

**Inline review summary — Standards 2 findings, worst MEDIUM. Spec 0 findings.** Checkout verified and unchanged.

PR https://github.com/nick-vogel/stillstats/pull/556, head dffecfd74d2f2cc123f001f47bace078920d8de5, checks and reviews 13 passed, 1 pending, 0 failed, 0 unresolved threads.
