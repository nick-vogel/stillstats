# Give the tooling suites' tests 30 seconds

It stands in for an issue. It comes from Nick's request of 2026-12-31 to find where this repository spends compute it need not.

## 1. What should change, and why?

The tests under `scripts`, `lint` and `evals` start other programs, and most have Vitest's 5 seconds. On a busy Mac healthy tests run past it, and the agent runs the suite again. One of them gives each of its two programs 10 seconds, so its own limits can never be reached.

## 2. How will we know it works?

- [ ] A test with no limit of its own gets 30 seconds, and one with its own keeps it.
- [ ] The limits the tests give the programs they start are unchanged, so a program that hangs or takes quadratic time still fails.

## 3. What must stay true?

- `pnpm test` keeps its limits.

## 4. What is the risk?

Low. The harm to look for is a test whose only guard against a slow program was the 5 seconds.
