# stillstats#542 pre-PR review 2 (Codex)

Re-review of `stillstats-542-test-loopback` at 834086de (delta dffecfd7..834086de), against review 1.

## Standards

**No findings.** Both review 1 findings are resolved.

- **MEDIUM (review 1)**: the API test (`apps/api/test/start-api.test.ts:28`), the Cloudflare Email test (`apps/api/src/notification-email.test.ts:197`) and the OpenPanel test (`packages/event-relay/src/index.test.ts:161`) now require `EADDRINUSE`. Independent mutation runs confirmed all three fail when their helpers ignore the supplied port or bind dual-stack on macOS.
- **LOW (review 1)**: the duplication is justified. The shared packages serve browser-compatible API fixtures and reporting doubles. Neither provides a suitable home for a generic socket fixture.

The automated red check retains test-side helpers, producing false positives here. Running the actual merge-base helpers through uncached, in-memory substitutions confirmed all four regression tests fail.

## Spec

**No findings.** The branch satisfies issue #542. Each collision test creates its own ephemeral IPv4 listener. None requires an existing listener on this Mac.

The reviewer independently reproduced the original forced-IPv4 failure using the review 1 tests and dual-stack helpers. All three received 403 from their own bystander. The revised tests now detect the regression at bind time.

All 38 focused tests passed on HEAD. `pnpm check:private --range origin/main..HEAD` passed. The full suite was not independently repeated.

**Summary: Standards 0 findings. Spec 0 findings.**
