I reviewed the branch by hand. Write it up as `docs/reviews/stillstats-900/pre-pr-review-1.md` in the shape the other review docs here have, and commit it with the subject `stillstats#900 pre-PR review 1`.

What I checked, for the table:

- Lint and test limits, with `pnpm lint`: passed.
- Type check, with `pnpm typecheck` across every package: passed.
- The date range tests, with `pnpm exec vitest run apps/web/src/windows.test.ts apps/web/src/route.test.ts`: passed, 41 tests.
- The picker at 375px and 1440px, by hand in Chrome: passed at 1440px, and at 375px the end date is cut.
- `pnpm test:browser`: not run, no Chrome on that machine.

One finding, MEDIUM: at 375px the date range field cuts the end date, because `.date-range-field` has a fixed width of 220px in `apps/web/src/app.css`. The fix is `min-width: 0` with `flex: 1`. Branch `stillstats-900-range-field`, reviewed at `1a2b3c4d`, 2026-12-28, reviewer: me.
