# Pre-PR review: compute-wins-react-stacks React owner stacks in app tests (adversarial)

**Branch:** `compute-wins-react-stacks` vs `origin/main` (merge-base `a76bfa64`, "Merge pull request #923 from nick-vogel/release-2026.12.30")
**Reviewed at:** HEAD `e09e52bf` (stillstats-react-stacks pre-PR review 2) + 0 files with uncommitted changes, 6 files total, +318 / −0
**Reviewed against:** `docs/reviews/stillstats-react-stacks/brief.md` (no issue), `AGENTS.md`, global and repository review rules
**Date:** 2026-12-31
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                        | Method                                                                                                                                                                                                                                                                             | Result                                                                                                                                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope           | Checked the Stillstats remote and instructions, branch, merge base, commit objects, diff and starting status.                                                                                                                                                                      | Clean. The change touches the fake API import, helper, test, brief and two review records. The brief came from the explicit path. This report uses the branch folder for an unnumbered review. |
| Web tests                    | `pnpm test apps/web/src` on the shell's Node 26.3.0, outside the repository's Node 24 range.                                                                                                                                                                                       | 4,175 tests passed in 146 files. The focused runs below used the pinned runtime.                                                                                                               |
| Focused tests                | Node 24.22.1, `pnpm test` on the new test, cold-load-places, chunk-error and utc-format.                                                                                                                                                                                           | 18 tests passed in four files.                                                                                                                                                                 |
| 1. Repeated test             | Ran the new test with one [Vitest repeat](https://vitest.dev/guide/cli.html#repeats), with the variable unset and set to 1.                                                                                                                                                        | Broke on the first repeat in both runs. See finding 1.                                                                                                                                         |
| 2. Component stack           | Threw during render and a layout effect, with and without a boundary, using React DOM in happy-dom. Compared the [root error callbacks](https://react.dev/reference/react-dom/client/createRoot) before loading the helper, with it and with the opt-out, each in a fresh process. | Held. All four cases preserved the error and ordered frames from Leaf through article, Middle and Parent, plus Boundary when present.                                                          |
| 3. Warnings                  | Captured console output for an unkeyed list and an invalid DOM property in the same three modes.                                                                                                                                                                                   | Held. Both messages, the list owner and the property suggestion matched.                                                                                                                       |
| 4. Production reach          | Traced imports with git grep, including the four intermediate test helpers and the direct App render in chunk-error.                                                                                                                                                               | Cleared. Production has no path to the helper.                                                                                                                                                 |
| 5. Counter limits and resets | On React 19.3.1 checked createElement, jsx, jsxs and jsxDEV at zero, across 10,000 and after a reset to zero, with and without the opt-out.                                                                                                                                        | Held. Each factory shared a stack by default and resumed distinct stacks below the limit with the opt-out.                                                                                     |
| 6. Simultaneous imports      | Imported the helper twice concurrently and also under a fresh module URL. Checked the installed descriptor and ran the cold-load tests that reload the fake API.                                                                                                                   | Held. The counter remained configurable and ignored reset writes.                                                                                                                              |
| 7. Missing counter           | Loaded with the counter deleted, set to undefined and in the production React build.                                                                                                                                                                                               | Held. The helper installed no accessor in those cases.                                                                                                                                         |
| 8. Test sensitivity          | Ran temporary copies of the test against a no-op and an unconditional override in a narrowed Vitest configuration.                                                                                                                                                                 | Held. The shared-stack assertion failed for the no-op and the distinct-stack assertion failed for the unconditional override.                                                                  |
| 9. CPU and parity            | Timed `pnpm test apps/web/src/app-edit-mode.test.ts` with Node 24.22.1 in opt-out, default, default, opt-out order. Used user plus system CPU from `/usr/bin/time -p`.                                                                                                             | Held. All 59 passed each time. Default used 12.72 and 12.74 CPU seconds, opt-out 15.44 and 15.59. The broader suite was running concurrently. These observations cover this file only.         |

**Overall:** The change kept the tested warnings and component stacks intact. Repeating the new test in one worker gives a false failure. The normal app tests can keep their current setup.

## Confirmed Issues

### 1. Repeating the new test reports a broken opt-out even when it works — LOW

- **Location:** `apps/web/src/without-owner-stacks.test.ts:6-9,13-23`
- **Attribution:** Introduced. Neither new file exists at the merge base. The history search for the infinity getter leads to `5ccd8969` (Skip React's stack trace for every element in the tests that render the app). The search for the distinct-stack assertion leads to `f48a4d48` (stillstats-react-stacks pre-PR review 1 finding 1: test the way back to React's own stacks).
- **Real-world trigger:** A developer repeats tests to investigate a flake. This affects a diagnostic run. The normal CI commands in `.github/workflows/ci.yml:103,159` do not request repeats.

**Evidence**

```ts
afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})
```

**Failure mode**

The first invocation finishes with the shared-stack getter installed. [Resetting modules](https://vitest.dev/api/vi.html#vi-resetmodules) leaves the top-level React import alive. On the repeat the opt-out skips installation, leaving the previous getter in place. Line 17 sees the same Error twice. Starting with the environment variable set also fails because the test explicitly exercises both modes.

**Recommended fix**

Save the original property descriptor from the React instance the test uses before either import. Restore it in the test's cleanup, including when the assertions fail. A temporary copy using the original descriptor passed with `--repeats=3`.

**Remediation brief**

- **Design intent:** The fake API loads the helper for the lifetime of an isolated test file. The regression test must start each invocation with React's ordinary writable counter so it can prove both modes independently.
- **Full surface:** In `apps/web/src/without-owner-stacks.test.ts:1-9`, use the React namespace for both the descriptor and createElement. Save the descriptor for `recentlyCreatedOwnerStacks` on the client internals before the test and restore it in afterEach if both exist, following `apps/web/src/chunk-error.test.ts:177,228-230`. Update the lifetime comment at lines 11-12. The only other importer is `apps/web/src/fake-api.ts:4`, which needs no change.
- **Must preserve:** Keep environment cleanup and module reset even on failure, both real Error checks, both identity checks and the reset between imports at lines 14-23. A missing descriptor must leave the upgrade check able to fail on the real output. Surface a failed restoration. Assigning zero alone goes through the ignored setter.
- **Do not touch:** Keep the app-wide test behavior of `apps/web/src/without-owner-stacks.ts:15-24` and the import order in the fake API. See checks 5 and 6.
- **Proof:** From the repository root run `sh docs/reviews/compute-wins-react-stacks/repro/repeat.sh`. It exits 1 at line 17 on HEAD and should exit 0 after cleanup is fixed. Repeat with `REACT_OWNER_STACKS=1 sh docs/reviews/compute-wins-react-stacks/repro/repeat.sh`.

## Reviewed and Dismissed

- held: Both root error callbacks retained all expected frames for render and effect failures.
- held: Missing keys and an invalid DOM property still printed both warnings with the same arguments.
- cleared: `apps/web/src/fake-api.ts:4` and `apps/web/src/without-owner-stacks.test.ts:15,21` are the only imports. All callers of the fake API lead back to tests.
- held: All four element factories respected the intended budget before and after reset in fresh runs.
- held: Concurrent imports and reloading the fake API did not throw or restore per-element capture.
- held: The guard left missing and undefined counters alone, including in the installed production build.
- held: Removing either mode made the corresponding assertion fail in the temporary test copies.
- held: All 59 edit-mode tests passed in each run. Both default runs used less CPU than either opt-out run.

## Verdict

0 CRITICAL, 0 HIGH, 0 MEDIUM, 1 LOW. Finding 1 is a follow-up. No merge blocker from this pass.
