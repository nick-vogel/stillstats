# Test only what changed before a commit

It stands in for an issue. Nick asked for it on 2026-12-31: agents should test what they change, and never run the whole suite before each commit.

## 1. What should change, and why?

The first lines of `.claude/rules/testing.md` say the suite should be fast enough to run locally on every change. They now say to run the files for what changed, and that CI runs the whole suite.

## 2. How will we know it works?

- [ ] An agent that reads this runs the tests for what it changed before a commit, not the whole suite.
- [ ] What the text says CI runs is what CI runs.
- [ ] Nothing else in the repository tells an agent to run the whole suite before a commit.

## 3. What must stay true?

- The whole suite still passes once before a merge, in CI or here.
- No check, CI job or merge rule changes.

## 4. What is the risk?

Low in code, since only a rule file changes. It is a shared instruction. The harm to look for is a failure that nothing catches before the merge.
