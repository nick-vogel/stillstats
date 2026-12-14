# Pre-PR review: stillstats#316 The toggletip dialog is described by its note's paragraphs (adversarial)

**Branch:** `stillstats-316-toggletip-note-description` vs `origin/main` (merge-base `5f569b76` Merge pull request #314 from nick-vogel/stillstats-280-markers-under-grouping)
**Reviewed at:** HEAD `a2a1958f1e03cad2cedafd067f5c8843d4920c80` (Merge remote-tracking branch 'origin/main' into stillstats-316-toggletip-note-description), clean worktree, 2 files total, +39 / −5. Source: `apps/web/src/Toggletip.tsx` (+11 / −5). Tests: `apps/web/src/summary-notes.test.ts` (+28). The one commit of its own is `6d4194d4` (stillstats#316 The toggletip dialog has no accessible description, so screen readers do not read the note).
**Reviewed against:** stillstats#316 and its remediation brief (Design intent, Full surface, Must preserve, Do not touch), `AGENTS.md`, `.claude/rules/` (`public-repository`, `row-level-security-tests`, `youtube-test-limits`), and the global rule `tests-can-go-red`
**Date:** 2026-12-07
**Reviewer:** Claude Fable 5.2 (high), adversarial pass

## What was verified and how

Every attack ran against the branch head. Attacks 1 to 3 ran in headless Google Chrome over the DevTools Protocol, on a page built by the web app's own Vite from the branch's `apps/web/src/Toggletip.tsx` (React 19.3.1, Base UI 1.9.0), with real presses and real keys, and read the dialog from `Accessibility.getFullAXTree`. Attacks 4 to 8 rendered `Toggletip` under `StrictMode` in happy-dom, from a narrowed vitest config that reused the root config with `globalSetup` cleared. Attacks 9 to 12 ran the branch's own `apps/web/src/summary-notes.test.ts` through that config with one expression of `Toggletip.tsx` swapped in a `transform` plugin. Each one held, so its scratch file is deleted and the `repro/` folder is gone.

One thing about the method, for the next pass: vitest 5.1.2 keeps transformed modules on disk in `node_modules/.vitest-cache`, keyed on the config files' text and not on the environment. A config that changes a module by an environment variable reads the last run's module back, and the first run of the four swaps passed for that reason alone. The runs recorded here had `fsModuleCache: false`, with the head suite green before and after the four.

| Check                                                                            | Method                                                                                                                                                | Result                      |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| 1. Chrome: a real press on "About this revenue"                                  | `Input.dispatchMouseEvent` on the button's centre, then the dialog's node in the accessibility tree and `document.activeElement`                      | Held                        |
| 2. Chrome: Escape, then a real Enter on the button                               | `Input.dispatchKeyEvent` for Escape (27) and Enter (13, with its text), reading the tree and the focused element after each                           | Held                        |
| 3. Chrome: a press on the second card's button while the first toggletip is open | A real press on "About the stored history" with "About this revenue" open, then the tree, every `id` in the document, Escape, and the focused element | Held                        |
| 4. The texts change while the toggletip is open                                  | Open on two paragraphs, render again with one, then with three in a new order, reading the ids `aria-describedby` names each time                     | Held                        |
| 5. Two cards hold the same note                                                  | Three `Toggletip`s, two with the same one-paragraph note, pressed in turn                                                                             | Held                        |
| 6. Three fast presses                                                            | Three `click()`s on one button inside one `act`                                                                                                       | Held                        |
| 7. The card unmounts while its toggletip is open                                 | Open the first of two keyed `Toggletip`s, then render without it                                                                                      | Held                        |
| 8. The ids and the paragraphs' place                                             | Each id `aria-describedby` names matched against `/^\S+$/`, and its element's tag and parent read                                                     | Held                        |
| 9. The new test against the base's `Toggletip` (`tests-can-go-red`)              | ` aria-describedby={describedBy}` removed                                                                                                             | Held                        |
| 10. The new test against a description in the wrong order                        | `.join(' ')` swapped for `.reverse().join(' ')`                                                                                                       | Held                        |
| 11. The new test against a description of the first paragraph only               | The id list swapped for `` `${id}-0` ``                                                                                                               | Held                        |
| 12. The new test against ids that name nothing                                   | ` id={...}` removed from the paragraphs                                                                                                               | Held                        |
| Setup: the notes suite on the branch head                                        | `apps/web/src/summary-notes.test.ts` through the narrowed config, before and after attacks 9 to 12                                                    | 13 of 13 passed, both times |
| Setup: type check                                                                | `pnpm --filter @creator-analytics/web typecheck`                                                                                                      | Passed                      |
| Setup: lint of the two changed files                                             | `pnpm exec biome check apps/web/src/Toggletip.tsx apps/web/src/summary-notes.test.ts`                                                                 | Passed                      |
| Setup: the private terms check (`public-repository`)                             | `pnpm check:private`                                                                                                                                  | Passed                      |
| A screen reader's own speech                                                     | Not run: nothing here drives VoiceOver or NVDA                                                                                                        | Not run                     |
| Safari and Firefox                                                               | Not run: Chrome is the one browser this machine drives over a protocol                                                                                | Not run                     |
| The full suite and the browser walk                                              | Not run here                                                                                                                                          | Not run                     |

**Overall:** Nothing broke. In real Chrome, a press or Enter on a card's info button puts focus on a dialog whose accessible name is the button's name and whose accessible description is the note's paragraphs, joined in order, and Escape gives focus back to the button. The description follows the texts when they change under an open toggletip, no id is ever in the document twice, and no `aria-describedby` ever names a missing element. The new test goes red on every one of four wrong implementations, the base's among them. What stays unproven is what a screen reader says aloud, which only a person with VoiceOver or NVDA on the deployed app can hear.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: in Chrome, after a real press on "About this revenue", the accessibility tree holds one dialog, named `About this revenue`, described as `YouTube converts revenue at its daily exchange rate. Your final amount is in AdSense. YouTube ties $0.50 of this channel's revenue to no video or format.`, with `focused` true, and `document.activeElement` is that dialog (the ticket's design intent, and User Story 19 of stillstats#244 as far as a tree can show it).
- held: in Chrome, Escape leaves no dialog in the tree and focus on the button; a real Enter on the focused button opens the dialog again with the same name, description and focus (the ticket's Must preserve).
- held: in Chrome, a press on "About the stored history" while "About this revenue" is open leaves one dialog, named and described by the history note alone, focused; no `id` is in the document twice; Escape gives focus to the history button.
- held: with the toggletip open, a render with one paragraph, then with three in a new order, leaves `aria-describedby` naming exactly the paragraphs on view, in their order on view, with no id that names nothing and none twice. The paragraphs keep `key={text}` and take their id from their index, so React moves a kept paragraph and rewrites its id in the same commit.
- held: three `Toggletip`s under one root, two holding the same note, each open described by their own paragraphs; the two with the same note get different ids, and no id is in the document twice at any step.
- held: three presses inside one `act` leave the toggletip open, described by both paragraphs, with no dangling id.
- held: a `Toggletip` unmounted while open takes its dialog and its paragraphs out of the document, and no `aria-describedby` is left naming them.
- held: each id is one token with no white space, `_r_n_-0` in shape, each names a `p`, and each `p` is the dialog's own child, so `.card-info-popup`'s grid still spaces them (`apps/web/src/app.css:1006-1015`, the ticket's Must preserve).
- held: with ` aria-describedby={describedBy}` removed, which is the base's `Toggletip`, the new test fails on `expected [ [] ] to deeply equal [ [ …(2) ] ]` and the other 12 pass.
- held: with the description reversed, the new test fails on the revenue card's two paragraphs, out of order.
- held: with the description naming the first paragraph only, the new test fails on `expected [ Array(1) ] to deeply equal [ [ …(2) ] ]`.
- held: with the paragraphs' ids removed, the new test fails on `[ [ undefined, undefined ] ]`, so its helper does not pass on ids that name nothing.
- cleared: `apps/web/src/card-notes.ts:36`, a note with no texts is `null`, and `apps/web/src/Cards.tsx:63` draws no `Toggletip` for `null`, so `aria-describedby=""` is never rendered.
- cleared: `apps/web/src/card-notes.ts:39-42`, a note's texts come from different sources, the fixed currency sentence (`apps/web/src/revenue.ts:15-16`) and the no-format sentence (`apps/web/src/revenue.ts:96`), or the history note alone, so no note holds one text twice and `key={text}` meets no duplicate. The ids come from the index and would stay apart if one did.
- cleared: `apps/web/src/card-notes.ts:35` drops each `null` text, and its sources answer a full sentence or `null` (`apps/web/src/channel-summary.ts:284-289`, `apps/web/src/revenue.ts:95-96`, `apps/web/src/history.ts:104-112`), so no paragraph is empty and no description is blank.
- cleared: `apps/web/src/Toggletip.tsx:24-26`, a text reaches the page as a text node and no code reads its content, so a long note, a currency symbol or another script takes the same path as the notes attacked.
- cleared: `apps/web/src/main.tsx:57`, the web app has one React root and gives it no `identifierPrefix`, so `useId` cannot repeat an id from a second root, and no prefix can put white space inside one.
- cleared: `apps/web/src/main.tsx:57`, the root is `createRoot`, never `hydrateRoot`, so no server render has to agree with the ids.
- cleared: `apps/web/src/components/ui/popover.tsx:45-52` passes the rest of its props to Base UI's popup, which merges the caller's props last over its own `'aria-describedby': descriptionId` (`@base-ui/react` 1.9.0, `popover/popup/PopoverPopup.js`, lines 88 to 99), so the attribute reaches the dialog. Every run above read it there. The branch leaves `popover.tsx` alone (the ticket's Do not touch).
- cleared: `apps/web/src/Cards.tsx:63` is the one caller, and `Toggletip`'s props are as they were on the base (`git show 5f569b76:apps/web/src/Toggletip.tsx`).
- cleared: `apps/site/test/screenshot/browser-walk.ts:8499-8506` finds the toggletip by its role and `aria-label` and reads its first `p`'s text, none of which an added `id` or `aria-describedby` changes.
- cleared: `apps/web/src/ChannelSummaryFigures.tsx:210`, with `release_summary_rhythm` off a card gets no note, so no `Toggletip` renders and the notes stay paragraphs (lines 221 to 223), as on the base.
- cleared: `apps/web/src/Toggletip.tsx:14-31` reads no network, database or child process and awaits nothing, so the one failure path it has is an unmount while open, which held above.
- cleared: `apps/web/src/summary-notes.test.ts:155-162`, the new helper is local to its file and has one caller, the new test at lines 272 to 285, which closes each toggletip with Escape before it opens the next, so no two presses overlap in it.
- cleared: `apps/web/src/summary-notes.test.ts:2-13`, the file already states what happy-dom cannot show and names the browser walk for it; the new test stands in for no Google page or API (`youtube-test-limits`) and reads no rows (`row-level-security-tests`).
- not run: what VoiceOver or NVDA says when the toggletip opens. Nothing here drives a screen reader, and Chrome's accessibility tree is the nearest thing that ran. The human step is Nick opening a card's info button on the deployed app with VoiceOver on and hearing the note after the dialog's name.
- not run: the same tree in Safari and in Firefox. Only Chrome is driven here; `aria-describedby` on a focused dialog, naming its own children, is the pattern each of them supports.
- not run: the full suite and the browser walk. The notes suite, the type check, the lint and the private terms check ran on the head, and the walk's toggletip step was cleared above by reading.

## Verdict

No proven break. Twelve attacks ran against the head and all twelve held, in real Chrome and in happy-dom. The branch is ready to merge on this pass, with one thing left to a person: hearing the note read by a screen reader on the deployed app.
