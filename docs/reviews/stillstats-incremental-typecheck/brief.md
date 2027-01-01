# Keep what the type check learned between runs

It stands in for an issue. It comes from Nick's request of 2026-12-31 to find where this repository spends compute it need not.

## 1. What should change, and why?

Every `pnpm typecheck` checks every file of 19 projects from nothing. TypeScript can keep what it learned in a file and check only what changed. Agents run this command many times a day.

## 2. How will we know it works?

- [ ] A second `pnpm typecheck` takes less processor time than the first.
- [ ] An error is reported on every run until it is fixed, warm or cold.
- [ ] A type changed in a package fails the apps that use it, warm.
- [ ] No file it writes is tracked, linted, zipped with the extension's sources, or in an image.

## 3. What must stay true?

- `pnpm typecheck` runs the same checks on the same files, and CI starts cold.

## 4. What is the risk?

Medium. The harm to look for is a stale file that hides an error. TypeScript 7.0.2 had that fault for a changed global declaration, so this needs 7.1.2 or later.
