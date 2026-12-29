# Pre-PR review: stillstats#94 Disconnect and Delete me (adversarial)

**Branch:** `stillstats-94-deletion-copy` vs `origin/main` (merge-base `f2bef2e7c49e7eab139dbf645f87494458a1251e`, Merge pull request #547 from nick-vogel/release-2026.12.17)
**Reviewed at:** HEAD `981b9207dd2586aee445d03b98e9eeedf3b2bcc5` (stillstats#94 code review 1: drop the confirmation copy test, and say the unconfirmed revoke once), 0 files with uncommitted changes, 6 files total, +23 / −15
**Reviewed against:** [stillstats#94](https://github.com/nick-vogel/stillstats/issues/94), the maintainer's approval of the changed wording and decision to keep the disclosure, and the repository rules
**Date:** 2026-12-17
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                                   | Method                                                                                                                                                           | Result                                                                                                                                                         |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checkout and scope                      | Checked origin, AGENTS.md, branch, HEAD, merge base, status and the six file diffs.                                                                              | Stillstats checkout, clean at the requested commit.                                                                                                            |
| Public history                          | Ran `pnpm check:private --range origin/main..HEAD` and `git diff --check origin/main...HEAD`.                                                                    | Both passed.                                                                                                                                                   |
| Test setup                              | Used the repository Vitest configuration without database setup. Added temporary cases in memory to the app suite using its fake API.                            | 21 selected repository tests and 8 temporary cases passed across four files.                                                                                   |
| Build setup                             | Built the site and web app into a temporary directory with Vite.                                                                                                 | Both succeeded using fallback fonts.                                                                                                                           |
| 1. Cancel either confirmation           | Captured the prompt in Settings and answered no for each action.                                                                                                 | Held. Both prompts identified the stored copy, 24 hours and the effect on YouTube. Neither sent the destructive request.                                       |
| 2. Google leaves revocation unconfirmed | Returned `revokedAtGoogle: false` from each successful write. Checked the Disconnect toast and the signed-out status after Delete me with no connected channels. | Held. Both kept the deletion scope and showed the Google Account instruction once.                                                                             |
| 3. Google confirms revocation           | Repeated both actions with `revokedAtGoogle: true`.                                                                                                              | Held. The channel left the list or the sign-in button appeared. Both notices explained what stays on YouTube and omitted the manual step.                      |
| 4. Network failure and retry            | Rejected each write, then retried from Settings.                                                                                                                 | Held. The failure showed an alert without claiming success. The retry cleared it and displayed the corresponding notice.                                       |
| 5. Overlapping requests                 | Ran the app cases for a late failed Disconnect during a retry, after Delete me and during channel refresh, plus a failed Pro refresh.                            | Held. Stale errors stayed out of the new state and the Pro read failure preserved the success toast.                                                           |
| 6. Longer notices at narrow widths      | Measured text rectangles and overflow in headless Chrome using the rendered app markup and built CSS at 320, 375 and 1280 pixels wide, 800 pixels high.          | Held. Both versions of each notice fit and the open signed-out FAQ wrapped at all three widths. These measurements used fallback fonts.                        |
| 7. Shared footer expansion              | Parsed 31 built site HTML files and both signed-out app results. Checked the deletion FAQ and its permissions link.                                              | Held. Each contained one answer with both actions, the stored copy, the 24-hour and five-day windows, the YouTube assurance and the Google link with its icon. |
| 8. Quota refusal callers                | Ran the summary, video list and shared refusal cases, including an override and an unknown code.                                                                 | Held. Both views showed the shared quota message without figures. Overrides and the unknown-code fallback still worked.                                        |
| 9. Stale test expectations              | Loaded the merge-base App and refusal modules under the four updated tests, then compared the results with HEAD.                                                 | Held. All four failed on the older returned text and passed on HEAD.                                                                                           |
| 10. Disclosure and screenshot           | Compared `packages/api-types/src/disclosure.ts` with the merge base.                                                                                             | Cleared. The disclosure is unchanged by request, so the screenshot condition does not apply.                                                                   |

**Overall:** Both actions distinguished the data Stillstats deletes from what remains on YouTube, including when Google did not confirm revocation. The app checks exercised the response handling with a fake API. They did not exercise live Google access or measure the deletion schedule.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: Cancelling either prompt left the action available and sent no destructive request.
- held: Both unconfirmed responses included the manual removal step exactly once, including deletion with an empty channel list.
- held: Both confirmed responses showed the correct outcome without the manual step.
- held: Neither network failure produced a false success and both retries recovered.
- held: Late failures and failed follow-up reads passed the selected app tests for alert and toast handling.
- held: The notices and expanded app FAQ showed no clipping at the three measured widths with fallback fonts.
- held: The built pages and signed-out app retained the full FAQ and permissions link. The partial is static and has no concurrent writes or remote reads.
- held: The shared quota refusal, per-screen override and fallback returned the expected messages. The lookup is synchronous and has no pending state.
- held: The four changed expectations detected the old output when the production modules came from the merge base.
- cleared: `packages/api-types/src/disclosure.ts:7` is identical to the merge base. The maintainer retained that line and the existing screenshot.

## Verdict

No proven break. Zero CRITICAL, HIGH, MEDIUM or LOW findings.
