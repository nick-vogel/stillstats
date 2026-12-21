# stillstats#589 review dispositions

## Gemini code review, pass 1

The review converged on pass 1, with no finding at MEDIUM or above.

One LOW finding: the doc comment on `MetricCharts` in `apps/web/src/MetricCharts.tsx` still said a period's average view duration is its minutes watched over its views. The gate's LOW rule leaves it out of remediation, but the ticket's own scope covers that comment, so the implementer fixed it in the next commit, before the attack pass, which reads the fixed head.

## Codex attack pass 1

One MEDIUM break, [pre-PR review 1](pre-pr-review-1.md): the numbers table shows no average view duration under Week, Month or Quarter. The table has had no such column at any grouping, Day included, since before this ticket.

Resolved out of scope by Nick's decision on 2026-12-20: acceptance criterion 2 is met, since the table shows no figure that could disagree with the line, and the column is its own ticket, #591. #589's criterion now reads that way, and PR #590 records the decision. Nothing on this branch changes for it, and the repro in `repro/` stays as the starting proof for #591.
