# Pre-PR review: stillstats#695 order of the metrics in the share image (adversarial)

**Branch:** `stillstats-695-share-image-order` vs `origin/main` (merge-base `d9c64df8e30cff3ae32ae1e296198ec6e32e3778`, "Merge pull request #693 from nick-vogel/stillstats-200-flaky-tests")
**Reviewed at:** HEAD `2d0bc3918c941761733ad040e482f6d736fc2fa3` ("stillstats#695 pre-PR review 1"), 0 files with uncommitted changes, 14 files total, +1061 / −58
**Reviewed against:** stillstats#695, `AGENTS.md`, `.claude/rules/`. The prior review doc in this folder was not read, as this pass attacks the code alone.
**Date:** 2026-12-25
**Reviewer:** Claude Opus 5.6 (effort level not visible to the session), adversarial pass

## What was verified and how

| Check                                                      | Method                                                                                                                       | Result                                                                                                          |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Setup: full suite, lint, types, tooling                    | `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm test:tooling` on the branch head                                           | all exit 0: 8,505 passed and 2 expected failures in 328 files, 271 passed in tooling                            |
| Setup: the branch's browser steps                          | the three Share image steps of `browser-walk.ts`, cut out of the walk and run in Chrome on a fresh build                     | passed, no console error, no policy violation                                                                   |
| Setup: CI                                                  | `gh run list` for the branch                                                                                                 | only "Public repository" is listed, a success on `16df44d1`. No pull request exists yet, and HEAD is not pushed |
| 1. Every order, test ruler                                 | 1,111 orders of one to three metrics, the suite's 20 awkward reports, both sizes, a running and a whole year: 88,880 layouts | held                                                                                                            |
| 2. Every order, Chrome's own fonts, en-US                  | the same orders and reports in a running year, measured on a canvas in the open app: 44,440 layouts                          | held                                                                                                            |
| 3. Every order, Chrome's own fonts, de-DE, fr-FR and pt-BR | as attack 2: 133,320 layouts                                                                                                 | held                                                                                                            |
| 4. Text shrunk by a new order                              | smallest text of each kind, the new orders against those the base could draw                                                 | held                                                                                                            |
| 5. A picture that needs no reordering                      | `yearImageOf` of the base and of HEAD on 2,772 inputs, and the opening metrics                                               | held                                                                                                            |
| 6. Cut names and moving checkboxes                         | all 11 metrics in every place at 1280, 992, 728, 640, 390 and 360px, 154 states at each                                      | held                                                                                                            |
| 7. Held Enter                                              | 12 repeating key events with no wait between them                                                                            | held                                                                                                            |
| 8. Two presses at one point                                | four mouse events with no wait between them                                                                                  | held                                                                                                            |
| 9. Copy and save right after a move                        | real presses on a move, "Copy image" and "Save image" with no wait, in both sizes                                            | held                                                                                                            |
| 10. A faded button after a copy                            | a real press on the last metric's "down"                                                                                     | held                                                                                                            |
| 11. Focus behind the sticky picture                        | 390px wide, 844 and 667px tall, both sizes, by Shift+Tab and Enter and by a finger                                           | held                                                                                                            |
| 12. The new code in the first load                         | a production build, and a search of its chunks                                                                               | held                                                                                                            |
| VoiceOver in Safari, a phone's share sheet                 | none                                                                                                                         | not run, see below                                                                                              |

**Overall:** No attack broke the branch. The new orders reach the layout code unchanged from the base, and it holds in every order of the 11 metrics. The panel keeps its list, picture and spoken description in step under presses faster than a person makes.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: every order in the test ruler. No text overlaps, is cut, is missing or leaves the margins, and no other total is larger than the first.
- held: every order in Chrome's own fonts, en-US. The same checks but for the top and bottom margins and the relative size of the totals, with no failure in 44,440 layouts.
- held: every order in de-DE, fr-FR and pt-BR. As for en-US, but this run did not check that a change's text is present whole.
- held: text shrunk by a new order. Changes, days, "Unavailable", the small print and the smallest total go no smaller in a new order than in one the base could draw. The smallest large total is revenue with a long currency beside two others, at 19.55 units in a chat, and it is still the largest total there.
- held: a picture that needs no reordering. `yearImageOf` answers the same on both sides for 2,772 inputs, and so does the opening. `year-image-layout.ts` and `year-image-draw.ts` have no change, so the same input draws the same picture. The PNG bytes were not compared.
- held: cut names and moving checkboxes. No name is cut or runs into a button, no checkbox moves, nothing scrolls sideways, and each button is at least 44px in the phone's sheet and 32px elsewhere.
- held: held Enter. The metric stops at the top, is said once for each of its two moves, and keeps the focus. The list and the description agree.
- held: two presses at one point. The second lands on the metric that moved into that place and swaps the two back, as the ticket's "a press swaps it with its neighbor" says. Each move is said once.
- held: copy and save right after a move. Both files are the bytes of the picture then on view, and a move after a copy takes the message away.
- held: a faded button after a copy. The order and the message stay.
- held: focus behind the sticky picture. The pressed button stays on view under the picture after each move.
- held: the new code in the first load. The order list is in the `YearImagePanel` chunk, which loads on the first press. Its new up arrow icon falls under the `ui-vendor` rule of `apps/web/vite.config.ts`, a chunk the first load does fetch. The size of that one icon was not measured.
- cleared: another report under an open panel. `apps/web/src/YearImageButton.tsx:31`, the panel is open only on the report it opened on.
- cleared: no metric, or one metric twice. `apps/web/src/YearImagePanel.tsx:192`, the `last ||` guard keeps one ticked, and `nextImageMetricsOf` at `apps/web/src/year-image.ts:113` takes a metric out before it adds it.
- cleared: a move past an end. `movedImageMetricsOf` in `apps/web/src/year-image.ts` answers the order as it is, and the button's own `placed.up` and `placed.down` guards come first.
- cleared: a message or a picture of an older pick. `usePicture` and `send` in `apps/web/src/YearImagePanel.tsx` tie each to the pick it is of.
- cleared: the page's own Metrics checklist. `apps/web/src/YearMetrics.tsx` still calls the unchanged `nextMetricsOf`, and exporting `metricLabels` changes no value.
- cleared: a metric named in a product event. `yearImageEvent` in `apps/web/src/year-image.ts` is unchanged and sends the size and the count alone.
- cleared: geometry in the dark theme. The branch's rules in `apps/web/src/app.css` set no size by theme, so attack 6 ran in light mode alone.
- not run: VoiceOver in Safari with `list-style: none` on the order list. It needs a person at a screen reader. Chrome's accessibility tree has the list by its name "Order", its three items and the names and faded state of its six buttons.
- not run: the share sheet of a real phone. Headless Chrome has none. The panel's own suite covers the share path with a stand-in.

## Verdict

No proven break. This pass holds nothing back from the pull request. CI has not run the full suite on this branch yet, so its result comes with the pull request.
