# Leave the suite and the images out of CI when only docs changed

It stands in for an issue. It comes from Nick's request of 2026-12-31 to find where this repository spends compute it need not.

## 1. What should change, and why?

Most branches end with pushes of review documents. Each one runs the ten shards, the eight production-values shards and the images again on code that has just passed. A run whose changes are only docs should leave those out.

## 2. How will we know it works?

- [ ] Given a pull request that changes only `docs/` and Markdown at the root, the shards, the production-values check and the images are skipped, and both required checks pass.
- [ ] Given a push of only those files on top of a commit whose two required checks passed, the same.
- [ ] Given any other file, a file moved into `docs/`, a red, cancelled or unfinished commit before, a force push, or an answer GitHub does not give, everything runs.
- [ ] `Lint, type check and test` fails when the shards are skipped for any other reason.
- [ ] A push to `main` builds the images, migrates staging and deploys it as before.

## 3. What must stay true?

- The `tooling` job always runs, as Biome and the scripts' tests read Markdown.
- Release notes are not docs: the apps build them in.
- `main` requires a pull request to be up to date with it. The rule here rests on that.

## 4. What is the risk?

Medium. It changes what a required check stands for. The harm to look for is code that merges with no run having tested it, or a staging deploy that is skipped.
