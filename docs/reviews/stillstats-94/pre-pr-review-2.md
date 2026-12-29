# Pre-PR review: stillstats#94 Homepage deletion window (adversarial)

**Branch:** `stillstats-94-deletion-copy` vs `3f38a336` (merge-base `3f38a33625dfd8ed5ca06740750ad8563036c958`, stillstats#94 pre-PR review 1)  
**Reviewed at:** HEAD `31b183c91153b3618be7a85b2169db4fca801498` (stillstats#94 The homepage's 24-hour window says it deletes Stillstats' copy), 0 uncommitted changes, 1 file total, +4 / −1  
**Delta under review:** Only `apps/site/index.html:110–114` since `pre-pr-review-1.md` at `3f38a336`.  
**Reviewed against:** [stillstats#94](https://github.com/nick-vogel/stillstats/issues/94), the maintainer approval reported in the review request, the site privacy policy and the repository rules.  
**Date:** 2026-12-17  
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

## What was verified and how

| Check                     | Method                                                                                                                                                                                                                                   | Result                                                                                                                                                                         |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Checkout and scope        | Checked origin, the loaded AGENTS.md, branch, merge base, commit objects, diff and status.                                                                                                                                               | Stillstats checkout, clean at the requested head. One commit changes one definition.                                                                                           |
| Publication               | Ran `git diff --check 3f38a336 HEAD` and `pnpm check:private --range 3f38a336..HEAD`.                                                                                                                                                    | Both passed.                                                                                                                                                                   |
| Site build                | Ran the site Vite production build with native config loading into a temporary directory.                                                                                                                                                | Passed on Node 26.3.0, outside the project's Node 24 range. The checkout lacked the optional fonts, so the layout probe supplied the original font faces from temporary files. |
| Deletion promise          | Read the built entry alongside the footer FAQ and `apps/site/privacy.html:462–464,506–507`.                                                                                                                                              | Held. Both actions refer to Stillstats's copy. The YouTube assurance and separate five-day backup window survive the build.                                                    |
| Two identical time labels | Inspected the four term and definition pairs in Chrome's accessibility tree.                                                                                                                                                             | Held. The first 24-hour term describes caching, the second describes deletion, and the five-day and 30-day terms retain their definitions.                                     |
| Narrow cards              | Measured every line of the changed definition in headless Chrome with Switzer loaded. Checked card and viewport bounds, overflow and hit testing at 16 widths from 320 to 1440 CSS pixels, including both sides of each grid transition. | Held. All lines fit, including six lines at 472, 714 and 957 pixels.                                                                                                           |
| Failed assets             | Blocked JavaScript and web fonts and repeated the geometry and accessibility checks at the same widths.                                                                                                                                  | Held. The static definition remained complete and readable with fallback fonts.                                                                                                |
| Consumers and disclosure  | Searched the base and head for the old text and retention list selector. Checked the changed paths against the first-run disclosure and store screenshot requirement.                                                                    | Cleared. No test reads the removed sentence. The changed definition has no first-run consumer.                                                                                 |
| Concurrent updates        | Traced the definition and the homepage script's DOM updates.                                                                                                                                                                             | Cleared. The page delivers the definition as static HTML with no competing writers.                                                                                            |

**Overall:** Readers can tell whose copy is deleted, when deletion happens and what stays on YouTube. The longer text remained readable at every tested width, including when the script and font requests failed.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: The built homepage covers both disconnecting and deleting the account, and agrees with the FAQ and privacy policy on deletion and backup expiry.
- held: Chrome exposed the full deletion definition under the second 24-hour term, separate from the cache limit.
- held: The text stayed inside its card at all 16 tested widths with the site fonts loaded.
- held: Failed script and font requests left the full notice readable and accessible across the same widths.
- cleared: `apps/site/index.html:104–124` supplies only the homepage list. No test matches the old line, and this delta leaves `packages/api-types/src/disclosure.ts` unchanged, so it requires no new store screenshot.
- cleared: `apps/site/index.html:110–114` has no runtime writer. Sign-in updates in `apps/site/src/main.ts` do not replace this definition.

## Verdict

No proven break. No merge blocker or follow-up from this delta.
