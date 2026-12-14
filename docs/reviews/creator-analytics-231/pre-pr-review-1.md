# Pre-PR review: stillstats#231 Name the Subscribers card in the Card and Built-in layout glossary entries (adversarial)

**Branch:** `stillstats-231-name-subscribers-card-glossary` vs `origin/main` (merge-base `caedda323d3d79054f9beaf2a0652eee522140f4`)
**Reviewed at:** HEAD `b86bd4cdd390b20e56ab8062d53f372ec08cd90e` (stillstats#231 Name the Subscribers card in the Card and Built-in layout glossary entries), 1 file total, +2 / −2
**Reviewed against:** nick-vogel/stillstats#231, `AGENTS.md`/`CLAUDE.md`, ADR 0026
**Date:** 2026-12-06
**Reviewer:** Claude Sonnet 5.5 (medium), adversarial pass

## What was verified and how

| Check                                                                              | Method                                                                                                                                        | Result                                                               |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Surface                                                                            | `git diff --name-status` against the merge-base                                                                                               | Only `CONTEXT.md` changes (two glossary entries). No code, no tests. |
| Attack 1: "Everything" holds every card, so the Subscribers card                   | Executed a node script importing `packages/api-types/src/layouts.ts`, checked every `cardTypes` key against `builtInLayouts.everything.cards` | held: all 12 card types present, `subscribers` included              |
| Attack 2: the Subscribers card declares no metric, so changes no Metric set        | Same script: `isMetricCard('subscribers')` and `isMetricCard('subscribersGained')`                                                            | held: `false` and `true`                                             |
| Attack 3: "Add card" lists it first under "Subscribers", before subscribers gained | Same script: card order of the `subscribers` group in the catalog                                                                             | held: `['subscribers', 'subscribersGained']`                         |
| Attack 4: "Revenue only" is unchanged by the Subscribers card                      | Same script: `builtInLayouts.revenue_only.cards`                                                                                              | held: revenue, getMoreViews, charts, numbersTable                    |

**Overall:** The two edited entries match the code on every checkable claim: the catalog, the "Everything" layout, the metric declaration and the "Add card" order. The cross-references (Subscriber total, Plaque, ADR 0026) exist and say what the new text says. No proven break.

## Confirmed Issues

None.

## Reviewed and Dismissed

- held: "Everything" holds every card and so the Subscribers card — script run on `layouts.ts` showed all 12 catalog types in the layout.
- held: the Subscribers card declares no metric — `isMetricCard('subscribers')` printed `false`.
- held: "Add card" lists it first under "Subscribers" — group order printed `['subscribers', 'subscribersGained']`.
- held: "Revenue only" stays as defined — its four cards printed, no Subscribers card.
- cleared: the "Subscribers" group name in "Add card" — `apps/web/src/layout-edit.ts:35`, `cardGroupLabels.subscribers` is `'Subscribers'`, and `addCardGroupsOf` at `layout-edit.ts:281-289` walks `cardGroups` then catalog order.
- cleared: the distance claim, "to the next Plaque, or to 1,000 subscribers below that (ADR 0026)" — `apps/web/src/cards.ts:162-194` and ADR 0026 conditions 1 and 2 give the same thresholds and the under-1,000 case.
- cleared: dangling terms in the new text — `CONTEXT.md:127` (Subscriber total), `CONTEXT.md:131` (Plaque), `CONTEXT.md:73` (Metric set) and `docs/adr/0026-a-distance-to-youtubes-own-subscriber-thresholds-is-a-fact.md` all exist.
- cleared: contradiction with the unchanged "metric card" sentence — the edited entry still says a metric card declares a metric, and the Subscribers card is named apart from the metric cards, which matches `isMetricCard`.
- cleared: the issue's done-when, both entries name the Subscribers card as a card kind — `CONTEXT.md:54` and `CONTEXT.md:62`.
- cleared: line wrapping and em-dash rules for vault-style prose — the diff adds no hard wraps and no em-dashes.
- not run: concurrency and failure-path angles — a two-line glossary edit has no runtime, so neither angle applies.
- not run: caller contract — nothing imports `CONTEXT.md`; no caller relies on its shape.

## Verdict

No proven break. 0 CRITICAL, 0 HIGH, 0 MEDIUM, 0 LOW. Ready to open the PR.
