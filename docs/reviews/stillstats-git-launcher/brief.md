# Start the real git in the tooling suites

It stands in for an issue. It comes from Nick's request of 2026-12-31 to find where this repository spends compute it need not.

## 1. What should change, and why?

`pnpm test:tooling` and `pnpm test:evals` start git hundreds of times. On a Mac `/usr/bin/git` is Apple's launcher, which looks up the real git on each start and costs more than git itself. These suites should start the real one.

## 2. How will we know it works?

- [ ] Given a Mac whose git is `/usr/bin/git`, a test of these suites that starts `git` starts the one `xcrun --find git` names.
- [ ] Given a git in a folder earlier on the PATH, such as Homebrew's, that one still runs.
- [ ] Given no developer tools, or a machine that is no Mac, the PATH is as it was.
- [ ] The same tests run and pass, with less processor time.

## 3. What must stay true?

- `pnpm test` and CI are unchanged.

## 4. What is the risk?

Low. Only the config of two test suites changes. The harm to look for is another program of that folder, such as `python3`, now standing before one that a test meant.
