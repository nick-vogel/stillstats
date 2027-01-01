# Pre-PR review: Stillstats tooling test timeouts (adversarial)

**Branch:** `compute-wins-tooling-timeout` vs `origin/main` (merge-base `a76bfa6481f30b1c9fbf1663ea31598a6446bfd2`, "Merge pull request #923 from nick-vogel/release-2026.12.30")
**Reviewed at:** HEAD `6b7b12ecfabc999b42ed287c311a2711c7fcaa25` (stillstats-tooling-timeout pre-PR review 1), clean starting tree, 3 files total, +86 / −0. The brief adds 20 lines, the prior review record adds 63 and `vitest.tooling.config.ts` adds 3. Only the config changes execution.
**Reviewed against:** `docs/reviews/stillstats-tooling-timeout/brief.md` (no issue), `AGENTS.md`, ADR 0010, `.claude/rules/` and the global review rules.
**Date:** 2026-12-31
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                   | Method                                                                                                                                          | Result                                                                                    |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Checkout                | Checked the Stillstats origin, instructions, branch, merge-base, commit objects, diff and starting status                                       | Clean, with no merged project branch ahead of the base                                    |
| Tooling                 | `pnpm test:tooling`                                                                                                                             | 290 passed in 14 files                                                                    |
| Evals                   | `pnpm test:evals`                                                                                                                               | 194 passed in 4 files                                                                     |
| App sample              | `pnpm test apps/web/src/analytics-request.test.ts`                                                                                              | 5 passed on both runtimes                                                                 |
| Scanner controls        | Ran the four unmodified tests matching `linear time` on Node 24                                                                                 | All passed. The in-process hex case took 34 ms in this run                                |
| In-process scan         | Ran the existing hex test with the same quadratic scan under both configs                                                                       | Broke. The base rejected it and HEAD accepted it                                          |
| Child failure           | Delayed the spaces case's child by 8 seconds before its program ran                                                                             | Held. It received SIGTERM and the test failed at 4,138 ms                                 |
| Two successive programs | Added 2.7 seconds of startup to each real SVG command                                                                                           | Held. Both returned successfully and the test passed beyond five seconds                  |
| Concurrent deadlines    | Ran 5.5 and 31 second waits alongside a short override with the CI worker setting                                                               | Held. The first passed and the second timed out at 30,000 ms                              |
| Overrides               | Ran explicit 0, 100, 25,000 and 60,000 ms cases and a suite with 20,000 ms                                                                      | Held. The 100 ms deadline fired independently and the other four effective limits matched |
| App isolation           | Ran a 5.5 second wait through the app config while the tooling probes ran                                                                       | Held. The app test timed out at 5,000 ms                                                  |
| Other callers           | Searched for config references, CI invocations and child limits, then compared scripts, lint, evals, package scripts and the app config to base | Cleared. No second config change or child limit edit                                      |

The full tooling and eval runs used the shell's Node 26.3.0, which warned about the engine range. The probes, scanner controls and repeat app sample used the project's Node 24.22.1. The app sample covers one file. For Vitest 5.1.2 the runs checked the [default timeout](https://vitest.dev/config/testtimeout) and [per-test options](https://vitest.dev/api/test) against the official docs (rung 3).

**Overall:** Both tooling commands get the new default and explicit deadlines still win. One test that promises linear time relies entirely on the runner's default. Give that test its own five-second limit.

## Confirmed Issues

### 1. A quadratic scan can now pass the IPv6 linear-time test (LOW)

- **Location:** `vitest.tooling.config.ts:12` and `scripts/check-private-terms.test.mjs:866-871`.
- **Attribution:** Introduced. `git show origin/main:vitest.tooling.config.ts` ends the test options after the worker cap. `git log --oneline --reverse -S'testTimeout: 30_000' origin/main..HEAD -- vitest.tooling.config.ts` identifies `8e0ba78f` (Give the tooling suites' tests 30 seconds). The test and scanner are identical on both sides.
- **Real-world trigger:** A future scanner edit searches the remaining text again at each character. A developer running the tooling suite can get a green check despite a scan taking between five and thirty seconds. LOW because this weakens a performance check. The slowdown was injected and the current scanner still returns the correct result quickly.

**Evidence**

```js
it('reads a long run of hex digits and colons in linear time, and still fails an address after it', () => {
  for (const run of ['a:'.repeat(200_000), ':'.repeat(400_000), `${'a'.repeat(400_000)}::x`])
    expect(scanText('it', `${run} ${tailnetIPv6}`)).toEqual([
      'it holds an IPv6 address outside 2001:db8::/32',
    ])
})
```

**Failure mode**

The test calls the scanner in the worker. Its only assertion checks the reported address. The repro adds two searches of each suffix in memory at `scripts/check-private-terms.mjs:296`. Neither search finds a separator in the long runs, so the amount of text searched grows quadratically. The fixture, assertion and test deadlines stay intact. With the base config the case took 10,782 ms and failed with `Test timed out in 5000ms`. The preserved repro passed on HEAD in 15,944 ms. The timings are individual runs on this machine.

**Recommended fix**

Give just this test the old deadline as its last argument, as in `scripts/lib/run-child.test.mjs:64`.

```diff
         expect(scanText('it', `${run} ${tailnetIPv6}`)).toEqual([
           'it holds an IPv6 address outside 2001:db8::/32',
         ])
-    })
+    }, 5_000)
```

**Remediation brief**

- **Design intent:** Let tests that launch several programs pay for startup while preserving checks on individual algorithms. The hex test does all its work in process, so there is no child deadline to catch a slowdown.
- **Full surface:** Only the closing call at `scripts/check-private-terms.test.mjs:871` needs the explicit limit. The other linear-time tests at lines 329, 1065 and 1147 already bound their child processes at lines 334, 1070-1071, 1152 and 1156.
- **Must preserve:** Keep all three long inputs and the trailing address assertion, the 30-second tooling default, existing suite and case overrides, and the app config. A synchronous overrun can only be reported when the call returns. A five-second case budget restores the previous check and cannot interrupt a worker stuck forever.
- **Do not touch:** Leave the scanner, worker counts, app setup and child limits alone. See the child, concurrent and app checks below.
- **Proof:** From the repository root run the command below. On HEAD the slow case passes, so the check below exits 1. With the explicit limit the check must find the five-second timeout and exit 0. The unmodified test must also pass. The time comparison needs a machine where the injected work takes over five seconds and under thirty.

```bash
pnpm exec vitest run --config docs/reviews/compute-wins-tooling-timeout/repro/slow-scan.config.mjs scripts/check-private-terms.test.mjs -t 'reads a long run of hex' --reporter=verbose 2>&1 | grep -F 'Test timed out in 5000ms'
```

```bash
pnpm exec vitest run --config vitest.tooling.config.ts scripts/check-private-terms.test.mjs -t 'linear time'
```

## Reviewed and Dismissed

- held: The spaces test failed on its four-second child deadline even with the longer outer limit.
- held: Two delayed SVG commands each finished inside their own ten-second limit and passed together.
- held: Concurrent waits crossed five seconds and thirty seconds with the expected independent outcomes.
- held: An explicit short deadline fired, zero stayed disabled, and inherited and longer deadlines kept their values.
- held: The app probe timed out at five seconds while the tooling probe continued.
- cleared: `package.json:14-16`, `.github/workflows/ci.yml:181-182` and `vitest.config.ts:17-23` keep the callers separate. The tooling include list and worker cap at `vitest.tooling.config.ts:8-9` are unchanged.

## Verdict

0 CRITICAL, 0 HIGH, 0 MEDIUM, 1 LOW. No merge blocker from this pass. Follow up on finding 1.
