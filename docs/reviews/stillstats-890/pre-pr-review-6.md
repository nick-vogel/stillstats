# Pre-PR review: stillstats#890 Video length paste and hour edits (adversarial)

**Branch:** `stillstats-890-video-length-digits` vs `origin/main` (merge-base `afb1cc357588513daf8fa9f476debaf354737f6b`, Merge pull request #911 from nick-vogel/stillstats-760-staging-flags)
**Reviewed at:** HEAD `82189c38140fe2f3328233a2f1013548c63cd8d9` (stillstats#890 pre-PR review 5: close its two findings), clean worktree, 11 files total, +788 / −154
**Delta under review:** Re-check of `docs/reviews/stillstats-890/pre-pr-review-5.md`. The two commits below match its closure table. Together they changed 3 files, +86 / −13.
**Reviewed against:** stillstats#890, review 5 findings 1 and 2, the field and badge tests, ADR 0021 and the repository rules
**Date:** 2026-12-29
**Reviewer:** GPT-6.3 Astra (high), adversarial pass

| Fix commit                                 | Subject                                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `27755dfc81f9fc28c621173dae1dcbb851fe96bd` | stillstats#890 pre-PR review 5 finding 2: Replacing the hour dropped a digit of the minutes |
| `08f9711d544dbf8ad74743a0b82c58296079192a` | stillstats#890 pre-PR review 5 finding 1: A time pasted as 120:00 read 1:20:00              |

## What was verified and how

| Check                                     | Method                                                                                                                                                                                                                              | Result                                                                                                                                                                                                                                        |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope                                     | Checked origin, loaded instructions, issue, commit objects and the finding subjects after the first commit of review 5.                                                                                                             | The scope matches the closure table. The last commit changes no product code or tests.                                                                                                                                                        |
| Site build                                | Built the site in a temporary directory with `pnpm --filter @creator-analytics/site build --outDir "$d/apps/site/dist"`, where `d` came from `mktemp -d`. Compared the thumbnail script with the one served by the preserved repro. | Byte-for-byte match.                                                                                                                                                                                                                          |
| Existing and added tests                  | `pnpm test packages/thumbnail-preview apps/site/src/video-length-field.test.ts --no-cache`                                                                                                                                          | 183 passed in 14 files on HEAD. Node v26.3.0 is outside the requested range. No full suite run.                                                                                                                                               |
| 1. Paste a whole time                     | `node docs/reviews/stillstats-890/repro/length-edits.mjs minutes` and the site test for pasted minutes on the fix parent and HEAD.                                                                                                  | Held. The parent showed `1:20:00` for `120:00`. HEAD showed `2:00:00` in the field and on the rendered badges.                                                                                                                                |
| 2. Replace the hour                       | `node docs/reviews/stillstats-890/repro/length-edits.mjs hours` and the two replacement tests against the fix parent and HEAD.                                                                                                      | Held. On `a5d1f711` (stillstats#890 pre-PR review 5: the finding layout the gate reads), the tests got `22:25` and `0:02`. HEAD gave `2:02:25` and `2:00`. Chrome confirmed the hour on the badges.                                           |
| 3. Keep existing field edits              | Ran the same site field tests with the real thumbnail package at each fix parent and HEAD in scratch. Only the package import pointed to the corresponding source copy.                                                             | Held. All five pre-fix tests passed at all three revisions, including middle deletion, trailing Backspace, blur, refusal and the switch to Shorts. The generated-colon control with inserted text also passed on both sides of the paste fix. |
| 4. Keep a partial paste on the digit path | Ran the same synthetic paste with absent event data on the paste fix parent and HEAD.                                                                                                                                               | Broke. Finding 1 below. A separate Chrome text drop produced no input event and establishes no native paste path.                                                                                                                             |

**Overall:** Both original wrong times are corrected. The fallback for a paste with missing text can now count a generated colon as a pasted one. The regression is proven in the component test only.

## Prior-review closure

Two fully fixed, none partially fixed. Review 5 finding 1 is closed for whole insertion and replacement. Finding 2 is closed for erasing and retyping the leading unit. Findings 3 through 6 were deferred and untouched. They are outside this re-check.

## Confirmed Issues

### 1. A partial paste with no event data can add 40 minutes — LOW

- **Location:** `packages/thumbnail-preview/src/toolbar.tsx:109-119`
- **Attribution:** Introduced by the paste fix. On its parent, `git show 27755dfc:packages/thumbnail-preview/src/toolbar.tsx` at lines 109-111 sends the two sides of the caret to the digit formatter. The merge base forwards raw edits at lines 105-108. `git log -S'(data || field.value)' origin/main..HEAD -- packages/thumbnail-preview/src/toolbar.tsx` identifies only the paste fix.
- **Real-world trigger:** Paste a single `5` immediately before the colon in `12:34` if the browser omits the pasted text from the input event. LOW because only a synthetic event demonstrated the missing data. Reconsider as MEDIUM if a native paste in a supported browser records empty or null data and the same wrong time.

**Evidence**

```ts
const insertedWhole =
  inputType?.startsWith('insert') && (data || field.value).trim() === field.value.trim()
```

**Failure mode.** The raw field becomes `125:34` with the caret before the colon. Without event data the two sides of the comparison are the same string. The field treats all 125 minutes as explicitly pasted. The parent gave `1:25:34`. HEAD gave `2:05:34` for the same input. The preserved test observes the field. The shared badge reads this same value.

**Recommended fix.** When the event omits the text, exclude edits that leave a suffix after the caret from whole-time conversion. The suffix here is `:34`. Keep the current whole-time fallback for a replacement that ends at the end of the field. Where a pre-edit range is available, use it to rule out a partial replacement too.

**Remediation brief**

- **Design intent:** A creator can supply an explicit three-digit count of minutes in one insertion. A colon already supplied by the field has no such meaning. A partial edit keeps the same units as typing those digits.
- **Full surface:** Decide whether the insertion is whole at `packages/thumbnail-preview/src/toolbar.tsx:107-119`. Add the partial case beside the existing whole-paste and generated-colon tests in `apps/site/src/video-length-field.test.ts:110-136`. The two formatters at `packages/thumbnail-preview/src/duration-badge-text.ts:15-20,39-46` already handle each path. The result reaches `packages/thumbnail-preview/src/thumbnail-tool.tsx:308-310,547-548` and `packages/thumbnail-preview/src/rails.tsx:394`.
- **Must preserve:** A whole `100:00` with null data still gives `1:40:00`. Keep `120:00` as two hours and `12000` as `1:20:00`. If the edit is partial, keep the suffix and let the normal digit limit refuse an oversized result without truncation. Run the focused suites above and both original repro commands.
- **Do not touch:** The suffix formatter, zero handling, blur and shared state covered by checks 2 and 3. No change to the four deferred keyboard findings.
- **Proof:** `pnpm exec vitest run --config docs/reviews/stillstats-890/repro/vitest.config.ts --root . partial-paste.test.tsx --no-cache` passes on the paste fix parent with the same repro copied into scratch and fails on HEAD. The test uses the missing-data condition already exercised for a whole paste in the site suite.

## Reviewed and Dismissed

- held: 1. The whole-time insertion and replacement now preserve minutes, including the site's missing-data case.
- held: 2. Replacing the hour retains the leading zero of the minutes. Replacing minutes with zero seconds keeps both seconds digits.
- held: 3. The prior field tests and the generated-colon control kept the same results across both fixes.

## Verdict

0 CRITICAL, 0 HIGH, 0 MEDIUM, 1 LOW. Both prior blockers are closed. The partial paste is a follow-up. No merge blocker from this re-check.
